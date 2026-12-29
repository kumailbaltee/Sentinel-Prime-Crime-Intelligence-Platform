const express = require('express');
const router = express.Router();
const { verifyToken } = require('../middleware/authMiddleware');
const { submitThreatReport, getThreatReports, getThreatTrends, getCorrelation, deleteThreatReport } = require('../controllers/threatController');

router.post('/submit', verifyToken, submitThreatReport);
router.get('/reports', verifyToken, getThreatReports);
router.get('/trends', verifyToken, getThreatTrends);
router.get('/correlation', verifyToken, getCorrelation);
router.delete('/:id', verifyToken, deleteThreatReport);

module.exports = router;
