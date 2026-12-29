import React, { useEffect, useState } from 'react';
import {
    LineChart, Line, XAxis, YAxis, CartesianGrid,
    Tooltip, Legend, ResponsiveContainer
} from 'recharts';
import threatService from '../../services/threatService';
import { Loader2, TrendingUp } from 'lucide-react';

const LINES = [
    { key: 'Low',      color: '#16a34a' },
    { key: 'Medium',   color: '#b45309' },
    { key: 'High',     color: '#c2410c' },
    { key: 'Critical', color: '#dc2626' },
];

export default function ThreatTrendsChart() {
    const [chartData, setChartData] = useState([]);
    const [loading,   setLoading]   = useState(true);
    const [error,     setError]     = useState('');

    useEffect(() => {
        const load = async () => {
            setLoading(true);
            try {
                const raw = await threatService.getThreatTrends();
                const data = (raw.weeks || []).map((week, i) => ({
                    week,
                    Low:      raw.Low?.[i]      || 0,
                    Medium:   raw.Medium?.[i]   || 0,
                    High:     raw.High?.[i]     || 0,
                    Critical: raw.Critical?.[i] || 0,
                }));
                setChartData(data);
            } catch (err) {
                setError('Failed to load trend data.');
                console.error(err);
            } finally {
                setLoading(false);
            }
        };
        load();
    }, []);

    return (
        <div className="bg-[var(--bg-card)] p-6 rounded-xl border border-slate-200">
            <h2 className="text-xl font-bold text-slate-800 mb-1 flex items-center gap-2">
                <TrendingUp size={22} className="text-indigo-600" />
                Threat Intelligence Trends — Last 8 Weeks
            </h2>
            <p className="text-gray-600 text-sm mb-6">Report volume by threat classification level per week.</p>

            {loading ? (
                <div className="h-64 flex items-center justify-center text-gray-600">
                    <Loader2 size={28} className="animate-spin" />
                </div>
            ) : error ? (
                <div className="h-64 flex items-center justify-center text-red-600 text-sm">{error}</div>
            ) : chartData.length === 0 ? (
                <div className="h-64 flex items-center justify-center text-gray-600 text-sm">
                    No data available yet. Submit reports to see trends.
                </div>
            ) : (
                <ResponsiveContainer width="100%" height={400}>
                    <LineChart data={chartData} margin={{ top: 5, right: 20, left: 0, bottom: 5 }}>
                        <CartesianGrid strokeDasharray="3 3" stroke="#e2e8f0" />
                        <XAxis
                            dataKey="week"
                            tick={{ fill: '#64748b', fontSize: 12 }}
                            axisLine={{ stroke: '#cbd5e1' }}
                            tickLine={false}
                        />
                        <YAxis
                            tick={{ fill: '#64748b', fontSize: 12 }}
                            axisLine={{ stroke: '#cbd5e1' }}
                            tickLine={false}
                            allowDecimals={false}
                        />
                        <Tooltip
                            contentStyle={{ background: '#ffffff', border: '1px solid #e2e8f0', borderRadius: 8, color: '#0f172a', boxShadow: '0 4px 12px rgba(15,23,42,0.08)' }}
                            labelStyle={{ color: '#475569', marginBottom: 4 }}
                        />
                        <Legend
                            wrapperStyle={{ paddingTop: 16, fontSize: 13 }}
                            formatter={(value) => <span style={{ color: '#475569' }}>{value}</span>}
                        />
                        {LINES.map(({ key, color }) => (
                            <Line
                                key={key}
                                type="monotone"
                                dataKey={key}
                                stroke={color}
                                strokeWidth={2.5}
                                dot={{ r: 4, fill: color, strokeWidth: 0 }}
                                activeDot={{ r: 6 }}
                            />
                        ))}
                    </LineChart>
                </ResponsiveContainer>
            )}
        </div>
    );
}
