const express = require('express');
const departmentRepository = require('../repositories/departmentRepository');
const { AppError } = require('../middleware/errorHandler');

const router = express.Router();

router.get('/', (req, res) => {
  res.json(departmentRepository.findAll());
});

router.post('/', (req, res) => {
  const name = (req.body.name || '').trim();
  if (!name) throw new AppError(400, 'Department name is required.');
  const description = (req.body.description || '').trim();
  const created = departmentRepository.create({ name, description });
  res.status(201).json(created);
});

router.put('/:id', (req, res) => {
  const id = Number(req.params.id);
  const existing = departmentRepository.findById(id);
  if (!existing) throw new AppError(404, 'Department not found.');

  const name = req.body.name !== undefined ? String(req.body.name).trim() : existing.name;
  if (!name) throw new AppError(400, 'Department name is required.');
  const description = req.body.description !== undefined
    ? String(req.body.description).trim()
    : existing.description;

  const updated = departmentRepository.update(id, { name, description });
  res.json(updated);
});

router.delete('/:id', (req, res) => {
  const id = Number(req.params.id);
  const deleted = departmentRepository.delete(id);
  if (!deleted) throw new AppError(404, 'Department not found.');
  res.json({ deleted: true });
});

module.exports = router;
