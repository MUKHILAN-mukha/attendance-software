const path = require('node:path');
const express = require('express');
const { PORT, HOST, FRONTEND_DIR } = require('./config');
const { getDb, closeDb } = require('../db/database');
const { seed } = require('../db/seed');
const { errorHandler, notFoundHandler } = require('./middleware/errorHandler');

const companyRoutes = require('./routes/companyRoutes');
const departmentRoutes = require('./routes/departmentRoutes');
const employeeRoutes = require('./routes/employeeRoutes');
const attendanceRoutes = require('./routes/attendanceRoutes');
const leaveRoutes = require('./routes/leaveRoutes');
const reportRoutes = require('./routes/reportRoutes');

// Initialize database and seed sample data on first run only
getDb();
seed({ force: false });

const app = express();
app.use(express.json());

// API routes
app.get('/api/health', (_req, res) => {
  res.json({ status: 'ok', timestamp: new Date().toISOString() });
});
app.use('/api/company', companyRoutes);
app.use('/api/departments', departmentRoutes);
app.use('/api/employees', employeeRoutes);
app.use('/api/attendance', attendanceRoutes);
app.use('/api/leaves', leaveRoutes);
app.use('/api/reports', reportRoutes);

app.use('/api', notFoundHandler);

// Static frontend
app.use(express.static(FRONTEND_DIR));

// SPA fallback for non-API GET routes
app.get('/{*splat}', (_req, res) => {
  res.sendFile(path.join(FRONTEND_DIR, 'index.html'));
});

// Error handler
app.use(errorHandler);

const server = app.listen(PORT, HOST, () => {
  console.log(`Attendance Manager running at http://${HOST}:${PORT}`);
});

function shutdown() {
  console.log('\nShutting down...');
  server.close(() => {
    closeDb();
    process.exit(0);
  });
}

process.on('SIGINT', shutdown);
process.on('SIGTERM', shutdown);
