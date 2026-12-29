import React, { useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import threatService from '../../services/threatService';
import caseService from '../../services/caseService';
import AnalysisResult from './AnalysisResult';
import { X, RefreshCw, Loader2, Briefcase } from 'lucide-react';

export default function ReportDetailModal({ reportId, onClose, onReanalyzed }) {
    const [report, setReport] = useState(null);
    const [relatedCase, setRelatedCase] = useState(null);
    const [loading, setLoading] = useState(true);
    const [reanalyzing, setReanalyzing] = useState(false);

    useEffect(() => {
        const load = async () => {
            setLoading(true);
            setRelatedCase(null);
            try {
                const data = await threatService.getReportById(reportId);
                setReport(data);
                if (data.related_case_id) {
                    try {
                        const caseData = await caseService.getCaseById(data.related_case_id);
                        setRelatedCase(caseData);
                    } catch {
                        setRelatedCase(null);
                    }
                }
            } catch (err) {
                console.error(err);
            } finally {
                setLoading(false);
            }
        };
        load();
    }, [reportId]);

    const handleReanalyze = async () => {
        setReanalyzing(true);
        try {
            const result = await threatService.reAnalyzeReport(reportId);
            if (result.analysis) {
                setReport((prev) => ({
                    ...prev,
                    threat_level: result.analysis.threat_level,
                    confidence: result.analysis.confidence,
                    summary: result.analysis.summary,
                }));
            }
            if (onReanalyzed) onReanalyzed();
        } catch (err) {
            console.error(err);
        } finally {
            setReanalyzing(false);
        }
    };

    return (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/50 backdrop-blur-sm p-4" onClick={onClose}>
            <div className="bg-[var(--bg-card)] border border-slate-200 rounded-2xl w-full max-w-4xl max-h-[90vh] overflow-hidden flex flex-col" onClick={(e) => e.stopPropagation()}>
                <div className="flex items-center justify-between p-6 border-b border-slate-200">
                    <div>
                        <h2 className="text-xl font-bold text-slate-800">{report?.title || 'Report Detail'}</h2>
                        {report && (
                            <p className="text-xs text-gray-600 mt-0.5">
                                Submitted by {report.submitted_by_name || 'Unknown'} · {new Date(report.submitted_at).toLocaleString()}
                            </p>
                        )}
                    </div>
                    <div className="flex items-center gap-2">
                        <button
                            onClick={handleReanalyze}
                            disabled={reanalyzing}
                            className="flex items-center gap-2 px-3 py-1.5 bg-indigo-600/20 border border-indigo-600 text-indigo-600 text-sm rounded-lg hover:bg-indigo-600/30 transition-colors disabled:opacity-50"
                        >
                            {reanalyzing ? <Loader2 size={14} className="animate-spin" /> : <RefreshCw size={14} />}
                            Re-analyze
                        </button>
                        <button onClick={onClose} className="p-2 hover:bg-slate-50 rounded-lg transition-colors">
                            <X size={20} className="text-gray-600" />
                        </button>
                    </div>
                </div>

                <div className="flex-1 overflow-y-auto p-6 space-y-6">
                    {loading ? (
                        <div className="flex items-center justify-center h-40 text-gray-600">
                            <Loader2 size={28} className="animate-spin" />
                        </div>
                    ) : !report ? (
                        <div className="text-gray-600 text-center py-12">Report not found.</div>
                    ) : (
                        <>
                            {report.related_case_id && (
                                <div className="bg-white/50 border border-slate-300 rounded-xl p-4">
                                    <h3 className="text-sm font-bold text-slate-800 flex items-center gap-2 mb-2">
                                        <Briefcase size={16} className="text-indigo-600" /> Related Case
                                    </h3>
                                    {relatedCase ? (
                                        <div className="flex justify-between items-center">
                                            <div>
                                                <p className="font-mono text-indigo-600 text-sm">{relatedCase.case_id}</p>
                                                <p className="text-slate-800 text-sm font-medium">{relatedCase.title}</p>
                                                <p className="text-xs text-gray-600">{relatedCase.district} · {relatedCase.status}</p>
                                            </div>
                                            <Link
                                                to={`/cases/${relatedCase.id}`}
                                                className="text-sm bg-indigo-600 hover:bg-indigo-700 text-white px-3 py-1.5 rounded-lg"
                                                onClick={onClose}
                                            >
                                                Open Case
                                            </Link>
                                        </div>
                                    ) : (
                                        <p className="text-sm text-gray-600">
                                            Linked to case record #{report.related_case_id}
                                            <Link to={`/cases/${report.related_case_id}`} className="text-indigo-600 ml-2 hover:underline" onClick={onClose}>
                                                View case
                                            </Link>
                                        </p>
                                    )}
                                </div>
                            )}

                            <AnalysisResult
                                report={report}
                                analysis={{
                                    threat_level: report.threat_level,
                                    confidence: report.confidence,
                                    probabilities: {},
                                    entities: {
                                        persons: report.entities?.filter((e) => e.entity_type === 'person').map((e) => e.entity_text) || [],
                                        locations: report.entities?.filter((e) => e.entity_type === 'location').map((e) => e.entity_text) || [],
                                        organizations: report.entities?.filter((e) => e.entity_type === 'organization').map((e) => e.entity_text) || [],
                                    },
                                    flagged_keywords: report.entities?.filter((e) => e.entity_type === 'keyword').map((e) => e.entity_text) || [],
                                    summary: report.summary,
                                }}
                            />
                        </>
                    )}
                </div>
            </div>
        </div>
    );
}
