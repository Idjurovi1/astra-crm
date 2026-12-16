-- Astra CRM schema (PostgreSQL). Every row belongs to the user (agency account) that created it.
DROP VIEW IF EXISTS invoice_totals;
DROP TABLE IF EXISTS invoice_items, invoices, tasks, projects, clients, users, "session" CASCADE;

CREATE TABLE users (
  id            SERIAL PRIMARY KEY,
  email         VARCHAR(255) UNIQUE NOT NULL,
  password_hash TEXT NOT NULL,
  name          VARCHAR(100) NOT NULL,
  company       VARCHAR(150),
  created_at    TIMESTAMPTZ NOT NULL DEFAULT now()
);

CREATE TABLE clients (
  id         SERIAL PRIMARY KEY,
  user_id    INTEGER NOT NULL REFERENCES users (id) ON DELETE CASCADE,
  name       VARCHAR(150) NOT NULL,          -- company or person
  contact    VARCHAR(150),                   -- contact person
  email      VARCHAR(255),
  phone      VARCHAR(50),
  notes      TEXT,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now()
);
CREATE INDEX clients_user_id_idx ON clients (user_id);

CREATE TABLE projects (
  id         SERIAL PRIMARY KEY,
  user_id    INTEGER NOT NULL REFERENCES users (id) ON DELETE CASCADE,
  client_id  INTEGER NOT NULL REFERENCES clients (id) ON DELETE CASCADE,
  name       VARCHAR(150) NOT NULL,
  status     VARCHAR(20) NOT NULL DEFAULT 'lead'
             CHECK (status IN ('lead', 'active', 'on_hold', 'done')),
  budget     NUMERIC(12, 2) CHECK (budget >= 0),
  due_date   DATE,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now()
);
CREATE INDEX projects_user_id_idx ON projects (user_id);
CREATE INDEX projects_client_id_idx ON projects (client_id);

CREATE TABLE tasks (
  id         SERIAL PRIMARY KEY,
  user_id    INTEGER NOT NULL REFERENCES users (id) ON DELETE CASCADE,
  project_id INTEGER NOT NULL REFERENCES projects (id) ON DELETE CASCADE,
  title      VARCHAR(200) NOT NULL,
  done       BOOLEAN NOT NULL DEFAULT false,
  due_date   DATE,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now()
);
CREATE INDEX tasks_project_id_idx ON tasks (project_id);

CREATE TABLE invoices (
  id         SERIAL PRIMARY KEY,
  user_id    INTEGER NOT NULL REFERENCES users (id) ON DELETE CASCADE,
  client_id  INTEGER NOT NULL REFERENCES clients (id) ON DELETE CASCADE,
  project_id INTEGER REFERENCES projects (id) ON DELETE SET NULL,
  number     VARCHAR(30) NOT NULL,           -- e.g. 2027-001, unique per user
  issue_date DATE NOT NULL DEFAULT CURRENT_DATE,
  due_date   DATE NOT NULL,
  status     VARCHAR(20) NOT NULL DEFAULT 'draft' CHECK (status IN ('draft', 'sent', 'paid')),
  paid_at    DATE,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  UNIQUE (user_id, number),
  CHECK (due_date >= issue_date)
);
CREATE INDEX invoices_client_id_idx ON invoices (client_id);

CREATE TABLE invoice_items (
  id          SERIAL PRIMARY KEY,
  invoice_id  INTEGER NOT NULL REFERENCES invoices (id) ON DELETE CASCADE,
  description VARCHAR(255) NOT NULL,
  quantity    NUMERIC(10, 2) NOT NULL CHECK (quantity > 0),
  unit_price  NUMERIC(12, 2) NOT NULL CHECK (unit_price >= 0)
);

-- Invoice totals are always computed from the items, never stored twice
CREATE VIEW invoice_totals AS
SELECT i.id AS invoice_id, COALESCE(SUM(ii.quantity * ii.unit_price), 0)::NUMERIC(12, 2) AS total
FROM invoices i LEFT JOIN invoice_items ii ON ii.invoice_id = i.id
GROUP BY i.id;

-- session store for connect-pg-simple
CREATE TABLE "session" (
  "sid"    VARCHAR NOT NULL COLLATE "default" PRIMARY KEY,
  "sess"   JSON NOT NULL,
  "expire" TIMESTAMP(6) NOT NULL
);
CREATE INDEX "IDX_session_expire" ON "session" ("expire");
