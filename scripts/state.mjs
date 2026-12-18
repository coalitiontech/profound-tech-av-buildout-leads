// Keep the collector's history between scheduled scans without committing anything readable.
//
//   node scripts/state.mjs unpack    state/cache.enc -> .cache/ (never deletes)
//   node scripts/state.mjs pack      .cache/ -> state/cache.enc
//
// Carries only the files collect.mjs reads back, by name (KEEP below), so a working file left in
// .cache/ is never packed: the health record (source states, holds, the list of scans), the
// first-seen dates, each source's last good pull (the fallback when an API is down or rate
// limited; leads as the adapters keep them, without the raw rows) and the cached lookups (each
// cost an API call). Not the raw pull (leads.raw.json), samples, checks or notes.
// Encrypted with SITE_PASSWORD: AES-256-GCM, key from PBKDF2-SHA256, 310,000 rounds.
import { readFile, writeFile, readdir, mkdir } from 'node:fs/promises';
import { webcrypto as crypto } from 'node:crypto';
import { gzipSync, gunzipSync } from 'node:zlib';
import { fileURLToPath } from 'node:url';

process.chdir(fileURLToPath(new URL('../', import.meta.url)));
const FILE = 'state/cache.enc';
const ITER = 310000;
const mode = process.argv[2];
const password = process.env.SITE_PASSWORD;
if (!['pack', 'unpack'].includes(mode)) { console.error('usage: node scripts/state.mjs pack|unpack'); process.exit(1); }
if (!password) { console.error('SITE_PASSWORD is not set.'); process.exit(1); }

async function walk(dir, skip) {
  const out = [];
  for (const e of await readdir(dir, { withFileTypes: true }).catch(() => [])) {
    const p = `${dir}/${e.name}`;
    if (skip(p, e)) continue;
    if (e.isDirectory()) out.push(...(await walk(p, skip))); else out.push(p);
  }
  return out;
}
async function key(salt, use) {
  const base = await crypto.subtle.importKey('raw', new TextEncoder().encode(password), 'PBKDF2', false, ['deriveKey']);
  return crypto.subtle.deriveKey({ name: 'PBKDF2', salt, iterations: ITER, hash: 'SHA-256' }, base, { name: 'AES-GCM', length: 256 }, false, [use]);
}
export const KEEP = /^\.cache\/(health\.json|first-seen\.json|(last-good|lookups)\/[a-z0-9-]+\.json)$/;
const when = (b) => { try { const j = JSON.parse(b); return j.at || (j.runs && j.runs[0] && j.runs[0].at) || ''; } catch { return ''; } };

if (mode === 'pack') {
  const paths = (await walk('.cache', () => false)).filter((p) => KEEP.test(p)).sort();
  const files = {};
  for (const p of paths) files[p] = (await readFile(p)).toString('base64');
  const salt = crypto.getRandomValues(new Uint8Array(16));
  const iv = crypto.getRandomValues(new Uint8Array(12));
  const c = new Uint8Array(await crypto.subtle.encrypt({ name: 'AES-GCM', iv }, await key(salt, 'encrypt'), gzipSync(JSON.stringify(files))));
  await mkdir('state', { recursive: true });
  await writeFile(FILE, Buffer.concat([Buffer.from(salt), Buffer.from(iv), Buffer.from(c)]));
  console.log(`state: packed ${paths.length} files into ${FILE}`);
} else {
  let buf;
  try { buf = await readFile(FILE); } catch { console.log(`state: no ${FILE} yet, starting fresh`); process.exit(0); }
  let files;
  try {
    const plain = await crypto.subtle.decrypt({ name: 'AES-GCM', iv: buf.subarray(16, 28) }, await key(buf.subarray(0, 16), 'decrypt'), buf.subarray(28));
    files = JSON.parse(gunzipSync(Buffer.from(plain)));
  } catch {
    // Wrong password (it was changed) or a damaged file. Exit 3 so a scheduled job stops
    // instead of overwriting the saved history with an empty one.
    console.log(`::error::state: could not decrypt ${FILE}. If SITE_PASSWORD changed, unpack with the old password and pack with the new one.`);
    process.exit(3);
  }
  let wrote = 0;
  for (const [p, b64] of Object.entries(files)) {
    if (!KEEP.test(p)) continue; // packed by an older version
    await mkdir(p.slice(0, p.lastIndexOf('/')), { recursive: true });
    const incoming = Buffer.from(b64, 'base64');
    const local = await readFile(p).catch(() => null);
    if (!local || (/health\.json$|last-good\//.test(p) && when(incoming) >= when(local))) {
      await writeFile(p, incoming); wrote++;
    }
  }
  console.log(`state: ${Object.keys(files).length} files in ${FILE}, ${wrote} restored`);
}
