import React, { useState } from 'react';
import MapComponent from '../common/MapComponent';
import { MdGpsFixed, MdUploadFile, MdDescription, MdMyLocation, MdPhone } from 'react-icons/md';

const OfficerDashboard = ({ user, activeTab, setActiveTab }) => {
  const [sosSent, setSosSent] = useState(false);
  const [selectedCase, setSelectedCase] = useState(null);
  
  const stats = [
    { value: '5', label: 'Active Cases', change: '+2' },
    { value: '15', label: 'Cases Solved', change: '+5' },
    { value: 'Zone 3', label: 'Patrol Area', change: 'Active' },
    { value: '2', label: 'Pending Alerts', change: 'Urgent' },
  ];

  const assignedCases = [
    { id: 'FIR-2026-001', title: 'Theft Investigation - Lahore (Gulberg)', status: 'Active', priority: 'High', details: 'Suspect identified via CCTV. Witness statements recorded.' },
    { id: 'FIR-2026-002', title: 'Assault Report - Islamabad (Blue Area)', status: 'Pending', priority: 'Critical', details: 'Immediate intervention required. Forensic team on site.' },
    { id: 'FIR-2026-003', title: 'Vehicle Theft - Rawalpindi (Saddar)', status: 'Active', priority: 'Medium', details: 'Tracking black sedan seen leaving the scene.' },
  ];

  const renderContent = () => {
    switch (activeTab) {
      case 'my-cases':
        return (
          <div className="animate-fade">
            <div style={styles.header}>
              <h2>Case Management</h2>
              <p>Your assigned investigations</p>
            </div>
            <div style={styles.caseList}>
              {assignedCases.map((c, i) => (
                <div 
                  key={i} 
                  className="glass glass-hover" 
                  style={{...styles.caseCard, border: selectedCase?.id === c.id ? '1px solid #FF3131' : '1px solid rgba(255,255,255,0.05)'}}
                  onClick={() => setSelectedCase(c)}
                >
                  <div style={styles.caseLeft}>
                    <div style={styles.caseId}>{c.id}</div>
                    <div style={styles.caseTitle}>{c.title}</div>
                    <div style={styles.caseMeta}>Priority: <span style={{color: c.priority === 'Critical' ? '#FF3131' : c.priority === 'High' ? '#FF7A26' : '#888'}}>{c.priority}</span> • Assigned Today</div>
                    {selectedCase?.id === c.id && (
                      <div style={{marginTop: '15px', fontSize: '13px', color: '#aaa', borderTop: '1px solid rgba(255,255,255,0.05)', paddingTop: '10px'}}>
                        <b>Case Brief:</b> {c.details}
                        <div style={{marginTop: '10px', display: 'flex', gap: '10px'}}>
                          <button style={{...styles.actionBtn, padding: '6px 12px', fontSize: '10px'}}>VIEW EVIDENCE</button>
                          <button style={{...styles.actionBtn, padding: '6px 12px', fontSize: '10px', borderColor: '#FF3131', color: '#FF3131'}}>CLOSE CASE</button>
                        </div>
                      </div>
                    )}
                  </div>
                  <div style={{...styles.statusBadge, ...(c.status === 'Active' ? {color:'#10b981', background:'rgba(16,185,129,0.08)', borderColor:'rgba(16,185,129,0.2)'} : {color:'#FF7A26', background:'rgba(255,122,38,0.08)', borderColor:'rgba(255,122,38,0.2)'})}}>
                    {c.status}
                  </div>
                </div>
              ))}
            </div>
          </div>
        );
      case 'patrol':
        return (
          <div className="animate-fade">
            <div style={styles.header}>
              <h2>Patrol Live</h2>
              <p>Zone 3 — Lahore Central District</p>
            </div>
            <div className="glass" style={{padding: '20px', height: '500px', marginBottom: '20px'}}>
              <MapComponent markers={[{position: [31.5204, 74.3587], text: 'Current Patrol Location (Lahore)'}]} />
            </div>
            <div style={{display: 'flex', gap: '15px'}}>
              <button style={styles.actionBtn} className="glass glass-hover"><MdMyLocation size={16} /> Mark Checkpoint</button>
              <button style={styles.actionBtn} className="glass glass-hover"><MdGpsFixed size={16} /> Update Status</button>
            </div>
          </div>
        );
      default:
        return (
          <div className="animate-fade">
            <div style={styles.welcomeBanner}>
              <div>
                <h1 style={styles.welcomeTitle}>Officer {user?.username}</h1>
                <p style={styles.welcomeSub}>Badge #{user?.badge_number || '4982'} • {user?.department || 'Intelligence Unit'} • Rank: {user?.rank || 'Senior Officer'}</p>
              </div>
              <div style={styles.shiftTag}>SHIFT: 08:00 — 20:00 (ACTIVE)</div>
            </div>

            <div style={styles.statsGrid}>
              {stats.map((stat, i) => (
                <div key={i} className="glass glass-hover" style={styles.statCard} onClick={() => setActiveTab('my-cases')}>
                  <div style={styles.statValue}>{stat.value}</div>
                  <div style={styles.statLabel}>{stat.label}</div>
                  <div style={{...styles.statChange, color: stat.change === 'Urgent' ? '#FF3131' : '#10b981'}}>{stat.change}</div>
                </div>
              ))}
            </div>

            <div style={styles.sosCard}>
              <div style={styles.sosInner}>
                <div>
                  <h3 style={styles.sosTitle}>EMERGENCY SOS</h3>
                  <p style={styles.sosText}>Trigger only in critical situations. Backup will be dispatched immediately.</p>
                </div>
                <button onClick={() => { setSosSent(true); setTimeout(() => setSosSent(false), 3000); }} style={styles.sosBtn}>
                  🚨 SEND SOS
                </button>
              </div>
              {sosSent && <div style={styles.sosConfirm}>SOS Alert Transmitted. Backup ETA: 5 minutes.</div>}
            </div>

            <div style={styles.bottomGrid}>
              <div className="glass" style={styles.card}>
                <h3 style={styles.cardTitle}>Recent Activity</h3>
                {assignedCases.map((c, i) => (
                  <div key={i} style={styles.caseRow} onClick={() => setActiveTab('my-cases')} className="glass-hover">
                    <span style={styles.caseRowId}>{c.id}</span>
                    <span style={{flex:1, color:'#ccc', fontSize:'13px'}}>{c.title}</span>
                    <span style={{fontSize:'11px', color: c.status === 'Active' ? '#10b981' : '#FF7A26'}}>{c.status}</span>
                  </div>
                ))}
              </div>
              <div className="glass" style={styles.card}>
                <h3 style={styles.cardTitle}>Quick Actions</h3>
                <div style={styles.quickGrid}>
                  <button style={styles.quickBtn} className="glass-hover" onClick={() => alert('Opening Evidence Portal...')}><MdUploadFile size={20} color="#FF3131" /><span>Upload Evidence</span></button>
                  <button style={styles.quickBtn} className="glass-hover" onClick={() => alert('Starting FIR Registration...')}><MdDescription size={20} color="#FF3131" /><span>File FIR</span></button>
                  <button style={styles.quickBtn} className="glass-hover" onClick={() => alert('Location Shared with Command Center')}><MdMyLocation size={20} color="#FF3131" /><span>Share Location</span></button>
                  <button style={styles.quickBtn} className="glass-hover" onClick={() => alert('Calling Dispatch...')}><MdPhone size={20} color="#FF3131" /><span>Contact Dispatch</span></button>
                </div>
              </div>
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

  welcomeBanner: { background: 'linear-gradient(135deg, rgba(255,49,49,0.08), rgba(139,0,0,0.08))', border: '1px solid rgba(255,49,49,0.1)', padding: '35px 40px', borderRadius: '16px', marginBottom: '30px', display: 'flex', justifyContent: 'space-between', alignItems: 'center', flexWrap: 'wrap', gap: '15px' },
  welcomeTitle: { fontSize: '28px', fontWeight: '800', marginBottom: '8px', fontFamily: '"Outfit", sans-serif' },
  welcomeSub: { fontSize: '13px', color: '#888' },
  shiftTag: { fontSize: '10px', fontWeight: '800', color: '#FF3131', letterSpacing: '2px', background: 'rgba(255,49,49,0.08)', padding: '8px 16px', borderRadius: '6px', border: '1px solid rgba(255,49,49,0.15)' },

  statsGrid: { display: 'grid', gridTemplateColumns: 'repeat(4, 1fr)', gap: '20px', marginBottom: '25px' },
  statCard: { padding: '25px', textAlign: 'center' },
  statValue: { fontSize: '28px', fontWeight: '900', color: '#fff', marginBottom: '5px' },
  statLabel: { fontSize: '11px', color: '#666', textTransform: 'uppercase', letterSpacing: '1px' },
  statChange: { fontSize: '12px', fontWeight: '700', marginTop: '8px', display: 'block' },

  sosCard: { background: 'rgba(255,49,49,0.06)', border: '1px solid rgba(255,49,49,0.15)', borderRadius: '16px', padding: '25px', marginBottom: '25px' },
  sosInner: { display: 'flex', alignItems: 'center', justifyContent: 'space-between', flexWrap: 'wrap', gap: '15px' },
  sosTitle: { fontSize: '16px', fontWeight: '800', color: '#FF3131', letterSpacing: '1px', marginBottom: '5px' },
  sosText: { fontSize: '12px', color: '#888' },
  sosBtn: { background: '#FF3131', color: '#fff', border: 'none', padding: '12px 28px', borderRadius: '8px', fontSize: '13px', fontWeight: '800', letterSpacing: '1px', cursor: 'pointer', boxShadow: '0 0 20px rgba(255,49,49,0.3)' },
  sosConfirm: { marginTop: '15px', padding: '12px', background: 'rgba(16,185,129,0.08)', border: '1px solid rgba(16,185,129,0.15)', borderRadius: '8px', color: '#10b981', fontSize: '13px', textAlign: 'center' },

  bottomGrid: { display: 'grid', gridTemplateColumns: '1fr 1fr', gap: '25px' },
  card: { padding: '25px' },
  cardTitle: { fontSize: '16px', fontWeight: '700', marginBottom: '20px', color: '#fff' },

  caseRow: { display: 'flex', alignItems: 'center', gap: '12px', padding: '12px 0', borderBottom: '1px solid rgba(255,255,255,0.04)' },
  caseRowId: { fontSize: '11px', fontWeight: '800', color: '#FF3131', letterSpacing: '0.5px' },

  quickGrid: { display: 'grid', gridTemplateColumns: '1fr 1fr', gap: '12px' },
  quickBtn: { display: 'flex', flexDirection: 'column', alignItems: 'center', gap: '10px', padding: '20px', background: 'rgba(255,255,255,0.02)', border: '1px solid rgba(255,255,255,0.05)', borderRadius: '10px', color: '#ccc', fontSize: '12px', cursor: 'pointer' },

  caseList: { display: 'flex', flexDirection: 'column', gap: '15px' },
  caseCard: { padding: '20px', display: 'flex', alignItems: 'center', justifyContent: 'space-between' },
  caseLeft: {},
  caseId: { fontSize: '11px', fontWeight: '800', color: '#FF3131', letterSpacing: '1px', marginBottom: '5px' },
  caseTitle: { fontSize: '15px', fontWeight: '600', color: '#fff', marginBottom: '5px' },
  caseMeta: { fontSize: '12px', color: '#666' },
  statusBadge: { fontSize: '10px', fontWeight: '800', letterSpacing: '0.5px', padding: '5px 12px', borderRadius: '4px', border: '1px solid' },

  actionBtn: { display: 'flex', alignItems: 'center', gap: '8px', padding: '12px 20px', background: 'transparent', border: '1px solid rgba(255,255,255,0.05)', borderRadius: '8px', color: '#ccc', fontSize: '12px', fontWeight: '600', cursor: 'pointer' }
};

export default OfficerDashboard;