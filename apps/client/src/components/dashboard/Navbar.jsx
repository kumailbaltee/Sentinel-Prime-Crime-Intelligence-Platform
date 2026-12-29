import React, { useState } from 'react';
import { useAuth } from '../../context/AuthContext';
import { useLocation } from 'react-router-dom';
import { Bell, ChevronDown, Shield } from 'lucide-react';

const ROUTE_LABELS = {
    '/my-work':         { label: 'Field Workbench',    sub: 'Your Cases and Deployments' },
    '/analysis':        { label: 'Intelligence Desk',  sub: 'Analysis and Profiling' },
    '/command':         { label: 'Command Brief',      sub: 'Operations and Decisions' },
    '/administration':  { label: 'Administration',     sub: 'Accounts, Access and Health' },
    '/dashboard':       { label: 'Dashboard',          sub: 'Intelligence Overview' },
    '/cases':           { label: 'Case Management',    sub: 'Investigations & FIRs' },
    '/forecast':        { label: 'Crime Forecast',     sub: 'Predictive Analytics' },
    '/threat':          { label: 'Intelligence Feed',  sub: 'Threat Analysis' },
    '/profiler':        { label: 'Criminal Profiler',  sub: 'Behavioral Analysis' },
    '/profiler/watchlist': { label: 'Watchlist',        sub: 'High-Risk Monitoring' },
    '/registry':        { label: 'Criminal Registry',  sub: 'National Database' },
    '/vault':           { label: 'Evidence Vault',     sub: 'Chain of Custody' },
    '/operations':      { label: 'Field Operations',   sub: 'Mission Command' },
    '/personnel':       { label: 'Personnel',          sub: 'Profiles & Metrics' },
    '/roster':          { label: 'Duty Roster',        sub: 'Shift Scheduling' },
    '/resources':       { label: 'Resources',          sub: 'Equipment & Vehicles' },
    '/communications':  { label: 'Secure Messages',    sub: 'Encrypted Inter-Agency Channels' },
    '/emergency':       { label: 'Emergency Response', sub: 'SOS Alerts & Live GPS' },
    '/command-dashboard': { label: 'Command Dashboard', sub: 'Intelligence Across All Modules' },
    '/audit':           { label: 'Audit & Access',     sub: 'Activity Monitoring' },
    '/permissions':     { label: 'Access Control',     sub: 'Role Permission Matrix' },
    '/admin/users':     { label: 'User Management',    sub: 'Access Control' },
};

export default function Navbar() {
    const { user } = useAuth();
    const location = useLocation();
    const [showNotif, setShowNotif] = useState(false);

    const routeInfo = ROUTE_LABELS[location.pathname] || { label: 'Sentinel Prime', sub: 'Crime Intelligence Platform' };

    return (
        <header
            className="flex items-center justify-between flex-shrink-0"
            style={{
                height: 56,
                background: 'var(--bg-secondary)',
                borderBottom: '1px solid var(--border)',
                padding: '0 24px',
            }}
        >
            {/* Left: breadcrumb */}
            <div className="flex items-center gap-3">
                {/* Tactical accent line */}
                <div
                    style={{
                        width: 3, height: 20,
                        background: 'linear-gradient(180deg, var(--accent), transparent)',
                        borderRadius: 2,
                        flexShrink: 0,
                    }}
                />
                <div>
                    <div
                        className="font-display font-bold leading-none"
                        style={{ fontSize: 14, color: 'var(--text-primary)', letterSpacing: '0.04em' }}
                    >
                        {routeInfo.label}
                    </div>
                    <div style={{ fontSize: 10, color: 'var(--text-muted)', marginTop: 1, letterSpacing: '0.06em' }}>
                        {routeInfo.sub}
                    </div>
                </div>
            </div>

            {/* Right: actions */}
            <div className="flex items-center gap-3">
                {/* System status */}
                <div
                    className="hidden sm:flex items-center gap-2 px-3 py-1.5 rounded"
                    style={{ background: 'var(--success-soft)', border: '1px solid var(--success-soft)' }}
                >
                    <span
                        className="w-1.5 h-1.5 rounded-full"
                        style={{ background: 'var(--success)', boxShadow: '0 0 6px var(--success)' }}
                    />
                    <span style={{ fontSize: 10, color: 'var(--success)', fontWeight: 600, letterSpacing: '0.08em' }}>
                        SYSTEM ONLINE
                    </span>
                </div>

                {/* Notification bell */}
                <button
                    onClick={() => setShowNotif(v => !v)}
                    className="relative flex items-center justify-center rounded transition-colors"
                    style={{
                        width: 34, height: 34,
                        background: 'var(--bg-elevated)',
                        border: '1px solid var(--border)',
                        color: 'var(--text-muted)',
                    }}
                    onMouseEnter={e => e.currentTarget.style.borderColor = 'var(--accent-border)'}
                    onMouseLeave={e => e.currentTarget.style.borderColor = 'var(--border)'}
                >
                    <Bell size={15} />
                    <span
                        className="absolute top-1 right-1 rounded-full animate-pulse-red"
                        style={{ width: 6, height: 6, background: 'var(--accent)' }}
                    />
                </button>

                {/* Divider */}
                <div style={{ width: 1, height: 24, background: 'var(--border)' }} />

                {/* User profile */}
                <div className="flex items-center gap-2 cursor-pointer group">
                    <div
                        className="flex items-center justify-center font-bold flex-shrink-0"
                        style={{
                            width: 30, height: 30,
                            background: 'var(--accent-soft)',
                            border: '1px solid var(--accent-border)',
                            borderRadius: '50%',
                            fontSize: 12,
                            color: 'var(--accent)',
                        }}
                    >
                        {user?.name?.charAt(0)?.toUpperCase() || 'U'}
                    </div>
                    <div className="hidden sm:block">
                        <div style={{ fontSize: 12, fontWeight: 600, color: 'var(--text-primary)', lineHeight: 1.2 }}>
                            {user?.name || 'User'}
                        </div>
                        <div style={{ fontSize: 10, color: 'var(--accent)', fontWeight: 700, letterSpacing: '0.08em', textTransform: 'uppercase' }}>
                            {user?.role}
                        </div>
                    </div>
                    <ChevronDown size={12} style={{ color: 'var(--text-muted)' }} />
                </div>
            </div>
        </header>
    );
}
