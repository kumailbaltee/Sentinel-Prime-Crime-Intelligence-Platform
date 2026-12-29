const db = require('../config/db');
const { ml } = require('../utils/mlClient');
const { logAudit } = require('../utils/auditLogger');


// ── Helper: save entities to report_entities table ─────────────────────────────
async function saveEntities(reportId, analysisResult) {
    const { entities, flagged_keywords } = analysisResult;
    const inserts = [];

    (entities.persons       || []).forEach(e => inserts.push([reportId, e, 'person',       null]));
    (entities.locations     || []).forEach(e => inserts.push([reportId, e, 'location',     null]));
    (entities.organizations || []).forEach(e => inserts.push([reportId, e, 'organization', null]));
    (flagged_keywords       || []).forEach(e => inserts.push([reportId, e, 'keyword',      null]));

    for (const row of inserts) {
        await db.query(
            'INSERT INTO report_entities (report_id, entity_text, entity_type, confidence) VALUES ($1, $2, $3, $4)',
            row
        );
    }
}

// ── submitReport ────────────────────────────────────────────────────────────────
exports.submitReport = async (req, res) => {
    try {
        const { title, content, related_case_id } = req.body;
        if (!title || !content) {
            return res.status(400).json({ error: 'title and content are required' });
        }
        const userId = req.user?.id || null;

        // Insert pending report
        const insertResult = await db.query(
            `INSERT INTO intelligence_reports (title, content, submitted_by, analysis_status, related_case_id)
             VALUES ($1, $2, $3, $4, $5) RETURNING id`,
            [title, content, userId, 'pending', related_case_id || null]
        );
        const reportId = insertResult.rows[0].id;

        // Call Flask ML service
        let analysis = null;
        try {
            const mlRes = await ml.post('/threat/analyze', { text: content });
            analysis = mlRes.data;
        } catch (mlErr) {
            await db.query(
                `UPDATE intelligence_reports SET analysis_status = $1 WHERE id = $2`,
                ['failed', reportId]
            );
            return res.status(502).json({ error: 'ML service unavailable', report_id: reportId });
        }

        // Update report with analysis results
        await db.query(
            `UPDATE intelligence_reports
             SET threat_level = $1, confidence = $2, summary = $3, analysis_status = $4
             WHERE id = $5`,
            [analysis.threat_level, analysis.confidence, analysis.summary, 'completed', reportId]
        );

        // Save entities
        await saveEntities(reportId, analysis);

        // Audit log
        if (userId) {
            await logAudit(userId, 'CREATE', 'intelligence_reports', reportId, { title, threat_level: analysis?.threat_level }, req.ip);
        }

        const rows = await db.query('SELECT * FROM intelligence_reports WHERE id = $1', [reportId]);
        res.status(201).json({ ...rows.rows[0], analysis });

    } catch (error) {
        console.error('submitReport error:', error);
        res.status(500).json({ error: 'Failed to submit report' });
    }
};

// ── getReports ─────────────────────────────────────────────────────────────────
exports.getReports = async (req, res) => {
    try {
        const { threat_level, date_from, date_to, q, related_case_id, page = 1, limit = 10 } = req.query;
        const offset = (parseInt(page) - 1) * parseInt(limit);

        const conditions = ['r.is_deleted = FALSE'];
        const params = [];

        if (threat_level) {
            params.push(threat_level);
            conditions.push(`r.threat_level = $${params.length}`);
        }
        if (date_from) {
            params.push(date_from);
            conditions.push(`DATE(r.submitted_at) >= $${params.length}`);
        }
        if (date_to) {
            params.push(date_to);
            conditions.push(`DATE(r.submitted_at) <= $${params.length}`);
        }
        if (related_case_id) {
            params.push(related_case_id);
            conditions.push(`r.related_case_id = $${params.length}`);
        }
        if (q) {
            params.push(`%${q}%`);
            params.push(`%${q}%`);
            conditions.push(`(r.title ILIKE $${params.length - 1} OR r.content ILIKE $${params.length})`);
        }

        const where = `WHERE ${conditions.join(' AND ')}`;

        const countResult = await db.query(
            `SELECT COUNT(*) as total FROM intelligence_reports r ${where}`,
            params
        );
        const total = parseInt(countResult.rows[0].total);

        params.push(parseInt(limit));
        params.push(parseInt(offset));

        const dataResult = await db.query(
            `SELECT r.*, u.name as submitted_by_name
             FROM intelligence_reports r
             LEFT JOIN users u ON r.submitted_by = u.id
             ${where}
             ORDER BY r.submitted_at DESC
             LIMIT $${params.length - 1} OFFSET $${params.length}`,
            params
        );

        res.json({
            data: dataResult.rows,
            total,
            page: parseInt(page),
            totalPages: Math.ceil(total / parseInt(limit))
        });

    } catch (error) {
        console.error('getReports error:', error);
        res.status(500).json({ error: 'Failed to fetch reports' });
    }
};

// ── getReportById ──────────────────────────────────────────────────────────────
exports.getReportById = async (req, res) => {
    try {
        const { id } = req.params;
        const rows = await db.query(
            `SELECT r.*, u.name as submitted_by_name
             FROM intelligence_reports r
             LEFT JOIN users u ON r.submitted_by = u.id
             WHERE r.id = $1 AND r.is_deleted = FALSE`,
            [id]
        );
        if (!rows.rows.length) return res.status(404).json({ error: 'Report not found' });

        const entities = await db.query(
            'SELECT * FROM report_entities WHERE report_id = $1', [id]
        );
        res.json({ ...rows.rows[0], entities: entities.rows });

    } catch (error) {
        console.error('getReportById error:', error);
        res.status(500).json({ error: 'Failed to fetch report' });
    }
};

// ── updateReport ───────────────────────────────────────────────────────────────
exports.updateReport = async (req, res) => {
    try {
        const { id } = req.params;
        const { title, content } = req.body;
        const userId = req.user?.id || null;

        const existing = await db.query(
            'SELECT * FROM intelligence_reports WHERE id = $1 AND is_deleted = FALSE', [id]
        );
        if (!existing.rows.length) return res.status(404).json({ error: 'Report not found' });

        const existingReport = existing.rows[0];
        const contentChanged = content && content !== existingReport.content;

        const setCols = [];
        const updateParams = [];

        if (title) {
            updateParams.push(title);
            setCols.push(`title = $${updateParams.length}`);
        }
        if (content) {
            updateParams.push(content);
            setCols.push(`content = $${updateParams.length}`);
        }

        let analysis = null;
        if (contentChanged) {
            try {
                const mlRes = await ml.post('/threat/analyze', { text: content });
                analysis = mlRes.data;
                updateParams.push(analysis.threat_level);
                setCols.push(`threat_level = $${updateParams.length}`);
                updateParams.push(analysis.confidence);
                setCols.push(`confidence = $${updateParams.length}`);
                updateParams.push(analysis.summary);
                setCols.push(`summary = $${updateParams.length}`);
                setCols.push(`analysis_status = 'completed'`);
            } catch {
                setCols.push(`analysis_status = 'failed'`);
            }
        }

        if (setCols.length > 0) {
            updateParams.push(id);
            await db.query(
                `UPDATE intelligence_reports SET ${setCols.join(', ')} WHERE id = $${updateParams.length}`,
                updateParams
            );
        }

        if (contentChanged && analysis) {
            await db.query('DELETE FROM report_entities WHERE report_id = $1', [id]);
            await saveEntities(id, analysis);
        }

        if (userId) {
            await logAudit(userId, 'UPDATE_REPORT', 'intelligence_reports', id, { title, content_changed: contentChanged }, req.ip);
        }

        const updated = await db.query('SELECT * FROM intelligence_reports WHERE id = $1', [id]);
        res.json({ ...updated.rows[0], analysis });

    } catch (error) {
        console.error('updateReport error:', error);
        res.status(500).json({ error: 'Failed to update report' });
    }
};

// ── deleteReport ───────────────────────────────────────────────────────────────
exports.deleteReport = async (req, res) => {
    try {
        const { id } = req.params;
        const userId = req.user?.id || null;

        const result = await db.query(
            'UPDATE intelligence_reports SET is_deleted = TRUE WHERE id = $1 AND is_deleted = FALSE',
            [id]
        );
        if (result.rowCount === 0) return res.status(404).json({ error: 'Report not found' });

        if (userId) {
            await logAudit(userId, 'DELETE', 'intelligence_reports', id, { soft_deleted: true }, req.ip);
        }

        res.json({ message: 'Report deleted successfully' });

    } catch (error) {
        console.error('deleteReport error:', error);
        res.status(500).json({ error: 'Failed to delete report' });
    }
};

// ── getThreatTrends (PostgreSQL version) ───────────────────────────────────────
exports.getThreatTrends = async (req, res) => {
    try {
        const rows = await db.query(`
            SELECT
                TO_CHAR(DATE_TRUNC('week', submitted_at), 'YYYY-"W"IW') AS week_label,
                threat_level,
                COUNT(*) AS cnt
            FROM intelligence_reports
            WHERE is_deleted = FALSE
              AND submitted_at >= NOW() - INTERVAL '8 weeks'
              AND threat_level IS NOT NULL
            GROUP BY DATE_TRUNC('week', submitted_at), threat_level
            ORDER BY DATE_TRUNC('week', submitted_at) ASC
        `);

        const weeksSet = new Set();
        rows.rows.forEach(r => weeksSet.add(r.week_label));
        const levels = ['Low', 'Medium', 'High', 'Critical'];
        const weeks = Array.from(weeksSet).sort();

        const result = { weeks, Low: [], Medium: [], High: [], Critical: [] };
        weeks.forEach(week => {
            levels.forEach(lvl => {
                const match = rows.rows.find(r => r.week_label === week && r.threat_level === lvl);
                result[lvl].push(match ? parseInt(match.cnt) : 0);
            });
        });

        // Pad to 8 weeks
        if (weeks.length < 8) {
            const needed = 8 - weeks.length;
            const filler = Array(needed).fill(0);
            const fillerWeeks = Array.from({ length: needed }, (_, i) => `W-${i + 1}`);
            result.weeks = [...fillerWeeks, ...result.weeks];
            levels.forEach(lvl => { result[lvl] = [...filler, ...result[lvl]]; });
        }

        res.json(result);

    } catch (error) {
        console.error('getThreatTrends error:', error);
        res.status(500).json({ error: 'Failed to fetch threat trends' });
    }
};

// ── reAnalyzeReport ────────────────────────────────────────────────────────────
exports.reAnalyzeReport = async (req, res) => {
    try {
        const { id } = req.params;
        const existing = await db.query(
            'SELECT * FROM intelligence_reports WHERE id = $1 AND is_deleted = FALSE', [id]
        );
        if (!existing.rows.length) return res.status(404).json({ error: 'Report not found' });

        const report = existing.rows[0];
        const mlRes  = await ml.post('/threat/analyze', { text: report.content });
        const analysis = mlRes.data;

        await db.query(
            `UPDATE intelligence_reports
             SET threat_level = $1, confidence = $2, summary = $3, analysis_status = $4
             WHERE id = $5`,
            [analysis.threat_level, analysis.confidence, analysis.summary, 'completed', id]
        );

        await db.query('DELETE FROM report_entities WHERE report_id = $1', [id]);
        await saveEntities(id, analysis);

        const userId = req.user?.id || null;
        if (userId) {
            await logAudit(userId, 'REANALYZE', 'intelligence_reports', id, { reanalyzed: true, threat_level: analysis.threat_level }, req.ip);
        }

        res.json({ message: 'Report re-analyzed successfully', analysis });

    } catch (error) {
        console.error('reAnalyzeReport error:', error);
        res.status(500).json({ error: 'Failed to re-analyze report' });
    }
};

exports.getRecurringPatterns = async (req, res) => {
    try {
        const query = `
            SELECT entity_text as pattern, entity_type, COUNT(*) as frequency
            FROM report_entities
            GROUP BY entity_text, entity_type
            HAVING COUNT(*) > 1
            ORDER BY frequency DESC
            LIMIT 10
        `;
        const result = await db.query(query);
        res.json(result.rows);
    } catch (error) {
        console.error('getRecurringPatterns error:', error);
        res.status(500).json({ error: 'Failed to fetch recurring patterns' });
    }
};