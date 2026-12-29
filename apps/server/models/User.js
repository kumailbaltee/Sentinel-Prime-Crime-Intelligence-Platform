const db = require('../config/db');

/**
 * The accounts registered on the platform.
 *
 * A signup creates an account in one of three approval states:
 *
 *   'approved' — the account may sign in and holds the role in `role`.
 *   'pending'  — the account is waiting for an administrator to review the
 *                access request; it holds no privileges at all.
 *   'rejected' — an administrator refused the request.
 *
 * The role an account asked for is kept in `requested_role` until it is
 * approved, so a pending account never carries a role it has not been given.
 */
class User {
    static async findByEmail(email) {
        const result = await db.query('SELECT * FROM users WHERE email = $1', [email]);
        return result.rows[0];
    }

    static async findById(id) {
        const result = await db.query('SELECT * FROM users WHERE id = $1', [id]);
        return result.rows[0];
    }

    static async createUser(name, email, passwordHash, role, profile = {}) {
        const result = await db.query(
            `INSERT INTO users (name, email, password_hash, role, badge_number, phone, rank, station,
                                is_verified, approval_status, requested_role)
             VALUES ($1, $2, $3, $4, $5, $6, $7, $8, $9, $10, $11) RETURNING id`,
            [
                name, email, passwordHash, role,
                profile.badge_number || null,
                profile.phone || null,
                profile.rank || null,
                profile.station || null,
                profile.is_verified === false ? false : true,
                profile.approval_status || 'approved',
                profile.requested_role || null
            ]
        );
        return result.rows[0].id;
    }

    static async updateFailedAttempts(userId, count) {
        await db.query('UPDATE users SET failed_attempts = $1 WHERE id = $2', [count, userId]);
    }

    static async lockAccount(userId, lockUntil) {
        await db.query('UPDATE users SET locked_until = $1 WHERE id = $2', [lockUntil, userId]);
    }

    static async updateLastLogin(userId) {
        await db.query('UPDATE users SET last_login = NOW() WHERE id = $1', [userId]);
    }

    static async markVerified(userId) {
        await db.query('UPDATE users SET is_verified = TRUE WHERE id = $1', [userId]);
    }

    /**
     * Grant a role to an account and mark it approved.
     * The role is written to `role` — the column the API enforces.
     */
    static async grantRole(userId, role) {
        const result = await db.query(
            `UPDATE users
                SET role = $1, requested_role = NULL, approval_status = 'approved',
                    is_active = TRUE
              WHERE id = $2
              RETURNING id, name, email, role, is_active, is_verified, approval_status`,
            [role, userId]
        );
        return result.rows[0];
    }

    /** Refuse an account's access request. */
    static async rejectApproval(userId) {
        const result = await db.query(
            `UPDATE users
                SET approval_status = 'rejected', is_active = FALSE
              WHERE id = $1
              RETURNING id, name, email, role, is_active, is_verified, approval_status`,
            [userId]
        );
        return result.rows[0];
    }

    /** How many administrators exist? Used to decide the first-admin rule. */
    static async countAdmins() {
        const result = await db.query(
            `SELECT COUNT(*)::int AS c FROM users WHERE role = 'Admin' AND is_active = TRUE`
        );
        return result.rows[0].c;
    }

    /** The administrators an access request should be sent to. */
    static async findAdmins() {
        const result = await db.query(
            `SELECT id, name, email FROM users
              WHERE role = 'Admin' AND is_active = TRUE AND is_verified = TRUE
              ORDER BY id ASC`
        );
        return result.rows;
    }
}

module.exports = User;
