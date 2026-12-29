const express = require("express");
const router = express.Router();
const { getAuditLogs, getLoginAnomalies, getAllUsers, createUser, updateUser, updateUserStatus } = require("../controllers/adminController");
const { authenticate, requireRole, getPermissions, PERMISSION_MAP } = require("../middleware/rbac");

// All admin routes require authentication
router.use(authenticate);

// Audit & Monitoring (Admin only)
router.get("/audit-logs", requireRole(["admin"]), getAuditLogs);
router.get("/login-anomalies", requireRole(["admin", "commander"]), getLoginAnomalies);

// User Management (Admin only)
router.get("/users", requireRole(["admin"]), getAllUsers);
router.post("/users", requireRole(["admin"]), createUser);
router.put("/users/:id", requireRole(["admin"]), updateUser);
router.put("/users/:id/status", requireRole(["admin"]), updateUserStatus);

// Permission Info (Admin + Commander)
router.get("/permissions", requireRole(["admin", "commander"]), (req, res) => {
    res.json({
        success: true,
        permissionMatrix: PERMISSION_MAP,
        roleCount: Object.keys(PERMISSION_MAP).length
    });
});

// Dashboard stats endpoint (Admin + Commander)
router.get("/stats", requireRole(["admin", "commander"]), async (req, res) => {
    const { User, AuditLog, LoginHistory } = require("../models");
    try {
        const [userCount, auditCount, anomalyCount] = await Promise.all([
            User.count(),
            AuditLog.count(),
            LoginHistory.count({ where: { is_anomaly: true } })
        ]);
        res.json({
            success: true,
            stats: {
                totalUsers: userCount,
                totalAuditLogs: auditCount,
                totalAnomalies: anomalyCount
            }
        });
    } catch (error) {
        res.status(500).json({ success: false, message: "Error fetching stats" });
    }
});

module.exports = router;
