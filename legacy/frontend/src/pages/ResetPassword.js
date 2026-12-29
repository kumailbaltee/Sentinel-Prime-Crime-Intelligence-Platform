import React, { useState } from 'react';
import axios from 'axios';
import { useNavigate } from 'react-router-dom';

const ResetPassword = () => {
  const [formData, setFormData] = useState({ email: '', otpCode: '', newPassword: '' });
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
      const response = await axios.post('http://localhost:5000/api/auth/reset-password', formData);
      if (response.data.success) {
        setMessage('Password reset successful! Redirecting to login...');
        setTimeout(() => navigate('/login'), 2000);
      }
    } catch (err) {
      setError(err.response?.data?.message || 'Error resetting password');
    } finally {
      setLoading(false);
    }
  };

  return (
    <div style={styles.page}>
      <div style={styles.formCard}>
        <h2 style={styles.formTitle}>Reset Password</h2>
        <p style={styles.formSub}>Enter the OTP sent to your email and your new password.</p>

        <form onSubmit={handleSubmit} style={styles.form}>
          <input
            type="email"
            placeholder="Email Address"
            value={formData.email}
            onChange={(e) => setFormData({ ...formData, email: e.target.value })}
            style={styles.input}
            required
          />
          <input
            type="text"
            placeholder="6-Digit OTP"
            value={formData.otpCode}
            onChange={(e) => setFormData({ ...formData, otpCode: e.target.value })}
            style={styles.input}
            required
          />
          <input
            type="password"
            placeholder="New Password"
            value={formData.newPassword}
            onChange={(e) => setFormData({ ...formData, newPassword: e.target.value })}
            style={styles.input}
            required
          />

          <button type="submit" disabled={loading} style={styles.submitBtn}>
            {loading ? 'RESETTING...' : 'RESET PASSWORD'}
          </button>

          {message && <div style={styles.successBox}>{message}</div>}
          {error && <div style={styles.errorBox}>{error}</div>}
        </form>
      </div>
    </div>
  );
};

const styles = {
  page: { minHeight: '100vh', display: 'flex', alignItems: 'center', justifyContent: 'center', background: '#020202', color: '#fff' },
  formCard: { width: '100%', maxWidth: '400px', padding: '40px', background: '#0a0a0a', border: '1px solid rgba(255,255,255,0.05)', borderRadius: '15px' },
  formTitle: { fontSize: '24px', fontWeight: '800', marginBottom: '8px', color: '#f26207' },
  formSub: { fontSize: '14px', color: '#aaa', marginBottom: '30px' },
  form: { display: 'flex', flexDirection: 'column', gap: '15px' },
  input: { background: '#111', border: '1px solid rgba(255,255,255,0.1)', borderRadius: '8px', padding: '12px 16px', color: '#fff', outline: 'none' },
  submitBtn: { background: '#f26207', color: '#fff', border: 'none', padding: '14px', borderRadius: '8px', fontSize: '12px', fontWeight: '800', cursor: 'pointer' },
  successBox: { color: '#10b981', fontSize: '13px', textAlign: 'center', background: 'rgba(16,185,129,0.1)', padding: '10px', borderRadius: '8px' },
  errorBox: { color: '#FF3131', fontSize: '13px', textAlign: 'center', background: 'rgba(255,49,49,0.1)', padding: '10px', borderRadius: '8px' }
};

export default ResetPassword;
