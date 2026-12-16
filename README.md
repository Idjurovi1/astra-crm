# Astra CRM

**Live demo:** https://astra-crm.onrender.com (free Render instance: the first request after a quiet period can take up to a minute while it wakes up)

A lightweight CRM for a small digital agency, built with **PostgreSQL, Express, React and Node.js (PERN)**. Keep clients, projects and tasks in one place, send numbered invoices, and see at a glance what has been paid, what is outstanding and what is overdue.

Codecademy Full-Stack Engineer – final open-ended portfolio project.

![Dashboard](docs/dashboard.png)

## Features

- **Accounts**: sign up, log in, log out; each agency account only ever sees its own data
- **Clients**: contact details and notes, search, open projects and unpaid balance per client
- **Projects**: status pipeline (lead → active → on hold → done), budget, due date, task progress bar, filter by status
- **Tasks** per project: add, tick off (instantly, synced in the background), delete
- **Invoices**: line items with a live total, automatic numbering per year (`2027-001`), draft → sent → paid flow, drafts are editable and deletable, sent/paid invoices are locked, overdue detection, print / save as PDF
- **Dashboard**: clients, active projects, open tasks, paid this year, outstanding, overdue, upcoming tasks, overdue invoices, pipeline value
- Responsive layout (sidebar becomes a top bar on phones)

| Project with tasks | Printable invoice |
| --- | --- |
| ![Project](docs/project.png) | ![Invoice](docs/invoice.png) |

## Tech

| Layer | Used |
| --- | --- |
| Front-end | React 19, React Router, Vite, plain CSS |
| Back-end | Node.js, Express 5, express-session + connect-pg-simple, bcrypt, helmet, express-rate-limit |
| Database | PostgreSQL (node-postgres), a view for invoice totals |
| Testing | Jest + Supertest (API), Playwright (end-to-end), GitHub Actions CI |
| Hosting | Render (Blueprint in `render.yaml`) |

Planning notes (MVP, mockup, component hierarchy, where state lives, API and database design, security checklist) are in [`docs/PLANNING.md`](docs/PLANNING.md).

## Getting started

Requirements: Node.js 20+ and PostgreSQL 14+.

```bash
git clone <your-repo-url> astra-crm
cd astra-crm
npm install
npm install --prefix client

# in psql as a superuser:
#   CREATE ROLE astra_app WITH LOGIN PASSWORD 'your_password';
#   CREATE DATABASE astra_crm OWNER astra_app;

cp .env.example .env     # fill in your values
npm run db:setup         # creates the tables

npm run dev              # API on http://localhost:3000
npm run dev:client       # React app on http://localhost:5173 (proxies /api to :3000)
```

Production-style (one server): `npm run build && npm start`, then open http://localhost:3000.

### Tests

```bash
PGDATABASE=astra_crm_test npm test   # rebuilds the schema in that database
```

The tests also run in GitHub Actions on every push (`.github/workflows/ci.yml`).

## Deploying to Render

1. Push the repo to GitHub. In Render choose **New → Blueprint** and pick the repo; `render.yaml` creates the web service and generates `SESSION_SECRET`.
   Render's free plan allows only one free PostgreSQL database per account, so the Blueprint reuses the database of my other project (`codey-shop-db`) and keeps all Astra CRM tables in a separate schema (`DB_SCHEMA=astra`). With its own database, add a `databases:` entry and point `DATABASE_URL` at it.
2. On the first start the server sees an empty database and creates the tables itself (`db/init.js`).
3. Open the service URL and sign up.

## API

All endpoints are under `/api` and, apart from auth, need a logged-in session.

Interactive documentation (Swagger UI, from `openapi.yaml`) is at **`/api/docs`**, e.g. https://astra-crm.onrender.com/api/docs.

| Method | Path | Description |
| --- | --- | --- |
| POST | `/auth/register`, `/auth/login`, `/auth/logout` | Account and session |
| GET | `/auth/me` | Current user |
| GET | `/dashboard` | Numbers and lists for the dashboard |
| GET / POST | `/clients` (`?q=`) | List / create clients |
| GET / PUT / DELETE | `/clients/:id` | Client with its projects and invoices |
| GET / POST | `/projects` (`?status=&client_id=`) | List / create projects |
| GET / PUT / DELETE | `/projects/:id` | Project with its tasks |
| POST | `/projects/:id/tasks` | Add a task |
| GET | `/tasks` (`?open=true`) | Tasks across projects |
| PATCH / DELETE | `/tasks/:id` | Update (title, done, due date) / delete |
| GET / POST | `/invoices` (`?status=&overdue=true`) | List / create invoices (with items) |
| GET / PUT / DELETE | `/invoices/:id` | Invoice with items; change status or edit a draft; delete a draft |

Validation errors come back as `400 {"errors": ["name is required", …]}`.

## Security

bcrypt password hashes, session id regenerated on login, `HttpOnly` / `SameSite=Lax` / `Secure` cookie, `Origin` check against cross-site requests, login rate limiting, Helmet headers, parameterised SQL, and every query scoped to the logged-in account (covered by a test with a second account).

## Ideas for later

- Team members with roles under one agency account
- Email invoices as PDF, payment reminders for overdue invoices
- Croatian invoice requirements (OIB, VAT breakdown, fiscalisation)
- Time tracking per task, recurring invoices (hosting, maintenance)
