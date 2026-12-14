// Sends values of the wrong type (numbers, arrays, objects) to the API.
// Each request must get a normal answer. Before toText() was added in
// utils/validate.js, one request like this stopped the whole server.
const { test, before, after, beforeEach } = require('node:test');
const assert = require('node:assert/strict');
const path = require('node:path');
const express = require('express');
const jwt = require('jsonwebtoken');

process.env.JWT_SECRET = 'test-secret';

// Every query the routes run, so we can check what reached the database
let queries;

const fakeDb = {
  async query(sql, params) {
    queries.push({ sql, params });
    if (sql.includes('WHERE c.id = ?')) {
      return [[{ id: 1, title: 'Fan not working', status: 'assigned', student_id: 3, assigned_to: 7 }]];
    }
    return [[]];
  },
};

// Put the fake database into Node's module cache before the routes load db.js
const dbPath = path.resolve(__dirname, '../db.js');
require.cache[dbPath] = { id: dbPath, filename: dbPath, loaded: true, exports: fakeDb };
const authRoutes = require('../routes/auth');
const complaintRoutes = require('../routes/complaints');

let server;
let baseUrl;

before(async () => {
  const app = express();
  app.use(express.json());
  app.use('/api/auth', authRoutes);
  app.use('/api/complaints', complaintRoutes);
  await new Promise((resolve) => {
    server = app.listen(0, resolve);
  });
  baseUrl = `http://localhost:${server.address().port}`;
});

after(() => server.close());

beforeEach(() => {
  queries = [];
});

const student = { id: 3, name: 'Aman', role: 'student' };
const staff = { id: 7, name: 'Ravi', role: 'staff' };

async function call(method, url, { user, body } = {}) {
  const headers = { 'Content-Type': 'application/json' };
  if (user) headers.Authorization = `Bearer ${jwt.sign(user, process.env.JWT_SECRET)}`;
  const res = await fetch(baseUrl + url, {
    method,
    headers,
    body: body && JSON.stringify(body),
    signal: AbortSignal.timeout(2000), // a crashed route never answers
  });
  return { status: res.status, body: await res.json() };
}

const validUser = { name: 'Aman', email: 'aman@student.com', password: 'password123', room_no: 'A-101' };
const validComplaint = { title: 'Fan not working', description: 'The fan stopped last night', category_id: 1 };

const registerCases = [
  ['name', 12345, 'Name must be at least 2 characters'],
  ['email', ['aman@student.com'], 'Enter a valid email'],
  ['password', 12345678, 'Password must be at least 6 characters'],
  ['room_no', 101, 'Room number is required'],
];
for (const [field, value, message] of registerCases) {
  test(`register rejects a non-text ${field}`, async () => {
    const res = await call('POST', '/api/auth/register', { body: { ...validUser, [field]: value } });
    assert.equal(res.status, 400);
    assert.equal(res.body.error, message);
    assert.equal(queries.length, 0);
  });
}

test('login rejects a non-text password', async () => {
  const res = await call('POST', '/api/auth/login', { body: { email: validUser.email, password: 12345678 } });
  assert.equal(res.status, 400);
  assert.equal(res.body.error, 'Password is required');
});

const complaintCases = [
  ['title', ['Fan not working'], 'Title must be at least 5 characters'],
  ['description', { text: 'The fan stopped last night' }, 'Description must be at least 10 characters'],
];
for (const [field, value, message] of complaintCases) {
  test(`a complaint with a non-text ${field} is rejected`, async () => {
    const res = await call('POST', '/api/complaints', { user: student, body: { ...validComplaint, [field]: value } });
    assert.equal(res.status, 400);
    assert.equal(res.body.error, message);
    assert.equal(queries.length, 0);
  });
}

test('a non-text comment is rejected', async () => {
  const res = await call('POST', '/api/complaints/1/comments', { user: student, body: { message: 12345 } });
  assert.equal(res.status, 400);
  assert.equal(res.body.error, 'Comment is too short');
});

test('a repeated search parameter is ignored instead of crashing the list', async () => {
  const res = await call('GET', '/api/complaints?search=fan&search=light', { user: student });
  assert.equal(res.status, 200);
  assert.ok(!queries[0].sql.includes('LIKE'));
});

test('a normal search is still trimmed and applied', async () => {
  const res = await call('GET', '/api/complaints?search=%20fan%20', { user: student });
  assert.equal(res.status, 200);
  assert.deepEqual(queries[0].params, [student.id, '%fan%', '%fan%', '%fan%']);
});

test('a non-text status note falls back to the default note and is saved in the history', async () => {
  const res = await call('PUT', '/api/complaints/1/status', { user: staff, body: { status: 'in_progress', message: 42 } });
  assert.equal(res.status, 200);
  const history = queries.find((q) => q.sql.includes('INSERT INTO complaint_updates'));
  assert.deepEqual(history.params, [1, staff.id, 'Status changed to in_progress', 'in_progress']);
});

// Ids that are not whole numbers used to reach MySQL as NaN (category_id = NaN),
// which MySQL reads as a column name, so the request failed with a 500.
const warden = { id: 1, name: 'Warden', role: 'warden' };
const sentNaN = () => queries.some((q) => (q.params || []).some((p) => Number.isNaN(p)));

for (const query of ['category=abc', 'category=1&category=2', 'category=1.5']) {
  test(`a bad category filter (?${query}) is ignored instead of breaking the list`, async () => {
    const res = await call('GET', `/api/complaints?${query}`, { user: student });
    assert.equal(res.status, 200);
    assert.equal(sentNaN(), false);
    assert.ok(!queries[0].sql.includes('c.category_id = ?'));
  });
}

test('a valid category filter is still applied as a number', async () => {
  const res = await call('GET', '/api/complaints?category=2', { user: student });
  assert.equal(res.status, 200);
  assert.deepEqual(queries[0].params, [student.id, 2]);
});

for (const [label, body] of [['a missing', {}], ['a non-number', { staff_id: 'abc' }], ['a list as', { staff_id: [7] }]]) {
  test(`assigning with ${label} staff id is rejected before touching the database`, async () => {
    const res = await call('PUT', '/api/complaints/1/assign', { user: warden, body });
    assert.equal(res.status, 400);
    assert.equal(res.body.error, 'Choose a valid staff member');
    assert.equal(queries.length, 0);
  });
}

test('the staff id from the assign dropdown (text) is looked up as a number', async () => {
  await call('PUT', '/api/complaints/1/assign', { user: warden, body: { staff_id: '7' } });
  const lookup = queries.find((q) => q.sql.includes("role = 'staff'"));
  assert.deepEqual(lookup.params, [7]);
});

for (const value of ['', true, 0, '2147483648']) {
  test(`a complaint with category ${JSON.stringify(value)} is rejected`, async () => {
    const res = await call('POST', '/api/complaints', { user: student, body: { ...validComplaint, category_id: value } });
    assert.equal(res.status, 400);
    assert.equal(res.body.error, 'Choose a category');
    assert.equal(queries.length, 0);
  });
}
