// Every change the workspace makes. Content edits carry a revision so two people cannot silently overwrite each other.
import { doc, runTransaction, serverTimestamp, writeBatch, addDoc, updateDoc, deleteDoc, collection } from 'firebase/firestore';
import { db } from './firebase.js';
import { AppError } from './errors.js';

export class ConflictError extends Error {
  constructor(current) { super('conflict'); this.name = 'ConflictError'; this.current = current; }
}

/** kind is cases, stations or cells. Throws ConflictError if somebody saved first. */
export async function saveWithRev(kind, id, baseRev, patch, personId) {
  const ref = doc(db, kind, id);
  await runTransaction(db, async (tx) => {
    const snap = await tx.get(ref);
    if (!snap.exists()) throw new AppError('That item no longer exists. Ask a planner.', 'data/missing');
    const current = snap.data();
    if (current.rev !== baseRev) throw new ConflictError({ id, ...current });
    tx.update(ref, { ...patch, rev: current.rev + 1, updatedBy: personId, updatedAt: serverTimestamp() });
  });
}

export const addNote = (ref, text, personId) =>
  addDoc(collection(db, 'notes'), { authorId: personId, ref, text, createdAt: serverTimestamp() });
export const deleteNote = (noteId) => deleteDoc(doc(db, 'notes', noteId));

export const saveAnswers = (uid, answers) => updateDoc(doc(db, 'members', uid), answers);

/** The first-time questions. Only dates that were answered are sent; "no" skips the walkthrough. */
export const finishFirstRun = (uid, { interest, availability, comment }) =>
  saveAnswers(uid, { interest, availability, ...(comment ? { comment } : {}), onboardedAt: serverTimestamp(), tourDone: false });
export const declineFirstRun = (uid) => saveAnswers(uid, { interest: 'no', onboardedAt: serverTimestamp(), tourDone: true });
export const markTourDone = (uid) => saveAnswers(uid, { tourDone: true });
export const saveOwnEntry = (personId, patch) => updateDoc(doc(db, 'roster', personId), patch);

// ---- planners only ----
export const addRosterName = (personId, name, role = '') =>
  writeBatch(db).set(doc(db, 'roster', personId), {
    name, role, claimed: false, uid: null, authVersion: 0, selfAdded: false, planner: false, hidden: false, createdAt: serverTimestamp(),
  }).commit();

export function resetCode(entry) {
  const batch = writeBatch(db);
  if (entry.uid) batch.delete(doc(db, 'members', entry.uid));
  // The member record (which holds the planner flag) is deleted, so the list must stop showing planner too.
  batch.update(doc(db, 'roster', entry.id), { claimed: false, uid: null, authVersion: (entry.authVersion ?? 0) + 1, planner: false });
  return batch.commit();
}

export function setPlanner(entry, value) {
  const batch = writeBatch(db);
  if (entry.uid) batch.update(doc(db, 'members', entry.uid), { planner: value });
  batch.update(doc(db, 'roster', entry.id), { planner: value });
  return batch.commit();
}

export const setHidden = (entry, hidden) => updateDoc(doc(db, 'roster', entry.id), { hidden });
export const updateRosterEntry = (entry, patch) => updateDoc(doc(db, 'roster', entry.id), patch);
export const removeEntry = (entry) => {
  const batch = writeBatch(db);
  if (entry.uid) batch.delete(doc(db, 'members', entry.uid));
  batch.delete(doc(db, 'roster', entry.id));
  return batch.commit();
};
