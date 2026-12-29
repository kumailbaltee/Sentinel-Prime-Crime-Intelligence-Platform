const { Criminal, AuditLog } = require("../models");
const { Op } = require("sequelize");

const getAllCriminals = async (req, res) => {
    try {
        const { search, status, risk_level, page = 1, limit = 20 } = req.query;
        const where = {};
        if (status) where.status = status;
        if (risk_level) where.risk_level = risk_level;
        if (search) {
            where[Op.or] = [
                { full_name: { [Op.iLike]: `%${search}%` } },
                { alias:     { [Op.iLike]: `%${search}%` } },
                { cnic:      { [Op.iLike]: `%${search}%` } },
                { crime_category: { [Op.iLike]: `%${search}%` } }
            ];
        }
        const offset = (page - 1) * limit;
        const { count, rows } = await Criminal.findAndCountAll({ where, limit: parseInt(limit), offset: parseInt(offset), order: [["createdAt", "DESC"]] });
        await AuditLog.create({ user_id: req.user.id, action: "VIEW_CRIMINALS", table_name: "criminals", record_id: req.user.id, details: `Viewed criminal registry. Results: ${count}`, ip_address: req.ip || "unknown" });
        res.json({ success: true, total: count, page: parseInt(page), criminals: rows });
    } catch (err) {
        res.status(500).json({ success: false, message: err.message });
    }
};

const getCriminalById = async (req, res) => {
    try {
        const criminal = await Criminal.findByPk(req.params.id);
        if (!criminal) return res.status(404).json({ success: false, message: "Criminal not found" });
        await AuditLog.create({ user_id: req.user.id, action: "VIEW_CRIMINAL", table_name: "criminals", record_id: criminal.id, details: `Viewed criminal: ${criminal.full_name}`, ip_address: req.ip || "unknown" });
        res.json({ success: true, criminal });
    } catch (err) {
        res.status(500).json({ success: false, message: err.message });
    }
};

const createCriminal = async (req, res) => {
    try {
        const criminal = await Criminal.create({ ...req.body, added_by: req.user.id });
        await AuditLog.create({ user_id: req.user.id, action: "CREATE_CRIMINAL", table_name: "criminals", record_id: criminal.id, new_values: JSON.stringify(req.body), details: `Created criminal profile: ${criminal.full_name}`, ip_address: req.ip || "unknown" });
        res.status(201).json({ success: true, message: "Criminal profile created", criminal });
    } catch (err) {
        res.status(500).json({ success: false, message: err.message });
    }
};

const updateCriminal = async (req, res) => {
    try {
        const criminal = await Criminal.findByPk(req.params.id);
        if (!criminal) return res.status(404).json({ success: false, message: "Criminal not found" });
        const old = criminal.toJSON();
        await criminal.update(req.body);
        await AuditLog.create({ user_id: req.user.id, action: "UPDATE_CRIMINAL", table_name: "criminals", record_id: criminal.id, old_values: JSON.stringify(old), new_values: JSON.stringify(req.body), details: `Updated criminal: ${criminal.full_name}`, ip_address: req.ip || "unknown" });
        res.json({ success: true, message: "Criminal profile updated", criminal });
    } catch (err) {
        res.status(500).json({ success: false, message: err.message });
    }
};

const deleteCriminal = async (req, res) => {
    try {
        const criminal = await Criminal.findByPk(req.params.id);
        if (!criminal) return res.status(404).json({ success: false, message: "Criminal not found" });
        await AuditLog.create({ user_id: req.user.id, action: "DELETE_CRIMINAL", table_name: "criminals", record_id: criminal.id, old_values: JSON.stringify(criminal.toJSON()), details: `Deleted criminal: ${criminal.full_name}`, ip_address: req.ip || "unknown" });
        await criminal.destroy();
        res.json({ success: true, message: "Criminal profile deleted" });
    } catch (err) {
        res.status(500).json({ success: false, message: err.message });
    }
};

const getStats = async (req, res) => {
    try {
        const total   = await Criminal.count();
        const wanted  = await Criminal.count({ where: { status: "wanted" } });
        const high    = await Criminal.count({ where: { risk_level: { [Op.in]: ["high","critical"] } } });
        const recent  = await Criminal.count({ where: { createdAt: { [Op.gte]: new Date(Date.now() - 30*24*60*60*1000) } } });
        res.json({ success: true, stats: { total, wanted, high_risk: high, added_this_month: recent } });
    } catch (err) {
        res.status(500).json({ success: false, message: err.message });
    }
};

module.exports = { getAllCriminals, getCriminalById, createCriminal, updateCriminal, deleteCriminal, getStats };
