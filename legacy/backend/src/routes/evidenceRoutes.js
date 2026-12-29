const express = require("express");
const multer  = require("multer");
const path    = require("path");
const fs      = require("fs");
const router  = express.Router();
const { requireRole } = require("../middleware/rbac");
const { getEvidenceByCase, uploadEvidence, downloadEvidence, verifyIntegrity, deleteEvidence } = require("../controllers/evidenceController");

// Ensure uploads directory exists
const uploadDir = path.join(__dirname, "../../../uploads/evidence");
if (!fs.existsSync(uploadDir)) fs.mkdirSync(uploadDir, { recursive: true });

const storage = multer.diskStorage({
    destination: (req, file, cb) => cb(null, uploadDir),
    filename:    (req, file, cb) => cb(null, `${Date.now()}-${file.originalname.replace(/\s/g, "_")}`)
});
const upload = multer({ storage, limits: { fileSize: 100 * 1024 * 1024 } }); // 100MB max

router.get("/case/:caseId",          requireRole(["admin","commander","analyst","officer"]), getEvidenceByCase);
router.post("/case/:caseId/upload",  requireRole(["admin","commander","analyst","officer"]), upload.single("file"), uploadEvidence);
router.get("/:id/download",          requireRole(["admin","commander","analyst","officer"]), downloadEvidence);
router.get("/:id/verify",            requireRole(["admin","commander","analyst","officer"]), verifyIntegrity);
router.delete("/:id",                requireRole(["admin"]),                                 deleteEvidence);

module.exports = router;
