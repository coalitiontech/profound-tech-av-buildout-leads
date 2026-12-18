// A stand-in for every host the collector reads, for the tests. LEADGEN_MOCK points the collector
// here, with the real host as the first path part. Every company, street and person is invented;
// the field names and the odd shapes are the ones the real hosts use.
import { createServer } from 'node:http';
import { spawn } from 'node:child_process';
import { mkdtempSync, cpSync, readFileSync, readdirSync, statSync, writeFileSync, existsSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';

export const ROOT = fileURLToPath(new URL('../', import.meta.url));
export const NOW = '2026-12-16T12:00:00Z', PW = 'test-password-for-state';
// Every organization in the mock answers: none may reach a log. And one surname that stands for
// every private person: it may reach no file at all.
export const NAMES = ['Glimmerwood', 'Haldervane', 'Brindlewood', 'Thistledown', 'Fernwhistle', 'Aldermoss', 'Larkspur', 'Wexmoor', 'Pellgrove', 'Vantmoor', 'Quillon', 'Emberridge', 'Marrowby'];
export const PRIVATE = /secretman/i;

const at = (d) => `${d}T00:00:00.000`, ms = (d) => Date.parse(`${d}T05:00:00Z`);
// ------------------------------------------------------------ New York City
const filing = (n, o) => ({ job_filing_number: `${n}-I1`, filing_status: 'Pending Plan Examiner Assignment', house_no: '40', street_name: 'WEXMOOR   STREET', borough: 'Manhattan', block: '1', lot: '1', bbl: '1000010001', work_on_floor: 'Floor Number(s) 012 through 012', applicant_professional_title: 'RA', applicant_business_name: 'HALDERVANE ARCHITECTS PLLC', applicant_last_name: 'SECRETMAN', owner_type: 'Corporation', owner_s_business_name: 'GLIMMERWOOD MEDIA LLC', owner_last_name: 'SECRETMAN', initial_cost: '400000', total_construction_floor_area: '8000', building_type: 'Other', filing_date: at('2026-12-10'), job_type: 'Alteration', job_description: 'INTERIOR RENOVATION OF OFFICE WITH NEW CONFERENCE ROOM AND PARTITIONS. NO CHANGE IN USE, EGRESS OR OCCUPANCY.', latitude: '40.71', longitude: '-74.01', postcode: '10004', ...o });
export const FILINGS = [
  filing('M90000001', {}),
  filing('M90000002', { house_no: '50', filing_status: 'Permit Entire', filing_date: at('2026-11-20') }),
  filing('Q90000003', { house_no: '7', street_name: 'LARKHOLLOW LANE', borough: 'Queens', bbl: '4000010003', block: '1', lot: '3', building_type: '1 Family', initial_cost: '900000', owner_type: 'Individual', owner_s_business_name: 'SECRETMAN HOUSE LLC', job_description: 'RENOVATION OF THE SECRETMAN FAMILY HOME', work_on_floor: 'Floor Number(s) 1, Floor Number(s) 2' }),
  // An office tower that the filer called a three-family house.
  filing('M90000009', { house_no: '92', building_type: '3 Family', existing_stories: '28', job_description: 'INTERIOR RENOVATION OF OFFICE FLOOR 24 WITH NEW PARTITIONS', work_on_floor: 'Floor Number(s) 024' }),
  filing('M90000004', { house_no: '60', applicant_business_name: 'PAT SECRETMAN ARCHITECT', owner_type: 'Individual', owner_s_business_name: 'PAT SECRETMAN' }),
  filing('B90000005', { house_no: '70', borough: 'Brooklyn', bbl: '3000010005', block: '1', lot: '5', job_type: 'New Building', initial_cost: '0', proposed_dwelling_units: '120', owner_s_business_name: 'PELLGROVE DEVELOPMENT LLC', job_description: 'NEW 12 STORY RESIDENTIAL BUILDING', work_on_floor: '' }),
  filing('M90000006', { house_no: '80', job_description: 'FACADE REPAIR AND WINDOW REPLACEMENT', work_on_floor: 'Facade' }),
  // Two letters for an owner, and a floor field cut at 100 characters.
  filing('M90000007', { house_no: '90', owner_s_business_name: 'XY', work_on_floor: 'Cellar, Floor Number(s) 001 through 001, Floor Number(s) 002 through 002, Floor Number(s) 003 throug' }),
  // An owner's name cut at 35 characters.
  filing('M90000008', { house_no: '91', owner_type: 'Non-Profit', owner_s_business_name: 'SOCIETY OF THE EMBERRIDGE LANTERN O' })];
const permit = (n, o) => ({ job_filing_number: `${n}-I1`, work_permit: `${n}-I1-GC`, house_no: '50', street_name: 'WEXMOOR STREET', borough: 'Manhattan', block: '1', lot: '1', bbl: '1000010001', work_on_floor: 'Floor Number(s) 012 through 012', permittee_s_license_type: 'GC', applicant_license: '990002', applicant_business_name: 'BRINDLEWOOD BUILDERS INC', applicant_last_name: 'SECRETMAN', applicant_business_address: '9 LARKHOLLOW DRIVE', issued_date: at('2026-12-10'), job_description: 'INTERIOR FIT-OUT OF OFFICE. NO CHANGE IN USE.', estimated_job_costs: '450000', owner_business_name: 'GLIMMERWOOD MEDIA LLC', permit_status: 'Permit Issued', zip_code: '10004', latitude: '40.71', longitude: '-74.01', ...o });
export const PERMITS = [
  permit('M90000002', {}),
  permit('M90000010', { house_no: '55', applicant_license: '990010', applicant_business_name: 'SAM SECRETMAN', applicant_business_address: '1 SECRETMAN COURT', owner_business_name: 'PAT SECRETMAN' }),
  permit('M90000011', { house_no: '56', job_description: 'INTERIOR RENOVATION FOR NEW RESTAURANT ON GROUND FLOOR', work_on_floor: 'Ground Floor' })];
// A contractor cut at 25 characters and a design firm cut at 35.
PERMITS.push(permit('M90000012', { house_no: '57', applicant_license: '990012', applicant_business_name: 'BRINDLEWOOD RESTORATION A' }));
// Contractors for the license file: free mail, a license no longer active, another firm's number.
for (const [n, house_no, applicant_business_name] of [['3', '58', 'LARKSPUR INTERIORS INC'], ['4', '59', 'PELLGROVE INTERIORS INC'], ['5', '61', 'FERNWHISTLE INTERIORS INC']]) PERMITS.push(permit(`M9000001${n}`, { house_no, applicant_license: `99001${n}`, applicant_business_name }));
PERMITS.push(permit('Q90000016', { house_no: '8', street_name: 'LARKHOLLOW LANE', borough: 'Queens', bbl: '4000010003', lot: '3', estimated_job_costs: '900000', owner_business_name: 'SECRETMAN HOUSE LLC', job_description: 'RENOVATION OF THE SECRETMAN FAMILY HOME' })); // a home
// A floor of offices in a condominium of business units, and a flat in a condominium of homes.
for (const [n, bbl, job_description] of [['17', '1000020005', 'RENOVATE 9TH FLOOR OFFICES WITH NEW CONFERENCE ROOM AND TRAINING ROOM'], ['18', '1000020006', 'RENOVATION OF EXISTING APARTMENT 9B']]) PERMITS.push(permit(`M900000${n}`, { house_no: `6${n}`, bbl, job_description, block: '2', lot: n, applicant_license: '990002', work_on_floor: 'Floor Number(s) 009', owner_business_name: 'WEXMOOR CONDOMINIUM' }));
const OLD_FILING_2 = filing('M90000012', { house_no: '57', filing_date: at('2026-06-01'), applicant_business_name: 'HALDERVANE ARCHITECTS AND ENGINEERI' });
const OLD_FILING = filing('M90000010', { filing_date: at('2026-06-01'), applicant_business_name: 'MARROWBY ENGINEERING PC', applicant_professional_title: 'PE' });
const LOTS = [['1000010001', 'O4', 90000, 100000, 0], ['4000010003', 'A1', 0, 2500, 1], ['3000010005', 'V1', 0, 0, 0], ['1000020005', 'R5', 0, 0, 0], ['1000020006', 'R4', 0, 0, 0]].map(([bbl, bldgclass, officearea, bldgarea, unitsres]) => ({ bbl: `${bbl}.00000000`, bldgclass, landuse: '5', officearea, comarea: officearea, bldgarea, unitsres }));
// The City's license file. The real answer holds only the columns asked for; the holder's name is
// here to prove it goes nowhere. A number in the 555-01 range is fiction and is never shown.
const license = (n, business_name, o) => ({ license_number: String(n), last_name: 'SECRETMAN', first_name: 'SAM', business_name, business_house_number: '88', business_street_name: 'PELLBROOK AVENUE.2ND FL', license_business_city: 'BROOKLYN', business_state: 'NY', business_zip_code: '11201', business_email: 'INFO@BRINDLEWOOD.EXAMPLE', business_phone_number: '2125557342', license_status: 'ACTIVE', ...o });
export const LICENSES = [license(990002, 'QUILLON CONTRACTING CORP', { business_phone_number: '2125557000' }), license(990002, 'BRINDLEWOOD BUILDERS'), license(990010, 'SAM SECRETMAN'),
  license(990012, 'BRINDLEWOOD RESTORATION AND MASONRY LLC', { business_email: 'SAM.SECRETMAN@BRINDLEWOOD.EXAMPLE' }), license(990013, 'LARKSPUR INTERIORS INC', { business_email: 'larkspur@gmail.com', business_phone_number: '2125550123' }), license(990014, 'PELLGROVE INTERIORS INC', { license_status: 'DECEASED' }), license(990015, 'SECRETMAN, SAM')];
export const NOTICES = [
  { request_id: '1', start_date: at('2026-12-01'), agency_name: 'Example Agency', type_of_notice_description: 'Solicitation', short_title: 'AUDIO VISUAL EQUIPMENT FOR HEARING ROOMS', selection_method_description: 'Competitive Sealed Bids', pin: '8502', due_date: at('2027-01-10'), address_to_request: '.', contact_name: 'Official Contact', contact_phone: '(212) 555-7001', email: 'bids@example.gov', additional_description_1: '<p>Supply and installation.</p>' },
  { request_id: '2', start_date: at('2026-12-02'), agency_name: 'Example Agency', type_of_notice_description: 'Solicitation', short_title: 'Road Salt', pin: '8503', due_date: at('2027-01-10'), contact_name: 'N/A' }];
// ------------------------------------------------------------ Washington, DC
const dc = (o) => ({ attributes: o });
const dcPermit = (id, o) => dc({ PERMIT_ID: id, ISSUE_DATE: ms('2026-12-10'), PERMIT_SUBTYPE_NAME: 'ALTERATION AND REPAIR', PERMIT_CATEGORY_NAME: 'NA', APPLICATION_STATUS_NAME: 'PERMIT ISSUED', FULL_ADDRESS: '100 WEXMOOR ST NW 8TH FL, WASHINGTON, DC 20001', DESC_OF_WORK: 'INTERIOR RENOVATION OF OFFICE SUITE.\r\nAREA AFFECTED BY WORK 10,000 SQUARE FEET. CALL 202-555-0123.', OWNER_NAME: '100 WEXMOOR OWNER LLC', FEES_PAID: 9000, ZONING: 'D-6', LATITUDE: 38.9, LONGITUDE: -77.03, ...o });
export const DC_PERMITS = [dcPermit('B2700001', {}), dcPermit('B2700002', { PERMIT_CATEGORY_NAME: 'EXTENSION' }),
  dcPermit('B2700003', { FULL_ADDRESS: '200 PELLBROOK AVE NW, WASHINGTON, DC 20002', OWNER_NAME: 'SECRETMAN, PAT', DESC_OF_WORK: 'TENANT FIT-OUT OF OFFICE ON 3RD FLOOR' })];
// A certificate is two rows, one of them without the name, the use and the size.
const cert = (n, o) => { const all = { PERMIT_NUMBER: n, ISSUE_DATE: ms('2026-12-12'), ADDRESS: '100 WEXMOOR ST NW 8TH FL, WASHINGTON, DC 20001', PERMISSION_GRANTED_TO: 'SAM SECRETMAN', TRADING_AS: 'THISTLEDOWN LLP', PROPERTY_OWNER: '100 WEXMOOR OWNER LLC', OWNER_ADDRESS: '1 PELLGROVE WAY, WASHINGTON, DC 20003', APPROVED_BUILDING_CODE_USE: 'OFFICE - B', APPROVED_ZONING_USE: 'OFFICE', ZONE: 'D-6', LATITUDE: 38.9, LONGITUDE: -77.03, OCCUPIED_SQ_FOOTAGE: 9800, OCCPNT_TOT_NUM_OF_DWELL_UNITS: '60', DESCRIPTION_OF_OCCUPANCY: 'TYPE OF CERTIFICATE: PERMANENT', APPLICATION_COMMENTS: null, ...o }; return [dc({ ...all, TRADING_AS: null, APPROVED_BUILDING_CODE_USE: null, APPROVED_ZONING_USE: null, OCCUPIED_SQ_FOOTAGE: null }), dc(all)]; };
export const CERTS = [...cert('CO2700001', {}),
  ...cert('CO2700002', { ADDRESS: '300 PELLBROOK AVE NW, WASHINGTON, DC 20002', TRADING_AS: 'N/A', PERMISSION_GRANTED_TO: 'SAM SECRETMAN; FERNWHISTLE FOUNDATION', PROPERTY_OWNER: 'PAT SECRETMAN', OWNER_ADDRESS: '5 SECRETMAN PLACE' }),
  ...cert('CO2700003', { ADDRESS: '301 PELLBROOK AVE NW, WASHINGTON, DC 20002', TRADING_AS: 'N/A', PROPERTY_OWNER: 'PAT SECRETMAN' }),
  ...cert('CO2700004', { ADDRESS: '302 PELLBROOK AVE NW, WASHINGTON, DC 20002', TRADING_AS: 'LARKSPUR SWEETS', APPROVED_BUILDING_CODE_USE: 'MERCANTILE - M', APPROVED_ZONING_USE: 'RETAIL' })];
// ------------------------------------------------------------ New Jersey
const nj = (no, o) => ({ comu: '1507', muniname: 'TOMS RIVER', block: '10', lot: '2', permitno: no, permitstatusdesc: 'Permit', permitdate: at('2026-11-30'), permittypedesc: 'Alteration', squarefeet: '0', constcost: '900000', usegroup: 'B', usegroupdesc: 'Business Uses', processdate: at('2026-12-07'), ...o });
export const NJ = [nj('26-1', {}), nj('26-2', { constcost: '2000000' }), nj('26-3', { comu: '1808', muniname: 'FRANKLIN TWP SOMERSET', block: '20', lot: '3', usegroup: 'E', usegroupdesc: 'Educational', constcost: '600000' }), nj('26-4', { block: '30', constcost: '300000' })];
const PARCELS = [['1507_10_2', '4A', '12 WEXMOOR RD', '2SCBO', ''], ['1808_20_3', '15A', '9 LARKHOLLOW RD', 'SCHOOL', 'ALDERMOSS ELEMENTARY SCHOOL']].map(([PAMS_PIN, PROP_CLASS, PROP_LOC, BLDG_DESC, FAC_NAME]) => ({ attributes: { PAMS_PIN, PROP_CLASS, PROP_LOC, MUN_NAME: 'X', BLDG_DESC, FAC_NAME } }));
// ------------------------------------------------------------ Maryland, Pittsburgh, Norfolk
const md = (no, o) => ({ county: 'BACO', full_jurisdiction: 'Baltimore County', permit_no: no, permit_issue_date: at('2026-11-08'), permit_status: 'ISSUE', permit_type: 'AAR', building_use: 'NON-RESIDENTIAL AAR', job_cost_amt: '500000.00', desc_work: 'INTERIOR ALTERATION OF EXISTING OFFICE SUITE, NEW PARTITIONS. 15,108SF.', total_sqft: '0', site_address: '5523  WEXMOOR PARKDR', ...o });
export const MD = [md('C1', {}), md('C2', { county: 'HOWA', full_jurisdiction: 'Howard', site_address: '7310 PELLBROOK HWY SUITE# 100 COLUMBIA 21046', desc_work: 'SUITE 100 / VANTMOOR LABS INC / INTERIOR ALTERATIONS FOR OFFICES AND TRAINING ROOM' }),
  md('C3', { county: 'MONT', full_jurisdiction: 'Montgomery', site_address: '9 LARKHOLLOW AVE, BETHESDA, MD 20814', building_use: 'OFFICE', job_cost_amt: '2500000', desc_work: 'Customer Wants To Use ePlans,Fit out of a PET CT &amp; cardiology clinic on the 5th floor' })];
export const PGH = [['BP-1', 'INTERIOR ALTERATIONS TO OFFICE ON SECOND FLOOR', 400000], ['BP-2', 'ROOF REPLACEMENT', 90000]].map(([permit_id, work_description, v], i) => ({ permit_id, contractor_name: i ? null : 'PAT SECRETMAN', work_description, work_type: 'ADDITION / ALTERATION', total_project_value: v, issue_date: '2026-12-08', parcel_num: `0004L0022${i}`, address: `${27 + i} WEXMOOR AVE, Pittsburgh, PA 15211-`, latitude: 40.4, longitude: -80, zip_code: '15211', status: 'Issued' }));
export const NOR = [['B26-1', 'B\tBusiness Group', 'New Tenant Build-Out', 'Issued'], ['B26-2', 'M\tMercantile', 'Alteration', 'Issued']].map(([permit_number, use_group, work_type, status], i) => ({ permit_number, address: `${2233 + i} WEXMOOR AVENUE`, latitude: '36.9', longitude: '-76.2', use_group, use_type: 'Office', work_type, status, application_date: at('2026-11-25'), issue_date: at('2026-12-09'), project_cost: '300000.0' }));
// ------------------------------------------------------------ bids
export const DE = [{ contractnumber: 'EX-1', contracttitle: 'EXAMPLE COUNTY LIBRARY RENOVATION ARCHITECT SERVICES', opendate: at('2026-12-01'), deadlinedate: at('2027-01-15'), agencycode: 'EXA', bidurl: { url: 'https://mmp.delaware.gov/Bids/Details/1' } }, { contractnumber: 'EX-2', contracttitle: 'Road Salt', opendate: at('2026-12-01'), deadlinedate: at('2027-01-15'), agencycode: 'EXA' }];
export const SAM = { totalRecords: 1, opportunitiesData: [{ noticeId: 'n1', solicitationNumber: 'EX-SOL-1', title: 'Conference Room Audio Visual Upgrade', fullParentPathName: 'EXAMPLE DEPARTMENT.EXAMPLE BUREAU', postedDate: '2026-12-10', type: 'Solicitation', responseDeadLine: '2027-01-12T17:00:00-05:00', naicsCode: '238210', classificationCode: '5836', active: 'Yes', uiLink: 'https://sam.gov/opp/n1/view', pointOfContact: [{ type: 'primary', fullName: 'Official Contact', email: 'co@example.gov', phone: '2025557002' }], placeOfPerformance: { city: { name: 'Washington' }, state: { code: 'DC' }, zip: '20001' } }] };

// ------------------------------------------------------------ which query is this?
const inWhere = (w, key, rows) => rows.filter((r) => w.includes(`'${r[key]}'`));
// [name of the query, its healthy answer]. Names are source keys, or a lookup's own name.
function route(host, url, form) {
  const q = url.searchParams, p = url.pathname, w = q.get('$where') || form.get('where') || '', f = (rows) => ({ features: rows });
  if (p.includes('w9ak-ipjd')) return /filing_date between/.test(w) ? ['nyc-filings', FILINGS] : ['nyc-old-filings', inWhere(w, 'job_filing_number', [OLD_FILING, OLD_FILING_2])];
  if (p.includes('rbx6-tga4')) return ['nyc-permits', PERMITS];
  if (p.includes('64uk-42ks')) return ['nyc-lots', inWhere(w, 'bbl', LOTS)];
  if (p.includes('t8hj-ruu2')) return ['nyc-licenses', LICENSES.filter((r) => new RegExp(`[(,]${r.license_number}[,)]`).test(w))];
  if (p.includes('dg92-zbpx')) return ['nyc-city-record', NOTICES];
  if (p.includes('/DCRA/')) return ['dc-permits', f(DC_PERMITS)];
  if (p.includes('Business_Licensing')) return ['dc-cofo', f(CERTS)];
  if (p.includes('w9se-dmra')) return ['nj-permits', NJ];
  if (p.includes('Parcels_Composite')) return ['nj-parcels', f(PARCELS.filter((x) => w.includes(`'${x.attributes.PAMS_PIN}'`)))];
  if (p.includes('bjy7-trsw')) return ['maryland-permits', MD];
  if (host === 'data.wprdc.org') return ['pittsburgh-permits', { success: true, result: { records: PGH } }];
  if (p.includes('fahm-yuh4')) return ['norfolk-permits', NOR];
  if (p.includes('2hnj-zwix')) return ['delaware-bids', DE];
  if (host === 'api.sam.gov') return ['sam-gov', SAM];
  return ['unknown', null];
}
// An answer with no records, in the shape of each source.
export const empty = (k) => ({ body: k.startsWith('dc-') || k === 'nj-parcels' ? { features: [] } : k === 'pittsburgh-permits' ? { success: true, result: { records: [] } } : k === 'sam-gov' ? { totalRecords: 0, opportunitiesData: [] } : [] });

// change(name, n, url) overrides the healthy answer to the nth request for one query:
// { status, headers }, { body }, { text } or { reset: true }.
export async function mock(change) {
  const hits = {}, hosts = {}, urls = [];
  const srv = createServer((req, res) => {
    let raw = ''; req.on('data', (d) => (raw += d)); req.on('end', () => {
      const [, host, rest = ''] = req.url.match(/^\/([^/]+)(\/.*)?$/), url = new URL(`https://${host}${rest}`), [name, body] = route(host, url, new URLSearchParams(raw)), n = (hits[name] = (hits[name] || 0) + 1);
      hosts[host] = (hosts[host] || 0) + 1; urls.push({ name, url, headers: req.headers, body: raw });
      const a = (change && change(name, n, url)) || (body ? { body } : { status: 404 });
      if (a.reset) return req.socket.destroy();
      res.writeHead(a.status || 200, { 'Content-Type': a.body ? 'application/json' : 'text/html', ...(a.headers || {}) }); res.end(a.body ? JSON.stringify(a.body) : a.text || '');
    });
  });
  await new Promise((r) => srv.listen(0, '127.0.0.1', r)); srv.unref(); // a failed assertion must not keep the run alive
  return { hits, hosts, urls, url: `http://127.0.0.1:${srv.address().port}`, close: () => new Promise((r) => { srv.closeAllConnections(); srv.close(r); }) };
}
export function workspace(from) {
  const ws = mkdtempSync(join(tmpdir(), 'leadgen-src-'));
  if (from) cpSync(from, ws, { recursive: true });
  else { for (const d of ['scripts', 'sources', 'web']) cpSync(join(ROOT, d), join(ws, d), { recursive: true }); writeFileSync(join(ws, 'package.json'), '{"type":"module"}'); }
  return ws;
}
export function run(ws, script, args = [], env = {}) {
  return new Promise((resolve) => {
    const clean = { ...process.env }; for (const k of Object.keys(clean)) if (/^LEADGEN_|^GITHUB_STEP_SUMMARY$|^CI$|^SITE_PASSWORD$|^SAM_API_KEY$|^NODE_TEST_CONTEXT$/.test(k)) delete clean[k];
    const p = spawn(process.execPath, [join(ws, 'scripts', script), ...args], { cwd: ws, env: { ...clean, ...env } });
    let out = ''; p.stdout.on('data', (d) => (out += d)); p.stderr.on('data', (d) => (out += d)); p.on('close', (code) => resolve({ code, out }));
  });
}
export const json = (ws, f) => (existsSync(join(ws, f)) ? JSON.parse(readFileSync(join(ws, f), 'utf8')) : null);
export const files = (d) => (existsSync(d) ? readdirSync(d, { recursive: true }).map((f) => join(d, f)).filter((f) => statSync(f).isFile()) : []);
export async function scan(ws, m, { now = NOW, args = [], env = {} } = {}) {
  const r = await run(ws, 'collect.mjs', ['--as-of', now.slice(0, 10), ...args], { LEADGEN_MOCK: m.url, LEADGEN_NOW: now, LEADGEN_MAX_WAIT: '3', LEADGEN_TRIES: '3', LEADGEN_BACKOFF_MS: '5', ...env });
  const data = json(ws, 'data/leads.json');
  return { ...r, data, src: (k) => data.meta.health.sources.find((s) => s.key === k), lead: (id) => data.leads.find((l) => l.id === id), drop: (why, k) => (k ? (data.meta.health.sources.find((s) => s.key === k).dropped || {})[why] || 0 : (data.meta.dropped.find((d) => d.why === why) || { n: 0 }).n) };
}
