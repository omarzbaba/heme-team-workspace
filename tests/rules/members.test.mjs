import { describe, it, before, after, beforeEach } from 'node:test';
import { assertFails, assertSucceeds } from '@firebase/rules-unit-testing';
import { doc, getDoc, getDocs, collection, updateDoc, deleteDoc, writeBatch } from 'firebase/firestore';
import { createEnv, seedBaseline, dbAs, emailFor } from './helpers.mjs';

let env;
before(async () => { env = await createEnv(); });
after(async () => { await env.cleanup(); });
beforeEach(async () => { await seedBaseline(env); });

describe('private member records', () => {
  it('lets a member read their own record', async () => {
    await assertSucceeds(getDoc(doc(dbAs(env, 'uJane'), 'members/uJane')));
  });
  it('hides a member record from other members', async () => {
    await assertFails(getDoc(doc(dbAs(env, 'uJane'), 'members/uAdler')));
    await assertFails(getDocs(collection(dbAs(env, 'uJane'), 'members')));
  });
  it('lets a planner read every member record', async () => {
    await assertSucceeds(getDoc(doc(dbAs(env, 'uOkafor'), 'members/uJane')));
    await assertSucceeds(getDocs(collection(dbAs(env, 'uOkafor'), 'members')));
  });
  it('hides member records from visitors who only passed the gate', async () => {
    await assertFails(getDoc(doc(dbAs(env, 'uGate'), 'members/uJane')));
  });
});

describe('the first-time answers', () => {
  const answers = {
    interest: 'yes',
    availability: { apr10: 'yes', may1: 'maybe' },
    comment: 'Mornings only, please.',
    onboardedAt: new Date(),
    tourDone: true,
  };
  it('lets a member save interest, dates, a comment and the tour flag on their own record', async () => {
    await assertSucceeds(updateDoc(doc(dbAs(env, 'uJane'), 'members/uJane'), answers));
  });
  it('refuses an interest value that is not yes, maybe or no', async () => {
    await assertFails(updateDoc(doc(dbAs(env, 'uJane'), 'members/uJane'), { interest: 'definitely' }));
  });
  it('refuses a date answer that is not yes, maybe or no', async () => {
    await assertFails(updateDoc(doc(dbAs(env, 'uJane'), 'members/uJane'), { availability: { apr10: 'sure', may1: 'no' } }));
  });
  it('refuses dates other than the two on the table', async () => {
    await assertFails(updateDoc(doc(dbAs(env, 'uJane'), 'members/uJane'), { availability: { apr10: 'yes', may1: 'yes', apr3: 'yes' } }));
  });
  it('refuses a comment that is too long', async () => {
    await assertFails(updateDoc(doc(dbAs(env, 'uJane'), 'members/uJane'), { comment: 'x'.repeat(501) }));
  });
  it('does not let a member change which name the record belongs to', async () => {
    await assertFails(updateDoc(doc(dbAs(env, 'uJane'), 'members/uJane'), { personId: 'adl00001' }));
  });
  it('does not let a member make themselves a planner', async () => {
    await assertFails(updateDoc(doc(dbAs(env, 'uJane'), 'members/uJane'), { planner: true }));
  });
  it('does not let a member change somebody else\'s answers', async () => {
    await assertFails(updateDoc(doc(dbAs(env, 'uJane'), 'members/uAdler'), { interest: 'no' }));
  });
});

describe('planners and member records', () => {
  it('lets a planner promote a member', async () => {
    await assertSucceeds(updateDoc(doc(dbAs(env, 'uOkafor'), 'members/uJane'), { planner: true }));
  });
  it('lets a planner demote another planner', async () => {
    await assertSucceeds(updateDoc(doc(dbAs(env, 'uOkafor'), 'members/uAdler'), { planner: false }));
  });
  it('does not let a planner demote themselves', async () => {
    await assertFails(updateDoc(doc(dbAs(env, 'uOkafor'), 'members/uOkafor'), { planner: false }));
  });
  it('does not let a planner rewrite anything but the planner mark', async () => {
    await assertFails(updateDoc(doc(dbAs(env, 'uOkafor'), 'members/uJane'), { personId: 'adl00001' }));
    await assertFails(updateDoc(doc(dbAs(env, 'uOkafor'), 'members/uJane'), { interest: 'no' }));
  });
  it('lets a planner delete another member record, but not their own', async () => {
    await assertSucceeds(deleteDoc(doc(dbAs(env, 'uOkafor'), 'members/uJane')));
    await assertFails(deleteDoc(doc(dbAs(env, 'uOkafor'), 'members/uOkafor')));
  });
  it('does not let an ordinary member delete a record', async () => {
    await assertFails(deleteDoc(doc(dbAs(env, 'uJane'), 'members/uJane')));
    await assertFails(deleteDoc(doc(dbAs(env, 'uJane'), 'members/uAdler')));
  });
});

describe('the list of names, once you are in', () => {
  it('lets a member change their own name and role', async () => {
    await assertSucceeds(updateDoc(doc(dbAs(env, 'uJane'), 'roster/jane0001'), { name: 'Jane Q. Roe', role: 'Resident' }));
  });
  it('does not let a member edit somebody else\'s entry', async () => {
    await assertFails(updateDoc(doc(dbAs(env, 'uJane'), 'roster/adl00001'), { role: 'Other' }));
  });
  it('does not let a member change the planner mark, the code version or the owner of their entry', async () => {
    for (const patch of [{ planner: true }, { authVersion: 9 }, { uid: 'uJane2' }, { claimed: false }, { hidden: true }]) {
      await assertFails(updateDoc(doc(dbAs(env, 'uJane'), 'roster/jane0001'), patch));
    }
  });
  it('refuses a role that is not on the list', async () => {
    await assertFails(updateDoc(doc(dbAs(env, 'uJane'), 'roster/jane0001'), { role: 'Emperor' }));
  });
  it('lets a planner add a name that nobody has claimed yet', async () => {
    const db = dbAs(env, 'uOkafor');
    const b = writeBatch(db);
    b.set(doc(db, 'roster/new000001'), { name: 'Sam Doe', role: '', claimed: false, uid: null, authVersion: 0, selfAdded: false, planner: false, hidden: false, createdAt: new Date() });
    await assertSucceeds(b.commit());
  });
  it('does not let a member add a name for somebody else', async () => {
    const db = dbAs(env, 'uJane');
    const b = writeBatch(db);
    b.set(doc(db, 'roster/new000001'), { name: 'Sam Doe', role: '', claimed: false, uid: null, authVersion: 0, selfAdded: false, planner: false, hidden: false, createdAt: new Date() });
    await assertFails(b.commit());
  });
  it('lets a planner rename, hide, re-role or promote an entry', async () => {
    const db = dbAs(env, 'uOkafor');
    await assertSucceeds(updateDoc(doc(db, 'roster/jane0001'), { name: 'Jane Roe, MD', role: 'Attending physician', hidden: true, planner: true }));
  });
  it('lets a planner delete an entry, but not an ordinary member', async () => {
    await assertFails(deleteDoc(doc(dbAs(env, 'uJane'), 'roster/riv00001')));
    await assertSucceeds(deleteDoc(doc(dbAs(env, 'uOkafor'), 'roster/riv00001')));
  });
});

describe('a member record only counts while it matches the name\'s current code version', () => {
  const admin = (change) => env.withSecurityRulesDisabled(async (ctx) => change(ctx.firestore()));

  it('stops counting when the name\'s code version moves on, even if the record was left behind', async () => {
    await admin((db) => updateDoc(doc(db, 'roster/jane0001'), { authVersion: 1 }));
    await assertFails(getDoc(doc(dbAs(env, 'uJane'), 'cases/case1')));
    await assertFails(updateDoc(doc(dbAs(env, 'uJane'), 'members/uJane'), { interest: 'no' }));
  });
  it('counts again for an account that carries the new version\'s address', async () => {
    await admin((db) => updateDoc(doc(db, 'roster/jane0001'), { authVersion: 1 }));
    const db = dbAs(env, 'uJane', { email: emailFor('jane0001', 1) });
    await assertSucceeds(getDoc(doc(db, 'cases/case1')));
  });
  it('stops counting when the account\'s address belongs to some other name', async () => {
    const db = dbAs(env, 'uJane', { email: emailFor('adl00001') });
    await assertFails(getDoc(doc(db, 'cases/case1')));
  });
  it('stops counting for an account with no address at all', async () => {
    await assertFails(getDoc(doc(dbAs(env, 'uJane', { email: null }), 'cases/case1')));
  });
  it('stops counting when the name has been removed from the list', async () => {
    await admin((db) => deleteDoc(doc(db, 'roster/jane0001')));
    await assertFails(getDoc(doc(dbAs(env, 'uJane'), 'cases/case1')));
  });
  it('takes planner powers away from a stale planner record as well', async () => {
    await admin((db) => updateDoc(doc(db, 'roster/oka00001'), { authVersion: 1 }));
    await assertFails(updateDoc(doc(dbAs(env, 'uOkafor'), 'plan/event'), { title: 'Mine' }));
    await assertFails(getDoc(doc(dbAs(env, 'uOkafor'), 'members/uJane')));
  });
});
