const { BASE_DOMAIN } = require('../config');
const organizationRepository = require('../repositories/organizationRepository');

const RESERVED_SUBDOMAINS = new Set(['www', 'api', 'app', 'admin']);

function stripPort(hostHeader) {
  if (!hostHeader || typeof hostHeader !== 'string') return '';
  const trimmed = hostHeader.trim().toLowerCase();
  if (trimmed.startsWith('[')) {
    const end = trimmed.indexOf(']');
    return end !== -1 ? trimmed.slice(0, end + 1) : trimmed;
  }
  return trimmed.split(':')[0];
}

function isIpAddress(hostname) {
  return /^\d{1,3}(\.\d{1,3}){3}$/.test(hostname) || hostname.startsWith('[');
}

function extractSubdomain(hostHeader, baseDomain = BASE_DOMAIN) {
  const hostname = stripPort(hostHeader);
  if (!hostname || hostname === baseDomain || hostname === 'localhost' || isIpAddress(hostname)) {
    return null;
  }

  const suffix = `.${baseDomain}`;
  if (hostname.endsWith(suffix)) {
    const sub = hostname.slice(0, -suffix.length);
    if (!sub || sub.includes('.') || RESERVED_SUBDOMAINS.has(sub)) return null;
    return sub;
  }

  // Also support *.localhost during local dev even if BASE_DOMAIN is customized
  if (hostname.endsWith('.localhost')) {
    const sub = hostname.slice(0, -'.localhost'.length);
    if (!sub || sub.includes('.') || RESERVED_SUBDOMAINS.has(sub)) return null;
    return sub;
  }

  return null;
}

function resolveTenant(req, _res, next) {
  const slug = extractSubdomain(req.headers.host);
  req.tenantSlug = slug;
  req.tenantOrg = null;
  req.tenantNotFound = false;

  if (!slug) {
    return next();
  }

  const org = organizationRepository.findBySlug(slug);
  if (!org) {
    req.tenantNotFound = true;
    return next();
  }

  req.tenantOrg = org;
  return next();
}

function buildWorkspaceUrl(req, slug) {
  const protocol = req.headers['x-forwarded-proto'] || req.protocol || 'http';
  const hostHeader = String(req.headers.host || `${BASE_DOMAIN}`);
  const portMatch = hostHeader.match(/:(\d+)$/);
  const portPart = portMatch ? `:${portMatch[1]}` : '';
  const hostname = stripPort(hostHeader);

  let targetBase = BASE_DOMAIN;
  if (hostname.endsWith('.localhost') || hostname === 'localhost' || isIpAddress(hostname)) {
    targetBase = 'localhost';
  }

  return `${protocol}://${slug}.${targetBase}${portPart}`;
}

function buildRootUrl(req) {
  const protocol = req.headers['x-forwarded-proto'] || req.protocol || 'http';
  const hostHeader = String(req.headers.host || `${BASE_DOMAIN}`);
  const portMatch = hostHeader.match(/:(\d+)$/);
  const portPart = portMatch ? `:${portMatch[1]}` : '';
  const hostname = stripPort(hostHeader);

  const targetBase = hostname.endsWith('.localhost') || hostname === 'localhost' || isIpAddress(hostname)
    ? 'localhost'
    : BASE_DOMAIN;

  return `${protocol}://${targetBase}${portPart}`;
}

module.exports = {
  extractSubdomain,
  resolveTenant,
  buildWorkspaceUrl,
  buildRootUrl
};
