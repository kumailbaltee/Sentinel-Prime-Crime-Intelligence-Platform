import React, { useEffect, useState } from 'react';
import threatService from '../../services/threatService';
import { TrendingUp, Tag, Loader2, RefreshCw } from 'lucide-react';

const TYPE_COLORS = {
    PERSON:       { bg: 'var(--info-soft)', text: 'var(--info)', border: 'var(--info-border)' },
    LOCATION:     { bg: 'var(--success-soft)',  text: 'var(--success)', border: 'var(--success-border)' },
    ORGANIZATION: { bg: 'var(--warning-soft)', text: '#c2410c', border: 'var(--warning-border)' },
    WEAPON:       { bg: 'var(--danger-soft)',  text: 'var(--danger)', border: 'var(--danger-border)' },
    CRIME_TYPE:   { bg: 'var(--purple-soft)', text: 'var(--purple)', border: 'var(--purple-border)' },
};

const getColor = (type) => TYPE_COLORS[type?.toUpperCase()] || { bg: 'var(--border-strong)', text: 'var(--text-muted)', border: 'var(--border-strong)' };

export default function RecurringPatterns() {
    const [patterns, setPatterns] = useState([]);
    const [loading, setLoading] = useState(true);
    const [error, setError] = useState('');

    const fetchPatterns = async () => {
        setLoading(true);
        setError('');
        try {
            const data = await threatService.getRecurringPatterns();
            setPatterns(data);
        } catch (err) {
            setError('Failed to load recurring patterns');
            console.error(err);
        } finally {
            setLoading(false);
        }
    };

    useEffect(() => { fetchPatterns(); }, []);

    const maxFreq = patterns.length > 0 ? Math.max(...patterns.map(p => parseInt(p.frequency))) : 1;

    return (
        <div className="sp-card" style={{ padding: 20 }}>
            <div className="flex justify-between items-center mb-4">
                <h2
                    className="font-display font-bold flex items-center gap-2"
                    style={{ fontSize: 13, color: 'var(--text-primary)', letterSpacing: '0.06em', textTransform: 'uppercase' }}
                >
                    <TrendingUp size={14} style={{ color: 'var(--accent)' }} />
                    Recurring Threat Patterns
                </h2>
                <button
                    onClick={fetchPatterns}
                    disabled={loading}
                    className="p-1.5 rounded transition-colors disabled:opacity-50"
                    style={{ color: 'var(--text-muted)', background: 'none', border: 'none', cursor: 'pointer' }}
                    onMouseEnter={e => e.currentTarget.style.color = 'var(--text-primary)'}
                    onMouseLeave={e => e.currentTarget.style.color = 'var(--text-muted)'}
                    title="Refresh patterns"
                >
                    <RefreshCw size={13} className={loading ? 'animate-spin' : ''} />
                </button>
            </div>

            <p style={{ fontSize: 11, color: 'var(--text-muted)', marginBottom: 16 }}>
                Entities appearing in multiple intelligence reports — indicates coordinated or repeat threats.
            </p>

            {loading ? (
                <div className="flex items-center justify-center py-10 text-gray-600">
                    <Loader2 size={16} className="animate-spin mr-2" />
                    <span style={{ fontSize: 12 }}>Scanning patterns...</span>
                </div>
            ) : error ? (
                <p style={{ fontSize: 12, color: 'var(--danger)', textAlign: 'center', padding: '2rem 0' }}>{error}</p>
            ) : patterns.length === 0 ? (
                <div
                    className="flex flex-col items-center justify-center rounded"
                    style={{ padding: '2rem 0', border: '1px dashed var(--bg-card-hover)' }}
                >
                    <Tag size={20} style={{ color: 'var(--text-muted)', marginBottom: 8 }} />
                    <p style={{ fontSize: 12, color: 'var(--text-muted)' }}>
                        No recurring patterns detected yet.
                    </p>
                    <p style={{ fontSize: 11, color: 'var(--text-muted)', marginTop: 4 }}>
                        Submit more reports to reveal patterns.
                    </p>
                </div>
            ) : (
                <div style={{ display: 'flex', flexDirection: 'column', gap: 10 }}>
                    {patterns.map((p, i) => {
                        const color = getColor(p.entity_type);
                        const barWidth = `${Math.round((parseInt(p.frequency) / maxFreq) * 100)}%`;
                        return (
                            <div
                                key={i}
                                style={{
                                    background: 'var(--bg-elevated)',
                                    border: '1px solid var(--border)',
                                    borderRadius: 8,
                                    padding: '10px 12px',
                                }}
                            >
                                <div className="flex items-center justify-between mb-2">
                                    <div className="flex items-center gap-2">
                                        <span
                                            style={{
                                                fontSize: 10,
                                                fontWeight: 700,
                                                padding: '2px 7px',
                                                borderRadius: 9999,
                                                background: color.bg,
                                                color: color.text,
                                                border: `1px solid ${color.border}`,
                                                letterSpacing: '0.05em',
                                            }}
                                        >
                                            {p.entity_type || 'ENTITY'}
                                        </span>
                                        <span style={{ fontSize: 13, fontWeight: 600, color: 'var(--text-primary)' }}>
                                            {p.pattern}
                                        </span>
                                    </div>
                                    <span style={{ fontSize: 11, color: 'var(--accent)', fontWeight: 700 }}>
                                        ×{p.frequency}
                                    </span>
                                </div>
                                {/* Frequency bar */}
                                <div style={{ height: 3, background: 'var(--bg-elevated)', borderRadius: 9999, overflow: 'hidden' }}>
                                    <div
                                        style={{
                                            height: '100%',
                                            width: barWidth,
                                            background: color.text,
                                            borderRadius: 9999,
                                            transition: 'width 0.5s ease',
                                        }}
                                    />
                                </div>
                            </div>
                        );
                    })}
                </div>
            )}
        </div>
    );
}
