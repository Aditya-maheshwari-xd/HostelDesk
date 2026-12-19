// Values longer than the users table allows (name 100, email 150, room number 20
// characters, see database/schema.sql). MySQL refused them with "Data too long for
// column", so a student typing a long room number such as "Block B, Room 214,
// 2nd floor" only saw "Something went wrong" (500). Now they get a 400 that says
// which field is too long, and nothing reaches the database.
const { test, before, after, beforeEach } = require('node:test');
const assert = require('node:assert/strict');
const path = require('node:path');
const express = require('express');

process.env.JWT_SECRET = 'test-secret';

let queries;
const fakeDb = {
  async query(sql, params) {
    queries.push({ sql, params });
    return [{ insertId: 5 }];
  },
};

const dbPath = path.resolve(__dirname, '../db.js');
require.cache[dbPath] = { id: dbPath, filename: dbPath, loaded: true, exports: fakeDb };
const authRoutes = require('../routes/auth');
const { validateRegister } = require('../utils/validate');

let server;
let baseUrl;

before(async () => {
  const app = express();
  app.use(express.json());
  app.use('/api/auth', authRoutes);
  await new Promise((resolve) => {
    server = app.listen(0, resolve);
  });
  baseUrl = `http://localhost:${server.address().port}`;
});

after(() => server.close());

beforeEach(() => {
  queries = [];
});

async function register(body) {
  const res = await fetch(`${baseUrl}/api/auth/register`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify(body),
    signal: AbortSignal.timeout(2000),
  });
  return { status: res.status, body: await res.json() };
}

const validUser = { name: 'Aman', email: 'aman@student.com', password: 'password123', room_no: 'A-101' };
const emailOfLength = (n) => 'a'.repeat(n - '@student.com'.length) + '@student.com';

const tooLong = [
  ['name', 'x'.repeat(101), 'Name is too long (max 100)'],
  ['email', emailOfLength(151), 'Email is too long (max 150)'],
  ['room_no', 'Block B, Room 214, 2nd floor', 'Room number is too long (max 20)'],
];
for (const [field, value, message] of tooLong) {
  test(`register rejects a too-long ${field}`, async () => {
    const res = await register({ ...validUser, [field]: value });
    assert.equal(res.status, 400);
    assert.equal(res.body.error, message);
    assert.equal(queries.length, 0);
  });
}

test('values exactly as long as their columns are still saved', async () => {
  const user = { ...validUser, name: 'x'.repeat(100), email: emailOfLength(150), room_no: 'R'.repeat(20) };
  const res = await register(user);
  assert.equal(res.status, 201);
  assert.equal(queries.length, 1);
  assert.deepEqual(queries[0].params.slice(0, 2), [user.name, user.email]);
  assert.equal(queries[0].params[4], user.room_no);
});

test('spaces around a name or room number do not count toward the limit', async () => {
  const res = await register({ ...validUser, name: `  ${'x'.repeat(100)}  `, room_no: ` ${'R'.repeat(20)} ` });
  assert.equal(res.status, 201);
  assert.equal(queries[0].params[0], 'x'.repeat(100));
  assert.equal(queries[0].params[4], 'R'.repeat(20));
});

test('characters are counted the way MySQL counts them, not as JavaScript units', () => {
  // '𝒜' is one character to MySQL but two units to JavaScript's .length
  assert.equal(validateRegister({ ...validUser, name: '𝒜'.repeat(100) }), null);
  assert.equal(validateRegister({ ...validUser, name: '𝒜'.repeat(101) }), 'Name is too long (max 100)');
});
