const express = require("express");
const router = express.Router();
const { 
    register, verifyOTP, login, forgotPassword, 
    resetPassword, resendOTP, getProfile, socialLogin, verifyLoginMFA, logout, refreshToken, getAuditLogs, googleLogin
} = require("../controllers/authController");
const jwt = require("jsonwebtoken");
const pool = require("../config/db");
const rateLimit = require("express-rate-limit");
const { checkAdminIP } = require("../middleware/authMiddleware");

const loginLimiter = (req, res, next) => next();
const otpLimiter = (req, res, next) => next();

// Middleware to verify JWT
const authenticate = async (req, res, next) => {
    const token = req.headers.authorization?.split(" ")[1];
    if (!token) return res.status(401).json({ success: false, message: "No token provided" });

    try {
        const blacklistCheck = await pool.query(`SELECT token FROM token_blacklist WHERE token = $1`, [token]);
        if (blacklistCheck.rows.length > 0) {
            return res.status(401).json({ success: false, message: "Token revoked" });
        }

        const decoded = jwt.verify(token, process.env.JWT_SECRET);
        req.user = decoded;
        next();
    } catch (err) {
        res.status(401).json({ success: false, message: "Invalid token" });
    }
};

// Public Routes
router.post("/register", register);
router.post("/verify-otp", otpLimiter, verifyOTP);
router.post("/login", loginLimiter, login);
router.post("/verify-login-mfa", otpLimiter, verifyLoginMFA);
router.post("/resend-otp", otpLimiter, resendOTP);
router.post("/forgot-password", forgotPassword);
router.post("/reset-password", resetPassword);
router.post("/social-login", loginLimiter, socialLogin);
router.post("/google-login", loginLimiter, googleLogin);
router.post("/refresh-token", refreshToken);

// Protected Routes
router.get("/profile", authenticate, checkAdminIP, getProfile);
router.post("/logout", authenticate, logout);
router.get("/audit-logs", authenticate, checkAdminIP, getAuditLogs);

module.exports = router;
