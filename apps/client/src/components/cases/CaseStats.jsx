import React, { useEffect, useState } from 'react';
import caseService from '../../services/caseService';
import { Briefcase, Clock, CheckCircle, BarChart2 } from 'lucide-react';

export default function CaseStats({ refreshTrigger }) {
    const [stats, setStats] = useState(null);

    const fetchStats = async () => {
        try { const data = await caseService.getCaseStats(); setStats(data); }
        catch (err) { console.error(err); }
    };

    useEffect(() => {
        fetchStats();
        const interval = setInterval(fetchStats, 60000);
        return () => clearInterval(interval);
    }, [refreshTrigger]);

    const AnimatedNumber = ({ value }) => {
        const [display, setDisplay] = useState(0);
        useEffect(() => {
            if (!value) return;
            let start = 0;
            const steps = 25;
            const stepTime = 800 / steps;
            const inc = value / steps;
            const t = setInterval(() => {
                start += inc;
                if (start >= value) { setDisplay(value); clearInterval(t); }
                else setDisplay(Math.floor(start));
            }, stepTime);
            return () => clearInterval(t);
        }, [value]);
        return <>{display}</>;
    };

    if (!stats) return (
        <div className="grid grid-cols-4 gap-4">
            {[1,2,3,4].map(i => <div key={i} className="h-24 bg-white rounded-xl animate-pulse" />)}
        </div>
    );

    const cards = [
        { label: 'Total Cases',       value: stats.total_cases,                                        icon: Briefcase, color: 'text-indigo-600',   bg: 'bg-indigo-500/20',   border: 'border-indigo-500/50' },
        { label: 'Open / Active',     value: (stats.by_status.Open || 0) + (stats.by_status.Active || 0), icon: Clock,      color: 'text-yellow-600', bg: 'bg-yellow-500/20', border: 'border-yellow-500/50' },
        { label: 'Closed This Month', value: stats.by_status.Closed || 0,                              icon: CheckCircle, color: 'text-green-600',  bg: 'bg-green-500/20',  border: 'border-green-500/50' },
        { label: 'Avg Resolution Days', value: parseFloat(stats.avg_resolution_days || 0),             icon: BarChart2,  color: 'text-purple-600', bg: 'bg-purple-500/20', border: 'border-purple-500/50' },
    ];

    return (
        <div className="grid grid-cols-1 md:grid-cols-4 gap-4">
            {cards.map((c, i) => (
                <div key={i} className={`bg-[var(--bg-card)] border ${c.border} rounded-xl p-4 flex items-center gap-4`}>
                    <div className={`p-3 rounded-lg ${c.bg} ${c.color}`}><c.icon size={22} /></div>
                    <div>
                        <p className={`text-2xl font-bold ${c.color}`}><AnimatedNumber value={c.value} /></p>
                        <p className="text-xs text-gray-600 uppercase tracking-wider font-semibold">{c.label}</p>
                    </div>
                </div>
            ))}
        </div>
    );
}
