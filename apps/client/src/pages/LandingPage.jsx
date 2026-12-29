import React, { useEffect, useState } from 'react';
import { Link, Navigate } from 'react-router-dom';
import { useAuth } from '../context/AuthContext';
import {
    Shield, ShieldCheck, Radar, BrainCircuit, FileSearch, Briefcase,
    Boxes, Radio, ArrowRight, Lock, CheckCircle2, Mail, KeyRound,
    Activity, Users, TrendingUp, Fingerprint, Globe2, Menu, X
} from 'lucide-react';

/**
 * The public landing page.
 *
 * It is the first thing a visitor sees, so it explains what the platform is,
 * which modules it delivers and how the four roles divide the work — and it
 * points at the sign-up screen. A signed-in operator is sent straight to their
 * own workspace instead.
 */
const MODULES = [
    {
        number: '01',
        name: 'Identity & Access Control',
        icon: Fingerprint,
        description:
            'One-time codes, password policy, role-based access control and an ' +
            'audit trail of every change made to an account.',
        accent: 'var(--accent)'
    },
    {
        number: '02',
        name: 'Crime Forecast Engine',
        icon: TrendingUp,
        description:
            'Statistical forecasting with a confidence interval and a time-of-day ' +
            'risk profile for every district.',
        accent: 'var(--info)'
    },
    {
        number: '03',
        name: 'Threat Intelligence Analyzer',
        icon: Radar,
        description:
            'Recurring-pattern detection and analytical threat reports drawn from ' +
            'the crime record.',
        accent: 'var(--purple)'
    },
    {
        number: '04',
        name: 'Criminal Behaviour Profiler',
        icon: BrainCircuit,
        description:
            'Behavioural timelines, association networks and a risk gauge for every ' +
            'profiled subject.',
        accent: 'var(--teal)'
    },
    {
        number: '05',
        name: 'Criminal Intelligence Registry',
        icon: FileSearch,
        description:
            'The central register of subjects, arrests and convictions, with an ' +
            'auditable record of every change.',
        accent: 'var(--success)'
    },
    {
        number: '06',
        name: 'Case & Investigation Management',
        icon: Briefcase,
        description:
            'First information reports, milestones, assigned officers, witnesses and ' +
            'the investigation report.',
        accent: 'var(--warning)'
    },
    {
        number: '07',
        name: 'Digital Evidence Vault',
        icon: Boxes,
        description:
            'SHA-256 sealed evidence with an append-only chain of custody, tamper ' +
            'detection and a forensic certificate.',
        accent: 'var(--danger)'
    },
    {
        number: '08',
        name: 'Field Operations Command Center',
        icon: Radio,
        description:
            'Missions, deployment, live GPS positions, post-mission reports and an ' +
            'encrypted field radio.',
        accent: 'var(--accent)'
    }
];

const ROLES = [
    {
        role: 'Admin',
        icon: ShieldCheck,
        colour: 'var(--accent)',
        summary: 'User account management and the audit trail — nothing operational.',
        points: ['Register and disable accounts', 'Review access requests', 'Grant roles', 'Read the audit log']
    },
    {
        role: 'Commander',
        icon: Radio,
        colour: 'var(--warning)',
        summary: 'Operational oversight, team coordination and resource monitoring.',
        points: ['Plan and deploy missions', 'Assign and close cases', 'Monitor field activity', 'Transfer evidence custody']
    },
    {
        role: 'Analyst',
        icon: BrainCircuit,
        colour: 'var(--teal)',
        summary: 'Crime data analysis, forecasting and threat intelligence.',
        points: ['Run forecasts', 'Analyse threat reports', 'Profile subjects', 'Write analytical reports']
    },
    {
        role: 'Officer',
        icon: Shield,
        colour: 'var(--success)',
        summary: 'Assigned cases, field operations and operational updates.',
        points: ['Work assigned cases', 'Register FIRs', 'Submit evidence', 'Report from the field']
    }
];

const PRINCIPLES = [
    { icon: Lock, title: 'Server-enforced separation', text: 'Every route checks a permission matrix. A role can never reach another role\'s features.' },
    { icon: KeyRound, title: 'Approved access only', text: 'An account may only sign in once an administrator has approved the role it asked for.' },
    { icon: Activity, title: 'Everything on the record', text: 'Sign-ins, role changes and evidence handling are written to an immutable audit trail.' }
];

export default function LandingPage() {
    const { user, loading } = useAuth();
    const [menuOpen, setMenuOpen] = useState(false);

    useEffect(() => { document.title = 'Sentinel Prime — Crime Intelligence Platform'; }, []);

    // A signed-in operator has no use for the landing page.
    if (!loading && user) return <Navigate to="/dashboard" replace />;

    return (
        <div style={{ background: 'var(--bg-primary)', minHeight: '100vh', color: 'var(--text-primary)' }}>

            {/* ── Top bar ─────────────────────────────────────────────────── */}
            <header
                style={{
                    position: 'sticky', top: 0, zIndex: 30,
                    background: 'rgba(255,255,255,0.92)',
                    backdropFilter: 'blur(8px)',
                    borderBottom: '1px solid var(--border)'
                }}
            >
                <div className="flex items-center justify-between" style={{ maxWidth: 1180, margin: '0 auto', padding: '14px 24px' }}>
                    <Link to="/" style={{ display: 'flex', alignItems: 'center', gap: 10, textDecoration: 'none' }}>
                        <div
                            className="flex items-center justify-center flex-shrink-0"
                            style={{ width: 34, height: 34, background: 'var(--accent-soft)', border: '1px solid var(--accent-border)', borderRadius: 8 }}
                        >
                            <Shield size={17} style={{ color: 'var(--accent)' }} />
                        </div>
                        <div>
                            <div className="font-display font-bold leading-none tracking-widest" style={{ fontSize: 13, color: 'var(--text-primary)', letterSpacing: '0.12em' }}>
                                SENTINEL
                            </div>
                            <div className="font-display font-bold leading-none" style={{ fontSize: 10, color: 'var(--accent)', letterSpacing: '0.15em' }}>
                                PRIME
                            </div>
                        </div>
                    </Link>

                    <nav className="hidden md:flex items-center gap-7" style={{ fontSize: 13, fontWeight: 500, color: 'var(--text-secondary)' }}>
                        <a href="#modules" style={{ color: 'inherit', textDecoration: 'none' }}>Modules</a>
                        <a href="#roles" style={{ color: 'inherit', textDecoration: 'none' }}>Roles</a>
                        <a href="#security" style={{ color: 'inherit', textDecoration: 'none' }}>Security</a>
                    </nav>

                    <div className="hidden md:flex items-center gap-3">
                        <Link to="/login" className="sp-btn-ghost" style={{ textDecoration: 'none' }}>Sign in</Link>
                        <Link to="/register" className="sp-btn-primary" style={{ textDecoration: 'none' }}>
                            Request access <ArrowRight size={14} />
                        </Link>
                    </div>

                    <button
                        className="md:hidden"
                        onClick={() => setMenuOpen(o => !o)}
                        style={{ background: 'none', border: 'none', cursor: 'pointer', color: 'var(--text-primary)', padding: 4 }}
                        aria-label="Menu"
                    >
                        {menuOpen ? <X size={20} /> : <Menu size={20} />}
                    </button>
                </div>

                {menuOpen && (
                    <div style={{ borderTop: '1px solid var(--border)', background: 'var(--bg-card)' }}>
                        <div className="flex flex-col" style={{ padding: 12 }}>
                            {['modules', 'roles', 'security'].map(id => (
                                <a
                                    key={id}
                                    href={`#${id}`}
                                    onClick={() => setMenuOpen(false)}
                                    style={{ padding: '10px 12px', color: 'var(--text-secondary)', textDecoration: 'none', fontSize: 13, textTransform: 'capitalize' }}
                                >
                                    {id}
                                </a>
                            ))}
                            <div className="flex gap-2 mt-2">
                                <Link to="/login" className="sp-btn-ghost flex-1" style={{ textDecoration: 'none' }}>Sign in</Link>
                                <Link to="/register" className="sp-btn-primary flex-1" style={{ textDecoration: 'none' }}>Request access</Link>
                            </div>
                        </div>
                    </div>
                )}
            </header>

            {/* ── Hero ────────────────────────────────────────────────────── */}
            <section style={{ position: 'relative', overflow: 'hidden' }}>
                <div className="absolute inset-0 tactical-grid" style={{ opacity: 0.8 }} />
                <div
                    className="absolute pointer-events-none"
                    style={{
                        width: 760, height: 760,
                        background: 'radial-gradient(circle, var(--accent-soft) 0%, transparent 70%)',
                        top: '-30%', right: '-18%'
                    }}
                />

                <div
                    className="relative"
                    style={{ maxWidth: 1180, margin: '0 auto', padding: '84px 24px 76px' }}
                >
                    <div style={{ maxWidth: 700 }}>
                        <span
                            className="inline-flex items-center gap-2"
                            style={{
                                fontSize: 10, fontWeight: 700, letterSpacing: '0.14em', textTransform: 'uppercase',
                                color: 'var(--accent)', background: 'var(--accent-soft)',
                                border: '1px solid var(--accent-border)', borderRadius: 999, padding: '5px 12px'
                            }}
                        >
                            <Globe2 size={12} /> Final Year Project · SZABIST
                        </span>

                        <h1
                            className="font-display font-bold"
                            style={{ fontSize: 'clamp(34px, 5.2vw, 56px)', lineHeight: 1.08, letterSpacing: '0.02em', margin: '22px 0 0' }}
                        >
                            Crime intelligence,
                            <br />
                            <span style={{ color: 'var(--accent)' }}>with a chain of evidence.</span>
                        </h1>

                        <p style={{ fontSize: 16, lineHeight: 1.7, color: 'var(--text-secondary)', margin: '20px 0 0', maxWidth: 620 }}>
                            Sentinel Prime brings forecasting, threat intelligence, case
                            management, a sealed evidence vault and live field operations
                            into one platform — with four distinct roles and access that
                            the server enforces on every request.
                        </p>

                        <div className="flex flex-wrap gap-3" style={{ marginTop: 32 }}>
                            <Link to="/register" className="sp-btn-primary" style={{ textDecoration: 'none', padding: '12px 26px' }}>
                                Request access <ArrowRight size={16} />
                            </Link>
                            <Link to="/login" className="sp-btn-secondary" style={{ textDecoration: 'none', padding: '12px 26px' }}>
                                Sign in to the platform
                            </Link>
                        </div>

                        <div className="flex flex-wrap gap-x-8 gap-y-3" style={{ marginTop: 36 }}>
                            {[
                                { icon: Boxes, label: '8 integrated modules' },
                                { icon: Users, label: '4 separated roles' },
                                { icon: Lock, label: 'Server-enforced RBAC' }
                            ].map(({ icon: Icon, label }) => (
                                <span key={label} className="inline-flex items-center gap-2" style={{ fontSize: 12.5, color: 'var(--text-muted)' }}>
                                    <Icon size={14} style={{ color: 'var(--accent)' }} />
                                    {label}
                                </span>
                            ))}
                        </div>
                    </div>
                </div>
            </section>

            {/* ── Modules ─────────────────────────────────────────────────── */}
            <section id="modules" style={{ background: 'var(--bg-secondary)', borderTop: '1px solid var(--border)', borderBottom: '1px solid var(--border)' }}>
                <div style={{ maxWidth: 1180, margin: '0 auto', padding: '72px 24px' }}>
                    <SectionHeading
                        eyebrow="Proposal Modules 1 — 8"
                        title="Eight modules, one platform"
                        text="Each module delivers a working screen with its own data model, its own permissions and its own audit trail."
                    />

                    <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-4 gap-4" style={{ marginTop: 40 }}>
                        {MODULES.map(m => (
                            <article
                                key={m.number}
                                className="sp-card"
                                style={{ padding: '22px 20px', display: 'flex', flexDirection: 'column' }}
                            >
                                <div className="flex items-center justify-between" style={{ marginBottom: 14 }}>
                                    <div
                                        className="flex items-center justify-center"
                                        style={{ width: 38, height: 38, background: 'var(--bg-elevated)', border: '1px solid var(--border)', borderRadius: 9 }}
                                    >
                                        <m.icon size={18} style={{ color: m.accent }} />
                                    </div>
                                    <span className="font-display font-bold" style={{ fontSize: 20, color: 'var(--bg-muted)' }}>{m.number}</span>
                                </div>
                                <h3 style={{ fontSize: 14, fontWeight: 700, margin: 0, color: 'var(--text-primary)' }}>{m.name}</h3>
                                <p style={{ fontSize: 12.5, lineHeight: 1.65, color: 'var(--text-muted)', margin: '8px 0 0' }}>
                                    {m.description}
                                </p>
                            </article>
                        ))}
                    </div>
                </div>
            </section>

            {/* ── Roles ───────────────────────────────────────────────────── */}
            <section id="roles">
                <div style={{ maxWidth: 1180, margin: '0 auto', padding: '72px 24px' }}>
                    <SectionHeading
                        eyebrow="Role-based access control"
                        title="Four roles. Four separate workspaces."
                        text="A role holds only the permissions its own responsibilities need. No role inherits another role's features, and the API refuses a request the matrix does not grant."
                    />

                    <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-4 gap-4" style={{ marginTop: 40 }}>
                        {ROLES.map(r => (
                            <article key={r.role} className="sp-card" style={{ padding: '24px 20px' }}>
                                <div
                                    className="flex items-center justify-center"
                                    style={{
                                        width: 42, height: 42, borderRadius: 10,
                                        background: 'var(--bg-elevated)',
                                        border: `1px solid ${r.colour}44`
                                    }}
                                >
                                    <r.icon size={19} style={{ color: r.colour }} />
                                </div>
                                <h3 className="font-display font-bold" style={{ fontSize: 16, letterSpacing: '0.08em', margin: '14px 0 0', color: r.colour }}>
                                    {r.role}
                                </h3>
                                <p style={{ fontSize: 12.5, lineHeight: 1.6, color: 'var(--text-muted)', margin: '8px 0 14px' }}>
                                    {r.summary}
                                </p>
                                <ul style={{ listStyle: 'none', padding: 0, margin: 0, display: 'grid', gap: 7 }}>
                                    {r.points.map(p => (
                                        <li key={p} className="flex items-start gap-2" style={{ fontSize: 12, color: 'var(--text-secondary)' }}>
                                            <CheckCircle2 size={12} style={{ color: r.colour, marginTop: 3, flexShrink: 0 }} />
                                            {p}
                                        </li>
                                    ))}
                                </ul>
                            </article>
                        ))}
                    </div>
                </div>
            </section>

            {/* ── Security ────────────────────────────────────────────────── */}
            <section id="security" style={{ background: 'var(--bg-secondary)', borderTop: '1px solid var(--border)', borderBottom: '1px solid var(--border)' }}>
                <div style={{ maxWidth: 1180, margin: '0 auto', padding: '72px 24px' }}>
                    <SectionHeading
                        eyebrow="How access works"
                        title="Nobody gets in on their own say-so"
                        text="Registering creates an account and raises a request. An administrator decides what that account may do."
                    />

                    <div className="grid grid-cols-1 md:grid-cols-3 gap-4" style={{ marginTop: 40 }}>
                        {PRINCIPLES.map(p => (
                            <div key={p.title} className="sp-card" style={{ padding: '24px 22px' }}>
                                <p.icon size={20} style={{ color: 'var(--accent)' }} />
                                <h3 style={{ fontSize: 14, fontWeight: 700, margin: '12px 0 0' }}>{p.title}</h3>
                                <p style={{ fontSize: 12.5, lineHeight: 1.65, color: 'var(--text-muted)', margin: '7px 0 0' }}>{p.text}</p>
                            </div>
                        ))}
                    </div>

                    {/* The approval flow, step by step */}
                    <div className="sp-card" style={{ marginTop: 20, padding: '28px 26px' }}>
                        <h3 className="font-display font-bold" style={{ fontSize: 15, letterSpacing: '0.08em', margin: 0 }}>
                            THE ACCESS APPROVAL FLOW
                        </h3>
                        <div className="grid grid-cols-1 md:grid-cols-4 gap-4" style={{ marginTop: 22 }}>
                            {[
                                { n: 1, t: 'Register', d: 'Your details and the role you need. A six-digit code is emailed to the address you give.' },
                                { n: 2, t: 'Verify', d: 'Enter the emailed code. The address is confirmed; the account still holds no privileges.' },
                                { n: 3, t: 'Request', d: 'The administrator is notified that a request for the role is waiting for review.' },
                                { n: 4, t: 'Approved', d: 'The role is granted and you sign in with it. Nothing else reaches the platform.' }
                            ].map(s => (
                                <div key={s.n}>
                                    <div
                                        className="flex items-center justify-center font-display font-bold"
                                        style={{ width: 30, height: 30, borderRadius: '50%', background: 'var(--accent-soft)', border: '1px solid var(--accent-border)', color: 'var(--accent)', fontSize: 13 }}
                                    >
                                        {s.n}
                                    </div>
                                    <h4 style={{ fontSize: 13, fontWeight: 700, margin: '10px 0 0' }}>{s.t}</h4>
                                    <p style={{ fontSize: 12, lineHeight: 1.6, color: 'var(--text-muted)', margin: '4px 0 0' }}>{s.d}</p>
                                </div>
                            ))}
                        </div>
                    </div>
                </div>
            </section>

            {/* ── Call to action ──────────────────────────────────────────── */}
            <section>
                <div style={{ maxWidth: 1180, margin: '0 auto', padding: '72px 24px' }}>
                    <div
                        className="relative overflow-hidden"
                        style={{
                            background: 'var(--bg-card)', border: '1px solid var(--accent-border)',
                            borderRadius: 14, padding: '48px 40px', textAlign: 'center',
                            boxShadow: 'var(--shadow-raised)'
                        }}
                    >
                        <div
                            className="absolute pointer-events-none"
                            style={{ width: 520, height: 520, background: 'radial-gradient(circle, var(--accent-soft) 0%, transparent 70%)', top: '-60%', left: '50%', transform: 'translateX(-50%)' }}
                        />
                        <div className="relative">
                            <Mail size={24} style={{ color: 'var(--accent)' }} />
                            <h2 className="font-display font-bold" style={{ fontSize: 26, letterSpacing: '0.04em', margin: '14px 0 0' }}>
                                Join the platform
                            </h2>
                            <p style={{ fontSize: 14, color: 'var(--text-secondary)', maxWidth: 520, margin: '12px auto 0' }}>
                                Register with your own email address and choose the role you
                                work in. An administrator reviews every request before the
                                account is activated.
                            </p>
                            <div className="flex flex-wrap gap-3 justify-center" style={{ marginTop: 26 }}>
                                <Link to="/register" className="sp-btn-primary" style={{ textDecoration: 'none', padding: '12px 28px' }}>
                                    Request access <ArrowRight size={16} />
                                </Link>
                                <Link to="/login" className="sp-btn-secondary" style={{ textDecoration: 'none', padding: '12px 28px' }}>
                                    Sign in
                                </Link>
                            </div>
                        </div>
                    </div>
                </div>
            </section>

            {/* ── Footer ──────────────────────────────────────────────────── */}
            <footer style={{ background: 'var(--bg-secondary)', borderTop: '1px solid var(--border)' }}>
                <div
                    className="flex flex-wrap items-center justify-between gap-4"
                    style={{ maxWidth: 1180, margin: '0 auto', padding: '24px' }}
                >
                    <div className="flex items-center gap-2.5">
                        <Shield size={15} style={{ color: 'var(--accent)' }} />
                        <span className="font-display font-bold" style={{ fontSize: 12, letterSpacing: '0.12em' }}>
                            SENTINEL PRIME
                        </span>
                        <span style={{ fontSize: 11, color: 'var(--text-muted)' }}>
                            Crime Intelligence Platform · v2.0
                        </span>
                    </div>
                    <div className="flex items-center gap-2" style={{ fontSize: 11, color: 'var(--text-muted)' }}>
                        <span className="w-1.5 h-1.5 rounded-full" style={{ background: 'var(--success)' }} />
                        <span style={{ letterSpacing: '0.08em' }}>ALL SYSTEMS OPERATIONAL</span>
                    </div>
                </div>
            </footer>
        </div>
    );
}

/** The eyebrow / title / lead-in used by each band of the page. */
function SectionHeading({ eyebrow, title, text }) {
    return (
        <div style={{ maxWidth: 680 }}>
            <span
                style={{
                    fontSize: 10, fontWeight: 700, letterSpacing: '0.16em', textTransform: 'uppercase',
                    color: 'var(--accent)'
                }}
            >
                {eyebrow}
            </span>
            <h2 className="font-display font-bold" style={{ fontSize: 'clamp(24px, 3.2vw, 34px)', letterSpacing: '0.03em', margin: '10px 0 0' }}>
                {title}
            </h2>
            <p style={{ fontSize: 14.5, lineHeight: 1.7, color: 'var(--text-secondary)', margin: '12px 0 0' }}>
                {text}
            </p>
        </div>
    );
}
