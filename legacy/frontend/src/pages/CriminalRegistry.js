import React, { useState, useEffect, useRef } from 'react';
import { registryService } from '../services/api';
import { useAuth } from '../context/AuthContext';
import { MdAdd, MdSearch, MdFileDownload, MdFileUpload, MdDelete, MdEdit, MdRefresh, MdMap, MdList, MdPerson } from 'react-icons/md';
import { MapContainer, TileLayer, CircleMarker, Popup } from 'react-leaflet';
import 'leaflet/dist/leaflet.css';

const CRIME_TYPES = ['Robbery', 'Theft', 'Assault', 'Fraud', 'Murder', 'Kidnapping', 'Cybercrime', 'Drug Trafficking', 'Vehicle Theft', 'Burglary'];
const STATUS_OPTIONS = ['open', 'under_investigation', 'solved', 'closed'];
const RISK_COLOR = { Critical: '#DC2626', High: '#F59E0B', Medium: '#3B82F6', Low: '#10B981' };

const CriminalRegistry = () => {
  const { hasRole } = useAuth();
  const [crimes, setCrimes] = useState([]);
  const [stats, setStats] = useState(null);
  const [loading, setLoading] = useState(true);
  const [total, setTotal] = useState(0);
  const [page, setPage] = useState(1);
  const [viewMode, setViewMode] = useState('list'); // 'list' | 'map'
  const [filters, setFilters] = useState({ search: '', crime_type: '', status: '' });
  const [showAddForm, setShowAddForm] = useState(false);
  const [selectedCrime, setSelectedCrime] = useState(null);
  const [crimeDetail, setCrimeDetail] = useState(null);
  const [detailLoading, setDetailLoading] = useState(false);
  const [isEditing, setIsEditing] = useState(false);
  const [error, setError] = useState('');
  const [success, setSuccess] = useState('');
  const importRef = useRef();
  const [formData, setFormData] = useState({
    crimeType: '', district: '', date: '', latitude: '', longitude: '', description: ''
  });

  useEffect(() => { fetchCrimes(); fetchStats(); }, [page]);

  const fetchCrimes = async () => {
    setLoading(true);
    try {
      const res = await registryService.getCrimes({ ...filters, page, limit: 15 });
      setCrimes(res.data.crimes || []);
      setTotal(res.data.total || 0);
    } catch (e) { setError('Failed to fetch crime records'); }
    finally { setLoading(false); }
  };

  const fetchStats = async () => {
    try {
      const res = await registryService.getStats();
      setStats(res.data.stats);
    } catch (e) { console.error(e); }
  };

  const handleCreate = async (e) => {
    e.preventDefault();
    if (!formData.crimeType || !formData.district || !formData.date) {
      setError('Crime Type, District and Date are required'); return;
    }
    try {
      await registryService.createCrime(formData);
      setSuccess('Crime record created!'); setShowAddForm(false);
      setFormData({ crimeType: '', district: '', date: '', latitude: '', longitude: '', description: '' });
      fetchCrimes(); fetchStats();
    } catch (err) { setError(err.response?.data?.message || 'Failed to create record'); }
  };

  const handleUpdate = async (e) => {
    e.preventDefault();
    try {
      await registryService.updateCrime(selectedCrime.crime_id, { status: selectedCrime.status, description: selectedCrime.description });
      setSuccess('Crime record updated!'); setIsEditing(false);
      fetchCrimes();
      handleView(selectedCrime);
    } catch (err) { setError(err.response?.data?.message || 'Failed to update record'); }
  };

  const handleDelete = async (id) => {
    if (!window.confirm('Archive this crime record?')) return;
    try {
      await registryService.deleteCrime(id);
      setSuccess('Record archived'); fetchCrimes(); fetchStats();
      if (selectedCrime?.crime_id === id) { setSelectedCrime(null); setCrimeDetail(null); setIsEditing(false); }
    } catch (e) { setError('Failed to archive'); }
  };

  const handleView = async (crime) => {
    if (selectedCrime?.crime_id === crime.crime_id) {
      setSelectedCrime(null); setCrimeDetail(null); setIsEditing(false);
    } else {
      setSelectedCrime(crime);
      setDetailLoading(true); setIsEditing(false);
      try {
        const res = await registryService.getCrimeDetail(crime.crime_id);
        setCrimeDetail(res.data);
      } catch (e) { setError('Failed to fetch details'); }
      finally { setDetailLoading(false); }
    }
  };

  const handleExportCSV = async () => {
    try {
      const res = await registryService.exportCSV();
      const url = window.URL.createObjectURL(new Blob([res.data]));
      const a = document.createElement('a'); a.href = url; a.download = 'criminal_registry.csv'; a.click();
      window.URL.revokeObjectURL(url);
    } catch (e) { setError('Export failed'); }
  };

  const handleImportCSV = async (e) => {
    const file = e.target.files?.[0];
    if (!file) return;
    const text = await file.text();
    try {
      const res = await registryService.importCSV(text);
      setSuccess(res.data.message); fetchCrimes();
    } catch (err) { setError(err.response?.data?.message || 'Import failed'); }
  };

  const getStatusColor = (status) => {
    const map = { open: '#F59E0B', under_investigation: '#3B82F6', solved: '#10B981', closed: '#6B7280' };
    return map[status] || '#6B7280';
  };

  const mapCenter = crimes.find(c => c.latitude && c.longitude) ? [crimes.find(c => c.latitude && c.longitude).latitude, crimes.find(c => c.latitude && c.longitude).longitude] : [30.3753, 69.3451];

  return (
    <div style={{ padding: 20, color: '#E0E0E0', fontFamily: '"Inter", sans-serif' }}>
      {/* Header */}
      <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: 20 }}>
        <div>
          <h1 style={{ fontSize: '1.8rem', fontWeight: 'bold', color: '#fff', margin: 0 }}>Criminal Intelligence Registry</h1>
          <p style={{ color: '#9CA3AF', margin: '5px 0 0 0' }}>Manage crime records, evidence, and offender links</p>
        </div>
        <div style={{ display: 'flex', gap: 10 }}>
          <button onClick={() => { fetchCrimes(); fetchStats(); }} style={{ display: 'flex', alignItems: 'center', gap: 6, padding: '8px 14px', backgroundColor: '#1F2937', border: '1px solid #374151', borderRadius: 6, color: '#fff', cursor: 'pointer' }}>
            <MdRefresh size={18} />
          </button>
          <button onClick={handleExportCSV} style={{ display: 'flex', alignItems: 'center', gap: 6, padding: '8px 14px', backgroundColor: '#1F2937', border: '1px solid #374151', borderRadius: 6, color: '#10B981', cursor: 'pointer' }}>
            <MdFileDownload size={18} /> Export CSV
          </button>
          <input ref={importRef} type="file" accept=".csv" style={{ display: 'none' }} onChange={handleImportCSV} />
          <button onClick={() => importRef.current?.click()} style={{ display: 'flex', alignItems: 'center', gap: 6, padding: '8px 14px', backgroundColor: '#1F2937', border: '1px solid #374151', borderRadius: 6, color: '#F59E0B', cursor: 'pointer' }}>
            <MdFileUpload size={18} /> Import CSV
          </button>
          {hasRole('admin', 'analyst', 'officer') && (
            <button onClick={() => setShowAddForm(!showAddForm)} style={{ display: 'flex', alignItems: 'center', gap: 6, padding: '8px 16px', backgroundColor: '#DC2626', border: 'none', borderRadius: 6, color: '#fff', cursor: 'pointer', fontWeight: 'bold' }}>
              <MdAdd size={18} /> Add Crime
            </button>
          )}
        </div>
      </div>

      {/* Alerts */}
      {error && <div style={{ backgroundColor: '#7F1D1D', borderRadius: 6, padding: '12px 16px', marginBottom: 16, color: '#FCA5A5', display: 'flex', justifyContent: 'space-between' }}>{error}<button onClick={() => setError('')} style={{ background: 'none', border: 'none', color: '#FCA5A5', cursor: 'pointer', fontSize: '1.2rem' }}>×</button></div>}
      {success && <div style={{ backgroundColor: '#064E3B', borderRadius: 6, padding: '12px 16px', marginBottom: 16, color: '#6EE7B7', display: 'flex', justifyContent: 'space-between' }}>{success}<button onClick={() => setSuccess('')} style={{ background: 'none', border: 'none', color: '#6EE7B7', cursor: 'pointer', fontSize: '1.2rem' }}>×</button></div>}

      {/* Stats Cards */}
      {stats && (
        <div style={{ display: 'grid', gridTemplateColumns: 'repeat(5, 1fr)', gap: 12, marginBottom: 20 }}>
          {[
            { label: 'Total Offenders', value: stats.totalOffenders, color: '#3B82F6' },
            { label: 'Active', value: stats.activeOffenders, color: '#10B981' },
            { label: 'Watchlist', value: stats.watchlistCount, color: '#DC2626' },
            { label: 'Total Crimes', value: stats.totalCrimes, color: '#F59E0B' },
            { label: 'Recent (30d)', value: stats.recentCrimes, color: '#8B5CF6' }
          ].map(s => (
            <div key={s.label} style={{ backgroundColor: '#111827', border: `1px solid ${s.color}30`, borderRadius: 8, padding: '14px 18px' }}>
              <div style={{ color: '#6B7280', fontSize: '0.75rem', textTransform: 'uppercase', letterSpacing: '0.1em' }}>{s.label}</div>
              <div style={{ color: s.color, fontSize: '1.8rem', fontWeight: 'bold', marginTop: 4 }}>{s.value}</div>
            </div>
          ))}
        </div>
      )}

      {/* Add Form */}
      {showAddForm && (
        <div style={{ backgroundColor: '#111827', borderRadius: 8, padding: 24, marginBottom: 20, border: '1px solid #374151' }}>
          <h3 style={{ margin: '0 0 20px 0', color: '#fff' }}>Add Crime Record</h3>
          <form onSubmit={handleCreate}>
            <div style={{ display: 'grid', gridTemplateColumns: 'repeat(3, 1fr)', gap: 16, marginBottom: 16 }}>
              <div>
                <label style={{ display: 'block', marginBottom: 6, color: '#9CA3AF', fontSize: '0.875rem' }}>Crime Type *</label>
                <select value={formData.crimeType} onChange={e => setFormData({ ...formData, crimeType: e.target.value })} style={{ width: '100%', padding: '10px 14px', backgroundColor: '#1F2937', border: '1px solid #374151', borderRadius: 6, color: '#fff', boxSizing: 'border-box' }}>
                  <option value="">Select Type</option>
                  {CRIME_TYPES.map(t => <option key={t} value={t}>{t}</option>)}
                </select>
              </div>
              <div>
                <label style={{ display: 'block', marginBottom: 6, color: '#9CA3AF', fontSize: '0.875rem' }}>District / Location *</label>
                <input type="text" value={formData.district} onChange={e => setFormData({ ...formData, district: e.target.value })} placeholder="Lahore, Karachi..." style={{ width: '100%', padding: '10px 14px', backgroundColor: '#1F2937', border: '1px solid #374151', borderRadius: 6, color: '#fff', boxSizing: 'border-box' }} />
              </div>
              <div>
                <label style={{ display: 'block', marginBottom: 6, color: '#9CA3AF', fontSize: '0.875rem' }}>Date *</label>
                <input type="date" value={formData.date} onChange={e => setFormData({ ...formData, date: e.target.value })} style={{ width: '100%', padding: '10px 14px', backgroundColor: '#1F2937', border: '1px solid #374151', borderRadius: 6, color: '#fff', boxSizing: 'border-box' }} />
              </div>
              <div>
                <label style={{ display: 'block', marginBottom: 6, color: '#9CA3AF', fontSize: '0.875rem' }}>Latitude</label>
                <input type="number" step="any" value={formData.latitude} onChange={e => setFormData({ ...formData, latitude: e.target.value })} placeholder="31.5204" style={{ width: '100%', padding: '10px 14px', backgroundColor: '#1F2937', border: '1px solid #374151', borderRadius: 6, color: '#fff', boxSizing: 'border-box' }} />
              </div>
              <div>
                <label style={{ display: 'block', marginBottom: 6, color: '#9CA3AF', fontSize: '0.875rem' }}>Longitude</label>
                <input type="number" step="any" value={formData.longitude} onChange={e => setFormData({ ...formData, longitude: e.target.value })} placeholder="74.3587" style={{ width: '100%', padding: '10px 14px', backgroundColor: '#1F2937', border: '1px solid #374151', borderRadius: 6, color: '#fff', boxSizing: 'border-box' }} />
              </div>
            </div>
            <div style={{ marginBottom: 16 }}>
              <label style={{ display: 'block', marginBottom: 6, color: '#9CA3AF', fontSize: '0.875rem' }}>Description</label>
              <textarea value={formData.description} onChange={e => setFormData({ ...formData, description: e.target.value })} rows={3} placeholder="Describe the crime in detail..." style={{ width: '100%', padding: '10px 14px', backgroundColor: '#1F2937', border: '1px solid #374151', borderRadius: 6, color: '#fff', resize: 'vertical', boxSizing: 'border-box' }} />
            </div>
            <div style={{ display: 'flex', gap: 10 }}>
              <button type="submit" style={{ padding: '10px 24px', backgroundColor: '#DC2626', color: '#fff', border: 'none', borderRadius: 6, cursor: 'pointer', fontWeight: 'bold' }}>Save Record</button>
              <button type="button" onClick={() => setShowAddForm(false)} style={{ padding: '10px 24px', backgroundColor: '#374151', color: '#fff', border: 'none', borderRadius: 6, cursor: 'pointer' }}>Cancel</button>
            </div>
          </form>
        </div>
      )}

      {/* Filters + View Toggle */}
      <div style={{ display: 'flex', gap: 12, marginBottom: 16, alignItems: 'center' }}>
        <div style={{ flex: 1, position: 'relative' }}>
          <MdSearch style={{ position: 'absolute', top: '50%', left: 10, transform: 'translateY(-50%)', color: '#6B7280' }} size={20} />
          <input value={filters.search} onChange={e => setFilters({ ...filters, search: e.target.value })} onKeyUp={e => e.key === 'Enter' && fetchCrimes()} placeholder="Search district, description, type..." style={{ width: '100%', paddingLeft: 36, padding: '10px 14px 10px 36px', backgroundColor: '#1F2937', border: '1px solid #374151', borderRadius: 6, color: '#fff', boxSizing: 'border-box' }} />
        </div>
        <select value={filters.crime_type} onChange={e => setFilters({ ...filters, crime_type: e.target.value })} style={{ padding: '10px 14px', backgroundColor: '#1F2937', border: '1px solid #374151', borderRadius: 6, color: '#fff' }}>
          <option value="">All Types</option>
          {CRIME_TYPES.map(t => <option key={t} value={t}>{t}</option>)}
        </select>
        <select value={filters.status} onChange={e => setFilters({ ...filters, status: e.target.value })} style={{ padding: '10px 14px', backgroundColor: '#1F2937', border: '1px solid #374151', borderRadius: 6, color: '#fff' }}>
          <option value="">All Status</option>
          {STATUS_OPTIONS.map(s => <option key={s} value={s}>{s.replace('_', ' ').toUpperCase()}</option>)}
        </select>
        <button onClick={fetchCrimes} style={{ padding: '10px 20px', backgroundColor: '#DC2626', border: 'none', borderRadius: 6, color: '#fff', cursor: 'pointer', fontWeight: 'bold' }}>Filter</button>
        <div style={{ display: 'flex', gap: 2, backgroundColor: '#1F2937', borderRadius: 6, padding: 2 }}>
          <button onClick={() => setViewMode('list')} style={{ padding: '7px 12px', backgroundColor: viewMode === 'list' ? '#374151' : 'transparent', border: 'none', borderRadius: 4, color: viewMode === 'list' ? '#fff' : '#6B7280', cursor: 'pointer' }}><MdList size={20} /></button>
          <button onClick={() => setViewMode('map')} style={{ padding: '7px 12px', backgroundColor: viewMode === 'map' ? '#374151' : 'transparent', border: 'none', borderRadius: 4, color: viewMode === 'map' ? '#fff' : '#6B7280', cursor: 'pointer' }}><MdMap size={20} /></button>
        </div>
      </div>

      <div style={{ marginBottom: 12, color: '#9CA3AF', fontSize: '0.875rem' }}>Showing {crimes.length} of {total} records</div>

      {/* List View */}
      {viewMode === 'list' && (
        <div style={{ backgroundColor: '#111827', borderRadius: 8, overflow: 'hidden', border: '1px solid #1F2937' }}>
          {loading ? (
            <div style={{ textAlign: 'center', padding: '40px', color: '#6B7280' }}>Loading records...</div>
          ) : crimes.length === 0 ? (
            <div style={{ textAlign: 'center', padding: '60px', color: '#6B7280' }}>No crime records found.</div>
          ) : (
            <table style={{ width: '100%', borderCollapse: 'collapse' }}>
              <thead>
                <tr style={{ backgroundColor: '#1F2937' }}>
                  {['ID', 'Type', 'District', 'Date', 'Status', 'Offenders', 'Actions'].map(h => (
                    <th key={h} style={{ padding: '12px 16px', textAlign: 'left', color: '#9CA3AF', fontWeight: 600, fontSize: '0.875rem' }}>{h}</th>
                  ))}
                </tr>
              </thead>
              <tbody>
                {crimes.map(c => (
                  <tr key={c.crime_id} style={{ borderTop: '1px solid #1F2937' }}>
                    <td style={{ padding: '12px 16px', color: '#6B7280', fontFamily: 'monospace', fontSize: '0.8rem' }}>#{c.crime_id}</td>
                    <td style={{ padding: '12px 16px' }}>
                      <span style={{ backgroundColor: '#1F2937', padding: '3px 8px', borderRadius: 4, color: '#D1D5DB', fontSize: '0.8rem' }}>{c.crime_type}</span>
                    </td>
                    <td style={{ padding: '12px 16px', color: '#D1D5DB' }}>
                      <div>{c.district}</div>
                      {c.latitude && <div style={{ color: '#6B7280', fontSize: '0.75rem' }}>{parseFloat(c.latitude).toFixed(4)}, {parseFloat(c.longitude).toFixed(4)}</div>}
                    </td>
                    <td style={{ padding: '12px 16px', color: '#D1D5DB' }}>{c.date ? new Date(c.date).toLocaleDateString() : 'N/A'}</td>
                    <td style={{ padding: '12px 16px' }}>
                      <span style={{ padding: '3px 8px', borderRadius: 12, fontSize: '0.75rem', fontWeight: 'bold', backgroundColor: getStatusColor(c.status) + '20', color: getStatusColor(c.status) }}>
                        {c.status?.replace('_', ' ').toUpperCase()}
                      </span>
                    </td>
                    <td style={{ padding: '12px 16px', color: '#D1D5DB' }}>{c.offender_count || 0}</td>
                    <td style={{ padding: '12px 16px' }}>
                      <div style={{ display: 'flex', gap: 6 }}>
                        <button onClick={() => handleView(c)} style={{ padding: '5px 10px', backgroundColor: '#1F2937', border: '1px solid #374151', borderRadius: 4, color: '#fff', cursor: 'pointer', fontSize: '0.75rem' }}>
                          {selectedCrime?.crime_id === c.crime_id ? 'Close' : 'View'}
                        </button>
                        {hasRole('admin') && (
                          <button onClick={() => handleDelete(c.crime_id)} style={{ padding: '5px 10px', backgroundColor: '#1F2937', border: '1px solid #374151', borderRadius: 4, color: '#EF4444', cursor: 'pointer', fontSize: '0.75rem' }}>
                            <MdDelete size={14} />
                          </button>
                        )}
                      </div>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          )}
        </div>
      )}

      {/* Map View */}
      {viewMode === 'map' && (
        <div style={{ height: 500, borderRadius: 8, overflow: 'hidden', border: '1px solid #1F2937' }}>
          <MapContainer center={mapCenter} zoom={5} style={{ height: '100%', width: '100%' }}>
            <TileLayer url="https://{s}.basemaps.cartocdn.com/dark_all/{z}/{x}/{y}{r}.png" attribution='&copy; OpenStreetMap &copy; CARTO' />
            {crimes.filter(c => c.latitude && c.longitude).map((c, i) => (
              <CircleMarker key={i} center={[parseFloat(c.latitude), parseFloat(c.longitude)]} radius={10} pathOptions={{ color: '#DC2626', fillColor: '#DC2626', fillOpacity: 0.7 }}>
                <Popup><strong>{c.crime_type}</strong><br />{c.district}<br />Date: {c.date ? new Date(c.date).toLocaleDateString() : 'N/A'}<br />Status: {c.status}</Popup>
              </CircleMarker>
            ))}
          </MapContainer>
        </div>
      )}

      {/* Detail Drawer */}
      {selectedCrime && viewMode === 'list' && (
        <div style={{ backgroundColor: '#111827', borderRadius: 8, padding: 24, marginTop: 12, border: '1px solid #374151' }}>
          <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: 16 }}>
            <h3 style={{ margin: 0, color: '#fff' }}>Crime Record #{selectedCrime.crime_id}</h3>
            {hasRole('admin', 'analyst', 'officer') && (
              <button onClick={() => setIsEditing(!isEditing)} style={{ display: 'flex', alignItems: 'center', gap: 4, padding: '6px 12px', backgroundColor: isEditing ? '#374151' : '#1F2937', border: '1px solid #374151', borderRadius: 4, color: '#fff', cursor: 'pointer', fontSize: '0.75rem' }}>
                <MdEdit size={14} /> {isEditing ? 'Cancel Edit' : 'Edit'}
              </button>
            )}
          </div>
          
          {detailLoading ? (
            <div style={{ color: '#6B7280', padding: 20, textAlign: 'center' }}>Loading details...</div>
          ) : isEditing ? (
            <form onSubmit={handleUpdate}>
              <div style={{ display: 'grid', gridTemplateColumns: 'repeat(2, 1fr)', gap: 16, marginBottom: 16 }}>
                <div>
                  <label style={{ display: 'block', marginBottom: 6, color: '#9CA3AF', fontSize: '0.875rem' }}>Status</label>
                  <select value={selectedCrime.status} onChange={e => setSelectedCrime({ ...selectedCrime, status: e.target.value })} style={{ width: '100%', padding: '10px 14px', backgroundColor: '#1F2937', border: '1px solid #374151', borderRadius: 6, color: '#fff', boxSizing: 'border-box' }}>
                    {STATUS_OPTIONS.map(s => <option key={s} value={s}>{s.replace('_', ' ').toUpperCase()}</option>)}
                  </select>
                </div>
                <div>
                  <label style={{ display: 'block', marginBottom: 6, color: '#9CA3AF', fontSize: '0.875rem' }}>Description</label>
                  <textarea value={selectedCrime.description || ''} onChange={e => setSelectedCrime({ ...selectedCrime, description: e.target.value })} rows={3} style={{ width: '100%', padding: '10px 14px', backgroundColor: '#1F2937', border: '1px solid #374151', borderRadius: 6, color: '#fff', resize: 'vertical', boxSizing: 'border-box' }} />
                </div>
              </div>
              <button type="submit" style={{ padding: '8px 20px', backgroundColor: '#DC2626', color: '#fff', border: 'none', borderRadius: 6, cursor: 'pointer', fontWeight: 'bold' }}>Save Changes</button>
            </form>
          ) : (
            <>
              <div style={{ display: 'grid', gridTemplateColumns: 'repeat(3, 1fr)', gap: 16, marginBottom: 16 }}>
                {[
                  ['Type', selectedCrime.crime_type],
                  ['District', selectedCrime.district],
                  ['Date', selectedCrime.date ? new Date(selectedCrime.date).toLocaleDateString() : 'N/A'],
                  ['Status', selectedCrime.status],
                  ['Registered By', selectedCrime.registered_by_name || 'N/A'],
                  ['Coordinates', selectedCrime.latitude ? `${parseFloat(selectedCrime.latitude).toFixed(4)}, ${parseFloat(selectedCrime.longitude).toFixed(4)}` : 'N/A']
                ].map(([label, value]) => (
                  <div key={label}>
                    <div style={{ color: '#6B7280', fontSize: '0.75rem', textTransform: 'uppercase', marginBottom: 4 }}>{label}</div>
                    <div style={{ color: '#fff' }}>{value}</div>
                  </div>
                ))}
              </div>
              {selectedCrime.description && (
                <div style={{ padding: '12px 16px', backgroundColor: '#1F2937', borderRadius: 6, color: '#D1D5DB', borderLeft: '3px solid #3B82F6', marginBottom: 16 }}>
                  <strong>Description:</strong> {selectedCrime.description}
                </div>
              )}
              {crimeDetail?.offenders?.length > 0 && (
                <div style={{ marginTop: 20 }}>
                  <h4 style={{ color: '#9CA3AF', marginBottom: 10, borderBottom: '1px solid #374151', paddingBottom: 6 }}>Linked Offenders (Arrest / Suspect Details)</h4>
                  <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fill, minmax(200px, 1fr))', gap: 10 }}>
                    {crimeDetail.offenders.map(o => (
                      <div key={o.id} style={{ display: 'flex', alignItems: 'center', gap: 8, padding: '10px 14px', backgroundColor: '#1F2937', borderRadius: 6, border: '1px solid #374151' }}>
                        <MdPerson size={20} color="#6B7280" />
                        <div>
                          <div style={{ color: '#fff', fontSize: '0.875rem', fontWeight: 'bold' }}>{o.name}</div>
                          <div style={{ color: '#F59E0B', fontSize: '0.75rem', textTransform: 'capitalize' }}>Role: {o.role}</div>
                        </div>
                      </div>
                    ))}
                  </div>
                </div>
              )}
            </>
          )}
        </div>
      )}

      {/* Pagination */}
      {total > 15 && (
        <div style={{ display: 'flex', justifyContent: 'center', gap: 10, marginTop: 20 }}>
          <button disabled={page === 1} onClick={() => setPage(p => p - 1)} style={{ padding: '8px 16px', backgroundColor: page === 1 ? '#1F2937' : '#374151', border: '1px solid #374151', borderRadius: 6, color: page === 1 ? '#6B7280' : '#fff', cursor: page === 1 ? 'not-allowed' : 'pointer' }}>Previous</button>
          <span style={{ padding: '8px 16px', color: '#9CA3AF' }}>Page {page} of {Math.ceil(total / 15)}</span>
          <button disabled={page >= Math.ceil(total / 15)} onClick={() => setPage(p => p + 1)} style={{ padding: '8px 16px', backgroundColor: page >= Math.ceil(total / 15) ? '#1F2937' : '#374151', border: '1px solid #374151', borderRadius: 6, color: page >= Math.ceil(total / 15) ? '#6B7280' : '#fff', cursor: page >= Math.ceil(total / 15) ? 'not-allowed' : 'pointer' }}>Next</button>
        </div>
      )}
    </div>
  );
};

export default CriminalRegistry;
