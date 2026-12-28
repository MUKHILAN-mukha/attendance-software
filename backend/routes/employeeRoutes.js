const express = require('express');
const employeeService = require('../services/employeeService');
const { requirePermission, requireAnyPermission } = require('../middleware/authMiddleware');

const router = express.Router();

router.get('/', requireAnyPermission(['employees', 'leaves']), (req, res) => {
  const { search = '', department_id = null, status = '' } = req.query;
  res.json(employeeService.list(req.orgId, {
    search: String(search).trim(),
    departmentId: department_id || null,
    status: String(status).trim()
  }));
});

router.get('/next-code', requirePermission('employees'), (req, res) => {
  res.json({ employee_code: employeeService.getNextCode(req.orgId) });
});

router.get('/:id', requirePermission('employees'), (req, res) => {
  res.json(employeeService.getById(req.orgId, Number(req.params.id)));
});

router.post('/', requirePermission('employees'), (req, res) => {
  const created = employeeService.create(req.orgId, req.body);
  res.status(201).json(created);
});

router.put('/:id', requirePermission('employees'), (req, res) => {
  const updated = employeeService.update(req.orgId, Number(req.params.id), req.body);
  res.json(updated);
});

router.delete('/:id', requirePermission('employees'), (req, res) => {
  res.json(employeeService.remove(req.orgId, Number(req.params.id)));
});

module.exports = router;
