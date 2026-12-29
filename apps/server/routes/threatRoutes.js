/**
 * Module 3 — Threat Intelligence Analyzer.
 *
 * Threat intelligence analysis is the Analyst's responsibility. The module is
 * not exposed to the other roles.
 */
const express = require('express');
const router = express.Router();
const authMiddleware = require('../middleware/authMiddleware');
const { requirePermission } = require('../middleware/roleMiddleware');
const c = require('../controllers/threatController');

router.get('/reports',                authMiddleware, requirePermission('threat.read'),    c.getReports);
router.get('/reports/:id',            authMiddleware, requirePermission('threat.read'),    c.getReportById);
router.get('/trends',                 authMiddleware, requirePermission('threat.read'),    c.getThreatTrends);
router.get('/recurring-patterns',     authMiddleware, requirePermission('threat.read'),    c.getRecurringPatterns);

router.post('/reports',               authMiddleware, requirePermission('threat.write'),   c.submitReport);
router.put('/reports/:id',            authMiddleware, requirePermission('threat.write'),   c.updateReport);
router.delete('/reports/:id',         authMiddleware, requirePermission('threat.write'),   c.deleteReport);
router.post('/reports/:id/reanalyze', authMiddleware, requirePermission('threat.analyze'), c.reAnalyzeReport);

module.exports = router;
