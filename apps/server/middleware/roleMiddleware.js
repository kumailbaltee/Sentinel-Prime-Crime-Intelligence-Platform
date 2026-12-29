const { roleHas, permissionsFor, rolesWith } = require('../config/permissions');

/**
 * Restrict a route to an explicit list of roles.
 * Prefer `requirePermission` — it reads the shared matrix so the role
 * boundaries live in one place.
 */
exports.allowRoles = (...roles) => {
    return (req, res, next) => {
        if (!req.user || !roles.includes(req.user.role)) {
            return res.status(403).json({ error: 'Access denied. Insufficient permissions.' });
        }
        next();
    };
};

/**
 * Require a single permission.
 *
 * The caller's role is resolved through the shared matrix, so a route can
 * never be opened to a role that has no business holding it. A 401 means no
 * session, a 403 means the session exists but the role lacks the permission.
 */
exports.requirePermission = (permission) => {
    return (req, res, next) => {
        if (!req.user) {
            return res.status(401).json({ error: 'Access denied. No token provided.' });
        }
        if (!roleHas(req.user.role, permission)) {
            return res.status(403).json({
                error: `Access denied. The ${req.user.role} role does not hold '${permission}'.`,
                required_permission: permission,
                role: req.user.role
            });
        }
        next();
    };
};

/**
 * Require every one of several permissions.
 */
exports.requireAllPermissions = (...permissions) => {
    return (req, res, next) => {
        if (!req.user) {
            return res.status(401).json({ error: 'Access denied. No token provided.' });
        }
        const missing = permissions.filter(p => !roleHas(req.user.role, p));
        if (missing.length) {
            return res.status(403).json({
                error: `Access denied. The ${req.user.role} role is missing: ${missing.join(', ')}.`,
                missing_permissions: missing,
                role: req.user.role
            });
        }
        next();
    };
};

/** The caller's role and its permission list, for the client to gate its UI. */
exports.describeAccess = (role) => ({
    role,
    permissions: permissionsFor(role),
    alsoHeldBy: (permission) => rolesWith(permission)
});
