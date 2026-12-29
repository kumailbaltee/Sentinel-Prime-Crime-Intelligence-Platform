import React, { useState } from 'react';
import { useNavigate, Link } from 'react-router-dom';
import authService from '../../services/authService';
import { Eye, EyeOff, Loader2 } from 'lucide-react';
import { GoogleLogin } from '@react-oauth/google';

const GOOGLE_CLIENT_ID = (process.env.REACT_APP_GOOGLE_CLIENT_ID || '').trim();

export default function LoginForm() {
    const [email, setEmail] = useState('');
    const [password, setPassword] = useState('');
    const [showPassword, setShowPassword] = useState(false);
    const [error, setError] = useState('');
    const [loading, setLoading] = useState(false);
    const navigate = useNavigate();

    const handleSubmit = async (e) => {
        e.preventDefault();
        setError('');
        setLoading(true);

        try {
            const data = await authService.login(email, password);
            navigate('/verify-otp', {
                state: {
                    email,
                    delivered: data.delivered !== false,
                    deliveryError: data.delivery_error || null
                }
            });
        } catch (err) {
            const body = err.response?.data;
            if (body?.code === 'ACCOUNT_UNVERIFIED') {
                // The account exists but the emailed code was never confirmed.
                navigate('/verify-otp', { state: { email, delivered: false, deliveryError: body.error } });
                return;
            }
            setError(body?.error || 'Login failed');
        } finally {
            setLoading(false);
        }
    };

    const handleGoogleSuccess = async (credentialResponse) => {
        if (!credentialResponse?.credential) {
            setError('Google did not return a sign-in credential. Please try again.');
            return;
        }
        try {
            setError('');
            setLoading(true);
            const data = await authService.googleAuth(credentialResponse.credential);
            localStorage.setItem('token', data.accessToken);
            if (data.refreshToken) localStorage.setItem('refreshToken', data.refreshToken);
            // A full reload lets AuthContext pick up the new session and
            // forward the operator to their role workspace.
            window.location.href = '/dashboard';
        } catch (err) {
            setError(err.response?.data?.error || 'Google Login failed');
            setLoading(false);
        }
    };

    const handleGoogleError = () => {
        setError('Google authentication failed. Please try again.');
    };

    const handleForgotPassword = () => {
        navigate('/forgot-password');
    };

    return (
        <form onSubmit={handleSubmit} className="space-y-6">
            {error && (
                <div className="p-3 bg-red-50/50 border border-red-500 rounded text-red-700 text-sm">
                    {error}
                </div>
            )}
            
            <div>
                <label className="block text-sm font-medium text-gray-700">Email Address</label>
                <input 
                    type="email" 
                    required 
                    value={email}
                    onChange={(e) => setEmail(e.target.value)}
                    className="mt-1 block w-full px-4 py-3 bg-white border border-slate-300 rounded-lg text-slate-800 focus:ring-indigo-500 focus:border-indigo-500"
                    placeholder="your.email@gmail.com"
                />
            </div>

            <div>
                <label className="block text-sm font-medium text-gray-700">Password</label>
                <div className="relative mt-1">
                    <input 
                        type={showPassword ? 'text' : 'password'}
                        required 
                        value={password}
                        onChange={(e) => setPassword(e.target.value)}
                        className="block w-full px-4 py-3 bg-white border border-slate-300 rounded-lg text-slate-800 focus:ring-indigo-500 focus:border-indigo-500 pr-10"
                        placeholder="••••••••"
                    />
                    <button 
                        type="button"
                        onClick={() => setShowPassword(!showPassword)}
                        className="absolute inset-y-0 right-0 pr-3 flex items-center text-gray-600 hover:text-slate-800"
                    >
                        {showPassword ? <EyeOff size={20} /> : <Eye size={20} />}
                    </button>
                </div>
                <div className="flex justify-end mt-2">
                    <button type="button" onClick={handleForgotPassword} className="text-xs text-indigo-600 hover:text-indigo-700">
                        Forgot Password?
                    </button>
                </div>
            </div>

            <button 
                type="submit" 
                disabled={loading}
                className="w-full flex justify-center py-3 px-4 border border-transparent rounded-lg shadow-sm text-sm font-bold text-white bg-indigo-600 hover:bg-indigo-700 focus:outline-none focus:ring-2 focus:ring-offset-2 focus:ring-indigo-500 disabled:opacity-50"
            >
                {loading ? <Loader2 className="animate-spin" size={20} /> : 'Sign In'}
            </button>
            
            {GOOGLE_CLIENT_ID ? (
                <div className="flex items-center justify-center mt-4">
                    <GoogleLogin
                        onSuccess={handleGoogleSuccess}
                        onError={handleGoogleError}
                        theme="filled_black"
                        text="continue_with"
                    />
                </div>
            ) : (
                <p className="text-center mt-4" style={{ fontSize: 11, color: 'var(--text-muted)' }}>
                    Google sign-in is not configured. Set REACT_APP_GOOGLE_CLIENT_ID and rebuild the client.
                </p>
            )}

            <div className="text-center" style={{ marginTop: 18, paddingTop: 16, borderTop: '1px solid var(--border)' }}>
                <p style={{ fontSize: 12, color: 'var(--text-muted)' }}>
                    No account yet?{' '}
                    <Link to="/register" style={{ color: 'var(--accent)', fontWeight: 600 }}>Request access</Link>
                </p>
            </div>
        </form>
    );
}
