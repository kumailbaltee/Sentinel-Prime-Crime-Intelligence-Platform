import React, { useEffect, useState } from 'react';
import profilerService from '../../services/profilerService';
import { Clock, ShieldAlert, Activity, FileText, CheckCircle } from 'lucide-react';

export default function BehavioralTimeline({ offenderId }) {
    const [timeline, setTimeline] = useState([]);
    const [loading, setLoading] = useState(true);

    useEffect(() => {
        const fetchTimeline = async () => {
            try {
                const data = await profilerService.getTimeline(offenderId);
                setTimeline(data);
            } catch (error) {
                console.error("Failed to load timeline", error);
            } finally {
                setLoading(false);
            }
        };
        if (offenderId) fetchTimeline();
    }, [offenderId]);

    if (loading) return <div className="text-gray-600 p-4">Loading timeline...</div>;
    
    if (timeline.length === 0) return <div className="text-gray-600 p-4 border border-dashed border-slate-200 rounded-lg text-center">No timeline data exists for this offender.</div>;

    const getSeverityColor = (severity) => {
        switch (severity?.toLowerCase()) {
            case 'critical': return 'bg-red-500 border-red-500 text-red-600';
            case 'high': return 'bg-orange-500 border-orange-500 text-orange-600';
            case 'medium': return 'bg-yellow-500 border-yellow-500 text-yellow-600';
            case 'low': return 'bg-green-500 border-green-500 text-green-600';
            default: return 'bg-indigo-500 border-indigo-500 text-indigo-600';
        }
    };

    const getIcon = (type) => {
        switch (type) {
            case 'offense': return <FileText size={16} className="text-slate-800" />;
            case 'risk_score': return <Activity size={16} className="text-slate-800" />;
            case 'watchlist': return <ShieldAlert size={16} className="text-slate-800" />;
            case 'watchlist_resolved': return <CheckCircle size={16} className="text-slate-800" />;
            default: return <Clock size={16} className="text-slate-800" />;
        }
    };

    return (
        <div className="relative border-l-2 border-slate-200 ml-4 pl-8 py-4 space-y-8">
            {timeline.map((event, idx) => {
                const colorClasses = getSeverityColor(event.severity);
                const bgClass = colorClasses.split(' ')[0];
                const textClass = colorClasses.split(' ')[2];
                
                return (
                    <div key={idx} className="relative">
                        <div className={`absolute -left-[41px] w-8 h-8 rounded-full ${bgClass} flex items-center justify-center border-4 border-[var(--bg-card)] shadow-lg`}>
                            {getIcon(event.event_type)}
                        </div>
                        <div className="bg-white rounded-lg p-4 border border-slate-200 shadow-md">
                            <div className="flex justify-between items-start mb-2">
                                <h4 className={`font-bold text-lg ${textClass}`}>{event.description}</h4>
                                <span className="text-xs text-gray-600 font-mono bg-slate-100 px-2 py-1 rounded">
                                    {new Date(event.date).toLocaleString()}
                                </span>
                            </div>
                            <div className="text-sm text-gray-700">
                                {event.event_type === 'offense' && (
                                    <>
                                        {event.metadata.location && <p><span className="text-gray-600">Location:</span> {event.metadata.location}</p>}
                                        {event.metadata.status && <p><span className="text-gray-600">Status:</span> <span className="uppercase">{event.metadata.status}</span></p>}
                                        {event.metadata.sentence && <p><span className="text-gray-600">Sentence:</span> {event.metadata.sentence}</p>}
                                    </>
                                )}
                                {event.event_type === 'risk_score' && (
                                    <p><span className="text-gray-600">Category:</span> {event.metadata.category} (Score: {event.metadata.score})</p>
                                )}
                                {event.event_type === 'watchlist' && (
                                    <p><span className="text-gray-600">Reason:</span> {event.metadata.reason}</p>
                                )}
                            </div>
                        </div>
                    </div>
                );
            })}
        </div>
    );
}
