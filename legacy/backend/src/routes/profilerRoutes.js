const express = require('express');
const router = express.Router();
const { verifyToken, requireRole } = require('../middleware/authMiddleware');
const { getOffenders, createOffender, getOffenderDetail, getWatchlist, scoreRisk, getNetworkGraph, getAnalytics, softDeleteOffender } = require('../controllers/profilerController');

router.get('/offenders', verifyToken, getOffenders);
router.post('/offenders', verifyToken, requireRole('admin','analyst','officer'), createOffender);
router.get('/offenders/:offenderID', verifyToken, getOffenderDetail);
router.put('/offenders/:offenderID/delete', verifyToken, requireRole('admin'), softDeleteOffender);
router.get('/watchlist', verifyToken, getWatchlist);
router.post('/offenders/:offenderID/score-risk', verifyToken, requireRole('admin','analyst'), scoreRisk);
router.get('/offenders/:offenderID/network', verifyToken, getNetworkGraph);
router.get('/analytics', verifyToken, getAnalytics);

module.exports = router;
