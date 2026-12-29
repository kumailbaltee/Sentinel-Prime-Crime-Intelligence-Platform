/**
 * Module 1 — user account administration.
 *
 * This is the Admin role's entire remit: the registered accounts, their
 * status, their role and their registration details. No operational data is
 * exposed here.
 */
const User = require('../models/User');
const { hashPassword } = require('../utils/encryption');
const { evaluatePassword } = require('../utils/passwordPolicy');
const { ROLES, permissionsFor } = require('../config/permissions');
const db = require('../config/db');
const redis = require('../config/redis');
const { checkHealth, ML_SERVICE_URL } = require('../utils/mlClient');
const { logAudit } = require('../utils/auditLogger');
const { sendAccessDecision } = require('../utils/emailService');

/**
 * GET /api/admin/users
 * The register of registered users, with their registration details.
 */
exports.getUsers = async (req, res) => {
    try {
        const { role, q, status } = req.query;
        const where = ['1=1'];
        const params = [];

        if (role && role !== 'All') {
            params.push(role);
            where.push(`role = $${params.length}`);
        }
        if (status && status !== 'All') {
            params.push(status);
            where.push(`approval_status = $${params.length}`);
        }
        if (q) {
            params.push(`%${q}%`);
            const p = params.length;
            where.push(`(name ILIKE $${p} OR email ILIKE $${p} OR badge_number ILIKE $${p})`);
        }

        const result = await db.query(
            `SELECT id, name, email, role, requested_role, badge_number, phone, rank, station,
                    is_active, is_verified, approval_status, failed_attempts, locked_until,
                    last_login, created_at
             FROM users
             WHERE ${where.join(' AND ')}
             ORDER BY id ASC`,
            params
        );
        res.json(result.rows);
    } catch (error) {
        console.error('Error fetching users:', error);
        res.status(500).json({ error: 'Internal server error' });
    }
};

/**
 * GET /api/admin/users/:id
 * The full registration record for one account.
 */
exports.getUser = async (req, res) => {
    try {
        const { id } = req.params;
        const rows = (await db.query(
            `SELECT u.id, u.name, u.email, u.role, u.badge_number, u.phone, u.rank, u.station,
                    u.is_active, u.is_verified, u.failed_attempts, u.locked_until,
                    u.last_login, u.created_at,
                    (SELECT COUNT(*)::int FROM login_activity la WHERE la.user_id = u.id) AS login_count,
                    (SELECT MAX(la.timestamp) FROM login_activity la WHERE la.user_id = u.id) AS last_seen
             FROM users u WHERE u.id = $1`,
            [id]
        )).rows;

        if (!rows.length) return res.status(404).json({ error: 'User not found' });

        const activity = (await db.query(
            `SELECT a.id, a.action, a.table_name, a.record_id, a.ip_address, a.timestamp
             FROM audit_logs a
             WHERE a.user_id = $1 AND a.table_name = 'users'
             ORDER BY a.timestamp DESC
             LIMIT 50`,
            [id]
        )).rows;

        res.json({ user: rows[0], registration_activity: activity });
    } catch (error) {
        console.error('Error fetching user:', error);
        res.status(500).json({ error: 'Internal server error' });
    }
};

/**
 * POST /api/admin/users
 * Create an account directly, for example when an officer cannot complete the
 * emailed sign-up yet. The account is created verified so it can be used
 * immediately, and the role is chosen here by the administrator.
 */
exports.createUser = async (req, res) => {
    try {
        const { name, email, password, role, badge_number, phone, rank, station } = req.body;
        if (!name || !email || !password || !role) {
            return res.status(400).json({ error: 'name, email, password and role are required' });
        }
        if (!ROLES.includes(role)) {
            return res.status(400).json({ error: `role must be one of: ${ROLES.join(', ')}` });
        }
        if (!/^\S+@\S+\.\S+$/.test(email)) {
            return res.status(400).json({ error: 'A valid email address is required' });
        }

        const strength = evaluatePassword(password);
        if (!strength.valid) {
            return res.status(400).json({
                error: 'Password does not meet the security policy.',
                details: strength
            });
        }

        const existing = await User.findByEmail(email);
        if (existing) {
            return res.status(409).json({ error: 'Email already registered' });
        }

        const hashed = hashPassword(password);
        const userId = await User.createUser(name, email, hashed, role, {
            badge_number, phone, rank, station,
            is_verified: true
        });

        await logAudit(req.user.id, 'CREATE_USER', 'users', userId,
            { email, role, badge_number }, req.ip);

        res.status(201).json({
            message: 'User created successfully',
            user: { id: userId, name, email, role, is_active: true, is_verified: true }
        });
    } catch (error) {
        console.error('Error creating user:', error);
        res.status(500).json({ error: 'Internal server error' });
    }
};

/**
 * PUT /api/admin/users/:id/status
 * Enable or disable an account.
 */
exports.updateUserStatus = async (req, res) => {
    try {
        const { id } = req.params;
        const { is_active } = req.body;

        if (typeof is_active !== 'boolean') {
            return res.status(400).json({ error: 'is_active field must be a boolean' });
        }

        // Prevent self-deactivation.
        if (req.user && req.user.id === parseInt(id) && !is_active) {
            return res.status(400).json({ error: 'You cannot deactivate your own account.' });
        }

        const result = await db.query(
            `UPDATE users SET is_active = $1 WHERE id = $2 RETURNING id, name, email, role, is_active`,
            [is_active, id]
        );

        if (result.rows.length === 0) {
            return res.status(404).json({ error: 'User not found' });
        }

        // A disabled account must not keep an active session.
        if (!is_active) {
            await db.query('DELETE FROM otp_tokens WHERE user_id = $1', [id]);
        }

        await logAudit(req.user.id, 'UPDATE_USER_STATUS', 'users', id,
            { is_active }, req.ip);

        res.json({
            message: 'User status updated successfully',
            user: result.rows[0]
        });
    } catch (error) {
        console.error('Error updating user status:', error);
        res.status(500).json({ error: 'Internal server error' });
    }
};

/**
 * PUT /api/admin/users/:id/role
 * Change the role of a registered account.
 *
 * This is the only way an account acquires a role beyond the one it
 * registered with — a visitor can never grant themselves a role.
 */
exports.updateUserRole = async (req, res) => {
    try {
        const { id } = req.params;
        const { role } = req.body;

        if (!role || !ROLES.includes(role)) {
            return res.status(400).json({ error: `role must be one of: ${ROLES.join(', ')}` });
        }

        const current = (await db.query('SELECT id, role FROM users WHERE id = $1', [id])).rows[0];
        if (!current) return res.status(404).json({ error: 'User not found' });

        // An administrator cannot change their own role and lock themselves out.
        if (req.user && req.user.id === parseInt(id) && role !== current.role) {
            return res.status(400).json({ error: 'You cannot change your own role.' });
        }

        const result = await db.query(
            'UPDATE users SET role = $1 WHERE id = $2 RETURNING id, name, email, role, is_active',
            [role, id]
        );

        await logAudit(req.user.id, 'UPDATE_USER_ROLE', 'users', id,
            { from: current.role, to: role }, req.ip);

        res.json({
            message: `Role updated to ${role}`,
            user: result.rows[0],
            permissions: permissionsFor(role)
        });
    } catch (error) {
        console.error('Error updating user role:', error);
        res.status(500).json({ error: 'Internal server error' });
    }
};

/**
 * GET /api/admin/requests
 *
 * The access requests waiting for a decision.
 *
 * Every account registered from the public sign-up screen lands here. The
 * administrator grants the requested role or refuses the account; nothing
 * else in the platform may change a person's role.
 */
exports.getAccessRequests = async (req, res) => {
    try {
        const status = req.query.status || 'pending';

        const where = status === 'All' ? '1=1' : 'r.status = $1';
        const params = status === 'All' ? [] : [status];

        const result = await db.query(
            `SELECT r.id, r.user_id, r.requested_role, r.status, r.review_note,
                    r.reviewed_by, r.reviewed_at, r.created_at,
                    u.name, u.email, u.badge_number, u.rank, u.station, u.phone,
                    u.is_verified, u.approval_status, u.role AS current_role,
                    reviewer.name AS reviewer_name
               FROM access_requests r
               JOIN users u ON u.id = r.user_id
          LEFT JOIN users reviewer ON reviewer.id = r.reviewed_by
              WHERE ${where}
              ORDER BY r.created_at ASC`,
            params
        );

        const counts = (await db.query(
            `SELECT status, COUNT(*)::int AS c FROM access_requests GROUP BY status`
        )).rows;

        res.json({
            requests: result.rows,
            counts: Object.fromEntries(counts.map(c => [c.status, c.c])),
            pending: counts.find(c => c.status === 'pending')?.c || 0
        });
    } catch (error) {
        console.error('Error fetching access requests:', error);
        res.status(500).json({ error: 'Internal server error' });
    }
};

/**
 * POST /api/admin/requests/:id/approve
 *
 * Grant the requested role. The role is written to the account and the
 * request is closed, and the applicant is told the outcome.
 */
exports.approveAccessRequest = async (req, res) => {
    try {
        const { id } = req.params;

        const rows = (await db.query(
            `SELECT r.id, r.user_id, r.requested_role, r.status, u.name, u.email
               FROM access_requests r
               JOIN users u ON u.id = r.user_id
              WHERE r.id = $1`,
            [id]
        )).rows;

        if (!rows.length) return res.status(404).json({ error: 'Access request not found' });

        const request = rows[0];
        if (request.status !== 'pending') {
            return res.status(400).json({ error: `This request has already been ${request.status}.` });
        }
        if (!ROLES.includes(request.requested_role)) {
            return res.status(400).json({ error: 'The requested role is not a role this platform knows.' });
        }

        // The account must have confirmed its email address before it is
        // granted access.
        const account = await User.findById(request.user_id);
        if (!account) return res.status(404).json({ error: 'User not found' });
        if (!account.is_verified) {
            return res.status(400).json({
                error: 'This account has not confirmed its email address yet. ' +
                       'It can be approved once the emailed code has been entered.'
            });
        }

        const updated = await User.grantRole(request.user_id, request.requested_role);

        await db.query(
            `UPDATE access_requests
                SET status = 'approved', reviewed_by = $1, reviewed_at = NOW(), review_note = $2
              WHERE id = $3`,
            [req.user.id, req.body?.note || null, id]
        );

        await logAudit(req.user.id, 'ACCESS_REQUEST_APPROVED', 'access_requests', id,
            { user_id: request.user_id, email: request.email, role: request.requested_role },
            req.ip);

        // The applicant is told in the background: the decision is already
        // recorded, and a slow mail provider must not hold the screen up.
        sendAccessDecision(
            { name: request.name, email: request.email },
            { name: request.name, email: request.email, role: request.requested_role, approved: true, note: req.body?.note || null }
        ).catch(err => console.error(`Access decision email to ${request.email} failed: ${err.message}`));

        res.json({
            message: `${request.name} is now a ${request.requested_role}.`,
            user: updated
        });
    } catch (error) {
        console.error('Error approving access request:', error);
        res.status(500).json({ error: 'Internal server error' });
    }
};

/**
 * POST /api/admin/requests/:id/reject
 *
 * Refuse the access request. The account is disabled so it can never sign
 * in, and the applicant is told the outcome.
 */
exports.rejectAccessRequest = async (req, res) => {
    try {
        const { id } = req.params;

        const rows = (await db.query(
            `SELECT r.id, r.user_id, r.requested_role, r.status, u.name, u.email
               FROM access_requests r
               JOIN users u ON u.id = r.user_id
              WHERE r.id = $1`,
            [id]
        )).rows;

        if (!rows.length) return res.status(404).json({ error: 'Access request not found' });

        const request = rows[0];
        if (request.status !== 'pending') {
            return res.status(400).json({ error: `This request has already been ${request.status}.` });
        }

        const updated = await User.rejectApproval(request.user_id);

        await db.query(
            `UPDATE access_requests
                SET status = 'rejected', reviewed_by = $1, reviewed_at = NOW(), review_note = $2
              WHERE id = $3`,
            [req.user.id, req.body?.note || null, id]
        );

        // The account may not keep an active session.
        await db.query('DELETE FROM otp_tokens WHERE user_id = $1', [request.user_id]);

        await logAudit(req.user.id, 'ACCESS_REQUEST_REJECTED', 'access_requests', id,
            { user_id: request.user_id, email: request.email, role: request.requested_role },
            req.ip);

        // The applicant is told in the background — see the approval path.
        sendAccessDecision(
            { name: request.name, email: request.email },
            { name: request.name, email: request.email, role: request.requested_role, approved: false, note: req.body?.note || null }
        ).catch(err => console.error(`Access decision email to ${request.email} failed: ${err.message}`));

        res.json({
            message: `The access request from ${request.name} was refused.`,
            user: updated
        });
    } catch (error) {
        console.error('Error rejecting access request:', error);
        res.status(500).json({ error: 'Internal server error' });
    }
};

/**
 * GET /api/admin/health
 * Service reachability and the state of the registered accounts. It reports
 * nothing about operational data — that is not the Admin's remit.
 */
exports.getSystemHealth = async (req, res) => {
    const started = Date.now();
    const checks = {};

    // ── PostgreSQL ─────────────────────────────────────────────────────────
    try {
        const t0 = Date.now();
        const r = await db.query('SELECT version() AS v, now() AS now');
        checks.database = {
            status: 'up',
            latency_ms: Date.now() - t0,
            engine: String(r.rows[0].v).split(' ').slice(0, 2).join(' '),
            server_time: r.rows[0].now
        };
    } catch (err) {
        checks.database = { status: 'down', error: err.message };
    }

    // ── Redis ──────────────────────────────────────────────────────────────
    try {
        const t0 = Date.now();
        const pong = await redis.ping();
        checks.redis = {
            status: pong === 'PONG' ? 'up' : 'degraded',
            latency_ms: Date.now() - t0
        };
    } catch (err) {
        checks.redis = { status: 'down', error: err.message };
    }

    // ── Machine-learning service ───────────────────────────────────────────
    const mlStatus = await checkHealth();
    checks.ml_service = mlStatus.up
        ? { status: 'up', url: ML_SERVICE_URL, detail: mlStatus.detail }
        : {
            status: 'down',
            url: ML_SERVICE_URL,
            error: 'The AI service is not responding.'
        };

    // ── The registered accounts ────────────────────────────────────────────
    let accounts = {};
    try {
        const r = await db.query(`
            SELECT
              (SELECT COUNT(*) FROM users)::int                      AS total,
              (SELECT COUNT(*) FROM users WHERE is_active)::int      AS active,
              (SELECT COUNT(*) FROM users WHERE is_verified)::int    AS verified,
              (SELECT COUNT(*) FROM users WHERE NOT is_verified)::int AS pending_verification,
              (SELECT COUNT(*) FROM users WHERE approval_status = 'pending')::int AS pending_approval,
              (SELECT COUNT(*) FROM users WHERE locked_until > NOW())::int AS locked
        `);
        accounts = r.rows[0];

        const byRole = (await db.query(
            'SELECT role, COUNT(*)::int AS c FROM users GROUP BY role ORDER BY role'
        )).rows;
        accounts.by_role = Object.fromEntries(byRole.map(x => [x.role, x.c]));
    } catch (err) {
        accounts = { error: err.message };
    }

    const services = Object.values(checks);
    const healthy = services.every(s => s.status === 'up');

    res.json({
        status: healthy ? 'healthy' : 'degraded',
        checked_at: new Date().toISOString(),
        duration_ms: Date.now() - started,
        services: checks,
        accounts
    });
};
