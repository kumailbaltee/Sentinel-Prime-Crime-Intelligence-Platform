import React, { useContext, useMemo } from 'react';
import { Navigate, useLocation } from 'react-router-dom';
import { useAuth } from '../../context/AuthContext';

/**
 * Route guard.
 *
 * Two ways to gate a route:
 *
 *   <RoleRoute roles={['Admin']}>        — the role must be one of these
 *   <RoleRoute permission="cases.close">  — the role must hold the permission
 *
 * The permission list comes from the server with the session
 * (`GET /api/auth/me`), so the client checks exactly what the API enforces —
 * there is no second copy of the matrix to keep in sync. The guard is a
 * convenience, not the security boundary: the API refuses the request either
 * way.
 */
export default function RoleRoute({ children, roles, permission }) {
    const { user, loading } = useAuth();
    const location = useLocation();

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
                    <span style={{ fontSize: 13 }}>Checking your access…</span>
                </div>
            </div>
        );
    }

    if (!user) {
        return <Navigate to="/login" state={{ from: location }} replace />;
    }

    if (roles && !roles.includes(user.role)) {
        return <Navigate to="/" replace />;
    }

    if (permission && !(user.permissions || []).includes(permission)) {
        return <Navigate to="/" replace />;
    }

    return children;
}

/**
 * The caller's role and the permissions it holds.
 */
export function useAccess() {
    const { user } = useAuth();
    const permissions = user?.permissions || [];
    return useMemo(() => ({
        role: user?.role || null,
        permissions,
        can: (permission) => permissions.includes(permission),
        canAny: (...perms) => perms.some(p => permissions.includes(p)),
        canAll: (...perms) => perms.every(p => permissions.includes(p))
    }), [user]);
}
