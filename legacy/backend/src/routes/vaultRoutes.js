const express = require('express');
const router = express.Router();
const { verifyToken, requireRole } = require('../middleware/authMiddleware');
const {
    getEvidenceList,
    getVaultStats,
    uploadEvidence,
    getEvidenceDetails,
    downloadEvidenceFile,
    verifyIntegrity,
    transferCustody,
    uploadNewVersion,
    generateCustodyReport,
    getVaultOptions
} = require('../controllers/vaultController');

// All vault routes require authentication
router.use(verifyToken);

// 1. Vault Overview & Evidence List
router.get('/', getEvidenceList);
router.get('/stats', getVaultStats);
router.get('/options', getVaultOptions);

// 2. Upload Evidence (Law enforcement roles: admin, commander, analyst, officer)
router.post('/upload', requireRole('admin', 'commander', 'analyst', 'officer'), uploadEvidence);

// 3. Evidence Details, Download, Verification & Report
router.get('/:id', getEvidenceDetails);
router.get('/:id/download', downloadEvidenceFile);
router.post('/:id/verify', verifyIntegrity);
router.get('/:id/report', generateCustodyReport);

// 4. Chain of Custody Transfer
router.post('/:id/transfer', requireRole('admin', 'commander', 'officer'), transferCustody);

// 5. Version Control: New Version Upload
router.post('/:id/new-version', requireRole('admin', 'commander', 'analyst', 'officer'), uploadNewVersion);

module.exports = router;
