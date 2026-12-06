const path = require('path');
const express = require('express');
const { ROOT_DIR, PORT } = require('./config/env');
const { getDb } = require('./db/database');
const { bootstrapAdminIfEmpty } = require('./services/authService');
const { attachAdminUser, requireAdminPage } = require('./middleware/auth');
const publicLeadsRouter = require('./routes/publicLeads');
const adminAuthRouter = require('./routes/adminAuth');
const adminLeadsRouter = require('./routes/adminLeads');

// Initialize SQLite database and bootstrap initial admin if needed
getDb();
bootstrapAdminIfEmpty();

const app = express();
app.disable('x-powered-by');
app.set('trust proxy', 1);

// Basic security headers
app.use((req, res, next) => {
  res.setHeader('X-Content-Type-Options', 'nosniff');
  res.setHeader('X-Frame-Options', 'SAMEORIGIN');
  res.setHeader('Referrer-Policy', 'strict-origin-when-cross-origin');
  next();
});

app.use(express.json({ limit: '64kb' }));
app.use(express.urlencoded({ extended: false, limit: '64kb' }));

// Public & Admin APIs
app.use('/api', publicLeadsRouter);
app.use('/api/admin', adminAuthRouter);
app.use('/api/admin', adminLeadsRouter);

// Admin Login Route (redirects to /admin if already authenticated)
app.get('/admin/login', (req, res) => {
  const user = attachAdminUser(req);
  if (user) {
    return res.redirect(302, '/admin');
  }
  res.setHeader('Cache-Control', 'no-store');
  return res.sendFile(path.join(ROOT_DIR, 'admin', 'login.html'));
});

// Allow public admin login assets only
app.use('/admin/css', express.static(path.join(ROOT_DIR, 'admin', 'css')));

// Protected Admin UI routes (unauthenticated requests redirect to /admin/login)
app.get(['/admin', '/admin/', '/admin/index.html'], requireAdminPage, (req, res) => {
  res.setHeader('Cache-Control', 'no-store');
  return res.sendFile(path.join(ROOT_DIR, 'admin', 'index.html'));
});

app.get('/admin/js/admin.js', requireAdminPage, (req, res) => {
  res.setHeader('Cache-Control', 'no-store');
  return res.sendFile(path.join(ROOT_DIR, 'admin', 'js', 'admin.js'));
});

// Block direct unauthenticated access to any other files inside /admin, /server, /data, /.env
app.use(['/admin', '/server', '/data', '/.env', '/.env.example', '/package.json', '/package-lock.json'], (req, res) => {
  return res.status(404).send('Not found');
});

// Public Static Assets
app.use('/css', express.static(path.join(ROOT_DIR, 'css')));
app.use('/js', express.static(path.join(ROOT_DIR, 'js')));
app.use('/media', express.static(path.join(ROOT_DIR, 'media'), { maxAge: '7d' }));

// Clean Public HTML Pages
const publicPages = [
  'index',
  'about',
  'programs',
  'founder',
  'methodology',
  'admissions',
  'gallery',
  'contact',
];

app.get('/', (req, res) => {
  return res.sendFile(path.join(ROOT_DIR, 'index.html'));
});

for (const page of publicPages) {
  app.get([`/${page}`, `/${page}.html`], (req, res) => {
    return res.sendFile(path.join(ROOT_DIR, `${page}.html`));
  });
}

app.use((req, res) => {
  res.status(404).sendFile(path.join(ROOT_DIR, 'index.html'));
});

if (require.main === module) {
  app.listen(PORT, '127.0.0.1', () => {
    console.log(`Bhavarasa Kalakshetra server listening at http://127.0.0.1:${PORT}`);
  });
}

module.exports = app;
