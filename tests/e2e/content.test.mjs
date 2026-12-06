import { describe, it, before, after, beforeEach } from 'node:test';
import assert from 'node:assert/strict';
import { startHarness, seed, joinListed, go, twoPeople, docFields, eventually } from './helpers.mjs';

let h;
before(async () => { h = await startHarness(); });
after(async () => { await h.close(); });
beforeEach(async () => { await seed(); });

const problems = (page) => page.problems.filter((p) => p.startsWith('pageerror') || /could not be read/.test(p));

describe('cases', () => {
  it('shows a case with the piece it reveals at every station, and saves an edit under the editor\'s name', async () => {
    const { page } = await h.person();
    await joinListed(page, h.url, 'Dr. Rivera');
    await go(page, 'cases/1');
    await page.getByRole('heading', { name: 'Diagnosis 1' }).waitFor();
    assert.equal(await page.locator('.piece').count(), 5);
    await page.getByRole('button', { name: 'Edit case' }).click();
    const dialog = page.getByRole('dialog');
    await dialog.getByLabel('Diagnosis, in a few words').fill('Revised diagnosis');
    await dialog.getByLabel('Case file, one item per line').fill('First item\nSecond item\n\n');
    await dialog.getByRole('button', { name: 'Save' }).click();
    await dialog.waitFor({ state: 'detached' });
    await page.getByRole('heading', { name: 'Revised diagnosis' }).waitFor();
    assert.equal(await page.locator('.block', { hasText: 'Case file' }).locator('li').count(), 2);
    await eventually(async () => {
      const f = await docFields('cases', 'case1');
      assert.equal(f.dx.stringValue, 'Revised diagnosis');
      assert.equal(f.rev.integerValue, '2');
      assert.equal(f.updatedBy.stringValue, 'riv00001');
      assert.equal(f.file.arrayValue.values.length, 2);
    });
    assert.deepEqual(problems(page), []);
  });

  it('changes the key station', async () => {
    const { page } = await h.person();
    await joinListed(page, h.url, 'Dr. Rivera');
    await go(page, 'cases/1');
    await page.getByRole('button', { name: 'Edit case' }).click();
    await page.getByRole('dialog').getByLabel('Key station').selectOption({ label: '5. Station number 5' });
    await page.getByRole('dialog').getByRole('button', { name: 'Save' }).click();
    await page.locator('.piece', { hasText: 'Station 5' }).getByText('Key piece').waitFor();
    assert.equal(await page.locator('.piece').filter({ hasText: 'Key piece' }).count(), 1);
  });

  it('tells the second person when someone saved first, and keeps their version until they choose', async () => {
    const { a, b } = await twoPeople(h);
    for (const page of [a, b]) { await go(page, 'cases/2'); await page.getByRole('heading', { name: 'Diagnosis 2' }).waitFor(); }
    await a.getByRole('button', { name: 'Edit case' }).click();
    await b.getByRole('button', { name: 'Edit case' }).click();
    await b.getByRole('dialog').getByLabel('The patient').fill('Changed by Okafor');
    await a.getByRole('dialog').getByLabel('Diagnosis, in a few words').fill('Changed by Rivera');
    await a.getByRole('dialog').getByRole('button', { name: 'Save' }).click();
    await a.getByRole('dialog').waitFor({ state: 'detached' });
    await b.getByRole('dialog').getByRole('button', { name: 'Save' }).click();
    await b.getByText(/Dr\. Rivera saved changes to this while you were editing/).waitFor();
    assert.equal(await b.getByRole('dialog').locator('button[type="submit"]').isVisible(), false, 'a plain Save would only meet the same conflict again, so only "Save mine anyway" is offered');
    assert.equal(await b.getByRole('dialog').getByLabel('The patient').inputValue(), 'Changed by Okafor');
    await b.getByRole('button', { name: 'Save mine anyway' }).click();
    await b.getByRole('dialog').waitFor({ state: 'detached' });
    await eventually(async () => {
      const f = await docFields('cases', 'case2');
      assert.equal(f.dx.stringValue, 'Changed by Rivera', 'the first person\'s change survives');
      assert.equal(f.who.stringValue, 'Changed by Okafor');
      assert.equal(f.rev.integerValue, '3');
      assert.equal(f.updatedBy.stringValue, 'oka00001');
    });
  });
});

describe('the map and the stations', () => {
  it('edits one square from the map and updates the counts on the home page', async () => {
    const { page } = await h.person();
    await joinListed(page, h.url, 'Dr. Rivera');
    await go(page, 'map');
    await page.getByText('25 of 25 squares filled.').waitFor();
    await page.getByRole('button', { name: /Case 2 at Station 3/ }).click();
    const dialog = page.getByRole('dialog');
    await dialog.getByLabel('Short label').fill('New label');
    await dialog.getByLabel('What this station shows of the case').fill('');
    await dialog.getByRole('button', { name: 'Save' }).click();
    await dialog.waitFor({ state: 'detached' });
    await page.getByText('24 of 25 squares filled.').waitFor();
    await page.getByRole('button', { name: /Case 2 at Station 3: empty/ }).waitFor();
    await go(page, '');
    await page.getByText('24 of 25').first().waitFor();
    await page.getByText('1 still empty.').waitFor();
  });

  it('edits a station, including its lists', async () => {
    const { page } = await h.person();
    await joinListed(page, h.url, 'Dr. Rivera');
    await go(page, 'stations/3');
    await page.getByRole('button', { name: 'Edit station' }).click();
    const dialog = page.getByRole('dialog');
    await dialog.getByLabel('Who leads it').fill('Dr. New Lead');
    await dialog.getByLabel('What to prepare, one item per line').fill('Slides\nProjector');
    await dialog.getByRole('button', { name: 'Save' }).click();
    await dialog.waitFor({ state: 'detached' });
    await page.getByText('Led by: Dr. New Lead').waitFor();
    assert.equal(await page.locator('.block', { hasText: 'What to prepare' }).locator('li').count(), 2);
  });
});

describe('notes', () => {
  it('appear live for the other person, and only the author can delete their own', async () => {
    const { a, b } = await twoPeople(h);
    for (const page of [a, b]) { await go(page, 'cases/1'); await page.getByRole('heading', { name: 'Diagnosis 1' }).waitFor(); }
    await a.getByLabel('Write a note').fill('Should this be a harder case?');
    await a.getByRole('button', { name: 'Add note' }).click();
    await b.getByText('Should this be a harder case?').waitFor();
    assert.equal(await b.locator('.note', { hasText: 'Should this be a harder case?' }).getByRole('button', { name: 'Delete' }).count(), 0);
    await a.getByText('Should this be a harder case?').waitFor();
    a.on('dialog', (d) => d.accept());
    await a.locator('.note', { hasText: 'Should this be a harder case?' }).getByRole('button', { name: 'Delete' }).click();
    await b.getByText('Should this be a harder case?').waitFor({ state: 'detached' });
    await b.getByText('No notes yet.').waitFor();
  });

  it('does not redraw the page under someone who is typing, and keeps their words', async () => {
    const { a, b } = await twoPeople(h);
    for (const page of [a, b]) { await go(page, 'cases/1'); await page.getByRole('heading', { name: 'Diagnosis 1' }).waitFor(); }
    const box = b.getByLabel('Write a note');
    await box.click();
    await box.pressSequentially('half a thought');
    await a.getByRole('button', { name: 'Edit case' }).click();
    await a.getByRole('dialog').getByLabel('Diagnosis, in a few words').fill('Edited while someone types');
    await a.getByRole('dialog').getByRole('button', { name: 'Save' }).click();
    await a.getByRole('heading', { name: 'Edited while someone types' }).waitFor();
    await b.waitForTimeout(700);
    assert.match(await b.getByRole('heading', { level: 1 }).innerText(), /Diagnosis 1$/, 'no redraw while typing');
    assert.equal(await box.inputValue(), 'half a thought');
    assert.ok(await box.evaluate((el) => el === document.activeElement), 'focus stays in the box');
    await b.getByRole('link', { name: 'Stations' }).click();
    await go(b, 'cases/1');
    await b.getByRole('heading', { name: 'Edited while someone types' }).waitFor();
    assert.equal(await b.getByLabel('Write a note').inputValue(), 'half a thought', 'the unsent draft survives a redraw');
  });
});

describe('plan', () => {
  it('shows the dates, the day and the deadlines moved with the leading date', async () => {
    const { page } = await h.person();
    await joinListed(page, h.url, 'Dr. Rivera');
    await go(page, 'plan');
    await page.getByText('Saturday, April 10, 2027').waitFor();
    await page.getByText('Saturday, May 1, 2027').waitFor();
    await page.getByText('Doors open').waitFor();
    await page.getByText('Fri, Dec 18').waitFor();
    await page.getByText('Fri, Jan 22').waitFor();
  });
});
