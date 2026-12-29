const User = require('../models/User');
const { hashPassword, comparePassword, needsRehash } = require('../utils/encryption');
const { generateOTP, saveOTP, verifyOTP } = require('../utils/otpService');
const {
    sendOTPEmail, sendResetEmail, verifyTransport,
    sendAccessRequestToAdmin, sendAccessRequestConfirmation, sendAccessDecision
} = require('../utils/emailService');
const { evaluatePassword, RULES } = require('../utils/passwordPolicy');
const permissionsConfig = require('../config/permissions');
const {
    SELF_REGISTER_ROLE, PERMISSIONS, ALL_PERMISSIONS, ROLES, permissionsFor, rolesWith
} = permissionsConfig;
const db = require('../config/db');
const jwt = require('jsonwebtoken');
const redis = require('../config/redis');
const { logAudit } = require('../utils/auditLogger');
const { OAuth2Client } = require('google-auth-library');
const crypto = require('crypto');

/**
 * Google OAuth (Module 1).
 *
 * The browser receives a signed Google ID token from Google Identity
 * Services and posts it here. The token is verified against Google's
 * published keys with this application's client id as the audience. The
 * verification is mandatory: an unverified token is never trusted, and the
 * server refuses Google sign-in outright when GOOGLE_CLIENT_ID is missing.
 */
const googleClientId = () => (process.env.GOOGLE_CLIENT_ID || '').trim();
let googleClient = null;
const getGoogleClient = () => {
    const clientId = googleClientId();
    if (!clientId) return null;
    if (!googleClient) googleClient = new OAuth2Client(clientId);
    return googleClient;
};

/**
 * The roles a visitor may select when registering.
 *
 * All four are offered so the sign-up screen shows the whole role model. The
 * selection is a *request*: an administrator grants it.
 */
const selfRegisterRoles = () => permissionsConfig.selfRegisterRoles();

/**
 * How long an access token lives before the client exchanges its refresh
 * token for a new one. The client refreshes transparently, so this only
 * controls how often that happens.
 */
const ACCESS_TOKEN_TTL = process.env.ACCESS_TOKEN_TTL || '15m';
const REFRESH_TOKEN_TTL = process.env.REFRESH_TOKEN_TTL || '7d';

const logActivity = async (userId, ipAddress, status, userAgent = null) => {
    await db.query(
        'INSERT INTO login_activity (user_id, ip_address, user_agent, status) VALUES ($1, $2, $3, $4)',
        [userId || null, ipAddress, userAgent, status]
    );
};

/**
 * Tell the applicant that their request was received, and tell the
 * administrators that one is waiting.
 *
 * The messages are sent in the background. A mail provider that is slow or
 * has run out of quota must not hold the applicant's registration open — the
 * request is already recorded, and the queue in the administration screen is
 * the authoritative place to see it.
 */
const notifyAccessRequest = async (user, request) => {
    // The applicant hears first — they are the one waiting.
    await sendAccessRequestConfirmation(
        { name: user.name, email: user.email },
        { name: user.name, email: user.email, requested_role: request.requested_role }
    ).catch(err => console.error(`Access request confirmation to ${user.email} failed: ${err.message}`));

    const admins = await User.findAdmins();
    for (const admin of admins) {
        await sendAccessRequestToAdmin(admin, {
            name: user.name,
            email: user.email,
            requested_role: request.requested_role,
            station: request.station,
            badge_number: request.badge_number
        }).catch(err => console.error(`Access request notification to ${admin.email} failed: ${err.message}`));
    }
    return admins.length;
};

/**
 * Raise an access request for a newly registered account.
 *
 * The request itself is recorded synchronously, so the queue is consistent
 * the moment the registration returns. The notifications follow.
 */
const raiseAccessRequest = async (user, request, req) => {
    const inserted = await db.query(
        `INSERT INTO access_requests (user_id, requested_role, status)
         VALUES ($1, $2, 'pending')
         ON CONFLICT (user_id) WHERE status = 'pending'
         DO UPDATE SET requested_role = EXCLUDED.requested_role, created_at = NOW()
         RETURNING id, created_at`,
        [user.id, request.requested_role]
    );

    await logAudit(user.id, 'ACCESS_REQUEST_RAISED', 'access_requests', inserted.rows[0]?.id,
        { email: user.email, requested_role: request.requested_role }, req.ip);

    // Fire and forget: the registration must not wait for the mail provider.
    notifyAccessRequest(user, request).catch(
        err => console.error(`Access request notification failed: ${err.message}`)
    );

    return { requestId: inserted.rows[0]?.id };
};

/**
 * Module 1 — account registration.
 *
 * A visitor registers with their own details and asks for the role they
 * intend to work in. The request is **validated on the server**: the role
 * must be one the platform knows, and the request is never honoured on
 * trust.
 *
 * The account is created in a *pending* state and an access request is
 * raised for an administrator to review. The one exception is the very first
 * administrator on an otherwise empty installation, which is created directly
 * as an Admin so the platform can be administered at all.
 *
 * The account is created unverified and an OTP is emailed. It cannot sign in
 * until the OTP is confirmed, so a mistyped or mistargeted email address
 * cannot be used to occupy a role.
 */
exports.register = async (req, res) => {
    try {
        const { name, email, password, badge_number, phone, rank, station } = req.body;
        const requestedRole = req.body.role;

        if (!name || !email || !password) {
            return res.status(400).json({ error: 'name, email and password are required' });
        }

        if (!/^\S+@\S+\.?\S*$/.test(email) || !email.includes('.')) {
            return res.status(400).json({ error: 'A valid email address is required' });
        }

        const strength = evaluatePassword(password);
        if (!strength.valid) {
            return res.status(400).json({
                error: 'Password does not meet the security policy.',
                details: strength
            });
        }

        // Validate the requested role. The request body is never trusted, so
        // the role is checked against the roles the platform knows.
        const allowed = selfRegisterRoles();
        const wantedRole = requestedRole || SELF_REGISTER_ROLE;

        if (!ROLES.includes(wantedRole)) {
            return res.status(400).json({ error: `role must be one of: ${ROLES.join(', ')}` });
        }
        if (!allowed.includes(wantedRole)) {
            return res.status(403).json({
                error: `Self-registration is limited to ${allowed.join(', ')}.`
            });
        }

        const existing = await User.findByEmail(email);

        // A refused applicant may apply again. The account is reopened rather
        // than duplicated, and the previous request is closed.
        const reopening = existing && existing.approval_status === 'rejected';
        if (existing && !reopening) {
            return res.status(409).json({ error: 'Email already registered' });
        }

        const hashed = hashPassword(password);

        // ── The first administrator on an empty installation ───────────────
        // Without this an installation could never be administered, because
        // every request would be waiting for an administrator that does not
        // exist. It is limited to the very first Admin and can be switched
        // off with FIRST_ADMIN_REGISTRATION=false.
        const adminCount = await User.countAdmins();
        const isFirstAdmin = wantedRole === 'Admin' &&
            adminCount === 0 &&
            permissionsConfig.firstAdminRegistrationEnabled();

        let userRec;
        if (reopening) {
            await db.query(
                `UPDATE users
                    SET name = $1, password_hash = $2, role = $3, requested_role = $4,
                        approval_status = 'pending', is_verified = FALSE, is_active = TRUE,
                        badge_number = $5, phone = $6, rank = $7, station = $8,
                        failed_attempts = 0, locked_until = NULL
                  WHERE id = $9`,
                [name, hashed, SELF_REGISTER_ROLE, wantedRole,
                    badge_number || null, phone || null, rank || null, station || null,
                    existing.id]
            );
            await db.query(
                `UPDATE access_requests SET status = 'rejected', reviewed_at = NOW(), review_note = 'Replaced by a new request'
                  WHERE user_id = $1 AND status = 'pending'`,
                [existing.id]
            );
            userRec = await User.findByEmail(email);
        } else {
            await User.createUser(name, email, hashed,
                isFirstAdmin ? 'Admin' : SELF_REGISTER_ROLE, {
                    badge_number, phone, rank, station,
                    is_verified: false,
                    approval_status: isFirstAdmin ? 'approved' : 'pending',
                    requested_role: isFirstAdmin ? null : wantedRole
                });
            userRec = await User.findByEmail(email);
        }
        if (!userRec) return res.status(500).json({ error: 'Could not create the account' });

        // Issue the account-verification OTP.
        const otp = generateOTP();
        await saveOTP(userRec.id, otp, 'register');
        const delivery = await sendOTPEmail(email, otp);

        await logAudit(userRec.id, 'REGISTER', 'users', userRec.id,
            { email, role: isFirstAdmin ? 'Admin' : SELF_REGISTER_ROLE, requested_role: wantedRole },
            req.ip);

        if (isFirstAdmin) {
            await logAudit(userRec.id, 'FIRST_ADMIN_REGISTERED', 'users', userRec.id,
                { email, role: 'Admin' }, req.ip);
        }

        // ── The access request ─────────────────────────────────────────────
        if (!isFirstAdmin) {
            await raiseAccessRequest(userRec, {
                requested_role: wantedRole,
                station,
                badge_number
            }, req);
        }

        const payload = {
            message: isFirstAdmin
                ? 'Account created as the first administrator. A verification code has been sent to your email.'
                : (delivery.delivered
                    ? 'Account created. A verification code has been sent to your email, and your access request is with an administrator for review.'
                    : 'Account created. The verification code could not be emailed - it has been printed in the server console.'),
            email: userRec.email,
            // The role the account will hold once the request is approved.
            role: isFirstAdmin ? 'Admin' : wantedRole,
            requested_role: isFirstAdmin ? null : wantedRole,
            // The role the account holds right now. A pending account holds
            // the least-privileged one until an administrator approves it.
            granted_role: userRec.role,
            approval_status: isFirstAdmin ? 'approved' : 'pending',
            requires_approval: !isFirstAdmin,
            delivered: delivery.delivered
        };
        if (!delivery.delivered) payload.delivery_error = delivery.error;
        res.status(201).json(payload);
    } catch (error) {
        console.error('register error:', error);
        res.status(error.statusCode || 500).json({ error: error.message || 'Internal server error' });
    }
};

/**
 * Re-issue an OTP for a pending registration or a login attempt.
 */
exports.resendOTP = async (req, res) => {
    try {
        const { email, purpose } = req.body;
        if (!email) return res.status(400).json({ error: 'email is required' });

        const user = await User.findByEmail(email);
        // Always report success so this endpoint cannot be used to enumerate accounts.
        const generic = { message: 'If the account exists, a new code has been sent.' };
        if (!user) return res.json(generic);

        const otp = generateOTP();
        await saveOTP(user.id, otp, purpose || 'login');
        const delivery = await sendOTPEmail(email, otp);

        const payload = {
            ...generic,
            delivered: delivery.delivered
        };
        if (!delivery.delivered) payload.delivery_error = delivery.error;
        res.json(payload);
    } catch (error) {
        console.error('resendOTP error:', error);
        res.status(500).json({ error: 'Internal server error' });
    }
};

/**
 * GET /api/auth/registration-options
 *
 * Public. The sign-up screen needs to know which roles may be requested, what
 * the password policy demands and whether the first administrator still has
 * to be registered by hand — none of which should require an existing
 * session. The full permission matrix stays behind authMiddleware.
 */
exports.getRegistrationOptions = async (_req, res) => {
    try {
        const allowed = selfRegisterRoles();
        const adminCount = await User.countAdmins();
        res.json({
            // Every role the platform knows, so the sign-up screen can show
            // the full list.
            all_roles: ROLES,
            // The roles a visitor may ask for.
            self_register_roles: allowed,
            // The role used when the request does not name one.
            assigned_role: SELF_REGISTER_ROLE,
            // Every request is reviewed by an administrator before the account
            // may sign in.
            requires_approval: true,
            // True while the installation has no administrator, in which case
            // the first account may register itself as one.
            first_admin_registration_available:
                adminCount === 0 && permissionsConfig.firstAdminRegistrationEnabled(),
            // The role that is granted directly when no administrator exists.
            first_admin_role: 'Admin',
            password_policy: RULES.map(r => ({ id: r.id, label: r.label }))
        });
    } catch (error) {
        console.error('getRegistrationOptions error:', error);
        res.status(500).json({ error: 'Internal server error' });
    }
};

/**
 * GET /api/auth/permissions
 *
 * Module 1 — the detailed role → permission mapping.
 * Powers the access-control matrix screen and the client-side guards.
 */
exports.getPermissions = async (req, res) => {
    try {
        res.json({
            roles: ROLES,
            matrix: PERMISSIONS,
            all_permissions: ALL_PERMISSIONS,
            // Which roles hold a given permission — used by the access-control
            // screen to explain the model.
            holders: Object.fromEntries(
                ALL_PERMISSIONS.map(p => [p, rolesWith(p)])
            ),
            // The caller's own permissions, so the client can gate its UI
            // without a second round trip.
            my_permissions: permissionsFor(req.user?.role)
        });
    } catch (error) {
        console.error('getPermissions error:', error);
        res.status(500).json({ error: 'Internal server error' });
    }
};

/**
 * GET /api/auth/email-transport
 * Reports whether the OTP mail transport is configured and reachable.
 * Used by the sign-in screen so an operator can see *why* a code did not
 * arrive instead of guessing.
 */
exports.getEmailTransport = async (_req, res) => {
    try {
        const status = await verifyTransport();
        res.json({
            ...status,
            otp_console_only: process.env.OTP_CONSOLE_ONLY === 'true'
        });
    } catch (error) {
        console.error('getEmailTransport error:', error);
        res.status(500).json({ error: 'Internal server error' });
    }
};

exports.login = async (req, res) => {
    try {
        const { email, password } = req.body;
        const ip = req.ip;
        const agent = req.headers['user-agent'] || null;

        const user = await User.findByEmail(email);
        if (!user) {
            await logActivity(null, ip, 'failed', agent);
            return res.status(401).json({ error: 'Invalid email or password' });
        }

        // The approval state comes first: it says whether the account may
        // sign in at all, whatever the verification state is.
        if (user.approval_status === 'rejected') {
            await logActivity(user.id, ip, 'rejected', agent);
            return res.status(403).json({
                error: 'Your access request was refused. Contact an administrator.',
                code: 'ACCOUNT_REJECTED',
                email: user.email
            });
        }

        // An account whose access request is still with an administrator
        // holds no privileges yet, so it may not sign in.
        if (user.approval_status === 'pending') {
            await logActivity(user.id, ip, 'pending_approval', agent);
            return res.status(403).json({
                error: 'Your access request is awaiting administrator approval. ' +
                       'You will be able to sign in once it is approved.',
                code: 'ACCOUNT_PENDING_APPROVAL',
                requested_role: user.requested_role,
                email: user.email
            });
        }

        if (!user.is_active) {
            return res.status(403).json({ error: 'Account disabled' });
        }

        // A registration that has not been confirmed by OTP cannot sign in.
        if (user.is_verified === false) {
            await logActivity(user.id, ip, 'unverified', agent);
            return res.status(403).json({
                error: 'Account verification is pending. Enter the code sent to your email.',
                code: 'ACCOUNT_UNVERIFIED',
                email: user.email
            });
        }

        if (user.locked_until && new Date(user.locked_until) > new Date()) {
            await logActivity(user.id, ip, 'locked', agent);
            return res.status(403).json({ error: 'Account locked. Try again later.' });
        }

        if (!comparePassword(password, user.password_hash)) {
            const attempts = user.failed_attempts + 1;
            if (attempts >= 3) {
                const lockUntil = new Date(Date.now() + 30 * 60000); // 30 minutes
                await User.lockAccount(user.id, lockUntil);
                await User.updateFailedAttempts(user.id, 0);
                await logActivity(user.id, ip, 'locked', agent);
                return res.status(403).json({ error: 'Account locked due to multiple failed attempts.' });
            } else {
                await User.updateFailedAttempts(user.id, attempts);
                await logActivity(user.id, ip, 'failed', agent);
                return res.status(401).json({ error: 'Invalid email or password' });
            }
        }

        // Transparently upgrade a legacy SHA-256 digest to bcrypt on sign-in.
        if (needsRehash(user.password_hash)) {
            await db.query(
                'UPDATE users SET password_hash = $1 WHERE id = $2',
                [hashPassword(password), user.id]
            ).catch(() => {});
            await logAudit(user.id, 'PASSWORD_HASH_UPGRADED', 'users', user.id, null, ip);
        }

        const otp = generateOTP();
        await saveOTP(user.id, otp, 'login');
        const delivery = await sendOTPEmail(user.email, otp);
        await logActivity(user.id, ip, 'success', agent);

        const payload = {
            message: delivery.delivered
                ? 'OTP sent to email'
                : 'Email delivery failed - the code has been printed in the server console.',
            email: user.email,
            delivered: delivery.delivered
        };
        if (!delivery.delivered) payload.delivery_error = delivery.error;
        res.json(payload);
    } catch (error) {
        console.error(error);
        res.status(500).json({ error: 'Internal server error' });
    }
};

exports.verifyOTP = async (req, res) => {
    try {
        const { email, otp } = req.body;
        const user = await User.findByEmail(email);

        if (!user) {
            return res.status(400).json({ error: 'Invalid request' });
        }

        // A code issued for registration can only be used to complete a
        // registration, and vice-versa.
        const isRegistration = user.is_verified === false;
        const isValid = await verifyOTP(user.id, otp, isRegistration ? 'register' : 'login');
        if (!isValid) {
            return res.status(400).json({ error: 'Invalid or expired OTP' });
        }

        // Completing the registration verification activates the account.
        if (isRegistration) {
            await User.markVerified(user.id);
            await logAudit(user.id, 'ACCOUNT_VERIFIED', 'users', user.id, { email }, req.ip);
            const fresh = await User.findById(user.id);

            // The address is confirmed, but the account still has no role
            // until an administrator approves the access request. No session
            // is issued for it.
            if (fresh.approval_status === 'pending') {
                return res.json({
                    message: 'Your email address is confirmed. Your access request is ' +
                             'with an administrator for review — you will be able to sign in ' +
                             'once it is approved.',
                    approval_status: 'pending',
                    requested_role: fresh.requested_role,
                    email: fresh.email
                });
            }

            const payload = { id: fresh.id, name: fresh.name, role: fresh.role, email: fresh.email };
            if (!process.env.JWT_SECRET || !process.env.JWT_REFRESH_SECRET) {
                throw new Error('JWT secrets missing');
            }
            const accessToken = jwt.sign(payload, process.env.JWT_SECRET, { expiresIn: ACCESS_TOKEN_TTL });
            const refreshToken = jwt.sign({ id: user.id }, process.env.JWT_REFRESH_SECRET, { expiresIn: REFRESH_TOKEN_TTL });
            return res.json({
                message: 'Account verified successfully',
                accessToken, refreshToken, user: payload
            });
        }

        // Defence in depth: a session is never issued to an account that is
        // still waiting for — or has been refused — administrator approval.
        if (user.approval_status === 'pending') {
            return res.status(403).json({
                error: 'Your access request is awaiting administrator approval.',
                code: 'ACCOUNT_PENDING_APPROVAL',
                email: user.email
            });
        }
        if (user.approval_status === 'rejected') {
            return res.status(403).json({
                error: 'Your access request was refused. Contact an administrator.',
                code: 'ACCOUNT_REJECTED',
                email: user.email
            });
        }

        await User.updateFailedAttempts(user.id, 0);
        await User.updateLastLogin(user.id);

        // Remove lock if it existed
        await db.query('UPDATE users SET locked_until = NULL WHERE id = $1', [user.id]);

        const payload = { id: user.id, name: user.name, role: user.role, email: user.email };

        if (!process.env.JWT_SECRET || !process.env.JWT_REFRESH_SECRET) throw new Error('JWT secrets missing');
        const accessToken = jwt.sign(payload, process.env.JWT_SECRET, { expiresIn: ACCESS_TOKEN_TTL });
        const refreshToken = jwt.sign({ id: user.id }, process.env.JWT_REFRESH_SECRET, { expiresIn: REFRESH_TOKEN_TTL });

        res.json({ accessToken, refreshToken, user: payload });
    } catch (error) {
        console.error(error);
        res.status(500).json({ error: 'Internal server error' });
    }
};

exports.refreshToken = async (req, res) => {
    try {
        const { refreshToken } = req.body;
        if (!refreshToken) return res.status(401).json({ error: 'Refresh token required' });

        const isBlacklisted = await redis.get(`bl_${refreshToken}`);
        if (isBlacklisted) return res.status(403).json({ error: 'Refresh token invalidated' });

        if (!process.env.JWT_REFRESH_SECRET || !process.env.JWT_SECRET)
            return res.status(500).json({ error: 'Server configuration error' });

        jwt.verify(refreshToken, process.env.JWT_REFRESH_SECRET, async (err, decoded) => {
            if (err) return res.status(403).json({ error: 'Invalid refresh token' });

            const user = await User.findById(decoded.id);
            if (!user) return res.status(403).json({ error: 'User not found' });
            if (!user.is_active) return res.status(403).json({ error: 'Account disabled' });

            // A session is never extended for an account that is waiting for
            // — or has been refused — administrator approval.
            if (user.approval_status === 'pending') {
                return res.status(403).json({
                    error: 'Your access request is awaiting administrator approval.',
                    code: 'ACCOUNT_PENDING_APPROVAL'
                });
            }
            if (user.approval_status === 'rejected') {
                return res.status(403).json({
                    error: 'Your access request was refused. Contact an administrator.',
                    code: 'ACCOUNT_REJECTED'
                });
            }

            const payload = { id: user.id, name: user.name, role: user.role, email: user.email };
            const accessToken = jwt.sign(payload, process.env.JWT_SECRET, { expiresIn: ACCESS_TOKEN_TTL });

            res.json({ accessToken });
        });
    } catch (error) {
        console.error(error);
        res.status(500).json({ error: 'Internal server error' });
    }
};

exports.logout = async (req, res) => {
    try {
        const { refreshToken } = req.body;
        if (refreshToken) {
            // Blacklist the refresh token for 7 days
            await redis.set(`bl_${refreshToken}`, '1', 'EX', 7 * 24 * 60 * 60);
        }
        res.json({ message: 'Logged out successfully' });
    } catch (error) {
        console.error(error);
        res.status(500).json({ error: 'Internal server error' });
    }
};

exports.getMe = async (req, res) => {
    try {
        const user = await User.findById(req.user.id);
        if (!user) return res.status(404).json({ error: 'User not found' });

        res.json({
            id: user.id,
            name: user.name,
            email: user.email,
            role: user.role,
            is_active: user.is_active,
            is_verified: user.is_verified,
            approval_status: user.approval_status,
            requested_role: user.requested_role,
            badge_number: user.badge_number,
            rank: user.rank,
            station: user.station,
            // The caller's own permissions, so the client gates its UI with
            // exactly what the server enforces.
            permissions: permissionsFor(user.role)
        });
    } catch (error) {
        console.error(error);
        res.status(500).json({ error: 'Internal server error' });
    }
};

exports.forgotPassword = async (req, res) => {
    try {
        const { email } = req.body;
        if (!email) return res.status(400).json({ error: 'email is required' });

        const user = await User.findByEmail(email);
        // Never reveal whether the address exists.
        const generic = { message: 'If the account exists, a password reset link has been sent to your email.' };
        if (!user) return res.json({ ...generic, delivered: false });

        const resetToken = crypto.randomBytes(32).toString('hex');
        const tokenExpiry = new Date(Date.now() + 15 * 60000); // 15 mins

        await db.query(
            `INSERT INTO otp_tokens (user_id, otp_code, purpose, expires_at) VALUES ($1, $2, 'reset', $3)`,
            [user.id, resetToken, tokenExpiry]
        );

        const resetLink = `${process.env.FRONTEND_URL || 'http://localhost:3000'}/reset-password?token=${resetToken}`;
        const delivery = await sendResetEmail(email, resetLink);

        await logAudit(user.id, 'FORGOT_PASSWORD', 'users', user.id, { email }, req.ip);

        const payload = { ...generic, delivered: delivery.delivered };
        if (!delivery.delivered) payload.delivery_error = delivery.error;
        // The token is echoed only when there is no mail transport to use.
        if (!delivery.delivered) payload.dev_token = resetToken;
        res.json(payload);
    } catch (error) {
        console.error('forgotPassword error:', error);
        res.status(500).json({ error: 'Failed to process forgot password' });
    }
};

exports.resetPassword = async (req, res) => {
    try {
        const { token, newPassword } = req.body;
        if (!token || !newPassword) return res.status(400).json({ error: 'Token and new password required' });

        const result = await db.query(
            `SELECT user_id FROM otp_tokens
             WHERE otp_code = $1 AND expires_at > NOW() AND (used = FALSE OR purpose = 'reset')`,
            [token]
        );

        if (result.rows.length === 0) return res.status(400).json({ error: 'Invalid or expired token' });
        const userId = result.rows[0].user_id;

        const hashed = hashPassword(newPassword);
        await db.query(`UPDATE users SET password_hash = $1 WHERE id = $2`, [hashed, userId]);
        await db.query(`UPDATE otp_tokens SET used = TRUE WHERE otp_code = $1`, [token]);
        
        await logAudit(userId, 'RESET_PASSWORD', 'users', userId, {}, req.ip);

        res.json({ message: 'Password reset successfully' });
    } catch (error) {
        console.error('resetPassword error:', error);
        res.status(500).json({ error: 'Failed to reset password' });
    }
};

exports.googleAuth = async (req, res) => {
    try {
        const clientId = googleClientId();
        if (!clientId) {
            // No client id means no token can be verified. Refuse rather than
            // guess, and tell the operator what is missing.
            return res.status(503).json({
                error: 'Google sign-in is not configured on the server. Set GOOGLE_CLIENT_ID and restart the API.',
                code: 'GOOGLE_NOT_CONFIGURED'
            });
        }

        const { token } = req.body || {};
        if (!token || typeof token !== 'string') {
            return res.status(400).json({ error: 'Token is required', code: 'GOOGLE_TOKEN_MISSING' });
        }

        // Verify the ID token's signature, issuer, expiry and audience against
        // Google's published keys. There is deliberately no decode-only
        // fallback: an unverified JWT would let anyone impersonate any account.
        let payload;
        try {
            const ticket = await getGoogleClient().verifyIdToken({
                idToken: token,
                audience: clientId
            });
            payload = ticket.getPayload();
        } catch (err) {
            console.warn('Google ID token rejected:', err.message);
            return res.status(401).json({
                error: 'Google sign-in could not be verified. Please try again.',
                code: 'GOOGLE_TOKEN_INVALID'
            });
        }

        if (!payload || !payload.email || payload.email_verified !== true) {
            return res.status(401).json({
                error: 'The Google account email address is not verified.',
                code: 'GOOGLE_EMAIL_UNVERIFIED'
            });
        }

        const email = String(payload.email).trim().toLowerCase();
        const name = payload.name || email.split('@')[0];
        const ip = req.ip;
        const agent = req.headers['user-agent'] || null;

        // Match an existing account by email (case-insensitive, so an account
        // registered with different capitalisation is still the same person).
        const existing = await db.query(
            'SELECT * FROM users WHERE LOWER(email) = $1 ORDER BY id LIMIT 1',
            [email]
        );
        let user = existing.rows[0];

        if (!user) {
            // A Google sign-in does not bypass the approval workflow. The
            // account is created unapproved and an access request is raised
            // for an administrator, exactly as a sign-up from the public
            // screen would be.
            const hashed = hashPassword(crypto.randomBytes(32).toString('hex'));
            await User.createUser(name, email, hashed, SELF_REGISTER_ROLE, {
                is_verified: true,
                approval_status: 'pending',
                requested_role: SELF_REGISTER_ROLE
            });
            user = await User.findByEmail(email);
            await logAudit(user.id, 'REGISTER_GOOGLE', 'users', user.id, { email }, ip);
            await logActivity(user.id, ip, 'pending_approval', agent);
            await raiseAccessRequest(user, {
                requested_role: SELF_REGISTER_ROLE,
                station: null,
                badge_number: null
            }, req);

            return res.status(403).json({
                error: 'Your account has been created and is awaiting administrator approval. ' +
                       'You will be able to sign in once it is approved.',
                code: 'ACCOUNT_PENDING_APPROVAL',
                email: user.email
            });
        }

        if (!user.is_active) return res.status(403).json({ error: 'Account disabled' });
        if (user.approval_status === 'pending') {
            return res.status(403).json({
                error: 'Your access request is awaiting administrator approval.',
                code: 'ACCOUNT_PENDING_APPROVAL',
                email: user.email
            });
        }
        if (user.approval_status === 'rejected') {
            return res.status(403).json({
                error: 'Your access request was refused. Contact an administrator.',
                code: 'ACCOUNT_REJECTED',
                email: user.email
            });
        }
        if (user.locked_until && new Date(user.locked_until) > new Date()) {
            await logActivity(user.id, ip, 'locked', agent);
            return res.status(403).json({
                error: 'Account locked. Try again later.',
                code: 'ACCOUNT_LOCKED'
            });
        }

        // Google has verified this address, so an approved account that was
        // still waiting on email verification can be marked verified.
        if (user.is_verified === false) {
            await User.markVerified(user.id);
            await logAudit(user.id, 'ACCOUNT_VERIFIED_GOOGLE', 'users', user.id, { email }, ip);
        }

        await User.updateFailedAttempts(user.id, 0);
        await User.updateLastLogin(user.id);
        await logActivity(user.id, ip, 'success', agent);
        await logAudit(user.id, 'LOGIN_GOOGLE', 'users', user.id, { email }, ip);

        if (!process.env.JWT_SECRET || !process.env.JWT_REFRESH_SECRET) {
            console.error('googleAuth: JWT secrets are not configured');
            return res.status(500).json({ error: 'Server configuration error' });
        }

        const payloadOut = { id: user.id, name: user.name, role: user.role, email: user.email };
        const accessToken = jwt.sign(payloadOut, process.env.JWT_SECRET, { expiresIn: ACCESS_TOKEN_TTL });
        const refreshToken = jwt.sign({ id: user.id }, process.env.JWT_REFRESH_SECRET, { expiresIn: REFRESH_TOKEN_TTL });

        res.json({ accessToken, refreshToken, user: payloadOut });
    } catch (error) {
        console.error('googleAuth error:', error);
        res.status(500).json({ error: 'Google authentication failed' });
    }
};

