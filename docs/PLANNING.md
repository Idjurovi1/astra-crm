# Astra CRM – planning notes

These are the planning steps from the Codecademy "Open-Ended PERN App" board, written down before and while building.

## 1. MVP (minimum viable product)

The problem: a small digital agency keeps clients in one spreadsheet, projects in another, to-dos in a notes app and invoices in a word processor. Nobody can answer "who still owes us money?" quickly.

The MVP has to let one agency account:

1. Sign up, log in and log out; nobody else can see the account's data
2. Keep a list of **clients** (name, contact person, email, phone, notes) and search it
3. Track **projects** per client with a status pipeline (lead → active → on hold → done), budget and due date
4. Keep **tasks** per project and tick them off
5. Create **invoices** with line items, automatic numbering (`2027-001`), and a draft → sent → paid flow; print them as PDF
6. See a **dashboard**: paid this year, outstanding, overdue, open tasks, pipeline

Left out of the MVP on purpose: multiple team members per account, VAT/fiscalisation, emailing invoices, file uploads, recurring invoices.

## 2. Mockup (front-end)

```
┌──────────────┬──────────────────────────────────────────────────────────┐
│ ✦ Astra CRM  │  Dashboard                                               │
│              │  ┌────────┐┌────────┐┌────────┐┌────────┐┌────────┐┌──────┐ │
│ Dashboard ◀  │  │Clients ││Active  ││Open    ││Paid    ││Outstan-││Over- │ │
│ Clients      │  │   12   ││projects││tasks   ││this yr ││ding    ││due   │ │
│ Projects     │  └────────┘└────────┘└────────┘└────────┘└────────┘└──────┘ │
│ Invoices     │  ┌ Upcoming tasks ───────────┐ ┌ Overdue invoices ───────┐ │
│              │  │ ☐ Product feed   18.12.   │ │ 2026-002 Prosco  300 €  │ │
│              │  │ ☐ Checkout test  21.12.   │ ├ Pipeline ───────────────┤ │
│              │  └───────────────────────────┘ │ Lead 2 · Active 1 · …   │ │
│ Ivan         │                                └─────────────────────────┘ │
│ Log out      │                                                          │
└──────────────┴──────────────────────────────────────────────────────────┘
```

List pages (Clients, Projects, Invoices) share one pattern: page title + primary button on the right, filter tabs or search, then a table. Detail pages show a summary card and the related lists underneath (client → projects + invoices, project → tasks). The invoice detail page doubles as the printable invoice.

## 3. Components and hierarchy

```
App
├── AuthProvider (context: user, login, register, logout)
└── BrowserRouter
    ├── AuthPage (login / register)
    └── RequireAuth
        └── Layout (sidebar nav + account box, <Outlet/>)
            ├── Dashboard
            ├── Clients ─────────── ClientForm (new)
            ├── ClientDetail ────── ClientForm (edit), ProjectForm (new)
            ├── Projects ───────── ProjectForm (new)
            ├── ProjectDetail ──── ProjectForm (edit), task list + inline task form
            ├── Invoices
            ├── InvoiceForm (new invoice with dynamic line items)
            └── InvoiceDetail (status actions + printable invoice)

shared: ui.jsx (Badge, Errors, Loading, Empty, Field), api.js (fetch wrapper, money/date formatting), useApi.js (load → { data, error, reload, setData })
```

Folder structure: `client/src/{context,components,pages}` plus `api.js` and `useApi.js`.

## 4. Where state lives

| State | Where | Why |
| --- | --- | --- |
| Logged-in user | `AuthContext` | Needed by the layout, route guard and invoice header |
| Server data (clients, projects, invoices, dashboard) | Each page, through `useApi` | The database is the source of truth; every page loads what it shows and reloads after a change |
| Filters (status, search) | URL query (`?status=active`) or page state | Filters survive a reload and can be linked to from the dashboard |
| Form inputs | The form component (`ClientForm`, `ProjectForm`, `InvoiceForm`) | Local until submitted; server validation errors come back as a list |
| Task "done" checkbox | Page state, updated optimistically | Feels instant; it is re-synced with the server right after |

No Redux: there is no state that many distant components edit at the same time.

## 5. Back-end plan

Resources and endpoints (all under `/api`, all scoped to the logged-in user):

| Resource | Endpoints |
| --- | --- |
| auth | `POST /auth/register`, `POST /auth/login`, `POST /auth/logout`, `GET /auth/me` |
| clients | `GET /clients?q=`, `GET /clients/:id` (+ projects, invoices), `POST`, `PUT /:id`, `DELETE /:id` |
| projects | `GET /projects?status=&client_id=`, `GET /projects/:id` (+ tasks), `POST`, `PUT /:id`, `DELETE /:id`, `POST /projects/:id/tasks` |
| tasks | `GET /tasks?open=true`, `PATCH /tasks/:id`, `DELETE /tasks/:id` |
| invoices | `GET /invoices?status=&overdue=`, `GET /invoices/:id` (+ items), `POST`, `PUT /:id`, `DELETE /:id` (drafts only) |
| dashboard | `GET /dashboard` |

Database (PostgreSQL):

```
users 1──* clients 1──* projects 1──* tasks
             │             │
             └──* invoices *┘ (project optional)
                     └──* invoice_items
```

Every table has `user_id`, and every query filters on it, so one account can never read or change another account's rows. Invoice totals are calculated by the `invoice_totals` view from the items instead of being stored twice.

## 6. Security checklist

- Passwords hashed with bcrypt; same error for unknown email and wrong password
- Session id regenerated on login (no session fixation); sessions stored in PostgreSQL
- Cookie `HttpOnly`, `SameSite=Lax`, `Secure` in production (with `trust proxy` behind Render)
- Cross-site POST/PUT/PATCH/DELETE rejected by an `Origin` check (CSRF)
- Login rate limit (10 attempts / 15 min per IP)
- Helmet security headers, 100 kB JSON body limit
- Parameterised SQL everywhere (`$1, $2`), input validation with clear messages
- Ownership checks on every row; tested with a second account

## 7. Tests

- API: 14 Jest + Supertest integration tests against a real PostgreSQL database (auth, validation, CRM workflow, invoice status rules, dashboard sums, data isolation between accounts, CSRF block). Run in GitHub Actions on every push.
- Front-end: an end-to-end run in Chrome with Playwright covering sign-up, clients, projects, tasks, invoices, status flow, overdue dashboard, filters, logout, data isolation and the mobile layout.
