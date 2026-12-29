const express = require('express');
const router = express.Router();
const { verifyToken, requireRole } = require('../middleware/authMiddleware');
const { predictCrime, getPredictions, getHeatmapData, getModelPerformance, trainModel, getPatrolRecommendations, getTrends, resolveAlert } = require('../controllers/crimeForecastController');

router.post('/predict', verifyToken, requireRole('admin','commander','analyst','officer'), predictCrime);
router.get('/predictions', verifyToken, getPredictions);
router.get('/heatmap', verifyToken, getHeatmapData);
router.get('/model-performance', verifyToken, getModelPerformance);
router.post('/train', verifyToken, requireRole('admin','analyst'), trainModel);
router.get('/patrol-recommendations', verifyToken, getPatrolRecommendations);
router.get('/trends', verifyToken, getTrends);
router.put('/alerts/:alertID/resolve', verifyToken, requireRole('admin','commander','officer'), resolveAlert);

module.exports = router;
