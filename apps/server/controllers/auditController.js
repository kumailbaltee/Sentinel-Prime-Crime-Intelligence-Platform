/**
 * Module 1 — Secure Access & Identity Management
 * Audit log visualisation and login-activity analytics.
 */
const db = require('../config/db');

/**
 * GET /api/audit/logs
 * Paginated, filterable audit trail.
 */
exports.getAuditLogs = async (req, res) => {
    try {
        const { user_id, action, table_name, from, to, q, page = 1, limit = 25 } = req.query;

        const where = ['1=1'];
        const params = [];
        const push = (v) => { params.push(v); return params.length; };

        if (user_id)   where.push(`a.user_id = $${push(user_id)}`);
        if (action && action !== 'All') where.push(`a.action ILIKE $${push(`%${action}%`)}`);
        if (table_name && table_name !== 'All') where.push(`a.table_name = $${push(table_name)}`);
        if (from)      where.push(`a.timestamp >= $${push(from)}`);
        if (to)        where.push(`a.timestamp <= $${push(to)}`);
        if (q) {
            const p = push(`%${q}%`);
            where.push(`(u.name ILIKE $${p} OR a.action ILIKE $${p} OR a.table_name ILIKE $${p})`);
        }

        const clause = `WHERE ${where.join(' AND ')}`;
        const total = (await db.query(
            `SELECT COUNT(*)::int AS c FROM audit_logs a LEFT JOIN users u ON a.user_id = u.id ${clause}`,
            params
        )).rows[0].c;

        const offset = (parseInt(page) - 1) * parseInt(limit);
        const rows = (await db.query(
            `SELECT a.*, u.name AS user_name, u.email AS user_email, u.role AS user_role
             FROM audit_logs a
             LEFT JOIN users u ON a.user_id = u.id
             ${clause}
             ORDER BY a.timestamp DESC
             LIMIT $${push(parseInt(limit))} OFFSET $${push(offset)}`,
            params
        )).rows;

        res.json({ data: rows, total, page: parseInt(page), totalPages: Math.ceil(total / limit) });
    } catch (err) {
        console.error('getAuditLogs:', err);
        res.status(500).json({ error: 'Failed to fetch audit logs' });
    }
};

/**
 * GET /api/audit/stats
 * Aggregated audit activity for the dashboard widgets.
 */
exports.getAuditStats = async (req, res) => {
    try {
        const [byAction, byTable, byUser, recent, loginStats] = await Promise.all([
            db.query(`SELECT action, COUNT(*)::int AS c FROM audit_logs
                      GROUP BY action ORDER BY c DESC LIMIT 10`),
            db.query(`SELECT table_name, COUNT(*)::int AS c FROM audit_logs
                      GROUP BY table_name ORDER BY c DESC LIMIT 10`),
            db.query(`SELECT u.name AS user_name, u.role, COUNT(*)::int AS c
                      FROM audit_logs a JOIN users u ON a.user_id = u.id
                      GROUP BY u.id, u.name, u.role ORDER BY c DESC LIMIT 10`),
            db.query(`SELECT COUNT(*)::int AS c FROM audit_logs
                      WHERE timestamp >= NOW() - INTERVAL '24 hours'`),
            db.query(`SELECT status, COUNT(*)::int AS c FROM login_activity
                      WHERE timestamp >= NOW() - INTERVAL '7 days'
                      GROUP BY status`)
        ]);

        const loginMap = {};
        loginStats.rows.forEach(r => { loginMap[r.status] = r.c; });

        res.json({
            events_last_24h: recent.rows[0].c,
            by_action: byAction.rows,
            by_table: byTable.rows,
            by_user: byUser.rows,
            logins_last_7d: loginMap
        });
    } catch (err) {
        console.error('getAuditStats:', err);
        res.status(500).json({ error: 'Failed to fetch audit statistics' });
    }
};

/**
 * GET /api/audit/options
 * Distinct filter values for the audit explorer.
 */
exports.getAuditOptions = async (req, res) => {
    try {
        const [actions, tables] = await Promise.all([
            db.query('SELECT DISTINCT action FROM audit_logs ORDER BY action'),
            db.query('SELECT DISTINCT table_name FROM audit_logs ORDER BY table_name')
        ]);
        res.json({
            actions: actions.rows.map(r => r.action),
            tables: tables.rows.map(r => r.table_name)
        });
    } catch (err) {
        console.error('getAuditOptions:', err);
        res.status(500).json({ error: 'Failed to fetch audit options' });
    }
};

/**
 * GET /api/audit/login-activity
 * Recent sign-in attempts (successful and failed).
 */
exports.getLoginActivity = async (req, res) => {
    try {
        const { limit = 50 } = req.query;
        const rows = (await db.query(
            `SELECT la.*, u.name AS user_name, u.email AS user_email, u.role AS user_role
             FROM login_activity la
             LEFT JOIN users u ON la.user_id = u.id
             ORDER BY la.timestamp DESC
             LIMIT $1`,
            [parseInt(limit)]
        )).rows;
        res.json({ data: rows, total: rows.length });
    } catch (err) {
        console.error('getLoginActivity:', err);
        res.status(500).json({ error: 'Failed to fetch login activity' });
    }
};

/**
 * GET /api/audit/my-activity
 *
 * The signed-in officer's own action trail. Every user can read their own
 * record; only a Commander or Admin sees the whole organisation's.
 */
exports.getMyActivity = async (req, res) => {
    try {
        const userId = req.user.id;

        const [actions, logins] = await Promise.all([
            db.query(
                `SELECT a.*, u.name AS user_name
                 FROM audit_logs a
                 LEFT JOIN users u ON a.user_id = u.id
                 WHERE a.user_id = $1
                 ORDER BY a.timestamp DESC
                 LIMIT 50`,
                [userId]
            ),
            db.query(
                `SELECT la.* FROM login_activity la
                 WHERE la.user_id = $1
                 ORDER BY la.timestamp DESC
                 LIMIT 20`,
                [userId]
            )
        ]);

        const byAction = {};
        actions.rows.forEach(r => { byAction[r.action] = (byAction[r.action] || 0) + 1; });

        res.json({
            actions: actions.rows,
            logins: logins.rows,
            total: actions.rows.length,
            by_action: Object.entries(byAction).map(([action, count]) => ({ action, count }))
                .sort((a, b) => b.count - a.count)
        });
    } catch (err) {
        console.error('getMyActivity:', err);
        res.status(500).json({ error: 'Failed to load your activity' });
    }
};

/**
 * GET /api/audit/anomalies
 *
 * Module 1 — login anomaly detection.
 *
 * Each recent sign-in attempt is scored against four behavioural rules:
 *
 *   1. **New IP**      — the address has not been seen for this account before.
 *   2. **Off-hours**   — the attempt falls outside the 06:00-22:00 window.
 *   3. **Failed burst**— three or more failures from one address in 15 minutes.
 *   4. **Impossible travel** — a successful sign-in from a different address
 *      within 15 minutes of the previous one.
 *
 * Every finding is explained in plain language so the officer reviewing the
 * audit trail can act on it.
 */
exports.detectAnomalies = async (req, res) => {
    try {
        const { hours = 168, limit = 200 } = req.query;

        const attempts = (await db.query(
            `SELECT la.*, u.name AS user_name, u.email AS user_email, u.role AS user_role
             FROM login_activity la
             LEFT JOIN users u ON la.user_id = u.id
             WHERE la.timestamp >= NOW() - ($1 || ' hours')::interval
             ORDER BY la.timestamp DESC
             LIMIT $2`,
            [String(parseInt(hours)), parseInt(limit)]
        )).rows;

        // ── known addresses per account ────────────────────────────────────
        const known = (await db.query(
            `SELECT DISTINCT user_id, ip_address
             FROM login_activity
             WHERE user_id IS NOT NULL AND status = 'success'`
        )).rows;

        const knownIps = new Map();
        known.forEach(r => {
            if (!knownIps.has(r.user_id)) knownIps.set(r.user_id, new Set());
            knownIps.get(r.user_id).add(r.ip_address);
        });

        // ── failure bursts per address ─────────────────────────────────────
        const failures = (await db.query(
            `SELECT ip_address, COUNT(*)::int AS c
             FROM login_activity
             WHERE status = 'failed' AND timestamp >= NOW() - INTERVAL '15 minutes'
             GROUP BY ip_address`
        )).rows;
        const burstMap = new Map(failures.map(r => [r.ip_address, r.c]));

        // ── last successful address/time per account ───────────────────────
        const lastSuccess = new Map();
        attempts.forEach(a => {
            if (a.status === 'success' && a.user_id && !lastSuccess.has(a.user_id)) {
                lastSuccess.set(a.user_id, a);
            }
        });

        const anomalies = [];

        attempts.forEach(a => {
            const findings = [];
            const ts = new Date(a.timestamp);
            const hour = ts.getHours();

            if (a.user_id && a.status === 'success') {
                const ips = knownIps.get(a.user_id);
                if (ips && !ips.has(a.ip_address)) {
                    findings.push({
                        type: 'new_ip',
                        severity: 'medium',
                        detail: `Sign-in from an address not previously used by ${a.user_name || 'this account'}`
                    });
                }
            }

            if (hour < 6 || hour >= 22) {
                findings.push({
                    type: 'off_hours',
                    severity: 'low',
                    detail: `Attempt at ${String(hour).padStart(2, '0')}:${String(ts.getMinutes()).padStart(2, '0')} — outside the 06:00-22:00 duty window`
                });
            }

            const burst = burstMap.get(a.ip_address);
            if (burst && burst >= 3 && a.status === 'failed') {
                findings.push({
                    type: 'failed_burst',
                    severity: 'high',
                    detail: `${burst} failed attempts from ${a.ip_address} within 15 minutes`
                });
            }

            if (a.status === 'success' && a.user_id) {
                const prev = lastSuccess.get(a.user_id);
                if (prev && prev.ip_address !== a.ip_address) {
                    const gapMin = Math.round((new Date(prev.timestamp) - ts) / 60000);
                    if (gapMin >= 0 && gapMin <= 15) {
                        findings.push({
                            type: 'impossible_travel',
                            severity: 'high',
                            detail: `Signed in from ${a.ip_address} only ${gapMin} minute(s) after a sign-in from ${prev.ip_address}`
                        });
                    }
                }
            }

            if (findings.length) {
                const severity = findings.some(f => f.severity === 'high') ? 'high'
                    : findings.some(f => f.severity === 'medium') ? 'medium' : 'low';
                anomalies.push({
                    id: a.id,
                    timestamp: a.timestamp,
                    user_id: a.user_id,
                    user_name: a.user_name,
                    user_email: a.user_email,
                    user_role: a.user_role,
                    ip_address: a.ip_address,
                    status: a.status,
                    severity,
                    score: findings.length * (severity === 'high' ? 40 : severity === 'medium' ? 25 : 10),
                    findings
                });
            }
        });

        const byType = {};
        anomalies.forEach(a => {
            a.findings.forEach(f => { byType[f.type] = (byType[f.type] || 0) + 1; });
        });

        res.json({
            data: anomalies,
            total: anomalies.length,
            window_hours: parseInt(hours),
            by_type: byType,
            rules: [
                { type: 'new_ip',           label: 'Sign-in from a previously unseen IP address' },
                { type: 'off_hours',        label: 'Attempt outside the 06:00-22:00 duty window' },
                { type: 'failed_burst',     label: 'Three or more failures from one address in 15 minutes' },
                { type: 'impossible_travel', label: 'Two sign-ins from different addresses within 15 minutes' }
            ]
        });
    } catch (err) {
        console.error('detectAnomalies:', err);
        res.status(500).json({ error: 'Failed to detect login anomalies' });
    }
};
