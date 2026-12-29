const db = require('../config/db');
const fs = require('fs');
const path = require('path');
const { generateCaseId } = require('../utils/caseIdGenerator');
const { logAudit } = require('../utils/auditLogger');
const { validateFIRPayload } = require('../utils/firValidator');
const { findCity } = require('../utils/pakistanLocations');
const {
    firUpload,
    hashFile,
    resolveVaultPath,
    categoryForMimetype
} = require('../config/storage');

const VALID_TRANSITIONS = {
    'Draft':        ['Open'],
    'Open':         ['Active'],
    'Active':       ['Under Review'],
    'Under Review': ['Closed', 'Active'],
    'Closed':       []
};

/**
 * A FIR is finalised once it enters legal review — from that point the
 * reporting officer may no longer edit it, and it may not be deleted.
 */
const FINALIZING_STATUSES = ['Under Review', 'Closed'];

async function addTimeline(caseId, eventType, description, performedBy) {
    await db.query(
        'INSERT INTO case_timeline (case_id, event_type, description, performed_by) VALUES ($1, $2, $3, $4) RETURNING id',
        [caseId, eventType, description, performedBy]
    );
}

/** Remove freshly written upload files — used when a submission is refused. */
const discardUploads = (files = []) => {
    files.forEach(f => {
        try { if (f && f.path) fs.unlinkSync(f.path); } catch (_) { /* already gone */ }
    });
};

/**
 * May the caller edit this FIR?
 *
 * An Officer edits only the FIRs they registered, and only while the
 * investigation is still at the reporting stage. A Commander directs every
 * investigation, but a closed FIR is beyond editing.
 */
const canEditCase = (user, c) => {
    if (!user) return false;
    if (c.is_finalized && user.role !== 'Commander') return false;
    if (user.role === 'Commander') return c.status !== 'Closed';
    if (user.role !== 'Officer') return false;
    if (Number(c.created_by) !== Number(user.id)) return false;
    return ['Open', 'Active'].includes(c.status) && !c.is_finalized;
};

/**
 * May the caller delete (archive) this FIR?
 *
 * Deletion is always a soft delete that stays in the audit trail. The
 * reporting officer may withdraw an FIR that nobody has started working on;
 * a Commander may archive any FIR that is not yet closed. A finalised FIR —
 * one that has entered legal review or been closed — is never deleted
 * without authorisation.
 */
const canDeleteCase = (user, c) => {
    if (!user) return false;
    if (c.is_finalized || c.status === 'Closed') return false;
    if (user.role === 'Commander') return true;
    if (user.role !== 'Officer') return false;
    return Number(c.created_by) === Number(user.id) && c.status === 'Open';
};

exports.getCases = async (req, res) => {
    try {
        const { status, crime_type, assigned_officer_id, district, date_from, date_to, q, page = 1, limit = 10 } = req.query;
        const user = req.user;
        let where = ['c.is_deleted = FALSE'];
        const params = [];

        if (user.role === 'Officer') {
            // An Officer sees the cases assigned to them *and* the FIRs they
            // registered themselves — a report must never vanish from the
            // officer's own screen the moment it is filed.
            params.push(user.id);
            const assignedParam = params.length;
            params.push(user.id);
            const linkedParam = params.length;
            params.push(user.id);
            const createdParam = params.length;
            where.push(`(c.assigned_officer_id = $${assignedParam} OR co.officer_id = $${linkedParam} OR c.created_by = $${createdParam})`);
        }
        if (q) {
            params.push(`%${q}%`);
            const qTitle = params.length;
            params.push(`%${q}%`);
            const qDesc = params.length;
            params.push(`%${q}%`);
            const qCaseId = params.length;
            params.push(`%${q}%`);
            where.push(`(c.title ILIKE $${qTitle} OR c.description ILIKE $${qDesc} OR c.case_id ILIKE $${qCaseId} OR c.complainant_name ILIKE $${params.length})`);
        }
        if (status)              { params.push(status); where.push(`c.status = $${params.length}`); }
        if (crime_type)          { params.push(crime_type); where.push(`c.crime_type = $${params.length}`); }
        if (assigned_officer_id) { params.push(assigned_officer_id); where.push(`c.assigned_officer_id = $${params.length}`); }
        if (district)            { params.push(`%${district}%`); where.push(`c.district ILIKE $${params.length}`); }
        if (date_from)           { params.push(date_from); where.push(`c.incident_date >= $${params.length}`); }
        if (date_to)             { params.push(date_to); where.push(`c.incident_date <= $${params.length}`); }

        const joinStr = `
            LEFT JOIN case_officers co ON co.case_id = c.id
            LEFT JOIN users u ON u.id = c.assigned_officer_id
            LEFT JOIN (SELECT case_id, COUNT(*) as milestone_total, SUM(CASE WHEN status = 'completed' THEN 1 ELSE 0 END) as milestone_completed FROM case_milestones GROUP BY case_id) ms ON ms.case_id = c.id
        `;
        const whereClause = `WHERE ${where.join(' AND ')}`;

        const countRes = (await db.query(`SELECT COUNT(DISTINCT c.id) as total FROM cases c ${joinStr} ${whereClause}`, params)).rows;
        const total = countRes[0].total;
        const offset = (parseInt(page) - 1) * parseInt(limit);

        const rows = (await db.query(
            `SELECT DISTINCT c.*, u.name as assigned_officer_name,
             COALESCE(ms.milestone_total, 0) as milestone_total,
             COALESCE(ms.milestone_completed, 0) as milestone_completed
             FROM cases c ${joinStr} ${whereClause} ORDER BY c.created_at DESC LIMIT $${params.length + 1} OFFSET $${params.length + 2}`,
            [...params, parseInt(limit), offset]
        )).rows;

        res.json({ data: rows, total, page: parseInt(page), totalPages: Math.ceil(total / limit) });
    } catch (err) {
        console.error('getCases:', err);
        res.status(500).json({ error: 'Failed to fetch cases' });
    }
};

/**
 * Is the caller working on this case?
 *
 * An Officer may only work on the cases assigned to them — and on the FIRs
 * they registered themselves. The Commander and the Analyst have oversight
 * of every case.
 */
const isAssignedTo = async (caseId, user) => {
    if (!user) return false;
    if (user.role === 'Commander' || user.role === 'Analyst') return true;
    const r = (await db.query(
        `SELECT 1 FROM cases c
         WHERE c.id = $1 AND (c.assigned_officer_id = $2
            OR c.created_by = $2
            OR EXISTS (SELECT 1 FROM case_officers co WHERE co.case_id = c.id AND co.officer_id = $2))
         LIMIT 1`,
        [caseId, user.id]
    )).rows;
    return r.length > 0;
};

exports.getCaseById = async (req, res) => {
    try {
        const { id } = req.params;
        const caseRes = (await db.query(
            `SELECT c.*, u.name as created_by_name, ao.name as assigned_officer_name
             FROM cases c LEFT JOIN users u ON u.id = c.created_by LEFT JOIN users ao ON ao.id = c.assigned_officer_id
             WHERE c.id = $1 AND c.is_deleted = FALSE`,
            [id]
        )).rows;
        if (!caseRes.length) return res.status(404).json({ error: 'Case not found' });

        // An Officer may only open a case assigned to them.
        if (req.user.role === 'Officer' && !(await isAssignedTo(id, req.user))) {
            return res.status(403).json({ error: 'This case is not assigned to you.' });
        }

        const officers = (await db.query(`SELECT co.*, u.name as officer_name, u.email, u.role as officer_role FROM case_officers co JOIN users u ON u.id = co.officer_id WHERE co.case_id = $1`, [id])).rows;
        const milestones = (await db.query('SELECT * FROM case_milestones WHERE case_id = $1 ORDER BY created_at ASC', [id])).rows;
        const evidenceItems = (await db.query(`SELECT ce.*, de.title as evidence_title, de.file_type, de.file_url, u.name as linked_by_name FROM case_evidence ce LEFT JOIN digital_evidence de ON de.id = ce.evidence_id LEFT JOIN users u ON u.id = ce.linked_by WHERE ce.case_id = $1`, [id])).rows;
        const timeline = (await db.query(`SELECT ct.*, u.name as performer_name FROM case_timeline ct LEFT JOIN users u ON u.id = ct.performed_by WHERE ct.case_id = $1 ORDER BY ct.timestamp ASC`, [id])).rows;
        const linked_criminals = (await db.query(`SELECT cc.*, c.name, c.cnic, c.photo_url, c.status, u.name as linked_by_name FROM case_criminals cc LEFT JOIN criminals c ON c.id = cc.criminal_id LEFT JOIN users u ON u.id = cc.linked_by WHERE cc.case_id = $1`, [id])).rows;
        const accused = (await db.query(
            `SELECT ca.*, u.name AS added_by_name FROM case_accused ca
             LEFT JOIN users u ON u.id = ca.created_by
             WHERE ca.case_id = $1 ORDER BY ca.id ASC`, [id])).rows;
        const witnesses = (await db.query(
            'SELECT * FROM case_witnesses WHERE case_id = $1 ORDER BY id ASC', [id])).rows;

        const userId = req.user?.id;
        if (userId) await db.query(`INSERT INTO audit_logs (user_id, action, table_name, record_id, new_value) VALUES ($1, 'VIEW', 'cases', $2, $3) RETURNING id`, [userId, id, JSON.stringify({ viewed_at: new Date() })]).catch(() => {});

        const record = caseRes[0];
        res.json({
            ...record,
            officers,
            milestones,
            evidence: evidenceItems,
            timeline,
            linked_criminals,
            accused,
            witnesses,
            // What this caller may do with the record — the client gates its
            // buttons on it; the server re-checks on every write.
            can_edit: canEditCase(req.user, record),
            can_delete: canDeleteCase(req.user, record)
        });
    } catch (err) {
        console.error('getCaseById:', err);
        res.status(500).json({ error: 'Failed to fetch case' });
    }
};

/**
 * POST /api/cases — register a FIR.
 *
 * The report is validated against the registration requirements before
 * anything is written: a cognizable offence, the material facts, a past
 * incident date, a Pakistani address whose city matches the province, a
 * genuine contact number and the applicant's CNIC. Persons involved and
 * witnesses are recorded in their own tables, and any supporting material
 * (documents, photographs, medical reports, CCTV or electronic records)
 * travels through the Digital Evidence Vault — each file is sealed with its
 * own SHA-256 hash and a chain-of-custody entry.
 *
 * Accepts JSON or multipart/form-data (when files travel with the report).
 */
exports.createCase = [
    firUpload.array('supporting_material', 10),
    async (req, res) => {
        const uploads = req.files || [];
        try {
            const body = req.body || {};
            const result = validateFIRPayload(body);
            if (!result.ok) {
                discardUploads(uploads);
                return res.status(400).json({
                    error: 'The FIR could not be registered — check the highlighted fields',
                    details: result.errors
                });
            }
            const fields = result.clean;

            const userId = req.user.id;
            const case_id = await generateCaseId(fields.district);

            // Default the coordinates to the selected city when the officer
            // did not pin the map, so the FIR still carries a real location.
            const cityPoint = findCity(fields.city);
            const incidentLat = fields.incident_lat ?? cityPoint?.latitude ?? null;
            const incidentLng = fields.incident_lng ?? cityPoint?.longitude ?? null;

            // An officer may only assign a case to themselves; assigning
            // another officer is a command decision taken afterwards.
            let assignedOfficerId = fields.assigned_officer_id || null;
            if (assignedOfficerId && req.user.role === 'Officer' && assignedOfficerId !== userId) {
                discardUploads(uploads);
                return res.status(403).json({ error: 'An Officer may only register a FIR in their own name — assignment is decided by a Commander' });
            }
            if (assignedOfficerId) {
                const officer = (await db.query('SELECT id FROM users WHERE id = $1 AND is_active = TRUE', [assignedOfficerId])).rows;
                if (!officer.length) {
                    discardUploads(uploads);
                    return res.status(400).json({ error: 'The assigned officer does not exist' });
                }
            }

            const result2 = await db.query(
                `INSERT INTO cases (case_id, title, complainant_name, complainant_contact, incident_date, incident_time,
                                    incident_location, incident_lat, incident_lng, crime_type, nature_of_offense,
                                    is_cognizable, province, city, district, description, applicant_cnic,
                                    accused_unknown, status, assigned_officer_id, created_by)
                 VALUES ($1,$2,$3,$4,$5,$6,$7,$8,$9,$10,$11,TRUE,$12,$13,$14,$15,$16,$17,'Open',$18,$19)
                 RETURNING *`,
                [
                    case_id, fields.title, fields.complainant_name, fields.complainant_contact,
                    fields.incident_date, fields.incident_time || null,
                    fields.incident_location, incidentLat, incidentLng,
                    fields.crime_type, fields.nature_of_offense || fields.crime_type,
                    fields.province, fields.city, fields.district,
                    fields.description, fields.applicant_cnic,
                    result.accusedUnknown, assignedOfficerId, userId
                ]
            );
            const record = result2.rows[0];
            const newId = record.id;

            if (assignedOfficerId) {
                await db.query('INSERT INTO case_officers (case_id, officer_id, role) VALUES ($1, $2, $3) RETURNING id', [newId, assignedOfficerId, 'lead_investigator']);
            }

            // ── Persons involved (the accused) ────────────────────────────
            for (const a of result.accused) {
                await db.query(
                    `INSERT INTO case_accused (case_id, name, cnic, address, physical_description, gender, relationship, created_by)
                     VALUES ($1,$2,$3,$4,$5,$6,$7,$8)`,
                    [newId, a.name, a.cnic, a.address, a.physical_description, a.gender, a.relationship, userId]
                );
            }

            // ── Witnesses ─────────────────────────────────────────────────
            for (const w of result.witnesses) {
                await db.query(
                    `INSERT INTO case_witnesses (case_id, name, cnic, phone, address, statement)
                     VALUES ($1,$2,$3,$4,$5,$6)`,
                    [newId, w.name, w.cnic, w.phone, w.address, w.statement]
                );
            }

            // ── Supporting material → the evidence vault ──────────────────
            const sealed = [];
            for (const file of uploads) {
                const fileHash = hashFile(file.path);
                const evidenceNumber = `${case_id}-SM-${String(sealed.length + 1).padStart(2, '0')}`;
                const relativePath = path.basename(file.path);
                const category = categoryForMimetype(file.mimetype);

                const ev = (await db.query(
                    `INSERT INTO digital_evidence
                        (evidence_number, case_id, title, description, category, tags,
                         file_path, file_url, file_name, file_size, file_type, file_hash,
                         version, custody_status, current_custodian_id, uploaded_by, uploaded_at)
                     VALUES ($1,$2,$3,$4,$5,$6,$7,$8,$9,$10,$11,$12,1,'In Vault',$13,$13,NOW())
                     RETURNING *`,
                    [
                        evidenceNumber, newId, file.originalname,
                        `Supporting material for FIR ${case_id}`,
                        category, 'fir-supporting-material',
                        relativePath, `/uploads/vault/${relativePath}`,
                        file.originalname, file.size, file.mimetype, fileHash,
                        userId
                    ]
                )).rows[0];

                await db.query(
                    `INSERT INTO chain_of_custody
                        (evidence_id, action_type, transferred_by, location, reason, file_hash_at_event, notes, timestamp)
                     VALUES ($1,'SECURED_IN_VAULT',$2,'Central Digital Evidence Vault',$3,$4,$5,NOW())`,
                    [ev.id, userId, `Filed with FIR ${case_id}`, fileHash, 'Supporting material submitted at registration']
                );
                await db.query(
                    'INSERT INTO case_evidence (case_id, evidence_id, linked_by) VALUES ($1, $2, $3) ON CONFLICT DO NOTHING',
                    [newId, ev.id, userId]
                );
                sealed.push({ id: ev.id, evidence_number: evidenceNumber, file_name: file.originalname, file_hash: fileHash });
            }

            const userRes = (await db.query('SELECT name FROM users WHERE id = $1', [userId])).rows;
            const userName = userRes[0]?.name || 'Unknown';
            await addTimeline(newId, 'case_created', `FIR registered by ${userName}`, userId);
            if (result.accusedUnknown) {
                await addTimeline(newId, 'accused_unknown', 'The accused could not be identified at the time of reporting', userId);
            }
            sealed.forEach(ev => {
                addTimeline(newId, 'supporting_material', `Supporting material filed: ${ev.file_name} (${ev.evidence_number})`, userId);
            });

            await logAudit(userId, 'CREATE', 'cases', newId, {
                case_id, title: fields.title, province: fields.province, city: fields.city,
                supporting_material: sealed.length
            }, req.ip);

            res.status(201).json({
                ...record,
                accused: result.accused,
                witnesses: result.witnesses,
                supporting_material: sealed
            });
        } catch (err) {
            discardUploads(uploads);
            console.error('createCase:', err);
            res.status(500).json({ error: 'Failed to register the FIR' });
        }
    }
];

/**
 * GET /api/cases/mine — the FIRs the caller registered.
 *
 * The "My Registered FIRs" record: every report this officer filed, kept in
 * the database so it survives sign-out and sign-in, with the flags that say
 * whether it may still be edited or withdrawn.
 */
exports.getMyFIRs = async (req, res) => {
    try {
        const { page = 1, limit = 20, status } = req.query;
        const params = [req.user.id];
        let where = 'WHERE c.created_by = $1 AND c.is_deleted = FALSE';
        if (status) {
            params.push(status);
            where += ` AND c.status = $${params.length}`;
        }

        const total = (await db.query(
            `SELECT COUNT(*)::int AS total FROM cases c ${where}`, params)).rows[0].total;
        const offset = (parseInt(page) - 1) * parseInt(limit);

        const rows = (await db.query(
            `SELECT c.*, u.name AS created_by_name, ao.name AS assigned_officer_name,
                    (SELECT COUNT(*)::int FROM case_accused ca WHERE ca.case_id = c.id)  AS accused_count,
                    (SELECT COUNT(*)::int FROM case_witnesses cw WHERE cw.case_id = c.id) AS witness_count,
                    (SELECT COUNT(*)::int FROM case_evidence ce WHERE ce.case_id = c.id)  AS material_count
             FROM cases c
             LEFT JOIN users u  ON u.id = c.created_by
             LEFT JOIN users ao ON ao.id = c.assigned_officer_id
             ${where}
             ORDER BY c.created_at DESC
             LIMIT $${params.length + 1} OFFSET $${params.length + 2}`,
            [...params, parseInt(limit), offset]
        )).rows.map(r => ({
            ...r,
            can_edit: canEditCase(req.user, r),
            can_delete: canDeleteCase(req.user, r)
        }));

        res.json({ data: rows, total, page: parseInt(page), totalPages: Math.ceil(total / limit) });
    } catch (err) {
        console.error('getMyFIRs:', err);
        res.status(500).json({ error: 'Failed to fetch your registered FIRs' });
    }
};

/**
 * PUT /api/cases/:id — edit a FIR the caller is allowed to edit.
 *
 * A reporting Officer may correct their own FIR while the investigation is
 * still at the reporting stage. A Commander may correct any FIR that has not
 * been closed. A finalised FIR is beyond editing; every change lands in the
 * case timeline and the audit log.
 */
exports.updateCase = [
    firUpload.array('supporting_material', 10),
    async (req, res) => {
        const uploads = req.files || [];
        try {
            const { id } = req.params;

            const found = (await db.query('SELECT * FROM cases WHERE id = $1 AND is_deleted = FALSE', [id])).rows;
            if (!found.length) {
                discardUploads(uploads);
                return res.status(404).json({ error: 'FIR not found' });
            }
            const current = found[0];

            if (!canEditCase(req.user, current)) {
                discardUploads(uploads);
                const mineOnly = req.user.role === 'Officer' && Number(current.created_by) !== Number(req.user.id);
                if (mineOnly) {
                    return res.status(403).json({ error: 'You may only edit the FIRs you registered yourself.' });
                }
                return res.status(403).json({
                    error: current.is_finalized || current.status === 'Closed'
                        ? 'This FIR has been finalised and can no longer be edited.'
                        : 'This FIR can no longer be edited at its current status.'
                });
            }

            // The edit re-validates every field that is present.
            const merged = { ...current, ...req.body };
            const result = validateFIRPayload(merged, { partial: true });
            if (!result.ok) {
                discardUploads(uploads);
                return res.status(400).json({ error: 'The FIR could not be updated — check the highlighted fields', details: result.errors });
            }
            const fields = result.clean;

            const sets = [];
            const params = [];
            const apply = (column, value) => {
                if (value === undefined) return;
                params.push(value);
                sets.push(`${column} = $${params.length}`);
            };
            apply('title', fields.title);
            apply('crime_type', fields.crime_type);
            apply('nature_of_offense', fields.nature_of_offense || fields.crime_type);
            apply('description', fields.description);
            apply('incident_date', fields.incident_date);
            apply('incident_time', fields.incident_time);
            apply('province', fields.province);
            apply('city', fields.city);
            apply('district', fields.district);
            apply('incident_location', fields.incident_location);
            apply('incident_lat', fields.incident_lat);
            apply('incident_lng', fields.incident_lng);
            apply('complainant_name', fields.complainant_name);
            apply('complainant_contact', fields.complainant_contact);
            apply('applicant_cnic', fields.applicant_cnic);

            // The persons involved and the witnesses are replaced wholesale —
            // the client always sends the full edited lists.
            if (req.body.accused !== undefined) {
                params.push(result.accusedUnknown);
                sets.push(`accused_unknown = $${params.length}`);
            }

            let updated = current;
            if (sets.length) {
                params.push(id);
                updated = (await db.query(
                    `UPDATE cases SET ${sets.join(', ')} WHERE id = $${params.length} RETURNING *`,
                    params
                )).rows[0];
            }

            if (req.body.accused !== undefined) {
                await db.query('DELETE FROM case_accused WHERE case_id = $1', [id]);
                for (const a of result.accused) {
                    await db.query(
                        `INSERT INTO case_accused (case_id, name, cnic, address, physical_description, gender, relationship, created_by)
                         VALUES ($1,$2,$3,$4,$5,$6,$7,$8)`,
                        [id, a.name, a.cnic, a.address, a.physical_description, a.gender, a.relationship, req.user.id]
                    );
                }
            }
            if (req.body.witnesses !== undefined) {
                await db.query('DELETE FROM case_witnesses WHERE case_id = $1', [id]);
                for (const w of result.witnesses) {
                    await db.query(
                        `INSERT INTO case_witnesses (case_id, name, cnic, phone, address, statement)
                         VALUES ($1,$2,$3,$4,$5,$6)`,
                        [id, w.name, w.cnic, w.phone, w.address, w.statement]
                    );
                }
            }

            // Any new supporting material joins the vault exactly as at
            // registration: hashed, sealed and logged.
            const sealed = [];
            for (const file of uploads) {
                const fileHash = hashFile(file.path);
                const evidenceNumber = `${current.case_id}-SM-${Date.now().toString(36).toUpperCase()}`;
                const relativePath = path.basename(file.path);
                const ev = (await db.query(
                    `INSERT INTO digital_evidence
                        (evidence_number, case_id, title, description, category, tags,
                         file_path, file_url, file_name, file_size, file_type, file_hash,
                         version, custody_status, current_custodian_id, uploaded_by, uploaded_at)
                     VALUES ($1,$2,$3,$4,$5,$6,$7,$8,$9,$10,$11,$12,1,'In Vault',$13,$13,NOW())
                     RETURNING *`,
                    [
                        evidenceNumber, id, file.originalname,
                        `Supporting material for FIR ${current.case_id}`,
                        categoryForMimetype(file.mimetype), 'fir-supporting-material',
                        relativePath, `/uploads/vault/${relativePath}`,
                        file.originalname, file.size, file.mimetype, fileHash, req.user.id
                    ]
                )).rows[0];
                await db.query(
                    `INSERT INTO chain_of_custody
                        (evidence_id, action_type, transferred_by, location, reason, file_hash_at_event, notes, timestamp)
                     VALUES ($1,'SECURED_IN_VAULT',$2,'Central Digital Evidence Vault',$3,$4,$5,NOW())`,
                    [ev.id, req.user.id, `Filed with FIR ${current.case_id}`, fileHash, 'Supporting material submitted during FIR edit']
                );
                await db.query(
                    'INSERT INTO case_evidence (case_id, evidence_id, linked_by) VALUES ($1, $2, $3) ON CONFLICT DO NOTHING',
                    [id, ev.id, req.user.id]
                );
                sealed.push({ id: ev.id, evidence_number: evidenceNumber, file_name: file.originalname, file_hash: fileHash });
            }

            await addTimeline(id, 'fir_edited', `FIR details updated by ${req.user.name || req.user.email}`, req.user.id);
            await logAudit(req.user.id, 'UPDATE', 'cases', id, {
                changed_fields: Object.keys(fields), supporting_material: sealed.length
            }, req.ip);

            const [accusedRows, witnessRows] = await Promise.all([
                db.query('SELECT * FROM case_accused WHERE case_id = $1 ORDER BY id ASC', [id]),
                db.query('SELECT * FROM case_witnesses WHERE case_id = $1 ORDER BY id ASC', [id])
            ]);

            res.json({
                ...updated,
                accused: accusedRows.rows,
                witnesses: witnessRows.rows,
                supporting_material: sealed,
                can_edit: canEditCase(req.user, updated),
                can_delete: canDeleteCase(req.user, updated)
            });
        } catch (err) {
            discardUploads(uploads);
            console.error('updateCase:', err);
            res.status(500).json({ error: 'Failed to update the FIR' });
        }
    }
];

/**
 * DELETE /api/cases/:id — withdraw a FIR (soft delete).
 *
 * The record is never destroyed: it is flagged as deleted and kept for the
 * audit trail. A reporting Officer may withdraw a FIR only while it is still
 * untouched ('Open'); a Commander may withdraw any FIR that has not been
 * closed. A finalised FIR requires authorisation and is refused here.
 */
exports.deleteCase = async (req, res) => {
    try {
        const { id } = req.params;

        const found = (await db.query('SELECT * FROM cases WHERE id = $1 AND is_deleted = FALSE', [id])).rows;
        if (!found.length) return res.status(404).json({ error: 'FIR not found' });
        const current = found[0];

        if (!canDeleteCase(req.user, current)) {
            if (current.is_finalized || current.status === 'Closed') {
                return res.status(403).json({
                    error: 'This FIR has been finalised — a finalised record cannot be deleted without authorisation. Contact an administrator.'
                });
            }
            const mineOnly = req.user.role === 'Officer' && Number(current.created_by) !== Number(req.user.id);
            if (mineOnly) {
                return res.status(403).json({ error: 'You may only delete the FIRs you registered yourself.' });
            }
            return res.status(403).json({
                error: `A reporting officer may only withdraw a FIR while its status is Open — this one is ${current.status}.`
            });
        }

        await db.query('UPDATE cases SET is_deleted = TRUE WHERE id = $1', [id]);
        await addTimeline(id, 'fir_withdrawn', `FIR withdrawn by ${req.user.name || req.user.email}`, req.user.id);
        await logAudit(req.user.id, 'SOFT_DELETE', 'cases', id, { case_id: current.case_id }, req.ip);

        res.json({ message: 'FIR withdrawn and archived in the audit trail' });
    } catch (err) {
        console.error('deleteCase:', err);
        res.status(500).json({ error: 'Failed to delete the FIR' });
    }
};

exports.updateCaseStatus = async (req, res) => {
    try {
        const { id } = req.params;
        const { status } = req.body;
        const userId = req.user.id;

        const caseRes = (await db.query('SELECT * FROM cases WHERE id = $1 AND is_deleted = FALSE', [id])).rows;
        if (!caseRes.length) return res.status(404).json({ error: 'Case not found' });
        const currentStatus = caseRes[0].status;

        // An Officer may only progress a case assigned to them.
        if (req.user.role === 'Officer' && !(await isAssignedTo(id, req.user))) {
            return res.status(403).json({ error: 'This case is not assigned to you.' });
        }

        // Closing a case is a command decision, not a field one.
        if (status === 'Closed' && req.user.role === 'Officer') {
            return res.status(403).json({
                error: 'Only a Commander can close a case.',
                required_permission: 'cases.close'
            });
        }

        const allowed = VALID_TRANSITIONS[currentStatus] || [];
        if (!allowed.includes(status)) {
            return res.status(400).json({ error: `Invalid status transition: ${currentStatus} → ${status}`, allowed_transitions: allowed });
        }

        const extra = [];
        if (status === 'Closed') extra.push('closed_at = NOW()');
        // A FIR that enters legal review is finalised: the reporting officer
        // can no longer edit it, and it can no longer be withdrawn.
        if (FINALIZING_STATUSES.includes(status)) {
            extra.push('is_finalized = TRUE', 'finalized_at = NOW()', `finalized_by = ${parseInt(userId, 10) || 'NULL'}`);
        }
        const extraFields = extra.length ? `, ${extra.join(', ')}` : '';
        await db.query(`UPDATE cases SET status = $1 ${extraFields} WHERE id = $2`, [status, id]);
        await addTimeline(id, 'status_change', `Status changed from ${currentStatus} to ${status}`, userId);
        await db.query(`INSERT INTO audit_logs (user_id, action, table_name, record_id, new_value) VALUES ($1, 'STATUS_CHANGE', 'cases', $2, $3) RETURNING id`, [userId, id, JSON.stringify({ from: currentStatus, to: status })]).catch(() => {});

        const updated = (await db.query('SELECT * FROM cases WHERE id = $1', [id])).rows;
        res.json(updated[0]);
    } catch (err) {
        console.error('updateCaseStatus:', err);
        res.status(500).json({ error: 'Failed to update case status' });
    }
};

exports.assignOfficer = async (req, res) => {
    try {
        const { id } = req.params;
        const { officer_id, role } = req.body;
        const userId = req.user.id;

        const existing = (await db.query('SELECT id FROM case_officers WHERE case_id = $1 AND officer_id = $2', [id, officer_id])).rows;
        if (existing.length > 0) return res.status(409).json({ error: 'Officer already assigned to this case' });

        await db.query('INSERT INTO case_officers (case_id, officer_id, role) VALUES ($1, $2, $3) RETURNING id', [id, officer_id, role || 'supporting']);

        const userRes = (await db.query('SELECT name FROM users WHERE id = $1', [officer_id])).rows;
        const officerName = userRes[0]?.name || `Officer #${officer_id}`;
        await addTimeline(id, 'officer_assigned', `Officer assigned: ${officerName} (${role || 'supporting'})`, userId);

        const officers = (await db.query(`SELECT co.*, u.name as officer_name, u.role as officer_role FROM case_officers co JOIN users u ON u.id = co.officer_id WHERE co.case_id = $1`, [id])).rows;
        res.json(officers);
    } catch (err) {
        console.error('assignOfficer:', err);
        res.status(500).json({ error: 'Failed to assign officer' });
    }
};

exports.removeOfficer = async (req, res) => {
    try {
        const { id, officerId } = req.params;
        const userId = req.user.id;
        const userRes = (await db.query('SELECT name FROM users WHERE id = $1', [officerId])).rows;
        const officerName = userRes[0]?.name || `Officer #${officerId}`;
        await db.query('DELETE FROM case_officers WHERE case_id = $1 AND officer_id = $2', [id, officerId]);
        await addTimeline(id, 'officer_removed', `Officer removed: ${officerName}`, userId);
        res.json({ message: 'Officer removed from case' });
    } catch (err) {
        console.error('removeOfficer:', err);
        res.status(500).json({ error: 'Failed to remove officer' });
    }
};

exports.addMilestone = async (req, res) => {
    try {
        const { id } = req.params;
        // An Officer may only work on a case assigned to them.
        if (req.user.role === 'Officer' && !(await isAssignedTo(id, req.user))) {
            return res.status(403).json({ error: 'This case is not assigned to you.' });
        }
        const { title, description, due_date } = req.body;
        const userId = req.user.id;
        if (!title) return res.status(400).json({ error: 'title is required' });

        const result = await db.query(
            'INSERT INTO case_milestones (case_id, title, description, due_date, added_by) VALUES ($1, $2, $3, $4, $5) RETURNING id',
            [id, title, description || null, due_date || null, userId]
        );
        await addTimeline(id, 'milestone_added', `Milestone added: ${title}`, userId);
        await db.query(`INSERT INTO audit_logs (user_id, action, table_name, record_id, new_value) VALUES ($1, 'ADD_MILESTONE', 'cases', $2, $3)`, [userId, id, JSON.stringify({ title })]).catch(() => {});

        const newMs = (await db.query('SELECT * FROM case_milestones WHERE id = $1', [result.rows[0].id])).rows;
        res.json(newMs[0]);
    } catch (err) {
        console.error('addMilestone:', err);
        res.status(500).json({ error: 'Failed to add milestone' });
    }
};

exports.updateMilestone = async (req, res) => {
    try {
        const { id, milestoneId } = req.params;
        const { status, description } = req.body;
        const userId = req.user.id;

        const oldRes = (await db.query('SELECT * FROM case_milestones WHERE id = $1', [milestoneId])).rows;
        if (!oldRes.length) return res.status(404).json({ error: 'Milestone not found' });
        const old = oldRes[0];

        const sets = [];
        const params = [];
        if (status !== undefined) { params.push(status); sets.push(`status = $${params.length}`); }
        if (description !== undefined) { params.push(description); sets.push(`description = $${params.length}`); }
        if (status === 'completed' && old.status !== 'completed') sets.push('completed_at = NOW()');
        if (!sets.length) return res.json(old);

        params.push(milestoneId);
        await db.query(`UPDATE case_milestones SET ${sets.join(', ')} WHERE id = $${params.length}`, params);
        if (status && status !== old.status) await addTimeline(id, 'milestone_updated', `Milestone "${old.title}" status changed to ${status}`, userId);

        const updated = (await db.query('SELECT * FROM case_milestones WHERE id = $1', [milestoneId])).rows;
        res.json(updated[0]);
    } catch (err) {
        console.error('updateMilestone:', err);
        res.status(500).json({ error: 'Failed to update milestone' });
    }
};

exports.linkEvidence = async (req, res) => {
    try {
        const { id } = req.params;
        // An Officer may only work on a case assigned to them.
        if (req.user.role === 'Officer' && !(await isAssignedTo(id, req.user))) {
            return res.status(403).json({ error: 'This case is not assigned to you.' });
        }
        // An Officer may only work on a case assigned to them.
        if (req.user.role === 'Officer' && !(await isAssignedTo(id, req.user))) {
            return res.status(403).json({ error: 'This case is not assigned to you.' });
        }
        let { evidence_id, title, file_url, file_type, description } = req.body;
        const userId = req.user.id;
        let evidence;

        if (!evidence_id) {
            if (!title || !file_url) return res.status(400).json({ error: 'title and file_url are required to create evidence' });
            const insRes = await db.query(
                'INSERT INTO digital_evidence (case_id, title, file_url, file_type, description, uploaded_by) VALUES ($1, $2, $3, $4, $5, $6) RETURNING *',
                [id, title, file_url, file_type || null, description || null, userId]
            );
            evidence = insRes.rows[0];
            evidence_id = evidence.id;
            await logAudit(userId, 'UPLOAD_EVIDENCE', 'digital_evidence', evidence_id, { title, case_id: id }, req.ip);
        } else {
            const evRes = await db.query('SELECT * FROM digital_evidence WHERE id = $1', [evidence_id]);
            if (!evRes.rows.length) return res.status(404).json({ error: 'Evidence item not found' });
            evidence = evRes.rows[0];
        }

        await db.query('INSERT INTO case_evidence (case_id, evidence_id, linked_by) VALUES ($1, $2, $3) RETURNING id', [id, evidence_id, userId]);
        await addTimeline(id, 'evidence_linked', `Evidence linked: ${evidence.title}`, userId);
        await logAudit(userId, 'LINK_EVIDENCE', 'cases', id, { evidence_id, title: evidence.title }, req.ip);

        res.json({ message: 'Evidence linked successfully', evidence });
    } catch (err) {
        console.error('linkEvidence:', err);
        res.status(500).json({ error: 'Failed to link evidence' });
    }
};

exports.linkCriminal = async (req, res) => {
    try {
        const { id } = req.params;
        // An Officer may only work on a case assigned to them.
        if (req.user.role === 'Officer' && !(await isAssignedTo(id, req.user))) {
            return res.status(403).json({ error: 'This case is not assigned to you.' });
        }
        const { criminal_id } = req.body;
        const userId = req.user.id;

        const crimRes = (await db.query('SELECT * FROM criminals WHERE id = $1', [criminal_id])).rows;
        if (!crimRes.length) return res.status(404).json({ error: 'Criminal not found' });
        const criminal = crimRes[0];

        const existing = (await db.query('SELECT id FROM case_criminals WHERE case_id = $1 AND criminal_id = $2', [id, criminal_id])).rows;
        if (existing.length > 0) return res.status(409).json({ error: 'Criminal already linked to this case' });

        await db.query('INSERT INTO case_criminals (case_id, criminal_id, linked_by) VALUES ($1, $2, $3) RETURNING id', [id, criminal_id, userId]);
        await addTimeline(id, 'criminal_linked', `Criminal linked: ${criminal.name} (CNIC: ${criminal.cnic})`, userId);
        await db.query(`INSERT INTO audit_logs (user_id, action, table_name, record_id, new_value) VALUES ($1, 'LINK_CRIMINAL', 'cases', $2, $3) RETURNING id`, [userId, id, JSON.stringify({ criminal_id, name: criminal.name })]).catch(() => {});

        res.json({ message: 'Criminal linked successfully', criminal });
    } catch (err) {
        console.error('linkCriminal:', err);
        res.status(500).json({ error: 'Failed to link criminal' });
    }
};

exports.getLinkedCriminals = async (req, res) => {
    try {
        const { id } = req.params;
        const criminals = (await db.query(`SELECT cc.*, c.name, c.cnic, c.photo_url, u.name as linked_by_name FROM case_criminals cc LEFT JOIN criminals c ON c.id = cc.criminal_id LEFT JOIN users u ON u.id = cc.linked_by WHERE cc.case_id = $1`, [id])).rows;
        res.json(criminals);
    } catch (err) {
        console.error('getLinkedCriminals:', err);
        res.status(500).json({ error: 'Failed to fetch linked criminals' });
    }
};

exports.getCaseTimeline = async (req, res) => {
    try {
        const { id } = req.params;
        const timeline = (await db.query(
            `SELECT ct.*, u.name as performer_name FROM case_timeline ct LEFT JOIN users u ON u.id = ct.performed_by WHERE ct.case_id = $1 ORDER BY ct.timestamp ASC`,
            [id]
        )).rows;
        res.json(timeline);
    } catch (err) {
        console.error('getCaseTimeline:', err);
        res.status(500).json({ error: 'Failed to fetch timeline' });
    }
};

exports.generateReport = async (req, res) => {
    try {
        const { id } = req.params;
        const { format } = req.query;

        const caseRes = (await db.query(
            `SELECT c.*, u.name as created_by_name, ao.name as assigned_officer_name FROM cases c LEFT JOIN users u ON u.id = c.created_by LEFT JOIN users ao ON ao.id = c.assigned_officer_id WHERE c.id = $1 AND c.is_deleted = FALSE`,
            [id]
        )).rows;
        if (!caseRes.length) return res.status(404).json({ error: 'Case not found' });
        const caseData = caseRes[0];

        const officers = (await db.query(`SELECT co.role, u.name FROM case_officers co JOIN users u ON u.id = co.officer_id WHERE co.case_id = $1`, [id])).rows;
        const milestones = (await db.query('SELECT * FROM case_milestones WHERE case_id = $1', [id])).rows;
        const { rows: [{ cnt }] }  = await db.query('SELECT COUNT(*) as cnt FROM case_evidence WHERE case_id = $1', [id]);
        const timeline = (await db.query(`SELECT ct.*, u.name as performer_name FROM case_timeline ct LEFT JOIN users u ON u.id = ct.performed_by WHERE ct.case_id = $1 ORDER BY ct.timestamp ASC`, [id])).rows;
        const accused = (await db.query('SELECT * FROM case_accused WHERE case_id = $1 ORDER BY id ASC', [id])).rows;
        const witnesses = (await db.query('SELECT * FROM case_witnesses WHERE case_id = $1 ORDER BY id ASC', [id])).rows;

        const completed = milestones.filter(m => m.status === 'completed').length;
        const report = {
            report_title: `Investigation Report - ${caseData.case_id}`,
            generated_at: new Date().toISOString(),
            generated_by: req.user?.name || 'System',
            case_summary: { case_id: caseData.case_id, title: caseData.title, status: caseData.status, crime_type: caseData.crime_type, district: caseData.district, province: caseData.province, city: caseData.city, incident_date: caseData.incident_date, incident_time: caseData.incident_time, applicant_cnic: caseData.applicant_cnic, is_finalized: caseData.is_finalized, created_at: caseData.created_at },
            complainant:  { name: caseData.complainant_name, contact: caseData.complainant_contact, cnic: caseData.applicant_cnic },
            material_facts: caseData.description,
            accused: accused.map(a => ({
                name: a.name || null,
                cnic: a.cnic || null,
                address: a.address || null,
                physical_description: a.physical_description || null
            })),
            accused_unknown: caseData.accused_unknown,
            witnesses: witnesses.map(w => ({ name: w.name, contact: w.phone, address: w.address })),
            assigned_officers: officers.map(o => ({ name: o.name, role: o.role })),
            milestones: { total: milestones.length, completed, pending: milestones.length - completed, list: milestones.map(m => ({ title: m.title, status: m.status, due_date: m.due_date, completed_at: m.completed_at })) },
            evidence_count: cnt,
            timeline: timeline.map(t => ({ event_type: t.event_type, description: t.description, timestamp: t.timestamp, performed_by: t.performer_name })),
            investigation_summary: `Case ${caseData.case_id} titled "${caseData.title}" was registered on ${new Date(caseData.created_at).toLocaleDateString()} in ${caseData.district} district. The incident, classified as ${caseData.crime_type}, occurred on ${new Date(caseData.incident_date).toLocaleDateString()} at ${caseData.incident_location || 'an undisclosed location'}. The case currently has a status of ${caseData.status} with ${officers.length} officer(s) assigned, ${completed} of ${milestones.length} milestones completed, and ${cnt} evidence item(s) linked.`
        };

        if (format === 'pdf') {
            const html = `<!DOCTYPE html><html><head><title>${report.report_title}</title><style>body{font-family:Arial,sans-serif;max-width:800px;margin:40px auto;color:#333;}h1{color:#1e3a5f;border-bottom:2px solid #1e3a5f;padding-bottom:10px;}h2{color:#2c5282;margin-top:30px;}table{width:100%;border-collapse:collapse;margin-top:10px;}td,th{border:1px solid #ddd;padding:8px;}th{background:#2c5282;color:white;}</style></head><body><h1>${report.report_title}</h1><p>Generated: ${new Date(report.generated_at).toLocaleString()} | By: ${report.generated_by}</p><h2>Case Summary</h2><table><tr><td><b>Case ID</b></td><td>${report.case_summary.case_id}</td><td><b>Status</b></td><td>${report.case_summary.status}</td></tr><tr><td><b>Crime Type</b></td><td>${report.case_summary.crime_type}</td><td><b>District</b></td><td>${report.case_summary.district}</td></tr></table><h2>Investigation Summary</h2><p>${report.investigation_summary}</p><h2>Timeline</h2>${report.timeline.map(t => `<p><b>${t.event_type}</b>: ${t.description} <i>(${new Date(t.timestamp).toLocaleString()} by ${t.performed_by || 'System'})</i></p>`).join('')}</body></html>`;
            return res.json({ ...report, html });
        }

        res.json(report);
    } catch (err) {
        console.error('generateReport:', err);
        res.status(500).json({ error: 'Failed to generate report' });
    }
};

exports.getCaseStats = async (req, res) => {
    try {
        const { rows: [{ total_cases }] } = await db.query('SELECT COUNT(*) as total_cases FROM cases WHERE is_deleted = FALSE');
        const statusRows = (await db.query(`SELECT status, COUNT(*) as count FROM cases WHERE is_deleted = FALSE GROUP BY status`)).rows;
        const by_status = { Draft: 0, Open: 0, Active: 0, 'Under Review': 0, Closed: 0 };
        statusRows.forEach(r => { by_status[r.status] = r.count; });

        const crimeRows = (await db.query(`SELECT crime_type, COUNT(*) as count FROM cases WHERE is_deleted = FALSE GROUP BY crime_type ORDER BY count DESC LIMIT 5`)).rows;
        const districtRows = (await db.query(`SELECT district, COUNT(*) as count FROM cases WHERE is_deleted = FALSE GROUP BY district ORDER BY count DESC LIMIT 5`)).rows;
        const { rows: [{ avg_resolution_days }] } = await db.query(`SELECT AVG(EXTRACT(EPOCH FROM (closed_at - created_at)) / 86400) as avg_resolution_days FROM cases WHERE closed_at IS NOT NULL AND is_deleted = FALSE`);
        const { rows: [{ cases_this_week }] }  = await db.query(`SELECT COUNT(*)::int as cases_this_week FROM cases WHERE is_deleted = FALSE AND created_at >= NOW() - INTERVAL '7 days'`);
        const { rows: [{ cases_this_month }] } = await db.query(`SELECT COUNT(*)::int as cases_this_month FROM cases WHERE is_deleted = FALSE AND created_at >= NOW() - INTERVAL '30 days'`);
        const openByOfficer = (await db.query(`SELECT u.name as officer_name, COUNT(c.id) as count FROM cases c JOIN users u ON c.assigned_officer_id = u.id WHERE c.status IN ('Open','Active') AND c.is_deleted = FALSE GROUP BY c.assigned_officer_id, u.name ORDER BY count DESC LIMIT 5`)).rows;

        res.json({ total_cases, by_status, by_crime_type: crimeRows, by_district: districtRows, avg_resolution_days: parseFloat(avg_resolution_days || 0).toFixed(1), cases_this_week, cases_this_month, open_cases_by_officer: openByOfficer });
    } catch (err) {
        console.error('getCaseStats:', err);
        res.status(500).json({ error: 'Failed to fetch case stats' });
    }
};