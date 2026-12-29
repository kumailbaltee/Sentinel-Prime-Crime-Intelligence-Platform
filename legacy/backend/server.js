const express = require("express");
const cors = require("cors");
const rateLimit = require("express-rate-limit");
const path = require("path");
const dotenv = require("dotenv");

dotenv.config();

// ─── Environment Validation ───────────────────────────────────────────────────
if (!process.env.JWT_SECRET) {
  throw new Error('FATAL: JWT_SECRET is required in .env');
}
if (!process.env.ML_API_KEY) {
  throw new Error('FATAL: ML_API_KEY is required in .env');
}

const pool = require('./src/config/db');

// ─── Route Imports ────────────────────────────────────────────────────────────
const authRoutes = require("./src/routes/authRoutes");
const crimeForecastRoutes = require('./src/routes/crimeForecastRoutes');
const threatRoutes = require('./src/routes/threatRoutes');
const profilerRoutes = require('./src/routes/profilerRoutes');
const registryRoutes = require('./src/routes/registryRoutes');
const caseRoutes = require('./src/routes/caseRoutes');
const documentApprovalRoutes = require('./src/routes/documentApprovalRoutes');
const vaultRoutes = require('./src/routes/vaultRoutes');

const { verifyToken } = require('./src/middleware/authMiddleware');

const app = express();
const PORT = process.env.PORT || 5000;

// ─── Middleware ───────────────────────────────────────────────────────────────
const allowedOrigins = process.env.ALLOWED_ORIGINS ? process.env.ALLOWED_ORIGINS.split(',') : ['http://localhost:3000'];
app.use(cors({ origin: allowedOrigins, credentials: true }));

const globalLimiter = rateLimit({
  windowMs: 1 * 60 * 1000,
  max: 10000,
  message: { success: false, message: 'Too many requests from this IP, please try again after a minute' }
});
app.use('/api/', globalLimiter);
app.use(express.json({ limit: '10mb' }));

// Serve uploaded files
app.use('/uploads', express.static(path.join(__dirname, 'uploads')));

// ─── API Routes ───────────────────────────────────────────────────────────────
app.use("/api/auth", authRoutes);
app.use('/api/crime-forecast', crimeForecastRoutes);
app.use('/api/threats', threatRoutes);
app.use('/api/profiler', profilerRoutes);
app.use('/api/registry', registryRoutes);
app.use('/api/cases', caseRoutes);
app.use('/api/documents', documentApprovalRoutes);
app.use('/api/vault', vaultRoutes);

// ─── Dashboard Stats (Unified) ────────────────────────────────────────────────
app.get('/api/dashboard/stats', verifyToken, async (req, res) => {
  try {
    const [totalCases, openCases, totalOffenders, watchlist, totalThreats, criticalThreats, recentCases, recentThreats] = await Promise.all([
      pool.query(`SELECT COUNT(*) FROM cases WHERE is_deleted = false`),
      pool.query(`SELECT COUNT(*) FROM cases WHERE status = 'open' AND is_deleted = false`),
      pool.query(`SELECT COUNT(*) FROM offenders WHERE is_deleted = false`),
      pool.query(`SELECT COUNT(*) FROM offenders WHERE risk_score >= 70 AND is_deleted = false`),
      pool.query(`SELECT COUNT(*) FROM intelligence_reports WHERE is_deleted = false`),
      pool.query(`SELECT COUNT(*) FROM intelligence_reports WHERE threat_level = 'Critical' AND is_deleted = false`),
      pool.query(`
        SELECT c.id, c.case_number, c.title, c.status, c.priority, c.opened_at
        FROM cases c WHERE c.is_deleted = false
        ORDER BY c.opened_at DESC LIMIT 5
      `),
      pool.query(`
        SELECT id, title, threat_level, submitted_at
        FROM intelligence_reports WHERE is_deleted = false
        ORDER BY submitted_at DESC LIMIT 5
      `)
    ]);

    return res.json({
      success: true,
      totalCases: parseInt(totalCases.rows[0].count),
      openCases: parseInt(openCases.rows[0].count),
      totalOffenders: parseInt(totalOffenders.rows[0].count),
      watchlistActive: parseInt(watchlist.rows[0].count),
      totalThreats: parseInt(totalThreats.rows[0].count),
      criticalThreats: parseInt(criticalThreats.rows[0].count),
      recentCases: recentCases.rows,
      recentThreats: recentThreats.rows
    });
  } catch (error) {
    return res.status(500).json({ success: false, message: 'Server error', error: error.message });
  }
});

// ─── Users List (for case assignment dropdowns) ───────────────────────────────
app.get('/api/users', verifyToken, async (req, res) => {
  try {
    const result = await pool.query(`SELECT id, name, email, role FROM users WHERE is_active = true ORDER BY name`);
    return res.json({ success: true, users: result.rows });
  } catch (error) {
    return res.status(500).json({ success: false, message: 'Server error' });
  }
});

// ─── Root Route ───────────────────────────────────────────────────────────────
app.get("/", (req, res) => {
    res.send(`
        <div style="font-family: 'Segoe UI', sans-serif; text-align: center; padding: 50px; background: #111827; color: #fff; min-height: 100vh;">
            <h1 style="color: #DC2626; font-size: 2rem;">🛡️ Sentinel Prime Intelligence API</h1>
            <p style="color: #10B981; font-weight: bold; font-size: 1.2rem;">Status: RUNNING ✅</p>
            <p style="color: #9CA3AF;">All 6 Modules Active — Full Stack Production Ready</p>
            <div style="display: flex; justify-content: center; gap: 12px; margin-top: 20px; flex-wrap: wrap;">
                <span style="background: #1F2937; padding: 8px 16px; border-radius: 8px; border: 1px solid #374151;">Module 1: Auth</span>
                <span style="background: #1F2937; padding: 8px 16px; border-radius: 8px; border: 1px solid #374151;">Module 2: Forecast</span>
                <span style="background: #1F2937; padding: 8px 16px; border-radius: 8px; border: 1px solid #374151;">Module 3: Threat Intel</span>
                <span style="background: #1F2937; padding: 8px 16px; border-radius: 8px; border: 1px solid #374151;">Module 4: Profiler</span>
                <span style="background: #1F2937; padding: 8px 16px; border-radius: 8px; border: 1px solid #374151;">Module 5: Registry</span>
                <span style="background: #1F2937; padding: 8px 16px; border-radius: 8px; border: 1px solid #374151;">Module 6: Cases</span>
            </div>
            <p style="margin-top: 20px; color: #6B7280;">Frontend: <a href="http://localhost:3000" style="color: #3B82F6;">localhost:3000</a></p>
        </div>
    `);
});

// ─── Health Check ─────────────────────────────────────────────────────────────
app.get("/api/health", async (req, res) => {
    try {
        const dbResult = await pool.query('SELECT NOW()');
        res.json({ status: "OK", database: "connected", time: dbResult.rows[0].now });
    } catch (err) {
        res.status(500).json({ status: "ERROR", database: "disconnected", error: err.message });
    }
});

// ─── Start Server ─────────────────────────────────────────────────────────────
const startServer = async () => {
    try {
        const result = await pool.query('SELECT NOW()');
        console.log('✅ PostgreSQL connected at:', result.rows[0].now);

        const userCount = await pool.query('SELECT COUNT(*) FROM users');
        const caseCount = await pool.query('SELECT COUNT(*) FROM cases').catch(() => ({ rows: [{ count: 0 }] }));
        const offenderCount = await pool.query('SELECT COUNT(*) FROM offenders').catch(() => ({ rows: [{ count: 0 }] }));

        app.listen(PORT, () => {
            console.log(`
╔══════════════════════════════════════════════════════════════╗
║                                                              ║
║     🛡️  SENTINEL PRIME INTELLIGENCE PLATFORM                ║
║     📦  All 6 Modules Active                                 ║
║     📧  OTP Email + JWT Auth Enabled                         ║
║                                                              ║
║     🚀 Server: http://localhost:${PORT}                        ║
║     👥 Users: ${userCount.rows[0].count}                                            ║
║     📁 Cases: ${caseCount.rows[0].count}                                            ║
║     🔍 Offenders: ${offenderCount.rows[0].count}                                        ║
║                                                              ║
╚══════════════════════════════════════════════════════════════╝
            `);
        });
    } catch (error) {
        console.error("❌ Database connection failed:", error.message);
        console.log("⚠️ Make sure PostgreSQL is running and .env is configured!");
    }
};

startServer();
