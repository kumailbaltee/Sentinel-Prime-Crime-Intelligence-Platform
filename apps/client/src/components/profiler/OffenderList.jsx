import React, { useEffect, useState, useCallback, useRef } from 'react';
import profilerService from '../../services/profilerService';
import { Search, Plus, UserCircle, AlertCircle } from 'lucide-react';
import { useAuth } from '../../context/AuthContext';
import OffenderForm from './OffenderForm';

export default function OffenderList({ onSelect, selectedId }) {
    const [offenders, setOffenders] = useState([]);
    const [loading, setLoading] = useState(false);
    const [q, setQ] = useState('');
    const [riskCat, setRiskCat] = useState('');
    const [showForm, setShowForm] = useState(false);
    
    const { user } = useAuth();
    const canAdd = user && ['Analyst', 'Commander', 'Admin'].includes(user.role);
    
    const debounceTimeout = useRef(null);

    const fetchOffenders = useCallback(async (searchQuery = q) => {
        setLoading(true);
        try {
            const filters = { limit: 50 }; // simple pagination for left panel
            if (searchQuery) filters.name = searchQuery; // simplistic search
            if (riskCat) filters.risk_category = riskCat;
            const res = await profilerService.getOffenders(filters);
            setOffenders(res.data || []);
        } catch (err) {
            console.error(err);
        } finally {
            setLoading(false);
        }
    }, [q, riskCat]);

    useEffect(() => {
        fetchOffenders();
    }, [fetchOffenders]);

    const handleSearch = (e) => {
        const val = e.target.value;
        setQ(val);
        if (debounceTimeout.current) clearTimeout(debounceTimeout.current);
        debounceTimeout.current = setTimeout(() => {
            fetchOffenders(val);
        }, 300);
    };

    const handleFormSuccess = () => {
        setShowForm(false);
        fetchOffenders();
    };

    const getBadgeColor = (cat) => {
        switch(cat) {
            case 'Critical': return 'bg-red-500/20 text-red-600 border-red-500/50';
            case 'High': return 'bg-orange-500/20 text-orange-600 border-orange-500/50';
            case 'Medium': return 'bg-yellow-500/20 text-yellow-600 border-yellow-500/50';
            case 'Low': return 'bg-green-500/20 text-green-600 border-green-500/50';
            default: return 'bg-slate-50 text-slate-700 border-slate-300';
        }
    };

    return (
        <div className="flex flex-col h-full">
            <div className="p-4 border-b border-slate-200 space-y-3">
                <div className="relative">
                    <Search size={16} className="absolute left-3 top-1/2 -translate-y-1/2 text-gray-600" />
                    <input 
                        type="text" 
                        placeholder="Search by name..." 
                        value={q}
                        onChange={handleSearch}
                        className="w-full pl-9 pr-4 py-2 bg-slate-100 border border-slate-200 rounded-lg text-sm text-slate-800 focus:outline-none focus:border-indigo-500"
                    />
                </div>
                <div className="flex items-center justify-between">
                    <select 
                        value={riskCat} 
                        onChange={(e) => setRiskCat(e.target.value)}
                        className="bg-slate-100 border border-slate-200 rounded-lg px-2 py-1.5 text-sm text-slate-800 focus:outline-none focus:border-indigo-500"
                    >
                        <option value="">All Risks</option>
                        <option value="Low">Low</option>
                        <option value="Medium">Medium</option>
                        <option value="High">High</option>
                        <option value="Critical">Critical</option>
                    </select>
                    {canAdd && (
                        <button 
                            onClick={() => setShowForm(true)}
                            className="bg-indigo-600 hover:bg-indigo-700 p-1.5 rounded-lg text-slate-800 transition-colors"
                            title="Add Offender"
                        >
                            <Plus size={18} />
                        </button>
                    )}
                </div>
            </div>

            <div className="flex-1 overflow-y-auto p-2 space-y-2">
                {loading ? (
                    <div className="text-center p-4 text-gray-600">Loading...</div>
                ) : offenders.length === 0 ? (
                    <div className="text-center p-4 text-gray-600">No offenders found.</div>
                ) : (
                    offenders.map(o => (
                        <div 
                            key={o.id}
                            onClick={() => onSelect(o.id)}
                            className={`p-3 rounded-lg border cursor-pointer transition-colors ${
                                selectedId === o.id 
                                    ? 'bg-white border-indigo-500' 
                                    : 'bg-slate-100 border-slate-200 hover:border-slate-300'
                            }`}
                        >
                            <div className="flex items-center gap-3">
                                {o.photo_url ? (
                                    <img src={o.photo_url} alt={o.name} className="w-10 h-10 rounded-full object-cover" />
                                ) : (
                                    <UserCircle size={40} className="text-slate-600" />
                                )}
                                <div className="flex-1 min-w-0">
                                    <h3 className="text-sm font-bold text-slate-800 truncate">{o.name}</h3>
                                    <p className="text-xs text-gray-600 font-mono truncate">
                                        {o.cnic ? `${o.cnic.substring(0,6)}XXXXX-${o.cnic.substring(o.cnic.length - 1)}` : 'No CNIC'}
                                    </p>
                                </div>
                                {o.risk_category && (
                                    <div className={`text-xs px-2 py-1 border rounded font-semibold ${getBadgeColor(o.risk_category)}`}>
                                        {o.risk_score}
                                    </div>
                                )}
                            </div>
                        </div>
                    ))
                )}
            </div>

            {showForm && (
                <OffenderForm 
                    onClose={() => setShowForm(false)} 
                    onSuccess={handleFormSuccess} 
                />
            )}
        </div>
    );
}
