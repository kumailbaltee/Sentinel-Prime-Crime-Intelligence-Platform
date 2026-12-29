/**
 * Module 1 — audit routes.
 *
 * The organisation-wide audit trail and the login anomaly report are
 * administration concerns: they exist to maintain the records of registered
 * users. They are therefore held by the Admin role only.
 *
 * Every user can read their own activity trail.
 */
const express = require('express');
const router = express.Router();
const authMiddleware = require('../middleware/authMiddleware');
const { requirePermission } = require('../middleware/roleMiddleware');
const audit = require('../controllers/auditController');

// ── Admin: the record of what happened, and who is behaving oddly ─────────
router.get('/logs',           authMiddleware, requirePermission('audit.read'),     audit.getAuditLogs);
router.get('/stats',          authMiddleware, requirePermission('audit.read'),     audit.getAuditStats);
router.get('/options',        authMiddleware, requirePermission('audit.read'),     audit.getAuditOptions);
router.get('/login-activity', authMiddleware, requirePermission('audit.read'),     audit.getLoginActivity);
router.get('/anomalies',      authMiddleware, requirePermission('audit.anomalies'), audit.detectAnomalies);

// ── Any user: their own trail ─────────────────────────────────────────────
router.get('/my-activity',    authMiddleware, audit.getMyActivity);

module.exports = router;
