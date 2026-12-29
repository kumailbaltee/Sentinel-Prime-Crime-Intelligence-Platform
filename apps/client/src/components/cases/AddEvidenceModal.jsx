import React, { useState } from 'react';
import caseService from '../../services/caseService';
import { X, Loader2 } from 'lucide-react';

export default function AddEvidenceModal({ caseId, onClose, onSuccess }) {
    const [title, setTitle] = useState('');
    const [fileUrl, setFileUrl] = useState('');
    const [fileType, setFileType] = useState('');
    const [description, setDescription] = useState('');
    const [loading, setLoading] = useState(false);
    const [error, setError] = useState('');

    const handleSubmit = async (e) => {
        e.preventDefault();
        setLoading(true);
        setError('');
        try {
            await caseService.linkEvidence(caseId, { title, file_url: fileUrl, file_type: fileType, description });
            onSuccess();
        } catch (err) {
            setError(err.response?.data?.error || 'Failed to add evidence');
        } finally {
            setLoading(false);
        }
    };

    return (
        <div className="fixed inset-0 bg-slate-900/40 backdrop-blur-sm z-50 flex items-center justify-center p-4">
            <div className="bg-[var(--bg-card)] border border-slate-200 rounded-xl w-full max-w-md shadow-2xl">
                <div className="flex justify-between items-center p-6 border-b border-slate-200">
                    <h2 className="text-lg font-bold text-slate-800">Add Evidence</h2>
                    <button onClick={onClose} className="text-gray-600 hover:text-slate-800"><X size={20} /></button>
                </div>
                
                <form onSubmit={handleSubmit} className="p-6 space-y-4">
                    {error && <div className="text-red-600 text-sm p-3 bg-red-50/30 border border-red-200 rounded">{error}</div>}
                    
                    <div>
                        <label className="block text-sm text-gray-600 mb-1">Title *</label>
                        <input required value={title} onChange={e => setTitle(e.target.value)} className="w-full bg-white border border-slate-300 rounded px-3 py-2 text-slate-800" placeholder="CCTV Footage" />
                    </div>
                    
                    <div>
                        <label className="block text-sm text-gray-600 mb-1">File URL *</label>
                        <input required type="url" value={fileUrl} onChange={e => setFileUrl(e.target.value)} className="w-full bg-white border border-slate-300 rounded px-3 py-2 text-slate-800" placeholder="https://..." />
                    </div>
                    
                    <div>
                        <label className="block text-sm text-gray-600 mb-1">File Type</label>
                        <input value={fileType} onChange={e => setFileType(e.target.value)} className="w-full bg-white border border-slate-300 rounded px-3 py-2 text-slate-800" placeholder="video/mp4, image/jpeg..." />
                    </div>
                    
                    <div>
                        <label className="block text-sm text-gray-600 mb-1">Description</label>
                        <textarea value={description} onChange={e => setDescription(e.target.value)} className="w-full bg-white border border-slate-300 rounded px-3 py-2 text-slate-800" rows={3} placeholder="Details about this evidence..." />
                    </div>

                    <div className="pt-2">
                        <button type="submit" disabled={loading} className="w-full flex justify-center py-2 bg-indigo-600 hover:bg-indigo-700 text-white rounded font-medium disabled:opacity-50 transition-colors">
                            {loading ? <Loader2 className="animate-spin" size={20} /> : 'Add Evidence'}
                        </button>
                    </div>
                </form>
            </div>
        </div>
    );
}
