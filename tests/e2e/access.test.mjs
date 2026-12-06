import { describe, it, before, after, beforeEach } from 'node:test';
import assert from 'node:assert/strict';
import { startHarness, seed, ROSTER, WORD, CODE, passGate, typeWord, pickName, setUpCode, answerFirstRun, finishTour, joinListed, listDocs, eventually } from './helpers.mjs';

let h;
before(async () => { h = await startHarness(); });
after(async () => { await h.close(); });
beforeEach(async () => { await seed(); });

describe('the team word', () => {
  it('rejects a wrong word and lets the right one through to the list of names', async () => {
    const { page } = await h.person();
    await page.goto(h.url);
    await page.getByLabel('Team word').fill('not-the-word');
    await page.getByRole('button', { name: 'Continue' }).click();
    await page.getByText('That team word did not match').waitFor();
    await page.getByLabel('Team word').fill(` ${WORD.toUpperCase()} `);
    await page.getByRole('button', { name: 'Continue' }).click();
    await page.getByRole('heading', { name: 'Who are you?' }).waitFor();
    assert.equal(await page.locator('.namebtn').count(), 3);
    assert.equal(await page.getByLabel('Find your name').count(), 0, 'a short list needs no search box');
    assert.deepEqual(page.problems.filter((p) => p.startsWith('pageerror')), []);
  });

  it('adds a search box once the list is long, and narrows the names as someone types', async () => {
    const many = Array.from({ length: 10 }, (_, i) => ({ id: `per${String(i).padStart(5, '0')}`, name: `Dr. Person${i}` }));
    await seed({ roster: [...ROSTER, ...many] });
    const { page } = await h.person();
    await passGate(page, h.url);
    assert.equal(await page.locator('.namebtn').count(), 13);
    await page.getByLabel('Find your name').fill('riv');
    assert.equal(await page.locator('.namebtn').count(), 1);
    await page.getByLabel('Find your name').fill('person');
    assert.equal(await page.locator('.namebtn').count(), 10);
  });

  it('shows the search box from the ninth name on, and not before', async () => {
    const names = (count) => Array.from({ length: count }, (_, i) => ({ id: `bnd${String(i).padStart(5, '0')}`, name: `Dr. Name${i}` }));
    for (const [count, searchBoxes] of [[8, 0], [9, 1]]) {
      await seed({ roster: names(count) });
      const { page } = await h.person();
      await passGate(page, h.url);
      await page.locator('.namebtn').first().waitFor();
      assert.equal(await page.locator('.namebtn').count(), count);
      assert.equal(await page.getByLabel('Find your name').count(), searchBoxes, `${count} names`);
    }
  });

  it('remembers the word while the tab stays open, so a reload goes straight to the names', async () => {
    const { page } = await h.person();
    await passGate(page, h.url);
    await page.reload();
    await page.getByRole('heading', { name: 'Who are you?' }).waitFor();
  });

  it('accepts the word from an invitation link and removes it from the address bar', async () => {
    const { page } = await h.person();
    await page.goto(`${h.url}#join=${WORD}`);
    await page.getByRole('heading', { name: 'Who are you?' }).waitFor();
    assert.ok(!page.url().includes(WORD), 'the word must not stay in the address bar');
  });

  it('can forget the word on a shared computer', async () => {
    const { page } = await h.person();
    await passGate(page, h.url);
    await page.getByRole('button', { name: /Forget the team word/ }).click();
    await page.getByLabel('Team word').waitFor();
    await page.reload();
    await page.getByLabel('Team word').waitFor();
  });
});

describe('joining with a listed name', () => {
  it('checks the role and both codes, then reaches the first-time questions', async () => {
    const { page } = await h.person();
    await passGate(page, h.url);
    await pickName(page, 'Dr. Rivera');
    await page.getByRole('button', { name: 'Create my access code' }).click();
    await page.getByText('Please choose your role.').waitFor();
    await page.getByLabel('Your role').selectOption('Fellow');
    await page.getByLabel('Make an access code').fill('1234567890');
    await page.getByLabel('Type it again').fill('1234567890');
    await page.getByRole('button', { name: 'Create my access code' }).click();
    await page.getByText(/too easy to guess/).waitFor();
    await page.getByLabel('Make an access code').fill('blue heron 7');
    await page.getByLabel('Type it again').fill('blue heron 8');
    await page.getByRole('button', { name: 'Create my access code' }).click();
    await page.getByText('The two codes do not match.').waitFor();
    await page.getByLabel('Type it again').fill('Blue  Heron 7');
    await page.getByRole('button', { name: 'Create my access code' }).click();
    await page.getByRole('heading', { name: /Welcome, Dr\. Rivera/ }).waitFor();
  });

  it('asks about interest and both dates, saves them, walks through the workspace, and lands on home', async () => {
    const { page } = await h.person();
    await passGate(page, h.url);
    await pickName(page, 'Dr. Rivera');
    await setUpCode(page, { role: 'Resident' });
    await answerFirstRun(page, { interest: 'Maybe', apr: 'No', may: 'Yes', comment: 'Away in March' });
    await finishTour(page);
    await page.getByRole('heading', { name: 'Hello, Dr. Rivera' }).waitFor();
    assert.equal(await page.locator('.tile').filter({ hasText: 'Diagnosis 1' }).count(), 1);
    assert.equal(await page.locator('.tile').filter({ hasText: 'Station number 5' }).count(), 1);
    await eventually(async () => {
      const members = await listDocs('members');
      assert.equal(members.length, 1);
      const f = members[0].fields;
      assert.equal(f.interest.stringValue, 'maybe');
      assert.equal(f.availability.mapValue.fields.apr10.stringValue, 'no');
      assert.equal(f.availability.mapValue.fields.may1.stringValue, 'yes');
      assert.equal(f.comment.stringValue, 'Away in March');
      assert.equal(f.planner.booleanValue, false);
      assert.equal(f.tourDone.booleanValue, true);
    });
    const roster = (await listDocs('roster')).find((r) => r.id === 'riv00001').fields;
    assert.equal(roster.claimed.booleanValue, true);
    assert.equal(roster.role.stringValue, 'Resident');
    assert.deepEqual(page.problems.filter((p) => p.startsWith('pageerror')), []);
  });

  it('skips the dates and the walkthrough when someone is not interested', async () => {
    const { page } = await h.person();
    await passGate(page, h.url);
    await pickName(page, 'Dr. Okafor');
    await setUpCode(page);
    await page.getByRole('button', { name: 'Not this time' }).click();
    await page.getByRole('heading', { name: 'Hello, Dr. Okafor' }).waitFor();
    assert.equal(await page.getByRole('dialog').count(), 0);
  });

  it('shows a name that has already been taken as signed up, and lets that person sign in with the code', async () => {
    const first = await h.person();
    await joinListed(first.page, h.url, 'Dr. Rivera');
    const second = await h.person();
    await passGate(second.page, h.url);
    await second.page.locator('.namebtn', { hasText: 'Dr. Rivera' }).getByText('Fellow').waitFor();
    await pickName(second.page, 'Dr. Rivera');
    await second.page.getByRole('heading', { name: /Welcome back, Dr\. Rivera/ }).waitFor();
    await second.page.getByLabel('Your access code').fill('wrong code 1');
    await second.page.getByRole('button', { name: 'Sign in' }).click();
    await second.page.getByText('That code did not work').waitFor();
    await second.page.getByLabel('Your access code').fill(' BLUE heron 7 ');
    await second.page.getByRole('button', { name: 'Sign in' }).click();
    await second.page.getByRole('heading', { name: 'Hello, Dr. Rivera' }).waitFor();
    assert.equal(await second.page.getByRole('dialog').count(), 0, 'no first-time questions the second time');
  });
});

describe('adding a name that is not listed', () => {
  it('creates the entry, the code and the member record in one go', async () => {
    const { page } = await h.person();
    await passGate(page, h.url);
    await page.getByRole('button', { name: 'My name is not on the list' }).click();
    await page.getByRole('button', { name: 'Add me and create my access code' }).click();
    await page.getByText('Please type your name.').waitFor();
    await page.getByLabel('Your name').fill('Dr. Rivera');
    await page.getByLabel('Your role').selectOption('Fellow');
    await page.getByLabel('Make an access code').fill(CODE);
    await page.getByLabel('Type it again').fill(CODE);
    await page.getByRole('button', { name: 'Add me and create my access code' }).click();
    await page.getByText(/already on the list/).waitFor();
    await page.getByLabel('Your name').fill('Dr. Lee Park');
    await page.getByRole('button', { name: 'Add me and create my access code' }).click();
    await page.getByRole('heading', { name: /Welcome, Dr\. Lee Park/ }).waitFor();
    await answerFirstRun(page);
    await finishTour(page);
    await page.getByRole('heading', { name: 'Hello, Dr. Lee Park' }).waitFor();
    const entry = (await listDocs('roster')).find((r) => r.fields.name.stringValue === 'Dr. Lee Park');
    assert.equal(entry.fields.selfAdded.booleanValue, true);
    assert.equal(entry.fields.claimed.booleanValue, true);
  });
});

describe('staying signed in', () => {
  it('keeps the person signed in after a reload when asked to', async () => {
    const { page } = await h.person();
    await passGate(page, h.url);
    await pickName(page, 'Dr. Rivera');
    await setUpCode(page, { remember: true });
    await answerFirstRun(page);
    await finishTour(page);
    await page.reload();
    await page.getByRole('heading', { name: 'Hello, Dr. Rivera' }).waitFor();
  });

  it('keeps the person signed in across a reload even when not asked to remember, in the same tab', async () => {
    const { page } = await h.person();
    await passGate(page, h.url);
    await pickName(page, 'Dr. Rivera');
    await setUpCode(page, { remember: false });
    await answerFirstRun(page);
    await finishTour(page);
    await page.reload();
    await page.getByRole('heading', { name: 'Hello, Dr. Rivera' }).waitFor();
  });

  it('signs out, asks for the team word again, and then lets the person sign in with the code', async () => {
    const { page } = await h.person();
    await joinListed(page, h.url, 'Dr. Rivera');
    await page.locator('a.mechip').click();
    await page.getByRole('button', { name: 'Sign out', exact: true }).click();
    await page.getByLabel('Team word').waitFor();
    await typeWord(page);
    await pickName(page, 'Dr. Rivera');
    await page.getByLabel('Your access code').fill(CODE);
    await page.getByRole('button', { name: 'Sign in' }).click();
    await page.getByRole('heading', { name: 'Hello, Dr. Rivera' }).waitFor();
  });
});
