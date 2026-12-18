// Washington, DC: building permits and certificates of occupancy, from one ArcGIS server that
// drops connections under load, so one call at a time with retries.
import { arcgis, squash, dayOf, num } from '../lib.mjs';
import { orgName, tradeName, isJunk, hasLegalOrInstitution, properAddress, cleanText } from '../names.mjs';
import { splitUnit, upper } from '../classify.mjs';
import { client, owner, lead, coord, page } from './kit.mjs';

const DC = 'https://maps2.dcgis.dc.gov/dcgis/rest/services';
export const publicUse = (zoning) => squash(zoning).toUpperCase().split(';').some((x) => /^[A-Z &]+, PUBLIC$/.test(x.trim()));
// "601 EXAMPLE AVE NW 2ND FL, WASHINGTON, DC 20001"
function place(s) {
  const m = /^(.*?),?\s*WASHINGTON,?\s*(?:DC)?\s*(\d{5})?/i.exec(squash(s)), { street, unit } = splitUnit(m ? m[1] : s, true);
  return { address: properAddress(street), unit, city: 'Washington', region: 'DC', zip: (m && m[2]) || '' };
}

export const dcPermits = {
  fetch: (w) => arcgis(client('dc'), `${DC}/FEEDS/DCRA/FeatureServer/4`, { outFields: 'PERMIT_ID,ISSUE_DATE,PERMIT_SUBTYPE_NAME,PERMIT_CATEGORY_NAME,APPLICATION_STATUS_NAME,FULL_ADDRESS,DESC_OF_WORK,OWNER_NAME,FEES_PAID,ZONING,LATITUDE,LONGITUDE', orderBy: 'ISSUE_DATE DESC,PERMIT_ID',
    where: `ISSUE_DATE >= DATE '${w.FROM}' AND PERMIT_TYPE_NAME = 'CONSTRUCTION' AND PERMIT_SUBTYPE_NAME IN ('ALTERATION AND REPAIR','ADDITION ALTERATION REPAIR','NEW BUILDING','TENANT LAYOUT','PERMIT','SPECIAL BUILDING')` }),
  map(r) {
    const { unit, ...a } = place(r.FULL_ADDRESS), date = dayOf(r.ISSUE_DATE), sub = squash(r.PERMIT_SUBTYPE_NAME), text = cleanText(r.DESC_OF_WORK), zone = squash(r.ZONING);
    const l = lead('dc-permits', 'project', `dcp:${squash(r.PERMIT_ID)}`, { date, ...a, lat: coord(r.LATITUDE), lon: coord(r.LONGITUDE), links: [page('DC building permits, Open Data DC', 'https://opendata.dc.gov/datasets/DCGIS::building-permits-in-last-30-days')],
      f: { stage: 'permitted', issued: date, permit: squash(r.PERMIT_ID), status: squash(r.APPLICATION_STATUS_NAME), floors: unit, fee: num(r.FEES_PAID), bclass: zone } });
    l._ = { text, zone, isNew: sub === 'NEW BUILDING', isFitout: sub === 'TENANT LAYOUT', areaFromText: true, upper: !!unit || /\b(FLOORS?|SUITE|STE|LEVEL)\b/.test(upper(text)), extension: /EXTENSION/i.test(r.PERMIT_CATEGORY_NAME || '') };
    owner(l, r.OWNER_NAME, { strict: true });
    return l;
  },
};

// The use a certificate states -> our space, or the drop reason it belongs to. A shop, kitchen
// or gym named in the zoning use decides it whatever the building code says.
export function certificateUse(code, zoning) {
  const c = upper(code), z = upper(zoning);
  if (/\b(RESTAURANT|CATERING|DELI|BAR|FOOD|BAKERY)\b/.test(z)) return { no: 'food' };
  if (/\b(RETAIL|STORE|SHOP|MASSAGE|GYM|EXERCISE|FITNESS|SALON|BARBER|CAR WASH|BEAUTY)\b/.test(z)) return { no: 'retail' };
  // A public community center is an assembly space, whatever its courts or gym are coded as.
  if (/\bCOMMUNITY CENTER\b/.test(z)) return { space: 'assembly' };
  const by = (t) => (/\b(MEDICAL|DENTAL|DENTIST|PHYSICIAN|CLINIC)/.test(t) ? 'health' : /\b(SCHOOL|EDUCATION|COLLEGE|UNIVERSITY|TRAINING|ACADEMY)/.test(t) ? 'education' : /\b(CHURCH|WORSHIP)/.test(t) ? 'worship' : /\b(MUSEUM|COMMUNITY|LIBRARY|THEAT|ASSEMBLY|AUDITORIUM)/.test(t) ? 'assembly' : /\b(OFFICE|ATTORNEY|ARCHITECT|LAW|CONSULT|ASSOCIATION|NON-?PROFIT)/.test(t) ? 'office' : /\bHOTEL\b/.test(t) ? 'hotel' : '');
  if (/^ OFFICE - B/.test(c)) return { space: by(z) === 'health' ? 'health' : 'office' };
  if (/PROFESSIONAL SERVICES/.test(c)) return { space: by(z) === 'health' ? 'health' : 'business' };
  if (/EDUCATION|TRAINING AND SKILL/.test(c)) return /\bDAY ?CARE|CHILD/.test(z) ? { no: 'other' } : { space: 'education' };
  if (/MUSEUM|COMMUNITY HALL|LECTURE|LIBRAR/.test(c)) return { space: 'assembly' };
  if (/WORSHIP|CHURCH|RELIGIOUS/.test(c)) return { space: 'worship' };
  if (/\bHOTEL/.test(c)) return { space: 'hotel' };
  if (/MIXED USE/.test(c)) return /APARTMENT|DWELLING|RESIDEN|FLAT|CONDO/.test(z) ? { no: 'apartments' } : by(z) ? { space: by(z) } : { no: 'none' };
  return { no: /RESTAURANT|DELI|FOOD|\bBAR\b|A-2/.test(c) ? 'food' : /RETAIL|STORE|SHOP|SALON|GYM|TENNIS|CLEAN|GALLERY| - M/.test(c) ? 'retail' : /R-[23]|APARTMENT|FLAT|CONDO|DORMITOR|DWELLING/.test(c) ? 'apartments' : /DENTIST|CLINIC|MEDICAL/.test(c) ? 'clinic' : /STORAGE|S-[12]|F-[12]|GARAGE/.test(c) ? 'other' : 'none' };
}

export const dcCofo = {
  async fetch(w) {
    const rows = await arcgis(client('dc'), `${DC}/DCGIS_DATA/Business_Licensing_and_Grants_WebMercator/FeatureServer/46`, { outFields: 'PERMIT_NUMBER,ISSUE_DATE,ADDRESS,PERMISSION_GRANTED_TO,TRADING_AS,PROPERTY_OWNER,OWNER_ADDRESS,APPROVED_BUILDING_CODE_USE,APPROVED_ZONING_USE,ZONE,LATITUDE,LONGITUDE,OCCUPIED_SQ_FOOTAGE,OCCPNT_TOT_NUM_OF_DWELL_UNITS,DESCRIPTION_OF_OCCUPANCY,APPLICATION_COMMENTS', orderBy: 'ISSUE_DATE DESC,PERMIT_NUMBER', where: `ISSUE_DATE >= DATE '${w.FROM}'` });
    // Every certificate comes as two rows, one of them without the name, use and size.
    const one = new Map();
    for (const r of rows) { const o = one.get(r.PERMIT_NUMBER) || {}; for (const [k, v] of Object.entries(r)) if (o[k] === undefined || o[k] === null || o[k] === '') o[k] = v; one.set(r.PERMIT_NUMBER, o); }
    return [...one.values()];
  },
  map(r) {
    const { unit, ...a } = place(r.ADDRESS), date = dayOf(r.ISSUE_DATE), use = squash(r.APPROVED_BUILDING_CODE_USE), zoning = squash(r.APPROVED_ZONING_USE), sq = num(r.OCCUPIED_SQ_FOOTAGE) || 0, load = num(r.OCCPNT_TOT_NUM_OF_DWELL_UNITS) || 0, about = squash(r.DESCRIPTION_OF_OCCUPANCY), u = certificateUse(use, zoning);
    const l = lead('dc-cofo', 'occupancy', `dcc:${squash(r.PERMIT_NUMBER)}`, { type: 'New occupancy certificate', date, ...a, lat: coord(r.LATITUDE), lon: coord(r.LONGITUDE), links: [page('DC certificates of occupancy, Open Data DC', 'https://opendata.dc.gov/datasets/DCGIS::certificate-of-occupancy')],
      f: { stage: 'occupied', occupied: date, permit: squash(r.PERMIT_NUMBER), use: [use, zoning].filter(Boolean).join('; '), bclass: squash(r.ZONE), floors: unit, sqft: sq >= 200 ? Math.round(sq) : 0, sqftOf: sq >= 200 ? 'occupied' : '', occupants: load > 1 && !/DWELLING UNITS\)/.test(about) ? load : 0 } });
    l._ = { text: cleanText(r.APPLICATION_COMMENTS), use: u.space || '', codeNo: u.no || '', smallSqft: sq > 0 && sq < 500, certTemp: /TYPE OF CERTIFICATE: ?(TEMPORARY|SEASONAL|PUPS)/i.test(about), clinic: u.space === 'health' };
    // The trading name; failing that, an entity (never a person) from the permission list.
    let name = tradeName(r.TRADING_AS), basis = 'certificate';
    if (!name && isJunk(r.TRADING_AS)) { const seg = String(r.PERMISSION_GRANTED_TO || '').split(';').map(squash).find((s) => hasLegalOrInstitution(s) && orgName(s, { strict: true })); if (seg) { name = orgName(seg, { strict: true }); basis = 'certificate-short'; } }
    if (name) { l.f.tenant = name; l.f.tenantBasis = basis; }
    // A zoning use such as "SCHOOL, PUBLIC" says who runs the building ("SCHOOL, PUBLIC CHARTER" does not).
    owner(l, r.PROPERTY_OWNER, { strict: true, role: 'owner-certificate', address: properAddress(r.OWNER_ADDRESS), pub: publicUse(zoning) });
    return l;
  },
};
