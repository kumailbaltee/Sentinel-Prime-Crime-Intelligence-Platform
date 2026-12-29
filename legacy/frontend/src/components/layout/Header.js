import { MdNotificationsNone, MdSearch, MdOutlineHistory, MdLogout } from 'react-icons/md';
import { useNavigate } from 'react-router-dom';

const Header = ({ activeTab }) => {
  const navigate = useNavigate();
  
  const handleLogout = () => {
    localStorage.removeItem('token');
    localStorage.removeItem('user');
    navigate('/login');
  };

  return (
    <header style={styles.header}>
      <div style={styles.searchBox} className="glass">
        <MdSearch size={20} color="#666" />
        <input type="text" placeholder="Search..." style={styles.searchInput} />
      </div>

      <div style={styles.actions}>
        <div style={styles.timestamp} className="glass">
          <MdOutlineHistory color="#FF3131" />
          <span>{new Date().toLocaleDateString('en-GB', { day: '2-digit', month: 'short', year: 'numeric' })}</span>
        </div>
        
        <div style={styles.iconBtn} className="glass glass-hover" onClick={handleLogout} title="Logout">
          <MdLogout size={20} color="#fff" />
        </div>

        <div style={styles.status} className="glass">
          <div style={styles.pulse}></div>
          <span>SECURE_LINK_ACTIVE</span>
        </div>
      </div>
    </header>
  );
};

const styles = {
  header: {
    height: '80px',
    padding: '0 40px',
    display: 'flex',
    alignItems: 'center',
    justifyContent: 'space-between',
    background: 'rgba(5, 5, 5, 0.5)',
    backdropFilter: 'blur(10px)',
    borderBottom: '1px solid rgba(255, 255, 255, 0.05)',
    position: 'sticky',
    top: 0,
    zIndex: 90
  },
  searchBox: {
    display: 'flex',
    alignItems: 'center',
    gap: '12px',
    padding: '10px 20px',
    width: '400px',
    border: '1px solid rgba(255, 255, 255, 0.03)'
  },
  searchInput: {
    background: 'transparent',
    border: 'none',
    padding: 0,
    fontSize: '13px',
    width: '100%',
    color: '#fff',
    outline: 'none',
    boxShadow: 'none'
  },
  actions: {
    display: 'flex',
    alignItems: 'center',
    gap: '20px'
  },
  timestamp: {
    padding: '8px 16px',
    fontSize: '12px',
    fontWeight: '600',
    display: 'flex',
    alignItems: 'center',
    gap: '8px',
    color: '#A0A0A0'
  },
  iconBtn: {
    width: '40px',
    height: '40px',
    display: 'flex',
    alignItems: 'center',
    justifyContent: 'center',
    cursor: 'pointer',
    position: 'relative',
    borderRadius: '10px'
  },
  badge: {
    position: 'absolute',
    top: '5px',
    right: '5px',
    background: '#FF3131',
    color: '#fff',
    fontSize: '10px',
    fontWeight: '800',
    width: '16px',
    height: '16px',
    borderRadius: '50%',
    display: 'flex',
    alignItems: 'center',
    justifyContent: 'center',
    border: '2px solid #080808'
  },
  status: {
    padding: '8px 16px',
    fontSize: '10px',
    fontWeight: '800',
    color: '#FF3131',
    letterSpacing: '1px',
    display: 'flex',
    alignItems: 'center',
    gap: '10px',
    background: 'rgba(255, 49, 49, 0.05)'
  },
  pulse: {
    width: '6px',
    height: '6px',
    background: '#FF3131',
    borderRadius: '50%',
    boxShadow: '0 0 10px #FF3131',
    animation: 'glowPulse 2s infinite'
  }
};

export default Header;