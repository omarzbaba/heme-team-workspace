// Dates are plain "YYYY-MM-DD" strings and are handled in UTC so a time zone can never move a day.
const DAY_MS = 86400000;
const parse = (iso) => { const [y, m, d] = iso.split('-').map(Number); return Date.UTC(y, m - 1, d); };
const toIso = (ms) => new Date(ms).toISOString().slice(0, 10);

export const addDays = (iso, n) => toIso(parse(iso) + n * DAY_MS);
export const daysBetween = (fromIso, toIsoDate) => Math.round((parse(toIsoDate) - parse(fromIso)) / DAY_MS);
export const dueDateFor = (workingDate, offset) => addDays(workingDate, offset);

const fmt = (iso, options) => new Intl.DateTimeFormat('en-US', { timeZone: 'UTC', ...options }).format(parse(iso));
export const formatLongDate = (iso) => fmt(iso, { weekday: 'long', month: 'long', day: 'numeric', year: 'numeric' });
export const formatShortDate = (iso) => fmt(iso, { weekday: 'short', month: 'short', day: 'numeric' });

/** overdue, week (today through 7 days), soon (up to 30 days), later. */
export function dueStatus(dueIso, todayIso) {
  const days = daysBetween(todayIso, dueIso);
  if (days < 0) return 'overdue';
  if (days <= 7) return 'week';
  if (days <= 30) return 'soon';
  return 'later';
}

export const todayIso = () => {
  const now = new Date();
  return `${now.getFullYear()}-${String(now.getMonth() + 1).padStart(2, '0')}-${String(now.getDate()).padStart(2, '0')}`;
};
