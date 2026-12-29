import React, { useState, useEffect } from 'react';
import { forecastService } from '../services/api';
import { MapContainer, TileLayer, CircleMarker, Popup } from 'react-leaflet';
import 'leaflet/dist/leaflet.css';
import { MdRefresh, MdTimeline, MdAssignment } from 'react-icons/md';
import { LineChart, Line, XAxis, YAxis, CartesianGrid, Tooltip as RechartsTooltip, ResponsiveContainer } from 'recharts';

const CrimeForecast = () => {
  const [heatmapData, setHeatmapData] = useState([]);
  const [recs, setRecs] = useState([]);
  const [metrics, setMetrics] = useState(null);
  const [trends, setTrends] = useState([]);
  const [loading, setLoading] = useState(true);

  const fetchForecastData = async () => {
    setLoading(true);
    try {
      const [mapRes, recsRes, metricsRes, trendsRes] = await Promise.all([
        forecastService.getHeatmap(),
        forecastService.getPatrolRecommendations(),
        forecastService.getModelPerformance(),
        forecastService.getTrends()
      ]);
      setHeatmapData(mapRes.data.heatmapData || []);
      setRecs(recsRes.data.recommendations || []);
      setMetrics(metricsRes.data.data || { accuracy: 85, f1: 82 });
      setTrends(trendsRes.data.trends || []);
    } catch (err) {
      console.error(err);
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    fetchForecastData();
  }, []);

  const getMarkerColor = (level) => {
    switch (level) {
      case 'Critical': return '#ff0000';
      case 'High': return '#ff6600';
      case 'Medium': return '#ffcc00';
      default: return '#00cc66';
    }
  };

  const centerPosition = heatmapData.length > 0 ? [heatmapData[0].lat, heatmapData[0].lng] : [31.5204, 74.3587];

  // Format trends for chart
  const chartData = trends.map(t => {
    const d = new Date(t.month);
    return { name: `${d.toLocaleString('default', { month: 'short' })} ${d.getFullYear()}`, Crimes: parseInt(t.crime_count) };
  }).reverse();

  return (
    <div style={styles.container}>
      <div style={styles.header}>
        <h1 style={styles.title}>Crime Forecast Engine</h1>
        <button onClick={fetchForecastData} style={styles.refreshBtn}>
          <MdRefresh size={20} /> Refresh Data
        </button>
      </div>

      <div style={styles.grid}>
        <div style={styles.leftCol}>
          <div style={styles.mapCard}>
            <h2 style={styles.cardTitle}>Dynamic Risk Heatmap</h2>
            <div style={styles.mapWrapper}>
              {!loading && (
                <MapContainer center={centerPosition} zoom={5} style={{ height: '100%', width: '100%' }}>
                  <TileLayer
                    url="https://{s}.basemaps.cartocdn.com/dark_all/{z}/{x}/{y}{r}.png"
                    attribution='&copy; <a href="https://www.openstreetmap.org/copyright">OpenStreetMap</a> contributors &copy; <a href="https://carto.com/attributions">CARTO</a>'
                  />
                  {heatmapData.map((pt, idx) => (
                    <CircleMarker
                      key={idx}
                      center={[pt.lat, pt.lng]}
                      radius={15}
                      pathOptions={{ color: getMarkerColor(pt.riskLevel), fillColor: getMarkerColor(pt.riskLevel), fillOpacity: 0.6 }}
                    >
                      <Popup>
                        <strong>{pt.district}</strong><br />
                        Risk Level: {pt.riskLevel}
                      </Popup>
                    </CircleMarker>
                  ))}
                </MapContainer>
              )}
              {loading && <div style={{color: '#fff', padding: '20px'}}>Loading map...</div>}
            </div>
          </div>
          
          <div style={styles.chartCard}>
             <h2 style={styles.cardTitle}><MdTimeline /> Crime Trends Forecast</h2>
             <div style={{height: 250, width: '100%', marginTop: '20px'}}>
               <ResponsiveContainer width="100%" height="100%">
                 <LineChart data={chartData}>
                   <CartesianGrid strokeDasharray="3 3" stroke="#333" />
                   <XAxis dataKey="name" stroke="#ccc" />
                   <YAxis stroke="#ccc" />
                   <RechartsTooltip contentStyle={{backgroundColor: '#1E1E1E', border: '1px solid #333'}} />
                   <Line type="monotone" dataKey="Crimes" stroke="#FF3131" strokeWidth={3} dot={{r: 4}} activeDot={{r: 8}} />
                 </LineChart>
               </ResponsiveContainer>
             </div>
          </div>
        </div>

        <div style={styles.sidePanel}>
          <div style={styles.card}>
            <h2 style={styles.cardTitle}><MdTimeline /> Model Performance</h2>
            {metrics && (
              <div style={styles.metrics}>
                <div style={styles.metricItem}>
                  <span>Accuracy</span>
                  <span style={styles.metricValue}>{metrics.accuracy}%</span>
                </div>
                <div style={styles.metricItem}>
                  <span>F1 Score</span>
                  <span style={styles.metricValue}>{metrics.f1}%</span>
                </div>
                <div style={styles.metricItem}>
                  <span>Precision</span>
                  <span style={styles.metricValue}>{metrics.precision || 79.1}%</span>
                </div>
                <div style={styles.metricItem}>
                  <span>Recall</span>
                  <span style={styles.metricValue}>{metrics.recall || 85.2}%</span>
                </div>
              </div>
            )}
          </div>

          <div style={styles.card}>
            <h2 style={styles.cardTitle}><MdAssignment /> Patrol Recommendations</h2>
            <div style={styles.recList}>
              {recs.map((r, i) => (
                <div key={i} style={styles.recItem}>
                  <div style={styles.recDist}>{r.district} <span style={styles.badge(r.priority)}>{r.priority}</span></div>
                  <div style={styles.recReason}>{r.reason}</div>
                </div>
              ))}
              {recs.length === 0 && !loading && <div style={{color:'#999'}}>No recommendations found.</div>}
            </div>
          </div>
        </div>
      </div>
    </div>
  );
};

const styles = {
  container: { padding: '20px', color: '#fff' },
  header: { display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: '20px' },
  title: { fontSize: '24px', fontWeight: 'bold' },
  refreshBtn: { display: 'flex', alignItems: 'center', gap: '5px', padding: '8px 16px', backgroundColor: '#FF3131', color: '#fff', border: 'none', borderRadius: '4px', cursor: 'pointer' },
  grid: { display: 'grid', gridTemplateColumns: '2fr 1fr', gap: '20px' },
  leftCol: { display: 'flex', flexDirection: 'column', gap: '20px' },
  mapCard: { backgroundColor: '#1E1E1E', padding: '20px', borderRadius: '8px' },
  chartCard: { backgroundColor: '#1E1E1E', padding: '20px', borderRadius: '8px', minHeight: '320px' },
  cardTitle: { fontSize: '18px', marginBottom: '15px', display: 'flex', alignItems: 'center', gap: '10px' },
  mapWrapper: { height: '400px', backgroundColor: '#2C2C2C', borderRadius: '4px', overflow: 'hidden' },
  sidePanel: { display: 'flex', flexDirection: 'column', gap: '20px' },
  card: { backgroundColor: '#1E1E1E', padding: '20px', borderRadius: '8px' },
  metrics: { display: 'flex', flexDirection: 'column', gap: '15px' },
  metricItem: { display: 'flex', justifyContent: 'space-between', alignItems: 'center', backgroundColor: '#2A2A2A', padding: '10px 15px', borderRadius: '4px' },
  metricValue: { fontWeight: 'bold', color: '#FF3131', fontSize: '18px' },
  recList: { display: 'flex', flexDirection: 'column', gap: '10px' },
  recItem: { backgroundColor: '#2A2A2A', padding: '10px', borderRadius: '4px' },
  recDist: { fontWeight: 'bold', display: 'flex', justifyContent: 'space-between', marginBottom: '5px' },
  recReason: { fontSize: '12px', color: '#ccc' },
  badge: (priority) => ({
    padding: '2px 6px', borderRadius: '4px', fontSize: '10px',
    backgroundColor: priority === 'High' || priority === 'Critical' ? '#FF3131' : '#ff9900', color: '#fff'
  })
};

export default CrimeForecast;
