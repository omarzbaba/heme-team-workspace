// Builds the workspace into dist/ (or dist-emulator/). Called by scripts/build.mjs.
// Emulator build: node scripts/build.mjs --emulator   (local test settings, no real project involved)
// Real build:     needs config.prod.json (the Firebase web app settings, which are public by design).
import { build } from 'esbuild';
import { cp, readFile, writeFile } from 'node:fs/promises';
import { existsSync } from 'node:fs';
import path from 'node:path';

const GOOGLE_HOSTS = ['https://identitytoolkit.googleapis.com', 'https://securetoken.googleapis.com', 'https://firestore.googleapis.com'];
export const EMULATOR = { host: '127.0.0.1', authPort: 9099, firestorePort: 8080 };

/** The page may only run its own scripts and talk to the three Google services it uses. */
export function contentSecurityPolicy(emulator) {
  const connect = emulator ? ["'self'", `http://${EMULATOR.host}:*`] : ["'self'", ...GOOGLE_HOSTS];
  return ["default-src 'none'", "script-src 'self'", "style-src 'self'", "img-src 'self' data:", `connect-src ${connect.join(' ')}`, "base-uri 'none'", "form-action 'none'"].join('; ');
}

const CSP_SLOT = '<!--CSP-->';

/** Writes the policy into the page. A page that lost its slot would go out with no policy at all, so that is an error. */
export function withContentSecurityPolicy(html, emulator) {
  if (!html.includes(CSP_SLOT)) throw new Error(`src/index.html has no ${CSP_SLOT} slot, so the page would be published without its Content Security Policy.`);
  return html.replace(CSP_SLOT, () => `<meta http-equiv="Content-Security-Policy" content="${contentSecurityPolicy(emulator)}">`);
}

export async function configFor({ root, emulator }) {
  if (emulator) {
    const firebase = { apiKey: 'demo-key', authDomain: 'demo-heme.firebaseapp.com', projectId: 'demo-heme', appId: '1:0:web:demo' };
    return `window.HEME_CONFIG=${JSON.stringify({ firebase, emulator: EMULATOR })};\n`;
  }
  const file = path.join(root, 'config.prod.json');
  if (!existsSync(file)) {
    console.warn('No config.prod.json found: the build will show "not set up yet". Create it from the Firebase web app settings.');
    return 'window.HEME_CONFIG=null;\n';
  }
  return `window.HEME_CONFIG=${JSON.stringify({ firebase: JSON.parse(await readFile(file, 'utf8')) })};\n`;
}

export async function buildApp({ root, dist, common, emulator }) {
  await build({ ...common, entryPoints: [path.join(root, 'src/main.js')], outfile: path.join(dist, 'app.js'), format: 'iife' });
  const html = withContentSecurityPolicy(await readFile(path.join(root, 'src/index.html'), 'utf8'), emulator);
  await writeFile(path.join(dist, 'index.html'), html);
  await cp(path.join(root, 'src/styles/app.css'), path.join(dist, 'app.css'));
  await writeFile(path.join(dist, 'config.js'), await configFor({ root, emulator }));
}
