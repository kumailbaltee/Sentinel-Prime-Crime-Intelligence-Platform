import React, { useState, useEffect } from 'react';
import axios from 'axios';
import { useNavigate, Link } from 'react-router-dom';
import { MdLock, MdRefresh } from 'react-icons/md';

const VerifyOTP = () => {
  const [otpCode, setOtpCode] = useState('');
  const [message, setMessage] = useState('');
  const [messageType, setMessageType] = useState('');
  const [loading, setLoading] = useState(false);
  const [email, setEmail] = useState('');
  const [countdown, setCountdown] = useState(0);
  const navigate = useNavigate();

  useEffect(() => {
    const tempUserId = sessionStorage.getItem('tempUserId');
    const tempEmail = sessionStorage.getItem('tempEmail');
    const tempOtp = sessionStorage.getItem('tempOtp');
    if (!tempUserId || !tempEmail) { navigate('/register'); return; }
    setEmail(tempEmail);
    if (tempOtp) setOtpCode(tempOtp);
  }, [navigate]);

  const handleVerify = async (e) => {
    e.preventDefault();
    setLoading(true); setMessage('');
    const tempUserId = sessionStorage.getItem('tempUserId');
    try {
      const response = await axios.post('http://localhost:5000/api/auth/verify-otp', {
        userId: parseInt(tempUserId), otpCode
      });
      if (response.data.success) {
        setMessage('Email verified successfully! Redirecting...'); setMessageType('success');
        sessionStorage.removeItem('tempUserId'); sessionStorage.removeItem('tempEmail');
        setTimeout(() => navigate('/login'), 2000);
      }
    } catch (err) {
      setMessage(err.response?.data?.message || 'Invalid OTP'); setMessageType('error');
    } finally { setLoading(false); }
  };

  const handleResend = async () => {
    setLoading(true); setMessage('');
    const tempUserId = sessionStorage.getItem('tempUserId');
    try {
      const response = await axios.post('http://localhost:5000/api/auth/resend-otp', { userId: parseInt(tempUserId) });
      if (response.data.success) {
        setMessage('New OTP sent!'); setMessageType('success'); setCountdown(60);
        const timer = setInterval(() => {
          setCountdown(p => { if (p <= 1) { clearInterval(timer); return 0; } return p - 1; });
        }, 1000);
      }
    } catch (err) {
      setMessage(err.response?.data?.message || 'Failed to resend'); setMessageType('error');
    } finally { setLoading(false); }
  };

  return (
    <div style={styles.page}>
      <div style={styles.gridOverlay}></div>
      <div style={styles.glowOrb}></div>

      <div style={styles.container} className="animate-fade">
        {/* Top Icon */}
        <div style={styles.iconBox}>
          <div style={styles.iconCircle}>
            <MdLock size={32} color="#FF3131" />
          </div>
        </div>

        <h2 style={styles.title}>VERIFY YOUR IDENTITY</h2>
        <p style={styles.subtitle}>
          A 6-digit verification code has been sent to<br/>
          <span style={styles.emailHighlight}>{email}</span>
        </p>

        <form onSubmit={handleVerify} style={styles.form}>
          <div style={styles.otpWrap}>
            <input
              type="text"
              placeholder="• • • • • •"
              value={otpCode}
              onChange={(e) => setOtpCode(e.target.value)}
              style={styles.otpInput}
              maxLength="6"
              required
            />
          </div>

          <button type="submit" disabled={loading} style={styles.submitBtn}>
            {loading ? <span style={styles.spinner}></span> : 'VERIFY ACCOUNT'}
          </button>

          {message && (
            <div style={messageType === 'success' ? styles.successBox : styles.errorBox}>{message}</div>
          )}
        </form>

        <div style={styles.resendSection}>
          <p style={styles.resendText}>Didn't receive the code?</p>
          <button onClick={handleResend} disabled={loading || countdown > 0} style={{...styles.resendBtn, ...(countdown > 0 ? {opacity: 0.4} : {})}}>
            <MdRefresh size={16} /> {countdown > 0 ? `Resend in ${countdown}s` : 'RESEND OTP'}
          </button>
        </div>

        <div style={styles.backLink}>
          <Link to="/login" style={styles.link}>← Back to Login</Link>
        </div>

        <div style={styles.secureNotice}>
          <MdLock size={10} color="#333" /> OTP EXPIRES IN 10 MINUTES
        </div>
      </div>
    </div>
  );
};

const styles = {
  page: { minHeight: '100vh', display: 'flex', alignItems: 'center', justifyContent: 'center', background: '#020202', position: 'relative', fontFamily: '"Inter", sans-serif' },
  gridOverlay: { position: 'absolute', top: 0, left: 0, right: 0, bottom: 0, backgroundImage: 'radial-gradient(circle at 2px 2px, rgba(255,255,255,0.02) 1px, transparent 0)', backgroundSize: '40px 40px', zIndex: 1 },
  glowOrb: { position: 'absolute', top: '50%', left: '50%', transform: 'translate(-50%,-50%)', width: '500px', height: '500px', background: 'radial-gradient(circle, rgba(255,49,49,0.06), transparent 70%)', zIndex: 1 },

  container: { width: '100%', maxWidth: '440px', padding: '50px', position: 'relative', zIndex: 10, textAlign: 'center' },

  iconBox: { marginBottom: '30px' },
  iconCircle: { width: '80px', height: '80px', borderRadius: '50%', border: '2px solid rgba(255,49,49,0.2)', background: 'rgba(255,49,49,0.05)', display: 'flex', alignItems: 'center', justifyContent: 'center', margin: '0 auto', boxShadow: '0 0 30px rgba(255,49,49,0.1)' },

  title: { fontSize: '22px', fontWeight: '800', letterSpacing: '3px', marginBottom: '15px', fontFamily: '"Outfit", sans-serif', color: '#fff' },
  subtitle: { fontSize: '13px', color: '#666', lineHeight: '1.7', marginBottom: '35px' },
  emailHighlight: { color: '#FF3131', fontWeight: '700' },

  form: { display: 'flex', flexDirection: 'column', gap: '20px', marginBottom: '30px' },
  otpWrap: { background: '#0a0a0a', border: '1px solid rgba(255,255,255,0.06)', borderRadius: '12px', padding: '5px' },
  otpInput: { width: '100%', background: 'transparent', border: 'none', outline: 'none', color: '#fff', fontSize: '28px', fontWeight: '800', textAlign: 'center', letterSpacing: '12px', padding: '15px', boxShadow: 'none' },
  submitBtn: {
    background: '#FF3131', color: '#fff', border: 'none', padding: '15px',
    borderRadius: '8px', fontSize: '13px', fontWeight: '800', letterSpacing: '2px',
    cursor: 'pointer', boxShadow: '0 0 25px rgba(255,49,49,0.2)',
    display: 'flex', alignItems: 'center', justifyContent: 'center'
  },
  spinner: { width: '18px', height: '18px', border: '2px solid rgba(255,255,255,0.3)', borderTop: '2px solid #fff', borderRadius: '50%', animation: 'spin 1s linear infinite', display: 'inline-block' },
  successBox: { color: '#10b981', fontSize: '13px', background: 'rgba(16,185,129,0.08)', padding: '12px', borderRadius: '8px', border: '1px solid rgba(16,185,129,0.15)' },
  errorBox: { color: '#FF3131', fontSize: '13px', background: 'rgba(255,49,49,0.08)', padding: '12px', borderRadius: '8px', border: '1px solid rgba(255,49,49,0.15)' },

  resendSection: { marginBottom: '25px', paddingTop: '20px', borderTop: '1px solid rgba(255,255,255,0.04)' },
  resendText: { fontSize: '12px', color: '#555', marginBottom: '12px' },
  resendBtn: { background: 'transparent', border: '1px solid rgba(255,255,255,0.08)', color: '#888', padding: '10px 20px', borderRadius: '6px', fontSize: '11px', fontWeight: '700', letterSpacing: '1px', cursor: 'pointer', display: 'inline-flex', alignItems: 'center', gap: '8px' },

  backLink: { marginBottom: '20px' },
  link: { color: '#FF3131', textDecoration: 'none', fontSize: '13px', fontWeight: '600' },
  secureNotice: { fontSize: '9px', color: '#333', letterSpacing: '2px', display: 'flex', alignItems: 'center', justifyContent: 'center', gap: '6px' }
};

export default VerifyOTP;