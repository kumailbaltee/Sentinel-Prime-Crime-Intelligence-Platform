import React, { useEffect, useState } from 'react';
import registryService from '../../services/registryService';
import { Eye, Edit, Trash2, UserCircle, Plus, ChevronLeft, ChevronRight, CheckSquare, Square } from 'lucide-react';
import { useAuth } from '../../context/AuthContext';
import CriminalForm from './CriminalForm';

export default function CriminalsList({ filters, onSelect, refreshTrigger, onUpdate }) {
    const [criminals, setCriminals] = useState([]);
    const [loading, setLoading] = useState(true);
    const [page, setPage] = useState(1);
    const [totalPages, setTotalPages] = useState(1);
    const [sort, setSort] = useState('created_at_desc');
    const [showForm, setShowForm] = useState(false);
    const [selectedIds, setSelectedIds] = useState([]);

    const { user } = useAuth();
    const canEdit = user && ['Analyst', 'Commander', 'Admin'].includes(user.role);
    const canDelete = user && ['Commander', 'Admin'].includes(user.role);

    useEffect(() => {
        const fetch = async () => {
            setLoading(true);
            try {
                const res = await registryService.searchCriminals({ ...filters, page, limit: 10, sort });
                setCriminals(res.data || []);
                setTotalPages(res.totalPages || 1);
            } catch (err) {
                console.error(err);
            } finally {
                setLoading(false);
            }
        };
        fetch();
    }, [filters, page, sort, refreshTrigger]);

    const handleSort = (field) => {
        let newSort = `${field}_desc`;
        if (sort === `${field}_desc`) newSort = `${field}_asc`;
        setSort(newSort);
        setPage(1);
    };

    const handleDelete = async (id, e) => {
        e.stopPropagation();
        if (!window.confirm('Are you sure you want to delete this criminal record?')) return;
        try {
            await registryService.deleteCriminal(id);
            onUpdate();
        } catch (err) {
            console.error(err);
        }
    };

    const handleBulkDelete = async () => {
        if (!window.confirm(`Delete ${selectedIds.length} records?`)) return;
        try {
            for (const id of selectedIds) {
                await registryService.deleteCriminal(id);
            }
            setSelectedIds([]);
            onUpdate();
        } catch (err) {
            console.error(err);
        }
    };

    const toggleSelect = (id, e) => {
        e.stopPropagation();
        if (selectedIds.includes(id)) setSelectedIds(selectedIds.filter(i => i !== id));
        else setSelectedIds([...selectedIds, id]);
    };

    const toggleSelectAll = () => {
        if (selectedIds.length === criminals.length) setSelectedIds([]);
        else setSelectedIds(criminals.map(c => c.id));
    };

    const getStatusColor = (status) => {
        switch(status) {
            case 'active': return 'bg-green-500/20 text-green-600 border-green-500/50';
            case 'inactive': return 'bg-slate-200/20 text-slate-600 border-slate-300/50';
            case 'imprisoned': return 'bg-orange-500/20 text-orange-600 border-orange-500/50';
            case 'deceased': return 'bg-slate-50 text-gray-600 border-gray-600';
            default: return 'bg-white text-gray-600 border-slate-200';
        }
    };

    const getRiskColor = (cat) => {
        switch(cat) {
            case 'Critical': return 'bg-red-500/20 text-red-600 border-red-500/50';
            case 'High': return 'bg-orange-500/20 text-orange-600 border-orange-500/50';
            case 'Medium': return 'bg-yellow-500/20 text-yellow-600 border-yellow-500/50';
            case 'Low': return 'bg-green-500/20 text-green-600 border-green-500/50';
            default: return 'text-gray-600';
        }
    };

    const SkeletonRow = () => (
        <tr className="border-b border-slate-200 animate-pulse">
            <td className="px-4 py-4"><div className="w-4 h-4 bg-slate-50 rounded"></div></td>
            <td className="px-4 py-4"><div className="w-8 h-8 bg-slate-50 rounded-full"></div></td>
            <td className="px-4 py-4"><div className="h-4 bg-slate-50 rounded w-24"></div></td>
            <td className="px-4 py-4"><div className="h-4 bg-slate-50 rounded w-32"></div></td>
            <td className="px-4 py-4"><div className="h-5 bg-slate-50 rounded w-16"></div></td>
            <td className="px-4 py-4"><div className="h-5 bg-slate-50 rounded w-16"></div></td>
            <td className="px-4 py-4"><div className="h-4 bg-slate-50 rounded w-20"></div></td>
            <td className="px-4 py-4"><div className="h-4 bg-slate-50 rounded w-8"></div></td>
            <td className="px-4 py-4"><div className="h-6 bg-slate-50 rounded w-16"></div></td>
        </tr>
    );

    return (
        <div className="space-y-4">
            <div className="flex justify-between items-center">
                <div className="flex items-center gap-4">
                    {canDelete && selectedIds.length > 0 && (
                        <button onClick={handleBulkDelete} className="bg-red-600/20 hover:bg-red-600/40 text-red-600 border border-red-500/50 px-3 py-1.5 rounded text-sm transition-colors">
                            Delete Selected ({selectedIds.length})
                        </button>
                    )}
                </div>
                {canEdit && (
                    <button onClick={() => setShowForm(true)} className="bg-indigo-600 hover:bg-indigo-700 text-white px-4 py-2 rounded-lg text-sm font-medium flex items-center gap-2 transition-colors">
                        <Plus size={16} /> New Criminal Record
                    </button>
                )}
            </div>

            <div className="bg-[var(--bg-card)] border border-slate-200 rounded-xl overflow-hidden">
                <table className="w-full text-sm text-left">
                    <thead className="bg-white border-b border-slate-200 text-gray-600 text-xs uppercase tracking-wider">
                        <tr>
                            <th className="px-4 py-3 w-10">
                                <button onClick={toggleSelectAll}>
                                    {criminals.length > 0 && selectedIds.length === criminals.length ? <CheckSquare size={16} className="text-indigo-600"/> : <Square size={16} />}
                                </button>
                            </th>
                            <th className="px-4 py-3 w-12">Photo</th>
                            <th className="px-4 py-3 cursor-pointer hover:text-slate-800" onClick={() => handleSort('name')}>Name {sort.includes('name') && (sort.includes('asc')?'↑':'↓')}</th>
                            <th className="px-4 py-3">CNIC</th>
                            <th className="px-4 py-3">Status</th>
                            <th className="px-4 py-3 cursor-pointer hover:text-slate-800" onClick={() => handleSort('risk_score')}>Risk Level {sort.includes('risk') && (sort.includes('asc')?'↑':'↓')}</th>
                            <th className="px-4 py-3">Primary Crime</th>
                            <th className="px-4 py-3 text-center">Arrests</th>
                            <th className="px-4 py-3 text-center">Actions</th>
                        </tr>
                    </thead>
                    <tbody>
                        {loading ? (
                            Array(5).fill(0).map((_, i) => <SkeletonRow key={i} />)
                        ) : criminals.length === 0 ? (
                            <tr><td colSpan={9} className="text-center py-12 text-gray-600">No criminals found matching your search.</td></tr>
                        ) : (
                            criminals.map(c => (
                                <tr key={c.id} onClick={() => onSelect(c.id)} className="border-b border-slate-200/50 hover:bg-white/50 cursor-pointer transition-colors">
                                    <td className="px-4 py-3" onClick={e => e.stopPropagation()}>
                                        <button onClick={(e) => toggleSelect(c.id, e)}>
                                            {selectedIds.includes(c.id) ? <CheckSquare size={16} className="text-indigo-600"/> : <Square size={16} className="text-gray-600"/>}
                                        </button>
                                    </td>
                                    <td className="px-4 py-3">
                                        {c.photo_url ? <img src={c.photo_url} alt="" className="w-8 h-8 rounded-full object-cover" /> : <UserCircle size={32} className="text-slate-600" />}
                                    </td>
                                    <td className="px-4 py-3 font-medium text-slate-800">{c.name}</td>
                                    <td className="px-4 py-3 font-mono text-gray-600">
                                        {c.cnic ? `${c.cnic.substring(0,6)}XXXXX-${c.cnic.substring(c.cnic.length-1)}` : 'N/A'}
                                    </td>
                                    <td className="px-4 py-3">
                                        <span className={`text-xs px-2 py-1 rounded border font-bold capitalize ${getStatusColor(c.status)}`}>{c.status}</span>
                                    </td>
                                    <td className="px-4 py-3">
                                        {c.risk_category ? (
                                            <span className={`text-xs px-2 py-1 rounded border font-bold ${getRiskColor(c.risk_category)}`}>
                                                {c.risk_score} - {c.risk_category}
                                            </span>
                                        ) : <span className="text-xs text-gray-600">—</span>}
                                    </td>
                                    <td className="px-4 py-3 text-gray-700">{c.primary_crime || '—'}</td>
                                    <td className="px-4 py-3 text-center text-gray-600">{c.arrest_count}</td>
                                    <td className="px-4 py-3">
                                        <div className="flex items-center justify-center gap-2" onClick={e => e.stopPropagation()}>
                                            <button onClick={() => onSelect(c.id)} className="p-1.5 hover:bg-slate-50 rounded text-gray-600 hover:text-indigo-600" title="View Profile">
                                                <Eye size={16} />
                                            </button>
                                            {canEdit && (
                                                <button onClick={(e) => { e.stopPropagation(); onSelect(c.id); }} className="p-1.5 hover:bg-slate-50 rounded text-gray-600 hover:text-green-600" title="Edit">
                                                    <Edit size={16} />
                                                </button>
                                            )}
                                            {canDelete && (
                                                <button onClick={(e) => handleDelete(c.id, e)} className="p-1.5 hover:bg-slate-50 rounded text-gray-600 hover:text-red-600" title="Delete">
                                                    <Trash2 size={16} />
                                                </button>
                                            )}
                                        </div>
                                    </td>
                                </tr>
                            ))
                        )}
                    </tbody>
                </table>
                <div className="p-3 border-t border-slate-200 flex justify-between items-center text-sm text-gray-600 bg-white/50">
                    <span>Showing page {page} of {totalPages}</span>
                    <div className="flex gap-2">
                        <button disabled={page <= 1} onClick={() => setPage(p => p - 1)} className="p-1 bg-slate-50 rounded hover:bg-slate-100 disabled:opacity-50"><ChevronLeft size={18} /></button>
                        <button disabled={page >= totalPages} onClick={() => setPage(p => p + 1)} className="p-1 bg-slate-50 rounded hover:bg-slate-100 disabled:opacity-50"><ChevronRight size={18} /></button>
                    </div>
                </div>
            </div>

            {showForm && (
                <CriminalForm 
                    onClose={() => setShowForm(false)} 
                    onSuccess={() => { setShowForm(false); onUpdate(); }} 
                />
            )}
        </div>
    );
}
