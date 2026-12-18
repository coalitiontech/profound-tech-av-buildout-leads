// Shared helpers for the collector. Node 20+, no packages.
import { readFile, writeFile, mkdir } from 'node:fs/promises';
import { fileURLToPath } from 'node:url';

// Keys live in the git-ignored .env next to package.json. A value already in the environment
// wins, and on the job's machine there is no such file.
try { process.loadEnvFile(fileURLToPath(new URL('../.env', import.meta.url))); } catch { /* none */ }

// A plain tool name: no contact details, no company, not a browser and not an AI crawler.
export const UA = process.env.LEADGEN_UA || 'public-records-collector/1.0';
export const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
export const arg = (k, d) => { const i = process.argv.indexOf(k); return i > 0 ? process.argv[i + 1] : d; };
export const readJSON = (p, d) => readFile(p, 'utf8').then(JSON.parse).catch(() => d);
export const saveJSON = async (p, v) => { const dir = p.slice(0, p.lastIndexOf('/')); if (dir) await mkdir(dir, { recursive: true }); await writeFile(p, JSON.stringify(v)); };

// ------------------------------------------------------------ waits and trouble
// The policy, used by apiClient and by collect.mjs:
//   short wait (up to LEADGEN_MAX_WAIT s, default 300): wait it out and carry on
//   long wait: throw trouble('cap') with retryAt; collect.mjs skips the source on later
//     scans until then and shows its last good pull
//   401/403: trouble('auth'); server errors and no connection: back off, then trouble('down')
//   the whole scan may spend LEADGEN_WAIT_BUDGET s waiting (default 900). After that every
//     failure falls back at once, so a bad day cannot run into the job's time limit.
// LEADGEN_NOW (an ISO time) moves the clock, so tests can step past a limit without waiting.
const T0 = Date.now(), FAKE = process.env.LEADGEN_NOW ? Date.parse(process.env.LEADGEN_NOW) : 0;
export const NOW = () => (FAKE ? FAKE + (Date.now() - T0) : Date.now());
export const MAX_WAIT = () => +(process.env.LEADGEN_MAX_WAIT || 300) * 1000;
export const TRIES = () => +(process.env.LEADGEN_TRIES || 5);
const BUDGET = +(process.env.LEADGEN_WAIT_BUDGET || 900) * 1000;
let spent = 0;
export const dur = (ms) => (ms < 90e3 ? `${Math.round(ms / 1e3)} s` : ms < 90 * 60e3 ? `${Math.round(ms / 60e3)} min` : `${(ms / 36e5).toFixed(1).replace(/\.0$/, '')} hours`);
export const trouble = (kind, msg, extra = {}) => Object.assign(new Error(msg), { kind, ...extra });
export class RateCapError extends Error {
  constructor(ms) { super(`rate limit reached; the API asked to wait ${dur(ms)}`); this.kind = 'cap'; this.wait = ms / 1000; this.retryAt = NOW() + ms; }
}
function retryWait(r, fallback) {
  const ra = r.headers.get('retry-after') || '', ms = /^\d+$/.test(ra) ? ra * 1000 + 1000 : Date.parse(ra) ? Math.max(1000, Date.parse(ra) - NOW()) : fallback;
  if (ms > MAX_WAIT()) throw new RateCapError(ms);
  return ms;
}
// LEADGEN_MOCK sends every request to one local address with the real host as the first path
// part (http://127.0.0.1:9000/data.nj.gov/resource/...), and drops the pacing. Tests only.
const MOCK = process.env.LEADGEN_MOCK || '';
const address = (url) => (MOCK ? url.replace(/^https:\//, MOCK) : url);

// A paced JSON client: one call per gapMs, Retry-After honored. Addresses can carry a key, so
// they never go into a message or a log line; only the client's name does.
//   bad(value)   names what is wrong with an answer that came back 200 but is an error inside
//                (ArcGIS does this); it is then retried like a server error.
//   keyless      no key is sent, so a 401 or 403 is the site refusing the request, not a bad key
//   capMs        a 429 without Retry-After means the daily allowance is gone: wait this long
//   maxCalls     never more than this many requests in one scan, retries included
export function apiClient({ name, gapMs = 1000, bad = null, keyless = false, capMs = 0, maxCalls = Infinity, timeoutMs = 60e3 }) {
  let last = 0;
  if (MOCK) gapMs = 0;
  const backoff = +process.env.LEADGEN_BACKOFF_MS || Math.max(gapMs, 2000);
  async function call(url, init = {}) {
    let lastErr = 'no answer';
    for (let i = 0; i < TRIES(); i++) {
      if (api.calls >= maxCalls) throw trouble('down', `${name}: the ${maxCalls} calls allowed in one scan are used`);
      const wait = last + gapMs - Date.now(); if (wait > 0) await sleep(wait);
      last = Date.now(); api.calls++;
      const r = await fetch(address(url), { ...init, signal: AbortSignal.timeout(+process.env.LEADGEN_TIMEOUT_MS || timeoutMs), headers: { 'User-Agent': UA, Accept: 'application/json', ...(init.headers || {}) } }).catch(() => null);
      if (r && r.ok) {
        const v = await r.json().catch(() => undefined); // a page instead of JSON, or a body cut short
        const why = v === undefined ? 'an unreadable answer' : bad && bad(v);
        if (!why) return v;
        lastErr = why;
      } else {
        if (r && (r.status === 401 || r.status === 403)) throw trouble('auth', keyless ? `${name} refused the request (HTTP ${r.status})` : `${name} refused the key (HTTP ${r.status})`, { keyless });
        if (r && r.status >= 400 && r.status < 500 && r.status !== 429 && r.status !== 408) throw trouble('down', `${name} rejected the request (HTTP ${r.status})`);
        lastErr = r ? `HTTP ${r.status}` : 'network error';
      }
      const ms = r && r.status === 429 ? (capMs && !r.headers.get('retry-after') ? (() => { throw new RateCapError(capMs); })() : retryWait(r, 60e3)) : Math.min(backoff * 2 ** i, 60e3);
      if (i + 1 >= TRIES()) break;
      if (spent + ms > BUDGET) throw trouble('down', `${name} did not answer (${lastErr}) and this scan has no waiting time left`);
      spent += ms; api.waited += ms;
      console.log(`${name}: ${lastErr}, waiting ${dur(ms)}`);
      await sleep(ms);
    }
    throw trouble('down', `${name} did not answer after ${TRIES()} tries (${lastErr})`);
  }
  const api = {
    name, calls: 0, waited: 0,
    get: (url) => call(url),
    form: (url, fields) => call(url, { method: 'POST', body: new URLSearchParams(fields).toString(), headers: { 'Content-Type': 'application/x-www-form-urlencoded' } }),
  };
  return api;
}

// ------------------------------------------------------------ query helpers, one page after another
const notRows = (v) => (Array.isArray(v) ? '' : 'an answer without records');
const notFeatures = (v) => (v && v.error ? `error ${v.error.code || ''} in the answer`.replace('  ', ' ') : !v || !Array.isArray(v.features) ? 'an answer without records' : '');
const notRecords = (v) => (v && v.success && v.result && Array.isArray(v.result.records) ? '' : 'an answer without records');
export const BAD = { socrata: notRows, arcgis: notFeatures, ckan: notRecords };

// Socrata SODA. Every query names its columns.
export async function socrata(api, domain, id, { select, where, order, group, page = 5000, limit = 50000 }) {
  if (!select || /\*(?!\))/.test(select.replace(/count\(\*\)/g, ''))) throw new Error(`socrata ${id}: name the columns`);
  const rows = [];
  for (let off = 0; off < limit; off += page) {
    const p = new URLSearchParams({ $select: select, $limit: page });
    if (off) p.set('$offset', off); if (where) p.set('$where', where); if (group) p.set('$group', group); if (order) p.set('$order', order);
    const d = await api.get(`https://${domain}/resource/${id}.json?${p}`);
    rows.push(...d); if (d.length < page) break;
  }
  return rows;
}
// ArcGIS layer query, as a form post so a long list of keys fits. Returns attribute objects.
export async function arcgis(api, layer, { where, outFields, orderBy, page = 1000 }) {
  if (!outFields || /\*/.test(outFields)) throw new Error('arcgis: name the columns');
  const rows = [];
  for (;;) {
    const d = await api.form(`${layer}/query`, { f: 'json', where, outFields, returnGeometry: 'false', resultOffset: rows.length, resultRecordCount: page, ...(orderBy ? { orderByFields: orderBy } : {}) });
    rows.push(...d.features.map((x) => x.attributes));
    if (!d.features.length || !(d.exceededTransferLimit || d.features.length === page)) return rows;
  }
}
export const ckanSql = async (api, portal, sql) => (await api.get(`${portal}/api/3/action/datastore_search_sql?sql=${encodeURIComponent(sql)}`)).result.records;

// ------------------------------------------------------------ small text helpers
export const squash = (s) => String(s ?? '').replace(/\s+/g, ' ').trim();
export const iso = (s) => (/^\d{4}-\d{2}-\d{2}/.test(s || '') ? s.slice(0, 10) : '');
export const dayOf = (ms) => (ms ? new Date(+ms).toISOString().slice(0, 10) : '');
export const num = (v) => (v === null || v === undefined || v === '' || isNaN(+v) ? null : +v);
export const addDays = (d, n) => new Date(Date.parse(d + 'T00:00:00Z') + n * 864e5).toISOString().slice(0, 10);
export const zip5 = (s) => (/(\d{5})(?:-?\d{0,4})?\s*$/.exec(squash(s)) || [])[1] || '';
export const unescapeHtml = (s) => String(s ?? '').replace(/<[^>]+>/g, ' ').replace(/&nbsp;/gi, ' ').replace(/&lt;/gi, '<').replace(/&gt;/gi, '>').replace(/&quot;/gi, '"').replace(/&#0?39;|&apos;|&rsquo;|&lsquo;/gi, "'").replace(/&(ndash|mdash);/gi, '-').replace(/&#x([0-9a-f]+);/gi, (m, h) => String.fromCodePoint(parseInt(h, 16))).replace(/&#(\d+);/g, (m, n) => String.fromCodePoint(+n)).replace(/&amp;/gi, '&');
