// utils/lifecycle.js — which status changes are allowed, and by whom.
//
//   open ──(warden assigns)──> assigned ──(staff)──> in_progress ──(staff)──> resolved ──(warden)──> closed
//
// "assigned" is only reached through the assign API (PUT /:id/assign), because it
// needs a staff member. The status API (PUT /:id/status) follows the table below.
// Without this table, staff could move a closed complaint back to "in_progress",
// or a warden could set "assigned" on a complaint that has nobody assigned.

const TRANSITIONS = {
  staff: {
    assigned: ['in_progress', 'resolved'], // start work, or fix it straight away
    in_progress: ['resolved'],
  },
  warden: {
    open: ['closed'],         // e.g. duplicate or invalid complaint
    assigned: ['closed'],
    in_progress: ['closed'],
    resolved: ['closed'],     // after checking the work
    closed: ['open'],         // re-open
  },
};

// Returns an error message (string) if the change is not allowed, or null if it is fine.
function checkStatusChange(role, from, to) {
  if (from === to) return `Already ${to}`;
  const allowed = (TRANSITIONS[role] || {})[from] || [];
  if (!allowed.includes(to)) {
    return `Cannot change a complaint from ${from} to ${to}`;
  }
  return null;
}

module.exports = { TRANSITIONS, checkStatusChange };
