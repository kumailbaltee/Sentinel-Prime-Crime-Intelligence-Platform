const db = require('../config/db');
const { logAudit } = require('../utils/auditLogger');

exports.getCriminals = async (req, res) => {
    try {
        const { name, cnic, nationality, status, crime_type, risk_level, date_from, date_to, q, page = 1, limit = 10, sort = 'created_at_desc' } = req.query;
        let where = ['c.is_deleted = FALSE'];
        const params = [];
        
        if (q) {
            params.push(`%${q}%`);
            const qName = params.length;
            params.push(`%${q}%`);
            const qCnic = params.length;
            params.push(`%${q}%`);
            where.push(`(c.name ILIKE $${qName} OR c.cnic ILIKE $${qCnic} OR c.nationality ILIKE $${params.length})`);
        }
        if (name) { params.push(`%${name}%`); where.push(`c.name ILIKE $${params.length}`); }
        if (cnic) { params.push(cnic); where.push(`c.cnic = $${params.length}`); }
        if (nationality) { params.push(nationality); where.push(`c.nationality = $${params.length}`); }
        if (status) { params.push(status); where.push(`c.status = $${params.length}`); }
        if (date_from) { params.push(date_from); where.push(`c.created_at >= $${params.length}`); }
        if (date_to) { params.push(date_to); where.push(`c.created_at <= $${params.length}`); }
        
        // Complex joins for filters
        let joinStr = `
            LEFT JOIN (SELECT offender_id, MAX(id) as max_id FROM risk_profiles GROUP BY offender_id) max_rp ON max_rp.offender_id = (SELECT id FROM offenders WHERE cnic = c.cnic LIMIT 1)
            LEFT JOIN risk_profiles rp ON rp.id = max_rp.max_id
            LEFT JOIN (SELECT criminal_id, MAX(id) as max_cr_id FROM conviction_records GROUP BY criminal_id) max_cr ON max_cr.criminal_id = c.id
            LEFT JOIN conviction_records cr ON cr.id = max_cr.max_cr_id
            LEFT JOIN (SELECT criminal_id, COUNT(*) as arrest_count FROM arrest_records GROUP BY criminal_id) ar ON ar.criminal_id = c.id
        `;
        
        if (risk_level) { params.push(risk_level); where.push(`rp.risk_category = $${params.length}`); }
        if (crime_type) { params.push(`%${crime_type}%`); where.push(`cr.crime_type ILIKE $${params.length}`); }
        
        const whereClause = `WHERE ${where.join(' AND ')}`;
        
        const countRes = (await db.query(`SELECT COUNT(*) as total FROM criminals c ${joinStr} ${whereClause}`, params)).rows;
        const total = countRes[0].total;
        
        const offset = (page - 1) * limit;
        
        let orderBy = 'c.created_at DESC';
        if (sort === 'name_asc') orderBy = 'c.name ASC';
        if (sort === 'name_desc') orderBy = 'c.name DESC';
        if (sort === 'risk_score_desc') orderBy = 'rp.risk_score DESC';
        if (sort === 'risk_score_asc') orderBy = 'rp.risk_score ASC';
        if (sort === 'created_at_asc') orderBy = 'c.created_at ASC';
        
        const rows = (await db.query(`
            SELECT c.*, rp.risk_score, rp.risk_category, cr.crime_type as primary_crime, COALESCE(ar.arrest_count, 0) as arrest_count
            FROM criminals c
            ${joinStr}
            ${whereClause}
            ORDER BY ${orderBy}
            LIMIT $${params.length + 1} OFFSET $${params.length + 2}
        `, [...params, parseInt(limit), parseInt(offset)])).rows;
        
        res.json({ data: rows, total, page: parseInt(page), totalPages: Math.ceil(total / limit) });
    } catch (err) {
        console.error(err);
        res.status(500).json({ error: 'Failed to fetch criminals' });
    }
};

exports.getCriminalById = async (req, res) => {
    try {
        const { id } = req.params;
        const crimRes = (await db.query('SELECT * FROM criminals WHERE id = $1 AND is_deleted = FALSE', [id])).rows;
        if (!crimRes.length) return res.status(404).json({ error: 'Criminal not found' });
        const criminal = crimRes[0];
        
        const arrests = (await db.query(`
            SELECT a.*, u.name as arresting_officer_name 
            FROM arrest_records a 
            LEFT JOIN users u ON a.arresting_officer_id = u.id 
            WHERE a.criminal_id = $1 ORDER BY a.arrest_date DESC
        `, [id])).rows;
        
        const convictions = (await db.query('SELECT * FROM conviction_records WHERE criminal_id = $1 ORDER BY conviction_date DESC', [id])).rows;
        
        // Find offender matching CNIC
        const offenderRes = (await db.query('SELECT id FROM offenders WHERE cnic = $1', [criminal.cnic])).rows;
        let risk_profile = null;
        let offender_offenses = [];
        let watchlist_status = null;
        
        if (offenderRes.length > 0) {
            const offenderId = offenderRes[0].id;
            const rp = (await db.query('SELECT * FROM risk_profiles WHERE offender_id = $1 ORDER BY scored_at DESC LIMIT 1', [offenderId])).rows;
            if (rp.length) risk_profile = rp[0];
            
            const oo = (await db.query('SELECT * FROM offender_offenses WHERE offender_id = $1 ORDER BY date DESC', [offenderId])).rows;
            offender_offenses = oo;
            
            const wl = (await db.query('SELECT * FROM watchlist WHERE offender_id = $1', [offenderId])).rows;
            if (wl.length) watchlist_status = wl[0];
        }
        
        const userId = req.user?.id || null;
        if (userId) {
            await db.query(`INSERT INTO audit_logs (user_id, action, table_name, record_id, new_value) VALUES ($1, 'VIEW', 'criminals', $2, $3) RETURNING id`,
                [userId, id, JSON.stringify({ viewed_at: new Date() })]).catch(() => {});
        }
        
        res.json({
            ...criminal,
            arrest_records: arrests,
            conviction_records: convictions,
            risk_profile,
            offender_offenses,
            watchlist_status,
            offender_id: offenderRes.length > 0 ? offenderRes[0].id : null
        });
    } catch (err) {
        console.error(err);
        res.status(500).json({ error: 'Failed to fetch criminal details' });
    }
};

exports.createCriminal = async (req, res) => {
    try {
        const { name, dob, cnic, nationality, address, photo_url, status } = req.body;
        if (!name || !dob || !cnic) return res.status(400).json({ error: 'name, dob, and cnic are required' });
        
        if (!/^\d{5}-\d{7}-\d{1}$/.test(cnic)) {
            return res.status(400).json({ error: 'CNIC must match format XXXXX-XXXXXXX-X' });
        }
        
        const existing = (await db.query('SELECT id FROM criminals WHERE cnic = $1', [cnic])).rows;
        if (existing.length > 0) return res.status(409).json({ error: 'CNIC already exists in registry' });
        
        const userId = req.user?.id || null;
        
        const result = await db.query(
            `INSERT INTO criminals (name, dob, cnic, nationality, address, photo_url, status, created_by)
             VALUES ($1, $2, $3, $4, $5, $6, $7, $8) RETURNING id`,
            [name, dob, cnic, nationality || 'Pakistani', address || null, photo_url || null, status || 'active', userId]
        );

        const insertId = result.rows[0].id;
        
        if (userId) {
            await logAudit(userId, 'CREATE', 'criminals', insertId, req.body, req.ip);
        }
        
        const newCrim = (await db.query('SELECT * FROM criminals WHERE id = $1', [insertId])).rows;
        res.status(201).json(newCrim[0]);
    } catch (err) {
        console.error(err);
        res.status(500).json({ error: 'Failed to create criminal' });
    }
};

exports.updateCriminal = async (req, res) => {
    try {
        const { id } = req.params;
        const oldRes = (await db.query('SELECT * FROM criminals WHERE id = $1 AND is_deleted = FALSE', [id])).rows;
        if (!oldRes.length) return res.status(404).json({ error: 'Criminal not found' });
        const oldData = oldRes[0];
        
        const { name, dob, nationality, address, photo_url, status } = req.body;
        const updates = {};
        if (name !== undefined) updates.name = name;
        if (dob !== undefined) updates.dob = dob;
        if (nationality !== undefined) updates.nationality = nationality;
        if (address !== undefined) updates.address = address;
        if (photo_url !== undefined) updates.photo_url = photo_url;
        if (status !== undefined) updates.status = status;
        
        if (Object.keys(updates).length === 0) return res.json(oldData);
        
        const setCols = [];
        const params = [];
        for (const [k, v] of Object.entries(updates)) {
            params.push(v);
            setCols.push(`${k} = $${params.length}`);
        }
        params.push(id);

        await db.query(`UPDATE criminals SET ${setCols.join(', ')} WHERE id = $${params.length}`, params);
        
        const userId = req.user?.id || null;
        if (userId) {
            await logAudit(userId, 'UPDATE', 'criminals', id, { old: oldData, new: updates }, req.ip);
        }
        
        const newRes = (await db.query('SELECT * FROM criminals WHERE id = $1', [id])).rows;
        res.json(newRes[0]);
    } catch (err) {
        console.error(err);
        res.status(500).json({ error: 'Failed to update criminal' });
    }
};

exports.deleteCriminal = async (req, res) => {
    try {
        const { id } = req.params;
        const userId = req.user?.id || null;
        await db.query('UPDATE criminals SET is_deleted = TRUE, deleted_by = $1, deleted_at = NOW() WHERE id = $2', [userId, id]);
        
        if (userId) {
            await logAudit(userId, 'DELETE', 'criminals', id, null, req.ip);
        }
        
        res.json({ message: 'Criminal deleted successfully' });
    } catch (err) {
        console.error(err);
        res.status(500).json({ error: 'Failed to delete criminal' });
    }
};

exports.addArrestRecord = async (req, res) => {
    try {
        const { id } = req.params;
        const { arrest_date, location, charge } = req.body;
        const userId = req.user?.id;
        
        const result = await db.query(
            'INSERT INTO arrest_records (criminal_id, arrest_date, location, charge, arresting_officer_id) VALUES ($1, $2, $3, $4, $5) RETURNING id',
            [id, arrest_date, location || null, charge, userId]
        );

        await logAudit(userId, 'ADD_ARREST', 'criminals', id, req.body, req.ip);

        const newRec = (await db.query('SELECT * FROM arrest_records WHERE id = $1', [result.rows[0].id])).rows;
        res.json(newRec[0]);
    } catch (err) {
        console.error(err);
        res.status(500).json({ error: 'Failed to add arrest record' });
    }
};

exports.addConvictionRecord = async (req, res) => {
    try {
        const { id } = req.params;
        const { crime_type, conviction_date, sentence, court, status } = req.body;
        const userId = req.user?.id;
        
        const result = await db.query(
            'INSERT INTO conviction_records (criminal_id, crime_type, conviction_date, sentence, court, status) VALUES ($1, $2, $3, $4, $5, $6) RETURNING id',
            [id, crime_type, conviction_date, sentence || null, court || null, status || 'convicted']
        );

        await logAudit(userId, 'ADD_CONVICTION', 'criminals', id, req.body, req.ip);

        const newRec = (await db.query('SELECT * FROM conviction_records WHERE id = $1', [result.rows[0].id])).rows;
        res.json(newRec[0]);
    } catch (err) {
        console.error(err);
        res.status(500).json({ error: 'Failed to add conviction record' });
    }
};

exports.searchCriminals = async (req, res) => {
    try {
        const { name, cnic, nationality, status, crime_type, risk_level, date_from, date_to, q, page = 1, limit = 10, sort = 'created_at_desc' } = req.query;
        let where = ['c.is_deleted = FALSE'];
        const params = [];
        
        if (q) {
            params.push(`%${q}%`);
            const qName = params.length;
            params.push(`%${q}%`);
            const qCnic = params.length;
            params.push(`%${q}%`);
            where.push(`(c.name ILIKE $${qName} OR c.cnic ILIKE $${qCnic} OR c.nationality ILIKE $${params.length})`);
        }
        if (name) { params.push(`%${name}%`); where.push(`c.name ILIKE $${params.length}`); }
        if (cnic) { params.push(cnic); where.push(`c.cnic = $${params.length}`); }
        if (nationality) { params.push(nationality); where.push(`c.nationality = $${params.length}`); }
        if (status) { params.push(status); where.push(`c.status = $${params.length}`); }
        if (date_from) { params.push(date_from); where.push(`c.created_at >= $${params.length}`); }
        if (date_to) { params.push(date_to); where.push(`c.created_at <= $${params.length}`); }
        
        let joinStr = `
            LEFT JOIN (SELECT offender_id, MAX(id) as max_id FROM risk_profiles GROUP BY offender_id) max_rp ON max_rp.offender_id = (SELECT id FROM offenders WHERE cnic = c.cnic LIMIT 1)
            LEFT JOIN risk_profiles rp ON rp.id = max_rp.max_id
            LEFT JOIN (SELECT criminal_id, MAX(id) as max_cr_id FROM conviction_records GROUP BY criminal_id) max_cr ON max_cr.criminal_id = c.id
            LEFT JOIN conviction_records cr ON cr.id = max_cr.max_cr_id
            LEFT JOIN (SELECT criminal_id, COUNT(*) as arrest_count FROM arrest_records GROUP BY criminal_id) ar ON ar.criminal_id = c.id
        `;
        
        if (risk_level) { params.push(risk_level); where.push(`rp.risk_category = $${params.length}`); }
        if (crime_type) { params.push(`%${crime_type}%`); where.push(`cr.crime_type ILIKE $${params.length}`); }
        
        const whereClause = `WHERE ${where.join(' AND ')}`;
        
        const countRes = (await db.query(`SELECT COUNT(*) as total FROM criminals c ${joinStr} ${whereClause}`, params)).rows;
        const total_found = countRes[0].total;
        
        const offset = (page - 1) * limit;
        let orderBy = 'c.created_at DESC';
        if (sort === 'name_asc') orderBy = 'c.name ASC';
        if (sort === 'name_desc') orderBy = 'c.name DESC';
        if (sort === 'risk_score_desc') orderBy = 'rp.risk_score DESC';
        if (sort === 'risk_score_asc') orderBy = 'rp.risk_score ASC';
        if (sort === 'created_at_asc') orderBy = 'c.created_at ASC';
        
        const data = (await db.query(`
            SELECT c.*, rp.risk_score, rp.risk_category, cr.crime_type as primary_crime, COALESCE(ar.arrest_count, 0) as arrest_count
            FROM criminals c
            ${joinStr}
            ${whereClause}
            ORDER BY ${orderBy}
            LIMIT $${params.length + 1} OFFSET $${params.length + 2}
        `, [...params, parseInt(limit), parseInt(offset)])).rows;
        
        // Compute summaries
        const by_crime_type = {};
        const by_risk_level = {};
        data.forEach(d => {
            if (d.primary_crime) {
                by_crime_type[d.primary_crime] = (by_crime_type[d.primary_crime] || 0) + 1;
            }
            if (d.risk_category) {
                by_risk_level[d.risk_category] = (by_risk_level[d.risk_category] || 0) + 1;
            }
        });
        
        res.json({
            data,
            total: total_found,
            page: parseInt(page),
            totalPages: Math.ceil(total_found / limit),
            search_summary: {
                total_found,
                by_crime_type,
                by_risk_level
            }
        });
    } catch (err) {
        console.error(err);
        res.status(500).json({ error: 'Failed to search criminals' });
    }
};

exports.getCriminalAuditLog = async (req, res) => {
    try {
        const { id } = req.params;
        const logs = (await db.query(`
            SELECT a.*, u.name as user_name 
            FROM audit_logs a 
            LEFT JOIN users u ON a.user_id = u.id 
            WHERE a.record_id = $1 AND a.table_name = 'criminals' 
            ORDER BY a.timestamp DESC
        `, [id])).rows;
        res.json(logs);
    } catch (err) {
        console.error(err);
        res.status(500).json({ error: 'Failed to fetch audit logs' });
    }
};

exports.getRegistryStats = async (req, res) => {
    try {
        const { rows: [{ total_criminals }] } = await db.query('SELECT COUNT(*) as total_criminals FROM criminals WHERE is_deleted = FALSE');
        const statusRows = (await db.query('SELECT status, COUNT(*) as count FROM criminals WHERE is_deleted = FALSE GROUP BY status')).rows;
        
        const by_status = { active: 0, inactive: 0, imprisoned: 0, deceased: 0 };
        statusRows.forEach(r => { by_status[r.status] = r.count; });
        
        // Risk levels from offenders table joined with risk_profiles
        const riskRows = (await db.query(`
            SELECT rp.risk_category, COUNT(DISTINCT o.id) as count 
            FROM offenders o
            JOIN (SELECT offender_id, MAX(id) as max_id FROM risk_profiles GROUP BY offender_id) max_rp ON o.id = max_rp.offender_id
            JOIN risk_profiles rp ON rp.id = max_rp.max_id
            WHERE o.is_deleted = FALSE
            GROUP BY rp.risk_category
        `)).rows;
        const by_risk_level = { Low: 0, Medium: 0, High: 0, Critical: 0 };
        riskRows.forEach(r => { by_risk_level[r.risk_category] = r.count; });
        
        const crimeRows = (await db.query(`
            SELECT crime_type, COUNT(*) as count 
            FROM conviction_records 
            GROUP BY crime_type 
            ORDER BY count DESC LIMIT 5
        `)).rows;
        
        const { rows: [{ recent_additions }] } = await db.query("SELECT COUNT(*)::int as recent_additions FROM criminals WHERE is_deleted = FALSE AND created_at >= NOW() - INTERVAL '7 days'");
        const { rows: [{ total_arrests }] } = await db.query('SELECT COUNT(*) as total_arrests FROM arrest_records');
        const { rows: [{ total_convictions }] } = await db.query('SELECT COUNT(*) as total_convictions FROM conviction_records');
        
        res.json({
            total_criminals,
            by_status,
            by_risk_level,
            by_crime_type: crimeRows,
            recent_additions,
            total_arrests,
            total_convictions
        });
    } catch (err) {
        console.error(err);
        res.status(500).json({ error: 'Failed to fetch registry stats' });
    }
};