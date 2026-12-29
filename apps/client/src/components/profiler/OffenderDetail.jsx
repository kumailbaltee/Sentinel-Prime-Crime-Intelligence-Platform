import React, { useEffect, useState } from 'react';
import profilerService from '../../services/profilerService';
import { useAuth } from '../../context/AuthContext';
import RiskGauge from './RiskGauge';
import NetworkGraph from './NetworkGraph';
import OffenderForm from './OffenderForm';
import BehavioralTimeline from './BehavioralTimeline';
import { ShieldAlert, MapPin, Calendar, User, UserCircle, Activity, Share2, FileText, AlertTriangle, Clock } from 'lucide-react';

export default function OffenderDetail({ offenderId, onUpdate }) {
    const [offender, setOffender] = useState(null);
    const [loading, setLoading] = useState(true);
    const [activeTab, setActiveTab] = useState('profile');
    const [showEditForm, setShowEditForm] = useState(false);
    const [scoring, setScoring] = useState(false);
    
    const { user } = useAuth();
    const canEdit = user && ['Analyst', 'Commander', 'Admin'].includes(user.role);

    useEffect(() => {
        const load = async () => {
            setLoading(true);
            try {
                const res = await profilerService.getOffenderById(offenderId);
                setOffender(res);
            } catch (err) {
                console.error(err);
            } finally {
                setLoading(false);
            }
        };
        if (offenderId) load();
    }, [offenderId]);

    const handleScoreRisk = async () => {
        setScoring(true);
        try {
            await profilerService.scoreRisk(offenderId);
            const res = await profilerService.getOffenderById(offenderId);
            setOffender(res);
            onUpdate(); // refresh list
            setActiveTab('risk');
        } catch (err) {
            console.error(err);
        } finally {
            setScoring(false);
        }
    };

    if (loading) return <div className="p-8 text-gray-600">Loading offender details...</div>;
    if (!offender) return <div className="p-8 text-red-600">Offender not found.</div>;

    const age = Math.floor((new Date() - new Date(offender.dob)) / 31557600000);
    const latestRisk = offender.risk_profiles?.[0];

    return (
        <div className="flex flex-col h-full space-y-6">
            {/* Header info */}
            <div className="bg-[var(--bg-card)] p-6 rounded-xl border border-slate-200 flex items-start gap-6">
                {offender.photo_url ? (
                    <img src={offender.photo_url} alt={offender.name} className="w-24 h-24 rounded-full object-cover border-4 border-slate-200" />
                ) : (
                    <UserCircle size={96} className="text-slate-600" />
                )}
                <div className="flex-1">
                    <div className="flex justify-between items-start">
                        <div>
                            <h2 className="text-2xl font-bold text-slate-800 flex items-center gap-3">
                                {offender.name}
                                {offender.watchlist_status?.status === 'active' && (
                                    <span className="bg-red-500/20 text-red-600 border border-red-500/50 text-xs px-2 py-1 rounded flex items-center gap-1">
                                        <AlertTriangle size={14} /> On Watchlist
                                    </span>
                                )}
                            </h2>
                            <p className="text-gray-600 font-mono text-sm mt-1">{offender.cnic}</p>
                        </div>
                        {canEdit && (
                            <button onClick={() => setShowEditForm(true)} className="bg-slate-50 hover:bg-slate-100 text-slate-800 px-4 py-1.5 rounded-lg text-sm transition-colors">
                                Edit Profile
                            </button>
                        )}
                    </div>
                    <div className="flex flex-wrap gap-x-6 gap-y-2 mt-4 text-sm text-gray-600">
                        <div className="flex items-center gap-2"><User size={16} /> {offender.gender}, Age {age}</div>
                        <div className="flex items-center gap-2"><Calendar size={16} /> DOB: {new Date(offender.dob).toLocaleDateString()}</div>
                        <div className="flex items-center gap-2"><MapPin size={16} /> {offender.address || 'Unknown Address'}</div>
                    </div>
                </div>
            </div>

            {/* Tabs */}
            <div className="flex space-x-1 bg-[var(--bg-card)] p-1 rounded-xl border border-slate-200 w-fit">
                {[
                    { id: 'profile', label: 'Profile', icon: User },
                    { id: 'offenses', label: 'Offense History', icon: FileText },
                    { id: 'timeline', label: 'Behavioral Timeline', icon: Clock },
                    { id: 'risk', label: 'Risk Profile', icon: Activity },
                    { id: 'network', label: 'Network', icon: Share2 },
                    { id: 'watchlist', label: 'Watchlist', icon: ShieldAlert }
                ].map(tab => (
                    <button
                        key={tab.id}
                        onClick={() => setActiveTab(tab.id)}
                        className={`flex items-center gap-2 px-4 py-2 rounded-lg text-sm font-medium transition-colors ${
                            activeTab === tab.id ? 'bg-indigo-600 text-white' : 'text-gray-600 hover:text-slate-800 hover:bg-white'
                        }`}
                    >
                        <tab.icon size={16} />
                        {tab.label}
                    </button>
                ))}
            </div>

            {/* Tab Contents */}
            <div className="flex-1 overflow-y-auto">
                {activeTab === 'profile' && (
                    <div className="grid grid-cols-2 gap-6">
                        <div className="bg-[var(--bg-card)] p-6 rounded-xl border border-slate-200">
                            <h3 className="text-lg font-bold mb-4">Personal Details</h3>
                            <div className="space-y-3 text-sm">
                                <div className="flex justify-between border-b border-slate-200 pb-2">
                                    <span className="text-gray-600">Nationality</span>
                                    <span className="text-slate-800">{offender.nationality}</span>
                                </div>
                                <div className="flex justify-between border-b border-slate-200 pb-2">
                                    <span className="text-gray-600">Gender</span>
                                    <span className="text-slate-800">{offender.gender}</span>
                                </div>
                                <div className="flex justify-between border-b border-slate-200 pb-2">
                                    <span className="text-gray-600">Profile Created</span>
                                    <span className="text-slate-800">{new Date(offender.created_at).toLocaleDateString()}</span>
                                </div>
                            </div>
                        </div>
                        <div className="bg-[var(--bg-card)] p-6 rounded-xl border border-slate-200 flex flex-col items-center justify-center">
                            {latestRisk ? (
                                <>
                                    <RiskGauge score={latestRisk.risk_score} category={latestRisk.risk_category} />
                                    <button 
                                        onClick={handleScoreRisk} 
                                        disabled={scoring}
                                        className="mt-4 bg-slate-50 hover:bg-slate-100 px-4 py-2 rounded-lg text-sm font-medium text-slate-800 transition-colors"
                                    >
                                        {scoring ? 'Scoring...' : 'Re-score Risk'}
                                    </button>
                                </>
                            ) : (
                                <div className="text-center">
                                    <Activity size={48} className="text-slate-600 mx-auto mb-4" />
                                    <p className="text-gray-600 mb-4">No risk profile generated yet.</p>
                                    <button 
                                        onClick={handleScoreRisk} 
                                        disabled={scoring}
                                        className="bg-indigo-600 hover:bg-indigo-700 px-6 py-2 rounded-lg text-sm font-medium text-slate-800 transition-colors"
                                    >
                                        {scoring ? 'Scoring...' : 'Score Risk Now'}
                                    </button>
                                </div>
                            )}
                        </div>
                    </div>
                )}

                {activeTab === 'offenses' && (
                    <div className="bg-[var(--bg-card)] p-6 rounded-xl border border-slate-200">
                        <div className="flex justify-between items-center mb-6">
                            <h3 className="text-lg font-bold">Offense History</h3>
                            {canEdit && (
                                <button className="bg-indigo-600 hover:bg-indigo-700 text-white px-3 py-1.5 rounded-lg text-sm">Add Offense</button>
                            )}
                        </div>
                        {offender.offenses?.length === 0 ? (
                            <p className="text-gray-600">No offenses recorded.</p>
                        ) : (
                            <div className="relative border-l border-slate-200 ml-3 space-y-6">
                                {offender.offenses.map(off => (
                                    <div key={off.id} className="pl-6 relative">
                                        <div className="absolute w-3 h-3 bg-indigo-500 rounded-full -left-[6.5px] top-1.5"></div>
                                        <div className="bg-white p-4 rounded-lg border border-slate-200">
                                            <div className="flex justify-between items-start mb-2">
                                                <h4 className="font-bold text-slate-800 text-lg">{off.crime_type}</h4>
                                                <span className={`text-xs px-2 py-1 rounded uppercase font-bold ${
                                                    off.status === 'convicted' ? 'bg-red-500/20 text-red-600 border border-red-500/50' :
                                                    off.status === 'acquitted' ? 'bg-green-500/20 text-green-600 border border-green-500/50' :
                                                    off.status === 'imprisoned' ? 'bg-orange-500/20 text-orange-600 border border-orange-500/50' :
                                                    'bg-yellow-500/20 text-yellow-600 border border-yellow-500/50'
                                                }`}>{off.status}</span>
                                            </div>
                                            <div className="text-sm text-gray-600 space-y-1">
                                                <p>Date: {new Date(off.date).toLocaleDateString()}</p>
                                                {off.location && <p>Location: {off.location}</p>}
                                                {off.sentence && <p>Sentence: {off.sentence}</p>}
                                            </div>
                                        </div>
                                    </div>
                                ))}
                            </div>
                        )}
                    </div>
                )}

                {activeTab === 'timeline' && (
                    <div className="bg-[var(--bg-card)] p-6 rounded-xl border border-slate-200">
                        <h3 className="text-lg font-bold mb-6">Behavioral Activity Timeline</h3>
                        <BehavioralTimeline offenderId={offender.id} />
                    </div>
                )}

                {activeTab === 'network' && (
                    <div className="bg-[var(--bg-card)] p-6 rounded-xl border border-slate-200">
                        <div className="flex justify-between items-center mb-6">
                            <h3 className="text-lg font-bold">Association Network</h3>
                            {canEdit && (
                                <button className="bg-slate-50 hover:bg-slate-100 text-slate-800 px-3 py-1.5 rounded-lg text-sm">Add Association</button>
                            )}
                        </div>
                        <NetworkGraph offenderId={offender.id} />
                    </div>
                )}

                {activeTab === 'risk' && (
                    <div className="bg-[var(--bg-card)] p-6 rounded-xl border border-slate-200">
                        <h3 className="text-lg font-bold mb-6">AI Risk Profiler</h3>
                        {latestRisk ? (
                            <div className="grid grid-cols-1 md:grid-cols-2 gap-8">
                                <div className="flex flex-col items-center">
                                    <RiskGauge score={latestRisk.risk_score} category={latestRisk.risk_category} />
                                    <p className="mt-4 text-gray-600 text-sm">Probability of reoffending: <strong className="text-slate-800">{Math.round(latestRisk.reoffend_probability * 100)}%</strong></p>
                                    <p className="text-xs text-slate-600 mt-2">Last scored: {new Date(latestRisk.scored_at).toLocaleString()}</p>
                                    <button 
                                        onClick={handleScoreRisk} 
                                        disabled={scoring}
                                        className="mt-6 bg-indigo-600 hover:bg-indigo-700 px-6 py-2 rounded-lg text-sm font-medium text-slate-800 transition-colors"
                                    >
                                        {scoring ? 'Scoring...' : 'Update Risk Score'}
                                    </button>
                                </div>
                                <div>
                                    <h4 className="font-bold text-slate-800 mb-4">Contributing Factors</h4>
                                    <div className="space-y-3">
                                        {latestRisk.contributing_factors?.map((f, i) => (
                                            <div key={i} className="bg-white p-3 rounded border border-slate-200 flex justify-between items-center">
                                                <span className="text-gray-700 capitalize">{f.factor.replace(/_/g, ' ')}</span>
                                                <span className={`text-xs px-2 py-1 rounded ${
                                                    f.impact === 'high' ? 'bg-red-50/40 text-red-600 border border-red-200' : 'bg-yellow-50/40 text-yellow-600 border border-yellow-200'
                                                }`}>
                                                    {f.impact.toUpperCase()} IMPACT
                                                </span>
                                            </div>
                                        ))}
                                    </div>
                                </div>
                            </div>
                        ) : (
                            <p className="text-gray-600">No risk profile generated yet.</p>
                        )}
                    </div>
                )}

                {activeTab === 'watchlist' && (
                    <div className="bg-[var(--bg-card)] p-6 rounded-xl border border-slate-200">
                        <h3 className="text-lg font-bold mb-4">Watchlist Status</h3>
                        {offender.watchlist_status ? (
                            <div className={`p-6 rounded-xl border ${offender.watchlist_status.status === 'active' ? 'bg-red-50/20 border-red-500/50' : 'bg-white border-slate-200'}`}>
                                <div className="flex items-center gap-3 mb-4">
                                    <ShieldAlert size={28} className={offender.watchlist_status.status === 'active' ? 'text-red-600' : 'text-gray-600'} />
                                    <h4 className={`text-xl font-bold ${offender.watchlist_status.status === 'active' ? 'text-red-600' : 'text-gray-600'}`}>
                                        {offender.watchlist_status.status === 'active' ? 'Currently on Watchlist' : 'Resolved from Watchlist'}
                                    </h4>
                                </div>
                                <div className="space-y-2 text-sm text-gray-700">
                                    <p><strong>Reason:</strong> {offender.watchlist_status.reason}</p>
                                    <p><strong>Added On:</strong> {new Date(offender.watchlist_status.added_at).toLocaleString()}</p>
                                    {offender.watchlist_status.resolved_at && (
                                        <p><strong>Resolved On:</strong> {new Date(offender.watchlist_status.resolved_at).toLocaleString()}</p>
                                    )}
                                </div>
                                {offender.watchlist_status.status === 'active' && canEdit && (
                                    <button className="mt-6 bg-slate-50 hover:bg-slate-100 text-slate-800 px-4 py-2 rounded-lg text-sm font-medium">
                                        Mark as Resolved
                                    </button>
                                )}
                            </div>
                        ) : (
                            <div className="text-center p-8 border border-dashed border-slate-200 rounded-xl bg-white/50">
                                <ShieldAlert size={48} className="text-slate-600 mx-auto mb-4" />
                                <p className="text-gray-600">Offender is not on the watchlist.</p>
                                {canEdit && (
                                    <button className="mt-4 bg-slate-50 hover:bg-slate-100 text-slate-800 px-4 py-2 rounded-lg text-sm font-medium">
                                        Add to Watchlist Manually
                                    </button>
                                )}
                            </div>
                        )}
                    </div>
                )}
            </div>
            
            {showEditForm && (
                <OffenderForm 
                    offender={offender} 
                    onClose={() => setShowEditForm(false)} 
                    onSuccess={() => {
                        setShowEditForm(false);
                        onUpdate();
                    }} 
                />
            )}
        </div>
    );
}
