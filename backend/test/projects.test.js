const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const os = require('node:os');
const path = require('node:path');

const { createDb } = require('../src/db');
const { createProjectRepository } = require('../src/projectRepository');
const { createApp } = require('../src/app');

async function startApp(db, options) {
  const repo = createProjectRepository(db);
  const server = createApp(repo, options).listen(0, '127.0.0.1');
  await new Promise((resolve) => server.once('listening', resolve));
  const address = server.address();
  return {
    server,
    baseUrl: `http://127.0.0.1:${address.port}`,
  };
}

test('API-only deployment does not serve the frontend', async (t) => {
  const tempDir = fs.mkdtempSync(path.join(os.tmpdir(), 'deadline-tracker-'));
  const db = createDb(path.join(tempDir, 'projects.db'));
  const app = await startApp(db, { serveFrontend: false });
  t.after(async () => {
    await new Promise((resolve) => app.server.close(resolve));
    db.close();
    fs.rmSync(tempDir, { recursive: true, force: true });
  });

  const result = await api(app.baseUrl, 'GET', '/');
  assert.equal(result.status, 200);
  assert.equal(result.data.endpoints.projects, '/api/projects');

  const frontendRoute = await api(app.baseUrl, 'GET', '/projects');
  assert.equal(frontendRoute.status, 404);
  assert.equal(frontendRoute.data.error, 'Route not found');
});

async function api(baseUrl, method, route, body) {
  const options = { method, headers: {} };
  if (body !== undefined) {
    options.headers['Content-Type'] = 'application/json';
    options.body = JSON.stringify(body);
  }
  const response = await fetch(`${baseUrl}${route}`, options);
  let data = null;
  if (response.status !== 204) {
    data = await response.json();
  }
  return { status: response.status, data };
}

async function malformedApi(baseUrl) {
  const response = await fetch(`${baseUrl}/api/projects`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: '{bad',
  });
  return { status: response.status, data: await response.json() };
}

test('CRUD, filtering, validation, persistence, and error handling', async (t) => {
  const tempDir = fs.mkdtempSync(path.join(os.tmpdir(), 'deadline-tracker-'));
  const dbFile = path.join(tempDir, 'projects.db');
  const db = createDb(dbFile);
  const repo = createProjectRepository(db);
  const seed = [{ title: 'Seed Project', status: 'active', deadline: null, budget: 100, spentAmount: 25 }];
  repo.seedIfEmpty(seed);
  const app = await startApp(db);
  t.after(async () => {
    await new Promise((resolve) => app.server.close(resolve));
    db.close();
    fs.rmSync(tempDir, { recursive: true, force: true });
  });

  let result = await api(app.baseUrl, 'GET', '/api/projects');
  assert.equal(result.status, 200);
  assert.equal(result.data.length, 1);

  result = await api(app.baseUrl, 'GET', '/api/projects?status=invalid');
  assert.equal(result.status, 400);
  assert.match(result.data.error, /status must be one of/);

  result = await malformedApi(app.baseUrl);
  assert.equal(result.status, 400);
  assert.match(result.data.error, /Invalid JSON/);

  result = await api(app.baseUrl, 'POST', '/api/projects', {
    title: ' ',
    status: 'unknown',
    deadline: '2026-02-31',
    budget: -1,
    spentAmount: null,
  });
  assert.equal(result.status, 400);
  assert.equal(result.data.errors.length, 5);

  result = await api(app.baseUrl, 'POST', '/api/projects', {
    title: 'Created Project',
    status: 'active',
    deadline: '2027-01-15',
    budget: 1000,
    spentAmount: 250,
  });
  assert.equal(result.status, 201);
  assert.equal(result.data.title, 'Created Project');
  const createdId = result.data.id;

  result = await api(app.baseUrl, 'GET', '/api/projects?status=active');
  assert.equal(result.status, 200);
  assert.ok(result.data.some((project) => project.id === createdId));

  result = await api(app.baseUrl, 'PATCH', `/api/projects/${createdId}/status`, { status: 'completed' });
  assert.equal(result.status, 200);
  assert.equal(result.data.status, 'completed');

  result = await api(app.baseUrl, 'PATCH', '/api/projects/999999/status', { status: 'completed' });
  assert.equal(result.status, 404);

  result = await api(app.baseUrl, 'PATCH', `/api/projects/${createdId}/status`, { status: 'bad' });
  assert.equal(result.status, 400);

  db.close();
  const reopenedDb = createDb(dbFile);
  const reopenedApp = await startApp(reopenedDb);
  t.after(async () => {
    await new Promise((resolve) => reopenedApp.server.close(resolve));
    reopenedDb.close();
  });

  result = await api(reopenedApp.baseUrl, 'GET', '/api/projects');
  assert.equal(result.status, 200);
  assert.ok(result.data.some((project) => project.id === createdId && project.status === 'completed'));

  result = await api(reopenedApp.baseUrl, 'DELETE', `/api/projects/${createdId}`);
  assert.equal(result.status, 204);

  result = await api(reopenedApp.baseUrl, 'DELETE', '/api/projects/999999');
  assert.equal(result.status, 404);

  result = await api(reopenedApp.baseUrl, 'GET', '/api/projects');
  assert.equal(result.status, 200);
  assert.ok(!result.data.some((project) => project.id === createdId));

  result = await api(reopenedApp.baseUrl, 'GET', '/api/unknown');
  assert.equal(result.status, 404);
});
