import React, { useState } from 'react';
import axios from 'axios';
import { useNavigate, Link } from 'react-router-dom';
import { MdLock, MdEmail, MdVisibility, MdVisibilityOff } from 'react-icons/md';
import { GoogleLogin } from '@react-oauth/google';

const Login = () => {
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [error, setError] = useState('');
  const [loading, setLoading] = useState(false);
  const [showPass, setShowPass] = useState(false);
  const [mfaRequired, setMfaRequired] = useState(false);
  const [mfaUserId, setMfaUserId] = useState(null);
  const [otpCode, setOtpCode] = useState('');
  const navigate = useNavigate();

  const handleGoogleSuccess = async (credentialResponse) => {
    setLoading(true);
    setError('');
    try {
      const response = await axios.post('http://localhost:5000/api/auth/google-login', { 
        token: credentialResponse.credential 
      });
      if (response.data.success) {
        localStorage.setItem('sentinel_token', response.data.token);
        if (response.data.refreshToken) {
          localStorage.setItem('sentinel_refresh_token', response.data.refreshToken);
        }
        localStorage.setItem('user', JSON.stringify(response.data.user));
        navigate('/dashboard');
      }
    } catch (err) {
      setError(err.response?.data?.message || 'Google login failed');
    } finally {
      setLoading(false);
    }
  };

  const handleSubmit = async (e) => {
    e.preventDefault();
    setLoading(true);
    setError('');
    try {
      const response = await axios.post('http://localhost:5000/api/auth/login', { email, password });
      if (response.data.success) {
        if (response.data.requiresMFA) {
          setMfaRequired(true);
          setMfaUserId(response.data.userId);
          if (response.data.otpCode) setOtpCode(response.data.otpCode);
        } else {
          localStorage.setItem('sentinel_token', response.data.token);
          if (response.data.refreshToken) {
            localStorage.setItem('sentinel_refresh_token', response.data.refreshToken);
          }
          localStorage.setItem('user', JSON.stringify(response.data.user));
          navigate('/dashboard');
        }
      }
    } catch (err) {
      setError(err.response?.data?.message || 'Invalid credentials');
    } finally {
      setLoading(false);
    }
  };

  const handleMFA = async (e) => {
    e.preventDefault();
    setLoading(true);
    setError('');
    try {
      const response = await axios.post('http://localhost:5000/api/auth/verify-login-mfa', { userId: mfaUserId, otpCode });
      if (response.data.success) {
        localStorage.setItem('sentinel_token', response.data.token);
        if (response.data.refreshToken) {
          localStorage.setItem('sentinel_refresh_token', response.data.refreshToken);
        }
        localStorage.setItem('user', JSON.stringify(response.data.user));
        // Update axios headers if possible, or just let AuthContext pick it up.
        // Navigate
        navigate('/dashboard');
        window.location.reload(); // Quick refresh to ensure AuthContext picks up new token
      }
    } catch (err) {
      setError(err.response?.data?.message || 'Invalid OTP');
    } finally {
      setLoading(false);
    }
  };

  return (
    <div style={styles.page}>
      <div style={styles.gridOverlay}></div>
      <div style={styles.glowOrb}></div>

      {/* Left Branding */}
      <div style={styles.leftPanel}>
        <div style={styles.brandBox}>
          <div style={styles.shieldIcon}>🛡️</div>
          <h1 style={styles.brandName}>SENTINEL<br/>PRIME</h1>
          <div style={styles.brandLine}></div>
          <p style={styles.brandTag}>CRIME INTELLIGENCE PLATFORM</p>
          <p style={styles.brandDesc}>
            Advanced predictive analytics and secure identity management 
            for modern law enforcement agencies.
          </p>
          <div style={styles.brandStats}>
            <div><span style={styles.bStatNum}>99.13%</span><br/><span style={styles.bStatLabel}>ML Accuracy</span></div>
            <div><span style={styles.bStatNum}>2FA</span><br/><span style={styles.bStatLabel}>Auth System</span></div>
            <div><span style={styles.bStatNum}>5</span><br/><span style={styles.bStatLabel}>User Roles</span></div>
          </div>
        </div>
      </div>

      {/* Right Login Form */}
      <div style={styles.rightPanel}>
        <div style={styles.formCard}>
          <h2 style={styles.formTitle}>Welcome Back</h2>
          <p style={styles.formSub}>Sign in to your secure account</p>

          {!mfaRequired ? (
            <form onSubmit={handleSubmit} style={styles.form}>
              <div style={styles.fieldGroup}>
                <label style={styles.label}>EMAIL ADDRESS</label>
                <div style={styles.inputWrap}>
                  <MdEmail size={18} color="#FF3131" />
                  <input
                    type="email"
                    placeholder="Enter your email"
                    value={email}
                    onChange={(e) => setEmail(e.target.value)}
                    style={styles.input}
                    required
                  />
                </div>
              </div>

              <div style={styles.fieldGroup}>
                <label style={styles.label}>PASSWORD</label>
                <div style={styles.inputWrap}>
                  <MdLock size={18} color="#FF3131" />
                  <input
                    type={showPass ? 'text' : 'password'}
                    placeholder="Enter your password"
                    value={password}
                    onChange={(e) => setPassword(e.target.value)}
                    style={styles.input}
                    required
                  />
                  <div onClick={() => setShowPass(!showPass)} style={styles.eyeBtn}>
                    {showPass ? <MdVisibilityOff size={18} color="#999" /> : <MdVisibility size={18} color="#999" />}
                  </div>
                </div>
                <Link to="/forgot-password" style={styles.forgotLink}>Forgot Password?</Link>
              </div>

              <button type="submit" disabled={loading} style={styles.submitBtn}>
                {loading ? (
                  <span style={styles.spinner}></span>
                ) : 'SIGN IN'}
              </button>

              {error && <div style={styles.errorBox}>{error}</div>}
            </form>
          ) : (
            <form onSubmit={handleMFA} style={styles.form}>
              <p style={{ color: '#fff', fontSize: '12px', textAlign: 'center' }}>
                A security code has been sent to your email.
              </p>
              <div style={styles.fieldGroup}>
                <label style={styles.label}>OTP CODE</label>
                <div style={styles.inputWrap}>
                  <MdLock size={18} color="#FF3131" />
                  <input
                    type="text"
                    placeholder="Enter 6-digit OTP"
                    value={otpCode}
                    onChange={(e) => setOtpCode(e.target.value)}
                    style={styles.input}
                    required
                  />
                </div>
              </div>

              <button type="submit" disabled={loading} style={styles.submitBtn}>
                {loading ? (
                  <span style={styles.spinner}></span>
                ) : 'VERIFY MFA'}
              </button>

              {error && <div style={styles.errorBox}>{error}</div>}
            </form>
          )}

          <div style={styles.divider}>
            <span style={styles.divLine}></span>
            <span style={styles.divText}>OR</span>
            <span style={styles.divLine}></span>
          </div>

          <div style={styles.footer}>
            Don't have an account? <Link to="/register" style={styles.link}>CREATE ACCOUNT</Link>
          </div>

          <div style={styles.socialButtons}>
            <div style={{ flex: 1, display: 'flex', justifyContent: 'center', overflow: 'hidden', borderRadius: '8px' }}>
              <GoogleLogin
                onSuccess={handleGoogleSuccess}
                onError={() => setError('Google Login Failed')}
                theme="filled_black"
                shape="rectangular"
                width="100%"
                text="signin_with"
              />
            </div>
            <button style={styles.socialBtn} onClick={() => alert('Social Login Coming Soon!')}>
              <img src="https://img.icons8.com/color/24/000000/github--v1.png" alt="GitHub" /> GITHUB
            </button>
          </div>

          <div style={styles.secureNotice}>
            <MdLock size={12} color="#666" /> SECURE ACCESS ENFORCED • AES-256
          </div>
        </div>
      </div>
    </div>
  );
};

const styles = {
  page: { minHeight: '100vh', display: 'flex', background: '#020202', position: 'relative', overflow: 'hidden', fontFamily: '"Inter", sans-serif' },
  gridOverlay: { position: 'absolute', top: 0, left: 0, right: 0, bottom: 0, backgroundImage: 'radial-gradient(circle at 2px 2px, rgba(255,255,255,0.02) 1px, transparent 0)', backgroundSize: '40px 40px', zIndex: 1 },
  glowOrb: { position: 'absolute', top: '50%', left: '50%', transform: 'translate(-50%,-50%)', width: '500px', height: '500px', background: 'radial-gradient(circle, rgba(255,49,49,0.06), transparent 70%)', zIndex: 1 },

  leftPanel: { flex: 1, display: 'flex', alignItems: 'center', justifyContent: 'center', position: 'relative', zIndex: 10, borderRight: '1px solid rgba(255,255,255,0.05)' },
  brandBox: { maxWidth: '400px', padding: '40px' },
  shieldIcon: { fontSize: '50px', marginBottom: '20px' },
  brandName: { fontSize: '52px', fontWeight: '900', letterSpacing: '4px', lineHeight: '1', marginBottom: '20px', fontFamily: '"Outfit", sans-serif', color: '#fff' },
  brandLine: { width: '50px', height: '3px', background: '#FF3131', marginBottom: '20px' },
  brandTag: { fontSize: '10px', color: '#FF3131', letterSpacing: '3px', fontWeight: '700', marginBottom: '25px' },
  brandDesc: { fontSize: '14px', color: '#bbb', lineHeight: '1.7', marginBottom: '40px' },
  brandStats: { display: 'flex', gap: '30px' },
  bStatNum: { fontSize: '18px', fontWeight: '800', color: '#fff' },
  bStatLabel: { fontSize: '10px', color: '#aaa', letterSpacing: '0.5px' },

  rightPanel: { flex: 1, display: 'flex', alignItems: 'center', justifyContent: 'center', position: 'relative', zIndex: 10 },
  formCard: { width: '100%', maxWidth: '420px', padding: '50px' },
  formTitle: { fontSize: '28px', fontWeight: '800', marginBottom: '8px', fontFamily: '"Outfit", sans-serif', color: '#fff' },
  formSub: { fontSize: '14px', color: '#aaa', marginBottom: '35px' },
  form: { display: 'flex', flexDirection: 'column', gap: '22px' },
  fieldGroup: { display: 'flex', flexDirection: 'column', gap: '8px' },
  label: { fontSize: '10px', fontWeight: '800', color: '#ccc', letterSpacing: '1.5px' },
  inputWrap: { display: 'flex', alignItems: 'center', gap: '12px', background: '#111', border: '1px solid rgba(255,255,255,0.1)', borderRadius: '8px', padding: '14px 16px' },
  input: { flex: 1, background: 'transparent', border: 'none', outline: 'none', color: '#fff', fontSize: '14px', boxShadow: 'none', padding: 0 },
  eyeBtn: { cursor: 'pointer', display: 'flex' },
  forgotLink: { fontSize: '11px', color: '#FF3131', textAlign: 'right', cursor: 'pointer' },
  submitBtn: {
    background: '#FF3131', color: '#fff', border: 'none', padding: '15px',
    borderRadius: '8px', fontSize: '13px', fontWeight: '800', letterSpacing: '2px',
    cursor: 'pointer', marginTop: '5px', transition: 'all 0.3s',
    boxShadow: '0 0 25px rgba(255,49,49,0.2)', display: 'flex', alignItems: 'center', justifyContent: 'center'
  },
  spinner: { width: '18px', height: '18px', border: '2px solid rgba(255,255,255,0.3)', borderTop: '2px solid #fff', borderRadius: '50%', animation: 'spin 1s linear infinite', display: 'inline-block' },
  errorBox: { color: '#FF3131', fontSize: '13px', textAlign: 'center', background: 'rgba(255,49,49,0.08)', padding: '12px', borderRadius: '8px', border: '1px solid rgba(255,49,49,0.15)' },
  divider: { display: 'flex', alignItems: 'center', gap: '15px', margin: '25px 0' },
  divLine: { flex: 1, height: '1px', background: 'rgba(255,255,255,0.08)' },
  divText: { fontSize: '10px', color: '#888', fontWeight: '700', letterSpacing: '2px' },
  footer: { textAlign: 'center', fontSize: '13px', color: '#aaa' },
  link: { color: '#FF3131', textDecoration: 'none', fontWeight: '800', marginLeft: '5px', letterSpacing: '0.5px' },
  socialButtons: { display: 'flex', gap: '15px', marginTop: '20px' },
  socialBtn: { 
    flex: 1, display: 'flex', alignItems: 'center', justifyContent: 'center', gap: '10px',
    background: '#111', border: '1px solid rgba(255,255,255,0.1)', color: '#fff', 
    padding: '12px', borderRadius: '8px', fontSize: '11px', fontWeight: '700', cursor: 'pointer' 
  },
  secureNotice: { marginTop: '30px', textAlign: 'center', fontSize: '9px', color: '#666', letterSpacing: '2px', display: 'flex', alignItems: 'center', justifyContent: 'center', gap: '6px' }
};

export default Login;