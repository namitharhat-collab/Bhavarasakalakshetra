const express = require('express');
const { NODE_ENV } = require('../config/env');
const {
  authenticateAdmin,
  createSession,
  revokeSession,
  changeAdminPassword,
} = require('../services/authService');
const { SESSION_COOKIE_NAME, requireAdminApi } = require('../middleware/auth');
const { createRateLimiter } = require('../middleware/rateLimit');

const router = express.Router();
const loginLimiter = createRateLimiter({ windowMs: 15 * 60 * 1000, max: 25 });

function setSessionCookie(res, rawToken, expiresAt) {
  res.cookie(SESSION_COOKIE_NAME, rawToken, {
    httpOnly: true,
    sameSite: 'lax',
    secure: NODE_ENV === 'production',
    expires: expiresAt,
    path: '/',
  });
}

router.post('/login', loginLimiter, (req, res) => {
  const { identifier, password } = req.body || {};
  if (!identifier || !password) {
    return res.status(400).json({ ok: false, error: 'Email/username and password are required.' });
  }

  const user = authenticateAdmin(identifier, password);
  if (!user) {
    return res.status(401).json({ ok: false, error: 'Invalid credentials. Please try again.' });
  }

  const session = createSession(user.id);
  setSessionCookie(res, session.rawToken, session.expiresAt);

  return res.json({ ok: true, user });
});

router.post('/logout', (req, res) => {
  const cookieHeader = req.headers.cookie || '';
  const match = cookieHeader.split(';').map((s) => s.trim()).find((s) => s.startsWith(`${SESSION_COOKIE_NAME}=`));
  if (match) {
    const rawToken = decodeURIComponent(match.slice(SESSION_COOKIE_NAME.length + 1));
    revokeSession(rawToken);
  }

  res.clearCookie(SESSION_COOKIE_NAME, { path: '/' });
  return res.json({ ok: true });
});

router.get('/me', requireAdminApi, (req, res) => {
  return res.json({ ok: true, user: req.adminUser });
});

router.post('/change-password', requireAdminApi, (req, res) => {
  const { currentPassword, newPassword } = req.body || {};
  const result = changeAdminPassword(req.adminUser.id, currentPassword, newPassword);
  if (!result.ok) {
    return res.status(400).json(result);
  }
  return res.json({ ok: true, message: 'Password updated successfully.' });
});

module.exports = router;
