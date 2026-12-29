const express = require("express");
const axios   = require("axios");
const router  = express.Router();
const { requireRole } = require("../middleware/rbac");

const ML_URL = process.env.ML_SERVICE_URL || "http://localhost:8000";

// Proxy helper
const proxy = async (req, res, path, method = "GET") => {
    try {
        const config = { method, url: `${ML_URL}${path}`, headers: { "Content-Type": "application/json" } };
        if (method === "POST") config.data = req.body;
        if (req.query && Object.keys(req.query).length) config.params = req.query;
        const response = await axios(config);
        res.json(response.data);
    } catch (err) {
        const status = err.response?.status || 503;
        const msg    = err.response?.data || { error: "ML service unavailable" };
        res.status(status).json(msg);
    }
};

// ── Crime Forecast ────────────────────────────────────────────
router.post("/forecast/predict",  requireRole(["admin","commander","analyst","officer"]), (req, res) => proxy(req, res, "/predict", "POST"));
router.get("/forecast/hotspots",  requireRole(["admin","commander","analyst","officer"]), (req, res) => proxy(req, res, "/hotspots"));
router.get("/forecast/metrics",   requireRole(["admin","commander","analyst"]),           (req, res) => proxy(req, res, "/metrics"));

// ── Threat Analyzer ───────────────────────────────────────────
router.post("/threat/analyze",    requireRole(["admin","commander","analyst"]),           (req, res) => proxy(req, res, "/threat/analyze", "POST"));
router.get("/threat/metrics",     requireRole(["admin","commander","analyst"]),           (req, res) => proxy(req, res, "/threat/metrics"));

// ── Behavior Profiler ─────────────────────────────────────────
router.post("/profiler/score",    requireRole(["admin","commander","analyst"]),           (req, res) => proxy(req, res, "/profiler/score-risk", "POST"));
router.post("/profiler/network",  requireRole(["admin","commander","analyst"]),           (req, res) => proxy(req, res, "/profiler/network", "POST"));
router.get("/profiler/metrics",   requireRole(["admin","commander","analyst"]),           (req, res) => proxy(req, res, "/profiler/metrics"));

// ── Health ────────────────────────────────────────────────────
router.get("/health", (req, res) => proxy(req, res, "/health"));

module.exports = router;
