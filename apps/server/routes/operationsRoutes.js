/**
 * Module 8 — Field Operations Command Center.
 *
 * The Commander plans and deploys. Officers report from the field: their
 * position, their mission report and the encrypted radio traffic. Nobody
 * outside those two roles touches this module.
 */
const express = require('express');
const router = express.Router();
const authMiddleware = require('../middleware/authMiddleware');
const { requirePermission } = require('../middleware/roleMiddleware');
const ops = require('../controllers/operationsController');

// ── Read: Officer (their own deployments), Commander ───────────────────────
// Note: these literal paths must stay above the `/:id` route below, otherwise
// Express matches `/stats` as an id and the request reaches the wrong handler.
router.get('/my-deployments', authMiddleware, requirePermission('operations.read'),    ops.getMyDeployments);
router.get('/options',         authMiddleware, requirePermission('operations.read'),    ops.getOperationsOptions);
router.get('/locations',       authMiddleware, requirePermission('operations.read'),    ops.getLiveLocations);
router.get('/messages',        authMiddleware, requirePermission('operations.read'),    ops.getMessages);
router.get('/reports',         authMiddleware, requirePermission('operations.report'),  ops.getMissionReports);
router.get('/',                authMiddleware, requirePermission('operations.read'),    ops.getMissions);

// ── Command: Commander only ───────────────────────────────────────────────
router.get('/stats',                          authMiddleware, requirePermission('operations.stats'),  ops.getOperationsStats);
router.post('/',                              authMiddleware, requirePermission('operations.plan'),   ops.createMission);
router.put('/:id',                            authMiddleware, requirePermission('operations.plan'),   ops.updateMission);
router.delete('/:id',                         authMiddleware, requirePermission('operations.plan'),   ops.deleteMission);
router.post('/:id/officers',                  authMiddleware, requirePermission('operations.deploy'), ops.deployOfficer);
router.delete('/:id/officers/:officerId',     authMiddleware, requirePermission('operations.deploy'), ops.recallOfficer);

// ── Field updates: Officer, Commander ─────────────────────────────────────
router.post('/locations',      authMiddleware, requirePermission('operations.locate'),  ops.recordLocation);
router.post('/messages',       authMiddleware, requirePermission('operations.message'), ops.sendMessage);
router.post('/:id/report',     authMiddleware, requirePermission('operations.report'), ops.submitMissionReport);

// ── Post-mission report review workflow ──────────────────────────────────
// The reporting officer corrects their own report while corrections were
// requested; a commander reviews it (approve / request corrections). An
// approved report is final and can no longer be modified.
router.put('/reports/:reportId',          authMiddleware, requirePermission('operations.report'),  ops.updateMissionReport);
router.post('/reports/:reportId/review',  authMiddleware, requirePermission('operations.review'), ops.reviewMissionReport);

// ── A single mission ──────────────────────────────────────────────────────
router.get('/:id',             authMiddleware, requirePermission('operations.read'),    ops.getMissionById);

module.exports = router;
