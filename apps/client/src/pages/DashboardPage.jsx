import React, { useEffect } from 'react';
import { Navigate } from 'react-router-dom';
import { useAuth } from '../context/AuthContext';
import { Loader2 } from 'lucide-react';

/**
 * Role router.
 *
 * Each role has its own dashboard, so `/dashboard` forwards to the one that
 * belongs to the signed-in user:
 *
 *   Officer   → Field Workbench
 *   Analyst   → Intelligence Desk
 *   Commander → Command Brief
 *   Admin     → Administration
 */
const WORKSPACE = {
    Officer:   '/my-work',
    Analyst:   '/analysis',
    Commander: '/command',
    Admin:     '/administration'
};

export default function DashboardPage() {
    const { user, loading } = useAuth();

    if (loading) {
        return (
            <div
                className="min-h-screen flex items-center justify-center"
                style={{ background: 'var(--bg-primary)', color: 'var(--text-secondary)' }}
            >
                <div className="flex items-center gap-3">
                    <span
                        className="w-4 h-4 rounded-full border-2 animate-spin"
                        style={{ borderColor: 'var(--accent)', borderTopColor: 'transparent' }}
                    />
                    <span style={{ fontSize: 13 }}>Opening your workspace…</span>
                </div>
            </div>
        );
    }

    const target = WORKSPACE[user?.role];
    if (!target) return <Navigate to="/login" replace />;
    return <Navigate to={target} replace />;
}
