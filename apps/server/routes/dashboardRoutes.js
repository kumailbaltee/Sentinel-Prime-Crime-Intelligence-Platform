/**
 * The aggregated command overview.
 *
 * It summarises cases, threats, evidence and field activity, so it belongs to
 * the operational roles. The Admin role does not read operational data and
 * therefore does not see this.
 */
const express = require('express');
const router = express.Router();
const authMiddleware = require('../middleware/authMiddleware');
const { requirePermission } = require('../middleware/roleMiddleware');
const dashboard = require('../controllers/dashboardController');

router.get('/stats', authMiddleware, requirePermission('cases.read'), dashboard.getStats);

module.exports = router;
