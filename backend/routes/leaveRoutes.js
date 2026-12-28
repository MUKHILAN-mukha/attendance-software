const express = require('express');
const leaveService = require('../services/leaveService');
const { requirePermission } = require('../middleware/authMiddleware');

const router = express.Router();

router.use(requirePermission('leaves'));

router.get('/', (req, res) => {
  const { status = '', employee_id = null } = req.query;
  res.json(leaveService.list(req.orgId, {
    status: String(status).trim(),
    employeeId: employee_id || null
  }));
});

router.post('/', (req, res) => {
  const created = leaveService.create(req.orgId, req.body);
  res.status(201).json(created);
});

router.patch('/:id/status', (req, res) => {
  const updated = leaveService.updateStatus(req.orgId, Number(req.params.id), req.body.status);
  res.json(updated);
});

router.delete('/:id', (req, res) => {
  res.json(leaveService.remove(req.orgId, Number(req.params.id)));
});

module.exports = router;
