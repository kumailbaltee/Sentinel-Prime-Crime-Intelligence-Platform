/**
 * Module 4 — Criminal Behaviour Profiler.
 *
 * Profiling and risk scoring are analytical work, so they belong to the
 * Analyst. The Commander holds the watchlist only — the high-risk subjects
 * that matter for resource monitoring and deployment decisions.
 */
const express = require('express');
const router = express.Router();
const authMiddleware = require('../middleware/authMiddleware');
const { requirePermission } = require('../middleware/roleMiddleware');
const c = require('../controllers/profilerController');

// ── Analyst: profile and score ────────────────────────────────────────────
router.get('/offenders',                  authMiddleware, requirePermission('profiler.read'),    c.getOffenders);
router.get('/offenders/:id',              authMiddleware, requirePermission('profiler.read'),    c.getOffenderById);
router.get('/offenders/:id/network',      authMiddleware, requirePermission('profiler.read'),    c.getNetwork);
router.get('/offenders/:id/timeline',     authMiddleware, requirePermission('profiler.read'),    c.getTimeline);
router.post('/offenders',                 authMiddleware, requirePermission('profiler.write'),   c.createOffender);
router.put('/offenders/:id',              authMiddleware, requirePermission('profiler.write'),   c.updateOffender);
router.post('/offenders/:id/offenses',    authMiddleware, requirePermission('profiler.write'),   c.addOffense);
router.post('/offenders/:id/score-risk',  authMiddleware, requirePermission('profiler.write'),   c.scoreRisk);
router.post('/offenders/:id/associations', authMiddleware, requirePermission('profiler.write'),  c.addAssociation);

// ── Analyst + Commander: the high-risk watchlist ──────────────────────────
router.get('/watchlist',  authMiddleware, requirePermission('profiler.watchlist'), c.getWatchlist);
router.put('/watchlist/:id', authMiddleware, requirePermission('profiler.watchlist'), c.updateWatchlistStatus);

module.exports = router;
