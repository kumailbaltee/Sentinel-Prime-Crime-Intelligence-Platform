import React, { useEffect, useState } from 'react';
import registryService from '../../services/registryService';
import { Users, UserCheck, Lock, AlertTriangle } from 'lucide-react';

export default function RegistryStats({ refreshTrigger }) {
    const [stats, setStats] = useState(null);

    useEffect(() => {
        const fetch = async () => {
            try {
                const data = await registryService.getRegistryStats();
                setStats(data);
            } catch (err) {
                console.error(err);
            }
        };
        fetch();
        const int = setInterval(fetch, 60000);
        return () => clearInterval(int);
    }, [refreshTrigger]);

    if (!stats) return <div className="h-24 bg-white/50 rounded-xl animate-pulse"></div>;

    const cards = [
        { label: 'Total Criminals', value: stats.total_criminals, icon: Users, color: 'text-indigo-600', bg: 'bg-indigo-500/20', border: 'border-indigo-500/50' },
        { label: 'Active Status', value: stats.by_status.active || 0, icon: UserCheck, color: 'text-green-600', bg: 'bg-green-500/20', border: 'border-green-500/50' },
        { label: 'Imprisoned', value: stats.by_status.imprisoned || 0, icon: Lock, color: 'text-orange-600', bg: 'bg-orange-500/20', border: 'border-orange-500/50' },
        { label: 'High/Critical Risk', value: (stats.by_risk_level.High || 0) + (stats.by_risk_level.Critical || 0), icon: AlertTriangle, color: 'text-red-600', bg: 'bg-red-500/20', border: 'border-red-500/50' },
    ];

    const AnimatedNumber = ({ value }) => {
        const [display, setDisplay] = useState(0);
        
        useEffect(() => {
            let start = 0;
            const duration = 1000;
            const steps = 30;
            const stepTime = duration / steps;
            const increment = value / steps;
            
            const timer = setInterval(() => {
                start += increment;
                if (start >= value) {
                    setDisplay(value);
                    clearInterval(timer);
                } else {
                    setDisplay(Math.floor(start));
                }
            }, stepTime);
            
            return () => clearInterval(timer);
        }, [value]);
        
        return <span>{display}</span>;
    };

    return (
        <div className="grid grid-cols-1 md:grid-cols-4 gap-4">
            {cards.map((c, i) => (
                <div key={i} className="bg-[var(--bg-card)] border border-slate-200 rounded-xl p-4 flex items-center gap-4">
                    <div className={`p-3 rounded-lg border ${c.bg} ${c.border} ${c.color}`}>
                        <c.icon size={24} />
                    </div>
                    <div>
                        <p className="text-2xl font-bold text-slate-800"><AnimatedNumber value={c.value} /></p>
                        <p className="text-xs text-gray-600 uppercase tracking-wider font-semibold">{c.label}</p>
                    </div>
                </div>
            ))}
        </div>
    );
}
