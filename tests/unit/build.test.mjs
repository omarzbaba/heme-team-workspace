// What gets built, and where. The local-test build must never be mistaken for the one that is published.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { mkdtemp, writeFile, readFile } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import path from 'node:path';
import { distFor } from '../../scripts/lib/buildPaths.mjs';
import { configFor, contentSecurityPolicy, withContentSecurityPolicy, EMULATOR } from '../../scripts/build-app.mjs';

const root = '/project';

test('the published build and the local-test build go to different folders', () => {
  assert.equal(distFor(root, false), '/project/dist');
  assert.equal(distFor(root, true), '/project/dist-emulator');
});

test('the local-test configuration points at the emulators and says so', async () => {
  const text = await configFor({ root, emulator: true });
  assert.match(text, /demo-key/);
  assert.match(text, new RegExp(`"firestorePort":${EMULATOR.firestorePort}`));
});

test('without a real configuration the published build shows "not set up yet" and holds no test settings', async () => {
  const empty = await mkdtemp(path.join(tmpdir(), 'heme-build-'));
  const text = await configFor({ root: empty, emulator: false });
  assert.equal(text, 'window.HEME_CONFIG=null;\n');
});

test('with a real configuration the published build carries it and no emulator section', async () => {
  const dir = await mkdtemp(path.join(tmpdir(), 'heme-build-'));
  await writeFile(path.join(dir, 'config.prod.json'), JSON.stringify({ apiKey: 'k', projectId: 'p', appId: 'a' }));
  const text = await configFor({ root: dir, emulator: false });
  assert.match(text, /"projectId":"p"/);
  assert.doesNotMatch(text, /emulator|demo-key/);
});

test('the published page may only run its own scripts and reach the three Google services it uses', () => {
  const csp = contentSecurityPolicy(false);
  assert.match(csp, /default-src 'none'/);
  assert.match(csp, /script-src 'self'(;|$)/);
  assert.match(csp, /connect-src 'self' https:\/\/identitytoolkit\.googleapis\.com https:\/\/securetoken\.googleapis\.com https:\/\/firestore\.googleapis\.com(;|$)/);
  assert.doesNotMatch(csp, /unsafe-|127\.0\.0\.1|localhost|\*\.google/);
});

test('the security policy is written into the page, and a page that lost its slot is refused instead of published without one', () => {
  const page = withContentSecurityPolicy('<head><!--CSP--></head>', false);
  assert.match(page, /<meta http-equiv="Content-Security-Policy" content="default-src 'none'/);
  assert.doesNotMatch(page, /<!--CSP-->/);
  assert.throws(() => withContentSecurityPolicy('<head></head>', false), /Content Security Policy/);
});

test('the real page source has exactly one slot for the policy', async () => {
  const html = await readFile(new URL('../../src/index.html', import.meta.url), 'utf8');
  assert.equal(html.split('<!--CSP-->').length - 1, 1);
});

test('only the local-test page may talk to the local emulators', () => {
  assert.match(contentSecurityPolicy(true), /127\.0\.0\.1/);
  assert.doesNotMatch(contentSecurityPolicy(false), /127\.0\.0\.1/);
});

test('the page sends its own address (not nothing) as the referrer, so a key limited to the site keeps working', async () => {
  const html = await readFile(new URL('../../src/index.html', import.meta.url), 'utf8');
  assert.match(html, /<meta name="referrer" content="strict-origin">/);
  assert.doesNotMatch(html, /no-referrer/);
});
