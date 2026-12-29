import React from 'react';

const RISK_STYLES = {
    low:      { text: 'text-green-600',  border: 'border-green-400',  bg: 'bg-green-400/10',  bar: 'bg-green-500'  },
    medium:   { text: 'text-yellow-600', border: 'border-yellow-400', bg: 'bg-yellow-400/10', bar: 'bg-yellow-500' },
    high:     { text: 'text-orange-600', border: 'border-orange-400', bg: 'bg-orange-400/10', bar: 'bg-orange-500' },
    critical: { text: 'text-red-600',    border: 'border-red-500',    bg: 'bg-red-500/10',    bar: 'bg-red-500'    },
};

/** Bar colour for a given time window risk value. */
const windowBar = (risk) => {
    if (risk >= 0.75) return '#dc2626';
    if (risk >= 0.50) return '#c2410c';
    if (risk >= 0.25) return '#b45309';
    return '#16a34a';
};

export default function RiskResult({ result }) {
    if (!result) {
        return (
            <div className="bg-[var(--bg-card)] p-6 rounded-xl border border-slate-200 h-full flex flex-col items-center justify-center text-gray-600">
                <p className="text-sm">Run a prediction to see results</p>
            </div>
        );
    }

    const levelKey  = (result.risk_level || 'low').toLowerCase();
    const styles    = RISK_STYLES[levelKey] || RISK_STYLES.low;
    const scorePct  = Math.round(result.risk_score * 100);
    const confPct   = Math.round((result.confidence || 0) * 100);

    const ci = result.confidence_interval;
    const lowerPct = ci ? Math.round(ci.lower * 100) : scorePct;
    const upperPct = ci ? Math.round(ci.upper * 100) : scorePct;

    const timeProfile = result.time_profile;
    const windows = timeProfile?.windows || [];

    return (
        <div className="bg-[var(--bg-card)] p-6 rounded-xl border border-slate-200 h-full" style={{ animation: 'fadeIn 0.4s ease' }}>
            <style>{`@keyframes fadeIn { from { opacity:0; transform:translateY(8px); } to { opacity:1; transform:translateY(0); } }`}</style>

            {/* Header row */}
            <div className="flex items-center justify-between mb-6">
                <h2 className="text-xl font-bold text-slate-800">Prediction Result</h2>
                <span className={`px-3 py-1 rounded-full text-xs font-bold uppercase tracking-widest border ${styles.bg} ${styles.border} ${styles.text}`}>
                    {result.risk_level}
                </span>
            </div>

            {/* Context */}
            {(result.district || result.time_of_day) && (
                <p className="text-xs text-gray-600 mb-4">
                    {result.district}
                    {result.date ? ` · ${result.date}` : ''}
                    {result.time_of_day ? ` · ${result.time_of_day}` : ''}
                </p>
            )}

            {/* Score + confidence */}
            <div className="flex items-end justify-between mb-6">
                <div>
                    <p className="text-gray-600 text-sm mb-1">Risk Score</p>
                    <div className={`text-6xl font-black leading-none ${styles.text}`}>
                        {scorePct}<span className="text-2xl font-semibold">%</span>
                    </div>
                </div>
                <div className="text-right">
                    <p className="text-gray-600 text-sm mb-1">Model Confidence</p>
                    <div className="text-2xl font-bold text-indigo-600">{confPct}%</div>
                </div>
            </div>

            {/* ── Confidence interval ─────────────────────────────────────── */}
            {ci && (
                <div className="mb-6">
                    <div className="flex justify-between items-baseline mb-2">
                        <h3 className="text-xs font-semibold text-gray-600 uppercase tracking-widest">
                            Regional Probability — Confidence Interval
                        </h3>
                        <span className="text-[10px] text-gray-500 font-mono">
                            ±{Math.round(ci.margin * 100)}%
                        </span>
                    </div>

                    <div className="relative" style={{ height: 34 }}>
                        {/* Track */}
                        <div
                            className="absolute"
                            style={{
                                left: 0, right: 0, top: 13, height: 8,
                                background: '#e2e8f0', borderRadius: 4
                            }}
                        />
                        {/* Interval band */}
                        <div
                            className="absolute"
                            style={{
                                left: `${lowerPct}%`,
                                width: `${Math.max(2, upperPct - lowerPct)}%`,
                                top: 10, height: 14,
                                background: 'rgba(67, 56, 202, 0.16)',
                                border: '1px solid rgba(67, 56, 202, 0.45)',
                                borderRadius: 3
                            }}
                        />
                        {/* Point estimate */}
                        <div
                            className="absolute"
                            style={{
                                left: `${scorePct}%`,
                                top: 4, width: 4, height: 26,
                                marginLeft: -2,
                                background: '#4338ca',
                                borderRadius: 2
                            }}
                        />
                    </div>

                    <div className="flex justify-between text-[10px] text-gray-500 font-mono mt-1">
                        <span>{lowerPct}%</span>
                        <span style={{ color: '#4338ca', fontWeight: 700 }}>point {scorePct}%</span>
                        <span>{upperPct}%</span>
                    </div>
                </div>
            )}

            {/* ── Time-based risk profile ────────────────────────────────── */}
            {windows.length > 0 && (
                <div className="mb-6">
                    <div className="flex justify-between items-baseline mb-3">
                        <h3 className="text-xs font-semibold text-gray-600 uppercase tracking-widest">
                            Time-Based Risk Pattern
                        </h3>
                        {timeProfile.peak_window && (
                            <span className="text-[10px] text-gray-500">
                                peak: <strong>{timeProfile.peak_window}</strong>
                                {timeProfile.data_driven ? ` (${timeProfile.sample_size} records)` : ' (baseline)'}
                            </span>
                        )}
                    </div>

                    <div className="space-y-2">
                        {windows.map(w => {
                            const pct = Math.round(w.risk * 100);
                            return (
                                <div key={w.window} className="flex items-center gap-3">
                                    <span className="text-xs text-gray-700 w-16 flex-shrink-0">{w.window}</span>
                                    <div className="flex-1 h-3 bg-slate-100 rounded-full overflow-hidden">
                                        <div
                                            style={{
                                                width: `${pct}%`,
                                                height: '100%',
                                                background: windowBar(w.risk),
                                                transition: 'width 0.5s ease'
                                            }}
                                        />
                                    </div>
                                    <span className="text-xs text-gray-600 font-mono w-10 text-right flex-shrink-0">{pct}%</span>
                                </div>
                            );
                        })}
                    </div>
                </div>
            )}

            {/* Crime probability bars */}
            <h3 className="text-xs font-semibold text-gray-600 uppercase tracking-widest mb-3">
                Crime Type Probabilities
            </h3>
            <div className="space-y-3">
                {Object.entries(result.crime_type_probabilities || {})
                    .slice(0, 5)
                    .map(([type, prob]) => {
                        const pct = Math.round(prob * 100);
                        return (
                            <div key={type}>
                                <div className="flex justify-between text-xs mb-1">
                                    <span className="text-gray-700">{type}</span>
                                    <span className="text-gray-600 font-mono">{pct}%</span>
                                </div>
                                <div className="w-full bg-white rounded-full h-2 overflow-hidden border border-slate-200">
                                    <div
                                        className={`${styles.bar} h-2 rounded-full transition-all duration-500`}
                                        style={{ width: `${pct}%` }}
                                    />
                                </div>
                            </div>
                        );
                    })}
            </div>
        </div>
    );
}
