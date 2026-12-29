import React, { useState, useEffect } from 'react';
import { vaultService } from '../services/api';
import { useAuth } from '../context/AuthContext';
import { 
  MdSecurity, 
  MdSearch, 
  MdRefresh, 
  MdAdd, 
  MdDownload, 
  MdCheckCircle, 
  MdWarning, 
  MdTimeline, 
  MdSwapHoriz, 
  MdHistory, 
  MdClose, 
  MdContentCopy,
  MdFingerprint,
  MdDescription,
  MdStorage,
  MdLock
} from 'react-icons/md';

const STATUS_COLORS = {
  'In Vault': '#10B981',
  'Checked Out': '#F59E0B',
  'In Forensic Lab': '#3B82F6',
  'Submitted to Court': '#8B5CF6',
  'Archived': '#6B7280'
};

const CATEGORIES = [
  'All',
  'CCTV Footage',
  'Audio Intercept',
  'Forensic Image',
  'Mobile Extraction',
  'Digital Document',
  'Ballistics & Weaponry',
  'Network Capture',
  'General'
];

export default function DigitalEvidenceVault() {
  const { user } = useAuth();
  const [evidenceList, setEvidenceList] = useState([]);
  const [stats, setStats] = useState(null);
  const [loading, setLoading] = useState(true);
  const [search, setSearch] = useState('');
  const [category, setCategory] = useState('All');
  const [statusFilter, setStatusFilter] = useState('All');
  const [options, setOptions] = useState({ officers: [], cases: [] });

  // Detail & Modals
  const [selectedItem, setSelectedItem] = useState(null);
  const [detailData, setDetailData] = useState(null);
  const [detailLoading, setDetailLoading] = useState(false);
  const [activeModalTab, setActiveModalTab] = useState('custody'); // 'custody' | 'versions' | 'forensics'

  // Modal Open States
  const [showUploadModal, setShowUploadModal] = useState(false);
  const [showTransferModal, setShowTransferModal] = useState(false);
  const [showVersionModal, setShowVersionModal] = useState(false);

  // Notifications & State
  const [feedback, setFeedback] = useState({ message: '', type: '' });
  const [verifyResult, setVerifyResult] = useState(null);
  const [verifyingId, setVerifyingId] = useState(null);

  // Upload Form State
  const [uploadForm, setUploadForm] = useState({
    title: '',
    category: 'CCTV Footage',
    caseId: '',
    tags: '',
    description: '',
    initialLocation: 'Central Digital Evidence Vault',
    file: null
  });

  // Transfer Form State
  const [transferForm, setTransferForm] = useState({
    recipientId: '',
    newStatus: 'Checked Out',
    location: '',
    reason: '',
    notes: ''
  });

  // Version Form State
  const [versionForm, setVersionForm] = useState({
    title: '',
    versionNotes: '',
    file: null
  });

  useEffect(() => {
    fetchVaultData();
    fetchOptions();
  }, [category, statusFilter]);

  const showNotification = (message, type = 'success') => {
    setFeedback({ message, type });
    setTimeout(() => setFeedback({ message: '', type: '' }), 4500);
  };

  const fetchVaultData = async () => {
    setLoading(true);
    try {
      const [evRes, statsRes] = await Promise.all([
        vaultService.getEvidence({ search, category, status: statusFilter }),
        vaultService.getStats()
      ]);
      setEvidenceList(evRes.data.evidence || []);
      setStats(statsRes.data.stats || null);
    } catch (err) {
      showNotification('Failed to load vault evidence: ' + (err.response?.data?.message || err.message), 'error');
    } finally {
      setLoading(false);
    }
  };

  const fetchOptions = async () => {
    try {
      const res = await vaultService.getOptions();
      setOptions(res.data || { officers: [], cases: [] });
    } catch (err) {
      console.error('Failed to fetch vault options', err);
    }
  };

  const handleSearchSubmit = (e) => {
    e.preventDefault();
    fetchVaultData();
  };

  // Open Details Modal
  const openDetails = async (item, tab = 'custody') => {
    setSelectedItem(item);
    setActiveModalTab(tab);
    setDetailLoading(true);
    setVerifyResult(null);
    try {
      const res = await vaultService.getDetails(item.id);
      setDetailData(res.data);
    } catch (err) {
      showNotification('Failed to fetch evidence details', 'error');
    } finally {
      setDetailLoading(false);
    }
  };

  // Live Cryptographic Verification
  const handleVerifyIntegrity = async (id) => {
    setVerifyingId(id);
    try {
      const res = await vaultService.verifyIntegrity(id);
      setVerifyResult(res.data);
      if (res.data.isIntact) {
        showNotification(`✅ CRYPTOGRAPHIC HASH VERIFIED: File is authentic and tamper-free!`, 'success');
      } else {
        showNotification(`⚠️ TAMPER DETECTED: Stored hash does not match live file checksum!`, 'error');
      }
      if (selectedItem && selectedItem.id === id) {
        // Refresh detail view custody log
        const updated = await vaultService.getDetails(id);
        setDetailData(updated.data);
      }
    } catch (err) {
      showNotification('Integrity verification failed: ' + (err.response?.data?.message || err.message), 'error');
    } finally {
      setVerifyingId(null);
    }
  };

  // Download Evidence
  const handleDownload = async (item) => {
    try {
      showNotification(`Downloading ${item.file_name}...`, 'info');
      const res = await vaultService.downloadFile(item.id);
      const url = window.URL.createObjectURL(new Blob([res.data]));
      const link = document.createElement('a');
      link.href = url;
      link.setAttribute('download', item.file_name);
      document.body.appendChild(link);
      link.click();
      link.remove();
      showNotification(`Evidence downloaded & logged to custody audit trail.`, 'success');
      fetchVaultData();
    } catch (err) {
      showNotification('Download failed', 'error');
    }
  };

  // Download Custody Certificate
  const handleDownloadReport = async (item) => {
    try {
      const res = await vaultService.downloadReport(item.id);
      const url = window.URL.createObjectURL(new Blob([res.data]));
      const link = document.createElement('a');
      link.href = url;
      link.setAttribute('download', `Chain_of_Custody_${item.evidence_number}.txt`);
      document.body.appendChild(link);
      link.click();
      link.remove();
      showNotification('Forensic Chain-of-Custody Certificate generated!', 'success');
    } catch (err) {
      showNotification('Report generation failed', 'error');
    }
  };

  // Upload Evidence Handler
  const handleUploadSubmit = async (e) => {
    e.preventDefault();
    if (!uploadForm.file) {
      showNotification('Please select an evidence file to upload', 'error');
      return;
    }
    const data = new FormData();
    data.append('file', uploadForm.file);
    data.append('title', uploadForm.title);
    data.append('category', uploadForm.category);
    data.append('caseId', uploadForm.caseId);
    data.append('tags', uploadForm.tags);
    data.append('description', uploadForm.description);
    data.append('initialLocation', uploadForm.initialLocation);

    try {
      await vaultService.uploadEvidence(data);
      showNotification('Evidence secured with SHA-256 hash & logged into custody chain!', 'success');
      setShowUploadModal(false);
      setUploadForm({
        title: '',
        category: 'CCTV Footage',
        caseId: '',
        tags: '',
        description: '',
        initialLocation: 'Central Digital Evidence Vault',
        file: null
      });
      fetchVaultData();
    } catch (err) {
      showNotification('Upload failed: ' + (err.response?.data?.message || err.message), 'error');
    }
  };

  // Transfer Custody Handler
  const handleTransferSubmit = async (e) => {
    e.preventDefault();
    if (!selectedItem) return;
    try {
      await vaultService.transferCustody(selectedItem.id, transferForm);
      showNotification('Custody transferred successfully and stamped with forensic hash.', 'success');
      setShowTransferModal(false);
      setTransferForm({ recipientId: '', newStatus: 'Checked Out', location: '', reason: '', notes: '' });
      fetchVaultData();
      openDetails(selectedItem, 'custody');
    } catch (err) {
      showNotification('Transfer failed: ' + (err.response?.data?.message || err.message), 'error');
    }
  };

  // New Version Handler
  const handleVersionSubmit = async (e) => {
    e.preventDefault();
    if (!selectedItem || !versionForm.file) {
      showNotification('Please select an updated evidence file', 'error');
      return;
    }
    const data = new FormData();
    data.append('file', versionForm.file);
    data.append('title', versionForm.title);
    data.append('versionNotes', versionForm.versionNotes);

    try {
      await vaultService.uploadNewVersion(selectedItem.id, data);
      showNotification(`New version created & preserved with linked cryptographic lineage!`, 'success');
      setShowVersionModal(false);
      setVersionForm({ title: '', versionNotes: '', file: null });
      fetchVaultData();
      openDetails(selectedItem, 'versions');
    } catch (err) {
      showNotification('Version upload failed: ' + (err.response?.data?.message || err.message), 'error');
    }
  };

  const copyToClipboard = (text) => {
    navigator.clipboard.writeText(text);
    showNotification('SHA-256 Hash copied to clipboard!', 'info');
  };

  const formatBytes = (bytes) => {
    if (!bytes || bytes === 0) return '0 B';
    const k = 1024;
    const sizes = ['B', 'KB', 'MB', 'GB'];
    const i = Math.floor(Math.log(bytes) / Math.log(k));
    return parseFloat((bytes / Math.pow(k, i)).toFixed(2)) + ' ' + sizes[i];
  };

  return (
    <div style={{ color: '#fff', paddingBottom: 40, fontFamily: '"Inter", sans-serif' }}>
      
      {/* ─── Header Section ─── */}
      <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: 24, flexWrap: 'wrap', gap: 16 }}>
        <div>
          <div style={{ display: 'flex', alignItems: 'center', gap: 10 }}>
            <span style={{ fontSize: '1.75rem', color: '#DC2626' }}><MdLock /></span>
            <h2 style={{ margin: 0, fontSize: '1.75rem', fontWeight: 800, letterSpacing: '-0.5px' }}>
              Digital Evidence Vault <span style={{ color: '#DC2626', fontSize: '1rem', fontWeight: 600, padding: '2px 8px', borderRadius: 4, background: '#DC262620' }}>MODULE 7</span>
            </h2>
          </div>
          <p style={{ color: '#9CA3AF', margin: '6px 0 0 0', fontSize: '0.9rem' }}>
            Cryptographically secured repository, unbroken chain-of-custody tracking & forensic audit lineage
          </p>
        </div>

        <button
          onClick={() => setShowUploadModal(true)}
          style={{
            display: 'flex',
            alignItems: 'center',
            gap: 8,
            padding: '10px 18px',
            backgroundColor: '#DC2626',
            color: '#fff',
            border: 'none',
            borderRadius: 8,
            fontWeight: 700,
            cursor: 'pointer',
            boxShadow: '0 4px 14px rgba(220, 38, 38, 0.4)'
          }}
        >
          <MdAdd size={20} /> Secure New Evidence
        </button>
      </div>

      {/* ─── Feedback Toast ─── */}
      {feedback.message && (
        <div style={{
          backgroundColor: feedback.type === 'error' ? '#EF444420' : feedback.type === 'info' ? '#3B82F620' : '#10B98120',
          border: `1px solid ${feedback.type === 'error' ? '#EF4444' : feedback.type === 'info' ? '#3B82F6' : '#10B981'}`,
          color: feedback.type === 'error' ? '#FCA5A5' : feedback.type === 'info' ? '#93C5FD' : '#6EE7B7',
          padding: '12px 16px',
          borderRadius: 8,
          marginBottom: 20,
          fontWeight: 600,
          fontSize: '0.9rem'
        }}>
          {feedback.message}
        </div>
      )}

      {/* ─── Metric Cards ─── */}
      <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(210px, 1fr))', gap: 16, marginBottom: 24 }}>
        <div style={{ backgroundColor: '#1F2937', padding: '18px 20px', borderRadius: 10, border: '1px solid #374151' }}>
          <div style={{ display: 'flex', justifyContent: 'space-between', color: '#9CA3AF', fontSize: '0.8rem', fontWeight: 600, textTransform: 'uppercase' }}>
            <span>Total Evidence</span>
            <MdStorage size={18} color="#3B82F6" />
          </div>
          <div style={{ fontSize: '1.8rem', fontWeight: 800, color: '#fff', marginTop: 8 }}>
            {stats?.totalEvidence || 0}
          </div>
          <div style={{ fontSize: '0.75rem', color: '#9CA3AF', marginTop: 4 }}>Preserved artifacts in vault</div>
        </div>

        <div style={{ backgroundColor: '#1F2937', padding: '18px 20px', borderRadius: 10, border: '1px solid #374151' }}>
          <div style={{ display: 'flex', justifyContent: 'space-between', color: '#9CA3AF', fontSize: '0.8rem', fontWeight: 600, textTransform: 'uppercase' }}>
            <span>Vault Storage</span>
            <MdSecurity size={18} color="#10B981" />
          </div>
          <div style={{ fontSize: '1.8rem', fontWeight: 800, color: '#10B981', marginTop: 8 }}>
            {formatBytes(stats?.totalSizeBytes)}
          </div>
          <div style={{ fontSize: '0.75rem', color: '#9CA3AF', marginTop: 4 }}>Encrypted physical storage</div>
        </div>

        <div style={{ backgroundColor: '#1F2937', padding: '18px 20px', borderRadius: 10, border: '1px solid #374151' }}>
          <div style={{ display: 'flex', justifyContent: 'space-between', color: '#9CA3AF', fontSize: '0.8rem', fontWeight: 600, textTransform: 'uppercase' }}>
            <span>Integrity Standard</span>
            <MdFingerprint size={18} color="#F59E0B" />
          </div>
          <div style={{ fontSize: '1.8rem', fontWeight: 800, color: '#F59E0B', marginTop: 8 }}>
            SHA-256
          </div>
          <div style={{ fontSize: '0.75rem', color: '#9CA3AF', marginTop: 4 }}>Cryptographic checksum enforcement</div>
        </div>

        <div style={{ backgroundColor: '#1F2937', padding: '18px 20px', borderRadius: 10, border: '1px solid #374151' }}>
          <div style={{ display: 'flex', justifyContent: 'space-between', color: '#9CA3AF', fontSize: '0.8rem', fontWeight: 600, textTransform: 'uppercase' }}>
            <span>In Vault Custody</span>
            <MdCheckCircle size={18} color="#8B5CF6" />
          </div>
          <div style={{ fontSize: '1.8rem', fontWeight: 800, color: '#8B5CF6', marginTop: 8 }}>
            {stats?.byStatus?.find(s => s.custody_status === 'In Vault')?.count || 0}
          </div>
          <div style={{ fontSize: '0.75rem', color: '#9CA3AF', marginTop: 4 }}>Immediately verifiable in locker</div>
        </div>
      </div>

      {/* ─── Search & Filters Bar ─── */}
      <div style={{ backgroundColor: '#1F2937', padding: 16, borderRadius: 10, border: '1px solid #374151', marginBottom: 20 }}>
        <form onSubmit={handleSearchSubmit} style={{ display: 'flex', gap: 12, flexWrap: 'wrap', alignItems: 'center' }}>
          
          <div style={{ flex: '1 1 280px', position: 'relative' }}>
            <MdSearch size={20} color="#9CA3AF" style={{ position: 'absolute', left: 12, top: 12 }} />
            <input
              type="text"
              placeholder="Search evidence title, tags, DEV identifier, case..."
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              style={{
                width: '100%',
                padding: '10px 12px 10px 40px',
                backgroundColor: '#111827',
                border: '1px solid #374151',
                borderRadius: 6,
                color: '#fff',
                fontSize: '0.875rem',
                boxSizing: 'border-box'
              }}
            />
          </div>

          <div style={{ minWidth: 160 }}>
            <select
              value={category}
              onChange={(e) => setCategory(e.target.value)}
              style={{
                width: '100%',
                padding: '10px 12px',
                backgroundColor: '#111827',
                border: '1px solid #374151',
                borderRadius: 6,
                color: '#fff',
                fontSize: '0.875rem'
              }}
            >
              {CATEGORIES.map(c => <option key={c} value={c}>{c === 'All' ? 'All Categories' : c}</option>)}
            </select>
          </div>

          <div style={{ minWidth: 160 }}>
            <select
              value={statusFilter}
              onChange={(e) => setStatusFilter(e.target.value)}
              style={{
                width: '100%',
                padding: '10px 12px',
                backgroundColor: '#111827',
                border: '1px solid #374151',
                borderRadius: 6,
                color: '#fff',
                fontSize: '0.875rem'
              }}
            >
              <option value="All">All Custody Statuses</option>
              <option value="In Vault">In Vault</option>
              <option value="Checked Out">Checked Out</option>
              <option value="In Forensic Lab">In Forensic Lab</option>
              <option value="Submitted to Court">Submitted to Court</option>
              <option value="Archived">Archived</option>
            </select>
          </div>

          <button
            type="submit"
            style={{
              padding: '10px 16px',
              backgroundColor: '#374151',
              color: '#fff',
              border: 'none',
              borderRadius: 6,
              cursor: 'pointer',
              fontWeight: 600,
              fontSize: '0.875rem'
            }}
          >
            Apply Filters
          </button>

          <button
            type="button"
            onClick={() => { setSearch(''); setCategory('All'); setStatusFilter('All'); fetchVaultData(); }}
            style={{
              display: 'flex',
              alignItems: 'center',
              gap: 4,
              padding: '10px 14px',
              backgroundColor: 'transparent',
              color: '#9CA3AF',
              border: '1px solid #4B5563',
              borderRadius: 6,
              cursor: 'pointer',
              fontSize: '0.875rem'
            }}
          >
            <MdRefresh size={16} /> Reset
          </button>
        </form>
      </div>

      {/* ─── Evidence Table ─── */}
      <div style={{ backgroundColor: '#1F2937', borderRadius: 10, border: '1px solid #374151', overflow: 'hidden' }}>
        <div style={{ padding: '16px 20px', borderBottom: '1px solid #374151', display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
          <h3 style={{ margin: 0, fontSize: '1rem', fontWeight: 700, color: '#F3F4F6' }}>
            Vault Inventory ({evidenceList.length} Items)
          </h3>
          <span style={{ fontSize: '0.8rem', color: '#9CA3AF' }}>Live Forensics & Audit Tracking</span>
        </div>

        {loading ? (
          <div style={{ padding: 40, textAlign: 'center', color: '#9CA3AF' }}>Loading digital evidence vault records...</div>
        ) : evidenceList.length === 0 ? (
          <div style={{ padding: 50, textAlign: 'center', color: '#9CA3AF' }}>
            <MdLock size={48} color="#4B5563" style={{ marginBottom: 12 }} />
            <div style={{ fontSize: '1.1rem', fontWeight: 600, color: '#E5E7EB' }}>No evidence matching filter criteria</div>
            <p style={{ fontSize: '0.85rem', color: '#6B7280', margin: '4px 0 16px 0' }}>Acquire a new digital artifact to initiate cryptographic tracking.</p>
            <button
              onClick={() => setShowUploadModal(true)}
              style={{ padding: '8px 16px', backgroundColor: '#DC2626', color: '#fff', border: 'none', borderRadius: 6, cursor: 'pointer', fontWeight: 600 }}
            >
              Secure First Evidence
            </button>
          </div>
        ) : (
          <div style={{ overflowX: 'auto' }}>
            <table style={{ width: '100%', borderCollapse: 'collapse', textAlign: 'left', fontSize: '0.875rem' }}>
              <thead>
                <tr style={{ backgroundColor: '#111827', color: '#9CA3AF', borderBottom: '1px solid #374151' }}>
                  <th style={{ padding: '12px 16px' }}>Evidence ID</th>
                  <th style={{ padding: '12px 16px' }}>Title & Category</th>
                  <th style={{ padding: '12px 16px' }}>Associated Case</th>
                  <th style={{ padding: '12px 16px' }}>SHA-256 Hash</th>
                  <th style={{ padding: '12px 16px' }}>Custodian & Status</th>
                  <th style={{ padding: '12px 16px' }}>Acquired</th>
                  <th style={{ padding: '12px 16px', textAlign: 'right' }}>Actions</th>
                </tr>
              </thead>
              <tbody>
                {evidenceList.map((item) => {
                  const statusColor = STATUS_COLORS[item.custody_status] || '#9CA3AF';
                  return (
                    <tr key={item.id} style={{ borderBottom: '1px solid #2D3748', transition: 'background-color 0.15s' }}>
                      
                      {/* Evidence Identifier */}
                      <td style={{ padding: '14px 16px', whiteSpace: 'nowrap' }}>
                        <div style={{ fontWeight: 800, color: '#fff', letterSpacing: '0.5px' }}>{item.evidence_number}</div>
                        <div style={{ display: 'flex', gap: 6, marginTop: 4, alignItems: 'center' }}>
                          <span style={{ fontSize: '0.7rem', padding: '1px 6px', borderRadius: 4, background: '#374151', color: '#D1D5DB' }}>
                            v{item.version}
                          </span>
                          {parseInt(item.sub_versions_count, 10) > 0 && (
                            <span style={{ fontSize: '0.7rem', padding: '1px 6px', borderRadius: 4, background: '#3B82F620', color: '#93C5FD' }}>
                              +{item.sub_versions_count} revisions
                            </span>
                          )}
                        </div>
                      </td>

                      {/* Title & Category */}
                      <td style={{ padding: '14px 16px' }}>
                        <div style={{ fontWeight: 600, color: '#F9FAFB' }}>{item.title}</div>
                        <div style={{ fontSize: '0.75rem', color: '#9CA3AF', marginTop: 2 }}>
                          <span style={{ color: '#E5E7EB', fontWeight: 500 }}>{item.category}</span> • {formatBytes(item.file_size)}
                        </div>
                        {item.tags && (
                          <div style={{ display: 'flex', gap: 4, flexWrap: 'wrap', marginTop: 4 }}>
                            {item.tags.split(',').map((t, idx) => (
                              <span key={idx} style={{ fontSize: '0.65rem', padding: '1px 5px', borderRadius: 3, background: '#374151', color: '#9CA3AF' }}>
                                #{t.trim()}
                              </span>
                            ))}
                          </div>
                        )}
                      </td>

                      {/* Associated Case */}
                      <td style={{ padding: '14px 16px' }}>
                        {item.case_number ? (
                          <div>
                            <div style={{ color: '#DC2626', fontWeight: 700, fontSize: '0.8rem' }}>{item.case_number}</div>
                            <div style={{ color: '#9CA3AF', fontSize: '0.75rem', maxWidth: 160, overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}>
                              {item.case_title}
                            </div>
                          </div>
                        ) : (
                          <span style={{ color: '#6B7280', fontSize: '0.75rem' }}>Standalone Artifact</span>
                        )}
                      </td>

                      {/* SHA-256 Checksum */}
                      <td style={{ padding: '14px 16px' }}>
                        <div style={{ display: 'flex', alignItems: 'center', gap: 6 }}>
                          <code style={{ fontSize: '0.75rem', background: '#111827', padding: '3px 6px', borderRadius: 4, color: '#60A5FA', border: '1px solid #374151' }}>
                            {item.file_hash ? `${item.file_hash.substring(0, 10)}...${item.file_hash.substring(58)}` : 'N/A'}
                          </code>
                          <button
                            onClick={() => copyToClipboard(item.file_hash)}
                            title="Copy full SHA-256 hash"
                            style={{ background: 'none', border: 'none', color: '#9CA3AF', cursor: 'pointer', padding: 2 }}
                          >
                            <MdContentCopy size={14} />
                          </button>
                        </div>
                        <div style={{ marginTop: 4 }}>
                          <button
                            onClick={() => handleVerifyIntegrity(item.id)}
                            disabled={verifyingId === item.id}
                            style={{
                              background: 'none',
                              border: 'none',
                              color: '#10B981',
                              fontSize: '0.75rem',
                              fontWeight: 600,
                              cursor: 'pointer',
                              padding: 0,
                              display: 'flex',
                              alignItems: 'center',
                              gap: 4
                            }}
                          >
                            <MdFingerprint size={14} /> {verifyingId === item.id ? 'Checking...' : 'Verify Hash'}
                          </button>
                        </div>
                      </td>

                      {/* Custodian & Status */}
                      <td style={{ padding: '14px 16px' }}>
                        <span style={{
                          display: 'inline-block',
                          padding: '2px 8px',
                          borderRadius: 12,
                          fontSize: '0.7rem',
                          fontWeight: 700,
                          backgroundColor: statusColor + '20',
                          color: statusColor,
                          border: `1px solid ${statusColor}40`
                        }}>
                          {item.custody_status?.toUpperCase()}
                        </span>
                        <div style={{ fontSize: '0.75rem', color: '#9CA3AF', marginTop: 4 }}>
                          Holder: <span style={{ color: '#E5E7EB' }}>{item.custodian_name || 'Central Vault'}</span>
                        </div>
                      </td>

                      {/* Date Acquired */}
                      <td style={{ padding: '14px 16px', color: '#9CA3AF', fontSize: '0.8rem', whiteSpace: 'nowrap' }}>
                        {item.uploaded_at ? new Date(item.uploaded_at).toLocaleDateString() : 'N/A'}
                      </td>

                      {/* Actions */}
                      <td style={{ padding: '14px 16px', textAlign: 'right', whiteSpace: 'nowrap' }}>
                        <div style={{ display: 'flex', gap: 6, justifyContent: 'flex-end' }}>
                          <button
                            onClick={() => openDetails(item, 'custody')}
                            title="Inspect Chain of Custody"
                            style={{
                              backgroundColor: '#374151',
                              color: '#fff',
                              border: 'none',
                              borderRadius: 4,
                              padding: '6px 10px',
                              cursor: 'pointer',
                              display: 'flex',
                              alignItems: 'center',
                              gap: 4,
                              fontSize: '0.75rem',
                              fontWeight: 600
                            }}
                          >
                            <MdTimeline size={16} /> Custody
                          </button>

                          <button
                            onClick={() => handleDownload(item)}
                            title="Download Evidence File"
                            style={{
                              backgroundColor: '#111827',
                              color: '#93C5FD',
                              border: '1px solid #374151',
                              borderRadius: 4,
                              padding: '6px 8px',
                              cursor: 'pointer'
                            }}
                          >
                            <MdDownload size={16} />
                          </button>

                          <button
                            onClick={() => { setSelectedItem(item); setShowTransferModal(true); }}
                            title="Transfer Chain of Custody"
                            style={{
                              backgroundColor: '#111827',
                              color: '#FCD34D',
                              border: '1px solid #374151',
                              borderRadius: 4,
                              padding: '6px 8px',
                              cursor: 'pointer'
                            }}
                          >
                            <MdSwapHoriz size={16} />
                          </button>

                          <button
                            onClick={() => { setSelectedItem(item); setShowVersionModal(true); }}
                            title="Upload New Version (Revision)"
                            style={{
                              backgroundColor: '#111827',
                              color: '#A78BFA',
                              border: '1px solid #374151',
                              borderRadius: 4,
                              padding: '6px 8px',
                              cursor: 'pointer'
                            }}
                          >
                            <MdHistory size={16} />
                          </button>

                          <button
                            onClick={() => handleDownloadReport(item)}
                            title="Export Forensic Chain-of-Custody Certificate"
                            style={{
                              backgroundColor: '#111827',
                              color: '#34D399',
                              border: '1px solid #374151',
                              borderRadius: 4,
                              padding: '6px 8px',
                              cursor: 'pointer'
                            }}
                          >
                            <MdDescription size={16} />
                          </button>
                        </div>
                      </td>

                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        )}
      </div>

      {/* ═══════════════════════════════════════════════════════════════════════
          MODAL 1: Acquire / Upload New Evidence
      ═══════════════════════════════════════════════════════════════════════ */}
      {showUploadModal && (
        <div style={{ position: 'fixed', top: 0, left: 0, right: 0, bottom: 0, backgroundColor: 'rgba(0,0,0,0.8)', zIndex: 9999, display: 'flex', alignItems: 'center', justifyContent: 'center', padding: 20 }}>
          <div style={{ backgroundColor: '#1F2937', width: '100%', maxWidth: 560, borderRadius: 12, border: '1px solid #374151', overflow: 'hidden', boxShadow: '0 20px 25px -5px rgba(0, 0, 0, 0.5)' }}>
            
            <div style={{ padding: '16px 20px', borderBottom: '1px solid #374151', display: 'flex', justifyContent: 'space-between', alignItems: 'center', backgroundColor: '#111827' }}>
              <div style={{ display: 'flex', alignItems: 'center', gap: 8 }}>
                <MdSecurity color="#DC2626" size={22} />
                <h3 style={{ margin: 0, fontSize: '1.1rem', fontWeight: 800 }}>Acquire & Secure Digital Evidence</h3>
              </div>
              <button onClick={() => setShowUploadModal(false)} style={{ background: 'none', border: 'none', color: '#9CA3AF', cursor: 'pointer' }}><MdClose size={20} /></button>
            </div>

            <form onSubmit={handleUploadSubmit} style={{ padding: 20 }}>
              <div style={{ marginBottom: 14 }}>
                <label style={{ display: 'block', fontSize: '0.75rem', fontWeight: 700, color: '#D1D5DB', marginBottom: 6 }}>EVIDENCE TITLE *</label>
                <input
                  type="text"
                  required
                  placeholder="e.g. CCTV Surveillance Front Gate - High Resolution"
                  value={uploadForm.title}
                  onChange={(e) => setUploadForm({ ...uploadForm, title: e.target.value })}
                  style={{ width: '100%', padding: '10px 12px', backgroundColor: '#111827', border: '1px solid #374151', borderRadius: 6, color: '#fff', boxSizing: 'border-box' }}
                />
              </div>

              <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: 12, marginBottom: 14 }}>
                <div>
                  <label style={{ display: 'block', fontSize: '0.75rem', fontWeight: 700, color: '#D1D5DB', marginBottom: 6 }}>CATEGORY</label>
                  <select
                    value={uploadForm.category}
                    onChange={(e) => setUploadForm({ ...uploadForm, category: e.target.value })}
                    style={{ width: '100%', padding: '10px 12px', backgroundColor: '#111827', border: '1px solid #374151', borderRadius: 6, color: '#fff' }}
                  >
                    {CATEGORIES.filter(c => c !== 'All').map(c => <option key={c} value={c}>{c}</option>)}
                  </select>
                </div>

                <div>
                  <label style={{ display: 'block', fontSize: '0.75rem', fontWeight: 700, color: '#D1D5DB', marginBottom: 6 }}>LINK TO CASE</label>
                  <select
                    value={uploadForm.caseId}
                    onChange={(e) => setUploadForm({ ...uploadForm, caseId: e.target.value })}
                    style={{ width: '100%', padding: '10px 12px', backgroundColor: '#111827', border: '1px solid #374151', borderRadius: 6, color: '#fff' }}
                  >
                    <option value="">Unassigned (Standalone)</option>
                    {options.cases?.map(c => <option key={c.id} value={c.id}>{c.case_number} - {c.title}</option>)}
                  </select>
                </div>
              </div>

              <div style={{ marginBottom: 14 }}>
                <label style={{ display: 'block', fontSize: '0.75rem', fontWeight: 700, color: '#D1D5DB', marginBottom: 6 }}>TAGS (COMMA SEPARATED)</label>
                <input
                  type="text"
                  placeholder="e.g. cctv, robbery, weapon, suspect_face, confidential"
                  value={uploadForm.tags}
                  onChange={(e) => setUploadForm({ ...uploadForm, tags: e.target.value })}
                  style={{ width: '100%', padding: '10px 12px', backgroundColor: '#111827', border: '1px solid #374151', borderRadius: 6, color: '#fff', boxSizing: 'border-box' }}
                />
              </div>

              <div style={{ marginBottom: 14 }}>
                <label style={{ display: 'block', fontSize: '0.75rem', fontWeight: 700, color: '#D1D5DB', marginBottom: 6 }}>INITIAL VAULT STORAGE LOCATION</label>
                <input
                  type="text"
                  placeholder="e.g. Central Digital Evidence Vault - Rack 04"
                  value={uploadForm.initialLocation}
                  onChange={(e) => setUploadForm({ ...uploadForm, initialLocation: e.target.value })}
                  style={{ width: '100%', padding: '10px 12px', backgroundColor: '#111827', border: '1px solid #374151', borderRadius: 6, color: '#fff', boxSizing: 'border-box' }}
                />
              </div>

              <div style={{ marginBottom: 16 }}>
                <label style={{ display: 'block', fontSize: '0.75rem', fontWeight: 700, color: '#D1D5DB', marginBottom: 6 }}>EVIDENCE FILE (MAX 100MB) *</label>
                <input
                  type="file"
                  required
                  onChange={(e) => setUploadForm({ ...uploadForm, file: e.target.files[0] })}
                  style={{ width: '100%', padding: '10px 12px', backgroundColor: '#111827', border: '1px dashed #4B5563', borderRadius: 6, color: '#9CA3AF', boxSizing: 'border-box' }}
                />
                <span style={{ fontSize: '0.75rem', color: '#6B7280', marginTop: 4, display: 'block' }}>
                  Cryptographic SHA-256 hash will be generated upon server ingestion to guarantee non-repudiation.
                </span>
              </div>

              <div style={{ display: 'flex', justifyContent: 'flex-end', gap: 10 }}>
                <button
                  type="button"
                  onClick={() => setShowUploadModal(false)}
                  style={{ padding: '10px 16px', backgroundColor: '#374151', color: '#fff', border: 'none', borderRadius: 6, cursor: 'pointer', fontWeight: 600 }}
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  style={{ padding: '10px 20px', backgroundColor: '#DC2626', color: '#fff', border: 'none', borderRadius: 6, cursor: 'pointer', fontWeight: 700 }}
                >
                  Ingest & Seal in Vault
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* ═══════════════════════════════════════════════════════════════════════
          MODAL 2: Chain of Custody & Version History Drawer/Modal
      ═══════════════════════════════════════════════════════════════════════ */}
      {selectedItem && !showTransferModal && !showVersionModal && detailData && (
        <div style={{ position: 'fixed', top: 0, left: 0, right: 0, bottom: 0, backgroundColor: 'rgba(0,0,0,0.85)', zIndex: 9999, display: 'flex', alignItems: 'center', justifyContent: 'center', padding: 20 }}>
          <div style={{ backgroundColor: '#1F2937', width: '100%', maxWidth: 840, maxHeight: '90vh', borderRadius: 12, border: '1px solid #374151', display: 'flex', flexDirection: 'column', overflow: 'hidden' }}>
            
            {/* Modal Header */}
            <div style={{ padding: '18px 24px', borderBottom: '1px solid #374151', backgroundColor: '#111827', display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
              <div>
                <div style={{ display: 'flex', alignItems: 'center', gap: 10 }}>
                  <span style={{ background: '#DC262620', color: '#DC2626', padding: '2px 8px', borderRadius: 4, fontWeight: 800, fontSize: '0.85rem' }}>
                    {detailData.evidence?.evidence_number}
                  </span>
                  <h3 style={{ margin: 0, fontSize: '1.25rem', fontWeight: 800, color: '#fff' }}>
                    {detailData.evidence?.title}
                  </h3>
                </div>
                <div style={{ color: '#9CA3AF', fontSize: '0.8rem', marginTop: 4 }}>
                  Case: {detailData.evidence?.case_number || 'Unassigned'} • Category: {detailData.evidence?.category} • Current Custodian: <strong style={{ color: '#F3F4F6' }}>{detailData.evidence?.custodian_name || 'Central Vault'}</strong>
                </div>
              </div>

              <button onClick={() => { setSelectedItem(null); setDetailData(null); }} style={{ background: 'none', border: 'none', color: '#9CA3AF', cursor: 'pointer' }}><MdClose size={22} /></button>
            </div>

            {/* Navigation Tabs */}
            <div style={{ display: 'flex', borderBottom: '1px solid #374151', backgroundColor: '#1A2234' }}>
              <button
                onClick={() => setActiveModalTab('custody')}
                style={{
                  flex: 1,
                  padding: '12px 16px',
                  background: activeModalTab === 'custody' ? '#1F2937' : 'transparent',
                  color: activeModalTab === 'custody' ? '#DC2626' : '#9CA3AF',
                  border: 'none',
                  borderBottom: activeModalTab === 'custody' ? '3px solid #DC2626' : '3px solid transparent',
                  fontWeight: 700,
                  fontSize: '0.85rem',
                  cursor: 'pointer',
                  display: 'flex',
                  alignItems: 'center',
                  justifyContent: 'center',
                  gap: 8
                }}
              >
                <MdTimeline size={18} /> Chain of Custody Audit Log ({detailData.chainOfCustody?.length || 0})
              </button>

              <button
                onClick={() => setActiveModalTab('versions')}
                style={{
                  flex: 1,
                  padding: '12px 16px',
                  background: activeModalTab === 'versions' ? '#1F2937' : 'transparent',
                  color: activeModalTab === 'versions' ? '#3B82F6' : '#9CA3AF',
                  border: 'none',
                  borderBottom: activeModalTab === 'versions' ? '3px solid #3B82F6' : '3px solid transparent',
                  fontWeight: 700,
                  fontSize: '0.85rem',
                  cursor: 'pointer',
                  display: 'flex',
                  alignItems: 'center',
                  justifyContent: 'center',
                  gap: 8
                }}
              >
                <MdHistory size={18} /> Version Control Tree ({detailData.versions?.length || 1})
              </button>

              <button
                onClick={() => setActiveModalTab('forensics')}
                style={{
                  flex: 1,
                  padding: '12px 16px',
                  background: activeModalTab === 'forensics' ? '#1F2937' : 'transparent',
                  color: activeModalTab === 'forensics' ? '#10B981' : '#9CA3AF',
                  border: 'none',
                  borderBottom: activeModalTab === 'forensics' ? '3px solid #10B981' : '3px solid transparent',
                  fontWeight: 700,
                  fontSize: '0.85rem',
                  cursor: 'pointer',
                  display: 'flex',
                  alignItems: 'center',
                  justifyContent: 'center',
                  gap: 8
                }}
              >
                <MdFingerprint size={18} /> Cryptographic Integrity Check
              </button>
            </div>

            {/* Modal Body */}
            <div style={{ padding: 24, overflowY: 'auto', flex: 1 }}>
              
              {/* TAB 1: Chain of Custody Timeline */}
              {activeModalTab === 'custody' && (
                <div>
                  <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: 16 }}>
                    <div style={{ fontSize: '0.9rem', color: '#D1D5DB', fontWeight: 600 }}>
                      Official Forensic Custody Log (Court Admissible)
                    </div>
                    <div style={{ display: 'flex', gap: 8 }}>
                      <button
                        onClick={() => setShowTransferModal(true)}
                        style={{ padding: '6px 12px', backgroundColor: '#F59E0B', color: '#000', border: 'none', borderRadius: 6, fontWeight: 700, fontSize: '0.75rem', cursor: 'pointer', display: 'flex', alignItems: 'center', gap: 4 }}
                      >
                        <MdSwapHoriz size={16} /> Transfer Custody
                      </button>
                      <button
                        onClick={() => handleDownloadReport(detailData.evidence)}
                        style={{ padding: '6px 12px', backgroundColor: '#10B981', color: '#000', border: 'none', borderRadius: 6, fontWeight: 700, fontSize: '0.75rem', cursor: 'pointer', display: 'flex', alignItems: 'center', gap: 4 }}
                      >
                        <MdDescription size={16} /> Export Certificate
                      </button>
                    </div>
                  </div>

                  <div style={{ borderLeft: '2px solid #374151', paddingLeft: 20, marginLeft: 10 }}>
                    {detailData.chainOfCustody?.map((log, i) => (
                      <div key={log.id} style={{ position: 'relative', marginBottom: 24 }}>
                        {/* Timeline Marker Dot */}
                        <div style={{
                          position: 'absolute',
                          left: -29,
                          top: 0,
                          width: 16,
                          height: 16,
                          borderRadius: '50%',
                          backgroundColor: i === 0 ? '#10B981' : '#374151',
                          border: '3px solid #1F2937'
                        }}></div>

                        <div style={{ backgroundColor: '#111827', padding: 14, borderRadius: 8, border: '1px solid #374151' }}>
                          <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: 4 }}>
                            <span style={{ color: '#DC2626', fontWeight: 700, fontSize: '0.85rem' }}>
                              {log.action_type.replace(/_/g, ' ')}
                            </span>
                            <span style={{ color: '#9CA3AF', fontSize: '0.75rem' }}>
                              {new Date(log.timestamp).toLocaleString()}
                            </span>
                          </div>

                          <div style={{ color: '#E5E7EB', fontSize: '0.85rem' }}>
                            Authorized Officer: <strong style={{ color: '#60A5FA' }}>{log.officer_name}</strong> ({log.officer_role || 'Staff'})
                            {log.recipient_name && <span> ➔ Transferred to: <strong style={{ color: '#FCD34D' }}>{log.recipient_name}</strong></span>}
                          </div>

                          <div style={{ color: '#9CA3AF', fontSize: '0.8rem', marginTop: 4 }}>
                            Location: <em>{log.location}</em>
                          </div>

                          {log.reason && (
                            <div style={{ color: '#D1D5DB', fontSize: '0.8rem', marginTop: 6, background: '#1F2937', padding: '6px 10px', borderRadius: 4 }}>
                              Purpose: {log.reason}
                            </div>
                          )}

                          {log.file_hash_at_event && (
                            <div style={{ marginTop: 6, fontSize: '0.7rem', color: '#6B7280' }}>
                              Hash at event: <code>{log.file_hash_at_event}</code>
                            </div>
                          )}
                        </div>
                      </div>
                    ))}
                  </div>
                </div>
              )}

              {/* TAB 2: Version Control Tree */}
              {activeModalTab === 'versions' && (
                <div>
                  <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: 16 }}>
                    <div style={{ fontSize: '0.9rem', color: '#D1D5DB', fontWeight: 600 }}>
                      Evidence File Revision Lineage
                    </div>
                    <button
                      onClick={() => setShowVersionModal(true)}
                      style={{ padding: '6px 12px', backgroundColor: '#3B82F6', color: '#fff', border: 'none', borderRadius: 6, fontWeight: 700, fontSize: '0.75rem', cursor: 'pointer', display: 'flex', alignItems: 'center', gap: 4 }}
                    >
                      <MdAdd size={16} /> Upload New Revision
                    </button>
                  </div>

                  <div style={{ display: 'flex', flexDirection: 'column', gap: 12 }}>
                    {detailData.versions?.map((ver) => (
                      <div key={ver.id} style={{ backgroundColor: '#111827', padding: 16, borderRadius: 8, border: ver.id === selectedItem.id ? '2px solid #3B82F6' : '1px solid #374151' }}>
                        <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
                          <div style={{ display: 'flex', alignItems: 'center', gap: 8 }}>
                            <span style={{ backgroundColor: '#3B82F620', color: '#60A5FA', padding: '3px 8px', borderRadius: 4, fontWeight: 800, fontSize: '0.8rem' }}>
                              v{ver.version}
                            </span>
                            <span style={{ fontWeight: 700, color: '#F9FAFB' }}>{ver.file_name}</span>
                            {ver.id === selectedItem.id && <span style={{ fontSize: '0.7rem', color: '#10B981', fontWeight: 700 }}>(CURRENT)</span>}
                          </div>

                          <button
                            onClick={() => handleDownload(ver)}
                            style={{ padding: '4px 10px', backgroundColor: '#374151', color: '#fff', border: 'none', borderRadius: 4, cursor: 'pointer', fontSize: '0.75rem', display: 'flex', alignItems: 'center', gap: 4 }}
                          >
                            <MdDownload size={14} /> Download this Version
                          </button>
                        </div>

                        <div style={{ fontSize: '0.8rem', color: '#9CA3AF', marginTop: 8 }}>
                          Uploaded by: {ver.uploader_name} on {new Date(ver.uploaded_at).toLocaleString()} • Size: {formatBytes(ver.file_size)}
                        </div>

                        {ver.description && (
                          <div style={{ fontSize: '0.8rem', color: '#D1D5DB', marginTop: 6, background: '#1F2937', padding: '6px 10px', borderRadius: 4 }}>
                            {ver.description}
                          </div>
                        )}

                        <div style={{ fontSize: '0.7rem', color: '#6B7280', marginTop: 6 }}>
                          SHA-256: <code>{ver.file_hash}</code>
                        </div>
                      </div>
                    ))}
                  </div>
                </div>
              )}

              {/* TAB 3: Cryptographic Integrity Verification */}
              {activeModalTab === 'forensics' && (
                <div>
                  <div style={{ backgroundColor: '#111827', padding: 20, borderRadius: 8, border: '1px solid #374151', marginBottom: 20 }}>
                    <h4 style={{ margin: '0 0 10px 0', color: '#F3F4F6' }}>Real-Time Non-Repudiation Check</h4>
                    <p style={{ color: '#9CA3AF', fontSize: '0.85rem', lineHeight: 1.6, margin: 0 }}>
                      This forensic routine reads the physical byte stream from encrypted vault disk storage and recalculates its cryptographic SHA-256 digest in real-time. The calculated digest is compared against the tamper-evident hash stored in the chain-of-custody ledger.
                    </p>

                    <div style={{ marginTop: 16 }}>
                      <button
                        onClick={() => handleVerifyIntegrity(selectedItem.id)}
                        disabled={verifyingId === selectedItem.id}
                        style={{
                          padding: '10px 18px',
                          backgroundColor: '#10B981',
                          color: '#000',
                          border: 'none',
                          borderRadius: 6,
                          fontWeight: 800,
                          cursor: 'pointer',
                          display: 'flex',
                          alignItems: 'center',
                          gap: 6
                        }}
                      >
                        <MdFingerprint size={18} /> {verifyingId === selectedItem.id ? 'Computing Real-Time Checksum...' : 'Execute Live Cryptographic Verification'}
                      </button>
                    </div>
                  </div>

                  {verifyResult && (
                    <div style={{
                      backgroundColor: verifyResult.isIntact ? '#10B98115' : '#EF444415',
                      border: `2px solid ${verifyResult.isIntact ? '#10B981' : '#EF4444'}`,
                      borderRadius: 8,
                      padding: 20
                    }}>
                      <div style={{ display: 'flex', alignItems: 'center', gap: 10, marginBottom: 12 }}>
                        {verifyResult.isIntact ? (
                          <MdCheckCircle size={28} color="#10B981" />
                        ) : (
                          <MdWarning size={28} color="#EF4444" />
                        )}
                        <div>
                          <h4 style={{ margin: 0, color: verifyResult.isIntact ? '#10B981' : '#EF4444', fontSize: '1.1rem' }}>
                            {verifyResult.isIntact ? 'INTEGRITY VERIFIED: AUTHENTIC' : 'INTEGRITY BREACH DETECTED'}
                          </h4>
                          <span style={{ fontSize: '0.8rem', color: '#9CA3AF' }}>
                            Verification Timestamp: {new Date(verifyResult.verifiedAt).toLocaleString()}
                          </span>
                        </div>
                      </div>

                      <div style={{ display: 'grid', gridTemplateColumns: '1fr', gap: 10, fontSize: '0.85rem' }}>
                        <div>
                          <div style={{ color: '#9CA3AF', fontSize: '0.75rem', fontWeight: 600 }}>ACQUISITION HASH (LEDGER RECORD)</div>
                          <code style={{ display: 'block', background: '#111827', padding: '8px 12px', borderRadius: 4, color: '#60A5FA', marginTop: 4, wordBreak: 'break-all' }}>
                            {verifyResult.storedHash}
                          </code>
                        </div>

                        <div>
                          <div style={{ color: '#9CA3AF', fontSize: '0.75rem', fontWeight: 600 }}>REAL-TIME DISK STORAGE HASH</div>
                          <code style={{ display: 'block', background: '#111827', padding: '8px 12px', borderRadius: 4, color: verifyResult.isIntact ? '#34D399' : '#F87171', marginTop: 4, wordBreak: 'break-all' }}>
                            {verifyResult.liveHash}
                          </code>
                        </div>
                      </div>

                      <div style={{ marginTop: 14, fontSize: '0.8rem', color: verifyResult.isIntact ? '#6EE7B7' : '#FCA5A5' }}>
                        {verifyResult.isIntact
                          ? '✅ The cryptographic checksums match bit-for-bit. Evidence has maintained complete forensic integrity with zero tampering.'
                          : '❌ The disk file checksum differs from the acquisition hash. Evidence may have been altered or corrupted! Audit alert logged.'}
                      </div>
                    </div>
                  )}
                </div>
              )}

            </div>
          </div>
        </div>
      )}

      {/* ═══════════════════════════════════════════════════════════════════════
          MODAL 3: Transfer Chain of Custody
      ═══════════════════════════════════════════════════════════════════════ */}
      {showTransferModal && selectedItem && (
        <div style={{ position: 'fixed', top: 0, left: 0, right: 0, bottom: 0, backgroundColor: 'rgba(0,0,0,0.8)', zIndex: 10000, display: 'flex', alignItems: 'center', justifyContent: 'center', padding: 20 }}>
          <div style={{ backgroundColor: '#1F2937', width: '100%', maxWidth: 500, borderRadius: 12, border: '1px solid #374151', overflow: 'hidden' }}>
            <div style={{ padding: '16px 20px', borderBottom: '1px solid #374151', backgroundColor: '#111827', display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
              <h3 style={{ margin: 0, fontSize: '1.1rem', fontWeight: 800 }}>Transfer Evidence Custody</h3>
              <button onClick={() => setShowTransferModal(false)} style={{ background: 'none', border: 'none', color: '#9CA3AF', cursor: 'pointer' }}><MdClose size={20} /></button>
            </div>

            <form onSubmit={handleTransferSubmit} style={{ padding: 20 }}>
              <div style={{ marginBottom: 12 }}>
                <span style={{ fontSize: '0.8rem', color: '#9CA3AF' }}>EVIDENCE: <strong>{selectedItem.evidence_number}</strong> - {selectedItem.title}</span>
              </div>

              <div style={{ marginBottom: 14 }}>
                <label style={{ display: 'block', fontSize: '0.75rem', fontWeight: 700, color: '#D1D5DB', marginBottom: 6 }}>TRANSFER TO OFFICER</label>
                <select
                  value={transferForm.recipientId}
                  onChange={(e) => setTransferForm({ ...transferForm, recipientId: e.target.value })}
                  style={{ width: '100%', padding: '10px 12px', backgroundColor: '#111827', border: '1px solid #374151', borderRadius: 6, color: '#fff' }}
                >
                  <option value="">Select Recipient Officer</option>
                  {options.officers?.map(o => <option key={o.id} value={o.id}>{o.name} ({o.role?.toUpperCase()})</option>)}
                </select>
              </div>

              <div style={{ marginBottom: 14 }}>
                <label style={{ display: 'block', fontSize: '0.75rem', fontWeight: 700, color: '#D1D5DB', marginBottom: 6 }}>NEW CUSTODY STATUS</label>
                <select
                  value={transferForm.newStatus}
                  onChange={(e) => setTransferForm({ ...transferForm, newStatus: e.target.value })}
                  style={{ width: '100%', padding: '10px 12px', backgroundColor: '#111827', border: '1px solid #374151', borderRadius: 6, color: '#fff' }}
                >
                  <option value="Checked Out">Checked Out</option>
                  <option value="In Forensic Lab">In Forensic Lab</option>
                  <option value="Submitted to Court">Submitted to Court</option>
                  <option value="In Vault">Returned to Vault</option>
                  <option value="Archived">Archived</option>
                </select>
              </div>

              <div style={{ marginBottom: 14 }}>
                <label style={{ display: 'block', fontSize: '0.75rem', fontWeight: 700, color: '#D1D5DB', marginBottom: 6 }}>PHYSICAL / SECURE LOCATION *</label>
                <input
                  type="text"
                  required
                  placeholder="e.g. Digital Forensics Lab Room 204 / Anti-Terrorism Court #1"
                  value={transferForm.location}
                  onChange={(e) => setTransferForm({ ...transferForm, location: e.target.value })}
                  style={{ width: '100%', padding: '10px 12px', backgroundColor: '#111827', border: '1px solid #374151', borderRadius: 6, color: '#fff', boxSizing: 'border-box' }}
                />
              </div>

              <div style={{ marginBottom: 16 }}>
                <label style={{ display: 'block', fontSize: '0.75rem', fontWeight: 700, color: '#D1D5DB', marginBottom: 6 }}>OFFICIAL REASON / JUSTIFICATION *</label>
                <textarea
                  required
                  rows={3}
                  placeholder="Official reason for custody transfer, court order reference, or examination purpose"
                  value={transferForm.reason}
                  onChange={(e) => setTransferForm({ ...transferForm, reason: e.target.value })}
                  style={{ width: '100%', padding: '10px 12px', backgroundColor: '#111827', border: '1px solid #374151', borderRadius: 6, color: '#fff', boxSizing: 'border-box' }}
                />
              </div>

              <div style={{ display: 'flex', justifyContent: 'flex-end', gap: 10 }}>
                <button type="button" onClick={() => setShowTransferModal(false)} style={{ padding: '8px 16px', backgroundColor: '#374151', color: '#fff', border: 'none', borderRadius: 6, cursor: 'pointer' }}>Cancel</button>
                <button type="submit" style={{ padding: '8px 18px', backgroundColor: '#F59E0B', color: '#000', border: 'none', borderRadius: 6, cursor: 'pointer', fontWeight: 700 }}>Confirm Custody Transfer</button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* ═══════════════════════════════════════════════════════════════════════
          MODAL 4: Upload New Version / Revision
      ═══════════════════════════════════════════════════════════════════════ */}
      {showVersionModal && selectedItem && (
        <div style={{ position: 'fixed', top: 0, left: 0, right: 0, bottom: 0, backgroundColor: 'rgba(0,0,0,0.8)', zIndex: 10000, display: 'flex', alignItems: 'center', justifyContent: 'center', padding: 20 }}>
          <div style={{ backgroundColor: '#1F2937', width: '100%', maxWidth: 500, borderRadius: 12, border: '1px solid #374151', overflow: 'hidden' }}>
            <div style={{ padding: '16px 20px', borderBottom: '1px solid #374151', backgroundColor: '#111827', display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
              <h3 style={{ margin: 0, fontSize: '1.1rem', fontWeight: 800 }}>Upload Evidence Revision (Version {(selectedItem.version || 1) + 1})</h3>
              <button onClick={() => setShowVersionModal(false)} style={{ background: 'none', border: 'none', color: '#9CA3AF', cursor: 'pointer' }}><MdClose size={20} /></button>
            </div>

            <form onSubmit={handleVersionSubmit} style={{ padding: 20 }}>
              <div style={{ marginBottom: 14 }}>
                <label style={{ display: 'block', fontSize: '0.75rem', fontWeight: 700, color: '#D1D5DB', marginBottom: 6 }}>REVISED TITLE</label>
                <input
                  type="text"
                  placeholder={`${selectedItem.title} (v${(selectedItem.version || 1) + 1})`}
                  value={versionForm.title}
                  onChange={(e) => setVersionForm({ ...versionForm, title: e.target.value })}
                  style={{ width: '100%', padding: '10px 12px', backgroundColor: '#111827', border: '1px solid #374151', borderRadius: 6, color: '#fff', boxSizing: 'border-box' }}
                />
              </div>

              <div style={{ marginBottom: 14 }}>
                <label style={{ display: 'block', fontSize: '0.75rem', fontWeight: 700, color: '#D1D5DB', marginBottom: 6 }}>VERSION NOTES / CHANGELOG *</label>
                <textarea
                  required
                  rows={3}
                  placeholder="Describe enhancements (e.g. contrast enhanced, noise reduced, audio de-blurred, redacted for court disclosure)"
                  value={versionForm.versionNotes}
                  onChange={(e) => setVersionForm({ ...versionForm, versionNotes: e.target.value })}
                  style={{ width: '100%', padding: '10px 12px', backgroundColor: '#111827', border: '1px solid #374151', borderRadius: 6, color: '#fff', boxSizing: 'border-box' }}
                />
              </div>

              <div style={{ marginBottom: 16 }}>
                <label style={{ display: 'block', fontSize: '0.75rem', fontWeight: 700, color: '#D1D5DB', marginBottom: 6 }}>REVISED EVIDENCE FILE *</label>
                <input
                  type="file"
                  required
                  onChange={(e) => setVersionForm({ ...versionForm, file: e.target.files[0] })}
                  style={{ width: '100%', padding: '10px 12px', backgroundColor: '#111827', border: '1px dashed #4B5563', borderRadius: 6, color: '#9CA3AF', boxSizing: 'border-box' }}
                />
                <span style={{ fontSize: '0.75rem', color: '#6B7280', marginTop: 4, display: 'block' }}>
                  The parent file will remain untouched in the custody chain. A new linked version record with fresh SHA-256 will be created.
                </span>
              </div>

              <div style={{ display: 'flex', justifyContent: 'flex-end', gap: 10 }}>
                <button type="button" onClick={() => setShowVersionModal(false)} style={{ padding: '8px 16px', backgroundColor: '#374151', color: '#fff', border: 'none', borderRadius: 6, cursor: 'pointer' }}>Cancel</button>
                <button type="submit" style={{ padding: '8px 18px', backgroundColor: '#3B82F6', color: '#fff', border: 'none', borderRadius: 6, cursor: 'pointer', fontWeight: 700 }}>Save New Version</button>
              </div>
            </form>
          </div>
        </div>
      )}

    </div>
  );
}
