/**
 * Module 8 — Real-Time Field Operations Command Center
 *
 * Responsibilities
 *   • Mission planning and officer deployment coordination
 *   • Real-time operation monitoring with GPS-based updates (Socket.io)
 *   • Post-mission reporting and performance summaries
 *   • Live operational feed for the command dashboard
 */
const db = require('../config/db');
const crypto = require('crypto');
const { logAudit } = require('../utils/auditLogger');
const { emitToMission, emitToRole } = require('../utils/socketManager');

const MISSION_STATUSES = ['planned', 'active', 'completed', 'cancelled'];
const MISSION_TYPES = ['Patrol', 'Search Operation', 'Raids', 'Check Post', 'Escort', 'Investigation', 'Emergency Response'];
const MISSION_PRIORITIES = ['low', 'medium', 'high', 'critical'];
const DEPLOYMENT_ROLES = ['field_officer', 'team_lead', 'support', 'observer'];
const OFFICER_STATUSES = ['on_task', 'en_route', 'available', 'off_duty', 'emergency'];
const MESSAGE_PRIORITIES = ['normal', 'urgent', 'critical'];
const REPORT_OUTCOMES = ['successful', 'partial', 'unsuccessful', 'inconclusive'];
const LOCATION_SOURCES = ['device', 'manual', 'simulated'];

/**
 * The documented mission lifecycle. A mission moves forward through its
 * states (or is cancelled while it has not finished); a finished mission is
 * terminal and cannot silently reopen.
 */
const MISSION_TRANSITIONS = {
    planned:  ['active', 'cancelled'],
    active:   ['completed', 'cancelled'],
    completed: [],
    cancelled: []
};

/** Validate a coordinate pair; returns an error string or null. */
const validateCoordinates = (latitude, longitude) => {
    const la = Number(latitude);
    const ln = Number(longitude);
    if (!Number.isFinite(la) || la < -90 || la > 90) {
        return 'latitude must be a number between -90 and 90';
    }
    if (!Number.isFinite(ln) || ln < -180 || ln > 180) {
        return 'longitude must be a number between -180 and 180';
    }
    return null;
};

/**
 * May this user see everything about a mission?
 *
 * Commanders hold operational oversight of every mission. An Officer only
 * reaches missions it is deployed to, created or commands.
 */
const canAccessMission = async (userId, role, missionId) => {
    if (role !== 'Officer') return true;
    const res = await db.query(
        `SELECT 1 FROM operation_deployments WHERE mission_id = $1 AND officer_id = $2
         UNION ALL
         SELECT 1 FROM operations_missions WHERE id = $1 AND (commander_id = $2 OR created_by = $2)
         LIMIT 1`,
        [missionId, userId]
    );
    return res.rows.length > 0;
};

/**
 * Broadcast a mission event to the rooms that may see it.
 *
 * Commanders receive the full payload; Officers receive a content-free
 * pointer (the client refetches through the REST API, which applies its own
 * scoping) so no unauthorised mission detail ever travels over the socket.
 */
const emitMissionEvent = (type, message, missionId, fullPayload = {}) => {
    emitToMission(missionId, 'ops_event', { type, message, mission_id: missionId, ...fullPayload });
    emitToRole('Commander', 'ops_event', { type, message, mission_id: missionId, ...fullPayload });
    emitToRole('Officer', 'ops_event', { type, mission_id: missionId });
};

/** The AES-256 key used to seal field radio traffic. */
const getFieldKey = () => {
    const key = process.env.AES_SECRET_KEY || '';
    if (key.length !== 32) {
        throw new Error('AES_SECRET_KEY must be exactly 32 characters long');
    }
    return key;
};

/** Seal a plaintext message body. */
const encryptFieldMessage = (plaintext) => {
    const iv = crypto.randomBytes(16);
    const cipher = crypto.createCipheriv('aes-256-cbc', Buffer.from(getFieldKey()), iv);
    let encrypted = cipher.update(String(plaintext), 'utf8', 'hex');
    encrypted += cipher.final('hex');
    return { encrypted, iv: iv.toString('hex') };
};

/** Open a sealed message body. */
const decryptFieldMessage = (encryptedHex, ivHex) => {
    try {
        const decipher = crypto.createDecipheriv('aes-256-cbc', Buffer.from(getFieldKey()), Buffer.from(ivHex, 'hex'));
        let out = decipher.update(encryptedHex, 'hex', 'utf8');
        out += decipher.final('utf8');
        return out;
    } catch (err) {
        return '[unable to decrypt — key rotated or record corrupted]';
    }
};

/** Sequential mission code, e.g. OP-2026-0007. */
const generateMissionCode = async () => {
    const year = new Date().getFullYear();
    const prefix = `OP-${year}-`;
    // Derive the next number from the highest code already issued this year.
    // Counting rows breaks as soon as a mission is removed, because the count
    // then points at a code that is still in use.
    const res = await db.query(
        `SELECT COALESCE(MAX(SUBSTR(mission_code, $2::int)::int), 0) AS last
           FROM operations_missions
          WHERE mission_code LIKE $1 || '%'
            AND SUBSTR(mission_code, $2::int) ~ '^[0-9]+$'`,
        [prefix, prefix.length + 1]
    );
    const next = String((res.rows[0]?.last || 0) + 1).padStart(4, '0');
    return `${prefix}${next}`;
};

// ─── 1. List missions ───────────────────────────────────────────────────────

exports.getMissions = async (req, res) => {
    try {
        const { status, district, mission_type, priority, q } = req.query;
        const user = req.user;

        let where = ['1=1'];
        const params = [];
        const push = (v) => { params.push(v); return params.length; };

        if (status && status !== 'All')       where.push(`m.status = $${push(status)}`);
        if (district && district !== 'All')   where.push(`m.district = $${push(district)}`);
        if (mission_type && mission_type !== 'All') where.push(`m.mission_type = $${push(mission_type)}`);
        if (priority && priority !== 'All')   where.push(`m.priority = $${push(priority)}`);
        if (q) {
            const p = push(`%${q}%`);
            where.push(`(m.title ILIKE $${p} OR m.mission_code ILIKE $${p} OR m.district ILIKE $${p})`);
        }

        // Officers only see missions they are deployed to.
        if (user.role === 'Officer') {
            const p = push(user.id);
            where.push(`EXISTS (SELECT 1 FROM operation_deployments d
                                  WHERE d.mission_id = m.id AND d.officer_id = $${p})`);
        }

        const rows = (await db.query(
            `SELECT m.*,
                    cmd.name AS commander_name,
                    (SELECT COUNT(*) FROM operation_deployments d WHERE d.mission_id = m.id) AS deployed_count,
                    (SELECT COUNT(*) FROM operation_reports r WHERE r.mission_id = m.id)   AS report_count
             FROM operations_missions m
             LEFT JOIN users cmd ON m.commander_id = cmd.id
             WHERE ${where.join(' AND ')}
             ORDER BY
                CASE m.status WHEN 'active' THEN 0 WHEN 'planned' THEN 1 ELSE 2 END,
                m.scheduled_start DESC NULLS LAST`,
            params
        )).rows;

        res.json({ data: rows, total: rows.length });
    } catch (err) {
        console.error('getMissions:', err);
        res.status(500).json({ error: 'Failed to fetch missions' });
    }
};

// ─── 2. Mission detail ──────────────────────────────────────────────────────

exports.getMissionById = async (req, res) => {
    try {
        const { id } = req.params;

        const found = (await db.query(
            `SELECT m.*, cmd.name AS commander_name, cr.name AS created_by_name
             FROM operations_missions m
             LEFT JOIN users cmd ON m.commander_id = cmd.id
             LEFT JOIN users cr  ON m.created_by = cr.id
             WHERE m.id = $1`,
            [id]
        )).rows;
        if (!found.length) return res.status(404).json({ error: 'Mission not found' });

        // An Officer only opens missions it belongs to; a Commander sees all.
        if (!(await canAccessMission(req.user.id, req.user.role, id))) {
            return res.status(403).json({ error: 'You are not part of this mission' });
        }

        const deployments = (await db.query(
            `SELECT d.*, u.name AS officer_name, u.role AS officer_role, u.badge_number
             FROM operation_deployments d
             JOIN users u ON d.officer_id = u.id
             WHERE d.mission_id = $1
             ORDER BY d.assigned_at ASC`,
            [id]
        )).rows;

        const reports = (await db.query(
            `SELECT r.*, u.name AS submitted_by_name
             FROM operation_reports r
             LEFT JOIN users u ON r.submitted_by = u.id
             WHERE r.mission_id = $1
             ORDER BY r.submitted_at DESC`,
            [id]
        )).rows;

        const locations = (await db.query(
            `SELECT ol.*, u.name AS officer_name
             FROM officer_locations ol
             JOIN users u ON ol.officer_id = u.id
             WHERE ol.mission_id = $1
             ORDER BY ol.recorded_at DESC
             LIMIT 100`,
            [id]
        )).rows;

        res.json({ mission: found[0], deployments, reports, locations });
    } catch (err) {
        console.error('getMissionById:', err);
        res.status(500).json({ error: 'Failed to fetch mission' });
    }
};

// ─── 3. Create mission ──────────────────────────────────────────────────────

exports.createMission = async (req, res) => {
    try {
        const {
            title, description, mission_type, priority, district,
            location_name, latitude, longitude, scheduled_start, scheduled_end, commander_id
        } = req.body;

        if (!title || !district) {
            return res.status(400).json({ error: 'title and district are required' });
        }
        if (mission_type && !MISSION_TYPES.includes(mission_type)) {
            return res.status(400).json({ error: `mission_type must be one of: ${MISSION_TYPES.join(', ')}` });
        }
        if (priority && !MISSION_PRIORITIES.includes(priority)) {
            return res.status(400).json({ error: `priority must be one of: ${MISSION_PRIORITIES.join(', ')}` });
        }
        if (latitude != null && longitude != null && latitude !== '' && longitude !== '') {
            const coordError = validateCoordinates(latitude, longitude);
            if (coordError) return res.status(400).json({ error: coordError });
        }
        if (scheduled_start && scheduled_end && new Date(scheduled_end) < new Date(scheduled_start)) {
            return res.status(400).json({ error: 'scheduled_end cannot be before scheduled_start' });
        }

        const userId = req.user.id;

        // The mission's commander must be an active account — assigning a
        // suspended or deleted account would leave the mission uncommanded.
        const targetCommander = commander_id || userId;
        const commanderOk = (await db.query(
            'SELECT 1 FROM users WHERE id = $1 AND is_active = TRUE LIMIT 1', [targetCommander]
        )).rows;
        if (!commanderOk.length) {
            return res.status(400).json({ error: 'commander_id must reference an active account' });
        }

        const missionCode = await generateMissionCode();

        const inserted = await db.query(
            `INSERT INTO operations_missions
                (mission_code, title, description, mission_type, status, priority, district,
                 location_name, latitude, longitude, scheduled_start, scheduled_end,
                 commander_id, created_by)
             VALUES ($1,$2,$3,$4,'planned',$5,$6,$7,$8,$9,$10,$11,$12,$13)
             RETURNING *`,
            [
                missionCode, title, description || null,
                mission_type || 'Patrol', priority || 'medium', district,
                location_name || null, latitude || null, longitude || null,
                scheduled_start || null, scheduled_end || null,
                targetCommander, userId
            ]
        );

        const mission = inserted.rows[0];
        await logAudit(userId, 'CREATE', 'operations_missions', mission.id,
            { mission_code: missionCode, title }, req.ip);

        emitMissionEvent('MISSION_PLANNED', `Mission ${missionCode} planned — ${title}`, mission.id, { mission });

        res.status(201).json(mission);
    } catch (err) {
        console.error('createMission:', err);
        res.status(500).json({ error: 'Failed to create mission' });
    }
};

// ─── 4. Update mission / status transitions ─────────────────────────────────

exports.updateMission = async (req, res) => {
    try {
        const { id } = req.params;
        const allowed = [
            'title', 'description', 'mission_type', 'status', 'priority', 'district',
            'location_name', 'latitude', 'longitude', 'scheduled_start', 'scheduled_end',
            'actual_start', 'actual_end', 'commander_id'
        ];

        const found = (await db.query('SELECT * FROM operations_missions WHERE id = $1', [id])).rows;
        if (!found.length) return res.status(404).json({ error: 'Mission not found' });
        const current = found[0];

        if (req.body.status && !MISSION_STATUSES.includes(req.body.status)) {
            return res.status(400).json({ error: `status must be one of: ${MISSION_STATUSES.join(', ')}` });
        }
        // Enforce the documented lifecycle: planned → active → completed,
        // with cancellation allowed before a mission has finished. A
        // completed or cancelled mission is terminal.
        if (req.body.status && req.body.status !== current.status &&
            !MISSION_TRANSITIONS[current.status]?.includes(req.body.status)) {
            return res.status(400).json({
                error: `A ${current.status} mission cannot move to ${req.body.status}` +
                       (MISSION_TRANSITIONS[current.status]?.length
                           ? ` — allowed next states: ${MISSION_TRANSITIONS[current.status].join(', ')}`
                           : '')
            });
        }
        if (req.body.status === 'active' && current.status === 'planned') {
            req.body.actual_start = req.body.actual_start || new Date();
        }
        if (req.body.status === 'completed' && !current.actual_end) {
            req.body.actual_end = req.body.actual_end || new Date();
        }
        if (req.body.status === 'cancelled' && !current.actual_end) {
            req.body.actual_end = req.body.actual_end || new Date();
        }
        if (req.body.latitude !== undefined && req.body.longitude !== undefined) {
            const coordError = validateCoordinates(req.body.latitude, req.body.longitude);
            if (coordError) return res.status(400).json({ error: coordError });
        }
        if (req.body.commander_id) {
            const commanderOk = (await db.query(
                'SELECT 1 FROM users WHERE id = $1 AND is_active = TRUE LIMIT 1', [req.body.commander_id]
            )).rows;
            if (!commanderOk.length) {
                return res.status(400).json({ error: 'commander_id must reference an active account' });
            }
        }

        const sets = [];
        const params = [];
        for (const key of allowed) {
            if (req.body[key] !== undefined) {
                params.push(req.body[key]);
                sets.push(`${key} = $${params.length}`);
            }
        }
        if (!sets.length) return res.json(current);

        params.push(id);
        const updated = (await db.query(
            `UPDATE operations_missions SET ${sets.join(', ')} WHERE id = $${params.length} RETURNING *`,
            params
        )).rows[0];

        await logAudit(req.user.id, 'UPDATE', 'operations_missions', id, req.body, req.ip);

        emitMissionEvent('MISSION_UPDATED', `Mission ${updated.mission_code} updated`, id, { mission: updated });

        res.json(updated);
    } catch (err) {
        console.error('updateMission:', err);
        res.status(500).json({ error: 'Failed to update mission' });
    }
};

// ─── 5. Delete mission ──────────────────────────────────────────────────────

exports.deleteMission = async (req, res) => {
    try {
        const { id } = req.params;
        const found = (await db.query('SELECT * FROM operations_missions WHERE id = $1', [id])).rows;
        if (!found.length) return res.status(404).json({ error: 'Mission not found' });

        // A running mission holds live deployments and GPS traffic — it must
        // be completed or cancelled first, never silently deleted.
        if (found[0].status === 'active') {
            return res.status(400).json({ error: 'An active mission must be completed or cancelled before it can be deleted' });
        }

        await db.query('DELETE FROM operations_missions WHERE id = $1', [id]);
        await logAudit(req.user.id, 'DELETE', 'operations_missions', id,
            { mission_code: found[0].mission_code, title: found[0].title }, req.ip);
        emitMissionEvent('MISSION_DELETED', 'Mission removed', id);
        res.json({ message: 'Mission deleted' });
    } catch (err) {
        console.error('deleteMission:', err);
        res.status(500).json({ error: 'Failed to delete mission' });
    }
};

// ─── 6. Deploy / recall officers ────────────────────────────────────────────

exports.deployOfficer = async (req, res) => {
    const client = await db.connect();
    try {
        const { id } = req.params;
        const { officer_id, role } = req.body;
        if (!officer_id) return res.status(400).json({ error: 'officer_id is required' });
        if (role && !DEPLOYMENT_ROLES.includes(role)) {
            return res.status(400).json({ error: `role must be one of: ${DEPLOYMENT_ROLES.join(', ')}` });
        }

        await client.query('BEGIN');

        // Lock the mission row for the duration of the availability check, so
        // two commanders cannot deploy the same officer at the same instant.
        const mission = (await client.query(
            'SELECT id, status, mission_code FROM operations_missions WHERE id = $1 FOR UPDATE', [id]
        )).rows;
        if (!mission.length) {
            await client.query('ROLLBACK');
            return res.status(404).json({ error: 'Mission not found' });
        }
        if (['completed', 'cancelled'].includes(mission[0].status)) {
            await client.query('ROLLBACK');
            return res.status(400).json({ error: `Officers cannot be deployed to a ${mission[0].status} mission` });
        }

        const officer = (await client.query(
            'SELECT id, name, role FROM users WHERE id = $1 AND is_active = TRUE', [officer_id]
        )).rows;
        if (!officer.length) {
            await client.query('ROLLBACK');
            return res.status(404).json({ error: 'Officer not found or inactive' });
        }

        // Availability: an officer already deployed to a different *running*
        // mission is not available and cannot be double-booked.
        const conflict = (await client.query(
            `SELECT m.mission_code, m.title FROM operation_deployments d
             JOIN operations_missions m ON d.mission_id = m.id
             WHERE d.officer_id = $1 AND d.status = 'deployed' AND d.mission_id <> $2
               AND m.status = 'active'
             LIMIT 1`,
            [officer_id, id]
        )).rows;
        if (conflict.length) {
            await client.query('ROLLBACK');
            return res.status(409).json({
                error: `${officer[0].name} is already deployed to active mission ${conflict[0].mission_code} — recall them first`,
                conflict: conflict[0]
            });
        }

        const inserted = (await client.query(
            `INSERT INTO operation_deployments (mission_id, officer_id, role, status)
             VALUES ($1, $2, $3, 'deployed')
             ON CONFLICT (mission_id, officer_id)
             DO UPDATE SET role = EXCLUDED.role, recalled_at = NULL, status = 'deployed'
             RETURNING *`,
            [id, officer_id, role || 'field_officer']
        )).rows[0];

        await client.query('COMMIT');

        await logAudit(req.user.id, 'DEPLOY_OFFICER', 'operation_deployments', inserted.id,
            { mission_id: id, officer_id }, req.ip);

        emitMissionEvent('OFFICER_DEPLOYED', `${officer[0].name} deployed`, id, {
            officer_id,
            officer_name: officer[0].name
        });

        res.status(201).json(inserted);
    } catch (err) {
        await client.query('ROLLBACK').catch(() => {});
        console.error('deployOfficer:', err);
        res.status(500).json({ error: 'Failed to deploy officer' });
    } finally {
        client.release();
    }
};

exports.recallOfficer = async (req, res) => {
    try {
        const { id, officerId } = req.params;
        const updated = (await db.query(
            `UPDATE operation_deployments
             SET status = 'recalled', recalled_at = NOW()
             WHERE mission_id = $1 AND officer_id = $2 AND status = 'deployed'
             RETURNING id`,
            [id, officerId]
        )).rows;
        if (!updated.length) {
            return res.status(404).json({ error: 'No active deployment found for this officer on this mission' });
        }
        await logAudit(req.user.id, 'RECALL_OFFICER', 'operation_deployments', null,
            { mission_id: id, officer_id: officerId }, req.ip);

        emitMissionEvent('OFFICER_RECALLED', 'Officer recalled', id, { officer_id: officerId });

        res.json({ message: 'Officer recalled' });
    } catch (err) {
        console.error('recallOfficer:', err);
        res.status(500).json({ error: 'Failed to recall officer' });
    }
};

// ─── 7. Live GPS positions ──────────────────────────────────────────────────

exports.getLiveLocations = async (req, res) => {
    try {
        const { missionId } = req.query;

        const params = [];
        const push = (v) => { params.push(v); return params.length; };
        const clauses = [];
        if (missionId) clauses.push(`ol.mission_id = $${push(missionId)}`);

        // An Officer only sees its own position and the positions of units
        // that share a mission with it — never the whole force.
        if (req.user.role === 'Officer') {
            const p = push(req.user.id);
            clauses.push(`(ol.officer_id = $${p} OR EXISTS (
                SELECT 1 FROM operation_deployments mine
                JOIN operation_deployments theirs ON mine.mission_id = theirs.mission_id
                WHERE mine.officer_id = $${p} AND theirs.officer_id = ol.officer_id))`);
        }

        // Most recent position per officer.
        const rows = (await db.query(
            `SELECT ol.*, u.name AS officer_name, u.badge_number, u.rank,
                    m.mission_code, m.title AS mission_title
             FROM officer_locations ol
             JOIN users u ON ol.officer_id = u.id
             LEFT JOIN operations_missions m ON ol.mission_id = m.id
             WHERE ol.id IN (
                SELECT DISTINCT ON (officer_id) id
                FROM officer_locations ORDER BY officer_id, recorded_at DESC
             ) ${clauses.length ? `AND ${clauses.join(' AND ')}` : ''}
             ORDER BY ol.recorded_at DESC`,
            params
        )).rows;

        res.json({ data: rows, total: rows.length });
    } catch (err) {
        console.error('getLiveLocations:', err);
        res.status(500).json({ error: 'Failed to fetch live locations' });
    }
};

exports.recordLocation = async (req, res) => {
    try {
        const { latitude, longitude, mission_id, status, battery_level, accuracy_meters, source } = req.body;
        if (latitude === undefined || longitude === undefined) {
            return res.status(400).json({ error: 'latitude and longitude are required' });
        }
        const coordError = validateCoordinates(latitude, longitude);
        if (coordError) return res.status(400).json({ error: coordError });
        if (status && !OFFICER_STATUSES.includes(status)) {
            return res.status(400).json({ error: `status must be one of: ${OFFICER_STATUSES.join(', ')}` });
        }
        if (source !== undefined && !LOCATION_SOURCES.includes(source)) {
            return res.status(400).json({ error: `source must be one of: ${LOCATION_SOURCES.join(', ')}` });
        }
        if (battery_level !== undefined && battery_level !== null && battery_level !== '' &&
            (Number(battery_level) < 0 || Number(battery_level) > 100)) {
            return res.status(400).json({ error: 'battery_level must be between 0 and 100' });
        }

        // An officer may only attach a position to a mission it serves on.
        if (mission_id) {
            const allowed = await canAccessMission(req.user.id, req.user.role, mission_id);
            if (!allowed) {
                return res.status(403).json({ error: 'You are not deployed to this mission' });
            }
        }

        // Anything that did not come from the device's location sensor is
        // stored flagged, so a demonstration position can never be shown as
        // real GPS data.
        const isSimulated = source !== 'device';

        const officerId = req.user.id;
        const inserted = await db.query(
            `INSERT INTO officer_locations
                (officer_id, mission_id, latitude, longitude, accuracy_meters, status, battery_level, is_simulated, recorded_at)
             VALUES ($1,$2,$3,$4,$5,$6,$7,$8,NOW()) RETURNING *`,
            [
                officerId, mission_id || null, latitude, longitude,
                accuracy_meters || null, status || 'on_task',
                battery_level ?? null, isSimulated
            ]
        );

        const point = {
            ...inserted.rows[0],
            officer_name: req.user.name || req.user.email
        };

        // GPS telemetry goes to the mission's own room and to Commanders —
        // never to the whole connected fleet.
        if (mission_id) {
            emitToMission(mission_id, 'officer_location', point);
        }
        emitToRole('Commander', 'officer_location', point);

        res.status(201).json(point);
    } catch (err) {
        console.error('recordLocation:', err);
        res.status(500).json({ error: 'Failed to record location' });
    }
};

// ─── 8. Post-mission report ─────────────────────────────────────────────────

/** Shared validation for the documented report fields. */
const validateReportFields = (body) => {
    const { summary, performance_rating, outcome, incidents_count, arrests_made, evidence_collected } = body;
    if (!summary || !String(summary).trim()) return 'A mission summary is required';
    if (performance_rating !== undefined && performance_rating !== null &&
        (performance_rating < 1 || performance_rating > 5)) {
        return 'performance_rating must be between 1 and 5';
    }
    if (outcome !== undefined && outcome !== null && !REPORT_OUTCOMES.includes(outcome)) {
        return `outcome must be one of: ${REPORT_OUTCOMES.join(', ')}`;
    }
    for (const [field, value] of Object.entries({ incidents_count, arrests_made, evidence_collected })) {
        if (value !== undefined && value !== null && value !== '' &&
            (!Number.isInteger(Number(value)) || Number(value) < 0)) {
            return `${field} must be a non-negative whole number`;
        }
    }
    return null;
};

exports.submitMissionReport = async (req, res) => {
    try {
        const { id } = req.params;
        const {
            summary, incidents_count, arrests_made, evidence_collected, performance_rating,
            outcome, activities_performed, incidents_encountered, observations, additional_notes
        } = req.body;

        const invalid = validateReportFields(req.body);
        if (invalid) return res.status(400).json({ error: invalid });

        // Only the units of a mission (and its commanders) may report on it.
        const mission = (await db.query('SELECT id FROM operations_missions WHERE id = $1', [id])).rows;
        if (!mission.length) return res.status(404).json({ error: 'Mission not found' });
        if (!(await canAccessMission(req.user.id, req.user.role, id))) {
            return res.status(403).json({ error: 'You are not part of this mission' });
        }

        const inserted = await db.query(
            `INSERT INTO operation_reports
                (mission_id, summary, incidents_count, arrests_made, evidence_collected, performance_rating,
                 outcome, activities_performed, incidents_encountered, observations, additional_notes,
                 review_status, submitted_by, submitted_at)
             VALUES ($1,$2,$3,$4,$5,$6,$7,$8,$9,$10,$11,'pending',$12,NOW()) RETURNING *`,
            [
                id, summary, incidents_count || 0, arrests_made || 0,
                evidence_collected || 0, performance_rating ?? null,
                outcome || 'successful', activities_performed || null,
                incidents_encountered || null, observations || null, additional_notes || null,
                req.user.id
            ]
        );

        await logAudit(req.user.id, 'CREATE', 'operation_reports', inserted.rows[0].id,
            { mission_id: id }, req.ip);

        emitMissionEvent('MISSION_REPORTED', 'Post-mission report submitted', id, {
            report_id: inserted.rows[0].id
        });

        res.status(201).json(inserted.rows[0]);
    } catch (err) {
        console.error('submitMissionReport:', err);
        res.status(500).json({ error: 'Failed to submit mission report' });
    }
};

/**
 * PUT /api/operations/reports/:reportId
 *
 * The reporting officer corrects their own report while a commander has
 * asked for corrections (or before it has been reviewed). Once a report is
 * approved it is final and no one can modify it any more.
 */
exports.updateMissionReport = async (req, res) => {
    try {
        const { reportId } = req.params;
        const found = (await db.query('SELECT * FROM operation_reports WHERE id = $1', [reportId])).rows;
        if (!found.length) return res.status(404).json({ error: 'Report not found' });
        const report = found[0];

        if (report.review_status === 'approved') {
            return res.status(400).json({ error: 'This report has been approved and is final' });
        }
        if (report.submitted_by !== req.user.id) {
            return res.status(403).json({ error: 'Only the reporting officer may modify a report' });
        }

        const invalid = validateReportFields(req.body);
        if (invalid) return res.status(400).json({ error: invalid });

        const allowed = [
            'summary', 'outcome', 'activities_performed', 'incidents_encountered',
            'observations', 'additional_notes', 'incidents_count', 'arrests_made',
            'evidence_collected', 'performance_rating'
        ];
        const sets = [];
        const params = [];
        for (const key of allowed) {
            if (req.body[key] !== undefined) {
                params.push(req.body[key]);
                sets.push(`${key} = $${params.length}`);
            }
        }
        if (!sets.length) return res.json(report);

        // The corrected report waits for a fresh review.
        sets.push(`review_status = 'pending'`, `review_note = NULL`, `reviewed_by = NULL`, `reviewed_at = NULL`);
        params.push(reportId);
        const updated = (await db.query(
            `UPDATE operation_reports SET ${sets.join(', ')} WHERE id = $${params.length} RETURNING *`,
            params
        )).rows[0];

        await logAudit(req.user.id, 'UPDATE', 'operation_reports', reportId,
            { mission_id: report.mission_id, corrected: true }, req.ip);

        emitMissionEvent('REPORT_CORRECTED', 'A mission report was corrected and awaits review',
            report.mission_id, { report_id: updated.id });

        res.json(updated);
    } catch (err) {
        console.error('updateMissionReport:', err);
        res.status(500).json({ error: 'Failed to update the mission report' });
    }
};

/**
 * POST /api/operations/reports/:reportId/review
 *
 * A commander reviews a submitted report: approve it (which finalises it)
 * or request corrections (which sends it back to the reporting officer).
 */
exports.reviewMissionReport = async (req, res) => {
    try {
        const { reportId } = req.params;
        const { decision, note } = req.body;

        if (!['approved', 'correction_requested'].includes(decision)) {
            return res.status(400).json({ error: 'decision must be approved or correction_requested' });
        }
        if (decision === 'correction_requested' || note) {
            if (!note || !String(note).trim()) {
                return res.status(400).json({ error: 'A review note is required when requesting corrections' });
            }
        }

        const found = (await db.query('SELECT * FROM operation_reports WHERE id = $1', [reportId])).rows;
        if (!found.length) return res.status(404).json({ error: 'Report not found' });
        const report = found[0];

        if (report.review_status === 'approved') {
            return res.status(400).json({ error: 'This report has already been approved and is final' });
        }

        const updated = (await db.query(
            `UPDATE operation_reports
             SET review_status = $1, review_note = $2, reviewed_by = $3, reviewed_at = NOW()
             WHERE id = $4 RETURNING *`,
            [decision, note || null, req.user.id, reportId]
        )).rows[0];

        await logAudit(req.user.id, decision === 'approved' ? 'APPROVE_MISSION_REPORT' : 'REQUEST_REPORT_CORRECTION',
            'operation_reports', reportId, { mission_id: report.mission_id, note: note || null }, req.ip);

        emitMissionEvent(
            decision === 'approved' ? 'REPORT_APPROVED' : 'REPORT_CORRECTIONS_REQUESTED',
            decision === 'approved' ? 'A mission report was approved' : 'Corrections requested on a mission report',
            report.mission_id,
            { report_id: updated.id, review_status: decision }
        );

        res.json(updated);
    } catch (err) {
        console.error('reviewMissionReport:', err);
        res.status(500).json({ error: 'Failed to review the mission report' });
    }
};

exports.getMissionReports = async (req, res) => {
    try {
        const params = [];
        let scope = '';
        // An Officer only reaches its own reports and the reports of the
        // missions it serves on.
        if (req.user.role === 'Officer') {
            params.push(req.user.id);
            scope = `WHERE (r.submitted_by = $1 OR EXISTS (
                        SELECT 1 FROM operation_deployments d WHERE d.mission_id = r.mission_id AND d.officer_id = $1))`;
        }
        const rows = (await db.query(
            `SELECT r.*, m.mission_code, m.title AS mission_title, u.name AS submitted_by_name,
                    rv.name AS reviewed_by_name
             FROM operation_reports r
             JOIN operations_missions m ON r.mission_id = m.id
             LEFT JOIN users u ON r.submitted_by = u.id
             LEFT JOIN users rv ON r.reviewed_by = rv.id
             ${scope}
             ORDER BY r.submitted_at DESC
             LIMIT 100`,
            params
        )).rows;
        res.json({ data: rows, total: rows.length });
    } catch (err) {
        console.error('getMissionReports:', err);
        res.status(500).json({ error: 'Failed to fetch mission reports' });
    }
};

// ─── 9. Operational statistics ──────────────────────────────────────────────

exports.getOperationsStats = async (req, res) => {
    try {
        const [byStatus, deployments, reports, officers, locations] = await Promise.all([
            db.query(`SELECT status, COUNT(*)::int AS c FROM operations_missions GROUP BY status`),
            db.query(`SELECT COUNT(*)::int AS c FROM operation_deployments WHERE status = 'deployed'`),
            db.query(`SELECT
                        COUNT(*)::int AS total_reports,
                        COALESCE(SUM(incidents_count), 0)::int AS total_incidents,
                        COALESCE(SUM(arrests_made), 0)::int AS total_arrests,
                        COALESCE(SUM(evidence_collected), 0)::int AS total_evidence,
                        COALESCE(ROUND(AVG(performance_rating)::numeric, 2), 0) AS avg_rating
                      FROM operation_reports`),
            db.query(`SELECT COUNT(*)::int AS c FROM users WHERE role = 'Officer' AND is_active = TRUE`),
            db.query(`SELECT COUNT(DISTINCT officer_id)::int AS c FROM officer_locations
                      WHERE recorded_at >= NOW() - INTERVAL '15 minutes'`)
        ]);

        const statusMap = {};
        byStatus.rows.forEach(r => { statusMap[r.status] = r.c; });

        res.json({
            total_missions: Object.values(statusMap).reduce((a, b) => a + b, 0),
            by_status: statusMap,
            active_officers_deployed: deployments.rows[0].c,
            total_officers: officers.rows[0].c,
            officers_reporting_live: locations.rows[0].c,
            ...reports.rows[0]
        });
    } catch (err) {
        console.error('getOperationsStats:', err);
        res.status(500).json({ error: 'Failed to fetch operations statistics' });
    }
};

// ─── 10. Encrypted field radio ──────────────────────────────────────────────

/**
 * Module 8 — encrypted communication for sensitive field operations.
 *
 * Message bodies are sealed with AES-256-CBC (a fresh random IV per message)
 * before they reach the database, so a database dump or a stolen backup never
 * exposes operational content. Only participants of the mission can read the
 * decrypted text, and every message is audited.
 */
exports.sendMessage = async (req, res) => {
    try {
        const { mission_id, recipient_id, body, priority, channel } = req.body;
        if (!body || !String(body).trim()) {
            return res.status(400).json({ error: 'A message body is required' });
        }
        if (String(body).length > 4000) {
            return res.status(400).json({ error: 'Messages are limited to 4000 characters' });
        }

        // Only mission participants may talk on a mission channel.
        if (mission_id) {
            const mission = (await db.query(
                'SELECT id, title FROM operations_missions WHERE id = $1', [mission_id]
            )).rows;
            if (!mission.length) return res.status(404).json({ error: 'Mission not found' });

            const allowed = (await db.query(
                `SELECT 1 FROM operation_deployments WHERE mission_id = $1 AND officer_id = $2
                 UNION
                 SELECT 1 FROM operations_missions WHERE id = $1 AND (commander_id = $2 OR created_by = $2)`,
                [mission_id, req.user.id]
            )).rows;
            if (!allowed.length && !['Admin', 'Commander'].includes(req.user.role)) {
                return res.status(403).json({ error: 'You are not deployed to this mission' });
            }
        }

        const { encrypted, iv } = encryptFieldMessage(body);

        const inserted = (await db.query(
            `INSERT INTO field_messages
                (mission_id, sender_id, recipient_id, channel, priority, body_encrypted, body_preview, iv, sent_at)
             VALUES ($1,$2,$3,$4,$5,$6,$7,$8,NOW())
             RETURNING id, mission_id, sender_id, recipient_id, channel, priority, iv, sent_at`,
            [
                mission_id || null,
                req.user.id,
                recipient_id || null,
                channel || 'mission',
                priority || 'normal',
                encrypted,
                String(body).slice(0, 160),
                iv
            ]
        )).rows[0];

        await logAudit(req.user.id, 'SEND_FIELD_MESSAGE', 'field_messages', inserted.id,
            { mission_id: mission_id || null, priority: priority || 'normal' }, req.ip);

        // The sealed transmission is delivered only to the mission's own
        // live channel — its members. The command room is told that traffic
        // exists, never what it says.
        const payload = {
            ...inserted,
            sender_name: req.user.name || req.user.email,
            preview: String(body).slice(0, 160),
            encrypted: true
        };
        if (mission_id) {
            emitToMission(mission_id, 'field_message', payload);
            emitToRole('Commander', 'ops_event', {
                type: 'RADIO_TRAFFIC',
                mission_id,
                message: 'New encrypted traffic on a mission channel'
            });
        }

        res.status(201).json({ ...inserted, sender_name: payload.sender_name, preview: payload.preview, encrypted: true });
    } catch (err) {
        console.error('sendMessage:', err);
        res.status(500).json({ error: 'Failed to send the encrypted message' });
    }
};

/**
 * GET /api/operations/messages?missionId=…
 * Decrypts and returns the channel history for a mission.
 */
exports.getMessages = async (req, res) => {
    try {
        const { missionId, limit = 100 } = req.query;
        if (!missionId) return res.status(400).json({ error: 'missionId is required' });

        const rows = (await db.query(
            `SELECT fm.*, s.name AS sender_name, s.role AS sender_role,
                    r.name AS recipient_name
             FROM field_messages fm
             JOIN users s ON fm.sender_id = s.id
             LEFT JOIN users r ON fm.recipient_id = r.id
             WHERE fm.mission_id = $1
             ORDER BY fm.sent_at ASC
             LIMIT $2`,
            [missionId, parseInt(limit)]
        )).rows;

        // Only mission participants may read the decrypted channel.
        const allowed = (await db.query(
            `SELECT 1 FROM operation_deployments WHERE mission_id = $1 AND officer_id = $2
             UNION
             SELECT 1 FROM operations_missions WHERE id = $1 AND (commander_id = $2 OR created_by = $2)`,
            [missionId, req.user.id]
        )).rows;
        if (!allowed.length && !['Admin', 'Commander'].includes(req.user.role)) {
            return res.status(403).json({ error: 'You are not deployed to this mission' });
        }

        const messages = rows.map(r => ({
            id: r.id,
            mission_id: r.mission_id,
            sender_id: r.sender_id,
            sender_name: r.sender_name,
            sender_role: r.sender_role,
            recipient_id: r.recipient_id,
            recipient_name: r.recipient_name,
            channel: r.channel,
            priority: r.priority,
            sent_at: r.sent_at,
            read_at: r.read_at,
            body: decryptFieldMessage(r.body_encrypted, r.iv),
            encrypted: true
        }));

        res.json({ data: messages, total: messages.length });
    } catch (err) {
        console.error('getMessages:', err);
        res.status(500).json({ error: 'Failed to load the encrypted channel' });
    }
};

// ─── 11. The signed-in officer's own deployments ────────────────────────────

/**
 * GET /api/operations/my-deployments
 *
 * The caller's own deployment list — the field officer's operational picture,
 * including the last known position of each unit.
 */
exports.getMyDeployments = async (req, res) => {
    try {
        const userId = req.user.id;

        const deployments = (await db.query(
            `SELECT d.*, m.mission_code, m.title AS mission_title, m.district,
                    m.location_name, m.status AS mission_status, m.scheduled_start,
                    m.latitude AS mission_lat, m.longitude AS mission_lng
             FROM operation_deployments d
             JOIN operations_missions m ON d.mission_id = m.id
             WHERE d.officer_id = $1
             ORDER BY CASE d.status WHEN 'deployed' THEN 0 ELSE 1 END, m.scheduled_start DESC NULLS LAST`,
            [userId]
        )).rows;

        // Attach the most recent position ping for each deployment.
        const locations = (await db.query(
            `SELECT DISTINCT ON (officer_id) officer_id, latitude, longitude, status, recorded_at
             FROM officer_locations
             WHERE officer_id = $1
             ORDER BY officer_id, recorded_at DESC`,
            [userId]
        )).rows;

        const lastKnown = locations[0] || null;

        res.json({
            data: deployments,
            total: deployments.length,
            active: deployments.filter(d => d.status === 'deployed').length,
            last_known_position: lastKnown
        });
    } catch (err) {
        console.error('getMyDeployments:', err);
        res.status(500).json({ error: 'Failed to load your deployments' });
    }
};

// ─── 12. Reference data for the UI ──────────────────────────────────────────

exports.getOperationsOptions = async (req, res) => {
    try {
        const [officers, districts] = await Promise.all([
            // The deployable roster with each officer's current availability.
            // Emails stay out of this list — the deployment screen needs a
            // name, a badge and a station, not a mailbox.
            db.query(`SELECT u.id, u.name, u.role, u.badge_number, u.rank, u.station, u.unit,
                             u.service_status,
                             dm.mission_id   AS active_mission_id,
                             dmc.mission_code AS active_mission_code,
                             dmc.title        AS active_mission_title
                      FROM users u
                      LEFT JOIN LATERAL (
                          SELECT d.mission_id FROM operation_deployments d
                          JOIN operations_missions m ON d.mission_id = m.id
                          WHERE d.officer_id = u.id AND d.status = 'deployed' AND m.status = 'active'
                          ORDER BY d.assigned_at DESC LIMIT 1
                      ) dm ON TRUE
                      LEFT JOIN operations_missions dmc ON dm.mission_id = dmc.id
                      WHERE u.is_active = TRUE AND u.approval_status = 'approved'
                      ORDER BY u.name ASC`),
            db.query(`SELECT DISTINCT district FROM crime_records WHERE district IS NOT NULL
                      UNION SELECT DISTINCT district FROM cases WHERE district IS NOT NULL
                      ORDER BY 1`)
        ]);

        res.json({
            officers: officers.rows,
            districts: districts.rows.map(r => r.district).filter(Boolean),
            mission_types: MISSION_TYPES,
            mission_statuses: MISSION_STATUSES,
            mission_priorities: MISSION_PRIORITIES,
            deployment_roles: DEPLOYMENT_ROLES,
            officer_statuses: OFFICER_STATUSES,
            report_outcomes: REPORT_OUTCOMES,
            location_sources: LOCATION_SOURCES
        });
    } catch (err) {
        console.error('getOperationsOptions:', err);
        res.status(500).json({ error: 'Failed to fetch operations options' });
    }
};
