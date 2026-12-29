import React, { useCallback, useEffect, useMemo, useState } from 'react';
import Sidebar from '../components/dashboard/Sidebar';
import Navbar from '../components/dashboard/Navbar';
import personnelService from '../services/personnelService';
import { useAuth } from '../context/AuthContext';
import { useAccess } from '../components/auth/RoleRoute';
import {
    BarChart, Bar, XAxis, YAxis, CartesianGrid, Tooltip, ResponsiveContainer,
    PieChart, Pie, Cell, Legend
} from 'recharts';
import {
    Users, RefreshCw, Loader2, Search, UserCog, ClipboardList, BarChart3,
    CheckCircle2, AlertTriangle, XCircle, Award, Briefcase, MapPin
} from 'lucide-react';

const STATUS_STYLES = {
    active:     { label: 'Active',     cls: 'badge-low' },
    on_leave:   { label: 'On Leave',   cls: 'badge-medium' },
    suspended:  { label: 'Suspended',  cls: 'badge-high' },
    retired:    { label: 'Retired',    cls: 'badge-inactive' }
};

const RECORD_ICONS = {
    joining: Briefcase, rank_change: Award, assignment: MapPin,
    training: ClipboardList, award: Award, discipline: AlertTriangle,
    transfer: MapPin, note: ClipboardList
};

const PIE_COLORS = ['#3b82f6', '#16a34a', '#b45309', '#dc2626', '#7c3aed'];

export default function PersonnelPage() {
    const { user } = useAuth();
    const { can } = useAccess();
    const [tab, setTab] = useState('officers');
    const [officers, setOfficers] = useState([]);
    const [options, setOptions] = useState({ units: [], ranks: [], service_statuses: [], service_record_types: [] });
    const [loading, setLoading] = useState(true);
    const [toast, setToast] = useState(null);
    const [filters, setFilters] = useState({ q: '', service_status: 'All', unit: 'All', rank: 'All' });
    const [activeId, setActiveId] = useState(null);
    const [detail, setDetail] = useState(null);

    const canManage = can('personnel.update');
    const canMetrics = can('metrics.read');

    const load = useCallback(async () => {
        setLoading(true);
        try {
            const [list, opts] = await Promise.all([
                personnelService.listOfficers({
                    q: filters.q || undefined,
                    service_status: filters.service_status !== 'All' ? filters.service_status : undefined,
                    unit: filters.unit !== 'All' ? filters.unit : undefined,
                    rank: filters.rank !== 'All' ? filters.rank : undefined
                }),
                personnelService.options().catch(() => null)
            ]);
            setOfficers(list.data || []);
            if (opts) setOptions(opts);
        } catch (err) {
            console.error(err);
            setToast({ type: 'error', text: 'Failed to load officer profiles.' });
        } finally {
            setLoading(false);
        }
    }, [filters]);

    useEffect(() => { load(); }, [load]);

    const openProfile = async (id) => {
        setActiveId(id);
        setDetail(null);
        try {
            setDetail(await personnelService.getOfficer(id));
        } catch (err) {
            setToast({ type: 'error', text: err.response?.data?.error || 'Could not load the profile.' });
        }
    };

    return (
        <div className="flex h-screen overflow-hidden" style={{ background: 'var(--bg-primary)' }}>
            <Sidebar />
            <div className="flex-1 flex flex-col min-w-0">
                <Navbar />
                <main className="flex-1 overflow-y-auto custom-scrollbar" style={{ padding: '24px' }}>
                    <div className="flex items-start justify-between mb-6">
                        <div>
                            <div className="flex items-center gap-2 mb-1">
                                <Users size={16} style={{ color: 'var(--accent)' }} />
                                <h1 className="font-display font-bold" style={{ fontSize: 18, color: 'var(--text-primary)', letterSpacing: '0.06em' }}>
                                    PERSONNEL & RESOURCES
                                </h1>
                            </div>
                            <p style={{ fontSize: 12, color: 'var(--text-muted)' }}>
                                Officer profiles, service records and the resource management evaluation dashboard
                            </p>
                        </div>
                        <button onClick={load} className="sp-btn-ghost" disabled={loading}>
                            {loading ? <Loader2 size={14} className="animate-spin" /> : <RefreshCw size={14} />} Refresh
                        </button>
                    </div>

                    {toast && (
                        <div className={`alert-${toast.type === 'success' ? 'success' : 'error'} mb-4`}>
                            {toast.type === 'success' ? <CheckCircle2 size={15} /> : <AlertTriangle size={15} />}
                            <span>{toast.text}</span>
                        </div>
                    )}

                    <div className="flex items-center gap-1 mb-5">
                        <button onClick={() => setTab('officers')} className={`sp-tab ${tab === 'officers' ? 'active' : ''}`}
                            style={{ padding: '8px 16px', fontSize: 12 }}>
                            <Users size={13} style={{ marginRight: 6 }} /> Officer Profiles
                        </button>
                        {canMetrics && (
                            <button onClick={() => setTab('metrics')} className={`sp-tab ${tab === 'metrics' ? 'active' : ''}`}
                                style={{ padding: '8px 16px', fontSize: 12 }}>
                                <BarChart3 size={13} style={{ marginRight: 6 }} /> Performance Dashboard
                            </button>
                        )}
                    </div>

                    {tab === 'officers' ? (
                        <OfficersTab
                            officers={officers}
                            options={options}
                            loading={loading}
                            filters={filters}
                            setFilters={setFilters}
                            onOpen={openProfile}
                        />
                    ) : (
                        <MetricsTab options={options} />
                    )}
                </main>
            </div>

            {activeId && (
                <ProfileDrawer
                    detail={detail}
                    options={options}
                    canManage={canManage}
                    isSelf={activeId === user?.id}
                    onClose={() => { setActiveId(null); setDetail(null); }}
                    onSaved={(msg) => { setToast({ type: 'success', text: msg }); openProfile(activeId); load(); }}
                />
            )}
        </div>
    );
}

/* ── Tab 1: officer profiles ──────────────────────────────────────────────── */

function OfficersTab({ officers, options, loading, filters, setFilters, onOpen }) {
    return (
        <div className="sp-card">
            <div className="flex flex-wrap items-center gap-3" style={{ padding: '12px 16px', borderBottom: '1px solid var(--border)' }}>
                <div style={{ position: 'relative', flex: 1, minWidth: 200 }}>
                    <Search size={14} style={{ position: 'absolute', left: 10, top: 10, color: 'var(--text-muted)' }} />
                    <input className="sp-input" style={{ paddingLeft: 32 }} placeholder="Search name, badge or unit..."
                        value={filters.q} onChange={e => setFilters(f => ({ ...f, q: e.target.value }))} />
                </div>
                <select className="sp-input" style={{ width: 'auto' }} value={filters.service_status}
                    onChange={e => setFilters(f => ({ ...f, service_status: e.target.value }))}>
                    <option value="All">All statuses</option>
                    {(options.service_statuses || []).map(s => <option key={s} value={s}>{STATUS_STYLES[s]?.label || s}</option>)}
                </select>
                <select className="sp-input" style={{ width: 'auto' }} value={filters.unit}
                    onChange={e => setFilters(f => ({ ...f, unit: e.target.value }))}>
                    <option value="All">All units</option>
                    {(options.units || []).map(u => <option key={u}>{u}</option>)}
                </select>
                <select className="sp-input" style={{ width: 'auto' }} value={filters.rank}
                    onChange={e => setFilters(f => ({ ...f, rank: e.target.value }))}>
                    <option value="All">All ranks</option>
                    {(options.ranks || []).map(r => <option key={r}>{r}</option>)}
                </select>
            </div>

            {loading ? (
                <div className="flex items-center justify-center py-16" style={{ color: 'var(--text-muted)' }}>
                    <Loader2 size={22} className="animate-spin" />
                </div>
            ) : officers.length === 0 ? (
                <div className="sp-empty m-4">
                    <Users size={26} />
                    <p>No officer profiles match these filters.</p>
                </div>
            ) : (
                <div style={{ padding: 12 }}>
                    {officers.map(o => {
                        const st = STATUS_STYLES[o.service_status] || STATUS_STYLES.active;
                        return (
                            <div key={o.id} className="sp-card" style={{ padding: 14, marginBottom: 10, cursor: 'pointer' }}
                                onClick={() => onOpen(o.id)}>
                                <div className="flex items-center justify-between gap-3">
                                    <div style={{ minWidth: 0 }}>
                                        <div className="flex items-center gap-2 flex-wrap">
                                            <span style={{ fontSize: 14, fontWeight: 600, color: 'var(--text-primary)' }}>{o.name}</span>
                                            <span className={st.cls} style={{ fontSize: 10, fontWeight: 700, padding: '1px 7px', borderRadius: 4 }}>{st.label}</span>
                                            {!o.is_active && (
                                                <span className="badge-inactive" style={{ fontSize: 10, fontWeight: 700, padding: '1px 7px', borderRadius: 4 }}>
                                                    Account Disabled
                                                </span>
                                            )}
                                        </div>
                                        <div style={{ fontSize: 11, color: 'var(--text-muted)', marginTop: 3, display: 'flex', gap: 12, flexWrap: 'wrap' }}>
                                            <span>{o.rank || 'Rank n/a'} · {o.role}</span>
                                            {o.badge_number && <span>🛡 {o.badge_number}</span>}
                                            {o.unit && <span>📍 {o.unit}</span>}
                                            {o.station && <span>🏢 {o.station}</span>}
                                        </div>
                                    </div>
                                    <div className="flex items-center gap-4" style={{ fontSize: 11, color: 'var(--text-muted)', textAlign: 'right' }}>
                                        <div><div style={{ fontWeight: 700, color: 'var(--text-primary)' }}>{o.active_deployments}</div>deployed</div>
                                        <div><div style={{ fontWeight: 700, color: 'var(--text-primary)' }}>{o.upcoming_shifts}</div>shifts</div>
                                        <div><div style={{ fontWeight: 700, color: 'var(--text-primary)' }}>{o.held_resources}</div>resources</div>
                                        <div><div style={{ fontWeight: 700, color: 'var(--text-primary)' }}>{o.service_record_count}</div>records</div>
                                    </div>
                                </div>
                            </div>
                        );
                    })}
                </div>
            )}
        </div>
    );
}

/* ── Profile drawer ───────────────────────────────────────────────────────── */

function ProfileDrawer({ detail, options, canManage, isSelf, onClose, onSaved }) {
    const [edit, setEdit] = useState(false);
    const [form, setForm] = useState({});
    const [record, setRecord] = useState(null);
    const [busy, setBusy] = useState(false);
    const [error, setError] = useState('');

    const p = detail?.profile;

    useEffect(() => {
        if (p) {
            setForm({
                name: p.name || '', phone: p.phone || '', rank: p.rank || '',
                station: p.station || '', unit: p.unit || '', badge_number: p.badge_number || '',
                joining_date: p.joining_date || '', service_status: p.service_status || 'active'
            });
        }
    }, [p]);

    if (!detail) {
        return (
            <div className="sp-modal-overlay" onClick={onClose}>
                <div className="sp-modal sp-modal-lg" onClick={e => e.stopPropagation()}>
                    <div className="flex items-center justify-center py-16" style={{ color: 'var(--text-muted)' }}>
                        <Loader2 size={22} className="animate-spin" />
                    </div>
                </div>
            </div>
        );
    }

    const save = async (e) => {
        e.preventDefault();
        setBusy(true);
        setError('');
        try {
            await personnelService.updateOfficer(p.id, form);
            onSaved('Officer profile updated.');
            setEdit(false);
        } catch (err) {
            setError(err.response?.data?.error || 'Could not update the profile.');
        } finally {
            setBusy(false);
        }
    };

    const addRecord = async (e) => {
        e.preventDefault();
        setBusy(true);
        setError('');
        try {
            await personnelService.addServiceRecord(p.id, record);
            onSaved('Service record added.');
            setRecord(null);
        } catch (err) {
            setError(err.response?.data?.error || 'Could not add the service record.');
        } finally {
            setBusy(false);
        }
    };

    const st = STATUS_STYLES[p.service_status] || STATUS_STYLES.active;

    return (
        <div className="sp-modal-overlay" onClick={onClose}>
            <div className="sp-modal sp-modal-lg" onClick={e => e.stopPropagation()}>
                <div className="flex items-start justify-between" style={{ padding: '20px 24px 0' }}>
                    <div>
                        <div className="flex items-center gap-2">
                            <UserCog size={16} style={{ color: 'var(--accent)' }} />
                            <h2 className="font-display font-bold" style={{ fontSize: 18, color: 'var(--text-primary)' }}>{p.name}</h2>
                            <span className={st.cls} style={{ fontSize: 10, fontWeight: 700, padding: '1px 7px', borderRadius: 4 }}>{st.label}</span>
                        </div>
                        <p style={{ fontSize: 12, color: 'var(--text-muted)', marginTop: 2 }}>
                            {p.rank || 'Rank n/a'} · {p.role}{p.badge_number ? ` · ${p.badge_number}` : ''}{p.unit ? ` · ${p.unit}` : ''}
                        </p>
                    </div>
                    <button onClick={onClose} style={{ background: 'none', border: 'none', cursor: 'pointer', color: 'var(--text-muted)' }}>
                        <XCircle size={20} />
                    </button>
                </div>

                <div style={{ padding: '16px 24px 24px' }}>
                    {error && <div className="alert-error mb-3"><AlertTriangle size={14} />{error}</div>}

                    {/* Identity facts — the account itself, never a duplicate record. */}
                    <div className="grid grid-cols-2 gap-3 mb-4">
                        <Fact label="Email" value={p.email} />
                        <Fact label="Phone" value={p.phone || '—'} />
                        <Fact label="Station" value={p.station || '—'} />
                        <Fact label="Joining Date" value={p.joining_date || '—'} />
                        <Fact label="Last Login" value={p.last_login ? new Date(p.last_login).toLocaleString() : 'Never'} />
                        <Fact label="Account Active" value={p.is_active ? 'Yes' : 'No'} />
                    </div>

                    {canManage && !edit && (
                        <button onClick={() => setEdit(true)} className="sp-btn-secondary mb-4">
                            <UserCog size={14} /> Edit Profile
                        </button>
                    )}

                    {canManage && edit && (
                        <form onSubmit={save} className="sp-card" style={{ padding: 16, marginBottom: 18 }}>
                            <h3 className="font-display font-bold mb-3" style={{ fontSize: 12, color: 'var(--text-secondary)', textTransform: 'uppercase', letterSpacing: '0.08em' }}>
                                Edit Profile
                            </h3>
                            <div className="grid grid-cols-2 gap-3">
                                <div>
                                    <label className="sp-label">Full Name</label>
                                    <input className="sp-input" value={form.name} onChange={e => setForm(f => ({ ...f, name: e.target.value }))} />
                                </div>
                                <div>
                                    <label className="sp-label">Phone</label>
                                    <input className="sp-input" value={form.phone} onChange={e => setForm(f => ({ ...f, phone: e.target.value }))} />
                                </div>
                                <div>
                                    <label className="sp-label">Rank</label>
                                    <input className="sp-input" list="rank-list" value={form.rank} onChange={e => setForm(f => ({ ...f, rank: e.target.value }))} />
                                    <datalist id="rank-list">{(options.ranks || []).map(r => <option key={r} value={r} />)}</datalist>
                                </div>
                                <div>
                                    <label className="sp-label">Unit</label>
                                    <input className="sp-input" list="unit-list" value={form.unit} onChange={e => setForm(f => ({ ...f, unit: e.target.value }))} />
                                    <datalist id="unit-list">{(options.units || []).map(u => <option key={u} value={u} />)}</datalist>
                                </div>
                                <div>
                                    <label className="sp-label">Badge Number</label>
                                    <input className="sp-input" value={form.badge_number} onChange={e => setForm(f => ({ ...f, badge_number: e.target.value }))} />
                                </div>
                                <div>
                                    <label className="sp-label">Joining Date</label>
                                    <input className="sp-input" type="date" value={form.joining_date} onChange={e => setForm(f => ({ ...f, joining_date: e.target.value }))} />
                                </div>
                                <div>
                                    <label className="sp-label">Station</label>
                                    <input className="sp-input" value={form.station} onChange={e => setForm(f => ({ ...f, station: e.target.value }))} />
                                </div>
                                <div>
                                    <label className="sp-label">Service Status</label>
                                    <select className="sp-input" value={form.service_status} onChange={e => setForm(f => ({ ...f, service_status: e.target.value }))}>
                                        {(options.service_statuses || ['active', 'on_leave', 'suspended', 'retired']).map(s => (
                                            <option key={s} value={s}>{STATUS_STYLES[s]?.label || s}</option>
                                        ))}
                                    </select>
                                </div>
                            </div>
                            <div className="flex gap-2 mt-4">
                                <button type="submit" className="sp-btn-primary" disabled={busy}>
                                    {busy ? <Loader2 size={14} className="animate-spin" /> : <CheckCircle2 size={14} />} Save Changes
                                </button>
                                <button type="button" onClick={() => setEdit(false)} className="sp-btn-ghost">Cancel</button>
                            </div>
                        </form>
                    )}

                    {/* Service record ledger */}
                    <div className="flex items-center justify-between mb-2">
                        <h3 className="font-display font-bold" style={{ fontSize: 12, color: 'var(--text-secondary)', textTransform: 'uppercase', letterSpacing: '0.08em' }}>
                            Service Records
                        </h3>
                        {canManage && !record && (
                            <button onClick={() => setRecord({ record_type: 'note', title: '', description: '', effective_date: '' })} className="sp-btn-ghost" style={{ fontSize: 11 }}>
                                <ClipboardList size={12} /> Add Record
                            </button>
                        )}
                    </div>
                    {record && (
                        <form onSubmit={addRecord} className="sp-card" style={{ padding: 14, marginBottom: 10 }}>
                            <div className="grid grid-cols-2 gap-3">
                                <div>
                                    <label className="sp-label">Type</label>
                                    <select className="sp-input" value={record.record_type} onChange={e => setRecord(r => ({ ...r, record_type: e.target.value }))}>
                                        {(options.service_record_types || []).map(t => <option key={t} value={t}>{t.replace('_', ' ')}</option>)}
                                    </select>
                                </div>
                                <div>
                                    <label className="sp-label">Effective Date</label>
                                    <input className="sp-input" type="date" value={record.effective_date} onChange={e => setRecord(r => ({ ...r, effective_date: e.target.value }))} />
                                </div>
                            </div>
                            <label className="sp-label" style={{ marginTop: 10 }}>Title *</label>
                            <input className="sp-input" value={record.title} onChange={e => setRecord(r => ({ ...r, title: e.target.value }))} placeholder="e.g. Promoted to Inspector" />
                            <label className="sp-label" style={{ marginTop: 10 }}>Description</label>
                            <textarea className="sp-input" value={record.description} onChange={e => setRecord(r => ({ ...r, description: e.target.value }))} />
                            <div className="flex gap-2 mt-3">
                                <button type="submit" className="sp-btn-primary" disabled={busy || !record.title.trim()} style={{ padding: '6px 14px', fontSize: 12 }}>
                                    {busy ? <Loader2 size={13} className="animate-spin" /> : <ClipboardList size={13} />} Save Record
                                </button>
                                <button type="button" onClick={() => setRecord(null)} className="sp-btn-ghost" style={{ padding: '6px 14px', fontSize: 12 }}>Cancel</button>
                            </div>
                        </form>
                    )}
                    {(detail.service_records || []).length === 0 ? (
                        <div className="sp-empty" style={{ padding: 16 }}>No service records on file yet.</div>
                    ) : (
                        detail.service_records.map(sr => {
                            const Icon = RECORD_ICONS[sr.record_type] || ClipboardList;
                            return (
                                <div key={sr.id} className="sp-card" style={{ padding: '10px 14px', marginBottom: 8, display: 'flex', gap: 12 }}>
                                    <Icon size={15} style={{ color: 'var(--accent)', flexShrink: 0, marginTop: 2 }} />
                                    <div style={{ minWidth: 0 }}>
                                        <div style={{ fontSize: 13, fontWeight: 600, color: 'var(--text-primary)' }}>{sr.title}</div>
                                        <div style={{ fontSize: 11, color: 'var(--text-muted)', marginTop: 2 }}>
                                            {sr.record_type.replace('_', ' ')}
                                            {sr.effective_date ? ` · effective ${sr.effective_date}` : ''}
                                            {sr.recorded_by_name ? ` · recorded by ${sr.recorded_by_name}` : ''}
                                            {sr.new_rank ? ` · ${sr.previous_rank || '—'} → ${sr.new_rank}` : ''}
                                        </div>
                                        {sr.description && <div style={{ fontSize: 12, color: 'var(--text-secondary)', marginTop: 3 }}>{sr.description}</div>}
                                    </div>
                                </div>
                            );
                        })
                    )}

                    {/* Active deployments */}
                    <h3 className="font-display font-bold" style={{ fontSize: 12, color: 'var(--text-secondary)', textTransform: 'uppercase', letterSpacing: '0.08em', margin: '18px 0 10px' }}>
                        Deployment History
                    </h3>
                    {(detail.deployments || []).length === 0 ? (
                        <div className="sp-empty" style={{ padding: 14 }}>No deployments recorded.</div>
                    ) : (
                        detail.deployments.slice(0, 8).map(d => (
                            <div key={d.id} className="sp-card" style={{ padding: '8px 14px', marginBottom: 6, display: 'flex', justifyContent: 'space-between', fontSize: 12 }}>
                                <span style={{ color: 'var(--text-primary)' }}>{d.mission_code} — {d.mission_title}</span>
                                <span className={d.status === 'deployed' ? 'badge-low' : 'badge-neutral'} style={{ fontSize: 10, fontWeight: 700, padding: '1px 7px', borderRadius: 4 }}>{d.status}</span>
                            </div>
                        ))
                    )}

                    {/* Allocations held */}
                    <h3 className="font-display font-bold" style={{ fontSize: 12, color: 'var(--text-secondary)', textTransform: 'uppercase', letterSpacing: '0.08em', margin: '18px 0 10px' }}>
                        Resources Held
                    </h3>
                    {(detail.allocations || []).length === 0 ? (
                        <div className="sp-empty" style={{ padding: 14 }}>No equipment or vehicles currently held.</div>
                    ) : (
                        detail.allocations.map(a => (
                            <div key={a.id} className="sp-card" style={{ padding: '8px 14px', marginBottom: 6, display: 'flex', justifyContent: 'space-between', fontSize: 12 }}>
                                <span style={{ color: 'var(--text-primary)' }}>{a.resource_code} — {a.resource_name}</span>
                                <span className={a.status === 'active' ? 'badge-medium' : 'badge-neutral'} style={{ fontSize: 10, fontWeight: 700, padding: '1px 7px', borderRadius: 4 }}>{a.status}</span>
                            </div>
                        ))
                    )}
                </div>
            </div>
        </div>
    );
}

function Fact({ label, value }) {
    return (
        <div style={{ background: 'var(--bg-elevated)', border: '1px solid var(--border)', borderRadius: 8, padding: '8px 12px' }}>
            <div style={{ fontSize: 10, color: 'var(--text-muted)', textTransform: 'uppercase', letterSpacing: '0.08em' }}>{label}</div>
            <div style={{ fontSize: 13, color: 'var(--text-primary)', fontWeight: 600, marginTop: 2 }}>{value}</div>
        </div>
    );
}

/* ── Tab 2: the metrics dashboard ─────────────────────────────────────────── */

/**
 * Every figure on this dashboard is computed by the API from stored records
 * (deployments, reports, rosters, allocations) — nothing is invented here.
 */
function MetricsTab({ options }) {
    const [metrics, setMetrics] = useState(null);
    const [loading, setLoading] = useState(true);
    const [error, setError] = useState('');
    const [range, setRange] = useState({ from: '', to: '', unit: 'All' });

    const load = useCallback(async () => {
        setLoading(true);
        setError('');
        try {
            setMetrics(await personnelService.metrics({
                from: range.from || undefined,
                to: range.to || undefined,
                unit: range.unit !== 'All' ? range.unit : undefined
            }));
        } catch (err) {
            setError(err.response?.data?.error || 'Failed to compute the performance metrics.');
        } finally {
            setLoading(false);
        }
    }, [range]);

    useEffect(() => { load(); }, [load]);

    const missionPie = useMemo(() => {
        if (!metrics) return [];
        return Object.entries(metrics.missions.by_status || {}).map(([name, value]) => ({ name, value }));
    }, [metrics]);

    const officerBars = useMemo(() => {
        if (!metrics) return [];
        return (metrics.per_officer || []).slice(0, 12).map(o => ({
            name: o.name.split(' ').slice(-1)[0],
            missions: o.completed_missions,
            reports: o.reports_submitted,
            shifts: o.shifts_completed
        }));
    }, [metrics]);

    return (
        <div>
            <div className="sp-card" style={{ padding: 14, marginBottom: 16 }}>
                <div className="flex flex-wrap items-center gap-3">
                    <label className="sp-label" style={{ margin: 0 }}>From</label>
                    <input className="sp-input" type="date" style={{ width: 'auto' }} value={range.from}
                        onChange={e => setRange(r => ({ ...r, from: e.target.value }))} />
                    <label className="sp-label" style={{ margin: 0 }}>To</label>
                    <input className="sp-input" type="date" style={{ width: 'auto' }} value={range.to}
                        onChange={e => setRange(r => ({ ...r, to: e.target.value }))} />
                    <label className="sp-label" style={{ margin: 0 }}>Unit</label>
                    <select className="sp-input" style={{ width: 'auto' }} value={range.unit}
                        onChange={e => setRange(r => ({ ...r, unit: e.target.value }))}>
                        <option value="All">All units</option>
                        {(options.units || []).map(u => <option key={u}>{u}</option>)}
                    </select>
                    <button onClick={load} className="sp-btn-ghost" style={{ marginLeft: 'auto' }} disabled={loading}>
                        {loading ? <Loader2 size={14} className="animate-spin" /> : <RefreshCw size={14} />} Recompute
                    </button>
                </div>
            </div>

            {loading ? (
                <div className="flex items-center justify-center py-16" style={{ color: 'var(--text-muted)' }}>
                    <Loader2 size={24} className="animate-spin" />
                </div>
            ) : error ? (
                <div className="alert-error"><AlertTriangle size={15} />{error}</div>
            ) : !metrics ? (
                <div className="sp-empty"><BarChart3 size={26} /><p>No metrics available.</p></div>
            ) : (
                <>
                    <div className="grid grid-cols-2 lg:grid-cols-4 gap-4 mb-5">
                        <MetricCard label="Personnel" value={metrics.personnel.total} sub={Object.entries(metrics.personnel.by_status).map(([k, v]) => `${v} ${STATUS_STYLES[k]?.label || k}`).join(' · ') || 'none on record'} icon={<Users size={16} />} color="var(--accent)" />
                        <MetricCard label="Missions Completed" value={metrics.missions.completed} sub={metrics.missions.completion_rate != null ? `${metrics.missions.completion_rate}% completion rate` : 'no finished missions in range'} icon={<Briefcase size={16} />} color="var(--success)" />
                        <MetricCard label="Duty Attendance" value={metrics.shifts.attendance_rate != null ? `${metrics.shifts.attendance_rate}%` : '—'} sub={`${metrics.shifts.completed}/${metrics.shifts.total + metrics.shifts.cancelled} tracked shifts completed`} icon={<ClipboardList size={16} />} color="var(--info)" />
                        <MetricCard label="Resource Utilisation" value={metrics.resources.utilization_rate != null ? `${metrics.resources.utilization_rate}%` : '—'} sub={`${metrics.resources.allocated} of ${metrics.resources.total} items allocated`} icon={<MapPin size={16} />} color="var(--warning)" />
                    </div>

                    <div className="grid grid-cols-1 lg:grid-cols-2 gap-4 mb-5">
                        <div className="sp-card" style={{ padding: 18 }}>
                            <h3 className="font-display font-bold mb-1" style={{ fontSize: 12, color: 'var(--text-secondary)', textTransform: 'uppercase', letterSpacing: '0.08em' }}>
                                Missions by Status
                            </h3>
                            <p style={{ fontSize: 11, color: 'var(--text-muted)', marginBottom: 14 }}>Counted from stored mission records in the selected range.</p>
                            {missionPie.length === 0 ? (
                                <div className="sp-empty" style={{ padding: 30 }}><Briefcase size={22} /><p>No missions were planned in this range.</p></div>
                            ) : (
                                <ResponsiveContainer width="100%" height={220}>
                                    <PieChart>
                                        <Pie data={missionPie} dataKey="value" nameKey="name" outerRadius={80} label>
                                            {missionPie.map((entry, i) => <Cell key={entry.name} fill={PIE_COLORS[i % PIE_COLORS.length]} />)}
                                        </Pie>
                                        <Legend wrapperStyle={{ fontSize: 11 }} />
                                        <Tooltip contentStyle={{ background: 'var(--bg-elevated)', border: '1px solid var(--border)', borderRadius: 8, fontSize: 12 }} />
                                    </PieChart>
                                </ResponsiveContainer>
                            )}
                        </div>

                        <div className="sp-card" style={{ padding: 18 }}>
                            <h3 className="font-display font-bold mb-1" style={{ fontSize: 12, color: 'var(--text-secondary)', textTransform: 'uppercase', letterSpacing: '0.08em' }}>
                                Report Review Pipeline
                            </h3>
                            <p style={{ fontSize: 11, color: 'var(--text-muted)', marginBottom: 14 }}>Mission reports and their commander review state.</p>
                            <div className="grid grid-cols-2 gap-3">
                                <Fact label="Reports Submitted" value={metrics.reports.total || 0} />
                                <Fact label="Awaiting Review" value={metrics.reports.pending_review || 0} />
                                <Fact label="Approved (Final)" value={metrics.reports.approved || 0} />
                                <Fact label="Correction Requested" value={metrics.reports.correction_requested || 0} />
                                <Fact label="Total Arrests" value={metrics.reports.total_arrests || 0} />
                                <Fact label="Total Incidents" value={metrics.reports.total_incidents || 0} />
                            </div>
                        </div>
                    </div>

                    <div className="sp-card" style={{ padding: 18, marginBottom: 5 }}>
                        <h3 className="font-display font-bold mb-1" style={{ fontSize: 12, color: 'var(--text-secondary)', textTransform: 'uppercase', letterSpacing: '0.08em' }}>
                            Per-Officer Activity
                        </h3>
                        <p style={{ fontSize: 11, color: 'var(--text-muted)', marginBottom: 14 }}>
                            Completed missions, submitted reports and completed shifts — factual counts, no invented scores.
                        </p>
                        {officerBars.length === 0 ? (
                            <div className="sp-empty" style={{ padding: 30 }}><Users size={22} /><p>No officer activity was recorded in this range.</p></div>
                        ) : (
                            <ResponsiveContainer width="100%" height={300}>
                                <BarChart data={officerBars} margin={{ top: 5, right: 20, left: 0, bottom: 5 }}>
                                    <CartesianGrid strokeDasharray="3 3" stroke="var(--border)" />
                                    <XAxis dataKey="name" tick={{ fill: 'var(--text-muted)', fontSize: 11 }} axisLine={{ stroke: 'var(--border)' }} tickLine={false} />
                                    <YAxis tick={{ fill: 'var(--text-muted)', fontSize: 11 }} axisLine={{ stroke: 'var(--border)' }} tickLine={false} allowDecimals={false} />
                                    <Tooltip contentStyle={{ background: 'var(--bg-elevated)', border: '1px solid var(--border)', borderRadius: 8, fontSize: 12 }} />
                                    <Legend wrapperStyle={{ fontSize: 11 }} />
                                    <Bar dataKey="missions" name="Completed Missions" fill="#3b82f6" radius={[4, 4, 0, 0]} />
                                    <Bar dataKey="reports" name="Reports Submitted" fill="#16a34a" radius={[4, 4, 0, 0]} />
                                    <Bar dataKey="shifts" name="Shifts Completed" fill="#b45309" radius={[4, 4, 0, 0]} />
                                </BarChart>
                            </ResponsiveContainer>
                        )}
                    </div>
                </>
            )}
        </div>
    );
}

function MetricCard({ label, value, sub, icon, color }) {
    return (
        <div className="stat-card">
            <div style={{ color, marginBottom: 2 }}>{icon}</div>
            <div style={{ fontSize: 22, fontWeight: 800, color: 'var(--text-primary)', lineHeight: 1.1 }}>{value}</div>
            <div style={{ fontSize: 11, color: 'var(--text-muted)', letterSpacing: '0.04em', marginTop: 2 }}>{label}</div>
            {sub && <div style={{ fontSize: 10, color: 'var(--text-muted)', marginTop: 4 }}>{sub}</div>}
        </div>
    );
}
