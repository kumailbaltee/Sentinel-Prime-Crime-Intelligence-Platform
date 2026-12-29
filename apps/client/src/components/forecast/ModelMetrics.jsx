import React, { useEffect, useState } from 'react';
import forecastService from '../../services/forecastService';
import { Target, Search, BarChart3, TrendingUp } from 'lucide-react';

export default function ModelMetrics() {
    const [metrics, setMetrics] = useState(null);

    useEffect(() => {
        const fetchMetrics = async () => {
            try {
                const data = await forecastService.getModelMetrics();
                setMetrics(data);
            } catch (err) {
                console.error("Failed to fetch metrics", err);
            }
        };
        fetchMetrics();
    }, []);

    if (!metrics) {
        return <div className="bg-[var(--bg-card)] p-6 rounded-xl border border-slate-200 h-full flex items-center justify-center text-gray-600">Loading metrics...</div>;
    }

    return (
        <div className="bg-[var(--bg-card)] p-6 rounded-xl border border-slate-200 h-full">
            <div className="flex justify-between items-end mb-6">
                <h2 className="text-xl font-bold text-slate-800">Model Performance</h2>
                <span className="text-xs bg-blue-50/50 text-indigo-600 px-2 py-1 rounded font-mono">Model: Random Forest</span>
            </div>
            
            <div className="grid grid-cols-2 gap-4">
                <MetricCard 
                    title="Accuracy" 
                    value={metrics.accuracy} 
                    icon={<Target size={20} className="text-green-600" />} 
                    color="text-green-600"
                />
                <MetricCard 
                    title="Precision" 
                    value={metrics.precision} 
                    icon={<Search size={20} className="text-indigo-600" />} 
                    color="text-indigo-600"
                />
                <MetricCard 
                    title="Recall" 
                    value={metrics.recall} 
                    icon={<TrendingUp size={20} className="text-purple-600" />} 
                    color="text-purple-600"
                />
                <MetricCard 
                    title="F1-Score" 
                    value={metrics.f1_score} 
                    icon={<BarChart3 size={20} className="text-orange-600" />} 
                    color="text-orange-600"
                />
            </div>
        </div>
    );
}

const MetricCard = ({ title, value, icon, color }) => (
    <div className="bg-white p-4 rounded-lg flex items-center gap-4 border border-slate-200/50">
        <div className="p-2 bg-slate-100 rounded-lg">{icon}</div>
        <div>
            <p className="text-gray-600 text-xs uppercase tracking-wider mb-1">{title}</p>
            <p className={`text-xl font-bold ${color}`}>{(value * 100).toFixed(1)}%</p>
        </div>
    </div>
);
