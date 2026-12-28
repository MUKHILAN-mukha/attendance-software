const express = require('express');
const attendanceService = require('../services/attendanceService');

const router = express.Router();

router.get('/', (req, res) => {
  const { date, department_id } = req.query;
  res.json(attendanceService.getByDate(date, department_id || null));
});

router.post('/', (req, res) => {
  res.json(attendanceService.mark(req.body));
});

router.post('/bulk', (req, res) => {
  res.json(attendanceService.bulkMark(req.body));
});

router.delete('/:employeeId/:date', (req, res) => {
  res.json(attendanceService.remove(req.params.employeeId, req.params.date));
});

module.exports = router;
