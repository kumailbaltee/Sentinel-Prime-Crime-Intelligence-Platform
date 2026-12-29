/**
 * Module 1 — user account administration.
 *
 * This is the Admin's remit and nothing else: view and manage the registered
 * accounts, their status, their role and their registration details.
 */
const express = require('express');
const router = express.Router();
const authMiddleware = require('../middleware/authMiddleware');
const { requirePermission } = require('../middleware/roleMiddleware');
const adminController = require('../controllers/adminController');

router.get('/health',              authMiddleware, requirePermission('system.health'), adminController.getSystemHealth);
router.get('/requests',            authMiddleware, requirePermission('users.approve'), adminController.getAccessRequests);
router.post('/requests/:id/approve', authMiddleware, requirePermission('users.approve'), adminController.approveAccessRequest);
router.post('/requests/:id/reject',  authMiddleware, requirePermission('users.approve'), adminController.rejectAccessRequest);
router.get('/users',               authMiddleware, requirePermission('users.read'),   adminController.getUsers);
router.get('/users/:id',           authMiddleware, requirePermission('users.read'),   adminController.getUser);
router.post('/users',              authMiddleware, requirePermission('users.create'), adminController.createUser);
router.put('/users/:id/status',    authMiddleware, requirePermission('users.status'), adminController.updateUserStatus);
router.put('/users/:id/role',      authMiddleware, requirePermission('users.role'),   adminController.updateUserRole);

module.exports = router;
