// Permit feeds that name no owner and no architect: New Jersey, Maryland statewide, Pittsburgh
// and Norfolk.
import { socrata, arcgis, ckanSql, squash, iso, num, zip5, unescapeHtml } from '../lib.mjs';
import { orgName, tradeName, properName, properAddress, cleanText } from '../names.mjs';
import { splitUnit, upper } from '../classify.mjs';
import { client, lookup, contact, lead, coord, page, between, list } from './kit.mjs';

const area = (n, of) => (n >= 200 ? { sqft: Math.round(n), sqftOf: of } : {});

// ============================================================ New Jersey
const PIN = (r) => `${squash(r.comu)}_${squash(r.block)}_${squash(r.lot)}`, NJ_USE = { B: 'business', E: 'education', 'A-1': 'assembly', 'A-3': 'assembly', 'A-4': 'assembly', 'I-2': 'health', 'R-1': 'hotel' };
// "HOSPITAL", "7,210 SF" and "VACANT LAND" describe a lot; a proper name with them is a facility.
const NOISE = /\b(VACANT|LAND|STORES?|STRIP|TOWER|PLAYGROUND|PARKING|LOT|SF|SQ|ACRES?|GARAGE|WAREHOUSE|COMMON AREA|DETENTION|EXEMPT|BLDGS?|UNITS?|ROAD|ROW|EASEMENT|RETENTION)\b|#|\d{3}/;
const GENERIC = /^((THE|PUBLIC|MUNICIPAL|HIGH|ELEMENTARY|MIDDLE|COUNTY|TOWNSHIP|BORO|BOROUGH|CITY|STATE|MEDICAL|PROFESSIONAL|OFFICE|OFFICES|BUILDING|SCHOOLS?|HOSPITALS?|CHURCH|RECTORY|SYNAGOGUE|LIBRARY|COLLEGE|UNIVERSITY|HALL|CENTER|COMPLEX|PARK|HOTEL|MOTEL|BANK|OFC|AND|&|OF) ?)+$/;
export const facilityName = (s) => { const t = upper(s).trim(), n = tradeName(s); return n && t.split(' ').length > 1 && !NOISE.test(t) && !GENERIC.test(t) ? n : ''; };
// "FRANKLIN TWP SOMERSET" -> "Franklin Township (Somerset County)": the state adds the county
// where two towns share a name.
const COUNTY = /^(.+) (ATLANTIC|BERGEN|BURLINGTON|CAMDEN|CUMBERLAND|ESSEX|GLOUCESTER|HUDSON|HUNTERDON|MERCER|MIDDLESEX|MONMOUTH|MORRIS|OCEAN|PASSAIC|SALEM|SOMERSET|SUSSEX|UNION|WARREN)$/;
export function njTown(s) {
  const t = squash(s).toUpperCase().replace(/ ?\((NEW|OLD)\)$/, ''), m = COUNTY.exec(t), name = (m ? m[1] : t).replace(/ TWP\b/, ' TOWNSHIP').replace(/ BORO\b/, ' BOROUGH');
  return properName(name, true) + (m ? ` (${properName(m[2], true)} County)` : '');
}
export const njPermits = {
  async fetch(w) {
    const rows = await socrata(client('nj'), 'data.nj.gov', 'w9se-dmra', { select: 'comu,muniname,block,lot,permitno,permitstatusdesc,permitdate,permittypedesc,squarefeet,constcost,usegroup,usegroupdesc,processdate', order: 'permitdate DESC,pk', where: `${between(w, 'permitdate')} and permittypedesc in ('New','Alteration','Addition') and usegroup in (${list(Object.keys(NJ_USE))}) and constcost::number >= 150000` });
    const lot = await lookup(w, 'nj-parcels', rows.map(PIN), 150, async (part) => new Map((await arcgis(client('njgis'), 'https://services2.arcgis.com/XVOqAjTOJ5P6ngMu/arcgis/rest/services/Parcels_Composite_NJ_WM/FeatureServer/0', { outFields: 'PAMS_PIN,PROP_CLASS,PROP_LOC,MUN_NAME,BLDG_DESC,FAC_NAME', where: `PAMS_PIN IN (${list(part)})` }))
      .filter((r) => r.PROP_LOC || r.PROP_CLASS).map((r) => [r.PAMS_PIN, [r.PROP_CLASS, r.PROP_LOC, r.BLDG_DESC, r.FAC_NAME].map(squash)])), 'Parcel lookup failed, no street address shown,');
    const base = new Set(rows.map((r) => `${r.comu}|${squash(r.permitno)}`));
    for (const r of rows) { r.parcel = lot(PIN(r)); const m = /^(.+?)\s*\+[A-Z]$/i.exec(squash(r.permitno)); r.update = !!m && base.has(`${r.comu}|${m[1]}`); }
    return rows;
  },
  map(r) {
    const date = iso(r.permitdate), [cls, loc, desc, fac] = r.parcel || ['', '', '', ''], code = squash(r.usegroup), type = squash(r.permittypedesc), pub = cls === '15A' || cls === '15C';
    const l = lead('nj-permits', 'project', `nj:${PIN(r)}`, { date, address: properAddress(loc), city: njTown(r.muniname), region: 'NJ', links: [page('New Jersey construction permits, NJ Open Data', 'https://data.nj.gov/d/w9se-dmra')],
      f: { stage: 'permitted', issued: date, posted: iso(r.processdate), permit: squash(r.permitno), status: squash(r.permitstatusdesc), use: [code, squash(r.usegroupdesc)].filter(Boolean).join(', '), bclass: cls, valuation: num(r.constcost), ...area(num(r.squarefeet), 'work'), gov: pub, ownerKind: pub ? 'public' : 'unknown' } });
    const name = facilityName(fac); if (name) l.contacts.push(contact('facility', { org: name, address: l.address }));
    l._ = { text: '', use: NJ_USE[code] || '', njClass: cls || '-', njText: `${desc} ${fac}`, isNew: type === 'New', isAddition: type === 'Addition', update: r.update, njCode: code };
    return l;
  },
};

// ============================================================ Maryland
// "5523  EXAMPLE PARKDR" (Baltimore County glues the suffix), "7310 EXAMPLE HWY SUITE# 100 TOWN 21061",
// "28 EXAMPLE, OXON HILL, MD 20745". The city falls back to the county's own name.
export function mdPlace(raw, county, jurisdiction) {
  let t = squash(raw).replace(/ ,/g, ','), city = '', zip = '', m;
  if ((m = /[ ,]+(\d{5})(?:-\d{4})?$/.exec(t))) { zip = m[1]; t = t.slice(0, m.index); }
  t = t.replace(/[ ,]+(MD|MARYLAND)\.?$/i, '');
  if ((m = /,\s*([A-Z .'-]{3,})$/i.exec(t)) && !/\b(STE|SUITE|UNIT|FL|FLOOR)\b/i.test(m[1])) { city = m[1]; t = t.slice(0, m.index); }
  else if ((m = /^(.*\b(?:SUITE|STE|UNIT)S?\b[# ]*[\w&-]+) ([A-Z][A-Z .]{3,})$/i.exec(t))) { [, t, city] = m; }
  else if ((m = /^(\d.* (?:RD|AVE|DR|ST|CT|LN|BLVD|HWY|PL|CIR|PKWY|TER|WAY|PIKE|ROAD|STREET|AVENUE|DRIVE)) (?!(?:N|S|E|W|NE|NW|SE|SW|STE|SUITE|UNIT|EXT|BLDG|BUILDING|FL|FLOOR)\b)([A-Z][A-Z .]{3,})$/i.exec(t))) { [, t, city] = m; }
  const { street, unit } = splitUnit(t); t = street;
  if (county === 'BACO' && !/BROADWAY$/i.test(t)) t = t.replace(/^(.*[A-Z]{3})(RD|AVE|DR|ST|CT|LN|BLVD|HWY|PL|CIR|PKWY|TER|WAY)$/i, '$1 $2');
  return { address: properAddress(t), city: squash(city) ? properName(squash(city).toUpperCase(), true) : squash(jurisdiction) && !/\b(county|city)\b/i.test(jurisdiction) ? `${squash(jurisdiction)} County` : squash(jurisdiction), zip, unit };
}
export const mdPermits = {
  fetch: (w) => socrata(client('md'), 'opendata.maryland.gov', 'bjy7-trsw', { select: 'county,full_jurisdiction,permit_no,permit_issue_date,permit_status,permit_type,building_use,job_cost_amt,desc_work,total_sqft,site_address', order: 'permit_issue_date DESC,permit_no', where: `${between(w, 'permit_issue_date')} and job_cost_amt::number >= 150000 and permit_class='Nonresidential'` }),
  map(r) {
    const county = squash(r.county), { unit, ...a } = mdPlace(r.site_address, county, r.full_jurisdiction), date = iso(r.permit_issue_date), use = squash(r.building_use).toUpperCase(), isNew = /^NEW/i.test(r.permit_type || ''), status = squash(r.permit_status);
    const l = lead('maryland-permits', 'project', `md:${county}:${squash(r.permit_no)}`, { date, ...a, region: 'MD', links: [page('Maryland statewide building permits', 'https://opendata.maryland.gov/d/bjy7-trsw')],
      f: { stage: 'permitted', issued: date, permit: squash(r.permit_no), status, use: squash(r.building_use), floors: unit, valuation: num(r.job_cost_amt), ...(isNew ? area(num(r.total_sqft), 'building') : {}), ownerKind: 'unknown' } });
    // Montgomery rows carry HTML entities and a note about how the plans were handed in.
    l._ = { text: cleanText(unescapeHtml(r.desc_work).replace(/^\s*Customer Wants To Use ePlans\s*,?\s*/i, '')), county, use: /^OFFICE( BUILDING)?$/.test(use) ? 'office' : use === 'SCHOOL' ? 'education' : '', useOfBuilding: /^OFFICE/.test(use), // the column is the use of the building, so a clinic or a school named in the text wins
      codeNo: /PUBLIC UTILITY|WAREHOUSE|PARKING GARAGE|MOBILE HOME/.test(use) ? 'other' : /^RESIDENTIAL$/.test(use) ? 'apartments' : '', isNew, areaFromText: true, done: /closed|complete|final|^co issued|u&o/i.test(status) };
    return l;
  },
};

// ============================================================ Pittsburgh
const PGH = '"f4d1177a-f597-4c32-8cbf-7885f56253f6"', PGH_COLS = ['permit_id', 'contractor_name', 'work_description', 'work_type', 'total_project_value', 'issue_date', 'parcel_num', 'address', 'latitude', 'longitude', 'zip_code', 'status'];
export const pghPermits = {
  fetch: (w) => ckanSql(client('pgh'), 'https://data.wprdc.org', `SELECT ${PGH_COLS.map((c) => `"${c}"`).join(',')} FROM ${PGH} WHERE "issue_date" >= '${w.FROM}' AND "issue_date" <= '${w.AS_OF}' AND "commercial_or_residential" = 'Commercial' AND "permit_type" IN ('BUILDING','Building & Development Application') AND "total_project_value" >= 50000 ORDER BY "issue_date" DESC, "permit_id"`),
  map(r) {
    const date = iso(r.issue_date), { street, unit } = splitUnit(squash(r.address).replace(/,\s*Pittsburgh.*$/i, '')), address = properAddress(street), text = cleanText(r.work_description);
    const l = lead('pittsburgh-permits', 'project', `pgh:${squash(r.parcel_num)}:${address.toUpperCase().replace(/\W+/g, '-')}`, { date, address, city: 'Pittsburgh', region: 'PA', zip: zip5(r.zip_code), lat: coord(r.latitude), lon: coord(r.longitude), links: [page('Pittsburgh permits, WPRDC', 'https://data.wprdc.org/dataset/pli-permits')],
      f: { stage: 'permitted', issued: date, permit: squash(r.permit_id), status: squash(r.status), floors: unit, valuation: num(r.total_project_value), ownerKind: 'unknown' } });
    // A tenant's first fit-out in a new building is filed as new construction.
    const isNew = /new construction/i.test(r.work_type || ''), inside = /\b(FIT ?-?OUT|TENANT|ALTERATIONS?|PARTITIONS?)\b/.test(upper(text));
    l._ = { text, isNew: isNew && !inside, isFitout: isNew && inside, areaFromText: true, done: /^completed/i.test(r.status || '') };
    const c = orgName(r.contractor_name, { strict: true }); if (c) l.contacts.push(contact('contractor', { org: c }));
    return l;
  },
};

// ============================================================ Norfolk
// "A-3\tWorship/Exhibition/Gyms;B\tBusiness Group": every code in the string counts.
export function norfolkUse(s) {
  const codes = [...String(s || '').matchAll(/(?:^|;|\s)([ABEFHIMRSU](?:-\d)?)(?=\s|;|$)/g)].map((m) => m[1]), any = (re) => codes.some((c) => re.test(c));
  if (!codes.length) return {};
  return any(/^B/) ? { use: 'business' } : any(/^E/) ? { use: 'education' } : any(/^A-[134]/) ? { use: 'assembly' } : any(/^I/) ? { use: 'health' } : { no: any(/^A-2/) ? 'food' : any(/^M/) ? 'retail' : any(/^R/) ? 'apartments' : 'other' };
}
export const norPermits = {
  // square_footage is not requested: it holds the lot's area (one new building of 1 million
  // dollars carries 14 acres), so it would overstate every job.
  fetch: (w) => socrata(client('nor'), 'data.norfolk.gov', 'fahm-yuh4', { select: 'permit_number,address,latitude,longitude,use_group,use_type,work_type,status,application_date,issue_date,project_cost', order: 'application_date DESC,permit_number', where: `type='Building' and use_class='Commercial' and project_cost::number >= 50000 and (issue_date >= '${w.FROM}' or application_date >= '${w.FROM}')` }),
  map(r) {
    const status = squash(r.status), issued = /^issued/i.test(status), filed = iso(r.application_date), date = issued ? iso(r.issue_date) : filed, work = squash(r.work_type), u = norfolkUse(r.use_group), { street, unit } = splitUnit(r.address);
    const l = lead('norfolk-permits', 'project', `nor:${squash(r.permit_number)}`, { date, address: properAddress(street), city: 'Norfolk', region: 'VA', lat: coord(r.latitude), lon: coord(r.longitude), links: [page('Norfolk permits, Norfolk Open Data', 'https://data.norfolk.gov/d/fahm-yuh4')],
      f: { stage: issued ? 'permitted' : 'filed', filed, issued: issued ? date : '', permit: squash(r.permit_number), status, use: squash(String(r.use_group || '').replace(/\t/g, ', ').replace(/;/g, '; ')), floors: unit, valuation: num(r.project_cost), ownerKind: 'unknown' } });
    l._ = { text: '', use: u.use || '', codeNo: u.no || (/multi family/i.test(r.use_type || '') ? 'apartments' : ''), isNew: work === 'New', isAddition: /^Addition/i.test(work), isFitout: /New Tenant/i.test(work), systemsOnly: /Reroof|Replacement|Demolition/i.test(work) };
    return l;
  },
};
