/**
 * Module 2 — Crime Forecast Engine.
 *
 * Forecasting and the risk picture are the Analyst's work. The Commander
 * reads the same picture for operational oversight and is the only role that
 * may acknowledge a risk alert.
 */
const express = require('express');
const router = express.Router();
const authMiddleware = require('../middleware/authMiddleware');
const { requirePermission } = require('../middleware/roleMiddleware');
const forecastController = require('../controllers/forecastController');

// ── Analyst: run a prediction ─────────────────────────────────────────────
router.post('/predict', authMiddleware, requirePermission('forecast.predict'), forecastController.getPrediction);

// ── Analyst + Commander: read the risk picture ─────────────────────────────
router.get('/hotspots',             authMiddleware, requirePermission('forecast.read'), forecastController.getHotspots);
router.get('/history',              authMiddleware, requirePermission('forecast.read'), forecastController.getPredictionHistory);
router.get('/alerts',               authMiddleware, requirePermission('forecast.read'), forecastController.getRiskAlerts);
router.get('/metrics',              authMiddleware, requirePermission('forecast.read'), forecastController.getModelMetrics);
router.get('/patrol-recommendations', authMiddleware, requirePermission('forecast.read'), forecastController.getPatrolRecommendations);

// ── Commander: acknowledge an alert ────────────────────────────────────────
router.put('/alerts/:id/resolve', authMiddleware, requirePermission('forecast.resolve'), forecastController.resolveAlert);

module.exports = router;
