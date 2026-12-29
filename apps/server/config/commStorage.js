const multer = require('multer');
const path = require('path');
const fs = require('fs');
const crypto = require('crypto');

/**
 * Module 10 — Secure inter-agency file transfer storage.
 *
 * Intelligence documents sent over a channel are written outside the web
 * root and are only ever served through an authenticated, membership-checked
 * controller action. Kept separate from `config/storage.js` so the Module 7
 * vault — its limits, its naming and its tests — stays untouched.
 */

const COMM_ROOT = process.env.COMM_STORAGE_PATH
    ? path.resolve(process.env.COMM_STORAGE_PATH)
    : path.join(__dirname, '..', 'storage', 'communications');

/** Documents an agency is allowed to push down a channel. */
const COMM_CLASSIFICATIONS = ['general', 'intelligence_document', 'case_file', 'operational'];

if (!fs.existsSync(COMM_ROOT)) {
    fs.mkdirSync(COMM_ROOT, { recursive: true });
}

const storage = multer.diskStorage({
    destination: (_req, _file, cb) => cb(null, COMM_ROOT),
    filename: (_req, file, cb) => {
        const ext = path.extname(file.originalname).slice(0, 12);
        cb(null, `COMM_${Date.now()}_${Math.round(Math.random() * 1e9)}${ext}`);
    }
});

/** One attachment per request; 25 MB is ample for an intelligence document. */
const commUpload = multer({
    storage,
    limits: { fileSize: 25 * 1024 * 1024, files: 1 }
});

/** SHA-256 digest of a file on disk — lets a recipient verify what arrived. */
const hashFile = (filePath) =>
    crypto.createHash('sha256').update(fs.readFileSync(filePath)).digest('hex');

/**
 * Resolve a stored file path, refusing anything that escapes the
 * communications root (path-traversal through a tampered row).
 */
const resolveCommPath = (relativePath) => {
    const target = path.resolve(COMM_ROOT, relativePath || '');
    if (!target.startsWith(path.resolve(COMM_ROOT) + path.sep) &&
        target !== path.resolve(COMM_ROOT)) return null;
    return target;
};

module.exports = {
    COMM_ROOT,
    COMM_CLASSIFICATIONS,
    commUpload,
    hashFile,
    resolveCommPath
};
