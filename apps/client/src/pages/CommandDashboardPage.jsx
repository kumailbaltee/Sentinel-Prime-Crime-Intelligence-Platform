import React, { useCallback, useEffect, useMemo, useState } from 'react';
import Sidebar from '../components/dashboard/Sidebar';
import Navbar from '../components/dashboard/Navbar';
import commandDashboardService from '../services/commandDashboardService';
import SpMap from '../components/common/SpMap';
import { useSocket } from '../hooks/useSocket';
import { useAccess } from '../components/auth/RoleRoute';
import {
    BarChart3, RefreshCw, Loader2, AlertTriangle, CheckCircle2, Download,
    MapPin, Siren, Radio, Users, ShieldCheck, FileText, TrendingUp, Lock
} from 'lucide-react';
import {
    BarChart, Bar, XAxis, YAxis, CartesianGrid, Tooltip,
    ResponsiveContainer, PieChart, Pie, Cell, Legend
} from 'recharts';

/**
 * Module 12 — Command Intelligence Dashboard
 *
 * Crime trends, hotspots, case statistics, live deployment, operational
 * status, performance and a census of all twelve modules — one request to
 * `/overview`, with the sections the caller's role is allowed to see. The
 * sections that were withheld are named in the response rather than being
 * returned as zeroes, so an empty chart is never mistaken for a real figure.
 */

const PRESETS = [
    { key: '7d',  label: '7 days',  days: 7 },
    { key: '30d', label: '30 days', days: 30 },
    { key: '90d', label: '90 days', days: 90 },
    { key: '12m', label: '12 months', days: 365 }
];

const CASE_COLORS = ['#4338ca', '#2563eb', '#0891b2', '#16a34a', '#b45309', '#dc2626', '#7c3aed', '#64748b'];

const isoDate = (date) => date.toISOString().slice(0, 10);

function Panel({ title, icon: Icon, children, action, span }) {
    return (
        <div style={{ gridColumn: span ? `span ${span} / span ${span}` : undefined }}>
            <div className="sp-card" style={{ padding: 16, height: '100%' }}>
                <div className="flex items-center justify-between gap-2" style={{ marginBottom: 12 }}>
                    <div className="flex items-center gap-2">
                        {Icon && <Icon size={14} style={{ color: 'var(--accent)' }} />}
                        <span style={{ fontSize: 11, fontWeight: 700, color: 'var(--text-muted)', letterSpacing: '0.08em', textTransform: 'uppercase' }}>
                            {title}
                        </span>
                    </div>
                    {action}
                </div>
                {children}
            </div>
        </div>
    );
}

function Empty({ text, hint }) {
    return (
        <div className="sp-empty" style={{ padding: '26px 16px' }}>
            <ShieldCheck size={22} />
            <p style={{ fontSize: 12 }}>{text}</p>
            {hint && <p style={{ fontSize: 11 }}>{hint}</p>}
        </div>
    );
}

function BarList({ items, labelKey = 'label', valueKey = 'value', color = '#4338ca' }) {
    const safe = (items || []).filter((i) => i && i[labelKey] != null);
    if (!safe.length) return <Empty text="No records for the selected filters." />;
    const peak = Math.max(...safe.map((i) => Number(i[valueKey]) || 0), 1);
    return (
        <div>
            {safe.map((item, index) => (
                <div key={`${item[labelKey]}-${index}`} className="flex items-center gap-2" style={{ marginBottom: 7 }}>
                    <span style={{ fontSize: 11, color: 'var(--text-primary)', width: 132, overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}>
                        {item[labelKey]}
                    </span>
                    <div style={{ flex: 1, height: 12, background: 'var(--bg-elevated)', borderRadius: 3, overflow: 'hidden' }}>
                        <div style={{
                            width: `${Math.max(2, ((Number(item[valueKey]) || 0) / peak) * 100)}%`,
                            height: '100%', background: item.color || color, borderRadius: 3
                        }} />
                    </div>
                    <span style={{ fontSize: 11, fontWeight: 700, color: 'var(--text-primary)', width: 46, textAlign: 'right' }}>
                        {Number(item[valueKey]) || 0}
                    </span>
                </div>
            ))}
        </div>
    );
}

export default function CommandDashboardPage() {
    const { can } = useAccess();

    const [preset, setPreset] = useState('30d');
    const [custom, setCustom] = useState({ from: '', to: '' });
    const [filters, setFilters] = useState({ crime_type: 'All', district: 'All' });
    const [options, setOptions] = useState({ districts: [], crime_types: [], sections: [], withheld_sections: [] });
    const [data, setData] = useState(null);
    const [loading, setLoading] = useState(true);
    const [toast, setToast] = useState(null);
    const [reportBusy, setReportBusy] = useState(false);

    const showToast = (type, text) => {
        setToast({ type, text });
        window.setTimeout(() => setToast(null), 6000);
    };

    const params = useMemo(() => {
        const out = {};
        if (preset === 'custom') {
            if (custom.from) out.from = custom.from;
            if (custom.to) out.to = custom.to;
        } else {
            const p = PRESETS.find((x) => x.key === preset) || PRESETS[1];
            const to = new Date();
            const from = new Date(to.getTime() - p.days * 86400000);
            out.from = isoDate(from);
            out.to = isoDate(to);
        }
        if (filters.crime_type !== 'All') out.crime_type = filters.crime_type;
        if (filters.district !== 'All') out.district = filters.district;
        return out;
    }, [preset, custom, filters]);

    const load = useCallback(async () => {
        setLoading(true);
        try {
            const res = await commandDashboardService.overview(params);
            setData(res);
        } catch (err) {
            console.error(err);
            showToast('error', err.response?.data?.error || 'Could not build the command dashboard.');
        } finally {
            setLoading(false);
        }
    }, [params]);

    useEffect(() => { load(); }, [load]);

    useEffect(() => {
        if (!can('dashboard.read')) return;
        commandDashboardService.options()
            .then(setOptions)
            .catch(() => {});
    }, [can]);

    // The dashboard listens for the same events the other modules emit and
    // refetches — it never keeps its own copy of a number.
    useSocket({
        emergency_alert: () => load(),
        emergency_status: () => load(),
        ops_event: () => load(),
        comm_broadcast: () => load()
    });

    const downloadReport = async () => {
        setReportBusy(true);
        try {
            await commandDashboardService.report(params);
            showToast('success', 'Analytical report downloaded as a PDF.');
        } catch (err) {
            showToast('error', err.response?.data?.error || 'Could not generate the report.');
        } finally {
            setReportBusy(false);
        }
    };

    const sections = data?.sections || {};
    const withheld = data?.withheld_sections || [];
    const range = data?.range;

    const trend = sections.crime_trends;
    const hotspots = sections.hotspots;
    const cases = sections.case_stats;
    const emergency = sections.emergency;
    const deployment = sections.deployment;
    const communication = sections.communication;
    const evidence = sections.evidence;
    const performance = sections.performance;
    const coverage = sections.coverage;
    const operations = sections.operations;

    const tiles = [];
    if (trend) tiles.push({ label: 'Crimes recorded', value: trend.total_crimes, icon: TrendingUp });
    if (trend) tiles.push({ label: 'Cases opened', value: trend.cases_opened, icon: FileText });
    if (cases) tiles.push({ label: 'Open cases', value: cases.totals?.open ?? 0, icon: FileText });
    if (cases) tiles.push({ label: 'Unassigned', value: cases.unassigned_investigations ?? 0, icon: Users });
    if (emergency) tiles.push({ label: 'Open SOS', value: emergency.totals?.open ?? 0, icon: Siren });
    if (deployment) tiles.push({ label: 'Officers deployed', value: deployment.deployed?.length ?? 0, icon: Radio });
    if (communication) tiles.push({ label: 'Messages', value: communication.totals?.messages_in_range ?? 0, icon: Radio });
    if (evidence) tiles.push({ label: 'Evidence items', value: evidence.totals?.evidence_total ?? 0, icon: ShieldCheck });

    const hotspotPoints = (hotspots?.map_points || []).map((d) => ({
        lat: d.latitude,
        lng: d.longitude,
        color: '#dc2626',
        radius: Math.min(24, 8 + (Number(d.count) || 0)),
        title: d.district,
        line1: `${d.count} incident${Number(d.count) === 1 ? '' : 's'}`,
        line2: `${d.open_count} still open`,
        line3: d.last_incident ? `Last: ${new Date(d.last_incident).toLocaleDateString()}` : undefined
    }));

    const officerPoints = [
        ...(deployment?.recent_locations || []).map((l) => ({
            lat: l.latitude,
            lng: l.longitude,
            color: l.is_simulated ? '#b45309' : '#2563eb',
            radius: 9,
            title: 'Officer position',
            line1: l.is_simulated ? 'Simulated coordinates (labelled)' : 'Device GPS',
            line2: l.status,
            line3: l.recorded_at ? new Date(l.recorded_at).toLocaleString() : undefined
        })),
        ...(deployment?.open_emergency_alerts || [])
            .filter((a) => a.latitude != null && a.longitude != null)
            .map((a) => ({
                lat: a.latitude,
                lng: a.longitude,
                color: '#dc2626',
                radius: 12,
                title: a.alert_code,
                line1: `${a.status} — ${a.officer_name || 'unknown officer'}`,
                line2: a.district || undefined,
                line3: a.created_at ? new Date(a.created_at).toLocaleString() : undefined
            }))
    ];

    const casePipeline = (cases?.by_status || []).map((s, i) => ({
        name: s.status, value: s.count, fill: CASE_COLORS[i % CASE_COLORS.length]
    }));

    return (
        <div className="flex h-screen overflow-hidden" style={{ background: 'var(--bg-primary)' }}>
            <Sidebar />
            <div className="flex-1 flex flex-col min-w-0">
                <Navbar />
                <main className="flex-1 overflow-y-auto custom-scrollbar" style={{ padding: 24 }}>
                    <div className="flex items-start justify-between gap-3 flex-wrap mb-4">
                        <div>
                            <div className="flex items-center gap-2 mb-1">
                                <BarChart3 size={16} style={{ color: 'var(--accent)' }} />
                                <h1 className="font-display font-bold" style={{ fontSize: 18, color: 'var(--text-primary)', letterSpacing: '0.06em' }}>
                                    COMMAND INTELLIGENCE DASHBOARD
                                </h1>
                            </div>
                            <p style={{ fontSize: 12, color: 'var(--text-muted)' }}>
                                Every figure counted from the live database — {range ? `${range.from} to ${range.to} (${range.days} days)` : 'loading period'}
                                {' · '}viewing as {data?.role || '—'}
                            </p>
                        </div>
                        <div className="flex items-center gap-2 flex-wrap">
                            <button onClick={load} className="sp-btn-ghost" disabled={loading}>
                                {loading ? <Loader2 size={14} className="animate-spin" /> : <RefreshCw size={14} />} Refresh
                            </button>
                            <button onClick={downloadReport} className="sp-btn-primary" disabled={reportBusy}>
                                {reportBusy ? <Loader2 size={14} className="animate-spin" /> : <Download size={14} />} Report (PDF)
                            </button>
                        </div>
                    </div>

                    {toast && (
                        <div className={`alert-${toast.type === 'error' ? 'error' : 'success'} mb-3`}>
                            {toast.type === 'error' ? <AlertTriangle size={15} /> : <CheckCircle2 size={15} />}
                            <span>{toast.text}</span>
                        </div>
                    )}

                    {/* ── Filters ─────────────────────────────────────────── */}
                    <div className="sp-card" style={{ padding: 12, marginBottom: 16 }}>
                        <div className="flex flex-wrap items-center gap-3">
                            <div className="flex items-center gap-1">
                                {PRESETS.map((p) => (
                                    <button key={p.key} onClick={() => setPreset(p.key)}
                                        className={`sp-tab ${preset === p.key ? 'active' : ''}`}
                                        style={{ padding: '5px 11px', fontSize: 11 }}>
                                        {p.label}
                                    </button>
                                ))}
                                <button onClick={() => setPreset('custom')}
                                    className={`sp-tab ${preset === 'custom' ? 'active' : ''}`}
                                    style={{ padding: '5px 11px', fontSize: 11 }}>
                                    Custom
                                </button>
                            </div>
                            {preset === 'custom' && (
                                <div className="flex items-center gap-2">
                                    <input type="date" className="sp-input" style={{ width: 150, fontSize: 11 }}
                                        value={custom.from} onChange={(e) => setCustom((c) => ({ ...c, from: e.target.value }))} />
                                    <span style={{ fontSize: 11, color: 'var(--text-muted)' }}>to</span>
                                    <input type="date" className="sp-input" style={{ width: 150, fontSize: 11 }}
                                        value={custom.to} onChange={(e) => setCustom((c) => ({ ...c, to: e.target.value }))} />
                                </div>
                            )}
                            <select className="sp-input" style={{ width: 170, fontSize: 11 }}
                                value={filters.crime_type}
                                onChange={(e) => setFilters((f) => ({ ...f, crime_type: e.target.value }))}>
                                <option value="All">All crime types</option>
                                {(options.crime_types || []).map((t) => <option key={t} value={t}>{t}</option>)}
                            </select>
                            <select className="sp-input" style={{ width: 160, fontSize: 11 }}
                                value={filters.district}
                                onChange={(e) => setFilters((f) => ({ ...f, district: e.target.value }))}>
                                <option value="All">All districts</option>
                                {(options.districts || []).map((d) => <option key={d} value={d}>{d}</option>)}
                            </select>
                        </div>
                    </div>

                    {loading && !data ? (
                        <div className="flex items-center justify-center py-20" style={{ color: 'var(--text-muted)' }}>
                            <Loader2 size={24} className="animate-spin" />
                        </div>
                    ) : !data ? (
                        <div className="sp-empty">
                            <AlertTriangle size={24} />
                            <p>The dashboard could not be built. Refresh to try again.</p>
                        </div>
                    ) : (
                        <>
                            {/* ── Headline figures ───────────────────────── */}
                            {tiles.length > 0 && (
                                <div className="grid grid-cols-2 md:grid-cols-4 gap-3 mb-4">
                                    {tiles.map((tile) => (
                                        <div key={tile.label} className="sp-card" style={{ padding: 13 }}>
                                            <div className="flex items-center gap-2">
                                                <tile.icon size={13} style={{ color: 'var(--accent)' }} />
                                                <span style={{ fontSize: 10, color: 'var(--text-muted)', textTransform: 'uppercase', letterSpacing: '0.08em', fontWeight: 700 }}>
                                                    {tile.label}
                                                </span>
                                            </div>
                                            <div style={{ fontSize: 24, fontWeight: 700, color: 'var(--text-primary)', marginTop: 6 }}>
                                                {Number(tile.value || 0).toLocaleString()}
                                            </div>
                                        </div>
                                    ))}
                                </div>
                            )}

                            <div className="grid grid-cols-1 lg:grid-cols-3 gap-4">
                                {/* ── Crime trend ──────────────────────────── */}
                                {trend && (
                                    <Panel title="Crime trend" icon={TrendingUp} span={2}>
                                        {trend.empty ? (
                                            <Empty text="No crimes were recorded in this period."
                                                hint="Widen the date range or clear the filters." />
                                        ) : (
                                            <div style={{ height: 260 }}>
                                                <ResponsiveContainer width="100%" height="100%">
                                                    <BarChart data={trend.monthly} margin={{ top: 8, right: 8, left: -18, bottom: 0 }}>
                                                        <CartesianGrid strokeDasharray="3 3" stroke="var(--border)" />
                                                        <XAxis dataKey="label" tick={{ fontSize: 10, fill: 'var(--text-muted)' }} />
                                                        <YAxis allowDecimals={false} tick={{ fontSize: 10, fill: 'var(--text-muted)' }} />
                                                        <Tooltip
                                                            contentStyle={{
                                                                background: 'var(--bg-elevated)', border: '1px solid var(--border)',
                                                                borderRadius: 6, fontSize: 11, color: 'var(--text-primary)'
                                                            }} />
                                                        <Bar dataKey="count" name="Crimes" fill="#4338ca" radius={[3, 3, 0, 0]} />
                                                    </BarChart>
                                                </ResponsiveContainer>
                                            </div>
                                        )}
                                    </Panel>
                                )}

                                {/* ── Crime type ───────────────────────────── */}
                                {trend && (
                                    <Panel title="By crime type" icon={BarChart3}>
                                        <BarList items={trend.by_type} />
                                    </Panel>
                                )}

                                {/* ── Hotspots ─────────────────────────────── */}
                                {hotspots && (
                                    <Panel title="Hotspot districts" icon={MapPin} span={2}>
                                        {hotspots.empty ? (
                                            <Empty text="No incidents with coordinates for this selection." />
                                        ) : (
                                            <>
                                                <SpMap points={hotspotPoints} height={300}
                                                    emptyLabel="No positioned incidents for this selection — nothing is plotted in their place." />
                                                <div style={{ marginTop: 12, maxHeight: 190, overflowY: 'auto' }} className="custom-scrollbar">
                                                    <table className="sp-table">
                                                        <thead>
                                                            <tr><th>District</th><th>Incidents</th><th>Open</th><th>Last incident</th></tr>
                                                        </thead>
                                                        <tbody>
                                                            {hotspots.districts.map((d) => (
                                                                <tr key={d.district}>
                                                                    <td>{d.district}</td>
                                                                    <td>{d.count}</td>
                                                                    <td>{d.open_count}</td>
                                                                    <td>{d.last_incident ? new Date(d.last_incident).toLocaleDateString() : '—'}</td>
                                                                </tr>
                                                            ))}
                                                        </tbody>
                                                    </table>
                                                    {hotspots.unlocated.length > 0 && (
                                                        <p style={{ fontSize: 10, color: 'var(--text-muted)', marginTop: 6 }}>
                                                            {hotspots.unlocated.length} further district(s) hold incidents without coordinates and are excluded from the map.
                                                        </p>
                                                    )}
                                                </div>
                                            </>
                                        )}
                                    </Panel>
                                )}

                                {/* ── Case pipeline ────────────────────────── */}
                                {cases && (
                                    <Panel title="Case pipeline" icon={FileText}>
                                        {cases.empty ? (
                                            <Empty text="No cases are on file yet." />
                                        ) : casePipeline.length === 0 ? (
                                            <Empty text="No cases match this period." />
                                        ) : (
                                            <div style={{ height: 230 }}>
                                                <ResponsiveContainer width="100%" height="100%">
                                                    <PieChart>
                                                        <Pie data={casePipeline} dataKey="value" nameKey="name"
                                                            innerRadius={45} outerRadius={80} paddingAngle={2}>
                                                            {casePipeline.map((entry, index) => (
                                                                <Cell key={entry.name} fill={entry.fill || CASE_COLORS[index % CASE_COLORS.length]} />
                                                            ))}
                                                        </Pie>
                                                        <Legend wrapperStyle={{ fontSize: 10 }} />
                                                        <Tooltip
                                                            contentStyle={{
                                                                background: 'var(--bg-elevated)', border: '1px solid var(--border)',
                                                                borderRadius: 6, fontSize: 11
                                                            }} />
                                                    </PieChart>
                                                </ResponsiveContainer>
                                            </div>
                                        )}
                                    </Panel>
                                )}

                                {/* ── Investigations ───────────────────────── */}
                                {cases && (
                                    <Panel title="Investigations still open" icon={FileText} span={2}>
                                        {cases.investigations?.length ? (
                                            <div style={{ maxHeight: 260, overflowY: 'auto' }} className="custom-scrollbar">
                                                <table className="sp-table">
                                                    <thead>
                                                        <tr><th>Case</th><th>Title</th><th>Status</th><th>Priority</th><th>District</th><th>Officer</th></tr>
                                                    </thead>
                                                    <tbody>
                                                        {cases.investigations.map((c) => (
                                                            <tr key={c.id}>
                                                                <td style={{ fontFamily: 'monospace', color: 'var(--accent)', fontWeight: 700 }}>{c.case_id}</td>
                                                                <td>{c.title}</td>
                                                                <td>{c.status}</td>
                                                                <td>{c.priority}</td>
                                                                <td>{c.district || '—'}</td>
                                                                <td>{c.assigned_officer || 'unassigned'}</td>
                                                            </tr>
                                                        ))}
                                                    </tbody>
                                                </table>
                                            </div>
                                        ) : (
                                            <Empty text="Every case is closed, or none exist yet." />
                                        )}
                                    </Panel>
                                )}

                                {/* ── Emergency ────────────────────────────── */}
                                {emergency && (
                                    <Panel title="Emergency response" icon={Siren} span={2}>
                                        {emergency.empty ? (
                                            <Empty text="No emergency alerts have been raised."
                                                hint="An empty ledger means nothing has needed an emergency response." />
                                        ) : (
                                            <>
                                                <div className="grid grid-cols-2 md:grid-cols-4 gap-3" style={{ marginBottom: 12 }}>
                                                    {['Active', 'Acknowledged', 'Responding', 'Resolved'].map((status) => {
                                                        const found = (emergency.by_status || []).find((s) => s.status === status);
                                                        return (
                                                            <div key={status} style={{ padding: '9px 11px', background: 'var(--bg-elevated)', border: '1px solid var(--border)', borderRadius: 7 }}>
                                                                <div style={{ fontSize: 9, fontWeight: 700, color: 'var(--text-muted)', textTransform: 'uppercase', letterSpacing: '0.08em' }}>{status}</div>
                                                                <div style={{ fontSize: 18, fontWeight: 700, color: 'var(--text-primary)', marginTop: 3 }}>{found?.count || 0}</div>
                                                            </div>
                                                        );
                                                    })}
                                                </div>
                                                <div style={{ fontSize: 11, color: 'var(--text-muted)', marginBottom: 8 }}>
                                                    Average response time:{' '}
                                                    <strong style={{ color: 'var(--text-primary)' }}>
                                                        {emergency.totals?.avg_response_seconds == null
                                                            ? 'no completed responses recorded'
                                                            : `${emergency.totals.avg_response_seconds} seconds`}
                                                    </strong>
                                                </div>
                                                <div style={{ maxHeight: 210, overflowY: 'auto' }} className="custom-scrollbar">
                                                    <table className="sp-table">
                                                        <thead>
                                                            <tr><th>Alert</th><th>Status</th><th>Officer</th><th>District</th><th>Response</th><th>Raised</th></tr>
                                                        </thead>
                                                        <tbody>
                                                            {emergency.recent.map((a) => (
                                                                <tr key={a.id}>
                                                                    <td style={{ fontFamily: 'monospace', color: 'var(--accent)', fontWeight: 700 }}>{a.alert_code}</td>
                                                                    <td>{a.status}</td>
                                                                    <td>{a.officer_name || '—'}</td>
                                                                    <td>{a.district || '—'}</td>
                                                                    <td>{a.response_time_seconds == null ? '—' : `${a.response_time_seconds}s`}</td>
                                                                    <td>{new Date(a.created_at).toLocaleString()}</td>
                                                                </tr>
                                                            ))}
                                                        </tbody>
                                                    </table>
                                                </div>
                                            </>
                                        )}
                                    </Panel>
                                )}

                                {/* ── Deployment ───────────────────────────── */}
                                {deployment && (
                                    <Panel title="Live officer deployment" icon={Radio}>
                                        <SpMap points={officerPoints} height={260}
                                            emptyLabel="No officer positions in the last 30 minutes, and no open SOS with a fix." />
                                        <div style={{ fontSize: 11, color: 'var(--text-muted)', marginTop: 8 }}>
                                            <strong style={{ color: 'var(--text-primary)' }}>{deployment.deployed?.length || 0}</strong> deployed ·{' '}
                                            <strong style={{ color: 'var(--text-primary)' }}>{deployment.live_officers || 0}</strong> reporting in the last 15 minutes
                                        </div>
                                    </Panel>
                                )}

                                {/* ── Operational status ───────────────────── */}
                                {operations && (
                                    <Panel title="Operational status" icon={Radio}>
                                        <BarList items={operations.missions_by_status.map((m) => ({ label: m.status, value: m.count }))} color="#2563eb" />
                                        <div style={{ fontSize: 11, color: 'var(--text-muted)', marginTop: 10 }}>
                                            Field messages in period: <strong style={{ color: 'var(--text-primary)' }}>{operations.field_messages?.messages || 0}</strong>
                                            {' · '}urgent: <strong style={{ color: 'var(--text-primary)' }}>{operations.field_messages?.urgent || 0}</strong>
                                        </div>
                                    </Panel>
                                )}

                                {/* ── Communication ────────────────────────── */}
                                {communication && (
                                    <Panel title="Secure communication" icon={Radio}>
                                        {communication.empty ? (
                                            <Empty text="No messages were carried in this period." />
                                        ) : (
                                            <>
                                                <div className="grid grid-cols-2 gap-3" style={{ marginBottom: 10 }}>
                                                    <Fact label="Channels" value={communication.totals?.channels ?? 0} />
                                                    <Fact label="Messages" value={communication.totals?.messages_in_range ?? 0} />
                                                    <Fact label="Critical" value={communication.totals?.critical_in_range ?? 0} />
                                                    <Fact label="Broadcasts" value={communication.totals?.broadcasts_in_range ?? 0} />
                                                </div>
                                                <BarList items={communication.busiest_channels.map((c) => ({ label: c.name, value: c.messages }))} color="#0891b2" />
                                            </>
                                        )}
                                    </Panel>
                                )}

                                {/* ── Evidence ─────────────────────────────── */}
                                {evidence && (
                                    <Panel title="Evidence vault" icon={ShieldCheck}>
                                        <div className="grid grid-cols-2 gap-3" style={{ marginBottom: 10 }}>
                                            <Fact label="On file" value={evidence.totals?.evidence_total ?? 0} />
                                            <Fact label="New" value={evidence.totals?.uploaded_in_range ?? 0} />
                                            <Fact label="Custody events" value={evidence.totals?.custody_events ?? 0} />
                                            <Fact label="Events in range" value={evidence.totals?.custody_in_range ?? 0} />
                                        </div>
                                        <BarList items={evidence.by_custody} color="#7c3aed" />
                                    </Panel>
                                )}

                                {/* ── Performance ──────────────────────────── */}
                                {performance && (
                                    <Panel title="Performance measures" icon={TrendingUp}>
                                        <Fact label="Cases opened" value={performance.cases?.opened ?? 0} />
                                        <Fact label="Cases closed" value={performance.cases?.closed ?? 0} />
                                        <Fact label="Closure rate" value={`${performance.cases?.closure_rate ?? 0}%`} />
                                        <Fact label="Avg days to close"
                                            value={performance.cases?.avg_days_to_close == null ? '—' : `${performance.cases.avg_days_to_close} d`} />
                                        <Fact label="Mission completion" value={`${performance.missions?.completion_rate ?? 0}%`} />
                                        <Fact label="Avg SOS response"
                                            value={performance.emergency?.avg_response_seconds == null ? '—' : `${performance.emergency.avg_response_seconds} s`} />
                                        <Fact label="Evidence uploaded" value={performance.evidence?.uploaded ?? 0} />
                                        <Fact label="Messages carried" value={performance.communication?.messages ?? 0} />
                                    </Panel>
                                )}

                                {/* ── Module census ────────────────────────── */}
                                {coverage && (
                                    <Panel title="Module integration census" icon={BarChart3} span={3}>
                                        <div style={{ maxHeight: 330, overflowY: 'auto' }} className="custom-scrollbar">
                                            <table className="sp-table">
                                                <thead>
                                                    <tr><th>#</th><th>Module</th><th>Sources</th><th>Records</th><th>Access</th></tr>
                                                </thead>
                                                <tbody>
                                                    {coverage.map((m) => (
                                                        <tr key={m.module}>
                                                            <td>{m.module}</td>
                                                            <td style={{ fontWeight: 600 }}>{m.name}</td>
                                                            <td style={{ color: 'var(--text-muted)' }}>{m.tables}</td>
                                                            <td>{m.permitted ? (m.count == null ? 'unavailable' : Number(m.count).toLocaleString()) : '—'}</td>
                                                            <td>
                                                                <span className={m.permitted ? 'badge-low' : 'badge-neutral'}
                                                                    style={{ fontSize: 9, fontWeight: 700, padding: '1px 6px', borderRadius: 4 }}>
                                                                    {m.permitted ? 'visible' : 'restricted'}
                                                                </span>
                                                            </td>
                                                        </tr>
                                                    ))}
                                                </tbody>
                                            </table>
                                        </div>
                                    </Panel>
                                )}
                            </div>

                            {/* ── Withheld sections ─────────────────────── */}
                            {withheld.length > 0 && (
                                <div className="sp-card" style={{ padding: 14, marginTop: 16 }}>
                                    <div className="flex items-center gap-2" style={{ marginBottom: 8 }}>
                                        <Lock size={13} style={{ color: 'var(--text-muted)' }} />
                                        <span style={{ fontSize: 11, fontWeight: 700, color: 'var(--text-muted)', letterSpacing: '0.08em' }}>
                                            SECTIONS WITHHELD FOR THE {String(data.role || '').toUpperCase()} ROLE
                                        </span>
                                    </div>
                                    <div className="flex flex-wrap gap-2">
                                        {withheld.map((s) => (
                                            <span key={s.section} className="badge-neutral"
                                                style={{ fontSize: 10, fontWeight: 700, padding: '3px 9px', borderRadius: 4 }}>
                                                {s.label} — requires {s.required_permission}
                                            </span>
                                        ))}
                                    </div>
                                    <p style={{ fontSize: 10, color: 'var(--text-muted)', marginTop: 8 }}>
                                        These panels are not rendered at all for this role; they are never returned as zeros that could be read as real figures.
                                    </p>
                                </div>
                            )}
                        </>
                    )}
                </main>
            </div>
        </div>
    );
}

function Fact({ label, value }) {
    return (
        <div style={{ padding: '8px 10px', background: 'var(--bg-elevated)', border: '1px solid var(--border)', borderRadius: 7 }}>
            <div style={{ fontSize: 9, fontWeight: 700, color: 'var(--text-muted)', textTransform: 'uppercase', letterSpacing: '0.08em' }}>
                {label}
            </div>
            <div style={{ fontSize: 15, fontWeight: 700, color: 'var(--text-primary)', marginTop: 3 }}>{value}</div>
        </div>
    );
}
