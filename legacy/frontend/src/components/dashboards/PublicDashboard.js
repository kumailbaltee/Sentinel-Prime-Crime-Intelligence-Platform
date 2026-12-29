import React from 'react';
import MapComponent from '../common/MapComponent';
import { Line, Bar } from 'react-chartjs-2';
import {
  Chart as ChartJS,
  CategoryScale,
  LinearScale,
  PointElement,
  LineElement,
  BarElement,
  Title,
  Tooltip,
  Legend,
  ArcElement,
  Filler
} from 'chart.js';

ChartJS.register(
  CategoryScale,
  LinearScale,
  PointElement,
  LineElement,
  BarElement,
  ArcElement,
  Title,
  Tooltip,
  Legend,
  Filler
);

const PublicDashboard = ({ user, activeTab, setActiveTab }) => {
  const [filters, setFilters] = React.useState({
    city: 'All Cities',
    date: 'Last 30 Days',
    type: 'All Types'
  });

  const stats = [
    { value: '1,247', label: 'Total Crimes', change: '+12%' },
    { value: '85%', label: 'Forecast Accuracy', change: 'Confidence Interval' },
    { value: '3', label: 'Active Alerts', change: '-2%' },
    { value: '156', label: 'Officers Deployed', change: '+5%' },
  ];

  const getDynamicBarData = () => {
    const base = [82, 45, 67, 30, 55];
    if (filters.city === 'Lahore') return base.map(v => v + 10);
    if (filters.city === 'Islamabad') return base.map(v => v - 15);
    return base;
  };

  const getDynamicLineData = () => {
    const base = [40, 35, 55, 45, 70];
    if (filters.city === 'Lahore') return base.map(v => v * 1.1);
    if (filters.city === 'Islamabad') return base.map(v => v * 0.8);
    return base;
  };

  const barData = {
    labels: ['Lahore', 'Islamabad', 'Rawalpindi', 'Karachi', 'Peshawar'],
    datasets: [{
      label: 'Crime Probability (%)',
      data: getDynamicBarData(),
      backgroundColor: 'rgba(255, 49, 49, 0.6)',
      borderColor: '#FF3131',
      borderWidth: 1,
      borderRadius: 5
    }]
  };

  const lineData = {
    labels: ['Jan', 'Feb', 'Mar', 'Apr', 'May'],
    datasets: [{
      label: 'Monthly Crime Trend',
      data: getDynamicLineData(),
      borderColor: '#FF3131',
      backgroundColor: 'rgba(255, 49, 49, 0.1)',
      tension: 0.4,
      fill: true
    }]
  };

  const hotspots = [
    { center: [31.5204, 74.3587], radius: 600, color: '#FF3131', text: 'CRITICAL: High Risk Zone (Lahore)' },
    { center: [33.6844, 73.0479], radius: 400, color: '#FF7A26', text: 'WARNING: Medium Risk Zone (Islamabad)' },
  ];

  const recentAlerts = [
    { level: 'CRITICAL', title: 'Suspicious activity - Lahore', time: '2 hours ago', color: '#FF3131' },
    { level: 'WARNING', title: 'Vehicle theft - Islamabad', time: '5 hours ago', color: '#FF7A26' },
    { level: 'LOW', title: 'Vandalism - Rawalpindi', time: '8 hours ago', color: '#555' },
  ];

  const dynamicHotspots = filters.city === 'Lahore' 
    ? [{ center: [31.5204, 74.3587], radius: 800, color: '#FF3131', text: 'LAHORE PEAK' }]
    : filters.city === 'Islamabad'
    ? [{ center: [33.6844, 73.0479], radius: 400, color: '#FF7A26', text: 'ISLAMABAD SECTOR' }]
    : hotspots;

  const renderContent = () => {
    switch (activeTab) {
      case 'crime-map':
        return (
          <div className="animate-fade">
            <div style={styles.header}>
              <div>
                <h2>Community Crime Map</h2>
                <p>Interactive Crime Heatmap visualization (Module 2)</p>
              </div>
              <div style={styles.filterPanel} className="glass">
                <select value={filters.city} onChange={(e) => setFilters({...filters, city: e.target.value})} style={styles.filterSelect}>
                  <option>All Cities</option>
                  <option>Lahore</option>
                  <option>Islamabad</option>
                </select>
                <select value={filters.date} onChange={(e) => setFilters({...filters, date: e.target.value})} style={styles.filterSelect}>
                  <option>Today</option>
                  <option>Last 30 Days</option>
                </select>
                <select value={filters.type} onChange={(e) => setFilters({...filters, type: e.target.value})} style={styles.filterSelect}>
                  <option>All Types</option>
                  <option>Theft</option>
                  <option>Robbery</option>
                </select>
              </div>
            </div>
            <div style={{height: '600px'}} className="glass">
              <div style={{padding: '20px', height: '100%'}}>
                <MapComponent 
                  center={[33.6844, 73.0479]}
                  zoom={13}
                  circles={dynamicHotspots}
                />
              </div>
            </div>
          </div>
        );
      case 'alerts':
        return (
          <div className="animate-fade">
            <div style={styles.header}>
              <h2>Safety Alerts</h2>
              <p>Active alerts in your region</p>
            </div>
            <div style={styles.alertList}>
              {recentAlerts.map((item, i) => (
                <div key={i} style={styles.alertCard} className="glass glass-hover" onClick={() => window.alert(`Details for: ${item.title}`)}>
                  <div style={{...styles.alertStripe, background: item.color}}></div>
                  <div style={styles.alertBadge}>{item.level}</div>
                  <div style={{flex: 1}}>
                    <div style={styles.alertTitle}>{item.title}</div>
                    <div style={styles.alertTime}>{item.time}</div>
                  </div>
                </div>
              ))}
            </div>
          </div>
        );
      default:
        return (
          <div className="animate-fade">
            <div style={styles.welcomeBanner}>
              <div>
                <h1 style={styles.welcomeTitle}>Welcome, {user?.username || 'Citizen'}</h1>
                <p style={styles.welcomeSub}>System Status: <span style={{color:'#FF3131'}}>ONLINE</span> • Stay safe, stay informed.</p>
              </div>
            </div>

            <div style={styles.statsGrid}>
              {stats.map((stat, i) => (
                <div key={i} style={styles.statCard} className="glass" onClick={() => setActiveTab('crime-map')} style={{cursor:'pointer', ...styles.statCard}}>
                  <div style={styles.statValue}>{stat.value}</div>
                  <div style={styles.statLabel}>{stat.label}</div>
                  <div style={{...styles.statChange, color: stat.change.startsWith('+') ? '#10b981' : '#FF3131'}}>{stat.change}</div>
                </div>
              ))}
            </div>

            <div style={styles.bottomGrid}>
              <div className="glass" style={styles.card} onClick={() => setActiveTab('crime-map')}>
                <h3 style={styles.cardTitle}>Regional Probability (Bar Chart)</h3>
                <div style={{height: '250px'}}>
                  <Bar data={barData} options={chartOptions} />
                </div>
              </div>
              <div className="glass" style={styles.card} onClick={() => setActiveTab('crime-map')}>
                <h3 style={styles.cardTitle}>Monthly Crime Trend (Line Graph)</h3>
                <div style={{height: '250px'}}>
                  <Line data={lineData} options={chartOptions} />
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
  header: { marginBottom: '25px', display: 'flex', justifyContent: 'space-between', alignItems: 'flex-end' },
  filterPanel: { display: 'flex', gap: '10px', padding: '10px 15px', borderRadius: '12px' },
  filterSelect: { background: 'transparent', color: '#A0A0A0', border: 'none', fontSize: '12px', fontWeight: '600', outline: 'none', cursor: 'pointer' },
  
  welcomeBanner: { background: 'linear-gradient(135deg, rgba(255,49,49,0.08), rgba(139,0,0,0.08))', border: '1px solid rgba(255,49,49,0.1)', padding: '40px', borderRadius: '16px', marginBottom: '30px' },
  welcomeTitle: { fontSize: '32px', fontWeight: '800', marginBottom: '8px', fontFamily: '"Outfit", sans-serif' },
  welcomeSub: { fontSize: '14px', color: '#888' },

  statsGrid: { display: 'grid', gridTemplateColumns: 'repeat(4, 1fr)', gap: '20px', marginBottom: '30px' },
  statCard: { padding: '25px', textAlign: 'center' },
  statValue: { fontSize: '32px', fontWeight: '900', color: '#fff', marginBottom: '5px' },
  statLabel: { fontSize: '11px', color: '#666', textTransform: 'uppercase', letterSpacing: '1px' },
  statChange: { fontSize: '12px', fontWeight: '700', marginTop: '8px', display: 'block' },

  bottomGrid: { display: 'grid', gridTemplateColumns: '1fr 1fr', gap: '25px' },
  card: { padding: '25px' },
  cardTitle: { fontSize: '16px', fontWeight: '700', marginBottom: '20px', color: '#fff' },

  alertRow: { display: 'flex', alignItems: 'center', gap: '12px', padding: '12px 0', borderBottom: '1px solid rgba(255,255,255,0.04)' },
  alertDot: { width: '8px', height: '8px', borderRadius: '50%', flexShrink: 0 },
  alertRowTitle: { flex: 1, fontSize: '13px', color: '#ccc' },
  alertRowTime: { fontSize: '11px', color: '#555' },

  alertList: { display: 'flex', flexDirection: 'column', gap: '15px' },
  alertCard: { display: 'flex', alignItems: 'center', gap: '15px', padding: '20px', position: 'relative', overflow: 'hidden' },
  alertStripe: { position: 'absolute', left: 0, top: 0, bottom: 0, width: '4px' },
  alertBadge: { fontSize: '10px', fontWeight: '800', color: '#FF3131', letterSpacing: '1px', background: 'rgba(255,49,49,0.08)', padding: '4px 10px', borderRadius: '4px', border: '1px solid rgba(255,49,49,0.15)' },
  alertTitle: { fontSize: '14px', fontWeight: '600', color: '#fff' },
  alertTime: { fontSize: '11px', color: '#555', marginTop: '3px' },

  tipsList: { display: 'flex', flexDirection: 'column', gap: '10px' },
  tipItem: { padding: '12px 15px', background: 'rgba(255,255,255,0.02)', border: '1px solid rgba(255,255,255,0.04)', borderRadius: '8px', fontSize: '13px', color: '#999' }
};

const chartOptions = {
  responsive: true,
  maintainAspectRatio: false,
  plugins: { legend: { display: false } },
  scales: {
    y: { grid: { color: 'rgba(255,255,255,0.05)' }, ticks: { color: '#A0A0A0' } },
    x: { grid: { display: false }, ticks: { color: '#A0A0A0' } }
  }
};

export default PublicDashboard;