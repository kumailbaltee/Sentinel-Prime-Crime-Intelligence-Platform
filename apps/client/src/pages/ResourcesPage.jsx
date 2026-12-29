import React, { useCallback, useEffect, useState } from 'react';
import Sidebar from '../components/dashboard/Sidebar';
import Navbar from '../components/dashboard/Navbar';
import resourceService from '../services/resourceService';
import personnelService from '../services/personnelService';
import operationsService from '../services/operationsService';
import { useSocket } from '../hooks/useSocket';
import { useAccess } from '../components/auth/RoleRoute';
import {
    Boxes, Plus, RefreshCw, Loader2, AlertTriangle, CheckCircle2,
    XCircle, Search, HandHelping, Undo2, History, Car, Wrench
} from 'lucide-react';

const STATUS_STYLES = {
    available:        { label: 'Available',        cls: 'badge-low' },
    allocated:        { label: 'Allocated',        cls: 'badge-medium' },
    under_maintenance:{ label: 'Under Maintenance', cls: 'badge-high' },
    unavailable:      { label: 'Unavailable',      cls: 'badge-inactive' }
};

const CONDITION_STYLES = {
    good: 'badge-low', fair: 'badge-medium', poor: 'badge-high', maintenance: 'badge-high'
};

const CONDITION_GRADES = ['good', 'fair', 'poor', 'maintenance'];

export default function ResourcesPage() {
    const { can } = useAccess();
    const canManage = can('resources.manage');
    const canAllocate = can('resources.allocate');

    const [resources, setResources] = useState([]);
    const [counts, setCounts] = useState({});
    const [officers, setOfficers] = useState([]);
    const [missions, setMissions] = useState([]);
    const [loading, setLoading] = useState(true);
    const [toast, setToast] = useState(null);
    const [filters, setFilters] = useState({ q: '', type: 'All', status: 'All' });
    const [createOpen, setCreateOpen] = useState(false);
    const [allocating, setAllocating] = useState(null);
    const [returning, setReturning] = useState(null);
    const [historyFor, setHistoryFor] = useState(null);

    const load = useCallback(async () => {
        setLoading(true);
        try {
            const list = await resourceService.list({
                q: filters.q || undefined,
                type: filters.type !== 'All' ? filters.type : undefined,
                status: filters.status !== 'All' ? filters.status : undefined
            });
            setResources(list.data || []);
            setCounts(list.counts || {});
        } catch (err) {
            console.error(err);
            setToast({ type: 'error', text: 'Failed to load the resource inventory.' });
        } finally {
            setLoading(false);
        }
    }, [filters]);

    useEffect(() => { load(); }, [load]);

    // Reference data for the allocate / add forms.
    useEffect(() => {
        if (!canAllocate && !canManage) return;
        personnelService.listOfficers()
            .then(res => setOfficers(res.data || []))
            .catch(() => {});
        if (canAllocate) {
            operationsService.listMissions({ status: 'active' })
                .then(res => setMissions(res.data || []))
                .catch(() => setMissions([]));
        }
    }, [canAllocate, canManage]);

    // Inventory changes broadcast by the server (ids only — we refetch).
    useSocket({
        resource_event: () => load()
    });

    const openHistory = async (resource) => {
        setHistoryFor({ resource, rows: null });
        try {
            const res = await resourceService.history(resource.id);
            setHistoryFor({ resource, rows: res.data || [] });
        } catch (err) {
            setHistoryFor({ resource, rows: [] });
        }
    };

    const total = Object.values(counts).reduce((a, b) => a + b, 0);

    return (
        <div className="flex h-screen overflow-hidden" style={{ background: 'var(--bg-primary)' }}>
            <Sidebar />
            <div className="flex-1 flex flex-col min-w-0">
                <Navbar />
                <main className="flex-1 overflow-y-auto custom-scrollbar" style={{ padding: '24px' }}>
                    <div className="flex items-start justify-between mb-6">
                        <div>
                            <div className="flex items-center gap-2 mb-1">
                                <Boxes size={16} style={{ color: 'var(--accent)' }} />
                                <h1 className="font-display font-bold" style={{ fontSize: 18, color: 'var(--text-primary)', letterSpacing: '0.06em' }}>
                                    EQUIPMENT & VEHICLES
                                </h1>
                            </div>
                            <p style={{ fontSize: 12, color: 'var(--text-muted)' }}>
                                Inventory with allocation tracking — an item already in someone's hands can never be handed out twice
                            </p>
                        </div>
                        <div className="flex items-center gap-2">
                            <button onClick={load} className="sp-btn-ghost" disabled={loading}>
                                {loading ? <Loader2 size={14} className="animate-spin" /> : <RefreshCw size={14} />} Refresh
                            </button>
                            {canManage && (
                                <button onClick={() => setCreateOpen(true)} className="sp-btn-primary">
                                    <Plus size={14} /> Add Resource
                                </button>
                            )}
                        </div>
                    </div>

                    {toast && (
                        <div className={`alert-${toast.type === 'success' ? 'success' : 'error'} mb-4`}>
                            {toast.type === 'success' ? <CheckCircle2 size={15} /> : <AlertTriangle size={15} />}
                            <span>{toast.text}</span>
                        </div>
                    )}

                    <div className="sp-card" style={{ padding: 12, marginBottom: 16 }}>
                        <div className="flex flex-wrap items-center gap-3">
                            <div style={{ position: 'relative', flex: 1, minWidth: 200 }}>
                                <Search size={14} style={{ position: 'absolute', left: 10, top: 10, color: 'var(--text-muted)' }} />
                                <input className="sp-input" style={{ paddingLeft: 32 }} placeholder="Search name, code, serial or category..."
                                    value={filters.q} onChange={e => setFilters(f => ({ ...f, q: e.target.value }))} />
                            </div>
                            <div className="flex items-center gap-1">
                                {['All', 'equipment', 'vehicle'].map(t => (
                                    <button key={t} onClick={() => setFilters(f => ({ ...f, type: t }))}
                                        className={`sp-tab ${filters.type === t ? 'active' : ''}`} style={{ padding: '5px 11px', fontSize: 11 }}>
                                        {t === 'All' ? 'All Types' : t === 'vehicle' ? <><Car size={12} style={{ marginRight: 4 }} />Vehicles</> : <><Wrench size={12} style={{ marginRight: 4 }} />Equipment</>}
                                    </button>
                                ))}
                            </div>
                            <div className="flex items-center gap-1">
                                {['All', 'available', 'allocated', 'under_maintenance', 'unavailable'].map(s => (
                                    <button key={s} onClick={() => setFilters(f => ({ ...f, status: s }))}
                                        className={`sp-tab ${filters.status === s ? 'active' : ''}`} style={{ padding: '5px 11px', fontSize: 11 }}>
                                        {s === 'All' ? `All (${total})` : `${STATUS_STYLES[s]?.label || s} (${counts[s] || 0})`}
                                    </button>
                                ))}
                            </div>
                        </div>
                    </div>

                    {loading ? (
                        <div className="flex items-center justify-center py-16" style={{ color: 'var(--text-muted)' }}>
                            <Loader2 size={22} className="animate-spin" />
                        </div>
                    ) : resources.length === 0 ? (
                        <div className="sp-empty">
                            <Boxes size={26} />
                            <p>No resources match these filters.</p>
                            {canManage && <p style={{ fontSize: 11 }}>Add equipment or a vehicle to start the inventory.</p>}
                        </div>
                    ) : (
                        <div className="sp-card">
                            {resources.map(r => {
                                const st = STATUS_STYLES[r.status] || STATUS_STYLES.available;
                                const Icon = r.resource_type === 'vehicle' ? Car : Wrench;
                                return (
                                    <div key={r.id} style={{ padding: '13px 16px', borderBottom: '1px solid var(--border)', display: 'flex', justifyContent: 'space-between', alignItems: 'center', gap: 12 }}>
                                        <div style={{ minWidth: 0, display: 'flex', gap: 12 }}>
                                            <Icon size={16} style={{ color: 'var(--accent)', flexShrink: 0, marginTop: 2 }} />
                                            <div style={{ minWidth: 0 }}>
                                                <div className="flex items-center gap-2 flex-wrap">
                                                    <span style={{ fontFamily: 'monospace', fontSize: 11, fontWeight: 700, color: 'var(--accent)' }}>{r.resource_code}</span>
                                                    <span style={{ fontSize: 13, fontWeight: 600, color: 'var(--text-primary)' }}>{r.name}</span>
                                                    <span className={st.cls} style={{ fontSize: 10, fontWeight: 700, padding: '1px 7px', borderRadius: 4 }}>{st.label}</span>
                                                    <span className={CONDITION_STYLES[r.condition_grade] || 'badge-neutral'} style={{ fontSize: 10, fontWeight: 700, padding: '1px 7px', borderRadius: 4 }}>
                                                        {r.condition_grade}
                                                    </span>
                                                </div>
                                                <div style={{ fontSize: 11, color: 'var(--text-muted)', marginTop: 3 }}>
                                                    {r.category && <span>{r.category} · </span>}
                                                    {r.make_model && <span>{r.make_model} · </span>}
                                                    {r.serial_number && <span>SN {r.serial_number} · </span>}
                                                    {r.assigned_unit && <span>📍 {r.assigned_unit}</span>}
                                                </div>
                                                {r.status === 'allocated' && r.holder_name && (
                                                    <div style={{ fontSize: 11, color: 'var(--warning)', marginTop: 3 }}>
                                                        Held by {r.holder_name}{r.holder_badge ? ` (${r.holder_badge})` : ''}
                                                        {r.allocation_date ? ` · issued ${new Date(r.allocation_date).toLocaleDateString()}` : ''}
                                                        {r.expected_return_date ? ` · due ${r.expected_return_date}` : ''}
                                                        {r.allocation_mission_code ? ` · ${r.allocation_mission_code}` : ''}
                                                    </div>
                                                )}
                                            </div>
                                        </div>
                                        <div className="flex items-center gap-2 flex-shrink-0">
                                            <button onClick={() => openHistory(r)} className="sp-btn-ghost" style={{ padding: '4px 9px', fontSize: 11 }} title="Allocation history">
                                                <History size={12} />
                                            </button>
                                            {canAllocate && r.status === 'available' && (
                                                <button onClick={() => setAllocating(r)} className="sp-btn-secondary" style={{ padding: '4px 11px', fontSize: 11 }}>
                                                    <HandHelping size={12} /> Allocate
                                                </button>
                                            )}
                                            {canAllocate && r.status === 'allocated' && (
                                                <button onClick={() => setReturning(r)} className="sp-btn-primary" style={{ padding: '4px 11px', fontSize: 11 }}>
                                                    <Undo2 size={12} /> Record Return
                                                </button>
                                            )}
                                        </div>
                                    </div>
                                );
                            })}
                        </div>
                    )}
                </main>
            </div>

            {createOpen && (
                <ResourceModal
                    onClose={() => setCreateOpen(false)}
                    onDone={(msg) => { setCreateOpen(false); setToast({ type: 'success', text: msg }); load(); }}
                />
            )}

            {allocating && (
                <AllocateModal
                    resource={allocating}
                    officers={officers}
                    missions={missions}
                    onClose={() => setAllocating(null)}
                    onDone={(msg) => { setAllocating(null); setToast({ type: 'success', text: msg }); load(); }}
                />
            )}

            {returning && (
                <ReturnModal
                    resource={returning}
                    onClose={() => setReturning(null)}
                    onDone={(msg) => { setReturning(null); setToast({ type: 'success', text: msg }); load(); }}
                />
            )}

            {historyFor && (
                <HistoryDrawer
                    resource={historyFor.resource}
                    rows={historyFor.rows}
                    onClose={() => setHistoryFor(null)}
                />
            )}
        </div>
    );
}

function ResourceModal({ onClose, onDone }) {
    const [form, setForm] = useState({
        resource_type: 'equipment', name: '', category: '', serial_number: '',
        make_model: '', condition_grade: 'good', assigned_unit: '', purchase_date: '', notes: ''
    });
    const [busy, setBusy] = useState(false);
    const [error, setError] = useState('');

    const submit = async (e) => {
        e.preventDefault();
        if (!form.name.trim()) return setError('A resource name is required.');
        setBusy(true);
        setError('');
        try {
            const created = await resourceService.create(form);
            onDone(`${created.resource_code} added to the inventory.`);
        } catch (err) {
            setError(err.response?.data?.error || 'Could not add the resource.');
        } finally {
            setBusy(false);
        }
    };

    return (
        <div className="sp-modal-overlay" onClick={onClose}>
            <div className="sp-modal" onClick={e => e.stopPropagation()}>
                <form onSubmit={submit}>
                    <div style={{ padding: '20px 24px 0' }}>
                        <h2 className="font-display font-bold" style={{ fontSize: 17, color: 'var(--text-primary)' }}>Add Resource</h2>
                        <p style={{ fontSize: 12, color: 'var(--text-muted)', marginTop: 2 }}>
                            The inventory code (EQ-…/VH-…) is assigned automatically and never repeats.
                        </p>
                    </div>
                    <div style={{ padding: '18px 24px' }}>
                        {error && <div className="alert-error mb-3"><AlertTriangle size={14} />{error}</div>}

                        <div className="grid grid-cols-2 gap-3">
                            <div>
                                <label className="sp-label">Type *</label>
                                <select className="sp-input" value={form.resource_type} onChange={e => setForm(f => ({ ...f, resource_type: e.target.value }))}>
                                    <option value="equipment">Equipment</option>
                                    <option value="vehicle">Vehicle</option>
                                </select>
                            </div>
                            <div>
                                <label className="sp-label">Condition</label>
                                <select className="sp-input" value={form.condition_grade} onChange={e => setForm(f => ({ ...f, condition_grade: e.target.value }))}>
                                    {CONDITION_GRADES.map(g => <option key={g} value={g}>{g}</option>)}
                                </select>
                            </div>
                        </div>

                        <label className="sp-label" style={{ marginTop: 14 }}>Name *</label>
                        <input className="sp-input" value={form.name} onChange={e => setForm(f => ({ ...f, name: e.target.value }))}
                            placeholder={form.resource_type === 'vehicle' ? 'e.g. Patrol Toyota Corolla' : 'e.g. Motorola Radio Set'} />

                        <div className="grid grid-cols-2 gap-3" style={{ marginTop: 14 }}>
                            <div>
                                <label className="sp-label">Category</label>
                                <input className="sp-input" value={form.category} onChange={e => setForm(f => ({ ...f, category: e.target.value }))}
                                    placeholder={form.resource_type === 'vehicle' ? 'Patrol Vehicle' : 'Communications'} />
                            </div>
                            <div>
                                <label className="sp-label">Make / Model</label>
                                <input className="sp-input" value={form.make_model} onChange={e => setForm(f => ({ ...f, make_model: e.target.value }))} />
                            </div>
                            <div>
                                <label className="sp-label">Serial Number</label>
                                <input className="sp-input" value={form.serial_number} onChange={e => setForm(f => ({ ...f, serial_number: e.target.value }))} />
                            </div>
                            <div>
                                <label className="sp-label">Assigned Unit</label>
                                <input className="sp-input" value={form.assigned_unit} onChange={e => setForm(f => ({ ...f, assigned_unit: e.target.value }))} />
                            </div>
                            <div>
                                <label className="sp-label">Purchase Date</label>
                                <input className="sp-input" type="date" value={form.purchase_date} onChange={e => setForm(f => ({ ...f, purchase_date: e.target.value }))} />
                            </div>
                        </div>

                        <label className="sp-label" style={{ marginTop: 14 }}>Notes</label>
                        <textarea className="sp-input" value={form.notes} onChange={e => setForm(f => ({ ...f, notes: e.target.value }))} />
                    </div>
                    <div className="flex justify-end gap-2" style={{ padding: '0 24px 20px' }}>
                        <button type="button" onClick={onClose} className="sp-btn-ghost">Cancel</button>
                        <button type="submit" className="sp-btn-primary" disabled={busy}>
                            {busy ? <Loader2 size={14} className="animate-spin" /> : <Plus size={14} />} Add Resource
                        </button>
                    </div>
                </form>
            </div>
        </div>
    );
}

function AllocateModal({ resource, officers, missions, onClose, onDone }) {
    const [form, setForm] = useState({ officer_id: '', mission_id: '', expected_return_date: '', notes: '' });
    const [busy, setBusy] = useState(false);
    const [error, setError] = useState('');

    const submit = async (e) => {
        e.preventDefault();
        if (!form.officer_id) return setError('Select the officer who will hold this item.');
        setBusy(true);
        setError('');
        try {
            await resourceService.allocate(resource.id, {
                officer_id: form.officer_id,
                mission_id: form.mission_id || undefined,
                expected_return_date: form.expected_return_date || undefined,
                notes: form.notes || undefined
            });
            onDone(`${resource.resource_code} allocated.`);
        } catch (err) {
            setError(err.response?.data?.error || 'Could not allocate the resource.');
        } finally {
            setBusy(false);
        }
    };

    return (
        <div className="sp-modal-overlay" onClick={onClose}>
            <div className="sp-modal" onClick={e => e.stopPropagation()}>
                <form onSubmit={submit}>
                    <div style={{ padding: '20px 24px 0' }}>
                        <h2 className="font-display font-bold" style={{ fontSize: 17, color: 'var(--text-primary)' }}>Allocate Resource</h2>
                        <p style={{ fontSize: 12, color: 'var(--text-muted)', marginTop: 2 }}>{resource.resource_code} — {resource.name}</p>
                    </div>
                    <div style={{ padding: '18px 24px' }}>
                        {error && <div className="alert-error mb-3"><AlertTriangle size={14} />{error}</div>}

                        <label className="sp-label">Issued To *</label>
                        <select className="sp-input" value={form.officer_id} onChange={e => setForm(f => ({ ...f, officer_id: e.target.value }))}>
                            <option value="">Select an officer</option>
                            {officers.map(o => (
                                <option key={o.id} value={o.id}>{o.name} — {o.rank || o.role}{o.badge_number ? ` (${o.badge_number})` : ''}</option>
                            ))}
                        </select>

                        <label className="sp-label" style={{ marginTop: 14 }}>For Mission (optional)</label>
                        <select className="sp-input" value={form.mission_id} onChange={e => setForm(f => ({ ...f, mission_id: e.target.value }))}>
                            <option value="">No specific mission</option>
                            {missions.map(m => <option key={m.id} value={m.id}>{m.mission_code} — {m.title}</option>)}
                        </select>

                        <label className="sp-label" style={{ marginTop: 14 }}>Expected Return Date</label>
                        <input className="sp-input" type="date" value={form.expected_return_date}
                            onChange={e => setForm(f => ({ ...f, expected_return_date: e.target.value }))} />

                        <label className="sp-label" style={{ marginTop: 14 }}>Notes</label>
                        <textarea className="sp-input" value={form.notes} onChange={e => setForm(f => ({ ...f, notes: e.target.value }))} />
                    </div>
                    <div className="flex justify-end gap-2" style={{ padding: '0 24px 20px' }}>
                        <button type="button" onClick={onClose} className="sp-btn-ghost">Cancel</button>
                        <button type="submit" className="sp-btn-primary" disabled={busy}>
                            {busy ? <Loader2 size={14} className="animate-spin" /> : <HandHelping size={14} />} Allocate
                        </button>
                    </div>
                </form>
            </div>
        </div>
    );
}

function ReturnModal({ resource, onClose, onDone }) {
    const [form, setForm] = useState({ return_condition: '', notes: '' });
    const [busy, setBusy] = useState(false);
    const [error, setError] = useState('');

    const submit = async (e) => {
        e.preventDefault();
        setBusy(true);
        setError('');
        try {
            await resourceService.returnItem(resource.id, {
                return_condition: form.return_condition || undefined,
                notes: form.notes || undefined
            });
            onDone(`${resource.resource_code} returned.`);
        } catch (err) {
            setError(err.response?.data?.error || 'Could not record the return.');
        } finally {
            setBusy(false);
        }
    };

    return (
        <div className="sp-modal-overlay" onClick={onClose}>
            <div className="sp-modal" onClick={e => e.stopPropagation()}>
                <form onSubmit={submit}>
                    <div style={{ padding: '20px 24px 0' }}>
                        <h2 className="font-display font-bold" style={{ fontSize: 17, color: 'var(--text-primary)' }}>Record Return</h2>
                        <p style={{ fontSize: 12, color: 'var(--text-muted)', marginTop: 2 }}>
                            {resource.resource_code} — {resource.name}{resource.holder_name ? ` · held by ${resource.holder_name}` : ''}
                        </p>
                    </div>
                    <div style={{ padding: '18px 24px' }}>
                        {error && <div className="alert-error mb-3"><AlertTriangle size={14} />{error}</div>}

                        <label className="sp-label">Condition on Return</label>
                        <select className="sp-input" value={form.return_condition} onChange={e => setForm(f => ({ ...f, return_condition: e.target.value }))}>
                            <option value="">Leave unchanged ({resource.condition_grade})</option>
                            {CONDITION_GRADES.map(g => <option key={g} value={g}>{g}</option>)}
                        </select>
                        <p style={{ fontSize: 10, color: 'var(--text-muted)', marginTop: 6 }}>
                            An item returned in poor or maintenance condition is routed to maintenance instead of back into circulation.
                        </p>

                        <label className="sp-label" style={{ marginTop: 14 }}>Return Notes</label>
                        <textarea className="sp-input" value={form.notes} onChange={e => setForm(f => ({ ...f, notes: e.target.value }))} />
                    </div>
                    <div className="flex justify-end gap-2" style={{ padding: '0 24px 20px' }}>
                        <button type="button" onClick={onClose} className="sp-btn-ghost">Cancel</button>
                        <button type="submit" className="sp-btn-primary" disabled={busy}>
                            {busy ? <Loader2 size={14} className="animate-spin" /> : <Undo2 size={14} />} Record Return
                        </button>
                    </div>
                </form>
            </div>
        </div>
    );
}

function HistoryDrawer({ resource, rows, onClose }) {
    return (
        <div className="sp-modal-overlay" onClick={onClose}>
            <div className="sp-modal sp-modal-lg" onClick={e => e.stopPropagation()}>
                <div className="flex items-start justify-between" style={{ padding: '20px 24px 0' }}>
                    <div>
                        <div className="flex items-center gap-2">
                            <History size={16} style={{ color: 'var(--accent)' }} />
                            <h2 className="font-display font-bold" style={{ fontSize: 17, color: 'var(--text-primary)' }}>Allocation History</h2>
                        </div>
                        <p style={{ fontSize: 12, color: 'var(--text-muted)', marginTop: 2 }}>{resource.resource_code} — {resource.name}</p>
                    </div>
                    <button onClick={onClose} style={{ background: 'none', border: 'none', cursor: 'pointer', color: 'var(--text-muted)' }}>
                        <XCircle size={20} />
                    </button>
                </div>
                <div style={{ padding: '16px 24px 24px' }}>
                    {rows === null ? (
                        <div className="flex items-center justify-center py-10" style={{ color: 'var(--text-muted)' }}>
                            <Loader2 size={20} className="animate-spin" />
                        </div>
                    ) : rows.length === 0 ? (
                        <div className="sp-empty"><History size={24} /><p>This item has never been allocated.</p></div>
                    ) : (
                        rows.map(a => (
                            <div key={a.id} className="sp-card" style={{ padding: '10px 14px', marginBottom: 8 }}>
                                <div className="flex items-center justify-between gap-3">
                                    <div style={{ fontSize: 13, fontWeight: 600, color: 'var(--text-primary)' }}>
                                        {a.allocated_to_name || 'Unknown officer'}{a.allocated_to_badge ? ` (${a.allocated_to_badge})` : ''}
                                    </div>
                                    <span className={a.status === 'active' ? 'badge-medium' : 'badge-neutral'} style={{ fontSize: 10, fontWeight: 700, padding: '1px 7px', borderRadius: 4 }}>
                                        {a.status}
                                    </span>
                                </div>
                                <div style={{ fontSize: 11, color: 'var(--text-muted)', marginTop: 3 }}>
                                    Issued {new Date(a.allocated_at).toLocaleString()} by {a.allocated_by_name || '—'}
                                    {a.returned_at ? ` · returned ${new Date(a.returned_at).toLocaleString()}${a.returned_by_name ? ` by ${a.returned_by_name}` : ''}` : ''}
                                    {a.mission_code ? ` · ${a.mission_code}` : ''}
                                    {a.return_condition ? ` · condition: ${a.return_condition}` : ''}
                                </div>
                                {a.notes && <div style={{ fontSize: 12, color: 'var(--text-secondary)', marginTop: 3 }}>{a.notes}</div>}
                            </div>
                        ))
                    )}
                </div>
            </div>
        </div>
    );
}
