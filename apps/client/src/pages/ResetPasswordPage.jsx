import React, { useState } from 'react';
import { useSearchParams, useNavigate, Link } from 'react-router-dom';
import authService from '../services/authService';
import PasswordStrength from '../components/auth/PasswordStrength';
import { Shield, KeyRound, Loader2, AlertTriangle, CheckCircle2 } from 'lucide-react';

export default function ResetPasswordPage() {
    const [searchParams] = useSearchParams();
    const token = searchParams.get('token');
    const navigate = useNavigate();

    const [password, setPassword] = useState('');
    const [confirm, setConfirm] = useState('');
    const [error, setError] = useState('');
    const [success, setSuccess] = useState(false);
    const [loading, setLoading] = useState(false);

    const handleSubmit = async (e) => {
        e.preventDefault();
        setError('');

        if (password.length < 8) return setError('Password must be at least 8 characters.');
        if (password !== confirm) return setError('The two passwords do not match.');

        setLoading(true);
        try {
            await authService.resetPassword(token, password);
            setSuccess(true);
            setTimeout(() => navigate('/login'), 2000);
        } catch (err) {
            setError(err.response?.data?.error || 'Password reset failed');
        } finally {
            setLoading(false);
        }
    };

    if (!token) {
        return (
            <div className="min-h-screen flex items-center justify-center" style={{ background: 'var(--bg-primary)' }}>
                <div className="sp-card" style={{ padding: '28px 32px', maxWidth: 400, textAlign: 'center' }}>
                    <AlertTriangle size={24} style={{ color: 'var(--danger)', marginBottom: 10 }} />
                    <p style={{ fontSize: 14, color: 'var(--text-primary)', fontWeight: 600, marginBottom: 6 }}>
                        Invalid or missing token
                    </p>
                    <p style={{ fontSize: 12, color: 'var(--text-muted)', marginBottom: 14 }}>
                        Request a new recovery link to continue.
                    </p>
                    <Link to="/forgot-password" className="sp-btn-primary" style={{ textDecoration: 'none' }}>
                        Request a new link
                    </Link>
                </div>
            </div>
        );
    }

    return (
        <div
            className="min-h-screen flex items-center justify-center relative overflow-hidden"
            style={{ background: 'var(--bg-primary)' }}
        >
            <div className="absolute inset-0 tactical-grid opacity-60" />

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
                            <KeyRound size={22} style={{ color: 'var(--accent)' }} />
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
                        SET NEW PASSWORD
                    </h1>
                    <p style={{ fontSize: 12, color: 'var(--text-muted)' }}>
                        Choose a password that satisfies the security policy
                    </p>
                </div>

                {error && (
                    <div className="alert-error mb-4">
                        <AlertTriangle size={15} />
                        <span>{error}</span>
                    </div>
                )}

                {success ? (
                    <div className="alert-success" style={{ flexDirection: 'column', alignItems: 'center', gap: 6, padding: '24px 16px' }}>
                        <CheckCircle2 size={22} />
                        <span style={{ fontWeight: 600 }}>Password reset successfully</span>
                        <span style={{ fontSize: 12 }}>Redirecting to sign in...</span>
                    </div>
                ) : (
                    <form onSubmit={handleSubmit} className="space-y-4">
                        <div>
                            <label className="sp-label">New Password *</label>
                            <input
                                className="sp-input"
                                type="password"
                                required
                                value={password}
                                onChange={e => setPassword(e.target.value)}
                                placeholder="Enter new password"
                                autoComplete="new-password"
                            />
                            <PasswordStrength password={password} />
                        </div>

                        <div>
                            <label className="sp-label">Confirm New Password *</label>
                            <input
                                className="sp-input"
                                type="password"
                                required
                                value={confirm}
                                onChange={e => setConfirm(e.target.value)}
                                placeholder="Re-enter the new password"
                                autoComplete="new-password"
                            />
                        </div>

                        <button type="submit" disabled={loading} className="sp-btn-primary w-full">
                            {loading ? <Loader2 size={16} className="animate-spin" /> : <Shield size={16} />} Reset Password
                        </button>
                    </form>
                )}
            </div>
        </div>
    );
}
