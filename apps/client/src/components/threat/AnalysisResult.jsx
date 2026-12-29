import React from 'react';
import { ShieldAlert, AlertTriangle, Shield, ShieldCheck } from 'lucide-react';

const LEVEL_STYLES = {
    Low:      { bg: 'bg-green-500/15',  border: 'border-green-500',  text: 'text-green-600',  bar: 'bg-green-500',  icon: ShieldCheck  },
    Medium:   { bg: 'bg-yellow-500/15', border: 'border-yellow-400', text: 'text-yellow-600', bar: 'bg-yellow-500', icon: Shield        },
    High:     { bg: 'bg-orange-500/15', border: 'border-orange-400', text: 'text-orange-600', bar: 'bg-orange-500', icon: AlertTriangle },
    Critical: { bg: 'bg-red-500/15',    border: 'border-red-500',    text: 'text-red-600',    bar: 'bg-red-500',    icon: ShieldAlert   },
};

function highlightKeywords(text, keywords) {
    if (!keywords || !keywords.length || !text) return text;
    const escaped = keywords.map(kw => kw.replace(/[.*+?^${}()|[\]\\]/g, '\\$&'));
    const pattern = new RegExp(`(${escaped.join('|')})`, 'gi');
    const parts = text.split(pattern);
    return parts.map((part, i) =>
        pattern.test(part)
            ? <mark key={i} className="bg-red-500/30 text-red-700 rounded px-0.5">{part}</mark>
            : part
    );
}

export default function AnalysisResult({ report, analysis }) {
    const level  = analysis?.threat_level || report?.threat_level || 'Low';
    const styles = LEVEL_STYLES[level] || LEVEL_STYLES.Low;
    const Icon   = styles.icon;

    const confidence     = analysis?.confidence || report?.confidence || 0;
    const probabilities  = analysis?.probabilities || {};
    const entities       = analysis?.entities || {};
    const keywords       = analysis?.flagged_keywords || [];
    const summary        = analysis?.summary || report?.summary || '';
    const contentText    = report?.content || '';

    return (
        <div className="space-y-5" style={{ animation: 'fadeIn 0.4s ease' }}>
            <style>{`@keyframes fadeIn { from { opacity:0; transform:translateY(8px); } to { opacity:1; transform:translateY(0); } }`}</style>

            {/* Header badge */}
            <div className={`flex items-center justify-between p-4 rounded-xl border ${styles.bg} ${styles.border}`}>
                <div className="flex items-center gap-3">
                    <Icon size={32} className={styles.text} />
                    <div>
                        <p className="text-xs text-gray-600 uppercase tracking-widest">Threat Classification</p>
                        <p className={`text-3xl font-black ${styles.text}`}>{level}</p>
                    </div>
                </div>
                <div className="text-right">
                    <p className="text-xs text-gray-600 mb-1">Model Confidence</p>
                    <p className="text-xl font-bold text-slate-800">{Math.round(confidence * 100)}%</p>
                </div>
            </div>

            {/* Confidence bar */}
            <div>
                <div className="flex justify-between text-xs text-gray-600 mb-1">
                    <span>Confidence</span>
                    <span>{Math.round(confidence * 100)}%</span>
                </div>
                <div className="w-full bg-white rounded-full h-2">
                    <div className={`${styles.bar} h-2 rounded-full transition-all duration-700`}
                         style={{ width: `${Math.round(confidence * 100)}%` }} />
                </div>
            </div>

            {/* Summary */}
            {summary && (
                <div className="bg-white/60 border border-slate-200 rounded-xl p-4">
                    <h3 className="text-xs font-semibold text-gray-600 uppercase tracking-widest mb-2">AI Summary</h3>
                    <p className="text-gray-800 text-sm leading-relaxed">{summary}</p>
                </div>
            )}

            {/* Highlighted content */}
            {contentText && keywords.length > 0 && (
                <div className="bg-white/60 border border-slate-200 rounded-xl p-4">
                    <h3 className="text-xs font-semibold text-gray-600 uppercase tracking-widest mb-2">Report Content</h3>
                    <p className="text-gray-700 text-sm leading-relaxed">{highlightKeywords(contentText, keywords)}</p>
                </div>
            )}

            {/* Flagged keywords */}
            {keywords.length > 0 && (
                <div>
                    <h3 className="text-xs font-semibold text-gray-600 uppercase tracking-widest mb-2">Flagged Keywords</h3>
                    <div className="flex flex-wrap gap-2">
                        {keywords.map(kw => (
                            <span key={kw} className="px-2 py-1 bg-red-50/40 border border-red-700 text-red-600 text-xs rounded-full font-mono font-semibold">
                                {kw}
                            </span>
                        ))}
                    </div>
                </div>
            )}

            {/* Entities */}
            <div className="grid grid-cols-3 gap-3">
                <EntityColumn title="Persons"       items={entities.persons || []}       color="blue"   />
                <EntityColumn title="Locations"     items={entities.locations || []}     color="green"  />
                <EntityColumn title="Organizations" items={entities.organizations || []} color="purple" />
            </div>

            {/* Probability breakdown */}
            {Object.keys(probabilities).length > 0 && (
                <div>
                    <h3 className="text-xs font-semibold text-gray-600 uppercase tracking-widest mb-3">Probability Breakdown</h3>
                    <div className="space-y-2">
                        {['Low', 'Medium', 'High', 'Critical'].map(lvl => {
                            const prob = probabilities[lvl] || 0;
                            const pct  = Math.round(prob * 100);
                            const s    = LEVEL_STYLES[lvl];
                            return (
                                <div key={lvl}>
                                    <div className="flex justify-between text-xs mb-1">
                                        <span className={s.text}>{lvl}</span>
                                        <span className="text-gray-600 font-mono">{pct}%</span>
                                    </div>
                                    <div className="w-full bg-white rounded-full h-1.5">
                                        <div className={`${s.bar} h-1.5 rounded-full transition-all duration-700`}
                                             style={{ width: `${pct}%` }} />
                                    </div>
                                </div>
                            );
                        })}
                    </div>
                </div>
            )}
        </div>
    );
}

function EntityColumn({ title, items, color }) {
    const colorMap = {
        blue:   'bg-blue-50/40 border-blue-700 text-indigo-700',
        green:  'bg-green-50/40 border-green-700 text-green-700',
        purple: 'bg-purple-50/40 border-purple-700 text-purple-700',
    };
    return (
        <div className="bg-white/50 border border-slate-200 rounded-xl p-3">
            <h4 className="text-xs font-semibold text-gray-600 uppercase tracking-wider mb-2">{title}</h4>
            <div className="flex flex-wrap gap-1">
                {items.length === 0
                    ? <span className="text-gray-600 text-xs">None detected</span>
                    : items.map((item, i) => (
                        <span key={i} className={`text-xs px-2 py-0.5 rounded-full border ${colorMap[color]}`}>{item}</span>
                    ))
                }
            </div>
        </div>
    );
}
