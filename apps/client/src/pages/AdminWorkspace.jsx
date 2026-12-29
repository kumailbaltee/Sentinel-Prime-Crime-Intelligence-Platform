import React, { useCallback, useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import WorkspaceShell, { StatTile, Panel, EmptyNote, QuickAction, Row } from '../components/dashboard/WorkspaceShell';
import adminService from '../services/adminService';
import auditService from '../services/auditService';
import { useAuth } from '../context/AuthContext';
import {
    Settings, Users, Activity, Server, ShieldCheck, KeyRound, ScrollText,
    UserPlus, CheckCircle2, XCircle, AlertTriangle, Mail, Clock, UserCheck
} from 'lucide-react';

const ROLE_ACCENT = {
    Admin: 'var(--danger)',
    Commander: 'var(--accent)',
    Analyst: 'var(--info)',
    Officer: 'var(--success)'
};

const ROLE_SUMMARY = {
    Admin: 'User account management and the records of registered users',
    Commander: 'Operational oversight, team coordination and resource monitoring',
    Analyst: 'Crime data analysis, forecasting and threat intelligence',
    Officer: 'Assigned cases, field operations and operational updates'
};

/**
 * Administrator workspace.
 *
 * The Admin role is responsible for user accounts and nothing else. This
 * screen therefore shows the register of registered accounts, their status
 * and their role, the audit trail of account activity, and the health of the
 * services that deliver one-time codes. It shows no cases, no intelligence,
 * no evidence and no field activity.
 */
export default function AdminWorkspace() {
    const { user } = useAuth();
    const [users, setUsers] = useState([]);
    const [health, setHealth] = useState(null);
    const [auditStats, setAuditStats] = useState(null);
    const [anomalies, setAnomalies] = useState(null);
    const [requests, setRequests] = useState({ requests: [], pending: 0 });
    const [loading, setLoading] = useState(true);
    const [error, setError] = useState('');

    const load = useCallback(async () => {
        setLoading(true);
        setError('');
        try {
            const [u, h, a, an, r] = await Promise.all([
                adminService.getUsers().catch(() => []),
                adminService.getSystemHealth().catch(() => null),
                auditService.stats().catch(() => null),
                auditService.anomalies({ hours: 168 }).catch(() => null),
                adminService.getAccessRequests('pending').catch(() => ({ requests: [], pending: 0 }))
            ]);
            setUsers(u || []);
            setHealth(h);
            setAuditStats(a);
            setAnomalies(an);
            setRequests(r || { requests: [], pending: 0 });
        } catch (err) {
            setError(err.response?.data?.error || 'Could not load the administration workspace.');
        } finally {
            setLoading(false);
        }
    }, []);

    useEffect(() => { load(); }, [load]);

    const byRole = users.reduce((acc, u) => {
        acc[u.role] = (acc[u.role] || 0) + 1;
        return acc;
    }, {});
    const pending = users.filter(u => u.is_verified === false).length;
    const awaitingApproval = requests.pending || 0;

    return (
        <WorkspaceShell
            icon={Settings}
            title="ACCOUNT ADMINISTRATION"
            subtitle={`Registered accounts, their status and their access — ${user?.name}`}
            accent="var(--danger)"
            onRefresh={load}
            refreshing={loading}
            loading={false}
            error={error}
        >
            {/* Quick actions */}
            <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-4 gap-3 mb-5">
                <QuickAction to="/admin/requests" label="Review access requests" icon={UserCheck}
                    description={`${awaitingApproval} request${awaitingApproval === 1 ? '' : 's'} waiting for a decision`} color="var(--warning)" />
                <QuickAction to="/admin/users" label="Manage accounts" icon={UserPlus}
                    description="Create accounts, change roles and enable or disable access" color="var(--accent)" />
                <QuickAction to="/permissions" label="Access control matrix" icon={KeyRound}
                    description="Review what each role may do" color="var(--info)" />
                <QuickAction to="/audit" label="Account audit trail" icon={ScrollText}
                    description="Every change made to a registered account" color="var(--purple)" />
            </div>

            {/* Tiles */}
            <div className="grid grid-cols-2 lg:grid-cols-4 gap-4 mb-5">
                <StatTile label="Registered Accounts" value={users.length} icon={Users}
                    sub={`${byRole.Admin || 0} admin · ${byRole.Commander || 0} commander · ${byRole.Analyst || 0} analyst · ${byRole.Officer || 0} officer`}
                    color="var(--accent)" onClick={() => {}} />
                <StatTile label="Awaiting Approval" value={awaitingApproval} icon={UserCheck}
                    sub="access requests to review" color="var(--warning)" />
                <StatTile label="Pending Verification" value={pending} icon={Mail}
                    sub="awaiting the emailed code" color="var(--info)" />
                <StatTile label="Audit Events (24h)" value={auditStats?.events_last_24h ?? 0} icon={Activity}
                    sub="recorded across the platform" color="var(--purple)" />
            </div>

            <div className="grid grid-cols-1 lg:grid-cols-2 gap-4">
                {/* The register of registered users */}
                <Panel title="Registered Accounts" icon={Users}
                    action={<button onClick={() => {}} className="sp-btn-ghost" style={{ padding: '4px 10px', fontSize: 11 }}>Manage</button>}>
                    {users.length === 0 ? (
                        <EmptyNote text="No accounts are registered yet." />
                    ) : (
                        <div className="space-y-2">
                            {users.map(u => (
                                <Row
                                    key={u.id}
                                    primary={u.name}
                                    secondary={`${u.email}${u.badge_number ? ` · ${u.badge_number}` : ''}${u.rank ? ` · ${u.rank}` : ''}`}
                                    meta={u.last_login ? `last seen ${new Date(u.last_login).toLocaleDateString()}` : 'never signed in'}
                                    tag={
                                        <span className="flex items-center gap-2">
                                            {u.approval_status === 'pending' && (
                                                <span
                                                    className="badge-high"
                                                    style={{ fontSize: 10, fontWeight: 700, padding: '2px 8px', borderRadius: 4 }}
                                                >
                                                    awaiting approval
                                                </span>
                                            )}
                                            <span
                                                style={{
                                                    fontSize: 10, fontWeight: 700, padding: '2px 8px', borderRadius: 4,
                                                    background: 'var(--bg-card)',
                                                    border: `1px solid ${ROLE_ACCENT[u.role] || 'var(--border)'}`,
                                                    color: ROLE_ACCENT[u.role] || 'var(--text-muted)'
                                                }}
                                            >
                                                {u.approval_status === 'pending' && u.requested_role
                                                    ? `${u.requested_role} (requested)`
                                                    : u.role}
                                            </span>
                                        </span>
                                    }
                                />
                            ))}
                        </div>
                    )}
                </Panel>

                {/* Role responsibilities */}
                <Panel title="Role Responsibilities" icon={ShieldCheck}>
                    <div className="space-y-2">
                        {Object.entries(ROLE_SUMMARY).map(([role, summary]) => (
                            <div key={role} className="px-3 py-2.5 rounded"
                                 style={{ background: 'var(--bg-elevated)', border: '1px solid var(--border)' }}>
                                <div className="flex items-center justify-between">
                                    <span style={{ fontSize: 12.5, fontWeight: 700, color: ROLE_ACCENT[role] }}>{role}</span>
                                    <span style={{ fontSize: 10, color: 'var(--text-muted)' }}>
                                        {byRole[role] || 0} account{(byRole[role] || 0) === 1 ? '' : 's'}
                                    </span>
                                </div>
                                <div style={{ fontSize: 11, color: 'var(--text-muted)', marginTop: 3 }}>{summary}</div>
                            </div>
                        ))}
                    </div>
                </Panel>

                {/* Service health — needed to know codes are being delivered */}
                <Panel title="Service Health" icon={Server}>
                    {!health ? (
                        <EmptyNote text="The health check has not completed." />
                    ) : (
                        <>
                            <div className="space-y-2">
                                {Object.entries(health.services || {}).map(([name, s]) => (
                                    <div key={name} className="flex items-center justify-between gap-3 px-3 py-2.5 rounded"
                                         style={{ background: 'var(--bg-elevated)', border: '1px solid var(--border)' }}>
                                        <div style={{ minWidth: 0 }}>
                                            <div style={{ fontSize: 12.5, fontWeight: 500, color: 'var(--text-primary)', textTransform: 'capitalize' }}>
                                                {name.replace('_', ' ')}
                                            </div>
                                            {s.error && (
                                                <div style={{ fontSize: 10.5, color: 'var(--danger)', marginTop: 1 }}>{s.error}</div>
                                            )}
                                        </div>
                                        <div className="flex items-center gap-2 flex-shrink-0">
                                            {s.latency_ms !== undefined && (
                                                <span style={{ fontSize: 10, color: 'var(--text-muted)', fontFamily: 'monospace' }}>{s.latency_ms} ms</span>
                                            )}
                                            {s.status === 'up'
                                                ? <span className="badge-low" style={{ fontSize: 10, fontWeight: 700, padding: '2px 8px', borderRadius: 4, display: 'inline-flex', alignItems: 'center', gap: 4 }}>
                                                    <CheckCircle2 size={10} /> up
                                                </span>
                                                : <span className="badge-critical" style={{ fontSize: 10, fontWeight: 700, padding: '2px 8px', borderRadius: 4, display: 'inline-flex', alignItems: 'center', gap: 4 }}>
                                                    <XCircle size={10} /> {s.status}
                                                </span>}
                                        </div>
                                    </div>
                                ))}
                            </div>
                            {health.accounts && (
                                <div className="grid grid-cols-2 gap-3 mt-3">
                                    <Metric label="Total Accounts" value={health.accounts.total} />
                                    <Metric label="Active" value={health.accounts.active} />
                                    <Metric label="Verified" value={health.accounts.verified} />
                                    <Metric label="Locked" value={health.accounts.locked} />
                                </div>
                            )}
                        </>
                    )}
                </Panel>

                {/* Anomalies */}
                <Panel title="Login Anomalies" icon={AlertTriangle}
                    action={<button onClick={() => {}} className="sp-btn-ghost" style={{ padding: '4px 10px', fontSize: 11 }}>Audit log</button>}>
                    {!anomalies ? (
                        <EmptyNote text="The anomaly report has not completed." />
                    ) : anomalies.data.length === 0 ? (
                        <EmptyNote text="No anomalies detected in the last 7 days." />
                    ) : (
                        <div className="space-y-2">
                            {anomalies.data.slice(0, 6).map(a => (
                                <div key={a.id} className="px-3 py-2.5 rounded"
                                     style={{ background: 'var(--bg-elevated)', border: '1px solid var(--border)' }}>
                                    <div className="flex items-center justify-between">
                                        <span style={{ fontSize: 12.5, fontWeight: 500, color: 'var(--text-primary)' }}>
                                            {a.user_name || 'Unknown account'}
                                        </span>
                                        <span className={a.severity === 'high' ? 'badge-critical' : a.severity === 'medium' ? 'badge-medium' : 'badge-neutral'}
                                              style={{ fontSize: 10, fontWeight: 700, padding: '2px 8px', borderRadius: 4 }}>
                                            {a.severity}
                                        </span>
                                    </div>
                                    <div style={{ fontSize: 11, color: 'var(--text-muted)', marginTop: 3 }}>
                                        {a.ip_address} · {new Date(a.timestamp).toLocaleString()}
                                    </div>
                                    {a.findings.map((f, i) => (
                                        <div key={i} style={{ fontSize: 11, color: 'var(--text-secondary)', marginTop: 2 }}>
                                            • {f.detail}
                                        </div>
                                    ))}
                                </div>
                            ))}
                        </div>
                    )}
                </Panel>
            </div>
        </WorkspaceShell>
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
