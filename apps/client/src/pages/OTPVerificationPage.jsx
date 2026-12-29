import React from 'react';
import { useLocation, Navigate } from 'react-router-dom';
import OTPForm from '../components/auth/OTPForm';
import { Shield, Lock, CheckCircle2, AlertTriangle } from 'lucide-react';

export default function OTPVerificationPage() {
    const location = useLocation();
    const email = location.state?.email;
    const delivered = location.state?.delivered !== false;
    const deliveryError = location.state?.deliveryError || null;

    if (!email) return <Navigate to="/login" replace />;

    const maskedEmail = email.replace(/(.{2})(.*)(?=@)/, (gp1, gp2, gp3) =>
        gp2 + gp3.replace(/./g, '*')
    );

    return (
        <div
            className="min-h-screen flex items-center justify-center relative overflow-hidden"
            style={{ background: 'var(--bg-primary)' }}
        >
            <div className="absolute inset-0 tactical-grid opacity-60" />
            <div
                className="absolute pointer-events-none"
                style={{
                    width: 500, height: 500,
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
                            <Lock size={24} style={{ color: 'var(--accent)' }} />
                        </div>
                    </div>

                    <div
                        className="font-display font-bold"
                        style={{ fontSize: 14, color: 'var(--text-primary)', letterSpacing: '0.14em' }}
                    >
                        SENTINEL <span style={{ color: 'var(--accent)' }}>PRIME</span>
                    </div>

                    <h1
                        className="font-display font-bold"
                        style={{ fontSize: 20, color: 'var(--text-primary)', letterSpacing: '0.08em', marginTop: 14, marginBottom: 6 }}
                    >
                        VERIFICATION
                    </h1>
                    <p style={{ fontSize: 12, color: 'var(--text-muted)', marginBottom: 4 }}>
                        Enter the 6-digit code sent to your email
                    </p>
                    <p style={{ fontSize: 13, color: 'var(--accent)', fontWeight: 600 }}>
                        {maskedEmail}
                    </p>

                    {/* Delivery status */}
                    <div
                        className="mt-4 flex items-start gap-2 px-4 py-2.5 rounded"
                        style={{
                            background: delivered ? 'var(--success-soft)' : 'var(--warning-soft)',
                            border: `1px solid ${delivered ? 'var(--success-border)' : 'var(--warning-border)'}`,
                        }}
                    >
                        {delivered ? (
                            <CheckCircle2 size={14} style={{ color: 'var(--success)', flexShrink: 0, marginTop: 2 }} />
                        ) : (
                            <AlertTriangle size={14} style={{ color: 'var(--warning)', flexShrink: 0, marginTop: 2 }} />
                        )}
                        <span style={{ fontSize: 11, color: delivered ? 'var(--success)' : 'var(--warning)', lineHeight: 1.45 }}>
                            {delivered
                                ? 'A 6-digit code has been emailed to you. It expires in 5 minutes.'
                                : `The code could not be emailed${deliveryError ? ` (${deliveryError})` : ''}. Check the API server console for it.`}
                        </span>
                    </div>
                </div>

                <OTPForm email={email} />
            </div>

            <div
                className="absolute bottom-0 left-0 right-0 flex items-center justify-between px-6 py-2"
                style={{ borderTop: '1px solid var(--border)', background: 'var(--bg-card)' }}
            >
                <span style={{ fontSize: 9, color: 'var(--text-muted)', letterSpacing: '0.08em' }}>
                    SENTINEL PRIME v2.0
                </span>
                <div className="flex items-center gap-2">
                    <span className="w-1.5 h-1.5 rounded-full" style={{ background: 'var(--success)', boxShadow: '0 0 4px var(--success)' }} />
                    <span style={{ fontSize: 9, color: 'var(--success)', letterSpacing: '0.08em' }}>SECURE CONNECTION</span>
                </div>
            </div>
        </div>
    );
}
