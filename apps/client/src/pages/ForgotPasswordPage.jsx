import React, { useState } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import authService from '../services/authService';
import { Shield, Mail, Loader2, AlertTriangle, CheckCircle2, ArrowLeft } from 'lucide-react';

export default function ForgotPasswordPage() {
    const [email, setEmail] = useState('');
    const [error, setError] = useState('');
    const [notice, setNotice] = useState('');
    const [devToken, setDevToken] = useState('');
    const [loading, setLoading] = useState(false);
    const navigate = useNavigate();

    const submit = async (e) => {
        e.preventDefault();
        setError('');
        setNotice('');

        if (!/^\S+@\S+\.\S+$/.test(email)) {
            return setError('Enter the email address registered with your account.');
        }

        setLoading(true);
        try {
            const res = await authService.forgotPassword(email);
            setNotice(res.message);
            if (res.dev_token) setDevToken(res.dev_token);
        } catch (err) {
            setError(err.response?.data?.error || 'Could not start the password reset.');
        } finally {
            setLoading(false);
        }
    };

    return (
        <div
            className="min-h-screen flex items-center justify-center relative overflow-hidden"
            style={{ background: 'var(--bg-primary)' }}
        >
            <div className="absolute inset-0 tactical-grid opacity-60" />
            <div
                className="absolute pointer-events-none"
                style={{
                    width: 560, height: 560,
                    background: 'radial-gradient(circle, var(--accent-soft) 0%, transparent 70%)',
                    top: '50%', left: '50%',
                    transform: 'translate(-50%, -50%)',
                }}
            />

            <div
                className="relative w-full animate-fade-in bracket-corners"
                style={{
                    maxWidth: 440,
                    margin: '0 16px',
                    background: 'var(--bg-card)',
                    border: '1px solid var(--border)',
                    borderRadius: 10,
                    padding: '32px 28px',
                    boxShadow: '0 18px 45px rgba(15, 23, 42, 0.12)',
                }}
            >
                <div className="text-center mb-6">
                    <div className="flex justify-center mb-3">
                        <div
                            className="flex items-center justify-center"
                            style={{
                                width: 48, height: 48,
                                background: 'var(--accent-soft)',
                                border: '1px solid var(--accent-border)',
                                borderRadius: 10,
                            }}
                        >
                            <Mail size={22} style={{ color: 'var(--accent)' }} />
                        </div>
                    </div>

                    <div
                        className="font-display font-bold"
                        style={{ fontSize: 15, color: 'var(--text-primary)', letterSpacing: '0.14em' }}
                    >
                        SENTINEL <span style={{ color: 'var(--accent)' }}>PRIME</span>
                    </div>

                    <h1
                        className="font-display font-bold"
                        style={{ fontSize: 19, color: 'var(--text-primary)', letterSpacing: '0.08em', marginTop: 16, marginBottom: 4 }}
                    >
                        PASSWORD RECOVERY
                    </h1>
                    <p style={{ fontSize: 12, color: 'var(--text-muted)' }}>
                        We will email you a secure link to set a new password
                    </p>
                </div>

                {error && (
                    <div className="alert-error mb-4">
                        <AlertTriangle size={15} />
                        <span>{error}</span>
                    </div>
                )}
                {notice && (
                    <div className="alert-success mb-4">
                        <CheckCircle2 size={15} />
                        <span>{notice}</span>
                    </div>
                )}

                <form onSubmit={submit} className="space-y-4">
                    <div>
                        <label className="sp-label">Registered Email *</label>
                        <input
                            className="sp-input"
                            type="email"
                            value={email}
                            onChange={e => setEmail(e.target.value)}
                            placeholder="your.email@gmail.com"
                            autoFocus
                        />
                    </div>

                    <button type="submit" disabled={loading} className="sp-btn-primary w-full">
                        {loading ? <Loader2 size={16} className="animate-spin" /> : <Mail size={16} />} Send Recovery Link
                    </button>
                </form>

                {devToken && (
                    <div className="alert-warning mt-4" style={{ flexDirection: 'column', alignItems: 'stretch', gap: 8 }}>
                        <span>Demo mode — use this token to reset the password:</span>
                        <code style={{ fontFamily: 'monospace', fontSize: 11, wordBreak: 'break-all' }}>{devToken}</code>
                        <button
                            type="button"
                            className="sp-btn-primary"
                            onClick={() => navigate(`/reset-password?token=${encodeURIComponent(devToken)}`)}
                        >
                            Continue to reset
                        </button>
                    </div>
                )}

                <button
                    type="button"
                    onClick={() => navigate('/login')}
                    className="sp-btn-ghost w-full mt-4"
                >
                    <ArrowLeft size={14} /> Back to sign in
                </button>
            </div>
        </div>
    );
}
