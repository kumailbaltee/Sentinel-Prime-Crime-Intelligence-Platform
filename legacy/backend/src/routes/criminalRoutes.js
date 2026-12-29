const express = require("express");
const router = express.Router();
const { requireRole } = require("../middleware/rbac");
const { getAllCriminals, getCriminalById, createCriminal, updateCriminal, deleteCriminal, getStats } = require("../controllers/criminalController");

router.get("/stats",  requireRole(["admin","commander","analyst","officer"]), getStats);
router.get("/",       requireRole(["admin","commander","analyst","officer"]), getAllCriminals);
router.get("/:id",    requireRole(["admin","commander","analyst","officer"]), getCriminalById);
router.post("/",      requireRole(["admin","analyst"]),                       createCriminal);
router.put("/:id",    requireRole(["admin","analyst"]),                       updateCriminal);
router.delete("/:id", requireRole(["admin"]),                                 deleteCriminal);

module.exports = router;
