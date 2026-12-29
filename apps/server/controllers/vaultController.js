/**
 * Module 7 — Digital Evidence Vault
 *
 * Responsibilities
 *   • Secure acquisition of multimedia / document evidence
 *   • SHA-256 cryptographic integrity verification (tamper detection)
 *   • Append-only chain-of-custody ledger
 *   • Version control for derived / enhanced evidence
 *   • Forensic certificate export for legal submission
 */
const db = require('../config/db');
const fs = require('fs');
const path = require('path');
const {
    upload,
    hashFile,
    resolveVaultPath,
    EVIDENCE_CATEGORIES,
    CUSTODY_STATUSES
} = require('../config/storage');
const { logAudit } = require('../utils/auditLogger');
const { emitToCommand } = require('../utils/socketManager');
const pdf = require('../utils/pdfDocument');

// ─── helpers ────────────────────────────────────────────────────────────────

/** Next sequential evidence number, e.g. DEV-2026-0042. */
const generateEvidenceNumber = async () => {
    const year = new Date().getFullYear();
    const prefix = `DEV-${year}-`;
    // Highest number issued this year, not the row count: the count collides
    // with an existing number whenever a record has been removed.
    const res = await db.query(
        `SELECT COALESCE(MAX(SUBSTR(evidence_number, $2::int)::int), 0) AS last
           FROM digital_evidence
          WHERE evidence_number LIKE $1 || '%'
            AND SUBSTR(evidence_number, $2::int) ~ '^[0-9]+$'`,
        [prefix, prefix.length + 1]
    );
    const next = String((res.rows[0]?.last || 0) + 1).padStart(4, '0');
    return `${prefix}${next}`;
};

/** Append an entry to the chain-of-custody ledger. */
const recordCustody = async ({
    evidenceId,
    actionType,
    by = null,
    to = null,
    location = 'Central Digital Evidence Vault',
    reason = '',
    hash = null,
    notes = ''
}) => {
    await db.query(
        `INSERT INTO chain_of_custody
            (evidence_id, action_type, transferred_by, transferred_to, location, reason, file_hash_at_event, notes, timestamp)
         VALUES ($1, $2, $3, $4, $5, $6, $7, $8, NOW())`,
        [evidenceId, actionType, by, to, location, reason, hash, notes]
    );
};

// ─── 1. List evidence ───────────────────────────────────────────────────────

exports.getEvidenceList = async (req, res) => {
    try {
        const { search, category, status, caseId, tag, custody_status } = req.query;

        let query = `
            SELECT de.*,
                   c.case_id   AS case_number,
                   c.title     AS case_title,
                   u.name      AS uploader_name,
                   cust.name   AS custodian_name,
                   (SELECT COUNT(*) FROM digital_evidence v
                     WHERE v.parent_evidence_id = de.id) AS version_count,
                   (SELECT COUNT(*) FROM chain_of_custody coc
                     WHERE coc.evidence_id = de.id)      AS custody_events
            FROM digital_evidence de
            LEFT JOIN cases c    ON de.case_id = c.id
            LEFT JOIN users u    ON de.uploaded_by = u.id
            LEFT JOIN users cust ON de.current_custodian_id = cust.id
            WHERE de.is_deleted = FALSE AND de.parent_evidence_id IS NULL
        `;

        const params = [];
        const push = (v) => { params.push(v); return params.length; };

        if (search) {
            const p = push(`%${search}%`);
            query += ` AND (de.title ILIKE $${p} OR de.description ILIKE $${p}
                         OR de.evidence_number ILIKE $${p} OR de.tags ILIKE $${p}
                         OR c.case_id ILIKE $${p})`;
        }
        if (category && category !== 'All') {
            query += ` AND de.category = $${push(category)}`;
        }
        if (status && status !== 'All') {
            query += ` AND de.custody_status = $${push(status)}`;
        }
        if (custody_status && custody_status !== 'All') {
            query += ` AND de.custody_status = $${push(custody_status)}`;
        }
        if (caseId) {
            query += ` AND de.case_id = $${push(caseId)}`;
        }
        if (tag) {
            query += ` AND de.tags ILIKE $${push(`%${tag}%`)}`;
        }

        query += ' ORDER BY de.uploaded_at DESC';

        const rows = (await db.query(query, params)).rows;
        res.json({ data: rows, total: rows.length });
    } catch (err) {
        console.error('getEvidenceList:', err);
        res.status(500).json({ error: 'Failed to fetch evidence list' });
    }
};

// ─── 2. Vault statistics ────────────────────────────────────────────────────

exports.getVaultStats = async (req, res) => {
    try {
        const [total, byStatus, byCategory, size, integrity, custody] = await Promise.all([
            db.query('SELECT COUNT(*)::int AS c FROM digital_evidence WHERE is_deleted = FALSE'),
            db.query('SELECT custody_status, COUNT(*)::int AS c FROM digital_evidence WHERE is_deleted = FALSE GROUP BY custody_status'),
            db.query('SELECT category, COUNT(*)::int AS c FROM digital_evidence WHERE is_deleted = FALSE GROUP BY category'),
            db.query('SELECT COALESCE(SUM(file_size), 0)::bigint AS bytes FROM digital_evidence WHERE is_deleted = FALSE'),
            db.query('SELECT COUNT(*)::int AS c FROM digital_evidence WHERE is_deleted = FALSE AND file_hash IS NOT NULL'),
            // Every acquisition, access, transfer and verification lands in the
            // chain-of-custody ledger — this is its size.
            db.query('SELECT COUNT(*)::int AS c FROM chain_of_custody')
        ]);

        res.json({
            totalEvidence: total.rows[0].c,
            totalSizeBytes: Number(size.rows[0].bytes || 0),
            hashedItems: integrity.rows[0].c,
            custodyEvents: custody.rows[0].c,
            byStatus: byStatus.rows,
            byCategory: byCategory.rows
        });
    } catch (err) {
        console.error('getVaultStats:', err);
        res.status(500).json({ error: 'Failed to fetch vault statistics' });
    }
};

// ─── 3. Secure acquisition ──────────────────────────────────────────────────

exports.uploadEvidence = [
    upload.single('file'),
    async (req, res) => {
        try {
            if (!req.file) {
                return res.status(400).json({ error: 'An evidence file is required' });
            }
            const { title, description, category, caseId, tags, initialLocation } = req.body;
            if (!title) {
                return res.status(400).json({ error: 'Evidence title is required' });
            }
            if (category && !EVIDENCE_CATEGORIES.includes(category)) {
                return res.status(400).json({ error: `Category must be one of: ${EVIDENCE_CATEGORIES.join(', ')}` });
            }
            if (caseId) {
                const exists = await db.query('SELECT id FROM cases WHERE id = $1', [caseId]);
                if (!exists.rows.length) {
                    return res.status(400).json({ error: 'Linked case does not exist' });
                }
            }

            const userId = req.user.id;
            const fileHash = hashFile(req.file.path);
            const evidenceNumber = await generateEvidenceNumber();
            const relativePath = path.basename(req.file.path);
            const storedUrl = `/uploads/vault/${relativePath}`;

            const inserted = await db.query(
                `INSERT INTO digital_evidence
                    (evidence_number, case_id, title, description, category, tags,
                     file_path, file_url, file_name, file_size, file_type, file_hash,
                     version, custody_status, current_custodian_id, uploaded_by, uploaded_at)
                 VALUES ($1,$2,$3,$4,$5,$6,$7,$8,$9,$10,$11,$12,1,'In Vault',$13,$13,NOW())
                 RETURNING *`,
                [
                    evidenceNumber,
                    caseId || null,
                    title,
                    description || '',
                    category || 'General',
                    tags || '',
                    relativePath,
                    storedUrl,
                    req.file.originalname,
                    req.file.size,
                    req.file.mimetype,
                    fileHash,
                    userId
                ]
            );

            const evidence = inserted.rows[0];

            await recordCustody({
                evidenceId: evidence.id,
                actionType: 'SECURED_IN_VAULT',
                by: userId,
                location: initialLocation || 'Central Digital Evidence Vault',
                reason: 'Initial intake and cryptographic hashing',
                hash: fileHash,
                notes: 'Original evidence acquisition'
            });

            // Auto-link to the case when one was supplied.
            if (caseId) {
                await db.query(
                    `INSERT INTO case_evidence (case_id, evidence_id, linked_by)
                     VALUES ($1, $2, $3) ON CONFLICT DO NOTHING`,
                    [caseId, evidence.id, userId]
                );
            }

            await logAudit(userId, 'VAULT_EVIDENCE_UPLOADED', 'digital_evidence', evidence.id,
                { evidence_number: evidenceNumber, title, file_hash: fileHash }, req.ip);

            emitToCommand('vault_event', {
                type: 'EVIDENCE_ACQUIRED',
                message: `Evidence ${evidenceNumber} secured in vault`,
                evidence_id: evidence.id,
                title
            });

            res.status(201).json({ message: 'Evidence acquired and secured in the vault', evidence });
        } catch (err) {
            console.error('uploadEvidence:', err);
            res.status(500).json({ error: 'Evidence upload failed' });
        }
    }
];

// ─── 4. Evidence detail (versions + custody ledger) ────────────────────────

exports.getEvidenceDetails = async (req, res) => {
    try {
        const { id } = req.params;

        const found = (await db.query(
            `SELECT de.*,
                    c.case_id AS case_number,
                    c.title   AS case_title,
                    u.name    AS uploader_name,
                    cust.name AS custodian_name,
                    cust.email AS custodian_email
             FROM digital_evidence de
             LEFT JOIN cases c    ON de.case_id = c.id
             LEFT JOIN users u    ON de.uploaded_by = u.id
             LEFT JOIN users cust ON de.current_custodian_id = cust.id
             WHERE de.id = $1 AND de.is_deleted = FALSE`,
            [id]
        )).rows;

        if (!found.length) return res.status(404).json({ error: 'Evidence not found' });
        const evidence = found[0];

        const versions = (await db.query(
            `SELECT de.*, u.name AS uploader_name
             FROM digital_evidence de
             LEFT JOIN users u ON de.uploaded_by = u.id
             WHERE de.id = $1 OR de.parent_evidence_id = $1
             ORDER BY de.version ASC`,
            [id]
        )).rows;

        const chainOfCustody = (await db.query(
            `SELECT coc.*,
                    tb.name AS officer_name, tb.role AS officer_role,
                    tt.name AS recipient_name, tt.role AS recipient_role
             FROM chain_of_custody coc
             LEFT JOIN users tb ON coc.transferred_by = tb.id
             LEFT JOIN users tt ON coc.transferred_to = tt.id
             WHERE coc.evidence_id = $1
             ORDER BY coc.timestamp DESC`,
            [id]
        )).rows;

        // Every access to the record is itself an access event, so it lands
        // in the ledger — the trail covers viewing as well as downloading.
        await recordCustody({
            evidenceId: id,
            actionType: 'ACCESSED_VIEWED',
            by: req.user.id,
            location: 'Authorised Officer Terminal',
            reason: 'Evidence record opened by authorised personnel',
            hash: evidence.file_hash,
            notes: `Role: ${req.user.role}`
        });

        await logAudit(req.user.id, 'VAULT_EVIDENCE_VIEWED', 'digital_evidence', id, null, req.ip);

        res.json({ evidence, versions, chain_of_custody: chainOfCustody });
    } catch (err) {
        console.error('getEvidenceDetails:', err);
        res.status(500).json({ error: 'Failed to fetch evidence details' });
    }
};

// ─── 5. Download (audit logged) ─────────────────────────────────────────────

exports.downloadEvidenceFile = async (req, res) => {
    try {
        const { id } = req.params;

        const found = (await db.query(
            'SELECT * FROM digital_evidence WHERE id = $1 AND is_deleted = FALSE', [id]
        )).rows;
        if (!found.length) return res.status(404).json({ error: 'Evidence not found' });

        const evidence = found[0];
        const filePath = resolveVaultPath(evidence.file_path);
        if (!filePath || !fs.existsSync(filePath)) {
            return res.status(404).json({ error: 'File missing from secure storage' });
        }

        await recordCustody({
            evidenceId: evidence.id,
            actionType: 'ACCESSED_DOWNLOADED',
            by: req.user.id,
            location: 'Authorised Officer Terminal',
            reason: 'Authorised evidence download for analysis',
            hash: evidence.file_hash
        });

        await logAudit(req.user.id, 'VAULT_EVIDENCE_DOWNLOADED', 'digital_evidence', id, null, req.ip);

        // `sendFile` derives the response type from the randomised name the
        // vault stored the file under, which says nothing about what the file
        // actually is. The catalogue recorded the real MIME type at
        // acquisition, so declare that instead — a PDF evidence item then
        // arrives as `application/pdf` rather than `application/octet-stream`.
        const declaredType = String(evidence.file_type || '').trim();
        if (declaredType && declaredType !== 'application/octet-stream') {
            res.setHeader('Content-Type', declaredType);
        }

        // The original file name is what the officer recognises; `download`
        // percent-encodes it into Content-Disposition for us.
        const downloadAs = evidence.file_name || `${evidence.evidence_number}.bin`;
        res.download(filePath, downloadAs, (err) => {
            if (err && !res.headersSent) {
                console.error('downloadEvidenceFile:', err);
                res.status(500).json({ error: 'Evidence download failed' });
            }
        });
    } catch (err) {
        console.error('downloadEvidenceFile:', err);
        res.status(500).json({ error: 'Evidence download failed' });
    }
};

// ─── 6. SHA-256 integrity verification ──────────────────────────────────────

exports.verifyIntegrity = async (req, res) => {
    try {
        const { id } = req.params;

        const found = (await db.query(
            'SELECT * FROM digital_evidence WHERE id = $1 AND is_deleted = FALSE', [id]
        )).rows;
        if (!found.length) return res.status(404).json({ error: 'Evidence not found' });

        const evidence = found[0];
        const filePath = resolveVaultPath(evidence.file_path);
        if (!filePath || !fs.existsSync(filePath)) {
            return res.status(404).json({ error: 'Physical file is missing from vault storage' });
        }

        const liveHash = hashFile(filePath);
        const isIntact = String(liveHash).toLowerCase() === String(evidence.file_hash || '').toLowerCase();

        await recordCustody({
            evidenceId: evidence.id,
            actionType: 'INTEGRITY_VERIFIED',
            by: req.user.id,
            location: 'Forensic Integrity Monitor',
            reason: 'Cryptographic SHA-256 integrity check',
            hash: liveHash,
            notes: isIntact
                ? 'VERIFICATION PASSED: hash match confirmed'
                : 'CRITICAL: file hash mismatch detected — possible tampering'
        });

        await logAudit(req.user.id, 'VAULT_INTEGRITY_VERIFIED', 'digital_evidence', id,
            { is_intact: isIntact }, req.ip);

        if (!isIntact) {
            emitToCommand('vault_event', {
                type: 'INTEGRITY_BREACH',
                message: `Integrity failure detected on evidence ${evidence.evidence_number}`,
                evidence_id: evidence.id
            });
        }

        res.json({
            is_intact: isIntact,
            stored_hash: evidence.file_hash,
            live_hash: liveHash,
            algorithm: 'SHA-256',
            verified_at: new Date().toISOString()
        });
    } catch (err) {
        console.error('verifyIntegrity:', err);
        res.status(500).json({ error: 'Integrity verification failed' });
    }
};

// ─── 7. Chain of custody transfer ───────────────────────────────────────────

exports.transferCustody = async (req, res) => {
    try {
        const { id } = req.params;
        const { recipientId, newStatus, location, reason, notes } = req.body;

        if (!recipientId && !newStatus) {
            return res.status(400).json({ error: 'A recipient or a new custody status is required' });
        }
        if (newStatus && !CUSTODY_STATUSES.includes(newStatus)) {
            return res.status(400).json({ error: `Status must be one of: ${CUSTODY_STATUSES.join(', ')}` });
        }

        const found = (await db.query(
            'SELECT * FROM digital_evidence WHERE id = $1 AND is_deleted = FALSE', [id]
        )).rows;
        if (!found.length) return res.status(404).json({ error: 'Evidence not found' });
        const evidence = found[0];

        const actionType =
            newStatus === 'Submitted to Court' ? 'SUBMITTED_TO_COURT' :
            newStatus === 'In Forensic Lab'     ? 'SENT_TO_LAB' :
            newStatus === 'Checked Out'          ? 'CHECKED_OUT' :
            newStatus === 'Released'             ? 'RELEASED' :
            newStatus === 'Destroyed'            ? 'DESTROYED' : 'CUSTODY_TRANSFERRED';

        await db.query(
            `UPDATE digital_evidence
             SET current_custodian_id = COALESCE($1, current_custodian_id),
                 custody_status      = COALESCE($2, custody_status)
             WHERE id = $3`,
            [recipientId || null, newStatus || null, id]
        );

        await recordCustody({
            evidenceId: evidence.id,
            actionType,
            by: req.user.id,
            to: recipientId || null,
            location: location || 'Central Digital Evidence Vault',
            reason: reason || 'Official transfer of custody',
            hash: evidence.file_hash,
            notes: notes || ''
        });

        await logAudit(req.user.id, 'VAULT_CUSTODY_TRANSFERRED', 'digital_evidence', id,
            { recipientId: recipientId || null, newStatus: newStatus || null }, req.ip);

        emitToCommand('vault_event', {
            type: 'CUSTODY_TRANSFERRED',
            message: `Custody of ${evidence.evidence_number} transferred`,
            evidence_id: evidence.id
        });

        res.json({ message: 'Chain of custody updated' });
    } catch (err) {
        console.error('transferCustody:', err);
        res.status(500).json({ error: 'Custody transfer failed' });
    }
};

// ─── 8. Version control ─────────────────────────────────────────────────────

exports.uploadNewVersion = [
    upload.single('file'),
    async (req, res) => {
        try {
            const { id } = req.params;
            if (!req.file) return res.status(400).json({ error: 'A new version file is required' });

            const parent = (await db.query(
                'SELECT * FROM digital_evidence WHERE id = $1 AND is_deleted = FALSE', [id]
            )).rows;
            if (!parent.length) return res.status(404).json({ error: 'Parent evidence not found' });

            const p = parent[0];
            const { versionNotes, title } = req.body;

            const fileHash = hashFile(req.file.path);
            const nextVersion = (p.version || 1) + 1;
            const newNumber = `${p.evidence_number}-v${nextVersion}`;
            const relativePath = path.basename(req.file.path);
            const userId = req.user.id;

            const inserted = await db.query(
                `INSERT INTO digital_evidence
                    (evidence_number, case_id, title, description, category, tags,
                     file_path, file_url, file_name, file_size, file_type, file_hash,
                     version, parent_evidence_id, custody_status, current_custodian_id, uploaded_by, uploaded_at)
                 VALUES ($1,$2,$3,$4,$5,$6,$7,$8,$9,$10,$11,$12,$13,$14,$15,$16,$16,NOW())
                 RETURNING *`,
                [
                    newNumber,
                    p.case_id,
                    title || `${p.title} (v${nextVersion})`,
                    versionNotes ? `[Version ${nextVersion} notes] ${versionNotes}` : p.description,
                    p.category,
                    p.tags,
                    relativePath,
                    `/uploads/vault/${relativePath}`,
                    req.file.originalname,
                    req.file.size,
                    req.file.mimetype,
                    fileHash,
                    nextVersion,
                    p.id,
                    p.custody_status,
                    userId
                ]
            );

            await recordCustody({
                evidenceId: p.id,
                actionType: 'NEW_VERSION_CREATED',
                by: userId,
                location: 'Forensic Laboratory',
                reason: `Version ${nextVersion} created (${req.file.originalname})`,
                hash: fileHash,
                notes: versionNotes || 'Enhanced / normalised evidence version'
            });

            await logAudit(userId, 'VAULT_VERSION_CREATED', 'digital_evidence', inserted.rows[0].id,
                { parent_id: p.id, version: nextVersion }, req.ip);

            res.status(201).json({
                message: `Version ${nextVersion} uploaded`,
                version: inserted.rows[0]
            });
        } catch (err) {
            console.error('uploadNewVersion:', err);
            res.status(500).json({ error: 'Version upload failed' });
        }
    }
];

// ─── 9. Forensic chain-of-custody certificate ──────────────────────────────

/**
 * Render the certificate as a real PDF.
 *
 * The plain-text rendering below remains the API default because it is the
 * documented contract, but the UI downloads a `.pdf`, and a text file wearing
 * a PDF extension will not open in a PDF reader. This builds a genuine PDF
 * with the same content — identifiers, the sealed SHA-256 hash, the full
 * chronological ledger and the certification statement.
 */
const renderCertificatePdf = async ({ ev, ledger, generatedBy }) => {
    const doc = pdf.createDocument({
        title: `Chain of Custody Certificate ${ev.evidence_number}`,
        subject: 'Official forensic chain-of-custody certificate',
        author: 'Sentinel Prime Digital Evidence Vault'
    });

    const repeatHeader = (top) => pdf.drawHeader(doc, {
        title: `CHAIN-OF-CUSTODY CERTIFICATE - ${ev.evidence_number}`,
        subtitle: 'Sentinel Prime Digital Evidence Vault (Module 7) - continued'
    });

    let y = pdf.drawHeader(doc, {
        title: 'OFFICIAL FORENSIC CHAIN-OF-CUSTODY CERTIFICATE',
        subtitle: `Evidence ${ev.evidence_number}  -  issued by the Sentinel Prime Digital Evidence Vault (Module 7)`
    });

    y = pdf.sectionTitle(doc, 'Evidence identification', y);
    y = pdf.keyValueBlock(doc, [
        ['Evidence identifier', ev.evidence_number],
        ['Title', ev.title],
        ['Associated case', ev.case_number ? `${ev.case_number} - ${ev.case_title || ''}` : 'Unassigned'],
        ['Category', ev.category],
        ['Tags', ev.tags || 'None'],
        ['Original file', ev.file_name],
        ['File size', `${((ev.file_size || 0) / 1024).toFixed(2)} KB`],
        ['Current status', ev.custody_status],
        ['Original acquisition', new Date(ev.uploaded_at).toUTCString()],
        ['First acquired by', ev.uploader_name || 'System Authorised Officer']
    ], y);

    y = pdf.ensureSpace(doc, y, 90, repeatHeader);
    y = pdf.sectionTitle(doc, 'Cryptographic seal', y);

    // The sealed digest is the legally significant value, so it is printed in
    // full and in a monospaced face — never wrapped or abbreviated.
    const boxTop = y;
    doc.rect(pdf.PAGE.margin, boxTop, pdf.CONTENT_WIDTH, 52).fill(pdf.COLORS.accentSoft);
    doc.font('Helvetica-Bold').fontSize(8).fillColor(pdf.COLORS.accent);
    doc.text('SHA-256 DIGEST SEALED AT ACQUISITION', pdf.PAGE.margin + 10, boxTop + 8, {
        width: pdf.CONTENT_WIDTH - 20, lineBreak: false, characterSpacing: 0.5
    });
    doc.font('Courier-Bold').fontSize(9.5).fillColor(pdf.COLORS.ink);
    doc.text(String(ev.file_hash || 'not recorded'), pdf.PAGE.margin + 10, boxTop + 24, {
        width: pdf.CONTENT_WIDTH - 20, lineBreak: false
    });
    doc.font('Helvetica').fontSize(7.5).fillColor(pdf.COLORS.muted);
    doc.text(
        'Recomputed on demand by POST /api/vault/' + String(ev.id) + '/verify and compared to this value; the result is written to the custody ledger.',
        pdf.PAGE.margin + 10, boxTop + 39, { width: pdf.CONTENT_WIDTH - 20, lineBreak: false }
    );
    doc.fillColor(pdf.COLORS.ink);
    y = boxTop + 62;

    y = pdf.ensureSpace(doc, y, 90, repeatHeader);
    y = pdf.sectionTitle(doc, 'Chronological chain-of-custody audit log', y);

    const ledgerRows = ledger.map((log, idx) => ({
        n: String(idx + 1),
        when: new Date(log.timestamp).toUTCString().replace('GMT', 'UTC'),
        action: String(log.action_type || '').replace(/_/g, ' '),
        officer: log.officer_name || 'Unknown Officer',
        place: log.location || '-',
        reason: log.reason || '-',
        hash: String(log.file_hash_at_event || ev.file_hash || '').slice(0, 16)
    }));

    y = pdf.table(doc, [
        { key: 'n', label: '#', width: 22, align: 'center' },
        { key: 'when', label: 'Timestamp (UTC)', width: 104 },
        { key: 'action', label: 'Action', width: 92 },
        { key: 'officer', label: 'Officer', width: 78 },
        { key: 'place', label: 'Location', width: 70 },
        { key: 'reason', label: 'Reason', width: 76 },
        { key: 'hash', label: 'Event hash', width: 53 }
    ], ledgerRows, y, { fontSize: 7.5 });

    // Notes are free text and would make the table unreadable, so any event
    // that carries one is listed underneath in full.
    const withNotes = ledger.filter(l => l.notes);
    if (withNotes.length) {
        y = pdf.ensureSpace(doc, y, 60, repeatHeader);
        y = pdf.sectionTitle(doc, 'Recorded notes', y);
        y = pdf.keyValueBlock(doc, withNotes.map((log, i) => [
            `Event #${ledger.indexOf(log) + 1}`,
            log.notes
        ]), y, 70);
    }

    y = pdf.ensureSpace(doc, y, 120, repeatHeader);
    y = pdf.sectionTitle(doc, 'Forensic certification statement', y);
    const statement = [
        'This digital artifact has been acquired, catalogued and cryptographically preserved in accordance with',
        'forensic evidence integrity protocols. The SHA-256 digest shown above was computed over the original',
        'bytes at the moment of acquisition and is re-verified on demand; the append-only ledger records every',
        'access, transfer and verification that has touched this item.'
    ].join(' ');
    doc.font('Helvetica').fontSize(9).fillColor(pdf.COLORS.ink);
    doc.text(pdf.sanitize(statement), pdf.PAGE.margin, y, { width: pdf.CONTENT_WIDTH, lineGap: 3 });
    y = doc.y + 10;

    y = pdf.keyValueBlock(doc, [
        ['Report generated', new Date().toUTCString()],
        ['Generated by', generatedBy || 'System Authorised Officer'],
        ['Issuing system', 'Sentinel Prime Crime Intelligence Platform'],
        ['Verification endpoint', `GET /api/vault/${ev.id}/report?format=pdf`]
    ], y);

    pdf.stampFooter(doc, { note: `Evidence ${ev.evidence_number}` });
    return pdf.collect(doc);
};

exports.generateCustodyReport = async (req, res) => {
    try {
        const { id } = req.params;
        // `text` stays the default: it is the documented response of this
        // endpoint and the format the end-to-end suite asserts. The UI asks
        // for `pdf` explicitly so the downloaded file really is a PDF.
        const format = String(req.query.format || 'text').toLowerCase();

        const found = (await db.query(
            `SELECT de.*, c.case_id AS case_number, c.title AS case_title, u.name AS uploader_name
             FROM digital_evidence de
             LEFT JOIN cases c ON de.case_id = c.id
             LEFT JOIN users u ON de.uploaded_by = u.id
             WHERE de.id = $1`,
            [id]
        )).rows;
        if (!found.length) return res.status(404).json({ error: 'Evidence not found' });

        const ev = found[0];
        const ledger = (await db.query(
            `SELECT coc.*, tb.name AS officer_name, tt.name AS recipient_name
             FROM chain_of_custody coc
             LEFT JOIN users tb ON coc.transferred_by = tb.id
             LEFT JOIN users tt ON coc.transferred_to = tt.id
             WHERE coc.evidence_id = $1
             ORDER BY coc.timestamp ASC`,
            [id]
        )).rows;

        await logAudit(req.user.id, 'VAULT_CERTIFICATE_EXPORTED', 'digital_evidence', id,
            { format }, req.ip);

        if (format === 'pdf') {
            const bytes = await renderCertificatePdf({
                ev,
                ledger,
                generatedBy: req.user?.name || 'System Authorised Officer'
            });
            res.setHeader('Content-Type', 'application/pdf');
            res.setHeader('Content-Disposition',
                `attachment; filename="Chain_of_Custody_${ev.evidence_number}.pdf"`);
            res.setHeader('Content-Length', bytes.length);
            return res.end(bytes);
        }

        const lines = [
            '========================================================================',
            '           SENTINEL PRIME DIGITAL EVIDENCE VAULT (MODULE 7)           ',
            '             OFFICIAL FORENSIC CHAIN-OF-CUSTODY CERTIFICATE           ',
            '========================================================================',
            '',
            `EVIDENCE IDENTIFIER : ${ev.evidence_number}`,
            `TITLE               : ${ev.title}`,
            `ASSOCIATED CASE     : ${ev.case_number || 'Unassigned'} - ${ev.case_title || 'N/A'}`,
            `CATEGORY            : ${ev.category}`,
            `TAGS                : ${ev.tags || 'None'}`,
            `ORIGINAL FILE       : ${ev.file_name}`,
            `FILE SIZE           : ${((ev.file_size || 0) / 1024).toFixed(2)} KB`,
            `CRYPTOGRAPHIC HASH  : SHA-256: ${ev.file_hash}`,
            `CURRENT STATUS      : ${ev.custody_status}`,
            `ORIGINAL ACQUISITION: ${new Date(ev.uploaded_at).toUTCString()}`,
            `FIRST ACQUIRED BY   : ${ev.uploader_name || 'System Authorised Officer'}`,
            '',
            '------------------------------------------------------------------------',
            '                CHRONOLOGICAL CHAIN-OF-CUSTODY AUDIT LOG              ',
            '------------------------------------------------------------------------',
            ''
        ];

        if (!ledger.length) {
            lines.push('(No custody transfers recorded)');
        } else {
            ledger.forEach((log, idx) => {
                lines.push(`[EVENT #${idx + 1}] - ${new Date(log.timestamp).toUTCString()}`);
                lines.push(`  Action      : ${log.action_type}`);
                lines.push(`  Officer     : ${log.officer_name || 'Unknown Officer'}`);
                if (log.recipient_name) lines.push(`  Transferred : To Officer ${log.recipient_name}`);
                lines.push(`  Location    : ${log.location}`);
                lines.push(`  Reason      : ${log.reason || 'N/A'}`);
                lines.push(`  Event Hash  : ${log.file_hash_at_event || ev.file_hash}`);
                if (log.notes) lines.push(`  Notes       : ${log.notes}`);
                lines.push('');
            });
        }

        lines.push('------------------------------------------------------------------------');
        lines.push('FORENSIC CERTIFICATION STATEMENT:');
        lines.push('This digital artifact has been acquired, catalogued and cryptographically');
        lines.push('preserved in accordance with forensic evidence integrity protocols.');
        lines.push(`Report Generated : ${new Date().toUTCString()}`);
        lines.push('System           : Sentinel Prime Crime Intelligence Platform');
        lines.push('========================================================================');

        res.header('Content-Type', 'text/plain; charset=utf-8');
        res.header('Content-Disposition',
            `attachment; filename="Chain_of_Custody_${ev.evidence_number}.txt"`);
        res.send(lines.join('\n'));
    } catch (err) {
        console.error('generateCustodyReport:', err);
        res.status(500).json({ error: 'Certificate generation failed' });
    }
};

// ─── 10. UI options (officers + cases) ─────────────────────────────────────

exports.getVaultOptions = async (req, res) => {
    try {
        const [officers, casesList, categories] = await Promise.all([
            db.query(`SELECT id, name, email, role, badge_number, station
                      FROM users WHERE is_active = TRUE ORDER BY name ASC`),
            db.query(`SELECT id, case_id, title FROM cases
                      WHERE is_deleted = FALSE ORDER BY created_at DESC LIMIT 100`),
            Promise.resolve(EVIDENCE_CATEGORIES)
        ]);

        res.json({
            officers: officers.rows,
            cases: casesList.rows,
            categories,
            custody_statuses: CUSTODY_STATUSES
        });
    } catch (err) {
        console.error('getVaultOptions:', err);
        res.status(500).json({ error: 'Failed to fetch vault options' });
    }
};

// ─── 12. The caller's own submissions ───────────────────────────────────────

/**
 * GET /api/vault/mine
 *
 * The evidence the signed-in officer has submitted — the field officer's own
 * contribution trail.
 */
exports.getMyEvidence = async (req, res) => {
    try {
        const rows = (await db.query(
            `SELECT de.*, c.case_id AS case_number, c.title AS case_title,
                    (SELECT COUNT(*) FROM chain_of_custody coc
                      WHERE coc.evidence_id = de.id) AS custody_events
             FROM digital_evidence de
             LEFT JOIN cases c ON de.case_id = c.id
             WHERE de.uploaded_by = $1 AND de.is_deleted = FALSE
             ORDER BY de.uploaded_at DESC`,
            [req.user.id]
        )).rows;

        const bytes = rows.reduce((a, r) => a + Number(r.file_size || 0), 0);

        res.json({
            data: rows,
            total: rows.length,
            total_size_bytes: bytes
        });
    } catch (err) {
        console.error('getMyEvidence:', err);
        res.status(500).json({ error: 'Failed to load your evidence submissions' });
    }
};

// ─── 11. Soft delete ────────────────────────────────────────────────────────

exports.deleteEvidence = async (req, res) => {
    try {
        const { id } = req.params;
        const found = (await db.query(
            'SELECT * FROM digital_evidence WHERE id = $1 AND is_deleted = FALSE', [id]
        )).rows;
        if (!found.length) return res.status(404).json({ error: 'Evidence not found' });

        await db.query('UPDATE digital_evidence SET is_deleted = TRUE WHERE id = $1', [id]);
        await recordCustody({
            evidenceId: id,
            actionType: 'ARCHIVED',
            by: req.user.id,
            location: 'Central Digital Evidence Vault',
            reason: 'Evidence archived by authorised officer',
            hash: found[0].file_hash
        });

        await logAudit(req.user.id, 'VAULT_EVIDENCE_ARCHIVED', 'digital_evidence', id, null, req.ip);
        res.json({ message: 'Evidence archived' });
    } catch (err) {
        console.error('deleteEvidence:', err);
        res.status(500).json({ error: 'Failed to archive evidence' });
    }
};
