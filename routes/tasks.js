const express = require('express');
const db = require('../db');
const { validator, orNull } = require('../middleware/validate');

const router = express.Router();

// GET /tasks?open=true – the user's tasks across projects (for the dashboard / to-do view)
router.get('/', async (req, res, next) => {
  try {
    const { rows } = await db.query(
      `SELECT t.*, p.name AS project_name FROM tasks t JOIN projects p ON p.id = t.project_id
       WHERE t.user_id = $1 AND ($2::boolean IS NULL OR t.done = NOT $2)
       ORDER BY t.done, t.due_date NULLS LAST, t.id`,
      [req.userId, req.query.open === undefined ? null : req.query.open === 'true']
    );
    res.json(rows);
  } catch (err) {
    next(err);
  }
});

// PATCH /tasks/:id  { title?, done?, due_date? }
router.patch('/:id', async (req, res, next) => {
  try {
    const v = validator(req.body).string('title', 200).date('due_date');
    if (req.body.title !== undefined) v.required('title');
    if (req.body.done !== undefined && typeof req.body.done !== 'boolean') v.errors.push('done must be true or false');
    if (v.errors.length) return res.status(400).json({ errors: v.errors });
    const fields = ['title', 'done', 'due_date'].filter((f) => req.body[f] !== undefined);
    if (!fields.length) return res.status(400).json({ errors: ['nothing to update'] });
    const sets = fields.map((f, i) => `${f} = $${i + 3}`).join(', ');
    const { rows } = await db.query(`UPDATE tasks SET ${sets} WHERE id = $1 AND user_id = $2 RETURNING *`, [
      req.params.id,
      req.userId,
      ...fields.map((f) => (f === 'done' ? req.body.done : orNull(req.body[f]))),
    ]);
    if (!rows.length) return res.status(404).json({ error: 'Task not found' });
    res.json(rows[0]);
  } catch (err) {
    next(err);
  }
});

router.delete('/:id', async (req, res, next) => {
  try {
    const { rowCount } = await db.query('DELETE FROM tasks WHERE id = $1 AND user_id = $2', [req.params.id, req.userId]);
    if (!rowCount) return res.status(404).json({ error: 'Task not found' });
    res.status(204).end();
  } catch (err) {
    next(err);
  }
});

module.exports = router;
