const fs = require('fs');
const path = require('path');

function wf(p, c) {
  const dir = path.dirname(p);
  if (dir !== '.') fs.mkdirSync(dir, { recursive: true });
  fs.writeFileSync(p, c.trim() + '\n');
}

wf('client/src/context/AuthContext.jsx', `
import React, { createContext, useState, useEffect, useContext } from 'react';
import authService from '../services/authService';

const AuthContext = createContext();

export const AuthProvider = ({ children }) => {
    const [user, setUser] = useState(null);
    const [token, setToken] = useState(localStorage.getItem('token') || null);
    const [loading, setLoading] = useState(true);

    useEffect(() => {
        const loadUser = async () => {
            if (token) {
                try {
                    const userData = await authService.getMe(token);
                    setUser(userData);
                } catch (err) {
                    logout();
                }
            }
            setLoading(false);
        };
        loadUser();
    }, [token]);

    const login = (newToken, newUser) => {
        localStorage.setItem('token', newToken);
        setToken(newToken);
        setUser(newUser);
    };

    const logout = () => {
        localStorage.removeItem('token');
        setToken(null);
        setUser(null);
    };

    const isAuthenticated = () => !!token;
    
    const hasRole = (roles) => {
        if (!user) return false;
        return roles.includes(user.role);
    };

    return (
        <AuthContext.Provider value={{ user, token, loading, login, logout, isAuthenticated, hasRole }}>
            {children}
        </AuthContext.Provider>
    );
};

export const useAuth = () => useContext(AuthContext);
`);

wf('client/src/components/auth/LoginForm.jsx', `
import React, { useState } from 'react';
import { useNavigate } from 'react-router-dom';
import authService from '../../services/authService';
import { Eye, EyeOff, Loader2 } from 'lucide-react';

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
            await authService.login(email, password);
            navigate('/verify-otp', { state: { email } });
        } catch (err) {
            setError(err.response?.data?.error || 'Login failed');
        } finally {
            setLoading(false);
        }
    };

    return (
        <form onSubmit={handleSubmit} className="space-y-6">
            {error && (
                <div className="p-3 bg-red-900/50 border border-red-500 rounded text-red-200 text-sm">
                    {error}
                </div>
            )}
            
            <div>
                <label className="block text-sm font-medium text-gray-300">Email Address</label>
                <input 
                    type="email" 
                    required 
                    value={email}
                    onChange={(e) => setEmail(e.target.value)}
                    className="mt-1 block w-full px-4 py-3 bg-slate-800 border border-slate-600 rounded-lg text-white focus:ring-blue-500 focus:border-blue-500"
                    placeholder="officer@sentinel.gov"
                />
            </div>

            <div>
                <label className="block text-sm font-medium text-gray-300">Password</label>
                <div className="relative mt-1">
                    <input 
                        type={showPassword ? 'text' : 'password'}
                        required 
                        value={password}
                        onChange={(e) => setPassword(e.target.value)}
                        className="block w-full px-4 py-3 bg-slate-800 border border-slate-600 rounded-lg text-white focus:ring-blue-500 focus:border-blue-500 pr-10"
                        placeholder="••••••••"
                    />
                    <button 
                        type="button"
                        onClick={() => setShowPassword(!showPassword)}
                        className="absolute inset-y-0 right-0 pr-3 flex items-center text-gray-400 hover:text-white"
                    >
                        {showPassword ? <EyeOff size={20} /> : <Eye size={20} />}
                    </button>
                </div>
            </div>

            <button 
                type="submit" 
                disabled={loading}
                className="w-full flex justify-center py-3 px-4 border border-transparent rounded-lg shadow-sm text-sm font-bold text-white bg-blue-600 hover:bg-blue-700 focus:outline-none focus:ring-2 focus:ring-offset-2 focus:ring-blue-500 disabled:opacity-50"
            >
                {loading ? <Loader2 className="animate-spin" size={20} /> : 'Sign In'}
            </button>
        </form>
    );
}
`);

wf('client/src/components/auth/OTPForm.jsx', `
import React, { useState, useEffect, useRef } from 'react';
import { useNavigate } from 'react-router-dom';
import authService from '../../services/authService';
import { useAuth } from '../../context/AuthContext';
import { Loader2 } from 'lucide-react';

export default function OTPForm({ email }) {
    const [otp, setOtp] = useState(['', '', '', '', '', '']);
    const [timer, setTimer] = useState(300); // 5 minutes
    const [error, setError] = useState('');
    const [loading, setLoading] = useState(false);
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

    const submitOTP = async (code) => {
        setError('');
        setLoading(true);
        try {
            const data = await authService.verifyOTP(email, code);
            login(data.accessToken, data.user);
            navigate('/dashboard');
        } catch (err) {
            setError(err.response?.data?.error || 'Verification failed');
            setOtp(['', '', '', '', '', '']);
            inputRefs.current[0].focus();
        } finally {
            setLoading(false);
        }
    };

    const resendOTP = async () => {
        setLoading(true);
        try {
            await authService.login(email, 'dummy'); // Or dedicated resend endpoint
            setTimer(300);
            setError('');
        } catch (err) {
            // handle err
        } finally {
            setLoading(false);
        }
    };

    return (
        <div className="space-y-6 text-center">
            {error && (
                <div className="p-3 bg-red-900/50 border border-red-500 rounded text-red-200 text-sm text-left">
                    {error}
                </div>
            )}
            
            <div className="flex justify-center gap-2">
                {otp.map((digit, i) => (
                    <input
                        key={i}
                        ref={(el) => inputRefs.current[i] = el}
                        type="text"
                        maxLength="1"
                        value={digit}
                        onChange={(e) => handleChange(e, i)}
                        onKeyDown={(e) => handleKeyDown(e, i)}
                        className="w-12 h-14 text-center text-xl font-bold bg-slate-800 border border-slate-600 rounded-lg text-white focus:ring-2 focus:ring-blue-500 focus:outline-none"
                    />
                ))}
            </div>

            <div className="text-sm text-gray-400">
                {loading && <Loader2 className="animate-spin mx-auto my-2" size={24} />}
                {timer > 0 ? (
                    <p>Code expires in {Math.floor(timer / 60)}:{(timer % 60).toString().padStart(2, '0')}</p>
                ) : (
                    <button onClick={resendOTP} className="text-blue-400 hover:text-blue-300 underline">
                        Resend Code
                    </button>
                )}
            </div>
        </div>
    );
}
`);

wf('client/src/components/auth/ProtectedRoute.jsx', `
import React from 'react';
import { Navigate, useLocation } from 'react-router-dom';
import { useAuth } from '../../context/AuthContext';

export default function ProtectedRoute({ children }) {
    const { isAuthenticated, loading } = useAuth();
    const location = useLocation();

    if (loading) {
        return <div className="min-h-screen flex items-center justify-center bg-[#0f172a] text-white">Loading...</div>;
    }

    if (!isAuthenticated()) {
        return <Navigate to="/login" state={{ from: location }} replace />;
    }

    return children;
}
`);

wf('client/src/components/auth/RoleRoute.jsx', `
import React from 'react';
import { Navigate } from 'react-router-dom';
import { useAuth } from '../../context/AuthContext';

export default function RoleRoute({ children, allowedRoles }) {
    const { hasRole, loading } = useAuth();

    if (loading) return null;

    if (!hasRole(allowedRoles)) {
        return <Navigate to="/unauthorized" replace />;
    }

    return children;
}
`);

wf('client/src/pages/LoginPage.jsx', `
import React from 'react';
import LoginForm from '../components/auth/LoginForm';

export default function LoginPage() {
    return (
        <div className="min-h-screen flex items-center justify-center bg-[#0f172a] py-12 px-4 sm:px-6 lg:px-8">
            <div className="max-w-md w-full space-y-8 bg-[#1e293b] p-10 rounded-2xl shadow-2xl border border-slate-700">
                <div>
                    <h2 className="text-center text-3xl font-extrabold text-white tracking-tight">
                        SENTINEL <span className="text-blue-500">PRIME</span>
                    </h2>
                    <p className="mt-2 text-center text-sm text-gray-400">
                        Secure Law Enforcement Access Gateway
                    </p>
                </div>
                <LoginForm />
            </div>
        </div>
    );
}
`);

wf('client/src/pages/OTPVerificationPage.jsx', `
import React from 'react';
import { useLocation, Navigate } from 'react-router-dom';
import OTPForm from '../components/auth/OTPForm';

export default function OTPVerificationPage() {
    const location = useLocation();
    const email = location.state?.email;

    if (!email) {
        return <Navigate to="/login" replace />;
    }

    const maskedEmail = email.replace(/(.{2})(.*)(?=@)/, (gp1, gp2, gp3) => { 
        return gp2 + gp3.replace(/./g, '*'); 
    });

    return (
        <div className="min-h-screen flex items-center justify-center bg-[#0f172a] py-12 px-4 sm:px-6 lg:px-8">
            <div className="max-w-md w-full space-y-8 bg-[#1e293b] p-10 rounded-2xl shadow-2xl border border-slate-700">
                <div>
                    <h2 className="text-center text-3xl font-extrabold text-white tracking-tight">
                        VERIFICATION
                    </h2>
                    <p className="mt-4 text-center text-sm text-gray-400">
                        Enter the 6-digit code sent to your email
                    </p>
                    <p className="mt-1 text-center text-md font-medium text-blue-400">
                        {maskedEmail}
                    </p>
                </div>
                <OTPForm email={email} />
            </div>
        </div>
    );
}
`);

wf('client/src/pages/UnauthorizedPage.jsx', `
import React from 'react';
import { useNavigate } from 'react-router-dom';
import { ShieldAlert } from 'lucide-react';

export default function UnauthorizedPage() {
    const navigate = useNavigate();

    return (
        <div className="min-h-screen flex flex-col items-center justify-center bg-[#0f172a] text-white">
            <ShieldAlert size={80} className="text-red-500 mb-6" />
            <h1 className="text-4xl font-bold mb-2">Access Denied</h1>
            <p className="text-gray-400 mb-8">You do not have sufficient permissions to view this module.</p>
            <button 
                onClick={() => navigate('/dashboard')}
                className="px-6 py-3 bg-blue-600 hover:bg-blue-700 rounded-lg font-medium transition-colors"
            >
                Return to Dashboard
            </button>
        </div>
    );
}
`);

wf('client/src/pages/DashboardPage.jsx', `
import React from 'react';
import { useAuth } from '../context/AuthContext';
import Sidebar from '../components/dashboard/Sidebar';
import Navbar from '../components/dashboard/Navbar';
import { Activity, ShieldAlert, Users, FileText } from 'lucide-react';

export default function DashboardPage() {
    const { user } = useAuth();

    return (
        <div className="flex h-screen bg-[#0f172a] text-white overflow-hidden">
            <Sidebar />
            <div className="flex-1 flex flex-col">
                <Navbar />
                <main className="flex-1 overflow-y-auto p-8">
                    <h1 className="text-2xl font-bold mb-2">Welcome back, {user?.name}</h1>
                    <p className="text-gray-400 mb-8">Access Level: {user?.role}</p>

                    <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-4 gap-6">
                        <StatCard icon={<FileText size={24}/>} title="Total Active Cases" value="2,543" color="text-blue-400" />
                        <StatCard icon={<ShieldAlert size={24}/>} title="High Risk Alerts" value="14" color="text-red-500" />
                        <StatCard icon={<Users size={24}/>} title="Officers Online" value="342" color="text-green-400" />
                        <StatCard icon={<Activity size={24}/>} title="Reports Today" value="89" color="text-purple-400" />
                    </div>
                </main>
            </div>
        </div>
    );
}

const StatCard = ({ icon, title, value, color }) => (
    <div className="bg-[#1e293b] p-6 rounded-xl border border-slate-700 flex items-center gap-4 shadow-lg">
        <div className={\`p-4 bg-slate-800 rounded-lg \${color}\`}>{icon}</div>
        <div>
            <div className="text-gray-400 text-sm font-medium">{title}</div>
            <div className="text-2xl font-bold">{value}</div>
        </div>
    </div>
);
`);

wf('client/src/components/dashboard/Sidebar.jsx', `
import React from 'react';
import { NavLink } from 'react-router-dom';
import { useAuth } from '../../context/AuthContext';
import { LayoutDashboard, Map, Shield, UserSearch, FileSearch, Briefcase, LogOut } from 'lucide-react';

export default function Sidebar() {
    const { user, logout } = useAuth();
    const role = user?.role;

    const links = [
        { to: '/dashboard', label: 'Dashboard', icon: <LayoutDashboard size={20}/>, roles: ['Officer', 'Analyst', 'Commander', 'Admin'] },
        { to: '/cases', label: 'Cases', icon: <Briefcase size={20}/>, roles: ['Officer', 'Commander', 'Admin'] },
        { to: '/forecast', label: 'Forecast', icon: <Map size={20}/>, roles: ['Analyst', 'Commander', 'Admin'] },
        { to: '/threat', label: 'Threat Intel', icon: <Shield size={20}/>, roles: ['Analyst', 'Commander', 'Admin'] },
        { to: '/profiler', label: 'Profiler', icon: <UserSearch size={20}/>, roles: ['Analyst', 'Commander', 'Admin'] },
        { to: '/registry', label: 'Registry', icon: <FileSearch size={20}/>, roles: ['Officer', 'Analyst', 'Commander', 'Admin'] }
    ];

    return (
        <div className="w-64 bg-[#1e293b] border-r border-slate-700 flex flex-col h-full">
            <div className="p-6">
                <h2 className="text-xl font-black text-white tracking-widest">
                    SENTINEL<span className="text-blue-500">PRIME</span>
                </h2>
            </div>
            
            <nav className="flex-1 px-4 space-y-2 mt-4">
                {links.filter(l => l.roles.includes(role)).map(link => (
                    <NavLink
                        key={link.to}
                        to={link.to}
                        className={({ isActive }) => 
                            \`flex items-center gap-3 px-4 py-3 rounded-lg font-medium transition-colors \${isActive ? 'bg-blue-600 text-white' : 'text-gray-400 hover:bg-slate-800 hover:text-white'}\`
                        }
                    >
                        {link.icon}
                        {link.label}
                    </NavLink>
                ))}
            </nav>

            <div className="p-4 border-t border-slate-700">
                <button 
                    onClick={logout}
                    className="flex items-center gap-3 px-4 py-3 w-full rounded-lg text-red-400 hover:bg-red-900/20 transition-colors font-medium"
                >
                    <LogOut size={20} />
                    Sign Out
                </button>
            </div>
        </div>
    );
}
`);

wf('client/src/components/dashboard/Navbar.jsx', `
import React from 'react';
import { useAuth } from '../../context/AuthContext';
import { Bell, User } from 'lucide-react';

export default function Navbar() {
    const { user } = useAuth();

    return (
        <header className="h-20 bg-[#1e293b] border-b border-slate-700 flex items-center justify-between px-8">
            <div className="text-xl font-semibold text-gray-200">
                Overview
            </div>
            
            <div className="flex items-center gap-6">
                <button className="text-gray-400 hover:text-white relative">
                    <Bell size={24} />
                    <span className="absolute top-0 right-0 w-2.5 h-2.5 bg-red-500 rounded-full border-2 border-[#1e293b]"></span>
                </button>
                
                <div className="flex items-center gap-3">
                    <div className="text-right">
                        <div className="text-sm font-medium text-white">{user?.name}</div>
                        <div className="text-xs text-blue-400 font-bold uppercase tracking-wider">{user?.role}</div>
                    </div>
                    <div className="w-10 h-10 rounded-full bg-slate-700 flex items-center justify-center text-gray-300">
                        <User size={20} />
                    </div>
                </div>
            </div>
        </header>
    );
}
`);

wf('client/src/services/authService.js', `
import axios from 'axios';

const API_URL = process.env.REACT_APP_API_URL || 'http://localhost:5000/api';

const api = axios.create({
    baseURL: API_URL
});

api.interceptors.request.use((config) => {
    const token = localStorage.getItem('token');
    if (token) {
        config.headers.Authorization = \`Bearer \${token}\`;
    }
    return config;
});

api.interceptors.response.use(
    (response) => response,
    async (error) => {
        if (error.response?.status === 401 && error.config && !error.config._retry) {
            // Auto logout on 401
            localStorage.removeItem('token');
            window.location.href = '/login';
        }
        return Promise.reject(error);
    }
);

const authService = {
    login: async (email, password) => {
        const res = await api.post('/auth/login', { email, password });
        return res.data;
    },
    verifyOTP: async (email, otp) => {
        const res = await api.post('/auth/verify-otp', { email, otp });
        return res.data;
    },
    refreshToken: async (refreshToken) => {
        const res = await api.post('/auth/refresh-token', { refreshToken });
        return res.data;
    },
    logout: async (refreshToken) => {
        const res = await api.post('/auth/logout', { refreshToken });
        return res.data;
    },
    getMe: async (token) => {
        // use basic axios to avoid interceptor loop if token is invalid
        const res = await axios.get(\`\${API_URL}/auth/me\`, {
            headers: { Authorization: \`Bearer \${token}\` }
        });
        return res.data;
    }
};

export default authService;
`);

wf('client/src/App.js', `
import React from 'react';
import { BrowserRouter as Router, Routes, Route, Navigate } from 'react-router-dom';
import { AuthProvider } from './context/AuthContext';

import LoginPage from './pages/LoginPage';
import OTPVerificationPage from './pages/OTPVerificationPage';
import UnauthorizedPage from './pages/UnauthorizedPage';
import DashboardPage from './pages/DashboardPage';
import ProtectedRoute from './components/auth/ProtectedRoute';
import RoleRoute from './components/auth/RoleRoute';

// Mock imports for other routes so it doesn't crash
const ForecastPage = () => <div className="text-white p-10">Forecast</div>;
const ThreatPage = () => <div className="text-white p-10">Threat</div>;
const ProfilerPage = () => <div className="text-white p-10">Profiler</div>;
const RegistryPage = () => <div className="text-white p-10">Registry</div>;
const CasesPage = () => <div className="text-white p-10">Cases</div>;

export default function App() {
    return (
        <AuthProvider>
            <Router>
                <Routes>
                    <Route path="/login" element={<LoginPage />} />
                    <Route path="/verify-otp" element={<OTPVerificationPage />} />
                    <Route path="/unauthorized" element={<UnauthorizedPage />} />
                    
                    <Route path="/dashboard" element={
                        <ProtectedRoute>
                            <DashboardPage />
                        </ProtectedRoute>
                    } />

                    <Route path="/forecast" element={<ProtectedRoute><RoleRoute allowedRoles={['Analyst', 'Commander', 'Admin']}><ForecastPage /></RoleRoute></ProtectedRoute>} />
                    <Route path="/threat" element={<ProtectedRoute><RoleRoute allowedRoles={['Analyst', 'Commander', 'Admin']}><ThreatPage /></RoleRoute></ProtectedRoute>} />
                    <Route path="/profiler" element={<ProtectedRoute><RoleRoute allowedRoles={['Analyst', 'Commander', 'Admin']}><ProfilerPage /></RoleRoute></ProtectedRoute>} />
                    <Route path="/registry" element={<ProtectedRoute><RoleRoute allowedRoles={['Officer', 'Analyst', 'Commander', 'Admin']}><RegistryPage /></RoleRoute></ProtectedRoute>} />
                    <Route path="/cases" element={<ProtectedRoute><RoleRoute allowedRoles={['Officer', 'Commander', 'Admin']}><CasesPage /></RoleRoute></ProtectedRoute>} />

                    <Route path="/" element={<Navigate to="/dashboard" />} />
                    <Route path="*" element={<Navigate to="/dashboard" />} />
                </Routes>
            </Router>
        </AuthProvider>
    );
}
`);

console.log('Frontend Module 1 complete.');
