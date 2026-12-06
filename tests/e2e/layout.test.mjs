// Every screen, at phone, tablet and desktop widths: nothing spills sideways, controls have names, touch targets are usable.
import { describe, it, before, after, beforeEach } from 'node:test';
import assert from 'node:assert/strict';
import { startHarness, seed, joinListed, go, makePlanner, pickName } from './helpers.mjs';

let h;
before(async () => { h = await startHarness(); });
after(async () => { await h.close(); });
beforeEach(async () => { await seed(); });

const WIDTHS = [[360, 740], [390, 844], [768, 1024], [1280, 800]];
const ROUTES = ['', 'cases', 'cases/1', 'stations', 'stations/2', 'map', 'plan', 'team', 'me'];
const MIN_TARGET = 32;

/** Things that would make a screen hard to use. Returns a list of plain sentences. */
async function audit(page) {
  return page.evaluate((MIN) => {
    const issues = [];
    const doc = document.documentElement;
    if (doc.scrollWidth > window.innerWidth + 1) issues.push(`page is wider than the screen (${doc.scrollWidth} > ${window.innerWidth})`);
    const visible = (el) => { const r = el.getBoundingClientRect(); const cs = getComputedStyle(el); return r.width > 0 && r.height > 0 && cs.visibility !== 'hidden' && cs.display !== 'none'; };
    const label = (el) => (el.getAttribute('aria-label') || el.textContent || '').trim().slice(0, 40);
    // What a sighted person reads on the control itself: text that is not hidden, and not decoration.
    const shownText = (root) => {
      let out = '';
      const walk = (node) => {
        if (node.nodeType === 3) { out += node.textContent; return; }
        if (node.nodeType !== 1 || node.getAttribute('aria-hidden') === 'true') return;
        const cs = getComputedStyle(node);
        if (cs.display === 'none' || cs.visibility === 'hidden') return;
        node.childNodes.forEach(walk);
      };
      root.childNodes.forEach(walk);
      return out.replace(/\s+/g, ' ').trim().toLowerCase();
    };
    for (const el of document.querySelectorAll('input:not([type=hidden]), select, textarea')) {
      if (!el.labels?.length && !el.getAttribute('aria-label')) issues.push(`field without a label: ${el.outerHTML.slice(0, 60)}`);
    }
    for (const el of document.querySelectorAll('button, a[href]')) {
      if (!visible(el)) continue;
      if (!label(el)) issues.push(`control without a name: ${el.outerHTML.slice(0, 60)}`);
      // A spoken name has to contain the words on the control, or voice control ("click Manage") cannot find it.
      const named = (el.getAttribute('aria-label') || '').toLowerCase();
      const shown = shownText(el);
      if (named && shown && !named.includes(shown)) issues.push(`name "${named.slice(0, 40)}" does not contain the visible text "${shown.slice(0, 30)}"`);
      const r = el.getBoundingClientRect();
      const inText = el.tagName === 'A' && el.closest('p, li') && !el.classList.contains('tile') && !el.classList.contains('btn') && !el.closest('.tabs');
      if (!inText && r.height < MIN && !el.closest('.mapwrap')) issues.push(`small target (${Math.round(r.height)}px): ${label(el)}`);
    }
    const ids = [...document.querySelectorAll('[id]')].map((e) => e.id);
    const dup = ids.filter((id, i) => ids.indexOf(id) !== i);
    if (dup.length) issues.push(`duplicate ids: ${[...new Set(dup)].join(', ')}`);
    if (document.querySelectorAll('h1').length !== 1) issues.push(`expected one h1, found ${document.querySelectorAll('h1').length}`);
    if (!document.title) issues.push('no page title');
    return issues;
  }, MIN_TARGET);
}

describe('screens before sign-in', () => {
  it('fit every width and have named controls', async () => {
    for (const [width, height] of WIDTHS) {
      const { page } = await h.person({ width, height });
      await page.goto(h.url);
      await page.getByLabel('Team word').waitFor();
      assert.deepEqual(await audit(page), [], `word screen at ${width}`);
      await page.getByLabel('Team word').fill('test-word-12');
      await page.getByRole('button', { name: 'Continue' }).click();
      await page.getByRole('heading', { name: 'Who are you?' }).waitFor();
      assert.deepEqual(await audit(page), [], `pick screen at ${width}`);
      await pickName(page, 'Dr. Rivera');
      await page.getByLabel('Make an access code').waitFor();
      assert.deepEqual(await audit(page), [], `setup screen at ${width}`);
    }
  });
});

describe('screens inside the workspace', () => {
  for (const [width, height] of WIDTHS) {
    it(`every page fits and is usable at ${width} px wide, as a member and as a planner`, async () => {
      const { page } = await h.person({ width, height });
      await joinListed(page, h.url, 'Dr. Rivera');
      await makePlanner('riv00001');
      await page.locator('a.mechip').getByText('Planner').waitFor();
      for (const route of ROUTES) {
        await go(page, route);
        await page.waitForTimeout(250);
        const issues = await audit(page);
        assert.deepEqual(issues, [], `/${route} at ${width}`);
      }
      assert.deepEqual(page.problems, []);
    });
  }

  it('keeps the tab bar reachable on a narrow phone', async () => {
    const { page } = await h.person({ width: 360, height: 740 });
    await joinListed(page, h.url, 'Dr. Rivera');
    for (const name of ['Home', 'Cases', 'Stations', 'Map', 'Plan', 'Team']) {
      const tab = page.locator('.tabs a', { hasText: name });
      await tab.click();
      await page.waitForTimeout(150);
      assert.equal(await tab.getAttribute('aria-current'), 'page', name);
    }
  });
});
