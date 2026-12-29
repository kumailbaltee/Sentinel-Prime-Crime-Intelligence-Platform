import React, { useState, useEffect, useRef } from 'react';
import { useNavigate } from 'react-router-dom';
import authService from '../../services/authService';
import { useAuth } from '../../context/AuthContext';
import { Loader2, RefreshCw } from 'lucide-react';

export default function OTPForm({ email }) {
    const [otp, setOtp] = useState(['', '', '', '', '', '']);
    const [timer, setTimer] = useState(300); // 5 minutes
    const [error, setError] = useState('');
    const [notice, setNotice] = useState('');
    const [loading, setLoading] = useState(false);
    const [resending, setResending] = useState(false);
    const inputRefs = useRef([]);
    const navigate = useNavigate();
    const { login } = useAuth();

    useEffect(() => {
        const interval = setInterval(() => {
            setTimer((prev) => (prev > 0 ? prev - 1 : 0));
        }, 1000);
        return () => clearInterval(interval);
    }, []);

    const handleChange = (e, index) => {
        const value = e.target.value;
        if (/[^0-9]/.test(value)) return;

        const newOtp = [...otp];
        newOtp[index] = value;
        setOtp(newOtp);
        setError('');

        if (value && index < 5) {
            inputRefs.current[index + 1].focus();
        }

        if (newOtp.every(v => v !== '')) {
            submitOTP(newOtp.join(''));
        }
    };

    const handleKeyDown = (e, index) => {
        if (e.key === 'Backspace' && !otp[index] && index > 0) {
            inputRefs.current[index - 1].focus();
        }
    };

    const handlePaste = (e) => {
        const text = (e.clipboardData.getData('text') || '').replace(/\D/g, '').slice(0, 6);
        if (text.length !== 6) return;
        e.preventDefault();
        const digits = text.split('');
        setOtp(digits);
        submitOTP(text);
    };

    const submitOTP = async (code) => {
        setError('');
        setLoading(true);
        try {
            const data = await authService.verifyOTP(email, code);
            login(data.accessToken, data.user, data.refreshToken);
            navigate('/dashboard', { replace: true });
        } catch (err) {
            setError(err.response?.data?.error || 'Verification failed');
            setOtp(['', '', '', '', '', '']);
            inputRefs.current[0].focus();
        } finally {
            setLoading(false);
        }
    };

    const resendOTP = async () => {
        setResending(true);
        setError('');
        try {
            const res = await authService.resendOTP(email, 'login');
            setTimer(300);
            setNotice(res.delivered === false
                ? 'A new code was generated but could not be emailed - check the API server console.'
                : 'A new code has been sent to your email.');
        } catch (err) {
            setError(err.response?.data?.error || 'Could not resend the code.');
        } finally {
            setResending(false);
        }
    };

    return (
        <div className="space-y-6 text-center">
            {error && (
                <div className="alert-error" style={{ textAlign: 'left' }}>
                    {error}
                </div>
            )}
            {notice && (
                <div className="alert-info" style={{ textAlign: 'left' }}>
                    {notice}
                </div>
            )}

            <div className="flex justify-center gap-2">
                {otp.map((digit, i) => (
                    <input
                        key={i}
                        ref={(el) => inputRefs.current[i] = el}
                        type="text"
                        inputMode="numeric"
                        maxLength="1"
                        value={digit}
                        onChange={(e) => handleChange(e, i)}
                        onKeyDown={(e) => handleKeyDown(e, i)}
                        onPaste={handlePaste}
                        className="w-12 h-14 text-center text-xl font-bold bg-white border border-slate-300 rounded-lg text-slate-800 focus:ring-2 focus:ring-indigo-500 focus:outline-none"
                        aria-label={`Digit ${i + 1}`}
                    />
                ))}
            </div>

            <div className="text-sm text-gray-600">
                {loading && <Loader2 className="animate-spin mx-auto my-2" size={24} />}
                {timer > 0 ? (
                    <p>Code expires in {Math.floor(timer / 60)}:{(timer % 60).toString().padStart(2, '0')}</p>
                ) : (
                    <button onClick={resendOTP} disabled={resending} className="sp-btn-ghost" style={{ padding: '6px 14px' }}>
                        {resending ? <Loader2 size={13} className="animate-spin" /> : <RefreshCw size={13} />} Resend Code
                    </button>
                )}
            </div>
        </div>
    );
}
