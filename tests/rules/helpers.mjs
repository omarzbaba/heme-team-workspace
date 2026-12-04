// Shared setup for the Firestore rules tests. Run through `npm run test:rules` (emulator required).
import { initializeTestEnvironment } from '@firebase/rules-unit-testing';
import { doc, setDoc, serverTimestamp, writeBatch, Timestamp, setLogLevel } from 'firebase/firestore';
import fs from 'node:fs';

setLogLevel('silent'); // denied writes are expected in these tests
export const PROJECT_ID = 'demo-heme';
export const WORD = 'maple-comet-ridge-47';
export const ROLES = [
  'Attending physician',
  'Fellow',
  'Resident',
  'Laboratory technologist',
  'Education or program staff',
  'Other',
];

export const createEnv = () =>
  initializeTestEnvironment({
    projectId: PROJECT_ID,
    firestore: { rules: fs.readFileSync(new URL('../../firestore.rules', import.meta.url), 'utf8') },
  });

/** The made-up sign-in address of a name; the same recipe as src/lib/emailFor.js. A reset bumps the version. */
export const emailFor = (personId, version = 0) => `${personId}${version > 0 ? `-v${version}` : ''}@heme-team.example`;

// The baseline members signed in with the address of their own name. Everybody else (uGate, uPlain...) is anonymous unless told otherwise.
const BASELINE_PERSON = { uOkafor: 'oka00001', uAdler: 'adl00001', uJane: 'jane0001', uSam: 'sam00001' };

/**
 * A Firestore handle for a signed-in user, or a signed-out visitor when uid is null.
 * A real linked account carries its email in the token, so baseline members get theirs automatically;
 * pass { email } to act as an account with some other address, or { email: null } for one with no address at all.
 */
export const dbAs = (env, uid, { email } = {}) => {
  if (!uid) return env.unauthenticatedContext().firestore();
  const address = email === undefined ? (BASELINE_PERSON[uid] ? emailFor(BASELINE_PERSON[uid]) : null) : email;
  return env.authenticatedContext(uid, address ? { email: address } : {}).firestore();
};

/** A visitor who has linked the made-up address of a name (the step just before claiming or adding it). */
export const dbAsLinked = (env, uid, personId, version = 0) => dbAs(env, uid, { email: emailFor(personId, version) });

const rosterEntry = (over = {}) => ({
  name: 'Test Person', role: '', claimed: false, uid: null, authVersion: 0,
  selfAdded: false, planner: false, hidden: false, createdAt: Timestamp.now(), ...over,
});
const memberEntry = (personId, over = {}) => ({ personId, planner: false, createdAt: Timestamp.now(), ...over });
const meta = { rev: 1, updatedBy: 'seed', updatedAt: Timestamp.now() };

/**
 * Baseline: one unclaimed name (riv00001), two planners (oka00001/uOkafor, adl00001/uAdler),
 * two ordinary members (jane0001/uJane, sam00001/uSam), one visitor who knows the word but has no name yet (uGate).
 */
export async function seedBaseline(env) {
  await env.clearFirestore();
  await env.withSecurityRulesDisabled(async (ctx) => {
    const db = ctx.firestore();
    const put = (path, data) => setDoc(doc(db, path), data);
    await put('config/gate', { word: WORD, selfAdd: true });
    await put('gate/uGate', { word: WORD });
    await put('gate/uOkafor', { word: WORD });
    await put('gate/uAdler', { word: WORD });
    await put('gate/uJane', { word: WORD });
    await put('gate/uSam', { word: WORD });
    await put('roster/riv00001', rosterEntry({ name: 'Elena Rivera' }));
    await put('roster/oka00001', rosterEntry({ name: 'Kofi Okafor', role: 'Attending physician', claimed: true, uid: 'uOkafor', planner: true }));
    await put('roster/adl00001', rosterEntry({ name: 'Alex Adler', role: 'Attending physician', claimed: true, uid: 'uAdler', planner: true }));
    await put('roster/jane0001', rosterEntry({ name: 'Jane Roe', role: 'Fellow', claimed: true, uid: 'uJane' }));
    await put('roster/sam00001', rosterEntry({ name: 'Sam Doe', role: 'Resident', claimed: true, uid: 'uSam' }));
    await put('members/uSam', memberEntry('sam00001'));
    await put('members/uOkafor', memberEntry('oka00001', { planner: true }));
    await put('members/uAdler', memberEntry('adl00001', { planner: true }));
    await put('members/uJane', memberEntry('jane0001'));
    await put('plan/event', { title: 'Hematopathology workshop', workingDate: '2027-04-10', backupDate: '2027-05-01', ...meta });
    await put('cases/case1', { n: 1, dx: 'Example diagnosis one', who: '68-year-old man', looks: 'Looks like example one', answer: 'Example answer one', intro: 'Three months of fatigue.', keyStation: 4, file: ['Smear'], ...meta });
    await put('stations/station1', { n: 1, short: 'The scope', name: 'The multi-head scope', kind: 'Morphology', lead: 'Dr. Rivera', see: ['A normal smear'], prep: ['Glass'], push: 'Smears', ...meta });
    await put('cells/c1s1', { caseN: 1, stationN: 1, piece: 'Giant oval red cells', short: 'Six-lobed neutrophil', ...meta });
    await put('notes/note0001', { authorId: 'jane0001', ref: 'case1', text: 'First thought.', createdAt: Timestamp.now() });
  });
}

// ---- payload builders that mirror what the app writes ----
export const selfAddRoster = (uid, over = {}) => ({
  name: 'Pat Lee', role: 'Fellow', claimed: true, uid, authVersion: 0,
  selfAdded: true, planner: false, hidden: false, createdAt: serverTimestamp(), ...over,
});
export const memberDoc = (personId, over = {}) => ({ personId, planner: false, createdAt: serverTimestamp(), ...over });

/** The claim of a listed name: one batch, exactly as the app sends it. */
export function claimBatch(db, uid, personId, { role = 'Fellow', roster = {}, member = {} } = {}) {
  const b = writeBatch(db);
  b.update(doc(db, 'roster', personId), { claimed: true, uid, role, ...roster });
  b.set(doc(db, 'members', uid), memberDoc(personId, member));
  return b;
}

/** Adding yourself under a new name: one batch. */
export function selfAddBatch(db, uid, personId, { roster = {}, member = {} } = {}) {
  const b = writeBatch(db);
  b.set(doc(db, 'roster', personId), selfAddRoster(uid, roster));
  b.set(doc(db, 'members', uid), memberDoc(personId, member));
  return b;
}

/** The meta fields every content edit carries. */
export const editMeta = (rev, personId) => ({ rev, updatedBy: personId, updatedAt: serverTimestamp() });
