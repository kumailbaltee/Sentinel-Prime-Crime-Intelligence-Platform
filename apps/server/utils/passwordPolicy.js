/**
 * Password strength policy for Module 1 — Secure Access & Identity Management.
 *
 * The policy is enforced server-side; the client mirrors it for live feedback.
 */

const RULES = [
    { id: 'length',      label: 'At least 8 characters',                 test: (v) => v.length >= 8 },
    { id: 'uppercase',   label: 'One uppercase letter',                 test: (v) => /[A-Z]/.test(v) },
    { id: 'lowercase',   label: 'One lowercase letter',                 test: (v) => /[a-z]/.test(v) },
    { id: 'number',      label: 'One number',                            test: (v) => /[0-9]/.test(v) },
    { id: 'special',     label: 'One special character (!@#$%^&* etc.)', test: (v) => /[^A-Za-z0-9]/.test(v) },
    { id: 'no-sequence', label: 'No repeated sequence (aaa / 123)',      test: (v) => !/(.)\1{2,}/.test(v) && !/(0123|1234|2345|3456|4567|5678|6789|abcd|qwer|asdf)/i.test(v) }
];

// Common passwords that must never be accepted regardless of the other rules.
const BANNED = new Set([
    'password', 'password1', 'password123', '12345678', '123456789', '1234567890',
    'qwerty123', 'letmein1', 'welcome1', 'admin123', 'sentinel1', 'iloveyou'
]);

/**
 * @returns {{ valid: boolean, score: number, strength: string, errors: string[], checks: Array }}
 */
const evaluatePassword = (password = '') => {
    const value = String(password);
    const checks = RULES.map(r => ({ id: r.id, label: r.label, passed: r.test(value) }));
    const errors = checks.filter(c => !c.passed).map(c => c.label);

    if (BANNED.has(value.toLowerCase())) {
        errors.push('This password is too common');
    }

    const passed = checks.filter(c => c.passed).length;
    const score = Math.round((passed / RULES.length) * 100);
    const strength =
        score >= 100 ? 'strong' :
        score >= 66  ? 'good' :
        score >= 34  ? 'weak' : 'very weak';

    return {
        valid: errors.length === 0,
        score,
        strength,
        errors,
        checks
    };
};

const assertStrongPassword = (password) => {
    const result = evaluatePassword(password);
    if (!result.valid) {
        const err = new Error(`Password does not meet the security policy: ${result.errors.join('; ')}`);
        err.statusCode = 400;
        err.details = result;
        throw err;
    }
    return result;
};

module.exports = { RULES, evaluatePassword, assertStrongPassword };
