const { Evidence, Case, AuditLog } = require("../models");
const crypto = require("crypto");
const fs = require("fs");
const path = require("path");

const getEvidenceByCase = async (req, res) => {
    try {
        const evidence = await Evidence.findAll({ where: { case_id: req.params.caseId }, order: [["createdAt","DESC"]] });
        res.json({ success: true, evidence });
    } catch (err) {
        res.status(500).json({ success: false, message: err.message });
    }
};

const uploadEvidence = async (req, res) => {
    try {
        if (!req.file) return res.status(400).json({ success: false, message: "No file uploaded" });
        const c = await Case.findByPk(req.params.caseId);
        if (!c) return res.status(404).json({ success: false, message: "Case not found" });

        // Compute SHA-256
        const fileBuffer = fs.readFileSync(req.file.path);
        const sha256 = crypto.createHash("sha256").update(fileBuffer).digest("hex");

        const chain = [{ action: "UPLOADED", by: req.user.id, timestamp: new Date(), ip: req.ip || "unknown" }];
        const ev = await Evidence.create({
            case_id: req.params.caseId,
            file_name: req.file.filename,
            original_name: req.file.originalname,
            file_type: req.file.mimetype,
            file_size: req.file.size,
            file_path: req.file.path,
            sha256_hash: sha256,
            description: req.body.description || "",
            uploaded_by: req.user.id,
            chain_of_custody: chain
        });

        await AuditLog.create({ user_id: req.user.id, action: "UPLOAD_EVIDENCE", table_name: "evidence", record_id: ev.id, details: `Evidence uploaded for case ${c.case_number}: ${req.file.originalname} (SHA256: ${sha256.slice(0,16)}...)`, ip_address: req.ip || "unknown" });
        res.status(201).json({ success: true, message: "Evidence uploaded", evidence: ev });
    } catch (err) {
        res.status(500).json({ success: false, message: err.message });
    }
};

const downloadEvidence = async (req, res) => {
    try {
        const ev = await Evidence.findByPk(req.params.id);
        if (!ev) return res.status(404).json({ success: false, message: "Evidence not found" });

        // Update chain of custody
        const chain = [...(ev.chain_of_custody || []), { action: "ACCESSED", by: req.user.id, timestamp: new Date(), ip: req.ip || "unknown" }];
        await ev.update({ chain_of_custody: chain });

        await AuditLog.create({ user_id: req.user.id, action: "ACCESS_EVIDENCE", table_name: "evidence", record_id: ev.id, details: `Evidence accessed: ${ev.original_name}`, ip_address: req.ip || "unknown" });

        if (!fs.existsSync(ev.file_path)) return res.status(404).json({ success: false, message: "File not found on server" });
        res.download(ev.file_path, ev.original_name);
    } catch (err) {
        res.status(500).json({ success: false, message: err.message });
    }
};

const verifyIntegrity = async (req, res) => {
    try {
        const ev = await Evidence.findByPk(req.params.id);
        if (!ev) return res.status(404).json({ success: false, message: "Evidence not found" });
        if (!fs.existsSync(ev.file_path)) return res.status(404).json({ success: false, message: "File not found" });

        const fileBuffer = fs.readFileSync(ev.file_path);
        const currentHash = crypto.createHash("sha256").update(fileBuffer).digest("hex");
        const intact = currentHash === ev.sha256_hash;

        await AuditLog.create({ user_id: req.user.id, action: "VERIFY_EVIDENCE", table_name: "evidence", record_id: ev.id, details: `Integrity check: ${intact ? "PASSED" : "FAILED — TAMPER DETECTED"} for ${ev.original_name}`, ip_address: req.ip || "unknown" });
        res.json({ success: true, intact, stored_hash: ev.sha256_hash, current_hash: currentHash });
    } catch (err) {
        res.status(500).json({ success: false, message: err.message });
    }
};

const deleteEvidence = async (req, res) => {
    try {
        const ev = await Evidence.findByPk(req.params.id);
        if (!ev) return res.status(404).json({ success: false, message: "Evidence not found" });
        if (ev.is_sealed) return res.status(403).json({ success: false, message: "Evidence is sealed and cannot be deleted" });

        await AuditLog.create({ user_id: req.user.id, action: "DELETE_EVIDENCE", table_name: "evidence", record_id: ev.id, details: `Deleted evidence: ${ev.original_name}`, ip_address: req.ip || "unknown" });
        if (fs.existsSync(ev.file_path)) fs.unlinkSync(ev.file_path);
        await ev.destroy();
        res.json({ success: true, message: "Evidence deleted" });
    } catch (err) {
        res.status(500).json({ success: false, message: err.message });
    }
};

module.exports = { getEvidenceByCase, uploadEvidence, downloadEvidence, verifyIntegrity, deleteEvidence };
