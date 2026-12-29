/**
 * Module 9 — Equipment and vehicle inventory.
 *
 * Reading the inventory needs `resources.read`; changing it is split into
 * `resources.manage` (catalogue edits) and `resources.allocate` (handing
 * items out and taking them back), so a manager cannot silently issue
 * equipment.
 */
const express = require('express');
const router = express.Router();
const authMiddleware = require('../middleware/authMiddleware');
const { requirePermission } = require('../middleware/roleMiddleware');
const resources = require('../controllers/resourceController');

// Literal paths stay above `/:id`.
router.get('/options',  authMiddleware, requirePermission('resources.read'), resources.getResourceOptions);
router.get('/history',  authMiddleware, requirePermission('resources.read'), resources.getAllocationHistory);
router.get('/',         authMiddleware, requirePermission('resources.read'), resources.listResources);

router.post('/',        authMiddleware, requirePermission('resources.manage'), resources.createResource);
router.put('/:id',      authMiddleware, requirePermission('resources.manage'), resources.updateResource);

router.post('/:id/allocate', authMiddleware, requirePermission('resources.allocate'), resources.allocateResource);
router.post('/:id/return',   authMiddleware, requirePermission('resources.allocate'), resources.returnResource);
router.get('/:id/history',   authMiddleware, requirePermission('resources.read'),     resources.getAllocationHistory);

module.exports = router;
