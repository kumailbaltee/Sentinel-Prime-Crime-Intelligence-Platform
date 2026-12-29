import React, { useCallback, useEffect, useRef, useState } from 'react';
import Sidebar from '../components/dashboard/Sidebar';
import Navbar from '../components/dashboard/Navbar';
import emergencyService from '../services/emergencyService';
import SpMap from '../components/common/SpMap';
import { useSocket } from '../hooks/useSocket';
import { useAccess } from '../components/auth/RoleRoute';
import { useAuth } from '../context/AuthContext';
import {
    Siren, RefreshCw, Loader2, AlertTriangle, CheckCircle2, MapPin,
    Clock, Radio, ShieldCheck, XCircle, Activity, Bell, Crosshair
} from 'lucide-react';

/**
 * Module 11 — Emergency Response & Alert System
 *
 * The SOS button asks the browser for a position through the geolocation API
 * and sends exactly what it is given. If the officer refuses the prompt — or
 * the device has no fix — the alert is still raised, with no coordinates at
 * all: a fabricated position on an emergency would send a rescue to the wrong
 * street, so the system simply records that there is no fix.
 */

const STATUS_STYLES = {
    Active: 'badge-critical',
    Acknowledged: 'badge-high',
    Responding: 'badge-medium',
    Resolved: 'badge-low'
};

const STATUS_COLOR = {
    Active: '#dc2626',
    Acknowledged: '#b45309',
    Responding: '#2563eb',
    Resolved: '#16a34a'
};

const formatSeconds = (value) => {
    if (value == null) return '—';
    const seconds = Number(value);
    if (!Number.isFinite(seconds)) return '—';
    if (seconds < 60) return `${seconds}s`;
    const minutes = Math.floor(seconds / 60);
    const rest = seconds % 60;
    return `${minutes}m ${rest}s`;
};

export default function EmergencyResponsePage() {
    const { user } = useAuth();
    const { can } = useAccess();
    const canSOS = can('emergency.sos');
    const canManage = can('emergency.manage');

    const [alerts, setAlerts] = useState([]);
    const [stats, setStats] = useState({ counts: {}, totals: {}, recent: [] });
    const [options, setOptions] = useState({ statuses: [], notification_channels: [], dispatch_enabled: false });
    const [loading, setLoading] = useState(true);
    const [toast, setToast] = useState(null);
    const [filter, setFilter] = useState('All');
    const [selectedId, setSelectedId] = useState(null);
    const [detail, setDetail] = useState(null);
    const [raising, setRaising] = useState(false);
    const [geoState, setGeoState] = useState('idle'); // idle | locating | denied | fixed
    const watchRef = useRef(null);

    const showToast = (type, text) => {
        setToast({ type, text });
        window.setTimeout(() => setToast(null), 6000);
    };

    const load = useCallback(async () => {
        try {
            const [list, counters, ref] = await Promise.all([
                emergencyService.list(filter !== 'All' ? { status: filter } : {}),
                emergencyService.stats(),
                emergencyService.options().catch(() => null)
            ]);
            setAlerts(list.alerts || []);
            setStats(counters);
            if (ref) setOptions(ref);
        } catch (err) {
            console.error(err);
            showToast('error', err.response?.data?.error || 'Could not load the alert history.');
        } finally {
            setLoading(false);
        }
    }, [filter]);

    useEffect(() => { load(); }, [load]);

    const loadDetail = useCallback(async (id) => {
        if (!id) { setDetail(null); return; }
        try {
            const res = await emergencyService.get(id);
            setDetail(res);
        } catch (err) {
            setDetail(null);
            showToast('error', err.response?.data?.error || 'Could not open this alert.');
        }
    }, []);

    useEffect(() => { loadDetail(selectedId); }, [selectedId, loadDetail]);

    // ── Real time ────────────────────────────────────────────────────────────
    useSocket({
        emergency_alert: (payload) => {
            load();
            if (payload && payload.alert_code) {
                showToast('error', `Emergency ${payload.alert_code} raised${payload.officer_id ? ' by an officer' : ''}.`);
            }
        },
        emergency_status: (payload) => {
            load();
            if (payload && selectedId && Number(payload.alert_id) === Number(selectedId)) loadDetail(selectedId);
        },
        emergency_location: (payload) => {
            if (payload && selectedId && Number(payload.alert_id) === Number(selectedId)) loadDetail(selectedId);
        }
    });

    // ── Live GPS: browser geolocation only, never a guessed position ────────
    const stopWatch = useCallback(() => {
        if (watchRef.current != null && navigator.geolocation) {
            navigator.geolocation.clearWatch(watchRef.current);
        }
        watchRef.current = null;
    }, []);

    useEffect(() => () => stopWatch(), [stopWatch]);

    const raiseSOS = () => {
        if (raising) return;
        setRaising(true);

        const send = async (position) => {
            try {
                const payload = {
                    alert_type: 'sos',
                    priority: 'critical',
                    message: 'One-click SOS raised from the officer dashboard.'
                };
                if (position) {
                    payload.latitude = position.coords.latitude;
                    payload.longitude = position.coords.longitude;
                    payload.accuracy = position.coords.accuracy;
                    payload.location_source = 'browser_geolocation';
                }
                const res = await emergencyService.raise(payload);
                showToast('success', position
                    ? `Alert ${res.alert.alert_code} raised with a GPS fix.`
                    : `Alert ${res.alert.alert_code} raised — no GPS fix available.`);
                setSelectedId(res.alert.id);
                setGeoState(position ? 'fixed' : 'denied');
                load();

                // Keep streaming positions while the alert is open.
                if (position && navigator.geolocation) {
                    stopWatch();
                    watchRef.current = navigator.geolocation.watchPosition(
                        (fix) => {
                            emergencyService.pushLocation(res.alert.id, {
                                latitude: fix.coords.latitude,
                                longitude: fix.coords.longitude,
                                accuracy: fix.coords.accuracy,
                                location_source: 'browser_geolocation'
                            }).catch(() => {});
                        },
                        () => {},
                        { enableHighAccuracy: true, maximumAge: 5000, timeout: 20000 }
                    );
                }
            } catch (err) {
                const data = err.response?.data;
                if (err.response?.status === 409 && data?.alert) {
                    showToast('error', `You already have an open alert (${data.alert.alert_code}).`);
                    setSelectedId(data.alert.id);
                } else {
                    showToast('error', data?.error || 'Could not raise the emergency alert.');
                }
            } finally {
                setRaising(false);
            }
        };

        if (!navigator.geolocation) {
            // No geolocation API: raise the alert without a position.
            send(null);
            return;
        }

        setGeoState('locating');
        navigator.geolocation.getCurrentPosition(
            (position) => send(position),
            () => {
                setGeoState('denied');
                send(null);
            },
            { enableHighAccuracy: true, timeout: 10000, maximumAge: 0 }
        );
    };

    const act = async (action) => {
        if (!selectedId) return;
        try {
            if (action === 'acknowledge') await emergencyService.acknowledge(selectedId);
            if (action === 'respond') await emergencyService.respond(selectedId);
            if (action === 'resolve') {
                const note = window.prompt('Resolution note (optional):') || undefined;
                await emergencyService.resolve(selectedId, note ? { resolution_note: note } : {});
                stopWatch();
                setGeoState('idle');
            }
            showToast('success', `Alert updated — ${action}.`);
            await Promise.all([load(), loadDetail(selectedId)]);
        } catch (err) {
            showToast('error', err.response?.data?.error || 'Could not update the alert.');
        }
    };

    const selected = detail?.alert;
    const mapPoints = (detail?.locations || []).map((loc, index, all) => ({
        lat: loc.latitude,
        lng: loc.longitude,
        color: index === all.length - 1 ? STATUS_COLOR[selected?.status] || '#dc2626' : '#94a3b8',
        radius: index === all.length - 1 ? 11 : 6,
        title: selected?.alert_code || 'Alert',
        line1: index === all.length - 1 ? 'Latest position' : `Fix ${index + 1}`,
        line2: loc.accuracy_meters != null ? `Accuracy ±${Math.round(loc.accuracy_meters)} m` : undefined,
        line3: loc.recorded_at ? new Date(loc.recorded_at).toLocaleString() : undefined
    }));

    const counts = stats.counts || {};
    const totals = stats.totals || {};
    const openAlerts = alerts.filter((a) => a.status !== 'Resolved');
    // One open alert per officer: the button stands down until it is closed.
    const myOpenAlert = openAlerts.find((a) => Number(a.officer_id) === Number(user?.id));

    return (
        <div className="flex h-screen overflow-hidden" style={{ background: 'var(--bg-primary)' }}>
            <Sidebar />
            <div className="flex-1 flex flex-col min-w-0">
                <Navbar />
                <main className="flex-1 overflow-y-auto custom-scrollbar" style={{ padding: 24 }}>
                    <div className="flex items-start justify-between mb-4">
                        <div>
                            <div className="flex items-center gap-2 mb-1">
                                <Siren size={16} style={{ color: 'var(--danger)' }} />
                                <h1 className="font-display font-bold" style={{ fontSize: 18, color: 'var(--text-primary)', letterSpacing: '0.06em' }}>
                                    EMERGENCY RESPONSE & ALERT SYSTEM
                                </h1>
                            </div>
                            <p style={{ fontSize: 12, color: 'var(--text-muted)' }}>
                                One-click SOS with live GPS broadcast — Active → Acknowledged → Responding → Resolved, every step audited
                            </p>
                        </div>
                        <div className="flex items-center gap-2">
                            <span
                                className="flex items-center gap-1"
                                style={{
                                    fontSize: 10, fontWeight: 700, letterSpacing: '0.06em',
                                    padding: '4px 9px', borderRadius: 4,
                                    background: options.dispatch_enabled ? 'var(--success-soft)' : 'var(--bg-elevated)',
                                    border: '1px solid var(--border)', color: options.dispatch_enabled ? 'var(--success)' : 'var(--text-muted)'
                                }}
                            >
                                <Bell size={11} />
                                {options.dispatch_enabled
                                    ? `OUTBOUND ON (${(options.notification_channels || []).join(', ')})`
                                    : `IN-APP ONLY (${(options.notification_channels || ['dashboard']).join(', ')})`}
                            </span>
                            <button onClick={load} className="sp-btn-ghost" disabled={loading}>
                                {loading ? <Loader2 size={14} className="animate-spin" /> : <RefreshCw size={14} />} Refresh
                            </button>
                        </div>
                    </div>

                    {toast && (
                        <div className={`alert-${toast.type === 'error' ? 'error' : 'success'} mb-3`}>
                            {toast.type === 'error' ? <AlertTriangle size={15} /> : <CheckCircle2 size={15} />}
                            <span>{toast.text}</span>
                        </div>
                    )}

                    {/* ── Counters ─────────────────────────────────────────── */}
                    <div className="grid grid-cols-2 md:grid-cols-5 gap-3 mb-4">
                        {['Active', 'Acknowledged', 'Responding', 'Resolved'].map((status) => (
                            <button key={status} onClick={() => setFilter(filter === status ? 'All' : status)}
                                className="sp-card text-left" style={{ padding: 12, cursor: 'pointer', borderLeft: `3px solid ${STATUS_COLOR[status]}` }}>
                                <div style={{ fontSize: 10, color: 'var(--text-muted)', textTransform: 'uppercase', letterSpacing: '0.08em', fontWeight: 700 }}>
                                    {status}
                                </div>
                                <div style={{ fontSize: 22, fontWeight: 700, color: 'var(--text-primary)', marginTop: 4 }}>
                                    {counts[status] || 0}
                                </div>
                            </button>
                        ))}
                        <div className="sp-card" style={{ padding: 12 }}>
                            <div style={{ fontSize: 10, color: 'var(--text-muted)', textTransform: 'uppercase', letterSpacing: '0.08em', fontWeight: 700 }}>
                                Avg response
                            </div>
                            <div style={{ fontSize: 22, fontWeight: 700, color: 'var(--text-primary)', marginTop: 4 }}>
                                {formatSeconds(totals.avg_response_seconds)}
                            </div>
                        </div>
                    </div>

                    <div className="flex gap-4 flex-wrap lg:flex-nowrap">
                        {/* ── SOS + open alerts ─────────────────────────────── */}
                        <div style={{ width: 340, flexShrink: 0 }} className="flex flex-col gap-4">
                            <div className="sp-card" style={{ padding: 16 }}>
                                <div className="flex items-center gap-2 mb-2">
                                    <Radio size={14} style={{ color: 'var(--danger)' }} />
                                    <span style={{ fontSize: 12, fontWeight: 700, color: 'var(--text-primary)', letterSpacing: '0.06em' }}>
                                        ONE-CLICK SOS
                                    </span>
                                </div>
                                <button
                                    onClick={raiseSOS}
                                    disabled={!canSOS || raising || Boolean(myOpenAlert)}
                                    className="w-full"
                                    style={{
                                        padding: '18px 12px', borderRadius: 10, cursor: canSOS && !raising ? 'pointer' : 'not-allowed',
                                        background: raising ? 'var(--bg-elevated)' : 'linear-gradient(180deg, #dc2626, #b91c1c)',
                                        color: '#fff', border: '1px solid #991b1b',
                                        fontSize: 15, fontWeight: 800, letterSpacing: '0.14em',
                                        opacity: canSOS ? 1 : 0.5, display: 'flex', alignItems: 'center', justifyContent: 'center', gap: 8
                                    }}
                                >
                                    {raising ? <Loader2 size={18} className="animate-spin" /> : <Siren size={18} />}
                                    {raising ? 'SENDING…' : 'SEND SOS'}
                                </button>
                                <p style={{ fontSize: 11, color: 'var(--text-muted)', marginTop: 10 }}>
                                    {myOpenAlert
                                        ? <>Open alert <strong style={{ color: 'var(--danger)' }}>{myOpenAlert.alert_code}</strong> is still active — close it before raising another.</>
                                        : geoState === 'locating' && 'Requesting your position from the browser…'}
                                    {!myOpenAlert && geoState === 'fixed' && <><Crosshair size={11} style={{ verticalAlign: -2 }} /> GPS fix streaming while the alert is open.</>}
                                    {!myOpenAlert && geoState === 'denied' && 'No position was shared — the alert is raised without a fix rather than a guessed one.'}
                                    {!myOpenAlert && geoState === 'idle' && 'Your browser will ask for permission to share your position. Refusing still raises the alert.'}
                                </p>
                                {!canSOS && (
                                    <p style={{ fontSize: 11, color: 'var(--text-muted)', marginTop: 6 }}>
                                        Your role does not hold <code>emergency.sos</code>.
                                    </p>
                                )}
                            </div>

                            <div className="sp-card" style={{ padding: 0, overflow: 'hidden' }}>
                                <div style={{ padding: '11px 14px', borderBottom: '1px solid var(--border)', fontSize: 11, fontWeight: 700, color: 'var(--text-muted)', letterSpacing: '0.08em' }}>
                                    ALERTS IN VIEW ({alerts.length})
                                </div>
                                <div style={{ maxHeight: 360, overflowY: 'auto' }} className="custom-scrollbar">
                                    {loading ? (
                                        <div className="flex items-center justify-center py-8" style={{ color: 'var(--text-muted)' }}>
                                            <Loader2 size={18} className="animate-spin" />
                                        </div>
                                    ) : alerts.length === 0 ? (
                                        <div className="sp-empty" style={{ margin: 12 }}>
                                            <ShieldCheck size={24} />
                                            <p>No alerts match this filter.</p>
                                            <p style={{ fontSize: 11 }}>An empty history means nothing has needed an emergency response.</p>
                                        </div>
                                    ) : alerts.map((a) => (
                                        <button key={a.id} onClick={() => setSelectedId(a.id)}
                                            className="w-full text-left"
                                            style={{
                                                padding: '10px 14px', borderBottom: '1px solid var(--border)', cursor: 'pointer',
                                                border: 'none', borderLeft: Number(a.id) === Number(selectedId) ? '3px solid var(--accent)' : '3px solid transparent',
                                                background: Number(a.id) === Number(selectedId) ? 'var(--accent-soft)' : 'transparent'
                                            }}>
                                            <div className="flex items-center justify-between gap-2">
                                                <span style={{ fontFamily: 'monospace', fontSize: 11, fontWeight: 700, color: 'var(--accent)' }}>
                                                    {a.alert_code}
                                                </span>
                                                <span className={STATUS_STYLES[a.status] || 'badge-neutral'} style={{ fontSize: 9, fontWeight: 700, padding: '1px 6px', borderRadius: 4 }}>
                                                    {a.status}
                                                </span>
                                            </div>
                                            <div style={{ fontSize: 11, color: 'var(--text-muted)', marginTop: 3 }}>
                                                {a.officer_name || 'Unassigned'} · {a.district || 'district not recorded'}
                                            </div>
                                            <div style={{ fontSize: 11, color: 'var(--text-muted)', marginTop: 2, display: 'flex', gap: 8 }}>
                                                <span><Clock size={10} style={{ verticalAlign: -1 }} /> {new Date(a.created_at).toLocaleString()}</span>
                                                {a.latitude != null && <span><MapPin size={10} style={{ verticalAlign: -1 }} /> GPS</span>}
                                            </div>
                                        </button>
                                    ))}
                                </div>
                            </div>
                        </div>

                        {/* ── Detail ────────────────────────────────────────── */}
                        <div className="sp-card flex-1 min-w-0" style={{ padding: 16 }}>
                            {!selected ? (
                                <div className="sp-empty" style={{ minHeight: 320 }}>
                                    <Activity size={26} />
                                    <p>Select an alert to see its position, lifecycle and notification ledger.</p>
                                </div>
                            ) : (
                                <>
                                    <div className="flex items-start justify-between gap-3 flex-wrap">
                                        <div>
                                            <div className="flex items-center gap-2">
                                                <span style={{ fontFamily: 'monospace', fontSize: 15, fontWeight: 700, color: 'var(--accent)' }}>
                                                    {selected.alert_code}
                                                </span>
                                                <span className={STATUS_STYLES[selected.status]} style={{ fontSize: 10, fontWeight: 700, padding: '2px 8px', borderRadius: 4 }}>
                                                    {selected.status}
                                                </span>
                                                <span className="badge-critical" style={{ fontSize: 10, fontWeight: 700, padding: '2px 8px', borderRadius: 4 }}>
                                                    {selected.alert_type.toUpperCase()}
                                                </span>
                                            </div>
                                            <div style={{ fontSize: 12, color: 'var(--text-muted)', marginTop: 4 }}>
                                                {selected.officer_name || 'Unknown officer'} · raised {new Date(selected.created_at).toLocaleString()}
                                                {selected.district ? ` · ${selected.district}` : ''}
                                            </div>
                                            {selected.message && (
                                                <div style={{ fontSize: 13, color: 'var(--text-primary)', marginTop: 6 }}>{selected.message}</div>
                                            )}
                                        </div>
                                        <div className="flex items-center gap-2">
                                            {canManage && selected.status === 'Active' && (
                                                <button className="sp-btn-secondary" onClick={() => act('acknowledge')}>
                                                    <CheckCircle2 size={13} /> Acknowledge
                                                </button>
                                            )}
                                            {canManage && selected.status === 'Acknowledged' && (
                                                <button className="sp-btn-primary" onClick={() => act('respond')}>
                                                    <Radio size={13} /> Start Responding
                                                </button>
                                            )}
                                            {selected.status !== 'Resolved' && (canManage || Number(selected.officer_id) === Number(user?.id)) && (
                                                <button className="sp-btn-danger" onClick={() => act('resolve')}>
                                                    <XCircle size={13} /> {canManage ? 'Resolve' : 'Stand Down'}
                                                </button>
                                            )}
                                        </div>
                                    </div>

                                    <div className="grid grid-cols-2 md:grid-cols-4 gap-3" style={{ marginTop: 14 }}>
                                        <Fact label="Acknowledged" value={selected.acknowledged_at ? new Date(selected.acknowledged_at).toLocaleTimeString() : '—'} sub={selected.acknowledged_by_name} />
                                        <Fact label="Responding" value={selected.responding_at ? new Date(selected.responding_at).toLocaleTimeString() : '—'} sub={selected.responding_by_name} />
                                        <Fact label="Response time" value={formatSeconds(selected.response_time_seconds)} sub="SOS → unit moving" />
                                        <Fact label="Resolved" value={selected.resolved_at ? new Date(selected.resolved_at).toLocaleTimeString() : '—'} sub={selected.resolved_by_name} />
                                    </div>

                                    <div style={{ marginTop: 14 }}>
                                        <div className="flex items-center gap-2" style={{ marginBottom: 8 }}>
                                            <MapPin size={13} style={{ color: 'var(--accent)' }} />
                                            <span style={{ fontSize: 11, fontWeight: 700, color: 'var(--text-muted)', letterSpacing: '0.08em' }}>
                                                LIVE POSITION ({mapPoints.length} FIX{mapPoints.length === 1 ? '' : 'ES'})
                                            </span>
                                            {selected.latitude == null && (
                                                <span className="badge-neutral" style={{ fontSize: 9, fontWeight: 700, padding: '1px 6px', borderRadius: 4 }}>
                                                    NO GPS FIX
                                                </span>
                                            )}
                                        </div>
                                        <SpMap
                                            points={mapPoints}
                                            height={280}
                                            emptyLabel={selected.latitude == null
                                                ? 'This alert has no position — the browser did not share a fix. Nothing is plotted in its place.'
                                                : 'No position fixes recorded for this alert yet.'}
                                        />
                                    </div>

                                    {(detail?.notifications || []).length > 0 && (
                                        <div style={{ marginTop: 16 }}>
                                            <div className="flex items-center gap-2" style={{ marginBottom: 8 }}>
                                                <Bell size={13} style={{ color: 'var(--accent)' }} />
                                                <span style={{ fontSize: 11, fontWeight: 700, color: 'var(--text-muted)', letterSpacing: '0.08em' }}>
                                                    NOTIFICATION LEDGER
                                                </span>
                                            </div>
                                            <div style={{ border: '1px solid var(--border)', borderRadius: 8, overflow: 'hidden' }}>
                                                {detail.notifications.map((n) => (
                                                    <div key={n.id} className="flex items-center gap-3" style={{ padding: '8px 12px', borderBottom: '1px solid var(--border)', fontSize: 11 }}>
                                                        <span style={{ fontWeight: 700, color: 'var(--text-primary)', width: 74, textTransform: 'uppercase' }}>{n.channel}</span>
                                                        <span style={{ color: 'var(--text-muted)', width: 130 }}>{n.recipient_name || n.recipient_address || '—'}</span>
                                                        <span className={n.status === 'sent' ? 'badge-low' : n.status === 'failed' ? 'badge-critical' : 'badge-neutral'}
                                                            style={{ fontSize: 9, fontWeight: 700, padding: '1px 6px', borderRadius: 4 }}>
                                                            {n.status}
                                                        </span>
                                                        <span style={{ color: 'var(--text-muted)', flex: 1, minWidth: 0, overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}>
                                                            {n.detail || ''}
                                                        </span>
                                                    </div>
                                                ))}
                                            </div>
                                            <p style={{ fontSize: 10, color: 'var(--text-muted)', marginTop: 6 }}>
                                                Email and SMS are recorded as suppressed until EMERGENCY_DISPATCH_ENABLED is switched on — no message leaves the platform during development.
                                            </p>
                                        </div>
                                    )}

                                    {(detail?.locations || []).length > 0 && (
                                        <div style={{ marginTop: 16 }}>
                                            <span style={{ fontSize: 11, fontWeight: 700, color: 'var(--text-muted)', letterSpacing: '0.08em' }}>
                                                POSITION HISTORY
                                            </span>
                                            <div style={{ marginTop: 8, maxHeight: 150, overflowY: 'auto' }} className="custom-scrollbar">
                                                {[...detail.locations].reverse().map((loc) => (
                                                    <div key={loc.id} className="flex items-center gap-3" style={{ fontSize: 11, color: 'var(--text-muted)', padding: '5px 0', borderBottom: '1px solid var(--border)' }}>
                                                        <span style={{ fontFamily: 'monospace', color: 'var(--text-primary)' }}>
                                                            {Number(loc.latitude).toFixed(5)}, {Number(loc.longitude).toFixed(5)}
                                                        </span>
                                                        <span>{loc.accuracy_meters != null ? `±${Math.round(loc.accuracy_meters)} m` : 'accuracy unknown'}</span>
                                                        <span style={{ marginLeft: 'auto' }}>{new Date(loc.recorded_at).toLocaleString()}</span>
                                                    </div>
                                                ))}
                                            </div>
                                        </div>
                                    )}
                                </>
                            )}
                        </div>
                    </div>

                    {/* ── History ───────────────────────────────────────────── */}
                    <div className="sp-card" style={{ marginTop: 16, padding: 0, overflow: 'hidden' }}>
                        <div className="flex items-center justify-between gap-3" style={{ padding: '12px 16px', borderBottom: '1px solid var(--border)' }}>
                            <span style={{ fontSize: 12, fontWeight: 700, color: 'var(--text-primary)', letterSpacing: '0.06em' }}>
                                ALERT HISTORY
                            </span>
                            <div className="flex items-center gap-1">
                                {['All', 'Active', 'Acknowledged', 'Responding', 'Resolved'].map((s) => (
                                    <button key={s} onClick={() => setFilter(s)}
                                        className={`sp-tab ${filter === s ? 'active' : ''}`}
                                        style={{ padding: '5px 11px', fontSize: 11 }}>
                                        {s}
                                    </button>
                                ))}
                            </div>
                        </div>
                        <div style={{ overflowX: 'auto' }}>
                            <table className="sp-table">
                                <thead>
                                    <tr>
                                        <th>Alert</th><th>Type</th><th>Officer</th><th>Status</th>
                                        <th>District</th><th>Raised</th><th>Acknowledged</th><th>Response</th><th>GPS</th>
                                    </tr>
                                </thead>
                                <tbody>
                                    {loading ? (
                                        <tr><td colSpan={9} style={{ textAlign: 'center', padding: 24, color: 'var(--text-muted)' }}>
                                            <Loader2 size={18} className="animate-spin" />
                                        </td></tr>
                                    ) : alerts.length === 0 ? (
                                        <tr><td colSpan={9} style={{ textAlign: 'center', padding: 24, color: 'var(--text-muted)' }}>
                                            No alerts recorded for this filter.
                                        </td></tr>
                                    ) : alerts.map((a) => (
                                        <tr key={a.id} style={{ cursor: 'pointer' }} onClick={() => setSelectedId(a.id)}>
                                            <td style={{ fontFamily: 'monospace', fontWeight: 700, color: 'var(--accent)' }}>{a.alert_code}</td>
                                            <td>{a.alert_type}</td>
                                            <td>{a.officer_name || '—'}</td>
                                            <td>
                                                <span className={STATUS_STYLES[a.status] || 'badge-neutral'} style={{ fontSize: 10, fontWeight: 700, padding: '1px 7px', borderRadius: 4 }}>
                                                    {a.status}
                                                </span>
                                            </td>
                                            <td>{a.district || '—'}</td>
                                            <td>{new Date(a.created_at).toLocaleString()}</td>
                                            <td>{a.acknowledged_at ? new Date(a.acknowledged_at).toLocaleString() : '—'}</td>
                                            <td>{formatSeconds(a.response_time_seconds)}</td>
                                            <td>{a.latitude != null ? 'fix' : 'none'}</td>
                                        </tr>
                                    ))}
                                </tbody>
                            </table>
                        </div>
                    </div>
                </main>
            </div>
        </div>
    );
}

function Fact({ label, value, sub }) {
    return (
        <div style={{ padding: '9px 11px', background: 'var(--bg-elevated)', border: '1px solid var(--border)', borderRadius: 7 }}>
            <div style={{ fontSize: 9, fontWeight: 700, color: 'var(--text-muted)', textTransform: 'uppercase', letterSpacing: '0.08em' }}>
                {label}
            </div>
            <div style={{ fontSize: 14, fontWeight: 700, color: 'var(--text-primary)', marginTop: 3 }}>{value}</div>
            {sub && <div style={{ fontSize: 10, color: 'var(--text-muted)', marginTop: 2 }}>{sub}</div>}
        </div>
    );
}
