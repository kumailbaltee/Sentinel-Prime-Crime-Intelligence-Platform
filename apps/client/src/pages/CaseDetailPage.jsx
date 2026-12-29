import React, { useEffect, useState, useCallback } from 'react';
import { useParams, useNavigate } from 'react-router-dom';
import { useAuth } from '../context/AuthContext';
import { useAccess } from '../components/auth/RoleRoute';
import Sidebar from '../components/dashboard/Sidebar';
import Navbar from '../components/dashboard/Navbar';
import MilestonesList from '../components/cases/MilestonesList';
import AssignOfficerModal from '../components/cases/AssignOfficerModal';
import AddEvidenceModal from '../components/cases/AddEvidenceModal';
import caseService from '../services/caseService';
import registryService from '../services/registryService';
import threatService from '../services/threatService';
import {
    ArrowLeft, User, Shield, FileText, Link, BarChart, Clock,
    CheckCircle, RefreshCw, Printer, MapPin, UserMinus, AlertCircle, Users
} from 'lucide-react';
import { MapContainer, TileLayer, Marker } from 'react-leaflet';
import { OSM_TILE_URL, OSM_ATTRIBUTION, OSM_MAX_ZOOM } from '../config/mapTiles';
import 'leaflet/dist/leaflet.css';
import L from 'leaflet';

delete L.Icon.Default.prototype._getIconUrl;
L.Icon.Default.mergeOptions({
    iconRetinaUrl: 'https://unpkg.com/leaflet@1.9.4/dist/images/marker-icon-2x.png',
    iconUrl: 'https://unpkg.com/leaflet@1.9.4/dist/images/marker-icon.png',
    shadowUrl: 'https://unpkg.com/leaflet@1.9.4/dist/images/marker-shadow.png',
});

const STATUS_COLORS = {
    'Draft': 'border-slate-300 text-slate-600', 'Open': 'border-indigo-500 text-indigo-600',
    'Active': 'border-yellow-500 text-yellow-600', 'Under Review': 'border-orange-500 text-orange-600',
    'Closed': 'border-green-500 text-green-600',
};

const EVENT_ICONS = {
    case_created: '📄', status_change: '🔄', officer_assigned: '👤',
    officer_removed: '🚫', milestone_added: '✅', milestone_updated: '📋',
    evidence_linked: '🔗', fir_edited: '✏️', fir_withdrawn: '🗑',
    supporting_material: '📎', accused_unknown: '❓', default: '📌'
};

function timeAgo(ts) {
    const diff = (Date.now() - new Date(ts)) / 1000;
    if (diff < 60) return `${Math.floor(diff)}s ago`;
    if (diff < 3600) return `${Math.floor(diff / 60)}m ago`;
    if (diff < 86400) return `${Math.floor(diff / 3600)}h ago`;
    return `${Math.floor(diff / 86400)}d ago`;
}

const VALID_NEXT = {
    'Draft': ['Open'], 'Open': ['Active'], 'Active': ['Under Review'], 'Under Review': ['Closed', 'Active'], 'Closed': []
};

export default function CaseDetailPage() {
    const { id } = useParams();
    const navigate = useNavigate();
    const { user } = useAuth();
    const { can } = useAccess();
    const [caseData, setCaseData] = useState(null);
    const [loading, setLoading] = useState(true);
    const [tab, setTab] = useState('overview');
    const [report, setReport] = useState(null);
    const [generatingReport, setGeneratingReport] = useState(false);
    const [showAssign, setShowAssign] = useState(false);
    const [showAddEvidence, setShowAddEvidence] = useState(false);
    const [changingStatus, setChangingStatus] = useState(false);
    const [timelineRefresher, setTimelineRefresher] = useState(0);

    const [criminalSearch, setCriminalSearch] = useState('');
    const [searchResults, setSearchResults] = useState([]);
    const [searchingCriminal, setSearchingCriminal] = useState(false);

    const [threatReports, setThreatReports] = useState([]);

    // The permissions the API enforces for this role.
    const canManageOfficers = can('cases.assign');
    const canChangeStatus = can('cases.update');
    const canCloseCase = can('cases.close');
    const canLinkCriminal = can('cases.update');
    const canSeeThreat = can('threat.read');

    const fetchCase = useCallback(async () => {
        try {
            const data = await caseService.getCaseById(id);
            setCaseData(data);
            // The threat panel is analytical — only fetch it when the role
            // may read intelligence reports.
            if (canSeeThreat) {
                const tr = await threatService.getReports({ related_case_id: id });
                setThreatReports(tr.data || []);
            } else {
                setThreatReports([]);
            }
        } catch (err) { console.error(err); }
        finally { setLoading(false); }
    }, [id, canSeeThreat]);

    useEffect(() => {
        fetchCase();
        const interval = setInterval(() => setTimelineRefresher(t => t + 1), 30000);
        return () => clearInterval(interval);
    }, [fetchCase]);

    useEffect(() => {
        if (timelineRefresher > 0) fetchCase();
    }, [timelineRefresher]);

    const handleStatusChange = async (newStatus) => {
        setChangingStatus(true);
        try {
            await caseService.updateCaseStatus(id, newStatus);
            fetchCase();
        } catch (err) { alert(err.response?.data?.error || 'Status change failed'); }
        finally { setChangingStatus(false); }
    };

    const handleRemoveOfficer = async (officerId) => {
        if (!window.confirm('Remove this officer from the case?')) return;
        try { await caseService.removeOfficer(id, officerId); fetchCase(); }
        catch (err) { alert('Failed to remove officer'); }
    };

    const handleSearchCriminal = async () => {
        if (!criminalSearch) return;
        setSearchingCriminal(true);
        try {
            const res = await registryService.searchCriminals({ q: criminalSearch });
            setSearchResults(res.data || []);
        } catch (err) {
            console.error(err);
        } finally {
            setSearchingCriminal(false);
        }
    };

    const handleLinkCriminal = async (criminalId) => {
        try {
            await caseService.linkCriminal(id, criminalId);
            setCriminalSearch('');
            setSearchResults([]);
            fetchCase();
        } catch (err) {
            alert(err.response?.data?.error || 'Failed to link criminal');
        }
    };

    const handleGenerateReport = async () => {
        setGeneratingReport(true);
        try {
            const rpt = await caseService.generateReport(id);
            setReport(rpt);
            setTab('report');
        } catch (err) { console.error(err); }
        finally { setGeneratingReport(false); }
    };

    if (loading) return (
        <div className="flex h-screen overflow-hidden" style={{ background: 'var(--bg-primary)' }}>
            <Sidebar />
            <div className="flex-1 flex items-center justify-center">
                <p style={{ color: 'var(--text-muted)', fontSize: 13 }} className="animate-pulse">Loading case...</p>
            </div>
        </div>
    );

    if (!caseData) return (
        <div className="flex h-screen overflow-hidden" style={{ background: 'var(--bg-primary)' }}>
            <Sidebar />
            <div className="flex-1 flex items-center justify-center">
                <p style={{ color: 'var(--danger)', fontSize: 13 }}>Case not found.</p>
            </div>
        </div>
    );

    const TABS = [
        { id: 'overview', icon: FileText, label: 'Overview' },
        { id: 'officers', icon: User, label: 'Officers' },
        { id: 'milestones', icon: CheckCircle, label: 'Milestones' },
        { id: 'evidence', icon: Link, label: 'Evidence' },
        { id: 'reports', icon: Shield, label: 'Threat Reports' },
        { id: 'report', icon: BarChart, label: 'Report' },
    ];

    const nextStatuses = VALID_NEXT[caseData.status] || [];

    return (
        <div className="flex h-screen overflow-hidden" style={{ background: 'var(--bg-primary)' }}>
            <Sidebar />
            <div className="flex-1 flex flex-col min-w-0 overflow-hidden">
                <Navbar />
                {/* Top bar */}
                <div
                    className="flex items-center gap-4 flex-shrink-0 px-6 py-3"
                    style={{ background: 'var(--bg-secondary)', borderBottom: '1px solid var(--border)' }}
                >
                    <button
                        onClick={() => navigate('/cases')}
                        className="flex-none transition-colors"
                        style={{ color: 'var(--text-muted)', background: 'none', border: 'none', cursor: 'pointer' }}
                        onMouseEnter={e => e.currentTarget.style.color = 'var(--text-primary)'}
                        onMouseLeave={e => e.currentTarget.style.color = 'var(--text-muted)'}
                    >
                        <ArrowLeft size={18} />
                    </button>
                    <div className="flex-1 min-w-0">
                        <div className="flex items-center gap-3">
                            <span style={{ fontFamily: 'monospace', fontSize: 11, color: 'var(--info)', fontWeight: 700 }}>{caseData.case_id}</span>
                            <span
                                className={`text-xs px-2 py-0.5 rounded border font-semibold ${STATUS_COLORS[caseData.status] || ''}`}
                                style={{ fontSize: 10, letterSpacing: '0.04em' }}
                            >
                                {caseData.status}
                            </span>
                        </div>
                        <h1 style={{ fontSize: 14, fontWeight: 700, color: 'var(--text-primary)', marginTop: 2, overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}>
                            {caseData.title}
                        </h1>
                    </div>
                    {canChangeStatus && nextStatuses.length > 0 && (
                        <div className="flex items-center gap-2 flex-none">
                            <span style={{ fontSize: 10, color: 'var(--text-muted)' }}>Move to:</span>
                            {nextStatuses.map(s => (
                                // Closing a case is a command decision — an
                                // Officer may progress the case but not close it.
                                s === 'Closed' && !canCloseCase ? null : (
                                <button
                                    key={s}
                                    onClick={() => handleStatusChange(s)}
                                    disabled={changingStatus}
                                    className="sp-btn-ghost"
                                    style={{ padding: '4px 12px', fontSize: 11 }}
                                >
                                    {s}
                                </button>
                                )
                            ))}
                        </div>
                    )}
                </div>

                {/* Main content */}
                <div className="flex-1 flex overflow-hidden">
                    {/* Left pane */}
                    <div className="flex-1 flex flex-col overflow-hidden min-w-0">
                        {/* Tab nav */}
                        <div
                            className="flex px-4 overflow-x-auto flex-shrink-0"
                            style={{ background: 'var(--bg-secondary)', borderBottom: '1px solid var(--border)' }}
                        >
                            {TABS.map(t => (
                                <button
                                    key={t.id}
                                    onClick={() => setTab(t.id)}
                                    className={`sp-tab${tab === t.id ? ' active' : ''}`}
                                >
                                    <t.icon size={13} /> {t.label}
                                </button>
                            ))}
                        </div>

                        {/* Tab content */}
                        <div className="flex-1 overflow-y-auto custom-scrollbar p-5" style={{ background: 'var(--bg-primary)' }}>
                            {tab === 'overview' && (
                                <div className="space-y-6">
                                    <div className="grid grid-cols-2 gap-4 bg-[var(--bg-card)] p-4 rounded-xl border border-slate-200">
                                        {[
                                            ['Offence (Nature)', caseData.crime_type],
                                            ['Province', caseData.province || '—'],
                                            ['City / District', caseData.city || caseData.district || '—'],
                                            ['Incident Date', new Date(caseData.incident_date).toLocaleDateString()],
                                            ['Incident Time', caseData.incident_time ? String(caseData.incident_time).slice(0, 5) : '—'],
                                            ['Registered', new Date(caseData.created_at).toLocaleString()],
                                            ['Assigned Officer', caseData.assigned_officer_name || 'Unassigned'],
                                            ['Location', caseData.incident_location || '—'],
                                        ].map(([k, v]) => (
                                            <div key={k}><span className="text-xs text-gray-600 block">{k}</span><p className="text-sm text-slate-800 font-medium">{v}</p></div>
                                        ))}
                                    </div>

                                    <div className="bg-[var(--bg-card)] p-4 rounded-xl border border-slate-200">
                                        <h3 className="font-semibold mb-2 text-sm">Applicant & Complainant</h3>
                                        <div className="grid grid-cols-2 gap-2 text-sm">
                                            <div><span className="text-gray-600 text-xs">Name:</span> <span className="text-slate-800">{caseData.complainant_name}</span></div>
                                            <div><span className="text-gray-600 text-xs">Contact:</span> <span className="text-slate-800">{caseData.complainant_contact || '—'}</span></div>
                                            <div><span className="text-gray-600 text-xs">Applicant CNIC:</span> <span className="text-slate-800 font-mono">{caseData.applicant_cnic || '—'}</span></div>
                                            <div>
                                                <span className="text-gray-600 text-xs">Cognizable offence:</span>{' '}
                                                <span className={caseData.is_cognizable ? 'text-green-600' : 'text-red-600'}>
                                                    {caseData.is_cognizable ? 'Confirmed' : 'Not confirmed'}
                                                </span>
                                            </div>
                                            {caseData.is_finalized && (
                                                <div className="col-span-2 text-xs text-amber-600">
                                                    This FIR was finalised on {caseData.finalized_at ? new Date(caseData.finalized_at).toLocaleDateString() : '—'} — it can no longer be edited or deleted.
                                                </div>
                                            )}
                                        </div>
                                    </div>

                                    {caseData.description && (
                                        <div className="bg-[var(--bg-card)] p-4 rounded-xl border border-slate-200">
                                            <h3 className="font-semibold mb-2 text-sm">Material Facts</h3>
                                            <p className="text-gray-700 text-sm leading-relaxed">{caseData.description}</p>
                                        </div>
                                    )}

                                    {/* Persons involved — the accused */}
                                    <div className="bg-[var(--bg-card)] p-4 rounded-xl border border-slate-200">
                                        <h3 className="font-semibold mb-3 text-sm flex items-center gap-2"><Users size={14} /> Persons Involved (Accused)</h3>
                                        {caseData.accused_unknown && (
                                            <p className="text-xs text-amber-600 mb-2">
                                                The accused could not be identified at the time of reporting.
                                            </p>
                                        )}
                                        {(caseData.accused || []).length === 0 ? (
                                            <p className="text-sm text-gray-600 italic">No accused recorded.</p>
                                        ) : (
                                            <div className="space-y-2">
                                                {caseData.accused.map((a, i) => (
                                                    <div key={a.id || i} className="bg-white border border-slate-200 rounded p-3 text-sm">
                                                        <p className="font-medium text-slate-800">
                                                            {a.name || <span className="italic text-gray-500">Name not known</span>}
                                                            {a.cnic && <span className="ml-2 text-xs font-mono text-gray-600">{a.cnic}</span>}
                                                        </p>
                                                        {a.physical_description && (
                                                            <p className="text-xs text-gray-600 mt-1">Description: {a.physical_description}</p>
                                                        )}
                                                        {a.address && <p className="text-xs text-gray-600">Address: {a.address}</p>}
                                                        {a.gender && a.gender !== 'Unknown' && <p className="text-xs text-gray-600">Gender: {a.gender}</p>}
                                                    </div>
                                                ))}
                                            </div>
                                        )}
                                    </div>

                                    {/* Witnesses */}
                                    <div className="bg-[var(--bg-card)] p-4 rounded-xl border border-slate-200">
                                        <h3 className="font-semibold mb-3 text-sm">Witnesses</h3>
                                        {(caseData.witnesses || []).length === 0 ? (
                                            <p className="text-sm text-gray-600 italic">No witnesses recorded.</p>
                                        ) : (
                                            <div className="space-y-2">
                                                {caseData.witnesses.map((w, i) => (
                                                    <div key={w.id || i} className="bg-white border border-slate-200 rounded p-3 text-sm">
                                                        <p className="font-medium text-slate-800">{w.name}</p>
                                                        <p className="text-xs text-gray-600">
                                                            {w.phone && <span>Contact: {w.phone} · </span>}
                                                            {w.cnic && <span className="font-mono">{w.cnic} · </span>}
                                                            {w.address && <span>{w.address}</span>}
                                                        </p>
                                                        {w.statement && <p className="text-xs text-gray-600 mt-1">Statement: {w.statement}</p>}
                                                    </div>
                                                ))}
                                            </div>
                                        )}
                                    </div>

                                    {Number.isFinite(parseFloat(caseData.incident_lat)) && Number.isFinite(parseFloat(caseData.incident_lng)) && (
                                        <div className="bg-[var(--bg-card)] p-4 rounded-xl border border-slate-200">
                                            <h3 className="font-semibold mb-2 text-sm flex items-center gap-2"><MapPin size={14} /> Incident Location</h3>
                                            <p className="text-xs text-gray-600 mb-2">Lat: {caseData.incident_lat}, Lng: {caseData.incident_lng}</p>
                                            <div className="rounded-lg overflow-hidden border border-slate-300" style={{ height: 200, position: 'relative', zIndex: 0 }}>
                                                <MapContainer center={[parseFloat(caseData.incident_lat), parseFloat(caseData.incident_lng)]} zoom={13} style={{ height: '100%', width: '100%' }}>
                                                    <TileLayer
                                                        url={OSM_TILE_URL}
                                                        attribution={OSM_ATTRIBUTION}
                                                        maxZoom={OSM_MAX_ZOOM}
                                                    />
                                                    <Marker position={[parseFloat(caseData.incident_lat), parseFloat(caseData.incident_lng)]} />
                                                </MapContainer>
                                            </div>
                                        </div>
                                    )}
                                    {/* Related Criminals Section */}
                                    <div className="bg-[var(--bg-card)] p-4 rounded-xl border border-slate-200">
                                        <h3 className="font-semibold mb-3 text-sm">Related Criminals</h3>
                                        {canLinkCriminal && (
                                            <div className="mb-4">
                                                <div className="flex gap-2">
                                                    <input
                                                        type="text"
                                                        value={criminalSearch}
                                                        onChange={(e) => setCriminalSearch(e.target.value)}
                                                        placeholder="Search by name or CNIC..."
                                                        className="flex-1 bg-white border border-slate-300 rounded px-3 py-1.5 text-sm focus:outline-none focus:border-indigo-500"
                                                    />
                                                    <button
                                                        onClick={handleSearchCriminal}
                                                        disabled={searchingCriminal || !criminalSearch}
                                                        className="bg-slate-50 hover:bg-slate-100 text-slate-800 px-3 py-1.5 rounded text-sm transition-colors"
                                                    >
                                                        {searchingCriminal ? '...' : 'Search'}
                                                    </button>
                                                </div>
                                                {searchResults.length > 0 && (
                                                    <div className="mt-2 space-y-2 border border-slate-300 rounded p-2 bg-white/50 max-h-40 overflow-y-auto">
                                                        {searchResults.map(c => (
                                                            <div key={c.id} className="flex justify-between items-center bg-white p-2 rounded border border-slate-200">
                                                                <div>
                                                                    <p className="text-sm font-medium">{c.name}</p>
                                                                    <p className="text-xs text-gray-600">{c.cnic}</p>
                                                                </div>
                                                                <button
                                                                    onClick={() => handleLinkCriminal(c.id)}
                                                                    className="text-xs bg-indigo-600/20 text-indigo-600 px-2 py-1 rounded hover:bg-indigo-600/30"
                                                                >
                                                                    Link
                                                                </button>
                                                            </div>
                                                        ))}
                                                    </div>
                                                )}
                                            </div>
                                        )}

                                        {(caseData.linked_criminals || []).length === 0 ? (
                                            <p className="text-sm text-gray-600 italic">No criminals linked to this case.</p>
                                        ) : (
                                            <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
                                                {caseData.linked_criminals.map(c => (
                                                    <div key={c.id} className="flex items-center gap-3 bg-white p-3 rounded border border-slate-200">
                                                        {c.photo_url ? (
                                                            <img src={c.photo_url} alt="" className="w-10 h-10 rounded-full object-cover border border-slate-300" />
                                                        ) : (
                                                            <div className="w-10 h-10 rounded-full bg-slate-50 flex items-center justify-center font-bold text-gray-600">
                                                                {c.name.charAt(0)}
                                                            </div>
                                                        )}
                                                        <div>
                                                            <p className="text-sm font-semibold text-slate-800">{c.name}</p>
                                                            <p className="text-xs text-gray-600">{c.cnic} <span className="mx-1">•</span> <span className={`capitalize ${c.status === 'imprisoned' ? 'text-red-600' : 'text-gray-600'}`}>{c.status}</span></p>
                                                        </div>
                                                    </div>
                                                ))}
                                            </div>
                                        )}
                                    </div>
                                </div>
                            )}

                            {tab === 'officers' && (
                                <div className="space-y-4">
                                    <div className="flex justify-between items-center">
                                        <h3 className="font-bold">Assigned Officers ({caseData.officers?.length || 0})</h3>
                                        {canManageOfficers && (
                                            <button onClick={() => setShowAssign(true)} className="flex items-center gap-1 text-sm bg-indigo-600/20 text-indigo-600 px-3 py-1.5 rounded hover:bg-indigo-600/30 border border-indigo-500/30">
                                                <User size={14} /> Assign Officer
                                            </button>
                                        )}
                                    </div>
                                    {(caseData.officers || []).length === 0 ? (
                                        <div className="text-center py-8 border border-dashed border-slate-200 rounded-xl text-gray-600">No officers assigned.</div>
                                    ) : (
                                        <div className="space-y-3">
                                            {caseData.officers.map(o => (
                                                <div key={o.id} className="bg-[var(--bg-card)] border border-slate-200 rounded-xl p-4 flex justify-between items-center">
                                                    <div className="flex items-center gap-3">
                                                        <div className="w-10 h-10 rounded-full bg-slate-50 flex items-center justify-center text-sm font-bold text-indigo-600">{o.officer_name?.charAt(0)}</div>
                                                        <div>
                                                            <p className="text-sm font-semibold text-slate-800">{o.officer_name}</p>
                                                            <p className="text-xs text-gray-600">{o.email}</p>
                                                        </div>
                                                    </div>
                                                    <div className="flex items-center gap-3">
                                                        <span className="text-xs bg-slate-50 text-gray-700 px-2 py-1 rounded capitalize">{o.role?.replace('_', ' ')}</span>
                                                        {canManageOfficers && (
                                                            <button onClick={() => handleRemoveOfficer(o.officer_id)} className="p-1 text-gray-600 hover:text-red-600"><UserMinus size={15} /></button>
                                                        )}
                                                    </div>
                                                </div>
                                            ))}
                                        </div>
                                    )}
                                </div>
                            )}

                            {tab === 'milestones' && (
                                <MilestonesList caseId={id} milestones={caseData.milestones || []} onUpdate={fetchCase} />
                            )}

                            {tab === 'evidence' && (
                                <div className="space-y-4">
                                    <div className="flex justify-between items-center">
                                        <h3 className="font-bold">Linked Evidence ({caseData.evidence?.length || 0})</h3>
                                        {canManageOfficers && (
                                            <button onClick={() => setShowAddEvidence(true)} className="flex items-center gap-1 text-sm bg-indigo-600/20 text-indigo-600 px-3 py-1.5 rounded hover:bg-indigo-600/30 border border-indigo-500/30">
                                                <Link size={14} /> Add Evidence
                                            </button>
                                        )}
                                    </div>
                                    {(caseData.evidence || []).length === 0 ? (
                                        <div className="text-center py-8 border border-dashed border-slate-200 rounded-xl text-gray-600">No evidence linked yet.</div>
                                    ) : (
                                        <div className="space-y-3">
                                            {caseData.evidence.map(e => (
                                                <div key={e.id} className="bg-[var(--bg-card)] border border-slate-200 rounded-xl p-4 flex justify-between items-center">
                                                    <div>
                                                        <p className="text-sm font-semibold text-slate-800">{e.evidence_title || `Evidence #${e.evidence_id}`}</p>
                                                        <p className="text-xs text-gray-600">Type: {e.file_type || '—'} · Linked by {e.linked_by_name} · {new Date(e.linked_at).toLocaleDateString()}</p>
                                                    </div>
                                                    {e.file_url && <a href={e.file_url} target="_blank" rel="noreferrer" className="text-indigo-600 text-xs hover:underline">View</a>}
                                                </div>
                                            ))}
                                        </div>
                                    )}
                                </div>
                            )}

                            {tab === 'report' && (
                                <div className="space-y-4">
                                    <div className="flex gap-3">
                                        <button onClick={handleGenerateReport} disabled={generatingReport} className="flex items-center gap-2 bg-indigo-600 hover:bg-indigo-700 text-white px-4 py-2 rounded-lg text-sm">
                                            {generatingReport ? <RefreshCw size={15} className="animate-spin" /> : <BarChart size={15} />} Generate Report
                                        </button>
                                        {report && <button onClick={() => window.print()} className="flex items-center gap-2 bg-slate-50 hover:bg-slate-100 text-slate-800 px-4 py-2 rounded-lg text-sm"><Printer size={15} /> Print</button>}
                                    </div>
                                    {report && (
                                        <div className="bg-[var(--bg-card)] border border-slate-200 rounded-xl p-6 space-y-6">
                                            <div>
                                                <h2 className="text-lg font-bold text-indigo-600">{report.report_title}</h2>
                                                <p className="text-xs text-gray-600 mt-1">Generated: {new Date(report.generated_at).toLocaleString()} by {report.generated_by}</p>
                                            </div>
                                            <div>
                                                <h3 className="font-semibold text-sm mb-2 border-b border-slate-200 pb-1">Case Summary</h3>
                                                <div className="grid grid-cols-2 gap-2 text-xs text-gray-700">
                                                    {Object.entries(report.case_summary).map(([k, v]) => (
                                                        <div key={k}><span className="text-gray-600">{k.replace(/_/g, ' ')}: </span>{String(v)}</div>
                                                    ))}
                                                </div>
                                            </div>
                                            <div>
                                                <h3 className="font-semibold text-sm mb-2 border-b border-slate-200 pb-1">Investigation Summary</h3>
                                                <p className="text-sm text-gray-700 leading-relaxed">{report.investigation_summary}</p>
                                            </div>
                                            <div>
                                                <h3 className="font-semibold text-sm mb-2 border-b border-slate-200 pb-1">Milestones ({report.milestones.completed}/{report.milestones.total})</h3>
                                                <div className="space-y-1">
                                                    {report.milestones.list.map((m, i) => (
                                                        <div key={i} className="flex justify-between text-xs text-gray-700">
                                                            <span>{m.title}</span>
                                                            <span className={m.status === 'completed' ? 'text-green-600' : 'text-gray-600'}>{m.status}</span>
                                                        </div>
                                                    ))}
                                                </div>
                                            </div>
                                        </div>
                                    )}
                                </div>
                            )}

                            {tab === 'reports' && (
                                <div className="space-y-4">
                                    <h3 className="font-bold text-lg">Linked Threat Reports</h3>
                                    {threatReports.length === 0 ? (
                                        <div className="text-center p-8 border border-dashed border-slate-200 rounded-xl text-gray-600">
                                            No threat reports linked to this case.
                                        </div>
                                    ) : (
                                        <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                                            {threatReports.map(tr => (
                                                <div key={tr.id} className="bg-[var(--bg-card)] p-4 rounded-xl border border-slate-200">
                                                    <div className="flex justify-between items-start mb-2">
                                                        <h4 className="font-bold text-slate-800 text-sm">{tr.title}</h4>
                                                        <span className={`text-xs px-2 py-1 rounded font-bold ${tr.threat_level === 'Critical' ? 'bg-red-50/40 text-red-600 border border-red-200' : 'bg-slate-50 text-gray-700'}`}>{tr.threat_level || 'Pending'}</span>
                                                    </div>
                                                    <p className="text-xs text-gray-600 line-clamp-2 mb-3">{tr.content}</p>
                                                    <div className="flex justify-between text-xs text-gray-600 mt-auto pt-3 border-t border-slate-200/50">
                                                        <span>By {tr.submitted_by_name}</span>
                                                        <span>{new Date(tr.submitted_at).toLocaleDateString()}</span>
                                                    </div>
                                                </div>
                                            ))}
                                        </div>
                                    )}
                                </div>
                            )}
                        </div>
                        {/* Right pane: Timeline */}
                        <div
                            className="w-72 flex-none flex flex-col overflow-hidden"
                            style={{ borderLeft: '1px solid var(--border)', background: 'var(--bg-secondary)' }}
                        >
                            <div
                                className="px-4 py-3 flex justify-between items-center flex-shrink-0"
                                style={{ borderBottom: '1px solid var(--border)' }}
                            >
                                <h3 className="flex items-center gap-2" style={{ fontSize: 11, fontWeight: 700, color: 'var(--text-primary)', letterSpacing: '0.06em', textTransform: 'uppercase' }}>
                                    <Clock size={12} style={{ color: 'var(--accent)' }} /> Timeline
                                </h3>
                                <span style={{ fontSize: 10, color: 'var(--text-muted)' }}>auto-refresh</span>
                            </div>
                            <div className="flex-1 overflow-y-auto custom-scrollbar p-4 space-y-3">
                                {(caseData.timeline || []).slice().reverse().map((t, i) => (
                                    <div key={t.id || i} className="flex gap-3">
                                        <div style={{ fontSize: 14, flexShrink: 0 }}>{EVENT_ICONS[t.event_type] || EVENT_ICONS.default}</div>
                                        <div>
                                            <p style={{ fontSize: 11, color: 'var(--text-secondary)', lineHeight: 1.5 }}>{t.description}</p>
                                            <p style={{ fontSize: 10, color: 'var(--text-muted)', marginTop: 2 }}>{t.performer_name || 'System'} · {timeAgo(t.timestamp)}</p>
                                        </div>
                                    </div>
                                ))}
                                {(caseData.timeline || []).length === 0 && (
                                    <p style={{ fontSize: 11, color: 'var(--text-muted)', textAlign: 'center', paddingTop: 16 }}>No timeline events yet.</p>
                                )}
                            </div>
                        </div>
                    </div>
                </div>

                {showAssign && (
                    <AssignOfficerModal
                        caseId={id}
                        existingOfficerIds={(caseData.officers || []).map(o => o.officer_id)}
                        onClose={() => setShowAssign(false)}
                        onSuccess={() => { setShowAssign(false); fetchCase(); }}
                    />
                )}
                
                {showAddEvidence && (
                    <AddEvidenceModal
                        caseId={id}
                        onClose={() => setShowAddEvidence(false)}
                        onSuccess={() => { setShowAddEvidence(false); fetchCase(); }}
                    />
                )}
            </div>
        </div>
    );
}