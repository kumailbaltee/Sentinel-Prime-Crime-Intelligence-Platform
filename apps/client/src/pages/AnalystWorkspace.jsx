import React, { useCallback, useEffect, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import WorkspaceShell, { StatTile, Panel, EmptyNote, QuickAction, Row } from '../components/dashboard/WorkspaceShell';
import threatService from '../services/threatService';
import profilerService from '../services/profilerService';
import registryService from '../services/registryService';
import forecastService from '../services/forecastService';
import { useAuth } from '../context/AuthContext';
import {
    BrainCircuit, FileSearch, UserSearch, Database, TrendingUp,
    ScanSearch, Gauge, BarChart3, ArrowRight
} from 'lucide-react';

/**
 * Analyst workspace.
 *
 * The intelligence desk: the reports waiting to be classified, the offenders
 * still awaiting a risk score, the registry records that need enrichment, and
 * the live model metrics — with the four analysis tools one click away.
 */
export default function AnalystWorkspace() {
    const { user } = useAuth();
    const navigate = useNavigate();

    const [reports, setReports] = useState([]);
    const [offenders, setOffenders] = useState([]);
    const [watchlist, setWatchlist] = useState([]);
    const [criminals, setCriminals] = useState([]);
    const [metrics, setMetrics] = useState(null);
    const [loading, setLoading] = useState(true);
    const [error, setError] = useState('');

    const load = useCallback(async () => {
        setLoading(true);
        setError('');
        try {
            const [r, o, w, c, m] = await Promise.all([
                threatService.getReports({ limit: 100 }).catch(() => ({ data: [] })),
                profilerService.getOffenders({ limit: 100 }).catch(() => ({ data: [] })),
                profilerService.getWatchlist({ status: 'active' }).catch(() => []),
                registryService.getCriminals({ limit: 100 }).catch(() => ({ data: [] })),
                forecastService.getModelMetrics().catch(() => null)
            ]);
            setReports(r.data || []);
            setOffenders(o.data || []);
            setWatchlist(w || []);
            setCriminals(c.data || []);
            setMetrics(m);
        } catch (err) {
            setError(err.response?.data?.error || 'Could not load the analysis desk.');
        } finally {
            setLoading(false);
        }
    }, []);

    useEffect(() => { load(); }, [load]);

    const pendingReports = reports.filter(r => r.analysis_status === 'pending');
    const unscored = offenders.filter(o => o.risk_score === null || o.risk_score === undefined);

    return (
        <WorkspaceShell
            icon={BrainCircuit}
            title="INTELLIGENCE DESK"
            subtitle={`Reports to analyse, profiles to score and models to tune — ${user?.name}`}
            accent="var(--info)"
            onRefresh={load}
            refreshing={loading}
            loading={false}
            error={error}
        >
            {/* Quick actions */}
            <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-4 gap-3 mb-5">
                <QuickAction to="/threat" label="Analyse a report" icon={ScanSearch}
                    description="Submit intelligence for entity extraction and threat grading" color="var(--info)" />
                <QuickAction to="/profiler" label="Score an offender" icon={UserSearch}
                    description="Run the re-offence risk model against a subject's record" color="var(--purple)" />
                <QuickAction to="/forecast" label="Run a forecast" icon={TrendingUp}
                    description="Predict hotspot risk for a district and time window" color="var(--accent)" />
                <QuickAction to="/registry" label="Update the registry" icon={Database}
                    description="Enrich a criminal profile with arrests and convictions" color="var(--success)" />
            </div>

            {/* Tiles */}
            <div className="grid grid-cols-2 lg:grid-cols-4 gap-4 mb-5">
                <StatTile label="Reports To Analyse" value={pendingReports.length} icon={FileSearch}
                    sub={`${reports.length} reports in total`} color="var(--info)"
                    onClick={() => navigate('/threat')} />
                <StatTile label="Awaiting Risk Score" value={unscored.length} icon={UserSearch}
                    sub={`${offenders.length} offenders profiled`} color="var(--purple)"
                    onClick={() => navigate('/profiler')} />
                <StatTile label="Registry Records" value={criminals.length} icon={Database}
                    sub="criminal profiles held" color="var(--success)"
                    onClick={() => navigate('/registry')} />
                <StatTile label="Watchlisted" value={watchlist.length} icon={Gauge}
                    sub="high-risk subjects" color="var(--danger)"
                    onClick={() => navigate('/profiler/watchlist')} />
            </div>

            <div className="grid grid-cols-1 lg:grid-cols-2 gap-4">
                {/* Pending reports */}
                <Panel title="Reports Awaiting Analysis" icon={FileSearch}
                    action={<button onClick={() => navigate('/threat')} className="sp-btn-ghost" style={{ padding: '4px 10px', fontSize: 11 }}>Open desk</button>}>
                    {pendingReports.length === 0 ? (
                        <EmptyNote text={reports.length ? 'Every report has been classified.' : 'No intelligence reports have been submitted yet.'} />
                    ) : (
                        <div className="space-y-2">
                            {pendingReports.slice(0, 6).map(r => (
                                <Row
                                    key={r.id}
                                    primary={r.title}
                                    secondary={String(r.content || '').slice(0, 80)}
                                    meta={new Date(r.submitted_at).toLocaleDateString()}
                                    tag={
                                        <span className="badge-medium" style={{ fontSize: 10, fontWeight: 700, padding: '2px 8px', borderRadius: 4 }}>
                                            pending
                                        </span>
                                    }
                                    onClick={() => navigate('/threat')}
                                />
                            ))}
                        </div>
                    )}
                </Panel>

                {/* Unscored offenders */}
                <Panel title="Offenders Awaiting Risk Score" icon={UserSearch}
                    action={<button onClick={() => navigate('/profiler')} className="sp-btn-ghost" style={{ padding: '4px 10px', fontSize: 11 }}>Profiler</button>}>
                    {unscored.length === 0 ? (
                        <EmptyNote text={offenders.length ? 'Every offender carries a risk score.' : 'No offenders have been added to the profiler yet.'} />
                    ) : (
                        <div className="space-y-2">
                            {unscored.slice(0, 6).map(o => (
                                <Row
                                    key={o.id}
                                    primary={o.name}
                                    secondary={`${o.cnic || 'no CNIC'} · ${o.dob || 'no DOB'}`}
                                    tag={
                                        <span className="badge-neutral" style={{ fontSize: 10, fontWeight: 700, padding: '2px 8px', borderRadius: 4 }}>
                                            unscored
                                        </span>
                                    }
                                    onClick={() => navigate('/profiler')}
                                />
                            ))}
                        </div>
                    )}
                </Panel>

                {/* Model metrics */}
                <Panel title="Forecast Model Metrics" icon={BarChart3}
                    action={<button onClick={() => navigate('/forecast')} className="sp-btn-ghost" style={{ padding: '4px 10px', fontSize: 11 }}>Forecast</button>}>
                    {!metrics ? (
                        <EmptyNote text="Model metrics are published once the forecast model has been trained." />
                    ) : (
                        <>
                            <div className="grid grid-cols-2 gap-3">
                                <MetricBar label="Accuracy" value={metrics.accuracy} />
                                <MetricBar label="Precision" value={metrics.precision} />
                                <MetricBar label="Recall" value={metrics.recall} />
                                <MetricBar label="F1 Score" value={metrics.f1_score} />
                            </div>
                            {metrics.model_used && (
                                <p style={{ fontSize: 11, color: 'var(--text-muted)', marginTop: 12 }}>
                                    Model: <strong style={{ color: 'var(--text-secondary)' }}>{metrics.model_used}</strong>
                                    {metrics.training_samples ? ` · trained on ${metrics.training_samples} samples` : ''}
                                </p>
                            )}
                        </>
                    )}
                </Panel>

                {/* Watchlist */}
                <Panel title="High-Risk Watchlist" icon={Gauge}
                    action={<button onClick={() => navigate('/profiler/watchlist')} className="sp-btn-ghost" style={{ padding: '4px 10px', fontSize: 11 }}>Open</button>}>
                    {watchlist.length === 0 ? (
                        <EmptyNote text="No subjects are on the high-risk watchlist." />
                    ) : (
                        <div className="space-y-2">
                            {watchlist.slice(0, 6).map(w => (
                                <Row
                                    key={w.id}
                                    primary={w.name}
                                    secondary={w.reason || 'Added automatically by the risk model'}
                                    meta={w.risk_score !== null && w.risk_score !== undefined ? `score ${w.risk_score}` : ''}
                                    tag={
                                        <span className={(w.risk_category === 'Critical') ? 'badge-critical' : w.risk_category === 'High' ? 'badge-high' : 'badge-medium'}
                                              style={{ fontSize: 10, fontWeight: 700, padding: '2px 8px', borderRadius: 4 }}>
                                            {w.risk_category || 'High'}
                                        </span>
                                    }
                                    onClick={() => navigate('/profiler')}
                                />
                            ))}
                        </div>
                    )}
                </Panel>
            </div>
        </WorkspaceShell>
    );
}

function MetricBar({ label, value }) {
    const pct = Math.round((Number(value) || 0) * 100);
    const colour = pct >= 80 ? 'var(--success)' : pct >= 60 ? 'var(--info)' : pct >= 40 ? 'var(--warning)' : 'var(--danger)';
    return (
        <div>
            <div className="flex justify-between text-xs mb-1">
                <span style={{ color: 'var(--text-secondary)' }}>{label}</span>
                <span style={{ color: colour, fontWeight: 700, fontFamily: 'monospace' }}>{pct}%</span>
            </div>
            <div style={{ height: 6, background: 'var(--bg-muted)', borderRadius: 3, overflow: 'hidden' }}>
                <div style={{ width: `${pct}%`, height: '100%', background: colour, transition: 'width 0.4s ease' }} />
            </div>
        </div>
    );
}
