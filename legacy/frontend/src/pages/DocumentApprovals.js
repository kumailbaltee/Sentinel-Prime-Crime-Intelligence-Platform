import React, { useState, useEffect } from 'react';
import { documentService } from '../services/api';
import { MdCheckCircle, MdCancel, MdRefresh, MdMessage, MdClose } from 'react-icons/md';

const Badge = ({ text, color }) => (
  <span style={{ padding: '3px 8px', borderRadius: 12, fontSize: '0.75rem', fontWeight: 'bold', backgroundColor: color + '20', color }}>
    {text?.toUpperCase()?.replace('_', ' ')}
  </span>
);

const DocumentApprovals = () => {
  const [documents, setDocuments] = useState([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const [success, setSuccess] = useState('');

  // Modal state
  const [showModal, setShowModal] = useState(false);
  const [selectedDoc, setSelectedDoc] = useState(null);
  const [actionType, setActionType] = useState(''); // 'approved' or 'rejected'
  const [comments, setComments] = useState('');
  const [submitting, setSubmitting] = useState(false);

  useEffect(() => {
    fetchPending();
  }, []);

  const fetchPending = async () => {
    setLoading(true);
    try {
      const res = await documentService.getPending();
      setDocuments(res.data.documents || []);
    } catch (e) {
      setError('Failed to fetch pending documents');
    } finally {
      setLoading(false);
    }
  };

  const openModal = (doc, type) => {
    setSelectedDoc(doc);
    setActionType(type);
    setComments('');
    setShowModal(true);
  };

  const closeModal = () => {
    setShowModal(false);
    setSelectedDoc(null);
    setActionType('');
    setComments('');
  };

  const handleAction = async () => {
    if (!selectedDoc) return;
    setSubmitting(true);
    try {
      await documentService.reviewDocument(selectedDoc.id, {
        status: actionType,
        comments
      });
      setSuccess(`Document successfully ${actionType}`);
      closeModal();
      fetchPending();
    } catch (e) {
      setError(`Failed to ${actionType} document`);
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <div style={{ padding: 20, color: '#E0E0E0', fontFamily: '"Inter", sans-serif' }}>
      <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: 20 }}>
        <div>
          <h1 style={{ fontSize: '1.8rem', fontWeight: 'bold', color: '#fff', margin: 0 }}>Document Approvals</h1>
          <p style={{ color: '#9CA3AF', margin: '5px 0 0 0' }}>Review and approve pending documents and cases</p>
        </div>
        <button onClick={fetchPending} style={{ display: 'flex', alignItems: 'center', gap: 6, padding: '8px 14px', backgroundColor: '#1F2937', border: '1px solid #374151', borderRadius: 6, color: '#fff', cursor: 'pointer' }}>
          <MdRefresh size={18} /> Refresh
        </button>
      </div>

      {error && (
        <div style={{ backgroundColor: '#7F1D1D', borderRadius: 6, padding: '12px 16px', marginBottom: 16, color: '#FCA5A5', display: 'flex', justifyContent: 'space-between' }}>
          {error}
          <button onClick={() => setError('')} style={{ background: 'none', border: 'none', color: '#FCA5A5', cursor: 'pointer', fontSize: '1.2rem' }}>×</button>
        </div>
      )}
      
      {success && (
        <div style={{ backgroundColor: '#064E3B', borderRadius: 6, padding: '12px 16px', marginBottom: 16, color: '#6EE7B7', display: 'flex', justifyContent: 'space-between' }}>
          {success}
          <button onClick={() => setSuccess('')} style={{ background: 'none', border: 'none', color: '#6EE7B7', cursor: 'pointer', fontSize: '1.2rem' }}>×</button>
        </div>
      )}

      <div style={{ backgroundColor: '#111827', borderRadius: 8, padding: 20, border: '1px solid #1F2937' }}>
        {loading ? (
          <div style={{ textAlign: 'center', padding: '40px', color: '#6B7280' }}>Loading pending documents...</div>
        ) : documents.length === 0 ? (
          <div style={{ textAlign: 'center', padding: '60px', color: '#6B7280' }}>No pending approvals found.</div>
        ) : (
          <div style={{ overflowX: 'auto' }}>
            <table style={{ width: '100%', borderCollapse: 'collapse' }}>
              <thead>
                <tr style={{ borderBottom: '1px solid #374151', textAlign: 'left', color: '#9CA3AF', fontSize: '0.85rem' }}>
                  <th style={{ padding: '12px 16px', fontWeight: '600' }}>TYPE</th>
                  <th style={{ padding: '12px 16px', fontWeight: '600' }}>REFERENCE ID</th>
                  <th style={{ padding: '12px 16px', fontWeight: '600' }}>SUBMITTED AT</th>
                  <th style={{ padding: '12px 16px', fontWeight: '600' }}>STATUS</th>
                  <th style={{ padding: '12px 16px', fontWeight: '600', textAlign: 'right' }}>ACTIONS</th>
                </tr>
              </thead>
              <tbody>
                {documents.map(doc => (
                  <tr key={doc.id} style={{ borderBottom: '1px solid #1F2937', transition: 'background-color 0.2s' }}>
                    <td style={{ padding: '16px', color: '#fff', fontWeight: '500' }}>{doc.document_type}</td>
                    <td style={{ padding: '16px', fontFamily: 'monospace', color: '#3B82F6' }}>{doc.reference_id}</td>
                    <td style={{ padding: '16px', color: '#D1D5DB', fontSize: '0.9rem' }}>
                      {new Date(doc.createdAt || doc.submitted_at || Date.now()).toLocaleString()}
                    </td>
                    <td style={{ padding: '16px' }}>
                      <Badge text={doc.status} color="#F59E0B" />
                    </td>
                    <td style={{ padding: '16px', textAlign: 'right' }}>
                      <div style={{ display: 'flex', gap: 8, justifyContent: 'flex-end' }}>
                        <button 
                          onClick={() => openModal(doc, 'approved')}
                          style={{ padding: '6px 12px', backgroundColor: '#10B981', border: 'none', borderRadius: 4, color: '#fff', cursor: 'pointer', display: 'flex', alignItems: 'center', gap: 4, fontSize: '0.8rem', fontWeight: 'bold' }}
                        >
                          <MdCheckCircle /> Approve
                        </button>
                        <button 
                          onClick={() => openModal(doc, 'rejected')}
                          style={{ padding: '6px 12px', backgroundColor: '#DC2626', border: 'none', borderRadius: 4, color: '#fff', cursor: 'pointer', display: 'flex', alignItems: 'center', gap: 4, fontSize: '0.8rem', fontWeight: 'bold' }}
                        >
                          <MdCancel /> Reject
                        </button>
                      </div>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </div>

      {/* Review Modal */}
      {showModal && (
        <div style={{ position: 'fixed', top: 0, left: 0, right: 0, bottom: 0, backgroundColor: 'rgba(0,0,0,0.7)', display: 'flex', alignItems: 'center', justifyContent: 'center', zIndex: 1000 }}>
          <div style={{ backgroundColor: '#1F2937', borderRadius: 8, padding: 24, width: '100%', maxWidth: 500, border: '1px solid #374151', boxShadow: '0 10px 25px rgba(0,0,0,0.5)' }}>
            <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: 20 }}>
              <h3 style={{ margin: 0, color: '#fff', display: 'flex', alignItems: 'center', gap: 8 }}>
                {actionType === 'approved' ? <MdCheckCircle color="#10B981" /> : <MdCancel color="#DC2626" />}
                Confirm {actionType === 'approved' ? 'Approval' : 'Rejection'}
              </h3>
              <button onClick={closeModal} style={{ background: 'none', border: 'none', color: '#9CA3AF', cursor: 'pointer' }}><MdClose size={24} /></button>
            </div>
            
            <p style={{ color: '#D1D5DB', marginBottom: 16, fontSize: '0.95rem' }}>
              You are about to {actionType === 'approved' ? 'approve' : 'reject'} the document <strong style={{ color: '#fff' }}>{selectedDoc?.reference_id}</strong> ({selectedDoc?.document_type}).
            </p>
            
            <div style={{ marginBottom: 20 }}>
              <label style={{ display: 'flex', alignItems: 'center', gap: 6, marginBottom: 8, color: '#9CA3AF', fontSize: '0.875rem' }}>
                <MdMessage size={16} /> Optional Comment
              </label>
              <textarea 
                value={comments} 
                onChange={(e) => setComments(e.target.value)}
                placeholder={`Add a reason for ${actionType === 'approved' ? 'approval' : 'rejection'}...`}
                rows={4}
                style={{ width: '100%', padding: '10px 14px', backgroundColor: '#111827', border: '1px solid #374151', borderRadius: 6, color: '#fff', resize: 'vertical', boxSizing: 'border-box' }}
              />
            </div>
            
            <div style={{ display: 'flex', gap: 10, justifyContent: 'flex-end' }}>
              <button 
                onClick={closeModal} 
                disabled={submitting}
                style={{ padding: '10px 16px', backgroundColor: '#374151', color: '#fff', border: 'none', borderRadius: 6, cursor: 'pointer', fontWeight: '500' }}
              >
                Cancel
              </button>
              <button 
                onClick={handleAction}
                disabled={submitting}
                style={{ padding: '10px 24px', backgroundColor: actionType === 'approved' ? '#10B981' : '#DC2626', color: '#fff', border: 'none', borderRadius: 6, cursor: submitting ? 'not-allowed' : 'pointer', fontWeight: 'bold' }}
              >
                {submitting ? 'Processing...' : `Confirm ${actionType === 'approved' ? 'Approval' : 'Rejection'}`}
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
};

export default DocumentApprovals;
