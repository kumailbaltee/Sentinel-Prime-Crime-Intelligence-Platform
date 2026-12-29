const pool = require('../config/db');
const multer = require('multer');
const path = require('path');
const fs = require('fs');
const crypto = require('crypto');

// ─── Ensure Vault Upload Directory ──────────────────────────────────────────
const vaultDir = path.join(__dirname, '../../uploads/vault');
if (!fs.existsSync(vaultDir)) {
    fs.mkdirSync(vaultDir, { recursive: true });
}

// ─── Multer Storage for Digital Evidence ─────────────────────────────────────
const storage = multer.diskStorage({
    destination: (req, file, cb) => cb(null, vaultDir),
    filename: (req, file, cb) => {
        const ext = path.extname(file.originalname);
        const uniqueSuffix = `DEV_${Date.now()}_${Math.round(Math.random() * 1e9)}${ext}`;
        cb(null, uniqueSuffix);
    }
});

const upload = multer({
    storage,
    limits: { fileSize: 100 * 1024 * 1024 } // 100MB limit for forensic files/videos
});

// Helper: Calculate SHA-256 Hash of a file buffer
const computeHash = (buffer) => {
    return crypto.createHash('sha256').update(buffer).digest('hex');
};

// Helper: Audit Logging
const logAudit = async (userId, action, table, recordId, ip, details = null) => {
    try {
        await pool.query(
            `INSERT INTO audit_logs (user_id, action, table_name, record_id, ip_address) 
             VALUES ($1, $2, $3, $4, $5)`,
            [userId, action, table, recordId, ip]
        );
    } catch (err) {
        console.error('Audit log failure:', err.message);
    }
};

// Helper: Generate Sequential Evidence Number (e.g. DEV-2026-0042)
const generateEvidenceNumber = async () => {
    const year = new Date().getFullYear();
    const countRes = await pool.query(`SELECT COUNT(*) FROM digital_evidence`);
    const nextSeq = String(parseInt(countRes.rows[0].count, 10) + 1).padStart(4, '0');
    return `DEV-${year}-${nextSeq}`;
};

// ─── 1. List Evidence with Filters & Search ───────────────────────────────────
const getEvidenceList = async (req, res) => {
    try {
        const { search, category, status, caseId, tag, sort } = req.query;

        let query = `
            SELECT 
                de.*,
                c.case_number,
                c.title as case_title,
                u.name as uploader_name,
                cust.name as custodian_name,
                (SELECT COUNT(*) FROM digital_evidence v WHERE v.parent_evidence_id = de.id) as sub_versions_count
            FROM digital_evidence de
            LEFT JOIN cases c ON de.case_id = c.id
            LEFT JOIN users u ON de.uploaded_by = u.id
            LEFT JOIN users cust ON de.current_custodian_id = cust.id
            WHERE de.is_deleted = false AND de.parent_evidence_id IS NULL
        `;

        const params = [];
        let paramIdx = 1;

        if (search) {
            query += ` AND (
                de.title ILIKE $${paramIdx} OR 
                de.description ILIKE $${paramIdx} OR 
                de.evidence_number ILIKE $${paramIdx} OR 
                de.tags ILIKE $${paramIdx} OR
                c.case_number ILIKE $${paramIdx}
            )`;
            params.push(`%${search}%`);
            paramIdx++;
        }

        if (category && category !== 'All') {
            query += ` AND de.category = $${paramIdx}`;
            params.push(category);
            paramIdx++;
        }

        if (status && status !== 'All') {
            query += ` AND de.custody_status = $${paramIdx}`;
            params.push(status);
            paramIdx++;
        }

        if (caseId) {
            query += ` AND de.case_id = $${paramIdx}`;
            params.push(caseId);
            paramIdx++;
        }

        if (tag) {
            query += ` AND de.tags ILIKE $${paramIdx}`;
            params.push(`%${tag}%`);
            paramIdx++;
        }

        query += ` ORDER BY de.uploaded_at DESC`;

        const result = await pool.query(query, params);
        return res.json({ success: true, evidence: result.rows });
    } catch (err) {
        console.error('getEvidenceList error:', err);
        return res.status(500).json({ success: false, message: 'Failed to fetch evidence list', error: err.message });
    }
};

// ─── 2. Vault Statistics ──────────────────────────────────────────────────────
const getVaultStats = async (req, res) => {
    try {
        const [totalRes, statusRes, catRes, sizeRes] = await Promise.all([
            pool.query(`SELECT COUNT(*) as total FROM digital_evidence WHERE is_deleted = false`),
            pool.query(`SELECT custody_status, COUNT(*) as count FROM digital_evidence WHERE is_deleted = false GROUP BY custody_status`),
            pool.query(`SELECT category, COUNT(*) as count FROM digital_evidence WHERE is_deleted = false GROUP BY category`),
            pool.query(`SELECT COALESCE(SUM(file_size), 0) as total_bytes FROM digital_evidence WHERE is_deleted = false`)
        ]);

        return res.json({
            success: true,
            stats: {
                totalEvidence: parseInt(totalRes.rows[0].total, 10),
                totalSizeBytes: parseInt(sizeRes.rows[0].total_bytes, 10),
                byStatus: statusRes.rows,
                byCategory: catRes.rows
            }
        });
    } catch (err) {
        console.error('getVaultStats error:', err);
        return res.status(500).json({ success: false, message: 'Failed to fetch vault stats', error: err.message });
    }
};

// ─── 3. Upload New Digital Evidence ──────────────────────────────────────────
const uploadEvidence = [
    upload.single('file'),
    async (req, res) => {
        try {
            if (!req.file) {
                return res.status(400).json({ success: false, message: 'Evidence file is required' });
            }

            const { title, description, category, caseId, tags, initialLocation } = req.body;
            if (!title) {
                return res.status(400).json({ success: false, message: 'Evidence title is required' });
            }

            // Cryptographic SHA-256 calculation
            const fileBuffer = fs.readFileSync(req.file.path);
            const fileHash = computeHash(fileBuffer);
            const evidenceNumber = await generateEvidenceNumber();
            const relPath = `/uploads/vault/${req.file.filename}`;
            const userId = req.user.id;

            const insertResult = await pool.query(`
                INSERT INTO digital_evidence (
                    evidence_number, case_id, title, description, category, tags,
                    file_path, file_url, file_name, file_size, file_type, file_hash,
                    version, custody_status, current_custodian_id, uploaded_by, uploaded_at
                ) VALUES ($1, $2, $3, $4, $5, $6, $7, $7, $8, $9, $10, $11, 1, 'In Vault', $12, $12, NOW())
                RETURNING *
            `, [
                evidenceNumber,
                caseId ? parseInt(caseId, 10) : null,
                title,
                description || '',
                category || 'General',
                tags || '',
                relPath,
                req.file.originalname,
                req.file.size,
                req.file.mimetype,
                fileHash,
                userId
            ]);

            const evidence = insertResult.rows[0];

            // Record Initial Chain of Custody Entry
            await pool.query(`
                INSERT INTO chain_of_custody (
                    evidence_id, action_type, transferred_by, transferred_to,
                    location, reason, file_hash_at_event, notes, timestamp
                ) VALUES ($1, 'SECURED_IN_VAULT', $2, $2, $3, 'Initial intake and cryptographic hashing', $4, 'Original evidence acquisition', NOW())
            `, [
                evidence.id,
                userId,
                initialLocation || 'Central Digital Evidence Vault',
                fileHash
            ]);

            await logAudit(userId, 'VAULT_EVIDENCE_UPLOADED', 'digital_evidence', evidence.id, req.ip);

            return res.status(201).json({
                success: true,
                message: 'Evidence successfully acquired and secured in vault',
                evidence
            });
        } catch (err) {
            console.error('uploadEvidence error:', err);
            return res.status(500).json({ success: false, message: 'Upload failed', error: err.message });
        }
    }
];

// ─── 4. Get Detailed Evidence Item (with Versions & Custody Log) ──────────────
const getEvidenceDetails = async (req, res) => {
    try {
        const { id } = req.params;

        const evRes = await pool.query(`
            SELECT 
                de.*,
                c.case_number,
                c.title as case_title,
                u.name as uploader_name,
                cust.name as custodian_name,
                cust.email as custodian_email
            FROM digital_evidence de
            LEFT JOIN cases c ON de.case_id = c.id
            LEFT JOIN users u ON de.uploaded_by = u.id
            LEFT JOIN users cust ON de.current_custodian_id = cust.id
            WHERE de.id = $1 AND de.is_deleted = false
        `, [id]);

        if (evRes.rows.length === 0) {
            return res.status(404).json({ success: false, message: 'Evidence not found' });
        }

        const evidence = evRes.rows[0];

        // Fetch all version chain
        const versionsRes = await pool.query(`
            SELECT 
                de.*,
                u.name as uploader_name
            FROM digital_evidence de
            LEFT JOIN users u ON de.uploaded_by = u.id
            WHERE (de.id = $1 OR de.parent_evidence_id = $1 OR (de.id = $2 AND $2 IS NOT NULL))
            ORDER BY de.version ASC
        `, [id, evidence.parent_evidence_id]);

        // Fetch chain of custody records
        const custodyRes = await pool.query(`
            SELECT 
                coc.*,
                tb.name as officer_name,
                tb.role as officer_role,
                tt.name as recipient_name,
                tt.role as recipient_role
            FROM chain_of_custody coc
            LEFT JOIN users tb ON coc.transferred_by = tb.id
            LEFT JOIN users tt ON coc.transferred_to = tt.id
            WHERE coc.evidence_id = $1
            ORDER BY coc.timestamp DESC
        `, [id]);

        return res.json({
            success: true,
            evidence,
            versions: versionsRes.rows,
            chainOfCustody: custodyRes.rows
        });
    } catch (err) {
        console.error('getEvidenceDetails error:', err);
        return res.status(500).json({ success: false, message: 'Failed to fetch details', error: err.message });
    }
};

// ─── 5. Download Evidence File ────────────────────────────────────────────────
const downloadEvidenceFile = async (req, res) => {
    try {
        const { id } = req.params;

        const evRes = await pool.query('SELECT * FROM digital_evidence WHERE id = $1 AND is_deleted = false', [id]);
        if (evRes.rows.length === 0) {
            return res.status(404).json({ success: false, message: 'Evidence not found' });
        }

        const evidence = evRes.rows[0];
        const filePath = path.join(__dirname, '../../', evidence.file_path);

        if (!fs.existsSync(filePath)) {
            return res.status(404).json({ success: false, message: 'File missing from secure storage' });
        }

        // Log custody access
        await pool.query(`
            INSERT INTO chain_of_custody (
                evidence_id, action_type, transferred_by, location, reason, file_hash_at_event, timestamp
            ) VALUES ($1, 'ACCESSED_DOWNLOADED', $2, 'Secure Officer Terminal', 'Authorized evidence download for analysis', $3, NOW())
        `, [id, req.user.id, evidence.file_hash]);

        await logAudit(req.user.id, 'VAULT_EVIDENCE_DOWNLOADED', 'digital_evidence', id, req.ip);

        return res.download(filePath, evidence.file_name);
    } catch (err) {
        console.error('downloadEvidenceFile error:', err);
        return res.status(500).json({ success: false, message: 'Download failed', error: err.message });
    }
};

// ─── 6. Cryptographic Hash Verification ───────────────────────────────────────
const verifyIntegrity = async (req, res) => {
    try {
        const { id } = req.params;

        const evRes = await pool.query('SELECT * FROM digital_evidence WHERE id = $1 AND is_deleted = false', [id]);
        if (evRes.rows.length === 0) {
            return res.status(404).json({ success: false, message: 'Evidence not found' });
        }

        const evidence = evRes.rows[0];
        const filePath = path.join(__dirname, '../../', evidence.file_path);

        if (!fs.existsSync(filePath)) {
            return res.status(404).json({ success: false, message: 'Physical file is missing from vault storage' });
        }

        const fileBuffer = fs.readFileSync(filePath);
        const liveHash = computeHash(fileBuffer);
        const isIntact = (liveHash.toLowerCase() === evidence.file_hash.toLowerCase());

        // Log Verification Event
        await pool.query(`
            INSERT INTO chain_of_custody (
                evidence_id, action_type, transferred_by, location, reason, file_hash_at_event, notes, timestamp
            ) VALUES ($1, 'INTEGRITY_VERIFIED', $2, 'Forensic Integrity Monitor', 'Cryptographic SHA-256 integrity check', $3, $4, NOW())
        `, [
            id,
            req.user.id,
            liveHash,
            isIntact ? 'VERIFICATION PASSED: Hash match confirmed' : 'CRITICAL ALERT: File hash mismatch detected!'
        ]);

        await logAudit(req.user.id, 'VAULT_INTEGRITY_VERIFIED', 'digital_evidence', id, req.ip);

        return res.json({
            success: true,
            isIntact,
            storedHash: evidence.file_hash,
            liveHash,
            algorithm: 'SHA-256',
            verifiedAt: new Date().toISOString()
        });
    } catch (err) {
        console.error('verifyIntegrity error:', err);
        return res.status(500).json({ success: false, message: 'Verification error', error: err.message });
    }
};

// ─── 7. Transfer Chain of Custody ─────────────────────────────────────────────
const transferCustody = async (req, res) => {
    try {
        const { id } = req.params;
        const { recipientId, newStatus, location, reason, notes } = req.body;

        if (!recipientId && !newStatus) {
            return res.status(400).json({ success: false, message: 'Recipient or new custody status is required' });
        }

        const evRes = await pool.query('SELECT * FROM digital_evidence WHERE id = $1 AND is_deleted = false', [id]);
        if (evRes.rows.length === 0) {
            return res.status(404).json({ success: false, message: 'Evidence not found' });
        }

        const evidence = evRes.rows[0];
        const actionType = newStatus === 'Submitted to Court' ? 'SUBMITTED_TO_COURT' :
                           newStatus === 'In Forensic Lab' ? 'SENT_TO_LAB' :
                           newStatus === 'Checked Out' ? 'CHECKED_OUT' : 'CUSTODY_TRANSFERRED';

        // Update evidence custodian & status
        await pool.query(`
            UPDATE digital_evidence 
            SET current_custodian_id = COALESCE($1, current_custodian_id),
                custody_status = COALESCE($2, custody_status)
            WHERE id = $3
        `, [recipientId || null, newStatus || null, id]);

        // Insert Chain of Custody record
        await pool.query(`
            INSERT INTO chain_of_custody (
                evidence_id, action_type, transferred_by, transferred_to,
                location, reason, file_hash_at_event, notes, timestamp
            ) VALUES ($1, $2, $3, $4, $5, $6, $7, $8, NOW())
        `, [
            id,
            actionType,
            req.user.id,
            recipientId || null,
            location || 'Central Vault',
            reason || 'Official transfer of custody',
            evidence.file_hash,
            notes || ''
        ]);

        await logAudit(req.user.id, 'VAULT_CUSTODY_TRANSFERRED', 'digital_evidence', id, req.ip);

        return res.json({ success: true, message: 'Chain of custody updated successfully' });
    } catch (err) {
        console.error('transferCustody error:', err);
        return res.status(500).json({ success: false, message: 'Transfer failed', error: err.message });
    }
};

// ─── 8. Version Control: Upload New Version ───────────────────────────────────
const uploadNewVersion = [
    upload.single('file'),
    async (req, res) => {
        try {
            const { id } = req.params; // Parent evidence ID
            if (!req.file) {
                return res.status(400).json({ success: false, message: 'New version file is required' });
            }

            const parentRes = await pool.query('SELECT * FROM digital_evidence WHERE id = $1 AND is_deleted = false', [id]);
            if (parentRes.rows.length === 0) {
                return res.status(404).json({ success: false, message: 'Parent evidence not found' });
            }

            const parent = parentRes.rows[0];
            const { versionNotes, title } = req.body;

            // Compute hash for new version
            const fileBuffer = fs.readFileSync(req.file.path);
            const fileHash = computeHash(fileBuffer);
            const nextVersion = (parent.version || 1) + 1;
            const newEvidenceNumber = `${parent.evidence_number}-v${nextVersion}`;
            const relPath = `/uploads/vault/${req.file.filename}`;
            const userId = req.user.id;

            const insertResult = await pool.query(`
                INSERT INTO digital_evidence (
                    evidence_number, case_id, title, description, category, tags,
                    file_path, file_name, file_size, file_type, file_hash,
                    version, parent_evidence_id, custody_status, current_custodian_id, uploaded_by, uploaded_at
                ) VALUES ($1, $2, $3, $4, $5, $6, $7, $8, $9, $10, $11, $12, $13, $14, $15, $15, NOW())
                RETURNING *
            `, [
                newEvidenceNumber,
                parent.case_id,
                title || `${parent.title} (v${nextVersion})`,
                versionNotes ? `[Version ${nextVersion} Notes]: ${versionNotes}` : parent.description,
                parent.category,
                parent.tags,
                relPath,
                req.file.originalname,
                req.file.size,
                req.file.mimetype,
                fileHash,
                nextVersion,
                parent.id,
                parent.custody_status,
                userId
            ]);

            const newVersion = insertResult.rows[0];

            // Log Custody entry for version creation
            await pool.query(`
                INSERT INTO chain_of_custody (
                    evidence_id, action_type, transferred_by, transferred_to,
                    location, reason, file_hash_at_event, notes, timestamp
                ) VALUES ($1, 'NEW_VERSION_CREATED', $2, $2, 'Forensic Laboratory', $3, $4, $5, NOW())
            `, [
                parent.id,
                userId,
                `Version ${nextVersion} Created (${req.file.originalname})`,
                fileHash,
                versionNotes || 'Enhanced / normalized digital evidence version'
            ]);

            await logAudit(userId, 'VAULT_VERSION_CREATED', 'digital_evidence', newVersion.id, req.ip);

            return res.status(201).json({
                success: true,
                message: `Version ${nextVersion} uploaded successfully`,
                newVersion
            });
        } catch (err) {
            console.error('uploadNewVersion error:', err);
            return res.status(500).json({ success: false, message: 'Version upload failed', error: err.message });
        }
    }
];

// ─── 9. Generate Forensic Chain-of-Custody Certificate / Report ───────────────
const generateCustodyReport = async (req, res) => {
    try {
        const { id } = req.params;

        const evRes = await pool.query(`
            SELECT de.*, c.case_number, c.title as case_title, u.name as uploader_name
            FROM digital_evidence de
            LEFT JOIN cases c ON de.case_id = c.id
            LEFT JOIN users u ON de.uploaded_by = u.id
            WHERE de.id = $1
        `, [id]);

        if (evRes.rows.length === 0) {
            return res.status(404).json({ success: false, message: 'Evidence not found' });
        }

        const ev = evRes.rows[0];

        const custodyRes = await pool.query(`
            SELECT coc.*, tb.name as officer_name, tt.name as recipient_name
            FROM chain_of_custody coc
            LEFT JOIN users tb ON coc.transferred_by = tb.id
            LEFT JOIN users tt ON coc.transferred_to = tt.id
            WHERE coc.evidence_id = $1
            ORDER BY coc.timestamp ASC
        `, [id]);

        const lines = [
            `========================================================================`,
            `           SENTINEL PRIME DIGITAL EVIDENCE VAULT (MODULE 7)            `,
            `             OFFICIAL FORENSIC CHAIN-OF-CUSTODY CERTIFICATE            `,
            `========================================================================`,
            ``,
            `EVIDENCE IDENTIFIER : ${ev.evidence_number}`,
            `TITLE               : ${ev.title}`,
            `ASSOCIATED CASE     : ${ev.case_number || 'Unassigned'} - ${ev.case_title || 'N/A'}`,
            `CATEGORY            : ${ev.category}`,
            `TAGS                : ${ev.tags || 'None'}`,
            `ORIGINAL FILE       : ${ev.file_name}`,
            `FILE SIZE           : ${(ev.file_size / 1024).toFixed(2)} KB`,
            `CRYPTOGRAPHIC HASH  : SHA-256: ${ev.file_hash}`,
            `CURRENT STATUS      : ${ev.custody_status}`,
            `ORIGINAL ACQUISITION: ${new Date(ev.uploaded_at).toUTCString()}`,
            `FIRST ACQUIRED BY   : ${ev.uploader_name || 'System Authorized Officer'}`,
            ``,
            `------------------------------------------------------------------------`,
            `                CHRONOLOGICAL CHAIN-OF-CUSTODY AUDIT LOG               `,
            `------------------------------------------------------------------------`,
            ``
        ];

        if (custodyRes.rows.length === 0) {
            lines.push(`(No custody transfers recorded)`);
        } else {
            custodyRes.rows.forEach((log, idx) => {
                lines.push(`[EVENT #${idx + 1}] - ${new Date(log.timestamp).toUTCString()}`);
                lines.push(`  Action      : ${log.action_type}`);
                lines.push(`  Officer     : ${log.officer_name || 'Unknown Officer'}`);
                if (log.recipient_name) lines.push(`  Transferred : To Officer ${log.recipient_name}`);
                lines.push(`  Location    : ${log.location}`);
                lines.push(`  Reason      : ${log.reason || 'N/A'}`);
                lines.push(`  Event Hash  : ${log.file_hash_at_event || ev.file_hash}`);
                if (log.notes) lines.push(`  Notes       : ${log.notes}`);
                lines.push(``);
            });
        }

        lines.push(`------------------------------------------------------------------------`);
        lines.push(`FORENSIC CERTIFICATION STATEMENT:`);
        lines.push(`This digital artifact has been acquired, cataloged, and cryptographically`);
        lines.push(`preserved in accordance with forensic evidence integrity protocols.`);
        lines.push(`Report Generated: ${new Date().toUTCString()}`);
        lines.push(`System          : Sentinel Prime Intelligence Platform v2.4`);
        lines.push(`========================================================================`);

        const reportText = lines.join('\n');
        res.header('Content-Type', 'text/plain');
        res.header('Content-Disposition', `attachment; filename="Chain_of_Custody_${ev.evidence_number}.txt"`);
        return res.send(reportText);
    } catch (err) {
        console.error('generateCustodyReport error:', err);
        return res.status(500).json({ success: false, message: 'Report generation failed', error: err.message });
    }
};

// ─── 10. Options for UI (Active Officers & Cases) ─────────────────────────────
const getVaultOptions = async (req, res) => {
    try {
        const [officers, casesList] = await Promise.all([
            pool.query(`SELECT id, name, email, role FROM users WHERE is_active = true ORDER BY name ASC`),
            pool.query(`SELECT id, case_number, title FROM cases WHERE is_deleted = false ORDER BY opened_at DESC`)
        ]);
        return res.json({
            success: true,
            officers: officers.rows,
            cases: casesList.rows
        });
    } catch (err) {
        console.error('getVaultOptions error:', err);
        return res.status(500).json({ success: false, message: 'Failed to fetch options', error: err.message });
    }
};

module.exports = {
    getEvidenceList,
    getVaultStats,
    uploadEvidence,
    getEvidenceDetails,
    downloadEvidenceFile,
    verifyIntegrity,
    transferCustody,
    uploadNewVersion,
    generateCustodyReport,
    getVaultOptions
};
