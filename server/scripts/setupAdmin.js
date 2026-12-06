require('../config/env');
const { getDb } = require('../db/database');
const { hashPassword } = require('../services/authService');

const username = (process.argv[2] || process.env.ADMIN_USERNAME || 'admin').trim().toLowerCase();
const email = (process.argv[3] || process.env.ADMIN_EMAIL || 'admin@bhavarasakalakshetra.in').trim().toLowerCase();
const password = process.argv[4] || process.env.ADMIN_PASSWORD;
const displayName = (process.argv[5] || process.env.ADMIN_DISPLAY_NAME || 'Bhavarasa Admin').trim();

if (!password || password.length < 8) {
  console.error('Usage: node server/scripts/setupAdmin.js <username> <email> <password(>=8 chars)> [displayName]');
  process.exit(1);
}

const db = getDb();
const now = new Date().toISOString();
const existing = db.prepare('SELECT id FROM admin_users WHERE lower(username) = ? OR lower(email) = ?').get(username, email);

if (existing) {
  db.prepare(`
    UPDATE admin_users
    SET username = ?, email = ?, display_name = ?, password_hash = ?, updated_at = ?
    WHERE id = ?
  `).run(username, email, displayName, hashPassword(password), now, existing.id);
  console.log(`Updated admin user "${username}" (${email}).`);
} else {
  db.prepare(`
    INSERT INTO admin_users (username, email, display_name, role, password_hash, created_at, updated_at)
    VALUES (?, ?, ?, 'admin', ?, ?, ?)
  `).run(username, email, displayName, hashPassword(password), now, now);
  console.log(`Created admin user "${username}" (${email}).`);
}
