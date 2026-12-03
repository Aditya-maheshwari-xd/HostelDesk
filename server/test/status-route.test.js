// Tests PUT /api/complaints/:id/status with a fake database (no MySQL needed).
const { test, before, after } = require('node:test');
const assert = require('node:assert/strict');
const path = require('node:path');
const express = require('express');
const jwt = require('jsonwebtoken');

process.env.JWT_SECRET = 'test-secret';

// The complaint the fake database returns, and the SQL it was asked to run
let complaint;
let writes;

const fakeDb = {
  async query(sql, params) {
    if (sql.includes('FROM complaints c')) return [[{ ...complaint }]];
    writes.push({ sql, params });
    return [{}];
  },
};

// Put the fake database into Node's module cache before the route loads db.js
require.cache[path.resolve(__dirname, '../db.js')] = {
  id: path.resolve(__dirname, '../db.js'),
  filename: path.resolve(__dirname, '../db.js'),
  loaded: true,
  exports: fakeDb,
};
const complaintRoutes = require('../routes/complaints');

let server;
let baseUrl;

before(async () => {
  const app = express();
  app.use(express.json());
  app.use('/api/complaints', complaintRoutes);
  await new Promise((resolve) => {
    server = app.listen(0, resolve);
  });
  baseUrl = `http://localhost:${server.address().port}`;
});

after(() => server.close());

function tokenFor(user) {
  return jwt.sign(user, process.env.JWT_SECRET);
}

async function changeStatus(user, status) {
  const res = await fetch(`${baseUrl}/api/complaints/1/status`, {
    method: 'PUT',
    headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${tokenFor(user)}` },
    body: JSON.stringify({ status }),
  });
  return { status: res.status, body: await res.json() };
}

const staff = { id: 7, name: 'Ravi', role: 'staff' };
const warden = { id: 1, name: 'Warden', role: 'warden' };

function setComplaint(status) {
  complaint = { id: 1, title: 'Fan not working', status, assigned_to: 7, student_email: 's@x.com', room_no: 'A-101' };
  writes = [];
}

test('staff can start work on an assigned complaint', async () => {
  setComplaint('assigned');
  const res = await changeStatus(staff, 'in_progress');
  assert.equal(res.status, 200);
  assert.ok(writes.some((w) => w.sql.startsWith('UPDATE complaints SET status')));
});

test('staff cannot re-open a closed complaint', async () => {
  setComplaint('closed');
  const res = await changeStatus(staff, 'in_progress');
  assert.equal(res.status, 400);
  assert.equal(res.body.error, 'Cannot change a complaint from closed to in_progress');
  assert.equal(writes.length, 0, 'nothing should be written to the database');
});

test('warden cannot set "assigned" without choosing staff', async () => {
  setComplaint('open');
  const res = await changeStatus(warden, 'assigned');
  assert.equal(res.status, 400);
  assert.equal(writes.length, 0);
});

test('warden can close a resolved complaint', async () => {
  setComplaint('resolved');
  const res = await changeStatus(warden, 'closed');
  assert.equal(res.status, 200);
});
