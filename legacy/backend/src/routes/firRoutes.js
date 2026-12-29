const express = require('express');
const router = express.Router();
const { createFIR, getFIRs, updateFIRStatus } = require('../controllers/firController');
const { verifyToken, requireRole } = require('../middleware/authMiddleware');

router.post('/', verifyToken, createFIR);
router.get('/', verifyToken, getFIRs);
router.put('/:firID/status', verifyToken, requireRole('Admin', 'Police Officer', 'Command Staff'), updateFIRStatus);

module.exports = router;
