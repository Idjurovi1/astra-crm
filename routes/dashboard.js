const express = require('express');
const db = require('../db');

const router = express.Router();

// GET /dashboard – the numbers and lists for the home screen
router.get('/', async (req, res, next) => {
  try {
    const id = req.userId;
    const [counts, money, overdue, upcoming, pipeline] = await Promise.all([
      db.query(
        `SELECT (SELECT COUNT(*) FROM clients WHERE user_id = $1)::int AS clients,
                (SELECT COUNT(*) FROM projects WHERE user_id = $1 AND status = 'active')::int AS active_projects,
                (SELECT COUNT(*) FROM tasks WHERE user_id = $1 AND NOT done)::int AS open_tasks`,
        [id]
      ),
      db.query(
        `SELECT COALESCE(SUM(t.total) FILTER (WHERE i.status = 'paid'
                  AND date_trunc('year', i.paid_at) = date_trunc('year', CURRENT_DATE)), 0) AS paid_this_year,
                COALESCE(SUM(t.total) FILTER (WHERE i.status = 'sent'), 0) AS outstanding,
                COALESCE(SUM(t.total) FILTER (WHERE i.status = 'sent' AND i.due_date < CURRENT_DATE), 0) AS overdue
         FROM invoices i JOIN invoice_totals t ON t.invoice_id = i.id WHERE i.user_id = $1`,
        [id]
      ),
      db.query(
        `SELECT i.id, i.number, i.due_date, c.name AS client_name, t.total
         FROM invoices i JOIN invoice_totals t ON t.invoice_id = i.id JOIN clients c ON c.id = i.client_id
         WHERE i.user_id = $1 AND i.status = 'sent' AND i.due_date < CURRENT_DATE ORDER BY i.due_date`,
        [id]
      ),
      db.query(
        `SELECT t.id, t.title, t.due_date, t.project_id, p.name AS project_name
         FROM tasks t JOIN projects p ON p.id = t.project_id
         WHERE t.user_id = $1 AND NOT t.done ORDER BY t.due_date NULLS LAST, t.id LIMIT 8`,
        [id]
      ),
      db.query(
        `SELECT status, COUNT(*)::int AS count, COALESCE(SUM(budget), 0) AS budget
         FROM projects WHERE user_id = $1 GROUP BY status`,
        [id]
      ),
    ]);
    res.json({
      ...counts.rows[0],
      ...money.rows[0],
      overdue_invoices: overdue.rows,
      upcoming_tasks: upcoming.rows,
      pipeline: pipeline.rows,
    });
  } catch (err) {
    next(err);
  }
});

module.exports = router;
