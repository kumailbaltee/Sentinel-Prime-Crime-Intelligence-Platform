import React, { useState } from 'react';
import threatService from '../../services/threatService';
import caseService from '../../services/caseService';
import { Loader2, FileText, AlertCircle, Search } from 'lucide-react';

export default function ReportSubmitForm({ onAnalysis }) {
    const [title, setTitle] = useState('');
    const [content, setContent] = useState('');
    const [relatedCaseId, setRelatedCaseId] = useState('');
    const [caseSearch, setCaseSearch] = useState('');
    const [caseResults, setCaseResults] = useState([]);
    const [searchingCases, setSearchingCases] = useState(false);
    const [loading, setLoading] = useState(false);
    const [error, setError] = useState('');

    const handleSearchCases = async () => {
        if (!caseSearch.trim()) return;
        setSearchingCases(true);
        try {
            const res = await caseService.getCases({ q: caseSearch.trim(), limit: 8 });
            setCaseResults(res.data || []);
        } catch (err) {
            console.error(err);
            setCaseResults([]);
        } finally {
            setSearchingCases(false);
        }
    };

    const handleSubmit = async (e) => {
        e.preventDefault();
        if (!title.trim() || !content.trim()) {
            setError('Both title and content are required.');
            return;
        }
        setLoading(true);
        setError('');
        try {
            const result = await threatService.submitReport(
                title.trim(),
                content.trim(),
                relatedCaseId ? parseInt(relatedCaseId, 10) : null
            );
            onAnalysis(result);
            setTitle('');
            setContent('');
            setRelatedCaseId('');
            setCaseSearch('');
            setCaseResults([]);
        } catch (err) {
            setError(err.response?.data?.error || 'Failed to submit report. Is the ML service running?');
        } finally {
            setLoading(false);
        }
    };

    return (
        <div className="bg-[var(--bg-card)] p-6 rounded-xl border border-slate-200 h-full flex flex-col">
            <h2 className="text-xl font-bold text-slate-800 mb-1 flex items-center gap-2">
                <FileText size={22} className="text-indigo-600" />
                Submit Intelligence Report
            </h2>
            <p className="text-gray-600 text-sm mb-5">Submit a report for AI-powered threat classification and entity extraction.</p>

            {error && (
                <div className="mb-4 flex items-start gap-2 bg-red-50/20 border border-red-200 text-red-600 text-sm rounded-lg px-4 py-3">
                    <AlertCircle size={16} className="mt-0.5 shrink-0" />
                    {error}
                </div>
            )}

            <form onSubmit={handleSubmit} className="flex flex-col flex-1 gap-4">
                <div>
                    <label className="block text-sm font-medium text-gray-600 mb-1">Report Title</label>
                    <input
                        type="text"
                        value={title}
                        onChange={(e) => setTitle(e.target.value)}
                        placeholder="e.g., Suspicious Activity Near Cantonment Area"
                        className="w-full bg-white border border-slate-300 rounded-lg px-4 py-2 text-slate-800 text-sm placeholder-gray-500 focus:outline-none focus:border-indigo-500 transition-colors"
                        disabled={loading}
                        required
                        minLength={5}
                    />
                </div>

                <div>
                    <label className="block text-sm font-medium text-gray-600 mb-1">Link to Case (optional)</label>
                    <div className="flex gap-2 mb-2">
                        <input
                            type="text"
                            value={caseSearch}
                            onChange={(e) => setCaseSearch(e.target.value)}
                            placeholder="Search by case ID, title..."
                            className="flex-1 bg-white border border-slate-300 rounded-lg px-4 py-2 text-slate-800 text-sm placeholder-gray-500 focus:outline-none focus:border-indigo-500"
                            disabled={loading}
                        />
                        <button
                            type="button"
                            onClick={handleSearchCases}
                            disabled={searchingCases || !caseSearch.trim()}
                            className="px-3 py-2 bg-slate-50 hover:bg-slate-100 rounded-lg text-sm flex items-center gap-1"
                        >
                            <Search size={14} />
                            {searchingCases ? '...' : 'Search'}
                        </button>
                    </div>
                    {caseResults.length > 0 && (
                        <div className="max-h-32 overflow-y-auto space-y-1 border border-slate-300 rounded-lg p-2 bg-white/50 mb-2">
                            {caseResults.map((c) => (
                                <button
                                    key={c.id}
                                    type="button"
                                    onClick={() => {
                                        setRelatedCaseId(String(c.id));
                                        setCaseSearch(`${c.case_id} — ${c.title}`);
                                        setCaseResults([]);
                                    }}
                                    className={`w-full text-left p-2 rounded text-xs hover:bg-slate-50 ${
                                        relatedCaseId === String(c.id) ? 'bg-indigo-600/20 border border-indigo-500/50' : ''
                                    }`}
                                >
                                    <span className="text-indigo-600 font-mono">{c.case_id}</span>
                                    <span className="text-gray-700 ml-2">{c.title}</span>
                                </button>
                            ))}
                        </div>
                    )}
                    <input
                        type="number"
                        value={relatedCaseId}
                        onChange={(e) => setRelatedCaseId(e.target.value)}
                        placeholder="Case database ID (auto-filled from search)"
                        className="w-full bg-white border border-slate-300 rounded-lg px-4 py-2 text-slate-800 text-sm placeholder-gray-500 focus:outline-none focus:border-indigo-500"
                        disabled={loading}
                    />
                </div>

                <div className="flex-1 flex flex-col">
                    <label className="block text-sm font-medium text-gray-600 mb-1">Report Content</label>
                    <textarea
                        value={content}
                        onChange={(e) => setContent(e.target.value)}
                        placeholder="Enter the full intelligence report text here..."
                        rows={10}
                        className="flex-1 w-full bg-white border border-slate-300 rounded-lg px-4 py-3 text-slate-800 text-sm placeholder-gray-500 focus:outline-none focus:border-indigo-500 resize-none"
                        disabled={loading}
                        required
                    />
                </div>

                <button
                    type="submit"
                    disabled={loading}
                    className="w-full bg-indigo-600 hover:bg-indigo-700 text-white font-semibold py-2.5 px-4 rounded-lg flex items-center justify-center gap-2 transition-colors disabled:opacity-60"
                >
                    {loading ? (
                        <>
                            <Loader2 size={18} className="animate-spin" />
                            Analyzing intelligence report...
                        </>
                    ) : (
                        'Analyze Report'
                    )}
                </button>
            </form>
        </div>
    );
}
