import React, { useEffect, useState } from 'react';
import Sidebar from '../components/dashboard/Sidebar';
import Navbar from '../components/dashboard/Navbar';
import authService from '../services/authService';
import { useAuth } from '../context/AuthContext';
import {
    KeyRound, RefreshCw, Loader2, Shield, Check, Minus, AlertTriangle, Info
} from 'lucide-react';

const ROLE_ACCENT = {
    Admin: 'var(--danger)',
    Commander: 'var(--accent)',
    Analyst: 'var(--info)',
    Officer: 'var(--success)'
};

const ROLE_RESPONSIBILITY = {
    Admin: 'User account management and the records of registered users',
    Commander: 'Operational oversight, team coordination and resource monitoring',
    Analyst: 'Crime data analysis, forecasting and threat intelligence',
    Officer: 'Assigned cases, field operations and operational updates'
};

const MODULE_OF = (permission) => {
    const [module] = permission.split('.');
    return {
        users: 'M1 Account Management',
        audit: 'M1 Audit & Anomalies',
        permissions: 'M1 Access Control',
        system: 'M1 Platform',
        cases: 'M6 Case Management',
        forecast: 'M2 Crime Forecast',
        threat: 'M3 Threat Intelligence',
        profiler: 'M4 Behaviour Profiler',
        registry: 'M5 Criminal Registry',
        vault: 'M7 Evidence Vault',
        operations: 'M8 Field Operations',
        personnel: 'M9 Personnel & Resources',
        roster: 'M9 Personnel & Resources',
        resources: 'M9 Personnel & Resources',
        metrics: 'M9 Personnel & Resources'
    }[module] || 'Other';
};

/**
 * The access-control matrix.
 *
 * It renders the server's permission matrix — the same one the API enforces
 * on every request — so an administrator can see exactly which role holds
 * which permission.
 */
export default function PermissionsPage() {
    const { user } = useAuth();
    const [data, setData] = useState(null);
    const [loading, setLoading] = useState(true);
    const [error, setError] = useState('');

    const load = async () => {
        setLoading(true);
        setError('');
        try {
            setData(await authService.getPermissions());
        } catch (err) {
            setError(err.response?.data?.error || 'Could not load the permission matrix.');
        } finally {
            setLoading(false);
        }
    };

    useEffect(() => { load(); }, []);

    const grouped = (data?.all_permissions || []).reduce((acc, p) => {
        const key = MODULE_OF(p);
        (acc[key] = acc[key] || []).push(p);
        return acc;
    }, {});

    return (
        <div className="flex h-screen overflow-hidden" style={{ background: 'var(--bg-primary)' }}>
            <Sidebar />
            <div className="flex-1 flex flex-col min-w-0">
                <Navbar />
                <main className="flex-1 overflow-y-auto custom-scrollbar" style={{ padding: '24px' }}>

                    <div className="flex items-start justify-between mb-6">
                        <div>
                            <div className="flex items-center gap-2 mb-1">
                                <KeyRound size={16} style={{ color: 'var(--accent)' }} />
                                <h1 className="font-display font-bold" style={{ fontSize: 18, color: 'var(--text-primary)', letterSpacing: '0.06em' }}>
                                    ACCESS CONTROL MATRIX
                                </h1>
                            </div>
                            <p style={{ fontSize: 12, color: 'var(--text-muted)' }}>
                                The permissions the API enforces for each role
                            </p>
                        </div>
                        <button onClick={load} className="sp-btn-ghost" disabled={loading}>
                            {loading ? <Loader2 size={14} className="animate-spin" /> : <RefreshCw size={14} />} Refresh
                        </button>
                    </div>

                    {error && <div className="alert-error mb-4"><AlertTriangle size={15} />{error}</div>}

                    {loading && !data ? (
                        <div className="flex items-center justify-center py-20" style={{ color: 'var(--text-muted)' }}>
                            <Loader2 size={24} className="animate-spin" />
                        </div>
                    ) : data && (
                        <>
                            {/* Role responsibilities */}
                            <div className="grid grid-cols-1 md:grid-cols-2 xl:grid-cols-4 gap-3 mb-5">
                                {data.roles.map(role => {
                                    const count = (data.matrix[role] || []).length;
                                    return (
                                        <div key={role} className="stat-card">
                                            <div className="flex items-center justify-between mb-2">
                                                <Shield size={15} style={{ color: ROLE_ACCENT[role] }} />
                                                {role === user?.role && (
                                                    <span style={{ fontSize: 9, fontWeight: 700, letterSpacing: '0.06em', color: ROLE_ACCENT[role] }}>
                                                        YOUR ROLE
                                                    </span>
                                                )}
                                            </div>
                                            <div style={{ fontSize: 16, fontWeight: 800, color: 'var(--text-primary)' }}>{role}</div>
                                            <div style={{ fontSize: 10.5, color: 'var(--text-muted)', marginTop: 4, lineHeight: 1.4 }}>
                                                {ROLE_RESPONSIBILITY[role]}
                                            </div>
                                            <div style={{ fontSize: 10, color: ROLE_ACCENT[role], marginTop: 6, fontWeight: 700 }}>
                                                {count} permission{count === 1 ? '' : 's'}
                                            </div>
                                        </div>
                                    );
                                })}
                            </div>

                            {/* The matrix */}
                            <div className="sp-card" style={{ overflow: 'hidden' }}>
                                <div style={{ padding: '14px 18px', borderBottom: '1px solid var(--border)' }}>
                                    <h2 className="font-display font-bold" style={{ fontSize: 12, color: 'var(--text-secondary)', textTransform: 'uppercase', letterSpacing: '0.08em' }}>
                                        Permission Matrix
                                    </h2>
                                </div>
                                <div className="overflow-x-auto">
                                    <table className="sp-table">
                                        <thead>
                                            <tr>
                                                <th style={{ minWidth: 240 }}>Permission</th>
                                                <th style={{ minWidth: 170 }}>Module</th>
                                                {data.roles.map(r => (
                                                    <th key={r} style={{ textAlign: 'center' }}>
                                                        <span style={{ color: ROLE_ACCENT[r] }}>{r}</span>
                                                    </th>
                                                ))}
                                            </tr>
                                        </thead>
                                        <tbody>
                                            {(data.all_permissions || []).map(p => (
                                                <tr key={p}>
                                                    <td style={{ fontFamily: 'monospace', fontSize: 11 }}>{p}</td>
                                                    <td style={{ fontSize: 11, color: 'var(--text-muted)' }}>{MODULE_OF(p)}</td>
                                                    {data.roles.map(r => {
                                                        const granted = (data.matrix[r] || []).includes(p);
                                                        return (
                                                            <td key={r} style={{ textAlign: 'center' }}>
                                                                {granted
                                                                    ? <Check size={14} style={{ color: 'var(--success)' }} />
                                                                    : <Minus size={14} style={{ color: 'var(--text-muted)', opacity: 0.4 }} />}
                                                            </td>
                                                        );
                                                    })}
                                                </tr>
                                            ))}
                                        </tbody>
                                    </table>
                                </div>
                            </div>

                            {/* Grouped by module */}
                            <h2 className="font-display font-bold" style={{ fontSize: 12, color: 'var(--text-secondary)', textTransform: 'uppercase', letterSpacing: '0.08em', margin: '22px 0 10px' }}>
                                By Module
                            </h2>
                            {Object.entries(grouped).map(([module, perms]) => (
                                <div key={module} className="sp-card" style={{ padding: 16, marginBottom: 10 }}>
                                    <div style={{ fontSize: 13, fontWeight: 600, color: 'var(--text-primary)', marginBottom: 8 }}>{module}</div>
                                    <div style={{ display: 'flex', flexWrap: 'wrap', gap: 6 }}>
                                        {perms.map(p => (
                                            <span key={p} style={{
                                                fontFamily: 'monospace', fontSize: 10, padding: '3px 8px', borderRadius: 4,
                                                background: 'var(--bg-elevated)', border: '1px solid var(--border)', color: 'var(--text-secondary)'
                                            }}>
                                                {p}
                                            </span>
                                        ))}
                                    </div>
                                </div>
                            ))}

                            <div className="alert-info mt-4">
                                <Info size={15} />
                                <span>
                                    A role holds only the permissions its own responsibilities need.
                                    Every request is checked against this matrix on the server, so a
                                    hidden menu item is never what keeps a feature closed.
                                </span>
                            </div>
                        </>
                    )}
                </main>
            </div>
        </div>
    );
}
