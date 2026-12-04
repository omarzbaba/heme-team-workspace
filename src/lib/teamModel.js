// Who is on the team, and what the planners need to know about them. Pure functions, no browser needed.
import { sortRoster } from './validate.js';
import { DATE_KEYS } from './constants.js';

/** One row per name on the list, paired with that person's private answers (planners only receive those). */
export function teamRows(roster = [], members = []) {
  const byPerson = new Map(members.map((m) => [m.personId, m]));
  return sortRoster(roster).map((entry) => ({ entry, member: byPerson.get(entry.id) ?? null }));
}

export function splitHidden(rows) {
  return { shown: rows.filter((r) => r.entry.hidden !== true), hidden: rows.filter((r) => r.entry.hidden === true) };
}

const tally = (rows, pick) => {
  const counts = { yes: 0, maybe: 0, no: 0, unanswered: 0 };
  for (const { member } of rows) {
    if (!member) continue;
    const answer = pick(member);
    if (answer === 'yes' || answer === 'maybe' || answer === 'no') counts[answer] += 1;
    else counts.unanswered += 1;
  }
  return counts;
};

export function summarize(rows) {
  const signedUp = rows.filter((r) => r.member).length;
  return {
    total: rows.length,
    signedUp,
    notYet: rows.length - signedUp,
    interest: tally(rows, (m) => m.interest),
    dates: Object.fromEntries(DATE_KEYS.map(({ key }) => [key, tally(rows, (m) => m.availability?.[key])])),
  };
}
