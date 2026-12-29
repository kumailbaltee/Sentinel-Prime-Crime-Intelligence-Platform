import React from 'react';
import { Link } from 'react-router-dom';
import RegisterForm from '../components/auth/RegisterForm';
import { Shield } from 'lucide-react';

export default function RegisterPage() {
    return (
        <div
            className="min-h-screen flex items-center justify-center relative overflow-hidden py-10"
            style={{ background: 'var(--bg-primary)' }}
        >
            <div className="absolute inset-0 tactical-grid opacity-60" />
            <div
                className="absolute pointer-events-none"
                style={{
                    width: 640, height: 640,
                    background: 'radial-gradient(circle, var(--accent-soft) 0%, transparent 70%)',
                    top: '50%', left: '50%',
                    transform: 'translate(-50%, -50%)',
                }}
            />

            <div
                className="relative w-full animate-fade-in bracket-corners"
                style={{
                    maxWidth: 520,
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
                            <Shield size={22} style={{ color: 'var(--accent)' }} />
                        </div>
                    </div>

                    <div
                        className="font-display font-bold"
                        style={{ fontSize: 15, color: 'var(--text-primary)', letterSpacing: '0.14em' }}
                    >
                        SENTINEL <span style={{ color: 'var(--accent)' }}>PRIME</span>
                    </div>
                    <div
                        style={{ fontSize: 9, color: 'var(--text-muted)', letterSpacing: '0.1em', textTransform: 'uppercase', marginTop: 2 }}
                    >
                        Crime Intelligence Platform
                    </div>

                    <h1
                        className="font-display font-bold"
                        style={{ fontSize: 20, color: 'var(--text-primary)', letterSpacing: '0.08em', marginTop: 16, marginBottom: 4 }}
                    >
                        ACCOUNT REGISTRATION
                    </h1>
                    <p style={{ fontSize: 12, color: 'var(--text-muted)' }}>
                        Create an account to request access to the platform
                    </p>
                </div>

                <RegisterForm />
            </div>

            <div
                className="absolute bottom-0 left-0 right-0 flex items-center justify-between px-6 py-2"
                style={{ borderTop: '1px solid var(--border)', background: 'var(--bg-card)' }}
            >
                <span style={{ fontSize: 9, color: 'var(--text-muted)', letterSpacing: '0.08em' }}>
                    SENTINEL PRIME v2.0
                </span>
                <Link to="/login" style={{ fontSize: 11, color: 'var(--accent)', fontWeight: 600 }}>
                    Back to sign in
                </Link>
            </div>
        </div>
    );
}
