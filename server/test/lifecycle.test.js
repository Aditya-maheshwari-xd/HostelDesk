// Unit tests for the complaint lifecycle rules. Run with: npm test
const { test } = require('node:test');
const assert = require('node:assert/strict');
const { checkStatusChange } = require('../utils/lifecycle');

test('staff can start work on an assigned complaint', () => {
  assert.equal(checkStatusChange('staff', 'assigned', 'in_progress'), null);
});

test('staff can resolve an assigned or in-progress complaint', () => {
  assert.equal(checkStatusChange('staff', 'assigned', 'resolved'), null);
  assert.equal(checkStatusChange('staff', 'in_progress', 'resolved'), null);
});

test('staff cannot move a resolved or closed complaint back to in progress', () => {
  assert.equal(
    checkStatusChange('staff', 'resolved', 'in_progress'),
    'Cannot change a complaint from resolved to in_progress'
  );
  assert.equal(
    checkStatusChange('staff', 'closed', 'in_progress'),
    'Cannot change a complaint from closed to in_progress'
  );
  assert.notEqual(checkStatusChange('staff', 'closed', 'resolved'), null);
});

test('warden can close a complaint from any open state', () => {
  for (const from of ['open', 'assigned', 'in_progress', 'resolved']) {
    assert.equal(checkStatusChange('warden', from, 'closed'), null, `from ${from}`);
  }
});

test('warden can re-open a closed complaint', () => {
  assert.equal(checkStatusChange('warden', 'closed', 'open'), null);
});

test('"assigned" can only be reached through the assign API', () => {
  assert.notEqual(checkStatusChange('warden', 'open', 'assigned'), null);
  assert.notEqual(checkStatusChange('warden', 'closed', 'assigned'), null);
});

test('setting the same status again is rejected', () => {
  assert.equal(checkStatusChange('warden', 'closed', 'closed'), 'Already closed');
  assert.equal(checkStatusChange('staff', 'resolved', 'resolved'), 'Already resolved');
});

test('students and unknown roles cannot change status', () => {
  assert.notEqual(checkStatusChange('student', 'open', 'closed'), null);
  assert.notEqual(checkStatusChange('admin', 'open', 'closed'), null);
});
