const multer = require('multer');
const path = require('path');
const fs = require('fs');
const crypto = require('crypto');

/**
 * Module 7 — Digital Evidence Vault storage.
 *
 * Evidence files are written outside the web root's public folder and are only
 * ever served through an authenticated, audit-logged controller action.
 */

const VAULT_ROOT = process.env.VAULT_STORAGE_PATH
    ? path.resolve(process.env.VAULT_STORAGE_PATH)
    : path.join(__dirname, '..', 'storage', 'vault');

const EVIDENCE_CATEGORIES = [
    'General',
    'Photograph',
    'Video Footage',
    'Audio Recording',
    'Document',
    'CCTV Capture',
    'Fingerprint Record',
    'Digital Forensics',
    'Firearm Ballistics',
    'Physical Trace',
    'Witness Statement',
    'Other'
];

const CUSTODY_STATUSES = [
    'In Vault',
    'Checked Out',
    'In Forensic Lab',
    'Submitted to Court',
    'Released',
    'Destroyed'
];

if (!fs.existsSync(VAULT_ROOT)) {
    fs.mkdirSync(VAULT_ROOT, { recursive: true });
}

const storage = multer.diskStorage({
    destination: (_req, _file, cb) => cb(null, VAULT_ROOT),
    filename: (_req, file, cb) => {
        const ext = path.extname(file.originalname).slice(0, 12);
        const stamp = Date.now();
        const rand = Math.round(Math.random() * 1e9);
        cb(null, `DEV_${stamp}_${rand}${ext}`);
    }
});

const upload = multer({
    storage,
    limits: { fileSize: 100 * 1024 * 1024, files: 1 }
});

/**
 * Supporting material attached to a FIR registration — documents,
 * photographs, medical reports and electronic/CCTV records. Several files
 * may travel with one report; each is sealed with its own SHA-256 hash and
 * recorded in the evidence vault.
 */
const firUpload = multer({
    storage,
    limits: { fileSize: 50 * 1024 * 1024, files: 10 }
});

/** SHA-256 digest of a file on disk. */
const hashFile = (filePath) =>
    crypto.createHash('sha256').update(fs.readFileSync(filePath)).digest('hex');

/** SHA-256 digest of an in-memory buffer. */
const hashBuffer = (buffer) =>
    crypto.createHash('sha256').update(buffer).digest('hex');

/** The vault category that fits an uploaded supporting-material file. */
const categoryForMimetype = (mimetype = '') => {
    if (mimetype.startsWith('image/')) return 'Photograph';
    if (mimetype.startsWith('video/')) return 'Video Footage';
    if (mimetype.startsWith('audio/')) return 'Audio Recording';
    if (mimetype === 'application/pdf') return 'Document';
    if (mimetype.includes('cctv')) return 'CCTV Capture';
    return 'Document';
};

/**
 * Resolve a stored file path, refusing anything that escapes the vault root
 * (protects against path-traversal through a tampered database row).
 */
const resolveVaultPath = (relativePath) => {
    const target = path.resolve(VAULT_ROOT, relativePath || '');
    if (!target.startsWith(path.resolve(VAULT_ROOT))) return null;
    return target;
};

module.exports = {
    VAULT_ROOT,
    EVIDENCE_CATEGORIES,
    CUSTODY_STATUSES,
    upload,
    firUpload,
    hashFile,
    hashBuffer,
    categoryForMimetype,
    resolveVaultPath
};
