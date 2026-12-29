import React, { useState, useEffect } from 'react';
import { authService } from '../services/api';

const styles = {
  container: { padding: '2rem', color: '#E0E0E0', backgroundColor: '#0B0D17', minHeight: '100vh', fontFamily: '"Inter", sans-serif' },
  header: { borderBottom: '1px solid #1F2937', paddingBottom: '1rem', marginBottom: '2rem' },
  title: { fontSize: '1.8rem', fontWeight: 'bold', margin: 0, color: '#FFFFFF' },
  subtitle: { color: '#9CA3AF', margin: '0.5rem 0 0 0' },
  filters: { display: 'flex', gap: '1rem', marginBottom: '1.5rem' },
  input: { padding: '0.5rem 1rem', borderRadius: '4px', border: '1px solid #374151', backgroundColor: '#111827', color: '#FFF' },
  button: { padding: '0.5rem 1rem', borderRadius: '4px', border: 'none', backgroundColor: '#3B82F6', color: '#FFF', cursor: 'pointer', fontWeight: 'bold' },
  table: { width: '100%', borderCollapse: 'collapse', backgroundColor: '#111827', borderRadius: '8px', overflow: 'hidden' },
  th: { padding: '1rem', textAlign: 'left', backgroundColor: '#1F2937', color: '#9CA3AF', fontWeight: 'bold', borderBottom: '1px solid #374151' },
  td: { padding: '1rem', borderBottom: '1px solid #1F2937', color: '#D1D5DB' },
  pagination: { display: 'flex', justifyContent: 'center', alignItems: 'center', marginTop: '2rem', gap: '1rem' },
  pageButton: { padding: '0.5rem 1rem', backgroundColor: '#1F2937', color: '#FFF', border: '1px solid #374151', borderRadius: '4px', cursor: 'pointer' },
  actionBadge: { padding: '0.2rem 0.5rem', borderRadius: '12px', fontSize: '0.8rem', fontWeight: 'bold' }
};

const getActionColor = (action) => {
  if (action.includes('SUCCESS') || action === 'REGISTER' || action === 'VERIFY_OTP') return '#10B981';
  if (action.includes('FAILED') || action === 'LOGOUT') return '#EF4444';
  if (action.includes('INITIATED') || action.includes('REQUESTED')) return '#F59E0B';
  return '#3B82F6';
};

const AuditLogDashboard = () => {
  const [logs, setLogs] = useState([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  
  const [page, setPage] = useState(1);
  const [totalPages, setTotalPages] = useState(1);
  const [filterUserId, setFilterUserId] = useState('');
  const [filterAction, setFilterAction] = useState('');

  const fetchLogs = async () => {
    setLoading(true);
    try {
      const res = await authService.getAuditLogs({ page, limit: 15, user_id: filterUserId, action: filterAction });
      if (res.data.success) {
        setLogs(res.data.data);
        setTotalPages(res.data.pages);
      }
    } catch (err) {
      setError(err.response?.data?.message || 'Failed to fetch audit logs');
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    fetchLogs();
  }, [page]);

  const handleFilter = () => {
    setPage(1);
    fetchLogs();
  };

  return (
    <div style={styles.container}>
      <div style={styles.header}>
        <h1 style={styles.title}>Audit Logs</h1>
        <p style={styles.subtitle}>System-wide activity and security events tracking.</p>
      </div>

      <div style={styles.filters}>
        <input 
          style={styles.input} 
          placeholder="User ID" 
          value={filterUserId} 
          onChange={e => setFilterUserId(e.target.value)} 
        />
        <input 
          style={styles.input} 
          placeholder="Action (e.g. LOGIN_SUCCESS)" 
          value={filterAction} 
          onChange={e => setFilterAction(e.target.value)} 
        />
        <button style={styles.button} onClick={handleFilter}>Filter Logs</button>
      </div>

      {error && <div style={{color: '#EF4444', marginBottom: '1rem'}}>{error}</div>}

      <div style={{overflowX: 'auto'}}>
        <table style={styles.table}>
          <thead>
            <tr>
              <th style={styles.th}>Timestamp</th>
              <th style={styles.th}>User ID</th>
              <th style={styles.th}>Action</th>
              <th style={styles.th}>Table Name</th>
              <th style={styles.th}>Record ID</th>
              <th style={styles.th}>IP Address</th>
            </tr>
          </thead>
          <tbody>
            {loading ? (
              <tr><td colSpan="6" style={{textAlign: 'center', padding: '2rem'}}>Loading logs...</td></tr>
            ) : logs.length === 0 ? (
              <tr><td colSpan="6" style={{textAlign: 'center', padding: '2rem'}}>No audit logs found.</td></tr>
            ) : (
              logs.map(log => (
                <tr key={log.id}>
                  <td style={styles.td}>{new Date(log.timestamp).toLocaleString()}</td>
                  <td style={styles.td}>{log.user_id}</td>
                  <td style={styles.td}>
                    <span style={{...styles.actionBadge, backgroundColor: getActionColor(log.action) + '20', color: getActionColor(log.action)}}>
                      {log.action}
                    </span>
                  </td>
                  <td style={styles.td}>{log.table_name}</td>
                  <td style={styles.td}>{log.record_id}</td>
                  <td style={styles.td}>{log.ip_address || 'N/A'}</td>
                </tr>
              ))
            )}
          </tbody>
        </table>
      </div>

      <div style={styles.pagination}>
        <button 
          style={{...styles.pageButton, opacity: page === 1 ? 0.5 : 1}} 
          disabled={page === 1} 
          onClick={() => setPage(p => p - 1)}
        >
          Previous
        </button>
        <span>Page {page} of {totalPages}</span>
        <button 
          style={{...styles.pageButton, opacity: page === totalPages ? 0.5 : 1}} 
          disabled={page === totalPages} 
          onClick={() => setPage(p => p + 1)}
        >
          Next
        </button>
      </div>
    </div>
  );
};

export default AuditLogDashboard;
