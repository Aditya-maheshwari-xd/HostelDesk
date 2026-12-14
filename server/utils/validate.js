// utils/validate.js — small hand-written input checks.
// We never trust data coming from the browser, so every route checks it here first.
// Each function returns an error message (string) or null if everything is fine.

// JSON values can be numbers, arrays or objects too. Calling .trim() on those throws,
// and an error thrown in an async Express 4 route stops the whole server.
// So we turn anything that is not a string into '' and the normal checks reject it.
function toText(value) {
  return typeof value === 'string' ? value.trim() : '';
}

// Ids (category, staff) arrive from the browser as numbers or as text like "3".
// Number('abc') or Number(undefined) is NaN, and mysql2 writes NaN into the SQL as a
// bare word (category_id = NaN), which MySQL reads as a column name and fails with 500.
// So we only accept a whole number from 1 up to the largest INT MySQL can store,
// and turn anything else (text, arrays, true, blanks) into null.
const MAX_ID = 2147483647;
function toId(value) {
  const text = typeof value === 'number' ? String(value) : toText(value);
  if (!/^\d+$/.test(text)) return null;
  const id = Number(text);
  return id >= 1 && id <= MAX_ID ? id : null;
}

function isEmail(value) {
  return typeof value === 'string' && /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(value);
}

function validateRegister({ name, email, password, room_no }) {
  if (toText(name).length < 2) return 'Name must be at least 2 characters';
  if (!isEmail(email)) return 'Enter a valid email';
  if (typeof password !== 'string' || password.length < 6) return 'Password must be at least 6 characters';
  if (toText(room_no) === '') return 'Room number is required';
  return null;
}

function validateLogin({ email, password }) {
  if (!isEmail(email)) return 'Enter a valid email';
  if (typeof password !== 'string' || !password) return 'Password is required';
  return null;
}

function validateComplaint({ title, description, category_id }) {
  if (toText(title).length < 5) return 'Title must be at least 5 characters';
  if (title.length > 150) return 'Title is too long (max 150)';
  if (toText(description).length < 10) return 'Description must be at least 10 characters';
  if (!toId(category_id)) return 'Choose a category';
  return null;
}

const STATUSES = ['open', 'assigned', 'in_progress', 'resolved', 'closed'];

module.exports = { toText, toId, validateRegister, validateLogin, validateComplaint, STATUSES };
