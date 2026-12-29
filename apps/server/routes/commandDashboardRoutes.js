/**
 * Module 12 — Command Intelligence Dashboard.
 *
 * Every route is gated by `dashboard.read` (Commander, Analyst). Inside the
 * handler each section re-checks its own permission, so a role never receives
 * data from a workspace it does not hold — an Analyst gets the analytical
 * sections and no deployment data; a Commander gets the operational sections
 * and no threat-intelligence section.
 */
const express = require('express');
const router = express.Router();
const authMiddleware = require('../middleware/authMiddleware');
const { requirePermission } = require('../middleware/roleMiddleware');
const dashboard = require('../controllers/commandDashboardController');

router.use(authMiddleware, requirePermission('dashboard.read'));

// Literal paths stay above `/:id`-style routes (there are none here, but the
// ordering convention is kept so the file reads like its siblings).
router.get('/options',    dashboard.getOptions);
router.get('/overview',   dashboard.getOverview);
router.get('/report',     dashboard.getReport);

router.get('/trends',     dashboard.getTrends);
router.get('/hotspots',   dashboard.getHotspots);
router.get('/cases',      dashboard.getCaseStats);
router.get('/deployment', dashboard.getDeployment);
router.get('/operations', dashboard.getOperations);
router.get('/performance', dashboard.getPerformance);
router.get('/coverage',   dashboard.getCoverage);

module.exports = router;
