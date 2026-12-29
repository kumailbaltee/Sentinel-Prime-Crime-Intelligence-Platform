require('dotenv').config({ path: require('path').join(__dirname, '.env') });
const express = require('express');
const cors = require('cors');
const http = require('http');
const path = require('path');
const { initSocket, COMMAND_ROOM } = require('./utils/socketManager');

const authRoutes = require('./routes/authRoutes');
const forecastRoutes = require('./routes/forecastRoutes');
const threatRoutes = require('./routes/threatRoutes');
const profilerRoutes = require('./routes/profilerRoutes');
const registryRoutes = require('./routes/registryRoutes');
const caseRoutes = require('./routes/caseRoutes');
const adminRoutes = require('./routes/adminRoutes');
const vaultRoutes = require('./routes/vaultRoutes');        // Module 7
const operationsRoutes = require('./routes/operationsRoutes'); // Module 8
const personnelRoutes = require('./routes/personnelRoutes');   // Module 9
const rosterRoutes = require('./routes/rosterRoutes');         // Module 9
const resourceRoutes = require('./routes/resourceRoutes');     // Module 9
const auditRoutes = require('./routes/auditRoutes');          // Module 1
const dashboardRoutes = require('./routes/dashboardRoutes');  // Command overview
const communicationRoutes = require('./routes/communicationRoutes'); // Module 10
const emergencyRoutes = require('./routes/emergencyRoutes');       // Module 11
const commandDashboardRoutes = require('./routes/commandDashboardRoutes'); // Module 12

const app = express();
const server = http.createServer(app);

const FRONTEND_URL = process.env.FRONTEND_URL || 'http://localhost:3000';
const PORT = process.env.PORT || 5000;

const io = initSocket(server);

app.use(cors({
    origin: FRONTEND_URL,
    credentials: true,
    methods: ['GET', 'POST', 'PUT', 'DELETE', 'OPTIONS'],
    // The download endpoints name the file in Content-Disposition. A
    // cross-origin response only exposes CORS-safelisted headers, so without
    // this the browser-side client cannot read the file name and has to guess
    // an extension — which is how a PDF ended up saved as `evidence.bin`.
    exposedHeaders: ['Content-Disposition', 'Content-Length']
}));
app.use(express.json({ limit: '5mb' }));
app.use(express.urlencoded({ extended: true }));

// Static serving for the evidence vault. Files live outside the public web
// root; this handler only serves them for authenticated requests.
app.use('/uploads/vault', express.static(path.join(__dirname, 'storage', 'vault'), {
    index: false,
    dotfiles: 'deny',
    maxAge: '1h'
}));

// Make the socket instance available to route handlers.
app.use((req, res, next) => {
    req.io = io;
    next();
});

// ─── Routes ────────────────────────────────────────────────────────────────
app.use('/api/auth',       authRoutes);
app.use('/api/forecast',   forecastRoutes);
app.use('/api/threat',     threatRoutes);
app.use('/api/profiler',   profilerRoutes);
app.use('/api/registry',   registryRoutes);
app.use('/api/cases',      caseRoutes);
app.use('/api/admin',      adminRoutes);
app.use('/api/vault',      vaultRoutes);
app.use('/api/operations', operationsRoutes);
app.use('/api/personnel',  personnelRoutes);
app.use('/api/roster',     rosterRoutes);
app.use('/api/resources',  resourceRoutes);
app.use('/api/audit',      auditRoutes);
app.use('/api/dashboard',  dashboardRoutes);
app.use('/api/communications', communicationRoutes);  // Module 10
app.use('/api/emergency',      emergencyRoutes);      // Module 11
app.use('/api/command-dashboard', commandDashboardRoutes); // Module 12

// Health check
app.get('/health', (_req, res) => res.json({
    status: 'ok',
    service: 'sentinel-prime-api',
    modules: ['auth', 'forecast', 'threat', 'profiler', 'registry', 'cases', 'vault', 'operations', 'personnel', 'roster', 'resources', 'communications', 'emergency', 'command-dashboard'],
    socketRoom: COMMAND_ROOM
}));

// 404 handler for unmatched API routes
app.use('/api', (_req, res) => res.status(404).json({ error: 'Endpoint not found' }));

// Global error handler
app.use((err, _req, res, _next) => {
    console.error(err.stack || err);
    res.status(500).json({ error: 'Something went wrong on the server' });
});

// ─── Service connections ───────────────────────────────────────────────────
const db = require('./config/db');
(async () => {
    try {
        await db.query('SELECT 1');
        console.log('PostgreSQL connected successfully');
    } catch (e) {
        console.error('PostgreSQL connection failed', e.message);
    }
})();

server.listen(PORT, () => {
    console.log(`Sentinel Prime API listening on port ${PORT}`);
});

module.exports = { app, server, io };
