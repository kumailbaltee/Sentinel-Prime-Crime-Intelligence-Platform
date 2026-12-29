const fs = require('fs');
const path = require('path');

function wf(p, c) {
  const dir = path.dirname(p);
  if (dir !== '.') fs.mkdirSync(dir, { recursive: true });
  fs.writeFileSync(p, c.trim() + '\n');
}

wf('server/config/db.js', `
const mysql = require('mysql2/promise');

const pool = mysql.createPool({
    host: process.env.DB_HOST || 'localhost',
    user: process.env.DB_USER || 'root',
    password: process.env.DB_PASSWORD || 'CHANGE_ME_DB_PASSWORD',
    database: process.env.DB_NAME || 'sentinel_prime',
    waitForConnections: true,
    connectionLimit: 10,
    queueLimit: 0
});

module.exports = pool;
`);

wf('server/config/redis.js', `
const Redis = require('ioredis');
const redis = new Redis(process.env.REDIS_URL || 'redis://localhost:6379');

redis.on('error', (err) => console.error('Redis Client Error', err));
redis.on('connect', () => console.log('Connected to Redis'));

module.exports = redis;
`);

wf('server/utils/encryption.js', `
const crypto = require('crypto');

exports.hashPassword = (password) => {
    return crypto.createHash('sha256').update(password).digest('hex');
};

exports.comparePassword = (password, hash) => {
    return this.hashPassword(password) === hash;
};

const algorithm = 'aes-256-cbc';
const getSecretKey = () => {
    const key = process.env.AES_SECRET_KEY || 'your_32_char_aes_key_here_123456';
    if (key.length !== 32) {
        throw new Error('AES_SECRET_KEY must be exactly 32 characters long');
    }
    return key;
};

exports.encryptAES = (text) => {
    const iv = crypto.randomBytes(16);
    const cipher = crypto.createCipheriv(algorithm, Buffer.from(getSecretKey()), iv);
    let encrypted = cipher.update(text, 'utf8', 'hex');
    encrypted += cipher.final('hex');
    return iv.toString('hex') + ':' + encrypted;
};

exports.decryptAES = (encryptedText) => {
    const parts = encryptedText.split(':');
    const iv = Buffer.from(parts.shift(), 'hex');
    const encrypted = Buffer.from(parts.join(':'), 'hex');
    const decipher = crypto.createDecipheriv(algorithm, Buffer.from(getSecretKey()), iv);
    let decrypted = decipher.update(encrypted, 'hex', 'utf8');
    decrypted += decipher.final('utf8');
    return decrypted;
};
`);

wf('server/utils/otpService.js', `
const redis = require('../config/redis');

exports.generateOTP = () => {
    return Math.floor(100000 + Math.random() * 900000).toString();
};

exports.saveOTP = async (userId, otp) => {
    const key = \`otp:\${userId}\`;
    await redis.set(key, otp, 'EX', 300);
};

exports.verifyOTP = async (userId, otp) => {
    const key = \`otp:\${userId}\`;
    const storedOtp = await redis.get(key);
    
    if (storedOtp && storedOtp === otp) {
        await redis.del(key);
        return true;
    }
    return false;
};
`);

wf('server/utils/emailService.js', `
const nodemailer = require('nodemailer');

const transporter = nodemailer.createTransport({
    service: 'gmail',
    auth: {
        user: process.env.EMAIL_USER,
        pass: process.env.EMAIL_PASS
    }
});

exports.sendOTPEmail = async (email, otp) => {
    if (!process.env.EMAIL_USER || !process.env.EMAIL_PASS) {
        console.log(\`SIMULATED EMAIL: Sent OTP \${otp} to \${email}\`);
        return true;
    }
    const mailOptions = {
        from: process.env.EMAIL_USER,
        to: email,
        subject: 'Sentinel Prime - Login Verification Code',
        html: \`
            <div style="font-family: Arial, sans-serif; background-color: #0f172a; color: #fff; padding: 40px; text-align: center;">
                <h1 style="color: #60a5fa;">Sentinel Prime</h1>
                <p>Your authentication code is:</p>
                <h2 style="background: #1e293b; padding: 15px; letter-spacing: 5px; border-radius: 5px;">\${otp}</h2>
                <p>This code will expire in 5 minutes.</p>
            </div>
        \`
    };

    try {
        await transporter.sendMail(mailOptions);
        return true;
    } catch (err) {
        console.error('Email sending failed', err);
        return false;
    }
};
`);

wf('server/models/User.js', `
const db = require('../config/db');

class User {
    static async findByEmail(email) {
        const [rows] = await db.execute('SELECT * FROM users WHERE email = ?', [email]);
        return rows[0];
    }

    static async findById(id) {
        const [rows] = await db.execute('SELECT * FROM users WHERE id = ?', [id]);
        return rows[0];
    }

    static async createUser(name, email, passwordHash, role) {
        const [result] = await db.execute(
            'INSERT INTO users (name, email, password_hash, role) VALUES (?, ?, ?, ?)',
            [name, email, passwordHash, role]
        );
        return result.insertId;
    }

    static async updateFailedAttempts(userId, count) {
        await db.execute('UPDATE users SET failed_attempts = ? WHERE id = ?', [count, userId]);
    }

    static async lockAccount(userId, lockUntil) {
        await db.execute('UPDATE users SET locked_until = ? WHERE id = ?', [lockUntil, userId]);
    }

    static async updateLastLogin(userId) {
        await db.execute('UPDATE users SET last_login = NOW() WHERE id = ?', [userId]);
    }
}

module.exports = User;
`);

wf('server/middleware/authMiddleware.js', `
const jwt = require('jsonwebtoken');

module.exports = (req, res, next) => {
    const authHeader = req.headers.authorization;
    if (!authHeader || !authHeader.startsWith('Bearer ')) {
        return res.status(401).json({ error: 'Access denied. No token provided.' });
    }

    const token = authHeader.split(' ')[1];

    try {
        const decoded = jwt.verify(token, process.env.JWT_SECRET || 'your_jwt_secret_here');
        req.user = decoded;
        next();
    } catch (ex) {
        if (ex.name === 'TokenExpiredError') {
            return res.status(403).json({ error: 'Token expired.' });
        }
        return res.status(401).json({ error: 'Invalid token.' });
    }
};
`);

wf('server/middleware/roleMiddleware.js', `
exports.allowRoles = (...roles) => {
    return (req, res, next) => {
        if (!req.user || !roles.includes(req.user.role)) {
            return res.status(403).json({ error: 'Access denied. Insufficient permissions.' });
        }
        next();
    };
};
`);

wf('server/controllers/authController.js', `
const User = require('../models/User');
const { hashPassword, comparePassword } = require('../utils/encryption');
const { generateOTP, saveOTP, verifyOTP } = require('../utils/otpService');
const { sendOTPEmail } = require('../utils/emailService');
const db = require('../config/db');
const jwt = require('jsonwebtoken');
const redis = require('../config/redis');

const logActivity = async (userId, ipAddress, status) => {
    await db.execute(
        'INSERT INTO login_activity (user_id, ip_address, status) VALUES (?, ?, ?)',
        [userId || null, ipAddress, status]
    );
};

exports.register = async (req, res) => {
    try {
        const { name, email, password, role } = req.body;
        if (!name || !email || !password || !role) {
            return res.status(400).json({ error: 'All fields are required' });
        }

        const existing = await User.findByEmail(email);
        if (existing) {
            return res.status(400).json({ error: 'Email already registered' });
        }

        const hashed = hashPassword(password);
        await User.createUser(name, email, hashed, role);
        res.status(201).json({ message: 'User registered successfully' });
    } catch (error) {
        console.error(error);
        res.status(500).json({ error: 'Internal server error' });
    }
};

exports.login = async (req, res) => {
    try {
        const { email, password } = req.body;
        const ip = req.ip;

        const user = await User.findByEmail(email);
        if (!user) {
            await logActivity(null, ip, 'failed');
            return res.status(401).json({ error: 'Invalid email or password' });
        }

        if (!user.is_active) {
            return res.status(403).json({ error: 'Account disabled' });
        }

        if (user.locked_until && new Date(user.locked_until) > new Date()) {
            await logActivity(user.id, ip, 'locked');
            return res.status(403).json({ error: 'Account locked. Try again later.' });
        }

        if (!comparePassword(password, user.password_hash)) {
            const attempts = user.failed_attempts + 1;
            if (attempts >= 3) {
                const lockUntil = new Date(Date.now() + 10 * 60000); // 10 minutes
                await User.lockAccount(user.id, lockUntil);
                await User.updateFailedAttempts(user.id, 0);
                await logActivity(user.id, ip, 'locked');
                return res.status(403).json({ error: 'Account locked due to multiple failed attempts.' });
            } else {
                await User.updateFailedAttempts(user.id, attempts);
                await logActivity(user.id, ip, 'failed');
                return res.status(401).json({ error: 'Invalid email or password' });
            }
        }

        const otp = generateOTP();
        await saveOTP(user.id, otp);
        await sendOTPEmail(user.email, otp);
        await logActivity(user.id, ip, 'success');

        res.json({ message: 'OTP sent to email', email: user.email });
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

        const isValid = await verifyOTP(user.id, otp);
        if (!isValid) {
            return res.status(400).json({ error: 'Invalid or expired OTP' });
        }

        await User.updateFailedAttempts(user.id, 0);
        await User.updateLastLogin(user.id);
        
        // Remove lock if it existed
        await db.execute('UPDATE users SET locked_until = NULL WHERE id = ?', [user.id]);

        const payload = { id: user.id, name: user.name, role: user.role, email: user.email };
        
        const accessToken = jwt.sign(payload, process.env.JWT_SECRET || 'your_jwt_secret_here', { expiresIn: '15m' });
        const refreshToken = jwt.sign({ id: user.id }, process.env.JWT_REFRESH_SECRET || 'your_refresh_secret_here', { expiresIn: '7d' });

        res.json({
            accessToken,
            refreshToken,
            user: payload
        });
    } catch (error) {
        console.error(error);
        res.status(500).json({ error: 'Internal server error' });
    }
};

exports.refreshToken = async (req, res) => {
    try {
        const { refreshToken } = req.body;
        if (!refreshToken) return res.status(401).json({ error: 'Refresh token required' });
        
        const isBlacklisted = await redis.get(\`bl_\${refreshToken}\`);
        if (isBlacklisted) return res.status(403).json({ error: 'Refresh token invalidated' });

        jwt.verify(refreshToken, process.env.JWT_REFRESH_SECRET || 'your_refresh_secret_here', async (err, decoded) => {
            if (err) return res.status(403).json({ error: 'Invalid refresh token' });
            
            const user = await User.findById(decoded.id);
            if (!user) return res.status(403).json({ error: 'User not found' });

            const payload = { id: user.id, name: user.name, role: user.role, email: user.email };
            const accessToken = jwt.sign(payload, process.env.JWT_SECRET || 'your_jwt_secret_here', { expiresIn: '15m' });
            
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
            await redis.set(\`bl_\${refreshToken}\`, '1', 'EX', 7 * 24 * 60 * 60);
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
            is_active: user.is_active
        });
    } catch (error) {
        console.error(error);
        res.status(500).json({ error: 'Internal server error' });
    }
};
`);

wf('server/routes/authRoutes.js', `
const express = require('express');
const router = express.Router();
const authController = require('../controllers/authController');
const authMiddleware = require('../middleware/authMiddleware');

router.post('/register', authController.register);
router.post('/login', authController.login);
router.post('/verify-otp', authController.verifyOTP);
router.post('/refresh-token', authController.refreshToken);
router.post('/logout', authMiddleware, authController.logout);
router.get('/me', authMiddleware, authController.getMe);

module.exports = router;
`);

console.log('Backend scripts generated successfully.');
