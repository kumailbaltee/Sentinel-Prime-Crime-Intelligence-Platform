/**
 * Module 1 — authentication routes.
 *
 * The public routes are the ones a visitor needs before they have a session:
 * register, sign in, confirm a one-time code, recover a password.
 * Everything that reveals or changes an account is permission-gated.
 */
const express = require('express');
const router = express.Router();
const authController = require('../controllers/authController');
const authMiddleware = require('../middleware/authMiddleware');
const { requirePermission } = require('../middleware/roleMiddleware');

// ── Public ─────────────────────────────────────────────────────────────────
router.post('/register', authController.register);
router.get('/registration-options', authController.getRegistrationOptions);
router.post('/login', authController.login);
router.post('/verify-otp', authController.verifyOTP);
router.post('/resend-otp', authController.resendOTP);
router.post('/refresh-token', authController.refreshToken);
router.post('/logout', authController.logout);
router.post('/forgot-password', authController.forgotPassword);
router.post('/reset-password', authController.resetPassword);
router.post('/google-oauth', authController.googleAuth);

// ── Authenticated ──────────────────────────────────────────────────────────
router.get('/me', authMiddleware, authController.getMe);

// ── Admin only ─────────────────────────────────────────────────────────────
router.get('/permissions', authMiddleware, requirePermission('permissions.read'), authController.getPermissions);

// Public — a person who cannot receive their code needs to know whether the
// mail transport is working. It exposes nothing but a reachability summary.
router.get('/email-transport', authController.getEmailTransport);

module.exports = router;
