import React, { useEffect, useState } from 'react';
import forecastService from '../../services/forecastService';
import { useAuth } from '../../context/AuthContext';
import { ShieldAlert, CheckCircle, Loader2 } from 'lucide-react';

export default function AlertsPanel() {
    const [alerts,   setAlerts]   = useState([]);
    const [loading,  setLoading]  = useState(true);
    const [resolving, setResolving] = useState(null); // id of alert being resolved
    const { user } = useAuth();

    // Compute canResolve inline from current user so it updates when user loads
    const canResolve = user && ['Commander', 'Admin'].includes(user.role);

    const fetchAlerts = async () => {
        try {
            const data = await forecastService.getRiskAlerts('active');
            setAlerts(data);
        } catch (err) {
            console.error('Failed to fetch alerts', err);
        } finally {
            setLoading(false);
        }
    };

    // Fetch on mount, auto-refresh every 30 s, clear interval on unmount
    useEffect(() => {
        fetchAlerts();
        const interval = setInterval(fetchAlerts, 30000);
        return () => clearInterval(interval);
    }, []);

    const handleResolve = async (id) => {
        setResolving(id);
        try {
            await forecastService.resolveAlert(id);
            // Remove from list immediately without waiting for next poll
            setAlerts((prev) => prev.filter((a) => a.id !== id));
        } catch (err) {
            console.error('Failed to resolve alert', err);
        } finally {
            setResolving(null);
        }
    };

    const riskBadgeClass = (level) => {
        switch ((level || '').toLowerCase()) {
            case 'critical': return 'bg-red-500/20 text-red-600 border border-red-700';
            case 'high':     return 'bg-orange-500/20 text-orange-600 border border-orange-700';
            case 'medium':   return 'bg-yellow-500/20 text-yellow-600 border border-yellow-700';
            default:         return 'bg-green-500/20 text-green-600 border border-green-700';
        }
    };

    return (
        <div className="bg-[var(--bg-card)] p-6 rounded-xl border border-slate-200 h-full flex flex-col">
            <h2 className="text-xl font-bold mb-4 text-slate-800 flex items-center gap-2">
                <ShieldAlert className="text-red-600" size={24} />
                Active Risk Alerts
            </h2>

            <div className="flex-1 overflow-y-auto space-y-3 pr-1">
                {loading ? (
                    <div className="h-full flex items-center justify-center text-gray-600">
                        <Loader2 className="animate-spin mr-2" size={20} />
                        Loading alerts...
                    </div>
                ) : alerts.length === 0 ? (
                    <div className="h-full flex items-center justify-center text-gray-600 gap-2">
                        <CheckCircle className="text-green-600" size={20} />
                        No active alerts
                    </div>
                ) : (
                    alerts.map((alert) => (
                        <div
                            key={alert.id}
                            className="bg-white p-4 rounded-lg border border-slate-200 flex justify-between items-center gap-3"
                        >
                            <div className="flex-1 min-w-0">
                                <div className="flex items-center gap-2 mb-1 flex-wrap">
                                    <span className="font-bold text-slate-800 truncate">{alert.district}</span>
                                    <span className={`text-xs px-2 py-0.5 rounded-full font-bold uppercase ${riskBadgeClass(alert.risk_level)}`}>
                                        {alert.risk_level}
                                    </span>
                                </div>
                                <div className="text-xs text-gray-600">
                                    Detected: {new Date(alert.created_at).toLocaleString()}
                                </div>
                                <div className="text-xs text-gray-600 mt-0.5">
                                    Risk Score: {(alert.risk_score * 100).toFixed(1)}%
                                </div>
                            </div>

                            {canResolve && (
                                <button
                                    onClick={() => handleResolve(alert.id)}
                                    disabled={resolving === alert.id}
                                    className="shrink-0 px-3 py-1.5 bg-slate-50 hover:bg-green-700 text-white text-sm rounded transition-colors disabled:opacity-50 flex items-center gap-1"
                                >
                                    {resolving === alert.id
                                        ? <Loader2 size={14} className="animate-spin" />
                                        : 'Resolve'}
                                </button>
                            )}
                        </div>
                    ))
                )}
            </div>
        </div>
    );
}
