// src/routes/userRoutes.js
// User management routes with full RBAC

const express = require("express");
const router = express.Router();
const {
    getAllUsers,
    getUserById,
    updateUserRole,
    toggleUserStatus,
    updateProfile,
    getMyPermissions,
    deleteUser
} = require("../controllers/userController");
const { authenticate, requireRole } = require("../middleware/rbac");

// All routes require authentication
router.use(authenticate);

// User's own data
router.get("/permissions", getMyPermissions);
router.put("/profile", updateProfile);

// Admin + Commander routes
router.get("/", requireRole(["admin", "commander"]), getAllUsers);
router.get("/:id", requireRole(["admin", "commander"]), getUserById);

// Admin-only routes
router.put("/role", requireRole(["admin"]), updateUserRole);
router.put("/:userId/toggle-status", requireRole(["admin"]), toggleUserStatus);
router.delete("/:userId", requireRole(["admin"]), deleteUser);

module.exports = router;
