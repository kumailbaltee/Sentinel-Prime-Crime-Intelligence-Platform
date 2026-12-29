import React, { useEffect, useState } from 'react';
import profilerService from '../services/profilerService';
import Sidebar from '../components/dashboard/Sidebar';
import Navbar from '../components/dashboard/Navbar';
import { useAuth } from '../context/AuthContext';
import { ShieldAlert, CheckCircle, Download } from 'lucide-react';

export default function WatchlistPage() {
    const [watchlist, setWatchlist] = useState([]);
    const [status, setStatus] = useState('active');
    const [loading, setLoading] = useState(true);
    const { user } = useAuth();
    const canResolve = user && ['Analyst', 'Commander', 'Admin'].includes(user.role);

    const load = async () => {
        setLoading(true);
        try {
            const data = await profilerService.getWatchlist({ status });
            setWatchlist(data);
        } catch (err) { console.error(err); }
        finally { setLoading(false); }
    };

    useEffect(() => { load(); }, [status]);

    const handleResolve = async (id) => {
        if (!window.confirm('Mark this watchlist entry as resolved?')) return;
        try {
            await profilerService.updateWatchlistStatus(id, 'resolved');
            load();
        } catch (err) { console.error(err); }
    };

    const handleExport = () => {
        const headers = ['Offender', 'CNIC', 'Risk Level', 'Reason', 'Added Date', 'Status'];
        const rows = watchlist.map(w => [
            `"${w.name}"`, w.cnic, `${w.risk_score} - ${w.risk_category}`,
            `"${w.reason}"`, new Date(w.added_at).toLocaleDateString(), w.status
        ]);
        const csvContent = "data:text/csv;charset=utf-8," + [headers.join(','), ...rows.map(r => r.join(','))].join('\n');
        const link = document.createElement("a");
        link.setAttribute("href", encodeURI(csvContent));
        link.setAttribute("download", `watchlist_export_${new Date().toISOString().split('T')[0]}.csv`);
        document.body.appendChild(link);
        link.click();
        document.body.removeChild(link);
    };

    const RISK_STYLE = {
        Critical: 'badge-critical',
        High:     'badge-high',
        Medium:   'badge-medium',
        Low:      'badge-low',
    };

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
                                <ShieldAlert size={16} style={{ color: 'var(--accent)' }} />
                                <h1
                                    className="font-display font-bold"
                                    style={{ fontSize: 18, color: 'var(--text-primary)', letterSpacing: '0.06em' }}
                                >
                                    CRIMINAL WATCHLIST
                                </h1>
                            </div>
                            <p style={{ fontSize: 12, color: 'var(--text-muted)' }}>
                                High-risk offenders requiring active monitoring
                            </p>
                        </div>

                        <div className="flex items-center gap-2">
                            <button onClick={handleExport} className="sp-btn-ghost">
                                <Download size={13} /> Export CSV
                            </button>
                            <div
                                className="flex rounded overflow-hidden"
                                style={{ border: '1px solid var(--border)' }}
                            >
                                {['active', 'resolved'].map(s => (
                                    <button
                                        key={s}
                                        onClick={() => setStatus(s)}
                                        style={{
                                            padding: '7px 16px',
                                            fontSize: 12,
                                            fontWeight: 600,
                                            letterSpacing: '0.04em',
                                            textTransform: 'capitalize',
                                            background: status === s
                                                ? (s === 'active' ? 'var(--accent-soft)' : 'var(--bg-card-hover)')
                                                : 'transparent',
                                            color: status === s
                                                ? (s === 'active' ? 'var(--danger)' : 'var(--text-primary)')
                                                : 'var(--text-muted)',
                                            border: 'none',
                                            cursor: 'pointer',
                                            transition: 'all 0.2s',
                                        }}
                                    >
                                        {s}
                                    </button>
                                ))}
                            </div>
                        </div>
                    </div>

                    {/* Table */}
                    <div className="sp-card overflow-hidden">
                        <table className="sp-table">
                            <thead>
                                <tr>
                                    <th>Offender</th>
                                    <th>CNIC</th>
                                    <th>Risk Level</th>
                                    <th style={{ width: '30%' }}>Reason</th>
                                    <th>Added Date</th>
                                    <th style={{ textAlign: 'center' }}>Actions</th>
                                </tr>
                            </thead>
                            <tbody>
                                {loading ? (
                                    <tr>
                                        <td colSpan={6} style={{ textAlign: 'center', padding: '48px', color: 'var(--text-muted)' }}>
                                            <div className="skeleton" style={{ height: 12, width: 120, margin: '0 auto' }} />
                                        </td>
                                    </tr>
                                ) : watchlist.length === 0 ? (
                                    <tr>
                                        <td colSpan={6} style={{ textAlign: 'center', padding: '48px', color: 'var(--text-muted)', fontSize: 13 }}>
                                            No {status} watchlist entries found.
                                        </td>
                                    </tr>
                                ) : watchlist.map(w => (
                                    <tr key={w.id}>
                                        <td style={{ fontWeight: 600, color: 'var(--text-primary)' }}>{w.name}</td>
                                        <td style={{ fontFamily: 'monospace', color: 'var(--text-muted)', fontSize: 12 }}>{w.cnic}</td>
                                        <td>
                                            <span
                                                className={RISK_STYLE[w.risk_category] || 'badge-medium'}
                                                style={{ fontSize: 10, fontWeight: 700, padding: '3px 8px', borderRadius: 4, letterSpacing: '0.04em' }}
                                            >
                                                {w.risk_score} — {w.risk_category}
                                            </span>
                                        </td>
                                        <td style={{ color: 'var(--text-secondary)', fontSize: 12 }}>{w.reason}</td>
                                        <td style={{ color: 'var(--text-muted)', fontSize: 12 }}>{new Date(w.added_at).toLocaleDateString()}</td>
                                        <td style={{ textAlign: 'center' }}>
                                            {w.status === 'active' && canResolve ? (
                                                <button
                                                    onClick={() => handleResolve(w.id)}
                                                    title="Mark as Resolved"
                                                    style={{ color: 'var(--text-muted)', background: 'none', border: 'none', cursor: 'pointer', padding: 4 }}
                                                    onMouseEnter={e => e.currentTarget.style.color = 'var(--success)'}
                                                    onMouseLeave={e => e.currentTarget.style.color = 'var(--text-muted)'}
                                                >
                                                    <CheckCircle size={16} />
                                                </button>
                                            ) : w.status === 'resolved' ? (
                                                <span style={{ fontSize: 11, color: 'var(--success)', fontWeight: 600 }}>Resolved</span>
                                            ) : (
                                                <span style={{ color: 'var(--text-muted)' }}>—</span>
                                            )}
                                        </td>
                                    </tr>
                                ))}
                            </tbody>
                        </table>
                    </div>
                </main>
            </div>
        </div>
    );
}
