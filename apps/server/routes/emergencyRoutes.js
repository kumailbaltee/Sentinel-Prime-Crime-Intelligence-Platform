/**
 * Module 11 — Emergency Response & Alert System.
 *
 * `emergency.sos` lets an officer raise and stand down their own alert;
 * `emergency.read` opens the history and the counters; `emergency.manage` is
 * the control room: acknowledge, dispatch, resolve and read the notification
 * ledger. An Analyst may watch the desk but never touch an alert.
 */
const express = require('express');
const router = express.Router();
const authMiddleware = require('../middleware/authMiddleware');
const { requirePermission } = require('../middleware/roleMiddleware');
const emergency = require('../controllers/emergencyController');

// Literal paths stay above the `/:id` routes below, otherwise Express
// matches `/stats` as an alert id.
router.get('/options', authMiddleware, requirePermission('emergency.read'), emergency.getOptions);
router.get('/stats',  authMiddleware, requirePermission('emergency.read'), emergency.getStats);

// ── History ─────────────────────────────────────────────────────────────────
router.get('/', authMiddleware, requirePermission('emergency.read'), emergency.getAlerts);

// ── Field: raise an SOS and broadcast live GPS ─────────────────────────────
router.post('/',      authMiddleware, requirePermission('emergency.sos'), emergency.raiseAlert);
router.post('/:id/location', authMiddleware, requirePermission('emergency.sos'), emergency.recordLocation);

// ── Control room: status lifecycle ──────────────────────────────────────────
router.put('/:id/acknowledge', authMiddleware, requirePermission('emergency.manage'), emergency.acknowledgeAlert);
router.put('/:id/respond',     authMiddleware, requirePermission('emergency.manage'), emergency.respondToAlert);
// The reporting officer may stand their own alert down, so this is gated by
// `emergency.sos` and re-checked inside the handler.
router.put('/:id/resolve',     authMiddleware, requirePermission('emergency.sos'),    emergency.resolveAlert);

// ── A single alert ──────────────────────────────────────────────────────────
router.get('/:id', authMiddleware, requirePermission('emergency.read'), emergency.getAlert);

module.exports = router;
