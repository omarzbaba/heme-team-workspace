// Deadlines are stored as "days before the leading date", so they all move when that date moves.
import { addDays } from './dates.js';

/** The gates of a plan with a calendar date on each, in the order they are stored. Empty until the plan has a leading date. */
export function deadlinesFor(plan) {
  const base = plan?.event?.workingDate;
  if (!base) return [];
  return (plan.gates?.items ?? []).map((gate) => ({ ...gate, due: addDays(base, gate.offset) }));
}

/** The earliest deadline that is today or later (an entry of the given list), or null. */
export function nextDeadline(deadlines, today) {
  return [...deadlines].filter((d) => d.due >= today).sort((a, b) => a.due.localeCompare(b.due))[0] ?? null;
}
