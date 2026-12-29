import React, { useState } from 'react';
import { useNavigate, useLocation } from 'react-router-dom';
import { 
  MdDashboard, 
  MdMap, 
  MdSecurity, 
  MdAnalytics, 
  MdReport, 
  MdSettings, 
  MdLogout,
  MdHistory,
  MdPeople,
  MdGpsFixed,
  MdPerson,
  MdMenu,
  MdClose,
  MdCheckCircle,
  MdLock
} from 'react-icons/md';

const Sidebar = ({ user }) => {
  const navigate = useNavigate();
  const location = useLocation();
  const [collapsed, setCollapsed] = useState(false);

  // Fallback if role is missing, but typically it should be admin, officer, or analyst
  const role = user?.role ? user.role.toLowerCase() : 'public';

  const menuItems = {
    admin: [
      { path: '/dashboard', icon: <MdDashboard />, label: 'Dashboard' },
      { path: '/forecast', icon: <MdMap />, label: 'Crime Forecast' },
      { path: '/intelligence', icon: <MdSecurity />, label: 'Threat Analyzer' },
      { path: '/profiler', icon: <MdAnalytics />, label: 'Behavior Profiler' },
      { path: '/registry', icon: <MdPeople />, label: 'Criminal Registry' },
      { path: '/cases', icon: <MdHistory />, label: 'Case Management' },
      { path: '/vault', icon: <MdLock />, label: 'Evidence Vault' },
      { path: '/approvals', icon: <MdCheckCircle />, label: 'Approvals' },
      { path: '/audit-logs', icon: <MdSettings />, label: 'Audit Logs' },
    ],
    commander: [
      { path: '/dashboard', icon: <MdDashboard />, label: 'Dashboard' },
      { path: '/forecast', icon: <MdMap />, label: 'Crime Forecast' },
      { path: '/intelligence', icon: <MdSecurity />, label: 'Threat Analyzer' },
      { path: '/profiler', icon: <MdAnalytics />, label: 'Behavior Profiler' },
      { path: '/registry', icon: <MdPeople />, label: 'Criminal Registry' },
      { path: '/cases', icon: <MdHistory />, label: 'Case Management' },
      { path: '/vault', icon: <MdLock />, label: 'Evidence Vault' },
      { path: '/approvals', icon: <MdCheckCircle />, label: 'Approvals' },
    ],
    analyst: [
      { path: '/dashboard', icon: <MdDashboard />, label: 'Dashboard' },
      { path: '/forecast', icon: <MdMap />, label: 'Crime Forecast' },
      { path: '/intelligence', icon: <MdSecurity />, label: 'Threat Analyzer' },
      { path: '/profiler', icon: <MdAnalytics />, label: 'Behavior Profiler' },
      { path: '/registry', icon: <MdPeople />, label: 'Criminal Registry' },
      { path: '/vault', icon: <MdLock />, label: 'Evidence Vault' },
    ],
    officer: [
      { path: '/dashboard', icon: <MdDashboard />, label: 'Dashboard' },
      { path: '/cases', icon: <MdHistory />, label: 'Case Management' },
      { path: '/vault', icon: <MdLock />, label: 'Evidence Vault' },
      { path: '/registry', icon: <MdPeople />, label: 'Criminal Registry' },
    ],
    public: [
      { path: '/dashboard', icon: <MdDashboard />, label: 'Dashboard' }
    ]
  };

  const currentMenu = menuItems[role] || menuItems.public;

  const handleLogout = () => {
    localStorage.removeItem('sentinel_token');
    localStorage.removeItem('sentinel_user');
    localStorage.removeItem('token');
    localStorage.removeItem('user');
    window.location.href = '/login';
  };

  return (
    <div style={{...styles.sidebar, width: collapsed ? '80px' : '280px'}}>
      <div style={styles.logoSection}>
        {!collapsed && (
          <div>
            <h2 style={styles.logoText}>SENTINEL PRIME</h2>
            <div style={styles.logoSub}>INTELLIGENCE v2.4</div>
          </div>
        )}
        <button onClick={() => setCollapsed(!collapsed)} style={styles.toggleBtn}>
          {collapsed ? <MdMenu size={24} /> : <MdClose size={24} />}
        </button>
      </div>

      <div style={{...styles.profileSection, justifyContent: collapsed ? 'center' : 'flex-start'}} className="glass">
        <div style={styles.avatar}>{user?.name?.[0]?.toUpperCase() || 'U'}</div>
        {!collapsed && (
          <div style={styles.profileInfo}>
            <div style={styles.profileName}>{user?.name || 'User'}</div>
            <div style={styles.profileRole}>{role.toUpperCase()}</div>
          </div>
        )}
      </div>

      <nav style={styles.nav}>
        {currentMenu.map((item) => {
          const isActive = location.pathname.startsWith(item.path);
          return (
            <div 
              key={item.path}
              onClick={() => navigate(item.path)}
              style={{
                ...styles.navItem,
                ...(isActive ? styles.navItemActive : {}),
                justifyContent: collapsed ? 'center' : 'flex-start'
              }}
              title={collapsed ? item.label : ""}
            >
              <span style={{
                ...styles.icon,
                color: isActive ? '#FF3131' : '#A0A0A0'
              }}>{item.icon}</span>
              {!collapsed && <span style={styles.label}>{item.label}</span>}
              {isActive && !collapsed && <div style={styles.activeIndicator}></div>}
            </div>
          );
        })}
      </nav>

      <button onClick={handleLogout} style={{...styles.logoutBtn, justifyContent: collapsed ? 'center' : 'flex-start'}} title="Logout">
        <MdLogout size={20} />
        {!collapsed && <span>TERMINATE SESSION</span>}
      </button>
    </div>
  );
};

const styles = {
  sidebar: {
    height: '100vh',
    background: '#080808',
    borderRight: '1px solid rgba(255,255,255,0.05)',
    display: 'flex',
    flexDirection: 'column',
    padding: '30px 20px',
    position: 'fixed',
    left: 0,
    top: 0,
    zIndex: 100,
    transition: 'width 0.3s ease'
  },
  logoSection: {
    display: 'flex',
    alignItems: 'center',
    justifyContent: 'space-between',
    marginBottom: '40px',
    padding: '0 10px',
    minHeight: '40px'
  },
  logoText: {
    fontSize: '20px',
    fontWeight: '800',
    letterSpacing: '2px',
    color: '#fff',
    margin: 0
  },
  logoSub: {
    fontSize: '10px',
    color: '#FF3131',
    letterSpacing: '2px',
    marginTop: '5px'
  },
  toggleBtn: {
    background: 'none',
    border: 'none',
    color: '#fff',
    cursor: 'pointer'
  },
  profileSection: {
    display: 'flex',
    alignItems: 'center',
    gap: '15px',
    padding: '15px',
    marginBottom: '40px',
    borderRadius: '8px',
    background: 'rgba(255,255,255,0.05)'
  },
  avatar: {
    width: '45px',
    height: '45px',
    background: 'linear-gradient(135deg, #FF3131, #8B0000)',
    borderRadius: '12px',
    display: 'flex',
    alignItems: 'center',
    justifyContent: 'center',
    fontWeight: 'bold',
    fontSize: '20px',
    boxShadow: '0 0 15px rgba(255, 49, 49, 0.3)',
    flexShrink: 0
  },
  profileInfo: {
    flex: 1,
    overflow: 'hidden'
  },
  profileName: {
    fontWeight: '600',
    fontSize: '14px',
    color: '#fff',
    whiteSpace: 'nowrap',
    overflow: 'hidden',
    textOverflow: 'ellipsis'
  },
  profileRole: {
    fontSize: '10px',
    color: '#FF3131',
    fontWeight: '700',
    letterSpacing: '1px'
  },
  nav: {
    flex: 1,
    display: 'flex',
    flexDirection: 'column',
    gap: '8px',
    overflowY: 'auto'
  },
  navItem: {
    display: 'flex',
    alignItems: 'center',
    gap: '15px',
    padding: '14px 15px',
    borderRadius: '10px',
    cursor: 'pointer',
    position: 'relative',
    transition: 'all 0.2s ease',
    border: '1px solid transparent'
  },
  navItemActive: {
    background: 'rgba(255, 49, 49, 0.05)',
    border: '1px solid rgba(255, 49, 49, 0.2)'
  },
  icon: {
    fontSize: '22px',
    display: 'flex',
    alignItems: 'center'
  },
  label: {
    fontSize: '14px',
    fontWeight: '500',
    color: '#D1D1D1',
    whiteSpace: 'nowrap'
  },
  activeIndicator: {
    position: 'absolute',
    left: '-20px',
    width: '4px',
    height: '24px',
    background: '#FF3131',
    borderRadius: '0 4px 4px 0',
    boxShadow: '0 0 10px #FF3131'
  },
  logoutBtn: {
    marginTop: 'auto',
    display: 'flex',
    alignItems: 'center',
    gap: '12px',
    padding: '14px',
    borderRadius: '10px',
    border: '1px solid rgba(255, 255, 255, 0.05)',
    background: 'transparent',
    color: '#A0A0A0',
    cursor: 'pointer',
    fontSize: '12px',
    fontWeight: '600',
    letterSpacing: '1px'
  }
};

export default Sidebar;