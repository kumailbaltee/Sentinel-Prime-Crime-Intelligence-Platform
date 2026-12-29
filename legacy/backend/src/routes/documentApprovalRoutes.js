const express = require('express');
const router = express.Router();
const { submitDocument, reviewDocument, getPendingDocuments } = require('../controllers/documentApprovalController');
const { verifyToken, requireRole } = require('../middleware/authMiddleware');

router.post('/submit', verifyToken, submitDocument);
router.get('/pending', verifyToken, requireRole('Admin', 'Command Staff'), getPendingDocuments);
router.put('/:approvalID/review', verifyToken, requireRole('Admin', 'Command Staff'), reviewDocument);

module.exports = router;
