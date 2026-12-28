const express = require('express');
const reportService = require('../services/reportService');

const router = express.Router();

router.get('/dashboard', (req, res) => {
  res.json(reportService.getDashboard());
});

router.get('/monthly', (req, res) => {
  const { month, department_id } = req.query;
  res.json(reportService.getMonthlyReport(month, department_id || null));
});

module.exports = router;
