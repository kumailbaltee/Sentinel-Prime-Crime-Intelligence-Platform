import React, { useState, useEffect } from 'react';
import { profilerService } from '../services/api';
import { MdAdd, MdSearch, MdWarning, MdPerson, MdTimeline, MdBubbleChart, MdDelete, MdRefresh } from 'react-icons/md';
import { PieChart, Pie, Cell, Tooltip, ResponsiveContainer, BarChart, Bar, XAxis, YAxis, CartesianGrid, Legend } from 'recharts';

const RISK_COLORS = { High: '#DC2626', Medium: '#F59E0B', Low: '#10B981' };
const PIE_COLORS = ['#3B82F6', '#10B981', '#F59E0B', '#DC2626', '#8B5CF6'];

const getRiskLabel = (score) => {
  if (score >= 70) return 'High';
  if (score >= 40) return 'Medium';
  return 'Low';
};

const getRiskColor = (score) => RISK_COLORS[getRiskLabel(score)];

// Risk Gauge Component
const RiskGauge = ({ score }) => {
  const angle = (score / 100) * 180 - 90;
  const color = getRiskColor(score);
  const svgSize = 200;
  const cx = svgSize / 2, cy = svgSize - 20, r = 80;
  const toRad = (a) => (a * Math.PI) / 180;
  const needleX = cx + r * 0.7 * Math.cos(toRad(angle - 90));
  const needleY = cy + r * 0.7 * Math.sin(toRad(angle - 90));
  return (
    <svg width={svgSize} height={svgSize / 2 + 30} style={{ display: 'block', margin: '0 auto' }}>
      {/* Background arc segments */}
      {[{ color: '#10B981', start: -90, end: -18 }, { color: '#F59E0B', start: -18, end: 54 }, { color: '#DC2626', start: 54, end: 90 }].map((seg, i) => {
        const x1 = cx + r * Math.cos(toRad(seg.start)); const y1 = cy + r * Math.sin(toRad(seg.start));
        const x2 = cx + r * Math.cos(toRad(seg.end)); const y2 = cy + r * Math.sin(toRad(seg.end));
        const largeArc = Math.abs(seg.end - seg.start) > 180 ? 1 : 0;
        return <path key={i} d={`M ${cx} ${cy} L ${x1} ${y1} A ${r} ${r} 0 ${largeArc} 1 ${x2} ${y2} Z`} fill={seg.color} opacity={0.25} />;
      })}
      <path d={`M ${cx} ${cy} L ${needleX} ${needleY}`} stroke={color} strokeWidth={3} strokeLinecap="round" />
      <circle cx={cx} cy={cy} r={6} fill={color} />
      <text x={cx} y={cy - 15} textAnchor="middle" fill="#fff" fontSize={22} fontWeight="bold">{score}</text>
      <text x={cx} y={cy - 0} textAnchor="middle" fill={color} fontSize={12}>{getRiskLabel(score)} RISK</text>
    </svg>
  );
};

const BehaviorProfiler = () => {
  const [activeTab, setActiveTab] = useState('list');
  const [offenders, setOffenders] = useState([]);
  const [analytics, setAnalytics] = useState(null);
  const [selectedOffender, setSelectedOffender] = useState(null);
  const [networkData, setNetworkData] = useState(null);
  const [loading, setLoading] = useState(false);
  const [detailLoading, setDetailLoading] = useState(false);
  const [total, setTotal] = useState(0);
  const [filters, setFilters] = useState({ search: '', riskLevel: '', status: '' });
  const [showAddForm, setShowAddForm] = useState(false);
  const [formData, setFormData] = useState({ fullName: '', dateOfBirth: '', gender: '', nationality: '', cnic: '', address: '', aliases: '', modus_operandi: '' });
  const [error, setError] = useState('');
  const [success, setSuccess] = useState('');

  useEffect(() => {
    fetchOffenders();
    fetchAnalytics();
  }, []);

  const fetchOffenders = async () => {
    setLoading(true);
    try {
      const res = await profilerService.getOffenders(filters);
      setOffenders(res.data.offenders || []);
      setTotal(res.data.total || 0);
    } catch (e) { setError('Failed to fetch offenders'); }
    finally { setLoading(false); }
  };

  const fetchAnalytics = async () => {
    try {
      const res = await profilerService.getAnalytics();
      setAnalytics(res.data.analytics);
    } catch (e) { console.error(e); }
  };

  const fetchDetail = async (id) => {
    setDetailLoading(true);
    try {
      const res = await profilerService.getDetail(id);
      setSelectedOffender(res.data);
      setActiveTab('detail');
      // Fetch network
      const netRes = await profilerService.getNetwork(id);
      setNetworkData(netRes.data.network);
    } catch (e) { setError('Failed to fetch offender details'); }
    finally { setDetailLoading(false); }
  };

  const handleScoreRisk = async (id) => {
    try {
      const res = await profilerService.scoreRisk(id);
      setSuccess(`Risk scored: ${res.data.aiResult.risk_score} (${res.data.aiResult.risk_category})`);
      fetchOffenders();
    } catch (e) { setError('Risk scoring failed'); }
  };

  const handleDelete = async (id) => {
    if (!window.confirm('Archive this offender record?')) return;
    try {
      await profilerService.softDelete(id);
      setSuccess('Offender archived'); fetchOffenders();
      if (selectedOffender && selectedOffender.offender?.id === id) { setSelectedOffender(null); setActiveTab('list'); }
    } catch (e) { setError('Failed to archive'); }
  };

  const handleCreate = async (e) => {
    e.preventDefault();
    if (!formData.fullName) { setError('Full name is required'); return; }
    try {
      await profilerService.createOffender(formData);
      setSuccess('Offender created!'); setShowAddForm(false);
      setFormData({ fullName: '', dateOfBirth: '', gender: '', nationality: '', cnic: '', address: '', aliases: '', modus_operandi: '' });
      fetchOffenders();
    } catch (err) { setError(err.response?.data?.message || 'Failed to create'); }
  };

  const TAB_A = { padding: '10px 18px', backgroundColor: '#DC2626', color: '#fff', border: 'none', borderRadius: '6px 6px 0 0', cursor: 'pointer', fontWeight: 'bold' };
  const TAB_I = { padding: '10px 18px', backgroundColor: '#1F2937', color: '#9CA3AF', border: 'none', borderRadius: '6px 6px 0 0', cursor: 'pointer' };

  // Network SVG
  const svgW = 500; const svgH = 300; const cx = svgW / 2; const cy = svgH / 2;
  const nodes = networkData?.nodes || [];
  const edges = networkData?.edges || [];
  const nodePositions = nodes.reduce((acc, node, i) => {
    if (node.isMain) { acc[node.id] = { x: cx, y: cy }; }
    else {
      const others = nodes.filter(n => !n.isMain);
      const idx = others.findIndex(n => n.id === node.id);
      const angle = (2 * Math.PI * idx) / others.length;
      acc[node.id] = { x: cx + 110 * Math.cos(angle), y: cy + 100 * Math.sin(angle) };
    }
    return acc;
  }, {});

  return (
    <div style={{ padding: 20, color: '#E0E0E0', fontFamily: '"Inter", sans-serif' }}>
      {/* Header */}
      <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: 20 }}>
        <div>
          <h1 style={{ fontSize: '1.8rem', fontWeight: 'bold', color: '#fff', margin: 0 }}>Criminal Behavior Profiler</h1>
          <p style={{ color: '#9CA3AF', margin: '5px 0 0 0' }}>AI-powered risk assessment and offender network analysis</p>
        </div>
        <div style={{ display: 'flex', gap: 10 }}>
          <button onClick={() => { fetchOffenders(); fetchAnalytics(); }} style={{ display: 'flex', alignItems: 'center', gap: 6, padding: '8px 16px', backgroundColor: '#1F2937', border: '1px solid #374151', borderRadius: 6, color: '#fff', cursor: 'pointer' }}>
            <MdRefresh size={18} /> Refresh
          </button>
          <button onClick={() => setShowAddForm(!showAddForm)} style={{ display: 'flex', alignItems: 'center', gap: 6, padding: '8px 16px', backgroundColor: '#DC2626', border: 'none', borderRadius: 6, color: '#fff', cursor: 'pointer', fontWeight: 'bold' }}>
            <MdAdd size={18} /> Add Offender
          </button>
        </div>
      </div>

      {/* Alerts */}
      {error && <div style={{ backgroundColor: '#7F1D1D', border: '1px solid #DC2626', borderRadius: 6, padding: '12px 16px', marginBottom: 16, color: '#FCA5A5' }}>{error}<button onClick={() => setError('')} style={{ float: 'right', background: 'none', border: 'none', color: '#FCA5A5', cursor: 'pointer' }}>×</button></div>}
      {success && <div style={{ backgroundColor: '#064E3B', border: '1px solid #10B981', borderRadius: 6, padding: '12px 16px', marginBottom: 16, color: '#6EE7B7' }}>{success}<button onClick={() => setSuccess('')} style={{ float: 'right', background: 'none', border: 'none', color: '#6EE7B7', cursor: 'pointer' }}>×</button></div>}

      {/* Add Form */}
      {showAddForm && (
        <div style={{ backgroundColor: '#111827', borderRadius: 8, padding: 24, marginBottom: 20, border: '1px solid #374151' }}>
          <h3 style={{ margin: '0 0 20px 0', color: '#fff' }}>Add New Offender</h3>
          <form onSubmit={handleCreate}>
            <div style={{ display: 'grid', gridTemplateColumns: 'repeat(3, 1fr)', gap: 16, marginBottom: 16 }}>
              {[
                { key: 'fullName', label: 'Full Name *', type: 'text', placeholder: 'Enter full name' },
                { key: 'dateOfBirth', label: 'Date of Birth', type: 'date', placeholder: '' },
                { key: 'gender', label: 'Gender', type: 'text', placeholder: 'Male/Female/Other' },
                { key: 'nationality', label: 'Nationality', type: 'text', placeholder: 'Pakistani' },
                { key: 'cnic', label: 'CNIC', type: 'text', placeholder: '35202-1234567-8' },
                { key: 'aliases', label: 'Known Aliases', type: 'text', placeholder: 'Comma-separated' },
              ].map(field => (
                <div key={field.key}>
                  <label style={{ display: 'block', marginBottom: 6, color: '#9CA3AF', fontSize: '0.875rem' }}>{field.label}</label>
                  <input type={field.type} value={formData[field.key]} onChange={e => setFormData({ ...formData, [field.key]: e.target.value })} placeholder={field.placeholder} style={{ width: '100%', padding: '10px 14px', backgroundColor: '#1F2937', border: '1px solid #374151', borderRadius: 6, color: '#fff', boxSizing: 'border-box' }} />
                </div>
              ))}
            </div>
            <div style={{ marginBottom: 16 }}>
              <label style={{ display: 'block', marginBottom: 6, color: '#9CA3AF', fontSize: '0.875rem' }}>Address</label>
              <input type="text" value={formData.address} onChange={e => setFormData({ ...formData, address: e.target.value })} placeholder="Full address" style={{ width: '100%', padding: '10px 14px', backgroundColor: '#1F2937', border: '1px solid #374151', borderRadius: 6, color: '#fff', boxSizing: 'border-box' }} />
            </div>
            <div style={{ marginBottom: 16 }}>
              <label style={{ display: 'block', marginBottom: 6, color: '#9CA3AF', fontSize: '0.875rem' }}>Modus Operandi</label>
              <textarea value={formData.modus_operandi} onChange={e => setFormData({ ...formData, modus_operandi: e.target.value })} placeholder="Describe the offender's typical methods..." rows={3} style={{ width: '100%', padding: '10px 14px', backgroundColor: '#1F2937', border: '1px solid #374151', borderRadius: 6, color: '#fff', resize: 'vertical', boxSizing: 'border-box' }} />
            </div>
            <div style={{ display: 'flex', gap: 10 }}>
              <button type="submit" style={{ padding: '10px 24px', backgroundColor: '#DC2626', color: '#fff', border: 'none', borderRadius: 6, cursor: 'pointer', fontWeight: 'bold' }}>Create Profile</button>
              <button type="button" onClick={() => setShowAddForm(false)} style={{ padding: '10px 24px', backgroundColor: '#374151', color: '#fff', border: 'none', borderRadius: 6, cursor: 'pointer' }}>Cancel</button>
            </div>
          </form>
        </div>
      )}

      {/* Tabs */}
      <div style={{ display: 'flex', gap: 2, borderBottom: '1px solid #374151', marginBottom: 0 }}>
        {[{ key: 'list', label: 'Offender List', icon: <MdPerson /> }, { key: 'detail', label: 'Profile Detail', icon: <MdTimeline /> }, { key: 'analytics', label: 'Analytics', icon: <MdBubbleChart /> }].map(t => (
          <button key={t.key} onClick={() => setActiveTab(t.key)} style={activeTab === t.key ? TAB_A : TAB_I}>{t.icon} {t.label}</button>
        ))}
      </div>

      <div style={{ backgroundColor: '#111827', borderRadius: '0 8px 8px 8px', padding: 24, border: '1px solid #1F2937' }}>
        {/* List Tab */}
        {activeTab === 'list' && (
          <div>
            {/* Filters */}
            <div style={{ display: 'flex', gap: 12, marginBottom: 20 }}>
              <div style={{ flex: 1, position: 'relative' }}>
                <MdSearch style={{ position: 'absolute', top: 10, left: 10, color: '#6B7280' }} size={20} />
                <input value={filters.search} onChange={e => setFilters({ ...filters, search: e.target.value })} onKeyUp={e => e.key === 'Enter' && fetchOffenders()} placeholder="Search name or CNIC..." style={{ width: '100%', paddingLeft: 36, padding: '10px 14px 10px 36px', backgroundColor: '#1F2937', border: '1px solid #374151', borderRadius: 6, color: '#fff', boxSizing: 'border-box' }} />
              </div>
              <select value={filters.riskLevel} onChange={e => setFilters({ ...filters, riskLevel: e.target.value })} style={{ padding: '10px 14px', backgroundColor: '#1F2937', border: '1px solid #374151', borderRadius: 6, color: '#fff' }}>
                <option value="">All Risk Levels</option>
                <option value="High">High Risk</option>
                <option value="Medium">Medium Risk</option>
                <option value="Low">Low Risk</option>
              </select>
              <select value={filters.status} onChange={e => setFilters({ ...filters, status: e.target.value })} style={{ padding: '10px 14px', backgroundColor: '#1F2937', border: '1px solid #374151', borderRadius: 6, color: '#fff' }}>
                <option value="">All Status</option>
                <option value="active">Active</option>
                <option value="incarcerated">Incarcerated</option>
                <option value="fugitive">Fugitive</option>
                <option value="deceased">Deceased</option>
              </select>
              <button onClick={fetchOffenders} style={{ padding: '10px 20px', backgroundColor: '#DC2626', border: 'none', borderRadius: 6, color: '#fff', cursor: 'pointer', fontWeight: 'bold' }}>Search</button>
            </div>

            <div style={{ marginBottom: 16, color: '#9CA3AF', fontSize: '0.875rem' }}>Showing {offenders.length} of {total} offenders</div>

            {loading ? (
              <div style={{ textAlign: 'center', padding: '40px', color: '#6B7280' }}>Loading offenders...</div>
            ) : offenders.length === 0 ? (
              <div style={{ textAlign: 'center', padding: '60px', color: '#6B7280' }}><MdPerson size={48} style={{ display: 'block', margin: '0 auto 12px' }} /><p>No offenders found.</p></div>
            ) : (
              <div style={{ overflowX: 'auto' }}>
                <table style={{ width: '100%', borderCollapse: 'collapse' }}>
                  <thead>
                    <tr style={{ borderBottom: '1px solid #374151' }}>
                      {['Name', 'CNIC', 'Risk Score', 'Status', 'Arrests', 'Actions'].map(h => (
                        <th key={h} style={{ padding: '12px 16px', textAlign: 'left', color: '#9CA3AF', fontWeight: 600, fontSize: '0.875rem' }}>{h}</th>
                      ))}
                    </tr>
                  </thead>
                  <tbody>
                    {offenders.map(o => (
                      <tr key={o.offender_id} style={{ borderBottom: '1px solid #1F2937', cursor: 'pointer' }} onMouseOver={e => e.currentTarget.style.backgroundColor = '#1F2937'} onMouseOut={e => e.currentTarget.style.backgroundColor = 'transparent'}>
                        <td style={{ padding: '12px 16px' }}>
                          <div style={{ fontWeight: 'bold', color: '#fff' }}>{o.full_name}</div>
                          <div style={{ color: '#9CA3AF', fontSize: '0.75rem' }}>{o.nationality}</div>
                        </td>
                        <td style={{ padding: '12px 16px', color: '#D1D5DB', fontFamily: 'monospace' }}>{o.cnic}</td>
                        <td style={{ padding: '12px 16px' }}>
                          <div style={{ display: 'flex', alignItems: 'center', gap: 8 }}>
                            <div style={{ width: 60, height: 6, backgroundColor: '#374151', borderRadius: 3, overflow: 'hidden' }}>
                              <div style={{ width: `${o.risk_score}%`, height: '100%', backgroundColor: getRiskColor(o.risk_score) }} />
                            </div>
                            <span style={{ color: getRiskColor(o.risk_score), fontWeight: 'bold', fontSize: '0.875rem' }}>{o.risk_score}</span>
                          </div>
                        </td>
                        <td style={{ padding: '12px 16px' }}>
                          <span style={{ padding: '3px 8px', borderRadius: 12, fontSize: '0.75rem', fontWeight: 'bold', backgroundColor: o.status === 'active' ? '#1E3A5F' : o.status === 'incarcerated' ? '#2D1B69' : '#3D1A1A', color: o.status === 'active' ? '#60A5FA' : o.status === 'incarcerated' ? '#A78BFA' : '#F87171' }}>
                            {o.status?.toUpperCase()}
                          </span>
                        </td>
                        <td style={{ padding: '12px 16px', color: '#D1D5DB' }}>{o.arrest_count || 0}</td>
                        <td style={{ padding: '12px 16px' }}>
                          <div style={{ display: 'flex', gap: 6 }}>
                            <button onClick={() => fetchDetail(o.offender_id)} style={{ padding: '5px 10px', backgroundColor: '#1F2937', border: '1px solid #374151', borderRadius: 4, color: '#fff', cursor: 'pointer', fontSize: '0.75rem' }}>View</button>
                            <button onClick={() => handleScoreRisk(o.offender_id)} style={{ padding: '5px 10px', backgroundColor: '#1F2937', border: '1px solid #374151', borderRadius: 4, color: '#F59E0B', cursor: 'pointer', fontSize: '0.75rem' }}>Score</button>
                            <button onClick={() => handleDelete(o.offender_id)} style={{ padding: '5px 10px', backgroundColor: '#1F2937', border: '1px solid #374151', borderRadius: 4, color: '#EF4444', cursor: 'pointer', fontSize: '0.75rem' }}><MdDelete size={14} /></button>
                          </div>
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            )}
          </div>
        )}

        {/* Detail Tab */}
        {activeTab === 'detail' && (
          detailLoading ? (
            <div style={{ textAlign: 'center', padding: '60px', color: '#6B7280' }}>Loading profile...</div>
          ) : selectedOffender ? (
            <div>
              <div style={{ display: 'grid', gridTemplateColumns: '280px 1fr', gap: 24 }}>
                {/* Left - Risk Gauge */}
                <div>
                  <div style={{ backgroundColor: '#1F2937', borderRadius: 8, padding: 20, textAlign: 'center', marginBottom: 16 }}>
                    <div style={{ width: 60, height: 60, backgroundColor: '#374151', borderRadius: '50%', display: 'flex', alignItems: 'center', justifyContent: 'center', margin: '0 auto 12px', fontSize: '1.5rem' }}>👤</div>
                    <div style={{ fontWeight: 'bold', fontSize: '1.1rem', color: '#fff' }}>{selectedOffender.offender?.name}</div>
                    <div style={{ color: '#9CA3AF', fontSize: '0.875rem', marginBottom: 16 }}>{selectedOffender.offender?.nationality}</div>
                    <RiskGauge score={selectedOffender.offender?.risk_score || 0} />
                    <div style={{ marginTop: 12, padding: '8px 0', borderTop: '1px solid #374151', display: 'grid', gridTemplateColumns: '1fr 1fr', gap: 8, textAlign: 'left' }}>
                      <div><div style={{ color: '#6B7280', fontSize: '0.75rem' }}>Status</div><div style={{ color: '#fff', fontSize: '0.875rem' }}>{selectedOffender.offender?.status}</div></div>
                      <div><div style={{ color: '#6B7280', fontSize: '0.75rem' }}>Gender</div><div style={{ color: '#fff', fontSize: '0.875rem' }}>{selectedOffender.offender?.gender || 'N/A'}</div></div>
                      <div><div style={{ color: '#6B7280', fontSize: '0.75rem' }}>CNIC</div><div style={{ color: '#fff', fontSize: '0.875rem', fontFamily: 'monospace' }}>{selectedOffender.offender?.cnic}</div></div>
                      <div><div style={{ color: '#6B7280', fontSize: '0.75rem' }}>Arrests</div><div style={{ color: '#fff', fontSize: '0.875rem' }}>{selectedOffender.crimes?.length || 0}</div></div>
                    </div>
                  </div>
                  {selectedOffender.offender?.modus_operandi && (
                    <div style={{ backgroundColor: '#1F2937', borderRadius: 8, padding: 16 }}>
                      <div style={{ color: '#9CA3AF', fontSize: '0.75rem', marginBottom: 8, textTransform: 'uppercase', letterSpacing: '0.1em' }}>Modus Operandi</div>
                      <div style={{ color: '#D1D5DB', fontSize: '0.875rem' }}>{selectedOffender.offender.modus_operandi}</div>
                    </div>
                  )}
                </div>

                {/* Right - Tabs */}
                <div>
                  {/* Crime History */}
                  <div style={{ backgroundColor: '#1F2937', borderRadius: 8, padding: 20, marginBottom: 16 }}>
                    <h3 style={{ margin: '0 0 16px 0', color: '#fff', display: 'flex', alignItems: 'center', gap: 8 }}><MdWarning color="#F59E0B" /> Crime History ({selectedOffender.crimes?.length || 0})</h3>
                    {selectedOffender.crimes?.length === 0 && <div style={{ color: '#6B7280' }}>No crime records linked.</div>}
                    {selectedOffender.crimes?.slice(0, 5).map((c, i) => (
                      <div key={i} style={{ padding: '10px 0', borderBottom: '1px solid #374151', display: 'flex', justifyContent: 'space-between' }}>
                        <div>
                          <div style={{ color: '#fff', fontWeight: 'bold' }}>{c.crime_type}</div>
                          <div style={{ color: '#9CA3AF', fontSize: '0.8rem' }}>{c.district} · {c.date ? new Date(c.date).toLocaleDateString() : 'N/A'}</div>
                        </div>
                        <span style={{ padding: '2px 8px', borderRadius: 12, fontSize: '0.75rem', backgroundColor: '#DC262620', color: '#DC2626', alignSelf: 'center' }}>{c.role}</span>
                      </div>
                    ))}
                  </div>

                  {/* Timeline */}
                  <div style={{ backgroundColor: '#1F2937', borderRadius: 8, padding: 20, marginBottom: 16 }}>
                    <h3 style={{ margin: '0 0 16px 0', color: '#fff', display: 'flex', alignItems: 'center', gap: 8 }}><MdTimeline color="#3B82F6" /> Activity Timeline</h3>
                    {(selectedOffender.timeline || []).length === 0 && <div style={{ color: '#6B7280' }}>No timeline events.</div>}
                    {(selectedOffender.timeline || []).slice(0, 6).map((t, i) => (
                      <div key={i} style={{ display: 'flex', gap: 12, marginBottom: 12 }}>
                        <div style={{ width: 8, height: 8, borderRadius: '50%', backgroundColor: '#3B82F6', marginTop: 6, flexShrink: 0 }} />
                        <div>
                          <div style={{ color: '#fff', fontSize: '0.875rem' }}>{t.event_description}</div>
                          <div style={{ color: '#6B7280', fontSize: '0.75rem' }}>{new Date(t.event_date).toLocaleString()}</div>
                        </div>
                      </div>
                    ))}
                  </div>

                  {/* Network Graph */}
                  {networkData && (
                    <div style={{ backgroundColor: '#1F2937', borderRadius: 8, padding: 20 }}>
                      <h3 style={{ margin: '0 0 16px 0', color: '#fff', display: 'flex', alignItems: 'center', gap: 8 }}><MdBubbleChart color="#8B5CF6" /> Criminal Network ({nodes.length} nodes)</h3>
                      {nodes.length <= 1 ? (
                        <div style={{ color: '#6B7280', textAlign: 'center', padding: '30px 0' }}>No known associates found.</div>
                      ) : (
                        <svg width="100%" viewBox={`0 0 ${svgW} ${svgH}`} style={{ backgroundColor: '#0B0D17', borderRadius: 6 }}>
                          {edges.map((e, i) => {
                            const s = nodePositions[e.source]; const t = nodePositions[e.target];
                            if (!s || !t) return null;
                            return <line key={i} x1={s.x} y1={s.y} x2={t.x} y2={t.y} stroke="#374151" strokeWidth={2} />;
                          })}
                          {nodes.map((n, i) => {
                            const pos = nodePositions[n.id];
                            if (!pos) return null;
                            return (
                              <g key={i}>
                                <circle cx={pos.x} cy={pos.y} r={n.isMain ? 28 : 20} fill={n.isMain ? '#DC2626' : '#1F2937'} stroke={n.isMain ? '#FF4444' : '#6B7280'} strokeWidth={2} />
                                <text x={pos.x} y={pos.y + 4} textAnchor="middle" fill="#fff" fontSize={n.isMain ? 10 : 9}>{n.label?.substring(0, 8)}</text>
                              </g>
                            );
                          })}
                        </svg>
                      )}
                    </div>
                  )}
                </div>
              </div>
            </div>
          ) : (
            <div style={{ textAlign: 'center', padding: '60px', color: '#6B7280' }}>
              <MdPerson size={48} style={{ display: 'block', margin: '0 auto 12px' }} />
              <p>Select an offender from the list to view their profile.</p>
              <button onClick={() => setActiveTab('list')} style={{ padding: '10px 20px', backgroundColor: '#DC2626', border: 'none', borderRadius: 6, color: '#fff', cursor: 'pointer' }}>Go to List</button>
            </div>
          )
        )}

        {/* Analytics Tab */}
        {activeTab === 'analytics' && analytics && (
          <div>
            <h3 style={{ color: '#fff', marginTop: 0 }}>Offender Analytics Dashboard</h3>
            <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr 1fr', gap: 20 }}>
              <div>
                <h4 style={{ color: '#9CA3AF', marginBottom: 12 }}>By Risk Level</h4>
                <ResponsiveContainer width="100%" height={200}>
                  <PieChart>
                    <Pie data={analytics.byRisk?.map(d => ({ name: d.risk_category, value: parseInt(d.count) }))} dataKey="value" nameKey="name" outerRadius={80} label={({ name, percent }) => `${name} ${(percent * 100).toFixed(0)}%`}>
                      {(analytics.byRisk || []).map((e, i) => <Cell key={i} fill={RISK_COLORS[e.risk_category] || PIE_COLORS[i % PIE_COLORS.length]} />)}
                    </Pie>
                    <Tooltip contentStyle={{ backgroundColor: '#1F2937' }} />
                  </PieChart>
                </ResponsiveContainer>
              </div>
              <div>
                <h4 style={{ color: '#9CA3AF', marginBottom: 12 }}>By Status</h4>
                <ResponsiveContainer width="100%" height={200}>
                  <BarChart data={analytics.byStatus?.map(d => ({ status: d.status, count: parseInt(d.count) }))}>
                    <CartesianGrid strokeDasharray="3 3" stroke="#374151" />
                    <XAxis dataKey="status" stroke="#6B7280" />
                    <YAxis stroke="#6B7280" />
                    <Tooltip contentStyle={{ backgroundColor: '#1F2937' }} />
                    <Bar dataKey="count" fill="#3B82F6" radius={[4, 4, 0, 0]} />
                  </BarChart>
                </ResponsiveContainer>
              </div>
              <div>
                <h4 style={{ color: '#9CA3AF', marginBottom: 12 }}>By Gender</h4>
                <ResponsiveContainer width="100%" height={200}>
                  <PieChart>
                    <Pie data={analytics.byGender?.map(d => ({ name: d.gender || 'Unknown', value: parseInt(d.count) }))} dataKey="value" nameKey="name" outerRadius={80} label>
                      {(analytics.byGender || []).map((e, i) => <Cell key={i} fill={PIE_COLORS[i % PIE_COLORS.length]} />)}
                    </Pie>
                    <Tooltip contentStyle={{ backgroundColor: '#1F2937' }} />
                    <Legend />
                  </PieChart>
                </ResponsiveContainer>
              </div>
            </div>
          </div>
        )}
        {activeTab === 'analytics' && !analytics && (
          <div style={{ textAlign: 'center', padding: '60px', color: '#6B7280' }}>Loading analytics...</div>
        )}
      </div>
    </div>
  );
};

export default BehaviorProfiler;
