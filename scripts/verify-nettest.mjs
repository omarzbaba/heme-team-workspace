// Local check of the network test page: once on this machine's real network, then with Google routes cut off.
import { chromium } from 'playwright';
import { serve } from './static-server.mjs';
import os from 'node:os';
import path from 'node:path';
import { mkdir } from 'node:fs/promises';
import { fileURLToPath } from 'node:url';

// Usage: node scripts/verify-nettest.mjs [folder for the screenshots]  (default: a folder in the system temp directory)
const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const shots = process.argv[2] ?? path.join(os.tmpdir(), 'heme-nettest');
await mkdir(shots, { recursive: true });
const { port, close } = await serve(path.join(root, 'dist'));
const browser = await chromium.launch();

async function run(label, setup) {
  const page = await browser.newPage({ viewport: { width: 900, height: 900 } });
  if (setup) await setup(page);
  await page.goto(`http://127.0.0.1:${port}/nettest/`);
  await page.click('#start');
  await page.waitForSelector('body[data-done="true"]', { timeout: 60000 });
  const verdict = (await page.locator('#verdict').innerText()).replace(/\s+/g, ' ');
  const rows = await page.locator('#rows tbody tr:not(.group)').evaluateAll((trs) => trs.map((tr) => [...tr.children].map((c) => c.innerText.replace(/\s+/g, ' ').trim()).join(' | ')));
  await page.screenshot({ path: path.join(shots, `nettest_${label}.png`), fullPage: true });
  console.log(`\n=== ${label}\nVERDICT: ${verdict}`);
  rows.forEach((r) => console.log('  ' + r));
  await page.close();
}

await run('real_network');
await run('auth_blocked', (p) => p.route('**/identitytoolkit.googleapis.com/**', (r) => r.abort('blockedbyclient')));
await run('database_blocked', (p) => p.route('**/firestore.googleapis.com/**', (r) => r.abort('blockedbyclient')));
await run('filter_page', (p) => p.route('**/securetoken.googleapis.com/**', (r) => r.fulfill({ status: 200, contentType: 'text/html', headers: { 'access-control-allow-origin': '*' }, body: '<html>This site is blocked by your organization</html>' })));
await browser.close();
await close();
