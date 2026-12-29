import React, { useEffect, useState } from 'react';
import { NavLink } from 'react-router-dom';
import { useAuth } from '../../context/AuthContext';
import { useAccess } from '../auth/RoleRoute';
import adminService from '../../services/adminService';
import {
    LayoutDashboard, Map, Shield, UserSearch,
    FileSearch, Briefcase, LogOut, Users, ChevronRight,
    Activity, ShieldCheck, Radar, ScrollText, KeyRound,
    HardHat, BrainCircuit, Siren, Settings, UserCheck, FileText,
    UserCog, CalendarDays, Boxes, MessagesSquare, BarChart3
} from 'lucide-react';

/**
 * The navigation is derived from the permissions the server granted the
 * signed-in user, so a role only ever sees the destinations it may open.
 * The API refuses the request regardless — this is presentation, not
 * enforcement.
 */
const NAV = [
    { to: '/my-work',         label: 'My Workbench',     icon: HardHat,        permission: 'cases.read',           roles: ['Officer', 'Analyst', 'Commander'] },
    { to: '/analysis',        label: 'Intelligence Desk', icon: BrainCircuit,  permission: 'forecast.predict',     roles: ['Analyst', 'Commander'] },
    { to: '/command',         label: 'Command Brief',    icon: Siren,          permission: 'operations.plan',      roles: ['Commander'] },
    { to: '/administration',  label: 'Administration',   icon: Settings,       permission: 'users.read',           roles: ['Admin'] },

    { to: '/cases',           label: 'Case Management',  icon: Briefcase,      permission: 'cases.read' },
    // The officer's own registered reports — they open them again, edit them
    // while permitted, and withdraw them where the rules allow.
    { to: '/my-firs',         label: 'My Registered FIRs', icon: FileText,     permission: 'cases.create',        roles: ['Officer', 'Commander'] },
    { to: '/forecast',        label: 'Crime Forecast',   icon: Map,            permission: 'forecast.read' },
    { to: '/threat',          label: 'Intelligence',     icon: Shield,         permission: 'threat.read' },
    { to: '/profiler',        label: 'Criminal Profiler', icon: UserSearch,   permission: 'profiler.read' },
    { to: '/profiler/watchlist', label: 'Watchlist',     icon: Activity,       permission: 'profiler.watchlist' },
    { to: '/registry',        label: 'Registry',         icon: FileSearch,     permission: 'registry.read' },
    { to: '/vault',           label: 'Evidence Vault',   icon: ShieldCheck,    permission: 'vault.read' },
    { to: '/operations',      label: 'Field Operations', icon: Radar,          permission: 'operations.read' },

    // Module 9 — the people and things that carry the operations out.
    { to: '/personnel',       label: 'Personnel',        icon: UserCog,        permission: 'personnel.read',        roles: ['Commander'] },
    { to: '/roster',          label: 'Duty Roster',      icon: CalendarDays,   permission: 'roster.read',           roles: ['Commander', 'Officer'] },
    { to: '/resources',       label: 'Resources',        icon: Boxes,          permission: 'resources.read',        roles: ['Commander'] },

    // Modules 10-12 — the channels, the alert desk and the picture over all
    // of it. Each is gated by the permission the API enforces anyway.
    { to: '/communications',  label: 'Secure Messages',  icon: MessagesSquare, permission: 'comm.read' },
    { to: '/emergency',       label: 'Emergency Response', icon: Siren,        permission: 'emergency.read' },
    { to: '/command-dashboard', label: 'Command Dashboard', icon: BarChart3,   permission: 'dashboard.read' },

    { to: '/admin/requests',  label: 'Access Requests',  icon: UserCheck,      permission: 'users.approve',        roles: ['Admin'], badge: true },
    { to: '/audit',           label: 'Audit Log',        icon: ScrollText,     permission: 'audit.read',           roles: ['Admin'] },
    { to: '/permissions',     label: 'Access Control',   icon: KeyRound,       permission: 'permissions.read',     roles: ['Admin'] },
    { to: '/admin/users',     label: 'User Management',  icon: Users,          permission: 'users.read',           roles: ['Admin'] }
];

export default function Sidebar() {
    const { user, logout } = useAuth();
    const { can } = useAccess();
    const role = user?.role;
    const [pendingRequests, setPendingRequests] = useState(0);

    const links = NAV.filter(l => {
        if (l.roles && !l.roles.includes(role)) return false;
        return !l.permission || can(l.permission);
    });

    // The administrator is told, in the navigation itself, that a request is
    // waiting. The count comes from the API, so it is never guessed.
    useEffect(() => {
        if (!can('users.approve')) return;
        let cancelled = false;
        const load = () => {
            adminService.getAccessRequests('pending')
                .then(res => { if (!cancelled) setPendingRequests(res?.pending || 0); })
                .catch(() => {});
        };
        load();
        const timer = setInterval(load, 30000);
        return () => { cancelled = true; clearInterval(timer); };
    }, [can, user?.id]);

    return (
        <aside
            className="flex flex-col h-full flex-shrink-0"
            style={{
                width: 220,
                background: 'var(--bg-secondary)',
                borderRight: '1px solid var(--border)',
            }}
        >
            {/* Logo */}
            <div className="flex items-center gap-3 px-5 py-5" style={{ borderBottom: '1px solid var(--border)' }}>
                <div
                    className="flex items-center justify-center flex-shrink-0"
                    style={{
                        width: 32, height: 32,
                        background: 'var(--accent-soft)',
                        border: '1px solid var(--accent-border)',
                        borderRadius: 6,
                    }}
                >
                    <Shield size={16} style={{ color: 'var(--accent)' }} />
                </div>
                <div>
                    <div
                        className="font-display font-bold leading-none tracking-widest"
                        style={{ fontSize: 13, color: 'var(--text-primary)', letterSpacing: '0.12em' }}
                    >
                        SENTINEL
                    </div>
                    <div
                        className="font-display font-bold leading-none"
                        style={{ fontSize: 10, color: 'var(--accent)', letterSpacing: '0.15em' }}
                    >
                        PRIME
                    </div>
                </div>
            </div>

            {/* Role badge */}
            <div className="px-5 py-3">
                <div
                    className="flex items-center gap-2 px-3 py-1.5 rounded"
                    style={{ background: 'var(--accent-soft)', border: '1px solid var(--accent-border)' }}
                >
                    <span
                        className="w-1.5 h-1.5 rounded-full flex-shrink-0"
                        style={{ background: 'var(--success)', boxShadow: '0 0 6px var(--success)' }}
                    />
                    <span style={{ fontSize: 10, color: 'var(--text-muted)', letterSpacing: '0.08em', textTransform: 'uppercase', fontWeight: 600 }}>
                        {role || 'Unknown'}
                    </span>
                </div>
            </div>

            {/* Nav section label */}
            <div className="px-5 pb-2">
                <span style={{ fontSize: 9, color: 'var(--text-muted)', letterSpacing: '0.12em', textTransform: 'uppercase', fontWeight: 700 }}>
                    Navigation
                </span>
            </div>

            {/* Nav links */}
            <nav className="flex-1 px-3 space-y-0.5 overflow-y-auto custom-scrollbar">
                {links.map(link => (
                    <NavLink
                        key={link.to}
                        to={link.to}
                        className={({ isActive }) =>
                            `sidebar-link${isActive ? ' active' : ''}`
                        }
                    >
                        {({ isActive }) => (
                            <>
                                {isActive && <span className="nav-active-indicator" />}
                                <link.icon
                                    size={15}
                                    style={{ color: isActive ? 'var(--accent)' : 'var(--text-muted)', flexShrink: 0 }}
                                />
                                <span style={{ flex: 1 }}>{link.label}</span>
                                {link.badge && pendingRequests > 0 && (
                                    <span
                                        style={{
                                            fontSize: 10, fontWeight: 700, minWidth: 18, height: 18,
                                            padding: '0 5px', borderRadius: 9, display: 'inline-flex',
                                            alignItems: 'center', justifyContent: 'center',
                                            background: 'var(--warning-soft)', color: 'var(--warning)',
                                            border: '1px solid var(--warning-border)'
                                        }}
                                    >
                                        {pendingRequests}
                                    </span>
                                )}
                                {isActive && (
                                    <ChevronRight size={12} style={{ color: 'var(--accent)', opacity: 0.6 }} />
                                )}
                            </>
                        )}
                    </NavLink>
                ))}
            </nav>

            {/* User info + logout */}
            <div className="px-3 py-4" style={{ borderTop: '1px solid var(--border)' }}>
                <div className="flex items-center gap-3 px-3 py-2 mb-2 rounded" style={{ background: 'var(--bg-elevated)' }}>
                    <div
                        className="flex items-center justify-center flex-shrink-0 font-bold"
                        style={{
                            width: 28, height: 28,
                            background: 'var(--accent-soft)',
                            border: '1px solid var(--accent-border)',
                            borderRadius: '50%',
                            fontSize: 11,
                            color: 'var(--accent)',
                        }}
                    >
                        {user?.name?.charAt(0)?.toUpperCase() || 'U'}
                    </div>
                    <div className="min-w-0">
                        <div style={{ fontSize: 12, fontWeight: 600, color: 'var(--text-primary)', whiteSpace: 'nowrap', overflow: 'hidden', textOverflow: 'ellipsis' }}>
                            {user?.name || 'User'}
                        </div>
                        <div style={{ fontSize: 10, color: 'var(--text-muted)' }}>
                            {user?.email?.split('@')[0] || ''}
                        </div>
                    </div>
                </div>

                <button
                    onClick={logout}
                    className="sidebar-link w-full"
                    style={{ color: 'var(--danger)' }}
                >
                    <LogOut size={14} style={{ color: 'var(--danger)' }} />
                    Sign Out
                </button>
            </div>
        </aside>
    );
}
