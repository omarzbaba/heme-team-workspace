// Writes documents through the Firestore REST API with administrator rights (the emulator's "owner" token, or a Google access token).
// Rules do not apply to these writes, which is why they are only used for seeding and for planner promotion.
import { toFields } from './seedData.mjs';

// The only answer that means "it is already there". Anything else (a busy database, a failed precondition, no permission) is a real failure.
const ALREADY_THERE = 'ALREADY_EXISTS';

export const emulatorTarget = (project = 'demo-heme', port = 8080) => ({ baseUrl: `http://127.0.0.1:${port}`, project, token: 'owner' });

function urlFor({ baseUrl, project }, path, query) {
  return `${baseUrl}/v1/projects/${project}/databases/(default)/documents/${path}${query ? `?${query}` : ''}`;
}

const headersFor = ({ token, quotaProject }) => ({
  Authorization: `Bearer ${token}`,
  'Content-Type': 'application/json',
  ...(quotaProject ? { 'x-goog-user-project': quotaProject } : {}),
});

/** Creates each document. Existing ones are left alone unless overwrite is true. Returns { created, skipped }. */
export async function writeDocs(target, docs, { overwrite = false } = {}) {
  const result = { created: [], skipped: [] };
  for (const { path, data } of docs) {
    const query = overwrite ? '' : 'currentDocument.exists=false';
    const res = await fetch(urlFor(target, path, query), { method: 'PATCH', headers: headersFor(target), body: JSON.stringify({ fields: toFields(data) }) });
    if (res.ok) { result.created.push(path); continue; }
    const body = await res.json().catch(() => ({}));
    if (!overwrite && body?.error?.status === ALREADY_THERE) { result.skipped.push(path); continue; }
    throw new Error(`Writing ${path} failed: ${res.status} ${body?.error?.status ?? ''} ${body?.error?.message ?? ''}`.trim());
  }
  return result;
}

/** Changes only the named fields of one existing document. */
export async function patchFields(target, path, data) {
  const mask = Object.keys(data).map((k) => `updateMask.fieldPaths=${encodeURIComponent(k)}`).join('&');
  const res = await fetch(urlFor(target, path, `${mask}&currentDocument.exists=true`), { method: 'PATCH', headers: headersFor(target), body: JSON.stringify({ fields: toFields(data) }) });
  if (!res.ok) throw new Error(`Updating ${path} failed: ${res.status} ${(await res.text()).slice(0, 300)}`);
}

/** Reads one document's fields exactly as the REST API returns them, or null when the document does not exist. */
export async function readDoc(target, path) {
  const res = await fetch(urlFor(target, path), { headers: headersFor(target) });
  if (res.status === 404) return null;
  if (!res.ok) throw new Error(`Reading ${path} failed: ${res.status} ${(await res.text()).slice(0, 300)}`);
  return (await res.json()).fields ?? {};
}
