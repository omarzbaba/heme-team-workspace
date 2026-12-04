// Everything about who is signed in: the team word, picking a name, setting and using an access code.
import {
  signInAnonymously, signInWithEmailAndPassword, linkWithCredential, EmailAuthProvider, signOut as fbSignOut, deleteUser,
  setPersistence, browserLocalPersistence, browserSessionPersistence, updatePassword, reauthenticateWithCredential,
} from 'firebase/auth';
import { doc, setDoc, getDoc, getDocs, collection, writeBatch, serverTimestamp, waitForPendingWrites } from 'firebase/firestore';
import { auth, db } from './firebase.js';
import { emailFor } from './emailFor.js';
import { normalizeCode, newPersonId } from './validate.js';
import { normalizeWord, hasJoinWord, wordFromHash } from './teamWord.js';
import { parseStarted, withStarted, withoutStarted } from './startedSignUps.js';
import { readStored as read, writeStored as write, removeStored as remove } from './safeStorage.js';
import { AppError, isBadCredential } from './errors.js';
import { STORAGE } from './constants.js';

// Storage can be switched off on locked-down computers, so it is only ever reached through these guarded helpers (see safeStorage.js).
const session = () => sessionStorage; // this tab only
const local = () => localStorage; // kept for good

// ---- the team word ----
// It is kept for this browser session only (so a reload does not ask again). It is cleared once someone is signed in and on
// every sign-out, so the next person on a shared computer has to type it themselves.
let wordInMemory = '';
let joinLinkWord = '';
export const savedWord = () => wordInMemory || read(session, STORAGE.word);
/** A word that arrived in a link is for the sign-in screens only: it is dropped as soon as anyone is signed in. */
export const dropJoinWord = () => { joinLinkWord = ''; };
export const forgetWord = () => { wordInMemory = ''; dropJoinWord(); remove(session, STORAGE.word); };
const rememberWord = (word) => { wordInMemory = word; write(session, STORAGE.word, word); };

/** A link like ...#join=word carries the team word: it is taken out of the address bar at once. Returns true when it found one. */
export function captureJoinLink() {
  if (!hasJoinWord(location.hash)) return false;
  joinLinkWord = wordFromHash(location.hash);
  history.replaceState(null, '', location.pathname + location.search);
  return joinLinkWord !== '';
}
export const takeJoinWord = () => { const word = joinLinkWord; joinLinkWord = ''; return word; };

// A short message to show on the next screen of the sign-in pages (for example after a sign-up had to be undone).
let notice = '';
const setNotice = (message) => { notice = message; };
export const takeNotice = () => { const message = notice; notice = ''; return message; };

/** The list of names, read fresh from the server. */
export const loadRoster = async () => (await getDocs(collection(db, 'roster'))).docs.map((d) => ({ id: d.id, ...d.data() }));

/** Writes this visitor's gate pass. The rules compare the word with the real one, so a wrong word is refused here. */
async function recordWord(word) {
  try {
    await setDoc(doc(db, 'gate', auth.currentUser.uid), { word });
  } catch (err) {
    if (err?.code === 'permission-denied') throw new AppError('That team word did not match. Check the invitation and try again.', 'gate/bad-word');
    throw err;
  }
}

/** Pass the team word gate and return the list of names. The word is always checked, even if this visitor passed it earlier. */
export async function openGate(rawWord) {
  const word = normalizeWord(rawWord);
  if (!word) throw new AppError('Please type the team word.', 'gate/empty');
  if (!auth.currentUser) {
    await setPersistence(auth, browserSessionPersistence);
    await signInAnonymously(auth);
  }
  await recordWord(word);
  rememberWord(word);
  return loadRoster();
}

// ---- joining ----
// Joining is two steps (make the code, then take the name). While it runs the store must not treat a missing member record as a problem.
let joining = false;
let onJoinFailed = () => {};
export const isJoining = () => joining;
export const setJoinFailedHandler = (fn) => { onJoinFailed = fn; };
async function joinWith(task) {
  joining = true;
  try { await task(); } catch (err) { onJoinFailed(); throw err; } finally { joining = false; }
}

const persistenceFor = (remember) => (remember ? browserLocalPersistence : browserSessionPersistence);

async function linkAccount(email, password, remember) {
  const user = auth.currentUser;
  if (!user?.isAnonymous) throw new AppError('Please start again from the team word.', 'session/not-anonymous');
  await setPersistence(auth, persistenceFor(remember));
  await linkWithCredential(user, EmailAuthProvider.credential(email, password));
  return auth.currentUser;
}

// ---- sign-ups begun in this browser ----
// Joining is two steps: the sign-in account is made, then the name is taken. If the second never happened, the browser that made the
// account may carry on with the same code. Any other account at the address was made somewhere else (maybe on purpose, by somebody
// who knows the team word), so it is never signed in to from here, whatever code is typed.
const startedList = () => parseStarted(read(local, STORAGE.signUpsStarted));
const saveStarted = (list) => (list.length ? write(local, STORAGE.signUpsStarted, JSON.stringify(list)) : remove(local, STORAGE.signUpsStarted));
const markStarted = (email) => saveStarted(withStarted(startedList(), email));
const unmarkStarted = (email) => saveStarted(withoutStarted(startedList(), email));
const startedHere = (email) => startedList().includes(email);

const NOT_STARTED_HERE = 'This name has an unfinished sign-up that was started on another computer or browser. Ask a planner to reset the sign-up for this name, then try again.';
const OTHER_CODE_HERE = 'This sign-up was started here with a different access code. Type that code, or ask a planner to reset the sign-up for this name.';

/** Carry on a sign-up that this browser began earlier. */
async function signInToEarlierSignUp(email, password) {
  try {
    await signInWithEmailAndPassword(auth, email, password);
  } catch (err) {
    if (isBadCredential(err)) throw new AppError(OTHER_CODE_HERE, 'auth/exists');
    throw err;
  }
  await recordWord(savedWord()); // the account found has to pass the gate in its own right
  return auth.currentUser;
}

/** The name is taken, so nothing is left to finish. `email` is the sign-in address, when the sign-up has one that is remembered. */
function finishSignUp(email) {
  if (email) unmarkStarted(email);
  remove(session, STORAGE.pendingClaim);
  forgetWord();
}

const claimBatch = (uid, person, role) => {
  const batch = writeBatch(db);
  batch.update(doc(db, 'roster', person.id), { claimed: true, uid, role });
  batch.set(doc(db, 'members', uid), { personId: person.id, planner: false, createdAt: serverTimestamp() });
  return batch.commit();
};

const selfAddBatch = (uid, personId, name, role) => {
  const batch = writeBatch(db);
  batch.set(doc(db, 'roster', personId), { name, role, claimed: true, uid, authVersion: 0, selfAdded: true, planner: false, hidden: false, createdAt: serverTimestamp() });
  batch.set(doc(db, 'members', uid), { personId, planner: false, createdAt: serverTimestamp() });
  return batch.commit();
};

/** First time on a listed name: make the access code and take the name. If an earlier try in this browser stopped halfway, the same code carries on from there. */
export const claimListedName = ({ person, role, code, remember }) => joinWith(async () => {
  const email = emailFor(person.id, person.authVersion ?? 0);
  const password = normalizeCode(code);
  let user;
  let resumed = false;
  try {
    user = await linkAccount(email, password, remember);
  } catch (err) {
    if (err?.code !== 'auth/email-already-in-use') throw err;
    if (!startedHere(email)) throw new AppError(NOT_STARTED_HERE, 'auth/exists');
    user = await signInToEarlierSignUp(email, password);
    resumed = true;
  }
  if (!resumed) markStarted(email); // the account was made here, so only this browser may carry the sign-up on
  write(session, STORAGE.pendingClaim, JSON.stringify({ kind: 'claim', person, role, email }));
  const alreadyIn = resumed && (await getDoc(doc(db, 'members', user.uid))).exists();
  if (!alreadyIn) await claimBatch(user.uid, person, role);
  finishSignUp(email);
});

const CLOSED_MESSAGE = 'Adding new names is closed right now. Ask a planner to add you to the list.';

/** The planners have switched adding new names off. Undo the half-made sign-in so nothing is left behind, and say so on the list. */
async function undoSignUp(user) {
  remove(session, STORAGE.pendingClaim);
  setNotice(CLOSED_MESSAGE);
  await deleteUser(user).catch(() => fbSignOut(auth));
  throw new AppError(CLOSED_MESSAGE, 'join/closed');
}

/** First time with a new name: make the entry, the access code and the member record. */
export const addNewName = ({ name, role, code, remember }) => joinWith(async () => {
  const personId = newPersonId();
  const user = await linkAccount(emailFor(personId, 0), normalizeCode(code), remember);
  write(session, STORAGE.pendingClaim, JSON.stringify({ kind: 'add', personId, name, role }));
  try {
    await selfAddBatch(user.uid, personId, name, role);
  } catch (err) {
    if (err?.code === 'permission-denied') await undoSignUp(user);
    throw err;
  }
  finishSignUp();
});

/** If the second step of joining failed (a dropped connection, say), try it again. Returns true when it worked. */
export async function retryPendingClaim() {
  const user = auth.currentUser;
  const raw = read(session, STORAGE.pendingClaim);
  if (!user || user.isAnonymous || !raw) return false;
  let pending;
  try { pending = JSON.parse(raw); } catch { remove(session, STORAGE.pendingClaim); return false; }
  try {
    if (pending.kind === 'claim') await claimBatch(user.uid, pending.person, pending.role);
    else await selfAddBatch(user.uid, pending.personId, pending.name, pending.role);
    finishSignUp(pending.email);
    return true;
  } catch {
    remove(session, STORAGE.pendingClaim);
    return false;
  }
}

// ---- coming back ----
export async function signInWithCode({ person, code, remember }) {
  await setPersistence(auth, persistenceFor(remember));
  await signInWithEmailAndPassword(auth, emailFor(person.id, person.authVersion ?? 0), normalizeCode(code));
  forgetWord();
}

const PENDING_WRITES_WAIT_MS = 3000;

/** Signing out also forgets the team word, so the next person on this computer has to type it. */
export async function signOutNow() {
  remove(session, STORAGE.pendingClaim);
  forgetWord();
  // Let a change that is still being saved finish first, but never keep someone waiting for long.
  if (auth.currentUser && !auth.currentUser.isAnonymous) {
    await Promise.race([waitForPendingWrites(db).catch(() => {}), new Promise((resolve) => setTimeout(resolve, PENDING_WRITES_WAIT_MS))]);
  }
  await fbSignOut(auth);
}

export async function changeAccessCode({ current, next }) {
  const user = auth.currentUser;
  if (!user?.email) throw new AppError('Please sign in again first.', 'session/no-user');
  await reauthenticateWithCredential(user, EmailAuthProvider.credential(user.email, normalizeCode(current)));
  await updatePassword(user, normalizeCode(next));
}
