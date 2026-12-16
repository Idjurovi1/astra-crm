const request = require('supertest');
const app = require('../app');
const db = require('../db');

afterAll(() => db.pool.end());

test('serves the Swagger documentation', async () => {
  const res = await request(app).get('/api/docs/');
  expect(res.status).toBe(200);
  expect(res.text).toContain('swagger-ui');
});
