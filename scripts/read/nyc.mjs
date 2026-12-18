// New York City: plan filings, building permits, and three lookups (the lot's building class,
// the plan filing behind a permit, the contractor's license).
import { socrata, squash, iso, num, zip5 } from '../lib.mjs';
import { orgName, properName, isCut, isJunk, sameOrg, properAddress, cleanText, validPhone, companyEmail } from '../names.mjs';
import { nycFloors, upper } from '../classify.mjs';
import { client, lookup, contact, owner, lead, coord, page, between, list } from './kit.mjs';

export const NYC = 'data.cityofnewyork.us';
const borough = (b) => (/manhattan/i.test(b) ? 'New York' : squash(b)), jobOf = (s) => squash(s).replace(/-[A-Z]\d+$/, '');
const street = (r) => properAddress(`${squash(r.house_no)} ${squash(r.street_name)}`, /manhattan/i.test(r.borough || ''));
// Lengths at which the city's files cut a name: owners and design firms, and contractors.
const NAME = 35, GC_NAME = 25;
const GOV_OWNER = /NYC Agency|School Construction|NYCHA|Other Government/i;

// ------------------------------------------------------------ shared by a filing and its permit
const FACTS = ['job_filing_number', 'applicant_professional_title', 'applicant_business_name', 'applicant_last_name', 'owner_type', 'initial_cost', 'total_construction_floor_area', 'building_type', 'proposed_no_of_stories', 'proposed_dwelling_units', 'filing_date', 'job_type'];
// What a permit needs from its plan filing. The surname is compared here and goes no further.
function filingFacts(r) {
  const firm = orgName(r.applicant_business_name, { personLast: r.applicant_last_name });
  return { filed: iso(r.filing_date), by: /^PE/i.test(r.applicant_professional_title || '') ? 'engineer' : 'architect', firm: firm || '', cut: !!firm && isCut(r.applicant_business_name, NAME), hidden: !firm && !isJunk(r.applicant_business_name), cost: num(r.initial_cost) || 0, sqft: num(r.total_construction_floor_area) || 0, units: num(r.proposed_dwelling_units) || 0, stories: num(r.proposed_no_of_stories) || 0, btype: squash(r.building_type), jtype: squash(r.job_type), otype: squash(r.owner_type) };
}
const NO_FACTS = { by: 'architect', firm: '', hidden: false, cost: 0, sqft: 0, units: 0, stories: 0, btype: '', jtype: '', otype: '' };
const designer = (v) => (v.firm ? [contact(v.by, { org: v.firm, cut: v.cut })] : v.hidden ? [contact(v.by, { note: 'sole practitioner, name not shown' })] : []);
// bbl -> [building class, office area, building area, homes]. Lots the filings already asked for
// in this scan are not asked again.
async function lots(w, name, bbls) {
  const known = w.shared.lots || (w.shared.lots = new Map()), get = await lookup(w, name, bbls.filter((b) => !known.has(b)), 300, async (part) => new Map((await socrata(client('nyc'), NYC, '64uk-42ks', { select: 'bbl,bldgclass,landuse,officearea,comarea,bldgarea,unitsres', where: `bbl in (${part.map((b) => `'${b}.00000000'`).join(',')})` }))
    .map((r) => [String(Math.round(+r.bbl)), [r.bldgclass || '', num(r.officearea) || 0, num(r.bldgarea) || 0, num(r.unitsres) || 0]])), 'Building class lookup failed, use taken from the text only,');
  for (const b of bbls) if (b && !known.has(b)) known.set(b, get(b));
  return (b) => known.get(b) || null;
}
// The parcel file lists a condominium under its billing lot, which the tax lot columns of a
// record name when its bbl does not.
const BORO = { manhattan: 1, bronx: 2, brooklyn: 3, queens: 4, 'staten island': 5 };
const billing = (r) => { const b = BORO[squash(r.borough).toLowerCase()], block = squash(r.block), lot = squash(r.lot); return b && /^\d{1,5}$/.test(block) && /^\d{1,4}$/.test(lot) ? `${b}${block.padStart(5, '0')}${lot.padStart(4, '0')}` : ''; };
async function withLots(w, name, rows) {
  const get = await lots(w, name, rows.flatMap((r) => [...new Set([r.bbl, billing(r)])].filter(Boolean)));
  for (const r of rows) r.lotFacts = (r.bbl && get(r.bbl)) || get(billing(r));
}
// Tax classes of lots that hold homes: one- and two-family houses, walk-ups, elevator buildings,
// mixed buildings with flats, and the condominium classes of homes. Condominium units of offices,
// shops or other business (R5, R7, R8, RA to RW) and the billing lot of a condominium (R0) are not.
const HOMES = /^([ABCDS]|R[123469DMRXZ])/, FLATS = /^([CDS]|R[123469DMRXZ])/;
// The filer's building type can be wrong ("3 Family" for an office tower): for work in a standing
// building the lot's tax class wins. A new building, or one on vacant land, has only the filer's.
// Words that keep work in an apartment building's lot from being read as apartment work.
const NOT_HOMES = /\b(SCHOOL|ACADEMY|COLLEGE|UNIVERSITY|CHURCH|SYNAGOGUE|TEMPLE|MOSQUE|YESHIVA|MUSEUM|LIBRARY|THEATER|COMMUNITY FACILITY|OFFICES?)\b(?! (ST|STREET|AVE|AVENUE))/;
function inputs(l, v, lot, text, floors) {
  const f = l.f, isNew = /^new building/i.test(v.jtype), family = /^[123] Family/i.test(v.btype) && (isNew || !lot || !lot[0] || /^V/.test(lot[0]) || HOMES.test(lot[0])), [bclass, office, area] = lot || ['', 0, 0], share = area > 0 ? Math.min(1, office / area) : 0, fl = nycFloors(floors);
  if (bclass) f.bclass = bclass; if (share > 0) f.officeShare = Math.round(share * 100) / 100;
  // A filer may give the whole building's floor area as the work's. Work on an existing building
  // that is as big as the lot's whole building area (or bigger) is shown as the building's area.
  if (fl.text) f.floors = fl.text; if (v.sqft >= 200) { f.sqft = Math.round(v.sqft); f.sqftOf = !isNew && area > 0 && v.sqft >= 0.9 * area ? 'building' : 'work'; }
  if (v.units > 0) f.units = v.units; if (v.stories > 0) f.stories = v.stories;
  const homes = !isNew && HOMES.test(bclass) && share < 0.5, other = NOT_HOMES.test(upper(text).replace(/\b(MEDICAL|DENTAL|DOCTOR'?S|HOME|MANAGEMENT|LEASING) OFFICES?/g, ' '));
  const residential = v.units > 0 || family || (homes && !other);
  l._ = { text: cleanText(text), isNew, residential, home: residential && (family || (/^Condo Unit/i.test(v.otype) && !isNew) || (!v.btype && /^[AB]/.test(bclass))), multi: FLATS.test(bclass), outsideOnly: fl.outsideOnly, bclass, officeShare: share, upper: fl.top >= 2 };
}

// ------------------------------------------------------------ plan filings
export const nycFilings = {
  async fetch(w) {
    const rows = await socrata(client('nyc'), NYC, 'w9ak-ipjd', { select: [...FACTS, 'filing_status', 'house_no', 'street_name', 'borough', 'block', 'lot', 'work_on_floor', 'owner_s_business_name', 'owner_last_name', 'job_description', 'latitude', 'longitude', 'postcode', 'bbl'].join(','), order: 'filing_date DESC,job_filing_number',
      where: `${between(w, 'filing_date')} and job_filing_number like '%-I1' and filing_status != 'Filing Withdrawn' and ((initial_cost::number >= 150000 and general_construction_work_type_='YES') or job_type='New Building')` });
    w.shared.filings = new Map(rows.map((r) => [jobOf(r.job_filing_number), filingFacts(r)]));
    await withLots(w, 'nyc-lots', rows);
    return rows;
  },
  map(r) {
    const job = jobOf(r.job_filing_number), v = filingFacts(r), individual = /^Individual/i.test(v.otype);
    const l = lead('nyc-filings', 'project', `nyc:${job}`, { date: v.filed, address: street(r), city: borough(r.borough), region: 'NY', zip: zip5(r.postcode), lat: coord(r.latitude), lon: coord(r.longitude), links: [page('NYC DOB NOW job filings, NYC Open Data', `https://${NYC}/d/w9ak-ipjd`)],
      f: { stage: 'filed', filed: v.filed, job, permit: squash(r.job_filing_number), status: squash(r.filing_status), valuation: v.cost } });
    inputs(l, v, r.lotFacts, r.job_description, r.work_on_floor);
    owner(l, r.owner_s_business_name, { limit: NAME, personLast: r.owner_last_name, pub: GOV_OWNER.test(v.otype), inst: /^Non-Profit/i.test(v.otype), individual });
    l.contacts.push(...designer(v));
    return l;
  },
};

// ------------------------------------------------------------ building permits
// One firm: the usual name rule, or a permit name cut short that the license name carries on.
const letters = (s) => String(s || '').toUpperCase().replace(/[^A-Z0-9]/g, ''), sameFirm = (permit, license) => sameOrg(permit, license) || (permit.length >= GC_NAME && letters(permit).length >= 12 && letters(license).startsWith(letters(permit)));
// "1 Example Street, 2nd Fl, Brooklyn, NY 11201", or '' when any part is missing.
function licenseAddress(r) {
  const city = properName(squash(r.license_business_city).toUpperCase(), true), street = properAddress(`${squash(r.business_house_number)} ${squash(r.business_street_name)}`.replace(/\.(?=\d)/g, ', ').replace(/,(?=\S)/g, ', ').replace(/[ ,.]+$/, ''), /^(new york|manhattan)$/i.test(city)), state = squash(r.business_state).toUpperCase(), zip = zip5(r.business_zip_code);
  return street && city && /^[A-Z]{2}$/.test(state) && zip ? `${street}, ${city}, ${state} ${zip}` : '';
}
const PERMIT = 'job_filing_number,work_permit,house_no,street_name,borough,block,lot,work_on_floor,permittee_s_license_type,applicant_license,applicant_business_name,applicant_last_name,applicant_business_address,issued_date,job_description,estimated_job_costs,owner_business_name,permit_status,zip_code,latitude,longitude,bbl';
export const nycPermits = {
  async fetch(w) {
    const only = "filing_reason='Initial Permit' and work_type='General Construction'", rows = await socrata(client('nyc'), NYC, 'rbx6-tga4', { select: PERMIT, order: 'issued_date DESC,work_permit', where: `${between(w, 'issued_date')} and ${only} and estimated_job_costs::number >= 150000` });
    // A filing that says its permit is issued, with no such permit in the pull: ask for it by
    // number, so the page never says "no permit yet" about a job that has one.
    const have = new Set(rows.map((r) => jobOf(r.job_filing_number))), here = w.shared.filings || new Map(), missing = (w.pulled['nyc-filings'] || []).filter((l) => /^Permit /i.test(l.f.status || '') && !have.has(l.f.job)).map((l) => l.f.permit);
    if (missing.length && missing.length <= 200) rows.push(...await socrata(client('nyc'), NYC, 'rbx6-tga4', { select: PERMIT, where: `${between(w, 'issued_date')} and ${only} and job_filing_number in (${list(missing)})` }));
    await withLots(w, 'nyc-lots-permits', rows);
    const old = await lookup(w, 'nyc-filings', [...new Set(rows.map((r) => jobOf(r.job_filing_number)))].filter((j) => !here.has(j)), 100, async (part) => new Map((await socrata(client('nyc'), NYC, 'w9ak-ipjd', { select: FACTS.join(','), where: `job_filing_number in (${list(part.map((j) => `${j}-I1`))})` })).map((r) => [jobOf(r.job_filing_number), filingFacts(r)])), 'Plan filing lookup failed, no architect shown,');
    for (const r of rows) r.filing = here.get(jobOf(r.job_filing_number)) || old(jobOf(r.job_filing_number));
    return rows;
  },
  map(r) {
    const job = jobOf(r.job_filing_number), v = r.filing || NO_FACTS, date = iso(r.issued_date), individual = /^Individual/i.test(v.otype);
    const l = lead('nyc-permits', 'project', `nyc:${job}`, { date, address: street(r), city: borough(r.borough), region: 'NY', zip: zip5(r.zip_code), lat: coord(r.latitude), lon: coord(r.longitude), links: [page('NYC DOB NOW approved permits, NYC Open Data', `https://${NYC}/d/rbx6-tga4`)],
      f: { stage: 'permitted', filed: v.filed && v.filed <= date ? v.filed : '', issued: date, job, permit: squash(r.work_permit), status: squash(r.permit_status), valuation: num(r.estimated_job_costs) || v.cost } });
    inputs(l, v, r.lotFacts, r.job_description, r.work_on_floor);
    l._.done = /^signed-off/i.test(r.permit_status || '');
    owner(l, r.owner_business_name, { limit: NAME, strict: true, pub: GOV_OWNER.test(v.otype), inst: /^Non-Profit/i.test(v.otype), individual });
    l.contacts.push(...designer(v));
    // A sole proprietor's name, address and license stay hidden together.
    const gc = orgName(r.applicant_business_name, { personLast: r.applicant_last_name }), license = squash(r.applicant_license), type = squash(r.permittee_s_license_type);
    if (gc) { l.contacts.push(contact(!type || /^GC/i.test(type) ? 'gc' : 'contractor', { org: gc, cut: isCut(r.applicant_business_name, GC_NAME), address: properAddress(r.applicant_business_address), license })); if (/^\d+$/.test(license)) l._.license = String(+license); }
    else if (!isJunk(r.applicant_business_name)) l.contacts.push(contact('gc', { note: 'sole proprietor, name not shown' }));
    return l;
  },
  // A contractor's address, phone and mailbox come from the City's license file, by license
  // number, and only when the business name there agrees with the one on the permit. The address
  // is taken whole or not at all. The license holder's own name is never requested.
  async enrich(w, kept) {
    const on = kept.filter((l) => l._ && l._.license), card = (l) => l.contacts.find((x) => x.license), named = new Map();
    for (const l of on) named.set(l._.license, [...(named.get(l._.license) || []), card(l).org]);
    const get = await lookup(w, 'nyc-licenses', on.map((l) => l._.license), 100, async (part) => {
      const rows = await socrata(client('nyc'), NYC, 't8hj-ruu2', { select: 'license_number,business_name,business_house_number,business_street_name,license_business_city,business_state,business_zip_code,business_email,business_phone_number,license_status', where: `license_type='GENERAL CONTRACTOR' and license_number in (${part.map(Number).join(',')})`, order: 'license_number' }), by = new Map();
      for (const r of rows) {
        const k = String(+r.license_number), name = squash(r.business_name), known = (named.get(k) || []).some((n) => sameFirm(n, name)); if (!known && !orgName(name, { strict: true })) continue; // may be a person
        by.set(k, [...(by.get(k) || []), { name, ...(/^active$/i.test(squash(r.license_status)) ? { active: true, address: licenseAddress(r), phone: validPhone(r.business_phone_number), email: companyEmail(r.business_email, name) } : {}) }]);
      }
      return by;
    }, 'Contractor license lookup failed, no phone or mailing address shown,');
    let agreed = 0;
    for (const l of on) {
      const c = card(l), hits = (get(l._.license) || []).filter((x) => sameFirm(c.org, x.name)), hit = hits.find((x) => x.active) || hits[0]; if (!hit) continue;
      agreed++;
      if (!hit.active) { delete c.address; c.note = "The City's license file does not list this license as active"; continue; }
      if (c.cut && hit.name.length > c.org.length && letters(hit.name).startsWith(letters(c.org))) { c.org = properName(hit.name); if (!isCut(hit.name, GC_NAME)) delete c.cut; }
      if (hit.address) c.address = hit.address; if (hit.phone) c.phone = hit.phone; if (hit.email) c.email = hit.email;
      const from = [hit.address && 'address', hit.phone && 'phone', hit.email && 'email'].filter(Boolean).join(', ').replace(/, (?=\w+$)/, ' and '); if (from) c.note = `${from[0].toUpperCase()}${from.slice(1)} from the City's license file`;
    }
    Object.assign(w.status.lookups['nyc-licenses'], { leads: on.length, agreed });
  },
};
