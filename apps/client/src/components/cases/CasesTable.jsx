import React, { useEffect, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { useAuth } from '../../context/AuthContext';
import caseService from '../../services/caseService';
import { Eye, Trash2, ChevronLeft, ChevronRight } from 'lucide-react';

const STATUS_COLORS = {
    'Draft':        'bg-slate-50 text-slate-700 border-slate-300',
    'Open':         'bg-indigo-500/20 text-indigo-600 border-indigo-500/50',
    'Active':       'bg-yellow-500/20 text-yellow-600 border-yellow-500/50',
    'Under Review': 'bg-orange-500/20 text-orange-600 border-orange-500/50',
    'Closed':       'bg-green-500/20 text-green-600 border-green-500/50',
};

const SkeletonRow = () => (
    <tr className="border-b border-slate-200 animate-pulse">
        {[120, 160, 100, 100, 90, 130, 100, 60].map((w, i) => (
            <td key={i} className="px-4 py-4"><div className={`h-4 bg-slate-50 rounded`} style={{ width: w }} /></td>
        ))}
    </tr>
);

export default function CasesTable({ filters, refreshTrigger }) {
    const [cases, setCases] = useState([]);
    const [loading, setLoading] = useState(true);
    const [page, setPage] = useState(1);
    const [totalPages, setTotalPages] = useState(1);
    const [sort, setSort] = useState('created_at_desc');
    const navigate = useNavigate();
    const { user } = useAuth();
    const canAdmin = user && user.role === 'Admin';

    useEffect(() => {
        const fetch = async () => {
            setLoading(true);
            try {
                const res = await caseService.getCases({ ...filters, page, limit: 10 });
                setCases(res.data || []);
                setTotalPages(res.totalPages || 1);
            } catch (err) { console.error(err); }
            finally { setLoading(false); }
        };
        fetch();
    }, [filters, page, sort, refreshTrigger]);

    const handleSort = (field) => {
        setSort(s => s === `${field}_desc` ? `${field}_asc` : `${field}_desc`);
        setPage(1);
    };

    const sortIcon = (field) => {
        if (sort === `${field}_asc`) return ' ↑';
        if (sort === `${field}_desc`) return ' ↓';
        return '';
    };

    return (
        <div className="bg-[var(--bg-card)] border border-slate-200 rounded-xl overflow-hidden">
            <table className="w-full text-sm text-left">
                <thead className="bg-white border-b border-slate-200 text-gray-600 text-xs uppercase tracking-wider">
                    <tr>
                        <th className="px-4 py-3 cursor-pointer hover:text-slate-800" onClick={() => handleSort('case_id')}>Case ID{sortIcon('case_id')}</th>
                        <th className="px-4 py-3">Title</th>
                        <th className="px-4 py-3">Crime Type</th>
                        <th className="px-4 py-3">District</th>
                        <th className="px-4 py-3 cursor-pointer hover:text-slate-800" onClick={() => handleSort('status')}>Status{sortIcon('status')}</th>
                        <th className="px-4 py-3">Assigned Officer</th>
                        <th className="px-4 py-3 cursor-pointer hover:text-slate-800" onClick={() => handleSort('incident_date')}>Date{sortIcon('incident_date')}</th>
                        <th className="px-4 py-3 text-center">Actions</th>
                    </tr>
                </thead>
                <tbody>
                    {loading ? Array(5).fill(0).map((_, i) => <SkeletonRow key={i} />) :
                     cases.length === 0 ? (
                        <tr><td colSpan={8} className="text-center py-12 text-gray-600">No cases found matching your search.</td></tr>
                     ) : cases.map(c => (
                        <tr key={c.id} onClick={() => navigate(`/cases/${c.id}`)} className="border-b border-slate-200/50 hover:bg-white/50 cursor-pointer transition-colors">
                            <td className="px-4 py-3 font-mono text-indigo-600 text-xs font-bold">{c.case_id}</td>
                            <td className="px-4 py-3 text-slate-800 font-medium max-w-[200px] truncate">{c.title}</td>
                            <td className="px-4 py-3 text-gray-700">{c.crime_type}</td>
                            <td className="px-4 py-3 text-gray-600">{c.district}</td>
                            <td className="px-4 py-3">
                                <span className={`text-xs px-2 py-1 rounded border font-semibold ${STATUS_COLORS[c.status] || 'bg-slate-50 text-gray-700 border-slate-300'}`}>{c.status}</span>
                            </td>
                            <td className="px-4 py-3 text-gray-700 text-xs">{c.assigned_officer_name || '—'}</td>
                            <td className="px-4 py-3 text-gray-600 text-xs">{new Date(c.incident_date).toLocaleDateString()}</td>
                            <td className="px-4 py-3 text-center" onClick={e => e.stopPropagation()}>
                                <div className="flex gap-2 justify-center">
                                    <button onClick={() => navigate(`/cases/${c.id}`)} className="p-1.5 hover:bg-slate-50 rounded text-gray-600 hover:text-indigo-600" title="View"><Eye size={15} /></button>
                                    {canAdmin && <button className="p-1.5 hover:bg-slate-50 rounded text-gray-600 hover:text-red-600" title="Delete"><Trash2 size={15} /></button>}
                                </div>
                            </td>
                        </tr>
                    ))}
                </tbody>
            </table>
            <div className="p-3 border-t border-slate-200 flex justify-between items-center text-sm text-gray-600 bg-white/50">
                <span>Page {page} of {totalPages}</span>
                <div className="flex gap-2">
                    <button disabled={page <= 1} onClick={() => setPage(p => p - 1)} className="p-1 bg-slate-50 rounded hover:bg-slate-100 disabled:opacity-40"><ChevronLeft size={16} /></button>
                    <button disabled={page >= totalPages} onClick={() => setPage(p => p + 1)} className="p-1 bg-slate-50 rounded hover:bg-slate-100 disabled:opacity-40"><ChevronRight size={16} /></button>
                </div>
            </div>
        </div>
    );
}
