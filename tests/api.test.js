process.env.NODE_ENV = 'test';
const fs = require('fs');
const path = require('path');
const request = require('supertest');
const app = require('../app');
const db = require('../db');

const schema = fs.readFileSync(path.join(__dirname, '../db/schema.sql'), 'utf8');

beforeAll(async () => {
  await db.query(schema);
});

afterAll(async () => {
  await db.pool.end();
});

const today = new Date().toISOString().slice(0, 10);
const daysFromNow = (n) => new Date(Date.now() + n * 864e5).toISOString().slice(0, 10);

describe('Auth', () => {
  test('register validates input and starts a session', async () => {
    const bad = await request(app).post('/api/auth/register').send({ email: 'nope', password: 'short' });
    expect(bad.status).toBe(400);
    expect(bad.body.errors).toEqual(
      expect.arrayContaining(['name is required', 'email must be a valid email', 'password must be at least 8 characters'])
    );

    const agent = request.agent(app);
    const res = await agent
      .post('/api/auth/register')
      .send({ name: 'Ivan', email: 'Ivan@Astra.test', password: 'supersecret1', company: 'Astra Scale' });
    expect(res.status).toBe(201);
    expect(res.body).toMatchObject({ email: 'ivan@astra.test', name: 'Ivan', company: 'Astra Scale' });
    expect(res.body.password_hash).toBeUndefined();
    expect(res.headers['set-cookie'][0]).toMatch(/astra\.sid=.*HttpOnly/);
    expect((await agent.get('/api/auth/me')).body.email).toBe('ivan@astra.test');
  });

  test('duplicate email is rejected with 409', async () => {
    const res = await request(app).post('/api/auth/register').send({ name: 'X', email: 'ivan@astra.test', password: 'supersecret1' });
    expect(res.status).toBe(409);
  });

  test('login gives the same error for unknown email and wrong password', async () => {
    const a = await request(app).post('/api/auth/login').send({ email: 'ghost@astra.test', password: 'supersecret1' });
    const b = await request(app).post('/api/auth/login').send({ email: 'ivan@astra.test', password: 'wrong-password' });
    expect(a.status).toBe(401);
    expect(b.status).toBe(401);
    expect(a.body.error).toBe(b.body.error);
  });

  test('protected routes need a session', async () => {
    for (const url of ['/api/dashboard', '/api/clients', '/api/projects', '/api/tasks', '/api/invoices']) {
      expect((await request(app).get(url)).status).toBe(401);
    }
  });

  test('cross-site POST requests are blocked', async () => {
    const res = await request(app)
      .post('/api/auth/login')
      .set('Origin', 'https://evil.example')
      .send({ email: 'ivan@astra.test', password: 'supersecret1' });
    expect(res.status).toBe(403);
  });
});

describe('CRM workflow', () => {
  const agent = request.agent(app);
  let clientId;
  let projectId;
  let taskId;
  let invoiceId;

  beforeAll(async () => {
    await agent.post('/api/auth/login').send({ email: 'ivan@astra.test', password: 'supersecret1' });
  });

  test('create, search and update a client', async () => {
    const bad = await agent.post('/api/clients').send({ email: 'not-an-email' });
    expect(bad.status).toBe(400);
    expect(bad.body.errors).toEqual(['name is required', 'email must be a valid email']);

    const res = await agent.post('/api/clients').send({ name: 'Mediexpo Adria', contact: 'Karlo', email: 'info@mediexpo.test', phone: '' });
    expect(res.status).toBe(201);
    expect(res.body.phone).toBeNull(); // empty form fields are stored as NULL
    clientId = res.body.id;
    await agent.post('/api/clients').send({ name: 'Prosco' });

    const search = await agent.get('/api/clients?q=medi');
    expect(search.body.map((c) => c.name)).toEqual(['Mediexpo Adria']);

    const updated = await agent.put(`/api/clients/${clientId}`).send({ phone: '+385 1 234 5678' });
    expect(updated.body).toMatchObject({ name: 'Mediexpo Adria', phone: '+385 1 234 5678' });
  });

  test('projects belong to one of your clients and validate status', async () => {
    const bad = await agent.post('/api/projects').send({ client_id: clientId, name: 'X', status: 'maybe', budget: -5 });
    expect(bad.body.errors).toEqual(['status must be one of: lead, active, on_hold, done', 'budget must be a number >= 0']);
    expect((await agent.post('/api/projects').send({ client_id: 9999, name: 'X' })).status).toBe(400);

    const res = await agent
      .post('/api/projects')
      .send({ client_id: clientId, name: 'Sibionics webshop', status: 'active', budget: 4800, due_date: daysFromNow(30) });
    expect(res.status).toBe(201);
    projectId = res.body.id;
  });

  test('tasks: add, complete and list open tasks', async () => {
    const t1 = await agent.post(`/api/projects/${projectId}/tasks`).send({ title: 'Product feed', due_date: daysFromNow(3) });
    await agent.post(`/api/projects/${projectId}/tasks`).send({ title: 'Checkout test' });
    expect(t1.status).toBe(201);
    taskId = t1.body.id;

    const done = await agent.patch(`/api/tasks/${taskId}`).send({ done: true });
    expect(done.body.done).toBe(true);
    expect((await agent.patch(`/api/tasks/${taskId}`).send({ done: 'yes' })).status).toBe(400);

    const project = await agent.get(`/api/projects/${projectId}`);
    expect(project.body.tasks.map((t) => t.title)).toEqual(['Checkout test', 'Product feed']); // open first

    const list = await agent.get('/api/projects');
    expect(list.body[0]).toMatchObject({ client_name: 'Mediexpo Adria', task_count: 2, tasks_done: 1 });

    const open = await agent.get('/api/tasks?open=true');
    expect(open.body.map((t) => t.title)).toEqual(['Checkout test']);
  });

  test('invoices: numbering, totals from items, validation', async () => {
    const bad = await agent.post('/api/invoices').send({ client_id: clientId, due_date: daysFromNow(-1), items: [] });
    expect(bad.body.errors).toEqual(['at least one item is required', 'due date cannot be before the issue date']);

    const res = await agent.post('/api/invoices').send({
      client_id: clientId,
      project_id: projectId,
      due_date: daysFromNow(14),
      items: [
        { description: 'Webshop development', quantity: 1, unit_price: 3000 },
        { description: 'Support hours', quantity: 12.5, unit_price: 40 },
      ],
    });
    expect(res.status).toBe(201);
    invoiceId = res.body.id;
    expect(res.body).toMatchObject({ number: `${today.slice(0, 4)}-001`, status: 'draft', total: '3500.00', overdue: false });
    expect(res.body.items[1].amount).toBe('500.00');

    const second = await agent.post('/api/invoices').send({
      client_id: clientId,
      issue_date: daysFromNow(-40),
      due_date: daysFromNow(-10),
      items: [{ description: 'Hosting', quantity: 12, unit_price: 25 }],
    });
    expect(second.body.number).toMatch(/-002$|-001$/); // numbering is per year of the issue date
  });

  test('invoice status flow: draft → sent → paid, paid invoices are locked', async () => {
    expect((await agent.put(`/api/invoices/${invoiceId}`).send({ status: 'paid' })).body.errors).toEqual([
      'cannot change status from draft to paid',
    ]);
    const edited = await agent
      .put(`/api/invoices/${invoiceId}`)
      .send({ items: [{ description: 'Webshop development', quantity: 1, unit_price: 3200 }] });
    expect(edited.body.total).toBe('3200.00');

    expect((await agent.put(`/api/invoices/${invoiceId}`).send({ status: 'sent' })).body.status).toBe('sent');
    const locked = await agent.put(`/api/invoices/${invoiceId}`).send({ items: [{ description: 'x', quantity: 1, unit_price: 1 }] });
    expect(locked.body.errors).toEqual(['only draft invoices can be edited']);
    expect((await agent.delete(`/api/invoices/${invoiceId}`)).status).toBe(409);

    const paid = await agent.put(`/api/invoices/${invoiceId}`).send({ status: 'paid' });
    expect(paid.body).toMatchObject({ status: 'paid', paid_at: expect.any(String) });
  });

  test('dashboard sums paid, outstanding and overdue amounts', async () => {
    const overdue = await agent.get('/api/invoices?status=draft');
    const oldInvoice = overdue.body[0];
    await agent.put(`/api/invoices/${oldInvoice.id}`).send({ status: 'sent' });

    const res = await agent.get('/api/dashboard');
    expect(res.body).toMatchObject({
      clients: 2,
      active_projects: 1,
      open_tasks: 1,
      paid_this_year: '3200.00',
      outstanding: '300.00',
      overdue: '300.00',
    });
    expect(res.body.overdue_invoices).toHaveLength(1);
    expect(res.body.upcoming_tasks[0].title).toBe('Checkout test');
    expect((await agent.get('/api/invoices?overdue=true')).body).toHaveLength(1);

    const client = await agent.get(`/api/clients/${clientId}`);
    expect(client.body.projects).toHaveLength(1);
    expect(client.body.invoices).toHaveLength(2);
    expect((await agent.get('/api/clients')).body.find((c) => c.id === clientId).outstanding).toBe('300.00');
  });

  test("users cannot see or change each other's data", async () => {
    const other = request.agent(app);
    await other.post('/api/auth/register').send({ name: 'Other', email: 'other@astra.test', password: 'supersecret1' });
    expect((await other.get('/api/clients')).body).toEqual([]);
    expect((await other.get(`/api/clients/${clientId}`)).status).toBe(404);
    expect((await other.put(`/api/clients/${clientId}`).send({ name: 'Hacked' })).status).toBe(404);
    expect((await other.patch(`/api/tasks/${taskId}`).send({ done: false })).status).toBe(404);
    expect((await other.post(`/api/projects/${projectId}/tasks`).send({ title: 'x' })).status).toBe(404);
    expect((await other.get(`/api/invoices/${invoiceId}`)).status).toBe(404);
    expect((await other.post('/api/projects').send({ client_id: clientId, name: 'x' })).status).toBe(400);
    expect((await other.get('/api/dashboard')).body.clients).toBe(0);
  });

  test('bad ids give 400, deleting a client removes its projects', async () => {
    expect((await agent.get('/api/clients/abc')).status).toBe(400);
    expect((await agent.delete(`/api/clients/${clientId}`)).status).toBe(204);
    expect((await agent.get(`/api/projects/${projectId}`)).status).toBe(404);
  });

  test('logout ends the session', async () => {
    await agent.post('/api/auth/logout');
    expect((await agent.get('/api/clients')).status).toBe(401);
  });
});
