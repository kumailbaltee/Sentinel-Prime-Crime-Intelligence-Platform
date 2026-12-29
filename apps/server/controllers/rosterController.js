/**
 * Module 9 — Duty roster and shift scheduling.
 *
 * Shifts are validated server-side: the times must make sense and an
 * officer can never hold two shifts that overlap (overnight shifts that
 * finish the next day are understood). Officers only ever read their own
 * roster; scheduling is a command decision.
 */
const db = require('../config/db');
const { logAudit } = require('../utils/auditLogger');
const { emitToRole } = require('../utils/socketManager');

const SHIFT_STATUSES = ['scheduled', 'active', 'completed', 'cancelled'];
const DUTY_TYPES = ['general', 'patrol', 'checkpoint', 'escort', 'desk', 'training', 'event_security'];

/** The effective status shown to the user, computed from the clock. */
const EFFECTIVE_STATUS_SQL = `CASE
    WHEN dr.status = 'cancelled' THEN 'cancelled'
    WHEN dr.status = 'completed' THEN 'completed'
    WHEN (dr.shift_date + dr.start_time) > NOW() THEN 'upcoming'
    WHEN (dr.shift_date + dr.end_time + CASE WHEN dr.end_time <= dr.start_time THEN INTERVAL '1 day' ELSE INTERVAL '0 day' END) <= NOW() THEN 'completed'
    ELSE 'active' END`;

/** yyyy-mm-dd check. */
const isDate = (v) => /^\d{4}-\d{2}-\d{2}$/.test(String(v));

/** HH:MM or HH:MM:SS check. */
const isTime = (v) => /^([01]\d|2[0-3]):[0-5]\d(:[0-5]\d)?$/.test(String(v));

/** Validate the shared shift fields; returns an error string or null. */
const validateShift = async (body, { skipId = null } = {}) => {
    const { officer_id, shift_date, start_time, end_time, duty_type, status } = body;

    if (!officer_id) return 'officer_id is required';
    if (!shift_date || !isDate(shift_date)) return 'shift_date must be a yyyy-mm-dd date';
    if (!start_time || !isTime(start_time)) return 'start_time must be HH:MM (24-hour)';
    if (!end_time || !isTime(end_time)) return 'end_time must be HH:MM (24-hour)';
    if (String(start_time) === String(end_time)) return 'A shift must have a non-zero duration';
    if (duty_type && !DUTY_TYPES.includes(duty_type)) {
        return `duty_type must be one of: ${DUTY_TYPES.join(', ')}`;
    }
    if (status && !SHIFT_STATUSES.includes(status)) {
        return `status must be one of: ${SHIFT_STATUSES.join(', ')}`;
    }

    const officer = (await db.query(
        'SELECT id, name FROM users WHERE id = $1 AND is_active = TRUE AND approval_status = \'approved\'',
        [officer_id]
    )).rows;
    if (!officer.length) return 'officer_id must reference an active, approved account';

    // Overlap detection. end_time <= start_time means the shift finishes the
    // next day, so both windows are normalised to timestamps before they are
    // compared.
    const conflict = (await db.query(
        `WITH existing AS (
            SELECT id, shift_date, start_time, end_time,
                   (shift_date + start_time) AS starts_at,
                   (shift_date + end_time + CASE WHEN end_time <= start_time THEN INTERVAL '1 day' ELSE INTERVAL '0 day' END) AS ends_at
             FROM duty_rosters
            WHERE officer_id = $1 AND status <> 'cancelled' AND id <> COALESCE($2, -1)
        ), candidate AS (
            SELECT ($3::date + $4::time) AS starts_at,
                   ($3::date + $5::time + CASE WHEN $5::time <= $4::time THEN INTERVAL '1 day' ELSE INTERVAL '0 day' END) AS ends_at
        )
        SELECT e.id, e.shift_date, e.start_time, e.end_time
          FROM existing e, candidate c
         WHERE e.starts_at < c.ends_at AND e.ends_at > c.starts_at
         LIMIT 1`,
        [officer_id, skipId, shift_date, start_time, end_time]
    )).rows;

    if (conflict.length) {
        const c = conflict[0];
        return `Conflicting shift for this officer: ${c.shift_date} ${String(c.start_time).slice(0, 5)}–${String(c.end_time).slice(0, 5)} already exists`;
    }
    return null;
};

/** Notify roster viewers that the roster changed (ids only — clients refetch). */
const emitRosterEvent = (type, shiftId) => {
    emitToRole('Commander', 'roster_event', { type, shift_id: shiftId });
    emitToRole('Officer', 'roster_event', { type, shift_id: shiftId });
};

// ─── 1. List shifts ────────────────────────────────────────────────────────

exports.listShifts = async (req, res) => {
    try {
        const { from, to, officer_id, status } = req.query;

        const where = ['1=1'];
        const params = [];
        const push = (v) => { params.push(v); return params.length; };

        if (from && isDate(from)) where.push(`dr.shift_date >= $${push(from)}`);
        if (to && isDate(to)) where.push(`dr.shift_date <= $${push(to)}`);
        if (status && status !== 'All') where.push(`dr.status = $${push(status)}`);

        // An Officer only ever reads their own roster.
        if (req.user.role === 'Officer') {
            where.push(`dr.officer_id = $${push(req.user.id)}`);
        } else if (officer_id) {
            where.push(`dr.officer_id = $${push(officer_id)}`);
        }

        const rows = (await db.query(
            `SELECT dr.*, ${EFFECTIVE_STATUS_SQL} AS effective_status,
                    u.name AS officer_name, u.badge_number, u.rank, u.unit
             FROM duty_rosters dr
             JOIN users u ON dr.officer_id = u.id
             WHERE ${where.join(' AND ')}
             ORDER BY dr.shift_date DESC, dr.start_time ASC
             LIMIT 500`,
            params
        )).rows;

        res.json({ data: rows, total: rows.length });
    } catch (err) {
        console.error('listShifts:', err);
        res.status(500).json({ error: 'Failed to fetch duty rosters' });
    }
};

// ─── 2. Create a shift ─────────────────────────────────────────────────────

exports.createShift = async (req, res) => {
    const client = await db.connect();
    try {
        const { officer_id, shift_date, start_time, end_time, duty_location, duty_type, notes } = req.body;

        const invalid = await validateShift(req.body);
        if (invalid) return res.status(400).json({ error: invalid });

        await client.query('BEGIN');
        // Serialise roster writes per officer so two commanders cannot both
        // squeeze a shift into the same window.
        await client.query("SELECT pg_advisory_xact_lock(hashtext('duty_roster:' || $1::text))", [String(officer_id)]);

        const inserted = (await client.query(
            `INSERT INTO duty_rosters
                (officer_id, shift_date, start_time, end_time, duty_location, duty_type, status, notes, created_by)
             VALUES ($1,$2,$3,$4,$5,$6,'scheduled',$7,$8) RETURNING *`,
            [officer_id, shift_date, start_time, end_time,
             duty_location || null, duty_type || 'general', notes || null, req.user.id]
        )).rows[0];

        await client.query('COMMIT');

        await logAudit(req.user.id, 'CREATE', 'duty_rosters', inserted.id,
            { officer_id, shift_date, start_time, end_time, duty_location }, req.ip);
        emitRosterEvent('SHIFT_CREATED', inserted.id);

        res.status(201).json(inserted);
    } catch (err) {
        await client.query('ROLLBACK').catch(() => {});
        console.error('createShift:', err);
        res.status(500).json({ error: 'Failed to create the shift' });
    } finally {
        client.release();
    }
};

// ─── 3. Update a shift ─────────────────────────────────────────────────────

exports.updateShift = async (req, res) => {
    const client = await db.connect();
    try {
        const { id } = req.params;

        const current = (await db.query('SELECT * FROM duty_rosters WHERE id = $1', [id])).rows;
        if (!current.length) {
            return res.status(404).json({ error: 'Shift not found' });
        }

        // Merge the requested changes over the stored row, then validate the
        // result — a partial edit must still produce a legal shift.
        const merged = { ...current[0], ...req.body };
        const invalid = await validateShift(merged, { skipId: id });
        if (invalid) {
            return res.status(400).json({ error: invalid });
        }

        const allowed = ['officer_id', 'shift_date', 'start_time', 'end_time', 'duty_location', 'duty_type', 'status', 'notes'];
        const sets = [];
        const params = [];
        for (const key of allowed) {
            if (req.body[key] !== undefined) {
                params.push(req.body[key] === '' ? null : req.body[key]);
                sets.push(`${key} = $${params.length}`);
            }
        }
        if (!sets.length) return res.json(current[0]);

        await client.query('BEGIN');
        await client.query("SELECT pg_advisory_xact_lock(hashtext('duty_roster:' || $1::text))", [String(merged.officer_id)]);

        params.push(id);
        const updated = (await client.query(
            `UPDATE duty_rosters SET ${sets.join(', ')} WHERE id = $${params.length} RETURNING *`,
            params
        )).rows[0];

        await client.query('COMMIT');

        await logAudit(req.user.id, 'UPDATE', 'duty_rosters', id, req.body, req.ip);
        emitRosterEvent('SHIFT_UPDATED', updated.id);

        res.json(updated);
    } catch (err) {
        await client.query('ROLLBACK').catch(() => {});
        console.error('updateShift:', err);
        res.status(500).json({ error: 'Failed to update the shift' });
    } finally {
        client.release();
    }
};

// ─── 4. Cancel a shift ─────────────────────────────────────────────────────
// Cancellation keeps the row, so the roster's history stays intact.

exports.cancelShift = async (req, res) => {
    try {
        const { id } = req.params;
        const updated = (await db.query(
            `UPDATE duty_rosters SET status = 'cancelled'
             WHERE id = $1 AND status <> 'cancelled' RETURNING id`,
            [id]
        )).rows;
        if (!updated.length) {
            return res.status(404).json({ error: 'Shift not found or already cancelled' });
        }

        await logAudit(req.user.id, 'CANCEL', 'duty_rosters', id, null, req.ip);
        emitRosterEvent('SHIFT_CANCELLED', id);

        res.json({ message: 'Shift cancelled' });
    } catch (err) {
        console.error('cancelShift:', err);
        res.status(500).json({ error: 'Failed to cancel the shift' });
    }
};

// ─── 5. Reference data for the UI ──────────────────────────────────────────

exports.getRosterOptions = async (req, res) => {
    try {
        res.json({ shift_statuses: SHIFT_STATUSES, duty_types: DUTY_TYPES });
    } catch (err) {
        console.error('getRosterOptions:', err);
        res.status(500).json({ error: 'Failed to fetch roster options' });
    }
};
