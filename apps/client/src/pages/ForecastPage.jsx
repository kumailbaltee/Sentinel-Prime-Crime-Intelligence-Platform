import React, { useState } from 'react';
import Sidebar from '../components/dashboard/Sidebar';
import Navbar from '../components/dashboard/Navbar';
import PredictionForm from '../components/forecast/PredictionForm';
import RiskResult from '../components/forecast/RiskResult';
import CrimeHeatmap from '../components/forecast/CrimeHeatmap';
import AlertsPanel from '../components/forecast/AlertsPanel';
import ModelMetrics from '../components/forecast/ModelMetrics';
import PatrolRecommendations from '../components/forecast/PatrolRecommendations';
import { Map, Activity } from 'lucide-react';

export default function ForecastPage() {
    const [predictionResult, setPredictionResult] = useState(null);

    return (
        <div className="flex h-screen overflow-hidden" style={{ background: 'var(--bg-primary)' }}>
            <Sidebar />
            <div className="flex-1 flex flex-col min-w-0">
                <Navbar />
                <main className="flex-1 overflow-y-auto custom-scrollbar" style={{ padding: '24px' }}>

                    {/* Page header */}
                    <div className="flex items-center justify-between mb-6">
                        <div>
                            <div className="flex items-center gap-2 mb-1">
                                <Map size={16} style={{ color: 'var(--accent)' }} />
                                <h1
                                    className="font-display font-bold"
                                    style={{ fontSize: 18, color: 'var(--text-primary)', letterSpacing: '0.06em' }}
                                >
                                    CRIME FORECAST ENGINE
                                </h1>
                            </div>
                            <p style={{ fontSize: 12, color: 'var(--text-muted)' }}>
                                Predictive analytics and live threat mapping
                            </p>
                        </div>
                        <div
                            className="flex items-center gap-2 px-3 py-1.5 rounded"
                            style={{ background: 'var(--accent-soft)', border: '1px solid var(--accent-soft)' }}
                        >
                            <Activity size={12} style={{ color: 'var(--accent)' }} />
                            <span style={{ fontSize: 10, color: 'var(--accent)', fontWeight: 700, letterSpacing: '0.08em' }}>ML ACTIVE</span>
                        </div>
                    </div>

                    {/* Prediction row */}
                    <div className="grid grid-cols-1 lg:grid-cols-3 gap-4 mb-4">
                        <div className="lg:col-span-1">
                            <PredictionForm onResult={setPredictionResult} />
                        </div>
                        <div className="lg:col-span-2">
                            <RiskResult result={predictionResult} />
                        </div>
                    </div>

                    {/* Heatmap */}
                    <div className="mb-4">
                        <CrimeHeatmap />
                    </div>

                    {/* Bottom row */}
                    <div className="grid grid-cols-1 lg:grid-cols-3 gap-4 pb-6">
                        <AlertsPanel />
                        <ModelMetrics />
                        <PatrolRecommendations />
                    </div>
                </main>
            </div>
        </div>
    );
}
