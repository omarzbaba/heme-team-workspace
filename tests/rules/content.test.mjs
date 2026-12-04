import { describe, it, before, after, beforeEach } from 'node:test';
import { assertFails, assertSucceeds } from '@firebase/rules-unit-testing';
import { doc, getDoc, getDocs, collection, setDoc, updateDoc, deleteDoc, deleteField, serverTimestamp } from 'firebase/firestore';
import { createEnv, seedBaseline, dbAs, editMeta } from './helpers.mjs';

let env;
before(async () => { env = await createEnv(); });
after(async () => { await env.cleanup(); });
beforeEach(async () => { await seedBaseline(env); });

const PATHS = ['cases/case1', 'stations/station1', 'cells/c1s1', 'plan/event', 'notes/note0001'];

describe('reading the workspace', () => {
  it('lets every member read cases, stations, the map, the plan and the notes', async () => {
    for (const p of PATHS) await assertSucceeds(getDoc(doc(dbAs(env, 'uJane'), p)));
    for (const c of ['cases', 'stations', 'cells', 'plan', 'notes']) await assertSucceeds(getDocs(collection(dbAs(env, 'uJane'), c)));
  });
  it('keeps it all from visitors who only passed the gate, signed-in strangers and signed-out visitors', async () => {
    for (const uid of ['uGate', 'uPlain', null]) {
      for (const p of PATHS) await assertFails(getDoc(doc(dbAs(env, uid), p)));
    }
  });
});

describe('an edit cannot strip a document', () => {
  it('refuses to delete a field that was there', async () => {
    for (const field of ['dx', 'intro', 'answer', 'who']) {
      await assertFails(updateDoc(doc(dbAs(env, 'uJane'), 'cases/case1'), { [field]: deleteField(), ...editMeta(2, 'jane0001') }));
    }
    await assertFails(updateDoc(doc(dbAs(env, 'uJane'), 'stations/station1'), { name: deleteField(), ...editMeta(2, 'jane0001') }));
    await assertFails(updateDoc(doc(dbAs(env, 'uJane'), 'cells/c1s1'), { piece: deleteField(), ...editMeta(2, 'jane0001') }));
  });
  it('still lets a field be set to an empty text', async () => {
    await assertSucceeds(updateDoc(doc(dbAs(env, 'uJane'), 'cases/case1'), { intro: '', ...editMeta(2, 'jane0001') }));
  });
});

describe('editing a case', () => {
  it('lets a member change an editable field when the revision goes up by one', async () => {
    await assertSucceeds(updateDoc(doc(dbAs(env, 'uJane'), 'cases/case1'), { dx: 'Example answer one', ...editMeta(2, 'jane0001') }));
  });
  it('refuses an edit that does not raise the revision (a stale copy)', async () => {
    await assertFails(updateDoc(doc(dbAs(env, 'uJane'), 'cases/case1'), { dx: 'Other', ...editMeta(1, 'jane0001') }));
    await assertFails(updateDoc(doc(dbAs(env, 'uJane'), 'cases/case1'), { dx: 'Other', ...editMeta(3, 'jane0001') }));
  });
  it('refuses an edit signed with somebody else\'s name', async () => {
    await assertFails(updateDoc(doc(dbAs(env, 'uJane'), 'cases/case1'), { dx: 'Other', ...editMeta(2, 'adl00001') }));
  });
  it('refuses an edit without a trustworthy time stamp', async () => {
    await assertFails(updateDoc(doc(dbAs(env, 'uJane'), 'cases/case1'), { dx: 'Other', rev: 2, updatedBy: 'jane0001', updatedAt: new Date('2020-01-01') }));
  });
  it('refuses a change to a field that is not editable', async () => {
    await assertFails(updateDoc(doc(dbAs(env, 'uJane'), 'cases/case1'), { n: 9, ...editMeta(2, 'jane0001') }));
  });
  it('lets only planners create or delete a case', async () => {
    const fresh = { n: 6, dx: 'New', who: '', looks: '', answer: '', intro: '', keyStation: 1, file: [], ...editMeta(1, 'jane0001') };
    await assertFails(setDoc(doc(dbAs(env, 'uJane'), 'cases/case6'), fresh));
    await assertFails(deleteDoc(doc(dbAs(env, 'uJane'), 'cases/case1')));
    await assertSucceeds(setDoc(doc(dbAs(env, 'uOkafor'), 'cases/case6'), { ...fresh, updatedBy: 'oka00001' }));
    await assertSucceeds(deleteDoc(doc(dbAs(env, 'uOkafor'), 'cases/case1')));
  });
  it('refuses a text field that is far too long', async () => {
    await assertFails(updateDoc(doc(dbAs(env, 'uJane'), 'cases/case1'), { intro: 'x'.repeat(5001), ...editMeta(2, 'jane0001') }));
  });
});

describe('editing a station', () => {
  it('lets a member change an editable field with the next revision', async () => {
    await assertSucceeds(updateDoc(doc(dbAs(env, 'uJane'), 'stations/station1'), { prep: ['Glass', 'Camera'], lead: 'Dr. Rivera', ...editMeta(2, 'jane0001') }));
  });
  it('refuses a stale revision', async () => {
    await assertFails(updateDoc(doc(dbAs(env, 'uJane'), 'stations/station1'), { lead: 'Dr. Rivera', ...editMeta(1, 'jane0001') }));
  });
  it('refuses a change to the station number', async () => {
    await assertFails(updateDoc(doc(dbAs(env, 'uJane'), 'stations/station1'), { n: 3, ...editMeta(2, 'jane0001') }));
  });
  it('lets only planners create or delete a station', async () => {
    await assertFails(deleteDoc(doc(dbAs(env, 'uJane'), 'stations/station1')));
    await assertSucceeds(deleteDoc(doc(dbAs(env, 'uOkafor'), 'stations/station1')));
  });
});

describe('editing the map', () => {
  it('lets a member change what a case shows at a station', async () => {
    await assertSucceeds(updateDoc(doc(dbAs(env, 'uJane'), 'cells/c1s1'), { piece: 'Giant oval red cells and a six-lobed neutrophil.', short: 'Hypersegmented', ...editMeta(2, 'jane0001') }));
  });
  it('refuses a stale revision or a change to which cell it is', async () => {
    await assertFails(updateDoc(doc(dbAs(env, 'uJane'), 'cells/c1s1'), { piece: 'x', ...editMeta(1, 'jane0001') }));
    await assertFails(updateDoc(doc(dbAs(env, 'uJane'), 'cells/c1s1'), { caseN: 4, ...editMeta(2, 'jane0001') }));
  });
  it('lets only planners create or delete a cell', async () => {
    const fresh = { caseN: 1, stationN: 2, piece: '', short: '', ...editMeta(1, 'jane0001') };
    await assertFails(setDoc(doc(dbAs(env, 'uJane'), 'cells/c1s2'), fresh));
    await assertSucceeds(setDoc(doc(dbAs(env, 'uOkafor'), 'cells/c1s2'), { ...fresh, updatedBy: 'oka00001' }));
  });
});

describe('the plan pages', () => {
  it('lets only planners change the dates, the schedule and the rest of the plan', async () => {
    await assertFails(updateDoc(doc(dbAs(env, 'uJane'), 'plan/event'), { workingDate: '2027-05-01' }));
    await assertSucceeds(updateDoc(doc(dbAs(env, 'uOkafor'), 'plan/event'), { workingDate: '2027-05-01' }));
  });
});

describe('notes', () => {
  const note = (over = {}) => ({ authorId: 'jane0001', ref: 'case1', text: 'A thought.', createdAt: serverTimestamp(), ...over });
  it('lets a member add a note under their own name', async () => {
    await assertSucceeds(setDoc(doc(dbAs(env, 'uJane'), 'notes/n2'), note()));
  });
  it('refuses a note under somebody else\'s name', async () => {
    await assertFails(setDoc(doc(dbAs(env, 'uJane'), 'notes/n2'), note({ authorId: 'adl00001' })));
  });
  it('refuses an empty note or one that is too long', async () => {
    await assertFails(setDoc(doc(dbAs(env, 'uJane'), 'notes/n2'), note({ text: '' })));
    await assertFails(setDoc(doc(dbAs(env, 'uJane'), 'notes/n2'), note({ text: 'x'.repeat(2001) })));
  });
  it('refuses a note from someone who is not a member', async () => {
    await assertFails(setDoc(doc(dbAs(env, 'uGate'), 'notes/n2'), note()));
  });
  it('lets the author edit their own text, but not somebody else\'s', async () => {
    await assertSucceeds(updateDoc(doc(dbAs(env, 'uJane'), 'notes/note0001'), { text: 'Second thought.' }));
    await assertFails(updateDoc(doc(dbAs(env, 'uSam'), 'notes/note0001'), { text: 'Hijacked.' }));
  });
  it('does not let anyone change who wrote a note or what it is about', async () => {
    await assertFails(updateDoc(doc(dbAs(env, 'uJane'), 'notes/note0001'), { authorId: 'adl00001' }));
    await assertFails(updateDoc(doc(dbAs(env, 'uJane'), 'notes/note0001'), { ref: 'case2' }));
  });
  it('lets the author delete their own note', async () => {
    await assertSucceeds(deleteDoc(doc(dbAs(env, 'uJane'), 'notes/note0001')));
  });
  it('lets a planner delete any note', async () => {
    await assertSucceeds(deleteDoc(doc(dbAs(env, 'uOkafor'), 'notes/note0001')));
  });
  it('does not let another ordinary member delete or edit a note', async () => {
    await assertFails(deleteDoc(doc(dbAs(env, 'uSam'), 'notes/note0001')));
    await assertFails(updateDoc(doc(dbAs(env, 'uSam'), 'notes/note0001'), { text: 'Hijacked.' }));
  });
});
