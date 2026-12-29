import React, { useCallback, useEffect, useMemo, useState } from 'react';
import Sidebar from '../components/dashboard/Sidebar';
import Navbar from '../components/dashboard/Navbar';
import rosterService from '../services/rosterService';
import personnelService from '../services/personnelService';
import { useAccess } from '../components/auth/RoleRoute';
import {
    CalendarDays, Plus, RefreshCw, Loader2, AlertTriangle, CheckCircle2,
    XCircle, ClipboardList, Search
} from 'lucide-react';

const STATUS_STYLES = {
    scheduled: { label: 'Scheduled', cls: 'badge-neutral' },
    active:    { label: 'On Duty Now', cls: 'badge-low' },
    upcoming:  { label: 'Upcoming', cls: 'badge-info' },
    completed: { label: 'Completed', cls: 'badge-accent' },
    cancelled: { label: 'Cancelled', cls: 'badge-inactive' }
};

const DUTY_TYPES = ['general', 'patrol', 'checkpoint', 'escort', 'desk', 'training', 'event_security'];

export default function DutyRosterPage() {
    const { can } = useAccess();
    const canManage = can('roster.manage');

    const [shifts, setShifts] = useState([]);
    const [officers, setOfficers] = useState([]);
    const [options, setOptions] = useState({ shift_statuses: [], duty_types: DUTY_TYPES });
    const [loading, setLoading] = useState(true);
    const [toast, setToast] = useState(null);
    const [filters, setFilters] = useState({ from: '', to: '', status: 'All' });
    const [showCreate, setShowCreate] = useState(false);

    // Real-time refresh when command changes the roster (the socket emits
    // ids only; the client refetches through the permission-checked API).
    const load = useCallback(async () => {
        setLoading(true);
        try {
            const [list, opts] = await Promise.all([
                rosterService.listShifts({
                    from: filters.from || undefined,
                    to: filters.to || undefined,
                    status: filters.status !== 'All' ? filters.status : undefined
                }),
                rosterService.options().catch(() => null)
            ]);
            setShifts(list.data || []);
            if (opts) setOptions(opts);
        } catch (err) {
            console.error(err);
            setToast({ type: 'error', text: 'Failed to load the duty roster.' });
        } finally {
            setLoading(false);
        }
    }, [filters]);

    useEffect(() => { load(); }, [load]);

    // Officer list feeds the scheduler; it is read-only reference data.
    useEffect(() => {
        if (!canManage) return;
        personnelService.listOfficers()
            .then(res => setOfficers(res.data || []))
            .catch(() => {});
    }, [canManage]);

    const cancelShift = async (shift) => {
        if (!window.confirm(`Cancel the ${shift.duty_type} shift for ${shift.officer_name} on ${shift.shift_date}?`)) return;
        try {
            await rosterService.cancelShift(shift.id);
            setToast({ type: 'success', text: 'Shift cancelled.' });
            load();
        } catch (err) {
            setToast({ type: 'error', text: err.response?.data?.error || 'Could not cancel the shift.' });
        }
    };

    const grouped = useMemo(() => {
        const byDate = {};
        shifts.forEach(s => {
            const key = s.shift_date;
            (byDate[key] = byDate[key] || []).push(s);
        });
        return Object.entries(byDate).sort((a, b) => b[0].localeCompare(a[0]));
    }, [shifts]);

    return (
        <div className="flex h-screen overflow-hidden" style={{ background: 'var(--bg-primary)' }}>
            <Sidebar />
            <div className="flex-1 flex flex-col min-w-0">
                <Navbar />
                <main className="flex-1 overflow-y-auto custom-scrollbar" style={{ padding: '24px' }}>
                    <div className="flex items-start justify-between mb-6">
                        <div>
                            <div className="flex items-center gap-2 mb-1">
                                <CalendarDays size={16} style={{ color: 'var(--accent)' }} />
                                <h1 className="font-display font-bold" style={{ fontSize: 18, color: 'var(--text-primary)', letterSpacing: '0.06em' }}>
                                    DUTY ROSTER
                                </h1>
                            </div>
                            <p style={{ fontSize: 12, color: 'var(--text-muted)' }}>
                                Shift scheduling with conflict detection — an officer is never booked for two overlapping shifts
                            </p>
                        </div>
                        <div className="flex items-center gap-2">
                            <button onClick={load} className="sp-btn-ghost" disabled={loading}>
                                {loading ? <Loader2 size={14} className="animate-spin" /> : <RefreshCw size={14} />} Refresh
                            </button>
                            {canManage && (
                                <button onClick={() => setShowCreate(true)} className="sp-btn-primary">
                                    <Plus size={14} /> Schedule Shift
                                </button>
                            )}
                        </div>
                    </div>

                    {toast && (
                        <div className={`alert-${toast.type === 'success' ? 'success' : 'error'} mb-4`}>
                            {toast.type === 'success' ? <CheckCircle2 size={15} /> : <AlertTriangle size={15} />}
                            <span>{toast.text}</span>
                        </div>
                    )}

                    <div className="sp-card" style={{ padding: 12, marginBottom: 16 }}>
                        <div className="flex flex-wrap items-center gap-3">
                            <div className="flex items-center gap-2">
                                <Search size={13} style={{ color: 'var(--text-muted)' }} />
                                <span style={{ fontSize: 11, color: 'var(--text-muted)' }}>From</span>
                                <input className="sp-input" type="date" style={{ width: 'auto' }} value={filters.from}
                                    onChange={e => setFilters(f => ({ ...f, from: e.target.value }))} />
                            </div>
                            <div className="flex items-center gap-2">
                                <span style={{ fontSize: 11, color: 'var(--text-muted)' }}>To</span>
                                <input className="sp-input" type="date" style={{ width: 'auto' }} value={filters.to}
                                    onChange={e => setFilters(f => ({ ...f, to: e.target.value }))} />
                            </div>
                            <div className="flex items-center gap-1" style={{ marginLeft: 'auto' }}>
                                {['All', 'scheduled', 'completed', 'cancelled'].map(s => (
                                    <button key={s} onClick={() => setFilters(f => ({ ...f, status: s }))}
                                        className={`sp-tab ${filters.status === s ? 'active' : ''}`} style={{ padding: '5px 11px', fontSize: 11 }}>
                                        {s === 'All' ? 'All' : (STATUS_STYLES[s]?.label || s)}
                                    </button>
                                ))}
                            </div>
                        </div>
                    </div>

                    {loading ? (
                        <div className="flex items-center justify-center py-16" style={{ color: 'var(--text-muted)' }}>
                            <Loader2 size={22} className="animate-spin" />
                        </div>
                    ) : shifts.length === 0 ? (
                        <div className="sp-empty">
                            <CalendarDays size={26} />
                            <p>No shifts match this roster view.</p>
                            {canManage && <p style={{ fontSize: 11 }}>Schedule the first shift to start building the roster.</p>}
                        </div>
                    ) : (
                        grouped.map(([date, dayShifts]) => (
                            <div key={date} style={{ marginBottom: 20 }}>
                                <h3 className="font-display font-bold mb-2" style={{ fontSize: 12, color: 'var(--text-secondary)', textTransform: 'uppercase', letterSpacing: '0.08em' }}>
                                    {new Date(`${date}T00:00:00`).toLocaleDateString(undefined, { weekday: 'long', day: 'numeric', month: 'long', year: 'numeric' })}
                                    <span style={{ marginLeft: 8, fontSize: 10, color: 'var(--text-muted)', letterSpacing: 0 }}>
                                        {dayShifts.length} shift{dayShifts.length === 1 ? '' : 's'}
                                    </span>
                                </h3>
                                <div className="sp-card">
                                    {dayShifts.map(s => {
                                        const st = STATUS_STYLES[s.effective_status] || STATUS_STYLES.scheduled;
                                        const start = String(s.start_time).slice(0, 5);
                                        const end = String(s.end_time).slice(0, 5);
                                        const overnight = String(s.end_time) <= String(s.start_time);
                                        return (
                                            <div key={s.id} style={{ padding: '12px 16px', borderBottom: '1px solid var(--border)', display: 'flex', justifyContent: 'space-between', alignItems: 'center', gap: 12 }}>
                                                <div style={{ minWidth: 0 }}>
                                                    <div className="flex items-center gap-2 flex-wrap">
                                                        <span style={{ fontFamily: 'monospace', fontSize: 12, fontWeight: 700, color: 'var(--accent)' }}>
                                                            {start}–{end}{overnight ? ' (+1d)' : ''}
                                                        </span>
                                                        <span className={st.cls} style={{ fontSize: 10, fontWeight: 700, padding: '1px 7px', borderRadius: 4 }}>{st.label}</span>
                                                        <span className="badge-neutral" style={{ fontSize: 10, fontWeight: 700, padding: '1px 7px', borderRadius: 4 }}>
                                                            {String(s.duty_type || 'general').replace('_', ' ')}
                                                        </span>
                                                    </div>
                                                    <div style={{ fontSize: 12, color: 'var(--text-primary)', marginTop: 3 }}>
                                                        {s.officer_name} <span style={{ color: 'var(--text-muted)' }}>· {s.rank || 'Officer'}{s.badge_number ? ` · ${s.badge_number}` : ''}{s.unit ? ` · ${s.unit}` : ''}</span>
                                                    </div>
                                                    {(s.duty_location || s.notes) && (
                                                        <div style={{ fontSize: 11, color: 'var(--text-muted)', marginTop: 2 }}>
                                                            {s.duty_location && <span>📍 {s.duty_location}</span>}
                                                            {s.notes && <span>{s.duty_location ? ' · ' : ''}{s.notes}</span>}
                                                        </div>
                                                    )}
                                                </div>
                                                {canManage && (s.effective_status === 'scheduled' || s.effective_status === 'upcoming') && (
                                                    <button onClick={() => cancelShift(s)} className="sp-btn-ghost"
                                                        style={{ padding: '4px 10px', fontSize: 11, color: 'var(--danger)' }}>
                                                        <XCircle size={12} /> Cancel
                                                    </button>
                                                )}
                                            </div>
                                        );
                                    })}
                                </div>
                            </div>
                        ))
                    )}
                </main>
            </div>

            {showCreate && (
                <ShiftModal
                    officers={officers}
                    options={options}
                    onClose={() => setShowCreate(false)}
                    onDone={(msg) => { setShowCreate(false); setToast({ type: 'success', text: msg }); load(); }}
                />
            )}
        </div>
    );
}

function ShiftModal({ officers, options, onClose, onDone }) {
    const [form, setForm] = useState({
        officer_id: '', shift_date: '', start_time: '08:00', end_time: '20:00',
        duty_location: '', duty_type: 'general', notes: ''
    });
    const [busy, setBusy] = useState(false);
    const [error, setError] = useState('');

    const submit = async (e) => {
        e.preventDefault();
        if (!form.officer_id) return setError('Select the officer this shift is for.');
        if (!form.shift_date) return setError('A shift date is required.');
        setBusy(true);
        setError('');
        try {
            await rosterService.createShift(form);
            onDone('Shift scheduled.');
        } catch (err) {
            // A scheduling conflict returns 409/400 with the exact overlap —
            // show it so the commander can pick another window.
            setError(err.response?.data?.error || 'Could not schedule the shift.');
        } finally {
            setBusy(false);
        }
    };

    return (
        <div className="sp-modal-overlay" onClick={onClose}>
            <div className="sp-modal" onClick={e => e.stopPropagation()}>
                <form onSubmit={submit}>
                    <div style={{ padding: '20px 24px 0' }}>
                        <h2 className="font-display font-bold" style={{ fontSize: 17, color: 'var(--text-primary)' }}>Schedule Shift</h2>
                        <p style={{ fontSize: 12, color: 'var(--text-muted)', marginTop: 2 }}>
                            Overlapping shifts for the same officer are refused automatically.
                        </p>
                    </div>
                    <div style={{ padding: '18px 24px' }}>
                        {error && <div className="alert-error mb-3"><AlertTriangle size={14} />{error}</div>}

                        <label className="sp-label">Officer *</label>
                        <select className="sp-input" value={form.officer_id} onChange={e => setForm(f => ({ ...f, officer_id: e.target.value }))}>
                            <option value="">Select an officer</option>
                            {officers.map(o => (
                                <option key={o.id} value={o.id}>{o.name} — {o.rank || o.role}{o.badge_number ? ` (${o.badge_number})` : ''}</option>
                            ))}
                        </select>

                        <div className="grid grid-cols-3 gap-3" style={{ marginTop: 14 }}>
                            <div>
                                <label className="sp-label">Date *</label>
                                <input className="sp-input" type="date" value={form.shift_date}
                                    onChange={e => setForm(f => ({ ...f, shift_date: e.target.value }))} />
                            </div>
                            <div>
                                <label className="sp-label">Start *</label>
                                <input className="sp-input" type="time" value={form.start_time}
                                    onChange={e => setForm(f => ({ ...f, start_time: e.target.value }))} />
                            </div>
                            <div>
                                <label className="sp-label">End *</label>
                                <input className="sp-input" type="time" value={form.end_time}
                                    onChange={e => setForm(f => ({ ...f, end_time: e.target.value }))} />
                            </div>
                        </div>
                        <p style={{ fontSize: 10, color: 'var(--text-muted)', marginTop: 6 }}>
                            An end time at or before the start time is treated as an overnight shift finishing the next day.
                        </p>

                        <div className="grid grid-cols-2 gap-3" style={{ marginTop: 14 }}>
                            <div>
                                <label className="sp-label">Duty Type</label>
                                <select className="sp-input" value={form.duty_type}
                                    onChange={e => setForm(f => ({ ...f, duty_type: e.target.value }))}>
                                    {(options.duty_types || DUTY_TYPES).map(t => <option key={t} value={t}>{t.replace('_', ' ')}</option>)}
                                </select>
                            </div>
                            <div>
                                <label className="sp-label">Location</label>
                                <input className="sp-input" value={form.duty_location}
                                    onChange={e => setForm(f => ({ ...f, duty_location: e.target.value }))}
                                    placeholder="e.g. Central Station" />
                            </div>
                        </div>

                        <label className="sp-label" style={{ marginTop: 14 }}>Notes</label>
                        <textarea className="sp-input" value={form.notes} onChange={e => setForm(f => ({ ...f, notes: e.target.value }))} />
                    </div>
                    <div className="flex justify-end gap-2" style={{ padding: '0 24px 20px' }}>
                        <button type="button" onClick={onClose} className="sp-btn-ghost">Cancel</button>
                        <button type="submit" className="sp-btn-primary" disabled={busy}>
                            {busy ? <Loader2 size={14} className="animate-spin" /> : <ClipboardList size={14} />} Schedule Shift
                        </button>
                    </div>
                </form>
            </div>
        </div>
    );
}
