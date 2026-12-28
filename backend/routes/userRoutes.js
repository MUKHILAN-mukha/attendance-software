const express = require('express');
const userService = require('../services/userService');
const { requirePermission } = require('../middleware/authMiddleware');
const { PERMISSION_META } = require('../utils/permissions');

const router = express.Router();

router.get('/permissions', (_req, res) => {
  res.json(PERMISSION_META);
});

router.get('/', requirePermission('users'), (req, res) => {
  res.json(userService.list(req.orgId));
});

router.post('/', requirePermission('users'), (req, res) => {
  const created = userService.create(req.orgId, req.user, req.body);
  res.status(201).json(created);
});

router.put('/:id', requirePermission('users'), (req, res) => {
  const updated = userService.update(req.orgId, req.user, req.params.id, req.body);
  res.json(updated);
});

router.delete('/:id', requirePermission('users'), (req, res) => {
  res.json(userService.remove(req.orgId, req.user, req.params.id));
});

module.exports = router;
