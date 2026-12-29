import React, { useEffect, useState, useCallback, useRef } from 'react';
import threatService from '../../services/threatService';
import { useAuth } from '../../context/AuthContext';
import { Search, Filter, Trash2, Eye, RefreshCw, ChevronLeft, ChevronRight, Loader2 } from 'lucide-react';

const LEVEL_BADGE = {
    Low:      'bg-green-50/40 text-green-600 border-green-700',
    Medium:   'bg-yellow-50/40 text-yellow-600 border-yellow-700',
    High:     'bg-orange-50/40 text-orange-600 border-orange-700',
    Critical: 'bg-red-50/40 text-red-600 border-red-700',
};
const STATUS_BADGE = {
    pending:   'bg-slate-50 text-slate-700',
    completed: 'bg-blue-50/40 text-indigo-600',
    failed:    'bg-red-50/40 text-red-600',
};

export default function ReportsList({ onView }) {
    const [reports,    setReports]   = useState([]);
    const [total,      setTotal]     = useState(0);
    const [page,       setPage]      = useState(1);
    const [totalPages, setTotalPages] = useState(1);
    const [loading,    setLoading]   = useState(true);

    const [q,           setQ]           = useState('');
    const [threatLevel, setThreatLevel] = useState('');
    const [dateFrom,    setDateFrom]    = useState('');
    const [dateTo,      setDateTo]      = useState('');

    const { user } = useAuth();
    const canDelete = user && ['Commander', 'Admin'].includes(user.role);
    const canReanalyze = user && ['Analyst', 'Commander', 'Admin'].includes(user.role);

    const debounceTimeout = useRef(null);

    const fetchReports = useCallback(async (searchQuery = q) => {
        setLoading(true);
        try {
            const filters = { page, limit: 10 };
            if (searchQuery) filters.q            = searchQuery;
            if (threatLevel) filters.threat_level = threatLevel;
            if (dateFrom)    filters.date_from    = dateFrom;
            if (dateTo)      filters.date_to      = dateTo;

            const data = await threatService.getReports(filters);
            setReports(data.data || []);
            setTotal(data.total || 0);
            setTotalPages(data.totalPages || 1);
        } catch (err) {
            console.error('fetchReports error:', err);
        } finally {
            setLoading(false);
        }
    }, [page, threatLevel, dateFrom, dateTo]);

    useEffect(() => { 
        fetchReports(); 
    }, [fetchReports]);

    const handleSearchChange = (e) => {
        const val = e.target.value;
        setQ(val);
        setPage(1);
        
        if (debounceTimeout.current) clearTimeout(debounceTimeout.current);
        debounceTimeout.current = setTimeout(() => {
            fetchReports(val);
        }, 300);
    };

    const handleDelete = async (id, e) => {
        e.stopPropagation();
        if (!window.confirm('Soft-delete this report?')) return;
        try {
            await threatService.deleteReport(id);
            fetchReports();
        } catch (err) {
            console.error('delete error:', err);
        }
    };

    const handleReanalyze = async (id, e) => {
        e.stopPropagation();
        try {
            await threatService.reAnalyzeReport(id);
            fetchReports();
        } catch (err) {
            console.error('reanalyze error:', err);
        }
    };

    return (
        <div className="space-y-4">
            {/* Filters bar */}
            <div className="flex flex-wrap gap-3 items-end">
                <div className="relative flex-1 min-w-[180px]">
                    <Search size={16} className="absolute left-3 top-1/2 -translate-y-1/2 text-gray-600" />
                    <input
                        type="text"
                        placeholder="Search reports..."
                        value={q}
                        onChange={handleSearchChange}
                        className="w-full pl-9 pr-4 py-2 bg-white border border-slate-300 rounded-lg text-slate-800 text-sm placeholder-gray-500 focus:outline-none focus:border-indigo-500"
                    />
                </div>
                <select
                    value={threatLevel}
                    onChange={(e) => { setThreatLevel(e.target.value); setPage(1); }}
                    className="bg-white border border-slate-300 rounded-lg px-3 py-2 text-slate-800 text-sm focus:outline-none focus:border-indigo-500"
                >
                    <option value="">All Levels</option>
                    {['Low', 'Medium', 'High', 'Critical'].map(l => <option key={l} value={l}>{l}</option>)}
                </select>
                <input
                    type="date"
                    value={dateFrom}
                    onChange={(e) => { setDateFrom(e.target.value); setPage(1); }}
                    className="bg-white border border-slate-300 rounded-lg px-3 py-2 text-slate-800 text-sm focus:outline-none focus:border-indigo-500"
                />
                <input
                    type="date"
                    value={dateTo}
                    onChange={(e) => { setDateTo(e.target.value); setPage(1); }}
                    className="bg-white border border-slate-300 rounded-lg px-3 py-2 text-slate-800 text-sm focus:outline-none focus:border-indigo-500"
                />
                <button onClick={() => fetchReports()} className="p-2 bg-slate-50 hover:bg-slate-100 rounded-lg transition-colors">
                    <RefreshCw size={16} className="text-gray-700" />
                </button>
            </div>

            {/* Table */}
            <div className="bg-[var(--bg-card)] border border-slate-200 rounded-xl overflow-hidden">
                <table className="w-full text-sm">
                    <thead>
                        <tr className="bg-white border-b border-slate-200 text-gray-600 text-xs uppercase tracking-wider">
                            <th className="px-4 py-3 text-left w-10">ID</th>
                            <th className="px-4 py-3 text-left">Title</th>
                            <th className="px-4 py-3 text-left">Threat Level</th>
                            <th className="px-4 py-3 text-left">Submitted By</th>
                            <th className="px-4 py-3 text-left">Date</th>
                            <th className="px-4 py-3 text-left">Status</th>
                            <th className="px-4 py-3 text-center">Actions</th>
                        </tr>
                    </thead>
                    <tbody>
                        {loading ? (
                            <tr>
                                <td colSpan={7} className="text-center py-12 text-gray-600">
                                    <Loader2 size={24} className="animate-spin inline-block" />
                                </td>
                            </tr>
                        ) : reports.length === 0 ? (
                            <tr>
                                <td colSpan={7} className="text-center py-12 text-gray-600">No reports found</td>
                            </tr>
                        ) : (
                            reports.map(report => (
                                <tr
                                    key={report.id}
                                    onClick={() => onView(report)}
                                    className="border-b border-slate-200/50 hover:bg-white/50 cursor-pointer transition-colors"
                                >
                                    <td className="px-4 py-3 text-gray-600 font-mono">#{report.id}</td>
                                    <td className="px-4 py-3 text-slate-800 font-medium max-w-xs truncate">{report.title}</td>
                                    <td className="px-4 py-3">
                                        {report.threat_level
                                            ? <span className={`text-xs px-2 py-0.5 rounded-full border font-bold uppercase ${LEVEL_BADGE[report.threat_level] || ''}`}>
                                                  {report.threat_level}
                                              </span>
                                            : <span className="text-gray-600 text-xs">Pending</span>
                                        }
                                    </td>
                                    <td className="px-4 py-3 text-gray-700">{report.submitted_by_name || '—'}</td>
                                    <td className="px-4 py-3 text-gray-600 text-xs">
                                        {new Date(report.submitted_at).toLocaleDateString()}
                                    </td>
                                    <td className="px-4 py-3">
                                        <span className={`text-xs px-2 py-0.5 rounded-full ${STATUS_BADGE[report.analysis_status] || 'bg-slate-50 text-slate-700'}`}>
                                            {report.analysis_status}
                                        </span>
                                    </td>
                                    <td className="px-4 py-3" onClick={e => e.stopPropagation()}>
                                        <div className="flex items-center justify-center gap-2">
                                            <button onClick={() => onView(report)}
                                                className="p-1.5 hover:bg-slate-50 rounded text-gray-600 hover:text-indigo-600 transition-colors" title="View">
                                                <Eye size={15} />
                                            </button>
                                            {canReanalyze && (
                                                <button onClick={(e) => handleReanalyze(report.id, e)}
                                                    className="p-1.5 hover:bg-slate-50 rounded text-gray-600 hover:text-green-600 transition-colors" title="Re-analyze">
                                                    <RefreshCw size={15} />
                                                </button>
                                            )}
                                            {canDelete && (
                                                <button onClick={(e) => handleDelete(report.id, e)}
                                                    className="p-1.5 hover:bg-slate-50 rounded text-gray-600 hover:text-red-600 transition-colors" title="Delete">
                                                    <Trash2 size={15} />
                                                </button>
                                            )}
                                        </div>
                                    </td>
                                </tr>
                            ))
                        )}
                    </tbody>
                </table>
            </div>

            {/* Pagination */}
            <div className="flex items-center justify-between text-sm text-gray-600">
                <span>{total} total report{total !== 1 ? 's' : ''}</span>
                <div className="flex items-center gap-2">
                    <button
                        disabled={page <= 1}
                        onClick={() => setPage(p => p - 1)}
                        className="p-1.5 bg-white border border-slate-200 rounded hover:bg-slate-50 disabled:opacity-40"
                    >
                        <ChevronLeft size={16} />
                    </button>
                    <span className="px-3 py-1 bg-white border border-slate-200 rounded text-slate-800">{page} / {totalPages}</span>
                    <button
                        disabled={page >= totalPages}
                        onClick={() => setPage(p => p + 1)}
                        className="p-1.5 bg-white border border-slate-200 rounded hover:bg-slate-50 disabled:opacity-40"
                    >
                        <ChevronRight size={16} />
                    </button>
                </div>
            </div>
        </div>
    );
}
