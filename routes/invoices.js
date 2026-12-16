const express = require('express');
const db = require('../db');
const { validator, orNull } = require('../middleware/validate');

const router = express.Router();

// Allowed status changes: a draft is sent, a sent invoice is paid (or pulled back to draft)
const TRANSITIONS = { draft: ['sent'], sent: ['paid', 'draft'], paid: [] };

const SELECT_WITH_TOTAL = `
  SELECT i.*, t.total, c.name AS client_name,
         (i.status = 'sent' AND i.due_date < CURRENT_DATE) AS overdue
  FROM invoices i
  JOIN invoice_totals t ON t.invoice_id = i.id
  JOIN clients c ON c.id = i.client_id`;

function validateItems(items, errors) {
  if (!Array.isArray(items) || items.length === 0) return errors.push('at least one item is required');
  items.forEach((item, n) => {
    const v = validator(item || {})
      .required('description', `item ${n + 1} description`)
      .string('description', 255, `item ${n + 1} description`)
      .required('quantity', `item ${n + 1} quantity`)
      .required('unit_price', `item ${n + 1} unit price`)
      .number('unit_price', { label: `item ${n + 1} unit price` });
    if (item?.quantity !== undefined && !(Number(item.quantity) > 0)) v.errors.push(`item ${n + 1} quantity must be > 0`);
    errors.push(...v.errors);
  });
}

async function nextInvoiceNumber(client, userId, issueDate) {
  const year = String(issueDate || new Date().toISOString()).slice(0, 4);
  const { rows } = await client.query(
    `SELECT COALESCE(MAX(SPLIT_PART(number, '-', 2)::int), 0) + 1 AS n
     FROM invoices WHERE user_id = $1 AND number ~ ('^' || $2 || '-[0-9]+$')`,
    [userId, year]
  );
  return `${year}-${String(rows[0].n).padStart(3, '0')}`;
}

async function insertItems(client, invoiceId, items) {
  for (const item of items) {
    await client.query('INSERT INTO invoice_items (invoice_id, description, quantity, unit_price) VALUES ($1, $2, $3, $4)', [
      invoiceId,
      item.description.trim(),
      item.quantity,
      item.unit_price,
    ]);
  }
}

async function loadInvoice(id, userId) {
  const { rows } = await db.query(`${SELECT_WITH_TOTAL} WHERE i.id = $1 AND i.user_id = $2`, [id, userId]);
  if (!rows.length) return null;
  const items = await db.query(
    `SELECT id, description, quantity, unit_price, (quantity * unit_price)::NUMERIC(12, 2) AS amount
     FROM invoice_items WHERE invoice_id = $1 ORDER BY id`,
    [id]
  );
  return { ...rows[0], items: items.rows };
}

// GET /invoices?status=sent&overdue=true
router.get('/', async (req, res, next) => {
  try {
    const { status = null } = req.query;
    const overdueOnly = req.query.overdue === 'true';
    const { rows } = await db.query(
      `${SELECT_WITH_TOTAL}
       WHERE i.user_id = $1 AND ($2::text IS NULL OR i.status = $2)
         AND (NOT $3 OR (i.status = 'sent' AND i.due_date < CURRENT_DATE))
       ORDER BY i.issue_date DESC, i.id DESC`,
      [req.userId, status, overdueOnly]
    );
    res.json(rows);
  } catch (err) {
    next(err);
  }
});

router.get('/:id', async (req, res, next) => {
  try {
    const invoice = await loadInvoice(req.params.id, req.userId);
    if (!invoice) return res.status(404).json({ error: 'Invoice not found' });
    res.json(invoice);
  } catch (err) {
    next(err);
  }
});

// POST /invoices { client_id, project_id?, number?, issue_date?, due_date, items: [{description, quantity, unit_price}] }
router.post('/', async (req, res, next) => {
  try {
    const v = validator(req.body)
      .required('client_id', 'client')
      .required('due_date', 'due date')
      .date('issue_date', 'issue date')
      .date('due_date', 'due date')
      .string('number', 30);
    validateItems(req.body.items, v.errors);
    const issue = req.body.issue_date || new Date().toISOString().slice(0, 10);
    if (req.body.due_date && req.body.due_date < issue) v.errors.push('due date cannot be before the issue date');
    if (v.errors.length) return res.status(400).json({ errors: v.errors });

    const created = await db.transaction(async (client) => {
      const owner = await client.query('SELECT 1 FROM clients WHERE id = $1 AND user_id = $2', [req.body.client_id, req.userId]);
      if (!owner.rowCount) return { error: 'client not found' };
      if (req.body.project_id) {
        const proj = await client.query('SELECT 1 FROM projects WHERE id = $1 AND user_id = $2 AND client_id = $3', [
          req.body.project_id,
          req.userId,
          req.body.client_id,
        ]);
        if (!proj.rowCount) return { error: 'project not found for this client' };
      }
      const number = req.body.number?.trim() || (await nextInvoiceNumber(client, req.userId, issue));
      const { rows } = await client.query(
        `INSERT INTO invoices (user_id, client_id, project_id, number, issue_date, due_date)
         VALUES ($1, $2, $3, $4, $5, $6) RETURNING id`,
        [req.userId, req.body.client_id, orNull(req.body.project_id), number, issue, req.body.due_date]
      );
      await insertItems(client, rows[0].id, req.body.items);
      return { id: rows[0].id };
    });
    if (created.error) return res.status(400).json({ errors: [created.error] });
    res.status(201).json(await loadInvoice(created.id, req.userId));
  } catch (err) {
    if (err.code === '23505') return res.status(409).json({ error: 'An invoice with this number already exists' });
    next(err);
  }
});

// PUT /invoices/:id – change status, or (drafts only) dates and items
router.put('/:id', async (req, res, next) => {
  try {
    const current = await loadInvoice(req.params.id, req.userId);
    if (!current) return res.status(404).json({ error: 'Invoice not found' });

    const v = validator(req.body).oneOf('status', ['draft', 'sent', 'paid']).date('issue_date').date('due_date');
    if (req.body.items !== undefined) validateItems(req.body.items, v.errors);
    const editsContent = ['items', 'issue_date', 'due_date'].some((f) => req.body[f] !== undefined);
    if (editsContent && current.status !== 'draft') v.errors.push('only draft invoices can be edited');
    const nextStatus = req.body.status;
    if (nextStatus && nextStatus !== current.status && !TRANSITIONS[current.status].includes(nextStatus)) {
      v.errors.push(`cannot change status from ${current.status} to ${nextStatus}`);
    }
    if (v.errors.length) return res.status(400).json({ errors: v.errors });

    await db.transaction(async (client) => {
      if (req.body.issue_date || req.body.due_date) {
        await client.query(
          'UPDATE invoices SET issue_date = COALESCE($2, issue_date), due_date = COALESCE($3, due_date) WHERE id = $1',
          [current.id, orNull(req.body.issue_date), orNull(req.body.due_date)]
        );
      }
      if (req.body.items) {
        await client.query('DELETE FROM invoice_items WHERE invoice_id = $1', [current.id]);
        await insertItems(client, current.id, req.body.items);
      }
      if (nextStatus && nextStatus !== current.status) {
        await client.query(
          `UPDATE invoices SET status = $2::varchar, paid_at = CASE WHEN $2::varchar = 'paid' THEN CURRENT_DATE ELSE NULL END WHERE id = $1`,
          [current.id, nextStatus]
        );
      }
    });
    res.json(await loadInvoice(current.id, req.userId));
  } catch (err) {
    if (err.code === '23514') return res.status(400).json({ errors: ['due date cannot be before the issue date'] });
    next(err);
  }
});

router.delete('/:id', async (req, res, next) => {
  try {
    const { rows } = await db.query('SELECT status FROM invoices WHERE id = $1 AND user_id = $2', [req.params.id, req.userId]);
    if (!rows.length) return res.status(404).json({ error: 'Invoice not found' });
    if (rows[0].status !== 'draft') return res.status(409).json({ error: 'Only draft invoices can be deleted' });
    await db.query('DELETE FROM invoices WHERE id = $1', [req.params.id]);
    res.status(204).end();
  } catch (err) {
    next(err);
  }
});

module.exports = router;
