import React, { useCallback, useEffect, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import WorkspaceShell, { StatTile, Panel, EmptyNote, QuickAction, Row } from '../components/dashboard/WorkspaceShell';
import operationsService from '../services/operationsService';
import forecastService from '../services/forecastService';
import caseService from '../services/caseService';
import { useAuth } from '../context/AuthContext';
import {
    Radio, Siren, Briefcase, Users, ShieldAlert, CheckCircle2, Loader2,
    Radar, MapPin, Check, UserPlus
} from 'lucide-react';

const STATUS_BADGE = {
    planned: 'badge-neutral', active: 'badge-low', completed: 'badge-accent', cancelled: 'badge-inactive'
};

/**
 * Commander workspace.
 *
 * The operational brief: which missions are running, which risk alerts need
 * a decision, which cases are ready to close and where the field units are —
 * with the command decisions themselves available inline.
 */
export default function CommanderWorkspace() {
    const { user } = useAuth();
    const navigate = useNavigate();

    const [missions, setMissions] = useState([]);
    const [alerts, setAlerts] = useState([]);
    const [cases, setCases] = useState([]);
    const [stats, setStats] = useState(null);
    const [locations, setLocations] = useState([]);
    const [loading, setLoading] = useState(true);
    const [busy, setBusy] = useState(null);
    const [error, setError] = useState('');
    const [notice, setNotice] = useState('');

    const load = useCallback(async () => {
        setLoading(true);
        setError('');
        try {
            const [m, a, c, s, l] = await Promise.all([
                operationsService.listMissions().catch(() => ({ data: [] })),
                forecastService.getRiskAlerts('active').catch(() => []),
                caseService.getCases({ limit: 50 }).catch(() => ({ data: [] })),
                operationsService.stats().catch(() => null),
                operationsService.liveLocations().catch(() => ({ data: [] }))
            ]);
            setMissions(m.data || []);
            setAlerts(Array.isArray(a) ? a : []);
            setCases(c.data || []);
            setStats(s);
            setLocations(l.data || []);
        } catch (err) {
            setError(err.response?.data?.error || 'Could not load the command brief.');
        } finally {
            setLoading(false);
        }
    }, []);

    useEffect(() => { load(); }, [load]);

    const resolveAlert = async (id) => {
        setBusy(`alert-${id}`);
        try {
            await forecastService.resolveAlert(id);
            setNotice('Risk alert acknowledged and closed.');
            setTimeout(() => setNotice(''), 3000);
            load();
        } catch (err) {
            setError(err.response?.data?.error || 'Could not resolve the alert.');
        } finally {
            setBusy(null);
        }
    };

    const closeCase = async (id) => {
        setBusy(`case-${id}`);
        try {
            await caseService.updateCaseStatus(id, 'Closed');
            setNotice('Case closed.');
            setTimeout(() => setNotice(''), 3000);
            load();
        } catch (err) {
            setError(err.response?.data?.error || 'Could not close the case.');
        } finally {
            setBusy(null);
        }
    };

    const activeMissions = missions.filter(m => m.status === 'active');
    const closableCases = cases.filter(c => c.status === 'Active' || c.status === 'Under Review');

    return (
        <WorkspaceShell
            icon={Siren}
            title="COMMAND BRIEF"
            subtitle={`Live operational picture and decisions awaiting you — ${user?.name}`}
            accent="var(--accent)"
            onRefresh={load}
            refreshing={loading}
            loading={false}
            error={error}
            actions={notice ? <span className="alert-success" style={{ padding: '7px 12px', fontSize: 12 }}><CheckCircle2 size={14} />{notice}</span> : null}
        >
            {/* Quick actions */}
            <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-4 gap-3 mb-5">
                <QuickAction to="/operations" label="Plan a mission" icon={Radar}
                    description="Define an operation, area and duty window" color="var(--accent)" />
                <QuickAction to="/operations" label="Deploy officers" icon={UserPlus}
                    description="Assign units to a running operation" color="var(--success)" />
                <QuickAction to="/forecast" label="Review risk alerts" icon={ShieldAlert}
                    description="Acknowledge active hotspot predictions" color="var(--danger)" />
                <QuickAction to="/cases" label="Close investigations" icon={Briefcase}
                    description="Sign off completed cases" color="var(--info)" />
            </div>

            {/* Tiles */}
            <div className="grid grid-cols-2 lg:grid-cols-4 gap-4 mb-5">
                <StatTile label="Active Missions" value={activeMissions.length} icon={Radio}
                    sub={`${missions.length} planned or total`} color="var(--success)"
                    onClick={() => navigate('/operations')} />
                <StatTile label="Risk Alerts" value={alerts.length} icon={ShieldAlert}
                    sub="awaiting a decision" color="var(--danger)"
                    onClick={() => navigate('/forecast')} />
                <StatTile label="Cases To Close" value={closableCases.length} icon={Briefcase}
                    sub={`${cases.length} open in total`} color="var(--info)"
                    onClick={() => navigate('/cases')} />
                <StatTile label="Units Reporting" value={locations.length} icon={Users}
                    sub={stats ? `${stats.active_officers_deployed} deployed` : ''} color="var(--purple)"
                    onClick={() => navigate('/operations')} />
            </div>

            <div className="grid grid-cols-1 lg:grid-cols-2 gap-4">
                {/* Active missions */}
                <Panel title="Running Operations" icon={Radio}
                    action={<button onClick={() => navigate('/operations')} className="sp-btn-ghost" style={{ padding: '4px 10px', fontSize: 11 }}>Command center</button>}>
                    {activeMissions.length === 0 ? (
                        <EmptyNote text="No operation is currently active." />
                    ) : (
                        <div className="space-y-2">
                            {activeMissions.map(m => (
                                <Row
                                    key={m.id}
                                    primary={m.title}
                                    secondary={`${m.mission_code} · ${m.mission_type}${m.district ? ` · ${m.district}` : ''}`}
                                    meta={`${m.deployed_count} units`}
                                    tag={
                                        <span className={STATUS_BADGE[m.status] || 'badge-neutral'}
                                              style={{ fontSize: 10, fontWeight: 700, padding: '2px 8px', borderRadius: 4 }}>
                                            {m.status}
                                        </span>
                                    }
                                    onClick={() => navigate('/operations')}
                                />
                            ))}
                        </div>
                    )}
                </Panel>

                {/* Risk alerts — inline resolve */}
                <Panel title="Risk Alerts Requiring A Decision" icon={ShieldAlert}
                    action={<button onClick={() => navigate('/forecast')} className="sp-btn-ghost" style={{ padding: '4px 10px', fontSize: 11 }}>Forecast</button>}>
                    {alerts.length === 0 ? (
                        <EmptyNote text="No active risk alerts." />
                    ) : (
                        <div className="space-y-2">
                            {alerts.slice(0, 6).map(a => (
                                <div key={a.id} className="flex items-center justify-between gap-3 px-3 py-2.5 rounded"
                                     style={{ background: 'var(--bg-elevated)', border: '1px solid var(--border)' }}>
                                    <div style={{ minWidth: 0 }}>
                                        <div style={{ fontSize: 12.5, fontWeight: 500, color: 'var(--text-primary)' }}>
                                            {a.district} — {a.risk_level} risk
                                        </div>
                                        <div style={{ fontSize: 11, color: 'var(--text-muted)', marginTop: 1 }}>
                                            Score {Math.round((Number(a.risk_score) || 0) * 100)}% · {new Date(a.created_at).toLocaleDateString()}
                                        </div>
                                    </div>
                                    <button
                                        onClick={() => resolveAlert(a.id)}
                                        disabled={busy === `alert-${a.id}`}
                                        className="sp-btn-secondary"
                                        style={{ padding: '5px 12px', fontSize: 11, flexShrink: 0 }}
                                    >
                                        {busy === `alert-${a.id}`
                                            ? <Loader2 size={12} className="animate-spin" />
                                            : <Check size={12} />}
                                        Acknowledge
                                    </button>
                                </div>
                            ))}
                        </div>
                    )}
                </Panel>

                {/* Cases to close */}
                <Panel title="Cases Ready To Close" icon={Briefcase}
                    action={<button onClick={() => navigate('/cases')} className="sp-btn-ghost" style={{ padding: '4px 10px', fontSize: 11 }}>Cases</button>}>
                    {closableCases.length === 0 ? (
                        <EmptyNote text="No case is awaiting sign-off." />
                    ) : (
                        <div className="space-y-2">
                            {closableCases.slice(0, 6).map(c => (
                                <div key={c.id} className="flex items-center justify-between gap-3 px-3 py-2.5 rounded"
                                     style={{ background: 'var(--bg-elevated)', border: '1px solid var(--border)' }}>
                                    <div style={{ minWidth: 0 }}>
                                        <div style={{ fontSize: 12.5, fontWeight: 500, color: 'var(--text-primary)' }}>{c.title}</div>
                                        <div style={{ fontSize: 11, color: 'var(--text-muted)', marginTop: 1 }}>
                                            {c.case_id} · {c.status}
                                        </div>
                                    </div>
                                    <div className="flex items-center gap-2 flex-shrink-0">
                                        <button onClick={() => navigate(`/cases/${c.id}`)} className="sp-btn-ghost" style={{ padding: '5px 10px', fontSize: 11 }}>
                                            Review
                                        </button>
                                        <button
                                            onClick={() => closeCase(c.id)}
                                            disabled={busy === `case-${c.id}`}
                                            className="sp-btn-primary"
                                            style={{ padding: '5px 12px', fontSize: 11 }}
                                        >
                                            {busy === `case-${c.id}` ? <Loader2 size={12} className="animate-spin" /> : <Check size={12} />}
                                            Close
                                        </button>
                                    </div>
                                </div>
                            ))}
                        </div>
                    )}
                </Panel>

                {/* Field units */}
                <Panel title="Field Units Live" icon={MapPin}
                    action={<button onClick={() => navigate('/operations')} className="sp-btn-ghost" style={{ padding: '4px 10px', fontSize: 11 }}>Live map</button>}>
                    {locations.length === 0 ? (
                        <EmptyNote text="No unit is currently reporting a position." />
                    ) : (
                        <div className="space-y-2">
                            {locations.slice(0, 8).map(l => (
                                <Row
                                    key={l.officer_id}
                                    primary={l.officer_name || `Officer #${l.officer_id}`}
                                    secondary={l.rank || l.badge_number || 'Field unit'}
                                    meta={new Date(l.recorded_at).toLocaleTimeString()}
                                    tag={
                                        <span className={l.status === 'emergency' ? 'badge-critical' : l.status === 'on_task' ? 'badge-low' : 'badge-neutral'}
                                              style={{ fontSize: 10, fontWeight: 700, padding: '2px 8px', borderRadius: 4 }}>
                                            {String(l.status || 'on_task').replace('_', ' ')}
                                        </span>
                                    }
                                />
                            ))}
                        </div>
                    )}
                </Panel>
            </div>
        </WorkspaceShell>
    );
}
