import React, { useEffect, useState } from 'react';
import { DragDropContext, Droppable, Draggable } from '@hello-pangea/dnd';
import { useNavigate } from 'react-router-dom';
import { useAuth } from '../../context/AuthContext';
import caseService from '../../services/caseService';

const COLUMNS = ['Draft', 'Open', 'Active', 'Under Review', 'Closed'];

const STATUS_COLORS = {
    'Draft':        'border-slate-300 bg-white/40',
    'Open':         'border-indigo-500/50 bg-indigo-500/5',
    'Active':       'border-yellow-500/50 bg-yellow-500/5',
    'Under Review': 'border-orange-500/50 bg-orange-500/5',
    'Closed':       'border-green-500/50 bg-green-500/5',
};
const HEADER_COLORS = {
    'Draft':        'text-slate-600', 'Open': 'text-indigo-600', 'Active': 'text-yellow-600',
    'Under Review': 'text-orange-600', 'Closed': 'text-green-600',
};

export default function CasesKanban({ filters, refreshTrigger, onRefresh }) {
    const [columns, setColumns] = useState({});
    const [loading, setLoading] = useState(true);
    const navigate = useNavigate();
    const { user } = useAuth();
    const canChangeStatus = user && ['Analyst', 'Commander', 'Admin'].includes(user.role);

    useEffect(() => {
        const fetch = async () => {
            setLoading(true);
            try {
                const res = await caseService.getCases({ ...filters, limit: 200 });
                const grouped = {};
                COLUMNS.forEach(col => { grouped[col] = []; });
                (res.data || []).forEach(c => {
                    if (grouped[c.status]) grouped[c.status].push(c);
                });
                setColumns(grouped);
            } catch (err) { console.error(err); }
            finally { setLoading(false); }
        };
        fetch();
    }, [filters, refreshTrigger]);

    const VALID_TRANSITIONS = {
        'Draft': ['Open'], 'Open': ['Active'], 'Active': ['Under Review'],
        'Under Review': ['Closed', 'Active'], 'Closed': []
    };

    const onDragEnd = async (result) => {
        if (!result.destination || !canChangeStatus) return;
        const srcCol   = result.source.droppableId;
        const destCol  = result.destination.droppableId;
        if (srcCol === destCol) return;

        const allowed = VALID_TRANSITIONS[srcCol] || [];
        if (!allowed.includes(destCol)) {
            alert(`Invalid status transition: ${srcCol} → ${destCol}`);
            return;
        }

        const caseId = result.draggableId;

        // Optimistic update
        const srcItems  = [...columns[srcCol]];
        const destItems = [...columns[destCol]];
        const [moved]   = srcItems.splice(result.source.index, 1);
        moved.status    = destCol;
        destItems.splice(result.destination.index, 0, moved);
        setColumns({ ...columns, [srcCol]: srcItems, [destCol]: destItems });

        try {
            await caseService.updateCaseStatus(caseId, destCol);
            if (onRefresh) onRefresh();
        } catch (err) {
            console.error('DnD status update failed:', err);
            if (onRefresh) onRefresh(); // revert by refreshing
        }
    };

    const daysSince = (date) => Math.floor((Date.now() - new Date(date)) / 86400000);

    return (
        <DragDropContext onDragEnd={onDragEnd}>
            {loading ? (
                <div className="flex justify-center items-center" style={{ minHeight: '60vh' }}>
                    <p className="text-gray-600 animate-pulse">Loading cases...</p>
                </div>
            ) : (
                <div className="flex gap-4 overflow-x-auto pb-4" style={{ minHeight: '60vh' }}>
                    {COLUMNS.map(col => (
                    <div key={col} className={`flex-none w-72 rounded-xl border ${STATUS_COLORS[col]} flex flex-col`}>
                        <div className={`px-4 py-3 border-b border-slate-200/50 flex justify-between items-center`}>
                            <h3 className={`font-bold text-sm ${HEADER_COLORS[col]}`}>{col}</h3>
                            <span className="text-xs bg-slate-50 text-gray-700 px-2 py-0.5 rounded-full font-semibold">{(columns[col] || []).length}</span>
                        </div>
                        <Droppable droppableId={col}>
                            {(provided, snapshot) => (
                                <div
                                    ref={provided.innerRef}
                                    {...provided.droppableProps}
                                    className={`flex-1 p-3 space-y-3 overflow-y-auto transition-colors ${snapshot.isDraggingOver ? 'bg-white/5' : ''}`}
                                    style={{ minHeight: 100 }}
                                >
                                    {(columns[col] || []).map((c, index) => (
                                        <Draggable key={String(c.id)} draggableId={String(c.id)} index={index} isDragDisabled={!canChangeStatus}>
                                            {(prov, snap) => (
                                                <div
                                                    ref={prov.innerRef}
                                                    {...prov.draggableProps}
                                                    {...prov.dragHandleProps}
                                                    onClick={() => navigate(`/cases/${c.id}`)}
                                                    className={`bg-[var(--bg-card)] border border-slate-200 rounded-lg p-3 cursor-pointer hover:border-indigo-500/50 transition-all ${snap.isDragging ? 'shadow-xl rotate-1 scale-105' : ''}`}
                                                >
                                                    <p className="font-mono text-indigo-600 text-[10px] mb-1">{c.case_id}</p>
                                                    <p className="font-semibold text-slate-800 text-sm mb-2 line-clamp-2">{c.title}</p>
                                                    <div className="flex flex-wrap gap-1 mb-2">
                                                        <span className="text-xs bg-slate-50 text-gray-700 px-1.5 py-0.5 rounded">{c.crime_type}</span>
                                                    </div>
                                                    <div className="flex justify-between items-center text-xs text-gray-600 mt-2 pt-2 border-t border-slate-200/50">
                                                        <span title="Assigned officer">{c.assigned_officer_name || 'Unassigned'}</span>
                                                        <span>{c.milestone_completed || 0}/{c.milestone_total || 0} complete</span>
                                                    </div>
                                                    <div className="flex justify-end text-xs text-gray-600 mt-1">
                                                        <span>{daysSince(c.created_at)}d ago</span>
                                                    </div>
                                                </div>
                                            )}
                                        </Draggable>
                                    ))}
                                    {provided.placeholder}
                                </div>
                            )}
                        </Droppable>
                    </div>
                ))}
            </div>
            )}
        </DragDropContext>
    );
}
