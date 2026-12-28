const { SESSION_COOKIE_NAME } = require('../config');
const sessionRepository = require('../repositories/sessionRepository');
const { hashToken } = require('../utils/cryptoUtils');
const { normalizePermissions, hasPermission, hasAnyPermission } = require('../utils/permissions');
const { AppError } = require('./errorHandler');

function parseCookies(header) {
  const cookies = {};
  if (!header || typeof header !== 'string') return cookies;
  header.split(';').forEach((part) => {
    const idx = part.indexOf('=');
    if (idx === -1) return;
    const key = part.slice(0, idx).trim();
    const val = decodeURIComponent(part.slice(idx + 1).trim());
    cookies[key] = val;
  });
  return cookies;
}

function extractToken(req) {
  const authHeader = req.headers.authorization;
  if (authHeader && authHeader.startsWith('Bearer ')) {
    return authHeader.slice(7).trim();
  }
  const cookies = parseCookies(req.headers.cookie);
  return cookies[SESSION_COOKIE_NAME] || null;
}

function requireAuth(req, _res, next) {
  const rawToken = extractToken(req);
  if (!rawToken) {
    return next(new AppError(401, 'Authentication required.'));
  }

  const sessionId = hashToken(rawToken);
  const session = sessionRepository.findById(sessionId);

  if (!session) {
    return next(new AppError(401, 'Invalid or expired session.'));
  }

  if (new Date(session.expires_at).getTime() <= Date.now()) {
    sessionRepository.deleteById(sessionId);
    return next(new AppError(401, 'Session expired. Please sign in again.'));
  }

  if (!session.is_active) {
    sessionRepository.deleteById(sessionId);
    return next(new AppError(403, 'Your user account has been disabled.'));
  }

  if (session.org_status !== 'active') {
    return next(new AppError(403, 'Your organization is currently suspended.'));
  }

  // Strict subdomain-to-session isolation
  if (req.tenantNotFound) {
    return next(new AppError(404, `Organization "${req.tenantSlug}" not found.`));
  }
  if (req.tenantSlug && session.org_slug.toLowerCase() !== req.tenantSlug.toLowerCase()) {
    return next(new AppError(403, 'Session belongs to a different organization workspace.'));
  }

  req.sessionId = sessionId;
  req.orgId = session.org_id;
  req.organization = {
    id: session.org_id,
    name: session.org_name,
    slug: session.org_slug,
    status: session.org_status
  };
  req.user = {
    id: session.user_id,
    org_id: session.org_id,
    full_name: session.full_name,
    email: session.email,
    role: session.role,
    permissions: normalizePermissions(session.role, session.permissions)
  };

  next();
}

function requirePermission(permission) {
  return (req, _res, next) => {
    if (!req.user) {
      return next(new AppError(401, 'Authentication required.'));
    }
    if (!hasPermission(req.user, permission)) {
      return next(new AppError(403, `Access denied: missing "${permission}" permission.`));
    }
    next();
  };
}

function requireAnyPermission(permissions) {
  return (req, _res, next) => {
    if (!req.user) {
      return next(new AppError(401, 'Authentication required.'));
    }
    if (!hasAnyPermission(req.user, permissions)) {
      return next(new AppError(403, `Access denied: requires one of [${permissions.join(', ')}].`));
    }
    next();
  };
}

module.exports = {
  parseCookies,
  extractToken,
  requireAuth,
  requirePermission,
  requireAnyPermission
};
