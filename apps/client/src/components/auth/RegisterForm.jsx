import React, { useEffect, useState } from 'react';
import { useNavigate, Link } from 'react-router-dom';
import authService from '../../services/authService';
import PasswordStrength from './PasswordStrength';
import { useAuth } from '../../context/AuthContext';
import { Shield, UserPlus, Loader2, AlertTriangle, CheckCircle2 } from 'lucide-react';

const ROLE_DESCRIPTIONS = {
    Admin: 'User account management, access control and the audit trail',
    Commander: 'Operational command, mission deployment and case approval',
    Analyst: 'Crime data analysis, forecasting and threat intelligence',
    Officer: 'Field operations, case handling and evidence submission'
};

const EMPTY = {
    name: '', email: '', password: '', confirmPassword: '',
    role: 'Officer', badge_number: '', phone: '', rank: '', station: ''
};

export default function RegisterForm() {
    const { login } = useAuth();
    const [form, setForm] = useState(EMPTY);
    const [error, setError] = useState('');
    const [loading, setLoading] = useState(false);
    const [step, setStep] = useState('details');   // details -> otp -> pending
    const [otp, setOtp] = useState('');
    const [notice, setNotice] = useState('');
    const [delivered, setDelivered] = useState(null);
    const [allRoles, setAllRoles] = useState(['Admin', 'Commander', 'Analyst', 'Officer']);
    const [allowedRoles, setAllowedRoles] = useState(['Officer', 'Analyst', 'Commander', 'Admin']);
    const [assignedRole, setAssignedRole] = useState('Officer');
    const [firstAdminOpen, setFirstAdminOpen] = useState(false);
    const navigate = useNavigate();

    const set = (k) => (e) => setForm(f => ({ ...f, [k]: e.target.value }));

    // The server decides which roles may be requested and whether the first
    // administrator still has to be registered by hand. The screen shows the
    // whole role model; the server validates the choice.
    useEffect(() => {
        authService.getRegistrationOptions()
            .then(opts => {
                if (Array.isArray(opts.all_roles) && opts.all_roles.length) {
                    setAllRoles(opts.all_roles);
                }
                if (Array.isArray(opts.self_register_roles) && opts.self_register_roles.length) {
                    setAllowedRoles(opts.self_register_roles);
                    setForm(f => (opts.self_register_roles.includes(f.role) ? f : { ...f, role: opts.assigned_role || opts.self_register_roles[0] }));
                }
                if (opts.assigned_role) setAssignedRole(opts.assigned_role);
                setFirstAdminOpen(!!opts.first_admin_registration_available);
            })
            .catch(err => console.error('Could not load the registration options:', err));
    }, []);

    const validateDetails = () => {
        if (!form.name.trim()) return 'Full name is required.';
        if (!/^\S+@\S+\.\S+$/.test(form.email)) return 'A valid email address is required.';
        if (form.password !== form.confirmPassword) return 'The two passwords do not match.';
        if (form.password.length < 8) return 'Password must be at least 8 characters.';
        return '';
    };

    const submitDetails = async (e) => {
        e.preventDefault();
        setError('');
        const v = validateDetails();
        if (v) return setError(v);

        setLoading(true);
        try {
            const res = await authService.register({
                name: form.name.trim(),
                email: form.email.trim().toLowerCase(),
                password: form.password,
                role: form.role,
                badge_number: form.badge_number || undefined,
                phone: form.phone || undefined,
                rank: form.rank || undefined,
                station: form.station || undefined
            });
            setDelivered(res.delivered !== false);
            setNotice(res.message);
            setStep('otp');
        } catch (err) {
            const details = err.response?.data?.details;
            setError(
                details?.errors?.length
                    ? `Password policy: ${details.errors.join('; ')}`
                    : err.response?.data?.error || 'Registration failed.'
            );
        } finally {
            setLoading(false);
        }
    };

    const submitOtp = async (e) => {
        e.preventDefault();
        setError('');
        if (!/^\d{6}$/.test(otp)) return setError('Enter the 6-digit code from your email.');

        setLoading(true);
        try {
            const res = await authService.verifyOTP(form.email.trim().toLowerCase(), otp);
            if (res.accessToken) {
                // Hand the session to the auth context so the app is signed in
                // immediately — writing to localStorage alone leaves the
                // context unauthenticated and bounces the user back to /login.
                login(res.accessToken, res.user, res.refreshToken);
                navigate('/dashboard', { replace: true });
            } else if (res.approval_status === 'pending') {
                // The address is confirmed, but the role is granted by an
                // administrator, so there is no session yet.
                setNotice(res.message);
                setStep('pending');
            } else {
                setNotice(res.message);
                setStep('details');
            }
        } catch (err) {
            setError(err.response?.data?.error || 'Invalid or expired code.');
        } finally {
            setLoading(false);
        }
    };

    const resend = async () => {
        setError('');
        try {
            const res = await authService.resendOTP(form.email.trim().toLowerCase(), 'register');
            setDelivered(res.delivered !== false);
            setNotice('A new code has been sent to your email.');
        } catch (err) {
            setError(err.response?.data?.error || 'Could not resend the code.');
        }
    };

    return (
        <form
            onSubmit={step === 'details' ? submitDetails : step === 'otp' ? submitOtp : (e) => e.preventDefault()}
            className="space-y-4"
        >
            {error && (
                <div className="alert-error">
                    <AlertTriangle size={15} />
                    <span>{error}</span>
                </div>
            )}
            {notice && !error && (
                <div className="alert-info">
                    <CheckCircle2 size={15} />
                    <span>{notice}</span>
                </div>
            )}

            {step === 'details' ? (
                <>
                    <div>
                        <label className="sp-label">Full Name *</label>
                        <input className="sp-input" value={form.name} onChange={set('name')}
                            placeholder="e.g. Hamza Ali Raza" autoComplete="name" />
                    </div>

                    <div>
                        <label className="sp-label">Official Email *</label>
                        <input className="sp-input" type="email" value={form.email} onChange={set('email')}
                            placeholder="your.email@gmail.com" autoComplete="email" />
                    </div>

                    <div>
                        <label className="sp-label">Password *</label>
                        <input className="sp-input" type="password" value={form.password} onChange={set('password')}
                            placeholder="At least 8 characters" autoComplete="new-password" />
                        <PasswordStrength password={form.password} />
                    </div>

                    <div>
                        <label className="sp-label">Confirm Password *</label>
                        <input className="sp-input" type="password" value={form.confirmPassword} onChange={set('confirmPassword')}
                            placeholder="Re-enter the password" autoComplete="new-password" />
                    </div>

                    <div>
                        <label className="sp-label">Role Requested *</label>
                        <select className="sp-input" value={form.role} onChange={set('role')}>
                            {allRoles.map(r => (
                                <option key={r} value={r} disabled={!allowedRoles.includes(r)}>
                                    {r}
                                </option>
                            ))}
                        </select>
                        <p style={{ fontSize: 11, color: 'var(--text-muted)', marginTop: 5 }}>
                            {ROLE_DESCRIPTIONS[form.role]}.
                        </p>
                        {allowedRoles.includes(form.role) && (
                            <div
                                className="flex items-start gap-2"
                                style={{
                                    fontSize: 11, color: 'var(--text-secondary)', marginTop: 6,
                                    background: 'var(--bg-elevated)', border: '1px solid var(--border)',
                                    borderRadius: 6, padding: '8px 10px'
                                }}
                            >
                                <Shield size={12} style={{ color: 'var(--accent)', marginTop: 2, flexShrink: 0 }} />
                                <span>
                                    Your request for the <strong>{form.role}</strong> role is sent
                                    to an administrator, who approves it before you can sign in.
                                    {firstAdminOpen && form.role === 'Admin' && (
                                        <span style={{ display: 'block', marginTop: 4, color: 'var(--accent)' }}>
                                            No administrator exists on this installation yet, so
                                            the first account registers directly as an administrator.
                                        </span>
                                    )}
                                </span>
                            </div>
                        )}
                    </div>

                    <div className="grid grid-cols-2 gap-3">
                        <div>
                            <label className="sp-label">Badge / Service No.</label>
                            <input className="sp-input" value={form.badge_number} onChange={set('badge_number')} placeholder="OFF-101" />
                        </div>
                        <div>
                            <label className="sp-label">Contact Number</label>
                            <input className="sp-input" value={form.phone} onChange={set('phone')} placeholder="0300-1234567" />
                        </div>
                        <div>
                            <label className="sp-label">Rank</label>
                            <input className="sp-input" value={form.rank} onChange={set('rank')} placeholder="Sub-Inspector" />
                        </div>
                        <div>
                            <label className="sp-label">Station / Wing</label>
                            <input className="sp-input" value={form.station} onChange={set('station')} placeholder="Islamabad Central" />
                        </div>
                    </div>

                    <button type="submit" disabled={loading} className="sp-btn-primary w-full">
                        {loading ? <Loader2 size={16} className="animate-spin" /> : <UserPlus size={16} />} Create Account
                    </button>

                    <p style={{ fontSize: 12, color: 'var(--text-muted)', textAlign: 'center' }}>
                        Already registered?{' '}
                        <Link to="/login" style={{ color: 'var(--accent)', fontWeight: 600 }}>Sign in</Link>
                    </p>
                </>
            ) : step === 'otp' ? (
                <>
                    <div className="text-center" style={{ padding: '12px 0' }}>
                        <div
                            className="flex items-center justify-center mx-auto mb-3"
                            style={{ width: 46, height: 46, background: 'var(--accent-soft)', border: '1px solid var(--accent-border)', borderRadius: 10 }}
                        >
                            <Shield size={20} style={{ color: 'var(--accent)' }} />
                        </div>
                        <p style={{ fontSize: 13, color: 'var(--text-primary)', fontWeight: 600 }}>
                            Verify your account
                        </p>
                        <p style={{ fontSize: 12, color: 'var(--text-muted)', marginTop: 2 }}>
                            A 6-digit code was sent to {form.email}
                        </p>
                    </div>

                    {delivered === false && (
                        <div className="alert-warning" style={{ flexDirection: 'column', alignItems: 'stretch', gap: 4 }}>
                            <span>The code could not be emailed. Check the server console for it.</span>
                        </div>
                    )}

                    <div>
                        <label className="sp-label">Verification Code *</label>
                        <input
                            className="sp-input"
                            style={{ textAlign: 'center', fontFamily: 'monospace', fontSize: 20, letterSpacing: '0.4em', padding: '10px' }}
                            value={otp}
                            onChange={e => setOtp(e.target.value.replace(/\D/g, '').slice(0, 6))}
                            placeholder="000000"
                            inputMode="numeric"
                            autoFocus
                        />
                    </div>

                    <button type="submit" disabled={loading || otp.length !== 6} className="sp-btn-primary w-full">
                        {loading ? <Loader2 size={16} className="animate-spin" /> : <CheckCircle2 size={16} />} Verify Email Address
                    </button>

                    <button type="button" onClick={resend} className="sp-btn-ghost w-full">
                        Resend code
                    </button>
                    <button type="button" onClick={() => { setStep('details'); setError(''); setNotice(''); }} className="sp-btn-ghost w-full">
                        Back
                    </button>
                </>
            ) : (
                /* ── Awaiting the administrator's decision ──────────────────── */
                <div className="text-center" style={{ padding: '10px 0' }}>
                    <div
                        className="flex items-center justify-center mx-auto mb-3"
                        style={{ width: 46, height: 46, background: 'var(--success-soft)', border: '1px solid var(--success-border)', borderRadius: 10 }}
                    >
                        <CheckCircle2 size={22} style={{ color: 'var(--success)' }} />
                    </div>
                    <p style={{ fontSize: 14, fontWeight: 700, color: 'var(--text-primary)' }}>
                        Email address confirmed
                    </p>
                    <p style={{ fontSize: 12, color: 'var(--text-muted)', marginTop: 6, lineHeight: 1.6 }}>
                        Your request for the <strong style={{ color: 'var(--accent)' }}>{form.role}</strong> role is
                        with an administrator. You will be able to sign in as soon as it is approved
                        — there is nothing else to do, and no need to register again.
                    </p>

                    <div
                        style={{
                            marginTop: 18, padding: '12px 14px', textAlign: 'left',
                            background: 'var(--bg-elevated)', border: '1px solid var(--border)', borderRadius: 8
                        }}
                    >
                        <div style={{ fontSize: 10, fontWeight: 700, letterSpacing: '0.1em', textTransform: 'uppercase', color: 'var(--text-muted)' }}>
                            What happens next
                        </div>
                        <ol style={{ margin: '8px 0 0', paddingLeft: 18, fontSize: 12, color: 'var(--text-secondary)', lineHeight: 1.75 }}>
                            <li>The administrator is notified of your request.</li>
                            <li>They approve it and your account is granted the {form.role} role.</li>
                            <li>You sign in with {form.email} and your password.</li>
                        </ol>
                    </div>

                    <Link to="/login" className="sp-btn-primary w-full" style={{ marginTop: 18, textDecoration: 'none' }}>
                        Go to the sign-in screen
                    </Link>
                </div>
            )}
        </form>
    );
}
