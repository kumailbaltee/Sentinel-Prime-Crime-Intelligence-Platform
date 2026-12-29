import React from 'react';
import { Link } from 'react-router-dom';
import Sidebar from './Sidebar';
import Navbar from './Navbar';
import { AlertTriangle, RefreshCw, Loader2, Inbox } from 'lucide-react';

/**
 * Shared shell for the four role workspaces.
 *
 * Every workspace is a distinct page built for one role, so an Officer, an
 * Analyst, a Commander and an Administrator each land on the tools that
 * actually belong to them rather than on a generic dashboard.
 */
export default function WorkspaceShell({
    icon: Icon,
    title,
    subtitle,
    accent = 'var(--accent)',
    actions,
    onRefresh,
    refreshing,
    loading,
    error,
    children
}) {
    return (
        <div className="flex h-screen overflow-hidden" style={{ background: 'var(--bg-primary)' }}>
            <Sidebar />
            <div className="flex-1 flex flex-col min-w-0">
                <Navbar />
                <main className="flex-1 overflow-y-auto custom-scrollbar" style={{ padding: '24px' }}>

                    {/* Header */}
                    <div className="flex items-start justify-between mb-6" style={{ gap: 16 }}>
                        <div>
                            <div className="flex items-center gap-2 mb-1">
                                {Icon && <Icon size={16} style={{ color: accent }} />}
                                <h1 className="font-display font-bold" style={{ fontSize: 18, color: 'var(--text-primary)', letterSpacing: '0.06em' }}>
                                    {title}
                                </h1>
                            </div>
                            <p style={{ fontSize: 12, color: 'var(--text-muted)' }}>{subtitle}</p>
                        </div>

                        <div className="flex items-center gap-2 flex-shrink-0">
                            {actions}
                            {onRefresh && (
                                <button onClick={onRefresh} className="sp-btn-ghost" disabled={refreshing}>
                                    {refreshing ? <Loader2 size={14} className="animate-spin" /> : <RefreshCw size={14} />} Refresh
                                </button>
                            )}
                        </div>
                    </div>

                    {error && (
                        <div className="alert-error mb-4">
                            <AlertTriangle size={15} />
                            <span>{error}</span>
                        </div>
                    )}

                    {loading ? (
                        <div className="flex items-center justify-center py-20" style={{ color: 'var(--text-muted)' }}>
                            <Loader2 size={24} className="animate-spin" />
                        </div>
                    ) : (
                        children
                    )}
                </main>
            </div>
        </div>
    );
}

/* ── Shared building blocks ─────────────────────────────────────────────── */

export function StatTile({ label, value, sub, icon: Icon, color = 'var(--accent)', onClick }) {
    const Wrapper = onClick ? 'button' : 'div';
    return (
        <Wrapper
            onClick={onClick}
            className="stat-card"
            style={onClick ? { cursor: 'pointer', textAlign: 'left', width: '100%' } : undefined}
        >
            <div className="flex items-center justify-between mb-2">
                {Icon && <Icon size={16} style={{ color }} />}
            </div>
            <div style={{ fontSize: 22, fontWeight: 800, color: 'var(--text-primary)', lineHeight: 1.1 }}>{value}</div>
            <div style={{ fontSize: 11, color: 'var(--text-muted)', letterSpacing: '0.04em', marginTop: 2 }}>{label}</div>
            {sub && <div style={{ fontSize: 10, color: 'var(--text-muted)', marginTop: 3, opacity: 0.8 }}>{sub}</div>}
        </Wrapper>
    );
}

export function Panel({ title, icon: Icon, action, children, style }) {
    return (
        <div className="sp-card" style={{ padding: 18, ...style }}>
            <div className="flex items-center justify-between mb-4">
                <div className="flex items-center gap-2">
                    {Icon && <Icon size={14} style={{ color: 'var(--accent)' }} />}
                    <h2 className="font-display font-bold" style={{ fontSize: 12, color: 'var(--text-secondary)', textTransform: 'uppercase', letterSpacing: '0.08em' }}>
                        {title}
                    </h2>
                </div>
                {action}
            </div>
            {children}
        </div>
    );
}

export function EmptyNote({ text, action }) {
    return (
        <div className="sp-empty">
            <Inbox size={24} />
            <p>{text}</p>
            {action}
        </div>
    );
}

export function QuickAction({ to, label, description, icon: Icon, color = 'var(--accent)' }) {
    return (
        <Link
            to={to}
            className="flex items-start gap-3 px-3 py-3 rounded transition-colors"
            style={{ background: 'var(--bg-elevated)', border: '1px solid var(--border)', textDecoration: 'none' }}
            onMouseEnter={e => { e.currentTarget.style.borderColor = 'var(--accent-border)'; e.currentTarget.style.background = 'var(--accent-soft)'; }}
            onMouseLeave={e => { e.currentTarget.style.borderColor = 'var(--border)'; e.currentTarget.style.background = 'var(--bg-elevated)'; }}
        >
            {Icon && (
                <span className="flex items-center justify-center flex-shrink-0"
                      style={{ width: 30, height: 30, background: 'var(--bg-card)', border: '1px solid var(--border)', borderRadius: 7 }}>
                    <Icon size={14} style={{ color }} />
                </span>
            )}
            <span style={{ minWidth: 0 }}>
                <span style={{ display: 'block', fontSize: 12.5, fontWeight: 600, color: 'var(--text-primary)' }}>{label}</span>
                {description && (
                    <span style={{ display: 'block', fontSize: 11, color: 'var(--text-muted)', marginTop: 2, lineHeight: 1.4 }}>{description}</span>
                )}
            </span>
        </Link>
    );
}

export function Row({ primary, secondary, meta, tag, onClick }) {
    return (
        <div
            onClick={onClick}
            className="flex items-center justify-between gap-3 px-3 py-2.5 rounded"
            style={{
                background: 'var(--bg-elevated)',
                border: '1px solid var(--border)',
                cursor: onClick ? 'pointer' : 'default'
            }}
        >
            <div style={{ minWidth: 0 }}>
                <div style={{ fontSize: 12.5, fontWeight: 500, color: 'var(--text-primary)' }}>{primary}</div>
                {secondary && <div style={{ fontSize: 11, color: 'var(--text-muted)', marginTop: 1 }}>{secondary}</div>}
            </div>
            <div className="flex items-center gap-2 flex-shrink-0">
                {meta && <span style={{ fontSize: 11, color: 'var(--text-muted)' }}>{meta}</span>}
                {tag}
            </div>
        </div>
    );
}
