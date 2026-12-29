/**
 * Module 6 — Case & Investigation Management.
 *
 * Officers open and progress the cases assigned to them. The Commander
 * directs the investigations: they assign officers, sign milestones off and
 * close cases. The Analyst may read a case for context but never runs it.
 */
const express = require('express');
const router = express.Router();
const authMiddleware = require('../middleware/authMiddleware');
const { requirePermission } = require('../middleware/roleMiddleware');
const c = require('../controllers/caseController');

// ── Read: Officer, Analyst, Commander ─────────────────────────────────────
router.get('/stats',              authMiddleware, requirePermission('cases.read'), c.getCaseStats);
router.get('/',                   authMiddleware, requirePermission('cases.read'), c.getCases);
// The literal path must stay above `/:id`, otherwise Express matches it as an id.
router.get('/mine',               authMiddleware, requirePermission('cases.read'), c.getMyFIRs);
router.get('/:id',                authMiddleware, requirePermission('cases.read'), c.getCaseById);
router.get('/:id/timeline',       authMiddleware, requirePermission('cases.read'), c.getCaseTimeline);
router.get('/:id/report',         authMiddleware, requirePermission('cases.read'), c.generateReport);
router.get('/:id/criminals',      authMiddleware, requirePermission('cases.read'), c.getLinkedCriminals);

// ── Open and progress: Officer, Commander ─────────────────────────────────
router.post('/',                       authMiddleware, requirePermission('cases.create'), c.createCase);
// Editing / withdrawing a FIR is checked record by record in the controller:
// an Officer touches only their own report, and never a finalised one.
router.put('/:id',                     authMiddleware, requirePermission('cases.update'), c.updateCase);
router.delete('/:id',                  authMiddleware, requirePermission('cases.update'), c.deleteCase);
router.put('/:id/status',              authMiddleware, requirePermission('cases.update'), c.updateCaseStatus);
router.post('/:id/milestones',         authMiddleware, requirePermission('cases.update'), c.addMilestone);
router.put('/:id/milestones/:milestoneId', authMiddleware, requirePermission('cases.update'), c.updateMilestone);
router.post('/:id/evidence',           authMiddleware, requirePermission('cases.update'), c.linkEvidence);
router.post('/:id/criminals',          authMiddleware, requirePermission('cases.update'), c.linkCriminal);

// ── Command decisions: Commander only ────────────────────────────────────
router.post('/:id/officers',              authMiddleware, requirePermission('cases.assign'), c.assignOfficer);
router.delete('/:id/officers/:officerId', authMiddleware, requirePermission('cases.assign'), c.removeOfficer);

module.exports = router;
