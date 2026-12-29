import React, { useEffect, useState } from 'react';
import forecastService from '../../services/forecastService';
import { Shield, AlertTriangle, User, Loader2, RefreshCw } from 'lucide-react';

const PRIORITY_STYLE = {
    High:   { badge: 'bg-red-500/20 text-red-600 border border-red-700',    dot: 'var(--danger)' },
    Medium: { badge: 'bg-yellow-500/20 text-yellow-600 border border-yellow-700', dot: 'var(--warning)' },
    Low:    { badge: 'bg-green-500/20 text-green-600 border border-green-700',  dot: 'var(--success)' },
};

export default function PatrolRecommendations() {
    const [recommendations, setRecommendations] = useState([]);
    const [loading, setLoading] = useState(true);
    const [error, setError] = useState('');

    const fetchRecs = async () => {
        setLoading(true);
        setError('');
        try {
            const data = await forecastService.getPatrolRecommendations();
            setRecommendations(data);
        } catch (err) {
            setError('Failed to load patrol recommendations');
            console.error(err);
        } finally {
            setLoading(false);
        }
    };

    useEffect(() => { fetchRecs(); }, []);

    return (
        <div className="bg-[var(--bg-card)] p-6 rounded-xl border border-slate-200 h-full flex flex-col">
            <div className="flex justify-between items-center mb-4">
                <h2 className="text-lg font-bold text-slate-800 flex items-center gap-2">
                    <Shield className="text-indigo-600" size={20} />
                    Patrol Optimization
                </h2>
                <button
                    onClick={fetchRecs}
                    disabled={loading}
                    className="p-1.5 rounded text-gray-600 hover:text-slate-800 hover:bg-slate-50 transition-colors disabled:opacity-50"
                    title="Refresh"
                >
                    <RefreshCw size={14} className={loading ? 'animate-spin' : ''} />
                </button>
            </div>
            <p className="text-xs text-gray-600 mb-4">
                Top high-risk zones ranked by predicted threat score — assign officers accordingly.
            </p>

            {loading ? (
                <div className="flex-1 flex items-center justify-center text-gray-600">
                    <Loader2 className="animate-spin mr-2" size={18} /> Loading recommendations...
                </div>
            ) : error ? (
                <div className="text-red-600 text-sm text-center py-8">{error}</div>
            ) : recommendations.length === 0 ? (
                <div className="text-gray-600 text-sm text-center py-8">No recommendations available.</div>
            ) : (
                <div className="flex-1 space-y-3 overflow-y-auto">
                    {recommendations.map((rec, i) => {
                        const style = PRIORITY_STYLE[rec.priority] || PRIORITY_STYLE.Medium;
                        return (
                            <div
                                key={i}
                                className="bg-white border border-slate-200 rounded-lg p-4 flex items-center gap-4"
                            >
                                {/* Rank badge */}
                                <div
                                    className="w-8 h-8 rounded-full flex items-center justify-center font-bold text-sm flex-shrink-0"
                                    style={{ background: style.dot + '22', color: style.dot, border: `1px solid ${style.dot}44` }}
                                >
                                    #{i + 1}
                                </div>

                                <div className="flex-1 min-w-0">
                                    <div className="flex items-center gap-2 mb-1">
                                        <span className="text-slate-800 font-semibold text-sm truncate">{rec.district}</span>
                                        <span className={`text-xs px-2 py-0.5 rounded-full font-bold ${style.badge}`}>
                                            {rec.priority}
                                        </span>
                                    </div>
                                    <div className="flex items-center gap-3 text-xs text-gray-600">
                                        <span className="flex items-center gap-1">
                                            <AlertTriangle size={11} className="text-orange-600" />
                                            Risk: {(rec.risk_score * 100).toFixed(0)}%
                                        </span>
                                        <span className="flex items-center gap-1">
                                            <User size={11} className="text-indigo-600" />
                                            {rec.recommended_officer}
                                        </span>
                                    </div>
                                </div>

                                {/* Risk bar */}
                                <div className="w-20 flex-shrink-0">
                                    <div className="h-1.5 bg-slate-50 rounded-full overflow-hidden">
                                        <div
                                            className="h-full rounded-full transition-all duration-500"
                                            style={{ width: `${(rec.risk_score * 100).toFixed(0)}%`, background: style.dot }}
                                        />
                                    </div>
                                    <p className="text-xs text-gray-600 text-right mt-0.5">{(rec.risk_score * 100).toFixed(0)}%</p>
                                </div>
                            </div>
                        );
                    })}
                </div>
            )}
        </div>
    );
}
