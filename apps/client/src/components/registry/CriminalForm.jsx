import React, { useState } from 'react';
import registryService from '../../services/registryService';
import { X, Loader2 } from 'lucide-react';

export default function CriminalForm({ criminal, onClose, onSuccess }) {
    const [formData, setFormData] = useState({
        name: criminal?.name || '',
        dob: criminal?.dob ? criminal.dob.split('T')[0] : '',
        cnic: criminal?.cnic || '',
        gender: criminal?.gender || 'Male',
        nationality: criminal?.nationality || 'Pakistani',
        address: criminal?.address || '',
        status: criminal?.status || 'active',
        photo_url: criminal?.photo_url || ''
    });
    const [loading, setLoading] = useState(false);
    const [error, setError] = useState('');

    const handleChange = (e) => {
        let val = e.target.value;
        if (e.target.name === 'cnic' && !criminal) { // Only format CNIC on create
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
            if (!criminal && !/^\d{5}-\d{7}-\d{1}$/.test(formData.cnic)) {
                throw new Error('CNIC must match format XXXXX-XXXXXXX-X');
            }
            if (criminal) {
                await registryService.updateCriminal(criminal.id, formData);
            } else {
                await registryService.createCriminal(formData);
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
            <div className="bg-[var(--bg-card)] border border-slate-200 rounded-xl w-full max-w-lg shadow-xl flex flex-col max-h-[90vh]">
                <div className="flex justify-between items-center p-6 border-b border-slate-200">
                    <h2 className="text-xl font-bold text-slate-800">{criminal ? 'Edit Criminal Record' : 'New Criminal Record'}</h2>
                    <button onClick={onClose} className="text-gray-600 hover:text-slate-800"><X size={20} /></button>
                </div>
                <form onSubmit={handleSubmit} className="p-6 overflow-y-auto space-y-4">
                    {error && <div className="bg-red-500/10 border border-red-500/50 text-red-600 p-3 rounded text-sm">{error}</div>}
                    
                    <div>
                        <label className="block text-sm text-gray-600 mb-1">Full Name *</label>
                        <input name="name" required value={formData.name} onChange={handleChange} className="w-full bg-white border border-slate-300 rounded px-3 py-2 text-slate-800" />
                    </div>
                    
                    <div className="grid grid-cols-2 gap-4">
                        <div>
                            <label className="block text-sm text-gray-600 mb-1">CNIC *</label>
                            <input name="cnic" required pattern="^\d{5}-\d{7}-\d{1}$" placeholder="XXXXX-XXXXXXX-X" value={formData.cnic} onChange={handleChange} disabled={!!criminal} className={`w-full border rounded px-3 py-2 font-mono ${criminal ? 'bg-slate-50 text-gray-600 border-slate-200 cursor-not-allowed' : 'bg-white border-slate-300 text-slate-800'}`} />
                        </div>
                        <div>
                            <label className="block text-sm text-gray-600 mb-1">Date of Birth *</label>
                            <input name="dob" type="date" required value={formData.dob} onChange={handleChange} className="w-full bg-white border border-slate-300 rounded px-3 py-2 text-slate-800" />
                        </div>
                    </div>
                    
                    <div className="grid grid-cols-2 gap-4">
                        <div>
                            <label className="block text-sm text-gray-600 mb-1">Gender</label>
                            <select name="gender" value={formData.gender} onChange={handleChange} className="w-full bg-white border border-slate-300 rounded px-3 py-2 text-slate-800">
                                <option value="Male">Male</option>
                                <option value="Female">Female</option>
                                <option value="Other">Other</option>
                            </select>
                        </div>
                        <div>
                            <label className="block text-sm text-gray-600 mb-1">Nationality</label>
                            <input name="nationality" value={formData.nationality} onChange={handleChange} className="w-full bg-white border border-slate-300 rounded px-3 py-2 text-slate-800" />
                        </div>
                    </div>
                    
                    <div>
                        <label className="block text-sm text-gray-600 mb-1">Status</label>
                        <select name="status" value={formData.status} onChange={handleChange} className="w-full bg-white border border-slate-300 rounded px-3 py-2 text-slate-800">
                            <option value="active">Active</option>
                            <option value="inactive">Inactive</option>
                            <option value="imprisoned">Imprisoned</option>
                            <option value="deceased">Deceased</option>
                        </select>
                    </div>

                    <div>
                        <label className="block text-sm text-gray-600 mb-1">Address</label>
                        <textarea name="address" rows="2" value={formData.address} onChange={handleChange} className="w-full bg-white border border-slate-300 rounded px-3 py-2 text-slate-800"></textarea>
                    </div>

                    <div>
                        <label className="block text-sm text-gray-600 mb-1">Photo URL</label>
                        <input name="photo_url" value={formData.photo_url} onChange={handleChange} placeholder="https://..." className="w-full bg-white border border-slate-300 rounded px-3 py-2 text-slate-800" />
                    </div>
                    
                    <div className="pt-4 flex justify-end gap-3 border-t border-slate-200">
                        <button type="button" onClick={onClose} className="px-4 py-2 text-gray-600 hover:text-slate-800 transition-colors">Cancel</button>
                        <button type="submit" disabled={loading} className="bg-indigo-600 hover:bg-indigo-700 text-white px-6 py-2 rounded-lg font-medium flex items-center gap-2">
                            {loading ? <Loader2 size={16} className="animate-spin" /> : null}
                            {criminal ? 'Save Changes' : 'Create Record'}
                        </button>
                    </div>
                </form>
            </div>
        </div>
    );
}
