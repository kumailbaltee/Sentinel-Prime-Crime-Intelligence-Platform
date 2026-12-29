import React, { useCallback, useEffect, useState } from 'react';
import Sidebar from '../components/dashboard/Sidebar';
import Navbar from '../components/dashboard/Navbar';
import auditService from '../services/auditService';
import {
    ScrollText, Search, RefreshCw, Loader2, Shield, KeyRound,
    CheckCircle2, XCircle, Activity, Clock
} from 'lucide-react';

const TABS = [
    { id: 'logs',     label: 'Audit Trail' },
    { id: 'anomaly',  label: 'Login Anomalies' },
    { id: 'logins',   label: 'Login Activity' }
];

export default function AuditLogsPage() {
    const [tab, setTab] = useState('logs');
    const [logs, setLogs] = useState([]);
    const [total, setTotal] = useState(0);
    const [page, setPage] = useState(1);
    const [stats, setStats] = useState(null);
    const [options, setOptions] = useState({ actions: [], tables: [] });
    const [loginActivity, setLoginActivity] = useState([]);
    const [anomalies, setAnomalies] = useState(null);
    const [loading, setLoading] = useState(true);
    const [filters, setFilters] = useState({ q: '', action: '', table_name: '', from: '', to: '' });
    const [toast, setToast] = useState(null);

    const load = useCallback(async () => {
        setLoading(true);
        try {
            const [res, st, opts] = await Promise.all([
                auditService.logs({
                    q: filters.q || undefined,
                    action: filters.action || undefined,
                    table_name: filters.table_name || undefined,
                    from: filters.from || undefined,
                    to: filters.to || undefined,
                    page,
                    limit: 25
                }),
                auditService.stats().catch(() => null),
                auditService.options().catch(() => null)
            ]);
            setLogs(res.data || []);
            setTotal(res.total || 0);
            if (st) setStats(st);
            if (opts) setOptions(opts);
        } catch (err) {
            console.error(err);
            setToast({ type: 'error', text: 'Failed to load the audit trail.' });
        } finally {
            setLoading(false);
        }
    }, [filters, page]);

    useEffect(() => { load(); }, [load]);

    useEffect(() => {
        if (tab === 'logins') {
            auditService.loginActivity(100)
                .then(r => setLoginActivity(r.data || []))
                .catch(err => console.error(err));
        }
        if (tab === 'anomaly') {
            auditService.anomalies({ hours: 168 })
                .then(r => setAnomalies(r))
                .catch(err => { console.error(err); setToast({ type: 'error', text: 'Could not run anomaly detection.' }); });
        }
    }, [tab]);

    const statCards = stats ? [
        { label: 'Events (24h)', value: stats.events_last_24h, icon: <Activity size={16} />, color: 'var(--accent)' },
        { label: 'Top Action', value: stats.by_action?.[0]?.action || '—', icon: <ScrollText size={16} />, color: 'var(--info)' },
        { label: 'Active Actor', value: stats.by_user?.[0]?.user_name || '—', icon: <Shield size={16} />, color: 'var(--success)' },
        { label: 'Failed Logins (7d)', value: stats.logins_last_7d?.failed || 0, icon: <KeyRound size={16} />, color: 'var(--danger)' }
    ] : [];

    return (
        <div className="flex h-screen overflow-hidden" style={{ background: 'var(--bg-primary)' }}>
            <Sidebar />
            <div className="flex-1 flex flex-col min-w-0">
                <Navbar />
                <main className="flex-1 overflow-y-auto custom-scrollbar" style={{ padding: '24px' }}>

                    <div className="flex items-start justify-between mb-6">
                        <div>
                            <div className="flex items-center gap-2 mb-1">
                                <ScrollText size={16} style={{ color: 'var(--accent)' }} />
                                <h1 className="font-display font-bold" style={{ fontSize: 18, color: 'var(--text-primary)', letterSpacing: '0.06em' }}>
                                    AUDIT & ACCESS LOG
                                </h1>
                            </div>
                            <p style={{ fontSize: 12, color: 'var(--text-muted)' }}>
                                Full record of record modifications and authentication events
                            </p>
                        </div>
                        <button onClick={load} className="sp-btn-ghost" disabled={loading}>
                            {loading ? <Loader2 size={14} className="animate-spin" /> : <RefreshCw size={14} />} Refresh
                        </button>
                    </div>

                    {toast && <div className="alert-error mb-4"><XCircle size={15} />{toast.text}</div>}

                    {/* Stats */}
                    {statCards.length > 0 && (
                        <div className="grid grid-cols-2 lg:grid-cols-4 gap-4 mb-5">
                            {statCards.map(s => (
                                <div key={s.label} className="stat-card">
                                    <div style={{ color: s.color, marginBottom: 2 }}>{s.icon}</div>
                                    <div style={{ fontSize: 20, fontWeight: 800, color: 'var(--text-primary)', lineHeight: 1.15, wordBreak: 'break-word' }}>
                                        {s.value}
                                    </div>
                                    <div style={{ fontSize: 11, color: 'var(--text-muted)', letterSpacing: '0.04em', marginTop: 2 }}>{s.label}</div>
                                </div>
                            ))}
                        </div>
                    )}

                    {/* Tabs */}
                    <div className="flex items-center gap-1 mb-4" style={{ borderBottom: '1px solid var(--border)' }}>
                        {TABS.map(t => (
                            <button key={t.id} onClick={() => setTab(t.id)} className={`sp-tab ${tab === t.id ? 'active' : ''}`}>
                                {t.label}
                            </button>
                        ))}
                    </div>

                    {tab === 'logs' ? (
                        <>
                            {/* Filters */}
                            <div className="sp-card mb-4" style={{ padding: '16px' }}>
                                <div className="flex flex-wrap gap-3 items-center">
                                    <div className="relative flex-1" style={{ minWidth: 200 }}>
                                        <Search size={13} style={{ position: 'absolute', left: 10, top: '50%', transform: 'translateY(-50%)', color: 'var(--text-muted)' }} />
                                        <input className="sp-input" style={{ paddingLeft: 32 }} placeholder="Search actor, action or table..."
                                            value={filters.q}
                                            onChange={e => { setPage(1); setFilters(f => ({ ...f, q: e.target.value })); }} />
                                    </div>
                                    <select className="sp-input" style={{ width: 'auto', minWidth: 150 }} value={filters.action}
                                        onChange={e => { setPage(1); setFilters(f => ({ ...f, action: e.target.value })); }}>
                                        <option value="">All Actions</option>
                                        {options.actions.map(a => <option key={a} value={a}>{a}</option>)}
                                    </select>
                                    <select className="sp-input" style={{ width: 'auto', minWidth: 150 }} value={filters.table_name}
                                        onChange={e => { setPage(1); setFilters(f => ({ ...f, table_name: e.target.value })); }}>
                                        <option value="">All Tables</option>
                                        {options.tables.map(t => <option key={t} value={t}>{t}</option>)}
                                    </select>
                                    <input type="date" className="sp-input" style={{ width: 'auto' }} value={filters.from}
                                        onChange={e => { setPage(1); setFilters(f => ({ ...f, from: e.target.value })); }} />
                                    <input type="date" className="sp-input" style={{ width: 'auto' }} value={filters.to}
                                        onChange={e => { setPage(1); setFilters(f => ({ ...f, to: e.target.value })); }} />
                                </div>
                            </div>

                            <div className="sp-card" style={{ overflow: 'hidden' }}>
                                {loading ? (
                                    <div className="flex items-center justify-center py-16" style={{ color: 'var(--text-muted)' }}>
                                        <Loader2 size={22} className="animate-spin" />
                                    </div>
                                ) : logs.length === 0 ? (
                                    <div className="sp-empty m-4">
                                        <ScrollText size={26} />
                                        <p>No audit events match the current filters.</p>
                                    </div>
                                ) : (
                                    <div className="overflow-x-auto">
                                        <table className="sp-table">
                                            <thead>
                                                <tr>
                                                    <th>Timestamp</th>
                                                    <th>Actor</th>
                                                    <th>Action</th>
                                                    <th>Table</th>
                                                    <th>Record</th>
                                                    <th>IP</th>
                                                </tr>
                                            </thead>
                                            <tbody>
                                                {logs.map(l => (
                                                    <tr key={l.id}>
                                                        <td style={{ fontSize: 11, color: 'var(--text-secondary)', whiteSpace: 'nowrap' }}>
                                                            {new Date(l.timestamp).toLocaleString()}
                                                        </td>
                                                        <td>
                                                            <div style={{ fontSize: 12, fontWeight: 500 }}>{l.user_name || 'System'}</div>
                                                            <div style={{ fontSize: 10, color: 'var(--text-muted)' }}>{l.user_role || '—'}</div>
                                                        </td>
                                                        <td>
                                                            <span className="badge-accent" style={{ fontSize: 10, fontWeight: 700, padding: '2px 8px', borderRadius: 4 }}>
                                                                {l.action}
                                                            </span>
                                                        </td>
                                                        <td style={{ fontSize: 12, color: 'var(--text-secondary)' }}>{l.table_name}</td>
                                                        <td style={{ fontSize: 12, fontFamily: 'monospace' }}>{l.record_id ?? '—'}</td>
                                                        <td style={{ fontSize: 11, color: 'var(--text-muted)' }}>{l.ip_address || '—'}</td>
                                                    </tr>
                                                ))}
                                            </tbody>
                                        </table>
                                    </div>
                                )}
                            </div>

                            {/* Pagination */}
                            {total > 25 && (
                                <div className="flex items-center justify-between mt-3">
                                    <span style={{ fontSize: 12, color: 'var(--text-muted)' }}>
                                        Page {page} of {Math.ceil(total / 25)} — {total} events
                                    </span>
                                    <div className="flex gap-2">
                                        <button disabled={page <= 1} onClick={() => setPage(p => p - 1)} className="sp-btn-ghost" style={{ padding: '5px 12px' }}>
                                            Previous
                                        </button>
                                        <button disabled={page >= Math.ceil(total / 25)} onClick={() => setPage(p => p + 1)} className="sp-btn-ghost" style={{ padding: '5px 12px' }}>
                                            Next
                                        </button>
                                    </div>
                                </div>
                            )}
                        </>
                    ) : tab === 'anomaly' ? (
                        /* ── Login anomaly detection ────────────────────────── */
                        !anomalies ? (
                            <div className="flex items-center justify-center py-16" style={{ color: 'var(--text-muted)' }}>
                                <Loader2 size={22} className="animate-spin" />
                            </div>
                        ) : (
                            <>
                                {/* Detection rules */}
                                <div className="sp-card" style={{ padding: 16, marginBottom: 16 }}>
                                    <h3 className="font-display font-bold" style={{ fontSize: 12, color: 'var(--text-secondary)', textTransform: 'uppercase', letterSpacing: '0.08em', marginBottom: 10 }}>
                                        Detection Rules
                                    </h3>
                                    <div className="grid grid-cols-1 md:grid-cols-2 gap-2">
                                        {anomalies.rules.map(r => (
                                            <div key={r.type} style={{ display: 'flex', alignItems: 'center', gap: 8, fontSize: 12, color: 'var(--text-secondary)' }}>
                                                <AlertTriangle size={12} style={{ color: 'var(--warning)', flexShrink: 0 }} />
                                                {r.label}
                                                <span style={{
                                                    marginLeft: 'auto', fontSize: 10, fontWeight: 700,
                                                    color: 'var(--accent)', background: 'var(--accent-soft)',
                                                    border: '1px solid var(--accent-border)', padding: '1px 7px', borderRadius: 4
                                                }}>
                                                    {anomalies.by_type?.[r.type] || 0}
                                                </span>
                                            </div>
                                        ))}
                                    </div>
                                </div>

                                {anomalies.data.length === 0 ? (
                                    <div className="sp-card sp-empty m-4">
                                        <CheckCircle2 size={26} style={{ color: 'var(--success)' }} />
                                        <p>No anomalies detected in the last {anomalies.window_hours} hours.</p>
                                    </div>
                                ) : (
                                    <div className="sp-card" style={{ overflow: 'hidden' }}>
                                        <div className="overflow-x-auto">
                                            <table className="sp-table">
                                                <thead>
                                                    <tr>
                                                        <th>Detected</th>
                                                        <th>User</th>
                                                        <th>IP Address</th>
                                                        <th>Severity</th>
                                                        <th>Findings</th>
                                                    </tr>
                                                </thead>
                                                <tbody>
                                                    {anomalies.data.map(a => (
                                                        <tr key={a.id}>
                                                            <td style={{ fontSize: 11, color: 'var(--text-secondary)', whiteSpace: 'nowrap' }}>
                                                                {new Date(a.timestamp).toLocaleString()}
                                                            </td>
                                                            <td>
                                                                <div style={{ fontSize: 12, fontWeight: 500 }}>{a.user_name || 'Unknown'}</div>
                                                                <div style={{ fontSize: 10, color: 'var(--text-muted)' }}>{a.user_role || '—'}</div>
                                                            </td>
                                                            <td style={{ fontSize: 11, fontFamily: 'monospace' }}>{a.ip_address}</td>
                                                            <td>
                                                                <span className={a.severity === 'high' ? 'badge-critical' : a.severity === 'medium' ? 'badge-medium' : 'badge-neutral'}
                                                                    style={{ fontSize: 10, fontWeight: 700, padding: '2px 8px', borderRadius: 4 }}>
                                                                    {a.severity}
                                                                </span>
                                                            </td>
                                                            <td>
                                                                {a.findings.map((f, i) => (
                                                                    <div key={i} style={{ fontSize: 11, color: 'var(--text-secondary)' }}>
                                                                        • {f.detail}
                                                                    </div>
                                                                ))}
                                                            </td>
                                                        </tr>
                                                    ))}
                                                </tbody>
                                            </table>
                                        </div>
                                    </div>
                                )}
                            </>
                        )
                    ) : (
                        <div className="sp-card" style={{ overflow: 'hidden' }}>
                            {loginActivity.length === 0 ? (
                                <div className="sp-empty m-4"><Clock size={26} /><p>No login activity recorded.</p></div>
                            ) : (
                                <div className="overflow-x-auto">
                                    <table className="sp-table">
                                        <thead>
                                            <tr>
                                                <th>Timestamp</th>
                                                <th>User</th>
                                                <th>Status</th>
                                                <th>IP Address</th>
                                                <th>User Agent</th>
                                            </tr>
                                        </thead>
                                        <tbody>
                                            {loginActivity.map(l => (
                                                <tr key={l.id}>
                                                    <td style={{ fontSize: 11, color: 'var(--text-secondary)', whiteSpace: 'nowrap' }}>
                                                        {new Date(l.timestamp).toLocaleString()}
                                                    </td>
                                                    <td>
                                                        <div style={{ fontSize: 12, fontWeight: 500 }}>{l.user_name || 'Unknown'}</div>
                                                        <div style={{ fontSize: 10, color: 'var(--text-muted)' }}>{l.user_email || l.user_role || '—'}</div>
                                                    </td>
                                                    <td>
                                                        <span className={l.status === 'success' ? 'badge-low' : l.status === 'locked' ? 'badge-critical' : 'badge-high'}
                                                            style={{ fontSize: 10, fontWeight: 700, padding: '2px 8px', borderRadius: 4, display: 'inline-flex', alignItems: 'center', gap: 4 }}>
                                                            {l.status === 'success' ? <CheckCircle2 size={10} /> : <XCircle size={10} />}
                                                            {l.status}
                                                        </span>
                                                    </td>
                                                    <td style={{ fontSize: 11, fontFamily: 'monospace' }}>{l.ip_address}</td>
                                                    <td style={{ fontSize: 10, color: 'var(--text-muted)', maxWidth: 260, overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}>
                                                        {l.user_agent || '—'}
                                                    </td>
                                                </tr>
                                            ))}
                                        </tbody>
                                    </table>
                                </div>
                            )}
                        </div>
                    )}
                </main>
            </div>
        </div>
    );
}
