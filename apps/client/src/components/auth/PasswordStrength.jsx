import React, { useMemo, useState } from 'react';
import { Check, X } from 'lucide-react';

/**
 * Mirrors apps/server/utils/passwordPolicy.js so the officer gets live
 * feedback before the server rejects the password.
 */
const RULES = [
    { id: 'length',      label: 'At least 8 characters',                  test: v => v.length >= 8 },
    { id: 'uppercase',   label: 'One uppercase letter',                  test: v => /[A-Z]/.test(v) },
    { id: 'lowercase',   label: 'One lowercase letter',                  test: v => /[a-z]/.test(v) },
    { id: 'number',      label: 'One number',                             test: v => /[0-9]/.test(v) },
    { id: 'special',     label: 'One special character',                 test: v => /[^A-Za-z0-9]/.test(v) },
    { id: 'no-sequence', label: 'No repeated sequence (aaa / 123)',       test: v => !/(.)\1{2,}/.test(v) && !/(0123|1234|2345|3456|4567|5678|6789|abcd|qwer|asdf)/i.test(v) }
];

const BANNED = new Set([
    'password', 'password1', 'password123', '12345678', '123456789', '1234567890',
    'qwerty123', 'letmein1', 'welcome1', 'admin123', 'sentinel1', 'iloveyou'
]);

export function evaluatePassword(password = '') {
    const value = String(password);
    const checks = RULES.map(r => ({ id: r.id, label: r.label, passed: r.test(value) }));
    const errors = checks.filter(c => !c.passed).map(c => c.label);
    if (BANNED.has(value.toLowerCase())) errors.push('This password is too common');
    const score = Math.round((checks.filter(c => c.passed).length / RULES.length) * 100);
    const strength = score >= 100 ? 'strong' : score >= 66 ? 'good' : score >= 34 ? 'weak' : 'very weak';
    return { valid: errors.length === 0, score, strength, errors, checks };
}

const STRENGTH_COLOUR = {
    strong: 'var(--success)',
    good: 'var(--info)',
    weak: 'var(--warning)',
    'very weak': 'var(--danger)'
};

export default function PasswordStrength({ password }) {
    const result = useMemo(() => evaluatePassword(password), [password]);

    if (!password) return null;

    return (
        <div style={{ marginTop: 10 }}>
            {/* Strength bar */}
            <div style={{ display: 'flex', alignItems: 'center', gap: 8, marginBottom: 8 }}>
                <div style={{ flex: 1, height: 5, background: 'var(--bg-muted)', borderRadius: 3, overflow: 'hidden' }}>
                    <div
                        style={{
                            width: `${result.score}%`,
                            height: '100%',
                            background: STRENGTH_COLOUR[result.strength],
                            transition: 'width 0.25s ease, background 0.25s ease'
                        }}
                    />
                </div>
                <span style={{ fontSize: 10, fontWeight: 700, letterSpacing: '0.06em', textTransform: 'uppercase', color: STRENGTH_COLOUR[result.strength] }}>
                    {result.strength}
                </span>
            </div>

            {/* Rule checklist */}
            <ul style={{ listStyle: 'none', padding: 0, margin: 0, display: 'grid', gridTemplateColumns: '1fr 1fr', gap: '3px 10px' }}>
                {result.checks.map(c => (
                    <li key={c.id} style={{ display: 'flex', alignItems: 'center', gap: 5, fontSize: 11, color: c.passed ? 'var(--success)' : 'var(--text-muted)' }}>
                        {c.passed
                            ? <Check size={11} style={{ flexShrink: 0 }} />
                            : <X size={11} style={{ flexShrink: 0 }} />}
                        <span style={{ lineHeight: 1.3 }}>{c.label}</span>
                    </li>
                ))}
            </ul>
        </div>
    );
}
