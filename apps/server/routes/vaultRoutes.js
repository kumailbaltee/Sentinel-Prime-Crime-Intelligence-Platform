/**
 * Module 7 — Digital Evidence Vault.
 *
 * Officers submit and read evidence; the Analyst verifies and curates it;
 * the Commander transfers custody. Nobody but the Analyst and the Commander
 * may destroy an item.
 */
const express = require('express');
const router = express.Router();
const authMiddleware = require('../middleware/authMiddleware');
const { requirePermission } = require('../middleware/roleMiddleware');
const vault = require('../controllers/vaultController');

// ── Catalogue: Officer, Analyst, Commander ────────────────────────────────
router.get('/',             authMiddleware, requirePermission('vault.read'), vault.getEvidenceList);
router.get('/stats',        authMiddleware, requirePermission('vault.read'), vault.getVaultStats);
router.get('/options',      authMiddleware, requirePermission('vault.read'), vault.getVaultOptions);
router.get('/mine',         authMiddleware, requirePermission('vault.read'), vault.getMyEvidence);
router.get('/:id',          authMiddleware, requirePermission('vault.read'), vault.getEvidenceDetails);
router.get('/:id/download', authMiddleware, requirePermission('vault.read'), vault.downloadEvidenceFile);
router.get('/:id/report',   authMiddleware, requirePermission('vault.read'), vault.generateCustodyReport);

// ── Acquire: Officer, Analyst ─────────────────────────────────────────────
router.post('/upload',           authMiddleware, requirePermission('vault.upload'), vault.uploadEvidence);
router.post('/:id/new-version', authMiddleware, requirePermission('vault.upload'), vault.uploadNewVersion);

// ── Verify: Analyst, Commander ────────────────────────────────────────────
router.post('/:id/verify', authMiddleware, requirePermission('vault.verify'), vault.verifyIntegrity);

// ── Transfer custody: Commander only ──────────────────────────────────────
router.post('/:id/transfer', authMiddleware, requirePermission('vault.transfer'), vault.transferCustody);

// ── Withdraw an item: Analyst, Commander ──────────────────────────────────
router.delete('/:id', authMiddleware, requirePermission('vault.delete'), vault.deleteEvidence);

module.exports = router;
