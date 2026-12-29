import React from 'react';
import { useNavigate } from 'react-router-dom';
import { ShieldAlert, ArrowLeft } from 'lucide-react';

export default function UnauthorizedPage() {
    const navigate = useNavigate();

    return (
        <div
            className="min-h-screen flex flex-col items-center justify-center relative overflow-hidden"
            style={{ background: 'var(--bg-primary)' }}
        >
            <div className="absolute inset-0 tactical-grid opacity-40" />

            <div className="relative text-center animate-fade-in">
                {/* Icon */}
                <div className="flex justify-center mb-6">
                    <div
                        className="flex items-center justify-center"
                        style={{
                            width: 80, height: 80,
                            background: 'var(--accent-soft)',
                            border: '1px solid var(--accent-border)',
                            borderRadius: 16,
                        }}
                    >
                        <ShieldAlert size={40} style={{ color: 'var(--accent)' }} />
                    </div>
                </div>

                {/* Code */}
                <div
                    className="font-display font-bold mb-2"
                    style={{ fontSize: 64, color: 'var(--accent-soft)', letterSpacing: '0.1em', lineHeight: 1 }}
                >
                    403
                </div>

                <h1
                    className="font-display font-bold mb-3"
                    style={{ fontSize: 24, color: 'var(--text-primary)', letterSpacing: '0.06em' }}
                >
                    ACCESS DENIED
                </h1>
                <p style={{ fontSize: 13, color: 'var(--text-muted)', marginBottom: 32, maxWidth: 320 }}>
                    You do not have sufficient permissions to view this module.
                    Contact your system administrator.
                </p>

                <button
                    onClick={() => navigate('/dashboard')}
                    className="sp-btn-primary"
                >
                    <ArrowLeft size={15} />
                    Return to Dashboard
                </button>
            </div>
        </div>
    );
}
