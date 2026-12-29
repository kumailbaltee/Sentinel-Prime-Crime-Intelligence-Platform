import React, { useState, useEffect, useRef } from 'react';
import { caseService, documentService } from '../services/api';
import { MdAdd, MdSearch, MdRefresh, MdTimeline, MdTask, MdFlag, MdPerson, MdAttachFile, MdTransferWithinAStation, MdDelete, MdCheckCircle, MdClose, MdMessage, MdDownload } from 'react-icons/md';
import { useAuth } from '../context/AuthContext';

const PRIORITY_COLORS = { low: '#10B981', medium: '#3B82F6', high: '#F59E0B', critical: '#DC2626' };
const STATUS_OPTIONS = ['open', 'active', 'under_review', 'closed', 'archived'];
const PRIORITY_OPTIONS = ['low', 'medium', 'high', 'critical'];

const Badge = ({ text, color }) => (
  <span style={{ padding: '3px 8px', borderRadius: 12, fontSize: '0.75rem', fontWeight: 'bold', backgroundColor: color + '20', color }}>{text?.toUpperCase()?.replace('_', ' ')}</span>
);

const CaseInvestigation = () => {
  const [cases, setCases] = useState([]);
  const [total, setTotal] = useState(0);
  const [loading, setLoading] = useState(true);
  const [page, setPage] = useState(1);
  const [filters, setFilters] = useState({ search: '', status: '', priority: '' });
  const [selectedCase, setSelectedCase] = useState(null);
  const [caseDetail, setCaseDetail] = useState(null);
  const [detailLoading, setDetailLoading] = useState(false);
  const [activeTab, setActiveTab] = useState('overview');
  const [showCreateForm, setShowCreateForm] = useState(false);
  const [error, setError] = useState('');
  const [success, setSuccess] = useState('');
  const evidenceRef = useRef();

  const { user } = useAuth();
  const [showSubmitModal, setShowSubmitModal] = useState(false);
  const [submitComment, setSubmitComment] = useState('');
  const [submittingDoc, setSubmittingDoc] = useState(false);

  // Form states
  const [caseForm, setCaseForm] = useState({ title: '', district: '', priority: 'medium', description: '', complainantName: '', complainantPhone: '', firNumber: '' });
  const [taskForm, setTaskForm] = useState({ title: '', description: '', priority: 'medium', dueDate: '' });
  const [milestoneForm, setMilestoneForm] = useState({ title: '', description: '', targetDate: '' });
  const [witnessForm, setWitnessForm] = useState({ name: '', phone: '', address: '', statement: '' });
  const [showTaskForm, setShowTaskForm] = useState(false);
  const [showMilestoneForm, setShowMilestoneForm] = useState(false);
  const [showWitnessForm, setShowWitnessForm] = useState(false);

  useEffect(() => { fetchCases(); }, [page]);

  const fetchCases = async () => {
    setLoading(true);
    try {
      const res = await caseService.getCases({ ...filters, page, limit: 15 });
      setCases(res.data.cases || []);
      setTotal(res.data.total || 0);
    } catch (e) { setError('Failed to fetch cases'); }
    finally { setLoading(false); }
  };

  const fetchDetail = async (id) => {
    setDetailLoading(true);
    try {
      const res = await caseService.getDetail(id);
      setCaseDetail(res.data);
      setActiveTab('overview');
    } catch (e) { setError('Failed to load case detail'); }
    finally { setDetailLoading(false); }
  };

  const handleCreate = async (e) => {
    e.preventDefault();
    if (!caseForm.title) { setError('Case title required'); return; }
    try {
      const res = await caseService.createCase(caseForm);
      setSuccess(`Case ${res.data.case.case_number} created!`);
      setShowCreateForm(false); setCaseForm({ title: '', district: '', priority: 'medium', description: '', complainantName: '', complainantPhone: '', firNumber: '' });
      fetchCases();
    } catch (err) { setError(err.response?.data?.message || 'Failed to create case'); }
  };

  const handleStatusChange = async (id, status) => {
    try {
      await caseService.updateStatus(id, status);
      setSuccess('Case status updated');
      fetchCases();
      if (caseDetail?.case?.id === id) fetchDetail(id);
    } catch (e) { setError('Failed to update status'); }
  };

  const handleDelete = async (id) => {
    if (!window.confirm('Archive this case?')) return;
    try {
      await caseService.deleteCase(id);
      setSuccess('Case archived'); fetchCases();
      if (caseDetail?.case?.id === id) setCaseDetail(null);
    } catch (e) { setError('Failed to archive'); }
  };

  const handleEvidenceUpload = async (e) => {
    const file = e.target.files?.[0];
    if (!file || !caseDetail) return;
    const formData = new FormData();
    formData.append('evidence', file);
    formData.append('description', 'Evidence file');
    formData.append('evidence_type', 'document');
    try {
      await caseService.uploadEvidence(caseDetail.case.id, formData);
      setSuccess('Evidence uploaded'); fetchDetail(caseDetail.case.id);
    } catch (e) { setError('Upload failed'); }
  };

  const handleAddTask = async (e) => {
    e.preventDefault();
    try {
      await caseService.addTask(caseDetail.case.id, taskForm);
      setSuccess('Task added'); setShowTaskForm(false); setTaskForm({ title: '', description: '', priority: 'medium', dueDate: '' });
      fetchDetail(caseDetail.case.id);
    } catch (err) { setError('Failed to add task'); }
  };

  const handleAddMilestone = async (e) => {
    e.preventDefault();
    try {
      await caseService.addMilestone(caseDetail.case.id, milestoneForm);
      setSuccess('Milestone added'); setShowMilestoneForm(false); setMilestoneForm({ title: '', description: '', targetDate: '' });
      fetchDetail(caseDetail.case.id);
    } catch (err) { setError('Failed to add milestone'); }
  };

  const handleAddWitness = async (e) => {
    e.preventDefault();
    try {
      await caseService.addWitness(caseDetail.case.id, witnessForm);
      setSuccess('Witness added'); setShowWitnessForm(false); setWitnessForm({ name: '', phone: '', address: '', statement: '' });
      fetchDetail(caseDetail.case.id);
    } catch (err) { setError('Failed to add witness'); }
  };

  const handleSubmitForApproval = async () => {
    if (!caseDetail?.case?.id) return;
    setSubmittingDoc(true);
    try {
      await documentService.submitDocument({
        documentType: 'Case',
        referenceID: caseDetail.case.id,
        comments: submitComment
      });
      setSuccess('Case submitted for approval');
      setShowSubmitModal(false);
      setSubmitComment('');
    } catch (e) {
      setError('Failed to submit for approval');
    } finally {
      setSubmittingDoc(false);
    }
  };

  const handleExportSummary = async () => {
    if (!caseDetail?.case?.id) return;
    try {
      const res = await caseService.exportCaseSummary(caseDetail.case.id);
      const url = window.URL.createObjectURL(new Blob([res.data]));
      const a = document.createElement('a');
      a.href = url;
      a.download = `Case_Summary_${caseDetail.case.case_number}.txt`;
      a.click();
      window.URL.revokeObjectURL(url);
    } catch (e) {
      setError('Failed to export summary report');
    }
  };

  const TAB_A = { padding: '10px 18px', backgroundColor: '#DC2626', color: '#fff', border: 'none', borderRadius: '6px 6px 0 0', cursor: 'pointer', fontWeight: 'bold', display: 'flex', alignItems: 'center', gap: 6 };
  const TAB_I = { padding: '10px 18px', backgroundColor: '#1F2937', color: '#9CA3AF', border: 'none', borderRadius: '6px 6px 0 0', cursor: 'pointer', display: 'flex', alignItems: 'center', gap: 6 };

  return (
    <div style={{ padding: 20, color: '#E0E0E0', fontFamily: '"Inter", sans-serif' }}>
      {/* Header */}
      <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: 20 }}>
        <div>
          <h1 style={{ fontSize: '1.8rem', fontWeight: 'bold', color: '#fff', margin: 0 }}>Case & Investigation Management</h1>
          <p style={{ color: '#9CA3AF', margin: '5px 0 0 0' }}>FIR management, evidence tracking, tasks, and milestones</p>
        </div>
        <div style={{ display: 'flex', gap: 10 }}>
          <button onClick={fetchCases} style={{ display: 'flex', alignItems: 'center', gap: 6, padding: '8px 14px', backgroundColor: '#1F2937', border: '1px solid #374151', borderRadius: 6, color: '#fff', cursor: 'pointer' }}><MdRefresh size={18} /></button>
          <button onClick={() => setShowCreateForm(!showCreateForm)} style={{ display: 'flex', alignItems: 'center', gap: 6, padding: '8px 16px', backgroundColor: '#DC2626', border: 'none', borderRadius: 6, color: '#fff', cursor: 'pointer', fontWeight: 'bold' }}><MdAdd size={18} /> New FIR / Case</button>
        </div>
      </div>

      {/* Alerts */}
      {error && <div style={{ backgroundColor: '#7F1D1D', borderRadius: 6, padding: '12px 16px', marginBottom: 16, color: '#FCA5A5', display: 'flex', justifyContent: 'space-between' }}>{error}<button onClick={() => setError('')} style={{ background: 'none', border: 'none', color: '#FCA5A5', cursor: 'pointer', fontSize: '1.2rem' }}>×</button></div>}
      {success && <div style={{ backgroundColor: '#064E3B', borderRadius: 6, padding: '12px 16px', marginBottom: 16, color: '#6EE7B7', display: 'flex', justifyContent: 'space-between' }}>{success}<button onClick={() => setSuccess('')} style={{ background: 'none', border: 'none', color: '#6EE7B7', cursor: 'pointer', fontSize: '1.2rem' }}>×</button></div>}

      {/* Stats */}
      <div style={{ display: 'grid', gridTemplateColumns: 'repeat(4, 1fr)', gap: 12, marginBottom: 20 }}>
        {[
          { label: 'Total', value: total, color: '#3B82F6' },
          { label: 'Open', value: cases.filter(c => c.status === 'open').length, color: '#F59E0B' },
          { label: 'Active', value: cases.filter(c => c.status === 'active').length, color: '#10B981' },
          { label: 'Closed', value: cases.filter(c => c.status === 'closed').length, color: '#6B7280' }
        ].map(s => (
          <div key={s.label} style={{ backgroundColor: '#111827', border: `1px solid ${s.color}30`, borderRadius: 8, padding: '14px 18px' }}>
            <div style={{ color: '#6B7280', fontSize: '0.75rem', textTransform: 'uppercase', letterSpacing: '0.1em' }}>{s.label} Cases</div>
            <div style={{ color: s.color, fontSize: '2rem', fontWeight: 'bold', marginTop: 4 }}>{s.value}</div>
          </div>
        ))}
      </div>

      {/* Create Form */}
      {showCreateForm && (
        <div style={{ backgroundColor: '#111827', borderRadius: 8, padding: 24, marginBottom: 20, border: '1px solid #374151' }}>
          <h3 style={{ margin: '0 0 20px 0', color: '#fff' }}>Register New FIR / Case</h3>
          <form onSubmit={handleCreate}>
            <div style={{ display: 'grid', gridTemplateColumns: 'repeat(3, 1fr)', gap: 16, marginBottom: 16 }}>
              {[
                { key: 'title', label: 'Case Title *', type: 'text', placeholder: 'Robbery at Bank...' },
                { key: 'district', label: 'District', type: 'text', placeholder: 'Lahore' },
                { key: 'firNumber', label: 'FIR Number', type: 'text', placeholder: 'FIR-2026-001' },
                { key: 'complainantName', label: 'Complainant Name', type: 'text', placeholder: 'Muhammad Ali' },
                { key: 'complainantPhone', label: 'Complainant Phone', type: 'text', placeholder: '0300-1234567' },
              ].map(f => (
                <div key={f.key}>
                  <label style={{ display: 'block', marginBottom: 6, color: '#9CA3AF', fontSize: '0.875rem' }}>{f.label}</label>
                  <input type={f.type} value={caseForm[f.key]} onChange={e => setCaseForm({ ...caseForm, [f.key]: e.target.value })} placeholder={f.placeholder} style={{ width: '100%', padding: '10px 14px', backgroundColor: '#1F2937', border: '1px solid #374151', borderRadius: 6, color: '#fff', boxSizing: 'border-box' }} />
                </div>
              ))}
              <div>
                <label style={{ display: 'block', marginBottom: 6, color: '#9CA3AF', fontSize: '0.875rem' }}>Priority</label>
                <select value={caseForm.priority} onChange={e => setCaseForm({ ...caseForm, priority: e.target.value })} style={{ width: '100%', padding: '10px 14px', backgroundColor: '#1F2937', border: '1px solid #374151', borderRadius: 6, color: '#fff', boxSizing: 'border-box' }}>
                  {PRIORITY_OPTIONS.map(p => <option key={p} value={p}>{p.toUpperCase()}</option>)}
                </select>
              </div>
            </div>
            <div style={{ marginBottom: 16 }}>
              <label style={{ display: 'block', marginBottom: 6, color: '#9CA3AF', fontSize: '0.875rem' }}>Description / Statement</label>
              <textarea value={caseForm.description} onChange={e => setCaseForm({ ...caseForm, description: e.target.value })} rows={4} placeholder="Describe the case in detail..." style={{ width: '100%', padding: '10px 14px', backgroundColor: '#1F2937', border: '1px solid #374151', borderRadius: 6, color: '#fff', resize: 'vertical', boxSizing: 'border-box' }} />
            </div>
            <div style={{ display: 'flex', gap: 10 }}>
              <button type="submit" style={{ padding: '10px 24px', backgroundColor: '#DC2626', color: '#fff', border: 'none', borderRadius: 6, cursor: 'pointer', fontWeight: 'bold' }}>Register Case</button>
              <button type="button" onClick={() => setShowCreateForm(false)} style={{ padding: '10px 24px', backgroundColor: '#374151', color: '#fff', border: 'none', borderRadius: 6, cursor: 'pointer' }}>Cancel</button>
            </div>
          </form>
        </div>
      )}

      <div style={{ display: 'grid', gridTemplateColumns: caseDetail ? '380px 1fr' : '1fr', gap: 20 }}>
        {/* Left: Cases List */}
        <div>
          {/* Filters */}
          <div style={{ display: 'flex', flexDirection: 'column', gap: 8, marginBottom: 12 }}>
            <div style={{ position: 'relative' }}>
              <MdSearch style={{ position: 'absolute', top: '50%', left: 10, transform: 'translateY(-50%)', color: '#6B7280' }} size={18} />
              <input value={filters.search} onChange={e => setFilters({ ...filters, search: e.target.value })} onKeyUp={e => e.key === 'Enter' && fetchCases()} placeholder="Search case number, title..." style={{ width: '100%', padding: '9px 14px 9px 34px', backgroundColor: '#1F2937', border: '1px solid #374151', borderRadius: 6, color: '#fff', boxSizing: 'border-box' }} />
            </div>
            <div style={{ display: 'flex', gap: 8 }}>
              <select value={filters.status} onChange={e => setFilters({ ...filters, status: e.target.value })} style={{ flex: 1, padding: '9px 14px', backgroundColor: '#1F2937', border: '1px solid #374151', borderRadius: 6, color: '#fff' }}>
                <option value="">All Status</option>
                {STATUS_OPTIONS.map(s => <option key={s} value={s}>{s.replace('_', ' ').toUpperCase()}</option>)}
              </select>
              <select value={filters.priority} onChange={e => setFilters({ ...filters, priority: e.target.value })} style={{ flex: 1, padding: '9px 14px', backgroundColor: '#1F2937', border: '1px solid #374151', borderRadius: 6, color: '#fff' }}>
                <option value="">All Priority</option>
                {PRIORITY_OPTIONS.map(p => <option key={p} value={p}>{p.toUpperCase()}</option>)}
              </select>
              <button onClick={fetchCases} style={{ padding: '9px 14px', backgroundColor: '#DC2626', border: 'none', borderRadius: 6, color: '#fff', cursor: 'pointer' }}>Go</button>
            </div>
          </div>

          {/* Cases */}
          {loading ? (
            <div style={{ textAlign: 'center', padding: '40px', color: '#6B7280' }}>Loading cases...</div>
          ) : cases.length === 0 ? (
            <div style={{ textAlign: 'center', padding: '60px', color: '#6B7280' }}>No cases found.</div>
          ) : (
            <div style={{ display: 'flex', flexDirection: 'column', gap: 8 }}>
              {cases.map(c => (
                <div key={c.case_id} onClick={() => { setSelectedCase(c); fetchDetail(c.case_id); }}
                  style={{ backgroundColor: caseDetail?.case?.id === c.case_id ? '#1F2937' : '#111827', borderRadius: 8, padding: 16, cursor: 'pointer', border: `1px solid ${caseDetail?.case?.id === c.case_id ? '#DC2626' : '#1F2937'}`, transition: 'all 0.2s' }}>
                  <div style={{ display: 'flex', justifyContent: 'space-between', marginBottom: 6 }}>
                    <span style={{ fontFamily: 'monospace', fontSize: '0.8rem', color: '#DC2626', fontWeight: 'bold' }}>{c.case_number}</span>
                    <Badge text={c.priority} color={PRIORITY_COLORS[c.priority] || '#6B7280'} />
                  </div>
                  <div style={{ fontWeight: 'bold', color: '#fff', marginBottom: 4, fontSize: '0.95rem' }}>{c.title}</div>
                  <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
                    <div style={{ color: '#9CA3AF', fontSize: '0.8rem' }}>{c.crime_district || 'N/A'} · {c.opened_at ? new Date(c.opened_at).toLocaleDateString() : 'N/A'}</div>
                    <Badge text={c.status} color={c.status === 'open' ? '#F59E0B' : c.status === 'active' ? '#10B981' : c.status === 'closed' ? '#6B7280' : '#3B82F6'} />
                  </div>
                </div>
              ))}
            </div>
          )}

          {/* Pagination */}
          {total > 15 && (
            <div style={{ display: 'flex', justifyContent: 'center', gap: 8, marginTop: 16 }}>
              <button disabled={page === 1} onClick={() => setPage(p => p - 1)} style={{ padding: '6px 12px', backgroundColor: '#1F2937', border: '1px solid #374151', borderRadius: 4, color: page === 1 ? '#6B7280' : '#fff', cursor: page === 1 ? 'not-allowed' : 'pointer' }}>Prev</button>
              <span style={{ padding: '6px 12px', color: '#9CA3AF' }}>{page}/{Math.ceil(total / 15)}</span>
              <button disabled={page >= Math.ceil(total / 15)} onClick={() => setPage(p => p + 1)} style={{ padding: '6px 12px', backgroundColor: '#1F2937', border: '1px solid #374151', borderRadius: 4, color: page >= Math.ceil(total / 15) ? '#6B7280' : '#fff', cursor: page >= Math.ceil(total / 15) ? 'not-allowed' : 'pointer' }}>Next</button>
            </div>
          )}
        </div>

        {/* Right: Case Detail */}
        {caseDetail && (
          <div>
            {detailLoading ? (
              <div style={{ textAlign: 'center', padding: '60px', color: '#6B7280' }}>Loading...</div>
            ) : (
              <div>
                {/* Case Header */}
                <div style={{ backgroundColor: '#111827', borderRadius: 8, padding: 20, marginBottom: 12, border: '1px solid #1F2937' }}>
                  <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'flex-start' }}>
                    <div>
                      <div style={{ fontFamily: 'monospace', color: '#DC2626', fontWeight: 'bold', marginBottom: 4 }}>{caseDetail.case?.case_number}</div>
                      <h2 style={{ color: '#fff', margin: '0 0 8px 0' }}>{caseDetail.case?.title}</h2>
                      <div style={{ display: 'flex', gap: 8, flexWrap: 'wrap' }}>
                        <Badge text={caseDetail.case?.status} color={caseDetail.case?.status === 'open' ? '#F59E0B' : '#10B981'} />
                        <Badge text={caseDetail.case?.priority} color={PRIORITY_COLORS[caseDetail.case?.priority] || '#6B7280'} />
                        {caseDetail.case?.fir_number && <Badge text={`FIR: ${caseDetail.case.fir_number}`} color="#3B82F6" />}
                      </div>
                    </div>
                    <div style={{ display: 'flex', gap: 6 }}>
                      <button onClick={handleExportSummary} style={{ padding: '6px 10px', backgroundColor: '#10B981', border: 'none', borderRadius: 4, color: '#fff', cursor: 'pointer', display: 'flex', alignItems: 'center', gap: 4, fontSize: '0.8rem', fontWeight: 'bold' }}>
                        <MdDownload size={16} /> Summary Report
                      </button>
                      {['officer', 'analyst'].includes(user?.role) && (
                        <button onClick={() => setShowSubmitModal(true)} style={{ padding: '6px 10px', backgroundColor: '#3B82F6', border: 'none', borderRadius: 4, color: '#fff', cursor: 'pointer', display: 'flex', alignItems: 'center', gap: 4, fontSize: '0.8rem', fontWeight: 'bold' }}>
                          <MdCheckCircle size={16} /> Submit for Approval
                        </button>
                      )}
                      <select defaultValue="" onChange={e => handleStatusChange(caseDetail.case.id, e.target.value)} style={{ padding: '6px 10px', backgroundColor: '#1F2937', border: '1px solid #374151', borderRadius: 4, color: '#fff', fontSize: '0.8rem' }}>
                        <option value="" disabled>Change Status</option>
                        {STATUS_OPTIONS.map(s => <option key={s} value={s}>{s.replace('_', ' ').toUpperCase()}</option>)}
                      </select>
                      <button onClick={() => handleDelete(caseDetail.case.id)} style={{ padding: '6px 10px', backgroundColor: '#7F1D1D', border: '1px solid #DC2626', borderRadius: 4, color: '#EF4444', cursor: 'pointer' }}><MdDelete size={16} /></button>
                    </div>
                  </div>
                  <div style={{ display: 'grid', gridTemplateColumns: 'repeat(3, 1fr)', gap: 12, marginTop: 16 }}>
                    {[
                      ['Officer', caseDetail.case?.officer_name || 'N/A'],
                      ['Complainant', caseDetail.case?.complainant_name || 'N/A'],
                      ['Phone', caseDetail.case?.complainant_phone || 'N/A'],
                      ['Opened', caseDetail.case?.opened_at ? new Date(caseDetail.case.opened_at).toLocaleDateString() : 'N/A'],
                      ['Crime Type', caseDetail.case?.crime_type || 'N/A'],
                      ['District', caseDetail.case?.crime_district || 'N/A']
                    ].map(([k, v]) => (
                      <div key={k}><div style={{ color: '#6B7280', fontSize: '0.75rem' }}>{k}</div><div style={{ color: '#fff', fontSize: '0.875rem' }}>{v}</div></div>
                    ))}
                  </div>
                  {caseDetail.case?.description && <div style={{ marginTop: 12, padding: '10px 14px', backgroundColor: '#1F2937', borderRadius: 6, color: '#D1D5DB', borderLeft: '3px solid #DC2626', fontSize: '0.875rem' }}>{caseDetail.case.description}</div>}
                </div>

                {/* Tabs */}
                <div style={{ display: 'flex', gap: 2, borderBottom: '1px solid #374151', marginBottom: 0 }}>
                  {[
                    { key: 'overview', label: 'Timeline', icon: <MdTimeline /> },
                    { key: 'evidence', label: 'Evidence', icon: <MdAttachFile /> },
                    { key: 'tasks', label: `Tasks (${caseDetail.tasks?.length || 0})`, icon: <MdTask /> },
                    { key: 'milestones', label: `Milestones (${caseDetail.milestones?.length || 0})`, icon: <MdFlag /> },
                    { key: 'witnesses', label: `Witnesses (${caseDetail.witnesses?.length || 0})`, icon: <MdPerson /> },
                  ].map(t => (
                    <button key={t.key} onClick={() => setActiveTab(t.key)} style={activeTab === t.key ? TAB_A : TAB_I}>{t.icon} {t.label}</button>
                  ))}
                </div>

                <div style={{ backgroundColor: '#111827', borderRadius: '0 8px 8px 8px', padding: 20, border: '1px solid #1F2937' }}>
                  {/* Timeline Tab */}
                  {activeTab === 'overview' && (
                    <div>
                      <h4 style={{ color: '#fff', marginTop: 0 }}>Activity Timeline</h4>
                      {(caseDetail.timeline || []).length === 0 && <div style={{ color: '#6B7280' }}>No events yet.</div>}
                      {(caseDetail.timeline || []).map((t, i) => (
                        <div key={i} style={{ display: 'flex', gap: 12, marginBottom: 16 }}>
                          <div style={{ display: 'flex', flexDirection: 'column', alignItems: 'center' }}>
                            <div style={{ width: 10, height: 10, borderRadius: '50%', backgroundColor: '#DC2626', flexShrink: 0 }} />
                            {i < (caseDetail.timeline?.length || 0) - 1 && <div style={{ width: 1, flex: 1, backgroundColor: '#374151', margin: '4px 0' }} />}
                          </div>
                          <div style={{ flex: 1, paddingBottom: 12 }}>
                            <div style={{ color: '#fff', fontWeight: 'bold', fontSize: '0.875rem' }}>{t.event_type?.replace('_', ' ').toUpperCase()}</div>
                            <div style={{ color: '#D1D5DB', fontSize: '0.875rem', margin: '4px 0' }}>{t.description}</div>
                            <div style={{ color: '#6B7280', fontSize: '0.75rem' }}>{t.created_by_name} · {t.event_date ? new Date(t.event_date).toLocaleString() : 'N/A'}</div>
                          </div>
                        </div>
                      ))}
                    </div>
                  )}

                  {/* Evidence Tab */}
                  {activeTab === 'evidence' && (
                    <div>
                      <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: 16 }}>
                        <h4 style={{ color: '#fff', margin: 0 }}>Evidence ({caseDetail.evidence?.length || 0})</h4>
                        <div>
                          <input ref={evidenceRef} type="file" style={{ display: 'none' }} onChange={handleEvidenceUpload} />
                          <button onClick={() => evidenceRef.current?.click()} style={{ display: 'flex', alignItems: 'center', gap: 6, padding: '8px 16px', backgroundColor: '#1F2937', border: '1px solid #374151', borderRadius: 6, color: '#fff', cursor: 'pointer' }}><MdAttachFile size={16} /> Upload Evidence</button>
                        </div>
                      </div>
                      {(caseDetail.evidence || []).length === 0 && <div style={{ color: '#6B7280', textAlign: 'center', padding: '30px 0' }}>No evidence uploaded yet.</div>}
                      <div style={{ display: 'flex', flexDirection: 'column', gap: 8 }}>
                        {(caseDetail.evidence || []).map((ev, i) => (
                          <div key={i} style={{ backgroundColor: '#1F2937', borderRadius: 8, padding: 12, display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
                            <div>
                              <div style={{ color: '#fff', fontWeight: 'bold', fontSize: '0.875rem' }}>{ev.file_name}</div>
                              <div style={{ color: '#9CA3AF', fontSize: '0.75rem' }}>{ev.evidence_type} · {ev.uploaded_at ? new Date(ev.uploaded_at).toLocaleDateString() : 'N/A'}</div>
                              {ev.description && <div style={{ color: '#D1D5DB', fontSize: '0.8rem', marginTop: 4 }}>{ev.description}</div>}
                            </div>
                            <a href={`http://localhost:5000${ev.file_path}`} target="_blank" rel="noreferrer" style={{ padding: '6px 12px', backgroundColor: '#374151', borderRadius: 4, color: '#3B82F6', textDecoration: 'none', fontSize: '0.8rem' }}>View</a>
                          </div>
                        ))}
                      </div>
                    </div>
                  )}

                  {/* Tasks Tab */}
                  {activeTab === 'tasks' && (
                    <div>
                      <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: 16 }}>
                        <h4 style={{ color: '#fff', margin: 0 }}>Tasks</h4>
                        <button onClick={() => setShowTaskForm(!showTaskForm)} style={{ display: 'flex', alignItems: 'center', gap: 6, padding: '8px 14px', backgroundColor: '#DC2626', border: 'none', borderRadius: 6, color: '#fff', cursor: 'pointer', fontWeight: 'bold', fontSize: '0.875rem' }}><MdAdd size={16} /> Add Task</button>
                      </div>
                      {showTaskForm && (
                        <form onSubmit={handleAddTask} style={{ backgroundColor: '#1F2937', borderRadius: 8, padding: 16, marginBottom: 16 }}>
                          <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: 12, marginBottom: 12 }}>
                            <div>
                              <label style={{ display: 'block', marginBottom: 4, color: '#9CA3AF', fontSize: '0.8rem' }}>Title *</label>
                              <input value={taskForm.title} onChange={e => setTaskForm({ ...taskForm, title: e.target.value })} style={{ width: '100%', padding: '8px 12px', backgroundColor: '#111827', border: '1px solid #374151', borderRadius: 4, color: '#fff', boxSizing: 'border-box' }} />
                            </div>
                            <div>
                              <label style={{ display: 'block', marginBottom: 4, color: '#9CA3AF', fontSize: '0.8rem' }}>Due Date</label>
                              <input type="date" value={taskForm.dueDate} onChange={e => setTaskForm({ ...taskForm, dueDate: e.target.value })} style={{ width: '100%', padding: '8px 12px', backgroundColor: '#111827', border: '1px solid #374151', borderRadius: 4, color: '#fff', boxSizing: 'border-box' }} />
                            </div>
                          </div>
                          <div style={{ display: 'flex', gap: 8 }}>
                            <button type="submit" style={{ padding: '8px 16px', backgroundColor: '#DC2626', border: 'none', borderRadius: 4, color: '#fff', cursor: 'pointer' }}>Add</button>
                            <button type="button" onClick={() => setShowTaskForm(false)} style={{ padding: '8px 16px', backgroundColor: '#374151', border: 'none', borderRadius: 4, color: '#fff', cursor: 'pointer' }}>Cancel</button>
                          </div>
                        </form>
                      )}
                      {(caseDetail.tasks || []).length === 0 && !showTaskForm && <div style={{ color: '#6B7280', textAlign: 'center', padding: '30px 0' }}>No tasks yet.</div>}
                      {(caseDetail.tasks || []).map((t, i) => (
                        <div key={i} style={{ backgroundColor: '#1F2937', borderRadius: 8, padding: 12, marginBottom: 8, display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
                          <div>
                            <div style={{ color: '#fff', fontWeight: 'bold', fontSize: '0.875rem' }}>{t.title}</div>
                            <div style={{ color: '#9CA3AF', fontSize: '0.75rem' }}>Assigned: {t.assigned_to_name || 'Unassigned'} · Due: {t.due_date ? new Date(t.due_date).toLocaleDateString() : 'N/A'}</div>
                          </div>
                          <Badge text={t.status} color={t.status === 'completed' ? '#10B981' : t.status === 'in_progress' ? '#3B82F6' : '#F59E0B'} />
                        </div>
                      ))}
                    </div>
                  )}

                  {/* Milestones Tab */}
                  {activeTab === 'milestones' && (
                    <div>
                      <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: 16 }}>
                        <h4 style={{ color: '#fff', margin: 0 }}>Milestones</h4>
                        <button onClick={() => setShowMilestoneForm(!showMilestoneForm)} style={{ display: 'flex', alignItems: 'center', gap: 6, padding: '8px 14px', backgroundColor: '#DC2626', border: 'none', borderRadius: 6, color: '#fff', cursor: 'pointer', fontWeight: 'bold', fontSize: '0.875rem' }}><MdAdd size={16} /> Add Milestone</button>
                      </div>
                      {showMilestoneForm && (
                        <form onSubmit={handleAddMilestone} style={{ backgroundColor: '#1F2937', borderRadius: 8, padding: 16, marginBottom: 16 }}>
                          <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: 12, marginBottom: 12 }}>
                            <div>
                              <label style={{ display: 'block', marginBottom: 4, color: '#9CA3AF', fontSize: '0.8rem' }}>Title *</label>
                              <input value={milestoneForm.title} onChange={e => setMilestoneForm({ ...milestoneForm, title: e.target.value })} style={{ width: '100%', padding: '8px 12px', backgroundColor: '#111827', border: '1px solid #374151', borderRadius: 4, color: '#fff', boxSizing: 'border-box' }} />
                            </div>
                            <div>
                              <label style={{ display: 'block', marginBottom: 4, color: '#9CA3AF', fontSize: '0.8rem' }}>Target Date</label>
                              <input type="date" value={milestoneForm.targetDate} onChange={e => setMilestoneForm({ ...milestoneForm, targetDate: e.target.value })} style={{ width: '100%', padding: '8px 12px', backgroundColor: '#111827', border: '1px solid #374151', borderRadius: 4, color: '#fff', boxSizing: 'border-box' }} />
                            </div>
                          </div>
                          <div style={{ display: 'flex', gap: 8 }}>
                            <button type="submit" style={{ padding: '8px 16px', backgroundColor: '#DC2626', border: 'none', borderRadius: 4, color: '#fff', cursor: 'pointer' }}>Add</button>
                            <button type="button" onClick={() => setShowMilestoneForm(false)} style={{ padding: '8px 16px', backgroundColor: '#374151', border: 'none', borderRadius: 4, color: '#fff', cursor: 'pointer' }}>Cancel</button>
                          </div>
                        </form>
                      )}
                      {(caseDetail.milestones || []).length === 0 && !showMilestoneForm && <div style={{ color: '#6B7280', textAlign: 'center', padding: '30px 0' }}>No milestones set.</div>}
                      {(caseDetail.milestones || []).map((m, i) => (
                        <div key={i} style={{ backgroundColor: '#1F2937', borderRadius: 8, padding: 12, marginBottom: 8, display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
                          <div>
                            <div style={{ color: '#fff', fontWeight: 'bold', fontSize: '0.875rem' }}>{m.title}</div>
                            <div style={{ color: '#9CA3AF', fontSize: '0.75rem' }}>Target: {m.target_date ? new Date(m.target_date).toLocaleDateString() : 'N/A'}</div>
                          </div>
                          <Badge text={m.status} color={m.status === 'completed' ? '#10B981' : '#F59E0B'} />
                        </div>
                      ))}
                    </div>
                  )}

                  {/* Witnesses Tab */}
                  {activeTab === 'witnesses' && (
                    <div>
                      <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: 16 }}>
                        <h4 style={{ color: '#fff', margin: 0 }}>Witnesses</h4>
                        <button onClick={() => setShowWitnessForm(!showWitnessForm)} style={{ display: 'flex', alignItems: 'center', gap: 6, padding: '8px 14px', backgroundColor: '#DC2626', border: 'none', borderRadius: 6, color: '#fff', cursor: 'pointer', fontWeight: 'bold', fontSize: '0.875rem' }}><MdAdd size={16} /> Add Witness</button>
                      </div>
                      {showWitnessForm && (
                        <form onSubmit={handleAddWitness} style={{ backgroundColor: '#1F2937', borderRadius: 8, padding: 16, marginBottom: 16 }}>
                          <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: 12, marginBottom: 12 }}>
                            {[{ key: 'name', label: 'Name *' }, { key: 'phone', label: 'Phone' }, { key: 'address', label: 'Address' }].map(f => (
                              <div key={f.key}>
                                <label style={{ display: 'block', marginBottom: 4, color: '#9CA3AF', fontSize: '0.8rem' }}>{f.label}</label>
                                <input value={witnessForm[f.key]} onChange={e => setWitnessForm({ ...witnessForm, [f.key]: e.target.value })} style={{ width: '100%', padding: '8px 12px', backgroundColor: '#111827', border: '1px solid #374151', borderRadius: 4, color: '#fff', boxSizing: 'border-box' }} />
                              </div>
                            ))}
                          </div>
                          <div style={{ marginBottom: 12 }}>
                            <label style={{ display: 'block', marginBottom: 4, color: '#9CA3AF', fontSize: '0.8rem' }}>Statement</label>
                            <textarea value={witnessForm.statement} onChange={e => setWitnessForm({ ...witnessForm, statement: e.target.value })} rows={3} style={{ width: '100%', padding: '8px 12px', backgroundColor: '#111827', border: '1px solid #374151', borderRadius: 4, color: '#fff', resize: 'vertical', boxSizing: 'border-box' }} />
                          </div>
                          <div style={{ display: 'flex', gap: 8 }}>
                            <button type="submit" style={{ padding: '8px 16px', backgroundColor: '#DC2626', border: 'none', borderRadius: 4, color: '#fff', cursor: 'pointer' }}>Add</button>
                            <button type="button" onClick={() => setShowWitnessForm(false)} style={{ padding: '8px 16px', backgroundColor: '#374151', border: 'none', borderRadius: 4, color: '#fff', cursor: 'pointer' }}>Cancel</button>
                          </div>
                        </form>
                      )}
                      {(caseDetail.witnesses || []).length === 0 && !showWitnessForm && <div style={{ color: '#6B7280', textAlign: 'center', padding: '30px 0' }}>No witnesses recorded.</div>}
                      {(caseDetail.witnesses || []).map((w, i) => (
                        <div key={i} style={{ backgroundColor: '#1F2937', borderRadius: 8, padding: 12, marginBottom: 8 }}>
                          <div style={{ display: 'flex', justifyContent: 'space-between', marginBottom: 4 }}>
                            <div style={{ color: '#fff', fontWeight: 'bold' }}>{w.name}</div>
                            <div style={{ color: '#9CA3AF', fontSize: '0.8rem' }}>{w.phone}</div>
                          </div>
                          {w.address && <div style={{ color: '#9CA3AF', fontSize: '0.8rem', marginBottom: 4 }}>{w.address}</div>}
                          {w.statement && <div style={{ color: '#D1D5DB', fontSize: '0.875rem', padding: '8px 12px', backgroundColor: '#111827', borderRadius: 4, borderLeft: '3px solid #3B82F6' }}>{w.statement}</div>}
                        </div>
                      ))}
                    </div>
                  )}
                </div>
              </div>
            )}
            
            {showSubmitModal && (
              <div style={{ position: 'fixed', top: 0, left: 0, right: 0, bottom: 0, backgroundColor: 'rgba(0,0,0,0.7)', display: 'flex', alignItems: 'center', justifyContent: 'center', zIndex: 1000 }}>
                <div style={{ backgroundColor: '#1F2937', borderRadius: 8, padding: 24, width: '100%', maxWidth: 500, border: '1px solid #374151', boxShadow: '0 10px 25px rgba(0,0,0,0.5)' }}>
                  <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: 20 }}>
                    <h3 style={{ margin: 0, color: '#fff', display: 'flex', alignItems: 'center', gap: 8 }}>
                      <MdCheckCircle color="#3B82F6" /> Submit for Approval
                    </h3>
                    <button onClick={() => setShowSubmitModal(false)} style={{ background: 'none', border: 'none', color: '#9CA3AF', cursor: 'pointer' }}><MdClose size={24} /></button>
                  </div>
                  
                  <p style={{ color: '#D1D5DB', marginBottom: 16, fontSize: '0.95rem' }}>
                    You are about to submit case <strong style={{ color: '#fff' }}>{caseDetail?.case?.case_number}</strong> for approval.
                  </p>
                  
                  <div style={{ marginBottom: 20 }}>
                    <label style={{ display: 'flex', alignItems: 'center', gap: 6, marginBottom: 8, color: '#9CA3AF', fontSize: '0.875rem' }}>
                      <MdMessage size={16} /> Optional Comment
                    </label>
                    <textarea 
                      value={submitComment} 
                      onChange={(e) => setSubmitComment(e.target.value)}
                      placeholder="Add any notes for the reviewer..."
                      rows={4}
                      style={{ width: '100%', padding: '10px 14px', backgroundColor: '#111827', border: '1px solid #374151', borderRadius: 6, color: '#fff', resize: 'vertical', boxSizing: 'border-box' }}
                    />
                  </div>
                  
                  <div style={{ display: 'flex', gap: 10, justifyContent: 'flex-end' }}>
                    <button 
                      onClick={() => setShowSubmitModal(false)} 
                      disabled={submittingDoc}
                      style={{ padding: '10px 16px', backgroundColor: '#374151', color: '#fff', border: 'none', borderRadius: 6, cursor: 'pointer', fontWeight: '500' }}
                    >
                      Cancel
                    </button>
                    <button 
                      onClick={handleSubmitForApproval}
                      disabled={submittingDoc}
                      style={{ padding: '10px 24px', backgroundColor: '#3B82F6', color: '#fff', border: 'none', borderRadius: 6, cursor: submittingDoc ? 'not-allowed' : 'pointer', fontWeight: 'bold' }}
                    >
                      {submittingDoc ? 'Submitting...' : 'Confirm Submission'}
                    </button>
                  </div>
                </div>
              </div>
            )}
          </div>
        )}
      </div>
    </div>
  );
};

export default CaseInvestigation;
