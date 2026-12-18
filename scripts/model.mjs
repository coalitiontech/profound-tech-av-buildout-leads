// Which records are leads (KEEP), which of them are the same lead (combine), and how a lead is
// described on the page (shape). Points and services are in rules.mjs.
import { squash } from './lib.mjs';
import { orgKey, isCompetitor, isPublic, ownerKind } from './names.mjs';
import { upper } from './classify.mjs';
import { bidType } from './bids.mjs';
import { contact, ROLES } from './read/kit.mjs';

// ============================================================ KEEP
// Reason -> the sentence on the Sources tab.
export const DROP_TEXT = {
  test: "Test entries left in a publisher's own data.",
  'bad-date': 'Dates missing or in the future.',
  old: 'Dated before the period the source is read for.',
  'outside-area': 'Outside PA, NY, NJ, DE, MD, VA and DC.',
  withdrawn: 'Withdrawn, cancelled or denied records.',
  revision: 'Revisions, extensions and renewals of a permit already counted.',
  temporary: 'Temporary structures and events: trailers, tents, stages, seasonal and pop-up certificates.',
  competitor: 'The business named is an AV or low-voltage firm, or the client itself.',
  'private-only': 'No business is named: only a private person, or a home or an apartment building with no firm on the record.',
  'no-occupant': "Occupancy certificates that name a building's owner and no business moving in.",
  'home-small': 'Houses and single apartments under $750,000.',
  apartments: 'Apartment building work that shows no shared rooms: unit renovations, lobbies, and new buildings under 50 units.',
  small: 'Under the cost or size floor for the source.',
  exterior: 'Roof, facade, window, waterproofing, sidewalk, site and structural work. No room is being built.',
  systems: 'Mechanical, plumbing, electrical service, sprinkler, fire alarm, elevator, boiler, generator, solar and antenna work with no interior fit-out.',
  lighting: 'Light fixtures, lighting controls, ceiling tiles or doors replaced on their own.',
  common: 'Restrooms, corridors, stairs, lobbies, turnstiles and accessibility upgrades on their own.',
  food: 'Restaurants, bars, cafes and commercial kitchens, including those on the ground floor of office towers.',
  retail: 'Shops, showrooms, salons, spas, gyms and fitness studios.',
  clinic: 'Medical, dental and veterinary suites under $1 million. Hospital-scale work stays.',
  'other-use': 'Day care, care homes, car dealerships, warehouses, depots, plants, parking and utility buildings.',
  'no-space-evidence': 'Nothing on the record shows an office, school, public, worship or assembly space.',
  finished: 'Work signed off as complete, or a small job more than 60 days old.',
  closed: 'Bids past their due date.',
  'not-av': 'Bids for something other than AV or a building, or that mention video or a conference room only in passing.',
  unreadable: 'Records in a form the reader does not know.',
  merged: 'Records that belong to a lead already listed: a filing and its permit, several permits on one site, a bid posted twice.',
};
const DESIGN_BUILD = /^(architect|engineer|gc|contractor)$/, SHED = /\b(PRE ?-?ENGINEERED|(METAL|POLE) BUILDING)\b/; // a metal building of no stated use is a warehouse or a barn
// A building bid whose title names only the parts everybody walks through.
const COMMON_BID = /\b(REST ?ROOMS?|TOILETS?|BATH ?ROOMS?|(MAIN |FRONT )?ENTRANCES?|ENTRY|LOBB(Y|IES)|VESTIBULES?|STAIRS?|RAMPS?|ADA|ACCESSIBILITY|CORRIDORS?)\b/;
const AREA = new Set(['PA', 'NY', 'NJ', 'DE', 'MD', 'VA', 'DC']);
// A use code that rules a record out, by the name read/ gives it -> reason.
const CODE_NO = { food: 'food', retail: 'retail', clinic: 'clinic', other: 'other-use', apartments: 'apartments', none: 'no-space-evidence' };

// null to keep, else the first reason that fits, so the counts are stable. g holds what
// classify() saw in the text; a lead from the last good pull has none and only its dates are
// tested again.
export function KEEP(l, { asOf, from }) {
  const f = l.f, x = l._ || {}, g = x.sig, bid = l.kind === 'bid', job = l.kind === 'project', room = g && g.room;
  if (g && g.test) return 'test';
  if (!l.date || l.date > asOf) return 'bad-date';
  if (from && l.date < from && !bid) return 'old';
  if (!AREA.has(l.region)) return 'outside-area';
  if (/withdrawn|cancel|denied|revoked|\bvoid/i.test(f.status || '')) return 'withdrawn';
  if (x.extension || x.update || (g && g.revision)) return 'revision';
  if (x.certTemp || (g && g.temporary && !g.strong)) return 'temporary';
  if (isCompetitor(f.tenant || '') || isCompetitor(f.owner || '') || /PROFOUND TECHNOLOG|CHESTER SPRINGS AV/.test(upper(x.text))) return 'competitor';
  if (l.kind === 'occupancy' && !f.tenant) return f.owner ? 'no-occupant' : 'private-only';
  if (f.space === 'home') { if (!(f.valuation >= 750000)) return 'home-small'; }
  else if (l.kind === 'residential' && g && !x.aptOk) return 'apartments';
  if (x.homeWork) return 'home-small';
  if (l.kind === 'residential' && !l.contacts.some((c) => c.org && (f.space !== 'home' || DESIGN_BUILD.test(c.roleKey)))) return 'private-only';
  if (x.smallSqft || (x.njCode && (f.valuation || 0) < (/^(B|I-2|R-1)$/.test(x.njCode) ? 500000 : 150000))) return 'small';

  if (g && job) { // a room being built wins over the other words in a description
    if (x.outsideOnly || x.groundwork) return 'exterior';
    if (x.systemsOnly) return 'systems';
    if (f.work !== 'new' && !g.adds) {
      if (g.exterior) return 'exterior';
      if (g.systems) return 'systems';
      if (g.swap || (g.lighting && !g.strong && !room)) return 'lighting';
      if (g.common) return 'common';
    }
  }
  if (g && !bid && l.kind !== 'residential') {
    if (CODE_NO[x.codeNo] && !(x.codeNo === 'none' && g.words)) return CODE_NO[x.codeNo];
    if (l.kind === 'occupancy' && /\b(DEPOT|GARAGE|WAREHOUSE|STORAGE|PARKING|TERMINAL)\b/.test(upper(f.use))) return 'other-use'; // "office" by the building code, a bus depot by the zoning use
    // A use the publisher states is not undone by a word about the rest of the building: an
    // office certificate that mentions the shop downstairs, a school with a kitchen.
    const stated = !!x.use && x.use !== 'business', whole = stated && (l.kind === 'occupancy' || !['office', 'assembly'].includes(x.use));
    if (g.food && !room && !whole) return 'food';
    if (!room && !whole && (g.retail || (g.retailSoft && !g.office && !stated && !(x.upper && !g.shop)))) return 'retail';
    if (((g.clinic && !(whole && x.use !== 'health')) || x.clinic) && !['large', 'major'].includes(f.sizeBand)) return 'clinic';
    if (g.utility || (g.care && !(whole && l.kind === 'occupancy')) || (g.other && !room && !(stated && x.use !== 'office'))) return 'other-use';
    // A new building with no stated use stays when it is big enough to hold rooms that matter, and
    // so does a landlord's change of use at $5 million and up. Neither earns a Fit point.
    if (f.space === 'unstated' && !f.av && !(f.work === 'new' && (f.sqft >= 10000 || f.valuation >= 5e6) && !SHED.test(upper(x.text))) && !(f.work === 'conversion' && f.valuation >= 5e6)) return 'no-space-evidence';
  }
  if (x.done || (!bid && l.age > 60 && f.work !== 'new' && ['small', 'mid', 'unknown'].includes(f.sizeBand))) return 'finished';
  if (bid) {
    if (x.award || x.inactive || (f.due && f.due < asOf)) return 'closed';
    if (l._) { l.type = bidType(x.title, x.text); if (!l.type) return 'not-av'; if (l.type !== 'Public bid for AV' && COMMON_BID.test(upper(x.title))) return 'common'; }
  }
  return null;
}

// ============================================================ the same lead twice
export const DEDUPE_KEY = (l) => l.key;
const SHORT = { STREET: 'ST', AVENUE: 'AVE', ROAD: 'RD', BOULEVARD: 'BLVD', DRIVE: 'DR', PLACE: 'PL', COURT: 'CT', LANE: 'LN', PARKWAY: 'PKWY', HIGHWAY: 'HWY', CIRCLE: 'CIR', TERRACE: 'TER', SQUARE: 'SQ', NORTHWEST: 'NW', NORTHEAST: 'NE', SOUTHWEST: 'SW', SOUTHEAST: 'SE', NORTH: 'N', SOUTH: 'S', EAST: 'E', WEST: 'W', FIRST: '1ST', SECOND: '2ND', THIRD: '3RD', FOURTH: '4TH', FIFTH: '5TH', SIXTH: '6TH', SEVENTH: '7TH', EIGHTH: '8TH', NINTH: '9TH', TENTH: '10TH' };
// One spelling per street address; '' when there is no house number to go by.
export const siteKey = (l) => (/^\d/.test(l.address) ? `${upper(l.address).replace(/[^A-Z0-9 -]/g, ' ').trim().split(/ +/).map((w) => (SHORT[w] || w).replace(/^(\d+)(?:ST|ND|RD|TH)$/, '$1')).join(' ')}|${l.region === 'NY' ? upper(l.city).trim() : l.region}` : '');
const floorNo = (s) => (/(\d+)(?:ST|ND|RD|TH) FLOOR|FLOORS? (\d+)/.exec(upper(s)) || []).slice(1).find(Boolean) || '', suiteNo = (s) => (/(?:SUITE|UNIT) ([\w-]+)/.exec(upper(s)) || [])[1] || '';
// Suite 801 and the 8th floor agree; a blank unit agrees with nothing.
// The floors a unit names ("Floors 2 and 7 to 9", "8th floor"), or the floor of a suite number (801: 8).
const floorsOf = (s, suite) => { const u = upper(s), out = new Set(); for (const [, a, b] of u.replace(/^FLOORS? /, '').matchAll(/(\d+)(?:ST|ND|RD|TH)?(?: TO (\d+))?/g)) if (/FLOOR/.test(u)) for (let n = +a; n <= Math.min(+(b || a), +a + 60); n++) out.add(n); if (!out.size && /^\d{3,4}/.test(suite)) out.add(+suite.replace(/\D.*$/, '').slice(0, -2)); return out; };
export function sameUnit(a, b) {
  const sa = suiteNo(a), sb = suiteNo(b); if (sa && sb) return sa === sb;
  const x = floorsOf(a, sa), y = floorsOf(b, sb); return [...x].some((n) => n > 0 && y.has(n));
}
const hasUnit = (s) => !!(suiteNo(s) || floorNo(s)), otherUnit = (a, b) => hasUnit(a) && hasUnit(b) && !sameUnit(a, b);
const cost = (l) => l.f.valuation || 0, STAGE = { filed: 1, permitted: 2, occupied: 3 };
const later = (a, b) => (a.date >= b.date ? [a, b] : [b, a]), dearer = (a, b) => (cost(a) === cost(b) ? later(a, b) : cost(a) > cost(b) ? [a, b] : [b, a]);
const TYPE = { filed: 'Plans filed', permitted: 'Permit issued', occupied: 'Occupancy certificate' }, record = (l, note) => ({ source: l.source, permit: l.f.permit || '', date: l.date, type: TYPE[l.f.stage] || l.type, note });

// The winner keeps what it has and takes what it lacks. Costs and areas are never added up.
const TAKE = ['filed', 'scope', 'floors', 'units', 'stories', 'officeShare', 'bclass', 'rooms', 'use', 'valuation', 'occupants'], ownerRole = (c) => /^owner/.test(c.roleKey);
function fold(win, lose, note, count = false) {
  const f = win.f, g = lose.f;
  for (const k of TAKE) if (f[k] === undefined && g[k] !== undefined) f[k] = g[k];
  if (!f.sqft && g.sqft) { f.sqft = g.sqft; f.sqftOf = g.sqftOf; }
  if (!f.tenant && g.tenant) { f.tenant = g.tenant; f.tenantBasis = g.tenantBasis; }
  if (!f.owner && g.owner) { f.owner = g.owner; f.ownerKind = g.ownerKind; }
  if (g.gov) f.gov = true;
  for (const c of lose.contacts) {
    const mine = win.contacts.find((x) => x.roleKey === c.roleKey || (ownerRole(x) && ownerRole(c)));
    if (!mine) win.contacts.push(c); else if (!mine.org && c.org) win.contacts[win.contacts.indexOf(mine)] = c;
  }
  for (const k of lose.links) if (!win.links.some((x) => x.url === k.url)) win.links.push(k);
  const again = f.permit === g.permit && win.source === lose.source; // the same row twice
  f.also = [...(f.also || []), ...(g.also || []), ...(again ? [] : [record(lose, note)])];
  if (count && !again) f.permitCount = (f.permitCount || 1) + (g.permitCount || 1);
  for (const k of ['lat', 'lon', 'zip']) if (!win[k] && lose[k]) win[k] = lose[k];
  lose.gone = win; return win;
}
// Building code use groups a permit names ("A-3, Worship; E, School" -> A-3, E), and whether one
// permit's groups are all among the other's.
const useGroups = (l) => new Set(String(l.f.use || '').split(';').map((x) => (/^\s*([A-IMRSU](-\d(\.\d)?)?)\s*,/.exec(x) || [])[1]).filter(Boolean));
export const nested = (a, b) => { const x = useGroups(a), y = useGroups(b), [s, t] = x.size <= y.size ? [x, y] : [y, x]; return s.size > 0 && [...s].every((c) => t.has(c)); };
const ONE_SITE = new Set(['nj-permits', 'maryland-permits', 'norfolk-permits', 'pittsburgh-permits']);
const pairs = (g, fn) => { for (let i = 0; i < g.length; i++) for (let j = i + 1; j < g.length; j++) if (!g[i].gone && !g[j].gone) fn(g[i], g[j]); };

// Returns the leads that are left, and moved[source] = how many of its records joined another.
export function combine(list) {
  const left = () => list.filter((l) => !l.gone);
  const groups = (key) => { const m = new Map(); for (const l of left()) { const k = key(l); if (k) m.set(k, [...(m.get(k) || []), l]); } return [...m.values()].filter((g) => g.length > 1); };

  // 1. One record key: a filing with its permit, a lot with several permits, a bid posted again.
  for (const g of groups(DEDUPE_KEY)) pairs(g, (a, b) => {
    if (a.kind === 'bid') { const [w, o] = later(a, b); o.gone = w; }
    else if (a.source !== b.source) { const [w, o] = STAGE[a.f.stage] >= STAGE[b.f.stage] ? [a, b] : [b, a]; fold(w, o, 'plan filing for this permit'); }
    else fold(...dearer(a, b), ONE_SITE.has(a.source) ? 'another permit on this site' : 'another permit for this job', true);
  });
  // What a permit that joins another brings along: its firms, with a word on where they were named.
  const from = (l, note) => { for (const c of l.contacts) c.note = [c.note, note].filter(Boolean).join('. '); };
  // 2. New York: a demolition filing and the fit-out for the same space.
  for (const g of groups((l) => l.region === 'NY' && l.kind === 'project' && siteKey(l))) for (const d of g.filter((l) => l.f.demoOnly)) {
    const fit = g.find((l) => !l.gone && !l.f.demoOnly && ((l.f.floors && l.f.floors === d.f.floors) || (l.f.tenant && d.f.tenant && orgKey(l.f.tenant) === orgKey(d.f.tenant))));
    if (fit) { from(d, 'Named on the demolition permit for this space'); fold(fit, d, 'demolition for the same space'); }
  }
  // 2b. New York files a job per floor, and a salesperson makes one call. One address with two of
  //     the three firms the same (design, contractor, owner), or the design firm and the floor or
  //     the description; one street with all three the same; or one tenant with one design firm: one
  //     project, unless two tenants are named. What the other permit says goes into its line under
  //     the lead.
  const firm = (l, re) => orgKey((l.contacts.find((c) => re.test(c.roleKey) && c.org) || {}).org), TEAM = [/^(architect|engineer)$/, /^(gc|contractor)$/, /^owner/];
  const shared = (a, b) => TEAM.filter((re) => firm(a, re) && firm(a, re) === firm(b, re)).length, ny = (l) => l.region === 'NY' && l.kind === 'project', both = (a, b) => a.f.tenant && b.f.tenant, sameTenant = (a, b) => both(a, b) && orgKey(a.f.tenant) === orgKey(b.f.tenant);
  const floorSet = (l) => new Set([...String(l.f.floors || '').matchAll(/(\d+)(?: to (\d+))?/g)].flatMap(([, x, y]) => Array.from({ length: Math.min(200, (+y || +x) - x + 1) }, (_, i) => +x + i))), oneFloor = (a, b) => { const x = floorSet(a); return [...floorSet(b)].some((n) => n > 1 && x.has(n)); };
  const says = (l) => { const t = squash(l.f.scope).replace(/[ .,;]*\bNO CHANGES?\b.*$/i, ''); return [l.f.floors && low(l.f.floors), t.length > 150 ? `${t.slice(0, 150).replace(/\s+\S*$/, '')} ...` : t].filter(Boolean).join(': '); };
  for (const [key, one] of [[(l) => ny(l) && siteKey(l), (a, b) => shared(a, b) >= 2 || (!!firm(a, TEAM[0]) && firm(a, TEAM[0]) === firm(b, TEAM[0]) && (oneFloor(a, b) || (!!a.f.scope && a.f.scope === b.f.scope)))], [(l) => ny(l) && siteKey(l).replace(/^\S+ /, ''), (a, b) => shared(a, b) === 3], [(l) => ny(l) && l.f.tenant && orgKey(l.f.tenant), (a, b) => sameTenant(a, b) && !!firm(a, TEAM[0]) && firm(a, TEAM[0]) === firm(b, TEAM[0])]])
    for (const g of groups(key)) pairs(g, (a, b) => {
      if ((both(a, b) && !sameTenant(a, b)) || !one(a, b)) return;
      const [w, o] = a.f.demoOnly === b.f.demoOnly ? dearer(a, b) : a.f.demoOnly ? [b, a] : [a, b];
      from(o, 'Named on the other permit for this project');
      fold(w, o, `same project team. ${says(o)}`, true);
    });
  // 3. Feeds that name nobody: several permits for one use on one site are one project, unless
  //    they give different suites or tenants. So are two whose building code use groups nest: a new
  //    school permitted for E, A-3 and A-4 use, and an A-3 building beside it.
  for (const g of groups((l) => ONE_SITE.has(l.source) && siteKey(l) && `${l.source}|${siteKey(l)}`)) pairs(g, (a, b) => {
    if (a.f.space !== b.f.space && !(cost(a) > 0 && cost(a) === cost(b)) && !nested(a, b)) return; // one cost on two permits is one job
    if (otherUnit(a.f.floors, b.f.floors) || (a.f.tenant && b.f.tenant && orgKey(a.f.tenant) !== orgKey(b.f.tenant))) return;
    const [w, o] = dearer(a, b); fold(w, o, a.f.space === b.f.space ? 'another permit on this site' : `another permit on this site. ${says(o)}`, true);
  });
  // 4. Washington, DC: the permit and the certificate for one space. The later event leads; the
  //    occupant, use and size come from the certificate, the work and the owner from the permit.
  for (const g of groups((l) => l.region === 'DC' && siteKey(l))) pairs(g, (a, b) => {
    if (a.kind === b.kind) return;
    const [c, p] = a.kind === 'occupancy' ? [a, b] : [b, a], one = sameUnit(c.f.floors, p.f.floors) || (c.f.tenant && p.f.tenant && orgKey(c.f.tenant) === orgKey(p.f.tenant)); if (!one) return;
    const [w, o] = c.date >= p.date ? [c, p] : [p, c], pick = (l, keys) => Object.fromEntries(keys.filter((k) => l.f[k] !== undefined).map((k) => [k, l.f[k]]));
    const own = { ...pick(p, ['scope', 'rooms', 'fee', 'owner', 'ownerKind', 'issued']), ...pick(c, ['tenant', 'tenantBasis', 'use', 'sqft', 'sqftOf', 'occupants', 'occupied']) }, ownerCard = p.contacts.find(ownerRole);
    fold(w, o, w === c ? 'building permit for this space' : 'occupancy certificate for this space'); Object.assign(w.f, own);
    if (ownerCard) w.contacts = [...w.contacts.filter((x) => !ownerRole(x)), ownerCard];
  });
  // 5. One employer at one address, in any feed, under any spelling.
  for (const g of groups((l) => l.kind !== 'bid' && l.f.tenant && siteKey(l) && `${siteKey(l)}|${orgKey(l.f.tenant)}`)) pairs(g, (a, b) => {
    const [w, o] = STAGE[a.f.stage] === STAGE[b.f.stage] ? dearer(a, b) : STAGE[a.f.stage] > STAGE[b.f.stage] ? [a, b] : [b, a];
    fold(w, o, 'same business at this address', a.source === b.source);
  });
  // 6. The same DC address with nothing to tie the two together: each points to the other.
  for (const g of groups((l) => l.region === 'DC' && siteKey(l))) for (const a of g) a.f.also = [...(a.f.also || []), ...g.filter((b) => b.kind !== a.kind).slice(0, 5).map((b) => record(b, 'also at this address'))];
  // 7. One employer at several addresses.
  for (const g of groups((l) => l.f.tenant && orgKey(l.f.tenant))) for (const l of g) { const n = new Set(g.map(siteKey).filter((k) => k !== siteKey(l))).size; if (n) l.f.sites = n; }

  const moved = {}; for (const l of list) if (l.gone) { moved[l.source] = (moved[l.source] || 0) + 1; delete l.gone; list[list.indexOf(l)] = null; }
  return { leads: list.filter(Boolean), moved };
}

// ============================================================ how a lead reads
const SPACE = { office: 'Office', business: 'Business space', education: 'School', civic: 'Public building', assembly: 'Assembly space', worship: 'House of worship', health: 'Healthcare space', hotel: 'Hotel', lab: 'Laboratory', unstated: 'Building' };
const NEW = { office: 'New office building', business: 'New business building', education: 'New school building', civic: 'New public building', assembly: 'New assembly building', worship: 'New house of worship', health: 'New healthcare building', hotel: 'New hotel', lab: 'New laboratory building', unstated: 'New building' };
const WORK = { addition: 'addition', fitout: 'tenant fit-out', alteration: 'interior alteration', conversion: 'change of use', demo: 'demolition before a fit-out' };
const n0 = (n) => Math.round(n).toLocaleString('en-US'), low = (s) => s[0].toLowerCase() + s.slice(1), join = (...a) => a.filter(Boolean).join(', ');
const mail = (l, unit = '') => (l.address ? join(l.address, unit, l.city.replace(/ \(.*\)$/, ''), [l.region, l.zip].filter(Boolean).join(' ')) : '');
function title(l) {
  const f = l.f;
  if (l.kind === 'bid') return l.title;
  if (f.space === 'home') return f.work === 'new' ? 'New high-end home' : 'High-end home renovation';
  if (l.kind === 'residential') return f.work === 'new' ? join('New apartment building', f.units && `${n0(f.units)} units`) : 'Apartment building shared rooms';
  if (f.tenant) return f.tenant;
  if (l.kind === 'occupancy') return join(`${SPACE[f.space]} occupancy`, f.sqft && `${n0(f.sqft)} sq ft`);
  return f.work === 'new' ? NEW[f.space] : join(`${SPACE[f.space]} ${WORK[f.work]}`, f.floors && f.floors.length <= 40 && low(f.floors));
}
function segment({ kind, f }) {
  if (kind === 'bid') return 'bid';
  if (kind === 'residential') return f.space === 'home' ? 'home' : 'amenity';
  if (kind === 'occupancy') return 'office-movein';
  if (f.space === 'education') return 'education';
  if (f.space === 'civic' || f.gov) return 'civic';
  if (f.space === 'assembly' || f.space === 'worship') return 'assembly';
  if (['health', 'hotel', 'lab'].includes(f.space)) return 'specialist';
  return f.stage === 'filed' ? 'office-design' : 'office-build';
}
const NOTE = { 'permit-text': 'name taken from the permit text, check before sending', 'certificate-short': 'name as shortened on the certificate, check the full name before writing' };
export function shape(l) {
  const f = l.f;
  if (l.kind === 'project') l.type = TYPE[f.stage];
  // What kind of owner this is, by the rules of today: the last good pull may be older than them.
  const was = f.ownerKind, now = f.owner ? ownerKind(f.owner, l.address, { pub: was === 'public', inst: was === 'institution' }) : was;
  if (now !== was) {
    const k = { public: 'owner-public', holding: 'owner-holding' }[now] || (l.kind === 'occupancy' ? 'owner-certificate' : 'owner'), c = l.contacts.find((x) => /^owner/.test(x.roleKey) && x.org === f.owner);
    f.ownerKind = now; f.gov = now === 'public' || l.kind === 'bid'; if (c) { c.role = ROLES[k]; c.roleKey = k.replace(/-certificate$/, ''); }
  }
  if (f.tenant && isPublic(f.tenant)) f.gov = true;
  if (f.space === 'home') { // any owner name here can be the homeowner, an LLC included
    for (const k of ['owner', 'scope', 'tenant', 'tenantBasis']) delete f[k];
    l.contacts = l.contacts.filter((c) => /^(architect|engineer|gc|contractor)$/.test(c.roleKey));
  }
  for (const c of l.contacts) if (c.address && !/\w{2}/.test(c.address)) delete c.address; // "." on a notice
  for (const c of l.contacts) if (c.roleKey === 'owner' && !c.address) { c.address = mail(l); if (c.address) c.note ||= 'Address of the building, not of the company'; }
  l.contacts = l.contacts.filter((c) => c.roleKey !== 'tenant' && c.roleKey !== 'occupant');
  if (f.tenant && l.kind !== 'bid') l.contacts.unshift(contact(f.tenantBasis === 'permit-text' ? 'tenant' : f.tenantBasis === 'certificate-short' ? 'occupant-short' : 'occupant', { org: f.tenant, address: mail(l, /^(Suite|Unit|\d+\w\w floor|Floor \d+$)/.test(f.floors || '') ? f.floors : ''), note: NOTE[f.tenantBasis] }));
  for (const c of l.contacts) { const k = c.org && orgKey(c.org); if (k) c.orgKey = k; } // the page groups companies by it
  f.ownerKind ||= 'unknown'; f.gov = !!f.gov; f.segment = segment(l); l.title = squash(title(l));
  // Chester Springs AV ships equipment: an occupant, or a small job for somebody who can order.
  f.equipLetter = ['project', 'occupancy'].includes(l.kind) && !f.gov && f.work !== 'new' && ['office', 'business', 'education', 'worship'].includes(f.space) && (!!f.tenant || ['company', 'institution'].includes(f.ownerKind)) && (l.kind === 'occupancy' || ['small', 'mid'].includes(f.sizeBand));
  f.brands = f.equipLetter ? ['profound', 'chestersprings'] : ['profound'];
  return l;
}
