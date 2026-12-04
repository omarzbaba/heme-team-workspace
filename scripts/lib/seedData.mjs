// Turns the workshop plan (v7_data.json) into the documents the workspace starts with. Pure functions, no network.
import { randomInt } from 'node:crypto';

// Keep in step with the size limits in firestore.rules.
export const SEED_LIMITS = { dx: 200, who: 200, looks: 200, answer: 500, intro: 5000, piece: 2000, cellShort: 200, stationShort: 80, stationName: 200, kind: 100, lead: 200, push: 2000, listItems: 40, word: 6 };

// The names on the starting list are supplied by the caller (seed/roster.json, which is never committed).
// Roles stay blank: each person chooses their own when they first sign in.
const ROSTER_ID = /^[a-z0-9]{6,24}$/;
export function checkedRoster(roster) {
  if (!Array.isArray(roster) || roster.length === 0) throw new Error('The roster is empty: pass at least one { id, name }.');
  const seen = new Set();
  for (const { id, name } of roster) {
    if (!ROSTER_ID.test(id ?? '')) throw new Error(`Roster id "${id}" must be 6 to 24 lowercase letters or digits.`);
    if (seen.has(id)) throw new Error(`Roster id "${id}" appears twice.`);
    if (typeof name !== 'string' || name.trim().length < 2 || name.length > 80) throw new Error(`Roster name for "${id}" must be 2 to 80 characters.`);
    seen.add(id);
  }
  return roster;
}

const WORDS = ['amber', 'anchor', 'apple', 'arrow', 'aspen', 'badger', 'basil', 'beacon', 'birch', 'bridge', 'cactus', 'candle', 'canyon', 'cedar', 'cherry', 'cobalt', 'comet', 'copper', 'coral', 'cricket', 'daisy', 'delta', 'ember', 'falcon', 'fern', 'fjord', 'garnet', 'ginger', 'glacier', 'harbor', 'hazel', 'heron', 'iris', 'island', 'jasper', 'juniper', 'kettle', 'lantern', 'laurel', 'lemon', 'lilac', 'maple', 'marble', 'meadow', 'mint', 'nectar', 'oak', 'olive', 'orchid', 'otter', 'pebble', 'pepper', 'pine', 'plum', 'poppy', 'quartz', 'raven', 'river', 'robin', 'saddle', 'sage', 'sparrow', 'spruce', 'sunset', 'tulip', 'violet', 'willow', 'zephyr'];

export function generateTeamWord(pick = (max) => randomInt(max)) {
  const words = Array.from({ length: 3 }, () => WORDS[pick(WORDS.length)]);
  return `${words.join('-')}-${String(pick(100)).padStart(2, '0')}`;
}

// ---- Firestore REST encoding ----
export function toValue(v) {
  if (v === null || v === undefined) return { nullValue: null };
  if (typeof v === 'string') return { stringValue: v };
  if (typeof v === 'boolean') return { booleanValue: v };
  if (typeof v === 'number') return Number.isInteger(v) ? { integerValue: String(v) } : { doubleValue: v };
  if (v instanceof Date) return { timestampValue: v.toISOString() };
  if (Array.isArray(v)) return { arrayValue: { values: v.map(toValue) } };
  return { mapValue: { fields: toFields(v) } };
}
export const toFields = (obj) => Object.fromEntries(Object.entries(obj).map(([k, v]) => [k, toValue(v)]));

// ---- building the documents ----
const text = (v) => (v == null ? '' : String(v));

function checkedCases(plan) {
  const stationCount = plan.stations.length;
  for (const c of plan.cases) {
    if (c.pieces.length !== stationCount || c.short.length !== stationCount) {
      throw new Error(`Case ${c.n} has ${c.pieces.length} pieces and ${c.short.length} labels, but there are ${stationCount} stations (pieces must match).`);
    }
  }
  return plan.cases;
}

export function buildSeed(plan, { now = new Date(), word, roster } = {}) {
  if (typeof word !== 'string' || word.trim().length < SEED_LIMITS.word) throw new Error(`The team word must be at least ${SEED_LIMITS.word} characters.`);
  const people = checkedRoster(roster);
  const stamp = { rev: 1, updatedBy: 'seed', updatedAt: now };
  const docs = [];
  const add = (path, data) => docs.push({ path, data });

  const e = plan.event;
  add('plan/event', { title: text(e.title), org: text(e.org), hours: text(e.hours), workingDate: e.workingDate, backupDate: e.backupDate ?? null });
  add('plan/schedule', { items: plan.schedule.map((r) => ({ t: text(r.t), min: r.min ?? 0, name: text(r.name), detail: text(r.detail), where: text(r.where), lead: text(r.lead) })) });
  add('plan/gates', { items: plan.gates.map((g) => ({ id: g.id, name: g.name, offset: g.offset, note: text(g.note) })) });
  add('plan/objectives', { items: plan.objectives.map(([verb, body, station]) => ({ verb, text: body, station: text(station) })) });

  for (const s of plan.stations) {
    add(`stations/station${s.n}`, { n: s.n, short: s.short, name: s.name, kind: text(s.kind), lead: text(s.lead), see: s.see ?? [], prep: s.prep ?? [], push: text(s.push), ...stamp });
  }
  for (const c of checkedCases(plan)) {
    add(`cases/case${c.n}`, { n: c.n, dx: c.dx, who: text(c.who), looks: text(c.looks), answer: text(c.answer), intro: text(c.intro), keyStation: c.key, file: c.file ?? [], ...stamp });
    plan.stations.forEach((s, i) => add(`cells/c${c.n}s${s.n}`, { caseN: c.n, stationN: s.n, piece: c.pieces[i], short: c.short[i], ...stamp }));
  }
  for (const person of people) {
    add(`roster/${person.id}`, { name: person.name, role: '', claimed: false, uid: null, authVersion: 0, selfAdded: false, planner: false, hidden: false, createdAt: now });
  }
  add('config/gate', { word: word.trim().toLowerCase(), selfAdd: true });
  return { docs };
}

// ---- checks before anything is written ----
const RETIRED = [/preclinical/i, /first[- ]year/i, /second[- ]year/i, /\bEaster\b/i, /April 3\b/i, /REDCap/i, /Jarrett/i];
const LIMITS_BY_PATH = [
  [/^cases\//, { dx: SEED_LIMITS.dx, who: SEED_LIMITS.who, looks: SEED_LIMITS.looks, answer: SEED_LIMITS.answer, intro: SEED_LIMITS.intro }],
  [/^cells\//, { piece: SEED_LIMITS.piece, short: SEED_LIMITS.cellShort }],
  [/^stations\//, { short: SEED_LIMITS.stationShort, name: SEED_LIMITS.stationName, kind: SEED_LIMITS.kind, lead: SEED_LIMITS.lead, push: SEED_LIMITS.push }],
];

function* strings(value, trail = '') {
  if (typeof value === 'string') yield [trail, value];
  else if (Array.isArray(value)) for (const [i, v] of value.entries()) yield* strings(v, `${trail}[${i}]`);
  else if (value && typeof value === 'object' && !(value instanceof Date)) for (const [k, v] of Object.entries(value)) yield* strings(v, trail ? `${trail}.${k}` : k);
}

/** Returns a list of problems (empty when the data is clean). Does not look at config/gate. */
export function findProblems(docs) {
  const problems = [];
  for (const { path, data } of docs) {
    if (path.startsWith('config/')) continue;
    for (const [where, value] of strings(data)) {
      if (/[–—]/.test(value)) problems.push(`${path} ${where}: contains a dash character (em or en dash); use a comma, colon or full stop`);
      for (const pattern of RETIRED) if (pattern.test(value)) problems.push(`${path} ${where}: contains retired wording (${pattern})`);
    }
    const limits = LIMITS_BY_PATH.find(([re]) => re.test(path))?.[1] ?? {};
    for (const [field, max] of Object.entries(limits)) {
      if (typeof data[field] === 'string' && data[field].length > max) problems.push(`${path} ${field}: too long (${data[field].length} of ${max})`);
    }
    for (const list of ['see', 'prep', 'file']) {
      if (Array.isArray(data[list]) && data[list].length > SEED_LIMITS.listItems) problems.push(`${path} ${list}: too many items`);
    }
  }
  return problems;
}
