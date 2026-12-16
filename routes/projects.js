const express = require('express');
const db = require('../db');
const { validator, orNull } = require('../middleware/validate');

const router = express.Router();
const STATUSES = ['lead', 'active', 'on_hold', 'done'];

function validateProject(body, partial = false) {
  const v = validator(body);
  if (!partial) v.required('client_id', 'client').required('name');
  else if (body.name !== undefined) v.required('name');
  return v.string('name', 150).oneOf('status', STATUSES).number('budget').date('due_date').errors;
}

const ownsClient = async (clientId, userId) =>
  (await db.query('SELECT 1 FROM clients WHERE id = $1 AND user_id = $2', [clientId, userId])).rowCount > 0;

// GET /projects?status=active&client_id=1 – with client name and task progress
router.get('/', async (req, res, next) => {
  try {
    const { status = null, client_id = null } = req.query;
    const { rows } = await db.query(
      `SELECT p.*, c.name AS client_name,
              COUNT(t.id)::int AS task_count,
              COUNT(t.id) FILTER (WHERE t.done)::int AS tasks_done
       FROM projects p
       JOIN clients c ON c.id = p.client_id
       LEFT JOIN tasks t ON t.project_id = p.id
       WHERE p.user_id = $1 AND ($2::text IS NULL OR p.status = $2) AND ($3::int IS NULL OR p.client_id = $3)
       GROUP BY p.id, c.name
       ORDER BY p.due_date NULLS LAST, p.id`,
      [req.userId, status, client_id]
    );
    res.json(rows);
  } catch (err) {
    next(err);
  }
});

router.get('/:id', async (req, res, next) => {
  try {
    const { rows } = await db.query(
      `SELECT p.*, c.name AS client_name FROM projects p JOIN clients c ON c.id = p.client_id
       WHERE p.id = $1 AND p.user_id = $2`,
      [req.params.id, req.userId]
    );
    if (!rows.length) return res.status(404).json({ error: 'Project not found' });
    const tasks = await db.query('SELECT * FROM tasks WHERE project_id = $1 ORDER BY done, due_date NULLS LAST, id', [
      req.params.id,
    ]);
    res.json({ ...rows[0], tasks: tasks.rows });
  } catch (err) {
    next(err);
  }
});

router.post('/', async (req, res, next) => {
  try {
    const errors = validateProject(req.body);
    if (errors.length) return res.status(400).json({ errors });
    if (!(await ownsClient(req.body.client_id, req.userId))) return res.status(400).json({ errors: ['client not found'] });
    const { client_id, name, status = 'lead', budget, due_date } = req.body;
    const { rows } = await db.query(
      `INSERT INTO projects (user_id, client_id, name, status, budget, due_date)
       VALUES ($1, $2, $3, $4, $5, $6) RETURNING *`,
      [req.userId, client_id, name.trim(), status, orNull(budget), orNull(due_date)]
    );
    res.status(201).json(rows[0]);
  } catch (err) {
    next(err);
  }
});

router.put('/:id', async (req, res, next) => {
  try {
    const errors = validateProject(req.body, true);
    if (errors.length) return res.status(400).json({ errors });
    if (req.body.client_id !== undefined && !(await ownsClient(req.body.client_id, req.userId))) {
      return res.status(400).json({ errors: ['client not found'] });
    }
    const fields = ['client_id', 'name', 'status', 'budget', 'due_date'].filter((f) => req.body[f] !== undefined);
    if (!fields.length) return res.status(400).json({ errors: ['nothing to update'] });
    const sets = fields.map((f, i) => `${f} = $${i + 3}`).join(', ');
    const { rows } = await db.query(`UPDATE projects SET ${sets} WHERE id = $1 AND user_id = $2 RETURNING *`, [
      req.params.id,
      req.userId,
      ...fields.map((f) => orNull(req.body[f])),
    ]);
    if (!rows.length) return res.status(404).json({ error: 'Project not found' });
    res.json(rows[0]);
  } catch (err) {
    next(err);
  }
});

router.delete('/:id', async (req, res, next) => {
  try {
    const { rowCount } = await db.query('DELETE FROM projects WHERE id = $1 AND user_id = $2', [req.params.id, req.userId]);
    if (!rowCount) return res.status(404).json({ error: 'Project not found' });
    res.status(204).end();
  } catch (err) {
    next(err);
  }
});

// POST /projects/:id/tasks
router.post('/:id/tasks', async (req, res, next) => {
  try {
    const errors = validator(req.body).required('title').string('title', 200).date('due_date').errors;
    if (errors.length) return res.status(400).json({ errors });
    const { rows } = await db.query(
      `INSERT INTO tasks (user_id, project_id, title, due_date)
       SELECT $1, p.id, $3, $4 FROM projects p WHERE p.id = $2 AND p.user_id = $1
       RETURNING *`,
      [req.userId, req.params.id, req.body.title.trim(), orNull(req.body.due_date)]
    );
    if (!rows.length) return res.status(404).json({ error: 'Project not found' });
    res.status(201).json(rows[0]);
  } catch (err) {
    next(err);
  }
});

module.exports = router;
