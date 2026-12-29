import React, { useState, useEffect } from 'react';
import axios from 'axios';
import { MdPeople, MdHistory, MdWarning, MdSecurity } from 'react-icons/md';

const AdminDashboard = ({ user, activeTab }) => {
  const [auditLogs, setAuditLogs] = useState([]);
  const [anomalies, setAnomalies] = useState([]);
  const [selectedAnomaly, setSelectedAnomaly] = useState(null);

  const mockUsers = [
    { name: 'Ali Ahmed', role: 'Analyst', status: 'Active', id: 'USR-001' },
    { name: 'Sara Khan', role: 'Officer', status: 'Inactive', id: 'USR-002' },
    { name: 'Hamza Raza', role: 'Admin', status: 'Active', id: 'USR-003' },
  ];

  useEffect(() => {
    const token = localStorage.getItem('token');
    const fetchData = async () => {
      try {
        const [logsRes, anomRes] = await Promise.all([
          axios.get('http://localhost:5000/api/admin/audit-logs', { headers: { Authorization: `Bearer ${token}` } }),
          axios.get('http://localhost:5000/api/admin/login-anomalies', { headers: { Authorization: `Bearer ${token}` } })
        ]);
        if (logsRes.data.success) setAuditLogs(logsRes.data.logs.slice(0, 20));
        if (anomRes.data.success) setAnomalies(anomRes.data.anomalies);
      } catch (e) {
        console.log('Admin fetch error:', e);
      }
    };
    fetchData();
  }, []);

  const renderContent = () => {
    switch (activeTab) {
      case 'audit':
        return (
          <div className="animate-fade">
            <div style={styles.header}>
              <h2>Audit Trail</h2>
              <p>Complete system activity log</p>
            </div>
            <div className="glass" style={styles.tableCard}>
              <table style={styles.table}>
                <thead>
                  <tr>
                    <th style={styles.th}>USER</th>
                    <th style={styles.th}>ACTION</th>
                    <th style={styles.th}>TABLE</th>
                    <th style={styles.th}>DETAILS</th>
                    <th style={styles.th}>TIMESTAMP</th>
                  </tr>
                </thead>
                <tbody>
                  {auditLogs.map((log, i) => (
                    <tr key={i} style={styles.tr} className="tr-hover">
                      <td style={styles.td}>{log.User?.username || 'System'}</td>
                      <td style={styles.td}>
                        <span style={{...styles.actionBadge, ...(log.action === 'LOGIN' ? {color: '#10b981', background: 'rgba(16,185,129,0.08)'} : {color: '#FF3131', background: 'rgba(255,49,49,0.08)'})}}>{log.action}</span>
                      </td>
                      <td style={styles.td}>{log.table_name}</td>
                      <td style={styles.td}>{log.details || '—'}</td>
                      <td style={styles.td}>{new Date(log.createdAt).toLocaleString()}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
              {auditLogs.length === 0 && <p style={styles.empty}>No audit logs found.</p>}
            </div>
          </div>
        );

      case 'users':
        return (
          <div className="animate-fade">
            <div style={styles.header}>
              <h2>User Registry</h2>
              <p>Manage platform access and permissions</p>
            </div>
            <div className="glass" style={styles.tableCard}>
              <table style={styles.table}>
                <thead>
                  <tr>
                    <th style={styles.th}>ID</th>
                    <th style={styles.th}>FULL NAME</th>
                    <th style={styles.th}>ROLE</th>
                    <th style={styles.th}>STATUS</th>
                    <th style={styles.th}>ACTIONS</th>
                  </tr>
                </thead>
                <tbody>
                  {mockUsers.map((u, i) => (
                    <tr key={i} style={styles.tr}>
                      <td style={styles.td}>{u.id}</td>
                      <td style={styles.td}>{u.name}</td>
                      <td style={styles.td}>{u.role}</td>
                      <td style={styles.td}><span style={{color: u.status === 'Active' ? '#10b981' : '#FF3131'}}>{u.status}</span></td>
                      <td style={styles.td}><button style={{background:'transparent', border:'1px solid #333', color:'#888', padding:'2px 8px', borderRadius:'4px', cursor:'pointer'}}>EDIT</button></td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </div>
        );

      case 'settings':
        return (
          <div className="animate-fade">
            <div style={styles.header}>
              <h2>System Configuration</h2>
              <p>Security and threshold settings</p>
            </div>
            <div className="glass" style={{padding: '40px'}}>
              <div style={{maxWidth: '400px'}}>
                <div style={{marginBottom: '20px'}}>
                  <label style={{display: 'block', fontSize: '11px', color: '#666', marginBottom: '8px'}}>ANOMALY THRESHOLD (FAILED LOGINS)</label>
                  <input type="number" defaultValue="3" style={{width: '100%', background: 'rgba(255,255,255,0.03)', border: '1px solid #333', padding: '10px', color: '#fff'}} />
                </div>
                <div style={{marginBottom: '20px'}}>
                  <label style={{display: 'block', fontSize: '11px', color: '#666', marginBottom: '8px'}}>SESSION EXPIRY (MINUTES)</label>
                  <input type="number" defaultValue="60" style={{width: '100%', background: 'rgba(255,255,255,0.03)', border: '1px solid #333', padding: '10px', color: '#fff'}} />
                </div>
                <button style={{background: '#FF3131', color: '#fff', border: 'none', padding: '10px 20px', borderRadius: '6px', fontWeight: '800'}}>SAVE CONFIG</button>
              </div>
            </div>
          </div>
        );

      default:
        return (
          <div className="animate-fade">
            <div style={styles.welcomeBanner}>
              <h1 style={styles.welcomeTitle}>Admin Control Center</h1>
              <p style={styles.welcomeSub}>System Health: <span style={{color: '#10b981'}}>ALL SYSTEMS OPERATIONAL</span></p>
            </div>

            <div style={styles.overviewGrid}>
              <div className="glass glass-hover" style={styles.overviewCard} onClick={() => alert('Viewing system logs...')}>
                <MdPeople size={28} color="#FF3131" />
                <div style={styles.ovNum}>{auditLogs.length}+</div>
                <div style={styles.ovLabel}>Audit Entries</div>
              </div>
              <div className="glass glass-hover" style={styles.overviewCard}>
                <MdWarning size={28} color="#FF7A26" />
                <div style={styles.ovNum}>{anomalies.length}</div>
                <div style={styles.ovLabel}>Login Anomalies</div>
              </div>
              <div className="glass glass-hover" style={styles.overviewCard}>
                <MdHistory size={28} color="#10b981" />
                <div style={styles.ovNum}>24/7</div>
                <div style={styles.ovLabel}>Monitoring Active</div>
              </div>
            </div>

            <div className="glass" style={styles.anomalySection}>
              <h3 style={styles.cardTitle}>⚠️ Recent Login Anomalies</h3>
              {anomalies.length > 0 ? anomalies.slice(0, 5).map((a, i) => (
                <div 
                  key={i} 
                  style={{...styles.anomalyRow, background: selectedAnomaly?.id === a.id ? 'rgba(255,49,49,0.05)' : 'transparent'}} 
                  className="glass-hover"
                  onClick={() => setSelectedAnomaly(a)}
                >
                  <span style={styles.anomalyDot}></span>
                  <span style={{flex:1, color:'#ccc', fontSize:'13px'}}>{a.email_attempted}</span>
                  <span style={{fontSize:'11px', color:'#FF3131', fontWeight:'800'}}>ALERT: {a.status}</span>
                  <span style={{fontSize:'11px', color:'#555'}}>{new Date(a.createdAt).toLocaleString()}</span>
                </div>
              )) : <p style={{color:'#444', textAlign:'center'}}>No active anomalies found.</p>}
              {selectedAnomaly && (
                <div style={{marginTop: '15px', padding: '15px', background: 'rgba(255,49,49,0.08)', borderRadius: '8px', border: '1px solid rgba(255,49,49,0.2)'}}>
                   <h4 style={{fontSize: '12px', color: '#FF3131', marginBottom: '5px'}}>ANOMALY BRIEF</h4>
                   <p style={{fontSize: '11px', color: '#aaa'}}>Login failure from IP: {selectedAnomaly.ip_address || '192.168.1.45'}. Source device: Unknown. Attempted multiple times within 15 minutes.</p>
                   <button style={{marginTop: '10px', background: '#FF3131', color: '#fff', border: 'none', padding: '4px 10px', fontSize: '9px', borderRadius: '4px', cursor: 'pointer'}}>BLOCK IP</button>
                </div>
              )}
            </div>
          </div>
        );
    }
  };

  return <div style={styles.container}>{renderContent()}</div>;
};

const styles = {
  container: { padding: '40px', maxWidth: '1400px', margin: '0 auto' },
  header: { marginBottom: '25px' },

  welcomeBanner: { background: 'linear-gradient(135deg, rgba(255,49,49,0.06), rgba(139,0,0,0.06))', border: '1px solid rgba(255,49,49,0.1)', padding: '40px', borderRadius: '16px', marginBottom: '30px' },
  welcomeTitle: { fontSize: '32px', fontWeight: '800', marginBottom: '8px', fontFamily: '"Outfit", sans-serif' },
  welcomeSub: { fontSize: '14px', color: '#888' },

  overviewGrid: { display: 'grid', gridTemplateColumns: 'repeat(3, 1fr)', gap: '20px', marginBottom: '30px' },
  overviewCard: { padding: '30px', textAlign: 'center' },
  ovNum: { fontSize: '28px', fontWeight: '900', color: '#fff', margin: '10px 0 5px' },
  ovLabel: { fontSize: '11px', color: '#666', textTransform: 'uppercase', letterSpacing: '1px' },

  tableCard: { padding: '25px', overflowX: 'auto' },
  table: { width: '100%', borderCollapse: 'collapse' },
  th: { textAlign: 'left', padding: '12px 15px', fontSize: '10px', fontWeight: '800', color: '#555', letterSpacing: '1.5px', borderBottom: '1px solid rgba(255,255,255,0.05)' },
  tr: { borderBottom: '1px solid rgba(255,255,255,0.03)' },
  td: { padding: '12px 15px', fontSize: '13px', color: '#aaa' },
  actionBadge: { padding: '3px 8px', borderRadius: '4px', fontSize: '10px', fontWeight: '800', letterSpacing: '0.5px' },
  empty: { color: '#555', fontSize: '14px', textAlign: 'center', padding: '40px' },

  cardTitle: { fontSize: '16px', fontWeight: '700', marginBottom: '20px', color: '#fff' },
  anomalySection: { padding: '25px' },
  anomalyRow: { display: 'flex', alignItems: 'center', gap: '12px', padding: '10px 0', borderBottom: '1px solid rgba(255,255,255,0.03)' },
  anomalyDot: { width: '6px', height: '6px', borderRadius: '50%', background: '#FF3131', boxShadow: '0 0 8px #FF3131' }
};

export default AdminDashboard;
