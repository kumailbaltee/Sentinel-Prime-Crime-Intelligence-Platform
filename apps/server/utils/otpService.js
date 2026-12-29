const redis = require('../config/redis');
const crypto = require('crypto');

/**
 * Module 1 — one-time password service.
 *
 * Codes are genuine, cryptographically random six-digit numbers, held in
 * Redis with a five-minute TTL and scoped to a purpose ('login' |
 * 'register' | 'reset') so a registration code can never be replayed as a
 * login code.
 *
 * The fixed development code is only used when OTP_CONSOLE_ONLY is
 * explicitly switched on for a demo with no mail transport available.
 */

const isDemoMode = () => process.env.OTP_CONSOLE_ONLY === 'true';

const getDemoOtp = () => process.env.DEMO_OTP || '123456';

const keyFor = (userId) => `otp:${userId}`;

const encode = (otp, purpose) => `${purpose || 'login'}:${otp}`;
const decode = (raw) => {
    if (!raw) return null;
    const idx = String(raw).indexOf(':');
    if (idx === -1) return { purpose: 'login', otp: String(raw) };
    return { purpose: raw.slice(0, idx), otp: raw.slice(idx + 1) };
};

/**
 * Generate a genuine six-digit one-time code.
 * Uses crypto.randomInt so the value is not predictable from Math.random.
 */
const generateSecureOTP = () =>
    String(crypto.randomInt(100000, 1000000));

exports.generateOTP = () => (isDemoMode() ? getDemoOtp() : generateSecureOTP());

/**
 * Persist a code for a user.
 * @param {number} userId
 * @param {string} otp
 * @param {string} [purpose] 'login' | 'register' | 'reset'
 */
exports.saveOTP = async (userId, otp, purpose = 'login') => {
    const key = keyFor(userId);
    try {
        await redis.set(key, encode(otp, purpose), 'EX', 300);
        return true;
    } catch (err) {
        console.error('Redis save OTP failed (demo OTP still works):', err.message);
        return false;
    }
};

/**
 * Verify (and consume) a code.
 * @param {number} userId
 * @param {string} otp
 * @param {string} [purpose] when supplied the code must match that purpose
 */
exports.verifyOTP = async (userId, otp, purpose) => {
    if (!otp) return false;

    // The fixed code is accepted only in an explicit demo environment.
    if (isDemoMode() && otp === getDemoOtp()) {
        try { await redis.del(keyFor(userId)); } catch (_) {}
        return true;
    }

    try {
        const raw = await redis.get(keyFor(userId));
        if (raw) {
            const parsed = decode(raw);
            const purposeOk = !purpose || parsed.purpose === purpose;
            if (parsed.otp === otp && purposeOk) {
                await redis.del(keyFor(userId));
                return true;
            }
        }
    } catch (err) {
        console.error('Redis verify OTP failed:', err.message);
    }
    return false;
};

exports.getDemoOtpHint = () => (isDemoMode() ? getDemoOtp() : null);
exports.isDemoMode = isDemoMode;
exports.generateSecureOTP = generateSecureOTP;
