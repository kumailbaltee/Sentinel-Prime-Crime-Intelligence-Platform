import React from 'react';
import LoginForm from '../components/auth/LoginForm';
import { Shield } from 'lucide-react';

export default function LoginPage() {
    return (
        <div
            className="min-h-screen flex items-center justify-center relative overflow-hidden"
            style={{ background: 'var(--bg-primary)' }}
        >
            {/* Tactical grid background */}
            <div className="absolute inset-0 tactical-grid opacity-60" />

            {/* Red glow orb */}
            <div
                className="absolute pointer-events-none"
                style={{
                    width: 600, height: 600,
                    background: 'radial-gradient(circle, var(--accent-soft) 0%, transparent 70%)',
                    top: '50%', left: '50%',
                    transform: 'translate(-50%, -50%)',
                }}
            />

            {/* Brand lockup — inside the card so it can never collide with the
                centred panel on narrow viewports. */}
            <div
                className="relative w-full animate-fade-in bracket-corners"
                style={{
                    maxWidth: 400,
                    margin: '0 16px',
                    background: 'var(--bg-card)',
                    border: '1px solid var(--border)',
                    borderRadius: 10,
                    padding: '36px 32px',
                    boxShadow: '0 18px 45px rgba(15, 23, 42, 0.12)',
                }}
            >
            <div className="text-center mb-8">
                {/* Icon */}
                <div className="flex justify-center mb-4">
                    <div
                        className="flex items-center justify-center"
                        style={{
                            width: 52, height: 52,
                            background: 'var(--accent-soft)',
                            border: '1px solid var(--accent-border)',
                            borderRadius: 10,
                        }}
                    >
                        <Shield size={24} style={{ color: 'var(--accent)' }} />
                    </div>
                </div>

                <div
                    className="font-display font-bold"
                    style={{ fontSize: 16, color: 'var(--text-primary)', letterSpacing: '0.14em' }}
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
                    style={{ fontSize: 22, color: 'var(--text-primary)', letterSpacing: '0.08em', marginTop: 18, marginBottom: 4 }}
                >
                    WELCOME BACK
                </h1>
                <p style={{ fontSize: 12, color: 'var(--text-muted)', letterSpacing: '0.04em' }}>
                    Sign in to your account
                </p>

                    {/* Divider */}
                    <div className="flex items-center gap-3 mt-5">
                        <div style={{ flex: 1, height: 1, background: 'var(--border)' }} />
                        <span style={{ fontSize: 9, color: 'var(--text-muted)', letterSpacing: '0.1em', textTransform: 'uppercase' }}>
                            Secure Access
                        </span>
                        <div style={{ flex: 1, height: 1, background: 'var(--border)' }} />
                    </div>
                </div>

                <LoginForm />

                {/* Footer */}
                <div className="mt-6 text-center">
                    <p style={{ fontSize: 10, color: 'var(--text-muted)', letterSpacing: '0.04em' }}>
                        Secure Access · Authorized Personnel Only
                    </p>
                </div>
            </div>

            {/* Bottom status bar */}
            <div
                className="absolute bottom-0 left-0 right-0 flex items-center justify-between px-6 py-2"
                style={{ borderTop: '1px solid var(--border)', background: 'var(--bg-card)' }}
            >
                <span style={{ fontSize: 9, color: 'var(--text-muted)', letterSpacing: '0.08em' }}>
                    SENTINEL PRIME v2.0
                </span>
                <div className="flex items-center gap-2">
                    <span className="w-1.5 h-1.5 rounded-full" style={{ background: 'var(--success)', boxShadow: '0 0 4px var(--success)' }} />
                    <span style={{ fontSize: 9, color: 'var(--success)', letterSpacing: '0.08em' }}>ALL SYSTEMS OPERATIONAL</span>
                </div>
            </div>
        </div>
    );
}
