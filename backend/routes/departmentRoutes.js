const express = require('express');
const departmentRepository = require('../repositories/departmentRepository');
const { requirePermission, requireAnyPermission } = require('../middleware/authMiddleware');
const { AppError } = require('../middleware/errorHandler');

const router = express.Router();

router.get('/', requireAnyPermission(['employees', 'attendance', 'reports', 'settings']), (req, res) => {
  res.json(departmentRepository.findAll(req.orgId));
});

router.post('/', requirePermission('settings'), (req, res) => {
  const name = (req.body.name || '').trim();
  if (!name) throw new AppError(400, 'Department name is required.');
  const description = (req.body.description || '').trim();
  const created = departmentRepository.create(req.orgId, { name, description });
  res.status(201).json(created);
});

router.put('/:id', requirePermission('settings'), (req, res) => {
  const id = Number(req.params.id);
  const existing = departmentRepository.findById(req.orgId, id);
  if (!existing) throw new AppError(404, 'Department not found.');

  const name = req.body.name !== undefined ? String(req.body.name).trim() : existing.name;
  if (!name) throw new AppError(400, 'Department name is required.');
  const description = req.body.description !== undefined
    ? String(req.body.description).trim()
    : existing.description;

  const updated = departmentRepository.update(req.orgId, id, { name, description });
  res.json(updated);
});

router.delete('/:id', requirePermission('settings'), (req, res) => {
  const id = Number(req.params.id);
  const deleted = departmentRepository.delete(req.orgId, id);
  if (!deleted) throw new AppError(404, 'Department not found.');
  res.json({ deleted: true });
});

module.exports = router;
