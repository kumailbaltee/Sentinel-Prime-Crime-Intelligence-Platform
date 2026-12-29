import React, { useState } from 'react';
import axios from 'axios';
import { useNavigate, Link } from 'react-router-dom';
import { MdPerson, MdEmail, MdLock, MdBadge, MdVisibility, MdVisibilityOff } from 'react-icons/md';

const Register = () => {
  const [formData, setFormData] = useState({
    fullName: '', email: '', password: '', confirmPassword: '', role: 'officer'
  });
  const [message, setMessage] = useState('');
  const [messageType, setMessageType] = useState('');
  const [loading, setLoading] = useState(false);
  const [showPass, setShowPass] = useState(false);
  const [showConfirm, setShowConfirm] = useState(false);
  const navigate = useNavigate();

  const handleChange = (e) => setFormData({ ...formData, [e.target.name]: e.target.value });

  const handleSubmit = async (e) => {
    e.preventDefault();
    setLoading(true);
    setMessage('');
    if (formData.password !== formData.confirmPassword) {
      setMessage('Passwords do not match'); setMessageType('error'); setLoading(false); return;
    }
    if (formData.password.length < 6) {
      setMessage('Password must be at least 6 characters'); setMessageType('error'); setLoading(false); return;
    }
    try {
      const response = await axios.post('http://localhost:5000/api/auth/register', {
        fullName: formData.fullName, email: formData.email, password: formData.password, role: formData.role
      });
      if (response.data.success) {
        sessionStorage.setItem('tempUserId', response.data.userId);
        sessionStorage.setItem('tempEmail', formData.email);
        if (response.data.otpCode) sessionStorage.setItem('tempOtp', response.data.otpCode);
        setMessage('Verification code sent! Redirecting...'); setMessageType('success');
        setTimeout(() => navigate('/verify-otp'), 1500);
      }
    } catch (err) {
      setMessage(err.response?.data?.message || 'Registration failed'); setMessageType('error');
    } finally { setLoading(false); }
  };

  return (
    <div style={styles.page}>
      <div style={styles.gridOverlay}></div>
      <div style={styles.glowOrb}></div>

      {/* Left Branding */}
      <div style={styles.leftPanel}>
        <div style={styles.brandBox}>
          <div style={styles.shieldIcon}>🛡️</div>
          <h1 style={styles.brandName}>JOIN THE<br/><span style={{color:'#FF3131'}}>FORCE</span></h1>
          <div style={styles.brandLine}></div>
          <p style={styles.brandTag}>SENTINEL PRIME RECRUITMENT</p>
          <p style={styles.brandDesc}>
            Register your credentials to access the Crime Intelligence Platform. 
            Your account will be verified via Email OTP before activation.
          </p>
          <div style={styles.steps}>
            <div style={styles.step}><span style={styles.stepNum}>01</span><span style={styles.stepText}>Create Account</span></div>
            <div style={styles.step}><span style={styles.stepNum}>02</span><span style={styles.stepText}>Verify Email OTP</span></div>
            <div style={styles.step}><span style={styles.stepNum}>03</span><span style={styles.stepText}>Access Dashboard</span></div>
          </div>
        </div>
      </div>

      {/* Right Form */}
      <div style={styles.rightPanel}>
        <div style={styles.formCard}>
          <h2 style={styles.formTitle}>Create Account</h2>
          <p style={styles.formSub}>Register to access the intelligence platform</p>

          <form onSubmit={handleSubmit} style={styles.form}>
            {/* Username */}
            <div style={styles.fieldGroup}>
              <label style={styles.label}>USERNAME</label>
              <div style={styles.inputWrap}>
                <MdPerson size={18} color="#FF3131" />
                <input type="text" name="fullName" placeholder="Enter your full name" value={formData.fullName} onChange={handleChange} style={styles.input} required />
              </div>
            </div>

            {/* Email */}
            <div style={styles.fieldGroup}>
              <label style={styles.label}>EMAIL ADDRESS</label>
              <div style={styles.inputWrap}>
                <MdEmail size={18} color="#FF3131" />
                <input type="email" name="email" placeholder="Enter your email" value={formData.email} onChange={handleChange} style={styles.input} required />
              </div>
            </div>

            {/* Password */}
            <div style={styles.fieldGroup}>
              <label style={styles.label}>PASSWORD</label>
              <div style={styles.inputWrap}>
                <MdLock size={18} color="#FF3131" />
                <input type={showPass ? 'text' : 'password'} name="password" placeholder="Minimum 6 characters" value={formData.password} onChange={handleChange} style={styles.input} required />
                <div onClick={() => setShowPass(!showPass)} style={{cursor:'pointer', display:'flex'}}>
                  {showPass ? <MdVisibilityOff size={16} color="#999" /> : <MdVisibility size={16} color="#999" />}
                </div>
              </div>
            </div>

            {/* Confirm Password — FULL WIDTH BELOW */}
            <div style={styles.fieldGroup}>
              <label style={styles.label}>CONFIRM PASSWORD</label>
              <div style={styles.inputWrap}>
                <MdLock size={18} color="#FF3131" />
                <input type={showConfirm ? 'text' : 'password'} name="confirmPassword" placeholder="Re-enter your password" value={formData.confirmPassword} onChange={handleChange} style={styles.input} required />
                <div onClick={() => setShowConfirm(!showConfirm)} style={{cursor:'pointer', display:'flex'}}>
                  {showConfirm ? <MdVisibilityOff size={16} color="#999" /> : <MdVisibility size={16} color="#999" />}
                </div>
              </div>
            </div>

            {/* Access Level / Role */}
            <div style={styles.fieldGroup}>
              <label style={styles.label}>ACCESS LEVEL</label>
              <div style={styles.inputWrap}>
                <MdBadge size={18} color="#FF3131" />
                <select name="role" value={formData.role} onChange={handleChange} style={styles.select}>
                  <option value="public" style={styles.option}>Public User</option>
                  <option value="officer" style={styles.option}>Police Officer</option>
                  <option value="analyst" style={styles.option}>Intelligence Analyst</option>
                  <option value="commander" style={styles.option}>Commander</option>
                  <option value="admin" style={styles.option}>Administrator</option>
                </select>
              </div>
            </div>

            <button type="submit" disabled={loading} style={styles.submitBtn}>
              {loading ? <span style={styles.spinner}></span> : 'CREATE ACCOUNT'}
            </button>

            {message && (
              <div style={messageType === 'success' ? styles.successBox : styles.errorBox}>{message}</div>
            )}
          </form>

          <div style={styles.footer}>
            Already have an account? <Link to="/login" style={styles.link}>SIGN IN</Link>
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

  leftPanel: { flex: 1, display: 'flex', alignItems: 'center', justifyContent: 'center', position: 'relative', zIndex: 10, borderRight: '1px solid rgba(255,255,255,0.03)' },
  brandBox: { maxWidth: '400px', padding: '40px' },
  shieldIcon: { fontSize: '50px', marginBottom: '20px' },
  brandName: { fontSize: '48px', fontWeight: '900', letterSpacing: '2px', lineHeight: '1.1', marginBottom: '20px', fontFamily: '"Outfit", sans-serif', color: '#fff' },
  brandLine: { width: '50px', height: '3px', background: '#FF3131', marginBottom: '20px' },
  brandTag: { fontSize: '10px', color: '#FF3131', letterSpacing: '3px', fontWeight: '700', marginBottom: '25px' },
  brandDesc: { fontSize: '14px', color: '#bbb', lineHeight: '1.7', marginBottom: '35px' },
  steps: { display: 'flex', flexDirection: 'column', gap: '15px' },
  step: { fontSize: '13px', color: '#ccc', display: 'flex', alignItems: 'center', gap: '12px' },
  stepNum: { fontSize: '11px', fontWeight: '800', color: '#FF3131', background: 'rgba(255,49,49,0.1)', padding: '4px 10px', borderRadius: '4px', border: '1px solid rgba(255,49,49,0.2)' },
  stepText: { color: '#ccc' },

  rightPanel: { flex: 1, display: 'flex', alignItems: 'center', justifyContent: 'center', position: 'relative', zIndex: 10, overflowY: 'auto' },
  formCard: { width: '100%', maxWidth: '460px', padding: '40px' },
  formTitle: { fontSize: '26px', fontWeight: '800', marginBottom: '8px', fontFamily: '"Outfit", sans-serif', color: '#fff' },
  formSub: { fontSize: '13px', color: '#aaa', marginBottom: '30px' },
  form: { display: 'flex', flexDirection: 'column', gap: '18px' },
  fieldGroup: { display: 'flex', flexDirection: 'column', gap: '8px' },
  label: { fontSize: '10px', fontWeight: '800', color: '#ccc', letterSpacing: '1.5px' },
  inputWrap: { display: 'flex', alignItems: 'center', gap: '12px', background: '#111', border: '1px solid rgba(255,255,255,0.1)', borderRadius: '8px', padding: '13px 16px' },
  input: { flex: 1, background: 'transparent', border: 'none', outline: 'none', color: '#fff', fontSize: '14px', boxShadow: 'none', padding: 0 },
  select: { flex: 1, background: '#111', border: 'none', outline: 'none', color: '#fff', fontSize: '14px', cursor: 'pointer', WebkitAppearance: 'none', MozAppearance: 'none' },
  option: { background: '#111', color: '#fff', padding: '10px' },
  submitBtn: {
    background: '#FF3131', color: '#fff', border: 'none', padding: '15px',
    borderRadius: '8px', fontSize: '13px', fontWeight: '800', letterSpacing: '2px',
    cursor: 'pointer', marginTop: '5px', boxShadow: '0 0 25px rgba(255,49,49,0.2)',
    display: 'flex', alignItems: 'center', justifyContent: 'center'
  },
  spinner: { width: '18px', height: '18px', border: '2px solid rgba(255,255,255,0.3)', borderTop: '2px solid #fff', borderRadius: '50%', animation: 'spin 1s linear infinite', display: 'inline-block' },
  successBox: { color: '#10b981', fontSize: '13px', textAlign: 'center', background: 'rgba(16,185,129,0.08)', padding: '12px', borderRadius: '8px', border: '1px solid rgba(16,185,129,0.15)' },
  errorBox: { color: '#FF3131', fontSize: '13px', textAlign: 'center', background: 'rgba(255,49,49,0.08)', padding: '12px', borderRadius: '8px', border: '1px solid rgba(255,49,49,0.15)' },
  footer: { textAlign: 'center', fontSize: '13px', color: '#aaa', marginTop: '25px' },
  link: { color: '#FF3131', textDecoration: 'none', fontWeight: '800', marginLeft: '5px' }
};

export default Register;