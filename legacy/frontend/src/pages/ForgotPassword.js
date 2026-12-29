import React, { useState } from 'react';
import axios from 'axios';
import { useNavigate, Link } from 'react-router-dom';
import { MdEmail } from 'react-icons/md';

const ForgotPassword = () => {
  const [email, setEmail] = useState('');
  const [message, setMessage] = useState('');
  const [error, setError] = useState('');
  const [loading, setLoading] = useState(false);
  const navigate = useNavigate();

  const handleSubmit = async (e) => {
    e.preventDefault();
    setLoading(true);
    setError('');
    setMessage('');
    try {
      const response = await axios.post('http://localhost:5000/api/auth/forgot-password', { email });
      if (response.data.success) {
        setMessage('OTP sent to your email!');
        setTimeout(() => navigate('/reset-password'), 2000);
      }
    } catch (err) {
      setError(err.response?.data?.message || 'Error sending request');
    } finally {
      setLoading(false);
    }
  };

  return (
    <div style={styles.page}>
      <div style={styles.formCard}>
        <h2 style={styles.formTitle}>Forgot Password?</h2>
        <p style={styles.formSub}>Enter your email to receive a reset OTP.</p>

        <form onSubmit={handleSubmit} style={styles.form}>
          <div style={styles.fieldGroup}>
            <label style={styles.label}>EMAIL ADDRESS</label>
            <div style={styles.inputWrap}>
              <MdEmail size={18} color="#f26207" />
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

          <button type="submit" disabled={loading} style={styles.submitBtn}>
            {loading ? 'SENDING...' : 'SEND OTP'}
          </button>

          {message && <div style={styles.successBox}>{message}</div>}
          {error && <div style={styles.errorBox}>{error}</div>}
        </form>

        <div style={styles.footer}>
          Remember your password? <Link to="/login" style={styles.link}>LOGIN</Link>
        </div>
      </div>
    </div>
  );
};

const styles = {
  page: { minHeight: '100vh', display: 'flex', alignItems: 'center', justifyContent: 'center', background: '#020202', color: '#fff' },
  formCard: { width: '100%', maxWidth: '400px', padding: '40px', background: '#0a0a0a', border: '1px solid rgba(255,255,255,0.05)', borderRadius: '15px' },
  formTitle: { fontSize: '24px', fontWeight: '800', marginBottom: '8px', color: '#f26207' },
  formSub: { fontSize: '14px', color: '#aaa', marginBottom: '30px' },
  form: { display: 'flex', flexDirection: 'column', gap: '20px' },
  fieldGroup: { display: 'flex', flexDirection: 'column', gap: '8px' },
  label: { fontSize: '10px', fontWeight: '800', color: '#ccc', letterSpacing: '1px' },
  inputWrap: { display: 'flex', alignItems: 'center', gap: '12px', background: '#111', border: '1px solid rgba(255,255,255,0.1)', borderRadius: '8px', padding: '12px 16px' },
  input: { flex: 1, background: 'transparent', border: 'none', outline: 'none', color: '#fff', fontSize: '14px' },
  submitBtn: { background: '#f26207', color: '#fff', border: 'none', padding: '14px', borderRadius: '8px', fontSize: '12px', fontWeight: '800', cursor: 'pointer', transition: '0.3s' },
  successBox: { color: '#10b981', fontSize: '13px', textAlign: 'center', background: 'rgba(16,185,129,0.1)', padding: '10px', borderRadius: '8px' },
  errorBox: { color: '#FF3131', fontSize: '13px', textAlign: 'center', background: 'rgba(255,49,49,0.1)', padding: '10px', borderRadius: '8px' },
  footer: { textAlign: 'center', marginTop: '20px', fontSize: '13px', color: '#aaa' },
  link: { color: '#f26207', textDecoration: 'none', fontWeight: '800', marginLeft: '5px' }
};

export default ForgotPassword;
