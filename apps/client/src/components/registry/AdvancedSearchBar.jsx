import React, { useState } from 'react';
import { Search, Filter, X, ChevronDown, ChevronUp } from 'lucide-react';

export default function AdvancedSearchBar({ onSearch }) {
    const [q, setQ] = useState('');
    const [expanded, setExpanded] = useState(false);
    
    const [filters, setFilters] = useState({
        status: '',
        risk_level: '',
        crime_type: '',
        nationality: '',
        date_from: '',
        date_to: ''
    });

    const activeFilterCount = Object.values(filters).filter(Boolean).length;

    const handleSearch = (e) => {
        if (e) e.preventDefault();
        onSearch({ q, ...filters });
    };

    const handleClear = () => {
        setQ('');
        const reset = { status: '', risk_level: '', crime_type: '', nationality: '', date_from: '', date_to: '' };
        setFilters(reset);
        onSearch({ q: '', ...reset });
    };

    const CRIME_TYPES = ['Theft', 'Assault', 'Robbery', 'Cybercrime', 'Vehicle Theft', 'Kidnapping', 'Fraud', 'Murder'];

    return (
        <div className="bg-[var(--bg-card)] border border-slate-200 rounded-xl p-4">
            <form onSubmit={handleSearch} className="flex gap-3">
                <div className="relative flex-1">
                    <Search size={18} className="absolute left-3 top-1/2 -translate-y-1/2 text-gray-600" />
                    <input 
                        type="text" 
                        placeholder="Search by name, CNIC, or general keyword..." 
                        value={q}
                        onChange={(e) => setQ(e.target.value)}
                        className="w-full pl-10 pr-4 py-2 bg-slate-100 border border-slate-200 rounded-lg text-slate-800 focus:outline-none focus:border-indigo-500 transition-colors"
                    />
                </div>
                <button type="submit" className="bg-indigo-600 hover:bg-indigo-700 text-white px-6 py-2 rounded-lg font-medium transition-colors">
                    Search
                </button>
                <button 
                    type="button" 
                    onClick={() => setExpanded(!expanded)}
                    className={`flex items-center gap-2 px-4 py-2 rounded-lg font-medium transition-colors ${expanded ? 'bg-slate-50 text-slate-800' : 'bg-white text-gray-600 hover:text-slate-800'}`}
                >
                    <Filter size={16} /> 
                    Filters
                    {activeFilterCount > 0 && <span className="bg-indigo-500 text-white text-xs px-1.5 py-0.5 rounded-full">{activeFilterCount}</span>}
                    {expanded ? <ChevronUp size={16} /> : <ChevronDown size={16} />}
                </button>
            </form>

            {expanded && (
                <div className="mt-4 pt-4 border-t border-slate-200 grid grid-cols-1 md:grid-cols-3 gap-4">
                    <div>
                        <label className="block text-xs text-gray-600 mb-1">Status</label>
                        <select value={filters.status} onChange={e => setFilters({...filters, status: e.target.value})} className="w-full bg-slate-100 border border-slate-200 rounded px-3 py-2 text-sm text-slate-800">
                            <option value="">All Statuses</option>
                            <option value="active">Active</option>
                            <option value="inactive">Inactive</option>
                            <option value="imprisoned">Imprisoned</option>
                            <option value="deceased">Deceased</option>
                        </select>
                    </div>
                    <div>
                        <label className="block text-xs text-gray-600 mb-1">Risk Level</label>
                        <select value={filters.risk_level} onChange={e => setFilters({...filters, risk_level: e.target.value})} className="w-full bg-slate-100 border border-slate-200 rounded px-3 py-2 text-sm text-slate-800">
                            <option value="">All Risk Levels</option>
                            <option value="Low">Low</option>
                            <option value="Medium">Medium</option>
                            <option value="High">High</option>
                            <option value="Critical">Critical</option>
                        </select>
                    </div>
                    <div>
                        <label className="block text-xs text-gray-600 mb-1">Crime Type</label>
                        <select value={filters.crime_type} onChange={e => setFilters({...filters, crime_type: e.target.value})} className="w-full bg-slate-100 border border-slate-200 rounded px-3 py-2 text-sm text-slate-800">
                            <option value="">All Crime Types</option>
                            {CRIME_TYPES.map(c => <option key={c} value={c}>{c}</option>)}
                        </select>
                    </div>
                    <div>
                        <label className="block text-xs text-gray-600 mb-1">Nationality</label>
                        <input type="text" placeholder="e.g. Pakistani" value={filters.nationality} onChange={e => setFilters({...filters, nationality: e.target.value})} className="w-full bg-slate-100 border border-slate-200 rounded px-3 py-2 text-sm text-slate-800" />
                    </div>
                    <div>
                        <label className="block text-xs text-gray-600 mb-1">Added From</label>
                        <input type="date" value={filters.date_from} onChange={e => setFilters({...filters, date_from: e.target.value})} className="w-full bg-slate-100 border border-slate-200 rounded px-3 py-2 text-sm text-slate-800" />
                    </div>
                    <div>
                        <label className="block text-xs text-gray-600 mb-1">Added To</label>
                        <input type="date" value={filters.date_to} onChange={e => setFilters({...filters, date_to: e.target.value})} className="w-full bg-slate-100 border border-slate-200 rounded px-3 py-2 text-sm text-slate-800" />
                    </div>
                    
                    <div className="md:col-span-3 flex justify-end">
                        <button type="button" onClick={handleClear} className="text-sm text-gray-600 hover:text-slate-800 flex items-center gap-1">
                            <X size={14} /> Clear All Filters
                        </button>
                    </div>
                </div>
            )}
        </div>
    );
}
