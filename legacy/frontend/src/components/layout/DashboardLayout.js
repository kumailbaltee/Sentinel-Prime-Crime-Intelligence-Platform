import React, { useState, useEffect } from 'react';
import { useNavigate } from 'react-router-dom';
import Sidebar from './Sidebar';
import Header from './Header';

const DashboardLayout = ({ children }) => {
  const [user, setUser] = useState(null);
  const navigate = useNavigate();

  useEffect(() => {
    const token = localStorage.getItem('sentinel_token') || localStorage.getItem('token');
    const savedUser = localStorage.getItem('sentinel_user') || localStorage.getItem('user');
    
    if (!token || !savedUser) {
      navigate('/login');
      return;
    }
    
    setUser(JSON.parse(savedUser));
  }, [navigate]);

  if (!user) return <div style={styles.loading}>INITIALIZING SECURE LINK...</div>;

  return (
    <div style={styles.layout}>
      <Sidebar user={user} />
      <div style={styles.mainContent}>
        {/* Pass user to header if it needs it */}
        <Header user={user} />
        <main style={styles.pageContent}>
          {children}
        </main>
      </div>
    </div>
  );
};

const styles = {
  layout: {
    display: 'flex',
    minHeight: '100vh',
    background: '#050505',
    color: '#fff'
  },
  mainContent: {
    flex: 1,
    marginLeft: '280px', // We can adjust this dynamically if needed, but flex takes care of the rest generally if sidebar is fixed. Wait, Sidebar is fixed.
    display: 'flex',
    flexDirection: 'column',
    position: 'relative',
    background: 'radial-gradient(circle at 50% 0%, rgba(255, 49, 49, 0.03), transparent 70%)',
    // In a real app we'd want to adjust margin-left when Sidebar collapses. We can leave it as is or improve it.
    // For simplicity, let's keep it 280px or we can make it auto.
    paddingLeft: '280px',
    marginLeft: 0,
    minHeight: '100vh',
    boxSizing: 'border-box'
  },
  pageContent: {
    flex: 1,
    position: 'relative',
    zIndex: 1,
    padding: '20px',
    overflowY: 'auto'
  },
  loading: {
    display: 'flex',
    alignItems: 'center',
    justifyContent: 'center',
    height: '100vh',
    color: '#FF3131',
    letterSpacing: '4px',
    fontWeight: '800',
    fontSize: '14px',
    background: '#050505'
  }
};

export default DashboardLayout;