import React, { useState } from 'react';
import registryService from '../../services/registryService';
import { X, Loader2 } from 'lucide-react';

export default function ConvictionForm({ criminalId, onClose, onSuccess }) {
    const [formData, setFormData] = useState({ crime_type: 'Theft', conviction_date: '', sentence: '', court: '', status: 'convicted' });
    const [loading, setLoading] = useState(false);

    const handleSubmit = async (e) => {
        e.preventDefault();
        setLoading(true);
        try {
            await registryService.addConvictionRecord(criminalId, formData);
            onSuccess();
        } catch (err) {
            alert(err.response?.data?.error || err.message);
        } finally {
            setLoading(false);
        }
    };

    const CRIME_TYPES = ['Theft', 'Assault', 'Robbery', 'Cybercrime', 'Vehicle Theft', 'Kidnapping', 'Fraud', 'Murder'];

    return (
        <div className="fixed inset-0 bg-slate-900/40 backdrop-blur-sm z-50 flex items-center justify-center p-4">
            <div className="bg-[var(--bg-card)] border border-slate-200 rounded-xl w-full max-w-sm shadow-xl">
                <div className="flex justify-between items-center p-4 border-b border-slate-200">
                    <h2 className="text-lg font-bold text-slate-800">Add Conviction</h2>
                    <button onClick={onClose} className="text-gray-600 hover:text-slate-800"><X size={18} /></button>
                </div>
                <form onSubmit={handleSubmit} className="p-4 space-y-3">
                    <div>
                        <label className="block text-xs text-gray-600 mb-1">Crime Type *</label>
                        <select required value={formData.crime_type} onChange={e=>setFormData({...formData, crime_type: e.target.value})} className="w-full bg-white border border-slate-300 rounded px-3 py-2 text-sm text-slate-800">
                            {CRIME_TYPES.map(c => <option key={c} value={c}>{c}</option>)}
                        </select>
                    </div>
                    <div>
                        <label className="block text-xs text-gray-600 mb-1">Date *</label>
                        <input type="date" required value={formData.conviction_date} onChange={e=>setFormData({...formData, conviction_date: e.target.value})} className="w-full bg-white border border-slate-300 rounded px-3 py-2 text-sm text-slate-800" />
                    </div>
                    <div>
                        <label className="block text-xs text-gray-600 mb-1">Sentence</label>
                        <input type="text" value={formData.sentence} onChange={e=>setFormData({...formData, sentence: e.target.value})} className="w-full bg-white border border-slate-300 rounded px-3 py-2 text-sm text-slate-800" />
                    </div>
                    <div>
                        <label className="block text-xs text-gray-600 mb-1">Court</label>
                        <input type="text" value={formData.court} onChange={e=>setFormData({...formData, court: e.target.value})} className="w-full bg-white border border-slate-300 rounded px-3 py-2 text-sm text-slate-800" />
                    </div>
                    <div>
                        <label className="block text-xs text-gray-600 mb-1">Status</label>
                        <select value={formData.status} onChange={e=>setFormData({...formData, status: e.target.value})} className="w-full bg-white border border-slate-300 rounded px-3 py-2 text-sm text-slate-800">
                            <option value="convicted">Convicted</option>
                            <option value="acquitted">Acquitted</option>
                            <option value="appealing">Appealing</option>
                            <option value="served">Served</option>
                        </select>
                    </div>
                    <div className="pt-2">
                        <button type="submit" disabled={loading} className="bg-indigo-600 hover:bg-indigo-700 text-white px-4 py-2 rounded text-sm w-full flex justify-center items-center gap-2">
                            {loading ? <Loader2 size={14} className="animate-spin" /> : 'Save Record'}
                        </button>
                    </div>
                </form>
            </div>
        </div>
    );
}
