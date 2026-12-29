/**
 * Module 9 — Duty roster and shift scheduling.
 *
 * Reading is open to the roles that hold `roster.read` — the SQL narrows an
 * Officer to their own shifts. Creating, editing and cancelling a roster is
 * a command decision (`roster.manage`).
 */
const express = require('express');
const router = express.Router();
const authMiddleware = require('../middleware/authMiddleware');
const { requirePermission } = require('../middleware/roleMiddleware');
const roster = require('../controllers/rosterController');

router.get('/options', authMiddleware, requirePermission('roster.read'), roster.getRosterOptions);
router.get('/',        authMiddleware, requirePermission('roster.read'), roster.listShifts);
router.post('/',       authMiddleware, requirePermission('roster.manage'), roster.createShift);
router.put('/:id',     authMiddleware, requirePermission('roster.manage'), roster.updateShift);

// Cancellation keeps the row so the roster history stays intact.
router.delete('/:id',  authMiddleware, requirePermission('roster.manage'), roster.cancelShift);

module.exports = router;
