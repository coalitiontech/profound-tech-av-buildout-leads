// config.js: labels, filters, columns, record facts, why-now lines and letters for the
// Profound Technologies and Chester Springs AV lead desk. The fields read here are the ones
// in LEAD-MODEL.md section 4; every claim in a letter has a line in the brand notes (claims P1 to P24, C1 to C14)
// (the P and C numbers in the comments). Running text uses lc(), never toLowerCase().
window.LEAD_CONFIG = function (data, fmt) {
  const { esc, money, kmoney, n0, date, short, list, lc } = fmt;
  const M = data.meta || {};
  const CLIENT = M.name || 'Profound Technologies';
  const STORE = 'Chester Springs AV';

  // ------------------------------------------------------------ labels
  const SRC = Object.fromEntries((data.sources || []).map((s) => [s.key, s]));
  const srcShort = (k) => (SRC[k] && (SRC[k].short || SRC[k].name)) || k;
  const STATE = { PA: 'Pennsylvania', NY: 'New York', NJ: 'New Jersey', DE: 'Delaware', MD: 'Maryland', VA: 'Virginia', DC: 'Washington, DC' };
  const STAGE = { filed: 'Plans filed', permitted: 'Permit issued', occupied: 'Occupancy certificate issued', 'bid-open': 'Bid open' };
  const STAGE_SHORT = { filed: 'Plans filed', permitted: 'Permit', occupied: 'Certificate', 'bid-open': 'Bid' };
  const SPACE = { office: 'Office', business: 'Business use, kind not stated', education: 'School or college', civic: 'Government or civic building', assembly: 'Auditorium, library, museum or hall', worship: 'House of worship', health: 'Hospital or clinic', hotel: 'Hotel or event space', lab: 'Laboratory', amenity: 'Apartment building', home: 'Private home', unstated: 'Use not stated' };
  const BASIS = { use: 'Use stated on the record', class: "Use from the building's class", words: 'Use taken from the description', owner: 'Use judged from who owns the building', none: 'Use not stated' };
  const SIZE = { major: 'Major', large: 'Large', mid: 'Mid', small: 'Small', unknown: 'Size not stated' };
  const SIZE_BASIS = { cost: 'by declared cost', area: 'by floor area', fee: 'by permit fee', units: 'by unit count', amount: 'by award amount' };
  const WORK = { new: 'New building', addition: 'Addition', fitout: 'Tenant fit-out', alteration: 'Interior alteration', conversion: 'Change of use', demo: 'Demolition before a fit-out' };
  const AREA = { work: 'Floor area of the work', occupied: 'Floor area occupied', building: 'Floor area of the whole building' };
  const TENANT_NOTE = { certificate: 'trading name on the certificate', 'certificate-short': 'name as shortened on the certificate, check the full name before writing', 'permit-text': 'name taken from the permit text, check before sending' };
  // First letter of the New York City lot class (PLUTO). Printed beside the code so the code is readable.
  const NYC_CLASS = { A: 'one-family home', B: 'two-family home', C: 'walk-up apartments', D: 'elevator apartments', E: 'warehouse', F: 'factory', G: 'garage', H: 'hotel', I: 'hospital or health', J: 'theater', K: 'store building', L: 'loft', M: 'religious building', N: 'institutional housing', O: 'office building', P: 'assembly building', Q: 'recreation', R: 'condominium', S: 'homes over stores', U: 'utility', V: 'vacant land', W: 'educational building', Y: 'government building', Z: 'other' };

  // Space kinds in running text: the work, and the place it happens in.
  const SAY = {
    office: ['office work', 'an office building'], business: ['interior work for a business', 'a commercial building'], education: ['school or college work', 'a school or college building'],
    civic: ['work on a public building', 'a public building'], assembly: ['work on an assembly space', 'an assembly building'], worship: ['work on a house of worship', 'a house of worship'],
    health: ['hospital or clinic work', 'a hospital or clinic'], hotel: ['hotel or event space work', 'a hotel or event space'], lab: ['laboratory work', 'a laboratory'],
    amenity: ['apartment building work', 'an apartment building'], home: ['home renovation work', 'a home'], unstated: ['building work', 'a building'],
  };
  function workPhrase(l) {
    const [work, place] = SAY[l.f.space] || SAY.unstated;
    if (l.f.work === 'new') return `work on a new ${place.replace(/^an? /, '')}`;
    if (l.f.work === 'addition') return `work on an addition to ${place}`;
    return work;
  }
  // A floor or suite goes into a sentence only when it reads as one: "floors 3 to 6", "the 8th
  // floor", "Suite 300". Longer lists ("cellar, roof, floors 1 to 12") stay in the facts.
  const unit = (l) => {
    const t = String(l.f.floors || '').trim();
    if (['home', 'amenity'].includes(l.f.space) || l.kind === 'residential' || ['new', 'addition'].includes(l.f.work)) return '';
    if (/^(suite|unit) [\w-]+$/i.test(t)) return t[0].toUpperCase() + t.slice(1);
    return /^floors? \d+(( to |, | and )\d+)*$|^(\d+(st|nd|rd|th)|ground|basement|cellar|mezzanine)( floor| level)?$/i.test(t) ? lc(t) : '';
  };
  const floorPhrase = (l) => { const t = unit(l); return !t ? '' : /^(Suite|Unit)/.test(t) ? ` in ${t}` : /^floor/.test(t) ? ` on ${t}` : /^(basement|cellar)/.test(t) ? ` in the ${t}` : ` on the ${t}`; };
  const sizePhrase = (l) => (l.f.valuation ? money(l.f.valuation) : l.f.sqft && l.f.sqftOf !== 'building' ? `${n0(l.f.sqft)} sq ft` : '');
  const many = (n, one, more) => `${n0(n)} ${n === 1 ? one : more || one + 's'}`;
  const ago = (n) => (n === 0 ? 'today' : `${many(n, 'day')} ago`);
  const dueIn = (n) => (n == null ? '' : n === 0 ? 'due today' : `due in ${many(n, 'day')}`);
  const FRESH_DAYS = 3;
  const gap = (a, b) => Math.round((Date.parse(b) - Date.parse(a)) / 864e5);
  const longDate = (d) => (d ? new Date(d + 'T12:00:00Z').toLocaleDateString(M.locale || 'en-US', { timeZone: 'UTC', month: 'long', day: 'numeric' }) : '');
  let cfgDir = () => 'asc'; // set by view.js once the list exists
  const town = (l) => (l.region === 'DC' ? 'Washington, DC' : l.city || STATE[l.region] || '');
  const place = (l) => [l.address, l.address && !/floor|suite|ste\b|unit/i.test(l.address) ? unit(l) : '', town(l)].filter(Boolean).join(', ');

  // ------------------------------------------------------------ who is on the record
  // Two faults a published name can have. Bare: the whole name is a legal form, a room or building
  // word, or a letter or two, so it names nobody. Cut: the publisher's field ran out before the name did
  // (25 characters for a contractor, 35 for the rest; some cut names end in an asterisk).
  const BARE = /^(the )?(inc|llc|llp|lp|pc|pllc|corp|corporation|co|company|ltd|group|owner|tenant|landlord|occupant|applicant|church|school|office|offices|building|lobby|suite|floor|room|conference room|amenity|gym|lounge|unit|space|store|common element|same|self|various|none|unknown)\.?$/i;
  const isBare = (n) => !n || BARE.test(n) || n.replace(/[^A-Za-z0-9]/g, '').length < 3;
  const WHOLE = /(^|[\s.,])(inc|llc|llp|lllp|lp|pc|pllc|dpc|corp|co|ltd|company|partnership|group|trust|associates|architects?|architecture|engineers?|engineering|builders?|contracting|contractors?|construction|services?|management|interiors|partners|developers?|properties|realty|rentals|academy|garden|school|university|hospital|foundation|ny|usa)\.?$/i;
  const isCut = (c) => /\*\s*$/.test(c.published || '') || ((c.org || '').length === (['gc', 'contractor'].includes(c.roleKey) ? 25 : 35) && !WHOLE.test(c.org.replace(/\.(?=\w)/g, '')));
  const CUT_NOTE = 'The record cuts this name short. Check the full name before you write.';
  const isShort = (l, c) => c.roleKey === 'occupant' && l.f.tenantBasis === 'certificate-short';
  const ORDER = {
    home: ['architect', 'engineer', 'gc', 'contractor'],
    public: ['gc', 'contractor', 'architect', 'engineer'],
    apartments: ['owner', 'architect', 'engineer', 'gc', 'contractor'],
    occupied: ['occupant', 'owner'],
    filed: ['architect', 'engineer', 'tenant', 'owner', 'gc', 'contractor'],
    permitted: ['gc', 'contractor', 'tenant', 'occupant', 'owner', 'architect', 'engineer'],
  };
  const orderKey = (l) => (l.f.gov ? 'public' : l.f.space === 'home' || l.type === 'High-end home' ? 'home' : l.kind === 'residential' ? 'apartments' : l.kind === 'occupancy' || l.f.stage === 'occupied' ? 'occupied' : l.f.stage === 'filed' ? 'filed' : 'permitted');
  // Shown and usable, never picked for you: the reason is printed beside the name.
  const CAUTION = {
    'owner-holding': 'A letter reaches the building office at best.',
    occupant: 'The certificate shortens this name. Find the full name before you write.',
    facility: 'Named on the tax record, not on the permit.',
    bare: 'This is all the record gives as a name. Find the full one before you write.',
    'on-file': 'The record does not say what part this business has in the job.',
  };
  const cautionOf = (l, c) => (c.bare ? CAUTION.bare : c.roleKey === 'occupant' && !isShort(l, c) ? '' : CAUTION[c.roleKey] || '');
  const BUYERS = ['tenant', 'occupant', 'owner']; // who may get the Chester Springs AV equipment letter: someone who could place an order
  function recipients(l, brand) {
    if (l.kind === 'bid') return { main: [], caution: [] };
    // A facility is a building's name, often only "Recreation Center", so it is shown and never written to.
    const named = l.contacts.filter((c) => c.org && c.roleKey !== 'facility');
    let main = ORDER[orderKey(l)].flatMap((k) => named.filter((c) => c.roleKey === k && !isShort(l, c) && !c.bare));
    let caution = l.f.gov || orderKey(l) === 'home' ? [] : named.filter((c) => !main.includes(c) && cautionOf(l, c));
    if (brand === 'store') { main = main.filter((c) => BUYERS.includes(c.roleKey)); caution = caution.filter((c) => c.roleKey === 'occupant'); }
    return { main, caution };
  }
  const first = (l) => (l.kind === 'bid' ? l.contacts.find((c) => c.org || c.name) : recipients(l).main[0]) || null;

  const whoNamed = (l) => {
    const has = (...k) => l.contacts.some((c) => c.org && !c.bare && k.includes(c.roleKey));
    const out = [];
    if (has('tenant', 'occupant')) out.push('Tenant or occupant');
    if (has('owner')) out.push('Owner or manager');
    if (has('gc', 'contractor')) out.push('Contractor');
    if (has('architect', 'engineer')) out.push('Design firm');
    if (has('buyer', 'agency', 'owner-public')) out.push('Public owner or buyer');
    if (has('facility', 'on-file')) out.push('Facility');
    if (!out.length) out.push(has('owner-holding') ? 'Property entity only' : 'Nobody');
    if (l.contacts.some((c) => c.phone || c.email)) out.push('Phone or email on the record');
    return out;
  };

  // A published address as envelope lines. Without a street and a ZIP there is no mailing label.
  // Addresses the sender looked up, kept in this browser by company name, for the companies whose
  // record gives no full address. New York contractors usually have one from the City's license file.
  const ADDR = 'leaddesk-addresses-' + (M.name || '');
  let typed = {}; try { typed = JSON.parse(localStorage.getItem(ADDR) || '{}'); } catch (e) { /* storage blocked */ }
  const setAddress = (org, p) => { typed[org] = p; try { localStorage.setItem(ADDR, JSON.stringify(typed)); } catch (e) { /* storage blocked */ } };
  function mailParts(c) {
    if (c && c.org && typed[c.org] && !/, [A-Z]{2} \d{5}/.test(c.address || '')) return typed[c.org];
    const t = String((c && c.address) || '').trim();
    const m = t.match(/^(.+?),\s*([^,]+),\s*([A-Z]{2}),?\s+(\d{5})(?:-\d{4})?$/) || t.match(/^(.+?),\s*([^,]+?)\s+([A-Z]{2})\s+(\d{5})(?:-\d{4})?$/);
    return m ? { street: m[1], city: m[3] === 'NY' && /^NYC?$/.test(m[2].trim()) ? 'New York' : m[2], region: m[3], zip: m[4] } : t ? { street: t, city: '', region: '', zip: '' } : null;
  }
  const mailable = (c) => { const p = mailParts(c); return !!(c && c.org && p && p.street && p.city && p.region && p.zip); };

  // A contact's role in two or three words, cut from the role the record gives, for the narrow columns.
  const shortRole = (c) => String(c.role || '').replace(/ (?:named (?:on|in|for)|of record|on the (?:certificate|permit|record))\b[^,]*/i, '') || c.role || '';

  // ------------------------------------------------------------ companies, grouped across leads
  // The rule is orgKey in scripts/names.mjs (LEAD-MODEL.md 8.6): case, punctuation, legal forms and
  // "the" do not count, and nothing looser is joined. A key the collector puts on the contact wins.
  const orgKey = (n) => String(n || '').toUpperCase().replace(/\b([A-Z])\.(?=[A-Z]\b)/g, '$1').replace(/[.]/g, '').replace(/&/g, ' AND ').replace(/[^A-Z0-9 ]/g, ' ').replace(/\b(THE|INC|INCORPORATED|LLC|LLP|LLLP|LP|PC|PLLC|DPC|CORP|CORPORATION|LTD|LIMITED|COMPANY|CO)\b/g, ' ').replace(/\s+/g, ' ').trim();
  const PART = { gc: 'contractor', contractor: 'contractor', owner: 'owner', architect: 'design', engineer: 'design', tenant: 'tenant', occupant: 'tenant' };
  const PARTS = { contractor: 'Contractor', owner: 'Owner or manager', design: 'Architect or engineer', tenant: 'Tenant or occupant' };
  const tally = (list) => [...list.reduce((m, v) => m.set(v, (m.get(v) || 0) + 1), new Map())].sort((a, b) => b[1] - a[1] || String(b[0]).length - String(a[0]).length);
  function companies(leads) {
    const by = new Map();
    for (const l of leads) for (const c of l.contacts) {
      if (!c.org || c.bare || !PART[c.roleKey]) continue;
      const key = c.orgKey || orgKey(c.org) || c.org.toUpperCase();
      const e = by.get(key) || by.set(key, { key, spellings: [], parts: new Set(), roles: [], phones: new Set(), emails: new Set(), on: new Map(), cut: false }).get(key);
      e.spellings.push(c.org); e.parts.add(PART[c.roleKey]); e.roles.push(shortRole(c)); if (c.phone) e.phones.add(c.phone); if (c.email) e.emails.add(c.email); e.cut = e.cut || isCut(c);
      const at = e.on.get(l.id) || e.on.set(l.id, { l, roles: [] }).get(l.id); if (!at.roles.includes(shortRole(c))) at.roles.push(shortRole(c));
    }
    return [...by.values()].map((e) => {
      const on = [...e.on.values()].sort((a, b) => b.l.date.localeCompare(a.l.date) || b.l.score - a.l.score), ls = on.map((x) => x.l);
      const c = { key: e.key, name: tally(e.spellings)[0][0], parts: [...e.parts], roles: tally(e.roles).map((x) => x[0]), phones: [...e.phones], emails: [...e.emails], cut: e.cut, on, n: ls.length,
        best: ls.reduce((a, l) => (l.score > a.score ? l : a)).grade, states: [...new Set(ls.map((l) => l.region))], date: ls[0].date, age: ls[0].age,
        places: tally(ls.map((l) => (l.region === 'DC' ? town(l) : [l.city, l.region].filter(Boolean).join(', ')))) };
      c.hay = [c.name, ...new Set(e.spellings), ...c.roles, ...c.phones, ...c.emails, ...c.places.map((p) => p[0]), ...c.states.map((r) => STATE[r]), ...ls.map((l) => `${l.address} ${l.f.permit || ''}`)].join(' ').toUpperCase();
      return c;
    });
  }
  // Named on a lead and not on the Companies tab, counted by reason on every build.
  function notCompanies(leads) {
    const seen = {}, add = (k, n) => (seen[k] = seen[k] || new Set()).add(orgKey(n) || n);
    for (const l of leads) for (const c of l.contacts) if (c.org && (c.bare || !PART[c.roleKey])) add(c.bare ? 'bare' : c.roleKey === 'owner-holding' ? 'holding' : ['owner-public', 'buyer', 'agency'].includes(c.roleKey) ? 'public' : 'other', c.org);
    return [['holding', 'entity named for one property', 'entities named for one property'], ['public', 'public owner or agency', 'public owners and agencies'], ['bare', 'name too short to tell who it is', 'names too short to tell who they are'], ['other', 'facility or business whose part is not stated', 'facilities or businesses whose part is not stated']].filter(([k]) => seen[k]).map(([k, one, more]) => many(seen[k].size, one, more));
  }
  const withState = (l) => { const p = l.address ? place(l) : `${l.title}, ${town(l)}`; return l.region && l.region !== 'DC' && !p.endsWith(' ' + l.region) ? `${p}, ${l.region}` : p; };
  const companyCsv = {
    head: ['Company', 'Role on the records', 'Phone', 'Email', 'Leads', 'Best grade', 'Places', 'Latest record date', 'Days since latest record', 'Latest lead', 'All leads, newest first', 'Check before writing'],
    row: (c) => [c.name, c.roles.join('; '), c.phones.join('; '), c.emails.join('; '), c.n, c.best, c.places.map((p) => p[0]).join('; '), c.date, c.age, withState(c.on[0].l), c.on.map(({ l }) => `${l.date} ${withState(l)} (grade ${l.grade})`).join('; '), c.cut ? CUT_NOTE : ''],
  };

  // ------------------------------------------------------------ why now
  const AV_WORDS = /audio[\s-]?visual|a\/v\b|\bav (?:system|equipment|upgrade|integration)s?|video[\s-]?(?:tele)?conferenc\w+|\bvtc\b|sound system|projectors?|projection|video wall|digital signage|interactive (?:display|panel)s?|smart ?boards?|council chamber|courtroom technology|classroom technology|presentation system|broadcast system|assistive listening/i;
  // What f.av lists, as words in a sentence: "a sound system, AV equipment and stage lighting".
  const avWork = (f) => (f.av && f.av.length && !f.demoOnly ? ` The work includes ${list(f.av.map((x) => { const w = /\bAV\b/.test(x) ? x : lc(x); return /(?:system|studio|room|screen|wall|projector|display|board)$/i.test(w) ? `${/^[aeiou]/i.test(w) ? 'an' : 'a'} ${w}` : w; }))}.` : '');
  function whyNow(l) {
    const f = l.f, out = [];
    const size = sizePhrase(l), what = size ? `${size} of ${workPhrase(l)}` : `${workPhrase(l)}, size not stated,`;
    const forWhat = `for ${what}${floorPhrase(l)}`.replace(/,$/, '');
    if (l.kind === 'bid') {
      const due = f.dueIn == null ? '' : `, ${dueIn(f.dueIn)}`;
      if (l.type === 'Public bid for AV') { const m = `${l.title} ${f.scope || ''}`.match(AV_WORDS); out.push(`Open bid${due}. The notice names ${m ? lc(m[0]).replace(/^av\b/, 'AV') : 'AV work'}.`); }
      else out.push(`Open bid for a building project${due}. AV would be one part of the contract; the firm that wins is the one to follow.`);
    } else if (l.type === 'Apartment building') {
      out.push(`${STAGE[f.stage] || 'Recorded'} ${ago(l.age)} for ${f.units ? many(f.units, 'unit') : 'an apartment building'}. ${f.rooms && f.rooms.length ? `The record names ${list(f.rooms.map((x) => (/s$/.test(x) ? lc(x) : `${/^[aeiou]/i.test(x) ? 'an' : 'a'} ${lc(x)}`)))}.` : 'The record names no shared rooms yet.'}`);
    } else if (f.space === 'home') {
      out.push(`${STAGE[f.stage] || 'Recorded'} ${ago(l.age)} for a ${f.valuation ? money(f.valuation) + ' ' : ''}${f.work === 'new' ? 'new home' : 'renovation'}. Lighting, shades and audio are chosen with the design team.`);
    } else if (l.kind === 'occupancy' || f.stage === 'occupied') {
      out.push(`${f.tenant || 'The occupant'} received an occupancy certificate ${ago(l.age)}${f.sqft ? ` for ${n0(f.sqft)} sq ft` : ''}${f.space && f.space !== 'unstated' ? ` of ${{ office: 'office space', business: 'business space', education: 'school or training space', assembly: 'assembly space', health: 'medical space', hotel: 'hotel space', worship: 'worship space', civic: 'public space', lab: 'laboratory space' }[f.space] || 'space'}` : ''}. The build is finished or nearly so, and rooms are often fitted out in the first weeks after the move.`);
    } else if (f.stage === 'filed') out.push(`Plans were filed ${ago(l.age)} ${forWhat}.${avWork(f)} No permit is issued yet, so AV can still go into the drawings.`);
    else out.push(`Permit issued ${ago(l.age)} ${forWhat}.${avWork(f)} Cabling and backing have to be agreed with the contractor before the ceilings close.`);

    const more = [];
    if (f.demoOnly) more.push('Only the demolition is filed so far; the fit-out filing usually follows.');
    if (f.prebuilt && !f.tenant) more.push('Landlord pre-build: no tenant is named yet.');
    if (f.spaceBasis === 'none' && l.kind !== 'residential') more.push('The record does not state the use. Check it before calling.');
    if (f.posted && l.region === 'NJ' && gap(l.date, f.posted) > 0) more.push(`The state published this permit ${many(gap(l.date, f.posted), 'day')} after it was issued.`);
    if (f.gov && l.kind !== 'bid') more.push('Public owner: buying runs through the contractor or a formal bid.');
    if (f.sizeBasis === 'fee') more.push('Size is judged from the permit fee, which is rough.');
    if (f.sites) more.push(`${n0(f.sites)} other ${f.sites === 1 ? 'site' : 'sites'} for this company ${f.sites === 1 ? 'is' : 'are'} on the list.`);
    return { main: out.join(' '), more };
  }

  // ------------------------------------------------------------ the record
  const BAND = { major: 4, large: 3, mid: 2, small: 1, unknown: 0 };
  // What the size column prints. A permit fee is never printed as if it were the job's value.
  function sizeCell(l) {
    const f = l.f;
    if (f.valuation) return [kmoney(f.valuation), 'declared cost'];
    if (f.sqft) return [`${n0(f.sqft)}`, f.sqftOf === 'building' ? 'sq ft, building' : 'sq ft'];
    if (f.units) return [n0(f.units), f.units === 1 ? 'unit' : 'units'];
    if (f.sizeBasis === 'fee') return [SIZE[f.sizeBand], 'judged by fee'];
    return ['', 'Not stated'];
  }
  // Public bodies the record names by their initials only, written out for letters and the Companies tab.
  const SPELLED = { NYCSCA: 'New York City School Construction Authority' };
  const tidy = (s) => { const t = String(s || '').trim(); return t && t === t.toUpperCase() && /[A-Z]{4}/.test(t) ? t.split(/(\s+|;|,)/).map((w) => (/\d/.test(w) || /^(AV|IT|DC|NY|NJ|PA|MD|VA|NW|NE|SW|SE|US|USA|NYC|NYU|DOB|FDNY|GC|HVAC|ADA|MEP|LED|TV|MRI|CT|AHU|RTU|VAV|UPS|RFP|TCO|LL|II|III|IV)$/.test(w) ? w : w.toLowerCase())).join('').replace(/(^|[;.]\s+|\s-\s)([a-z])/g, (m) => m.toUpperCase()) : t; };
  function bclass(l) { const b = l.f.bclass; if (!b) return ''; if (l.region === 'DC') return ['Zoning', esc(b)]; if (l.region === 'NJ') return ['Tax record class', esc(b)]; const t = NYC_CLASS[String(b)[0]]; return ['Building class', `${esc(b)}${t ? ` <span class="muted">${t}</span>` : ''}`]; }
  const sub = (a, b) => (a ? `${a}${b ? ` <span class="muted">${b}</span>` : ''}` : '');
  function facts(l) {
    const f = l.f, home = f.space === 'home', bc = bclass(l);
    const also = (f.also || []).map((a) => `${esc(a.type || srcShort(a.source))}${a.permit ? ` ${esc(a.permit)}` : ''}${a.date ? `, ${date(a.date)}` : ''}${a.note ? ` <span class="muted">${esc(a.note)}</span>` : ''}`).join('<br>');
    return [
      ['The work', [
        ['Space', sub(esc(SPACE[f.space] || ''), f.spaceBasis && f.spaceBasis !== 'none' ? lc(BASIS[f.spaceBasis]) : '')],
        ['Kind of work', esc(WORK[f.work] || '')],
        ['Rooms named', f.rooms && f.rooms.length ? esc(list(f.rooms)) : ''],
        ['Floor or suite', esc(f.floors || '')],
        ['Use, as published', esc(tidy(f.use))],
        bc || ['', ''],
        ['Office share', f.officeShare ? `${Math.round(f.officeShare * 100)}% <span class="muted">of the building's floor area</span>` : ''],
        ['Description', home ? '' : esc(tidy(f.scope))],
        ['Notice type', esc(f.noticeType || '')],
        ['Buying agency', esc(f.agency || '')],
      ]],
      ['Size', [
        ['Declared cost', f.valuation ? `${money(f.valuation)} <span class="muted">as stated on the filing</span>` : ''],
        [AREA[f.sqftOf] || 'Floor area', f.sqft ? `${n0(f.sqft)} sq ft` : ''],
        ['Permit fee paid', f.fee ? `${money(f.fee)} <span class="muted">a city fee, not the cost of the job</span>` : ''],
        ['Units', f.units ? n0(f.units) : ''],
        ['Stories', f.stories ? n0(f.stories) : ''],
        ['Occupant load', f.occupants ? `${n0(f.occupants)} people` : ''],
        ['Size band', sub(SIZE[f.sizeBand] || '', SIZE_BASIS[f.sizeBasis] || '')],
      ]],
      ['Dates', [
        ['Plans filed', date(f.filed)],
        ['Permit issued', date(f.issued)],
        ['Certificate issued', date(f.occupied)],
        [l.kind === 'bid' ? 'Posted' : '', l.kind === 'bid' ? date(l.date) : ''],
        ['Bid due', f.due ? sub(date(f.due), f.dueIn != null ? dueIn(f.dueIn).replace('due ', '') : '') : ''],
        ['Published', date(f.posted)],
        ['First seen here', date(f.firstSeen)],
      ]],
      ['The record', [
        [l.kind === 'bid' ? 'Bid number' : f.stage === 'occupied' ? 'Certificate number' : 'Permit number', f.permit ? `<span class="copyable">${esc(f.permit)}</span>` : ''],
        ['Job number', f.job ? `<span class="copyable">${esc(f.job)}</span>` : ''],
        ['Status, as published', esc(tidy(f.status))],
        ['Permits on this site', f.permitCount > 1 ? n0(f.permitCount) : ''],
        ['Also on record', also],
        ['Source', `${esc((SRC[l.source] || {}).name || l.source)} <span class="muted">${esc((SRC[l.source] || {}).publisher || '')}</span>`],
      ]],
    ].map(([t, rows]) => [t, rows.filter((r) => r[0] && r[1])]).filter(([, rows]) => rows.length);
  }

  // ------------------------------------------------------------ letters
  // Where the site says it works (P20). Maryland gets no state claim, and homes get none.
  const market = (l) => (['NY', 'DC', 'PA'].includes(l.region) ? ` ${STATE[l.region]} is one of our primary markets.` : ['DE', 'NJ', 'VA'].includes(l.region) ? ` We have dedicated support staff in ${STATE[l.region]}.` : '');
  const CALL = 'a free, 10-minute consultation with one of our in-house AV specialists'; // P12
  const EXPERIENCE = 'We have more than two decades of AV experience.'; // P2
  const permitNo = (l) => (l.f.permit ? ` (${l.f.stage === 'occupied' ? 'certificate' : l.f.stage === 'filed' ? 'filing' : 'permit'} ${l.f.permit})` : '');
  const org = (c) => (c.org && !c.bare ? c.org : '[Company name]');
  const FIRM = { architect: 'the architect of record', engineer: 'the engineer of record', gc: 'the general contractor', contractor: 'the contractor' };
  const CIVIC_WORK = 'Our government work includes implementing and refreshing AV for the Pentagon, the US Supreme Court, the Office of Inspectors General, intelligence agencies and civilian government organizations. We have also worked alongside prime government contractors.'; // P8, P9

  function opening(l, c) {
    const f = l.f, d = longDate(l.date), at = `${l.address ? 'at' : 'in'} ${place(l)}`, w = workPhrase(l);
    const design = ['architect', 'engineer', 'gc', 'contractor'].includes(c.roleKey), you = /\b(Authority|Department|Agency|Office|Commission)\b/.test(c.org || '') ? 'your office' : 'your firm';
    if (f.space === 'home') return `${f.stage === 'filed' ? `Plans were filed on ${d}` : `A permit was issued on ${d}`} for the home ${at}, and the record lists ${you} as ${FIRM[c.roleKey] || 'part of the team'}.`;
    if (l.type === 'Apartment building') return `${f.stage === 'filed' ? `Plans were filed on ${d}` : `A permit was issued on ${d}`} for ${f.units ? `the ${n0(f.units)}-unit building` : 'the apartment building'} ${at}${design ? `, and the record lists ${you} as ${FIRM[c.roleKey]}` : ''}.`;
    if (l.kind === 'occupancy' || f.stage === 'occupied') return c.roleKey !== 'occupant' ? `An occupancy certificate was issued on ${d} for space ${at}.` : `${l.region === 'DC' ? 'The District' : 'The city'} issued your occupancy certificate for ${place(l)} on ${d}.`;
    if (design) return f.stage === 'filed' ? `Plans were filed on ${d} for ${w} ${at}, and the record lists ${you} as ${FIRM[c.roleKey]}.` : `A building permit was issued on ${d} for ${w} ${at}, and the record lists ${you} as ${FIRM[c.roleKey]}.`;
    return f.stage === 'filed' ? `Plans were filed on ${d} for ${w} ${at}.` : `A building permit was issued on ${d} for ${w} ${at}.`;
  }

  function profoundBody(l, c) {
    const f = l.f, k = c.roleKey, open = opening(l, c), theirs = k === 'tenant' || k === 'occupant';
    const ask = (why) => `Could we set up ${CALL}${why ? ' ' + why : ''}? Reply to this letter or call the number below.`;
    if (f.space === 'home') return [ // P17, P2
      `${open} If the owners want audio, lighting control or shades, those choices are easier to make while the design team is still working.`,
      `${CLIENT} designs and installs home theaters, multi-room audio, smart home integration, and lighting and shade control. We support construction and design teams on new homes and retrofits, with a custom or a turnkey system.`,
      EXPERIENCE, ask('about this home')];
    if (l.type === 'Apartment building') return [ // P16, P18, P2
      `${open} If the building will have a lounge, a co-working room or a meeting room for residents, the AV for it is easiest to plan at this point.`,
      `${CLIENT} designs, installs and supports AV for meeting rooms, multipurpose rooms and other shared spaces. Our design team coordinates with architects, interior designers and IT, and can work on a design-only basis.`,
      EXPERIENCE + market(l), ask('about the shared rooms')];
    if (f.gov) return [ // P8, P9, P16 or P15
      `${open} If the job has meeting, training or hearing rooms in it, we would like to help with the AV.`,
      ['architect', 'engineer'].includes(k) ? `${CLIENT} designs, installs and supports AV. Our design team coordinates with architects, interior designers and IT, produces AV schematics, single-line drawings and technical narratives, and can work on a design-only basis.` : `${CLIENT} designs, installs and supports AV for public buildings, and we can price the AV portion from the drawings.`,
      CIVIC_WORK, ask('about the AV scope')];
    if (['architect', 'engineer'].includes(k)) return [ // P16, P2, P20
      `${open} ${f.stage === 'filed' ? 'No permit is out yet, so there is still time to put AV on the drawings.' : 'If the AV is still open, we can help you close it out.'}`,
      `${CLIENT} designs, installs and supports AV, and our design team coordinates with architects, interior designers and IT. We produce AV schematics, single-line drawings and technical narratives for conference rooms, training rooms, auditoriums and multipurpose rooms. If you only need the design, we can work on a design-only basis.`,
      EXPERIENCE + market(l), ask('about this project')];
    if (['gc', 'contractor'].includes(k)) return [ // P15, P18, P7, P20
      `${open} ${f.demoOnly ? 'If the fit-out that follows includes' : 'If the job includes'} ${['education', 'assembly', 'worship'].includes(f.space) ? 'an auditorium, training rooms or multipurpose rooms' : 'conference, training or presentation rooms'}, we would like to be your AV trade partner on it.`,
      `${CLIENT} designs, installs and supports AV for commercial spaces. Cabling and backing have to be settled before the ceilings close, so an early look at the drawings helps both of us.`,
      `We are AVIXA and NSCA certified.${market(l)}`,
      `Send over the drawings and we will quote the AV, or call for ${CALL}.`];
    if (k === 'occupant' || l.kind === 'occupancy') return [ // P15, P5, P2, P12
      `${open} ${k === 'occupant' ? 'If some of the rooms still need video conferencing or presentation equipment, or you want someone to look after what is already there, we can help with both.' : 'If the space has meeting rooms that need AV, or equipment that needs looking after, we can help with both.'}`,
      `${CLIENT} designs, installs and supports meeting room AV, and we are certified for Zoom Rooms and Microsoft Teams. Support can include a help desk, remote monitoring and preventative visits.`,
      EXPERIENCE + market(l), ask(theirs ? 'about your rooms' : 'about this space')];
    if (['education', 'assembly', 'worship'].includes(f.space)) return [ // P18, P23, P7
      `${open} If the project includes an auditorium, training rooms or multipurpose rooms, the AV is easiest to plan before the ceilings close.`,
      `${CLIENT} designs, installs and supports AV for rooms like these.${f.space === 'education' ? ' Education is one of the fields we serve.' : ''}`,
      `We are AVIXA and NSCA certified.${market(l)}`, ask('about this project')];
    return [ // tenant, or the owner, manager or broker on the permit (it does not say which), offices and other businesses: P18, P5, P6, P13
      `${open} If ${k === 'tenant' ? 'this is your space and you are' : 'you or a tenant are'} planning conference rooms, training rooms or a boardroom there, the AV is easiest to settle before the ceilings close.`,
      `${CLIENT} designs, installs and supports meeting rooms on the platform ${theirs ? 'your team' : 'the people in them'} ${theirs ? 'uses' : 'use'}. We are certified for Zoom Rooms and Microsoft Teams, and we are an authorized dealer for brands such as Logitech, Poly and Crestron.`,
      `Depending on the equipment you are interested in, we may also be able to provide a free demo, in person or remote.${market(l)}`, ask(theirs ? 'about your rooms' : 'about this space')];
  }

  function storeBody(l, c) { // C1, C10, C5, C6, C8. No phone number, no installation, no Profound.
    return [
      `${opening(l, c)} If a few of the rooms need conferencing equipment, you can order it online.`,
      `${STORE} is an online store for video conferencing hardware: room solutions, cameras, all-in-one units, conference hubs and microphones. We carry brands such as Logitech, Yealink, Poly, Neat, Jabra and Lenovo.`,
      'We ship to all 50 states and Washington, DC by standard shipping, which takes 5 to 7 business days. Eligible items can be returned within 30 days of delivery in their original packaging; the buyer pays return shipping and a restocking fee may apply.',
      'If you would like help choosing, we offer a free consultation with an audiovisual specialist, or a remote demo. Reply to this letter to set one up.'];
  }

  function draft(l, c, s, brand) {
    const p = mailParts(c), store = brand === 'store';
    const to = [org(c), (p && p.street) || '[Street address]', p && p.city && p.zip ? `${p.city}, ${p.region} ${p.zip}` : '[City, state and ZIP]'].join('\n');
    const sig = store ? [s.name || '[Your name]', STORE, s.storeEmail, 'chesterspringsav.com'] : [s.name || '[Your name]', s.title, s.phone, s.email, 'profound-tech.com'];
    // With no phone number in the signature, the letter cannot say to call it.
    let body = (store ? storeBody(l, c) : profoundBody(l, c)).join('\n\n');
    if (!store && !s.phone) body = body.replace(' or call the number below', '').replace(', or call for ', ', or write back for ');
    const re = `Re: ${place(l)}${permitNo(l)}`;
    return `${to}\n\n${re}\n\nTo the team at ${org(c)},\n\n${body}\n\nSincerely,\n\n${sig.filter(Boolean).join('\n')}`;
  }

  // ------------------------------------------------------------ bids
  function respond(l) {
    const c = l.contacts.find((x) => x.roleKey === 'buyer') || {};
    return [
      l.f.due ? `Read the notice and its questions deadline first. Bids are due ${date(l.f.due)}${l.f.dueIn != null ? ` (${l.f.dueIn === 0 ? 'the day of this scan' : `${many(l.f.dueIn, 'day')} from this scan`})` : ''}.` : 'Read the notice and its deadlines first.',
      c.phone || c.email ? 'Send questions only to the contracting contact above, in the way the notice asks for.' : 'The record names the agency and no person. The notice says how to ask questions.',
      l.type === 'Public bid for AV' ? 'This notice names AV, so a direct bid may fit.' : 'This is a building bid, so AV would be one trade under the winner. Note who takes out the bid documents, and write to the winner once it is named.',
      'No letter is drafted here: while a bid is open, contact follows the rules in the notice.',
    ];
  }

  const fresh = (l) => l.f.firstSeen && gap(l.f.firstSeen, M.asOf) <= FRESH_DAYS;
  // On a first scan every lead is new, and a mark on every row says nothing.
  const anyFresh = data.leads.filter(fresh).length, freshUseful = anyFresh > 0 && anyFresh < data.leads.length / 2;
  const gradeLabels = Object.fromEntries((data.grades || []).map((g, i, a) => [g.g, i === 0 ? `${g.min} and up` : g.min < 0 ? `under ${a[i - 1].min}` : `${g.min} to ${a[i - 1].min - 1}`]));

  return {
    storageKey: null,
    statuses: ['New', 'Called', 'Letter sent', 'Emailed', 'Meeting set', 'Quote sent', 'Won', 'Not interested', 'Do not contact'],
    sender: { name: '', title: CLIENT, phone: '(877) 208-7308', email: 'info@profound-tech.com', storeEmail: 'info@chesterspringsav.com' }, // P19; the store gets no phone (C13)
    defaultSort: 'grade',
    derive: (l) => {
      // Town names as the publishers shorten them, and Maryland's file gives a county where it has no town.
      l.city = String(l.city || '').replace(/\bTWP\b/i, 'Township').replace(/\bBoro\b/i, 'Borough').replace(/^(Howard|Charles|Harford|Carroll|Calvert|Cecil|Garrett|Allegany|Washington|Wicomico|Worcester|Talbot|Kent)$/, (c) => (l.region === 'MD' ? `${c} County` : c));
      for (const c of l.contacts) if (c.org) {
        c.published = c.org; c.org = c.org.replace(/\s*\*+\s*$/, '');
        if (SPELLED[c.org]) c.org = SPELLED[c.org];
        if (c.org === c.org.toLowerCase()) c.org = c.org.replace(/(^|[\s-])([a-z])/g, (m) => m.toUpperCase()).replace(/\b(llc|llp|pc|pllc|lp|dpc)\b/gi, (m) => m.toUpperCase());
        c.bare = isBare(c.org); c.cut = !!c.cut || /cuts this name short/i.test(c.note || '') || isCut(c);
        if (c.cut && isCut({ ...c, published: '' })) c.org = c.org.replace(/\s+\S+$/, ''); // the record stopped mid-word: drop the fragment
        if (c.cut) c.org = c.org.replace(/(?:\s*[,&\/-]|\s+(?:and|of|the|for|[A-Z]))+\s*$/i, ''); // a cut name stops at its last whole word
        if (c.note) c.note = c.note.replace(/^[^.]*cuts this name short\.?\s*/i, ''); // the page's own line says the same and what to do
      }
      for (const c of l.contacts) if (c.address) c.address = c.address.replace(/\s+,/g, ',').replace(/,{2,}/g, ',').replace(/[\s,]+$/, '');
      l.fresh = freshUseful && fresh(l); l.named = whoNamed(l); l.first = first(l);
      // The services list is a tracked file that also records what the site says about prices. Those sentences stay off the page.
      for (const p of l.products || []) p.summary = String(p.summary || '').replace(/\s*\([^)]*sitemap\)|,? and says [^.]*/g, '').split(/(?<=\.)\s+/).filter((t) => !/[$]|\bsite\b/i.test(t)).join(' ');
    },
    search: (l) => [l.f.permit, l.f.job, l.f.tenant, l.f.owner, l.f.agency, l.f.scope, l.f.floors, STATE[l.region], l.region, SPACE[l.f.space], STAGE[l.f.stage], (l.f.rooms || []).join(' ')],

    filters: [
      { key: 'grade', label: 'Grade', get: (l) => l.grade, order: ['A', 'B', 'C', 'D'], labels: gradeLabels },
      { key: 'state', label: 'State', get: (l) => l.region, order: ['NY', 'NJ', 'PA', 'DE', 'MD', 'DC', 'VA'], labels: STATE },
      { key: 'stage', label: 'Stage', get: (l) => l.f.stage, order: Object.keys(STAGE), labels: STAGE },
      { key: 'space', label: 'Space', get: (l) => l.f.space, order: Object.keys(SPACE), labels: SPACE },
      { key: 'size', label: 'Size', get: (l) => l.f.sizeBand, order: Object.keys(SIZE), labels: SIZE },
      { key: 'named', label: 'Who is named', get: (l) => l.named, order: ['Tenant or occupant', 'Owner or manager', 'Contractor', 'Design firm', 'Public owner or buyer', 'Facility', 'Property entity only', 'Nobody', 'Phone or email on the record'] },
      { key: 'source', label: 'Source', get: (l) => l.source, order: (data.sources || []).map((s) => s.key), labels: Object.fromEntries((data.sources || []).map((s) => [s.key, s.short || s.name])) },
      { key: 'brand', label: 'Brand', get: (l) => (l.f.equipLetter ? 'both' : 'profound'), order: ['both', 'profound'], labels: { both: `${CLIENT} and ${STORE}`, profound: `${CLIENT} only` } },
      ...(freshUseful ? [{ key: 'fresh', label: 'New on the list', get: (l) => (l.fresh ? 'new' : 'seen'), order: ['new', 'seen'], labels: { new: `Added in the last ${many(FRESH_DAYS, 'day')}`, seen: 'Seen before' } }] : []),
    ],

    columns: [
      { k: 'grade', t: 'Grade', desc: 1, v: (l) => l.score },
      { k: 'title', t: 'Project', v: (l) => l.address.replace(/^[\d\s-]+/, '') || l.title },
      { k: 'size', t: 'Size', desc: 1, v: (l) => (BAND[l.f.sizeBand] || 0) * 1e12 + (l.f.valuation || l.f.sqft || l.f.units || 0) },
      { k: 'date', t: 'Stage', desc: 1, v: (l) => l.date },
      { k: 'first', t: 'First call', v: (l) => (l.first ? l.first.org || l.first.name : cfgDir() === 'desc' ? '' : '￿') }, // no company stays last either way
    ],

    figures: (all, statusOf) => { const leads = all.filter((l) => statusOf(l) !== 'Do not contact'); return {
      hidden: all.length - leads.length,
      leads: leads.length,
      a: leads.filter((l) => l.grade === 'A').length,
      named: leads.filter((l) => l.first).length,
      fresh: freshUseful ? leads.filter((l) => l.fresh).length : null,
      worked: leads.filter((l) => statusOf(l) !== 'New').length,
    }; },
    setDir: (fn) => { cfgDir = fn; },
    // Leads with a phone or email that the Scoring tab counts elsewhere: a bid's contact is scored as the contracting contact.
    reachBids: (leads) => leads.filter((l) => l.kind === 'bid' && l.contacts.some((c) => c.phone || c.email)).length,

    // used by view.js
    STATE, STAGE, STAGE_SHORT, SPACE, SIZE, STORE, CAUTION, TENANT_NOTE, BASIS,
    ago, dueIn, many, shortRole, cautionOf, CUT_NOTE, companies, notCompanies, companyCsv, PARTS, place, facts, whyNow, sizeCell, recipients, mailParts, mailable, setAddress, respond, srcShort, longDate,
    letters: { draft },
    office: ['125 Little Conestoga Road', 'Chester Springs, PA 19425'], // P19, C13
    noFirst: (l) => {
      const named = l.contacts.filter((c) => c.org);
      if (named.some((c) => c.roleKey === 'owner-holding')) return 'The record names an entity set up for the property and no operating company.';
      if (named.some((c) => c.bare)) return 'The record gives a name too short to tell who it is.';
      if (named.some((c) => c.roleKey === 'owner-public')) return 'The record names the public owner and no contractor or architect.';
      if (named.some((c) => c.roleKey === 'occupant')) return 'The certificate gives the occupant in a shortened form.';
      if (named.length) return 'The record names a facility and no company on the job.';
      return 'The record names no company.';
    },
    lookup: (l) => (l.f.permit ? `Ask the building department for ${town(l)} who holds ${l.f.stage === 'filed' ? 'filing' : l.f.stage === 'occupied' ? 'certificate' : 'permit'} ${l.f.permit}${l.address ? `, or look up who occupies ${l.address.replace(/\.$/, '')}` : ''}.` : `Ask the building department for ${town(l)} who is doing the work.`),

    // ---------------------------------------------------------- exports
    csv: {
      head: ['Grade', 'Score', 'Type', 'Stage', 'Event date', 'Days old', 'Lead', 'Address', 'City', 'State', 'ZIP', 'Space', 'Work', 'Rooms named', 'Floor or suite', 'Declared cost', 'Floor area (sq ft)', 'Area is', 'Permit fee paid (not job cost)', 'Units', 'Size band', 'Tenant or occupant', 'Owner or manager named', 'First call', 'First call role', 'First call phone', 'First call address', 'General contractor', 'Design firm', 'All phones', 'All emails', 'Bid due', 'Permit or bid number', 'Source', 'Publisher', 'Brands', 'Services', 'Status', 'Notes', 'Why now', 'Score reasons', 'Record link'],
      row: (l, { statusOf, noteOf }) => {
        const f = l.f, by = (...k) => (l.contacts.find((c) => c.org && k.includes(c.roleKey)) || {}).org, c = l.first || {}, w = whyNow(l);
        return [l.grade, l.score, l.type, STAGE[f.stage], l.date, l.age, l.title, l.address, l.city, l.region, l.zip, SPACE[f.space], WORK[f.work], (f.rooms || []).join('; '), f.floors, f.valuation, f.sqft, f.sqft ? AREA[f.sqftOf] : '', f.fee, f.units, SIZE[f.sizeBand],
          f.tenant, by('owner', 'owner-holding', 'owner-public'), c.org || c.name, c.role, c.phone, c.address, by('gc', 'contractor'), by('architect', 'engineer'), l.contacts.map((x) => x.phone).filter(Boolean).join('; '), l.contacts.map((x) => x.email).filter(Boolean).join('; '),
          f.due, f.permit, srcShort(l.source), (SRC[l.source] || {}).publisher, f.equipLetter ? `${CLIENT}; ${STORE}` : CLIENT, (l.products || []).map((p) => p.title).join('; '), statusOf(l), noteOf(l), [w.main, ...w.more].join(' '), (l.why || []).map((r) => `${r.pts} ${r.label}`).join('; '), (l.links[0] || {}).url];
      },
    },
    mail: {
      head: ['Company', 'Street', 'City', 'State', 'ZIP', 'Role on the record', 'Project address', 'Project city', 'Grade', 'Type', 'Lead ID', 'Check before mailing'],
      // One row per business with a full published address. No street or no ZIP, no row.
      rows: (l) => recipients(l).main.filter(mailable).map((c) => { const p = mailParts(c); return [c.org, p.street, p.city, p.region, p.zip, c.role, l.address, l.city, l.grade, l.type, l.id, [c.roleKey === 'tenant' ? TENANT_NOTE[l.f.tenantBasis] : '', c.cut ? CUT_NOTE : '', /^address of the building/i.test(c.note || '') ? 'This is the building, not the company’s office' : ''].filter(Boolean).join('; ')]; }),
    },

    // ---------------------------------------------------------- Sources tab
    // Each line appears only while its source is in use, with the count taken from the data.
    coverage: [
      ['NY', [['nyc-filings', 'New York City plan filings'], ['nyc-permits', 'New York City permits'], ['nyc-city-record', 'New York City bids']], 'Nothing outside New York City.'],
      ['NJ', [['nj-permits', 'permits statewide, as towns report them']], 'No company names and no description of the work.'],
      ['PA', [['pittsburgh-permits', 'Pittsburgh permits']], 'No feed for Philadelphia, Chester County or the Main Line.'],
      ['DE', [['delaware-bids', 'open state bids']], 'No permit feed.'],
      ['MD', [['maryland-permits', 'permits from the counties, through the state file']], 'Counties report late, and a company is named only when the description gives one.'],
      ['DC', [['dc-permits', 'permits across the District'], ['dc-cofo', 'occupancy certificates']], 'No cost on any record, so size comes from the floor area or the permit fee.'],
      ['VA', [['norfolk-permits', 'Norfolk permits']], 'Nothing from Northern Virginia.'],
    ],
    howBuilt: [
      'A lead is one place where a public record shows a room being designed, built or newly occupied. Several records for the same job are folded into one lead, and the others are listed on its record.',
      'Homeowners are never named. A home shows its address and the architect or contractor on the permit. No other private person is named either: a firm shown only by its owner’s own name, with no company form such as Inc or LLC, is listed by its role. The one exception is a contracting contact, whom a public bid notice names for that purpose.',
      'Declared cost, floor area and the DC permit fee are three different measures, and each is labeled wherever it appears. The fee is what the owner paid the city. It only places a job in a size band when nothing better is on the record.',
      'A New York contractor’s address, phone and email come from the City’s license file, and show only when the name on the license agrees with the name on the permit. The note under each contractor says which of them the file gave.',
    ],
  };
};
