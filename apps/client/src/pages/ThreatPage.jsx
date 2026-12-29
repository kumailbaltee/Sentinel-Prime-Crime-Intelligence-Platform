import React, { useState } from 'react';
import Sidebar from '../components/dashboard/Sidebar';
import Navbar from '../components/dashboard/Navbar';
import ReportSubmitForm from '../components/threat/ReportSubmitForm';
import AnalysisResult from '../components/threat/AnalysisResult';
import ReportsList from '../components/threat/ReportsList';
import ReportDetailModal from '../components/threat/ReportDetailModal';
import ThreatTrendsChart from '../components/threat/ThreatTrendsChart';
import RecurringPatterns from '../components/threat/RecurringPatterns';
import { FileText, List, BarChart2, Shield, TrendingUp } from 'lucide-react';

const TABS = [
    { id: 'submit',   label: 'Submit & Analyze',      icon: FileText },
    { id: 'list',     label: 'Reports List',           icon: List },
    { id: 'trends',   label: 'Threat Trends',          icon: BarChart2 },
    { id: 'patterns', label: 'Recurring Patterns',     icon: TrendingUp },
];

export default function ThreatPage() {
    const [activeTab, setActiveTab] = useState('submit');
    const [analysisResult, setAnalysisResult] = useState(null);
    const [selectedReport, setSelectedReport] = useState(null);

    return (
        <div className="flex h-screen overflow-hidden" style={{ background: 'var(--bg-primary)' }}>
            <Sidebar />
            <div className="flex-1 flex flex-col min-w-0">
                <Navbar />
                <main className="flex-1 overflow-y-auto custom-scrollbar" style={{ padding: '24px' }}>

                    {/* Header */}
                    <div className="mb-6">
                        <div className="flex items-center gap-2 mb-1">
                            <Shield size={16} style={{ color: 'var(--accent)' }} />
                            <h1
                                className="font-display font-bold"
                                style={{ fontSize: 18, color: 'var(--text-primary)', letterSpacing: '0.06em' }}
                            >
                                THREAT INTELLIGENCE ANALYZER
                            </h1>
                        </div>
                        <p style={{ fontSize: 12, color: 'var(--text-muted)' }}>
                            AI-powered classification and entity extraction for intelligence reports
                        </p>
                    </div>

                    {/* Tab bar */}
                    <div
                        className="flex mb-6"
                        style={{ borderBottom: '1px solid var(--border)' }}
                    >
                        {TABS.map(tab => (
                            <button
                                key={tab.id}
                                onClick={() => setActiveTab(tab.id)}
                                className={`sp-tab${activeTab === tab.id ? ' active' : ''}`}
                            >
                                <tab.icon size={13} />
                                {tab.label}
                            </button>
                        ))}
                    </div>

                    {/* Tab content */}
                    <div className="pb-8">
                        {activeTab === 'submit' && (
                            <div className="grid grid-cols-1 lg:grid-cols-2 gap-4">
                                <ReportSubmitForm onAnalysis={setAnalysisResult} />
                                <div
                                    className="sp-card"
                                    style={{ padding: '20px' }}
                                >
                                    <h2
                                        className="font-display font-bold mb-4"
                                        style={{ fontSize: 13, color: 'var(--text-primary)', letterSpacing: '0.06em', textTransform: 'uppercase' }}
                                    >
                                        Analysis Results
                                    </h2>
                                    {analysisResult ? (
                                        <AnalysisResult
                                            report={{ content: analysisResult.content || '' }}
                                            analysis={analysisResult.analysis || analysisResult}
                                        />
                                    ) : (
                                        <div
                                            className="flex items-center justify-center rounded"
                                            style={{
                                                height: 400,
                                                border: '1px dashed var(--bg-card-hover)',
                                            }}
                                        >
                                            <p style={{ fontSize: 12, color: 'var(--text-muted)' }}>
                                                Submit a report to view AI analysis results here.
                                            </p>
                                        </div>
                                    )}
                                </div>
                            </div>
                        )}

                        {activeTab === 'list' && (
                            <ReportsList onView={setSelectedReport} />
                        )}

                        {activeTab === 'trends' && (
                            <div style={{ maxWidth: 900 }}>
                                <ThreatTrendsChart />
                            </div>
                        )}

                        {activeTab === 'patterns' && (
                            <div style={{ maxWidth: 900 }}>
                                <RecurringPatterns />
                            </div>
                        )}
                    </div>
                </main>
            </div>

            {selectedReport && (
                <ReportDetailModal
                    reportId={selectedReport.id}
                    onClose={() => setSelectedReport(null)}
                    onReanalyzed={() => {}}
                />
            )}
        </div>
    );
}
