// One small shared state object. Every change makes a new object, and listeners are told once per frame.
import { onIdTokenChanged } from 'firebase/auth';
import { collection, doc, onSnapshot } from 'firebase/firestore';
import { auth, db } from './firebase.js';
import { retryPendingClaim, isJoining, setJoinFailedHandler } from './session.js';

const EMPTY_CONTENT = { roster: [], cases: [], stations: [], cells: [], notes: [], plan: {}, members: [], loaded: {} };
let state = Object.freeze({
  authReady: false, user: null, member: null, memberLoaded: false,
  access: Object.freeze({ step: 'boot', roster: [], person: null, error: '' }),
  ...EMPTY_CONTENT,
});
const listeners = new Set();
let scheduled = false;

export const getState = () => state;
export function subscribe(listener) { listeners.add(listener); return () => listeners.delete(listener); }

export function update(patch) {
  state = Object.freeze({ ...state, ...patch });
  if (scheduled) return;
  scheduled = true;
  requestAnimationFrame(() => { scheduled = false; listeners.forEach((fn) => fn(state)); });
}
export const updateAccess = (patch) => update({ access: Object.freeze({ ...state.access, ...patch }) });

const withId = (d) => ({ id: d.id, ...d.data() });

const RETRY_LIMIT = 3;
const RETRY_MS = 1200;
let stopMember = () => {};
let stopContent = [];
let contentForPlanner = null;
let contentGeneration = 0; // a retry from an older set of lists must never start after the lists were restarted

/** One live list. If the server refuses it (for example a moment before a new member record is accepted), try again a few times. */
function subscribeList(name, apply, onFirstData, generation) {
  const handle = { unsubscribe: () => {}, timer: 0 };
  const open = (attempt) => {
    handle.unsubscribe = onSnapshot(collection(db, name), (snap) => { apply(snap); onFirstData(); }, (err) => {
      console.warn(`The ${name} list could not be read (${err?.code ?? 'unknown'}).`);
      if (attempt < RETRY_LIMIT && generation === contentGeneration) handle.timer = setTimeout(() => open(attempt + 1), RETRY_MS);
    });
  };
  open(0);
  return () => { clearTimeout(handle.timer); handle.unsubscribe(); };
}

function startContent(isPlanner) {
  stopContent.forEach((stop) => stop());
  contentForPlanner = isPlanner;
  contentGeneration += 1;
  const generation = contentGeneration;
  const mark = (key) => update({ loaded: { ...state.loaded, [key]: true } });
  const list = (name, key) => subscribeList(name, (snap) => update({ [key]: snap.docs.map(withId) }), () => mark(key), generation);
  stopContent = [
    list('roster', 'roster'), list('cases', 'cases'), list('stations', 'stations'), list('cells', 'cells'), list('notes', 'notes'),
    subscribeList('plan', (snap) => update({ plan: Object.fromEntries(snap.docs.map((d) => [d.id, d.data()])) }), () => mark('plan'), generation),
  ];
  if (isPlanner) stopContent.push(list('members', 'members'));
}

function stopAll() {
  stopMember();
  stopContent.forEach((stop) => stop());
  stopContent = [];
  contentForPlanner = null;
  contentGeneration += 1;
}

function watchMember(uid) {
  stopMember = onSnapshot(doc(db, 'members', uid), { includeMetadataChanges: true }, async (snap) => {
    if (!snap.exists()) {
      if (snap.metadata.fromCache) return; // not answered by the server yet (for example no connection): not the same as "no record"
      if (isJoining()) return; // the second step of joining is still running
      // If that step was interrupted earlier, finish it before calling this an orphan.
      if (await retryPendingClaim()) return;
      update({ member: null, memberLoaded: true });
      return;
    }
    const member = { uid, ...snap.data() };
    update({ member, memberLoaded: true });
    // The lists are readable only once the server has accepted the member record, so wait for that before opening them.
    if (!snap.metadata.hasPendingWrites && contentForPlanner !== (member.planner === true)) startContent(member.planner === true);
  }, (err) => {
    console.warn(`The member record could not be read (${err?.code ?? 'unknown'}).`);
    update({ member: null, memberLoaded: true });
  });
}

let lastIdentity = '';
export function attachAuth() {
  // A token change also fires when an anonymous visitor becomes a named person, which a plain sign-in listener would miss.
  setJoinFailedHandler(() => { if (state.user && !state.user.isAnonymous && !state.member) update({ memberLoaded: true }); });
  return onIdTokenChanged(auth, (user) => {
    const identity = user ? `${user.uid}:${user.isAnonymous}` : 'signed-out';
    if (identity === lastIdentity && state.authReady) return;
    lastIdentity = identity;
    stopAll();
    update({ authReady: true, user, member: null, memberLoaded: false, ...EMPTY_CONTENT });
    if (user && !user.isAnonymous) watchMember(user.uid);
  });
}

// ---- helpers for views ----
export const contentReady = (s) => ['roster', 'cases', 'stations', 'cells', 'notes', 'plan'].every((k) => s.loaded[k]);
export const isPlanner = (s) => s.member?.planner === true;
export const myEntry = (s) => s.roster.find((r) => r.id === s.member?.personId) ?? null;
export const nameOf = (s, personId) => s.roster.find((r) => r.id === personId)?.name ?? 'Someone';
