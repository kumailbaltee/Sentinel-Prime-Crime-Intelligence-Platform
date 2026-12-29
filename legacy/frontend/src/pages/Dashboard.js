import React, { useState, useEffect } from 'react';
import api from '../services/api';
import { MdSecurity, MdWarning, MdPeople, MdFolder, MdTrendingUp, MdGavel } from 'react-icons/md';

const Dashboard = () => {
  const [stats, setStats] = useState(null);
  const [loading, setLoading] = useState(true);
  const user = JSON.parse(localStorage.getItem('user') || '{}');

  useEffect(() => {
    fetchStats();
  }, []);

  const fetchStats = async () => {
    try {
      const res = await api.get('/dashboard/stats');
      setStats(res.data);
    } catch (e) {
      console.error('Failed to load dashboard stats', e);
    } finally { setLoading(false); }
  };

  const statCards = stats ? [
    { label: 'Total Cases', value: stats.totalCases || 0, icon: <MdFolder size={28} />, color: '#3B82F6', bg: '#1E3A5F' },
    { label: 'Open Cases', value: stats.openCases || 0, icon: <MdGavel size={28} />, color: '#F59E0B', bg: '#3D2E0A' },
    { label: 'Total Offenders', value: stats.totalOffenders || 0, icon: <MdPeople size={28} />, color: '#8B5CF6', bg: '#2D1B69' },
    { label: 'Watchlist Active', value: stats.watchlistActive || 0, icon: <MdWarning size={28} />, color: '#DC2626', bg: '#3D1A1A' },
    { label: 'Threat Reports', value: stats.totalThreats || 0, icon: <MdSecurity size={28} />, color: '#10B981', bg: '#0A3D2E' },
    { label: 'Critical Threats', value: stats.criticalThreats || 0, icon: <MdTrendingUp size={28} />, color: '#EF4444', bg: '#3D1A1A' },
  ] : [];

  return (
    <div style={{ padding: 24, color: '#E0E0E0', fontFamily: '"Inter", sans-serif' }}>
      {/* Header */}
      <div style={{ marginBottom: 28 }}>
        <h1 style={{ fontSize: '2rem', fontWeight: 'bold', color: '#fff', margin: 0 }}>
          Welcome back, {user.name || 'Officer'} 👋
        </h1>
        <p style={{ color: '#9CA3AF', margin: '6px 0 0 0' }}>
          Sentinel Prime Command Dashboard — {new Date().toLocaleDateString('en-US', { weekday: 'long', year: 'numeric', month: 'long', day: 'numeric' })}
        </p>
      </div>

      {loading ? (
        <div style={{ textAlign: 'center', padding: '60px', color: '#6B7280' }}>Loading dashboard...</div>
      ) : (
        <>
          {/* Stats Grid */}
          <div style={{ display: 'grid', gridTemplateColumns: 'repeat(3, 1fr)', gap: 16, marginBottom: 28 }}>
            {statCards.map(s => (
              <div key={s.label} style={{
                backgroundColor: '#111827', borderRadius: 12, padding: '20px 24px',
                border: `1px solid ${s.color}25`, display: 'flex', alignItems: 'center', gap: 16,
                transition: 'transform 0.2s', cursor: 'default'
              }}>
                <div style={{ width: 52, height: 52, borderRadius: 12, backgroundColor: s.bg, display: 'flex', alignItems: 'center', justifyContent: 'center', color: s.color }}>
                  {s.icon}
                </div>
                <div>
                  <div style={{ color: '#6B7280', fontSize: '0.8rem', textTransform: 'uppercase', letterSpacing: '0.08em' }}>{s.label}</div>
                  <div style={{ color: '#fff', fontSize: '1.8rem', fontWeight: 'bold', lineHeight: 1.1, marginTop: 2 }}>{s.value}</div>
                </div>
              </div>
            ))}
          </div>

          {/* Recent Activity */}
          <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: 20 }}>
            {/* Recent Cases */}
            <div style={{ backgroundColor: '#111827', borderRadius: 12, padding: 24, border: '1px solid #1F2937' }}>
              <h3 style={{ color: '#fff', margin: '0 0 16px 0', display: 'flex', alignItems: 'center', gap: 8 }}>
                <MdFolder color="#3B82F6" /> Recent Cases
              </h3>
              {(stats?.recentCases || []).length === 0 ? (
                <div style={{ color: '#6B7280', textAlign: 'center', padding: '24px 0' }}>No cases yet</div>
              ) : (
                (stats?.recentCases || []).map((c, i) => (
                  <div key={i} style={{ padding: '12px 0', borderBottom: i < (stats.recentCases.length - 1) ? '1px solid #1F2937' : 'none', display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
                    <div>
                      <div style={{ color: '#fff', fontWeight: 'bold', fontSize: '0.9rem' }}>{c.title}</div>
                      <div style={{ color: '#6B7280', fontSize: '0.75rem', fontFamily: 'monospace' }}>{c.case_number}</div>
                    </div>
                    <div style={{ display: 'flex', gap: 8, alignItems: 'center' }}>
                      <span style={{
                        padding: '3px 8px', borderRadius: 12, fontSize: '0.7rem', fontWeight: 'bold',
                        backgroundColor: c.status === 'open' ? '#F59E0B20' : c.status === 'active' ? '#10B98120' : '#6B728020',
                        color: c.status === 'open' ? '#F59E0B' : c.status === 'active' ? '#10B981' : '#6B7280'
                      }}>{c.status?.toUpperCase()}</span>
                      {c.priority && (
                        <span style={{
                          padding: '3px 8px', borderRadius: 12, fontSize: '0.7rem', fontWeight: 'bold',
                          backgroundColor: c.priority === 'critical' ? '#DC262620' : c.priority === 'high' ? '#F59E0B20' : '#3B82F620',
                          color: c.priority === 'critical' ? '#DC2626' : c.priority === 'high' ? '#F59E0B' : '#3B82F6'
                        }}>{c.priority?.toUpperCase()}</span>
                      )}
                    </div>
                  </div>
                ))
              )}
            </div>

            {/* Recent Threats */}
            <div style={{ backgroundColor: '#111827', borderRadius: 12, padding: 24, border: '1px solid #1F2937' }}>
              <h3 style={{ color: '#fff', margin: '0 0 16px 0', display: 'flex', alignItems: 'center', gap: 8 }}>
                <MdSecurity color="#DC2626" /> Recent Threat Reports
              </h3>
              {(stats?.recentThreats || []).length === 0 ? (
                <div style={{ color: '#6B7280', textAlign: 'center', padding: '24px 0' }}>No threats reported</div>
              ) : (
                (stats?.recentThreats || []).map((t, i) => (
                  <div key={i} style={{ padding: '12px 0', borderBottom: i < (stats.recentThreats.length - 1) ? '1px solid #1F2937' : 'none', display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
                    <div>
                      <div style={{ color: '#fff', fontWeight: 'bold', fontSize: '0.9rem' }}>{t.title}</div>
                      <div style={{ color: '#6B7280', fontSize: '0.75rem' }}>{t.submitted_at ? new Date(t.submitted_at).toLocaleDateString() : 'N/A'}</div>
                    </div>
                    <span style={{
                      padding: '3px 10px', borderRadius: 12, fontSize: '0.75rem', fontWeight: 'bold',
                      backgroundColor: t.threat_level === 'Critical' ? '#DC262620' : t.threat_level === 'High' ? '#F59E0B20' : t.threat_level === 'Medium' ? '#3B82F620' : '#10B98120',
                      color: t.threat_level === 'Critical' ? '#DC2626' : t.threat_level === 'High' ? '#F59E0B' : t.threat_level === 'Medium' ? '#3B82F6' : '#10B981'
                    }}>{t.threat_level}</span>
                  </div>
                ))
              )}
            </div>
          </div>

          {/* Quick Nav */}
          <div style={{ marginTop: 28 }}>
            <h3 style={{ color: '#fff', marginBottom: 16 }}>Quick Access</h3>
            <div style={{ display: 'grid', gridTemplateColumns: 'repeat(6, 1fr)', gap: 12 }}>
              {[
                { label: 'Crime Forecast', path: '/forecast', color: '#3B82F6', icon: '📊' },
                { label: 'Threat Intel', path: '/intelligence', color: '#DC2626', icon: '🔍' },
                { label: 'Profiler', path: '/profiler', color: '#8B5CF6', icon: '🧠' },
                { label: 'Registry', path: '/registry', color: '#F59E0B', icon: '📋' },
                { label: 'Cases', path: '/cases', color: '#10B981', icon: '📁' },
                { label: 'Audit Logs', path: '/audit-logs', color: '#6B7280', icon: '📝' },
              ].map(item => (
                <a key={item.path} href={item.path} style={{
                  textDecoration: 'none', backgroundColor: '#111827', borderRadius: 12, padding: '20px 16px',
                  textAlign: 'center', border: `1px solid ${item.color}30`, transition: 'all 0.2s', display: 'block'
                }}>
                  <div style={{ fontSize: '1.8rem', marginBottom: 8 }}>{item.icon}</div>
                  <div style={{ color: item.color, fontWeight: 'bold', fontSize: '0.85rem' }}>{item.label}</div>
                </a>
              ))}
            </div>
          </div>
        </>
      )}
    </div>
  );
};

export default Dashboard;