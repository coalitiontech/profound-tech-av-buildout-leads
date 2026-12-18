// Failure handling tests for the shared machinery: the real collect.mjs loop (with its
// source list swapped for one mock API source), apiClient, the encrypted
// history and the publish check. All data here is invented.
//
//   npm test
//
// The real sources have their own tests in sources.test.mjs, the rules in rules.test.mjs.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { createServer } from 'node:http';
import { spawn } from 'node:child_process';
import { mkdtempSync, mkdirSync, cpSync, readFileSync, writeFileSync, existsSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';

const ROOT = fileURLToPath(new URL('../', import.meta.url));
const AS_OF = '2026-12-16';
const T = (s) => `2026-12-${s}Z`;
const PW = 'test-password-for-state';
const N = 25;
const NAMES = ['Testville Bakery', 'Quillon Hardware'];
const records = () => ({ records: Array.from({ length: N }, (_, i) => ({ id: `r${i}`, date: `2026-12-${String(1 + (i % 14)).padStart(2, '0')}`, name: `${NAMES[i % 2]} ${i}`, addr: `${i} Main St` })) });

// The collector under test: the real one, with source-info.mjs replaced by a mock-backed source.
const MOCK_SOURCES = `import { HOSTS, client } from './read/kit.mjs';
HOSTS.mock = { host: 'mock', name: 'mock', bad: (v) => (Array.isArray(v.records) ? '' : 'an answer without records') };
export const SOURCES = [{ key: 'mockapi', kind: 'project', core: true, days: 30, short: 'Mock API', name: 'Mock API', publisher: 'Test', url: 'https://example.test', provides: 'x', contact: 'x', lag: 'x', read: {
  fetch: async () => (await client('mock').get(process.env.MOCK_URL + '/records')).records,
  map: (r) => ({ key: r.id, kind: 'project', date: r.date, address: r.addr, city: 'Testville', region: 'DC', zip: '', links: [], contacts: [{ role: 'Owner', roleKey: 'owner', org: r.name }], f: { permit: r.id, stage: 'permitted', owner: r.name, ownerKind: 'company', valuation: 500000 }, _: { text: 'TENANT FIT-OUT OF OFFICE WITH CONFERENCE ROOM' } }),
} }];
export const CHECKED = [];
`;
function workspace() {
  const ws = mkdtempSync(join(tmpdir(), 'leadgen-test-'));
  for (const d of ['scripts', 'sources', 'web']) cpSync(join(ROOT, d), join(ws, d), { recursive: true });
  writeFileSync(join(ws, 'package.json'), '{"type":"module"}');
  writeFileSync(join(ws, 'scripts/source-info.mjs'), MOCK_SOURCES);
  return ws;
}
async function mock(route) {
  const hits = { n: 0 };
  const srv = createServer((req, res) => {
    const n = ++hits.n; const r = route && route(n, req);
    if (r) { res.writeHead(r.status, r.headers || {}); return res.end(r.body ? JSON.stringify(r.body) : ''); }
    res.writeHead(200, { 'Content-Type': 'application/json' }); res.end(JSON.stringify(records()));
  });
  await new Promise((r) => srv.listen(0, '127.0.0.1', r));
  return { hits, url: `http://127.0.0.1:${srv.address().port}`, close: () => new Promise((r) => srv.close(r)) };
}
const tooMany = (s) => () => ({ status: 429, headers: { 'Retry-After': String(s) } });
function run(ws, script, args = [], env = {}) {
  return new Promise((resolve) => {
    const clean = { ...process.env }; for (const k of ['GITHUB_STEP_SUMMARY', 'CI', 'SITE_PASSWORD', 'LEADGEN_NOW']) delete clean[k];
    const p = spawn(process.execPath, [join(ws, 'scripts', script), ...args], { cwd: ws, env: { ...clean, ...env } });
    let out = ''; p.stdout.on('data', (d) => (out += d)); p.stderr.on('data', (d) => (out += d));
    p.on('close', (code) => resolve({ code, out }));
  });
}
async function collect(ws, m, env = {}) {
  const r = await run(ws, 'collect.mjs', ['--as-of', AS_OF], { MOCK_URL: m.url, MOCK_KEY: 'k', LEADGEN_MAX_WAIT: '3', LEADGEN_TRIES: '3', LEADGEN_BACKOFF_MS: '5', LEADGEN_NOW: T('16T12:00:00'), ...env });
  const data = existsSync(join(ws, 'data/leads.json')) ? JSON.parse(readFileSync(join(ws, 'data/leads.json'), 'utf8')) : null;
  const src = data && data.meta.health && data.meta.health.sources.find((s) => s.key === 'mockapi');
  return { ...r, data, src };
}
const health = (ws) => JSON.parse(readFileSync(join(ws, '.cache/health.json'), 'utf8'));

test('healthy scan: connected, exit 0, last good pull saved', async () => {
  const ws = workspace(); const m = await mock();
  const r = await collect(ws, m); await m.close();
  assert.equal(r.code, 0, r.out);
  assert.equal(r.src.status, 'ok');
  assert.equal(r.src.leads, N);
  assert.ok(existsSync(join(ws, '.cache/last-good/mockapi.json')));
});

test('logs and the run summary carry no names', async () => {
  const ws = workspace(); const m = await mock();
  const summary = join(ws, 's.md');
  const r = await collect(ws, m, { GITHUB_STEP_SUMMARY: summary }); await m.close();
  for (const n of NAMES) { assert.ok(!r.out.includes(n)); assert.ok(!readFileSync(summary, 'utf8').includes(n)); }
});

test('short wait is waited out', async () => {
  const ws = workspace(); const m = await mock((n) => (n === 1 ? tooMany(1)() : null));
  const r = await collect(ws, m); await m.close();
  assert.equal(r.src.status, 'ok');
  assert.ok(r.src.waited >= 1);
});

test('long wait: falls back, remembers the limit, later scans skip until it clears', async () => {
  const ws = workspace(); let m = await mock();
  await collect(ws, m); await m.close();
  m = await mock(tooMany(78736));
  const r = await collect(ws, m, { LEADGEN_NOW: T('16T23:00:00') }); await m.close();
  assert.equal(r.code, 0, r.out);
  assert.equal(r.src.status, 'capped');
  assert.equal(r.src.label, 'Rate limit hit, retries after 2026-12-17 20:52 UTC'); assert.match(r.out, /::warning::Mock API: Rate limit hit, retries after 2026-12-17 20:52 UTC\. .*first scan after 2026-12-17 20:52 UTC asks again/);
  assert.equal(r.src.leads, N);
  assert.equal(m.hits.n, 1);
  m = await mock();
  const r2 = await collect(ws, m, { LEADGEN_NOW: T('17T11:00:00') }); await m.close();
  assert.equal(r2.src.status, 'paused'); assert.equal(r2.src.label, 'Skipped, rate limit until 2026-12-17 20:52 UTC'); assert.match(r2.out, /::warning::Mock API: Skipped, rate limit until 2026-12-17 20:52 UTC\. Not asked this scan/);
  assert.equal(m.hits.n, 0, 'no calls against a closed limit');
  m = await mock();
  const r3 = await collect(ws, m, { LEADGEN_NOW: T('17T23:00:00') }); await m.close();
  assert.equal(r3.src.status, 'ok');
  assert.equal(health(ws).sources.mockapi.retryAt, null);
});

test('outage: retries, falls back, exit 0; four in a row: exit 4', async () => {
  const ws = workspace(); let m = await mock();
  await collect(ws, m); await m.close();
  const codes = [];
  for (let i = 0; i < 4; i++) { m = await mock(() => ({ status: 503 })); const r = await collect(ws, m); codes.push(r.code); assert.equal(r.src.leads, N); await m.close(); }
  assert.deepEqual(codes, [0, 0, 0, 4]);
});

test('empty answer never replaces a good pull', async () => {
  const ws = workspace(); let m = await mock();
  await collect(ws, m); await m.close();
  m = await mock(() => ({ status: 200, headers: { 'Content-Type': 'application/json' }, body: { records: [] } }));
  const r = await collect(ws, m); await m.close();
  assert.equal(r.src.status, 'down');
  assert.equal(r.src.leads, N);
});

test('key refused: falls back, exit 4', async () => {
  const ws = workspace(); let m = await mock();
  await collect(ws, m); await m.close();
  m = await mock(() => ({ status: 401 }));
  const r = await collect(ws, m); await m.close();
  assert.equal(r.code, 4, r.out);
  assert.equal(r.src.status, 'auth');
});

test('stale fallback (over 3 days): exit 4', async () => {
  const ws = workspace(); let m = await mock();
  await collect(ws, m); await m.close();
  m = await mock(() => ({ status: 503 }));
  const r = await collect(ws, m, { LEADGEN_NOW: T('20T12:00:00') }); await m.close();
  assert.equal(r.code, 4, r.out);
});

test('first scan hits a long limit: nothing to publish, exit 2', async () => {
  const ws = workspace(); const m = await mock(tooMany(78736));
  const r = await collect(ws, m); await m.close();
  assert.equal(r.code, 2, r.out);
});

test('--rescore keeps the scan status without calling anything', async () => {
  const ws = workspace(); const m = await mock();
  await collect(ws, m);
  const before = m.hits.n;
  const r = await run(ws, 'collect.mjs', ['--rescore']); await m.close();
  assert.equal(r.code, 0, r.out);
  assert.equal(m.hits.n, before);
  assert.equal(JSON.parse(readFileSync(join(ws, 'data/leads.json'), 'utf8')).meta.health.sources[0].status, 'ok');
});

test('a rescore keeps the time of the last scan; --reset-history clears the list of scans and nothing else', async () => {
  const ws = workspace(); let m = await mock(); await collect(ws, m); await collect(ws, m, { LEADGEN_NOW: T('16T13:00:00') }); await m.close();
  const read = () => JSON.parse(readFileSync(join(ws, 'data/leads.json'), 'utf8')), scanned = read().meta.health.at;
  const again = await run(ws, 'collect.mjs', ['--rescore'], { LEADGEN_NOW: T('16T20:00:00') }); assert.equal(again.code, 0, again.out);
  assert.equal(read().meta.health.at, scanned); assert.ok(read().meta.health.rescoredAt > scanned); assert.equal(read().meta.health.runs.length, 2);
  m = await mock(); const r = await run(ws, 'collect.mjs', ['--reset-history'], { MOCK_URL: m.url }); await m.close();
  assert.equal(r.code, 0, r.out); assert.equal(m.hits.n, 0, 'no calls'); assert.deepEqual(read().meta.health.runs, []); assert.deepEqual(health(ws).runs, []);
  assert.equal(health(ws).sources.mockapi.lastOk !== undefined, true, 'source states stay'); assert.ok(existsSync(join(ws, '.cache/last-good/mockapi.json'))); assert.equal(read().leads.length, N);
});

test('history: round trip, wrong password exit 3, only the files the job reads are packed', async () => {
  const ws = workspace(); const m = await mock();
  await collect(ws, m); await m.close();
  mkdirSync(join(ws, '.cache/samples'), { recursive: true }); mkdirSync(join(ws, '.cache/lookups'), { recursive: true });
  const stray = ['.cache/notes.txt', '.cache/check.json', '.cache/samples/permits.json', '.cache/lookups/old.txt', '.cache/api-x.json'];
  for (const f of stray) writeFileSync(join(ws, f), 'STRAY-WORKING-FILE');
  writeFileSync(join(ws, '.cache/lookups/parcels.json'), '{}');
  const p = await run(ws, 'state.mjs', ['pack'], { SITE_PASSWORD: PW }); assert.equal(p.code, 0); assert.match(p.out, /packed 4 files/);
  const enc = readFileSync(join(ws, 'state/cache.enc'));
  for (const n of NAMES) assert.ok(!enc.includes(n));
  const fresh = workspace(); cpSync(join(ws, 'state'), join(fresh, 'state'), { recursive: true });
  assert.equal((await run(fresh, 'state.mjs', ['unpack'], { SITE_PASSWORD: PW })).code, 0);
  for (const f of stray) assert.ok(!existsSync(join(fresh, f)), f);
  for (const f of ['health.json', 'first-seen.json', 'last-good/mockapi.json', 'lookups/parcels.json']) assert.ok(existsSync(join(fresh, '.cache', f)), f);
  assert.ok(!existsSync(join(fresh, '.cache/leads.raw.json')));
  assert.equal((await run(ws, 'state.mjs', ['unpack'], { SITE_PASSWORD: 'wrong' })).code, 3);
  rmSync(join(ws, '.cache/last-good'), { recursive: true });
  assert.equal((await run(ws, 'state.mjs', ['unpack'], { SITE_PASSWORD: PW })).code, 0);
  assert.ok(existsSync(join(ws, '.cache/last-good/mockapi.json')));
});

test('publish check: good build passes; thin, mismatched or wrong-password builds fail', async () => {
  const ws = workspace(); const m = await mock();
  await collect(ws, m); await m.close();
  assert.equal((await run(ws, 'build.mjs', [], { SITE_PASSWORD: PW })).code, 0);
  assert.equal((await run(ws, 'verify-page.mjs', ['--min', '10'], { SITE_PASSWORD: PW })).code, 0);
  assert.equal((await run(ws, 'verify-page.mjs', ['--min', '1000'], { SITE_PASSWORD: PW })).code, 1);
  assert.equal((await run(ws, 'verify-page.mjs', ['--min', '10'], { SITE_PASSWORD: 'wrong' })).code, 1);
  const d = JSON.parse(readFileSync(join(ws, 'data/leads.json'), 'utf8')); d.leads.pop();
  writeFileSync(join(ws, 'data/leads.json'), JSON.stringify(d));
  assert.equal((await run(ws, 'verify-page.mjs', ['--min', '10'], { SITE_PASSWORD: PW })).code, 1);
  assert.notEqual((await run(ws, 'build.mjs')).code, 0, 'no password, no build');
});

// Nothing on the page may need a person (or an AI) to keep it true: every count, date and
// claim comes from the data at build time. Fails when a fixed year, price or claim creeps in.
test('page code has no fixed years, prices or claims', () => {
  for (const f of ['web/view.js', 'web/config.js']) {
    const code = readFileSync(join(ROOT, f), 'utf8').split('\n').filter((l) => !/^\s*\/\//.test(l)).join('\n').replace(/'\$\d( ?\$\d)*'/g, ''); // '$1' in a replace() is no price
    assert.ok(!/\b20[1-9]\d\b/.test(code), `${f} has a fixed year`);
    assert.ok(!/\$\s?\d/.test(code), `${f} has a fixed price`);
    assert.ok(!/\b(mostly|planned|will come|coming soon)\b/i.test(code), `${f} has a claim that will go stale`);
  }
  // Source descriptions and the service list reach the page too. (Money in rules.mjs and model.mjs is
  // the limit a rule tests for, which cannot go stale.)
  for (const f of ['scripts/collect.mjs', 'scripts/source-info.mjs', 'sources/services.json']) {
    const code = readFileSync(join(ROOT, f), 'utf8').split('\n').filter((l) => !/^\s*\/\//.test(l)).join('\n');
    assert.ok(!/\$\s?\d(?!\+?\))/.test(code.replace(/\$[12]\b/g, '')), f + ' quotes a price'); assert.ok(!/[\u2013\u2014]/.test(code), f + ' has a long dash'); assert.ok(!/licen[c]e|the site says/i.test(code), f + ' wording');
  }
});

test('amounts keep their zeros, and the scan date is the client\'s day, not UTC', async () => {
  const src = readFileSync(join(ROOT, 'web/core.js'), 'utf8');
  const body = /kmoney: \(n\) => (.*),\r?\n/.exec(src)[1];
  const kmoney = new Function('n', 'sym', 'whole', `return ${body}`);
  for (const [n, want] of [[1e6, '$1M'], [1.05e6, '$1.05M'], [1e7, '$10M'], [3.1e7, '$31M'], [1.2e8, '$120M'], [1.27e7, '$12.7M'], [1.536e8, '$153.6M'], [999999, '$1M'], [999499, '$999K']]) assert.equal(kmoney(n, '$', { format: String }), want);
  const collect = readFileSync(join(ROOT, 'scripts/collect.mjs'), 'utf8');
  assert.match(collect, /'--as-of', new Date\(\)\.toLocaleDateString\('en-CA', \{ timeZone: TIMEZONE \}\)/);
  assert.ok(!/--as-of/.test(existsSync(join(ROOT, '.github/workflows/refresh.yml')) ? readFileSync(join(ROOT, '.github/workflows/refresh.yml'), 'utf8') : ''), 'the job must not pass a UTC date');
});

test('leak-check finds a lead name in a file git would publish, and skips ignored and allowed files, built titles and parts of words', (t) => {
  const ws = mkdtempSync(join(tmpdir(), 'leadgen-leak-')); t.after(() => rmSync(ws, { recursive: true, force: true }));
  cpSync(join(ROOT, 'scripts'), join(ws, 'scripts'), { recursive: true });
  cpSync(join(ROOT, 'web'), join(ws, 'data'), { recursive: true });
  writeFileSync(join(ws, 'data/leads.json'), JSON.stringify({ meta: {}, leads: [{ kind: 'bid', title: 'The Quillon Hardware Group, LLC', contacts: [{ name: 'Office Manager' }, { name: 'Perrin Oakstead' }] }, { kind: 'project', title: 'New office building', f: { tenant: 'Brambleton Atelier' }, contacts: [{ org: 'Marrowby Works LLC' }] }] }));
  writeFileSync(join(ws, '.gitignore'), 'data/\n.env\nNOTES.md\n'); writeFileSync(join(ws, '.env'), 'EXAMPLE_KEY=abcdef123456\n');
  writeFileSync(join(ws, 'NOTES.md'), 'Quillon Hardware Group is an A'); writeFileSync(join(ws, 'README.md'), 'The office manager gets the letter.\nA New office building scores well.\nThe Brambleton Ateliers and Marrowby Workshop are invented.\n');
  const run = (...a) => new Promise((r) => { let out = ''; const p = spawn(process.execPath, ['scripts/leak-check.mjs', ...a], { cwd: ws }); p.stdout.on('data', (d) => { out += d; }); p.stderr.on('data', (d) => { out += d; }); p.on('close', (code) => r({ code, out })); });
  return (async () => {
    await new Promise((r) => spawn('git', ['init', '-q'], { cwd: ws }).on('close', r));
    assert.equal((await run()).code, 0, 'ignored files do not count');
    writeFileSync(join(ws, 'README.md'), 'Quillon Hardware Group is our best lead.\nAsk for Perrin Oakstead.\nabcdef123456\n');
    writeFileSync(join(ws, 'web.md'), 'Brambleton Atelier\nfor Marrowby Works.\n'); const tn = await run(); assert.match(tn.out, /web\.md:1 /); assert.match(tn.out, /web\.md:2 /); rmSync(join(ws, 'web.md'));
    const bad = await run(); assert.equal(bad.code, 1); assert.match(bad.out, /README\.md:1/); assert.match(bad.out, /README\.md:2/); assert.match(bad.out, /README\.md:3 {2}a value from \.env/);
    assert.ok(!bad.out.includes('abcdef123456'), 'never prints the secret');
    const allowed = await run('--allow', 'README.md'); assert.equal(allowed.code, 1, 'an allowed file may name an employer, never hold a key'); assert.ok(!/README\.md:1/.test(allowed.out));
  })();
});
