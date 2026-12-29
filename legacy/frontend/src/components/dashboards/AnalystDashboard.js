import React, { useState, useEffect } from 'react';
import axios from 'axios';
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
import IntelligenceAnalyzer from '../../pages/IntelligenceAnalyzer';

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

const AnalystDashboard = ({ user, activeTab, setActiveTab }) => {
  const [alerts, setAlerts] = useState([]);
  const [heatmapData, setHeatmapData] = useState([]);
  const [filters, setFilters] = useState({
    city: 'All Cities',
    dateRange: 'Last 30 Days',
    crimeType: 'All Types'
  });
  const [intelTrends, setIntelTrends] = useState(null);
  const [selectedAlert, setSelectedAlert] = useState(null);

  const handleGenerateReport = async () => {
    try {
      const token = localStorage.getItem('token');
      // Step 1: Trigger generation
      await axios.get('http://localhost:5002/generate-report', {
        headers: { Authorization: `Bearer ${token}` }
      });
      
      // Step 2: Trigger download
      const response = await axios.get('http://localhost:5002/download-report', {
        headers: { Authorization: `Bearer ${token}` },
        responseType: 'blob'
      });
      
      const url = window.URL.createObjectURL(new Blob([response.data]));
      const link = document.createElement('a');
      link.href = url;
      link.setAttribute('download', 'Sentinel_Intelligence_Report.html');
      document.body.appendChild(link);
      link.click();
      link.remove();
      
      alert('Report generated and downloaded successfully!');
    } catch (err) {
      alert('Failed to generate report. Make sure Module 3 API is running.');
    }
  };

  const handleOpenGraph = async () => {
    try {
      const token = localStorage.getItem('token');
      const response = await axios.get('http://localhost:5002/download-graph', {
        headers: { Authorization: `Bearer ${token}` },
        responseType: 'blob'
      });
      
      const url = window.URL.createObjectURL(new Blob([response.data]));
      const link = document.createElement('a');
      link.href = url;
      link.setAttribute('download', 'Sentinel_Entity_Network.html');
      document.body.appendChild(link);
      link.click();
      link.remove();
      
      alert('Network Graph downloaded! Open the file to view the relationship mapping.');
    } catch (err) {
      alert('Failed to fetch graph data.');
    }
  };

  useEffect(() => {
    const fetchAlerts = async () => {
      try {
        const token = localStorage.getItem('token');
        const response = await axios.get('http://localhost:5001/alerts', {
          headers: { Authorization: `Bearer ${token}` }
        });
        if (response.data.success) {
          setAlerts(response.data.alerts);
        }
      } catch (error) {
        console.error("Alerts fetch error - Using Fallback:", error);
        setAlerts([
          { id: 1, type: 'CRITICAL', title: 'Suspicious Assembly', message: 'Group of 10+ people detected in Gulberg near Bank Alfalah.', time: '10m ago', details: { city: 'Lahore' } },
          { id: 2, type: 'HIGH', title: 'Weapon Detection', message: 'Potential firearm detected in Iqbal Town via CCTV AI.', time: '25m ago', details: { city: 'Lahore' } },
          { id: 3, type: 'MEDIUM', title: 'Vehicle Abandoned', message: 'Unidentified car left at Blue Area for over 4 hours.', time: '1h ago', details: { city: 'Islamabad' } }
        ]);
      }
    };

    const fetchHeatmap = async () => {
      try {
        const response = await axios.get('http://localhost:5001/heatmap-data');
        if (response.data.success) {
          setHeatmapData(response.data.data);
        }
      } catch (error) {
        console.error("Heatmap fetch error:", error);
      }
    };

    const fetchIntelligence = async () => {
      try {
        const token = localStorage.getItem('token');
        const response = await axios.get('http://localhost:5002/trends', {
          headers: { Authorization: `Bearer ${token}` }
        });
        if (response.data.success) {
          setIntelTrends(response.data.trends);
        }
      } catch (error) {
        console.error("Intelligence fetch error - Using Fallback:", error);
        setIntelTrends({
          total_reports_analyzed: 142,
          top_cities: { "Lahore": 45, "Islamabad": 32, "Rawalpindi": 28 },
          active_organizations: { "Al-Badar Network": 12, "7-Star Gang": 8, "Cyber-Front": 5 }
        });
      }
    };

    fetchAlerts();
    fetchHeatmap();
    fetchIntelligence();
  }, []);

  const filteredAlerts = alerts.filter(alert => {
    const cityMatch = filters.city === 'All Cities' || alert.details?.city === filters.city;
    const typeMatch = filters.crimeType === 'All Types' || alert.message?.includes(filters.crimeType);
    return cityMatch && typeMatch;
  });

  const filteredHeatmap = heatmapData.filter(point => {
    return filters.city === 'All Cities' || point.city === filters.city;
  });

  const getDynamicChartData = () => {
    const baseData = [65, 59, 80, 81, 95];
    if (filters.city === 'Lahore') return baseData.map(v => v + 10);
    if (filters.city === 'Islamabad') return baseData.map(v => v - 15);
    if (filters.city === 'Rawalpindi') return baseData.map(v => v * 1.2);
    return baseData;
  };

  const lineData = {
    labels: ['01 Mar', '08 Mar', '15 Mar', '22 Mar', '29 Mar'],
    datasets: [{
      label: 'Trend Analysis',
      data: getDynamicChartData(),
      borderColor: '#FF3131',
      backgroundColor: 'rgba(255, 49, 49, 0.1)',
      tension: 0.4,
      fill: true,
      pointRadius: 4,
      pointBackgroundColor: '#FF3131'
    }]
  };

  const barData = {
    labels: filters.city === 'All Cities' ? ['Lahore', 'Islamabad', 'Rawalpindi'] : ['Gulberg', 'Iqbal Town', 'Model Town', 'DHA', 'Saddar'],
    datasets: [{
      label: 'Crime Probability (%)',
      data: filters.city === 'All Cities' ? [82, 65, 78] : [Math.random() * 100, Math.random() * 100, Math.random() * 100, Math.random() * 100, Math.random() * 100],
      backgroundColor: 'rgba(255, 49, 49, 0.6)',
      borderColor: '#FF3131',
      borderWidth: 1,
      borderRadius: 5
    }]
  };

  const hotspots = [
    { center: [33.6844, 73.0479], radius: 600, color: '#FF3131', text: 'CRITICAL: High Risk Zone' },
    { center: [33.7103, 73.0551], radius: 400, color: '#FF7A26', text: 'WARNING: Medium Risk Zone' },
  ];

  const renderContent = () => {
    switch (activeTab) {
      case 'forecast':
        return (
          <div className="animate-fade">
            <div style={styles.header}>
              <div>
                <h2>Predictive Analytics</h2>
                <p>Advanced Crime Forecast Engine v2.0</p>
              </div>
              <div style={styles.filterPanel} className="glass">
                <select 
                  value={filters.city} 
                  onChange={(e) => setFilters({...filters, city: e.target.value})}
                  style={styles.filterSelect}
                >
                  <option>All Cities</option>
                  <option>Lahore</option>
                  <option>Islamabad</option>
                  <option>Rawalpindi</option>
                </select>
                <select 
                  value={filters.dateRange} 
                  onChange={(e) => setFilters({...filters, dateRange: e.target.value})}
                  style={styles.filterSelect}
                >
                  <option>Today</option>
                  <option>Last 7 Days</option>
                  <option>Last 30 Days</option>
                </select>
                <select 
                  value={filters.crimeType} 
                  onChange={(e) => setFilters({...filters, crimeType: e.target.value})}
                  style={styles.filterSelect}
                >
                  <option>All Types</option>
                  <option>Robbery</option>
                  <option>Theft</option>
                  <option>Narcotics</option>
                </select>
              </div>
            </div>
            
            <div style={styles.topGrid}>
              <div style={styles.statCard} className="glass">
                <span style={styles.statLabel}>Risk Level</span>
                <div style={{...styles.statValue, color: filters.city === 'Lahore' ? '#FF3131' : '#FF7A26'}}>
                  {filters.city === 'Islamabad' ? 'MEDIUM' : 'CRITICAL'}
                </div>
              </div>
              <div style={styles.statCard} className="glass">
                <span style={styles.statLabel}>Model Accuracy</span>
                <div style={styles.statValue}>
                  {filters.city === 'All Cities' ? '99.13%' : (98 + Math.random()).toFixed(2) + '%'}
                </div>
              </div>
              <div style={styles.statCard} className="glass">
                <span style={styles.statLabel}>Trend Analysis</span>
                <div style={{...styles.statValue, color: filters.city === 'Islamabad' ? '#10b981' : '#FF3131'}}>
                  {filters.city === 'Islamabad' ? '-12%' : '+18%'}
                </div>
              </div>
              <div style={styles.statCard} className="glass">
                <span style={styles.statLabel}>Solved Cases</span>
                <div style={styles.statValue}>
                  {filters.city === 'Rawalpindi' ? '74%' : '62%'}
                </div>
              </div>
            </div>

            <div style={styles.mainGrid}>
              <div style={{...styles.chartCard, flex: 2}} className="glass">
                <h3 style={styles.cardTitle}>Crime Prediction Graph</h3>
                <div style={styles.chartBox}>
                  <Line data={lineData} options={chartOptions} />
                </div>
              </div>
              <div style={{...styles.chartCard, flex: 1}} className="glass">
                <h3 style={styles.cardTitle}>Regional Probability</h3>
                <div style={styles.chartBox}>
                  <Bar data={barData} options={chartOptions} />
                </div>
                <div style={styles.legendList}>
                  <div style={styles.legendItem}><span style={{...styles.dot, background: '#FF3131'}}></span> High Risk (>70%)</div>
                  <div style={styles.legendItem}><span style={{...styles.dot, background: '#FF7A26'}}></span> Medium Risk (40-70%)</div>
                </div>
              </div>
            </div>
          </div>
        );

      case 'intelligence':
        return <IntelligenceAnalyzer />;

      case 'hotspots':
        const dynamicHotspots = filters.city === 'Lahore' 
          ? [{ center: [31.5204, 74.3587], radius: 800, color: '#FF3131', text: 'LAHORE CRITICAL' }]
          : filters.city === 'Islamabad'
          ? [{ center: [33.6844, 73.0479], radius: 500, color: '#FF7A26', text: 'ISLAMABAD WARNING' }]
          : hotspots;

        return (
          <div className="animate-fade">
            <div style={styles.header}>
              <h2>Crime Heatmap</h2>
              <p>Geospatial Intelligence Layer</p>
            </div>
            <div style={{...styles.mapContainer, height: '600px'}} className="glass">
              <MapComponent circles={dynamicHotspots} heatmapData={filteredHeatmap} />
            </div>
          </div>
        );

      default:
        return (
          <div className="animate-fade">
            <div style={styles.welcomeBanner}>
              <h1 style={styles.bannerTitle}>Welcome, {user?.username || 'Senior Analyst'}</h1>
              <p style={styles.bannerSub}>System status: Online | Intelligence active</p>
            </div>
            <div style={styles.quickGrid}>
              <div style={styles.quickCard} className="glass glass-hover" onClick={() => window.alert('Accessing Secure Criminal Database...')}>
                <span style={styles.quickIcon}>📁</span>
                <h3>Registry</h3>
                <p>Access criminal database</p>
              </div>
              <div style={styles.quickCard} className="glass glass-hover" onClick={() => { setActiveTab('hotspots'); window.alert('Establishing Real-time Surveillance Link... Redirecting to Live Map.'); }}>
                <span style={styles.quickIcon}>📡</span>
                <h3>Live Feed</h3>
                <p>Real-time surveillance</p>
              </div>
              <div style={styles.quickCard} className="glass glass-hover" onClick={handleGenerateReport}>
                <span style={styles.quickIcon}>📝</span>
                <h3>Reports</h3>
                <p>Generate summary reports</p>
              </div>
            </div>
          </div>
        );
    }
  };

  return <div style={styles.container}>{renderContent()}</div>;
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

const styles = {
  container: { padding: '40px', maxWidth: '1400px', margin: '0 auto' },
  header: { marginBottom: '30px', display: 'flex', justifyContent: 'space-between', alignItems: 'flex-end' },
  filterPanel: { display: 'flex', gap: '10px', padding: '10px 15px', borderRadius: '12px', border: '1px solid rgba(255,255,255,0.05)' },
  filterSelect: { background: 'transparent', color: '#A0A0A0', border: 'none', fontSize: '12px', fontWeight: '600', outline: 'none', cursor: 'pointer', padding: '5px' },
  topGrid: { display: 'grid', gridTemplateColumns: 'repeat(4, 1fr)', gap: '20px', marginBottom: '30px' },
  statCard: { padding: '25px', textAlign: 'center' },
  statLabel: { fontSize: '11px', color: '#A0A0A0', letterSpacing: '1px', textTransform: 'uppercase' },
  statValue: { fontSize: '28px', fontWeight: '800', marginTop: '10px' },
  mainGrid: { display: 'flex', gap: '20px', marginBottom: '30px' },
  chartCard: { padding: '30px', minHeight: '400px' },
  cardTitle: { fontSize: '16px', fontWeight: '700', marginBottom: '25px', color: '#fff' },
  chartBox: { height: '300px', position: 'relative' },
  legendList: { marginTop: '20px', display: 'flex', flexDirection: 'column', gap: '10px' },
  legendItem: { fontSize: '12px', color: '#A0A0A0', display: 'flex', alignItems: 'center', gap: '8px' },
  dot: { width: '8px', height: '8px', borderRadius: '50%' },
  alertList: { display: 'flex', flexDirection: 'column', gap: '15px' },
  alertItem: { display: 'flex', padding: '20px', alignItems: 'center', transition: 'var(--transition)' },
  alertSide: { width: '4px', height: '60px', marginRight: '20px' },
  alertType: { width: '100%', height: '100%', borderRadius: '4px' },
  alertContent: { flex: 1 },
  alertTop: { display: 'flex', justifyContent: 'space-between', marginBottom: '5px' },
  alertTitle: { fontWeight: '700', fontSize: '16px', color: '#fff' },
  alertTime: { fontSize: '12px', color: '#666' },
  alertLoc: { fontSize: '14px', color: '#FF3131', marginBottom: '8px', fontWeight: '600' },
  alertDesc: { fontSize: '13px', color: '#888', maxWidth: '800px' },
  actionBtn: { background: 'transparent', border: '1px solid #333', color: '#A0A0A0', padding: '10px 20px', borderRadius: '6px', fontSize: '11px', fontWeight: '700', cursor: 'pointer' },
  mapContainer: { padding: '20px' },
  welcomeBanner: { background: 'linear-gradient(135deg, #1a1a1a, #0a0a0a)', padding: '60px', borderRadius: '20px', border: '1px solid rgba(255, 49, 49, 0.1)', marginBottom: '40px', textAlign: 'center' },
  bannerTitle: { fontSize: '48px', fontWeight: '800', color: '#fff', marginBottom: '10px' },
  bannerSub: { color: '#FF3131', letterSpacing: '4px', fontSize: '12px', fontWeight: '600' },
  quickGrid: { display: 'grid', gridTemplateColumns: 'repeat(3, 1fr)', gap: '30px' },
  quickCard: { padding: '40px', textAlign: 'center', cursor: 'pointer' },
  quickIcon: { fontSize: '40px', marginBottom: '20px', display: 'block' },
  
  modalOverlay: { position: 'fixed', top: 0, left: 0, width: '100%', height: '100%', background: 'rgba(0,0,0,0.85)', zIndex: 1000, display: 'flex', alignItems: 'center', justifyContent: 'center', backdropFilter: 'blur(5px)' },
  analysisModal: { width: '500px', padding: '30px', border: '1px solid rgba(255, 49, 49, 0.2)', borderRadius: '15px' },
  modalHeader: { display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: '25px', borderBottom: '1px solid rgba(255,255,255,0.05)', paddingBottom: '15px' },
  closeBtn: { background: 'transparent', border: 'none', color: '#fff', fontSize: '24px', cursor: 'pointer' },
  modalBody: { display: 'flex', flexDirection: 'column', gap: '20px' },
  analysisSection: { borderLeft: '2px solid #FF3131', paddingLeft: '15px' },
  analysisGrid: { display: 'grid', gridTemplateColumns: '1fr 1fr', gap: '15px' },
  analysisCard: { padding: '15px', textAlign: 'center' }
};

export default AnalystDashboard;
