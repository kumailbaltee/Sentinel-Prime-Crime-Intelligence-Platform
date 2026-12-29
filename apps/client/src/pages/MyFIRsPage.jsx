import React, { useCallback, useEffect, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import Sidebar from '../components/dashboard/Sidebar';
import Navbar from '../components/dashboard/Navbar';
import FIRForm from '../components/cases/FIRForm';
import caseService from '../services/caseService';
import { useAuth } from '../context/AuthContext';
import {
    ScrollText, RefreshCw, Loader2, Eye, Pencil, Trash2,
    FileText, Users, Paperclip, CheckCircle2, AlertTriangle, Lock
} from 'lucide-react';

const STATUS_BADGE = {
    'Draft':         'badge-neutral',
    'Open':          'badge-medium',
    'Active':        'badge-high',
    'Under Review':  'badge-critical',
    'Closed':        'badge-low'
};

const fmtDate = (v) => (v ? String(v).slice(0, 10) : '—');

/**
 * My Registered FIRs.
 *
 * The officer's own record of every FIR they have filed. The reports are read
 * from the database (they survive sign-out and sign-in), each row carries
 * what the server says this officer may still do with it, and the actions
 * are exactly those permissions:
 *
 *   • open — always, the full report is one click away;
 *   • edit — only while the FIR is still at the reporting stage;
 *   • delete — withdraw a FIR nobody has started working on; a finalised FIR
 *     (one under legal review or closed) is never deleted without
 *     authorisation.
 *
 * Another officer's FIR never appears here and cannot be edited from here.
 */
export default function MyFIRsPage() {
    const navigate = useNavigate();
    const { user } = useAuth();

    const [rows, setRows] = useState([]);
    const [total, setTotal] = useState(0);
    const [page, setPage] = useState(1);
    const [totalPages, setTotalPages] = useState(1);
    const [loading, setLoading] = useState(true);
    const [error, setError] = useState('');
    const [notice, setNotice] = useState(null); // { type, text }
    const [editing, setEditing] = useState(null);
    const [editBusy, setEditBusy] = useState(false);
    const [deleting, setDeleting] = useState(null); // the row pending confirmation
    const [deleteBusy, setDeleteBusy] = useState(false);

    const load = useCallback(async (p = page) => {
        setLoading(true);
        setError('');
        try {
            const res = await caseService.getMyFIRs({ page: p, limit: 10 });
            setRows(res.data || []);
            setTotal(res.total || 0);
            setTotalPages(res.totalPages || 1);
        } catch (e) {
            setError(e.response?.data?.error || 'Failed to load your registered FIRs');
        } finally {
            setLoading(false);
        }
    }, [page]);

    useEffect(() => { load(page); /* eslint-disable-next-line */ }, [page]);

    // Open the editor with the *full* record. The list row only carries
    // counts, and the form saves the accused and witnesses it was given —
    // editing from the row alone would silently erase them.
    const openEditor = async (row) => {
        setEditBusy(row.id);
        try {
            const full = await caseService.getCaseById(row.id);
            setEditing(full);
        } catch (e) {
            setNotice({ type: 'error', text: 'The FIR could not be opened for editing.' });
        } finally {
            setEditBusy(false);
        }
    };

    const confirmDelete = async () => {        if (!deleting) return;
        setDeleteBusy(true);
        try {
            await caseService.deleteCase(deleting.id);
            setNotice({ type: 'success', text: `FIR ${deleting.case_id} withdrawn and archived in the audit trail.` });
            setDeleting(null);
            load(page);
        } catch (e) {
            setNotice({ type: 'error', text: e.response?.data?.error || 'The FIR could not be deleted' });
            setDeleting(null);
        } finally {
            setDeleteBusy(false);
        }
    };

    return (
        <div className="flex h-screen bg-[var(--bg)]">
            <Sidebar />
            <div className="flex-1 flex flex-col overflow-hidden">
                <Navbar />
                <main className="flex-1 overflow-y-auto p-6">

                    <div className="flex items-center justify-between mb-6">
                        <div>
                            <h1 className="text-2xl font-bold text-slate-800 flex items-center gap-2">
                                <ScrollText size={24} /> My Registered FIRs
                            </h1>
                            <p className="text-sm text-gray-600 mt-1">
                                Every FIR you have registered — {total} report{total === 1 ? '' : 's'}. Edit or withdraw
                                one only where the rules allow it.
                            </p>
                        </div>
                        <button onClick={() => load(page)}
                            className="flex items-center gap-2 text-gray-600 hover:text-slate-800 px-3 py-2 rounded-lg border border-slate-200 bg-white text-sm">
                            {loading ? <Loader2 size={15} className="animate-spin" /> : <RefreshCw size={15} />} Refresh
                        </button>
                    </div>

                    {notice && (
                        <div className={`mb-4 p-3 rounded text-sm flex items-start gap-2 ${notice.type === 'success'
                            ? 'bg-green-500/10 border border-green-500/40 text-green-700'
                            : 'bg-red-500/10 border border-red-500/40 text-red-600'}`}>
                            {notice.type === 'success' ? <CheckCircle2 size={16} className="mt-0.5" />
                                : <AlertTriangle size={16} className="mt-0.5" />}
                            {notice.text}
                        </div>
                    )}

                    {error && (
                        <div className="mb-4 p-3 rounded text-sm bg-red-500/10 border border-red-500/40 text-red-600">{error}</div>
                    )}

                    <div className="bg-white rounded-xl border border-slate-200 overflow-hidden">
                        {loading ? (
                            <div className="p-12 flex flex-col items-center text-gray-600">
                                <Loader2 size={26} className="animate-spin mb-3" />
                                <p className="text-sm">Loading your FIRs…</p>
                            </div>
                        ) : rows.length === 0 ? (
                            <div className="p-12 text-center text-gray-600">
                                <FileText size={30} className="mx-auto mb-3 opacity-50" />
                                <p className="font-medium">You have not registered any FIR yet.</p>
                                <p className="text-sm mt-1">Register one from the Cases screen — it will appear here afterwards.</p>
                            </div>
                        ) : (
                            <table className="w-full text-sm">
                                <thead>
                                    <tr className="bg-slate-50 text-left text-xs uppercase tracking-wide text-gray-500">
                                        <th className="px-4 py-3">FIR No.</th>
                                        <th className="px-4 py-3">Title</th>
                                        <th className="px-4 py-3">Offence</th>
                                        <th className="px-4 py-3">Location</th>
                                        <th className="px-4 py-3">Incident Date</th>
                                        <th className="px-4 py-3">Status</th>
                                        <th className="px-4 py-3">Involved</th>
                                        <th className="px-4 py-3 text-right">Actions</th>
                                    </tr>
                                </thead>
                                <tbody>
                                    {rows.map(r => (
                                        <tr key={r.id} className="border-t border-slate-100 hover:bg-slate-50/60">
                                            <td className="px-4 py-3 font-mono text-xs text-slate-700">{r.case_id}</td>
                                            <td className="px-4 py-3 text-slate-800 max-w-[220px] truncate" title={r.title}>{r.title}</td>
                                            <td className="px-4 py-3 text-gray-600">{r.crime_type}</td>
                                            <td className="px-4 py-3 text-gray-600">{r.city || r.district}{r.province ? `, ${r.province}` : ''}</td>
                                            <td className="px-4 py-3 text-gray-600">{fmtDate(r.incident_date)}</td>
                                            <td className="px-4 py-3">
                                                <span className={`badge ${STATUS_BADGE[r.status] || 'badge-neutral'}`}
                                                    style={{ fontSize: 10, fontWeight: 700, padding: '2px 8px', borderRadius: 4, display: 'inline-block' }}>
                                                    {r.status}
                                                </span>
                                                {r.is_finalized && (
                                                    <span className="ml-1 text-[10px] text-amber-600 flex items-center gap-1 mt-0.5">
                                                        <Lock size={9} /> finalised
                                                    </span>
                                                )}
                                            </td>
                                            <td className="px-4 py-3 text-xs text-gray-600">
                                                <span className="inline-flex items-center gap-1" title="Accused">
                                                    <Users size={11} />{r.accused_count ?? 0}
                                                </span>
                                                <span className="inline-flex items-center gap-1 ml-2" title="Witnesses">
                                                    <ScrollText size={11} />{r.witness_count ?? 0}
                                                </span>
                                                <span className="inline-flex items-center gap-1 ml-2" title="Supporting material">
                                                    <Paperclip size={11} />{r.material_count ?? 0}
                                                </span>
                                            </td>
                                            <td className="px-4 py-3 text-right whitespace-nowrap">
                                                <div className="inline-flex items-center gap-1">
                                                    <button onClick={() => navigate(`/cases/${r.id}`)}
                                                        className="p-1.5 rounded hover:bg-indigo-50 text-indigo-600"
                                                        title="View complete details">
                                                        <Eye size={15} />
                                                    </button>
                                                    <button onClick={() => openEditor(r)}
                                                        disabled={!r.can_edit || editBusy === r.id}
                                                        className={`p-1.5 rounded ${r.can_edit
                                                            ? 'hover:bg-amber-50 text-amber-600'
                                                            : 'text-gray-300 cursor-not-allowed'}`}
                                                        title={r.can_edit
                                                            ? 'Edit this FIR'
                                                            : r.is_finalized
                                                                ? 'Finalised FIRs cannot be edited'
                                                                : `Editing is not permitted while the status is ${r.status}`}>
                                                        <Pencil size={15} />
                                                    </button>
                                                    <button onClick={() => setDeleting(r)}
                                                        disabled={!r.can_delete}
                                                        className={`p-1.5 rounded ${r.can_delete
                                                            ? 'hover:bg-red-50 text-red-600'
                                                            : 'text-gray-300 cursor-not-allowed'}`}
                                                        title={r.can_delete
                                                            ? 'Withdraw this FIR (soft delete, kept in the audit trail)'
                                                            : r.is_finalized
                                                                ? 'Finalised FIRs cannot be deleted without authorisation'
                                                                : 'Only a FIR still at Open status may be withdrawn'}>
                                                        <Trash2 size={15} />
                                                    </button>
                                                </div>
                                            </td>
                                        </tr>
                                    ))}
                                </tbody>
                            </table>
                        )}

                        {totalPages > 1 && (
                            <div className="flex items-center justify-between px-4 py-3 border-t border-slate-100 text-sm">
                                <span className="text-gray-600">Page {page} of {totalPages}</span>
                                <div className="flex gap-2">
                                    <button disabled={page <= 1} onClick={() => setPage(p => p - 1)}
                                        className="px-3 py-1 rounded border border-slate-200 disabled:opacity-40">Previous</button>
                                    <button disabled={page >= totalPages} onClick={() => setPage(p => p + 1)}
                                        className="px-3 py-1 rounded border border-slate-200 disabled:opacity-40">Next</button>
                                </div>
                            </div>
                        )}
                    </div>

                    <p className="text-xs text-gray-500 mt-3">
                        Signed in as {user?.name || user?.email} — you see only the FIRs you registered. Other
                        officers' reports are not listed here and cannot be edited from this screen.
                    </p>
                </main>
            </div>

            {/* Edit modal — the same validated form, pre-filled */}
            {editing && (
                <FIRForm
                    initialCase={editing}
                    onClose={() => setEditing(null)}
                    onSuccess={() => setEditing(null)}
                    onSaved={() => {
                        setEditing(null);
                        setNotice({ type: 'success', text: 'FIR updated.' });
                        load(page);
                    }}
                />
            )}

            {/* Delete confirmation */}
            {deleting && (
                <div className="fixed inset-0 bg-slate-900/40 backdrop-blur-sm z-50 flex items-center justify-center p-4">
                    <div className="bg-white rounded-xl border border-slate-200 shadow-2xl max-w-md w-full p-6">
                        <h3 className="text-lg font-bold text-slate-800 flex items-center gap-2">
                            <AlertTriangle size={20} className="text-red-600" /> Withdraw FIR {deleting.case_id}?
                        </h3>
                        <p className="text-sm text-gray-600 mt-2">
                            The report is withdrawn from active work and archived in the audit trail — it is not
                            destroyed and remains available to administrators. A finalised FIR cannot be withdrawn.
                        </p>
                        <div className="flex justify-end gap-3 mt-5">
                            <button onClick={() => setDeleting(null)}
                                className="px-4 py-2 rounded text-gray-600 hover:text-slate-800">Cancel</button>
                            <button onClick={confirmDelete} disabled={deleteBusy}
                                className="px-4 py-2 rounded bg-red-600 hover:bg-red-700 text-white flex items-center gap-2">
                                {deleteBusy && <Loader2 size={14} className="animate-spin" />} Withdraw FIR
                            </button>
                        </div>
                    </div>
                </div>
            )}
        </div>
    );
}
