const pool = require('../config/db');
const bcrypt = require('bcryptjs');
const jwt = require('jsonwebtoken');
const { sendOTPEmail, sendResetPasswordEmail } = require('../utils/mailer');
const { OAuth2Client } = require('google-auth-library');
const googleClient = new OAuth2Client(process.env.GOOGLE_CLIENT_ID);

const JWT_SECRET = process.env.JWT_SECRET;
const JWT_REFRESH_SECRET = process.env.JWT_REFRESH_SECRET || 'refresh_secret_key';

// ─── Helpers ─────────────────────────────────────────────────────────────────

const generateOTP = () => Math.floor(100000 + Math.random() * 900000).toString();

const generateToken = (user) =>
    jwt.sign(
        { id: user.id || user.user_id, email: user.email, role: user.role_name || user.role },
        JWT_SECRET,
        { expiresIn: '15m' } // Changed to 15 mins for access token
    );

const generateRefreshToken = (user) =>
    jwt.sign(
        { id: user.id || user.user_id },
        JWT_REFRESH_SECRET,
        { expiresIn: '7d' } // 7 days refresh token
    );

// Get role_id from role name
const getRoleId = async (roleName) => {
    const r = await pool.query('SELECT id as role_id FROM user_roles WHERE role_name = $1', [roleName]);
    if (r.rows.length === 0) {
        // default to officer (role_id 2 assuming admin is 1)
        const check = await pool.query('SELECT id FROM user_roles WHERE role_name = $1', ['officer']);
        return check.rows.length > 0 ? check.rows[0].id : 2;
    }
    return r.rows[0].role_id;
};

const logAudit = async (user_id, action, table_name, record_id, ip_address) => {
    try {
        await pool.query(
            `INSERT INTO audit_logs (user_id, action, table_name, record_id, ip_address) 
             VALUES ($1, $2, $3, $4, $5)`,
            [user_id, action, table_name, record_id, ip_address]
        );
    } catch (e) {
        console.error('Audit log failed:', e.message);
    }
};

const validatePassword = (password) => {
    if (!password || password.length < 6) return 'Password must be at least 6 characters long';
    return null;
};

// ─── Register ─────────────────────────────────────────────────────────────────

const register = async (req, res) => {
    const { fullName, email, password, role, badgeId, department, phone } = req.body;
    try {
        const passError = validatePassword(password);
        if (passError) return res.status(400).json({ success: false, message: passError });

        const existing = await pool.query('SELECT id FROM users WHERE email = $1', [email]);
        if (existing.rows.length > 0) {
            return res.status(400).json({ success: false, message: 'Email already registered' });
        }

        const password_hash = await bcrypt.hash(password, 10);
        const role_id = await getRoleId(role || 'officer');

        const result = await pool.query(
            `INSERT INTO users (name, email, password_hash, role, is_active)
             VALUES ($1, $2, $3, $4, false)
             RETURNING id, email, name`,
            [fullName, email, password_hash, role || 'officer']
        );

        const user = result.rows[0];
        await logAudit(user.id, 'REGISTER', 'users', user.id, req.ip);

        const otpCode = generateOTP();
        const expiresAt = new Date(Date.now() + 10 * 60000);
        
        await pool.query(
            'INSERT INTO otp_tokens (user_id, otp_code, expires_at) VALUES ($1, $2, $3)',
            [user.id, otpCode, expiresAt]
        );

        const emailSent = await sendOTPEmail(email, otpCode, fullName);

        if (!emailSent) {
            return res.status(500).json({ success: false, message: 'Failed to send OTP email. Please try again.' });
        }

        res.json({
            success: true,
            userId: user.id,
            otpCode: otpCode,
            message: `Registration successful! Your OTP is ${otpCode}`
        });
    } catch (error) {
        console.error('Register error:', error.message);
        res.status(500).json({ success: false, message: 'Registration failed: ' + error.message });
    }
};

// ─── Verify OTP ───────────────────────────────────────────────────────────────

const verifyOTP = async (req, res) => {
    const { userId, otpCode } = req.body;
    try {
        const tokenRes = await pool.query(
            'SELECT id, otp_code, expires_at FROM otp_tokens WHERE user_id = $1 AND used = false ORDER BY created_at DESC LIMIT 1',
            [userId]
        );
        if (tokenRes.rows.length === 0)
            return res.status(404).json({ success: false, message: 'No active OTP found' });

        const tokenRecord = tokenRes.rows[0];
        if (tokenRecord.otp_code !== otpCode)
            return res.status(400).json({ success: false, message: 'Invalid OTP' });
        if (new Date() > new Date(tokenRecord.expires_at))
            return res.status(400).json({ success: false, message: 'OTP expired' });

        // Mark OTP as used
        await pool.query('UPDATE otp_tokens SET used = true WHERE id = $1', [tokenRecord.id]);
        
        // Activate user
        await pool.query('UPDATE users SET is_active = true WHERE id = $1', [userId]);

        await logAudit(userId, 'VERIFY_OTP', 'users', userId, req.ip);

        res.json({ success: true, message: 'Email verified! You can now login.' });
    } catch (error) {
        console.error('VerifyOTP error:', error.message);
        res.status(500).json({ success: false, message: 'Server error' });
    }
};

// ─── Login ────────────────────────────────────────────────────────────────────

const login = async (req, res) => {
    const { email, password } = req.body;
    try {
        const result = await pool.query(
            `SELECT id, email, name, password_hash, is_active, role
             FROM users
             WHERE email = $1`,
            [email]
        );

        if (result.rows.length === 0)
            return res.status(401).json({ success: false, message: 'Invalid credentials' });

        const user = result.rows[0];

        if (!user.is_active)
            return res.status(401).json({ success: false, message: 'Account is deactivated' });

        const isValid = await bcrypt.compare(password, user.password_hash);
        if (!isValid) {
            await pool.query('UPDATE users SET failed_attempts = failed_attempts + 1 WHERE id = $1', [user.id]);
            await logAudit(user.id, 'LOGIN_FAILED', 'users', user.id, req.ip);
            return res.status(401).json({ success: false, message: 'Invalid credentials' });
        }

        // Generate OTP for MFA
        const otpCode = generateOTP();
        const expiresAt = new Date(Date.now() + 10 * 60000);
        await pool.query(
            'INSERT INTO otp_tokens (user_id, otp_code, expires_at) VALUES ($1, $2, $3)',
            [user.id, otpCode, expiresAt]
        );

        const emailSent = await sendOTPEmail(email, otpCode, user.name);
        
        await logAudit(user.id, 'MFA_INITIATED', 'otp_tokens', user.id, req.ip);

        if (!emailSent) {
            return res.status(500).json({ success: false, message: 'Failed to send OTP. Check email configuration.' });
        }

        res.json({ success: true, requiresMFA: true, userId: user.id, otpCode: otpCode, message: `OTP code is ${otpCode}` });
    } catch (error) {
        console.error('Login error:', error.message);
        res.status(500).json({ success: false, message: 'Server error' });
    }
};

// ─── Verify Login MFA ─────────────────────────────────────────────────────────

const verifyLoginMFA = async (req, res) => {
    const { userId, otpCode } = req.body;
    try {
        const result = await pool.query(
            `SELECT id, email, name, is_active, role
             FROM users
             WHERE id = $1`,
            [userId]
        );

        if (result.rows.length === 0)
            return res.status(404).json({ success: false, message: 'User not found' });

        const user = result.rows[0];
        
        const tokenRes = await pool.query(
            'SELECT id, otp_code, expires_at FROM otp_tokens WHERE user_id = $1 AND used = false ORDER BY created_at DESC LIMIT 1',
            [userId]
        );
        
        if (tokenRes.rows.length === 0) return res.status(400).json({ success: false, message: 'No active OTP' });
        const tokenRecord = tokenRes.rows[0];
        
        if (tokenRecord.otp_code !== otpCode) {
            await logAudit(userId, 'MFA_FAILED', 'otp_tokens', tokenRecord.id, req.ip);
            return res.status(400).json({ success: false, message: 'Invalid OTP' });
        }
        if (new Date() > new Date(tokenRecord.expires_at))
            return res.status(400).json({ success: false, message: 'OTP expired' });

        // Mark OTP as used
        await pool.query('UPDATE otp_tokens SET used = true WHERE id = $1', [tokenRecord.id]);
        
        await pool.query('UPDATE users SET last_login = NOW(), failed_attempts = 0 WHERE id = $1', [userId]);

        await logAudit(userId, 'LOGIN_SUCCESS', 'users', userId, req.ip);

        const token = generateToken(user);
        const refreshToken = generateRefreshToken(user);
        
        res.json({
            success: true,
            token,
            refreshToken,
            user: { id: user.id, name: user.name, email: user.email, role: user.role }
        });
    } catch (error) {
        console.error('MFA verify error:', error.message);
        res.status(500).json({ success: false, message: 'Server error' });
    }
};

// ─── Refresh Token ────────────────────────────────────────────────────────────

const refreshToken = async (req, res) => {
    const { token } = req.body;
    if (!token) return res.status(401).json({ success: false, message: 'Refresh token required' });
    
    try {
        const blacklistCheck = await pool.query(`SELECT token FROM token_blacklist WHERE token = $1`, [token]);
        if (blacklistCheck.rows.length > 0) return res.status(401).json({ success: false, message: 'Token revoked' });

        const decoded = jwt.verify(token, JWT_REFRESH_SECRET);
        
        const result = await pool.query(
            'SELECT id, email, name, role FROM users WHERE id = $1', 
            [decoded.id]
        );
        if(result.rows.length === 0) return res.status(404).json({ success: false, message: 'User not found' });
        
        const newAccessToken = generateToken(result.rows[0]);
        res.json({ success: true, token: newAccessToken });
    } catch (error) {
        res.status(401).json({ success: false, message: 'Invalid refresh token' });
    }
}

// ─── Forgot Password ──────────────────────────────────────────────────────────

const forgotPassword = async (req, res) => {
    const { email } = req.body;
    try {
        const result = await pool.query('SELECT id, name FROM users WHERE email = $1', [email]);
        if (result.rows.length === 0)
            return res.status(404).json({ success: false, message: 'User not found' });

        const user = result.rows[0];
        const otpCode = generateOTP();
        const expiresAt = new Date(Date.now() + 10 * 60000);

        await pool.query('INSERT INTO otp_tokens (user_id, otp_code, expires_at) VALUES ($1, $2, $3)', [user.id, otpCode, expiresAt]);
        await sendResetPasswordEmail(email, otpCode, user.name);

        await logAudit(user.id, 'PASSWORD_RESET_REQUESTED', 'users', user.id, req.ip);

        res.json({ success: true, message: 'Reset OTP sent to your email.' });
    } catch (error) {
        console.error('ForgotPassword error:', error.message);
        res.status(500).json({ success: false, message: 'Server error' });
    }
};

// ─── Reset Password ───────────────────────────────────────────────────────────

const resetPassword = async (req, res) => {
    const { email, otpCode, newPassword } = req.body;
    try {
        const result = await pool.query('SELECT id FROM users WHERE email = $1', [email]);
        if (result.rows.length === 0) return res.status(404).json({ success: false, message: 'User not found' });
        const user = result.rows[0];
        
        const tokenRes = await pool.query(
            'SELECT id, otp_code, expires_at FROM otp_tokens WHERE user_id = $1 AND used = false ORDER BY created_at DESC LIMIT 1',
            [user.id]
        );
        if (tokenRes.rows.length === 0) return res.status(400).json({ success: false, message: 'No active OTP' });
        const tokenRecord = tokenRes.rows[0];

        if (tokenRecord.otp_code !== otpCode) return res.status(400).json({ success: false, message: 'Invalid OTP' });
        if (new Date() > new Date(tokenRecord.expires_at)) return res.status(400).json({ success: false, message: 'OTP expired' });

        const passError = validatePassword(newPassword);
        if (passError) return res.status(400).json({ success: false, message: passError });

        const hashed = await bcrypt.hash(newPassword, 10);
        
        await pool.query('UPDATE users SET password_hash = $1 WHERE id = $2', [hashed, user.id]);
        await pool.query('UPDATE otp_tokens SET used = true WHERE id = $1', [tokenRecord.id]);

        await logAudit(user.id, 'PASSWORD_RESET_SUCCESS', 'users', user.id, req.ip);

        res.json({ success: true, message: 'Password reset successfully!' });
    } catch (error) {
        console.error('ResetPassword error:', error.message);
        res.status(500).json({ success: false, message: 'Server error' });
    }
};

// ─── Resend OTP ───────────────────────────────────────────────────────────────

const resendOTP = async (req, res) => {
    const { userId } = req.body;
    try {
        const result = await pool.query('SELECT id, email, name FROM users WHERE id = $1', [userId]);
        if (result.rows.length === 0)
            return res.status(404).json({ success: false, message: 'User not found' });

        const user = result.rows[0];
        const otpCode = generateOTP();
        const expiresAt = new Date(Date.now() + 10 * 60000);

        await pool.query('INSERT INTO otp_tokens (user_id, otp_code, expires_at) VALUES ($1, $2, $3)', [user.id, otpCode, expiresAt]);
        await sendOTPEmail(user.email, otpCode, user.name);

        res.json({ success: true, message: 'OTP resent successfully' });
    } catch (error) {
        res.status(500).json({ success: false, message: 'Server error' });
    }
};

// ─── Get Profile ──────────────────────────────────────────────────────────────

const getProfile = async (req, res) => {
    try {
        const result = await pool.query(
            `SELECT id, name, email, is_active, last_login, role
             FROM users WHERE id = $1`,
            [req.user.id]
        );
        if (result.rows.length === 0) return res.status(404).json({ success: false, message: 'User not found' });
        
        await logAudit(req.user.id, 'VIEW_PROFILE', 'users', req.user.id, req.ip);
        
        res.json({ success: true, user: result.rows[0] });
    } catch (error) {
        res.status(500).json({ success: false, message: 'Server error' });
    }
};

// ─── Social Login ─────────────────────────────────────────────────────────────

const socialLogin = async (req, res) => {
    const { email, username } = req.body;
    try {
        let result = await pool.query('SELECT id as user_id, email, name as full_name, role as role_name FROM users WHERE email = $1', [email]);
        if (result.rows.length === 0) {
            const password_hash = await bcrypt.hash('social-auth-placeholder', 10);
            const newUser = await pool.query(
                'INSERT INTO users (name, email, password_hash, role, is_active) VALUES ($1, $2, $3, $4, true) RETURNING id as user_id, email, name as full_name',
                [username || email.split('@')[0], email, password_hash, 'officer']
            );
            result = { rows: [{ ...newUser.rows[0], role_name: 'officer' }] };
        }
        const user = result.rows[0];
        
        await logAudit(user.user_id, 'SOCIAL_LOGIN_SUCCESS', 'users', user.user_id, req.ip);
        
        const token = generateToken(user);
        const refreshTokenVal = generateRefreshToken(user);
        
        res.json({ success: true, token, refreshToken: refreshTokenVal, user: { id: user.id, name: user.name, email: user.email, role: user.role } });
    } catch (error) {
        res.status(500).json({ success: false, message: 'Social login failed' });
    }
};

// ─── Logout ───────────────────────────────────────────────────────────────────

const logout = async (req, res) => {
    const token = req.headers.authorization?.split(' ')[1];
    if (token) {
        try {
            const decoded = jwt.decode(token);
            if (decoded && decoded.exp) {
                await pool.query(
                    `INSERT INTO token_blacklist (token) VALUES ($1) ON CONFLICT DO NOTHING`,
                    [token]
                ); // created_at defaults to NOW()
            }
        } catch (err) {
            console.error('Logout error', err);
        }
    }
    await logAudit(req.user.id, 'LOGOUT', 'users', req.user.id, req.ip);
    res.json({ success: true, message: 'Logged out successfully' });
};

// ─── Get Audit Logs ───────────────────────────────────────────────────────────

const getAuditLogs = async (req, res) => {
    // Only allow admins
    if (req.user.role !== 'admin') return res.status(403).json({ success: false, message: 'Forbidden' });
    
    const { page = 1, limit = 20, user_id, action } = req.query;
    const offset = (page - 1) * limit;
    
    try {
        let query = 'SELECT * FROM audit_logs WHERE 1=1';
        const params = [];
        let paramIndex = 1;
        
        if (user_id) {
            query += ` AND user_id = $${paramIndex++}`;
            params.push(user_id);
        }
        if (action) {
            query += ` AND action = $${paramIndex++}`;
            params.push(action);
        }
        
        query += ` ORDER BY timestamp DESC LIMIT $${paramIndex++} OFFSET $${paramIndex}`;
        params.push(limit, offset);
        
        const result = await pool.query(query, params);
        
        const countQuery = 'SELECT COUNT(*) FROM audit_logs'; // Simplified count for now
        const countRes = await pool.query(countQuery);
        
        res.json({
            success: true,
            data: result.rows,
            total: parseInt(countRes.rows[0].count),
            page: parseInt(page),
            pages: Math.ceil(parseInt(countRes.rows[0].count) / limit)
        });
    } catch (error) {
        res.status(500).json({ success: false, message: 'Server error fetching audit logs' });
    }
};

// ─── Google Login ─────────────────────────────────────────────────────────────

const googleLogin = async (req, res) => {
    const { token } = req.body;
    try {
        const ticket = await googleClient.verifyIdToken({
            idToken: token,
            audience: process.env.GOOGLE_CLIENT_ID,
        });
        const payload = ticket.getPayload();
        const email = payload.email;
        const name = payload.name;
        
        let result = await pool.query('SELECT id as user_id, email, name as full_name, role as role_name, is_active FROM users WHERE email = $1', [email]);
        if (result.rows.length === 0) {
            const password_hash = await bcrypt.hash('google-auth-placeholder-' + Date.now(), 10);
            const newUser = await pool.query(
                'INSERT INTO users (name, email, password_hash, role, is_active) VALUES ($1, $2, $3, $4, true) RETURNING id as user_id, email, name as full_name',
                [name, email, password_hash, 'officer']
            );
            result = { rows: [{ ...newUser.rows[0], role_name: 'officer', is_active: true }] };
        }
        const user = result.rows[0];
        
        if (!user.is_active) {
            return res.status(401).json({ success: false, message: 'Account is deactivated' });
        }
        
        const userId = user.user_id || user.id;
        await pool.query('UPDATE users SET last_login = NOW(), failed_attempts = 0 WHERE id = $1', [userId]);
        await logAudit(userId, 'GOOGLE_LOGIN_SUCCESS', 'users', userId, req.ip);
        
        const normalizedUser = {
            id: userId,
            email: user.email,
            name: user.full_name || user.name,
            role: user.role_name || user.role
        };
        
        const tokenVal = generateToken(normalizedUser);
        const refreshTokenVal = generateRefreshToken(normalizedUser);
        
        res.json({ success: true, token: tokenVal, refreshToken: refreshTokenVal, user: normalizedUser });
    } catch (error) {
        console.error('Google login error:', error.message);
        res.status(401).json({ success: false, message: 'Google login failed' });
    }
};

module.exports = { register, verifyOTP, login, verifyLoginMFA, logout, forgotPassword, resetPassword, resendOTP, getProfile, socialLogin, refreshToken, getAuditLogs, googleLogin };
