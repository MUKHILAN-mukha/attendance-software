const express = require('express');
const companyRepository = require('../repositories/companyRepository');
const { AppError } = require('../middleware/errorHandler');
const { isValidTime } = require('../utils/dateUtils');

const router = express.Router();

router.get('/', (req, res) => {
  res.json(companyRepository.get());
});

router.put('/', (req, res) => {
  const existing = companyRepository.get();
  const company_name = req.body.company_name !== undefined
    ? String(req.body.company_name).trim()
    : existing.company_name;
  if (!company_name) throw new AppError(400, 'Company name is required.');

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

  const updated = companyRepository.update({
    company_name,
    work_start_time,
    work_end_time,
    grace_minutes: Math.round(grace_minutes),
    weekend_days
  });
  res.json(updated);
});

module.exports = router;
