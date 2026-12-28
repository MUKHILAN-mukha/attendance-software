const path = require('node:path');

const ROOT_DIR = path.resolve(__dirname, '..');
const DB_DIR = path.join(ROOT_DIR, 'db');

module.exports = {
  PORT: Number(process.env.PORT) || 3000,
  HOST: process.env.HOST || undefined,
  BASE_DOMAIN: (process.env.BASE_DOMAIN || 'localhost').toLowerCase(),
  ROOT_DIR,
  DB_DIR,
  DB_PATH: process.env.DB_PATH || path.join(DB_DIR, 'attendance.db'),
  FRONTEND_DIR: path.join(ROOT_DIR, 'frontend'),
  SESSION_COOKIE_NAME: 'att_session',
  SESSION_TTL_DAYS: Number(process.env.SESSION_TTL_DAYS) || 7,
  IS_PRODUCTION: process.env.NODE_ENV === 'production',
  DEFAULT_COMPANY: {
    company_name: 'My Company',
    work_start_time: '09:00',
    work_end_time: '17:30',
    grace_minutes: 15,
    weekend_days: '0,6'
  }
};
