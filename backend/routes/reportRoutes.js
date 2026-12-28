const express = require('express');
const reportService = require('../services/reportService');
const { requirePermission } = require('../middleware/authMiddleware');

const router = express.Router();

router.get('/dashboard', requirePermission('dashboard'), (req, res) => {
  res.json(reportService.getDashboard(req.orgId));
});

router.get('/monthly', requirePermission('reports'), (req, res) => {
  const { month, department_id } = req.query;
  res.json(reportService.getMonthlyReport(req.orgId, month, department_id || null));
});

module.exports = router;
