const express = require('express');
const leaveService = require('../services/leaveService');

const router = express.Router();

router.get('/', (req, res) => {
  const { status = '', employee_id = null } = req.query;
  res.json(leaveService.list({
    status: String(status).trim(),
    employeeId: employee_id || null
  }));
});

router.post('/', (req, res) => {
  const created = leaveService.create(req.body);
  res.status(201).json(created);
});

router.patch('/:id/status', (req, res) => {
  const updated = leaveService.updateStatus(Number(req.params.id), req.body.status);
  res.json(updated);
});

router.delete('/:id', (req, res) => {
  res.json(leaveService.remove(Number(req.params.id)));
});

module.exports = router;
