import React, { useCallback, useEffect, useMemo, useState } from 'react';
import Sidebar from '../components/dashboard/Sidebar';
import Navbar from '../components/dashboard/Navbar';
import vaultService, { saveBlob } from '../services/vaultService';
import { useAuth } from '../context/AuthContext';
import { useAccess } from '../components/auth/RoleRoute';
import {
    Shield, Plus, Search, RefreshCw, Loader2, FileText, CheckCircle2,
    XCircle, Download, Fingerprint, ArrowRightLeft, FileUp, Archive,
    Clock, FolderLock, AlertTriangle
} from 'lucide-react';

const CATEGORY_ICON = {
    'Photograph': '🖼', 'Video Footage': '🎥', 'Audio Recording': '🎙',
    'Document': '📄', 'CCTV Capture': '📹', 'Fingerprint Record': '☝',
    'Digital Forensics': '💾', 'Firearm Ballistics': '🔫', 'Physical Trace': '🧪',
    'Witness Statement': '🗣', 'General': '📦', 'Other': '📎'
};

const fmtBytes = (bytes) => {
    const n = Number(bytes || 0);
    if (!n) return '—';
    const units = ['B', 'KB', 'MB', 'GB'];
    let i = 0, v = n;
    while (v >= 1024 && i < units.length - 1) { v /= 1024; i++; }
    return `${v.toFixed(i === 0 ? 0 : 2)} ${units[i]}`;
};

const custodyBadge = (status) => {
    const map = {
        'In Vault': 'badge-accent',
        'Checked Out': 'badge-medium',
        'In Forensic Lab': 'badge-high',
        'Submitted to Court': 'badge-critical',
        'Released': 'badge-low',
        'Destroyed': 'badge-inactive'
    };
    return map[status] || 'badge-neutral';
};

export default function EvidenceVaultPage() {
    const { user } = useAuth();
    const { can } = useAccess();
    const [evidence, setEvidence] = useState([]);
    const [stats, setStats] = useState(null);
    const [options, setOptions] = useState({ officers: [], cases: [], categories: [], custody_statuses: [] });
    const [loading, setLoading] = useState(true);
    const [selected, setSelected] = useState(null);
    const [detail, setDetail] = useState(null);
    const [showUpload, setShowUpload] = useState(false);
    const [showTransfer, setShowTransfer] = useState(false);
    const [showVersion, setShowVersion] = useState(false);
    const [busy, setBusy] = useState(false);
    const [toast, setToast] = useState(null);
    const [filters, setFilters] = useState({ search: '', category: '', status: '' });

    // The permissions the API enforces for this role.
    const canUpload = can('vault.upload');
    const canVerify = can('vault.verify');
    const canTransfer = can('vault.transfer');
    const canArchive = can('vault.delete');

    const load = useCallback(async () => {
        setLoading(true);
        try {
            const [list, st, opts] = await Promise.all([
                vaultService.list({
                    search: filters.search || undefined,
                    category: filters.category || undefined,
                    status: filters.status || undefined
                }),
                vaultService.stats().catch(() => null),
                vaultService.options().catch(() => null)
            ]);
            setEvidence(list.data || []);
            if (st) setStats(st);
            if (opts) setOptions(opts);
        } catch (err) {
            console.error(err);
            setToast({ type: 'error', text: 'Failed to load the evidence vault.' });
        } finally {
            setLoading(false);
        }
    }, [filters]);

    useEffect(() => { load(); }, [load]);

    const openDetail = async (id) => {
        setSelected(id);
        setDetail(null);
        try {
            const data = await vaultService.get(id);
            setDetail(data);
        } catch (err) {
            setToast({ type: 'error', text: 'Could not load evidence details.' });
        }
    };

    const verify = async () => {
        if (!detail) return;
        setBusy(true);
        try {
            const result = await vaultService.verify(detail.evidence.id);
            setToast({
                type: result.is_intact ? 'success' : 'error',
                text: result.is_intact
                    ? 'Integrity verified — SHA-256 hash matches the sealed original.'
                    : 'INTEGRITY FAILURE — the stored file no longer matches its hash.'
            });
            await openDetail(detail.evidence.id);
        } catch (err) {
            setToast({ type: 'error', text: 'Verification failed.' });
        } finally {
            setBusy(false);
        }
    };

    const archive = async () => {
        if (!detail) return;
        // Archiving is a custody action, not a silent delete — say so before
        // it happens.
        const ok = window.confirm(
            `Archive ${detail.evidence.evidence_number}?\n\nThe item leaves the active vault but stays in the record and in the chain of custody.`
        );
        if (!ok) return;
        setBusy(true);
        try {
            await vaultService.remove(detail.evidence.id);
            setToast({ type: 'success', text: 'Evidence archived.' });
            setSelected(null);
            setDetail(null);
            load();
        } catch (err) {
            setToast({ type: 'error', text: 'Could not archive the evidence item.' });
        } finally {
            setBusy(false);
        }
    };

    // Downloads travel through the authenticated API — the vault refuses an
    // anonymous request, so a bare link would come back as a 401 page.
    const download = async () => {
        if (!detail) return;
        setBusy(true);
        try {
            const { blob, filename } = await vaultService.download(detail.evidence.id);
            saveBlob(blob, filename || detail.evidence.file_name || `evidence-${detail.evidence.id}`);
            setToast({ type: 'success', text: 'Evidence downloaded — the access is recorded in the chain of custody.' });
        } catch (err) {
            setToast({ type: 'error', text: 'Download refused — your role may not retrieve this item.' });
        } finally {
            setBusy(false);
        }
    };

    const downloadCertificate = async () => {
        if (!detail) return;
        setBusy(true);
        try {
            const { blob, filename } = await vaultService.certificate(detail.evidence.id);
            saveBlob(blob, filename || `certificate-${detail.evidence.evidence_number}.pdf`);
            setToast({ type: 'success', text: 'Forensic certificate exported as a PDF.' });
        } catch (err) {
            setToast({ type: 'error', text: 'The forensic certificate could not be generated.' });
        } finally {
            setBusy(false);
        }
    };

    const statCards = useMemo(() => {
        if (!stats) return [];
        return [
            { label: 'Evidence Items', value: stats.totalEvidence, icon: <FolderLock size={16} />, color: 'var(--accent)' },
            { label: 'Total Size', value: fmtBytes(stats.totalSizeBytes), icon: <FileText size={16} />, color: 'var(--info)' },
            { label: 'Hash Verified', value: stats.hashedItems, icon: <Fingerprint size={16} />, color: 'var(--success)' },
            { label: 'Custody Events', value: stats.custodyEvents ?? 0, icon: <Clock size={16} />, color: 'var(--warning)' }
        ];
    }, [stats]);

    return (
        <div className="flex h-screen overflow-hidden" style={{ background: 'var(--bg-primary)' }}>
            <Sidebar />
            <div className="flex-1 flex flex-col min-w-0">
                <Navbar />
                <main className="flex-1 overflow-y-auto custom-scrollbar" style={{ padding: '24px' }}>

                    {/* Header */}
                    <div className="flex items-start justify-between mb-6">
                        <div>
                            <div className="flex items-center gap-2 mb-1">
                                <Shield size={16} style={{ color: 'var(--accent)' }} />
                                <h1 className="font-display font-bold" style={{ fontSize: 18, color: 'var(--text-primary)', letterSpacing: '0.06em' }}>
                                    DIGITAL EVIDENCE VAULT
                                </h1>
                            </div>
                            <p style={{ fontSize: 12, color: 'var(--text-muted)' }}>
                                Tamper-evident evidence custody with SHA-256 integrity verification
                            </p>
                        </div>
                        <div className="flex items-center gap-2">
                            <button onClick={load} className="sp-btn-ghost" disabled={loading}>
                                {loading ? <Loader2 size={14} className="animate-spin" /> : <RefreshCw size={14} />} Refresh
                            </button>
                            {canUpload && (
                                <button onClick={() => setShowUpload(true)} className="sp-btn-primary">
                                    <Plus size={14} /> Acquire Evidence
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
                                    <div className="flex items-center justify-between mb-2">
                                        <span style={{ color: s.color }}>{s.icon}</span>
                                    </div>
                                    <div style={{ fontSize: 22, fontWeight: 800, color: 'var(--text-primary)', lineHeight: 1.1 }}>
                                        {s.value}
                                    </div>
                                    <div style={{ fontSize: 11, color: 'var(--text-muted)', letterSpacing: '0.04em', marginTop: 2 }}>
                                        {s.label}
                                    </div>
                                </div>
                            ))}
                    </div>

                    {/* Filters */}
                    <div className="sp-card mb-4" style={{ padding: '16px' }}>
                        <div className="flex flex-wrap gap-3 items-center">
                            <div className="relative flex-1" style={{ minWidth: 220 }}>
                                <Search size={13} style={{ position: 'absolute', left: 10, top: '50%', transform: 'translateY(-50%)', color: 'var(--text-muted)' }} />
                                <input
                                    className="sp-input"
                                    style={{ paddingLeft: 32 }}
                                    placeholder="Search by title, evidence number, tag or case..."
                                    value={filters.search}
                                    onChange={e => setFilters(f => ({ ...f, search: e.target.value }))}
                                />
                            </div>
                            <select className="sp-input" style={{ width: 'auto', minWidth: 170 }}
                                value={filters.category}
                                onChange={e => setFilters(f => ({ ...f, category: e.target.value }))}>
                                <option value="">All Categories</option>
                                {(options.categories || []).map(c => <option key={c} value={c}>{c}</option>)}
                            </select>
                            <select className="sp-input" style={{ width: 'auto', minWidth: 170 }}
                                value={filters.status}
                                onChange={e => setFilters(f => ({ ...f, status: e.target.value }))}>
                                <option value="">All Custody States</option>
                                {(options.custody_statuses || []).map(c => <option key={c} value={c}>{c}</option>)}
                            </select>
                        </div>
                    </div>

                    {/* Evidence table */}
                    <div className="sp-card" style={{ overflow: 'hidden' }}>
                        {loading ? (
                            <div className="flex items-center justify-center py-16" style={{ color: 'var(--text-muted)' }}>
                                <Loader2 size={22} className="animate-spin" />
                            </div>
                        ) : evidence.length === 0 ? (
                            <div className="sp-empty m-4">
                                <FolderLock size={26} />
                                <p>No evidence items match the current filters.</p>
                                <p style={{ fontSize: 11 }}>Acquire evidence to populate the vault.</p>
                            </div>
                        ) : (
                            <div className="overflow-x-auto">
                                <table className="sp-table">
                                    <thead>
                                        <tr>
                                            <th>Evidence No.</th>
                                            <th>Title</th>
                                            <th>Category</th>
                                            <th>Case</th>
                                            <th>Custody</th>
                                            <th>Size</th>
                                            <th>Acquired</th>
                                            <th></th>
                                        </tr>
                                    </thead>
                                    <tbody>
                                        {evidence.map(ev => (
                                            <tr key={ev.id}>
                                                <td>
                                                    <span style={{ fontFamily: 'monospace', fontSize: 11, fontWeight: 700, color: 'var(--accent)' }}>
                                                        {ev.evidence_number}
                                                    </span>
                                                </td>
                                                <td>
                                                    <div style={{ fontWeight: 500 }}>{ev.title}</div>
                                                    {ev.tags && (
                                                        <div style={{ fontSize: 11, color: 'var(--text-muted)' }}>{ev.tags}</div>
                                                    )}
                                                </td>
                                                <td>
                                                    <span style={{ fontSize: 12 }}>
                                                        {CATEGORY_ICON[ev.category] || '📦'} {ev.category}
                                                    </span>
                                                </td>
                                                <td style={{ fontSize: 12, color: 'var(--text-secondary)' }}>
                                                    {ev.case_number || '—'}
                                                </td>
                                                <td>
                                                    <span className={`${custodyBadge(ev.custody_status)}`} style={{ fontSize: 10, fontWeight: 700, padding: '2px 8px', borderRadius: 4 }}>
                                                        {ev.custody_status}
                                                    </span>
                                                </td>
                                                <td style={{ fontSize: 12 }}>{fmtBytes(ev.file_size)}</td>
                                                <td style={{ fontSize: 11, color: 'var(--text-muted)' }}>
                                                    {new Date(ev.uploaded_at).toLocaleDateString()}
                                                </td>
                                                <td>
                                                    <button onClick={() => openDetail(ev.id)} className="sp-btn-ghost" style={{ padding: '5px 12px' }}>
                                                        Inspect
                                                    </button>
                                                </td>
                                            </tr>
                                        ))}
                                    </tbody>
                                </table>
                            </div>
                        )}
                    </div>
                </main>
            </div>

            {/* ── Detail drawer ─────────────────────────────────────────── */}
            {selected && (
                <div className="sp-modal-overlay" onClick={() => { setSelected(null); setDetail(null); }}>
                    <div className="sp-modal sp-modal-lg" onClick={e => e.stopPropagation()}>
                        {!detail ? (
                            <div className="flex items-center justify-center py-16" style={{ color: 'var(--text-muted)' }}>
                                <Loader2 size={22} className="animate-spin" />
                            </div>
                        ) : (
                            <>
                                <div className="flex items-start justify-between" style={{ padding: '20px 24px 0' }}>
                                    <div>
                                        <div style={{ fontFamily: 'monospace', fontSize: 11, fontWeight: 700, color: 'var(--accent)' }}>
                                            {detail.evidence.evidence_number}
                                        </div>
                                        <h2 className="font-display font-bold" style={{ fontSize: 18, color: 'var(--text-primary)', marginTop: 2 }}>
                                            {detail.evidence.title}
                                        </h2>
                                        <p style={{ fontSize: 12, color: 'var(--text-muted)', marginTop: 2 }}>
                                            {detail.evidence.category}
                                            {detail.evidence.case_number ? ` · Case ${detail.evidence.case_number}` : ' · No case linked'}
                                        </p>
                                    </div>
                                    <button onClick={() => { setSelected(null); setDetail(null); }}
                                        style={{ background: 'none', border: 'none', cursor: 'pointer', color: 'var(--text-muted)' }}>
                                        <XCircle size={20} />
                                    </button>
                                </div>

                                {/* Action bar */}
                                <div className="flex flex-wrap gap-2" style={{ padding: '16px 24px' }}>
                                    {canVerify && (
                                        <button onClick={verify} className="sp-btn-primary" disabled={busy}>
                                            <Fingerprint size={14} /> Verify Integrity
                                        </button>
                                    )}
                                    {canTransfer && (
                                        <button onClick={() => setShowTransfer(true)} className="sp-btn-secondary">
                                            <ArrowRightLeft size={14} /> Transfer Custody
                                        </button>
                                    )}
                                    {canUpload && (
                                        <button onClick={() => setShowVersion(true)} className="sp-btn-secondary">
                                            <FileUp size={14} /> New Version
                                        </button>
                                    )}
                                    <button onClick={download} className="sp-btn-ghost" disabled={busy}>
                                        <Download size={14} /> Download
                                    </button>
                                    <button onClick={downloadCertificate} className="sp-btn-ghost" disabled={busy}>
                                        <FileText size={14} /> Certificate
                                    </button>
                                    {canArchive && (
                                        <button onClick={archive} className="sp-btn-danger" disabled={busy}>
                                            <Archive size={14} /> Archive
                                        </button>
                                    )}
                                </div>

                                <div style={{ padding: '0 24px 24px' }}>
                                    {/* Metadata */}
                                    <div className="sp-card" style={{ padding: '16px', marginBottom: '16px' }}>
                                        <h3 className="font-display font-bold" style={{ fontSize: 12, color: 'var(--text-secondary)', textTransform: 'uppercase', letterSpacing: '0.08em', marginBottom: 10 }}>
                                            Cryptographic Seal
                                        </h3>
                                        <div style={{ fontSize: 11, color: 'var(--text-muted)', wordBreak: 'break-all', fontFamily: 'monospace', background: 'var(--bg-elevated)', padding: '8px 10px', borderRadius: 6, border: '1px solid var(--border)' }}>
                                            {detail.evidence.file_hash || 'No hash recorded'}
                                        </div>
                                        <div className="grid grid-cols-2 md:grid-cols-4 gap-3 mt-3">
                                            <Meta label="Original File" value={detail.evidence.file_name} />
                                            <Meta label="Size" value={fmtBytes(detail.evidence.file_size)} />
                                            <Meta label="MIME Type" value={detail.evidence.file_type} />
                                            <Meta label="Custodian" value={detail.evidence.custodian_name || '—'} />
                                            <Meta label="Uploaded By" value={detail.evidence.uploader_name || '—'} />
                                            <Meta label="Acquired" value={new Date(detail.evidence.uploaded_at).toLocaleString()} />
                                            <Meta label="Version" value={`v${detail.evidence.version}`} />
                                            <Meta label="Custody Events" value={detail.chain_of_custody.length} />
                                        </div>
                                    </div>

                                    {/* Chain of custody */}
                                    <h3 className="font-display font-bold" style={{ fontSize: 12, color: 'var(--text-secondary)', textTransform: 'uppercase', letterSpacing: '0.08em', marginBottom: 10 }}>
                                        Chain of Custody
                                    </h3>
                                    {detail.chain_of_custody.length === 0 ? (
                                        <div className="sp-empty">No custody events recorded.</div>
                                    ) : (
                                        <div style={{ borderLeft: '2px solid var(--border)', paddingLeft: 16, marginLeft: 6 }}>
                                            {detail.chain_of_custody.map(event => (
                                                <div key={event.id} style={{ marginBottom: 14, position: 'relative' }}>
                                                    <span style={{
                                                        position: 'absolute', left: -23, top: 3,
                                                        width: 10, height: 10, borderRadius: '50%',
                                                        background: 'var(--accent)', border: '2px solid var(--bg-card)'
                                                    }} />
                                                    <div style={{ fontSize: 12, fontWeight: 700, color: 'var(--text-primary)' }}>
                                                        {event.action_type.replace(/_/g, ' ')}
                                                    </div>
                                                    <div style={{ fontSize: 11, color: 'var(--text-muted)' }}>
                                                        {new Date(event.timestamp).toLocaleString()}
                                                        {event.officer_name ? ` · ${event.officer_name}` : ''}
                                                        {event.recipient_name ? ` → ${event.recipient_name}` : ''}
                                                    </div>
                                                    {event.reason && (
                                                        <div style={{ fontSize: 11, color: 'var(--text-secondary)', marginTop: 2 }}>{event.reason}</div>
                                                    )}
                                                    {event.notes && (
                                                        <div style={{ fontSize: 11, color: 'var(--text-muted)', fontStyle: 'italic', marginTop: 2 }}>{event.notes}</div>
                                                    )}
                                                </div>
                                            ))}
                                        </div>
                                    )}

                                    {/* Versions */}
                                    {detail.versions.length > 1 && (
                                        <>
                                            <h3 className="font-display font-bold" style={{ fontSize: 12, color: 'var(--text-secondary)', textTransform: 'uppercase', letterSpacing: '0.08em', margin: '20px 0 10px' }}>
                                                Version History
                                            </h3>
                                            {detail.versions.map(v => (
                                                <div key={v.id} className="sp-card" style={{ padding: '10px 14px', marginBottom: 8, display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
                                                    <div>
                                                        <span style={{ fontSize: 12, fontWeight: 600, color: 'var(--text-primary)' }}>v{v.version}</span>
                                                        <span style={{ fontSize: 11, color: 'var(--text-muted)', marginLeft: 8 }}>{v.file_name}</span>
                                                    </div>
                                                    <span style={{ fontSize: 11, color: 'var(--text-muted)' }}>
                                                        {new Date(v.uploaded_at).toLocaleDateString()}
                                                    </span>
                                                </div>
                                            ))}
                                        </>
                                    )}
                                </div>
                            </>
                        )}
                    </div>
                </div>
            )}

            {showUpload && (
                <UploadModal
                    options={options}
                    onClose={() => setShowUpload(false)}
                    onDone={(msg) => { setShowUpload(false); setToast({ type: 'success', text: msg }); load(); }}
                />
            )}

            {showTransfer && detail && (
                <TransferModal
                    evidence={detail.evidence}
                    officers={options.officers || []}
                    statuses={options.custody_statuses || []}
                    onClose={() => setShowTransfer(false)}
                    onDone={(msg) => { setShowTransfer(false); setToast({ type: 'success', text: msg }); openDetail(detail.evidence.id); load(); }}
                />
            )}

            {showVersion && detail && (
                <VersionModal
                    evidence={detail.evidence}
                    onClose={() => setShowVersion(false)}
                    onDone={(msg) => { setShowVersion(false); setToast({ type: 'success', text: msg }); openDetail(detail.evidence.id); load(); }}
                />
            )}
        </div>
    );
}

function Meta({ label, value }) {
    return (
        <div>
            <div style={{ fontSize: 9, fontWeight: 700, letterSpacing: '0.1em', textTransform: 'uppercase', color: 'var(--text-muted)' }}>
                {label}
            </div>
            <div style={{ fontSize: 12, color: 'var(--text-primary)', marginTop: 2, wordBreak: 'break-word' }}>
                {value || '—'}
            </div>
        </div>
    );
}

function UploadModal({ options, onClose, onDone }) {
    const [form, setForm] = useState({ title: '', description: '', category: 'General', caseId: '', tags: '' });
    const [file, setFile] = useState(null);
    const [busy, setBusy] = useState(false);
    const [error, setError] = useState('');

    const submit = async (e) => {
        e.preventDefault();
        if (!form.title.trim()) return setError('A title is required.');
        if (!file) return setError('Select an evidence file to acquire.');

        setBusy(true);
        setError('');
        try {
            const fd = new FormData();
            fd.append('file', file);
            fd.append('title', form.title);
            fd.append('description', form.description);
            fd.append('category', form.category);
            fd.append('tags', form.tags);
            if (form.caseId) fd.append('caseId', form.caseId);

            const res = await vaultService.upload(fd);
            onDone(res.message || 'Evidence secured in the vault.');
        } catch (err) {
            setError(err.response?.data?.error || 'Upload failed.');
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
                            Acquire Evidence
                        </h2>
                        <p style={{ fontSize: 12, color: 'var(--text-muted)', marginTop: 2 }}>
                            The file is sealed with a SHA-256 hash on intake.
                        </p>
                    </div>

                    <div style={{ padding: '18px 24px' }}>
                        {error && <div className="alert-error mb-3"><AlertTriangle size={14} />{error}</div>}

                        <label className="sp-label">Evidence File *</label>
                        <input type="file" className="sp-input" style={{ padding: '7px 10px' }}
                            onChange={e => setFile(e.target.files?.[0] || null)} />

                        <label className="sp-label" style={{ marginTop: 14 }}>Title *</label>
                        <input className="sp-input" value={form.title}
                            onChange={e => setForm(f => ({ ...f, title: e.target.value }))}
                            placeholder="e.g. CCTV capture — North Gate" />

                        <div className="grid grid-cols-2 gap-3" style={{ marginTop: 14 }}>
                            <div>
                                <label className="sp-label">Category</label>
                                <select className="sp-input" value={form.category}
                                    onChange={e => setForm(f => ({ ...f, category: e.target.value }))}>
                                    {(options.categories || []).map(c => <option key={c}>{c}</option>)}
                                </select>
                            </div>
                            <div>
                                <label className="sp-label">Link to Case</label>
                                <select className="sp-input" value={form.caseId}
                                    onChange={e => setForm(f => ({ ...f, caseId: e.target.value }))}>
                                    <option value="">No case</option>
                                    {(options.cases || []).map(c => (
                                        <option key={c.id} value={c.id}>{c.case_id} — {c.title}</option>
                                    ))}
                                </select>
                            </div>
                        </div>

                        <label className="sp-label" style={{ marginTop: 14 }}>Tags</label>
                        <input className="sp-input" value={form.tags}
                            onChange={e => setForm(f => ({ ...f, tags: e.target.value }))}
                            placeholder="comma,separated,keywords" />

                        <label className="sp-label" style={{ marginTop: 14 }}>Description</label>
                        <textarea className="sp-input" value={form.description}
                            onChange={e => setForm(f => ({ ...f, description: e.target.value }))}
                            placeholder="Provenance, collection method, chain notes..." />
                    </div>

                    <div className="flex justify-end gap-2" style={{ padding: '0 24px 20px' }}>
                        <button type="button" onClick={onClose} className="sp-btn-ghost">Cancel</button>
                        <button type="submit" className="sp-btn-primary" disabled={busy}>
                            {busy ? <Loader2 size={14} className="animate-spin" /> : <FolderLock size={14} />} Seal & Store
                        </button>
                    </div>
                </form>
            </div>
        </div>
    );
}

function TransferModal({ evidence, officers, statuses, onClose, onDone }) {
    const [form, setForm] = useState({ recipientId: '', newStatus: evidence.custody_status || 'In Vault', location: '', reason: '', notes: '' });
    const [busy, setBusy] = useState(false);
    const [error, setError] = useState('');

    const submit = async (e) => {
        e.preventDefault();
        setBusy(true);
        setError('');
        try {
            const res = await vaultService.transfer(evidence.id, {
                recipientId: form.recipientId || undefined,
                newStatus: form.newStatus,
                location: form.location || undefined,
                reason: form.reason || undefined,
                notes: form.notes || undefined
            });
            onDone(res.message || 'Chain of custody updated.');
        } catch (err) {
            setError(err.response?.data?.error || 'Transfer failed.');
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
                            Transfer Custody
                        </h2>
                        <p style={{ fontSize: 12, color: 'var(--text-muted)', marginTop: 2 }}>
                            {evidence.evidence_number} — {evidence.title}
                        </p>
                    </div>
                    <div style={{ padding: '18px 24px' }}>
                        {error && <div className="alert-error mb-3"><AlertTriangle size={14} />{error}</div>}

                        <label className="sp-label">New Custody Status</label>
                        <select className="sp-input" value={form.newStatus}
                            onChange={e => setForm(f => ({ ...f, newStatus: e.target.value }))}>
                            {statuses.map(s => <option key={s}>{s}</option>)}
                        </select>

                        <label className="sp-label" style={{ marginTop: 14 }}>Transfer To</label>
                        <select className="sp-input" value={form.recipientId}
                            onChange={e => setForm(f => ({ ...f, recipientId: e.target.value }))}>
                            <option value="">No change of custodian</option>
                            {officers.map(o => <option key={o.id} value={o.id}>{o.name} — {o.role}</option>)}
                        </select>

                        <label className="sp-label" style={{ marginTop: 14 }}>Location</label>
                        <input className="sp-input" value={form.location}
                            onChange={e => setForm(f => ({ ...f, location: e.target.value }))}
                            placeholder="e.g. Forensic Laboratory, Forensic Wing" />

                        <label className="sp-label" style={{ marginTop: 14 }}>Reason</label>
                        <input className="sp-input" value={form.reason}
                            onChange={e => setForm(f => ({ ...f, reason: e.target.value }))}
                            placeholder="e.g. Submitted for ballistic examination" />

                        <label className="sp-label" style={{ marginTop: 14 }}>Notes</label>
                        <textarea className="sp-input" value={form.notes}
                            onChange={e => setForm(f => ({ ...f, notes: e.target.value }))} />
                    </div>
                    <div className="flex justify-end gap-2" style={{ padding: '0 24px 20px' }}>
                        <button type="button" onClick={onClose} className="sp-btn-ghost">Cancel</button>
                        <button type="submit" className="sp-btn-primary" disabled={busy}>
                            {busy ? <Loader2 size={14} className="animate-spin" /> : <ArrowRightLeft size={14} />} Record Transfer
                        </button>
                    </div>
                </form>
            </div>
        </div>
    );
}

function VersionModal({ evidence, onClose, onDone }) {
    const [file, setFile] = useState(null);
    const [notes, setNotes] = useState('');
    const [title, setTitle] = useState('');
    const [busy, setBusy] = useState(false);
    const [error, setError] = useState('');

    const submit = async (e) => {
        e.preventDefault();
        if (!file) return setError('Select the new version file.');
        setBusy(true);
        setError('');
        try {
            const fd = new FormData();
            fd.append('file', file);
            fd.append('versionNotes', notes);
            if (title) fd.append('title', title);
            const res = await vaultService.uploadVersion(evidence.id, fd);
            onDone(res.message || 'New version stored.');
        } catch (err) {
            setError(err.response?.data?.error || 'Version upload failed.');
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
                            New Evidence Version
                        </h2>
                        <p style={{ fontSize: 12, color: 'var(--text-muted)', marginTop: 2 }}>
                            Parent item {evidence.evidence_number} (currently v{evidence.version})
                        </p>
                    </div>
                    <div style={{ padding: '18px 24px' }}>
                        {error && <div className="alert-error mb-3"><AlertTriangle size={14} />{error}</div>}

                        <label className="sp-label">New File *</label>
                        <input type="file" className="sp-input" style={{ padding: '7px 10px' }}
                            onChange={e => setFile(e.target.files?.[0] || null)} />

                        <label className="sp-label" style={{ marginTop: 14 }}>Title (optional)</label>
                        <input className="sp-input" value={title} onChange={e => setTitle(e.target.value)} />

                        <label className="sp-label" style={{ marginTop: 14 }}>Version Notes</label>
                        <textarea className="sp-input" value={notes} onChange={e => setNotes(e.target.value)}
                            placeholder="e.g. Enhanced contrast and metadata repair" />
                    </div>
                    <div className="flex justify-end gap-2" style={{ padding: '0 24px 20px' }}>
                        <button type="button" onClick={onClose} className="sp-btn-ghost">Cancel</button>
                        <button type="submit" className="sp-btn-primary" disabled={busy}>
                            {busy ? <Loader2 size={14} className="animate-spin" /> : <FileUp size={14} />} Store Version
                        </button>
                    </div>
                </form>
            </div>
        </div>
    );
}
