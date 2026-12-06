const { getSessionUser } = require('../services/authService');

const SESSION_COOKIE_NAME = 'bk_admin_session';

function parseCookies(cookieHeader) {
  const cookies = {};
  if (!cookieHeader) return cookies;
  for (const part of String(cookieHeader).split(';')) {
    const idx = part.indexOf('=');
    if (idx === -1) continue;
    const key = part.slice(0, idx).trim();
    const val = decodeURIComponent(part.slice(idx + 1).trim());
    cookies[key] = val;
  }
  return cookies;
}

function attachAdminUser(req) {
  const cookies = parseCookies(req.headers.cookie);
  const rawToken = cookies[SESSION_COOKIE_NAME];
  if (!rawToken) return null;
  const user = getSessionUser(rawToken);
  if (user) {
    req.adminUser = user;
    req.adminSessionToken = rawToken;
  }
  return user;
}

function requireAdminApi(req, res, next) {
  const user = attachAdminUser(req);
  if (!user) {
    return res.status(401).json({ ok: false, error: 'Authentication required.' });
  }
  return next();
}

function requireAdminPage(req, res, next) {
  const user = attachAdminUser(req);
  if (!user) {
    return res.redirect(302, '/admin/login');
  }
  return next();
}

module.exports = {
  SESSION_COOKIE_NAME,
  parseCookies,
  attachAdminUser,
  requireAdminApi,
  requireAdminPage,
};
