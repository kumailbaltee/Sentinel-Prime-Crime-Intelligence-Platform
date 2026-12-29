import React from 'react';
import { MdPeople, MdDirectionsCar, MdAssignment, MdStar } from 'react-icons/md';

const CommanderDashboard = ({ user, activeTab, setActiveTab }) => {
  const [selectedZone, setSelectedZone] = React.useState(null);
  const [lastUpdate, setLastUpdate] = React.useState(new Date().toLocaleTimeString());

  const stats = [
    { value: '24', label: 'Officers on Duty', change: '8 in patrol', icon: <MdPeople size={22} color="#FF3131" /> },
    { value: '12', label: 'Patrol Vehicles', change: '4 available', icon: <MdDirectionsCar size={22} color="#FF3131" /> },
    { value: '18', label: 'Active Cases', change: '+3 today', icon: <MdAssignment size={22} color="#FF3131" /> },
    { value: '89%', label: 'Clearance Rate', change: 'Target: 85%', icon: <MdStar size={22} color="#FF3131" /> },
  ];

  const zones = [
    { name: 'Zone A', officers: 8, vehicles: 4, status: 'Fully Staffed', ok: true, report: 'All units responding to routine checks.' },
    { name: 'Zone B', officers: 5, vehicles: 2, status: 'Understaffed', ok: false, report: 'Requesting 2 additional units for Night Vigilance.' },
    { name: 'Zone C', officers: 6, vehicles: 3, status: 'Adequate', ok: true, report: 'Patrol coverage optimal.' },
    { name: 'Zone D', officers: 3, vehicles: 1, status: 'Critical', ok: false, report: 'Multiple high-risk alerts in the sector.' },
  ];

  const metrics = [
    { label: 'Response Time', value: '4.2 min', percentage: 92, color: '#10b981' },
    { label: 'Case Clearance', value: '78%', percentage: 78, color: '#FF3131' },
    { label: 'Officer Morale', value: '85%', percentage: 85, color: '#FF7A26' },
    { label: 'Patrol Coverage', value: '94%', percentage: 94, color: '#10b981' },
  ];

  return (
    <div style={styles.container} className="animate-fade">
      <div style={styles.welcomeBanner}>
        <div>
          <h1 style={styles.welcomeTitle}>Commander {user?.username}</h1>
          <p style={styles.welcomeSub}>Operational Command Dashboard • Last Updated: {lastUpdate}</p>
        </div>
        <div style={styles.statusTag} onClick={() => setLastUpdate(new Date().toLocaleTimeString())} className="glass-hover" style={{cursor:'pointer'}}>
          <div style={styles.statusDot}></div>
          ALL SYSTEMS OPERATIONAL
        </div>
      </div>

      <div style={styles.statsGrid}>
        {stats.map((stat, i) => (
          <div key={i} className="glass glass-hover" style={styles.statCard}>
            <div style={styles.statIcon}>{stat.icon}</div>
            <div style={styles.statValue}>{stat.value}</div>
            <div style={styles.statLabel}>{stat.label}</div>
            <div style={styles.statChange}>{stat.change}</div>
          </div>
        ))}
      </div>

      <div style={styles.bottomGrid}>
        <div className="glass" style={styles.card}>
          <h3 style={styles.cardTitle}>Resource Allocation</h3>
          <div style={styles.zoneList}>
            {zones.map((zone, i) => (
              <div 
                key={i} 
                style={{...styles.zoneRow, borderLeft: selectedZone?.name === zone.name ? '3px solid #FF3131' : 'none', paddingLeft: selectedZone?.name === zone.name ? '10px' : '0'}} 
                className="glass-hover"
                onClick={() => setSelectedZone(zone)}
              >
                <div>
                  <div style={styles.zoneName}>{zone.name}</div>
                  <div style={styles.zoneInfo}>
                    <span>{zone.officers} Officers • {zone.vehicles} Vehicles</span>
                  </div>
                </div>
                <div style={{
                  ...styles.zoneBadge,
                  color: zone.ok ? '#10b981' : '#FF3131',
                  background: zone.ok ? 'rgba(16,185,129,0.08)' : 'rgba(255,49,49,0.08)',
                  borderColor: zone.ok ? 'rgba(16,185,129,0.2)' : 'rgba(255,49,49,0.2)'
                }}>
                  {zone.status}
                </div>
              </div>
            ))}
          </div>
          {selectedZone && (
            <div style={{marginTop: '20px', padding: '15px', background: 'rgba(255,255,255,0.03)', borderRadius: '8px', border: '1px solid rgba(255,255,255,0.05)'}}>
              <h4 style={{fontSize: '13px', color: '#FF3131', marginBottom: '8px'}}>{selectedZone.name} STATUS REPORT</h4>
              <p style={{fontSize: '12px', color: '#aaa'}}>{selectedZone.report}</p>
              <button style={{marginTop: '10px', background: 'transparent', border: '1px solid #444', color: '#fff', padding: '5px 10px', fontSize: '10px', borderRadius: '4px', cursor: 'pointer'}}>REDEPLOY UNITS</button>
            </div>
          )}
        </div>

        <div className="glass" style={styles.card}>
          <h3 style={styles.cardTitle}>Performance Metrics</h3>
          <div style={styles.metricsList}>
            {metrics.map((m, i) => (
              <div key={i} style={styles.metricItem}>
                <div style={styles.metricHeader}>
                  <span style={styles.metricLabel}>{m.label}</span>
                  <span style={{...styles.metricValue, color: m.color}}>{m.value}</span>
                </div>
                <div style={styles.progressBar}>
                  <div style={{ ...styles.progressFill, width: `${m.percentage}%`, background: m.color }}></div>
                </div>
              </div>
            ))}
          </div>
          <div style={{marginTop: '30px', textAlign: 'center'}}>
            <button className="glass glass-hover" style={{padding: '10px 20px', border: '1px solid #FF3131', color: '#FF3131', fontSize: '12px', fontWeight: '800', borderRadius: '8px', cursor: 'pointer'}}>GENERATE QUARTERLY REVIEW</button>
          </div>
        </div>
      </div>
    </div>
  );
};

const styles = {
  container: { padding: '40px', maxWidth: '1400px', margin: '0 auto' },

  welcomeBanner: { background: 'linear-gradient(135deg, rgba(255,49,49,0.08), rgba(139,0,0,0.08))', border: '1px solid rgba(255,49,49,0.1)', padding: '35px 40px', borderRadius: '16px', marginBottom: '30px', display: 'flex', justifyContent: 'space-between', alignItems: 'center', flexWrap: 'wrap', gap: '15px' },
  welcomeTitle: { fontSize: '28px', fontWeight: '800', marginBottom: '8px', fontFamily: '"Outfit", sans-serif' },
  welcomeSub: { fontSize: '13px', color: '#888' },
  statusTag: { fontSize: '10px', fontWeight: '800', color: '#10b981', letterSpacing: '1.5px', background: 'rgba(16,185,129,0.06)', padding: '8px 16px', borderRadius: '6px', border: '1px solid rgba(16,185,129,0.15)', display: 'flex', alignItems: 'center', gap: '8px' },
  statusDot: { width: '6px', height: '6px', borderRadius: '50%', background: '#10b981', boxShadow: '0 0 8px #10b981' },

  statsGrid: { display: 'grid', gridTemplateColumns: 'repeat(4, 1fr)', gap: '20px', marginBottom: '30px' },
  statCard: { padding: '25px', textAlign: 'center' },
  statIcon: { marginBottom: '10px' },
  statValue: { fontSize: '28px', fontWeight: '900', color: '#fff', marginBottom: '5px' },
  statLabel: { fontSize: '11px', color: '#666', textTransform: 'uppercase', letterSpacing: '1px' },
  statChange: { fontSize: '11px', color: '#10b981', fontWeight: '600', marginTop: '8px', display: 'block' },

  bottomGrid: { display: 'grid', gridTemplateColumns: '1fr 1fr', gap: '25px' },
  card: { padding: '25px' },
  cardTitle: { fontSize: '16px', fontWeight: '700', marginBottom: '20px', color: '#fff' },

  zoneList: { display: 'flex', flexDirection: 'column', gap: '0' },
  zoneRow: { display: 'flex', alignItems: 'center', justifyContent: 'space-between', padding: '14px 0', borderBottom: '1px solid rgba(255,255,255,0.04)' },
  zoneName: { fontWeight: '700', fontSize: '14px', color: '#fff', minWidth: '70px' },
  zoneInfo: { fontSize: '12px', color: '#888', display: 'flex', gap: '5px' },
  zoneDivider: { color: '#333' },
  zoneBadge: { fontSize: '10px', fontWeight: '800', letterSpacing: '0.5px', padding: '4px 10px', borderRadius: '4px', border: '1px solid' },

  metricsList: { display: 'flex', flexDirection: 'column', gap: '20px' },
  metricItem: {},
  metricHeader: { display: 'flex', justifyContent: 'space-between', marginBottom: '8px' },
  metricLabel: { fontSize: '13px', color: '#ccc' },
  metricValue: { fontSize: '13px', fontWeight: '800' },
  progressBar: { height: '6px', background: 'rgba(255,255,255,0.05)', borderRadius: '3px', overflow: 'hidden' },
  progressFill: { height: '100%', borderRadius: '3px', transition: 'width 1s ease' }
};

export default CommanderDashboard;