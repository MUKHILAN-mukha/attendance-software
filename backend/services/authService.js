const { getDb } = require('../../db/database');
const { SESSION_TTL_DAYS } = require('../config');
const organizationRepository = require('../repositories/organizationRepository');
const userRepository = require('../repositories/userRepository');
const sessionRepository = require('../repositories/sessionRepository');
const { AppError } = require('../middleware/errorHandler');
const {
  generateId,
  hashPassword,
  verifyPassword,
  generateSessionToken,
  hashToken,
  slugify,
  isValidSlug
} = require('../utils/cryptoUtils');
const { ALL_PERMISSIONS } = require('../utils/permissions');

function buildExpiryIso() {
  const dt = new Date(Date.now() + SESSION_TTL_DAYS * 24 * 60 * 60 * 1000);
  return dt.toISOString();
}

// Short-lived single-use tokens for seamless root -> subdomain session handoff
const handoffStore = new Map();
const HANDOFF_TTL_MS = 60 * 1000;

function createHandoff(user, organization) {
  const now = Date.now();
  for (const [k, v] of handoffStore.entries()) {
    if (v.expiresAt <= now) handoffStore.delete(k);
  }
  const token = generateSessionToken();
  handoffStore.set(hashToken(token), {
    userId: user.id,
    orgId: organization.id,
    orgSlug: organization.slug,
    expiresAt: now + HANDOFF_TTL_MS
  });
  return token;
}

function consumeHandoff(rawToken, expectedSlug = null) {
  if (!rawToken || typeof rawToken !== 'string') {
    throw new AppError(400, 'Handoff token is required.');
  }
  const key = hashToken(rawToken);
  const entry = handoffStore.get(key);
  handoffStore.delete(key); // strictly single-use

  if (!entry || entry.expiresAt <= Date.now()) {
    throw new AppError(401, 'Workspace handoff link expired. Please sign in.');
  }
  if (expectedSlug && entry.orgSlug.toLowerCase() !== expectedSlug.toLowerCase()) {
    throw new AppError(403, 'Handoff token does not match this organization subdomain.');
  }

  const user = userRepository.findById(entry.orgId, entry.userId);
  const organization = organizationRepository.findById(entry.orgId);
  if (!user || !user.is_active || !organization || organization.status !== 'active') {
    throw new AppError(403, 'Account or organization is not active.');
  }

  const session = createSessionForUser(user);
  return { token: session.token, expires_at: session.expires_at, user, organization };
}

function createSessionForUser(user) {
  sessionRepository.purgeExpired();
  const rawToken = generateSessionToken();
  const sessionId = hashToken(rawToken);
  const expires_at = buildExpiryIso();

  sessionRepository.create({
    id: sessionId,
    user_id: user.id,
    org_id: user.org_id,
    expires_at
  });

  return { token: rawToken, expires_at };
}

const authService = {
  registerOrganization(payload) {
    const company_name = String(payload.organization_name || payload.company_name || '').trim();
    const full_name = String(payload.full_name || '').trim();
    const email = String(payload.email || '').trim().toLowerCase();
    const password = String(payload.password || '');

    if (!company_name) throw new AppError(400, 'Organization name is required.');
    if (!full_name) throw new AppError(400, 'Your full name is required.');
    if (!email || !email.includes('@')) throw new AppError(400, 'A valid email address is required.');
    if (password.length < 6) throw new AppError(400, 'Password must be at least 6 characters.');

    const requestedSlug = String(payload.slug || '').trim();
    const slug = requestedSlug ? slugify(requestedSlug) : slugify(company_name);
    if (!isValidSlug(slug)) {
      throw new AppError(400, 'Slug must be 2–60 lowercase letters, numbers, or hyphens.');
    }

    if (organizationRepository.findBySlug(slug)) {
      throw new AppError(409, `Organization slug "${slug}" is already taken.`);
    }
    if (userRepository.findByEmail(email)) {
      throw new AppError(409, 'An account with that email already exists.');
    }

    const db = getDb();
    let org;
    let user;
    db.exec('BEGIN IMMEDIATE;');
    try {
      org = organizationRepository.create({
        id: generateId('org'),
        name: company_name,
        slug,
        work_start_time: '09:00',
        work_end_time: '17:30',
        grace_minutes: 15,
        weekend_days: '0,6'
      });

      user = userRepository.create({
        id: generateId('usr'),
        org_id: org.id,
        full_name,
        email,
        password_hash: hashPassword(password),
        role: 'owner',
        permissions: ALL_PERMISSIONS,
        is_active: 1
      });
      db.exec('COMMIT;');
    } catch (err) {
      db.exec('ROLLBACK;');
      throw err;
    }

    const session = createSessionForUser(user);
    return { token: session.token, expires_at: session.expires_at, user, organization: org };
  },

  login({ email, password, slug = '' }) {
    const cleanEmail = String(email || '').trim().toLowerCase();
    const cleanPass = String(password || '');
    const cleanSlug = String(slug || '').trim().toLowerCase();

    if (!cleanEmail || !cleanPass) {
      throw new AppError(400, 'Email and password are required.');
    }

    const userWithSecret = userRepository.findByEmail(cleanEmail, { includeSecret: true });
    if (!userWithSecret || !verifyPassword(cleanPass, userWithSecret.password_hash)) {
      throw new AppError(401, 'Invalid email or password.');
    }

    if (!userWithSecret.is_active) {
      throw new AppError(403, 'Your account has been disabled. Contact your admin.');
    }

    const org = organizationRepository.findById(userWithSecret.org_id);
    if (!org || org.status !== 'active') {
      throw new AppError(403, 'Your organization is currently suspended.');
    }

    // Optional slug check when user logs in via a specific org slug
    if (cleanSlug && org.slug.toLowerCase() !== cleanSlug) {
      throw new AppError(401, 'Invalid credentials for the specified organization slug.');
    }

    const { password_hash: _omit, ...safeUser } = userWithSecret;
    const session = createSessionForUser(safeUser);
    return { token: session.token, expires_at: session.expires_at, user: safeUser, organization: org };
  },

  logout(sessionId) {
    if (sessionId) sessionRepository.deleteById(sessionId);
    return { logged_out: true };
  },

  createHandoff,
  consumeHandoff,

  getCurrentContext(orgId, user) {
    const organization = organizationRepository.findById(orgId);
    return { user, organization };
  }
};

module.exports = authService;
