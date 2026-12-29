import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import Sidebar from '../components/dashboard/Sidebar';
import Navbar from '../components/dashboard/Navbar';
import operationsService from '../services/operationsService';
import FieldRadio from '../components/operations/FieldRadio';
import LocationTransmitter from '../components/operations/LocationTransmitter';
import { OSM_TILE_URL, OSM_TILE_OPTIONS } from '../config/mapTiles';
import { CITIES, DISTRICT_NAMES, PAKISTAN_CENTER, findCity } from '../config/pakistanLocations';
import useSocket from '../hooks/useSocket';
import { useAccess } from '../components/auth/RoleRoute';
import { useAuth } from '../context/AuthContext';
import L from 'leaflet';
import 'leaflet/dist/leaflet.css';
import {
    Radar, Plus, RefreshCw, Loader2, MapPin, Users, ClipboardList,
    CheckCircle2, AlertTriangle, Radio, FileText, UserPlus, Send, Navigation, XCircle,
    Wifi, WifiOff
} from 'lucide-react';

const STATUS_STYLES = {
    planned:   { label: 'Planned',   cls: 'badge-neutral' },
    active:    { label: 'Active',    cls: 'badge-low' },
    completed: { label: 'Completed', cls: 'badge-accent' },
    cancelled: { label: 'Cancelled', cls: 'badge-inactive' }
};

const PRIORITY_STYLES = {
    low:    { label: 'Low',    cls: 'badge-low' },
    medium: { label: 'Medium', cls: 'badge-medium' },
    high:   { label: 'High',   cls: 'badge-high' },
    critical:{ label: 'Critical', cls: 'badge-critical' }
};

/** Report review states — the commander workflow of Module 8. */
const REVIEW_STYLES = {
    pending:             { label: 'Awaiting Review',       cls: 'badge-medium' },
    approved:            { label: 'Approved · Final',      cls: 'badge-low' },
    correction_requested:{ label: 'Corrections Requested', cls: 'badge-high' }
};

const OUTCOME_LABELS = {
    successful: 'Successful', partial: 'Partial',
    unsuccessful: 'Unsuccessful', inconclusive: 'Inconclusive'
};

/** A position older than this is drawn dimmed and labelled stale. */
const STALE_AFTER_MS = 5 * 60 * 1000;

export default function FieldOperationsPage() {
    const { user } = useAuth();
    const { can } = useAccess();
    const [missions, setMissions] = useState([]);
    const [stats, setStats] = useState(null);
    const [options, setOptions] = useState({ officers: [], districts: [], mission_types: [], mission_statuses: [] });
    const [locations, setLocations] = useState([]);
    const [loading, setLoading] = useState(true);
    const [activeId, setActiveId] = useState(null);
    const [detail, setDetail] = useState(null);
    const [showCreate, setShowCreate] = useState(false);
    const [showReport, setShowReport] = useState(false);
    const [editingReport, setEditingReport] = useState(null);
    const [showDeploy, setShowDeploy] = useState(false);
    const [toast, setToast] = useState(null);
    const [filter, setFilter] = useState('All');
    // Whether the real-time channel is currently connected — shown in the
    // header so nobody believes they are watching live traffic while offline.
    const [live, setLive] = useState(false);

    // The permissions the API enforces for this role. Planning and deploying
    // an operation is a command decision; an Officer reports from the field.
    const canPlan = can('operations.plan');
    const canDeploy = can('operations.deploy');
    const canSeeStats = can('operations.stats');
    const canReview = can('operations.review');

    const load = useCallback(async () => {
        try {
            const [m, s, o, l] = await Promise.all([
                operationsService.listMissions(),
                // The performance summary is a command statistic — an Officer
                // does not hold that permission.
                canSeeStats ? operationsService.stats().catch(() => null) : Promise.resolve(null),
                operationsService.options().catch(() => null),
                operationsService.liveLocations().catch(() => ({ data: [] }))
            ]);
            setMissions(m.data || []);
            if (s) setStats(s);
            if (o) setOptions(o);
            setLocations(l.data || []);
        } catch (err) {
            console.error(err);
            setToast({ type: 'error', text: 'Failed to load field operations.' });
        } finally {
            setLoading(false);
        }
    }, [canSeeStats]);

    useEffect(() => { load(); }, [load]);

    // ── Real-time channel ───────────────────────────────────────────────────
    const socket = useSocket({
        officer_location: (point) => {
            setLocations(prev => {
                const next = prev.filter(l => l.officer_id !== point.officer_id);
                return [...next, point];
            });
        },
        ops_event: (evt) => {
            if (!evt) return;
            // A mission the officer is looking at may be deleted by command —
            // drop the drawer rather than leaving a dead panel open.
            if (evt.type === 'MISSION_DELETED') {
                if (evt.mission_id === activeId) { setActiveId(null); setDetail(null); }
                load();
                return;
            }
            if (['MISSION_UPDATED', 'MISSION_PLANNED', 'OFFICER_DEPLOYED', 'OFFICER_RECALLED'].includes(evt.type)) {
                load();
                if (activeId) openMission(activeId);
            }
        }
    });

    // Watch the selected mission's room so its GPS positions and radio
    // traffic arrive live; leave the room when the drawer closes. The server
    // checks mission membership before it admits the socket and answers
    // through the ack callback; on reconnect the room is joined again.
    useEffect(() => {
        if (!socket) { setLive(false); return undefined; }
        setLive(socket.connected);
        const onConnect = () => setLive(true);
        const onDisconnect = () => setLive(false);
        socket.on('connect', onConnect);
        socket.on('disconnect', onDisconnect);
        return () => {
            socket.off('connect', onConnect);
            socket.off('disconnect', onDisconnect);
        };
    }, [socket]);

    useEffect(() => {
        if (!socket || !activeId) return undefined;
        const join = () => socket.emit('join:mission', activeId, (ack) => {
            if (ack && ack.ok === false) {
                setToast({ type: 'error', text: ack.error || 'You are not part of this mission — the live channel stays closed.' });
            }
        });
        join();
        // A dropped connection clears every room on the server — re-join when
        // the socket comes back so the feed resumes without a page reload.
        socket.on('connect', join);
        return () => {
            socket.off('connect', join);
            socket.emit('leave:mission', activeId);
        };
    }, [socket, activeId]);

    const openMission = async (id) => {
        setActiveId(id);
        setDetail(null);
        try {
            setDetail(await operationsService.getMission(id));
        } catch (err) {
            setToast({ type: 'error', text: 'Could not load mission details.' });
        }
    };

    const setStatus = async (mission, status) => {
        try {
            await operationsService.updateMission(mission.id, { status });
            setToast({ type: 'success', text: `Mission marked ${status}.` });
            load();
            if (activeId === mission.id) openMission(mission.id);
        } catch (err) {
            setToast({ type: 'error', text: err.response?.data?.error || 'Status update failed.' });
        }
    };

    // Recall a deployed officer back from the field.
    const handleRecall = async (deployment) => {
        if (!window.confirm(`Recall ${deployment.officer_name} from this mission?`)) return;
        try {
            await operationsService.recallOfficer(detail.mission.id, deployment.officer_id);
            setToast({ type: 'success', text: `${deployment.officer_name} recalled.` });
            load();
            openMission(detail.mission.id);
        } catch (err) {
            setToast({ type: 'error', text: err.response?.data?.error || 'Recall failed.' });
        }
    };

    // A commander reviews a submitted report: approve it — which finalises it
    // — or send it back with corrections.
    const handleReview = async (report, decision) => {
        let note;
        if (decision === 'correction_requested') {
            note = window.prompt('What should the reporting officer correct?');
            if (!note || !note.trim()) return;
        } else if (!window.confirm('Approve this report? Once approved it is final and cannot be modified.')) {
            return;
        }
        try {
            await operationsService.reviewReport(report.id, { decision, note: note || undefined });
            setToast({
                type: 'success',
                text: decision === 'approved' ? 'Report approved — it is now final.' : 'Corrections requested from the reporting officer.'
            });
            load();
            openMission(report.mission_id);
        } catch (err) {
            setToast({ type: 'error', text: err.response?.data?.error || 'Review failed.' });
        }
    };

    const visible = useMemo(
        () => (filter === 'All' ? missions : missions.filter(m => m.status === filter)),
        [missions, filter]
    );

    const statCards = useMemo(() => {
        if (!stats) return [];
        return [
            { label: 'Total Missions', value: stats.total_missions, icon: <Radar size={16} />, color: 'var(--accent)' },
            { label: 'Active Missions', value: stats.active_missions, icon: <Radio size={16} />, color: 'var(--success)' },
            { label: 'Officers Deployed', value: stats.active_officers_deployed, icon: <Users size={16} />, color: 'var(--info)' },
            { label: 'Reporting Live', value: stats.officers_reporting_live, icon: <Navigation size={16} />, color: 'var(--warning)' }
        ];
    }, [stats]);

    return (
        <div className="flex h-screen overflow-hidden" style={{ background: 'var(--bg-primary)' }}>
            <Sidebar />
            <div className="flex-1 flex flex-col min-w-0">
                <Navbar />
                <main className="flex-1 overflow-y-auto custom-scrollbar" style={{ padding: '24px' }}>

                    <div className="flex items-start justify-between mb-6">
                        <div>
                            <div className="flex items-center gap-2 mb-1">
                                <Radar size={16} style={{ color: 'var(--accent)' }} />
                                <h1 className="font-display font-bold" style={{ fontSize: 18, color: 'var(--text-primary)', letterSpacing: '0.06em' }}>
                                    FIELD OPERATIONS COMMAND CENTER
                                </h1>
                            </div>
                            <p style={{ fontSize: 12, color: 'var(--text-muted)' }}>
                                Mission planning, live deployment tracking and post-mission reporting
                            </p>
                        </div>
                        <div className="flex items-center gap-2">
                            {/* Live channel state — green while the socket is
                                connected, red while it is down; the feed
                                resumes on its own after a reconnect. */}
                            <span
                                className="flex items-center gap-1.5 px-2.5 py-1 rounded"
                                style={{
                                    background: live ? 'var(--success-soft)' : 'var(--danger-soft)',
                                    border: `1px solid ${live ? 'var(--success-border)' : 'var(--danger-border)'}`,
                                    fontSize: 10, fontWeight: 700, letterSpacing: '0.06em',
                                    color: live ? 'var(--success)' : 'var(--danger)'
                                }}
                                title={live ? 'Real-time feed connected' : 'Real-time feed interrupted — reconnecting…'}
                            >
                                {live ? <Wifi size={12} /> : <WifiOff size={12} className="animate-pulse" />}
                                {live ? 'LIVE FEED' : 'RECONNECTING'}
                            </span>
                            <button onClick={load} className="sp-btn-ghost" disabled={loading}>
                                {loading ? <Loader2 size={14} className="animate-spin" /> : <RefreshCw size={14} />} Refresh
                            </button>
                            {canPlan && (
                                <button onClick={() => setShowCreate(true)} className="sp-btn-primary">
                                    <Plus size={14} /> Plan Mission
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

                    {/* Stats */}
                    <div className="grid grid-cols-2 lg:grid-cols-4 gap-4 mb-5">
                        {loading && !stats
                            ? [...Array(4)].map((_, i) => <div key={i} className="skeleton" style={{ height: 88 }} />)
                            : statCards.map(s => (
                                <div key={s.label} className="stat-card">
                                    <div style={{ color: s.color, marginBottom: 2 }}>{s.icon}</div>
                                    <div style={{ fontSize: 22, fontWeight: 800, color: 'var(--text-primary)', lineHeight: 1.1 }}>{s.value}</div>
                                    <div style={{ fontSize: 11, color: 'var(--text-muted)', letterSpacing: '0.04em', marginTop: 2 }}>{s.label}</div>
                                </div>
                            ))}
                    </div>

                    <div className="grid grid-cols-1 xl:grid-cols-3 gap-4">
                        {/* Mission board */}
                        <div className="xl:col-span-2">
                            <div className="sp-card" style={{ marginBottom: 16 }}>
                                <div className="flex items-center gap-1" style={{ padding: '10px 16px', borderBottom: '1px solid var(--border)' }}>
                                    {['All', ...(options.mission_statuses || [])].map(s => (
                                        <button key={s} onClick={() => setFilter(s)} className={`sp-tab ${filter === s ? 'active' : ''}`}
                                            style={{ padding: '6px 12px', fontSize: 11 }}>
                                            {s === 'All' ? 'All Missions' : (STATUS_STYLES[s]?.label || s)}
                                        </button>
                                    ))}
                                </div>

                                {loading ? (
                                    <div className="flex items-center justify-center py-16" style={{ color: 'var(--text-muted)' }}>
                                        <Loader2 size={22} className="animate-spin" />
                                    </div>
                                ) : visible.length === 0 ? (
                                    <div className="sp-empty m-4">
                                        <Radar size={26} />
                                        <p>No missions match this filter.</p>
                                    </div>
                                ) : (
                                    <div style={{ padding: 12 }}>
                                        {visible.map(m => {
                                            const st = STATUS_STYLES[m.status] || STATUS_STYLES.planned;
                                            const pr = PRIORITY_STYLES[m.priority] || PRIORITY_STYLES.medium;
                                            return (
                                                <div
                                                    key={m.id}
                                                    className="sp-card"
                                                    style={{ padding: 14, marginBottom: 10, cursor: 'pointer' }}
                                                    onClick={() => openMission(m.id)}
                                                >
                                                    <div className="flex items-start justify-between gap-3">
                                                        <div style={{ minWidth: 0 }}>
                                                            <div className="flex items-center gap-2 flex-wrap">
                                                                <span style={{ fontFamily: 'monospace', fontSize: 11, fontWeight: 700, color: 'var(--accent)' }}>
                                                                    {m.mission_code}
                                                                </span>
                                                                <span className={st.cls} style={{ fontSize: 10, fontWeight: 700, padding: '1px 7px', borderRadius: 4 }}>{st.label}</span>
                                                                <span className={pr.cls} style={{ fontSize: 10, fontWeight: 700, padding: '1px 7px', borderRadius: 4 }}>{pr.label}</span>
                                                            </div>
                                                            <div style={{ fontSize: 14, fontWeight: 600, color: 'var(--text-primary)', marginTop: 4 }}>{m.title}</div>
                                                            <div style={{ fontSize: 11, color: 'var(--text-muted)', marginTop: 2, display: 'flex', gap: 12, flexWrap: 'wrap' }}>
                                                                <span>📍 {m.district}{m.location_name ? ` — ${m.location_name}` : ''}</span>
                                                                <span>🕘 {m.mission_type}</span>
                                                                <span>👥 {m.deployed_count} deployed</span>
                                                        </div>
                                                        {m.description && (
                                                            <div style={{ fontSize: 12, color: 'var(--text-secondary)', marginTop: 6 }}>{m.description}</div>
                                                        )}
                                                    </div>
                                                    {canPlan && (
                                                        <div className="flex gap-2" onClick={e => e.stopPropagation()}>
                                                            {m.status === 'planned' && (
                                                                <button onClick={() => setStatus(m, 'active')} className="sp-btn-primary" style={{ padding: '5px 12px', fontSize: 12 }}>
                                                                    Deploy
                                                                </button>
                                                            )}
                                                            {m.status === 'active' && (
                                                                <button onClick={() => setStatus(m, 'completed')} className="sp-btn-secondary" style={{ padding: '5px 12px', fontSize: 12 }}>
                                                                    Complete
                                                                </button>
                                                            )}
                                                        </div>
                                                    )}
                                                </div>
                                                </div>
                                            );
                                        })}
                                    </div>
                                )}
                            </div>
                        </div>

                        {/* Live map */}
                        <div>
                            <LiveMap locations={locations} missions={missions} onSelectMission={openMission} />

                            {/* The encrypted field radio lives inside the mission
                                drawer, next to the units it belongs to — one
                                radio per selected mission, never two. */}

                            {/* Officer-only: transmit a live position */}
                            {can('operations.locate') && (
                                <div style={{ marginTop: 16 }}>
                                    <LocationTransmitter missionId={activeId} />
                                </div>
                            )}

                            {/* Performance */}
                            {stats && (
                                <div className="sp-card" style={{ padding: 16, marginTop: 16 }}>
                                    <h3 className="font-display font-bold" style={{ fontSize: 12, color: 'var(--text-secondary)', textTransform: 'uppercase', letterSpacing: '0.08em', marginBottom: 12 }}>
                                        Performance Summary
                                    </h3>
                                    <div className="grid grid-cols-2 gap-3">
                                        <Metric label="Mission Reports" value={stats.total_reports} />
                                        <Metric label="Incidents" value={stats.total_incidents} />
                                        <Metric label="Arrests" value={stats.total_arrests} />
                                        <Metric label="Evidence Items" value={stats.total_evidence} />
                                        <Metric label="Avg Rating" value={stats.avg_rating ? `${stats.avg_rating} / 5` : '—'} />
                                        <Metric label="Field Officers" value={stats.total_officers} />
                                    </div>
                                </div>
                            )}
                        </div>
                    </div>
                </main>
            </div>

            {showCreate && (
                <MissionModal
                    options={options}
                    onClose={() => setShowCreate(false)}
                    onDone={(msg) => { setShowCreate(false); setToast({ type: 'success', text: msg }); load(); }}
                />
            )}

            {showReport && detail && (
                <ReportModal
                    mission={detail.mission}
                    report={editingReport}
                    onClose={() => { setShowReport(false); setEditingReport(null); }}
                    onDone={(msg) => { setShowReport(false); setEditingReport(null); setToast({ type: 'success', text: msg }); load(); openMission(detail.mission.id); }}
                />
            )}

            {activeId && (
                <MissionDrawer
                    detail={detail}
                    onClose={() => { setActiveId(null); setDetail(null); }}
                    canPlan={canPlan}
                    canDeploy={canDeploy}
                    canReview={canReview}
                    currentUserId={user?.id}
                    onDeploy={() => setShowDeploy(true)}
                    onReport={() => { setEditingReport(null); setShowReport(true); }}
                    onEditReport={(r) => { setEditingReport(r); setShowReport(true); }}
                    onReview={handleReview}
                    onStatus={setStatus}
                    onRecall={handleRecall}
                />
            )}

            {/* Deploy Officer opens on top of the mission drawer. Every modal
                shares z-index 50, so document order decides which one is
                painted — and therefore clickable — last. */}
            {showDeploy && detail && (
                <DeployModal
                    mission={detail.mission}
                    officers={options.officers || []}
                    deployed={(detail.deployments || []).map(d => d.officer_id)}
                    onClose={() => setShowDeploy(false)}
                    onDone={(msg) => { setShowDeploy(false); setToast({ type: 'success', text: msg }); load(); openMission(detail.mission.id); }}
                />
            )}
        </div>
    );
}

function Metric({ label, value }) {
    return (
        <div style={{ background: 'var(--bg-elevated)', border: '1px solid var(--border)', borderRadius: 8, padding: '10px 12px' }}>
            <div style={{ fontSize: 17, fontWeight: 700, color: 'var(--text-primary)' }}>{value ?? 0}</div>
            <div style={{ fontSize: 10, color: 'var(--text-muted)', textTransform: 'uppercase', letterSpacing: '0.08em' }}>{label}</div>
        </div>
    );
}

/** Escape interpolated text before it goes into popup HTML. */
const esc = (v) => String(v ?? '')
    .replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;').replace(/'/g, '&#39;');

/** Live Leaflet map showing the most recent position of every deployed officer. */
function LiveMap({ locations, missions, onSelectMission }) {
    const mapRef = useRef(null);
    const leafletRef = useRef(null);
    const layerRef = useRef(null);

    useEffect(() => {
        if (!mapRef.current || leafletRef.current) return;
        leafletRef.current = L.map(mapRef.current, {
            center: [PAKISTAN_CENTER.latitude, PAKISTAN_CENTER.longitude],
            zoom: 5
        });
        L.tileLayer(OSM_TILE_URL, OSM_TILE_OPTIONS).addTo(leafletRef.current);

        // English city names on their real coordinates — the labels a reader
        // of this platform expects, whatever the basemap tiles say.
        CITIES.forEach((city) => {
            const m = L.circleMarker([city.latitude, city.longitude], {
                radius: 3, color: '#1e40af', fillColor: '#3b82f6', fillOpacity: 0.9, weight: 1
            });
            m.bindTooltip(
                `<span style="font-family:sans-serif;font-size:10px;font-weight:600;color:#1f2937;">${esc(city.name)}</span>`,
                { permanent: true, direction: 'top', offset: [0, -6], className: 'sp-city-label' }
            );
            m.addTo(leafletRef.current);
        });

        layerRef.current = L.layerGroup().addTo(leafletRef.current);
        return () => {
            if (leafletRef.current) { leafletRef.current.remove(); leafletRef.current = null; }
        };
    }, []);

    useEffect(() => {
        if (!layerRef.current) return;
        layerRef.current.clearLayers();

        missions.forEach(m => {
            if (m.latitude == null || m.longitude == null) return;
            L.circleMarker([parseFloat(m.latitude), parseFloat(m.longitude)], {
                radius: 9, color: '#4338ca', fillColor: '#4338ca', fillOpacity: 0.2, weight: 2
            })
                .bindPopup(`<strong>${esc(m.mission_code)}</strong><br/>${esc(m.title)}<br/>${esc(m.district || '')}`)
                .on('click', () => onSelectMission && onSelectMission(m.id))
                .addTo(layerRef.current);
        });

        locations.forEach(loc => {
            const lat = parseFloat(loc.latitude);
            const lng = parseFloat(loc.longitude);
            if (Number.isNaN(lat) || Number.isNaN(lng)) return;
            // A simulated position (manual/demo input) is drawn amber and
            // dashed with an explicit label — it is never dressed up as real
            // GPS. A position older than five minutes is dimmed and labelled
            // as stale so nobody trusts an outdated dot.
            const simulated = !!loc.is_simulated;
            const ageMs = Date.now() - new Date(loc.recorded_at).getTime();
            const stale = ageMs > STALE_AFTER_MS;
            const color = simulated ? '#d97706' : (stale ? '#9ca3af' : '#16a34a');
            L.circleMarker([lat, lng], {
                radius: 7,
                color,
                fillColor: color,
                fillOpacity: stale ? 0.4 : 0.85,
                weight: 2,
                dashArray: simulated ? '3 3' : null
            })
                .bindPopup(
                    `<strong>${esc(loc.officer_name || 'Officer')}</strong><br/>` +
                    `${esc(loc.rank || loc.badge_number || 'Field Unit')}<br/>` +
                    `${esc(loc.status || 'on_task')} · ${esc(new Date(loc.recorded_at).toLocaleTimeString())}` +
                    (simulated ? '<br/><span style="color:#b45309;font-weight:700;">SIMULATED POSITION — not device GPS</span>' : '') +
                    (stale ? `<br/><span style="color:#6b7280;">Position is ${Math.round(ageMs / 60000)} min old</span>` : '')
                )
                .addTo(layerRef.current);
        });
    }, [locations, missions, onSelectMission]);

    const simulatedCount = locations.filter(l => l.is_simulated).length;

    return (
        <div className="sp-card" style={{ padding: 16 }}>
            <div className="flex items-center gap-2 mb-3">
                <MapPin size={14} style={{ color: 'var(--accent)' }} />
                <h3 className="font-display font-bold" style={{ fontSize: 12, color: 'var(--text-secondary)', textTransform: 'uppercase', letterSpacing: '0.08em' }}>
                    Live Field Positions
                </h3>
                <span style={{ marginLeft: 'auto', fontSize: 10, color: 'var(--text-muted)' }}>
                    {locations.length} unit{locations.length === 1 ? '' : 's'} reporting
                </span>
            </div>
            <div ref={mapRef} style={{ height: 320, borderRadius: 8, border: '1px solid var(--border)' }} />
            <div className="flex items-center gap-4 mt-3 flex-wrap" style={{ fontSize: 11, color: 'var(--text-muted)' }}>
                <span style={{ display: 'flex', alignItems: 'center', gap: 5 }}>
                    <span style={{ width: 9, height: 9, borderRadius: '50%', background: '#16a34a', display: 'inline-block' }} /> Officer (device GPS)
                </span>
                <span style={{ display: 'flex', alignItems: 'center', gap: 5 }}>
                    <span style={{ width: 9, height: 9, borderRadius: '50%', background: '#d97706', display: 'inline-block', border: '1px dashed #92400e' }} /> Simulated position
                </span>
                <span style={{ display: 'flex', alignItems: 'center', gap: 5 }}>
                    <span style={{ width: 9, height: 9, borderRadius: '50%', background: '#9ca3af', display: 'inline-block', opacity: 0.6 }} /> Stale ({'>'}5 min)
                </span>
                <span style={{ display: 'flex', alignItems: 'center', gap: 5 }}>
                    <span style={{ width: 9, height: 9, borderRadius: '50%', background: '#4338ca', display: 'inline-block' }} /> Mission
                </span>
            </div>
            {simulatedCount > 0 && (
                <p style={{ fontSize: 10, color: 'var(--warning)', marginTop: 6 }}>
                    {simulatedCount} position{simulatedCount === 1 ? '' : 's'} on this map are SIMULATED demonstration data, not real GPS telemetry.
                </p>
            )}
        </div>
    );
}

function MissionDrawer({ detail, onClose, canPlan, canDeploy, canReview, currentUserId, onDeploy, onReport, onEditReport, onReview, onStatus, onRecall }) {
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

    const m = detail.mission;
    const st = STATUS_STYLES[m.status] || STATUS_STYLES.planned;

    return (
        <div className="sp-modal-overlay" onClick={onClose}>
            <div className="sp-modal sp-modal-lg" onClick={e => e.stopPropagation()}>
                <div className="flex items-start justify-between" style={{ padding: '20px 24px 0' }}>
                    <div>
                        <div className="flex items-center gap-2">
                            <span style={{ fontFamily: 'monospace', fontSize: 11, fontWeight: 700, color: 'var(--accent)' }}>{m.mission_code}</span>
                            <span className={st.cls} style={{ fontSize: 10, fontWeight: 700, padding: '1px 7px', borderRadius: 4 }}>{st.label}</span>
                        </div>
                        <h2 className="font-display font-bold" style={{ fontSize: 18, color: 'var(--text-primary)', marginTop: 4 }}>{m.title}</h2>
                        <p style={{ fontSize: 12, color: 'var(--text-muted)', marginTop: 2 }}>
                            {m.district}{m.location_name ? ` — ${m.location_name}` : ''} · {m.mission_type}
                        </p>
                    </div>
                    <button onClick={onClose} style={{ background: 'none', border: 'none', cursor: 'pointer', color: 'var(--text-muted)' }}>
                        <XCircle size={20} />
                    </button>
                </div>

                <div className="flex flex-wrap gap-2" style={{ padding: '16px 24px' }}>
                    {canPlan && m.status === 'planned' && (
                        <button onClick={() => onStatus(m, 'active')} className="sp-btn-primary"><Radio size={14} /> Activate</button>
                    )}
                    {canPlan && m.status === 'active' && (
                        <button onClick={() => onStatus(m, 'completed')} className="sp-btn-secondary"><CheckCircle2 size={14} /> Complete</button>
                    )}
                    {canPlan && (m.status === 'planned' || m.status === 'active') && (
                        <button onClick={() => onStatus(m, 'cancelled')} className="sp-btn-ghost" style={{ color: 'var(--danger)' }}>
                            <XCircle size={14} /> Cancel Mission
                        </button>
                    )}
                    {canDeploy && (
                        <button onClick={onDeploy} className="sp-btn-secondary"><UserPlus size={14} /> Deploy Officer</button>
                    )}
                    <button onClick={onReport} className="sp-btn-secondary"><FileText size={14} /> Mission Report</button>
                </div>

                <div style={{ padding: '0 24px 24px' }}>
                    {m.description && (
                        <p style={{ fontSize: 13, color: 'var(--text-secondary)', marginBottom: 16 }}>{m.description}</p>
                    )}

                    {/* Encrypted field radio — Module 8 */}
                    <div style={{ marginBottom: 18 }}>
                        <FieldRadio
                            missionId={m.id}
                            officers={detail.deployments || []}
                        />
                    </div>

                    <h3 className="font-display font-bold" style={{ fontSize: 12, color: 'var(--text-secondary)', textTransform: 'uppercase', letterSpacing: '0.08em', marginBottom: 10 }}>
                        Deployed Units
                    </h3>
                    {(detail.deployments || []).length === 0 ? (
                        <div className="sp-empty">No officers deployed to this mission.</div>
                    ) : (
                        detail.deployments.map(d => (
                            <div key={d.id} className="sp-card" style={{ padding: '10px 14px', marginBottom: 8, display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
                                <div>
                                    <div style={{ fontSize: 13, fontWeight: 600, color: 'var(--text-primary)' }}>{d.officer_name}</div>
                                    <div style={{ fontSize: 11, color: 'var(--text-muted)' }}>
                                        {d.role} · {d.badge_number || 'no badge'} · assigned {new Date(d.assigned_at).toLocaleDateString()}
                                    </div>
                                </div>
                                <div className="flex items-center gap-2">
                                    <span className={d.status === 'deployed' ? 'badge-low' : 'badge-neutral'}
                                        style={{ fontSize: 10, fontWeight: 700, padding: '2px 8px', borderRadius: 4 }}>
                                        {d.status}
                                    </span>
                                    {canDeploy && d.status === 'deployed' && (
                                        <button onClick={() => onRecall && onRecall(d)} className="sp-btn-ghost"
                                            style={{ padding: '3px 9px', fontSize: 11, color: 'var(--danger)' }}
                                            title={`Recall ${d.officer_name} from the field`}>
                                            Recall
                                        </button>
                                    )}
                                </div>
                            </div>
                        ))
                    )}

                    <h3 className="font-display font-bold" style={{ fontSize: 12, color: 'var(--text-secondary)', textTransform: 'uppercase', letterSpacing: '0.08em', margin: '20px 0 10px' }}>
                        Post-Mission Reports
                    </h3>
                    {(detail.reports || []).length === 0 ? (
                        <div className="sp-empty">No mission reports submitted yet.</div>
                    ) : (
                        detail.reports.map(r => {
                            const rv = REVIEW_STYLES[r.review_status] || REVIEW_STYLES.pending;
                            // The reporting officer may correct their own report
                            // while it is not approved; a commander with the
                            // review permission may approve or request changes.
                            const mayEditOwn = currentUserId != null &&
                                String(r.submitted_by) === String(currentUserId) &&
                                r.review_status !== 'approved';
                            return (
                                <div key={r.id} className="sp-card" style={{ padding: '12px 14px', marginBottom: 8 }}>
                                    <div className="flex items-start justify-between gap-2">
                                        <div style={{ fontSize: 12, color: 'var(--text-primary)', flex: 1 }}>{r.summary}</div>
                                        <span className={rv.cls} style={{ fontSize: 9, fontWeight: 700, padding: '1px 7px', borderRadius: 4, whiteSpace: 'nowrap' }}>
                                            {rv.label}
                                        </span>
                                    </div>
                                    <div style={{ fontSize: 11, color: 'var(--text-muted)', marginTop: 4 }}>
                                        {new Date(r.submitted_at).toLocaleString()} · {r.submitted_by_name || '—'}
                                        {r.outcome ? ` · ${OUTCOME_LABELS[r.outcome] || r.outcome}` : ''}
                                        {' '}{r.incidents_count} incidents · {r.arrests_made} arrests
                                    </div>
                                    {r.review_status === 'correction_requested' && r.review_note && (
                                        <div className="alert-error mt-2" style={{ padding: '6px 9px', fontSize: 11 }}>
                                            <AlertTriangle size={12} />
                                            <span>Corrections requested{r.reviewed_by_name ? ` by ${r.reviewed_by_name}` : ''}: {r.review_note}</span>
                                        </div>
                                    )}
                                    {r.review_status === 'approved' && (
                                        <div style={{ fontSize: 10, color: 'var(--success)', marginTop: 4 }}>
                                            ✓ Approved{r.reviewed_by_name ? ` by ${r.reviewed_by_name}` : ''} on {r.reviewed_at ? new Date(r.reviewed_at).toLocaleDateString() : '—'} — this report is final.
                                        </div>
                                    )}
                                    {(mayEditOwn || canReview) && r.review_status !== 'approved' && (
                                        <div className="flex gap-2 mt-2" onClick={e => e.stopPropagation()}>
                                            {mayEditOwn && (
                                                <button onClick={() => onEditReport && onEditReport(r)} className="sp-btn-ghost" style={{ padding: '3px 10px', fontSize: 11 }}>
                                                    <FileText size={11} /> Edit / Correct
                                                </button>
                                            )}
                                            {canReview && (
                                                <>
                                                    <button onClick={() => onReview && onReview(r, 'approved')} className="sp-btn-secondary" style={{ padding: '3px 10px', fontSize: 11 }}>
                                                        <CheckCircle2 size={11} /> Approve
                                                    </button>
                                                    <button onClick={() => onReview && onReview(r, 'correction_requested')} className="sp-btn-ghost" style={{ padding: '3px 10px', fontSize: 11, color: 'var(--warning)' }}>
                                                        <AlertTriangle size={11} /> Request Corrections
                                                    </button>
                                                </>
                                            )}
                                        </div>
                                    )}
                                </div>
                            );
                        })
                    )}
                </div>
            </div>
        </div>
    );
}

function MissionModal({ options, onClose, onDone }) {
    const [form, setForm] = useState({
        title: '', description: '', mission_type: 'Patrol', priority: 'medium',
        district: '', location_name: '', latitude: '', longitude: '',
        scheduled_start: '', scheduled_end: ''
    });
    const [busy, setBusy] = useState(false);
    const [error, setError] = useState('');

    const submit = async (e) => {
        e.preventDefault();
        if (!form.title.trim()) return setError('A mission title is required.');
        if (!form.district.trim()) return setError('A district is required.');
        setBusy(true);
        setError('');
        try {
            await operationsService.createMission({
                ...form,
                latitude: form.latitude ? parseFloat(form.latitude) : null,
                longitude: form.longitude ? parseFloat(form.longitude) : null,
                scheduled_start: form.scheduled_start || null,
                scheduled_end: form.scheduled_end || null
            });
            onDone('Mission planned and added to the operations board.');
        } catch (err) {
            setError(err.response?.data?.error || 'Could not create the mission.');
        } finally {
            setBusy(false);
        }
    };

    return (
        <div className="sp-modal-overlay" onClick={onClose}>
            <div className="sp-modal" onClick={e => e.stopPropagation()}>
                <form onSubmit={submit}>
                    <div style={{ padding: '20px 24px 0' }}>
                        <h2 className="font-display font-bold" style={{ fontSize: 17, color: 'var(--text-primary)' }}>Plan Mission</h2>
                        <p style={{ fontSize: 12, color: 'var(--text-muted)', marginTop: 2 }}>
                            Define the objective, area and window for the operation.
                        </p>
                    </div>
                    <div style={{ padding: '18px 24px' }}>
                        {error && <div className="alert-error mb-3"><AlertTriangle size={14} />{error}</div>}

                        <label className="sp-label">Mission Title *</label>
                        <input className="sp-input" value={form.title}
                            onChange={e => setForm(f => ({ ...f, title: e.target.value }))}
                            placeholder="e.g. Night patrol — Gulberg sector" />

                        <div className="grid grid-cols-2 gap-3" style={{ marginTop: 14 }}>
                            <div>
                                <label className="sp-label">Type</label>
                                <select className="sp-input" value={form.mission_type}
                                    onChange={e => setForm(f => ({ ...f, mission_type: e.target.value }))}>
                                    {(options.mission_types || []).map(t => <option key={t}>{t}</option>)}
                                </select>
                            </div>
                            <div>
                                <label className="sp-label">Priority</label>
                                <select className="sp-input" value={form.priority}
                                    onChange={e => setForm(f => ({ ...f, priority: e.target.value }))}>
                                    <option value="low">Low</option>
                                    <option value="medium">Medium</option>
                                    <option value="high">High</option>
                                    <option value="critical">Critical</option>
                                </select>
                            </div>
                            <div>
                                <label className="sp-label">District *</label>
                                <input className="sp-input" list="district-list" value={form.district}
                                    onChange={e => {
                                        const district = e.target.value;
                                        setForm(f => {
                                            // Choosing a known Pakistani city fills its real
                                            // coordinates, unless the commander already pinned one.
                                            const city = findCity(district);
                                            const keepLat = f.latitude !== '';
                                            const keepLng = f.longitude !== '';
                                            return {
                                                ...f,
                                                district,
                                                latitude: city && !keepLat ? String(city.latitude) : f.latitude,
                                                longitude: city && !keepLng ? String(city.longitude) : f.longitude
                                            };
                                        });
                                    }} />
                                {/* English city names, drawn from the shared Pakistan
                                    reference data — the same names the map labels use. */}
                                <datalist id="district-list">
                                    {DISTRICT_NAMES.map(d => <option key={d} value={d} />)}
                                    {(options.districts || [])
                                        .filter(d => !DISTRICT_NAMES.includes(d))
                                        .map(d => <option key={d} value={d} />)}
                                </datalist>
                            </div>
                            <div>
                                <label className="sp-label">Location Name</label>
                                <input className="sp-input" value={form.location_name}
                                    onChange={e => setForm(f => ({ ...f, location_name: e.target.value }))}
                                    placeholder="e.g. North Gate Check Post" />
                            </div>
                            <div>
                                <label className="sp-label">Latitude</label>
                                <input className="sp-input" value={form.latitude} type="number" step="any"
                                    onChange={e => setForm(f => ({ ...f, latitude: e.target.value }))} placeholder="30.3753" />
                            </div>
                            <div>
                                <label className="sp-label">Longitude</label>
                                <input className="sp-input" value={form.longitude} type="number" step="any"
                                    onChange={e => setForm(f => ({ ...f, longitude: e.target.value }))} placeholder="69.3451" />
                            </div>
                        </div>

                        <div className="grid grid-cols-2 gap-3" style={{ marginTop: 14 }}>
                            <div>
                                <label className="sp-label">Scheduled Start</label>
                                <input className="sp-input" type="datetime-local" value={form.scheduled_start}
                                    onChange={e => setForm(f => ({ ...f, scheduled_start: e.target.value }))} />
                            </div>
                            <div>
                                <label className="sp-label">Scheduled End</label>
                                <input className="sp-input" type="datetime-local" value={form.scheduled_end}
                                    onChange={e => setForm(f => ({ ...f, scheduled_end: e.target.value }))} />
                            </div>
                        </div>

                        <label className="sp-label" style={{ marginTop: 14 }}>Briefing / Objective</label>
                        <textarea className="sp-input" value={form.description}
                            onChange={e => setForm(f => ({ ...f, description: e.target.value }))} />
                    </div>
                    <div className="flex justify-end gap-2" style={{ padding: '0 24px 20px' }}>
                        <button type="button" onClick={onClose} className="sp-btn-ghost">Cancel</button>
                        <button type="submit" className="sp-btn-primary" disabled={busy}>
                            {busy ? <Loader2 size={14} className="animate-spin" /> : <ClipboardList size={14} />} Plan Mission
                        </button>
                    </div>
                </form>
            </div>
        </div>
    );
}

function DeployModal({ mission, officers, deployed, onClose, onDone }) {
    const [officerId, setOfficerId] = useState('');
    const [role, setRole] = useState('field_officer');
    const [busy, setBusy] = useState(false);
    const [error, setError] = useState('');

    // Availability comes straight from the API: an officer already deployed
    // to another active mission is shown but cannot be selected — the server
    // refuses the double-booking with a 409 regardless.
    const selected = officers.find(o => String(o.id) === String(officerId));
    const selectedBusy = selected?.active_mission_id && String(selected.active_mission_id) !== String(mission.id);
    const busyOfficers = officers.filter(o =>
        o.active_mission_id && String(o.active_mission_id) !== String(mission.id) && !deployed.includes(o.id)
    );

    const submit = async (e) => {
        e.preventDefault();
        if (!officerId) return setError('Select an officer to deploy.');
        if (selectedBusy) return setError(`${selected.name} is already deployed to ${selected.active_mission_code}.`);
        setBusy(true);
        setError('');
        try {
            await operationsService.deployOfficer(mission.id, { officer_id: officerId, role });
            onDone('Officer deployed to the mission.');
        } catch (err) {
            setError(err.response?.data?.error || 'Deployment failed.');
        } finally {
            setBusy(false);
        }
    };

    return (
        <div className="sp-modal-overlay" onClick={onClose}>
            <div className="sp-modal" onClick={e => e.stopPropagation()}>
                <form onSubmit={submit}>
                    <div style={{ padding: '20px 24px 0' }}>
                        <h2 className="font-display font-bold" style={{ fontSize: 17, color: 'var(--text-primary)' }}>Deploy Officer</h2>
                        <p style={{ fontSize: 12, color: 'var(--text-muted)', marginTop: 2 }}>{mission.mission_code} — {mission.title}</p>
                    </div>
                    <div style={{ padding: '18px 24px' }}>
                        {error && <div className="alert-error mb-3"><AlertTriangle size={14} />{error}</div>}

                        <label className="sp-label">Officer</label>
                        <select className="sp-input" value={officerId} onChange={e => setOfficerId(e.target.value)}>
                            <option value="">Select an officer</option>
                            {officers.map(o => {
                                const onMission = o.active_mission_id && String(o.active_mission_id) !== String(mission.id);
                                const alreadyHere = deployed.includes(o.id);
                                const busyNote = onMission ? ` — UNAVAILABLE (on ${o.active_mission_code})` : (alreadyHere ? ' — already on this mission' : '');
                                return (
                                    <option key={o.id} value={o.id} disabled={onMission || alreadyHere}>
                                        {o.name} — {o.role}{o.badge_number ? ` (${o.badge_number})` : ''}{busyNote}
                                    </option>
                                );
                            })}
                        </select>
                        {busyOfficers.length > 0 && (
                            <p style={{ fontSize: 10, color: 'var(--warning)', marginTop: 6 }}>
                                {busyOfficers.length} officer{busyOfficers.length === 1 ? ' is' : 's are'} already deployed to another active mission and cannot be double-booked.
                            </p>
                        )}

                        <label className="sp-label" style={{ marginTop: 14 }}>Assignment Role</label>
                        <select className="sp-input" value={role} onChange={e => setRole(e.target.value)}>
                            <option value="field_officer">Field Officer</option>
                            <option value="team_lead">Team Lead</option>
                            <option value="support">Support</option>
                            <option value="observer">Observer</option>
                        </select>
                    </div>
                    <div className="flex justify-end gap-2" style={{ padding: '0 24px 20px' }}>
                        <button type="button" onClick={onClose} className="sp-btn-ghost">Cancel</button>
                        <button type="submit" className="sp-btn-primary" disabled={busy}>
                            {busy ? <Loader2 size={14} className="animate-spin" /> : <Send size={14} />} Deploy
                        </button>
                    </div>
                </form>
            </div>
        </div>
    );
}

/**
 * Post-mission report form.
 *
 * Used twice: to submit a new report (`report` empty) and — by the reporting
 * officer — to correct one that a commander has sent back or not yet
 * reviewed (`report` set). An approved report can never reach this form: the
 * server refuses the edit and the drawer hides the button.
 */
function ReportModal({ mission, report, onClose, onDone }) {
    const [form, setForm] = useState({
        summary: report?.summary || '',
        outcome: report?.outcome || 'successful',
        activities_performed: report?.activities_performed || '',
        incidents_encountered: report?.incidents_encountered || '',
        observations: report?.observations || '',
        additional_notes: report?.additional_notes || '',
        incidents_count: report?.incidents_count ?? 0,
        arrests_made: report?.arrests_made ?? 0,
        evidence_collected: report?.evidence_collected ?? 0,
        performance_rating: report?.performance_rating ?? 4
    });
    const [busy, setBusy] = useState(false);
    const [error, setError] = useState('');

    const submit = async (e) => {
        e.preventDefault();
        if (!form.summary.trim()) return setError('A mission summary is required.');
        setBusy(true);
        setError('');
        const payload = {
            ...form,
            incidents_count: parseInt(form.incidents_count) || 0,
            arrests_made: parseInt(form.arrests_made) || 0,
            evidence_collected: parseInt(form.evidence_collected) || 0,
            performance_rating: parseInt(form.performance_rating) || null
        };
        try {
            if (report) {
                await operationsService.updateReport(report.id, payload);
                onDone('Report corrected — it now waits for a fresh review.');
            } else {
                await operationsService.submitReport(mission.id, payload);
                onDone('Post-mission report submitted for review.');
            }
        } catch (err) {
            setError(err.response?.data?.error || (report ? 'Could not correct the report.' : 'Could not submit the report.'));
        } finally {
            setBusy(false);
        }
    };

    return (
        <div className="sp-modal-overlay" onClick={onClose}>
            <div className="sp-modal" onClick={e => e.stopPropagation()}>
                <form onSubmit={submit}>
                    <div style={{ padding: '20px 24px 0' }}>
                        <h2 className="font-display font-bold" style={{ fontSize: 17, color: 'var(--text-primary)' }}>
                            {report ? 'Correct Mission Report' : 'Post-Mission Report'}
                        </h2>
                        <p style={{ fontSize: 12, color: 'var(--text-muted)', marginTop: 2 }}>{mission.mission_code} — {mission.title}</p>
                        {report && (
                            <p style={{ fontSize: 11, color: 'var(--warning)', marginTop: 6 }}>
                                This report was sent back for corrections. The edited version returns to "Awaiting Review".
                            </p>
                        )}
                    </div>
                    <div style={{ padding: '18px 24px' }}>
                        {error && <div className="alert-error mb-3"><AlertTriangle size={14} />{error}</div>}

                        <label className="sp-label">Summary *</label>
                        <textarea className="sp-input" value={form.summary}
                            onChange={e => setForm(f => ({ ...f, summary: e.target.value }))}
                            placeholder="Outcome of the operation, notable events, follow-up required..." />

                        <label className="sp-label" style={{ marginTop: 14 }}>Outcome</label>
                        <select className="sp-input" value={form.outcome}
                            onChange={e => setForm(f => ({ ...f, outcome: e.target.value }))}>
                            <option value="successful">Successful</option>
                            <option value="partial">Partial</option>
                            <option value="unsuccessful">Unsuccessful</option>
                            <option value="inconclusive">Inconclusive</option>
                        </select>

                        <label className="sp-label" style={{ marginTop: 14 }}>Activities Performed</label>
                        <textarea className="sp-input" value={form.activities_performed}
                            onChange={e => setForm(f => ({ ...f, activities_performed: e.target.value }))}
                            placeholder="Patrol route covered, cordon and search conducted, persons questioned..." />

                        <label className="sp-label" style={{ marginTop: 14 }}>Incidents Encountered</label>
                        <textarea className="sp-input" value={form.incidents_encountered}
                            onChange={e => setForm(f => ({ ...f, incidents_encountered: e.target.value }))}
                            placeholder="Resistance faced, medical emergencies, property damage..." />

                        <label className="sp-label" style={{ marginTop: 14 }}>Observations</label>
                        <textarea className="sp-input" value={form.observations}
                            onChange={e => setForm(f => ({ ...f, observations: e.target.value }))} />

                        <div className="grid grid-cols-2 gap-3" style={{ marginTop: 14 }}>
                            <div>
                                <label className="sp-label">Incidents</label>
                                <input className="sp-input" type="number" min="0" value={form.incidents_count}
                                    onChange={e => setForm(f => ({ ...f, incidents_count: e.target.value }))} />
                            </div>
                            <div>
                                <label className="sp-label">Arrests</label>
                                <input className="sp-input" type="number" min="0" value={form.arrests_made}
                                    onChange={e => setForm(f => ({ ...f, arrests_made: e.target.value }))} />
                            </div>
                            <div>
                                <label className="sp-label">Evidence Collected</label>
                                <input className="sp-input" type="number" min="0" value={form.evidence_collected}
                                    onChange={e => setForm(f => ({ ...f, evidence_collected: e.target.value }))} />
                            </div>
                            <div>
                                <label className="sp-label">Performance Rating (1-5)</label>
                                <select className="sp-input" value={form.performance_rating}
                                    onChange={e => setForm(f => ({ ...f, performance_rating: e.target.value }))}>
                                    {[1, 2, 3, 4, 5].map(n => <option key={n} value={n}>{n}</option>)}
                                </select>
                            </div>
                        </div>

                        <label className="sp-label" style={{ marginTop: 14 }}>Additional Notes</label>
                        <textarea className="sp-input" value={form.additional_notes}
                            onChange={e => setForm(f => ({ ...f, additional_notes: e.target.value }))} />

                        <p style={{ fontSize: 10, color: 'var(--text-muted)', marginTop: 10 }}>
                            The report enters the review queue as "Awaiting Review". A commander approves it — after which it is final — or sends it back with corrections.
                        </p>
                    </div>
                    <div className="flex justify-end gap-2" style={{ padding: '0 24px 20px' }}>
                        <button type="button" onClick={onClose} className="sp-btn-ghost">Cancel</button>
                        <button type="submit" className="sp-btn-primary" disabled={busy}>
                            {busy ? <Loader2 size={14} className="animate-spin" /> : <FileText size={14} />}
                            {report ? 'Save Correction' : 'Submit Report'}
                        </button>
                    </div>
                </form>
            </div>
        </div>
    );
}
