const express = require('express');
const attendanceService = require('../services/attendanceService');
const { requirePermission } = require('../middleware/authMiddleware');

const router = express.Router();

router.use(requirePermission('attendance'));

router.get('/', (req, res) => {
  const { date, department_id } = req.query;
  res.json(attendanceService.getByDate(req.orgId, date, department_id || null));
});

router.post('/', (req, res) => {
  res.json(attendanceService.mark(req.orgId, req.body));
});

router.post('/bulk', (req, res) => {
  res.json(attendanceService.bulkMark(req.orgId, req.body));
});

router.delete('/:employeeId/:date', (req, res) => {
  res.json(attendanceService.remove(req.orgId, req.params.employeeId, req.params.date));
});

module.exports = router;
