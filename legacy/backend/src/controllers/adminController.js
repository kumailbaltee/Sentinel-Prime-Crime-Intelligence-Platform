const { AuditLog, LoginHistory, User } = require("../models");

const getAuditLogs = async (req, res) => {
    try {
        const logs = await AuditLog.findAll({
            include: [{ model: User, attributes: ['username', 'email', 'role'] }],
            order: [['createdAt', 'DESC']],
            limit: 100
        });
        res.json({ success: true, logs });
    } catch (error) {
        res.status(500).json({ success: false, message: "Error fetching audit logs" });
    }
};

const getLoginAnomalies = async (req, res) => {
    try {
        const anomalies = await LoginHistory.findAll({
            where: { is_anomaly: true },
            include: [{ model: User, attributes: ['username', 'email', 'role'] }],
            order: [['createdAt', 'DESC']],
            limit: 50
        });
        res.json({ success: true, anomalies });
    } catch (error) {
        res.status(500).json({ success: false, message: "Error fetching anomalies" });
    }
};

const getAllUsers = async (req, res) => {
    try {
        const users = await User.findAll({ attributes: { exclude: ['password_hash'] } });
        // Normalize 'username' → 'name' so the frontend component works consistently
        const normalized = users.map(u => ({
            id: u.id,
            name: u.username || u.name || '',
            email: u.email,
            role: u.role,
            is_active: u.is_active
        }));
        res.json({ success: true, users: normalized });
    } catch (error) {
        res.status(500).json({ success: false, message: "Error fetching users" });
    }
};

const createUser = async (req, res) => {
    const { name, email, password, role } = req.body;
    if (!name || !email || !password || !role) {
        return res.status(400).json({ success: false, message: "All fields are required" });
    }
    try {
        const existing = await User.findOne({ where: { email } });
        if (existing) {
            return res.status(400).json({ success: false, message: "Email already registered" });
        }
        // backend model uses 'username' field; password is hashed by beforeCreate hook
        const user = await User.create({ username: name, email, password_hash: password, role, is_active: true });
        await AuditLog.create({
            user_id: req.user.id,
            action: "CREATE_USER",
            table_name: "users",
            record_id: user.id,
            details: `Created user ${email} with role ${role}`
        });
        res.status(201).json({
            success: true,
            message: "User created successfully",
            user: { id: user.id, name: user.username, email: user.email, role: user.role, is_active: user.is_active }
        });
    } catch (error) {
        console.error("Error creating user:", error);
        res.status(500).json({ success: false, message: "Error creating user" });
    }
};

const updateUser = async (req, res) => {
    const { id } = req.params;
    const { role, is_active } = req.body;
    try {
        const user = await User.findByPk(id);
        if (!user) return res.status(404).json({ success: false, message: "User not found" });

        await user.update({ role, is_active });
        await AuditLog.create({
            user_id: req.user.id,
            action: "UPDATE_USER",
            table_name: "users",
            record_id: id,
            details: `Updated role to ${role}, active status to ${is_active}`
        });

        res.json({ success: true, message: "User updated successfully" });
    } catch (error) {
        res.status(500).json({ success: false, message: "Error updating user" });
    }
};

const updateUserStatus = async (req, res) => {
    const { id } = req.params;
    const { is_active } = req.body;
    if (typeof is_active !== 'boolean') {
        return res.status(400).json({ success: false, message: "is_active must be a boolean" });
    }
    if (req.user && req.user.id === parseInt(id) && !is_active) {
        return res.status(400).json({ success: false, message: "You cannot deactivate your own account." });
    }
    try {
        const user = await User.findByPk(id);
        if (!user) return res.status(404).json({ success: false, message: "User not found" });

        await user.update({ is_active });
        await AuditLog.create({
            user_id: req.user.id,
            action: "UPDATE_USER_STATUS",
            table_name: "users",
            record_id: id,
            details: `Set is_active to ${is_active}`
        });

        res.json({ success: true, message: `User ${is_active ? 'activated' : 'deactivated'} successfully` });
    } catch (error) {
        res.status(500).json({ success: false, message: "Error updating user status" });
    }
};

module.exports = { getAuditLogs, getLoginAnomalies, getAllUsers, createUser, updateUser, updateUserStatus };
