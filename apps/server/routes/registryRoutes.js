/**
 * Module 5 — Criminal Intelligence Registry.
 *
 * The registry is a shared reference: field staff read it, the Analyst
 * curates it, and the Commander reads it for oversight. Writing to it is
 * analytical work and is not open to the Officer.
 */
const express = require('express');
const router = express.Router();
const authMiddleware = require('../middleware/authMiddleware');
const { requirePermission } = require('../middleware/roleMiddleware');
const c = require('../controllers/registryController');

// ── Read: Officer, Analyst, Commander ─────────────────────────────────────
router.get('/criminals',            authMiddleware, requirePermission('registry.read'), c.getCriminals);
router.get('/criminals/search',     authMiddleware, requirePermission('registry.read'), c.searchCriminals);
router.get('/criminals/stats',      authMiddleware, requirePermission('registry.read'), c.getRegistryStats);
router.get('/criminals/:id',        authMiddleware, requirePermission('registry.read'), c.getCriminalById);

// ── Write: Analyst only ───────────────────────────────────────────────────
router.post('/criminals',              authMiddleware, requirePermission('registry.write'), c.createCriminal);
router.put('/criminals/:id',           authMiddleware, requirePermission('registry.write'), c.updateCriminal);
router.delete('/criminals/:id',        authMiddleware, requirePermission('registry.write'), c.deleteCriminal);
router.post('/criminals/:id/arrests',   authMiddleware, requirePermission('registry.write'), c.addArrestRecord);
router.post('/criminals/:id/convictions', authMiddleware, requirePermission('registry.write'), c.addConvictionRecord);

// ── The record trail for a registry entry ─────────────────────────────────
router.get('/criminals/:id/audit-log', authMiddleware, requirePermission('registry.audit'), c.getCriminalAuditLog);

module.exports = router;
