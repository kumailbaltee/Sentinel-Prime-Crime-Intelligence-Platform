import React, { useCallback, useEffect, useState } from 'react';
import Sidebar from '../components/dashboard/Sidebar';
import Navbar from '../components/dashboard/Navbar';
import adminService from '../services/adminService';
import {
    UserCheck, UserX, Clock, Mail, Shield, Loader2,
    AlertCircle, Inbox, MapPin, Hash, CheckCircle2
} from 'lucide-react';

const ROLE_ACCENT = {
    Admin: 'var(--accent)',
    Commander: 'var(--warning)',
    Analyst: 'var(--teal)',
    Officer: 'var(--success)'
};

/**
 * The access-request queue.
 *
 * Every account registered from the public sign-up screen lands here. The
 * administrator grants the requested role or refuses the account; the API
 * enforces that only an account holding `users.approve` may reach this
 * screen at all.
 */
export default function AccessRequestsPage() {
    const [data, setData] = useState({ requests: [], counts: {}, pending: 0 });
    const [filter, setFilter] = useState('pending');
    const [loading, setLoading] = useState(true);
    const [working, setWorking] = useState(null);
    const [error, setError] = useState(null);
    const [successMsg, setSuccessMsg] = useState(null);
    const [note, setNote] = useState({});

    const load = useCallback(async () => {
        setLoading(true);
        try {
            const res = await adminService.getAccessRequests(filter);
            setData(res);
            setError(null);
        } catch (err) {
            setError(err.response?.data?.error || 'Could not load the access requests.');
        } finally {
            setLoading(false);
        }
    }, [filter]);

    useEffect(() => { load(); }, [load]);

    useEffect(() => {
        if (successMsg) { const t = setTimeout(() => setSuccessMsg(null), 5000); return () => clearTimeout(t); }
    }, [successMsg]);
    useEffect(() => {
        if (error) { const t = setTimeout(() => setError(null), 8000); return () => clearTimeout(t); }
    }, [error]);

    const decide = async (request, approve) => {
        setWorking(request.id);
        setError(null);
        try {
            const res = approve
                ? await adminService.approveRequest(request.id, note[request.id] || '')
                : await adminService.rejectRequest(request.id, note[request.id] || '');
            setSuccessMsg(res.message || (approve ? 'Access request approved.' : 'Access request refused.'));
            setNote(n => ({ ...n, [request.id]: '' }));
            load();
        } catch (err) {
            setError(err.response?.data?.error || err.message || 'Could not record the decision.');
        } finally {
            setWorking(null);
        }
    };

    const requests = data.requests || [];

    return (
        <div className="flex h-screen overflow-hidden" style={{ background: 'var(--bg-primary)' }}>
            <Sidebar />
            <div className="flex-1 flex flex-col min-w-0">
                <Navbar />
                <main className="flex-1 overflow-y-auto custom-scrollbar" style={{ padding: '24px' }}>

                    {/* Header */}
                    <div className="flex flex-wrap items-start justify-between gap-4 mb-6">
                        <div>
                            <div className="flex items-center gap-2 mb-1">
                                <UserCheck size={16} style={{ color: 'var(--accent)' }} />
                                <h1
                                    className="font-display font-bold"
                                    style={{ fontSize: 18, color: 'var(--text-primary)', letterSpacing: '0.06em' }}
                                >
                                    ACCESS REQUESTS
                                </h1>
                                {data.pending > 0 && (
                                    <span
                                        className="badge-high"
                                        style={{ fontSize: 10, fontWeight: 700, padding: '2px 8px', borderRadius: 4 }}
                                    >
                                        {data.pending} waiting
                                    </span>
                                )}
                            </div>
                            <p style={{ fontSize: 12, color: 'var(--text-muted)' }}>
                                Accounts registered from the sign-up screen. Granting a request
                                gives the account exactly the role it asked for and nothing more.
                            </p>
                        </div>

                        <div className="flex items-center gap-2">
                            {['pending', 'approved', 'rejected', 'All'].map(f => (
                                <button
                                    key={f}
                                    onClick={() => setFilter(f)}
                                    className={f === filter ? 'sp-tab active' : 'sp-tab'}
                                    style={{ padding: '7px 12px', fontSize: 11 }}
                                >
                                    {f === 'All' ? 'All' : f.charAt(0).toUpperCase() + f.slice(1)}
                                    {f !== 'All' && data.counts?.[f] !== undefined && (
                                        <span style={{ marginLeft: 6, opacity: 0.7 }}>{data.counts[f]}</span>
                                    )}
                                </button>
                            ))}
                        </div>
                    </div>

                    {/* Alerts */}
                    {successMsg && (
                        <div className="alert-success mb-4 animate-fade-in">
                            <CheckCircle2 size={16} style={{ flexShrink: 0 }} />
                            {successMsg}
                        </div>
                    )}
                    {error && (
                        <div className="alert-error mb-4 animate-fade-in">
                            <AlertCircle size={16} style={{ flexShrink: 0 }} />
                            {error}
                        </div>
                    )}

                    {/* The queue */}
                    <div className="sp-card overflow-hidden">
                        {loading ? (
                            <div className="flex flex-col items-center justify-center py-16 gap-3">
                                <Loader2 size={28} style={{ color: 'var(--accent)' }} className="animate-spin" />
                                <span style={{ fontSize: 12, color: 'var(--text-muted)' }}>Loading the queue…</span>
                            </div>
                        ) : requests.length === 0 ? (
                            <div className="flex flex-col items-center justify-center py-16">
                                <Inbox size={40} style={{ color: 'var(--text-muted)', marginBottom: 8 }} />
                                <span style={{ fontSize: 13, color: 'var(--text-muted)' }}>
                                    {filter === 'pending'
                                        ? 'No access requests are waiting for review.'
                                        : `No ${filter} requests.`}
                                </span>
                            </div>
                        ) : (
                            <div>
                                {requests.map(r => {
                                    const accent = ROLE_ACCENT[r.requested_role] || 'var(--accent)';
                                    const isPending = r.status === 'pending';
                                    return (
                                        <div key={r.id} style={{ padding: '18px 20px', borderBottom: '1px solid var(--border)' }}>
                                            <div className="flex flex-wrap items-start justify-between gap-4">
                                                {/* Who and what */}
                                                <div className="flex items-start gap-3" style={{ minWidth: 0 }}>
                                                    <div
                                                        className="flex items-center justify-center font-bold flex-shrink-0"
                                                        style={{
                                                            width: 38, height: 38,
                                                            background: 'var(--accent-soft)',
                                                            border: '1px solid var(--accent-border)',
                                                            borderRadius: '50%',
                                                            fontSize: 14,
                                                            color: 'var(--accent)'
                                                        }}
                                                    >
                                                        {r.name?.charAt(0)?.toUpperCase()}
                                                    </div>
                                                    <div style={{ minWidth: 0 }}>
                                                        <div className="flex flex-wrap items-center gap-2">
                                                            <span style={{ fontSize: 14, fontWeight: 700, color: 'var(--text-primary)' }}>
                                                                {r.name}
                                                            </span>
                                                            <span
                                                                className="inline-flex items-center gap-1"
                                                                style={{
                                                                    fontSize: 10, fontWeight: 700, padding: '2px 8px', borderRadius: 4,
                                                                    background: 'var(--bg-elevated)', border: `1px solid ${accent}55`, color: accent
                                                                }}
                                                            >
                                                                <Shield size={10} /> {r.requested_role}
                                                            </span>
                                                            {!isPending && (
                                                                <span
                                                                    className={r.status === 'approved' ? 'badge-low' : 'badge-critical'}
                                                                    style={{ fontSize: 10, fontWeight: 700, padding: '2px 8px', borderRadius: 4 }}
                                                                >
                                                                    {r.status}
                                                                </span>
                                                            )}
                                                        </div>

                                                        <div
                                                            className="flex flex-wrap items-center gap-x-4 gap-y-1"
                                                            style={{ fontSize: 12, color: 'var(--text-muted)', marginTop: 5 }}
                                                        >
                                                            <span className="inline-flex items-center gap-1.5">
                                                                <Mail size={11} /> {r.email}
                                                            </span>
                                                            {r.rank && <span>{r.rank}</span>}
                                                            {r.badge_number && (
                                                                <span className="inline-flex items-center gap-1">
                                                                    <Hash size={10} /> {r.badge_number}
                                                                </span>
                                                            )}
                                                            {r.station && (
                                                                <span className="inline-flex items-center gap-1">
                                                                    <MapPin size={10} /> {r.station}
                                                                </span>
                                                            )}
                                                            <span className="inline-flex items-center gap-1">
                                                                <Clock size={11} /> {new Date(r.created_at).toLocaleString()}
                                                            </span>
                                                        </div>

                                                        {!r.is_verified && (
                                                            <div style={{ fontSize: 11.5, color: 'var(--warning)', marginTop: 5 }}>
                                                The address has not been confirmed yet — this account cannot be approved until the emailed code has been entered.
                                            </div>
                                        )}

                                                        {r.review_note && (
                                                            <div style={{ fontSize: 11.5, color: 'var(--text-secondary)', marginTop: 5 }}>
                                                                Note: {r.review_note}
                                                                {r.reviewer_name ? ` — ${r.reviewer_name}` : ''}
                                                            </div>
                                                        )}
                                                    </div>
                                                </div>

                                                {/* The decision */}
                                                {isPending && (
                                                    <div className="flex flex-col items-end gap-2" style={{ flexShrink: 0 }}>
                                                        <input
                                                            className="sp-input"
                                                            style={{ width: 260, fontSize: 12 }}
                                                            placeholder="Optional note to the applicant"
                                                            value={note[r.id] || ''}
                                                            onChange={e => setNote(n => ({ ...n, [r.id]: e.target.value }))}
                                                        />
                                                        <div className="flex gap-2">
                                                            <button
                                                                onClick={() => decide(r, true)}
                                                                disabled={working === r.id || !r.is_verified}
                                                                className="sp-btn-primary"
                                                                style={{ fontSize: 12, padding: '7px 16px', opacity: (!r.is_verified || working === r.id) ? 0.55 : 1 }}
                                                                title={!r.is_verified ? 'The applicant has not confirmed their email address yet' : 'Grant the requested role'}
                                                            >
                                                                {working === r.id
                                                                    ? <Loader2 size={13} className="animate-spin" />
                                                                    : <UserCheck size={13} />} Approve
                                                            </button>
                                                            <button
                                                                onClick={() => decide(r, false)}
                                                                disabled={working === r.id}
                                                                className="sp-btn-ghost"
                                                                style={{ fontSize: 12, padding: '7px 16px', color: 'var(--danger)', borderColor: 'var(--danger-border)' }}
                                                            >
                                                                <UserX size={13} /> Refuse
                                                            </button>
                                                        </div>
                                                    </div>
                                                )}
                                            </div>
                                        </div>
                                    );
                                })}
                            </div>
                        )}
                    </div>

                    <p style={{ fontSize: 11, color: 'var(--text-muted)', marginTop: 14 }}>
                        Approving grants the account exactly the role it asked for and
                        nothing else. Refusing disables the account and clears its one-time
                        codes. Both decisions are written to the audit trail.
                    </p>
                </main>
            </div>
        </div>
    );
}
