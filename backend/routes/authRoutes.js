const express = require('express');
const authService = require('../services/authService');
const { requireAuth } = require('../middleware/authMiddleware');
const { buildWorkspaceUrl, buildRootUrl } = require('../middleware/tenantMiddleware');
const { SESSION_COOKIE_NAME, SESSION_TTL_DAYS, IS_PRODUCTION } = require('../config');

const router = express.Router();

function setSessionCookie(res, token) {
  const maxAgeMs = SESSION_TTL_DAYS * 24 * 60 * 60 * 1000;
  res.cookie(SESSION_COOKIE_NAME, token, {
    httpOnly: true,
    sameSite: 'lax',
    secure: IS_PRODUCTION,
    maxAge: maxAgeMs,
    path: '/'
  });
}

function clearSessionCookie(res) {
  res.clearCookie(SESSION_COOKIE_NAME, {
    httpOnly: true,
    sameSite: 'lax',
    secure: IS_PRODUCTION,
    path: '/'
  });
}

// Public: resolves the current host subdomain into tenant context
router.get('/tenant', (req, res) => {
  const root_url = buildRootUrl(req);
  if (!req.tenantSlug) {
    return res.json({
      mode: 'root',
      slug: null,
      organization: null,
      root_url
    });
  }

  if (req.tenantNotFound || !req.tenantOrg) {
    return res.status(404).json({
      mode: 'tenant',
      slug: req.tenantSlug,
      not_found: true,
      error: `Organization "${req.tenantSlug}" not found.`,
      root_url
    });
  }

  return res.json({
    mode: 'tenant',
    slug: req.tenantSlug,
    organization: {
      id: req.tenantOrg.id,
      name: req.tenantOrg.name,
      slug: req.tenantOrg.slug,
      status: req.tenantOrg.status
    },
    workspace_url: buildWorkspaceUrl(req, req.tenantOrg.slug),
    root_url
  });
});

router.post('/register', (req, res) => {
  const result = authService.registerOrganization(req.body);
  const workspace_url = buildWorkspaceUrl(req, result.organization.slug);

  // If registering from root portal, hand off into the new tenant subdomain
  if (!req.tenantSlug) {
    const handoffToken = authService.createHandoff(result.user, result.organization);
    return res.status(201).json({
      user: result.user,
      organization: { ...result.organization, workspace_url },
      redirect_url: `${workspace_url}/#handoff=${encodeURIComponent(handoffToken)}`
    });
  }

  setSessionCookie(res, result.token);
  return res.status(201).json({
    user: result.user,
    organization: { ...result.organization, workspace_url }
  });
});

router.post('/login', (req, res) => {
  const body = { ...req.body };
  // Enforce subdomain slug strictly when logging in on a tenant subdomain
  if (req.tenantSlug) {
    body.slug = req.tenantSlug;
  }

  const result = authService.login(body);
  const workspace_url = buildWorkspaceUrl(req, result.organization.slug);

  // If logging in on root portal (localhost:3000 / 127.0.0.1:3000), hand off to <slug>.localhost:3000
  if (!req.tenantSlug) {
    const handoffToken = authService.createHandoff(result.user, result.organization);
    return res.json({
      user: result.user,
      organization: { ...result.organization, workspace_url },
      redirect_url: `${workspace_url}/#handoff=${encodeURIComponent(handoffToken)}`
    });
  }

  setSessionCookie(res, result.token);
  return res.json({
    user: result.user,
    organization: { ...result.organization, workspace_url }
  });
});

// Exchanges a single-use handoff token for an HttpOnly cookie scoped to this tenant subdomain
router.post('/handoff', (req, res) => {
  const result = authService.consumeHandoff(req.body.token, req.tenantSlug || null);
  setSessionCookie(res, result.token);
  const workspace_url = buildWorkspaceUrl(req, result.organization.slug);
  res.json({
    user: result.user,
    organization: { ...result.organization, workspace_url }
  });
});

router.post('/logout', requireAuth, (req, res) => {
  authService.logout(req.sessionId);
  clearSessionCookie(res);
  res.json({ logged_out: true });
});

router.get('/me', requireAuth, (req, res) => {
  const ctx = authService.getCurrentContext(req.orgId, req.user);
  res.json({
    user: ctx.user,
    organization: {
      ...ctx.organization,
      workspace_url: buildWorkspaceUrl(req, ctx.organization.slug)
    }
  });
});

module.exports = router;
