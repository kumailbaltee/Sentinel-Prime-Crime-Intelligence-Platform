// src/controllers/userController.js
// User management controller with comprehensive audit logging

const { User, AuditLog, LoginHistory } = require("../models");
const { Op } = require("sequelize");
const bcrypt = require("bcryptjs");
const { PERMISSION_MAP } = require("../middleware/rbac");

// ============================================================
// GET all users (Admin only)
// ============================================================
const getAllUsers = async (req, res) => {
    try {
        const users = await User.findAll({
            attributes: { exclude: ["password_hash"] },
            order: [["createdAt", "DESC"]]
        });

        await AuditLog.create({
            user_id: req.user.id,
            action: "VIEW_ALL_USERS",
            table_name: "users",
            record_id: req.user.id,
            details: `Admin viewed all users. Total: ${users.length}`,
            ip_address: req.ip || "unknown"
        });

        res.json({ success: true, count: users.length, users });
    } catch (error) {
        res.status(500).json({ success: false, message: "Server error", error: error.message });
    }
};

// ============================================================
// GET single user by ID
// ============================================================
const getUserById = async (req, res) => {
    try {
        const user = await User.findByPk(req.params.id, {
            attributes: { exclude: ["password_hash"] }
        });

        if (!user) return res.status(404).json({ success: false, message: "User not found" });

        await AuditLog.create({
            user_id: req.user.id,
            action: "VIEW_USER",
            table_name: "users",
            record_id: user.id,
            details: `Viewed user profile: ${user.username} (${user.email})`,
            ip_address: req.ip || "unknown"
        });

        res.json({ success: true, user });
    } catch (error) {
        res.status(500).json({ success: false, message: "Server error" });
    }
};

// ============================================================
// UPDATE user role (Admin only) — audit logged
// ============================================================
const updateUserRole = async (req, res) => {
    const { userId, newRole } = req.body;
    const validRoles = ["admin", "commander", "analyst", "officer", "public"];

    if (!validRoles.includes(newRole)) {
        return res.status(400).json({ success: false, message: `Invalid role. Valid roles: ${validRoles.join(", ")}` });
    }

    try {
        const user = await User.findByPk(userId);
        if (!user) return res.status(404).json({ success: false, message: "User not found" });

        const oldRole = user.role;
        await user.update({ role: newRole });

        await AuditLog.create({
            user_id: req.user.id,
            action: "UPDATE_USER_ROLE",
            table_name: "users",
            record_id: userId,
            old_values: JSON.stringify({ role: oldRole }),
            new_values: JSON.stringify({ role: newRole }),
            details: `Role changed for ${user.username}: ${oldRole} → ${newRole}`,
            ip_address: req.ip || "unknown"
        });

        res.json({
            success: true,
            message: `Role updated: ${oldRole} → ${newRole}`,
            permissions: PERMISSION_MAP[newRole]
        });
    } catch (error) {
        res.status(500).json({ success: false, message: "Server error" });
    }
};

// ============================================================
// ACTIVATE / DEACTIVATE user (Admin only) — audit logged
// ============================================================
const toggleUserStatus = async (req, res) => {
    const { userId } = req.params;
    try {
        const user = await User.findByPk(userId);
        if (!user) return res.status(404).json({ success: false, message: "User not found" });

        const newStatus = !user.is_active;
        await user.update({ is_active: newStatus });

        await AuditLog.create({
            user_id: req.user.id,
            action: newStatus ? "ACTIVATE_USER" : "DEACTIVATE_USER",
            table_name: "users",
            record_id: userId,
            details: `User ${user.username} ${newStatus ? "activated" : "deactivated"} by admin`,
            ip_address: req.ip || "unknown"
        });

        res.json({
            success: true,
            message: `User ${user.username} ${newStatus ? "activated" : "deactivated"} successfully`
        });
    } catch (error) {
        res.status(500).json({ success: false, message: "Server error" });
    }
};

// ============================================================
// UPDATE user profile — audit logged
// ============================================================
const updateProfile = async (req, res) => {
    const { username, department, rank, badge_number } = req.body;
    try {
        const user = await User.findByPk(req.user.id);
        if (!user) return res.status(404).json({ success: false, message: "User not found" });

        const oldValues = {
            username: user.username,
            department: user.department,
            rank: user.rank,
            badge_number: user.badge_number
        };

        await user.update({
            username: username || user.username,
            department: department || user.department,
            rank: rank || user.rank,
            badge_number: badge_number || user.badge_number
        });

        await AuditLog.create({
            user_id: req.user.id,
            action: "UPDATE_PROFILE",
            table_name: "users",
            record_id: req.user.id,
            old_values: JSON.stringify(oldValues),
            new_values: JSON.stringify({ username, department, rank, badge_number }),
            details: `User ${user.username} updated their profile`,
            ip_address: req.ip || "unknown"
        });

        res.json({ success: true, message: "Profile updated successfully" });
    } catch (error) {
        res.status(500).json({ success: false, message: "Server error" });
    }
};

// ============================================================
// GET permission map for current user
// ============================================================
const getMyPermissions = async (req, res) => {
    try {
        const permissions = PERMISSION_MAP[req.user.role] || [];
        res.json({
            success: true,
            role: req.user.role,
            permissions
        });
    } catch (error) {
        res.status(500).json({ success: false, message: "Server error" });
    }
};

// ============================================================
// DELETE user (Admin only) — audit logged
// ============================================================
const deleteUser = async (req, res) => {
    const { userId } = req.params;
    try {
        const user = await User.findByPk(userId, { attributes: { exclude: ["password_hash"] } });
        if (!user) return res.status(404).json({ success: false, message: "User not found" });

        // Prevent self-deletion
        if (user.id === req.user.id) {
            return res.status(400).json({ success: false, message: "Cannot delete your own account." });
        }

        await AuditLog.create({
            user_id: req.user.id,
            action: "DELETE_USER",
            table_name: "users",
            record_id: userId,
            old_values: JSON.stringify({ username: user.username, email: user.email, role: user.role }),
            details: `User ${user.username} (${user.email}) deleted by admin`,
            ip_address: req.ip || "unknown"
        });

        await user.destroy();

        res.json({ success: true, message: `User ${user.username} deleted successfully` });
    } catch (error) {
        res.status(500).json({ success: false, message: "Server error" });
    }
};

module.exports = {
    getAllUsers,
    getUserById,
    updateUserRole,
    toggleUserStatus,
    updateProfile,
    getMyPermissions,
    deleteUser
};
