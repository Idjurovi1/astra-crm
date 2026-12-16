const express = require('express');
const bcrypt = require('bcrypt');
const { rateLimit } = require('express-rate-limit');
const db = require('../db');
const { validator } = require('../middleware/validate');

const router = express.Router();
const PUBLIC_FIELDS = 'id, email, name, company, created_at';

// Slow down password guessing: 10 attempts per 15 minutes per IP
const loginLimiter = rateLimit({
  windowMs: 15 * 60 * 1000,
  limit: process.env.NODE_ENV === 'test' ? 1000 : 10,
  standardHeaders: true,
  legacyHeaders: false,
  message: { error: 'Too many login attempts, please try again later' },
});

// Start a fresh session id on login to prevent session fixation
function startSession(req, userId) {
  return new Promise((resolve, reject) => {
    req.session.regenerate((err) => {
      if (err) return reject(err);
      req.session.userId = userId;
      req.session.save((saveErr) => (saveErr ? reject(saveErr) : resolve()));
    });
  });
}

router.post('/register', async (req, res, next) => {
  try {
    const v = validator(req.body)
      .required('name').string('name', 100)
      .required('email').email('email')
      .required('password')
      .string('company', 150);
    if (req.body.password && String(req.body.password).length < 8) v.errors.push('password must be at least 8 characters');
    if (v.errors.length) return res.status(400).json({ errors: v.errors });

    const email = req.body.email.trim().toLowerCase();
    const hash = await bcrypt.hash(req.body.password, 10);
    const { rows } = await db.query(
      `INSERT INTO users (email, password_hash, name, company) VALUES ($1, $2, $3, $4)
       ON CONFLICT (email) DO NOTHING RETURNING ${PUBLIC_FIELDS}`,
      [email, hash, req.body.name.trim(), req.body.company?.trim() || null]
    );
    if (!rows.length) return res.status(409).json({ error: 'Email is already registered' });
    await startSession(req, rows[0].id);
    res.status(201).json(rows[0]);
  } catch (err) {
    next(err);
  }
});

router.post('/login', loginLimiter, async (req, res, next) => {
  try {
    const { email = '', password = '' } = req.body;
    const { rows } = await db.query('SELECT * FROM users WHERE email = $1', [String(email).trim().toLowerCase()]);
    const user = rows[0];
    // Same message for unknown email and wrong password, so emails cannot be probed
    if (!user || !(await bcrypt.compare(String(password), user.password_hash))) {
      return res.status(401).json({ error: 'Incorrect email or password' });
    }
    await startSession(req, user.id);
    const { password_hash, ...publicUser } = user;
    res.json(publicUser);
  } catch (err) {
    next(err);
  }
});

router.post('/logout', (req, res, next) => {
  req.session.destroy((err) => {
    if (err) return next(err);
    res.clearCookie('astra.sid');
    res.json({ message: 'Logged out' });
  });
});

router.get('/me', async (req, res, next) => {
  try {
    if (!req.session.userId) return res.status(401).json({ error: 'Not logged in' });
    const { rows } = await db.query(`SELECT ${PUBLIC_FIELDS} FROM users WHERE id = $1`, [req.session.userId]);
    if (!rows.length) return res.status(401).json({ error: 'Not logged in' });
    res.json(rows[0]);
  } catch (err) {
    next(err);
  }
});

module.exports = router;
