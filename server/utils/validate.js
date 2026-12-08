// utils/validate.js — small hand-written input checks.
// We never trust data coming from the browser, so every route checks it here first.
// Each function returns an error message (string) or null if everything is fine.

// JSON values can be numbers, arrays or objects too. Calling .trim() on those throws,
// and an error thrown in an async Express 4 route stops the whole server.
// So we turn anything that is not a string into '' and the normal checks reject it.
function toText(value) {
  return typeof value === 'string' ? value.trim() : '';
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
  if (!Number.isInteger(Number(category_id))) return 'Choose a category';
  return null;
}

const STATUSES = ['open', 'assigned', 'in_progress', 'resolved', 'closed'];

module.exports = { toText, validateRegister, validateLogin, validateComplaint, STATUSES };
