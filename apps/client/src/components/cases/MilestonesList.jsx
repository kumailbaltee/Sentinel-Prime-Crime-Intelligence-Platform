import React, { useState } from 'react';
import caseService from '../../services/caseService';
import { CheckCircle, Clock, AlertCircle, Minus, Plus, Calendar } from 'lucide-react';

const STATUS_CONFIG = {
    pending: { icon: Clock, color: 'text-gray-600', badge: 'bg-slate-50 text-gray-700 border-slate-300' },
    in_progress: { icon: AlertCircle, color: 'text-indigo-600', badge: 'bg-indigo-500/20 text-indigo-600 border-indigo-500/50' },
    completed: { icon: CheckCircle, color: 'text-green-600', badge: 'bg-green-500/20 text-green-600 border-green-500/50' },
    blocked: { icon: Minus, color: 'text-red-600', badge: 'bg-red-500/20 text-red-600 border-red-500/50' },
};

export default function MilestonesList({ caseId, milestones, onUpdate }) {
    const [showAdd, setShowAdd] = useState(false);
    const [newTitle, setNewTitle] = useState('');
    const [newDue, setNewDue] = useState('');
    const [newDesc, setNewDesc] = useState('');
    const [adding, setAdding] = useState(false);

    const total = milestones.length;
    const completed = milestones.filter(m => m.status === 'completed').length;
    const pct = total > 0 ? Math.round((completed / total) * 100) : 0;

    const handleStatusChange = async (milestoneId, newStatus) => {
        try {
            await caseService.updateMilestone(caseId, milestoneId, { status: newStatus });
            onUpdate();
        } catch (err) { console.error(err); }
    };

    const handleAdd = async () => {
        if (!newTitle.trim()) return;
        setAdding(true);
        try {
            await caseService.addMilestone(caseId, { title: newTitle, description: newDesc, due_date: newDue || undefined });
            setNewTitle(''); setNewDue(''); setNewDesc(''); setShowAdd(false);
            onUpdate();
        } catch (err) { console.error(err); }
        finally { setAdding(false); }
    };

    const isOverdue = (m) => m.due_date && m.status !== 'completed' && new Date(m.due_date) < new Date();

    return (
        <div className="space-y-4">
            {/* Progress bar */}
            <div className="bg-[var(--bg-card)] border border-slate-200 rounded-xl p-4">
                <div className="flex justify-between items-center mb-2">
                    <span className="text-sm font-semibold text-slate-800">{completed} of {total} milestones completed</span>
                    <span className="text-indigo-600 font-bold">{pct}%</span>
                </div>
                <div className="w-full bg-slate-50 rounded-full h-2">
                    <div className="bg-indigo-500 h-2 rounded-full transition-all duration-500" style={{ width: `${pct}%` }} />
                </div>
            </div>

            {/* List */}
            <div className="space-y-3">
                {milestones.length === 0 && (
                    <div className="text-center py-8 border border-dashed border-slate-200 rounded-xl text-gray-600">No milestones added yet.</div>
                )}
                {milestones.map(m => {
                    const cfg = STATUS_CONFIG[m.status] || STATUS_CONFIG.pending;
                    const overdue = isOverdue(m);
                    return (
                        <div key={m.id} className={`bg-[var(--bg-card)] border rounded-xl p-4 ${overdue ? 'border-red-500/50' : 'border-slate-200'}`}>
                            <div className="flex justify-between items-start gap-3">
                                <div className="flex items-start gap-3">
                                    <cfg.icon size={18} className={`mt-0.5 flex-none ${cfg.color}`} />
                                    <div>
                                        <p className={`font-semibold text-sm ${overdue ? 'text-red-600' : 'text-slate-800'}`}>{m.title}</p>
                                        {m.description && <p className="text-xs text-gray-600 mt-0.5">{m.description}</p>}
                                        <div className="flex gap-3 mt-1 text-xs text-gray-600">
                                            {m.due_date && (
                                                <span className={`flex items-center gap-1 ${overdue ? 'text-red-600' : ''}`}>
                                                    <Calendar size={11} /> Due: {new Date(m.due_date).toLocaleDateString()} {overdue && '(OVERDUE)'}
                                                </span>
                                            )}
                                            {m.completed_at && <span className="text-green-600">Completed: {new Date(m.completed_at).toLocaleDateString()}</span>}
                                        </div>
                                    </div>
                                </div>
                                <select
                                    value={m.status}
                                    onChange={e => handleStatusChange(m.id, e.target.value)}
                                    className="text-xs bg-white border border-slate-300 rounded px-2 py-1 text-slate-800 flex-none"
                                >
                                    <option value="pending">Pending</option>
                                    <option value="in_progress">In Progress</option>
                                    <option value="completed">Completed</option>
                                    <option value="blocked">Blocked</option>
                                </select>
                            </div>
                        </div>
                    );
                })}
            </div>

            {/* Add milestone */}
            {showAdd ? (
                <div className="bg-[var(--bg-card)] border border-indigo-500/30 rounded-xl p-4 space-y-3">
                    <input value={newTitle} onChange={e => setNewTitle(e.target.value)} placeholder="Milestone title *" className="w-full bg-white border border-slate-300 rounded px-3 py-2 text-sm text-slate-800" />
                    <textarea value={newDesc} onChange={e => setNewDesc(e.target.value)} rows={2} placeholder="Description (optional)" className="w-full bg-white border border-slate-300 rounded px-3 py-2 text-sm text-slate-800" />
                    <div className="flex gap-3">
                        <input type="date" value={newDue} onChange={e => setNewDue(e.target.value)} className="flex-1 bg-white border border-slate-300 rounded px-3 py-2 text-sm text-slate-800" />
                        <button onClick={handleAdd} disabled={adding} className="bg-indigo-600 hover:bg-indigo-700 text-white px-4 py-2 rounded text-sm">Save</button>
                        <button onClick={() => setShowAdd(false)} className="text-gray-600 hover:text-slate-800 px-3 py-2 text-sm">Cancel</button>
                    </div>
                </div>
            ) : (
                <button onClick={() => setShowAdd(true)} className="w-full flex items-center justify-center gap-2 border border-dashed border-slate-300 rounded-xl py-3 text-gray-600 hover:text-slate-800 hover:border-indigo-500/50 transition-colors text-sm">
                    <Plus size={16} /> Add Milestone
                </button>
            )}
        </div>
    );
}
