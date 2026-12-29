import React from 'react';
import { Link } from 'react-router-dom';
import { useAuth } from '../../context/AuthContext';
import { ShieldCheck, Lock } from 'lucide-react';

/**
 * The permissions the signed-in user actually holds.
 *
 * The list comes from the server with the session, so it is exactly what the
 * API enforces — this panel therefore shows the real access model rather than
 * a hand-written copy of it.
 */
const MODULE_OF = (permission) => {
    const [module] = permission.split('.');
    return {
        users: 'M1 — Account Management',
        audit: 'M1 — Audit & Anomalies',
        permissions: 'M1 — Access Control',
        system: 'M1 — Platform',
        cases: 'M6 — Case Management',
        forecast: 'M2 — Crime Forecast',
        threat: 'M3 — Threat Intelligence',
        profiler: 'M4 — Behaviour Profiler',
        registry: 'M5 — Criminal Registry',
        vault: 'M7 — Evidence Vault',
        operations: 'M8 — Field Operations',
        personnel: 'M9 — Personnel & Resources',
        roster: 'M9 — Personnel & Resources',
        resources: 'M9 — Personnel & Resources',
        metrics: 'M9 — Personnel & Resources'
    }[module] || 'Other';
};

export default function RoleCapabilities() {
    const { user } = useAuth();
    const permissions = user?.permissions || [];

    if (!permissions.length) return null;

    const grouped = permissions.reduce((acc, p) => {
        const key = MODULE_OF(p);
        (acc[key] = acc[key] || []).push(p);
        return acc;
    }, {});

    return (
        <div className="sp-card" style={{ padding: 18, marginBottom: 20 }}>
            <div className="flex items-center gap-2 mb-1">
                <ShieldCheck size={15} style={{ color: 'var(--accent)' }} />
                <h2 className="font-display font-bold" style={{ fontSize: 13, color: 'var(--text-primary)', letterSpacing: '0.06em' }}>
                    YOUR ACCESS — {user?.role?.toUpperCase()}
                </h2>
            </div>
            <p style={{ fontSize: 12, color: 'var(--text-muted)', marginBottom: 14 }}>
                These are the permissions the platform enforces for your role.
            </p>

            <div className="grid grid-cols-1 md:grid-cols-2 xl:grid-cols-3 gap-3">
                {Object.entries(grouped).map(([module, perms]) => (
                    <div key={module} style={{ background: 'var(--bg-elevated)', border: '1px solid var(--border)', borderRadius: 8, padding: '10px 12px' }}>
                        <div style={{ fontSize: 10, fontWeight: 700, letterSpacing: '0.08em', textTransform: 'uppercase', color: 'var(--text-muted)', marginBottom: 6 }}>
                            {module}
                        </div>
                        <div style={{ display: 'flex', flexWrap: 'wrap', gap: 4 }}>
                            {perms.map(p => (
                                <span
                                    key={p}
                                    style={{
                                        fontFamily: 'monospace', fontSize: 10, padding: '2px 6px', borderRadius: 4,
                                        background: 'var(--bg-card)', border: '1px solid var(--border)', color: 'var(--text-secondary)'
                                    }}
                                >
                                    {p}
                                </span>
                            ))}
                        </div>
                    </div>
                ))}
            </div>

            <p style={{ fontSize: 11, color: 'var(--text-muted)', marginTop: 12, display: 'flex', alignItems: 'center', gap: 6 }}>
                <Lock size={12} />
                Access is enforced on the server for every request — hiding an option in the interface is not what keeps it closed.
            </p>
        </div>
    );
}
