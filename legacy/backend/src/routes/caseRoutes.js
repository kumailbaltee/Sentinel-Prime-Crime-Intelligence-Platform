const express = require('express');
const router = express.Router();
const { verifyToken, requireRole } = require('../middleware/authMiddleware');
const { getCases, createCase, getCaseDetail, updateCaseStatus, deleteCase, uploadEvidence, downloadEvidence, verifyEvidenceIntegrity, getEvidenceCustodyLog, addTask, updateTask, addMilestone, addWitness, transferCase, generateCaseReport } = require('../controllers/caseController');

router.get('/', verifyToken, getCases);
router.post('/', verifyToken, requireRole('admin','analyst','officer'), createCase);
router.get('/:caseID', verifyToken, getCaseDetail);
router.get('/:caseID/report', verifyToken, generateCaseReport);
router.put('/:caseID/status', verifyToken, requireRole('admin','commander','officer'), updateCaseStatus);
router.put('/:caseID/transfer', verifyToken, requireRole('admin','commander'), transferCase);
router.delete('/:caseID', verifyToken, requireRole('admin'), deleteCase);
// Evidence Routes
router.post('/:caseID/evidence', verifyToken, uploadEvidence);
router.get('/evidence/:id/download', verifyToken, downloadEvidence);
router.get('/evidence/:id/verify', verifyToken, verifyEvidenceIntegrity);
router.get('/evidence/:id/custody', verifyToken, getEvidenceCustodyLog);
router.post('/:caseID/tasks', verifyToken, addTask);
router.put('/tasks/:taskID', verifyToken, updateTask);
router.post('/:caseID/milestones', verifyToken, addMilestone);
router.post('/:caseID/witnesses', verifyToken, addWitness);

module.exports = router;
