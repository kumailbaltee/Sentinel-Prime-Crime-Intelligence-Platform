import React, { useEffect, useState } from 'react';
import registryService from '../../services/registryService';
import profilerService from '../../services/profilerService';
import { useAuth } from '../../context/AuthContext';
import { X, User, ShieldAlert, FileText, Activity, Clock, Plus } from 'lucide-react';
import RiskGauge from '../profiler/RiskGauge';
import CriminalForm from './CriminalForm';
import ArrestForm from './ArrestForm';
import ConvictionForm from './ConvictionForm';

export default function CriminalProfile({ criminalId, onClose, onUpdate }) {
    const [criminal, setCriminal] = useState(null);
    const [loading, setLoading] = useState(true);
    const [activeTab, setActiveTab] = useState('info');
    
    const [showEditForm, setShowEditForm] = useState(false);
    const [showArrestForm, setShowArrestForm] = useState(false);
    const [showConvictionForm, setShowConvictionForm] = useState(false);
    
    const [auditLogs, setAuditLogs] = useState([]);
    const [scoringRisk, setScoringRisk] = useState(false);

    const { user } = useAuth();
    const canEdit = user && ['Analyst', 'Commander', 'Admin'].includes(user.role);
    const canAddArrest = user && ['Officer', 'Analyst', 'Commander', 'Admin'].includes(user.role);
    const canViewAudit = user && ['Commander', 'Admin'].includes(user.role);

    const fetchProfile = async () => {
        setLoading(true);
        try {
            const data = await registryService.getCriminalById(criminalId);
            setCriminal(data);
            if (canViewAudit) {
                const logs = await registryService.getCriminalAuditLog(criminalId);
                setAuditLogs(logs);
            }
        } catch (err) {
            console.error(err);
        } finally {
            setLoading(false);
        }
    };

    useEffect(() => {
        if (criminalId) fetchProfile();
    }, [criminalId]);

    const handleScoreRisk = async () => {
        if (!criminal.offender_id) {
            alert('Cannot score risk. No matching offender profile found in Profiler Engine.');
            return;
        }

        try {
            setScoringRisk(true);
            await profilerService.scoreRisk(criminal.offender_id);
            fetchProfile();
        } catch (err) {
            console.error(err);
            alert('Failed to score risk.');
        } finally {
            setScoringRisk(false);
        }
    };

    const handleCreateProfilerRecord = async () => {
        try {
            setScoringRisk(true);
            await profilerService.createOffender({
                name: criminal.name,
                dob: criminal.dob,
                cnic: criminal.cnic,
                gender: criminal.gender,
                nationality: criminal.nationality,
                address: criminal.address,
            });
            await fetchProfile();
        } catch (err) {
            console.error(err);
            alert(err.response?.data?.error || 'Failed to create profiler record. CNIC may already exist.');
        } finally {
            setScoringRisk(false);
        }
    };

    if (loading) return <div className="p-8 text-center text-gray-600">Loading profile...</div>;
    if (!criminal) return <div className="p-8 text-red-600">Profile not found.</div>;

    const age = Math.floor((new Date() - new Date(criminal.dob)) / 31557600000);

    return (
        <div className="flex flex-col h-full bg-[var(--text-primary)]">
            {/* Header */}
            <div className="bg-[var(--bg-card)] p-6 border-b border-slate-200 flex justify-between items-start">
                <div className="flex gap-4 items-center">
                    {criminal.photo_url ? (
                        <img src={criminal.photo_url} alt="" className="w-16 h-16 rounded-full object-cover border-2 border-slate-300" />
                    ) : (
                        <div className="w-16 h-16 rounded-full bg-slate-50 flex items-center justify-center text-2xl font-bold text-slate-600">
                            {criminal.name.charAt(0)}
                        </div>
                    )}
                    <div>
                        <h2 className="text-xl font-bold text-slate-800">{criminal.name}</h2>
                        <p className="text-gray-600 font-mono text-sm">{criminal.cnic}</p>
                    </div>
                </div>
                <div className="flex gap-2">
                    {canEdit && (
                        <button onClick={() => setShowEditForm(true)} className="px-3 py-1 bg-slate-50 hover:bg-slate-100 rounded text-sm text-slate-800 transition-colors">
                            Edit
                        </button>
                    )}
                    <button onClick={onClose} className="p-1 text-gray-600 hover:text-slate-800 transition-colors">
                        <X size={20} />
                    </button>
                </div>
            </div>

            {/* Navigation */}
            <div className="flex border-b border-slate-200 bg-[var(--bg-card)] px-4 overflow-x-auto custom-scrollbar">
                {[
                    { id: 'info', icon: User, label: 'Details' },
                    { id: 'arrests', icon: AlertCircle, label: 'Arrests' },
                    { id: 'convictions', icon: FileText, label: 'Convictions' },
                    { id: 'risk', icon: Activity, label: 'Risk' },
                    ...(canViewAudit ? [{ id: 'audit', icon: Clock, label: 'Audit Log' }] : [])
                ].map(t => (
                    <button
                        key={t.id}
                        onClick={() => setActiveTab(t.id)}
                        className={`flex items-center gap-2 px-4 py-3 text-sm font-medium border-b-2 transition-colors whitespace-nowrap ${
                            activeTab === t.id ? 'border-indigo-500 text-indigo-600' : 'border-transparent text-gray-600 hover:text-slate-800 hover:bg-white'
                        }`}
                    >
                        <t.icon size={16} /> {t.label}
                    </button>
                ))}
            </div>

            {/* Content Area */}
            <div className="flex-1 overflow-y-auto p-6 bg-[var(--text-primary)]">
                
                {activeTab === 'info' && (
                    <div className="space-y-6">
                        <div className="grid grid-cols-2 gap-4 bg-[var(--bg-card)] p-4 rounded-xl border border-slate-200">
                            <div><span className="text-xs text-gray-600 block">Status</span>
                                <span className="uppercase text-xs font-bold text-slate-800 px-2 py-1 rounded bg-slate-50">{criminal.status}</span>
                            </div>
                            <div><span className="text-xs text-gray-600 block">Gender & Age</span><p className="text-sm text-slate-800">{criminal.gender}, {age} yrs</p></div>
                            <div><span className="text-xs text-gray-600 block">Date of Birth</span><p className="text-sm text-slate-800">{new Date(criminal.dob).toLocaleDateString()}</p></div>
                            <div><span className="text-xs text-gray-600 block">Nationality</span><p className="text-sm text-slate-800">{criminal.nationality}</p></div>
                            <div className="col-span-2"><span className="text-xs text-gray-600 block">Address</span><p className="text-sm text-slate-800">{criminal.address || 'N/A'}</p></div>
                        </div>
                    </div>
                )}

                {activeTab === 'arrests' && (
                    <div className="space-y-4">
                        <div className="flex justify-between items-center">
                            <h3 className="font-bold">Arrest History</h3>
                            {canAddArrest && (
                                <button onClick={() => setShowArrestForm(true)} className="flex items-center gap-1 text-sm bg-indigo-600/20 text-indigo-600 px-3 py-1.5 rounded hover:bg-indigo-600/30">
                                    <Plus size={14} /> Add Arrest
                                </button>
                            )}
                        </div>
                        {criminal.arrest_records.length === 0 ? (
                            <div className="text-center p-8 border border-dashed border-slate-200 rounded-xl text-gray-600">No arrests recorded.</div>
                        ) : (
                            <div className="relative border-l border-slate-200 ml-3 space-y-4">
                                {criminal.arrest_records.map(a => (
                                    <div key={a.id} className="pl-6 relative">
                                        <div className="absolute w-3 h-3 bg-red-500 rounded-full -left-[6.5px] top-1.5"></div>
                                        <div className="bg-[var(--bg-card)] p-3 rounded-lg border border-slate-200">
                                            <h4 className="font-bold text-slate-800 text-sm">{a.charge}</h4>
                                            <div className="text-xs text-gray-600 mt-1 space-y-0.5">
                                                <p>Date: {new Date(a.arrest_date).toLocaleDateString()}</p>
                                                <p>Location: {a.location}</p>
                                                <p>Officer: {a.arresting_officer_name}</p>
                                            </div>
                                        </div>
                                    </div>
                                ))}
                            </div>
                        )}
                    </div>
                )}

                {activeTab === 'convictions' && (
                    <div className="space-y-4">
                        <div className="flex justify-between items-center">
                            <h3 className="font-bold">Convictions</h3>
                            {canEdit && (
                                <button onClick={() => setShowConvictionForm(true)} className="flex items-center gap-1 text-sm bg-indigo-600/20 text-indigo-600 px-3 py-1.5 rounded hover:bg-indigo-600/30">
                                    <Plus size={14} /> Add Conviction
                                </button>
                            )}
                        </div>
                        {criminal.conviction_records.length === 0 ? (
                            <div className="text-center p-8 border border-dashed border-slate-200 rounded-xl text-gray-600">No convictions recorded.</div>
                        ) : (
                            <div className="space-y-3">
                                {criminal.conviction_records.map(c => (
                                    <div key={c.id} className="bg-[var(--bg-card)] p-3 rounded-lg border border-slate-200 flex justify-between items-center">
                                        <div>
                                            <h4 className="font-bold text-slate-800 text-sm">{c.crime_type}</h4>
                                            <p className="text-xs text-gray-600">{new Date(c.conviction_date).toLocaleDateString()} — {c.court}</p>
                                            <p className="text-xs text-gray-700 mt-1">Sentence: {c.sentence}</p>
                                        </div>
                                        <span className={`text-xs px-2 py-1 rounded font-bold capitalize ${
                                            c.status === 'convicted' ? 'bg-red-500/20 text-red-600 border border-red-500/50' :
                                            c.status === 'acquitted' ? 'bg-green-500/20 text-green-600 border border-green-500/50' : 'bg-slate-50 text-gray-700 border border-slate-300'
                                        }`}>{c.status}</span>
                                    </div>
                                ))}
                            </div>
                        )}
                    </div>
                )}

                {activeTab === 'risk' && (
                    <div className="space-y-6">
                        <div className="bg-[var(--bg-card)] p-6 rounded-xl border border-slate-200 text-center flex flex-col items-center">
                            {criminal.risk_profile ? (
                                <>
                                    <RiskGauge score={criminal.risk_profile.risk_score} category={criminal.risk_profile.risk_category} />
                                    <p className="mt-4 text-sm text-gray-600">Reoffend Probability: {(criminal.risk_profile.reoffend_probability * 100).toFixed(1)}%</p>
                                    <button 
                                        onClick={handleScoreRisk} 
                                        disabled={scoringRisk}
                                        className="mt-4 bg-indigo-600 hover:bg-indigo-700 text-white px-4 py-2 rounded-lg text-sm transition-colors"
                                    >
                                        {scoringRisk ? 'Requesting Analysis...' : 'Run Risk Assessment'}
                                    </button>
                                </>
                            ) : (
                                <div className="py-8">
                                    <Activity size={48} className="text-slate-600 mx-auto mb-3" />
                                    <p className="text-gray-600">No AI risk profile attached to this record.</p>
                                    {!criminal.offender_id ? (
                                        <div className="mt-4 text-center space-y-2">
                                            <p className="text-sm text-red-600">No profiler record found for this criminal. Add to profiler first.</p>
                                            <button
                                                type="button"
                                                onClick={handleCreateProfilerRecord}
                                                disabled={scoringRisk}
                                                className="bg-indigo-600 hover:bg-indigo-700 text-white px-4 py-2 rounded-lg text-sm transition-colors disabled:opacity-50"
                                            >
                                                {scoringRisk ? 'Creating...' : 'Create Profiler Record'}
                                            </button>
                                            <a href="/profiler" className="block text-xs text-gray-600 hover:text-slate-800 mt-2">Or open Profiler module</a>
                                        </div>
                                    ) : (
                                        <button 
                                            onClick={handleScoreRisk} 
                                            disabled={scoringRisk}
                                            className="mt-4 bg-indigo-600 hover:bg-indigo-700 text-white px-4 py-2 rounded-lg text-sm transition-colors"
                                        >
                                            {scoringRisk ? 'Requesting Analysis...' : 'Run Risk Assessment'}
                                        </button>
                                    )}
                                </div>
                            )}
                        </div>
                    </div>
                )}

                {activeTab === 'audit' && canViewAudit && (
                    <div className="space-y-3">
                        {auditLogs.length === 0 ? (
                            <p className="text-gray-600 text-center py-4">No audit logs found.</p>
                        ) : (
                            auditLogs.map(log => (
                                <div key={log.id} className="bg-[var(--bg-card)] p-3 rounded text-xs border border-slate-200">
                                    <div className="flex justify-between text-gray-600 mb-1">
                                        <span><strong>{log.action}</strong> by {log.user_name || `User ${log.user_id}`}</span>
                                        <span>{new Date(log.timestamp || log.created_at).toLocaleString()}</span>
                                    </div>
                                    {log.old_value && <div className="mt-2 text-red-600/80 font-mono">Old: {log.old_value}</div>}
                                    {log.new_value && <div className="mt-1 text-green-600/80 font-mono">New: {log.new_value}</div>}
                                </div>
                            ))
                        )}
                    </div>
                )}
            </div>

            {/* Modals */}
            {showEditForm && <CriminalForm criminal={criminal} onClose={() => setShowEditForm(false)} onSuccess={() => { setShowEditForm(false); fetchProfile(); onUpdate(); }} />}
            {showArrestForm && <ArrestForm criminalId={criminalId} onClose={() => setShowArrestForm(false)} onSuccess={() => { setShowArrestForm(false); fetchProfile(); }} />}
            {showConvictionForm && <ConvictionForm criminalId={criminalId} onClose={() => setShowConvictionForm(false)} onSuccess={() => { setShowConvictionForm(false); fetchProfile(); }} />}
            
        </div>
    );
}

// Inline dummy AlertCircle since it wasn't imported correctly if lucide-react missed it
function AlertCircle(props) {
    return <ShieldAlert {...props} />
}
