const express = require('express');
const employeeService = require('../services/employeeService');

const router = express.Router();

router.get('/', (req, res) => {
  const { search = '', department_id = null, status = '' } = req.query;
  res.json(employeeService.list({
    search: String(search).trim(),
    departmentId: department_id || null,
    status: String(status).trim()
  }));
});

router.get('/next-code', (req, res) => {
  res.json({ employee_code: employeeService.getNextCode() });
});

router.get('/:id', (req, res) => {
  res.json(employeeService.getById(Number(req.params.id)));
});

router.post('/', (req, res) => {
  const created = employeeService.create(req.body);
  res.status(201).json(created);
});

router.put('/:id', (req, res) => {
  const updated = employeeService.update(Number(req.params.id), req.body);
  res.json(updated);
});

router.delete('/:id', (req, res) => {
  res.json(employeeService.remove(Number(req.params.id)));
});

module.exports = router;
