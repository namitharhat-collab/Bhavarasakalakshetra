const crypto = require('crypto');
const { getDb } = require('../db/database');

const SESSION_TTL_MS = 24 * 60 * 60 * 1000;

function hashPassword(password) {
  const salt = crypto.randomBytes(16).toString('hex');
  const derived = crypto.scryptSync(password, salt, 64).toString('hex');
  return `${salt}:${derived}`;
}

function verifyPassword(password, storedHash) {
  const parts = String(storedHash || '').split(':');
  if (parts.length !== 2) return false;
  const [salt, keyHex] = parts;
  const keyBuf = Buffer.from(keyHex, 'hex');
  const derivedBuf = crypto.scryptSync(password, salt, 64);
  if (keyBuf.length !== derivedBuf.length) return false;
  return crypto.timingSafeEqual(keyBuf, derivedBuf);
}

function hashToken(rawToken) {
  return crypto.createHash('sha256').update(String(rawToken)).digest('hex');
}

function bootstrapAdminIfEmpty() {
  const db = getDb();
  const countRow = db.prepare('SELECT COUNT(*) AS cnt FROM admin_users').get();
  if (countRow && countRow.cnt > 0) return false;

  const username = (process.env.ADMIN_USERNAME || 'admin').trim().toLowerCase();
  const email = (process.env.ADMIN_EMAIL || 'admin@bhavarasakalakshetra.in').trim().toLowerCase();
  const displayName = (process.env.ADMIN_DISPLAY_NAME || 'Bhavarasa Admin').trim();
  const initialPassword = process.env.ADMIN_PASSWORD;

  if (!initialPassword || initialPassword.length < 8) {
    console.warn('[auth] No ADMIN_PASSWORD (>= 8 chars) configured; run `npm run setup-admin` to create an admin account.');
    return false;
  }

  const now = new Date().toISOString();
  db.prepare(`
    INSERT INTO admin_users (username, email, display_name, role, password_hash, created_at, updated_at)
    VALUES (?, ?, ?, 'admin', ?, ?, ?)
  `).run(username, email, displayName, hashPassword(initialPassword), now, now);

  console.log(`[auth] Bootstrapped initial admin account (${username} / ${email}).`);
  return true;
}

function authenticateAdmin(identifier, password) {
  const db = getDb();
  const cleanId = String(identifier || '').trim().toLowerCase();
  if (!cleanId || !password) return null;

  const user = db.prepare(`
    SELECT id, username, email, display_name, role, password_hash
    FROM admin_users
    WHERE lower(username) = ? OR lower(email) = ?
    LIMIT 1
  `).get(cleanId, cleanId);

  if (!user || !verifyPassword(password, user.password_hash)) {
    return null;
  }

  return {
    id: user.id,
    username: user.username,
    email: user.email,
    displayName: user.display_name,
    role: user.role,
  };
}

function createSession(userId) {
  const db = getDb();
  const rawToken = crypto.randomBytes(32).toString('hex');
  const tokenHash = hashToken(rawToken);
  const now = new Date();
  const expires = new Date(now.getTime() + SESSION_TTL_MS);

  // Clean expired sessions opportunistically
  db.prepare('DELETE FROM admin_sessions WHERE expires_at <= ?').run(now.toISOString());

  db.prepare(`
    INSERT INTO admin_sessions (token_hash, user_id, expires_at, created_at)
    VALUES (?, ?, ?, ?)
  `).run(tokenHash, userId, expires.toISOString(), now.toISOString());

  return { rawToken, expiresAt: expires };
}

function getSessionUser(rawToken) {
  if (!rawToken) return null;
  const db = getDb();
  const tokenHash = hashToken(rawToken);
  const now = new Date().toISOString();

  const row = db.prepare(`
    SELECT u.id, u.username, u.email, u.display_name, u.role, s.expires_at
    FROM admin_sessions s
    JOIN admin_users u ON u.id = s.user_id
    WHERE s.token_hash = ? AND s.expires_at > ?
    LIMIT 1
  `).get(tokenHash, now);

  if (!row) return null;
  return {
    id: row.id,
    username: row.username,
    email: row.email,
    displayName: row.display_name,
    role: row.role,
  };
}

function revokeSession(rawToken) {
  if (!rawToken) return;
  const db = getDb();
  db.prepare('DELETE FROM admin_sessions WHERE token_hash = ?').run(hashToken(rawToken));
}

function changeAdminPassword(userId, currentPassword, newPassword) {
  const db = getDb();
  if (!newPassword || String(newPassword).length < 8) {
    return { ok: false, error: 'New password must be at least 8 characters long.' };
  }

  const user = db.prepare('SELECT id, password_hash FROM admin_users WHERE id = ?').get(userId);
  if (!user || !verifyPassword(currentPassword, user.password_hash)) {
    return { ok: false, error: 'Current password is incorrect.' };
  }

  const now = new Date().toISOString();
  db.prepare('UPDATE admin_users SET password_hash = ?, updated_at = ? WHERE id = ?')
    .run(hashPassword(newPassword), now, userId);

  return { ok: true };
}

module.exports = {
  hashPassword,
  verifyPassword,
  bootstrapAdminIfEmpty,
  authenticateAdmin,
  createSession,
  getSessionUser,
  revokeSession,
  changeAdminPassword,
};
