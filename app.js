require('dotenv').config({ quiet: true });
const express = require('express');
const helmet = require('helmet');
const session = require('express-session');
const PgSession = require('connect-pg-simple')(session);
const path = require('path');
const fs = require('fs');

const swaggerUi = require('swagger-ui-express');
const YAML = require('yamljs');

const db = require('./db');
const { requireAuth } = require('./middleware/auth');

const app = express();
const isProd = process.env.NODE_ENV === 'production';

// Behind Render's proxy: trust it so secure cookies work over HTTPS
if (isProd) app.set('trust proxy', 1);

app.use(helmet());
app.use(express.json({ limit: '100kb' }));
app.use((req, res, next) => {
  req.body ??= {}; // Express 5 leaves req.body undefined for requests without a body
  next();
});

// CSRF defence: browsers send an Origin header on cross-site requests; reject state-changing
// requests coming from another site (the session cookie is also SameSite=Lax)
app.use((req, res, next) => {
  const origin = req.headers.origin;
  if (['GET', 'HEAD', 'OPTIONS'].includes(req.method) || !origin) return next();
  try {
    if (new URL(origin).host === req.headers.host) return next();
  } catch {
    // malformed Origin header falls through to the 403
  }
  res.status(403).json({ error: 'Cross-site request blocked' });
});

app.use(
  session({
    name: 'astra.sid',
    store: new PgSession({ pool: db.pool, tableName: 'session' }),
    secret: process.env.SESSION_SECRET || 'dev-only-secret-change-me',
    resave: false,
    saveUninitialized: false,
    cookie: { httpOnly: true, sameSite: 'lax', secure: isProd, maxAge: 1000 * 60 * 60 * 24 * 7 },
  })
);

const api = express.Router();
api.get('/health', (req, res) => res.json({ ok: true }));
api.use('/auth', require('./routes/auth'));
api.use('/dashboard', requireAuth, require('./routes/dashboard'));
api.use('/clients', requireAuth, require('./routes/clients'));
api.use('/projects', requireAuth, require('./routes/projects'));
api.use('/tasks', requireAuth, require('./routes/tasks'));
api.use('/invoices', requireAuth, require('./routes/invoices'));
api.use((req, res) => res.status(404).json({ error: 'Not found' }));
// API documentation (Swagger UI)
app.use('/api/docs', swaggerUi.serve, swaggerUi.setup(YAML.load(path.join(__dirname, 'openapi.yaml'))));
app.use('/api', api);

// Serve the built React client and let it handle its own routes
const clientDist = path.join(__dirname, 'client', 'dist');
if (fs.existsSync(path.join(clientDist, 'index.html'))) {
  app.use(express.static(clientDist));
  app.get('/{*splat}', (req, res) => res.sendFile(path.join(clientDist, 'index.html')));
}

// eslint-disable-next-line no-unused-vars
app.use((err, req, res, next) => {
  if (err.code === '22P02') return res.status(400).json({ error: 'Invalid id or value' });
  if (err.type === 'entity.parse.failed') return res.status(400).json({ error: 'Invalid JSON' });
  console.error(err);
  res.status(500).json({ error: 'Internal server error' });
});

module.exports = app;
