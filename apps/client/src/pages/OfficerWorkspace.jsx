import React, { useCallback, useEffect, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import WorkspaceShell, { StatTile, Panel, EmptyNote, QuickAction, Row } from '../components/dashboard/WorkspaceShell';
import caseService from '../services/caseService';
import vaultService from '../services/vaultService';
import operationsService from '../services/operationsService';
import auditService from '../services/auditService';
import { useAuth } from '../context/AuthContext';
import {
    HardHat, Briefcase, FolderLock, Radio, Plus, Upload, Navigation,
    ClipboardList, FileText, Activity, MapPin, ShieldCheck
} from 'lucide-react';

const fmtBytes = (bytes) => {
    const n = Number(bytes || 0);
    if (!n) return '0 KB';
    const units = ['B', 'KB', 'MB', 'GB'];
    let i = 0, v = n;
    while (v >= 1024 && i < units.length - 1) { v /= 1024; i++; }
    return `${v.toFixed(i === 0 ? 0 : 1)} ${units[i]}`;
};

/**
 * Officer workspace.
 *
 * A field officer's own working picture: the cases assigned to them, the
 * operations they are deployed to, the evidence they have submitted and
 * their own action trail — with the three things they do most (register a
 * FIR, upload evidence, transmit a position) one click away.
 */
export default function OfficerWorkspace() {
    const { user } = useAuth();
    const navigate = useNavigate();

    const [cases, setCases] = useState([]);
    const [myFIRs, setMyFIRs] = useState({ data: [], total: 0 });
    const [evidence, setEvidence] = useState({ data: [], total: 0, total_size_bytes: 0 });
    const [deployments, setDeployments] = useState({ data: [], total: 0, active: 0, last_known_position: null });
    const [activity, setActivity] = useState({ actions: [], by_action: [] });
    const [loading, setLoading] = useState(true);
    const [error, setError] = useState('');

    const load = useCallback(async () => {
        setLoading(true);
        setError('');
        try {
            const [c, f, v, d, a] = await Promise.all([
                caseService.getCases({ assigned_officer_id: user.id, limit: 20 }).catch(() => ({ data: [] })),
                caseService.getMyFIRs({ limit: 6 }).catch(() => ({ data: [], total: 0 })),
                vaultService.mine().catch(() => ({ data: [], total: 0, total_size_bytes: 0 })),
                operationsService.myDeployments().catch(() => ({ data: [], total: 0, active: 0 })),
                auditService.myActivity().catch(() => ({ actions: [], by_action: [] }))
            ]);
            setCases(c.data || []);
            setMyFIRs(f);
            setEvidence(v);
            setDeployments(d);
            setActivity(a);
        } catch (err) {
            setError(err.response?.data?.error || 'Could not load your workbench.');
        } finally {
            setLoading(false);
        }
    }, [user.id]);

    useEffect(() => { load(); }, [load]);

    const openCases = cases.filter(c => c.status !== 'Closed');
    const closedCases = cases.filter(c => c.status === 'Closed');

    return (
        <WorkspaceShell
            icon={HardHat}
            title="FIELD WORKBENCH"
            subtitle={`Your assigned work, operations and submissions — ${user?.name}`}
            accent="var(--success)"
            onRefresh={load}
            refreshing={loading}
            loading={false}
            error={error}
        >
            {/* Quick actions */}
            <div className="grid grid-cols-1 md:grid-cols-4 gap-3 mb-5">
                <QuickAction to="/cases" label="Register a FIR" icon={Plus}
                    description="Log a new incident and open an investigation" color="var(--accent)" />
                <QuickAction to="/my-firs" label="My Registered FIRs" icon={FileText}
                    description="Re-open, edit or withdraw the FIRs you filed" color="var(--purple)" />
                <QuickAction to="/vault" label="Upload evidence" icon={Upload}
                    description="Seal a document, photograph or footage in the vault" color="var(--info)" />
                <QuickAction to="/operations" label="Transmit my position" icon={Navigation}
                    description="Send live coordinates to the command centre" color="var(--success)" />
            </div>

            {/* Tiles */}
            <div className="grid grid-cols-2 lg:grid-cols-5 gap-4 mb-5">
                <StatTile label="My Open Cases" value={openCases.length} icon={Briefcase}
                    sub={`${closedCases.length} closed`} color="var(--accent)"
                    onClick={() => navigate('/cases')} />
                <StatTile label="My Registered FIRs" value={myFIRs.total} icon={FileText}
                    sub="filed by you" color="var(--purple)"
                    onClick={() => navigate('/my-firs')} />
                <StatTile label="My Deployments" value={deployments.active} icon={Radio}
                    sub={`${deployments.total} assigned in total`} color="var(--success)"
                    onClick={() => navigate('/operations')} />
                <StatTile label="Evidence Submitted" value={evidence.total} icon={FolderLock}
                    sub={fmtBytes(evidence.total_size_bytes)} color="var(--info)"
                    onClick={() => navigate('/vault')} />
                <StatTile label="Recorded Actions" value={activity.actions.length} icon={Activity}
                    sub="in your own action trail" color="var(--purple)" />
            </div>

            <div className="grid grid-cols-1 lg:grid-cols-2 gap-4">
                {/* My cases */}
                <Panel title="My Cases" icon={ClipboardList}
                    action={<button onClick={() => navigate('/cases')} className="sp-btn-ghost" style={{ padding: '4px 10px', fontSize: 11 }}>View all</button>}>
                    {cases.length === 0 ? (
                        <EmptyNote text="No cases are assigned to you yet."
                            action={<button onClick={() => navigate('/cases')} className="sp-btn-primary" style={{ padding: '6px 14px', fontSize: 12 }}>
                                <Plus size={13} /> Register a FIR
                            </button>} />
                    ) : (
                        <div className="space-y-2">
                            {cases.slice(0, 6).map(c => (
                                <Row
                                    key={c.id}
                                    primary={c.title}
                                    secondary={`${c.case_id} · ${c.crime_type || 'Unclassified'}${c.district ? ` · ${c.district}` : ''}`}
                                    tag={
                                        <span className={c.status === 'Closed' ? 'badge-inactive' : c.status === 'Active' ? 'badge-low' : 'badge-medium'}
                                              style={{ fontSize: 10, fontWeight: 700, padding: '2px 8px', borderRadius: 4 }}>
                                            {c.status}
                                        </span>
                                    }
                                    onClick={() => navigate(`/cases/${c.id}`)}
                                />
                            ))}
                        </div>
                    )}
                </Panel>

                {/* The FIRs this officer registered — kept in the database,
                    so they are still here after signing out and back in. */}
                <Panel title="My Registered FIRs" icon={FileText}
                    action={<button onClick={() => navigate('/my-firs')} className="sp-btn-ghost" style={{ padding: '4px 10px', fontSize: 11 }}>Open</button>}>
                    {myFIRs.data.length === 0 ? (
                        <EmptyNote text="You have not registered a FIR yet."
                            action={<button onClick={() => navigate('/cases')} className="sp-btn-primary" style={{ padding: '6px 14px', fontSize: 12 }}>
                                <Plus size={13} /> Register a FIR
                            </button>} />
                    ) : (
                        <div className="space-y-2">
                            {myFIRs.data.slice(0, 6).map(f => (
                                <Row
                                    key={f.id}
                                    primary={f.title}
                                    secondary={`${f.case_id} · ${f.crime_type || 'Unclassified'}${f.city ? ` · ${f.city}` : ''}`}
                                    tag={
                                        <span className={f.is_finalized ? 'badge-inactive' : 'badge-low'}
                                              style={{ fontSize: 10, fontWeight: 700, padding: '2px 8px', borderRadius: 4 }}>
                                            {f.status}
                                        </span>
                                    }
                                    onClick={() => navigate('/my-firs')}
                                />
                            ))}
                        </div>
                    )}
                </Panel>

                {/* My operations */}
                <Panel title="My Deployments" icon={Radio}
                    action={<button onClick={() => navigate('/operations')} className="sp-btn-ghost" style={{ padding: '4px 10px', fontSize: 11 }}>Open</button>}>
                    {deployments.data.length === 0 ? (
                        <EmptyNote text="You are not currently deployed to any operation." />
                    ) : (
                        <>
                            <div className="space-y-2">
                                {deployments.data.slice(0, 5).map(d => (
                                    <Row
                                        key={d.id}
                                        primary={d.mission_title}
                                        secondary={`${d.mission_code} · ${d.role}`}
                                        meta={d.district || d.location_name || ''}
                                        tag={
                                            <span className={d.status === 'deployed' ? 'badge-low' : 'badge-neutral'}
                                                  style={{ fontSize: 10, fontWeight: 700, padding: '2px 8px', borderRadius: 4 }}>
                                                {d.status}
                                            </span>
                                        }
                                    />
                                ))}
                            </div>
                            {deployments.last_known_position && (
                                <div style={{ marginTop: 12, padding: '10px 12px', background: 'var(--accent-soft)', border: '1px solid var(--accent-border)', borderRadius: 8 }}>
                                    <div style={{ fontSize: 11, fontWeight: 700, color: 'var(--accent)', display: 'flex', alignItems: 'center', gap: 5 }}>
                                        <MapPin size={12} /> LAST REPORTED POSITION
                                    </div>
                                    <div style={{ fontSize: 12, color: 'var(--text-primary)', marginTop: 3, fontFamily: 'monospace' }}>
                                        {deployments.last_known_position.latitude}, {deployments.last_known_position.longitude}
                                    </div>
                                    <div style={{ fontSize: 10, color: 'var(--text-muted)', marginTop: 2 }}>
                                        {new Date(deployments.last_known_position.recorded_at).toLocaleString()}
                                    </div>
                                </div>
                            )}
                        </>
                    )}
                </Panel>

                {/* My evidence */}
                <Panel title="My Evidence Submissions" icon={ShieldCheck}
                    action={<button onClick={() => navigate('/vault')} className="sp-btn-ghost" style={{ padding: '4px 10px', fontSize: 11 }}>Vault</button>}>
                    {evidence.data.length === 0 ? (
                        <EmptyNote text="You have not submitted any evidence yet."
                            action={<button onClick={() => navigate('/vault')} className="sp-btn-primary" style={{ padding: '6px 14px', fontSize: 12 }}>
                                <Upload size={13} /> Upload evidence
                            </button>} />
                    ) : (
                        <div className="space-y-2">
                            {evidence.data.slice(0, 6).map(ev => (
                                <Row
                                    key={ev.id}
                                    primary={ev.title}
                                    secondary={`${ev.evidence_number} · ${ev.category}`}
                                    meta={fmtBytes(ev.file_size)}
                                    tag={
                                        <span className="badge-accent" style={{ fontSize: 10, fontWeight: 700, padding: '2px 8px', borderRadius: 4 }}>
                                            {ev.custody_status}
                                        </span>
                                    }
                                    onClick={() => navigate('/vault')}
                                />
                            ))}
                        </div>
                    )}
                </Panel>

                {/* My activity */}
                <Panel title="My Action Trail" icon={FileText}>
                    {activity.actions.length === 0 ? (
                        <EmptyNote text="No recorded actions yet." />
                    ) : (
                        <div className="space-y-1.5">
                            {activity.actions.slice(0, 8).map((a, i) => (
                                <div key={a.id || i} className="flex items-center justify-between gap-3" style={{ fontSize: 12 }}>
                                    <span style={{ color: 'var(--text-primary)' }}>{a.action.replace(/_/g, ' ').toLowerCase()}</span>
                                    <span style={{ color: 'var(--text-muted)', fontSize: 10, fontFamily: 'monospace' }}>{a.table_name}</span>
                                    <span style={{ color: 'var(--text-muted)', fontSize: 10, whiteSpace: 'nowrap' }}>
                                        {new Date(a.timestamp).toLocaleDateString()}
                                    </span>
                                </div>
                            ))}
                        </div>
                    )}
                </Panel>
            </div>
        </WorkspaceShell>
    );
}
