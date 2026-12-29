import React, { useState, useEffect } from 'react';
import { useNavigate } from 'react-router-dom';
import { MdSecurity, MdAnalytics, MdStorage, MdLock, MdPlayArrow, MdShield, MdFingerprint, MdVerifiedUser, MdGpsFixed, MdNotifications } from 'react-icons/md';

const Landing = () => {
  const navigate = useNavigate();
  const [scrolled, setScrolled] = useState(false);

  useEffect(() => {
    const handleScroll = () => setScrolled(window.scrollY > 50);
    window.addEventListener('scroll', handleScroll);
    return () => window.removeEventListener('scroll', handleScroll);
  }, []);

  return (
    <div style={styles.page}>
      {/* ===== NAVIGATION BAR ===== */}
      <nav style={{ ...styles.nav, ...(scrolled ? styles.navScrolled : {}) }}>
        <div style={styles.navInner}>
          <div style={styles.logoWrap}>
            <div style={styles.logoShield}>🛡️</div>
            <div>
              <div style={styles.logoName}>SENTINEL PRIME</div>
              <div style={styles.logoTag}>CRIME INTELLIGENCE PLATFORM</div>
            </div>
          </div>
          <div style={styles.navLinks}>
            <a href="#home" style={styles.navActive}>HOME</a>
            <a href="#features" style={styles.navLink}>FEATURES</a>
            <a href="#modules" style={styles.navLink}>MODULES</a>
            <a href="#about" style={styles.navLink}>ABOUT US</a>
            <a href="#contact" style={styles.navLink}>CONTACT</a>
          </div>
          <button onClick={() => navigate('/login')} style={styles.secureBtn}>
            <MdLock size={14} /> SECURE LOGIN
          </button>
        </div>
      </nav>

      {/* ===== HERO SECTION (FULL BACKGROUND IMAGE) ===== */}
      <section id="home" style={styles.hero}>
        <div style={styles.heroBg}></div>
        {/* Subtle left-side gradient only so text is readable */}
        <div style={styles.heroTextOverlay}></div>
        <div style={styles.scanLines}></div>

        <div style={styles.heroContent}>
          <h1 style={styles.heroTitle}>
            SENTINEL PRIME<br />
            <span style={styles.heroRed}>CRIME INTELLIGENCE</span><br />
            PLATFORM
          </h1>
          <p style={styles.heroSub}>
            Empowering law enforcement with unified data, advanced analytics,
            and real-time intelligence for a safer tomorrow.
          </p>
          <div style={styles.heroBtns}>
            <button onClick={() => navigate('/login')} style={styles.accessBtn}>
              <MdShield size={18} /> ACCESS PLATFORM
            </button>
            <button style={styles.watchBtn}>
              <MdPlayArrow size={20} /> WATCH OVERVIEW
            </button>
          </div>
        </div>

        {/* Floating HUD Elements */}
        <div style={styles.hudContainer}>
          <div style={styles.hudBox1}>
            <div style={styles.fpIcon}>🔴</div>
            <div style={styles.hudLabel}>IDENTITY MATCH</div>
            <div style={styles.hudSmall}>ID: 87394582</div>
            <div style={styles.hudRed}>MATCH: 98.2%</div>
          </div>
          <div style={styles.hudBox2}>
            <div style={styles.hudLabel}>CRIME HOTSPOT</div>
            <div style={styles.hudSmall}>ZONE_4 SECTOR_B</div>
            <div style={styles.hudDot}></div>
          </div>
          <div style={styles.hudBox3}>
            <div style={styles.hudLabel}>SUSPECT TRACKING</div>
            <div style={styles.hudSmall}>TRACKING...</div>
            <div style={styles.hudSmall}>ID: 67291-952</div>
          </div>
        </div>
      </section>

      {/* ===== MODULE 1 FEATURES (Secure Access & Identity) ===== */}
      <section id="features" style={styles.featSection}>
        <div style={styles.sectionHeader}>
          <div style={styles.moduleTag}>MODULE 1</div>
          <h2 style={styles.sectionTitle}>Secure Access & Identity Management</h2>
          <div style={styles.redLine}></div>
        </div>
        <div style={styles.featGrid}>
          <div style={styles.featCard} className="glass glass-hover">
            <div style={styles.featIconWrap}><MdFingerprint size={28} color="#FF3131" /></div>
            <h4 style={styles.featTitle}>Email OTP Verification</h4>
            <p style={styles.featDesc}>Two-factor authentication via email OTP. Users must verify identity before accessing the platform.</p>
          </div>
          <div style={styles.featCard} className="glass glass-hover">
            <div style={styles.featIconWrap}><MdVerifiedUser size={28} color="#FF3131" /></div>
            <h4 style={styles.featTitle}>Role-Based Access Control</h4>
            <p style={styles.featDesc}>Five distinct roles — Admin, Commander, Analyst, Officer & Public — each with tailored permissions and dashboards.</p>
          </div>
          <div style={styles.featCard} className="glass glass-hover">
            <div style={styles.featIconWrap}><MdSecurity size={28} color="#FF3131" /></div>
            <h4 style={styles.featTitle}>Login Anomaly Detection</h4>
            <p style={styles.featDesc}>Automated detection of brute-force and suspicious login attempts with real-time flagging for administrators.</p>
          </div>
          <div style={styles.featCard} className="glass glass-hover">
            <div style={styles.featIconWrap}><MdStorage size={28} color="#FF3131" /></div>
            <h4 style={styles.featTitle}>Audit Trail & Logging</h4>
            <p style={styles.featDesc}>Complete record of every system action — logins, data changes, and access attempts — stored in PostgreSQL.</p>
          </div>
        </div>
      </section>

      {/* ===== MODULE 2 FEATURES (Crime Forecast Engine) ===== */}
      <section id="modules" style={{...styles.featSection, background: 'rgba(255,49,49,0.02)'}}>
        <div style={styles.sectionHeader}>
          <div style={styles.moduleTag}>MODULE 2</div>
          <h2 style={styles.sectionTitle}>Crime Forecast Engine</h2>
          <div style={styles.redLine}></div>
        </div>
        <div style={styles.featGrid}>
          <div style={styles.featCard} className="glass glass-hover">
            <div style={styles.featIconWrap}><MdAnalytics size={28} color="#FF3131" /></div>
            <h4 style={styles.featTitle}>ML Crime Prediction</h4>
            <p style={styles.featDesc}>Random Forest & Logistic Regression models trained on historical data to predict high-risk zones with 99.13% accuracy.</p>
          </div>
          <div style={styles.featCard} className="glass glass-hover">
            <div style={styles.featIconWrap}><MdGpsFixed size={28} color="#FF3131" /></div>
            <h4 style={styles.featTitle}>Hotspot Heatmap</h4>
            <p style={styles.featDesc}>Interactive geospatial crime heatmap built with Leaflet.js showing real-time dangerous zones across the city.</p>
          </div>
          <div style={styles.featCard} className="glass glass-hover">
            <div style={styles.featIconWrap}><MdNotifications size={28} color="#FF3131" /></div>
            <h4 style={styles.featTitle}>Automated Risk Alerts</h4>
            <p style={styles.featDesc}>AI-generated threat alerts pushed to analyst dashboards when crime probability crosses critical thresholds.</p>
          </div>
          <div style={styles.featCard} className="glass glass-hover">
            <div style={styles.featIconWrap}><MdLock size={28} color="#FF3131" /></div>
            <h4 style={styles.featTitle}>JWT Bridge Authentication</h4>
            <p style={styles.featDesc}>Secure cross-module communication — Node.js tokens verified by Flask API ensuring end-to-end data integrity.</p>
          </div>
        </div>
      </section>

      {/* ===== BOTTOM STATS BAR ===== */}
      <footer style={styles.statsBar}>
        <div style={styles.statsInner}>
          <div style={styles.statsLeft}>
            <div style={styles.statsShield}>🛡️</div>
            <span style={styles.statsTagline}>
              BUILT FOR <span style={{ color: '#fff', fontWeight: '800' }}>JUSTICE</span>. DESIGNED FOR <span style={{ color: '#FF3131', fontWeight: '800' }}>INTELLIGENCE</span>.
            </span>
          </div>
          <div style={styles.statsRight}>
            <div style={styles.statBox}>
              <div style={styles.statNum}>1.2M+</div>
              <div style={styles.statLabel}>Records</div>
            </div>
            <div style={styles.statDivider}></div>
            <div style={styles.statBox}>
              <div style={styles.statNum}>320+</div>
              <div style={styles.statLabel}>Active Investigations</div>
            </div>
            <div style={styles.statDivider}></div>
            <div style={styles.statBox}>
              <div style={styles.statNum}>870+</div>
              <div style={styles.statLabel}>Arrests Supported</div>
            </div>
            <div style={styles.statDivider}></div>
            <div style={styles.statBox}>
              <div style={styles.statNum}>12</div>
              <div style={styles.statLabel}>Agencies Connected</div>
            </div>
          </div>
        </div>
      </footer>
    </div>
  );
};

const styles = {
  page: {
    minHeight: '100vh',
    background: '#020202',
    color: '#fff',
    fontFamily: '"Inter", "Outfit", sans-serif',
    position: 'relative',
    overflowX: 'hidden'
  },

  /* NAV */
  nav: {
    position: 'fixed', top: 0, left: 0, right: 0, zIndex: 1000,
    padding: '0 60px', height: '80px',
    display: 'flex', alignItems: 'center',
    transition: 'all 0.3s ease'
  },
  navScrolled: {
    background: 'rgba(2,2,2,0.95)',
    backdropFilter: 'blur(15px)',
    borderBottom: '1px solid rgba(255,49,49,0.1)'
  },
  navInner: { width: '100%', display: 'flex', alignItems: 'center', justifyContent: 'space-between' },
  logoWrap: { display: 'flex', alignItems: 'center', gap: '12px' },
  logoShield: { fontSize: '30px' },
  logoName: { fontSize: '18px', fontWeight: '900', letterSpacing: '2px', lineHeight: '1.1' },
  logoTag: { fontSize: '8px', color: '#666', letterSpacing: '1.5px', marginTop: '2px' },
  navLinks: { display: 'flex', gap: '35px' },
  navActive: { color: '#FF3131', textDecoration: 'none', fontSize: '11px', fontWeight: '800', letterSpacing: '2px', paddingBottom: '4px', borderBottom: '2px solid #FF3131' },
  navLink: { color: '#777', textDecoration: 'none', fontSize: '11px', fontWeight: '700', letterSpacing: '2px' },
  secureBtn: {
    background: 'transparent', border: '1px solid #FF3131', color: '#FF3131',
    padding: '10px 22px', borderRadius: '4px', fontSize: '11px', fontWeight: '800',
    letterSpacing: '1px', display: 'flex', alignItems: 'center', gap: '8px', cursor: 'pointer'
  },

  /* HERO */
  hero: {
    position: 'relative', height: '100vh',
    display: 'flex', alignItems: 'center',
    padding: '0 80px', overflow: 'hidden'
  },
  heroBg: {
    position: 'fixed', top: 0, left: 0, right: 0, bottom: 0,
    backgroundImage: 'url("/hero-bg.png")',
    backgroundSize: 'cover',
    backgroundPosition: 'center',
    zIndex: 0
  },
  heroTextOverlay: {
    position: 'absolute', top: 0, left: 0, bottom: 0,
    width: '55%',
    background: 'linear-gradient(90deg, rgba(2,2,2,0.85) 0%, rgba(2,2,2,0.6) 60%, transparent 100%)',
    zIndex: 1
  },
  scanLines: {
    position: 'absolute', top: 0, left: 0, right: 0, bottom: 0,
    background: 'repeating-linear-gradient(0deg, rgba(255,255,255,0.01) 0px, rgba(255,255,255,0.01) 1px, transparent 1px, transparent 3px)',
    zIndex: 2, pointerEvents: 'none'
  },
  heroContent: { position: 'relative', zIndex: 10, maxWidth: '650px' },
  heroTitle: {
    fontSize: '72px', fontWeight: '900', lineHeight: '0.95', letterSpacing: '-1px',
    marginBottom: '30px', textTransform: 'uppercase', fontFamily: '"Outfit", sans-serif'
  },
  heroRed: { color: '#FF3131' },
  heroSub: { fontSize: '16px', color: '#bbb', lineHeight: '1.7', marginBottom: '40px', maxWidth: '500px' },
  heroBtns: { display: 'flex', gap: '20px' },
  accessBtn: {
    background: '#FF3131', color: '#fff', border: 'none', padding: '15px 30px',
    borderRadius: '4px', fontSize: '13px', fontWeight: '800', letterSpacing: '1px',
    display: 'flex', alignItems: 'center', gap: '10px', cursor: 'pointer',
    boxShadow: '0 0 30px rgba(255,49,49,0.3)'
  },
  watchBtn: {
    background: 'rgba(255,255,255,0.08)', color: '#fff', border: '1px solid #555',
    padding: '15px 30px', borderRadius: '4px', fontSize: '13px', fontWeight: '700',
    letterSpacing: '1px', display: 'flex', alignItems: 'center', gap: '8px', cursor: 'pointer'
  },

  /* HUD */
  hudContainer: {
    position: 'absolute', top: '80px', right: 0, bottom: 0, width: '50%',
    zIndex: 5, pointerEvents: 'none'
  },
  hudBox1: {
    position: 'absolute', top: '10%', right: '25%',
    background: 'rgba(0,0,0,0.55)', backdropFilter: 'blur(8px)',
    border: '1px solid rgba(255,49,49,0.3)', padding: '15px 20px', minWidth: '160px'
  },
  hudBox2: {
    position: 'absolute', top: '45%', right: '12%',
    background: 'rgba(0,0,0,0.55)', backdropFilter: 'blur(8px)',
    border: '1px solid rgba(255,49,49,0.3)', padding: '15px 20px', minWidth: '160px'
  },
  hudBox3: {
    position: 'absolute', bottom: '18%', right: '6%',
    background: 'rgba(0,0,0,0.55)', backdropFilter: 'blur(8px)',
    border: '1px solid rgba(255,49,49,0.3)', padding: '15px 20px', minWidth: '160px'
  },
  fpIcon: { fontSize: '20px', marginBottom: '6px' },
  hudLabel: { fontSize: '11px', fontWeight: '800', letterSpacing: '1px', color: '#fff', marginBottom: '4px' },
  hudSmall: { fontSize: '10px', color: '#666', letterSpacing: '0.5px' },
  hudRed: { fontSize: '10px', color: '#FF3131', fontWeight: '700', marginTop: '2px' },
  hudDot: {
    width: '8px', height: '8px', background: '#FF3131', borderRadius: '50%', marginTop: '8px',
    boxShadow: '0 0 10px #FF3131, 0 0 20px rgba(255,49,49,0.5)',
    animation: 'glowPulse 2s infinite'
  },

  /* FEATURE SECTIONS */
  featSection: {
    padding: '80px 80px',
    borderTop: '1px solid rgba(255,255,255,0.05)',
    position: 'relative', zIndex: 10,
    background: 'rgba(2,2,2,0.85)',
    backdropFilter: 'blur(10px)'
  },
  sectionHeader: { textAlign: 'center', marginBottom: '50px' },
  moduleTag: {
    display: 'inline-block', padding: '5px 15px', background: 'rgba(255,49,49,0.1)',
    color: '#FF3131', borderRadius: '4px', fontSize: '10px', fontWeight: '800',
    letterSpacing: '2px', marginBottom: '15px', border: '1px solid rgba(255,49,49,0.2)'
  },
  sectionTitle: { fontSize: '28px', fontWeight: '800', letterSpacing: '1px', marginBottom: '15px' },
  redLine: { width: '60px', height: '3px', background: '#FF3131', margin: '0 auto' },
  featGrid: { display: 'grid', gridTemplateColumns: 'repeat(4, 1fr)', gap: '25px' },
  featCard: { padding: '30px', borderRadius: '12px' },
  featIconWrap: {
    width: '55px', height: '55px', borderRadius: '12px',
    border: '1px solid rgba(255,49,49,0.2)', background: 'rgba(255,49,49,0.05)',
    display: 'flex', alignItems: 'center', justifyContent: 'center', marginBottom: '18px'
  },
  featTitle: { fontSize: '15px', fontWeight: '700', color: '#fff', marginBottom: '10px' },
  featDesc: { fontSize: '12px', color: '#888', lineHeight: '1.7' },

  /* STATS BAR */
  statsBar: {
    background: 'rgba(2,2,2,0.9)', backdropFilter: 'blur(10px)',
    borderTop: '1px solid rgba(255,255,255,0.05)',
    padding: '25px 60px', position: 'relative', zIndex: 10
  },
  statsInner: { display: 'flex', alignItems: 'center', justifyContent: 'space-between' },
  statsLeft: { display: 'flex', alignItems: 'center', gap: '15px' },
  statsShield: { fontSize: '28px', opacity: 0.6 },
  statsTagline: { fontSize: '11px', fontWeight: '700', letterSpacing: '2px', color: '#555' },
  statsRight: { display: 'flex', alignItems: 'center', gap: '30px' },
  statBox: { textAlign: 'center' },
  statNum: { fontSize: '22px', fontWeight: '900', color: '#fff' },
  statLabel: { fontSize: '9px', color: '#555', fontWeight: '700', textTransform: 'uppercase', letterSpacing: '0.5px', marginTop: '3px' },
  statDivider: { width: '1px', height: '35px', background: 'rgba(255,255,255,0.08)' }
};

export default Landing;