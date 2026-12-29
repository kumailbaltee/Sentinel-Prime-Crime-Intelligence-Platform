const express = require('express');
const router = express.Router();
const { verifyToken, requireRole } = require('../middleware/authMiddleware');
const { 
    getCrimeRecords, createCrimeRecord, updateCrimeRecord, deleteCrimeRecord, getRegistryStats,
    uploadPhoto, exportCriminalsCSV, importCriminalsCSV, getCrimeDetail
} = require('../controllers/registryController');

router.get('/crimes', verifyToken, getCrimeRecords);
router.post('/crimes', verifyToken, requireRole('admin','analyst','officer'), createCrimeRecord);
router.get('/crimes/:crimeID', verifyToken, getCrimeDetail);
router.put('/crimes/:crimeID', verifyToken, requireRole('admin','analyst','officer'), updateCrimeRecord);
router.delete('/crimes/:crimeID', verifyToken, requireRole('admin'), deleteCrimeRecord);
router.get('/stats', verifyToken, getRegistryStats);
router.post('/offenders/:offenderID/photo', verifyToken, ...uploadPhoto);
router.get('/export/csv', verifyToken, exportCriminalsCSV);
router.post('/import/csv', verifyToken, requireRole('admin'), importCriminalsCSV);

module.exports = router;
