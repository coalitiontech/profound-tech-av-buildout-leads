// Build data/leads.json: what was filed, permitted, occupied or put out to bid in the seven
// states, as of today where the client is, scored and matched to the client's services.
//
//   node scripts/collect.mjs                  read every source, then score
//   node scripts/collect.mjs --rescore        classify, filter and score the last pull again, no calls
//   node scripts/collect.mjs --only dc-cofo   one or more sources, into .cache/check.json: a check, not a scan
//   node scripts/collect.mjs --as-of <date>   another scan date
//   node scripts/collect.mjs --reset-history  forget the list of past scans (before the first publish), no calls
//
//   read/*.mjs        how each source is read          names.mjs      who may be named
//   source-info.mjs   what the page says about them    classify.mjs   kind of space, work, size
//   model.mjs         KEEP, merging, titles            rules.mjs      points, grades, services
//
// Trouble with one source never stops the others. Each gets a status every scan; one that is
// over a long rate limit is skipped until it clears, and one that is down, limited or refused
// shows its last good pull (.cache/last-good/). Status goes to meta.health (the Sources tab) and
// .cache/health.json. Exit codes: 0 fine or handled, 4 published but a person should look,
// 2 nothing to publish. Logs print counts and statuses only.
import { mkdir, appendFile, readFile } from 'node:fs/promises';
import { fileURLToPath } from 'node:url';
import { arg, readJSON, saveJSON, addDays, NOW, dur, trouble } from './lib.mjs';
import { SOURCES, CHECKED } from './source-info.mjs';
import { tally, useHolds } from './read/kit.mjs';
import { classify } from './classify.mjs';
import { KEEP, DROP_TEXT, combine, shape } from './model.mjs';
import { RULES, GRADES, GRADE_ACTION, GROUP_WHY, score, products } from './rules.mjs';

process.chdir(fileURLToPath(new URL('../', import.meta.url))); // so the script runs from any folder
const TIMEZONE = 'America/New_York';
const CLIENT = {
  name: 'Profound Technologies', title: 'AV Project Desk',
  subtitle: 'Offices, schools, public buildings and high-end homes being planned, built or newly occupied in PA, NY, NJ, DE, MD, VA and DC, for Profound Technologies and Chester Springs AV',
  site: 'https://profound-tech.com/', schedule: 'Scans run twice a day, in the morning and in the evening, Eastern time.',
  region: 'NY', currency: 'USD', locale: 'en-US', timezone: TIMEZONE,
};
const RAW = '.cache/leads.raw.json', RESCORE = process.argv.includes('--rescore'), ONLY = (arg('--only', '') || '').split(',').filter(Boolean);
const raw = RESCORE ? JSON.parse(await readFile(RAW, 'utf8')) : null;
const AS_OF = raw ? raw.asOf : arg('--as-of', new Date().toLocaleDateString('en-CA', { timeZone: TIMEZONE }));
const USED = SOURCES.filter((s) => (raw ? raw.report.some((r) => r.key === s.key) : !ONLY.length || ONLY.includes(s.key)));
const between = (a, b) => Math.round((Date.parse(b) - Date.parse(a)) / 864e5), fromOf = (s) => (s.days ? addDays(AS_OF, -s.days) : '');
const at = (t) => (t ? new Date(t).toISOString() : null), utc = (t) => at(t).slice(0, 16).replace('T', ' ') + ' UTC';

// ------------------------------------------------------------ one source's records -> leads
// classify, then KEEP. Counts every reason; a record is never left out without one.
function sift(list, s) {
  const dropped = {}, kept = [];
  for (const l of list) {
    classify(l); seal(l);
    l.age = l.date ? between(l.date, AS_OF) : null;
    const why = KEEP(l, { asOf: AS_OF, from: fromOf(s) });
    if (why) dropped[why] = (dropped[why] || 0) + 1; else kept.push(l);
  }
  return { kept, dropped };
}
// The description is kept for --rescore, except on a home, where it can name the family.
function seal(l) {
  if (!l._) return;
  if (l.f.space === 'home') { l._.text = ''; l._.sealed = true; delete l.f.scope; l.contacts = l.contacts.filter((c) => !/^owner/.test(c.roleKey)); delete l.f.owner; }
}
const bare = ({ _, age, ...l }) => l;

// ------------------------------------------------------------ 1. read every source
const H = await readJSON('.cache/health.json', {}); H.sources ||= {}; H.runs ||= []; H.holds ||= {}; useHolds(H.holds);
// Past scans are listed on the Sources tab; trial runs before the first publish should not be.
// Source states, holds and last good pulls stay.
if (process.argv.includes('--reset-history')) {
  H.runs = []; await saveJSON('.cache/health.json', H);
  const page = await readJSON('data/leads.json', null); if (page && page.meta && page.meta.health) { page.meta.health.runs = []; await saveJSON('data/leads.json', page); }
  console.log('scan history cleared'); process.exit(0);
}
const pulled = {}, shared = {}, mapped = {}; let report = [];
if (raw) { report = raw.report.filter((r) => USED.some((s) => s.key === r.key)); Object.assign(mapped, raw.leads); }
else for (const s of USED) {
  const prev = (H.sources[s.key] ||= { failStreak: 0 }), st = { notes: [], lookups: {} }, w = { AS_OF, FROM: fromOf(s) || AS_OF, days: s.days, status: st, shared, pulled }, t0 = tally();
  let fresh = null, err = null;
  if (prev.retryAt > NOW()) err = trouble('paused', `${s.name} is at its rate limit`, { retryAt: prev.retryAt });
  else try {
    const rows = await s.read.fetch(w); st.fetched = rows.length;
    // One odd record is counted and passed over; when most are odd, the publisher changed the file.
    fresh = rows.map((r) => { try { return s.read.map(r, w); } catch { st.odd = (st.odd || 0) + 1; return null; } }).filter(Boolean).map((l) => ({ ...l, id: l.key.replace(/[^\w]+/g, '-') }));
    // An outage must never replace a good pull with an empty one.
    if (!rows.length && !s.mayBeEmpty) throw trouble('down', `${s.name} answered with no records at all`);
    if (st.odd) st.notes.push(`${st.odd} ${st.odd === 1 ? 'record' : 'records'} could not be read.`);
    if (rows.length && (st.odd > rows.length / 2 || !fresh.some((l) => l.date))) throw trouble('down', `${s.name} answered in a form this reader does not know`);
  } catch (e) { fresh = null; err = e.kind ? e : trouble('down', `${s.name} could not be read`); if (!e.kind) console.log(`${s.key}: ${(e.stack || '').split('\n').slice(1, 4).join(' ').trim()}`); } // where, never what: a message can quote a record

  // Keep first, so lookups such as contractor phones are only made for real leads.
  let dataFrom = at(NOW());
  if (fresh) {
    mapped[s.key] = fresh.map((l) => structuredClone(l)); pulled[s.key] = fresh;
    const { kept } = sift(fresh, s);
    if (s.read.enrich) try { await s.read.enrich(w, kept); } catch (e) { st.partial = true; st.notes.push('One lookup failed.'); if (!e.kind) console.log(`${s.key}: ${(e.stack || '').split('\n')[1]}`); }
    // What was found for a kept lead goes to its twin in the raw pull, and homes lose their text.
    // (A kept home has been through seal(), so its contacts no longer hold the owner.)
    const done = new Map(kept.map((l) => [l.id + l.f.permit, l]));
    mapped[s.key] = mapped[s.key].map((l) => { const k = done.get(l.id + l.f.permit); if (k) l.contacts = k.contacts; const c = classify(structuredClone(l)); return c.f.space === 'home' ? (seal(c), c) : l; });
    await saveJSON(`.cache/last-good/${s.key}.json`, { at: dataFrom, leads: kept.map(bare) });
  } else {
    const good = await readJSON(`.cache/last-good/${s.key}.json`, null); dataFrom = good && good.at;
    mapped[s.key] = pulled[s.key] = good ? good.leads : [];
  }

  const spent = tally(), stale = fresh ? '' : dataFrom ? ` Showing the records read on ${utc(dataFrom)}.` : ' There is no earlier pull to show.', waited = spent.waited - t0.waited, back = err && err.retryAt ? utc(err.retryAt) : '';
  // The publisher answers, but nothing new has come for longer than is usual for this source.
  const newest = fresh && s.late ? fresh.map((l) => l.date).filter((d) => d && d <= AS_OF).sort().pop() : '', quiet = newest && between(newest, AS_OF) > s.late;
  const [status, label, detail] = !err ? (st.partial ? ['partial', 'Connected, some lookups deferred', st.notes.join(' ')] : quiet ? ['delayed', 'Connected, may be delayed', [`The newest record is ${between(newest, AS_OF)} days old.`, ...st.notes].join(' ')] : ['ok', 'Connected', [waited ? `Waited ${dur(waited)} for the publisher.` : '', ...st.notes].filter(Boolean).join(' ')])
    : err.kind === 'paused' ? ['paused', `Skipped, rate limit until ${back}`, `Not asked this scan: the publisher's rate limit runs until ${back}. The first scan after that asks again.${stale}`]
      : err.kind === 'cap' ? ['capped', `Rate limit hit, retries after ${back}`, `The publisher asked for a wait of ${dur(err.wait * 1000)}, so this scan stopped asking. The first scan after ${back} asks again.${stale}`]
        : err.kind === 'auth' ? ['auth', err.keyless ? 'Access refused' : 'Key refused', `${err.message}. ${err.keyless ? 'The site may have changed who can read it.' : 'Renew the key, then replace it in .env and in the repository secrets.'}${stale}`]
          : ['down', 'Not responding', `${err.message}. The next scan tries again.${stale}`];
  prev.lastAttempt = at(NOW()); prev.retryAt = (err && err.retryAt) || null;
  if (!err) { prev.lastOk = prev.lastAttempt; prev.failStreak = 0; } else if (status !== 'paused') prev.failStreak++;
  prev.partialStreak = status === 'partial' ? (prev.partialStreak || 0) + 1 : 0;
  const old = !fresh && (!dataFrom || NOW() - Date.parse(dataFrom) > 3 * 864e5);
  report.push({ key: s.key, name: s.name, core: !!s.core, status, label, detail, calls: spent.calls - t0.calls, waited: Math.round(waited / 1000), lastOk: prev.lastOk || null, lastAttempt: prev.lastAttempt, retryAt: at(prev.retryAt), dataFrom, failStreak: prev.failStreak, attention: status === 'auth' || prev.failStreak >= 4 || prev.partialStreak >= 4 || old, fetched: st.fetched || 0, unreadable: (fresh && st.odd) || 0, lookups: st.lookups, leads: 0 });
  console.log(`${s.key}: ${status}${detail ? ` (${detail})` : ''}, ${st.fetched || 0} records, ${mapped[s.key].length} read`);
}
// The scan time, once: the raw file, the list of scans and the page all carry the same value.
const SCANNED = raw ? raw.at || (H.runs[0] || {}).at || null : at(NOW());
if (!raw && !ONLY.length) { await mkdir('.cache', { recursive: true }); await saveJSON(RAW, { asOf: AS_OF, at: SCANNED, report, leads: mapped }); }

// ------------------------------------------------------------ 2. keep, merge, describe, score
const byKey = Object.fromEntries(report.map((r) => [r.key, r])), totals = {}; let kept = [];
for (const s of USED) {
  const list = (mapped[s.key] || []).map((l) => structuredClone(l)), out = sift(list, s), odd = byKey[s.key].unreadable; if (odd) out.dropped.unreadable = odd; byKey[s.key].dropped = out.dropped;
  for (const [k, n] of Object.entries(out.dropped)) totals[k] = (totals[k] || 0) + n;
  kept.push(...out.kept.map((l) => ({ ...l, source: s.key })));
}
const { leads, moved } = combine(kept), joined = Object.values(moved).reduce((a, n) => a + n, 0); if (joined) totals.merged = joined;
const services = JSON.parse(await readFile('sources/services.json', 'utf8')), count = (k) => leads.filter((l) => l.source === k).length;
for (const r of report) { r.leads = count(r.key); r.merged = moved[r.key] || 0; }
for (const l of leads) {
  shape(l); l.age = between(l.date, AS_OF); if (l.f.due) l.f.dueIn = between(AS_OF, l.f.due);
  score(l); l.products = products(l, services);
}
leads.sort((a, b) => b.score - a.score || b.date.localeCompare(a.date) || a.id.localeCompare(b.id));

// When each lead was first on the list. On the very first scan everything is new, so nothing is
// marked: the page's "new" filter starts to mean something with the second scan.
const SEEN = '.cache/first-seen.json', seen = await readJSON(SEEN, {}), first = !Object.keys(seen).length;
for (const l of leads) { const e = (seen[l.id] ||= { d: first ? '' : AS_OF }); if (e.d) l.f.firstSeen = e.d; e.t = AS_OF; }
for (const [k, e] of Object.entries(seen)) if (between(e.t, AS_OF) > 180) delete seen[k];

const finish = ({ _, key, ...l }) => ({ ...l, f: Object.fromEntries(Object.entries(l.f).filter(([, v]) => v !== undefined && v !== null && v !== '')) });
const days = USED.map((s) => s.days).filter(Boolean), errors = Object.fromEntries(report.filter((r) => !['ok', 'partial', 'delayed'].includes(r.status)).map((r) => [r.key, r.label]));
if (!RESCORE) H.runs = [{ at: SCANNED, s: Object.fromEntries(report.map((r) => [r.key, r.status])), leads: leads.length }, ...H.runs].slice(0, 14);
await saveJSON(ONLY.length ? '.cache/check.json' : 'data/leads.json', {
  meta: { ...CLIENT, asOf: AS_OF, from: addDays(AS_OF, -Math.max(...days, 30)), days: 30, windows: { min: Math.min(...days), max: Math.max(...days) }, built: at(NOW()),
    // A rescore reads nothing, so the scan time stays the time of the last real scan.
    health: { at: SCANNED, ...(raw ? { rescoredAt: at(NOW()) } : {}), schedule: CLIENT.schedule, sources: report, runs: H.runs },
    dropped: Object.entries(totals).map(([why, n]) => ({ why, n, text: DROP_TEXT[why] })) },
  leads: leads.map(finish),
  sources: USED.map(({ read, needs, mayBeEmpty, late, ...s }) => ({ ...s, count: count(s.key), error: errors[s.key] })),
  checked: CHECKED,
  rules: RULES.map(([id, group, label, pts]) => ({ id, group, label, pts, n: leads.filter((l) => l.why.some((x) => x.id === id)).length })),
  groups: GROUP_WHY,
  grades: GRADES.map(([g, min]) => ({ g, min, action: GRADE_ACTION[g] })),
});
if (!RESCORE && !ONLY.length) { await saveJSON(SEEN, seen); await saveJSON('.cache/health.json', H); }

const g = (x) => { const n = leads.filter((l) => l.grade === x).length; return `${x} ${n} (${Math.round((100 * n) / (leads.length || 1))}%)`; };
console.log(`left out: ${JSON.stringify(totals)}`);
console.log(`leads: ${leads.length}  ${GRADES.map(([x]) => g(x)).join('  ')}  ${JSON.stringify(Object.fromEntries(USED.map((s) => [s.key, count(s.key)])))}`);

// ------------------------------------------------------------ 3. tell the job how it went
// The status table on the run page is public when the repository is: counts and statuses only.
if (process.env.GITHUB_STEP_SUMMARY) await appendFile(process.env.GITHUB_STEP_SUMMARY, `### Source status\n\n| Source | Status | Leads | Calls | Detail |\n|---|---|---|---|---|\n${report.map((r) => `| ${r.name} | ${r.label} | ${r.leads} | ${r.calls} | ${r.detail.replace(/\|/g, '/')} |`).join('\n')}\n\n${leads.length} leads on the page.\n`);
const core = report.filter((r) => r.core), look = report.filter((r) => r.attention);
if ((core.length ? core : report).every((r) => !r.leads)) { console.log('::error::No leads from the main sources and no earlier pull to show: nothing to publish.'); process.exitCode = 2; }
else { for (const r of report) if (r.attention || !['ok'].includes(r.status)) console.log(`::${r.attention ? 'error' : 'warning'}::${r.name}: ${r.label}. ${r.detail}`); if (look.length) process.exitCode = 4; }
