const jwt = require('jsonwebtoken');
const pool = require('../config/db');

const verifyToken = async (req, res, next) => {
  try {
    const authHeader = req.headers.authorization;
    if (!authHeader || !authHeader.startsWith('Bearer ')) {
      return res.status(401).json({ success: false, message: 'No token provided' });
    }
    const token = authHeader.split(' ')[1];
    
    // Check blacklist
    const blacklistCheck = await pool.query('SELECT token FROM token_blacklist WHERE token = $1', [token]);
    if (blacklistCheck.rows.length > 0) {
        return res.status(401).json({ success: false, message: 'Token revoked' });
    }

    const decoded = jwt.verify(token, process.env.JWT_SECRET);
    req.user = decoded;
    next();
  } catch (error) {
    return res.status(401).json({ message: 'Invalid or expired token' });
  }
};

const requireRole = (...roles) => {
  return (req, res, next) => {
    if (!req.user) {
      return res.status(401).json({ success: false, message: 'Not authenticated' });
    }
    if (!roles.includes(req.user.role)) {
      return res.status(403).json({ 
        success: false, message: `Access denied. Required roles: ${roles.join(', ')}` 
      });
    }
    next();
  };
};

const checkAdminIP = (req, res, next) => {
    if (req.user && req.user.role === 'admin') {
        const allowedIPs = process.env.ADMIN_ALLOWED_IPS ? process.env.ADMIN_ALLOWED_IPS.split(',') : ['127.0.0.1', '::1'];
        if (!allowedIPs.includes(req.ip)) {
            return res.status(403).json({ success: false, message: 'Admin access denied from this IP' });
        }
    }
    next();
};

module.exports = { verifyToken, requireRole, checkAdminIP };
