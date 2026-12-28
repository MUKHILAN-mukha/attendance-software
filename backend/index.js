const path = require('node:path');
const express = require('express');
const { PORT, HOST, FRONTEND_DIR } = require('./config');
const { getDb, closeDb } = require('../db/database');
const { seed } = require('../db/seed');
const { requireAuth } = require('./middleware/authMiddleware');
const { resolveTenant } = require('./middleware/tenantMiddleware');
const { errorHandler, notFoundHandler } = require('./middleware/errorHandler');

const authRoutes = require('./routes/authRoutes');
const companyRoutes = require('./routes/companyRoutes');
const departmentRoutes = require('./routes/departmentRoutes');
const employeeRoutes = require('./routes/employeeRoutes');
const attendanceRoutes = require('./routes/attendanceRoutes');
const leaveRoutes = require('./routes/leaveRoutes');
const reportRoutes = require('./routes/reportRoutes');
const userRoutes = require('./routes/userRoutes');

// Initialize database (auto-migrates legacy single-company DB) and seed on first run
getDb();
seed({ force: false });

const app = express();
app.use(express.json());
app.use(resolveTenant);

// Public routes
app.get('/api/health', (_req, res) => {
  res.json({ status: 'ok', timestamp: new Date().toISOString() });
});
app.use('/api/auth', authRoutes);

// Protected tenant-scoped API routes (req.orgId set exclusively by requireAuth)
app.use('/api/company', requireAuth, companyRoutes);
app.use('/api/departments', requireAuth, departmentRoutes);
app.use('/api/employees', requireAuth, employeeRoutes);
app.use('/api/attendance', requireAuth, attendanceRoutes);
app.use('/api/leaves', requireAuth, leaveRoutes);
app.use('/api/reports', requireAuth, reportRoutes);
app.use('/api/users', requireAuth, userRoutes);

app.use('/api', notFoundHandler);

// Static frontend
app.use(express.static(FRONTEND_DIR));

// SPA fallback for non-API GET routes
app.get('/{*splat}', (_req, res) => {
  res.sendFile(path.join(FRONTEND_DIR, 'index.html'));
});

// Error handler
app.use(errorHandler);

const onListen = () => {
  const hostLabel = HOST || 'localhost';
  console.log(`Attendance Manager running at http://${hostLabel}:${PORT}`);
  console.log(`Tenant subdomain format: http://<slug>.localhost:${PORT}`);
};

const server = HOST ? app.listen(PORT, HOST, onListen) : app.listen(PORT, onListen);

function shutdown() {
  console.log('\nShutting down...');
  server.close(() => {
    closeDb();
    process.exit(0);
  });
}

process.on('SIGINT', shutdown);
process.on('SIGTERM', shutdown);
