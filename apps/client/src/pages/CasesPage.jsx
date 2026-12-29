import React, { useState } from 'react';
import Sidebar from '../components/dashboard/Sidebar';
import Navbar from '../components/dashboard/Navbar';
import CaseStats from '../components/cases/CaseStats';
import CasesTable from '../components/cases/CasesTable';
import CasesKanban from '../components/cases/CasesKanban';
import FIRForm from '../components/cases/FIRForm';
import { LayoutGrid, Table2, Plus, Search, Briefcase, FileText } from 'lucide-react';
import { useNavigate } from 'react-router-dom';
import { useAuth } from '../context/AuthContext';
import { COGNIZABLE_OFFENSES } from '../config/pakistanLocations';

const CRIME_TYPES = COGNIZABLE_OFFENSES;
const STATUSES    = ['Draft','Open','Active','Under Review','Closed'];

export default function CasesPage() {
    const [view, setView] = useState('table');
    const [showFIR, setShowFIR] = useState(false);
    const [refreshTrigger, setRefreshTrigger] = useState(0);
    const [filters, setFilters] = useState({});
    const [q, setQ] = useState('');
    const [status, setStatus] = useState('');
    const [crimeType, setCrimeType] = useState('');
    const { user } = useAuth();
    const navigate = useNavigate();

    const canCreate = user && ['Officer','Analyst','Commander','Admin'].includes(user.role);
    // An Officer re-opens their own reports from "My Registered FIRs".
    const canSeeMine = user && ['Officer','Commander'].includes(user.role);
    const refresh = () => setRefreshTrigger(t => t + 1);

    const handleSearch = (e) => {
        e.preventDefault();
        setFilters({ q: q || undefined, status: status || undefined, crime_type: crimeType || undefined });
    };

    const handleClear = () => { setQ(''); setStatus(''); setCrimeType(''); setFilters({}); };

    return (
        <div className="flex h-screen overflow-hidden" style={{ background: 'var(--bg-primary)' }}>
            <Sidebar />
            <div className="flex-1 flex flex-col min-w-0">
                <Navbar />
                <main className="flex-1 overflow-y-auto custom-scrollbar" style={{ padding: '24px' }}>

                    {/* Header */}
                    <div className="flex items-start justify-between mb-6">
                        <div>
                            <div className="flex items-center gap-2 mb-1">
                                <Briefcase size={16} style={{ color: 'var(--accent)' }} />
                                <h1
                                    className="font-display font-bold"
                                    style={{ fontSize: 18, color: 'var(--text-primary)', letterSpacing: '0.06em' }}
                                >
                                    CASE MANAGEMENT
                                </h1>
                            </div>
                            <p style={{ fontSize: 12, color: 'var(--text-muted)' }}>
                                Manage FIRs, investigations, evidence, and milestones
                            </p>
                        </div>
                        <div className="flex items-center gap-2">
                            {canSeeMine && (
                                <button onClick={() => navigate('/my-firs')} className="sp-btn-ghost">
                                    <FileText size={14} /> My Registered FIRs
                                </button>
                            )}
                            {canCreate && (
                                <button onClick={() => setShowFIR(true)} className="sp-btn-primary">
                                    <Plus size={14} /> New FIR
                                </button>
                            )}
                        </div>
                    </div>

                    <CaseStats refreshTrigger={refreshTrigger} />

                    {/* Filter bar */}
                    <div
                        className="sp-card mt-4 mb-4"
                        style={{ padding: '16px' }}
                    >
                        <form onSubmit={handleSearch} className="flex flex-wrap gap-3 items-center">
                            <div className="relative flex-1" style={{ minWidth: 200 }}>
                                <Search
                                    size={13}
                                    style={{
                                        position: 'absolute', left: 10,
                                        top: '50%', transform: 'translateY(-50%)',
                                        color: 'var(--text-muted)',
                                    }}
                                />
                                <input
                                    value={q}
                                    onChange={e => setQ(e.target.value)}
                                    placeholder="Search cases..."
                                    className="sp-input"
                                    style={{ paddingLeft: 32 }}
                                />
                            </div>

                            <select
                                value={status}
                                onChange={e => setStatus(e.target.value)}
                                className="sp-input"
                                style={{ width: 'auto', minWidth: 140 }}
                            >
                                <option value="">All Statuses</option>
                                {STATUSES.map(s => <option key={s}>{s}</option>)}
                            </select>

                            <select
                                value={crimeType}
                                onChange={e => setCrimeType(e.target.value)}
                                className="sp-input"
                                style={{ width: 'auto', minWidth: 160 }}
                            >
                                <option value="">All Crime Types</option>
                                {CRIME_TYPES.map(c => <option key={c}>{c}</option>)}
                            </select>

                            <button type="submit" className="sp-btn-primary" style={{ padding: '8px 16px' }}>
                                Search
                            </button>
                            <button
                                type="button"
                                onClick={handleClear}
                                style={{ fontSize: 12, color: 'var(--text-muted)', background: 'none', border: 'none', cursor: 'pointer', padding: '8px 8px' }}
                                onMouseEnter={e => e.currentTarget.style.color = 'var(--text-primary)'}
                                onMouseLeave={e => e.currentTarget.style.color = 'var(--text-muted)'}
                            >
                                Clear
                            </button>

                            {/* View toggle */}
                            <div
                                className="ml-auto flex rounded overflow-hidden"
                                style={{ border: '1px solid var(--border)' }}
                            >
                                {[
                                    { id: 'table',  Icon: Table2,     title: 'Table view' },
                                    { id: 'kanban', Icon: LayoutGrid, title: 'Kanban view' },
                                ].map(({ id, Icon, title }) => (
                                    <button
                                        key={id}
                                        type="button"
                                        onClick={() => setView(id)}
                                        title={title}
                                        style={{
                                            padding: '7px 10px',
                                            background: view === id ? 'var(--accent-soft)' : 'transparent',
                                            color: view === id ? 'var(--accent)' : 'var(--text-muted)',
                                            border: 'none',
                                            cursor: 'pointer',
                                            transition: 'all 0.2s',
                                        }}
                                    >
                                        <Icon size={15} />
                                    </button>
                                ))}
                            </div>
                        </form>
                    </div>

                    {view === 'table'
                        ? <CasesTable filters={filters} refreshTrigger={refreshTrigger} />
                        : <CasesKanban filters={filters} refreshTrigger={refreshTrigger} onRefresh={refresh} />
                    }
                </main>
            </div>

            {showFIR && (
                <FIRForm
                    onClose={() => setShowFIR(false)}
                    onSuccess={() => { setShowFIR(false); refresh(); }}
                />
            )}
        </div>
    );
}
