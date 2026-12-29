/**
 * Module 9 — Personnel & Resource Management: officer profiles.
 *
 * Officer profiles are the existing registered accounts (`users`) — this
 * module never creates a second identity system. It adds the documented
 * profile management on top: service-record tracking, permitted-field
 * updates with history, and the factual metrics the evaluation dashboard
 * shows. Passwords, hashes and tokens are never part of a profile response.
 */
const db = require('../config/db');
const { logAudit } = require('../utils/auditLogger');

const SERVICE_STATUSES = ['active', 'on_leave', 'suspended', 'retired'];
const SERVICE_RECORD_TYPES = [
    'joining', 'rank_change', 'assignment', 'training',
    'award', 'discipline', 'transfer', 'note'
];

/** Columns an authorised manager may update on a profile. */
const EDITABLE_PROFILE_FIELDS = [
    'name', 'phone', 'rank', 'station', 'unit', 'badge_number', 'joining_date', 'service_status'
];

/** yyyy-mm-dd check for the date fields. */
const isDate = (v) => /^\d{4}-\d{2}-\d{2}$/.test(String(v));

/** Profile columns shared by every response — never the credentials. */
const PROFILE_COLUMNS = `
    u.id, u.name, u.email, u.role, u.badge_number, u.phone, u.rank, u.station, u.unit,
    u.joining_date, u.service_status, u.is_active, u.last_login, u.created_at`;

// ─── 1. Officer list ────────────────────────────────────────────────────────

exports.listOfficers = async (req, res) => {
    try {
        const { q, service_status, unit, rank, role } = req.query;

        const where = ['1=1'];
        const params = [];
        const push = (v) => { params.push(v); return params.length; };

        // Field personnel by default; a caller may narrow to one role.
        if (role) where.push(`u.role = $${push(role)}`);
        else where.push(`u.role IN ('Officer', 'Commander')`);

        if (service_status && service_status !== 'All') {
            where.push(`u.service_status = $${push(service_status)}`);
        }
        if (unit && unit !== 'All') where.push(`u.unit = $${push(unit)}`);
        if (rank && rank !== 'All') where.push(`u.rank = $${push(rank)}`);
        if (q) {
            const p = push(`%${q}%`);
            where.push(`(u.name ILIKE $${p} OR u.badge_number ILIKE $${p} OR u.unit ILIKE $${p})`);
        }

        const rows = (await db.query(
            `SELECT ${PROFILE_COLUMNS},
                    (SELECT COUNT(*) FROM operation_deployments d
                      JOIN operations_missions m ON d.mission_id = m.id
                      WHERE d.officer_id = u.id AND d.status = 'deployed' AND m.status = 'active')::int AS active_deployments,
                    (SELECT COUNT(*) FROM duty_rosters dr
                      WHERE dr.officer_id = u.id AND dr.status <> 'cancelled'
                        AND dr.shift_date >= CURRENT_DATE)::int AS upcoming_shifts,
                    (SELECT COUNT(*) FROM resource_allocations ra
                      WHERE ra.allocated_to_officer_id = u.id AND ra.status = 'active')::int AS held_resources,
                    (SELECT COUNT(*) FROM officer_service_records sr WHERE sr.officer_id = u.id)::int AS service_record_count
             FROM users u
             WHERE ${where.join(' AND ')}
             ORDER BY u.name ASC`,
            params
        )).rows;

        res.json({ data: rows, total: rows.length });
    } catch (err) {
        console.error('listOfficers:', err);
        res.status(500).json({ error: 'Failed to fetch officer profiles' });
    }
};

// ─── 2. A single officer profile with its service history ──────────────────

exports.getOfficerProfile = async (req, res) => {
    try {
        const { id } = req.params;

        const profile = (await db.query(
            `SELECT ${PROFILE_COLUMNS}
             FROM users u WHERE u.id = $1 AND u.role IN ('Officer', 'Commander')`,
            [id]
        )).rows;
        if (!profile.length) return res.status(404).json({ error: 'Officer profile not found' });

        const [serviceRecords, deployments, shifts, allocations] = await Promise.all([
            db.query(
                `SELECT sr.*, rec.name AS recorded_by_name
                 FROM officer_service_records sr
                 LEFT JOIN users rec ON sr.recorded_by = rec.id
                 WHERE sr.officer_id = $1
                 ORDER BY COALESCE(sr.effective_date, sr.created_at::date) DESC, sr.id DESC`,
                [id]
            ),
            db.query(
                `SELECT d.id, d.role, d.status, d.assigned_at, d.recalled_at,
                        m.id AS mission_id, m.mission_code, m.title AS mission_title, m.status AS mission_status
                 FROM operation_deployments d
                 JOIN operations_missions m ON d.mission_id = m.id
                 WHERE d.officer_id = $1
                 ORDER BY d.assigned_at DESC
                 LIMIT 50`,
                [id]
            ),
            db.query(
                `SELECT *, CASE
                    WHEN status = 'cancelled' THEN 'cancelled'
                    WHEN status = 'completed' THEN 'completed'
                    WHEN (shift_date + start_time) > NOW() THEN 'upcoming'
                    WHEN (shift_date + end_time + CASE WHEN end_time <= start_time THEN INTERVAL '1 day' ELSE INTERVAL '0 day' END) <= NOW() THEN 'completed'
                    ELSE 'active' END AS effective_status
                 FROM duty_rosters WHERE officer_id = $1
                 ORDER BY shift_date DESC, start_time DESC
                 LIMIT 30`,
                [id]
            ),
            db.query(
                `SELECT ra.*, r.name AS resource_name, r.resource_code, r.resource_type
                 FROM resource_allocations ra
                 JOIN resources r ON ra.resource_id = r.id
                 WHERE ra.allocated_to_officer_id = $1
                 ORDER BY ra.allocated_at DESC
                 LIMIT 30`,
                [id]
            )
        ]);

        res.json({
            profile: profile[0],
            service_records: serviceRecords.rows,
            deployments: deployments.rows,
            shifts: shifts.rows,
            allocations: allocations.rows
        });
    } catch (err) {
        console.error('getOfficerProfile:', err);
        res.status(500).json({ error: 'Failed to fetch the officer profile' });
    }
};

// ─── 3. Update the permitted profile fields ────────────────────────────────

exports.updateOfficerProfile = async (req, res) => {
    try {
        const { id } = req.params;

        const current = (await db.query(
            'SELECT id, name, rank, badge_number, service_status FROM users WHERE id = $1 AND role IN (\'Officer\', \'Commander\')',
            [id]
        )).rows;
        if (!current.length) return res.status(404).json({ error: 'Officer profile not found' });

        if (req.body.service_status && !SERVICE_STATUSES.includes(req.body.service_status)) {
            return res.status(400).json({ error: `service_status must be one of: ${SERVICE_STATUSES.join(', ')}` });
        }
        if (req.body.joining_date && !isDate(req.body.joining_date)) {
            return res.status(400).json({ error: 'joining_date must be a yyyy-mm-dd date' });
        }

        // A service ID (badge number) identifies a person across the force —
        // it can never be shared by two accounts.
        if (req.body.badge_number && req.body.badge_number !== current[0].badge_number) {
            const clash = (await db.query(
                'SELECT id FROM users WHERE badge_number = $1 AND id <> $2 LIMIT 1',
                [req.body.badge_number, id]
            )).rows;
            if (clash.length) {
                return res.status(409).json({ error: 'That service ID is already assigned to another officer' });
            }
        }

        const sets = [];
        const params = [];
        for (const key of EDITABLE_PROFILE_FIELDS) {
            if (req.body[key] !== undefined) {
                params.push(req.body[key] === '' ? null : req.body[key]);
                sets.push(`${key} = $${params.length}`);
            }
        }
        if (!sets.length) return res.status(400).json({ error: 'No editable field was provided' });

        params.push(id);
        const updated = (await db.query(
            // PROFILE_COLUMNS carries the `u.` alias for the SELECT views;
            // the UPDATE has no alias to join against, so it is stripped.
            `UPDATE users SET ${sets.join(', ')} WHERE id = $${params.length} RETURNING ${PROFILE_COLUMNS.replace(/\bu\./g, '')}`,
            params
        )).rows[0];

        await logAudit(req.user.id, 'UPDATE', 'users', id,
            { fields: Object.keys(req.body).filter(k => EDITABLE_PROFILE_FIELDS.includes(k)) }, req.ip);

        // A rank change is an important service event — record it in the
        // officer's history automatically so the ledger stays complete.
        if (req.body.rank !== undefined && req.body.rank &&
            String(req.body.rank) !== String(current[0].rank || '')) {
            await db.query(
                `INSERT INTO officer_service_records
                    (officer_id, record_type, title, description, previous_rank, new_rank, effective_date, recorded_by)
                 VALUES ($1, 'rank_change', $2, $3, $4, $5, CURRENT_DATE, $6)`,
                [
                    id,
                    `Rank changed to ${req.body.rank}`,
                    'Recorded automatically when the officer profile was updated.',
                    current[0].rank, req.body.rank, req.user.id
                ]
            );
        }

        res.json(updated);
    } catch (err) {
        console.error('updateOfficerProfile:', err);
        res.status(500).json({ error: 'Failed to update the officer profile' });
    }
};

// ─── 4. Add a service record ───────────────────────────────────────────────

exports.addServiceRecord = async (req, res) => {
    try {
        const { id } = req.params;
        const { record_type, title, description, previous_rank, new_rank, effective_date } = req.body;

        if (!record_type || !SERVICE_RECORD_TYPES.includes(record_type)) {
            return res.status(400).json({ error: `record_type must be one of: ${SERVICE_RECORD_TYPES.join(', ')}` });
        }
        if (!title || !String(title).trim()) {
            return res.status(400).json({ error: 'A record title is required' });
        }
        if (effective_date && !isDate(effective_date)) {
            return res.status(400).json({ error: 'effective_date must be a yyyy-mm-dd date' });
        }

        const officer = (await db.query(
            'SELECT id FROM users WHERE id = $1 AND role IN (\'Officer\', \'Commander\')', [id]
        )).rows;
        if (!officer.length) return res.status(404).json({ error: 'Officer profile not found' });

        const inserted = (await db.query(
            `INSERT INTO officer_service_records
                (officer_id, record_type, title, description, previous_rank, new_rank, effective_date, recorded_by)
             VALUES ($1,$2,$3,$4,$5,$6,$7,$8) RETURNING *`,
            [id, record_type, String(title).trim(), description || null,
             previous_rank || null, new_rank || null, effective_date || null, req.user.id]
        )).rows[0];

        await logAudit(req.user.id, 'CREATE', 'officer_service_records', inserted.id,
            { officer_id: id, record_type }, req.ip);

        res.status(201).json(inserted);
    } catch (err) {
        console.error('addServiceRecord:', err);
        res.status(500).json({ error: 'Failed to add the service record' });
    }
};

// ─── 5. The signed-in user's own profile ───────────────────────────────────

exports.getMyProfile = async (req, res) => {
    try {
        const profile = (await db.query(
            `SELECT ${PROFILE_COLUMNS} FROM users u WHERE u.id = $1`, [req.user.id]
        )).rows;
        if (!profile.length) return res.status(404).json({ error: 'Account not found' });

        const [serviceRecords, shifts, allocations] = await Promise.all([
            db.query(
                `SELECT sr.*, rec.name AS recorded_by_name
                 FROM officer_service_records sr
                 LEFT JOIN users rec ON sr.recorded_by = rec.id
                 WHERE sr.officer_id = $1
                 ORDER BY COALESCE(sr.effective_date, sr.created_at::date) DESC, sr.id DESC
                 LIMIT 50`,
                [req.user.id]
            ),
            db.query(
                `SELECT *, CASE
                    WHEN status = 'cancelled' THEN 'cancelled'
                    WHEN status = 'completed' THEN 'completed'
                    WHEN (shift_date + start_time) > NOW() THEN 'upcoming'
                    WHEN (shift_date + end_time + CASE WHEN end_time <= start_time THEN INTERVAL '1 day' ELSE INTERVAL '0 day' END) <= NOW() THEN 'completed'
                    ELSE 'active' END AS effective_status
                 FROM duty_rosters WHERE officer_id = $1
                 ORDER BY shift_date DESC, start_time DESC
                 LIMIT 20`,
                [req.user.id]
            ),
            db.query(
                `SELECT ra.*, r.name AS resource_name, r.resource_code, r.resource_type
                 FROM resource_allocations ra
                 JOIN resources r ON ra.resource_id = r.id
                 WHERE ra.allocated_to_officer_id = $1 AND ra.status = 'active'
                 ORDER BY ra.allocated_at DESC`,
                [req.user.id]
            )
        ]);

        res.json({
            profile: profile[0],
            service_records: serviceRecords.rows,
            shifts: shifts.rows,
            allocations: allocations.rows
        });
    } catch (err) {
        console.error('getMyProfile:', err);
        res.status(500).json({ error: 'Failed to fetch your profile' });
    }
};

// ─── 6. Reference data for the UI ──────────────────────────────────────────

exports.getPersonnelOptions = async (req, res) => {
    try {
        const [units, ranks] = await Promise.all([
            db.query(`SELECT DISTINCT unit FROM users
                      WHERE unit IS NOT NULL AND unit <> '' AND role IN ('Officer','Commander')
                      ORDER BY 1`),
            db.query(`SELECT DISTINCT rank FROM users
                      WHERE rank IS NOT NULL AND rank <> '' AND role IN ('Officer','Commander')
                      ORDER BY 1`)
        ]);

        res.json({
            units: units.rows.map(r => r.unit),
            ranks: ranks.rows.map(r => r.rank),
            service_statuses: SERVICE_STATUSES,
            service_record_types: SERVICE_RECORD_TYPES
        });
    } catch (err) {
        console.error('getPersonnelOptions:', err);
        res.status(500).json({ error: 'Failed to fetch personnel options' });
    }
};

// ─── 7. Evaluation dashboard metrics ───────────────────────────────────────

/**
 * Every number here is computed from stored records — there are no invented
 * scores or synthetic evaluations. Callers may pass `from`, `to`, `unit`
 * and `officer_id` filters; the defaults cover the last 30 days.
 */
exports.getMetrics = async (req, res) => {
    try {
        // The default window is computed by the database itself, so it lives
        // in the same timezone as `submitted_at::date` and `shift_date` — a
        // Node-side UTC date could otherwise exclude today's records.
        const defaults = (await db.query(
            'SELECT (CURRENT_DATE - 30)::date AS from_date, CURRENT_DATE::date AS to_date'
        )).rows[0];
        const from = req.query.from || defaults.from_date;
        const to = req.query.to || defaults.to_date;
        const { unit, officer_id } = req.query;

        const scope = ['1=1'];
        const scopeParams = [];
        const push = (v) => { scopeParams.push(v); return scopeParams.length; };
        if (unit && unit !== 'All') scope.push(`u.unit = $${push(unit)}`);
        if (officer_id) scope.push(`u.id = $${push(officer_id)}`);
        const scopeSql = scope.join(' AND ');

        const [personnel, missions, reportRows, shiftRows, resourceRows, allocationRows, perOfficer] = await Promise.all([
            // Personnel headcount and service status.
            db.query(
                `SELECT u.service_status, COUNT(*)::int AS c
                 FROM users u
                 WHERE ${scopeSql} AND u.role IN ('Officer','Commander') AND u.is_active = TRUE
                 GROUP BY u.service_status`,
                scopeParams
            ),
            // Missions inside the window.
            db.query(
                `SELECT status, COUNT(*)::int AS c
                 FROM operations_missions
                 WHERE COALESCE(scheduled_start, created_at)::date BETWEEN $1 AND $2
                 GROUP BY status`,
                [from, to]
            ),
            db.query(
                `SELECT COUNT(*)::int AS total,
                        COUNT(*) FILTER (WHERE review_status = 'pending')::int AS pending_review,
                        COUNT(*) FILTER (WHERE review_status = 'approved')::int AS approved,
                        COUNT(*) FILTER (WHERE review_status = 'correction_requested')::int AS correction_requested,
                        COALESCE(ROUND(AVG(performance_rating)::numeric, 2), 0) AS avg_rating,
                        COALESCE(SUM(arrests_made), 0)::int AS total_arrests,
                        COALESCE(SUM(incidents_count), 0)::int AS total_incidents
                 FROM operation_reports
                 WHERE submitted_at::date BETWEEN $1 AND $2`,
                [from, to]
            ),
            db.query(
                `SELECT COUNT(*)::int AS total,
                        COUNT(*) FILTER (WHERE dr.status = 'cancelled')::int AS cancelled,
                        COUNT(*) FILTER (
                            WHERE dr.status <> 'cancelled'
                              AND (dr.shift_date + dr.end_time + CASE WHEN dr.end_time <= dr.start_time THEN INTERVAL '1 day' ELSE INTERVAL '0 day' END) <= NOW())::int AS completed,
                        COUNT(*) FILTER (
                            WHERE dr.status <> 'cancelled' AND dr.status <> 'completed'
                              AND (dr.shift_date + dr.start_time) <= NOW()
                              AND (dr.shift_date + dr.end_time + CASE WHEN dr.end_time <= dr.start_time THEN INTERVAL '1 day' ELSE INTERVAL '0 day' END) > NOW())::int AS active_now,
                        COUNT(*) FILTER (
                            WHERE dr.status <> 'cancelled' AND dr.status <> 'completed'
                              AND (dr.shift_date + dr.start_time) > NOW())::int AS upcoming
                 FROM duty_rosters dr
                 JOIN users u ON dr.officer_id = u.id
                 WHERE ${scopeSql} AND dr.shift_date BETWEEN $${scopeParams.length + 1} AND $${scopeParams.length + 2}`,
                [...scopeParams, from, to]
            ),
            db.query(
                `SELECT status, COUNT(*)::int AS c FROM resources GROUP BY status`
            ),
            db.query(
                `SELECT COUNT(*)::int AS total,
                        COUNT(*) FILTER (WHERE status = 'active')::int AS active,
                        COUNT(*) FILTER (WHERE status = 'returned')::int AS returned
                 FROM resource_allocations
                 WHERE allocated_at::date BETWEEN $1 AND $2`,
                [from, to]
            ),
            // Factual per-officer activity counts — no invented scores.
            db.query(
                `SELECT u.id, u.name, u.rank, u.unit, u.service_status,
                        (SELECT COUNT(*) FROM operation_deployments d
                           JOIN operations_missions m ON d.mission_id = m.id
                          WHERE d.officer_id = u.id AND d.status = 'deployed' AND m.status = 'completed'
                            AND COALESCE(m.actual_end, m.scheduled_start, m.created_at)::date BETWEEN $${scopeParams.length + 1} AND $${scopeParams.length + 2})::int AS completed_missions,
                        (SELECT COUNT(*) FROM operation_reports r
                          WHERE r.submitted_by = u.id AND r.submitted_at::date BETWEEN $${scopeParams.length + 1} AND $${scopeParams.length + 2})::int AS reports_submitted,
                        (SELECT COUNT(*) FROM duty_rosters dr
                          WHERE dr.officer_id = u.id AND dr.shift_date BETWEEN $${scopeParams.length + 1} AND $${scopeParams.length + 2} AND dr.status <> 'cancelled')::int AS shifts_assigned,
                        (SELECT COUNT(*) FROM duty_rosters dr
                          WHERE dr.officer_id = u.id AND dr.shift_date BETWEEN $${scopeParams.length + 1} AND $${scopeParams.length + 2} AND dr.status = 'completed')::int AS shifts_completed,
                        (SELECT COUNT(*) FROM resource_allocations ra
                          WHERE ra.allocated_to_officer_id = u.id AND ra.status = 'active')::int AS resources_held
                 FROM users u
                 WHERE ${scopeSql} AND u.role IN ('Officer','Commander') AND u.is_active = TRUE
                 ORDER BY completed_missions DESC, shifts_assigned DESC, u.name ASC
                 LIMIT 50`,
                [...scopeParams, from, to]
            )
        ]);

        const byStatus = {};
        missions.rows.forEach(r => { byStatus[r.status] = r.c; });
        const resourcesByStatus = {};
        resourceRows.rows.forEach(r => { resourcesByStatus[r.status] = r.c; });

        const personnelByStatus = {};
        let personnelTotal = 0;
        personnel.rows.forEach(r => {
            personnelByStatus[r.service_status || 'active'] = r.c;
            personnelTotal += r.c;
        });

        const shifts = shiftRows.rows[0] || {};
        const tracked = (shifts.completed || 0) + (shifts.cancelled || 0);

        const resourceTotal = Object.values(resourcesByStatus).reduce((a, b) => a + b, 0);
        const allocatable = resourceTotal - (resourcesByStatus.under_maintenance || 0) -
                            (resourcesByStatus.unavailable || 0);

        res.json({
            range: { from, to, unit: unit || null, officer_id: officer_id || null },
            personnel: {
                total: personnelTotal,
                by_status: personnelByStatus
            },
            missions: {
                total: Object.values(byStatus).reduce((a, b) => a + b, 0),
                by_status: byStatus,
                completed: byStatus.completed || 0,
                active: byStatus.active || 0,
                completion_rate: (byStatus.completed || 0) + (byStatus.cancelled || 0) > 0
                    ? Math.round(((byStatus.completed || 0) / ((byStatus.completed || 0) + (byStatus.cancelled || 0))) * 100)
                    : null
            },
            reports: reportRows.rows[0] || {},
            shifts: {
                total: shifts.total || 0,
                completed: shifts.completed || 0,
                cancelled: shifts.cancelled || 0,
                active_now: shifts.active_now || 0,
                upcoming: shifts.upcoming || 0,
                // Duty attendance where recorded: finished shifts that were
                // completed rather than cancelled.
                attendance_rate: tracked > 0 ? Math.round(((shifts.completed || 0) / tracked) * 100) : null
            },
            resources: {
                total: resourceTotal,
                by_status: resourcesByStatus,
                allocated: resourcesByStatus.allocated || 0,
                // Utilisation of the allocatable fleet.
                utilization_rate: allocatable > 0
                    ? Math.round(((resourcesByStatus.allocated || 0) / allocatable) * 100)
                    : null
            },
            allocations: allocationRows.rows[0] || {},
            per_officer: perOfficer.rows
        });
    } catch (err) {
        console.error('getMetrics:', err);
        res.status(500).json({ error: 'Failed to compute the performance metrics' });
    }
};
