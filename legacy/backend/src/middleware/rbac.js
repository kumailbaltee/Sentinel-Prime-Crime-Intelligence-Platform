// src/middleware/rbac.js
// Role-Based Access Control middleware for Sentinel Prime
// Provides fine-grained permission mapping for all roles

const jwt = require("jsonwebtoken");
const { AuditLog } = require("../models");

// ============================================================
// PERMISSION MATRIX — what each role can do
// ============================================================
const PERMISSION_MAP = {
    admin: [
        "read:any", "write:any", "delete:any",
        "manage:users", "manage:roles",
        "view:audit_logs", "view:anomalies",
        "manage:cases", "manage:evidence",
        "view:criminal_records", "write:criminal_records",
        "view:intelligence", "write:intelligence",
        "view:forecast", "assign:officers"
    ],
    commander: [
        "read:any",
        "view:audit_logs", "view:anomalies",
        "manage:cases", "assign:officers",
        "view:criminal_records",
        "view:intelligence",
        "view:forecast"
    ],
    analyst: [
        "read:any",
        "view:criminal_records", "write:criminal_records",
        "view:intelligence", "write:intelligence",
        "view:forecast",
        "manage:cases"
    ],
    officer: [
        "view:criminal_records",
        "view:intelligence",
        "view:forecast",
        "write:cases"
    ],
    public: [
        "read:public"
    ]
};

// ============================================================
// Middleware: Authenticate JWT token
// ============================================================
const authenticate = (req, res, next) => {
    const authHeader = req.headers.authorization;
    if (!authHeader || !authHeader.startsWith("Bearer ")) {
        return res.status(401).json({
            success: false,
            message: "No token provided. Authentication required."
        });
    }

    const token = authHeader.split(" ")[1];
    try {
        const decoded = jwt.verify(token, process.env.JWT_SECRET);
        req.user = decoded;
        next();
    } catch (err) {
        return res.status(401).json({
            success: false,
            message: "Invalid or expired token."
        });
    }
};

// ============================================================
// Middleware: Require specific role(s)
// ============================================================
const requireRole = (roles = []) => {
    return async (req, res, next) => {
        const authHeader = req.headers.authorization;
        if (!authHeader || !authHeader.startsWith("Bearer ")) {
            return res.status(401).json({ success: false, message: "No token provided." });
        }

        const token = authHeader.split(" ")[1];
        try {
            const decoded = jwt.verify(token, process.env.JWT_SECRET);
            req.user = decoded;

            const allowedRoles = Array.isArray(roles) ? roles : [roles];
            // Admin always has access
            if (decoded.role === "admin" || allowedRoles.includes(decoded.role)) {
                return next();
            }

            // Log unauthorized access attempt
            await AuditLog.create({
                user_id: decoded.id,
                action: "UNAUTHORIZED_ACCESS",
                table_name: "system",
                record_id: decoded.id,
                details: `Role '${decoded.role}' attempted to access restricted resource: ${req.method} ${req.originalUrl}`,
                ip_address: req.ip || "unknown"
            }).catch(() => {});

            return res.status(403).json({
                success: false,
                message: `Access denied. Required role: ${allowedRoles.join(" or ")}`
            });
        } catch (err) {
            return res.status(401).json({ success: false, message: "Invalid token." });
        }
    };
};

// ============================================================
// Middleware: Require specific permission
// ============================================================
const requirePermission = (permission) => {
    return async (req, res, next) => {
        const authHeader = req.headers.authorization;
        if (!authHeader || !authHeader.startsWith("Bearer ")) {
            return res.status(401).json({ success: false, message: "No token provided." });
        }

        const token = authHeader.split(" ")[1];
        try {
            const decoded = jwt.verify(token, process.env.JWT_SECRET);
            req.user = decoded;

            const userPermissions = PERMISSION_MAP[decoded.role] || [];
            const hasPermission =
                userPermissions.includes(permission) ||
                userPermissions.includes("read:any") && permission.startsWith("read") ||
                userPermissions.includes("write:any") && permission.startsWith("write") ||
                userPermissions.includes("delete:any") && permission.startsWith("delete");

            if (hasPermission) {
                return next();
            }

            // Log the denied access
            await AuditLog.create({
                user_id: decoded.id,
                action: "PERMISSION_DENIED",
                table_name: "system",
                record_id: decoded.id,
                details: `Permission '${permission}' denied for role '${decoded.role}' on ${req.method} ${req.originalUrl}`,
                ip_address: req.ip || "unknown"
            }).catch(() => {});

            return res.status(403).json({
                success: false,
                message: `Insufficient permissions. Required: ${permission}`,
                userRole: decoded.role,
                userPermissions
            });
        } catch (err) {
            return res.status(401).json({ success: false, message: "Invalid token." });
        }
    };
};

// ============================================================
// Helper: Get permissions for a role
// ============================================================
const getPermissions = (role) => {
    return PERMISSION_MAP[role] || [];
};

module.exports = {
    authenticate,
    requireRole,
    requirePermission,
    getPermissions,
    PERMISSION_MAP
};
