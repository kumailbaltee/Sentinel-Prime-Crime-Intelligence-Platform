/**
 * Module 10 — Secure Inter-Agency Communication.
 *
 * Membership decides who may read a channel; the shared role matrix decides
 * who may create and administer channels (`comm.manage`), who may push an
 * emergency broadcast (`comm.broadcast`) and who may simply talk (`comm.send`).
 */
const express = require('express');
const router = express.Router();
const authMiddleware = require('../middleware/authMiddleware');
const { requirePermission } = require('../middleware/roleMiddleware');
const comm = require('../controllers/communicationController');

// ── Reference data and channel administration ──────────────────────────────
// Literal paths stay above the `/:id` routes below: Express would otherwise
// match `/options` as a channel id.
router.get('/options',    authMiddleware, requirePermission('comm.read'),   comm.getOptions);
router.post('/broadcast', authMiddleware, requirePermission('comm.broadcast'), comm.broadcast);

// ── Channels ───────────────────────────────────────────────────────────────
router.get('/channels',    authMiddleware, requirePermission('comm.read'),   comm.getChannels);
router.post('/channels',   authMiddleware, requirePermission('comm.manage'), comm.createChannel);

// ── Messages ───────────────────────────────────────────────────────────────
router.post('/messages/:messageId/receipts',
    authMiddleware, requirePermission('comm.read'), comm.markReceipt);

// ── Secure file transfer ───────────────────────────────────────────────────
router.get('/attachments/:attachmentId',         authMiddleware, requirePermission('comm.read'), comm.downloadAttachment);
router.get('/attachments/:attachmentId/verify',  authMiddleware, requirePermission('comm.read'), comm.verifyAttachment);

// ── Per-channel routes (ids last) ──────────────────────────────────────────
router.get('/channels/:id',            authMiddleware, requirePermission('comm.read'),   comm.getChannel);
router.get('/channels/:id/messages',   authMiddleware, requirePermission('comm.read'),   comm.getMessages);
router.post('/channels/:id/messages',  authMiddleware, requirePermission('comm.send'),   comm.sendMessage);
router.post('/channels/:id/read',      authMiddleware, requirePermission('comm.read'),   comm.markChannelRead);
router.post('/channels/:id/members',   authMiddleware, requirePermission('comm.manage'), comm.addChannelMember);
router.delete('/channels/:id/members/:userId',
    authMiddleware, requirePermission('comm.manage'), comm.removeChannelMember);

module.exports = router;
