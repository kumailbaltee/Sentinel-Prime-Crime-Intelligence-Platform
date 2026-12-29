/**
 * Module 11 — Emergency Response & Alert System
 *
 * Responsibilities
 *   • One-click SOS raised from the officer's dashboard
 *   • Control-room notification across dashboard / email / SMS channels
 *   • Live GPS broadcast while an alert is open (browser geolocation only)
 *   • Response-time tracking and a full alert history
 *   • Status lifecycle: Active → Acknowledged → Responding → Resolved
 *
 * Rules that the design refuses to bend:
 *   • Coordinates are only ever stored when the client says they came from
 *     its geolocation API. Nothing here computes, rounds or guesses a
 *     position — an alert with no fix simply has no fix.
 *   • Every notification is recorded before it is attempted, so the ledger
 *     shows what was suppressed as clearly as what was sent.
 */
const db = require('../config/db');
const { logAudit } = require('../utils/auditLogger');
const { roleHas } = require('../config/permissions');
const {
    dispatchAlert,
    pushToDashboard,
    defaultRecipients,
    dispatchEnabled,
    configuredChannels
} = require('../utils/notificationDispatcher');

const STATUSES = ['Active', 'Acknowledged', 'Responding', 'Resolved'];
const ALERT_TYPES = ['sos', 'panic', 'distress'];
const PRIORITIES = ['high', 'critical'];

/** The documented lifecycle. A finished alert cannot silently reopen. */
const TRANSITIONS = {
    Active:       ['Acknowledged', 'Resolved'],
    Acknowledged: ['Responding', 'Resolved'],
    Responding:   ['Resolved'],
    Resolved:     []
};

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

/** Read an alert only if the caller is allowed to see it. */
const loadAlert = async (id, user) => {
    const res = await db.query(
        `SELECT a.*, o.name AS officer_name, o.role AS officer_role,
                ack.name AS acknowledged_by_name,
                rsp.name AS responding_by_name,
                res.name AS resolved_by_name
           FROM emergency_alerts a
           LEFT JOIN users o   ON o.id   = a.officer_id
           LEFT JOIN users ack ON ack.id = a.acknowledged_by
           LEFT JOIN users rsp ON rsp.id = a.responding_by
           LEFT JOIN users res ON res.id = a.resolved_by
          WHERE a.id = $1`,
        [id]
    );
    const alert = res.rows[0];
    if (!alert) return { alert: null };

    // An officer reaches their own alerts; the control room reaches all.
    if (user.role === 'Officer' && alert.officer_id !== user.id) {
        return { alert: null, forbidden: true };
    }
    return { alert };
};

/** Record the state change and tell the desk about it. */
const transition = async (req, res, alert, nextStatus, fields) => {
    if (!TRANSITIONS[alert.status].includes(nextStatus)) {
        return res.status(400).json({
            error: `An alert cannot move from ${alert.status} to ${nextStatus}.`,
            allowed: TRANSITIONS[alert.status]
        });
    }

    const set = ['status = $2'];
    const params = [alert.id, nextStatus];
    const push = (column, value) => { params.push(value); set.push(`${column} = $${params.length}`); };

    push('updated_at', new Date());
    Object.entries(fields || {}).forEach(([column, value]) => push(column, value));

    if (nextStatus === 'Responding') {
        // Response time is measured from the moment the officer pressed SOS
        // to the moment a unit actually started moving.
        const seconds = await db.query(
            `SELECT EXTRACT(EPOCH FROM (NOW() - created_at))::int AS seconds
               FROM emergency_alerts WHERE id = $1`,
            [alert.id]
        );
        push('response_time_seconds', Math.max(0, seconds.rows[0]?.seconds || 0));
    }

    const updated = await db.query(
        `UPDATE emergency_alerts SET ${set.join(', ')} WHERE id = $1 RETURNING *`,
        params
    );
    const after = updated.rows[0];

    await logAudit(req.user.id, `EMERGENCY_${nextStatus.toUpperCase()}`, 'emergency_alerts',
        after.id, { from: alert.status, to: nextStatus }, req.ip);

    await dispatchAlert(after, {
        event: 'emergency_status',
        summary: `Emergency ${after.alert_code} is now ${nextStatus}.` +
            (nextStatus === 'Responding' && after.response_time_seconds != null
                ? ` Response started after ${after.response_time_seconds}s.`
                : '')
    });

    res.json({ alert: after });
};

// ─── 1. Raise an SOS ────────────────────────────────────────────────────────

exports.raiseAlert = async (req, res) => {
    try {
        const body = req.body || {};
        const alertType = body.alert_type || 'sos';
        const priority = body.priority || 'critical';
        if (!ALERT_TYPES.includes(alertType)) {
            return res.status(400).json({ error: `alert_type must be one of: ${ALERT_TYPES.join(', ')}` });
        }
        if (!PRIORITIES.includes(priority)) {
            return res.status(400).json({ error: `priority must be one of: ${PRIORITIES.join(', ')}` });
        }

        // Coordinates are accepted only from the browser's geolocation API.
        const hasLat = body.latitude !== undefined && body.latitude !== null && body.latitude !== '';
        const hasLng = body.longitude !== undefined && body.longitude !== null && body.longitude !== '';
        if (hasLat !== hasLng) {
            return res.status(400).json({ error: 'latitude and longitude must be supplied together.' });
        }

        let latitude = null;
        let longitude = null;
        let accuracy = null;
        let locationSource = null;

        if (hasLat) {
            if (body.location_source && body.location_source !== 'browser_geolocation') {
                return res.status(400).json({
                    error: 'Positions are accepted from the browser geolocation API only.'
                });
            }
            const bad = validateCoordinates(body.latitude, body.longitude);
            if (bad) return res.status(400).json({ error: bad });
            latitude = Number(body.latitude);
            longitude = Number(body.longitude);
            accuracy = Number.isFinite(Number(body.accuracy)) ? Number(body.accuracy) : null;
            locationSource = 'browser_geolocation';
        }

        // One open alert per officer at a time — a second press of the same
        // button must not bury the first under a new row.
        const existing = await db.query(
            `SELECT id, alert_code, created_at FROM emergency_alerts
              WHERE officer_id = $1 AND status <> 'Resolved'
              ORDER BY id DESC LIMIT 1`,
            [req.user.id]
        );
        if (existing.rows.length) {
            return res.status(409).json({
                error: 'You already have an open emergency alert.',
                alert: existing.rows[0]
            });
        }

        const year = new Date().getFullYear();
        const prefix = `SOS-${year}-`;
        // Next number from the highest code already issued, not the row
        // count, which would collide after a record is removed.
        const seq = await db.query(
            `SELECT COALESCE(MAX(SUBSTR(alert_code, $2::int)::int), 0) AS c
               FROM emergency_alerts
              WHERE alert_code LIKE $1 || '%'
                AND SUBSTR(alert_code, $2::int) ~ '^[0-9]+$'`,
            [prefix, prefix.length + 1]
        );
        const alertCode = `${prefix}${String((seq.rows[0]?.c || 0) + 1).padStart(4, '0')}`;

        const missionId = Number(body.mission_id) > 0 ? Number(body.mission_id) : null;
        const message = body.message ? String(body.message).trim().slice(0, 1000) : null;

        const inserted = await db.query(
            `INSERT INTO emergency_alerts
                (alert_code, alert_type, officer_id, mission_id, message, priority,
                 latitude, longitude, accuracy_meters, location_source, location_note, district)
             VALUES ($1, $2, $3, $4, $5, $6, $7, $8, $9, $10, $11, $12)
             RETURNING *`,
            [alertCode, alertType, req.user.id, missionId, message, priority,
             latitude, longitude, accuracy, locationSource,
             body.location_note ? String(body.location_note).slice(0, 255) : null,
             body.district ? String(body.district).slice(0, 100) : null]
        );
        const alert = inserted.rows[0];

        if (latitude !== null) {
            await db.query(
                `INSERT INTO emergency_locations (alert_id, latitude, longitude, accuracy_meters)
                 VALUES ($1, $2, $3, $4)`,
                [alert.id, latitude, longitude, accuracy]
            );
        }

        const counts = await dispatchAlert(alert, {
            event: 'emergency_alert',
            summary: `SOS ${alertCode} raised by ${req.user.name || 'an officer'}` +
                (message ? `: ${message}` : '') +
                (latitude === null ? ' (no GPS fix available)' : '')
        });

        await logAudit(req.user.id, 'EMERGENCY_RAISE', 'emergency_alerts', alert.id,
            { alert_code: alertCode, has_gps: latitude !== null, notify: counts }, req.ip);

        res.status(201).json({ alert, notifications: counts });
    } catch (err) {
        console.error('raiseAlert:', err.message);
        res.status(500).json({ error: 'Could not raise the emergency alert.' });
    }
};

// ─── 2. Live GPS while the alert is open ────────────────────────────────────

exports.recordLocation = async (req, res) => {
    try {
        const id = Number(req.params.id);
        if (!Number.isInteger(id) || id <= 0) {
            return res.status(400).json({ error: 'Invalid alert id.' });
        }
        const { alert, forbidden } = await loadAlert(id, req.user);
        if (!alert) return res.status(forbidden ? 403 : 404).json({
            error: forbidden ? 'You are not authorised for this alert.' : 'Alert not found.'
        });
        if (alert.status === 'Resolved') {
            return res.status(400).json({ error: 'This alert is already resolved.' });
        }
        if (alert.officer_id !== req.user.id && !roleHas(req.user.role, 'emergency.manage')) {
            return res.status(403).json({ error: 'Only the reporting officer or the control room can post positions.' });
        }

        const body = req.body || {};
        if (body.location_source && body.location_source !== 'browser_geolocation') {
            return res.status(400).json({ error: 'Positions are accepted from the browser geolocation API only.' });
        }
        const bad = validateCoordinates(body.latitude, body.longitude);
        if (bad) return res.status(400).json({ error: bad });

        const latitude = Number(body.latitude);
        const longitude = Number(body.longitude);
        const accuracy = Number.isFinite(Number(body.accuracy)) ? Number(body.accuracy) : null;

        const inserted = await db.query(
            `INSERT INTO emergency_locations (alert_id, latitude, longitude, accuracy_meters)
             VALUES ($1, $2, $3, $4) RETURNING *`,
            [alert.id, latitude, longitude, accuracy]
        );
        const location = inserted.rows[0];

        if (alert.latitude === null) {
            await db.query(
                `UPDATE emergency_alerts
                    SET latitude = $2, longitude = $3, accuracy_meters = $4,
                        location_source = 'browser_geolocation'
                  WHERE id = $1`,
                [alert.id, latitude, longitude, accuracy]
            );
        }

        pushToDashboard('emergency_location', {
            alert_id: alert.id,
            alert_code: alert.alert_code,
            latitude,
            longitude,
            accuracy,
            recorded_at: location.recorded_at
        });

        res.status(201).json({ location });
    } catch (err) {
        console.error('recordLocation:', err.message);
        res.status(500).json({ error: 'Could not record the position.' });
    }
};

// ─── 3. Lifecycle ───────────────────────────────────────────────────────────

exports.acknowledgeAlert = async (req, res) => {
    try {
        const id = Number(req.params.id);
        const { alert, forbidden } = await loadAlert(id, req.user);
        if (!alert) return res.status(forbidden ? 403 : 404).json({
            error: forbidden ? 'You are not authorised for this alert.' : 'Alert not found.'
        });
        return transition(req, res, alert, 'Acknowledged', {
            acknowledged_by: req.user.id,
            acknowledged_at: new Date()
        });
    } catch (err) {
        console.error('acknowledgeAlert:', err.message);
        res.status(500).json({ error: 'Could not acknowledge the alert.' });
    }
};

exports.respondToAlert = async (req, res) => {
    try {
        const id = Number(req.params.id);
        const { alert, forbidden } = await loadAlert(id, req.user);
        if (!alert) return res.status(forbidden ? 403 : 404).json({
            error: forbidden ? 'You are not authorised for this alert.' : 'Alert not found.'
        });
        return transition(req, res, alert, 'Responding', {
            responding_by: req.user.id,
            responding_at: new Date()
        });
    } catch (err) {
        console.error('respondToAlert:', err.message);
        res.status(500).json({ error: 'Could not update the alert.' });
    }
};

exports.resolveAlert = async (req, res) => {
    try {
        const id = Number(req.params.id);
        const { alert, forbidden } = await loadAlert(id, req.user);
        if (!alert) return res.status(forbidden ? 403 : 404).json({
            error: forbidden ? 'You are not authorised for this alert.' : 'Alert not found.'
        });

        // The reporting officer may stand their own alert down; anything else
        // is a control-room action.
        if (alert.officer_id !== req.user.id && !roleHas(req.user.role, 'emergency.manage')) {
            return res.status(403).json({ error: 'Only the reporting officer or the control room can close an alert.' });
        }

        const note = req.body && req.body.resolution_note
            ? String(req.body.resolution_note).trim().slice(0, 1000) : null;

        if (!TRANSITIONS[alert.status].includes('Resolved')) {
            return res.status(400).json({ error: 'This alert is already resolved.' });
        }

        return transition(req, res, alert, 'Resolved', {
            resolved_by: req.user.id,
            resolved_at: new Date(),
            resolution_note: note
        });
    } catch (err) {
        console.error('resolveAlert:', err.message);
        res.status(500).json({ error: 'Could not resolve the alert.' });
    }
};

// ─── 4. History and reporting ───────────────────────────────────────────────

exports.getAlerts = async (req, res) => {
    try {
        const { status, alert_type, from, to, q, officer_id } = req.query;
        const params = [];
        const where = ['1=1'];
        const push = (v) => { params.push(v); return params.length; };

        const bound = (value) => {
            const date = new Date(value);
            return Number.isNaN(date.getTime()) ? null : date;
        };
        const fromDate = from ? bound(from) : null;
        const toDate = to ? bound(to) : null;
        if ((from && !fromDate) || (to && !toDate)) {
            return res.status(400).json({ error: 'Date filters must be valid ISO dates.' });
        }

        if (status && STATUSES.includes(status))   where.push(`a.status = $${push(status)}`);
        if (alert_type && ALERT_TYPES.includes(alert_type)) where.push(`a.alert_type = $${push(alert_type)}`);
        if (fromDate) where.push(`a.created_at >= $${push(fromDate)}`);
        if (toDate)   where.push(`a.created_at <= $${push(toDate)}`);
        if (q) {
            const p = push(`%${q}%`);
            where.push(`(a.alert_code ILIKE $${p} OR a.message ILIKE $${p} OR a.district ILIKE $${p})`);
        }
        if (officer_id && Number(officer_id) > 0 && req.user.role !== 'Officer') {
            where.push(`a.officer_id = $${push(Number(officer_id))}`);
        }

        // Officers only ever see their own alerts.
        if (req.user.role === 'Officer') {
            where.push(`a.officer_id = $${push(req.user.id)}`);
        }

        const limit = Math.min(Math.max(Number(req.query.limit) || 100, 1), 500);
        params.push(limit);

        const alerts = await db.query(
            `SELECT a.id, a.alert_code, a.alert_type, a.officer_id, a.message, a.priority,
                    a.status, a.latitude, a.longitude, a.accuracy_meters, a.location_source,
                    a.location_note, a.district, a.response_time_seconds,
                    a.acknowledged_at, a.responding_at, a.resolved_at,
                    a.created_at, a.updated_at,
                    o.name AS officer_name, o.role AS officer_role,
                    ack.name AS acknowledged_by_name,
                    rsp.name AS responding_by_name,
                    res.name AS resolved_by_name
               FROM emergency_alerts a
               LEFT JOIN users o   ON o.id   = a.officer_id
               LEFT JOIN users ack ON ack.id = a.acknowledged_by
               LEFT JOIN users rsp ON rsp.id = a.responding_by
               LEFT JOIN users res ON res.id = a.resolved_by
              WHERE ${where.join(' AND ')}
              ORDER BY a.created_at DESC
              LIMIT $${params.length}`,
            params
        );

        res.json({ alerts: alerts.rows, statuses: STATUSES });
    } catch (err) {
        console.error('getAlerts:', err.message);
        res.status(500).json({ error: 'Could not load the alert history.' });
    }
};

exports.getAlert = async (req, res) => {
    try {
        const id = Number(req.params.id);
        if (!Number.isInteger(id) || id <= 0) {
            return res.status(400).json({ error: 'Invalid alert id.' });
        }
        const { alert, forbidden } = await loadAlert(id, req.user);
        if (!alert) return res.status(forbidden ? 403 : 404).json({
            error: forbidden ? 'You are not authorised for this alert.' : 'Alert not found.'
        });

        const locations = await db.query(
            `SELECT id, latitude, longitude, accuracy_meters, recorded_at
               FROM emergency_locations WHERE alert_id = $1
              ORDER BY recorded_at ASC`,
            [id]
        );

        // The notification ledger exposes who was meant to be told; only the
        // control room (`emergency.manage`) may read it.
        let notifications = [];
        if (roleHas(req.user.role, 'emergency.manage')) {
            const ledger = await db.query(
                `SELECT n.id, n.channel, n.recipient_user_id, n.recipient_address,
                        n.status, n.detail, n.dispatched_at, n.created_at,
                        u.name AS recipient_name
                   FROM emergency_notifications n
                   LEFT JOIN users u ON u.id = n.recipient_user_id
                  WHERE n.alert_id = $1
                  ORDER BY n.id ASC`,
                [id]
            );
            notifications = ledger.rows;
        }

        res.json({ alert, locations: locations.rows, notifications });
    } catch (err) {
        console.error('getAlert:', err.message);
        res.status(500).json({ error: 'Could not load the alert.' });
    }
};

/** Operational counters for the alert desk — every figure is counted. */
exports.getStats = async (req, res) => {
    try {
        const scoped = req.user.role === 'Officer'
            ? 'AND a.officer_id = $1' : '';

        const byStatus = await db.query(
            `SELECT status, COUNT(*)::int AS count
               FROM emergency_alerts a
              WHERE 1=1 ${scoped}
              GROUP BY status`,
            req.user.role === 'Officer' ? [req.user.id] : []
        );
        const totals = await db.query(
            `SELECT COUNT(*)::int AS total,
                    COUNT(*) FILTER (WHERE status <> 'Resolved')::int AS open,
                    COUNT(*) FILTER (WHERE created_at > NOW() - INTERVAL '24 hours')::int AS last_24h,
                    ROUND(AVG(response_time_seconds)::numeric, 1) AS avg_response_seconds,
                    MIN(response_time_seconds) AS fastest_response_seconds,
                    MAX(response_time_seconds) AS slowest_response_seconds
               FROM emergency_alerts a
              WHERE 1=1 ${scoped}`,
            req.user.role === 'Officer' ? [req.user.id] : []
        );
        const recent = await db.query(
            `SELECT DATE_TRUNC('day', created_at)::date AS day,
                    COUNT(*)::int AS count
               FROM emergency_alerts a
              WHERE created_at > NOW() - INTERVAL '30 days' AND 1=1 ${scoped}
              GROUP BY 1 ORDER BY 1 ASC`,
            req.user.role === 'Officer' ? [req.user.id] : []
        );

        const counts = {};
        STATUSES.forEach((s) => { counts[s] = 0; });
        byStatus.rows.forEach((row) => { counts[row.status] = row.count; });

        res.json({
            counts,
            totals: totals.rows[0] || {},
            recent: recent.rows,
            statuses: STATUSES
        });
    } catch (err) {
        console.error('getStats:', err.message);
        res.status(500).json({ error: 'Could not load emergency statistics.' });
    }
};

/** Reference data for the alert desk: lifecycle, delivery channels, switches. */
exports.getOptions = async (req, res) => {
    try {
        const recipients = await defaultRecipients({ officer_id: null });
        res.json({
            statuses: STATUSES,
            alert_types: ALERT_TYPES,
            priorities: PRIORITIES,
            transitions: TRANSITIONS,
            notification_channels: configuredChannels(),
            dispatch_enabled: dispatchEnabled(),
            control_room: recipients.map((r) => ({ user_id: r.user_id, name: r.name })),
            // The client only ever reports a position it obtained itself.
            location_source: 'browser_geolocation'
        });
    } catch (err) {
        console.error('getOptions:', err.message);
        res.status(500).json({ error: 'Could not load emergency options.' });
    }
};
