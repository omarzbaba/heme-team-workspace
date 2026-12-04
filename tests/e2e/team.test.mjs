import { describe, it, before, after, beforeEach } from 'node:test';
import assert from 'node:assert/strict';
import { startHarness, seed, joinListed, go, twoPeople, makePlanner, passGate, typeWord, pickName, setUpCode, answerFirstRun, finishTour, docFields, listDocs, eventually, CODE } from './helpers.mjs';

let h;
before(async () => { h = await startHarness(); });
after(async () => { await h.close(); });
beforeEach(async () => { await seed(); });

const person = (page, name) => page.locator('.person', { hasText: name });

describe('what an ordinary member sees', () => {
  it('lists the team but shows no answers and no management buttons', async () => {
    const { a, b } = await twoPeople(h);
    await go(b, 'team');
    await b.getByRole('heading', { name: 'The team' }).waitFor();
    assert.equal(await b.locator('.person').count(), 3);
    await person(b, 'Dr. Adler').getByText('Not signed in yet').waitFor();
    assert.equal(await b.getByRole('button', { name: /^Manage/ }).count(), 0);
    assert.equal(await b.getByRole('button', { name: 'Add a name' }).count(), 0);
    assert.equal(await b.getByText('At a glance').count(), 0);
    assert.equal(await b.getByText('Interested:').count(), 0, 'answers are private');
    assert.equal(await b.getByText('Planner').count(), 0);
  });
});

describe('what a planner sees and can do', () => {
  it('sees everyone\'s answers and a summary, once made a planner', async () => {
    const { a, b } = await twoPeople(h);
    await makePlanner('oka00001');
    await b.locator('a.mechip').getByText('Planner').waitFor();
    await go(b, 'team');
    await b.getByText('At a glance').waitFor();
    await b.getByText('2 of 3 have signed in. 1 not yet.').waitFor();
    await person(b, 'Dr. Rivera').getByText('Interested: Yes').waitFor();
    await person(b, 'Dr. Rivera').getByText('Backup date: Maybe').waitFor();
    assert.match(await b.locator('.glance').innerText(), /Yes 2/);
    assert.equal(await b.getByRole('button', { name: /^Manage/ }).count(), 3);
    assert.equal(await a.getByRole('button', { name: /^Manage/ }).count(), 0, 'the other member sees nothing new');
  });

  it('adds a name that the person can then claim', async () => {
    const { b } = await twoPeople(h);
    await makePlanner('oka00001');
    await go(b, 'team');
    await b.getByRole('button', { name: 'Add a name' }).click();
    const dialog = b.getByRole('dialog');
    await dialog.getByLabel('Name').fill('Dr. Rivera');
    await dialog.getByRole('button', { name: 'Add to the list' }).click();
    await dialog.getByText('Dr. Rivera is already on the list.').waitFor();
    await dialog.getByLabel('Name').fill('Dr. Lee Park');
    await dialog.getByRole('button', { name: 'Add to the list' }).click();
    await dialog.waitFor({ state: 'detached' });
    await person(b, 'Dr. Lee Park').getByText('Not signed in yet').waitFor();

    const c = await h.person();
    await passGate(c.page, h.url);
    await pickName(c.page, 'Dr. Lee Park');
    await setUpCode(c.page, { role: 'Resident' });
    await answerFirstRun(c.page);
    await finishTour(c.page);
    await c.page.getByRole('heading', { name: 'Hello, Dr. Lee Park' }).waitFor();
    await person(b, 'Dr. Lee Park').getByText('Resident').waitFor();
    assert.equal(await person(b, 'Dr. Lee Park').getByText('Not signed in yet').count(), 0);
  });

  it('promotes and demotes another person, and they gain and lose the planner view live', async () => {
    const { a, b } = await twoPeople(h);
    await makePlanner('oka00001');
    await go(b, 'team');
    await person(b, 'Dr. Rivera').getByRole('button', { name: /^Manage/ }).click();
    await b.getByRole('button', { name: 'Make a planner' }).click();
    await b.getByRole('dialog').waitFor({ state: 'detached' });
    await a.locator('a.mechip').getByText('Planner').waitFor();
    await go(a, 'team');
    await a.getByText('At a glance').waitFor();
    await person(b, 'Dr. Rivera').getByText('Planner').waitFor();
    await person(b, 'Dr. Rivera').getByRole('button', { name: /^Manage/ }).click();
    await b.getByRole('button', { name: 'Remove planner status' }).click();
    await b.getByRole('dialog').waitFor({ state: 'detached' });
    await a.getByText('At a glance').waitFor({ state: 'detached' });
    assert.equal(await a.locator('a.mechip').getByText('Planner').count(), 0);
  });

  it('cannot reset, demote, hide or remove themselves', async () => {
    const { b } = await twoPeople(h);
    await makePlanner('oka00001');
    await go(b, 'team');
    await person(b, 'Dr. Okafor').getByRole('button', { name: /^Manage/ }).click();
    const dialog = b.getByRole('dialog');
    await dialog.getByRole('button', { name: 'Save name and role' }).waitFor();
    for (const name of ['Reset access code', 'Remove planner status', 'Hide from the list', 'Remove from the list']) assert.equal(await dialog.getByRole('button', { name }).count(), 0, name);
  });

  it('resets a forgotten code: the person is told, picks their name again and makes a new code', async () => {
    const { a, b } = await twoPeople(h);
    await makePlanner('oka00001');
    await go(b, 'team');
    b.on('dialog', (d) => d.accept());
    await person(b, 'Dr. Rivera').getByRole('button', { name: /^Manage/ }).click();
    await b.getByRole('button', { name: 'Reset access code' }).click();
    await b.getByRole('dialog').waitFor({ state: 'detached' });
    await person(b, 'Dr. Rivera').getByText('Not signed in yet').waitFor();
    await a.getByRole('heading', { name: 'Your access needs attention' }).waitFor();
    await a.getByRole('button', { name: 'Sign out and start again' }).click();
    await typeWord(a);
    await a.locator('.namebtn', { hasText: 'Dr. Rivera' }).getByText('First time here').waitFor();
    await pickName(a, 'Dr. Rivera');
    await setUpCode(a, { code: 'second code 99' });
    await answerFirstRun(a);
    await finishTour(a);
    await a.getByRole('heading', { name: 'Hello, Dr. Rivera' }).waitFor();
    await eventually(async () => {
      const roster = await docFields('roster', 'riv00001');
      assert.equal(roster.claimed.booleanValue, true);
      assert.equal(roster.authVersion.integerValue, '1');
    });
    // the old code no longer works, the new one does
    const c = await h.person();
    await passGate(c.page, h.url);
    await pickName(c.page, 'Dr. Rivera');
    await c.page.getByLabel('Your access code').fill(CODE);
    await c.page.getByRole('button', { name: 'Sign in' }).click();
    await c.page.getByText('That code did not work').waitFor();
    await c.page.getByLabel('Your access code').fill('second code 99');
    await c.page.getByRole('button', { name: 'Sign in' }).click();
    await c.page.getByRole('heading', { name: 'Hello, Dr. Rivera' }).waitFor();
  });

  it('hides a name from the sign-in list and brings it back', async () => {
    const { b } = await twoPeople(h);
    await makePlanner('oka00001');
    await go(b, 'team');
    await person(b, 'Dr. Adler').getByRole('button', { name: /^Manage/ }).click();
    await b.getByRole('button', { name: 'Hide from the list' }).click();
    await b.getByRole('dialog').waitFor({ state: 'detached' });
    await b.getByText('Hidden names (1)').waitFor();
    const c = await h.person();
    await passGate(c.page, h.url);
    assert.equal(await c.page.locator('.namebtn').count(), 2);
    assert.equal(await c.page.locator('.namebtn', { hasText: 'Dr. Adler' }).count(), 0);
    await b.getByText('Hidden names (1)').click();
    await b.locator('details .person', { hasText: 'Dr. Adler' }).getByRole('button', { name: /^Manage/ }).click();
    await b.getByRole('button', { name: 'Show in the list' }).click();
    await b.getByRole('dialog').waitFor({ state: 'detached' });
    await b.getByText('Hidden names').waitFor({ state: 'detached' });
  });

  it('renames a person, and removes a name from the list', async () => {
    const { b } = await twoPeople(h);
    await makePlanner('oka00001');
    await go(b, 'team');
    b.on('dialog', (d) => d.accept());
    await person(b, 'Dr. Adler').getByRole('button', { name: /^Manage/ }).click();
    await b.getByRole('dialog').getByLabel('Name').fill('Dr. Alex Adler');
    await b.getByRole('button', { name: 'Save name and role' }).click();
    await b.getByRole('dialog').waitFor({ state: 'detached' });
    await person(b, 'Dr. Alex Adler').waitFor();
    await person(b, 'Dr. Alex Adler').getByRole('button', { name: /^Manage/ }).click();
    await b.getByRole('button', { name: 'Remove from the list' }).click();
    await b.getByRole('dialog').waitFor({ state: 'detached' });
    await person(b, 'Dr. Alex Adler').waitFor({ state: 'detached' });
    assert.equal((await listDocs('roster')).length, 2);
  });
});

describe('my page', () => {
  it('changes my answers, my name and role, and my access code', async () => {
    const { page } = await h.person();
    await joinListed(page, h.url, 'Dr. Rivera');
    await page.locator('a.mechip').click();
    await page.getByRole('button', { name: 'Change my answers' }).click();
    let dialog = page.getByRole('dialog');
    await dialog.getByRole('group', { name: /Are you interested/ }).locator('label', { hasText: 'No' }).click();
    await dialog.getByLabel(/Anything we should know/).fill('Travelling');
    await dialog.getByRole('button', { name: 'Save' }).click();
    await dialog.waitFor({ state: 'detached' });
    await page.getByText('Interested: No').waitFor();
    await page.getByText('Note: Travelling').waitFor();

    await page.locator('.block', { hasText: 'My name and role' }).getByRole('button', { name: 'Change' }).click();
    dialog = page.getByRole('dialog');
    await dialog.getByLabel('Your name').fill('Dr. Elena Rivera');
    await dialog.getByLabel('Your role').selectOption('Attending physician');
    await dialog.getByRole('button', { name: 'Save' }).click();
    await dialog.waitFor({ state: 'detached' });
    await page.getByText('Dr. Elena Rivera · Attending physician').waitFor();

    await page.getByRole('button', { name: 'Change my access code' }).click();
    dialog = page.getByRole('dialog');
    await dialog.getByLabel('Your current access code').fill('wrong one 12');
    await dialog.getByLabel('New access code').fill('fresh code 21');
    await dialog.getByLabel('Type the new code again').fill('fresh code 21');
    await dialog.getByRole('button', { name: 'Change my code' }).click();
    await dialog.getByText('That code did not work').waitFor();
    await dialog.getByLabel('Your current access code').fill(CODE);
    await dialog.getByRole('button', { name: 'Change my code' }).click();
    await dialog.getByText('Your access code was changed.').waitFor();
    await dialog.getByRole('button', { name: 'Close' }).click();

    await page.getByRole('button', { name: 'Sign out', exact: true }).click();
    await typeWord(page);
    await pickName(page, 'Dr. Elena Rivera');
    await page.getByLabel('Your access code').fill('fresh code 21');
    await page.getByRole('button', { name: 'Sign in' }).click();
    await page.getByRole('heading', { name: 'Hello, Dr. Elena Rivera' }).waitFor();
  });

  it('replays the walkthrough on request without changing anything', async () => {
    const { page } = await h.person();
    await joinListed(page, h.url, 'Dr. Rivera');
    await page.locator('a.mechip').click();
    await page.getByRole('button', { name: 'Show the walkthrough again' }).click();
    await finishTour(page);
    await page.getByRole('heading', { name: 'Hello, Dr. Rivera' }).waitFor();
  });
});
