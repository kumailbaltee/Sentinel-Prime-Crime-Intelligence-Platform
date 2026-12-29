/**
 * Module 9 — Personnel: officer profiles and service records.
 *
 * Profiles reuse the registered accounts — there is no second identity
 * system. `/me` is deliberately permission-free: any signed-in user may
 * read their own profile. Managing other profiles is a command decision
 * (`personnel.read` / `personnel.update`), and the metrics dashboard is
 * gated separately so raw numbers never leak to unauthorised roles.
 */
const express = require('express');
const router = express.Router();
const authMiddleware = require('../middleware/authMiddleware');
const { requirePermission } = require('../middleware/roleMiddleware');
const personnel = require('../controllers/personnelController');

// The signed-in user's own profile — any authenticated account.
router.get('/me', authMiddleware, personnel.getMyProfile);

// Evaluation dashboard (Commander).
router.get('/metrics', authMiddleware, requirePermission('metrics.read'), personnel.getMetrics);

// Reference data for the profile screens.
router.get('/options', authMiddleware, requirePermission('personnel.read'), personnel.getPersonnelOptions);

// Officer profiles. Literal paths stay above `/:id`.
router.get('/officers',     authMiddleware, requirePermission('personnel.read'),   personnel.listOfficers);
router.get('/officers/:id', authMiddleware, requirePermission('personnel.read'),   personnel.getOfficerProfile);
router.put('/officers/:id', authMiddleware, requirePermission('personnel.update'), personnel.updateOfficerProfile);
router.post('/officers/:id/service-records', authMiddleware, requirePermission('personnel.update'), personnel.addServiceRecord);

module.exports = router;
