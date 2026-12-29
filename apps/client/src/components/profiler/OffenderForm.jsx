import React, { useState } from 'react';
import profilerService from '../../services/profilerService';
import { X, Loader2 } from 'lucide-react';

export default function OffenderForm({ offender, onClose, onSuccess }) {
    const [formData, setFormData] = useState({
        name: offender?.name || '',
        dob: offender?.dob ? offender.dob.split('T')[0] : '',
        cnic: offender?.cnic || '',
        gender: offender?.gender || 'Male',
        nationality: offender?.nationality || 'Pakistani',
        address: offender?.address || ''
    });
    const [loading, setLoading] = useState(false);
    const [error, setError] = useState('');

    const handleChange = (e) => {
        let val = e.target.value;
        if (e.target.name === 'cnic') {
            // enforce format XXXXX-XXXXXXX-X
            val = val.replace(/\D/g, '');
            if (val.length > 13) val = val.substring(0, 13);
            if (val.length > 12) val = `${val.substring(0,5)}-${val.substring(5,12)}-${val.substring(12,13)}`;
            else if (val.length > 5) val = `${val.substring(0,5)}-${val.substring(5,12)}`;
        }
        setFormData({ ...formData, [e.target.name]: val });
    };

    const handleSubmit = async (e) => {
        e.preventDefault();
        setLoading(true);
        setError('');
        
        try {
            if (formData.cnic.length !== 15) {
                throw new Error('CNIC must be 13 digits (format: XXXXX-XXXXXXX-X)');
            }
            if (offender) {
                await profilerService.updateOffender(offender.id, formData);
            } else {
                await profilerService.createOffender(formData);
            }
            onSuccess();
        } catch (err) {
            setError(err.response?.data?.error || err.message || 'Operation failed');
        } finally {
            setLoading(false);
        }
    };

    return (
        <div className="fixed inset-0 bg-slate-900/40 backdrop-blur-sm z-50 flex items-center justify-center p-4">
            <div className="bg-[var(--bg-card)] border border-slate-200 rounded-xl w-full max-w-lg shadow-xl">
                <div className="flex justify-between items-center p-6 border-b border-slate-200">
                    <h2 className="text-xl font-bold text-slate-800">{offender ? 'Edit Offender' : 'Add New Offender'}</h2>
                    <button onClick={onClose} className="text-gray-600 hover:text-slate-800"><X size={20} /></button>
                </div>
                <form onSubmit={handleSubmit} className="p-6 space-y-4">
                    {error && <div className="bg-red-500/10 border border-red-500/50 text-red-600 p-3 rounded text-sm">{error}</div>}
                    
                    <div>
                        <label className="block text-sm text-gray-600 mb-1">Full Name *</label>
                        <input name="name" required value={formData.name} onChange={handleChange} className="w-full bg-white border border-slate-300 rounded px-3 py-2 text-slate-800" />
                    </div>
                    
                    <div className="grid grid-cols-2 gap-4">
                        <div>
                            <label className="block text-sm text-gray-600 mb-1">CNIC *</label>
                            <input name="cnic" required pattern="^\d{5}-\d{7}-\d{1}$" placeholder="XXXXX-XXXXXXX-X" value={formData.cnic} onChange={handleChange} className="w-full bg-white border border-slate-300 rounded px-3 py-2 text-slate-800 font-mono" />
                        </div>
                        <div>
                            <label className="block text-sm text-gray-600 mb-1">Date of Birth *</label>
                            <input name="dob" type="date" required value={formData.dob} onChange={handleChange} className="w-full bg-white border border-slate-300 rounded px-3 py-2 text-slate-800" />
                        </div>
                    </div>
                    
                    <div className="grid grid-cols-2 gap-4">
                        <div>
                            <label className="block text-sm text-gray-600 mb-1">Gender *</label>
                            <select name="gender" value={formData.gender} onChange={handleChange} className="w-full bg-white border border-slate-300 rounded px-3 py-2 text-slate-800">
                                <option>Male</option>
                                <option>Female</option>
                                <option>Other</option>
                            </select>
                        </div>
                        <div>
                            <label className="block text-sm text-gray-600 mb-1">Nationality</label>
                            <input name="nationality" value={formData.nationality} onChange={handleChange} className="w-full bg-white border border-slate-300 rounded px-3 py-2 text-slate-800" />
                        </div>
                    </div>
                    
                    <div>
                        <label className="block text-sm text-gray-600 mb-1">Address</label>
                        <textarea name="address" rows="2" value={formData.address} onChange={handleChange} className="w-full bg-white border border-slate-300 rounded px-3 py-2 text-slate-800"></textarea>
                    </div>
                    
                    <div className="pt-4 flex justify-end gap-3">
                        <button type="button" onClick={onClose} className="px-4 py-2 text-gray-600 hover:text-slate-800 transition-colors">Cancel</button>
                        <button type="submit" disabled={loading} className="bg-indigo-600 hover:bg-indigo-700 text-white px-6 py-2 rounded-lg font-medium flex items-center gap-2">
                            {loading ? <Loader2 size={16} className="animate-spin" /> : null}
                            {offender ? 'Save Changes' : 'Create Offender'}
                        </button>
                    </div>
                </form>
            </div>
        </div>
    );
}
