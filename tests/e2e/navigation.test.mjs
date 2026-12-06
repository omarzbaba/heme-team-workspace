// How people move around the workspace: the section bar (bottom of a phone, top of a computer), the header, and the pages whose shape depends on screen width.
import { describe, it, before, after, beforeEach } from 'node:test';
import assert from 'node:assert/strict';
import { startHarness, seed, joinListed, go, makePlanner, fakePlan, resetEmulators, ROSTER, WORD } from './helpers.mjs';
import { buildSeed } from '../../scripts/lib/seedData.mjs';
import { writeDocs, emulatorTarget } from '../../scripts/lib/seedWriter.mjs';

let h;
before(async () => { h = await startHarness(); });
after(async () => { await h.close(); });
beforeEach(async () => { await seed(); });

const PHONE = { width: 360, height: 740 };
const DESKTOP = { width: 1280, height: 800 };
const SECTIONS = ['Home', 'Cases', 'Stations', 'Map', 'Plan', 'Team'];

const signedIn = async (viewport, name = 'Dr. Rivera') => {
  const { page } = await h.person(viewport);
  await joinListed(page, h.url, name);
  return page;
};

describe('the section bar', () => {
  it('sits at the bottom of a phone with every section on screen and nothing to scroll', async () => {
    const page = await signedIn(PHONE);
    const bar = await page.evaluate(() => {
      const el = document.querySelector('nav.tabs');
      return {
        position: getComputedStyle(el).position,
        bottom: el.getBoundingClientRect().bottom,
        scrolls: el.scrollWidth > el.clientWidth,
        links: [...el.querySelectorAll('a')].map((a) => { const r = a.getBoundingClientRect(); return { name: a.textContent.trim(), left: r.left, right: r.right, height: r.height }; }),
      };
    });
    assert.equal(bar.position, 'fixed');
    assert.ok(Math.abs(bar.bottom - PHONE.height) <= 1, 'the bar is on the bottom edge');
    assert.equal(bar.scrolls, false);
    assert.deepEqual(bar.links.map((l) => l.name), SECTIONS);
    for (const l of bar.links) {
      assert.ok(l.left >= 0 && l.right <= PHONE.width, `${l.name} is fully on screen`);
      assert.ok(l.height >= 48, `${l.name} is easy to tap (${Math.round(l.height)} px)`);
    }
  });

  it('never covers the end of a long page', async () => {
    const page = await signedIn(PHONE);
    await go(page, 'plan');
    await page.getByRole('heading', { name: 'The plan' }).waitFor();
    await page.evaluate(() => window.scrollTo(0, document.body.scrollHeight));
    const gap = await page.evaluate(() => document.querySelector('.foot').getBoundingClientRect().bottom - document.querySelector('nav.tabs').getBoundingClientRect().top);
    assert.ok(gap <= 1, `the last line ends above the bar (${Math.round(gap)} px overlap)`);
  });

  it('is a row of text tabs on a computer, with no icons', async () => {
    const page = await signedIn(DESKTOP);
    const info = await page.evaluate(() => {
      const el = document.querySelector('nav.tabs');
      return {
        position: getComputedStyle(el).position,
        icons: [...el.querySelectorAll('svg')].filter((s) => s.getBoundingClientRect().width > 0).length,
        rows: new Set([...el.querySelectorAll('a')].map((a) => Math.round(a.getBoundingClientRect().top))).size,
      };
    });
    assert.equal(info.position, 'sticky');
    assert.equal(info.icons, 0);
    assert.equal(info.rows, 1, 'all six tabs share one row');
  });

  it('keeps every label inside its own button when someone has made the text much larger', async () => {
    const page = await signedIn(PHONE);
    await page.evaluate(() => { document.documentElement.style.fontSize = '24px'; }); // what "very large" text does to the page's base size
    const labels = await page.evaluate(() => [...document.querySelectorAll('nav.tabs a')].map((a) => {
      const range = document.createRange();
      range.selectNodeContents(a.querySelector('span'));
      const text = range.getBoundingClientRect();
      const cell = a.getBoundingClientRect();
      return { name: a.textContent.trim(), spill: Math.max(cell.left - text.left, text.right - cell.right, 0) };
    }));
    assert.equal(labels.length, 6);
    for (const l of labels) assert.ok(l.spill <= 0.5, `${l.name} stays inside its button (spills ${Math.round(l.spill)} px)`);
  });

  it('keeps the row of tabs on screen while someone types on a computer', async () => {
    const page = await signedIn(DESKTOP);
    await go(page, 'cases/1');
    await page.getByLabel('Write a note').focus();
    assert.equal(await page.locator('nav.tabs').isVisible(), true);
  });

  it('gets out of the way while someone types on a phone, and comes back afterwards', async () => {
    const page = await signedIn(PHONE);
    await go(page, 'cases/1');
    await page.getByRole('heading', { name: 'Diagnosis 1' }).waitFor();
    await page.getByLabel('Write a note').focus();
    await page.locator('nav.tabs').waitFor({ state: 'hidden' });
    await page.getByLabel('Write a note').blur();
    await page.locator('nav.tabs').waitFor({ state: 'visible' });
  });
});

describe('the header', () => {
  it('shows the whole name and the planner label, inside one link that says where it goes', async () => {
    const page = await signedIn(PHONE);
    await makePlanner('riv00001');
    await page.locator('a.mechip').getByText('Planner').waitFor();
    const chip = await page.evaluate(() => {
      const el = document.querySelector('a.mechip');
      const name = el.querySelector('.who-name');
      const r = el.getBoundingClientRect();
      return { text: name.textContent, cut: name.scrollWidth > name.clientWidth, overflow: getComputedStyle(name).textOverflow, inside: r.left >= 0 && r.right <= window.innerWidth };
    });
    assert.equal(chip.text, 'Dr. Rivera');
    assert.equal(chip.cut, false);
    assert.notEqual(chip.overflow, 'ellipsis');
    assert.ok(chip.inside, 'the link stays on screen');
    await page.getByRole('link', { name: /^Dr\. Rivera Planner\s*,\s*my page$/ }).waitFor();
  });

  it('names the app once on a phone and in full on a computer', async () => {
    const phone = await signedIn(PHONE);
    assert.equal(await phone.locator('.top .brand-org').isVisible(), false);
    assert.equal(await phone.locator('.top strong', { hasText: 'Team workspace' }).isVisible(), true);
    const wide = await signedIn(DESKTOP, 'Dr. Okafor');
    assert.equal(await wide.locator('.top .brand-org').isVisible(), true);
  });

  it('keeps a very long name and the name of the app apart on the narrowest phone', async () => {
    const longName = 'Dr. Alexandra Montgomery-Featherstone';
    await seed({ roster: [...ROSTER, { id: 'lon00001', name: longName }] });
    const page = await signedIn({ width: 320, height: 640 }, longName);
    const layout = await page.evaluate(() => {
      const lines = [...document.querySelectorAll('.top .brand-line strong')[0].getClientRects()];
      const chip = document.querySelector('a.mechip').getBoundingClientRect();
      return { brandRight: Math.max(...lines.map((r) => r.right)), chipLeft: chip.left, chipRight: chip.right, pageWider: document.documentElement.scrollWidth > window.innerWidth };
    });
    assert.ok(layout.brandRight <= layout.chipLeft + 0.5, `the app name ends before the name chip begins (${Math.round(layout.brandRight)} against ${Math.round(layout.chipLeft)})`);
    assert.ok(layout.chipRight <= 320, 'the chip stays on screen');
    assert.equal(layout.pageWider, false);
  });
});

describe('page headings', () => {
  it('begin with "Case 1:" or "Station 1:" for a screen reader, while the badge shows the number', async () => {
    const page = await signedIn(DESKTOP);
    await go(page, 'cases/1');
    await page.getByRole('heading', { name: 'Case 1: Diagnosis 1', exact: true }).waitFor();
    await go(page, 'stations/1');
    await page.getByRole('heading', { name: 'Station 1: Station number 1', exact: true }).waitFor();
  });

  it('keep the number badge beside the title of a case or station on a phone', async () => {
    const page = await signedIn(PHONE);
    for (const [route, heading] of [['cases/1', /Diagnosis 1/], ['stations/1', /Station number 1/]]) {
      await go(page, route);
      await page.getByRole('heading', { name: heading }).waitFor();
      const head = await page.evaluate(() => {
        const badge = document.querySelector('.detail-head > :first-child').getBoundingClientRect();
        const title = document.querySelector('.detail-head h1').getBoundingClientRect();
        return { sharesRow: badge.top < title.bottom && badge.bottom > title.top };
      });
      assert.equal(head.sharesRow, true, `${route}: the badge is on the same row as the title`);
    }
  });
});

describe('edit windows', () => {
  it('show no empty notice bar until someone else has saved first', async () => {
    const page = await signedIn(DESKTOP);
    await go(page, 'map');
    await page.getByRole('button', { name: /Case 1 at Station 1/ }).click();
    const dialog = page.getByRole('dialog');
    await dialog.waitFor();
    assert.equal(await page.evaluate(() => document.querySelector('dialog .conflict').getBoundingClientRect().height), 0);
  });
});

describe('the map', () => {
  it('is a short list for each case on a phone, with every square on screen and easy to tap', async () => {
    const page = await signedIn(PHONE);
    await go(page, 'map');
    await page.getByText('25 of 25 squares filled.').waitFor();
    const info = await page.evaluate(() => ({
      tableShown: getComputedStyle(document.querySelector('.mapwrap')).display !== 'none',
      listShown: getComputedStyle(document.querySelector('.mapstack')).display !== 'none',
      pageWide: document.documentElement.scrollWidth > window.innerWidth,
      cells: [...document.querySelectorAll('.mapstack .cell')].map((c) => { const r = c.getBoundingClientRect(); return { left: r.left, right: r.right, height: r.height }; }),
    }));
    assert.equal(info.tableShown, false);
    assert.equal(info.listShown, true);
    assert.equal(info.pageWide, false);
    assert.equal(info.cells.length, 25);
    for (const c of info.cells) {
      assert.ok(c.left >= 0 && c.right <= PHONE.width, 'a square is fully on screen');
      assert.ok(c.height >= 44, `a square is easy to tap (${Math.round(c.height)} px)`);
    }
    await page.getByRole('button', { name: /Case 2 at Station 3/ }).click();
    await page.getByRole('dialog').getByLabel('Short label').waitFor();
  });

  it('stays a grid with a column for each station on a computer, with nothing to scroll sideways', async () => {
    const page = await signedIn(DESKTOP);
    await go(page, 'map');
    await page.getByText('25 of 25 squares filled.').waitFor();
    const info = await page.evaluate(() => ({
      tableShown: getComputedStyle(document.querySelector('.mapwrap')).display !== 'none',
      listShown: getComputedStyle(document.querySelector('.mapstack')).display !== 'none',
      columns: document.querySelectorAll('.map thead th').length,
      scrolls: document.querySelector('.mapwrap').scrollWidth > document.querySelector('.mapwrap').clientWidth + 1,
    }));
    assert.equal(info.tableShown, true);
    assert.equal(info.listShown, false);
    assert.equal(info.columns, 6);
    assert.equal(info.scrolls, false);
    assert.equal(await page.getByRole('button', { name: /^Case \d at Station \d/ }).count(), 25, 'each square is reachable once, not twice');
  });
});

describe('the home page', () => {
  it('lists the cases and stations as plain rows, not cards inside a card, and says how complete each case is', async () => {
    const page = await signedIn(PHONE);
    const nested = await page.evaluate(() => [...document.querySelectorAll('.block .tile')].filter((t) => {
      const cs = getComputedStyle(t);
      return parseFloat(cs.borderTopWidth) > 0 && parseFloat(cs.borderLeftWidth) > 0;
    }).length);
    assert.equal(nested, 0);
    assert.equal(await page.locator('.tile', { hasText: 'Diagnosis 1' }).getByText('Ready', { exact: true }).count(), 1);
    assert.equal(await page.getByRole('link', { name: 'Open all cases' }).count(), 0, 'the section bar already leads there');
  });

  it('says how many pieces are written for a case that is not finished, and Ready only for one that is', async () => {
    const plan = fakePlan();
    const withGap = { ...plan, cases: plan.cases.map((c) => (c.n === 2 ? { ...c, pieces: c.pieces.map((p, i) => (i === 2 ? '' : p)) } : c)) };
    await resetEmulators();
    await writeDocs(emulatorTarget(), buildSeed(withGap, { word: WORD, roster: ROSTER }).docs, { overwrite: true });
    const page = await signedIn(PHONE);
    await page.locator('.tile', { hasText: 'Diagnosis 2' }).getByText('4 of 5 written', { exact: true }).waitFor();
    assert.equal(await page.locator('.tile', { hasText: 'Diagnosis 1' }).getByText('Ready', { exact: true }).count(), 1);
    assert.equal(await page.getByText('Ready', { exact: true }).count(), 4, 'four finished cases, one unfinished');
  });
});

describe('phone-width details', () => {
  it('keeps "Team workspace" in one piece on the sign-in card', async () => {
    const { page } = await h.person(PHONE);
    await page.goto(h.url);
    await page.getByLabel('Team word').waitFor();
    const pieces = await page.evaluate(() => document.querySelector('.brand-line strong').getClientRects().length);
    assert.equal(pieces, 1, 'the name is not split across two lines');
  });

  it('gives the Team page title and its sentence the whole line, with the planner button under them', async () => {
    const page = await signedIn({ width: 390, height: 844 }); // wide enough that the button would otherwise fit beside the sentence
    await makePlanner('riv00001');
    await page.locator('a.mechip').getByText('Planner').waitFor();
    await go(page, 'team');
    await page.getByRole('button', { name: 'Add a name' }).waitFor();
    const head = await page.evaluate(() => {
      const lead = document.querySelector('.detail-head .lead').getBoundingClientRect();
      const button = document.querySelector('.detail-head .btn').getBoundingClientRect();
      return { leadWidth: lead.width, buttonUnder: button.top >= lead.bottom - 1 };
    });
    assert.ok(head.leadWidth >= 300, `the sentence is not squeezed beside the button (${Math.round(head.leadWidth)} px wide)`);
    assert.equal(head.buttonUnder, true);
  });

  it('puts the words of each deadline on a full-width line under its date', async () => {
    const page = await signedIn(PHONE);
    await go(page, 'plan');
    await page.getByText('Fri, Jan 22').waitFor();
    const rows = await page.evaluate(() => [...document.querySelectorAll('.deadlines li')].map((li) => {
      const date = li.querySelector('.due').getBoundingClientRect();
      const words = li.querySelector('div').getBoundingClientRect();
      return { width: words.width, under: words.top >= date.bottom - 1 };
    }));
    assert.ok(rows.length >= 2);
    for (const r of rows) {
      assert.ok(r.width >= 240, `a deadline's words are not squeezed into a narrow column (${Math.round(r.width)} px)`);
      assert.equal(r.under, true);
    }
  });

  it('says "click or tap", since the map is used on computers too', async () => {
    const page = await signedIn(DESKTOP);
    await go(page, 'map');
    await page.getByText('Click or tap a square to edit it.').waitFor();
  });
});

describe('my page', () => {
  it('keeps everything in one list and does not make signing out the main button', async () => {
    const page = await signedIn(PHONE);
    await go(page, 'me');
    await page.getByRole('heading', { name: 'My page' }).waitFor();
    assert.equal(await page.locator('.btn.primary').count(), 0);
    assert.equal(await page.locator('.block').count(), 1);
    await page.getByRole('button', { name: 'Sign out', exact: true }).waitFor();
  });
});
