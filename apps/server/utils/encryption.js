const crypto = require('crypto');
const bcrypt = require('bcrypt');

/**
 * Password hashing.
 *
 * The project proposal specifies SHA-256 for credential hashing, and legacy
 * accounts created before the security pass are stored as a plain SHA-256
 * digest. New and upgraded accounts use **bcrypt** (cost 10), which is
 * salt-per-hash and deliberately slow — a far stronger choice for passwords.
 *
 * `comparePassword` accepts both formats so that existing accounts keep
 * working, and `needsRehash` lets the auth controller transparently upgrade a
 * legacy digest the next time its owner signs in.
 */

const BCRYPT_ROUNDS = 10;
const BCRYPT_PREFIX = /^\$2[aby]\$\d{2}\$/;

const sha256 = (value) => crypto.createHash('sha256').update(value).digest('hex');

/** Hash a plaintext password with bcrypt. */
exports.hashPassword = (password) => bcrypt.hashSync(password, BCRYPT_ROUNDS);

/** Legacy SHA-256 digest — retained for verifying pre-upgrade accounts. */
exports.hashPasswordLegacy = sha256;

/**
 * Verify a password against a stored hash, accepting either format.
 */
exports.comparePassword = (password, hash) => {
    if (!hash) return false;
    if (BCRYPT_PREFIX.test(hash)) {
        try {
            return bcrypt.compareSync(password, hash);
        } catch (err) {
            return false;
        }
    }
    return sha256(password) === hash;
};

/** True when a stored hash should be replaced with a stronger one. */
exports.needsRehash = (hash) => !BCRYPT_PREFIX.test(hash || '');

// ─── Symmetric encryption for sensitive fields at rest ──────────────────────

const algorithm = 'aes-256-cbc';

const getSecretKey = () => {
    const key = process.env.AES_SECRET_KEY || '';
    if (key.length !== 32) {
        throw new Error('AES_SECRET_KEY must be exactly 32 characters long');
    }
    return key;
};

exports.encryptAES = (text) => {
    if (!text) return text;
    const iv = crypto.randomBytes(16);
    const cipher = crypto.createCipheriv(algorithm, Buffer.from(getSecretKey()), iv);
    let encrypted = cipher.update(text, 'utf8', 'hex');
    encrypted += cipher.final('hex');
    return iv.toString('hex') + ':' + encrypted;
};

exports.decryptAES = (encryptedText) => {
    if (!encryptedText) return encryptedText;
    try {
        const parts = encryptedText.split(':');
        const iv = Buffer.from(parts.shift(), 'hex');
        const encrypted = Buffer.from(parts.join(':'), 'hex');
        const decipher = crypto.createDecipheriv(algorithm, Buffer.from(getSecretKey()), iv);
        let decrypted = decipher.update(encrypted, 'hex', 'utf8');
        decrypted += decipher.final('utf8');
        return decrypted;
    } catch (err) {
        // Not an encrypted payload — return it untouched.
        return encryptedText;
    }
};
