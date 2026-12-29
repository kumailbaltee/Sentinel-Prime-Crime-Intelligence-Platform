import React, { useState, useEffect, useRef } from 'react';
import { threatService } from '../services/api';
import { MapContainer, TileLayer, Marker, Popup } from 'react-leaflet';
import 'leaflet/dist/leaflet.css';
import L from 'leaflet';
import { MdAdd, MdDeleteOutline, MdBubbleChart, MdMap, MdTrendingUp, MdRefresh } from 'react-icons/md';
import { BarChart, Bar, XAxis, YAxis, CartesianGrid, Tooltip, ResponsiveContainer, PieChart, Pie, Cell, Legend } from 'recharts';

// Fix leaflet default icon
delete L.Icon.Default.prototype._getIconUrl;
L.Icon.Default.mergeOptions({ iconUrl: 'https://unpkg.com/leaflet@1.7.1/dist/images/marker-icon.png', shadowUrl: 'https://unpkg.com/leaflet@1.7.1/dist/images/marker-shadow.png' });

const RISK_COLORS = { Critical: '#DC2626', High: '#F59E0B', Medium: '#3B82F6', Low: '#10B981' };
const PIE_COLORS = ['#DC2626', '#F59E0B', '#3B82F6', '#10B981', '#8B5CF6'];
const TAB_STYLE_ACTIVE = { padding: '10px 20px', backgroundColor: '#DC2626', color: '#fff', border: 'none', borderRadius: '6px 6px 0 0', cursor: 'pointer', fontWeight: 'bold' };
const TAB_STYLE_INACTIVE = { padding: '10px 20px', backgroundColor: '#1F2937', color: '#9CA3AF', border: 'none', borderRadius: '6px 6px 0 0', cursor: 'pointer' };

const IntelligenceAnalyzer = () => {
  const [activeTab, setActiveTab] = useState('submit');
  const [formData, setFormData] = useState({ title: '', content: '' });
  const [loading, setLoading] = useState(false);
  const [result, setResult] = useState(null);
  const [reports, setReports] = useState([]);
  const [trends, setTrends] = useState({ byLevel: [], byDate: [] });
  const [error, setError] = useState('');
  const [success, setSuccess] = useState('');
  const [correlationLinks, setCorrelationLinks] = useState([]);

  useEffect(() => {
    fetchReports();
    fetchTrends();
    fetchCorrelation();
  }, []);

  const fetchReports = async () => {
    try {
      const res = await threatService.getReports();
      setReports(res.data.reports || []);
    } catch (e) { console.error(e); }
  };

  const fetchTrends = async () => {
    try {
      const res = await threatService.getTrends();
      setTrends(res.data);
    } catch (e) { console.error(e); }
  };

  const fetchCorrelation = async () => {
    try {
      const res = await threatService.getCorrelation();
      setCorrelationLinks(res.data.links || []);
    } catch (e) { console.error(e); }
  };

  const handleSubmit = async (e) => {
    e.preventDefault();
    if (!formData.title || !formData.content) {
      setError('Title and content are required'); return;
    }
    setLoading(true); setError(''); setResult(null);
    try {
      const res = await threatService.submit(formData);
      setResult(res.data);
      setSuccess('Intelligence report submitted and analyzed!');
      setFormData({ title: '', content: '' });
      fetchReports();
    } catch (err) {
      setError(err.response?.data?.message || 'Failed to submit report');
    } finally { setLoading(false); }
  };

  const handleDelete = async (id) => {
    if (!window.confirm('Delete this report?')) return;
    try {
      await threatService.deleteReport(id);
      fetchReports();
    } catch (e) { setError('Failed to delete'); }
  };

  const getThreatLevelColor = (level) => RISK_COLORS[level] || '#6B7280';

  // Correlation node layout (simple radial)
  const uniqueReports = [...new Set([...correlationLinks.map(l => String(l.source)), ...correlationLinks.map(l => String(l.target))])];
  const nodeAngle = uniqueReports.length > 0 ? (2 * Math.PI) / uniqueReports.length : 0;
  const svgW = 600; const svgH = 400; const cx = svgW / 2; const cy = svgH / 2; const r = 150;
  const nodePositions = uniqueReports.reduce((acc, id, i) => {
    acc[id] = { x: cx + r * Math.cos(i * nodeAngle - Math.PI / 2), y: cy + r * Math.sin(i * nodeAngle - Math.PI / 2) };
    return acc;
  }, {});

  return (
    <div style={{ padding: '20px', color: '#E0E0E0', fontFamily: '"Inter", sans-serif' }}>
      {/* Header */}
      <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: '20px' }}>
        <div>
          <h1 style={{ fontSize: '1.8rem', fontWeight: 'bold', color: '#fff', margin: 0 }}>Threat Intelligence Analyzer</h1>
          <p style={{ color: '#9CA3AF', margin: '5px 0 0 0' }}>Submit, analyze and correlate threat intelligence reports</p>
        </div>
        <button onClick={() => { fetchReports(); fetchTrends(); fetchCorrelation(); }} style={{ display: 'flex', alignItems: 'center', gap: 6, padding: '8px 16px', backgroundColor: '#1F2937', border: '1px solid #374151', borderRadius: 6, color: '#fff', cursor: 'pointer' }}>
          <MdRefresh size={18} /> Refresh
        </button>
      </div>

      {/* Stats Cards */}
      <div style={{ display: 'grid', gridTemplateColumns: 'repeat(4, 1fr)', gap: 16, marginBottom: 24 }}>
        {['Critical', 'High', 'Medium', 'Low'].map(level => {
          const count = reports.filter(r => r.threat_level === level).length;
          return (
            <div key={level} style={{ backgroundColor: '#111827', border: `1px solid ${RISK_COLORS[level]}40`, borderRadius: 8, padding: '16px 20px' }}>
              <div style={{ fontSize: '0.8rem', color: '#9CA3AF', textTransform: 'uppercase', letterSpacing: '0.1em' }}>{level} Threats</div>
              <div style={{ fontSize: '2rem', fontWeight: 'bold', color: RISK_COLORS[level], marginTop: 4 }}>{count}</div>
            </div>
          );
        })}
      </div>

      {/* Tabs */}
      <div style={{ display: 'flex', gap: 2, marginBottom: 0, borderBottom: '1px solid #374151' }}>
        {[
          { key: 'submit', icon: <MdAdd />, label: 'Submit Report' },
          { key: 'reports', icon: <MdBubbleChart />, label: 'All Reports' },
          { key: 'correlation', icon: <MdBubbleChart />, label: 'Correlation Graph' },
          { key: 'trends', icon: <MdTrendingUp />, label: 'Analytics' },
        ].map(tab => (
          <button key={tab.key} onClick={() => setActiveTab(tab.key)} style={activeTab === tab.key ? TAB_STYLE_ACTIVE : TAB_STYLE_INACTIVE}>
            {tab.icon} {tab.label}
          </button>
        ))}
      </div>

      <div style={{ backgroundColor: '#111827', borderRadius: '0 8px 8px 8px', padding: 24, border: '1px solid #1F2937' }}>
        {/* Messages */}
        {error && <div style={{ backgroundColor: '#7F1D1D', border: '1px solid #DC2626', borderRadius: 6, padding: '12px 16px', marginBottom: 16, color: '#FCA5A5' }}>{error}</div>}
        {success && <div style={{ backgroundColor: '#064E3B', border: '1px solid #10B981', borderRadius: 6, padding: '12px 16px', marginBottom: 16, color: '#6EE7B7' }} onClick={() => setSuccess('')}>{success}</div>}

        {/* Submit Tab */}
        {activeTab === 'submit' && (
          <div>
            <form onSubmit={handleSubmit}>
              <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: 16, marginBottom: 16 }}>
                <div>
                  <label style={{ display: 'block', marginBottom: 6, color: '#9CA3AF', fontSize: '0.875rem' }}>Report Title *</label>
                  <input type="text" value={formData.title} onChange={e => setFormData({ ...formData, title: e.target.value })} placeholder="Enter a descriptive title..." style={{ width: '100%', padding: '10px 14px', backgroundColor: '#1F2937', border: '1px solid #374151', borderRadius: 6, color: '#fff', boxSizing: 'border-box' }} />
                </div>
              </div>
              <div style={{ marginBottom: 16 }}>
                <label style={{ display: 'block', marginBottom: 6, color: '#9CA3AF', fontSize: '0.875rem' }}>Intelligence Content * <span style={{ color: '#6B7280', fontSize: '0.75rem' }}>({formData.content.length}/10000)</span></label>
                <textarea value={formData.content} onChange={e => setFormData({ ...formData, content: e.target.value })} placeholder="Describe the threat in detail. Include locations, organizations, and key individuals mentioned..." maxLength={10000} rows={10} style={{ width: '100%', padding: '10px 14px', backgroundColor: '#1F2937', border: '1px solid #374151', borderRadius: 6, color: '#fff', resize: 'vertical', boxSizing: 'border-box' }} />
              </div>
              <button type="submit" disabled={loading} style={{ padding: '12px 32px', backgroundColor: loading ? '#374151' : '#DC2626', color: '#fff', border: 'none', borderRadius: 6, fontWeight: 'bold', cursor: loading ? 'not-allowed' : 'pointer', fontSize: '1rem' }}>
                {loading ? 'Analyzing...' : 'Submit & Analyze'}
              </button>
            </form>

            {result && result.analysis && (
              <div style={{ marginTop: 32, backgroundColor: '#1F2937', borderRadius: 8, padding: 24 }}>
                <h3 style={{ color: '#F59E0B', marginTop: 0 }}>Analysis Result</h3>
                <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: 16 }}>
                  <div>
                    <div style={{ marginBottom: 8 }}><span style={{ color: '#9CA3AF' }}>Threat Level: </span><span style={{ color: RISK_COLORS[result.analysis.threatLevel], fontWeight: 'bold', fontSize: '1.1rem' }}>{result.analysis.threatLevel}</span></div>
                    <div style={{ marginBottom: 8 }}><span style={{ color: '#9CA3AF' }}>Confidence: </span><span style={{ color: '#fff' }}>{(result.analysis.confidence * 100).toFixed(1)}%</span></div>
                  </div>
                  <div>
                    <div style={{ color: '#9CA3AF', marginBottom: 6 }}>Extracted Entities:</div>
                    {(result.analysis.entities || []).map((e, i) => (
                      <span key={i} style={{ display: 'inline-block', backgroundColor: '#374151', borderRadius: 4, padding: '2px 8px', marginRight: 6, marginBottom: 6, fontSize: '0.8rem' }}>
                        <span style={{ color: '#F59E0B' }}>{e.type}:</span> {e.name}
                      </span>
                    ))}
                  </div>
                </div>
                {result.analysis.summary && <div style={{ marginTop: 12, padding: '12px 16px', backgroundColor: '#111827', borderRadius: 6, color: '#D1D5DB', borderLeft: '3px solid #3B82F6' }}><strong>Summary:</strong> {result.analysis.summary}</div>}
              </div>
            )}
          </div>
        )}

        {/* Reports Tab */}
        {activeTab === 'reports' && (
          <div>
            <h3 style={{ color: '#fff', marginTop: 0 }}>Intelligence Reports ({reports.length})</h3>
            <div style={{ display: 'flex', flexDirection: 'column', gap: 12 }}>
              {reports.length === 0 && <div style={{ color: '#9CA3AF', textAlign: 'center', padding: '40px 0' }}>No reports found.</div>}
              {reports.map(r => (
                <div key={r.id} style={{ backgroundColor: '#1F2937', borderRadius: 8, padding: 16, borderLeft: `4px solid ${getThreatLevelColor(r.threat_level)}` }}>
                  <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'flex-start' }}>
                    <div style={{ flex: 1 }}>
                      <div style={{ fontWeight: 'bold', fontSize: '1rem', color: '#fff', marginBottom: 4 }}>{r.title}</div>
                      <div style={{ color: '#9CA3AF', fontSize: '0.8rem', marginBottom: 8 }}>
                        By {r.submitted_by_name || 'Unknown'} · {new Date(r.submitted_at).toLocaleDateString()} · Status: {r.analysis_status}
                      </div>
                      <div style={{ color: '#D1D5DB', fontSize: '0.875rem' }}>{r.content?.substring(0, 200)}...</div>
                      <div style={{ marginTop: 8 }}>
                        {(r.entities || []).filter(e => e.name).map((e, i) => (
                          <span key={i} style={{ display: 'inline-block', backgroundColor: '#374151', borderRadius: 4, padding: '2px 8px', marginRight: 6, marginBottom: 4, fontSize: '0.75rem' }}>
                            {e.type}: {e.name}
                          </span>
                        ))}
                      </div>
                    </div>
                    <div style={{ display: 'flex', flexDirection: 'column', alignItems: 'flex-end', gap: 8, marginLeft: 16 }}>
                      <span style={{ backgroundColor: getThreatLevelColor(r.threat_level) + '20', color: getThreatLevelColor(r.threat_level), padding: '4px 10px', borderRadius: 12, fontSize: '0.8rem', fontWeight: 'bold' }}>{r.threat_level}</span>
                      <button onClick={() => handleDelete(r.id)} style={{ background: 'none', border: '1px solid #4B5563', borderRadius: 4, color: '#EF4444', cursor: 'pointer', padding: '4px 8px', display: 'flex', alignItems: 'center', gap: 4 }}>
                        <MdDeleteOutline size={16} /> Delete
                      </button>
                    </div>
                  </div>
                </div>
              ))}
            </div>
          </div>
        )}

        {/* Correlation Graph Tab */}
        {activeTab === 'correlation' && (
          <div>
            <h3 style={{ color: '#fff', marginTop: 0 }}>Entity Correlation Graph</h3>
            <p style={{ color: '#9CA3AF', fontSize: '0.875rem' }}>Reports sharing common entities are connected. Each node represents a report ID.</p>
            {correlationLinks.length === 0 ? (
              <div style={{ textAlign: 'center', padding: '60px 0', color: '#6B7280' }}>
                <MdBubbleChart size={48} style={{ display: 'block', margin: '0 auto 12px' }} />
                <p>No correlations found yet. Submit multiple reports with shared entities to see correlations.</p>
              </div>
            ) : (
              <svg width={svgW} height={svgH} style={{ backgroundColor: '#0B0D17', borderRadius: 8, display: 'block', margin: '0 auto' }}>
                {correlationLinks.map((link, i) => {
                  const s = nodePositions[String(link.source)];
                  const t = nodePositions[String(link.target)];
                  if (!s || !t) return null;
                  return (
                    <g key={i}>
                      <line x1={s.x} y1={s.y} x2={t.x} y2={t.y} stroke="#374151" strokeWidth={2} />
                      <text x={(s.x + t.x) / 2} y={(s.y + t.y) / 2} fill="#6B7280" fontSize={10} textAnchor="middle">{link.common_entity}</text>
                    </g>
                  );
                })}
                {uniqueReports.map((id, i) => {
                  const pos = nodePositions[id];
                  return (
                    <g key={id}>
                      <circle cx={pos.x} cy={pos.y} r={22} fill="#1F2937" stroke="#DC2626" strokeWidth={2} />
                      <text x={pos.x} y={pos.y + 4} fill="#fff" fontSize={11} textAnchor="middle" fontWeight="bold">R{id}</text>
                    </g>
                  );
                })}
              </svg>
            )}
          </div>
        )}

        {/* Trends Tab */}
        {activeTab === 'trends' && (
          <div>
            <h3 style={{ color: '#fff', marginTop: 0 }}>Threat Analytics</h3>
            <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: 24 }}>
              <div>
                <h4 style={{ color: '#9CA3AF', marginBottom: 16 }}>Threats by Level</h4>
                <ResponsiveContainer width="100%" height={250}>
                  <PieChart>
                    <Pie data={trends.byLevel?.map(d => ({ name: d.threatLevel, value: parseInt(d.count) }))} dataKey="value" nameKey="name" cx="50%" cy="50%" outerRadius={90} label={({ name, percent }) => `${name} ${(percent * 100).toFixed(0)}%`}>
                      {(trends.byLevel || []).map((entry, index) => (
                        <Cell key={index} fill={RISK_COLORS[entry.threatLevel] || PIE_COLORS[index % PIE_COLORS.length]} />
                      ))}
                    </Pie>
                    <Legend />
                    <Tooltip contentStyle={{ backgroundColor: '#1F2937', border: '1px solid #374151' }} />
                  </PieChart>
                </ResponsiveContainer>
              </div>
              <div>
                <h4 style={{ color: '#9CA3AF', marginBottom: 16 }}>Reports Over Time (Last 30 Days)</h4>
                <ResponsiveContainer width="100%" height={250}>
                  <BarChart data={(trends.byDate || []).slice(0, 15).reverse().map(d => ({ date: d.date?.substring(0, 10), count: parseInt(d.count) }))}>
                    <CartesianGrid strokeDasharray="3 3" stroke="#374151" />
                    <XAxis dataKey="date" stroke="#6B7280" tick={{ fontSize: 10 }} />
                    <YAxis stroke="#6B7280" />
                    <Tooltip contentStyle={{ backgroundColor: '#1F2937', border: '1px solid #374151' }} />
                    <Bar dataKey="count" fill="#DC2626" radius={[4, 4, 0, 0]} />
                  </BarChart>
                </ResponsiveContainer>
              </div>
            </div>
          </div>
        )}
      </div>
    </div>
  );
};

export default IntelligenceAnalyzer;
