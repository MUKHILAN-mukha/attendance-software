const express = require('express');
const organizationRepository = require('../repositories/organizationRepository');
const { requirePermission } = require('../middleware/authMiddleware');
const { buildWorkspaceUrl } = require('../middleware/tenantMiddleware');
const { AppError } = require('../middleware/errorHandler');
const { isValidTime } = require('../utils/dateUtils');
const { slugify, isValidSlug } = require('../utils/cryptoUtils');

const router = express.Router();

router.get('/', (req, res) => {
  const org = organizationRepository.findById(req.orgId);
  res.json({
    ...org,
    company_name: org.name,
    workspace_url: buildWorkspaceUrl(req, org.slug)
  });
});

router.put('/', requirePermission('settings'), (req, res) => {
  const existing = organizationRepository.findById(req.orgId);
  const name = (req.body.company_name ?? req.body.name) !== undefined
    ? String(req.body.company_name ?? req.body.name).trim()
    : existing.name;
  if (!name) throw new AppError(400, 'Organization name is required.');

  const rawSlug = req.body.slug !== undefined ? String(req.body.slug).trim() : existing.slug;
  const slug = slugify(rawSlug);
  if (!isValidSlug(slug)) {
    throw new AppError(400, 'Slug must be 2–60 lowercase letters, numbers, or hyphens.');
  }

  const slugOwner = organizationRepository.findBySlug(slug);
  if (slugOwner && slugOwner.id !== existing.id) {
    throw new AppError(409, `Organization slug "${slug}" is already taken.`);
  }

  const work_start_time = req.body.work_start_time !== undefined
    ? String(req.body.work_start_time).trim()
    : existing.work_start_time;
  const work_end_time = req.body.work_end_time !== undefined
    ? String(req.body.work_end_time).trim()
    : existing.work_end_time;

  if (!isValidTime(work_start_time) || !isValidTime(work_end_time)) {
    throw new AppError(400, 'Work times must be in HH:MM format.');
  }

  const grace_minutes = req.body.grace_minutes !== undefined
    ? Number(req.body.grace_minutes)
    : existing.grace_minutes;
  if (Number.isNaN(grace_minutes) || grace_minutes < 0 || grace_minutes > 180) {
    throw new AppError(400, 'Grace minutes must be between 0 and 180.');
  }

  const weekend_days = req.body.weekend_days !== undefined
    ? String(req.body.weekend_days).trim()
    : existing.weekend_days;

  const updated = organizationRepository.update(req.orgId, {
    name,
    slug,
    work_start_time,
    work_end_time,
    grace_minutes: Math.round(grace_minutes),
    weekend_days
  });

  const workspace_url = buildWorkspaceUrl(req, updated.slug);
  const slugChanged = updated.slug.toLowerCase() !== existing.slug.toLowerCase();
  res.json({
    ...updated,
    company_name: updated.name,
    workspace_url,
    slug_changed: slugChanged
  });
});

module.exports = router;
