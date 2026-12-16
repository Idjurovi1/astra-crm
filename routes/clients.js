const express = require('express');
const db = require('../db');
const { validator, orNull } = require('../middleware/validate');

const router = express.Router();

function validateClient(body, partial = false) {
  const v = validator(body);
  if (!partial || body.name !== undefined) v.required('name');
  return v.string('name', 150).string('contact', 150).email('email').string('phone', 50).string('notes', 5000).errors;
}

// GET /clients?q=search – with project count and unpaid invoice balance
router.get('/', async (req, res, next) => {
  try {
    const q = req.query.q ? `%${req.query.q}%` : null;
    const { rows } = await db.query(
      `SELECT c.*,
              (SELECT COUNT(*)::int FROM projects p WHERE p.client_id = c.id AND p.status IN ('lead', 'active')) AS open_projects,
              (SELECT COALESCE(SUM(t.total), 0) FROM invoices i JOIN invoice_totals t ON t.invoice_id = i.id
                WHERE i.client_id = c.id AND i.status = 'sent') AS outstanding
       FROM clients c
       WHERE c.user_id = $1 AND ($2::text IS NULL OR c.name ILIKE $2 OR c.contact ILIKE $2 OR c.email ILIKE $2)
       ORDER BY c.name`,
      [req.userId, q]
    );
    res.json(rows);
  } catch (err) {
    next(err);
  }
});

// GET /clients/:id – with its projects and invoices
router.get('/:id', async (req, res, next) => {
  try {
    const { rows } = await db.query('SELECT * FROM clients WHERE id = $1 AND user_id = $2', [req.params.id, req.userId]);
    if (!rows.length) return res.status(404).json({ error: 'Client not found' });
    const [projects, invoices] = await Promise.all([
      db.query('SELECT * FROM projects WHERE client_id = $1 ORDER BY created_at DESC', [req.params.id]),
      db.query(
        `SELECT i.*, t.total FROM invoices i JOIN invoice_totals t ON t.invoice_id = i.id
         WHERE i.client_id = $1 ORDER BY i.issue_date DESC, i.id DESC`,
        [req.params.id]
      ),
    ]);
    res.json({ ...rows[0], projects: projects.rows, invoices: invoices.rows });
  } catch (err) {
    next(err);
  }
});

router.post('/', async (req, res, next) => {
  try {
    const errors = validateClient(req.body);
    if (errors.length) return res.status(400).json({ errors });
    const { name, contact, email, phone, notes } = req.body;
    const { rows } = await db.query(
      `INSERT INTO clients (user_id, name, contact, email, phone, notes)
       VALUES ($1, $2, $3, $4, $5, $6) RETURNING *`,
      [req.userId, name.trim(), orNull(contact), orNull(email), orNull(phone), orNull(notes)]
    );
    res.status(201).json(rows[0]);
  } catch (err) {
    next(err);
  }
});

router.put('/:id', async (req, res, next) => {
  try {
    const errors = validateClient(req.body, true);
    if (errors.length) return res.status(400).json({ errors });
    const fields = ['name', 'contact', 'email', 'phone', 'notes'].filter((f) => req.body[f] !== undefined);
    if (!fields.length) return res.status(400).json({ errors: ['nothing to update'] });
    const sets = fields.map((f, i) => `${f} = $${i + 3}`).join(', ');
    const { rows } = await db.query(
      `UPDATE clients SET ${sets} WHERE id = $1 AND user_id = $2 RETURNING *`,
      [req.params.id, req.userId, ...fields.map((f) => orNull(req.body[f]))]
    );
    if (!rows.length) return res.status(404).json({ error: 'Client not found' });
    res.json(rows[0]);
  } catch (err) {
    next(err);
  }
});

router.delete('/:id', async (req, res, next) => {
  try {
    const { rowCount } = await db.query('DELETE FROM clients WHERE id = $1 AND user_id = $2', [req.params.id, req.userId]);
    if (!rowCount) return res.status(404).json({ error: 'Client not found' });
    res.status(204).end();
  } catch (err) {
    next(err);
  }
});

module.exports = router;
