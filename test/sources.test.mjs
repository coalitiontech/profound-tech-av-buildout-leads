// Every source against a mock of its own API, at each level of trouble. All data is invented.
import { test, describe } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync, writeFileSync, existsSync, rmSync } from 'node:fs';
import { join } from 'node:path';
import { mock, workspace, scan, run, json, files, empty, NAMES, PRIVATE, ROOT, NOW } from './mock-apis.mjs';

const KEY = { SAM_API_KEY: 'test-key' };
const go = (ws, m, o = {}) => scan(ws, m, { env: KEY, ...o });
const only = (name, a, when = () => true) => (q, n, u) => (q === name && when(n, u) ? a : null);
const LONG = { status: 429, headers: { 'Retry-After': '78736' } };
const SOURCES = ['nyc-filings', 'nyc-permits', 'dc-permits', 'dc-cofo', 'nj-permits', 'maryland-permits', 'pittsburgh-permits', 'norfolk-permits', 'nyc-city-record', 'delaware-bids', 'sam-gov'];
// SAM.gov is read once a day, so its second scan is the next morning.
const NEXT = (k) => (k === 'sam-gov' ? ['2026-12-17T01:00:00Z', '2026-12-17T11:00:00Z', '2026-12-18T01:00:00Z'].map((t) => t.replace('T01', 'T06')) : ['2026-12-16T23:00:00Z', '2026-12-17T11:00:00Z', '2026-12-17T23:00:00Z']);
const DAY2 = (k) => NEXT(k)[0];
const QUIET = ['nyc-city-record', 'delaware-bids', 'sam-gov'];
const lastGood = (ws, k) => json(ws, `.cache/last-good/${k}.json`);
async function good(k) { const ws = workspace(), m = await mock(), r = await go(ws, m); await m.close(); assert.equal(r.code, 0, r.out); const n = lastGood(ws, k).leads.length; assert.ok(n > 0, `${k} has leads in the mock`); return { ws, n }; }
const kept = (r, k) => r.src(k).leads + (r.src(k).merged || 0);

describe('a healthy scan', { concurrency: 4 }, () => {
  test('every source connects, every lead has a source, a date and a grade', async () => {
    const ws = workspace(), m = await mock(), r = await go(ws, m); await m.close();
    assert.equal(r.code, 0, r.out);
    for (const k of SOURCES) { assert.equal(r.src(k).status, 'ok', `${k}: ${r.out}`); assert.ok(kept(r, k) > 0, k); }
    for (const l of r.data.leads) assert.ok(l.date && l.grade && l.title && SOURCES.includes(l.source), l.id);
    assert.equal(m.hits.unknown, undefined, 'no address the mock does not know');
  });
  test('records read equal records left out, merged and listed, source by source', async () => {
    const ws = workspace(), m = await mock(), r = await go(ws, m); await m.close();
    for (const s of r.data.meta.health.sources) assert.equal(s.fetched, Object.values(s.dropped).reduce((a, n) => a + n, 0) + s.merged + s.leads, s.key);
    for (const d of r.data.meta.dropped) assert.ok(d.text, `${d.why} has no sentence for the page`);
    assert.equal(r.data.leads.length, r.data.meta.health.sources.reduce((a, s) => a + s.leads, 0));
  });
  test('logs and the run summary carry no names, and a private person is in no file', async () => {
    const ws = workspace(), m = await mock(), summary = join(ws, 'summary.md'), r = await go(ws, m, { env: { ...KEY, GITHUB_STEP_SUMMARY: summary } }); await m.close();
    const said = r.out + readFileSync(summary, 'utf8');
    for (const n of NAMES) assert.ok(!said.toLowerCase().includes(n.toLowerCase()), n);
    assert.ok(!PRIVATE.test(said)); assert.ok(!said.includes('test-key'));
    for (const f of files(ws).filter((f) => !/[\\/]scripts[\\/]/.test(f))) assert.ok(!PRIVATE.test(readFileSync(f, 'utf8')), f);
  });
  test('requests name no person or client, and never ask for columns that name people for the record', async () => {
    const ws = workspace(), m = await mock(); await go(ws, m); await m.close();
    for (const { headers, url } of m.urls) { assert.equal(headers['user-agent'], 'public-records-collector/1.0'); assert.ok(!/profound|chester/i.test(url.href)); assert.ok(!/filing_representative|owner_s_first_name|applicant_first_name|applicant_email/.test(url.search)); }
  });
  test('without a SAM.gov key the source is left out quietly, with no call', async () => {
    const ws = workspace(), m = await mock(), r = await scan(ws, m, { env: { SAM_API_KEY: '' } }); await m.close();
    assert.equal(r.code, 0, r.out); assert.equal(r.src('sam-gov'), undefined); assert.equal(m.hosts['api.sam.gov'], undefined); assert.ok(!/::/.test(r.out), r.out);
  });
  test('the second scan of a day asks SAM.gov nothing and keeps its leads', async () => {
    const { ws, n } = await good('sam-gov'), m = await mock(), r = await go(ws, m, { now: '2026-12-16T23:00:00Z' }); await m.close();
    assert.equal(m.hosts['api.sam.gov'], undefined); assert.equal(r.src('sam-gov').status, 'ok'); assert.equal(kept(r, 'sam-gov'), n);
  });
  test('lookups already answered are not asked again', async () => {
    const { ws } = await good('nyc-filings'), m = await mock(); await go(ws, m, { now: '2026-12-16T23:00:00Z' }); await m.close();
    for (const k of ['nyc-lots', 'nyc-old-filings', 'nyc-licenses', 'nj-parcels']) assert.equal(m.hits[k], undefined, k);
  });
  test('nothing is marked new on the first scan; what appears later is', async () => {
    const ws = workspace(); let m = await mock(only('pittsburgh-permits', { body: { success: true, result: { records: [{ permit_id: 'BP-0', work_description: 'ROOF REPLACEMENT', issue_date: '2026-12-10', total_project_value: 90000, address: '1 WEXMOOR AVE, Pittsburgh, PA', parcel_num: 'x' }] } } })), r = await go(ws, m); await m.close();
    assert.ok(r.data.leads.every((l) => !l.f.firstSeen));
    m = await mock(); r = await go(ws, m, { now: '2026-12-17T12:00:00Z' }); await m.close();
    const isNew = r.data.leads.filter((l) => l.f.firstSeen); assert.deepEqual([...new Set(isNew.map((l) => l.source))], ['pittsburgh-permits']); assert.equal(isNew[0].f.firstSeen, '2026-12-17');
  });
});

// The sources run side by side: each scan has its own workspace and its own mock.
describe('every source in trouble', { concurrency: 4 }, () => {
for (const k of SOURCES) describe(`${k} in trouble`, { concurrency: 8 }, () => {
  test('a short wait is waited out', async () => {
    const ws = workspace(), m = await mock(only(k, { status: 429, headers: { 'Retry-After': '1' } }, (n) => n === 1)), r = await go(ws, m); await m.close();
    // The waits count against the three calls a scan may make to SAM.gov, so one search waits too.
    assert.equal(r.src(k).status, k === 'sam-gov' ? 'partial' : 'ok', r.out); assert.ok(r.src(k).waited >= 1); assert.ok(kept(r, k) > 0);
  });
  test('a long wait: last good pull shown, no calls until it clears, then back to normal', async () => {
    const { ws, n } = await good(k), [t1, t2, t3] = NEXT(k); let m = await mock(only(k, LONG)), r = await go(ws, m, { now: t1 }); await m.close();
    assert.equal(r.code, 0, r.out); assert.equal(r.src(k).status, 'capped'); assert.equal(kept(r, k), n); assert.equal(m.hits[k], 1); assert.ok(r.src(k).retryAt); assert.match(r.src(k).detail, /Showing the records read on/);
    m = await mock(); r = await go(ws, m, { now: t2 }); await m.close();
    assert.equal(r.src(k).status, 'paused'); assert.equal(m.hits[k], undefined, 'no calls against a closed limit'); assert.equal(kept(r, k), n);
    m = await mock(); r = await go(ws, m, { now: t3 }); await m.close();
    assert.equal(r.src(k).status, 'ok', r.out); assert.equal(json(ws, '.cache/health.json').sources[k].retryAt, null);
  });
  test('an outage and a dropped connection: retried, last good pull shown, four in a row asks for a person', async () => {
    const { ws, n } = await good(k), codes = [];
    for (const a of [{ status: 503 }, { reset: true }, { status: 500 }, { status: 503 }]) { const m = await mock(only(k, a)), r = await go(ws, m, { now: DAY2(k) }); await m.close(); codes.push(r.code); assert.equal(r.src(k).status, 'down', r.out); assert.equal(kept(r, k), n); assert.equal(m.hits[k], 3, 'three tries, then stop'); }
    assert.deepEqual(codes, [0, 0, 0, 4]);
  });
  test('refused: no retries, last good pull shown, a person is asked to look', async () => {
    const { ws, n } = await good(k), m = await mock(only(k, { status: 403 })), r = await go(ws, m, { now: DAY2(k) }); await m.close();
    assert.equal(r.code, 4, r.out); assert.deepEqual([r.src(k).status, r.src(k).label, kept(r, k)], ['auth', k === 'sam-gov' ? 'Key refused' : 'Access refused', n]); assert.equal(m.hits[k], 1);
  });
  test('an error page with status 200 is an outage, not data', async () => {
    const { ws, n } = await good(k), m = await mock(only(k, { text: '<html><body>Scheduled maintenance</body></html>' })), r = await go(ws, m, { now: DAY2(k) }); await m.close();
    assert.equal(r.src(k).status, 'down', r.out); assert.equal(kept(r, k), n); assert.equal(lastGood(ws, k).leads.length, n);
  });
  test('an answer of the wrong shape, and rows with other columns, never replace a good pull', async () => {
    const { ws, n } = await good(k), odd = [{ other: 1 }, { other: 2 }];
    const renamed = k.startsWith('dc-') ? { features: odd.map((attributes) => ({ attributes })) } : k === 'pittsburgh-permits' ? { success: true, result: { records: odd } } : k === 'sam-gov' ? { opportunitiesData: odd } : odd;
    for (const body of [{ error: { code: 400, message: 'Failed' } }, renamed]) { const m = await mock(only(k, { body })), r = await go(ws, m, { now: DAY2(k) }); await m.close(); assert.equal(r.src(k).status, 'down', r.out); assert.equal(kept(r, k), n); assert.equal(lastGood(ws, k).leads.length, n); }
  });
  test('an empty answer', async () => {
    const { ws, n } = await good(k), m = await mock(only(k, empty(k))), r = await go(ws, m, { now: DAY2(k) }); await m.close();
    if (QUIET.includes(k)) return assert.deepEqual([r.src(k).status, kept(r, k)], ['ok', 0], 'no open notice is a normal answer here');
    assert.equal(r.src(k).status, 'down', r.out); assert.equal(kept(r, k), n, 'an empty answer never replaces a good pull');
  });
  test('a first scan in trouble has nothing to fall back on and says so', async () => {
    const ws = workspace(), m = await mock(only(k, { status: 503 })), r = await go(ws, m); await m.close();
    assert.equal(r.code, 4, r.out); assert.match(r.src(k).detail, /no earlier pull/); assert.equal(r.src(k).leads, 0); assert.ok(r.data.leads.length > 5, 'the other sources still publish');
  });
});
});

// ------------------------------------------------------------ the contractor's license record
test('a condominium of business units is no home; a condominium of homes is', async () => {
  const ws = workspace(), m = await mock(), r = await go(ws, m); await m.close();
  const tower = r.lead('nyc-M90000009'); assert.ok(tower, r.out); assert.equal(tower.f.space, 'office'); assert.equal(tower.f.owner, 'Glimmerwood Media LLC');
  assert.ok(r.lead('nyc-M90000017'), r.out); assert.notEqual(r.lead('nyc-M90000017').f.space, 'home'); assert.equal(r.lead('nyc-M90000018'), undefined); assert.ok(r.drop('apartments', 'nyc-permits') >= 1);
  assert.ok(!r.data.leads.flatMap((l) => [l.address, ...l.contacts.map((c) => c.address)]).some((a) => a !== undefined && a !== '' && !/[A-Za-z0-9]/.test(a)), 'no address of punctuation only'); assert.equal(r.lead('cr-8502').contacts[0].address, undefined);
});

describe('the New York license file', { concurrency: 4 }, () => {
  const gc = (r, id) => r.lead(id).contacts.find((c) => c.roleKey === 'gc');
  test('a match gives the whole license address, the phone and the company mailbox; a mismatch gives nothing', async () => {
    const ws = workspace(), m = await mock(), r = await go(ws, m); await m.close(); assert.equal(r.code, 0, r.out);
    const hit = gc(r, 'nyc-M90000002'); assert.deepEqual([hit.org, hit.address, hit.phone, hit.email], ['Brindlewood Builders Inc', '88 Pellbrook Avenue, 2nd Fl, Brooklyn, NY 11201', '(212) 555-7342', 'info@brindlewood.example']); assert.match(hit.note, /^Address, phone and email from the City's license file$/);
    const other = gc(r, 'nyc-M90000015'); assert.deepEqual([other.address, other.phone, other.email, other.note], ['9 Larkhollow Drive', undefined, undefined, undefined]);
    assert.deepEqual(r.src('nyc-permits').lookups['nyc-licenses'], { asked: 5, found: 4, leads: 7, agreed: 6 });
    const home = r.lead('nyc-Q90000016'); assert.equal(home.f.space, 'home'); assert.match(gc(r, 'nyc-Q90000016').address, /NY 11201$/, 'the contractor on a home is reached the same way'); assert.ok(!home.contacts.some((c) => /^owner/.test(c.roleKey)));
  });
  test('free mail and a fiction number are left out; the address stays', async () => { const ws = workspace(), m = await mock(), r = await go(ws, m); await m.close(); const c = gc(r, 'nyc-M90000013'); assert.deepEqual([c.email, c.phone], [undefined, undefined]); assert.match(c.address, /NY 11201$/); assert.match(c.note, /^Address from/); });
  test('a cut name is completed from the license file, and a name that is cut there too keeps its mark', async () => {
    let ws = workspace(), m = await mock(), r = await go(ws, m); await m.close(); let c = gc(r, 'nyc-M90000012'); assert.deepEqual([c.org, c.cut, c.email], ['Brindlewood Restoration and Masonry LLC', undefined, undefined]); assert.equal(c.orgKey, 'BRINDLEWOOD RESTORATION AND MASONRY');
    ws = workspace(); m = await mock((q) => (q === 'nyc-licenses' ? { body: [{ license_number: '990012', business_name: 'BRINDLEWOOD RESTORATION A', license_status: 'ACTIVE', business_phone_number: '2125557342' }] } : null)); r = await go(ws, m); await m.close(); c = gc(r, 'nyc-M90000012'); assert.equal(c.cut, true); assert.equal(c.phone, '(212) 555-7342'); assert.equal(c.address, '9 Larkhollow Drive', 'an address with parts missing is not used');
  });
  test('a license that is not active: said so, with no way to reach the firm', async () => { const ws = workspace(), m = await mock(), r = await go(ws, m); await m.close(); const c = gc(r, 'nyc-M90000014'); assert.deepEqual([c.org, c.address, c.phone, c.email], ['Pellgrove Interiors Inc', undefined, undefined, undefined]); assert.match(c.note, /does not list this license as active/); assert.ok(!/deceased/i.test(files(ws).filter((f) => /[\\/](data|\.cache)[\\/]/.test(f)).map((f) => readFileSync(f, 'utf8')).join('')), 'the reason can be about a person and is not kept'); });
  test("the license holder's name is never asked for, and a person's name on a license is in no file", async () => {
    const ws = workspace(), m = await mock(); await go(ws, m); await m.close(); const asked = m.urls.filter((u) => u.name === 'nyc-licenses'); assert.equal(asked.length, 1); const select = asked[0].url.searchParams.get('$select'); assert.ok(!/last_name|first_name|\*/.test(select)); assert.ok(!/\b0\d/.test(asked[0].url.searchParams.get('$where')), 'numbers go without leading zeros');
    for (const f of files(ws).filter((f) => !/[\\/]scripts[\\/]/.test(f))) assert.ok(!PRIVATE.test(readFileSync(f, 'utf8')), f);
  });
});

// ------------------------------------------------------------ trouble part way through
describe('lookups and limits part way', { concurrency: 8 }, () => {
  // [lookup, the source it belongs to, the lead it serves, what is missing while it is down]
  const LOOKUPS = [
    ['nyc-lots', 'nyc-filings', 'nyc-M90000001', (l) => !l.f.bclass, /Building class lookup failed/],
    ['nyc-old-filings', 'nyc-permits', 'nyc-M90000010', (l) => !l.contacts.some((c) => ['architect', 'engineer'].includes(c.roleKey) && c.org), /no architect shown/],
    ['nyc-licenses', 'nyc-permits', 'nyc-M90000002', (l) => !l.contacts.some((c) => c.phone), /no phone or mailing address shown/],
    ['nj-parcels', 'nj-permits', 'nj-1507_10_2', (l) => !l.address, /no street address shown/]];
  for (const [name, src, id, without, note] of LOOKUPS) for (const [what, a] of [['down', { status: 503 }], ['over its limit', LONG], ['refused', { status: 403 }], ['answering with a page', { text: '<html></html>' }]]) test(`${name} ${what}: the leads publish without it, and the next good scan fills it in`, async () => {
    const ws = workspace(); let m = await mock(only(name, a)), r = await go(ws, m); await m.close();
    // A long limit closes the host, so on a first scan its other sources have nothing to show yet.
    assert.equal(r.code, a === LONG && src.startsWith('nyc') ? 4 : 0, r.out); assert.equal(r.src(src).status, 'partial'); assert.match(r.src(src).detail, note);
    const l = r.lead(id); if (l) assert.ok(without(l), id); else assert.ok(['nyc-lots', 'nj-parcels'].includes(name), `${id} is left out only when nothing shows its kind of space`);
    m = await mock(); r = await go(ws, m, { now: '2026-12-17T23:00:00Z' }); await m.close();
    assert.equal(r.src(src).status, 'ok', r.out); assert.ok(r.lead(id) && !without(r.lead(id)), `${id} is complete again`);
  });
  test('a lookup that fails uses the answer it had, however old', async () => {
    const { ws } = await good('nyc-filings'), m = await mock((q) => (q === 'nyc-lots' ? { status: 503 } : null)), file = join(ws, '.cache/lookups/nyc-lots.json'), old = JSON.parse(readFileSync(file, 'utf8'));
    for (const k of Object.keys(old)) old[k].t -= 60; writeFileSync(file, JSON.stringify(old));
    const r = await go(ws, m); await m.close(); assert.equal(r.src('nyc-filings').status, 'partial', r.out); assert.ok(r.lead('nyc-M90000001').f.bclass);
  });
  test('one long limit closes the whole host: its other sources are not asked', async () => {
    const { ws } = await good('nyc-filings'), m = await mock(only('nyc-filings', LONG)), r = await go(ws, m, { now: '2026-12-16T23:00:00Z' }); await m.close();
    assert.equal(m.hosts['data.cityofnewyork.us'], 1); for (const k of ['nyc-permits', 'nyc-city-record']) assert.ok(r.src(k).leads + r.src(k).merged > 0, k); assert.equal(r.src('dc-permits').status, 'ok');
  });
  test('a second page that fails is not passed off as the whole answer', async () => {
    const { ws, n } = await good('dc-permits'), one = { body: { exceededTransferLimit: true, features: [{ attributes: { PERMIT_ID: 'B1', ISSUE_DATE: Date.parse('2026-12-10T05:00:00Z') } }] } };
    const m = await mock((q, i) => (q === 'dc-permits' ? (i === 1 ? one : { status: 503 }) : null)), r = await go(ws, m); await m.close();
    assert.equal(r.src('dc-permits').status, 'down', r.out); assert.equal(kept(r, 'dc-permits'), n);
  });
  test('SAM.gov: searches that meet the daily limit wait, those answered are kept', async () => {
    const ws = workspace(); let m = await mock(only('sam-gov', { status: 429 }, (n) => n > 1)), r = await go(ws, m); await m.close();
    assert.equal(r.src('sam-gov').status, 'partial', r.out); assert.match(r.src('sam-gov').detail, /2 of 3 searches/); assert.ok(r.lead('sam-EX-SOL-1')); assert.ok(m.hits['sam-gov'] <= 3);
    m = await mock(); r = await go(ws, m, { now: '2026-12-16T18:00:00Z' }); await m.close(); assert.equal(m.hits['sam-gov'], undefined, 'nothing is asked while the limit holds'); assert.ok(r.lead('sam-EX-SOL-1'));
  });
  test('one record in an odd form is counted and costs only itself', async () => {
    const ws = workspace(), m = await mock((q) => (q === 'dc-permits' ? { body: { features: [{ attributes: { PERMIT_ID: 'B9', ISSUE_DATE: 'soon' } }, { attributes: { PERMIT_ID: 'B8', ISSUE_DATE: Date.parse('2026-12-10T05:00:00Z'), FULL_ADDRESS: '1 WEXMOOR ST NW, WASHINGTON, DC 20001', DESC_OF_WORK: 'TENANT FIT-OUT OF OFFICE ON 3RD FLOOR', PERMIT_SUBTYPE_NAME: 'ALTERATION AND REPAIR', OWNER_NAME: 'LARKSPUR HOLDINGS LLC', FEES_PAID: 9000 } }] } } : null)), r = await go(ws, m); await m.close();
    assert.equal(r.code, 0, r.out); assert.ok(r.lead('dcp-B8')); assert.equal(r.drop('unreadable', 'dc-permits'), 1); assert.match(r.src('dc-permits').detail, /1 record could not be read/);
  });
  test('a publisher that goes quiet shows as delayed, with its leads', async () => {
    const m = await mock(), r = await go(workspace(), m, { now: '2026-12-22T12:00:00Z' }); await m.close();
    assert.equal(r.src('nyc-permits').status, 'delayed', r.out); assert.match(r.src('nyc-permits').detail, /newest record is 12 days old/); assert.ok(kept(r, 'nyc-permits') > 0); assert.equal(r.code, 0);
  });
  test('a fallback older than three days asks for a person', async () => {
    const { ws } = await good('dc-cofo'), m = await mock(only('dc-cofo', { status: 503 })), r = await go(ws, m, { now: '2026-12-20T12:00:00Z' }); await m.close(); assert.equal(r.code, 4, r.out);
  });
  test('everything down on a first scan: nothing to publish', async () => {
    const m = await mock(() => ({ status: 503 })), r = await go(workspace(), m); await m.close(); assert.equal(r.code, 2, r.out);
  });
  test('everything down later: the whole page stays, and bids past their due date still leave', async () => {
    const { ws } = await good('delaware-bids'), m = await mock(() => ({ status: 503 })); let r = await go(ws, m, { now: '2026-12-17T12:00:00Z' }); assert.equal(r.code, 0, r.out); assert.ok(r.data.leads.length > 10);
    r = await go(ws, m, { now: '2027-01-20T12:00:00Z' }); await m.close(); assert.ok(!r.data || !r.data.leads.some((l) => l.kind === 'bid'));
  });
  test('a missing or broken history file does not stop a scan', async () => {
    const { ws } = await good('dc-cofo'); writeFileSync(join(ws, '.cache/health.json'), ''); writeFileSync(join(ws, '.cache/last-good/dc-cofo.json'), '{"at'); rmSync(join(ws, '.cache/first-seen.json'));
    const m = await mock(only('dc-cofo', { status: 503 })), r = await go(ws, m); await m.close(); assert.equal(r.code, 4, r.out); assert.equal(r.src('dc-cofo').leads, 0);
  });
  test('--rescore gives the same leads with no calls', async () => {
    const ws = workspace(), m = await mock(), r = await go(ws, m), n = m.urls.length, ids = (d) => d.leads.map((l) => `${l.id}:${l.score}`); const again = await run(ws, 'collect.mjs', ['--rescore'], KEY); await m.close();
    assert.equal(again.code, 0, again.out); assert.equal(m.urls.length, n); assert.deepEqual(ids(json(ws, 'data/leads.json')), ids(r.data)); assert.ok(existsSync(join(ws, 'data/leads.json')));
  });
  test('a source taken out of the list is gone from a rescore too', async () => {
    const ws = workspace(), m = await mock(); await go(ws, m); await m.close(); const f = join(ws, '.cache/leads.raw.json'), raw = JSON.parse(readFileSync(f, 'utf8')); raw.report.push({ ...raw.report[0], key: 'gone-source', name: 'Gone' }); writeFileSync(f, JSON.stringify(raw));
    const r = await run(ws, 'collect.mjs', ['--rescore']); assert.equal(r.code, 0, r.out); assert.ok(!json(ws, 'data/leads.json').meta.health.sources.some((s) => s.key === 'gone-source'));
  });
});

// Hosts the brief ruled out (terms, robots.txt, a refusal) or the client asked us not to call.
const NEVER = ['montgomerycountymd', 'opendataphilly', 'phila.gov', 'phl.carto.com', 'virginiabeach', 'usaspending', 'alexandriava.gov', 'arlingtonva.us', 'fairfaxcounty.gov', 'baltimorecity.gov', 'baltimorecountymd.gov', 'vivzbt0jwvlyd2i9', 'bpds', 'emma.maryland.gov', 'passport.cityofnewyork.us', 'pennbid'];
describe('hosts that must never be read', () => {
  test('no reader names them', () => {
    const code = ['kit', 'nyc', 'dc', 'states', 'bids'].map((f) => readFileSync(join(ROOT, `scripts/read/${f}.mjs`), 'utf8')).join('\n');
    for (const h of NEVER) assert.ok(!code.toLowerCase().includes(h), h);
  });
  test('a scan reaches only the hosts of the sources in use, and SAM.gov only with a key', async () => {
    const READ = ['data.cityofnewyork.us', 'maps2.dcgis.dc.gov', 'data.nj.gov', 'services2.arcgis.com', 'opendata.maryland.gov', 'data.wprdc.org', 'data.norfolk.gov', 'data.delaware.gov'];
    for (const [env, sam] of [[{ SAM_API_KEY: '' }, false], [KEY, true]]) {
      const ws = workspace(), m = await mock(), r = await scan(ws, m, { env }); await m.close(); assert.equal(r.code, 0, r.out);
      const hosts = Object.keys(m.hosts); for (const h of hosts) { assert.ok(READ.includes(h) || (sam && h === 'api.sam.gov'), h); assert.ok(!NEVER.some((n) => h.includes(n)), h); }
      assert.equal(hosts.includes('api.sam.gov'), sam);
    }
  });
});
