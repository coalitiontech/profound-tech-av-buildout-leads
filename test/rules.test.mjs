// The rules themselves, one at a time: who may be named, floor text, places, what is kept, what
// is the same lead. Every name, street and number is invented.
import { test, describe } from 'node:test';
import assert from 'node:assert/strict';
import { existsSync, readFileSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { AREA_CODES, ordinalStreets, properAddress, orgName, tradeName, isNameless, uncut, isCut, mend, orgKey, isHolding, isCompetitor, sameOrg, validPhone, companyEmail, cleanText, cleanScope, properName, ownerKind, isFirmOwner } from '../scripts/names.mjs';
import { nycFloors, splitUnit, tenantInText, classify, areaInText, avIn, avRooms, floorsInText } from '../scripts/classify.mjs';
import { KEEP, DROP_TEXT, combine, shape, siteKey, sameUnit, nested } from '../scripts/model.mjs';
import { njTown, mdPlace, norfolkUse, facilityName } from '../scripts/read/states.mjs';
import { certificateUse, publicUse, dcCofo } from '../scripts/read/dc.mjs';
import { nycFilings } from '../scripts/read/nyc.mjs';
import { owner, ROLES, tidy } from '../scripts/read/kit.mjs';
import { RULES, GRADES, score } from '../scripts/rules.mjs';
import { socrata, arcgis } from '../scripts/lib.mjs';
import { mock, workspace, scan, run, ROOT } from './mock-apis.mjs';

const each = (rows, fn) => { for (const [input, want] of rows) assert.deepEqual(fn(input), want, JSON.stringify(input)); };
const ASOF = '2026-12-16', PERIOD = { asOf: ASOF, from: '2026-11-16' };
const lead = (o = {}, f = {}, _ = {}) => ({ id: 'x', key: 'x', source: 'nyc-filings', kind: 'project', date: '2026-12-10', region: 'NY', city: 'New York', address: '40 Wexmoor Street', zip: '', contacts: [], links: [], age: 6, ...o, f: { stage: 'filed', permit: 'P1', valuation: 400000, ...f }, _: { text: 'INTERIOR RENOVATION OF OFFICE WITH CONFERENCE ROOM', bclass: 'O4', officeShare: 0.9, ...(_ || {}) } });
const why = (l) => KEEP(classify(l), PERIOD), reads = (text, o = {}) => why(lead(o.lead, o.f, { text, ...o._ }));

describe('who may be named', () => {
  test('a private person is never an organization', () => {
    for (const s of ['PAT SECRETMAN', 'SECRETMAN, PAT', 'SECRETMAN PAT JR', 'PAT SECRETMAN ARCHITECT', 'PAT SECRETMAN, RA', 'THE SECRETMAN FAMILY TRUST', 'THE SECRETMAN FAMILY', 'PAT SECRETMAN LIVING TRUST', 'ESTATE OF PAT SECRETMAN', 'SECRETMAN FAMILY TR']) { assert.equal(orgName(s, { strict: true }), null, s); assert.equal(orgName(s, { personLast: 'SECRETMAN' }), null, s); }
    for (const s of ['PAT SECRETMAN', 'SECRETMAN, PAT', 'THE SECRETMAN FAMILY TRUST']) assert.equal(tradeName(s), null, s);
    assert.equal(orgName('SECRETMAN WEXMOOR', { strict: true }), null, 'an owner line that proves nothing is hidden'); assert.equal(orgName('GLIMMERWOOD STUDIO', { legalOnly: true }), null, 'an individual owner needs a legal form');
  });
  test('two letters, placeholders, bare legal forms and generic words name nobody', () => {
    for (const s of ['XY', 'PR', 'N/A', 'NONE', 'OWNER', 'LLC', 'AN LLC', 'CHURCH', 'TENANT', 'NAME NOT ON FILE', 'BUILDING OWNER', '', null, undefined, '---', '000']) { assert.equal(isNameless(s), true, String(s)); assert.equal(orgName(s), null, String(s)); assert.equal(tradeName(s), null, String(s)); }
    const l = lead(); owner(l, 'XY'); assert.equal(l.contacts.length, 0); assert.equal(l.f.ownerKind, 'unknown'); assert.equal(l.f.owner, undefined); classify(l); score(l); assert.ok(!l.why.some((x) => x.id === 'c-owner'), 'two letters earn no owner points');
  });
  test('businesses and institutions are shown, in readable capitals', () => each([['GLIMMERWOOD MEDIA LLC', 'Glimmerwood Media LLC'], ['glimmerwood media llc', 'Glimmerwood Media LLC'], ["O'BRINDLE BUILDERS INC", "O'Brindle Builders Inc"], ["ST MARY'S SCHOOL", "St Mary's School"], ["D'ARBELLE DESIGN LLC", "D'Arbelle Design LLC"], ['GLIMMERWOOD,INC', 'Glimmerwood, Inc'], ['HALDERVANE P.C.', 'Haldervane P.C.'], ['MediaWorks by Larkspur LLC', 'MediaWorks by Larkspur LLC']], (s) => orgName(s, { strict: true })));
  test('a name the record cuts at 35 characters loses the broken word and says so', () => {
    const c = 'SOCIETY OF THE EMBERRIDGE LANTERN O', whole = 'EMBERRIDGE LANTERN AND WEXMOOR CORP'; assert.equal(c.length, 35); assert.equal(whole.length, 35);
    assert.deepEqual(uncut(c, 35), { text: 'SOCIETY OF THE EMBERRIDGE LANTERN', cut: true }); assert.deepEqual(uncut(whole, 35), { text: whole, cut: false }); assert.deepEqual(uncut('WEXMOOR PROPERTIES C/O GLIMMERWOOD'), { text: 'WEXMOOR PROPERTIES', cut: false }); assert.deepEqual(uncut(undefined), { text: '', cut: false });
    const l = lead(); owner(l, c, { inst: true, limit: 35 }); assert.equal(l.contacts[0].org, 'Society of the Emberridge Lantern'); assert.equal(l.contacts[0].cut, true); const full = lead(); owner(full, c, { inst: true }); assert.ok(!full.contacts[0].cut, 'a source without a limit cuts nothing');
    const p = 'PAT SECRETMAN AND SAM SECRETMAN LIV'; assert.equal(p.length, 35); const l2 = lead(); owner(l2, p, { strict: true, limit: 35 }); assert.equal(l2.contacts.length, 0, 'a person stays hidden when the form is cut off');
  });
  test('a firm name that fills its field is marked as cut, unless it ends in a whole legal form', () => {
    for (const [s, want] of [['BRINDLEWOOD RESTORATION A', true], ['BRINDLEWOOD BUILDERS GROU', true], ['WEXMOOR BUILDER GROUP LLC', false], ['BRINDLEWOOD CONSTRUCTION', false]]) { assert.equal(s.length === 25, s !== 'BRINDLEWOOD CONSTRUCTION'); assert.equal(isCut(s, 25), want, s); }
    assert.equal(isCut(undefined, 25), false);
    assert.equal(orgName('ALDERMOSS SECRETM', { personLast: 'SECRETMAN' }), null, 'a surname cut off is still a surname');
  });
  test('a stray letter where a separator was lost is mended; a real accented letter stays', () => {
    for (const s of ['HALDERVANE ARCHITECTSöINTERIORS, INC.', 'HALDERVANE ARCHITECTSÖINTERIORS, INC.']) assert.equal(orgName(s), 'Haldervane Architects Interiors, Inc.', s);
    assert.equal(properName('QUILLON ö LARKSPUR LLC'), 'Quillon & Larkspur LLC');
    for (const s of ['STUDIO WöX', 'BRÜNDLEWALD BUILDERS INC', 'Café Pellgrove LLC', 'GLIMMERSTRÖMBERG LLC']) assert.equal(mend(s), s, s);
  });
  test('the owner contact claims no more than the record says', () => { const l = lead(); owner(l, 'GLIMMERWOOD MEDIA LLC'); assert.deepEqual([l.contacts[0].role, l.contacts[0].roleKey], ['Owner or manager named on the permit', 'owner']); assert.ok(!/record$/.test(ROLES.owner)); owner(l, 'PELLGROVE MEDIA LLC', { role: 'owner-certificate' }); assert.equal(l.contacts[1].roleKey, 'owner'); });
  test('holding entities, competitors and the same firm under two spellings', () => {
    assert.ok(isHolding('40 WEXMOOR OWNER LLC')); assert.ok(isHolding('WEXMOOR ASSOCIATES LLC', '40 Wexmoor Street')); assert.ok(!isHolding('GLIMMERWOOD MEDIA LLC', '40 Wexmoor Street')); assert.ok(!isHolding('WEXMOOR UNIVERSITY', '40 Wexmoor Street'));
    assert.ok(isCompetitor('LARKSPUR AUDIO VISUAL INC')); assert.ok(!isCompetitor('LARKSPUR MEDIA INC'));
    assert.ok(sameOrg('Brindlewood Builders Inc', 'BRINDLEWOOD BUILDERS')); assert.ok(!sameOrg('Brindlewood Builders', 'Quillon Contracting')); assert.ok(!sameOrg('LLC', 'Inc'));
  });
  test('only a company mailbox at a company domain is shown', () => {
    for (const s of ['INFO@GLIMMERWOOD.EXAMPLE', 'office@glimmerwood.example', 'nyc.dobpermits@glimmerwood.example', 'estimating2@mail2.glimmerwood.example', 'glimmerwood@glimmer.example']) assert.equal(companyEmail(s, 'GLIMMERWOOD MEDIA LLC'), s.toLowerCase(), s);
    for (const s of ['info@gmail.com', 'info@yahoo.co.uk', 'info@aol.com', 'info@hotmail.com', 'info@outlook.com', 'info@icloud.com', 'info@verizon.net', 'info@optonline.net', 'info@nyc.rr.com', 'pat@glimmerwood.example', 'psecretman@glimmerwood.example', 'pat.secretman@glimmerwood.example', 'NONE', 'N/A', '', null, undefined, 'info@', 'info@glimmerwood.example, pat@x.example']) assert.equal(companyEmail(s, 'GLIMMERWOOD MEDIA LLC'), '', String(s));
  });
  test('phones, emails and "call ..." leave the description', () => {
    each([['2125557342', '(212) 555-7342'], ['1-212-555-7342', '(212) 555-7342'], ['2125550123', ''], ['0000000000', ''], ['555', ''], [null, ''], ['2121111111', '']], validPhone);
    assert.ok(!/\d{3}-\d{4}|@|SAM/.test(cleanText('NEW PARTITIONS. CALL SAM AT 212-555-7342 OR a@example.test'))); assert.equal(cleanText(undefined), '');
    const long = cleanScope('WORD '.repeat(200)); assert.ok(long.length <= 400 && long.endsWith('WORD...')); assert.equal(properName(null), '');
  });
});

describe('floors and places', () => {
  test('floor text', () => each([['Floor Number(s) 001 through 002', 'Floors 1 to 2'], ['Floor Number(s) 017 through 017', 'Floor 17'], ['Floor Number(s) 4, Floor Number(s) 7', 'Floors 4 and 7'], ['Cellar, Floor Number(s) 017 through 019, Roof', 'Cellar, roof, floors 17 to 19'], ['', ''], [undefined, '']], (s) => nycFloors(s).text));
  test('a floor field cut at 100 or 200 characters drops the broken end and says there is more', () => {
    const at = (n) => { let s = 'Cellar'; for (let i = 1; s.length < n; i++) s += `, Floor Number(s) ${String(i).padStart(3, '0')} through ${String(i).padStart(3, '0')}`; return s.slice(0, n); };
    for (const n of [100, 200]) { const t = nycFloors(at(n)).text; assert.match(t, /^Cellar, floors 1 to \d+ and more$/); assert.ok(!/throug|\br\b/.test(t)); }
    assert.equal(nycFloors('Facade').outsideOnly, true); assert.equal(nycFloors('Facade, Floor Number(s) 2').outsideOnly, false);
  });
  test('a phone is shown only in an assigned area code', () => {
    for (const [s, want] of [['212-555-7342', '(212) 555-7342'], ['1 (929) 555 7342', '(929) 555-7342'], ['202.555.7342', '(202) 555-7342'], ['800 555 7342', '(800) 555-7342'], ['(372) 555-7342', ''], ['(963) 555-7342', ''], ['(422) 555-7342', ''], ['(212) 555-0142', ''], ['(212) 155-7342', ''], ['555-7342', '']]) assert.equal(validPhone(s), want, s);
    const file = readFileSync(join(ROOT, 'sources/area-codes.txt'), 'utf8'); assert.ok(AREA_CODES.size > 350); for (const c of ['212', '718', '917', '202', '301', '410', '973', '215', '302', '757', '888']) assert.ok(AREA_CODES.has(c), c);
    const all = file.split(/\r?\n/).filter((l) => !/^#/.test(l)).flatMap((l) => l.split(/\s+/).slice(1)); assert.equal(new Set(all).size, all.length, 'each code once'); assert.ok(all.every((c) => /^[2-9]\d\d$/.test(c) && !/^.(11|9\d)$/.test(c)));
  });
  test('numbered streets as people write them', () => {
    for (const [s, m, want] of [['1000 5 Avenue', true, '1000 Fifth Avenue'], ['1000 5 Avenue', false, '1000 5th Avenue'], ['203-05 32 Avenue', false, '203-05 32nd Avenue'], ['41 West 28 Street', true, '41 West 28th Street'], ['116-10 Beach 116 Street', false, '116-10 Beach 116th Street'],
      ['1290 Avenue of the Americas', true, '1290 Avenue of the Americas'], ['12 Avenue L', false, '12 Avenue L'], ['40 Wexmoor Street', true, '40 Wexmoor Street'], ['11 E 111 St', false, '11 E 111th St'], ['3 12 Avenue', true, '3 Twelfth Avenue'], ['9 13 Avenue', true, '9 13th Avenue'], ['22 2nd Avenue', true, '22 2nd Avenue'], ['70 1 Place', false, '70 1st Place']]) assert.equal(ordinalStreets(s, m), want, s);
    assert.equal(properAddress('100 5 AVENUE, NEW YORK, NY 10010'), '100 Fifth Avenue, New York, NY 10010'); assert.equal(properAddress('100 5 AVENUE, BROOKLYN, NY 11215'), '100 5th Avenue, Brooklyn, NY 11215'); assert.equal(properAddress('100 5 AVENUE'), '100 5th Avenue');
    assert.equal(properAddress('1000 5 AVENUE', true), '1000 Fifth Avenue'); assert.equal(siteKey(lead({ address: '1000 Fifth Avenue' })), siteKey(lead({ address: '1000 5 AVE' })));
  });
  test('suites and floors leave the street', () => each([['100 WEXMOOR ST SUITE 210-', ['100 WEXMOOR ST', 'Suite 210']], ['100 WEXMOOR ST NW 2ND FL', ['100 WEXMOOR ST NW', '2nd floor']], ['100 WEXMOOR ST STE A&B', ['100 WEXMOOR ST', 'Suite A&B']], ['100 WEXMOOR ST', ['100 WEXMOOR ST', '']]], (s) => { const { street, unit } = splitUnit(s, true); return [street, unit]; }));
  test('New Jersey towns', () => each([['FRANKLIN TWP SOMERSET', 'Franklin Township (Somerset County)'], ['TOMS RIVER', 'Toms River'], ['EGG HARBOR TWP', 'Egg Harbor Township'], ['PRINCETON (NEW)', 'Princeton'], ['UNION CITY', 'Union City'], ['', ''], [undefined, '']], njTown));
  test('Maryland places: the town the address gives, else the county the record names, else nothing', () => each([[['5523  WEXMOOR PARKDR', 'BACO', 'Baltimore County'], ['5523 Wexmoor Park Dr', 'Baltimore County', '']], [['7310 PELLBROOK HWY SUITE# 100 COLUMBIA 21046', 'HOWA', 'Howard'], ['7310 Pellbrook Hwy', 'Columbia', '21046']], [['28 PELLBROOK, OXON HILL, MD 20745', 'PRIN', "Prince George's"], ['28 Pellbrook', 'Oxon Hill', '20745']], [['12 LINDEN DR WEXMOOR DR WALDORF 20601', 'CHAR', 'Charles'], ['12 Linden Dr Wexmoor Dr', 'Waldorf', '20601']], [[undefined, '', ''], ['', '', '']]], (a) => { const p = mdPlace(...a); return [p.address, p.city, p.zip]; }));
});

describe('what the words say', () => {
  test('a tenant from permit text is a name, not a room, a use or a legal form', () => {
    for (const t of ['TENANT FIT-OUT FOR CONFERENCE ROOM ON 3RD FLOOR', 'OFFICE FIT-OUT FOR LLC', 'TENANT: CARDIOLOGY', 'TENANT: RECREATION CENTER', 'TENANT: OFFICE SPACE', 'FIT-OUT FOR TENANT SPACE', 'RENOVATION FOR STORAGE ROOM', 'FIT-OUT FOR PAT SECRETMAN', '', undefined]) for (const r of ['NY', 'MD']) assert.equal(tenantInText(t, r), '', `${t} ${r}`);
    assert.equal(tenantInText('INTERIOR FIT OUT FOR GLIMMERWOOD MEDIA LLC ON 12TH FLOOR', 'NY'), 'Glimmerwood Media LLC'); assert.equal(tenantInText('TENANT: THISTLEDOWN LLP, INTERIOR WORK', 'MD'), 'Thistledown LLP'); assert.equal(tenantInText('SUITE 100 / VANTMOOR LABS INC / INTERIOR ALTERATIONS', 'MD', 'HOWA'), 'Vantmoor Labs Inc');
  });
  test('a school, a clinic or a house of worship in the text beats an office building', () => {
    const space = (text) => classify(lead({}, {}, { text })).f.space;
    for (const [t, want] of [['RENOVATION OF CLASSROOMS FOR CHARTER SCHOOL AND ITS OFFICES', 'education'], ['FIT-OUT OF OUTPATIENT CLINIC WITH OFFICES AND EXAM ROOMS', 'health'], ['RENOVATION OF CHURCH SANCTUARY AND OFFICE', 'worship'], ['INTERIOR RENOVATION OF OFFICE WITH CONFERENCE ROOM', 'office']]) assert.equal(space(t), want, t);
    const md = classify(lead({ region: 'MD' }, {}, { text: 'FIT OUT OF A CARDIOLOGY CLINIC IN SHELL SPACE', bclass: '', officeShare: 0, use: 'office', useOfBuilding: true })); assert.equal(md.f.space, 'health');
  });
  test('a facility on a tax record is a proper name', () => { assert.equal(facilityName('RECREATION CENTER'), ''); assert.equal(facilityName('HIGH SCHOOL'), ''); assert.equal(facilityName('ALDERMOSS ELEMENTARY SCHOOL'), 'Aldermoss Elementary School'); });
  test('area in text', () => { const a = areaInText('OFFICE ALTERATION 15,108SF. '); assert.equal(typeof a === 'object' ? a.n ?? a.sqft ?? a[0] : a, 15108); });
  test('a certificate for a public school marks the lead public, whoever the owner field names; a charter school does not', () => {
    assert.ok(publicUse('SCHOOL, PUBLIC')); assert.ok(publicUse('RETAIL; LIBRARY, PUBLIC')); for (const z of ['SCHOOL, PUBLIC CHARTER', 'ASSEMBLY HALL, AUDITORIUM OR PUBLIC HALL', 'PUBLIC RECREATION & COMMUNITY CENTER', 'SCHOOL, PRIVATE', '']) assert.ok(!publicUse(z), z);
    const row = (z, o) => ({ PERMIT_NUMBER: 'CO1', ISSUE_DATE: Date.UTC(2026, 11, 12), ADDRESS: '40 WEXMOOR ST NW, WASHINGTON, DC 20001', TRADING_AS: 'WEXMOOR ELEMENTARY SCHOOL', PROPERTY_OWNER: o, APPROVED_BUILDING_CODE_USE: 'EDUCATIONAL - E', APPROVED_ZONING_USE: z, OCCUPIED_SQ_FOOTAGE: 40000 });
    for (const o of ['PERRIN OAKSTEAD', 'WEXMOOR SCHOOL HOLDINGS LLC']) { const l = dcCofo.map(row('SCHOOL, PUBLIC', o)); assert.equal(l.f.gov, true, o); assert.equal(l.f.ownerKind, 'public'); }
    const charter = dcCofo.map(row('SCHOOL, PUBLIC CHARTER', 'WEXMOOR SCHOOL HOLDINGS LLC')); assert.ok(!charter.f.gov); assert.notEqual(charter.f.ownerKind, 'public');
  });
  test('a public community center with tennis courts is an assembly space; a tennis club is not', () => { assert.deepEqual(certificateUse('TENNIS COURT INDOOR (WITH OUT SPECTATOR SEATING) - A-3', 'PUBLIC RECREATION & COMMUNITY CENTER'), { space: 'assembly' }); assert.deepEqual(certificateUse('TENNIS COURT INDOOR (WITH OUT SPECTATOR SEATING) - A-3', 'ATHLETIC CLUB'), { no: 'retail' }); });
  test('empty and punctuation-only address parts go', () => each([['.', ''], [' , ', ''], ['9 Wexmoor St, , ', '9 Wexmoor St'], ['1 Example Plaza, New York, NY 10007', '1 Example Plaza, New York, NY 10007'], [undefined, ''], ['Suite 4, ., Wexmoor', 'Suite 4, Wexmoor']], tidy));
  test('names in capitals: words in title case, initialisms and run-together names as published', () => each([['PSKR WEXMOOR LLC', 'PSKR Wexmoor LLC'], ['GLIMMERWOODMEDIA', 'Glimmerwoodmedia'], ['XBRWEXMOOR MEDIA LLC', 'XBRWEXMOOR Media LLC'], ['DKMT INC', 'DKMT Inc'], ['QUILLON MGMT LTD', 'Quillon Mgmt Ltd'], ['ARCH STREET PARTNERS', 'Arch Street Partners'], ['SCHWARTZ BUILDERS', 'Schwartz Builders'], ['NGUYEN DESIGN', 'Nguyen Design'], ['Pskr Wexmoor LLC', 'Pskr Wexmoor LLC'], ['GlimmerWood NYC LLC', 'GlimmerWood NYC LLC'], ['MCWEXMOOR LLC', 'McWexmoor LLC']], (s) => properName(s)));
  test('New York: the lot class decides what is a home, not the building type the filer gives', () => {
    const read = (bclass, building_type, o = {}) => nycFilings.map({ job_filing_number: 'M1-I1', filing_date: '2026-12-10T00:00:00.000', borough: 'Manhattan', house_no: '1', street_name: 'WEXMOOR ST', building_type, job_type: 'Alteration', owner_type: 'Corporation', owner_s_business_name: 'GLIMMERWOOD MEDIA LLC', job_description: 'INTERIOR RENOVATION', initial_cost: '800000', lotFacts: [bclass, 0, 1000, 0], ...o })._;
    assert.deepEqual([read('O4', '3 Family').home, read('O4', '3 Family').residential], [false, false], 'an office tower the filer called a house');
    for (const c of ['R5', 'R7', 'R8', 'RB', 'RC', 'R0']) assert.equal(read(c, 'Other').residential, false, c);
    for (const c of ['R4', 'R2', 'RM', 'D4', 'C0']) assert.equal(read(c, 'Other').residential, true, c);
    assert.equal(read('V0', '1 Family', { job_type: 'New Building' }).home, true, 'a new house on vacant land'); assert.equal(read('O4', '1 Family', { job_type: 'New Building' }).home, true, 'a new house where an office stood');
    assert.equal(read('A1', '1 Family').home, true); assert.equal(read('', '1 Family').home, true, 'no lot class: the filer is all there is');
  });
  test('certificate and Norfolk use codes', () => { assert.deepEqual(certificateUse('OFFICE - B', 'OFFICE'), { space: 'office' }); assert.deepEqual(certificateUse('OFFICE - B', 'RESTAURANT'), { no: 'food' }); assert.deepEqual(certificateUse('', ''), { no: 'none' }); assert.deepEqual(norfolkUse('A-3\tWorship;B\tBusiness Group'), { use: 'business' }); assert.deepEqual(norfolkUse('M\tMercantile'), { no: 'retail' }); assert.deepEqual(norfolkUse(undefined), {}); });
});

describe('what is kept', () => {
  test('an office with a conference room stays', () => assert.equal(why(lead()), null));
  const CASES = {
    'bad-date': () => why(lead({ date: '' })), old: () => why(lead({ date: '2026-10-01' })), 'outside-area': () => why(lead({ region: 'OH' })), withdrawn: () => why(lead({}, { status: 'Withdrawn' })),
    revision: () => why(lead({}, {}, { extension: true })), temporary: () => why(lead({}, {}, { certTemp: true })), competitor: () => why(lead({}, { owner: 'Larkspur Audio Visual Inc' })),
    'private-only': () => why(lead({ kind: 'occupancy' }, { stage: 'occupied' }, { text: '', use: 'office' })), 'home-small': () => why(lead({}, { valuation: 500000 }, { residential: true, home: true, bclass: 'A1', officeShare: 0, text: 'RENOVATION OF KITCHEN' })),
    'no-occupant': () => why(cert({ owner: '40 Wexmoor Owner LLC' })), 'other-use': () => why(cert({ tenant: 'Glimmerwood Transit', use: 'OFFICE - B; BUS DEPOT' })), common: () => reads('INTERIOR RENOVATION OF CORE RESTROOMS ON 5TH FLOOR'), lighting: () => reads('REPLACE CEILING TILES AND LIGHT FIXTURES ON FLOOR 12'), test: () => reads('TEST PERMIT'),
    apartments: () => why(lead({}, {}, { residential: true, multi: true, text: 'RENOVATE APARTMENT 4B KITCHEN' })), small: () => why(lead({}, {}, { smallSqft: true })), exterior: () => reads('FACADE REPAIR AND WINDOW REPLACEMENT'), systems: () => reads('REPLACE BOILER AND SPRINKLER PIPING'),
    food: () => reads('INTERIOR RENOVATION FOR NEW RESTAURANT', { _: { bclass: 'K4', officeShare: 0 } }), retail: () => reads('INTERIOR RENOVATION OF RETAIL STORE', { _: { bclass: 'K1', officeShare: 0 } }), clinic: () => reads('INTERIOR RENOVATION OF DENTAL CLINIC', { _: { bclass: '', officeShare: 0 } }),
    'no-space-evidence': () => reads('INTERIOR RENOVATION', { _: { bclass: '', officeShare: 0 } }), finished: () => why(lead({}, {}, { done: true })), closed: () => why(lead({ kind: 'bid', title: 'AUDIO VISUAL EQUIPMENT' }, { due: '2026-12-01' }, { title: 'AUDIO VISUAL EQUIPMENT', text: 'AUDIO VISUAL EQUIPMENT' })), 'not-av': () => why(lead({ kind: 'bid', title: 'ROAD SALT' }, { due: '2027-01-10' }, { title: 'ROAD SALT', text: 'ROAD SALT' })),
  };
  for (const [reason, go] of Object.entries(CASES)) test(`left out: ${reason}`, () => { assert.equal(go(), reason); assert.ok(DROP_TEXT[reason]); });
  test('every reason has a test and a sentence', () => assert.deepEqual(Object.keys(DROP_TEXT).filter((k) => !CASES[k]).sort(), ['merged', 'unreadable'])); // those two are counted by the collector
  test('restrooms, ducts, louvers and doors are no fit-out, whatever partitions they need', () => { for (const [t, want] of [['PARTITIONS AND CEILINGS TO ACCOMMODATE NEW SMOKE PURGE FANS', 'systems'], ['REMOVE EXISTING LOUVERS AND INFILL OPENINGS', 'exterior'], ['INTERIOR RENOVATION OF LOBBY', 'common'], ['LIGHTING CONTROLS UPGRADE ON ALL FLOORS', 'lighting'], ['NEW PARTITIONS, CEILINGS AND OFFICES ON FLOOR 12', null]]) assert.equal(reads(t), want, t); });
  test('a landlord on its own certificate is no occupant', () => { const l = cert({ tenant: '40 Wexmoor Street Owner LLC' }); assert.equal(why(l), 'no-occupant'); assert.equal(l.f.tenant, undefined); assert.equal(l.f.owner, '40 Wexmoor Street Owner LLC'); });
  test('the last day of the period is in, the day before it is out, and tomorrow is not a date yet', () => { assert.equal(why(lead({ date: '2026-11-16' })), null); assert.equal(why(lead({ date: '2026-11-15' })), 'old'); assert.equal(why(lead({ date: '2026-12-17' })), 'bad-date'); });
  test('a home keeps no description and no owner', async () => { const ws = workspace(), m = await mock(), r = await scan(ws, m); await m.close(); const h = r.lead('nyc-Q90000003'); assert.ok(h); assert.equal(h.f.scope, undefined); assert.equal(h.f.owner, undefined); assert.ok(!h.contacts.some((c) => /^owner/.test(c.roleKey))); });
});

describe('the same lead twice', () => {
  const two = (a, b) => combine([lead(...a), lead(...b)]);
  test('a filing and its permit are one lead, at the later stage, with both records', () => { const { leads, moved } = two([{ key: 'nyc:1' }, { permit: '1-I1' }], [{ key: 'nyc:1', source: 'nyc-permits' }, { permit: '1-GC', stage: 'permitted', valuation: 450000 }]); assert.equal(leads.length, 1); assert.equal(leads[0].f.stage, 'permitted'); assert.equal(leads[0].f.valuation, 450000); assert.equal(leads[0].f.also.length, 1); assert.deepEqual(moved, { 'nyc-filings': 1 }); });
  test('costs are never added up', () => { const { leads } = two([{ key: 'nj:1', source: 'nj-permits' }, { permit: 'a', valuation: 900000 }], [{ key: 'nj:1', source: 'nj-permits' }, { permit: 'b', valuation: 2000000 }]); assert.equal(leads.length, 1); assert.equal(leads[0].f.valuation, 2000000); assert.equal(leads[0].f.permitCount, 2); });
  test('two tenants or two suites at one address stay apart', () => { for (const [x, y] of [[{ floors: 'Suite 100' }, { floors: 'Suite 200' }], [{ tenant: 'Glimmerwood' }, { tenant: 'Haldervane' }]]) assert.equal(two([{ key: 'a', source: 'maryland-permits', region: 'MD' }, { permit: 'a', space: 'office', ...x }], [{ key: 'b', source: 'maryland-permits', region: 'MD' }, { permit: 'b', space: 'office', ...y }]).leads.length, 2); });
  test('the DC permit and certificate for one floor join; another floor does not', () => { const dc = { region: 'DC', city: 'Washington' }, p = (fl) => [{ ...dc, key: `p${fl}`, source: 'dc-permits' }, { permit: 'p', stage: 'permitted', floors: fl }], c = [{ ...dc, key: 'c', source: 'dc-cofo', kind: 'occupancy', date: '2026-12-12' }, { permit: 'c', stage: 'occupied', floors: 'Suite 801', tenant: 'Thistledown LLP' }]; const one = two(p('8th floor'), c).leads; assert.equal(one.length, 1); assert.equal(one[0].f.tenant, 'Thistledown LLP'); assert.equal(two(p('3rd floor'), c).leads.length, 2); });
  test('a new school and a building of one of its use groups on the same site are one job; unrelated uses stay apart', () => {
    const nor = (key, use, space, valuation) => [{ key, source: 'norfolk-permits', region: 'VA', city: 'Norfolk' }, { permit: key, space, valuation, work: 'new', use }];
    const school = nor('a', 'A-3, Worship/Exhibition/Gyms; A-4, Indoor Sporting; E, School up to grade 12', 'education', 9e6);
    assert.ok(nested({ f: { use: 'A-3, Gyms' } }, school[1] && { f: school[1] })); assert.ok(!nested({ f: { use: '' } }, { f: school[1] }));
    const { leads } = two(school, nor('b', 'A-3, Worship/Exhibition/Gyms', 'assembly', 4e5)); assert.equal(leads.length, 1); assert.equal(leads[0].f.valuation, 9e6); assert.equal(leads[0].f.permitCount, 2);
    assert.equal(two(nor('c', 'B, Business Group', 'office', 9e6), nor('d', 'M, Mercantile Display/Sales', 'retail', 4e5)).leads.length, 2);
    assert.equal(two(nor('e', 'B, Business Group', 'office', 9e6), nor('f', 'B, Business Group; M, Mercantile', 'retail', 4e5)).leads.length, 1, 'B is among B and M');
  });
  test('one employer at one address under two spellings', () => assert.equal(two([{ key: 'a' }, { permit: 'a', tenant: 'Glimmerwood Media LLC' }], [{ key: 'b', address: '40 Wexmoor St' }, { permit: 'b', tenant: 'GLIMMERWOOD MEDIA' }]).leads.length, 1));
  test('every company contact carries the key it is grouped by', async () => { const ws = workspace(), m = await mock(), r = await scan(ws, m); await m.close(); const all = r.data.leads.flatMap((l) => l.contacts).filter((c) => c.org); assert.ok(all.length > 10); for (const c of all) assert.equal(c.orgKey, orgKey(c.org)); assert.equal(orgKey('The Glimmerwood Media, LLC'), orgKey('GLIMMERWOOD MEDIA')); assert.ok(r.data.leads.flatMap((l) => l.contacts).filter((c) => !c.org).every((c) => !c.orgKey)); const cut = (id, role) => r.lead(id).contacts.find((c) => c.roleKey === role).cut; assert.equal(cut('nyc-M90000012', 'gc'), undefined, 'the license file gives the whole name'); assert.equal(cut('nyc-M90000012', 'architect'), true); assert.equal(cut('nyc-M90000002', 'gc'), undefined); assert.equal(cut('nyc-M90000008', 'owner'), true); });
  test('street spellings and units', () => { assert.equal(siteKey(lead()), siteKey(lead({ address: '40 WEXMOOR ST.' }))); assert.equal(siteKey(lead({ address: '' })), ''); assert.ok(sameUnit('Suite 801', '8th floor')); assert.ok(!sameUnit('', '')); });
});

// ------------------------------------------------------------ the second pass, on the real pull
const cert = (f, _) => lead({ kind: 'occupancy', region: 'DC', city: 'Washington' }, { stage: 'occupied', valuation: undefined, ...f }, { text: '', bclass: undefined, officeShare: undefined, use: 'office', ..._ });
const flat = (f, _, o) => lead(o, f, { residential: true, multi: true, upper: true, text: 'REMOVAL AND INSTALLATION OF PARTITIONS', ..._ });
const kind = (l) => { const { f } = classify(l); return [f.space, f.proof]; };
const points = (l) => Object.fromEntries(score(l).why.map((w) => [w.id, w.pts])), ids = (l, re) => Object.keys(points(l)).filter((k) => re.test(k));
const firms = (...list) => list.map(([roleKey, org, more]) => ({ roleKey, role: roleKey, org, ...more }));
// A lead with everything a record can show.
const best = (o = {}, f = {}) => ({ ...lead(), zip: '10000', age: 3, contacts: firms(['tenant', 'Glimmerwood Media LLC'], ['owner', 'Haldervane Realty LLC'], ['architect', 'Quillon Architects'], ['gc', 'Brindlewood Builders Inc', { phone: '(212) 555-7342' }]), ...o, f: { stage: 'permitted', space: 'office', proof: 'stated', av: ['sound system'], sizeBand: 'major', newTenant: true, tenant: 'Glimmerwood Media LLC', owner: 'Haldervane Realty LLC', ownerKind: 'company', ...f } });

describe('who owns the building', () => {
  test('a landlord that runs its buildings is a company; one named for its address, its building or its lease is a holding entity', () => {
    for (const [name, address, want] of [['GLIMMERWOOD REALTY LLC', '', 'company'], ['GLIMMERWOOD PROPERTIES LP', '', 'company'], ['WEXMOOR MANAGER LLC', '40 Wexmoor Street', 'company'], ['40 WEXMOOR OWNER LLC', '', 'holding'], ['WEXMOOR ASSOCIATES LLC', '40 Wexmoor Street', 'holding'],
      ['HALDERVANE PROPCO LLC', '', 'holding'], ['HALDERVANE LESSEE LLC', '', 'holding'], ['HALDERVANE SQUARE LLC', '', 'holding'], ['THISTLEDOWN TEACHERS RETIREMENT FUND', '', 'holding'], ['LARKSPUR UNION REAL ESTATE GMBH', '', 'company'], ['ALDERMOSS UNIVERSITY', '40 Aldermoss Street', 'institution']]) assert.equal(ownerKind(name, address), want, name);
  });
  test('a public body by its name, or by the owner type unless the name is a landlord\'s company', () => {
    for (const s of ['DISTRICT OF COLUMBIA', 'THE DISTRICT OF COLUMBIA GOVERNMENT', 'WEXMOOR BOARD OF EDUCATION', 'CITY OF WEXMOOR']) assert.equal(ownerKind(s), 'public', s);
    assert.equal(ownerKind('GLIMMERWOOD MEDIA LLC', '', { pub: true }), 'company'); assert.equal(ownerKind('HALDERVANE COMMUNITY SERVICES', '', { pub: true }), 'public'); assert.equal(ownerKind('HALDERVANE COMMUNITY SERVICES', '', { inst: true }), 'institution');
  });
  test('a law or accounting firm that owns its floors uses them; a landlord with the same legal form does not', () => { assert.ok(isFirmOwner('THISTLEDOWN & MARROWBY LLP')); assert.ok(!isFirmOwner('WEXMOOR ASSOCIATES LLP')); assert.ok(!isFirmOwner('GLIMMERWOOD MEDIA LLC')); });
  test('what the last good pull called a holding is read again by the rules of today', () => {
    const l = lead({ contacts: firms(['owner-holding', 'Glimmerwood Realty LLC']) }, { owner: 'Glimmerwood Realty LLC', ownerKind: 'holding' }); shape(classify(l)); assert.equal(l.f.ownerKind, 'company'); assert.equal(l.contacts[0].roleKey, 'owner'); assert.equal(points(l)['c-owner'], 5);
  });
});

describe('names in a description', () => {
  test('in brackets, after a floor, at the end of a DC description, or before "as per plans"', () => {
    for (const [t, r, want, county] of [['NEW PARTITIONS ON THE 9TH FLOOR (GLIMMERWOOD - BUILDOUT PHASE.) AS PER PLANS', 'NY', 'Glimmerwood'], ['FIT-OUT FOR THE 40TH & 43RD FLOOR (THISTLEDOWN & MARROWBY). NO CHANGE IN USE.', 'NY', 'Thistledown & Marrowby'], ['EXIT PASSAGEWAY FOR ALDERMOSS SCHOOL OF NURSING AS PER PLANS', 'NY', 'Aldermoss School of Nursing'],
      ['RENOVATION TO 4TH FLOOR OFFICE SPACE. 10,232 SQUARE FEET. 148 OCCUPANTS. GLIMMERWOOD ECONOMICS.', 'DC', 'Glimmerwood Economics'], ['ALTERATIONS TO SUITE 250 FOR ALDERMOSS AND ASSOCIATES TO INCLUDE MECHANICAL WORK', 'DC', 'Aldermoss and Associates'], ['GLIMMERWOOD USE AND OCCUPANCY', 'MD', 'Glimmerwood', 'GAIT']]) assert.equal(tenantInText(t, r, county), want, t);
  });
  test('brackets hold a kind of work or a place far more often than a name', () => { for (const t of ['NEW PARTITIONS ON THE 33RD FLOOR (PRE-BUILT) AS PER PLANS', 'NEW PARTITIONS ON THE 9TH FLOOR (ELEVATOR LOBBY & RESTROOMS.) AS PER PLANS', 'NEW PARTITIONS FOR LARGER MEETING AREA AS PER PLANS', 'NEW PARTITIONS (GROUP B) AND DOORS']) assert.equal(tenantInText(t, 'NY'), '', t); assert.equal(tenantInText('RENOVATION TO 7TH FLOOR FOR A SPEC SUITE. 2,322 SQUARE FEET.', 'DC'), ''); });
  test('two surnames are a firm and two given names are a couple', () => { assert.equal(tradeName('THISTLEDOWN & MARROWBY'), 'Thistledown & Marrowby'); assert.equal(tradeName('MARTIN & MARROWBY'), 'Martin & Marrowby', 'a surname that is also a given name'); assert.equal(tradeName('PAT & SAM'), null); });
});

describe('what the space is', () => {
  test('AV and rooms are read from the description', () => {
    const { f } = classify(lead({}, {}, { text: 'AUDITORIUM UPGRADE WITH NEW SOUND SYSTEM, AV EQUIPMENT AND STAGE LIGHTING', bclass: 'W1', officeShare: 0 })); assert.deepEqual(f.av, ['AV equipment', 'sound system', 'stage lighting']); assert.deepEqual(f.rooms, ['auditorium']); assert.equal(f.space, 'education');
    for (const t of ['NEW PARTITIONS AT 200 5 AV', 'ELEVATOR WITH A/V MONITORING', 'INTERIOR RENOVATION OF OFFICE']) assert.deepEqual(avIn(` ${t} `), [], t);
    assert.equal(why(lead({}, {}, { text: 'REPLACE CEILING AND LIGHTS AND INSTALL NEW PROJECTION SYSTEM' })), null, 'AV in the scope keeps a record that would go as a ceiling swap');
  });
  test('an office condominium is not an apartment building, and its shops are on the lowest floors', () => {
    assert.equal(why(flat({}, { bclass: 'RB', officeShare: 0.01 })), null); assert.deepEqual(kind(flat({}, { bclass: 'RB', officeShare: 0.01 })), ['office', 'class']);
    assert.deepEqual(kind(flat({ floors: 'Floors 28 to 29' }, { bclass: 'RC', officeShare: 0.3 })), ['office', 'class']); assert.deepEqual(kind(flat({ floors: 'Floor 3' }, { bclass: 'RC', officeShare: 0.3 })), ['office', 'thin']);
    assert.equal(why(flat({}, { bclass: 'RM', officeShare: 0.01 })), 'apartments'); assert.equal(why(flat({ units: 40 }, { bclass: 'RB', officeShare: 0.01 })), 'apartments', 'a lot with homes on it stays one');
  });
  test('a church, or a tenant in a mostly office building, is not apartment work', () => { assert.deepEqual(kind(flat({}, { bclass: 'D1', officeShare: 0, text: 'RENOVATION OF CHURCH SANCTUARY' })), ['worship', 'thin']); assert.deepEqual(kind(flat({}, { bclass: 'RM', officeShare: 0.6, upper: false, text: 'INTERIOR TENANT RENOVATION WITH NEW PARTITIONS' })), ['office', 'thin']); });
  test('how well the record shows it: stated, by class only, or on one weak sign', () => {
    for (const [f, _, want] of [[{}, { text: 'RENOVATION OF EXISTING OFFICE, NEW PARTITIONS', upper: true }, ['office', 'stated']], [{}, { text: 'GENERAL CONSTRUCTION AS PER PLANS', upper: true }, ['office', 'class']], [{}, { text: 'GENERAL CONSTRUCTION AS PER PLANS' }, ['office', 'thin']], [{}, { text: 'INTERIOR TENANT FIT-OUT', bclass: '', officeShare: 0, upper: true }, ['office', 'thin']], [{}, { text: 'RENOVATION OF OFFICE SUITE', bclass: 'K1', officeShare: 0 }, ['office', 'thin']]]) assert.deepEqual(kind(lead({}, f, _)), want, _.text);
  });
  test('the owner\'s name is evidence when nothing else is, but not for a suite let to somebody else', () => {
    const own = (owner, text) => kind(lead({}, { owner, ownerKind: 'institution' }, { text, bclass: '', officeShare: 0 }));
    assert.deepEqual(own('Aldermoss University', 'INTERIOR RENOVATION WITH NEW PARTITIONS'), ['education', 'class']); assert.deepEqual(own('Wexmoor Museum', 'INTERIOR RENOVATION WITH NEW PARTITIONS'), ['assembly', 'class']); assert.deepEqual(own('Larkspur Carpenters Union', 'INTERIOR RENOVATION WITH NEW PARTITIONS'), ['office', 'thin']);
    assert.deepEqual(own('Aldermoss University', 'INTERIOR RENOVATION OF SUITE 250 WITH NEW PARTITIONS'), ['unstated', undefined]); assert.deepEqual(own('Larkspur Cemetery Association', 'NEW DOORS AND PARTITIONS IN STONE BUILDING'), ['unstated', undefined]);
    assert.deepEqual(kind(lead({}, { owner: 'Aldermoss Country School', ownerKind: 'institution' }, { text: 'CONSTRUCTION OF NEW EDUCATIONAL BUILDING', bclass: 'W3', officeShare: 0, isNew: true })), ['education', 'stated']);
  });
  test('"no change in use, egress, or occupancy" is no conversion, with or without commas', () => { for (const t of ['NO CHANGE IN USE, EGRESS, OR OCCUPANCY', 'NO CHANGES IN USE, OCCUPANCY OR EGRESS', 'WITHOUT CHANGE OF USE AND OCCUPANCY', 'NO CHANGE IN USE, OCCUPANCY, EGRESS, OR ENLARGEMENT OF BUILDING']) assert.equal(classify(lead({}, {}, { text: `NEW OFFICE PARTITIONS. ${t}.` })).f.work, 'alteration', t); });
  test('a conversion is what the space becomes; one that names no new use earns no Fit point and stays only from $5 million', () => {
    assert.deepEqual(kind(lead({}, {}, { text: 'CONVERT MEDICAL OFFICE TO SCHOOL', bclass: 'K1', officeShare: 0 })), ['education', 'thin']); assert.equal(reads('CONVERSION OF GARAGE AND ACCESSORY OFFICE TO INDOOR CLIMBING FACILITY', { _: { bclass: 'F9', officeShare: 0.2 } }), 'retail');
    const t = 'INTERIOR RENOVATION AND CHANGE IN USE AND OCCUPANCY OF THE CONCOURSE', big = lead({}, { valuation: 7e6, floors: 'Cellar, floor 1' }, { text: t }); assert.equal(why(big), null); assert.deepEqual(ids(big, /^fit/), []); assert.equal(reads(t, { f: { valuation: 2e6, floors: 'Cellar, floor 1' } }), 'no-space-evidence');
  });
  test('an expansion of a school is an addition, a roof in a list of floors is no roof work, and a duct is no warehouse', () => {
    assert.equal(reads('VERTICAL EXPANSION OF THE ALDERMOSS SCHOOL AND RELOCATION OF THE EGRESS STAIR', { _: { bclass: 'W3', officeShare: 0 } }), null); assert.equal(reads('CHANGE OF USE ON FLOORS SUBCELLAR, 1-9, ROOF AND MINOR CONSTRUCTION WORK', { f: { owner: 'Aldermoss University', ownerKind: 'institution' }, _: { bclass: 'RC' } }), null);
    assert.equal(reads('NEW LAB AND OFFICES, MEP DISTRIBUTION, EXISTING WAREHOUSE TO REMAIN'), null); assert.equal(reads('NEW PARTITIONS FOR DISTRIBUTION CENTER', { _: { bclass: 'E1', officeShare: 0 } }), 'other-use');
    const md = { lead: { region: 'MD' }, f: { valuation: 4e6 }, _: { bclass: undefined, officeShare: undefined } }; assert.equal(reads('NEW COMPLETE BUILDING: COMMUNITY CLUBHOUSE WITH OFFICE, LOUNGE AND YOGA ROOM', md), null); assert.equal(reads('TENANT FIT-OUT OF OFFICE SUITE FOR YOGA STUDIO', md), 'retail');
  });
  test('a work area as big as the whole building on the lot is the building area, unless the building is new', () => {
    const row = (jt, sqft, area) => ({ job_filing_number: 'M00000001-I1', filing_date: '2026-12-10T00:00:00.000', job_type: jt, total_construction_floor_area: String(sqft), initial_cost: '900000', house_no: '40', street_name: 'WEXMOOR STREET', borough: 'MANHATTAN', job_description: 'INTERIOR RENOVATION OF OFFICE', lotFacts: ['O4', area, area, 0] });
    const of = (r) => { const l = nycFilings.map(r); return [l.f.sqft, l.f.sqftOf]; };
    assert.deepEqual(of(row('Alteration', 2100000, 34000)), [2100000, 'building']); assert.deepEqual(of(row('Alteration', 95000, 100000)), [95000, 'building']);
    assert.deepEqual(of(row('Alteration', 20000, 100000)), [20000, 'work']); assert.deepEqual(of(row('New Building', 120000, 8000)), [120000, 'work']); assert.deepEqual(of({ ...row('Alteration', 20000, 0), lotFacts: null }), [20000, 'work']);
  });
  test('every floor the text names', () => { for (const [t, want] of [['INTERIOR RENOVATION TO 7TH, 8TH & 9TH FLOORS. 7TH FLOOR: 35,713.', 'Floors 7 to 9'], ['WORK ON FLOORS 7 THROUGH 9', 'Floors 7 to 9'], ['2ND FL AND 7TH-9TH FLOORS', 'Floors 2 and 7 to 9'], ['NEW PARTITIONS ON THE 9TH FLOOR', '9th floor'], ['2ND FLOOR, 14TH FLOOR AND 21ST FLOOR', 'Floors 2, 14 and 21'], ['RELOCATE 12 DESKS', ''], ['SUITE 801 ON 8TH FLOOR', 'Suite 801']]) assert.equal(floorsInText(t), want, t);
    assert.ok(sameUnit('Floors 7 to 9', '8th floor')); assert.ok(sameUnit('Suite 801', 'Floors 7 to 9')); assert.ok(!sameUnit('Floors 2 and 7 to 9', '3rd floor'));
  });
  test('several floors with an area each are added up', () => assert.equal(areaInText('7TH FLOOR: 12,500. 8TH FLOOR: 11,400.'), 23900));
  test('a certificate\'s name that reads like a clinic or a shop is marked, and nothing more', () => { const l = cert({ tenant: 'Glimmerwood Therapy Group', use: 'OFFICE - B' }); assert.equal(why(l), null); assert.equal(points(l)['fit-name'], -12); assert.equal(points(l)['fit-full'], 17); assert.equal(points(cert({ tenant: 'Glimmerwood Economics', use: 'OFFICE - B' }))['fit-name'], undefined); });
  test('a city\'s community centre is an assembly space, whatever is played in it', () => { const l = cert({ tenant: 'Wexmoor Parks Trust Inc', use: 'TENNIS COURT INDOOR - A-3; PUBLIC RECREATION & COMMUNITY CENTER' }, { use: '', codeNo: 'retail' }); assert.equal(why(l), null); assert.equal(l.f.space, 'assembly'); });
});

describe('how big the job is', () => {
  const band = (f, _) => { const l = classify(lead({}, f, _)); return [l.f.sizeBand, l.f.sizeBasis]; };
  test('under $1 million the smaller of cost and area, from $1 million the cost', () => { assert.deepEqual(band({ valuation: 4e5, sqft: 1200, sqftOf: 'work' }), ['small', 'area']); assert.deepEqual(band({ valuation: 4e5, sqft: 12000, sqftOf: 'work' }), ['mid', 'cost']); assert.deepEqual(band({ valuation: 1.2e6, sqft: 1200, sqftOf: 'work' }), ['large', 'cost']); });
  test('a public school job by its area, at any cost, and one numbered room is small', () => { const _ = { text: 'RENOVATION OF CLASSROOMS', bclass: 'W1', officeShare: 0 }; assert.deepEqual(band({ valuation: 1.4e6, sqft: 900, sqftOf: 'work', gov: true }, _), ['small', 'area']); for (const t of ['RENOVATION OF CLASSROOM 214', 'CONVERT STORAGE ROOM #16 INTO CLASSROOM']) assert.equal(band({ valuation: 3e6 }, { ..._, text: t })[0], 'small', t); });
  test('a demolition by its area, because its cost is not the cost of what follows', () => assert.deepEqual(band({ valuation: 2e5, sqft: 60000, sqftOf: 'work' }, { text: 'INTERIOR DEMOLITION OF OFFICE SPACE' }), ['major', 'area']));
  test('a room changed inside a school is no new use of the building', () => { const l = classify(lead({}, {}, { text: 'CONVERSION OF SCIENCE PREP ROOM INTO A NEW CLASSROOM', bclass: 'W1', officeShare: 0 })); assert.equal(l.f.work, 'alteration'); assert.equal(l.f.newTenant, undefined); });
});

describe('homes and apartment buildings', () => {
  const home = (contacts, f) => lead({ contacts }, { valuation: 2e6, ...f }, { residential: true, home: true, bclass: 'A1', officeShare: 0, text: '' }), flats = (f, text) => lead({ contacts: firms(['owner', 'Haldervane Development LLC']) }, { units: 120, ...f }, { residential: true, multi: true, isNew: true, bclass: 'D6', officeShare: 0, text });
  test('a home stays when a design or building firm is named, earns 2 Fit points and never outranks an office with the same firms', () => {
    assert.equal(why(home([])), 'private-only'); assert.equal(why(home(firms(['owner', 'Haldervane Holdings LLC']))), 'private-only', 'an owner\'s company may be the homeowner'); const h = home(firms(['architect', 'Quillon Architects'])); assert.equal(why(h), null); assert.deepEqual(ids(h, /^fit/), ['fit-home']); assert.equal(points(h)['fit-home'], 2);
    const o = lead({ contacts: firms(['architect', 'Quillon Architects']) }, { valuation: 2e6 }, { text: 'GENERAL CONSTRUCTION AS PER PLANS', upper: true }); classify(o); assert.ok(score(o).score > score(h).score);
  });
  test('a new apartment building earns Fit points only for shared rooms it names', () => { const a = flats({}, 'NEW 12 STORY BUILDING'), b = flats({}, 'NEW 12 STORY BUILDING WITH AMENITY LOUNGE'); assert.equal(why(a), null); assert.equal(why(b), null); assert.deepEqual(ids(a, /^fit/), []); assert.deepEqual(ids(b, /^fit/), ['fit-partial']); assert.equal(why(flats({ units: 40 }, 'NEW 5 STORY BUILDING')), 'apartments'); });
});

describe('one project, several New York permits', () => {
  const team = (arch, gc, own) => firms(['architect', arch], ['gc', gc], ['owner', own]), A = 'Quillon Architects', G = 'Brindlewood Builders Inc', O = 'Haldervane Realty LLC';
  const job = (key, contacts, f = {}, o = {}) => lead({ key, contacts, source: 'nyc-permits', ...o }, { permit: key, stage: 'permitted', floors: 'Floor 5', scope: `Work of ${key}. No change in use.`, ...f });
  test('two of the three firms at one address: one lead, the dearer permit first, the other one quoted under it', () => {
    const { leads } = combine([job('a', team(A, G, O), { valuation: 9e5 }), job('b', team(A, G, 'Larkspur Capital LLC'), { valuation: 2e6, floors: 'Floor 9' })]); assert.equal(leads.length, 1); assert.equal(leads[0].key, 'b'); assert.equal(leads[0].f.valuation, 2e6, 'costs are not added'); assert.equal(leads[0].f.also[0].note, 'same project team. floor 5: Work of a'); assert.equal(leads[0].f.permitCount, 2);
  });
  test('never when two tenants are named, and not for one firm on two floors', () => { assert.equal(combine([job('a', team(A, G, O), { tenant: 'Glimmerwood' }), job('b', team(A, G, O), { tenant: 'Thistledown', floors: 'Floor 9' })]).leads.length, 2); assert.equal(combine([job('a', team(A, G, O)), job('b', team(A, 'Marrowby Contracting', 'Larkspur Capital LLC'), { floors: 'Floor 9' })]).leads.length, 2); });
  test('the same designer on the same floor is one project', () => assert.equal(combine([job('a', team(A, G, O), { floors: 'Floors 4 to 6' }), job('b', team(A, 'Marrowby Contracting', 'Larkspur Capital LLC'))]).leads.length, 1));
  test('next door needs all three firms; one tenant with one designer is one project wherever it is', () => {
    const next = { address: '44 Wexmoor Street' }; assert.equal(combine([job('a', team(A, G, O)), job('b', team(A, G, O), {}, next)]).leads.length, 1); assert.equal(combine([job('a', team(A, G, O)), job('b', team(A, G, 'Larkspur Capital LLC'), { floors: 'Floor 9' }, next)]).leads.length, 2);
    assert.equal(combine([job('a', team(A, G, O), { tenant: 'Glimmerwood Media LLC' }), job('b', team(A, 'Marrowby Contracting', 'Larkspur Capital LLC'), { tenant: 'GLIMMERWOOD MEDIA', floors: 'Floor 9' }, { address: '9 Pellgrove Avenue' })]).leads.length, 1);
  });
  test('a build leads the demolition that came before it, and a contractor taken from it says so', () => {
    for (const [floors, note] of [['Floor 5', 'Named on the demolition permit for this space'], ['Floors 5 to 6', 'Named on the other permit for this project']]) { const { leads } = combine([job('d', firms(['architect', A], ['gc', G]), { demoOnly: true, valuation: 3e6, floors }), job('b', firms(['architect', A]), { valuation: 1e6 })]); assert.equal(leads.length, 1, floors); assert.equal(leads[0].key, 'b'); assert.equal(leads[0].contacts.find((c) => c.roleKey === 'gc').note, note); }
  });
  test('a feed that names nobody: one cost on two permits at one site is one job, two costs for two kinds of space are two', () => { const md = (key, f) => lead({ key, source: 'maryland-permits', region: 'MD' }, { permit: key, ...f }); assert.equal(combine([md('a', { space: 'lab', valuation: 1.6e6 }), md('b', { space: 'business', valuation: 1.6e6 })]).leads.length, 1); assert.equal(combine([md('a', { space: 'lab', valuation: 1.6e6 }), md('b', { space: 'business', valuation: 9e5 })]).leads.length, 2); });
});

describe('points', () => {
  const groups = (l) => { const g = {}; for (const r of RULES) if (r[4](l)) g[r[1]] = (g[r[1]] || 0) + r[3]; return g; };
  test('the groups add up to 100, and no rule carries a lead far', () => { assert.deepEqual(groups(best()), { Timing: 18, Event: 16, Fit: 24, Size: 14, Contact: 28 }); assert.equal(score(best()).score, 100); assert.ok(RULES.every((r) => r[3] <= 24)); });
  test('no company to reach, no A; no sign of the space, no A', () => {
    const none = { tenant: undefined, owner: undefined, ownerKind: 'unknown' }; assert.equal(score(best({ contacts: [] }, none)).grade, 'B'); assert.equal(score(best({ contacts: firms(['facility', 'Aldermoss School']) }, none)).grade, 'B'); assert.equal(score(best({}, { av: undefined, space: 'unstated', proof: undefined, tenant: undefined })).grade, 'B');
  });
  test('one step of the Fit ladder for each lead, from AV named down to a home', () => {
    const at = (f, o) => { const p = points(best(o, { av: undefined, ...f })), k = Object.keys(p).filter((x) => /^fit-/.test(x)); assert.equal(k.length, 1, JSON.stringify(f)); return [k[0], p[k[0]]]; };
    assert.deepEqual([{ av: ['sound system'], rooms: ['auditorium'] }, { rooms: ['boardroom'] }, {}, { proof: 'class' }, { space: 'health', rooms: ['conference room'] }, { proof: 'thin' }, { space: 'business' }, { space: 'hotel' }].map((f) => at(f)), [['fit-av', 24], ['fit-room', 21], ['fit-full', 17], ['fit-class', 15], ['fit-part-room', 15], ['fit-words', 12], ['fit-business', 10], ['fit-partial', 8]]);
    assert.deepEqual(at({ space: 'home' }, { kind: 'residential' }), ['fit-home', 2]);
  });
  test('a classroom, a lounge or shared desks say what the space is and earn no room points', () => { for (const r of ['classroom', 'amenity lounge', 'co-working space']) assert.deepEqual(ids(best({}, { av: undefined, rooms: [r] }), /^fit/), ['fit-full'], r); assert.deepEqual(avRooms(['classroom', 'lecture hall']), ['lecture hall']); });
  test('demolition is its own stage, and the AV or the rooms it takes out earn nothing', () => { const l = best({}, { demoOnly: true, newTenant: undefined, rooms: ['auditorium'] }); assert.deepEqual(ids(l, /^ev/), ['ev-demo']); assert.deepEqual(ids(l, /^fit/), ['fit-full']); });
  test('a big job stays fresh for a month, a small one for two weeks', () => { for (const [age, sizeBand, id, pts] of [[14, 'small', 't-14', 18], [15, 'large', 't-30-big', 18], [15, 'mid', 't-30', 14], [31, 'large', 't-60-big', 14], [31, 'mid', 't-60', 8], [61, 'major', 't-120-big', 8], [61, 'large', 't-120', 3]]) { const l = best({ age }, { sizeBand }); assert.deepEqual(ids(l, /^t-/), [id], `${age} ${sizeBand}`); assert.equal(points(l)[id], pts); } });
  test('the tenant counts most, and the landlord only while no tenant is named', () => {
    assert.deepEqual(ids(best(), /^c-(tenant|owner|user)/), ['c-tenant']); assert.equal(points(best())['c-tenant'], 13); assert.equal(points(best({}, { tenant: undefined }))['c-owner'], 5); assert.deepEqual(ids(best({}, { tenant: undefined, ownerKind: 'holding' }), /^c-(tenant|owner|user)/), []); assert.deepEqual(ids(best({}, { tenant: undefined, owner: 'Aldermoss Church', ownerKind: 'institution', space: 'worship' }), /^c-(tenant|owner|user)/), ['c-user']); assert.deepEqual(ids(best({}, { tenant: undefined, owner: 'Thistledown & Marrowby LLP' }), /^c-(tenant|owner|user)/), ['c-user']);
    assert.deepEqual(ids(best({}, { tenant: undefined, owner: 'Aldermoss University', ownerKind: 'institution' }), /^c-(tenant|owner|user)/), ['c-owner'], 'a university\'s office tower has tenants'); assert.deepEqual(ids(best({}, { ownerKind: 'holding' }), /^c-(tenant|owner|user)/), ['c-tenant']);
  });
  test('a shortened name earns about half, and a public body as the tenant nothing', () => { assert.equal(points(best({}, { tenantBasis: 'certificate-short' }))['c-tenant-short'], 6); assert.deepEqual(ids(best({}, { tenant: 'City of Wexmoor' }), /^c-tenant/), []); });
  test('what each stage, size, contact and bid deadline is worth', () => {
    const bid = (f, o) => best({ kind: 'bid', type: 'Public bid for AV', links: ['x'], ...o }, f), none = { tenant: undefined };
    for (const [l, id, pts] of [[best(), 'ev-permit', 13], [best({}, { stage: 'filed' }), 'ev-filed', 11], [best({}, { demoOnly: true }), 'ev-demo', 5], [best(), 'ev-new', 3], [best({ kind: 'occupancy' }), 'ev-occupancy', 8], [best({}, { prebuilt: true, ...none }), 'ev-prebuilt', -4], [best({}, { prebuilt: true }), 'ev-prebuilt', undefined],
      [best(), 'size-major', 14], [best({}, { sizeBand: 'large' }), 'size-large', 11], [best({}, { sizeBand: 'mid' }), 'size-mid', 7], [best(), 'c-design', 5], [best(), 'c-gc', 5], [best(), 'c-phone', 3], [best(), 'c-mail', 2], [best({ contacts: firms(['facility', 'Aldermoss School']) }), 'c-facility', 2], [best({ contacts: firms(['facility', 'Aldermoss School']) }), 'c-mail', undefined],
      [bid({ dueIn: 7 }), 't-due-7', 18], [bid({ dueIn: 6 }), 't-due-3', 10], [bid({ dueIn: 3 }), 't-due-3', 10], [bid({ dueIn: 2 }), 't-due-soon', 3], [bid({ dueIn: 9 }, { contacts: firms(['buyer', 'Wexmoor Purchasing', { email: 'bids@example.com' }]) }), 'c-buyer', 17], [bid({ dueIn: 9 }), 'c-agency', 5], [bid({ dueIn: 9 }, { type: 'Public building bid' }), 'ev-bid-building', 8], [bid({ dueIn: 9 }), 'ev-bid-av', 16]]) assert.equal(points(l)[id], pts, id);
    assert.deepEqual(ids(best({}, { sizeBand: 'small' }), /^size/), []); assert.equal(ids(bid({ dueIn: 9 }), /^t-/).length, 1);
  });
  test('a bid for AV, a bid with AV in its text, a building bid, and one for restrooms', () => {
    const bid = (title, text = title) => lead({ kind: 'bid', title, links: ['x'] }, { due: '2027-01-10', dueIn: 25 }, { title, text }), got = (l) => [why(l), ...ids(l, /^(ev|fit)/)];
    assert.deepEqual(got(bid('AUDIO VISUAL SYSTEM FOR ALDERMOSS LIBRARY')), [null, 'ev-bid-av', 'fit-av']); assert.deepEqual(got(bid('ALDERMOSS EXHIBITION RFP', 'ALDERMOSS EXHIBITION RFP. THE WORK INCLUDES AN AUDIO VISUAL SYSTEM')), [null, 'ev-bid-av', 'fit-av-part']); assert.deepEqual(got(bid('ALDERMOSS LIBRARY RENOVATION')), [null, 'ev-bid-building', 'fit-room-project']); assert.equal(why(bid('ALDERMOSS LIBRARY RESTROOM RENOVATION')), 'common');
  });
  test('AV named only far down a long notice: listed and shown in the scope, scored as a wider bid', () => {
    const text = 'ALDERMOSS PARK EXHIBITION RFP. ' + 'THE PARK SEEKS A FIRM TO BUILD THE FIRST FLOOR GALLERY OF ITS NEW LEARNING CENTER FOR VISITING CLASSES. '.repeat(6) + 'THE GALLERY WILL INCLUDE CASEWORK, HANDS-ON INTERACTIVES, AV/MEDIA AND LIGHTING. BIDS ARE DUE IN JANUARY.';
    const l = lead({ kind: 'bid', title: 'ALDERMOSS PARK EXHIBITION RFP', links: ['x'] }, { due: '2027-01-10', dueIn: 25 }, { title: 'ALDERMOSS PARK EXHIBITION RFP', text });
    assert.equal(why(l), null); assert.deepEqual(l.f.av, ['AV equipment']); assert.equal(l.f.avInText, true); assert.deepEqual(ids(l, /^(ev|fit)/), ['ev-bid-av', 'fit-av-part']);
    assert.ok(l.f.scope.length <= 400, l.f.scope.length); assert.match(l.f.scope, /\.\.\. The gallery will include casework, hands-on interactives, AV\/media and lighting\.$/i);
    const short = lead({ kind: 'bid', title: 'AUDIO VISUAL SYSTEM', links: ['x'] }, { due: '2027-01-10', dueIn: 25 }, { title: 'AUDIO VISUAL SYSTEM', text: 'AUDIO VISUAL SYSTEM' }); why(short); assert.equal(short.f.avInText, undefined); assert.ok(ids(short, /^fit/).includes('fit-av'));
  });
});

describe('points and the page', () => {
  test('rules have one id each, and every grade band is reachable', () => { assert.equal(new Set(RULES.map((r) => r[0])).size, RULES.length); assert.deepEqual(GRADES.map((g) => g[0]), ['A', 'B', 'C', 'D']); });
  test('queries must name their columns', async () => { await assert.rejects(socrata({}, 'x', 'y', { select: '*' })); await assert.rejects(arcgis({}, 'x', { outFields: '*' })); });
  test('the preview and the locked page get both brands\' logos, not the .webp copies', async () => {
    const ws = workspace(), m = await mock(); await scan(ws, m); await m.close(); writeFileSync(join(ws, 'web/logo-extra.webp'), 'x');
    assert.equal((await run(ws, 'build.mjs', ['--preview'])).code, 0); const b = await run(ws, 'build.mjs', [], { SITE_PASSWORD: 'test-password-for-state' }); assert.equal(b.code, 0, b.out);
    for (const d of ['data', 'docs']) { for (const f of ['logo-profound.svg', 'logo-profound-color.svg', 'logo-profound-icon.svg', 'logo-chestersprings.png']) assert.ok(existsSync(join(ws, d, f)), `${d}/${f}`); assert.ok(!existsSync(join(ws, d, 'logo-extra.webp'))); }
  });
  test('the job: both scans a day, the keys by name, no date passed in, a page check with a floor', () => {
    const y = readFileSync(join(ROOT, '.github/workflows/refresh.yml'), 'utf8'); assert.equal((y.match(/- cron:/g) || []).length, 2); assert.match(y, /SAM_API_KEY: \$\{\{ secrets\.SAM_API_KEY \}\}/); const min = /verify-page\.mjs --min "\$VERIFY_MIN"/.test(y) && +/VERIFY_MIN: '?(\d+)/.exec(y)[1]; assert.ok(min >= 100, 'a thin page must not publish'); assert.ok(!/--as-of/.test(y));
    assert.ok(!/pages: write/.test(y), 'the push starts the deploy'); for (const s of [y, readFileSync(join(ROOT, 'scripts/publish.sh'), 'utf8')]) { assert.match(s, /git add docs\/$/m, 'logos, robots.txt and .nojekyll too'); assert.ok(!/git add docs\/index\.html/.test(s)); }
    assert.match(readFileSync(join(ROOT, 'scripts/verify-page.mjs'), 'utf8'), /readFile\('docs\/index\.html'/);
  });
});
