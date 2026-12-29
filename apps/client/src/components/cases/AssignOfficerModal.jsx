import React, { useState } from 'react';
import { useAuth } from '../../context/AuthContext';
import caseService from '../../services/caseService';
import { X, Loader2 } from 'lucide-react';

const OFFICER_ROLES = ['lead_investigator', 'supporting', 'forensics', 'surveillance'];

export default function AssignOfficerModal({ caseId, existingOfficerIds = [], onClose, onSuccess }) {
    const [officerId, setOfficerId] = useState('');
    const [role, setRole] = useState('supporting');
    const [loading, setLoading] = useState(false);
    const [error, setError] = useState('');

    const handleSubmit = async (e) => {
        e.preventDefault();
        if (!officerId) { setError('Officer ID is required'); return; }
        if (existingOfficerIds.includes(parseInt(officerId))) {
            setError('This officer is already assigned to the case'); return;
        }
        setLoading(true); setError('');
        try {
            await caseService.assignOfficer(caseId, { officer_id: parseInt(officerId), role });
            onSuccess();
        } catch (err) {
            setError(err.response?.data?.error || err.message);
        } finally { setLoading(false); }
    };

    return (
        <div className="fixed inset-0 bg-slate-900/40 backdrop-blur-sm z-50 flex items-center justify-center p-4">
            <div className="bg-[var(--bg-card)] border border-slate-200 rounded-xl w-full max-w-sm shadow-xl">
                <div className="flex justify-between items-center p-4 border-b border-slate-200">
                    <h2 className="text-lg font-bold text-slate-800">Assign Officer</h2>
                    <button onClick={onClose} className="text-gray-600 hover:text-slate-800"><X size={18} /></button>
                </div>
                <form onSubmit={handleSubmit} className="p-4 space-y-4">
                    {error && <div className="bg-red-500/10 border border-red-500/50 text-red-600 p-2 rounded text-sm">{error}</div>}
                    <div>
                        <label className="block text-xs text-gray-600 mb-1">Officer User ID *</label>
                        <input type="number" value={officerId} onChange={e => setOfficerId(e.target.value)} className="w-full bg-white border border-slate-300 rounded px-3 py-2 text-sm text-slate-800" placeholder="Enter user ID" />
                    </div>
                    <div>
                        <label className="block text-xs text-gray-600 mb-1">Role</label>
                        <select value={role} onChange={e => setRole(e.target.value)} className="w-full bg-white border border-slate-300 rounded px-3 py-2 text-sm text-slate-800">
                            {OFFICER_ROLES.map(r => <option key={r} value={r}>{r.replace('_', ' ')}</option>)}
                        </select>
                    </div>
                    {existingOfficerIds.length > 0 && (
                        <p className="text-xs text-gray-600">Currently assigned: {existingOfficerIds.join(', ')}</p>
                    )}
                    <button type="submit" disabled={loading} className="w-full bg-indigo-600 hover:bg-indigo-700 text-white py-2 rounded text-sm font-medium flex justify-center items-center gap-2">
                        {loading ? <Loader2 size={14} className="animate-spin" /> : 'Assign Officer'}
                    </button>
                </form>
            </div>
        </div>
    );
}
