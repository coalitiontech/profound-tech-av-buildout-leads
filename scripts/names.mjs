// Who may be named. Businesses and public bodies are shown as published; a private person is
// never named anywhere. Two tests decide it, orgName (strict, for owner and filer fields) and
// tradeName (for fields that are trade names by definition). When in doubt they hide the name.
import { readFileSync } from 'node:fs';
import { squash } from './lib.mjs';

// ------------------------------------------------------------ readable capitals
const KEEP_UPPER = new Set('LLC LLP LP PLLC GE HP BP DPC PC PA II III IV VI USA US DC VA NJ NY MD NW NE SW SE AI IT JV ICF IBM KPMG CBRE JLL BDO RSM PWC EY HOK SOM AARP NAACP YMCA YWCA AFL CIO SEC FCC FDA NASA GSA NIH HHS DHS DOD DOE DOI DOJ DOL DOT EPA FBI FEMA IRS NYU CUNY SUNY JCC MTA NYC NYCHA NYCSCA NYCHHC SCA DCAS DDC HVAC ADA UK EU UN TV CPA CPAS DDS AIA PE RA'.split(' '));
// Abbreviations read as words: "Ltd", "Blvd", "Rte".
const NO_VOWEL = new Set('ST DR MR MRS MS LTD BLVD PKWY SVCS MGMT INTL DEPT GRP TRL HWY CT PL RD SQ LN BLDG FL STE APT BY MY FLY SKY DRY CO RTE TPKE BKLYN CTY SFTY ENGG IMPR'.split(' '));
const SHORT = new Set('THE AND FOR ART ARC ONE TWO SIX TEN NEW OLD BAY BIG SUN SEA AIR ICE CAR VAN BOX BAR FOX LEE KIM MAX RED TOP WAY WEB LAW TAX OIL GAS OAK ELM ASH BEE HUB INN SPA GYM PET CAT DOG EGG EYE EAR KEY KID MAP MED MEN NET NOW OUR OUT PAN PEN PIE POP PRO RAY RIO ROW SAN DEL DES LAS LOS SOL TEA TIN TOY TRI UNI USE VET WAR WIN ZEN ZOO ACE ACT ADD AGE ALL ANY ARM BED BEN CAP CUP DAY EAT END FAR FIT FUN GEM GOD HAT HOT INK IVY JAM JET JOB JOY LAB LAP LEG LET LIP LOT LOW MIX MUD NUT ODD OFF OWL OWN PAD PAY PIN PIT POD POT PUB PUT RAW RIB ROD RUN SAM SAY SEE SET SIP SIR SIT SKI SON SUM TAP TIE TIP TOM TON TUB TUG VIA WAX WET WHO WHY YES YET YOU ZIP ALE AMY ANN BOB DAN JIM JOE KEN LEO MAE MAY NED PAT PAM RON ROY SUE TED TIM INC LTD AVE BUS HIS HER ITS NOT ARE HAS WAS EDU'.split(' '));
// A word in capitals that is no word to read: an initialism such as PSKR or DKMT (three consonants
// in a row in four letters or fewer), or a run of letters opening the way no word or name does
// (XBRWEXMOOR). It stays in capitals.
const ONSET = new Set(('B BL BR C CH CHR CL CR CZ D DM DR DW F FL FR G GH GL GN GR GW H J K KH KL KN KR L M N NG P PF PH PHR PL PR PS Q QU R RH S SC SCH SCHL SCHM SCHN SCHR SCHW SCR SH SHR SK SL SM SN SP SPH SPL SPR SQ SQU ST STR SV SW SZ T TH THR TR TS TW V VL W WH WR X Z ZH ZW').split(' '));
// Word endings of three consonants (ARCH, ARTS) are no sign of an initialism.
const CODA = /^(RCH|NCH|LCH|RSH|RTH|NTH|[RNLPMKCF]TS|[RNL]DS|[RLN]KS|[RLM]PS|RMS|RNS|NGS|RGS|LMS|LFS|RFS|STS)$/;
const initialism = (x) => (x.length <= 4 && /[^AEIOUY]{3}/.test(x) && !CODA.test((/[^AEIOUY]{3}$/.exec(x) || [''])[0])) || !ONSET.has(x.slice(0, x.search(/[AEIOUY]|$/))) && x.search(/[AEIOUY]/) !== 0;
const SMALL = new Set('of and the for to in on at by a an or from with'.split(' '));
const BRANDS = { WEWORK: 'WeWork', LINKEDIN: 'LinkedIn', JPMORGAN: 'JPMorgan' };
// A stray accented letter where the source lost a separator: between two whole words, one of them a
// business word ("ARCHITECTSöINTERIORS"), it becomes a space, since the record does not say which
// mark was there; standing alone between words it is "&". A letter inside a name stays ("SCHRÖDER").
const word = (w) => [FIRM, INSTITUTION].some((re) => (re.exec(w.toUpperCase()) || [])[0] === w.toUpperCase());
export const mend = (s) => squash(s).split(' ').map((t, i, all) => {
  if (/^[äöüÄÖÜ]$/.test(t) && i > 0 && i < all.length - 1) return '&';
  const m = /^(.*?)([A-Za-z]{3,})([^\x00-\x7f])([A-Za-z]{3,})(\W*)$/.exec(t);
  return m && /\p{L}/u.test(m[3]) && (word(m[2]) || word(m[4])) ? `${m[1]}${m[2]} ${m[4]}${m[5]}` : t;
}).join(' ');
export function properName(s, street = false) {
  const t = mend(s).replace(/,(?=[A-Za-z])/g, ', '); if (!t || (/[a-z]{2}/.test(t) && /[A-Z]/.test(t)) || (!street && /^[A-Z]{2,4}$/.test(t))) return t; // a name of one short word is an abbreviation as often as not
  return t.toUpperCase().split(' ').map((w, i) => w.replace(/[A-Z0-9'’]+/g, (x, at) => {
    if (BRANDS[x]) return BRANDS[x];
    if (KEEP_UPPER.has(x)) return x;
    if (/\d/.test(x)) return /^\d+(ST|ND|RD|TH)$/.test(x) ? x.toLowerCase() : x;
    if (!/[AEIOUY]/.test(x) && x.length <= 5 && x.length > 1 && !NO_VOWEL.has(x)) return x;
    if (x.length === 1 || (!street && x.length === 3 && !SHORT.has(x)) || (!NO_VOWEL.has(x) && !/^MC/.test(x) && initialism(x.replace(/['’].*$/, '')))) return x;
    const l = x.toLowerCase(); if (i > 0 && at === 0 && SMALL.has(l)) return l;
    if (/^mc[a-z]{3,}$/.test(l)) return 'Mc' + l[2].toUpperCase() + l.slice(3);
    if (/^[odl]['’][a-z]{3,}$/.test(l)) return l[0].toUpperCase() + "'" + l[2].toUpperCase() + l.slice(3);
    return l[0].toUpperCase() + l.slice(1);
  })).join(' ');
}
// Numbered streets as people write them: "41 West 28 Street" -> "41 West 28th Street", "203-05 32 Avenue"
// -> "203-05 32nd Avenue", and in Manhattan "1000 5 Avenue" -> "1000 Fifth Avenue". Only a number
// that follows a house number is a street's ("1290 Avenue of the Americas" stays).
const AVENUES = ['', 'First', 'Second', 'Third', 'Fourth', 'Fifth', 'Sixth', 'Seventh', 'Eighth', 'Ninth', 'Tenth', 'Eleventh', 'Twelfth'];
const ordinal = (n) => `${+n}${/1[123]$/.test(n) ? 'th' : { 1: 'st', 2: 'nd', 3: 'rd' }[String(n).slice(-1)] || 'th'}`;
export const ordinalStreets = (s, manhattan = /,\s*(New York|Manhattan),\s*NY\b/i.test(s)) => String(s ?? '').replace(/(^|, |\bat )(\d+(?:-\d+)?[A-Za-z]? (?:(?:East|West|North|South|E|W|N|S|Beach) )?)(\d{1,3}) (Street|St|Avenue|Ave|Road|Rd|Place|Pl|Drive|Dr|Terrace|Ter|Lane|Ln|Court|Ct|Way|Boulevard|Blvd|Parkway|Pkwy)\b/gi,
  (all, pre, house, n, kind) => `${pre}${house}${manhattan && /^ave/i.test(kind) && +n >= 1 && +n <= 12 && /^\d+(-\d+)?[A-Za-z]? $/.test(house) ? AVENUES[+n] : ordinal(n)} ${kind}`);
export const properAddress = (s, manhattan) => ordinalStreets(properName(squash(s).toUpperCase(), true).replace(/\bP\.?\s?O\.? (?=Box)/gi, 'PO '), manhattan ?? /,\s*(NEW YORK|MANHATTAN),\s*NY\b/i.test(String(s ?? '')));

// ------------------------------------------------------------ the tests
const GIVEN = new Set(readFileSync(new URL('../sources/given-names.txt', import.meta.url), 'utf8').toUpperCase().split(/\s+/).filter(Boolean));
// "P.C." and "L.L.C." read as one word; other marks become spaces.
const plain = (s) => squash(String(s ?? '').toUpperCase().replace(/\b([A-Z])\.(?=[A-Z]\b)/g, '$1').replace(/[.]/g, '').replace(/[^A-Z0-9&,'’/# -]/g, ' '));
const JUNK = /^(N ?\/? ?A|NONE|NOT APPLICABLE|NOT AVAILABLE|OWNER|OWNERS?|HOME ?OWNER|SAME|SAME AS ABOVE|SELF|INDIVIDUAL|PRIVATE|PRIVATE OWNER|TBD|UNKNOWN|NULL|VACANT|TEST|NO|YES|NAME NOT ON FILE|NOT ON FILE|NO NAME|TENANT|LESSEE|APPLICANT|CONTRACTOR|ARCHITECT|ENGINEER|BUILDING|OFFICE|PROPERTY|CONDO|CO-?OP|X+|-+|0+)$/;
// A legal form with nothing but an article before it ("An LLC") is no name either, and neither are
// two letters: "XY" on an owner line is an abbreviation that names nobody.
export const isJunk = (s) => { const t = plain(s); return !t || t.length < 2 || /^((A|AN|THE) )?(INC|LLC|LLP|LP|PC|PLLC|CORP|CORPORATION|COMPANY|CO|LTD)$/.test(t) || JUNK.test(t) || !/[A-Z]{2}/.test(t) || (t.replace(/[^A-Z0-9]/g, '').length <= 2 && !/^(EY|GE|HP|BP)$/.test(t)); };
// Words that describe a room, a building or a job. A name made only of them names nobody.
const GENERIC = new Set(('A AN THE OF AND FOR ON AT IN TO BY WITH OR NEW EXISTING FUTURE PROPOSED FIRST SECOND MAIN LOWER UPPER LEVEL FLOOR FLOORS GROUND CELLAR BASEMENT MEZZANINE ROOF PENTHOUSE TOWER BUILDING BUILDINGS BLDG BASE CORE SHELL SPACE SPACES AREA AREAS ROOM ROOMS SUITE SUITES UNIT UNITS HALL HALLS CENTER CENTERS CENTRE FACILITY FACILITIES PLACE ASSEMBLY USE GROUP PHASE PROJECT PROGRAM PLAN PLANS SCOPE WORK JOB PERMIT INTERIOR EXTERIOR GENERAL COMMON SHARED PRIVATE PUBLIC OPEN '
  + 'AMENITY AMENITIES LOUNGE LOUNGES CONFERENCE BOARD BOARDROOM BOARDROOMS MEETING HUDDLE PHONE TRAINING AUDITORIUM AUDITORIUMS LECTURE CLASS CLASSROOM CLASSROOMS COURTROOM COURTROOMS COURTHOUSE COUNCIL CHAMBER CHAMBERS HEARING MULTI PURPOSE MULTIPURPOSE MULTI-PURPOSE CAFETORIUM GYMNATORIUM BRIEFING COMMAND POST OPERATIONS SCREENING MEDIA WORKING COWORKING CO-WORKING EVENT EVENTS BALLROOM BALLROOMS BANQUET SANCTUARY FELLOWSHIP BROADCAST BROADCASTING STUDIO STUDIOS RECORDING PODCAST '
  + 'RECREATION OFFICE OFFICES HEADQUARTERS HQ WORKPLACE WORKSTATION WORKSTATIONS TENANT TENANTS LANDLORD OWNER LESSEE OCCUPANT SCHOOL SCHOOLS ACADEMY UNIVERSITY COLLEGE CAMPUS STUDENT CHURCH SYNAGOGUE TEMPLE MOSQUE PARISH CONGREGATION WORSHIP CHAPEL CITY TOWN MUNICIPAL POLICE FIRE STATION LIBRARY EMBASSY THEATER THEATRE MUSEUM COMMUNITY CULTURAL HOSPITAL MEDICAL HEALTH CLINIC DENTAL DOCTOR SURGERY HOTEL LAB LABS LABORATORY LABORATORIES RESEARCH '
  + 'RETAIL STORE STORES SHOP SHOPS SHOWROOM SALON SPA GYM GYMNASIUM FITNESS CAFE CAFETERIA RESTAURANT BAR BAKERY TAVERN KITCHEN PANTRY FOOD COFFEE DINING BREAK WELLNESS RECEPTION LOBBY LOBBIES CORRIDOR CORRIDORS STAIR STAIRS ELEVATOR VESTIBULE RESTROOM RESTROOMS BATHROOM BATHROOMS TOILET TOILETS LOCKER STORAGE MECHANICAL ELECTRICAL PLUMBING WAREHOUSE GARAGE PARKING PLAZA DAYCARE DAY CARE CHILD '
  + 'BUSINESS COMMERCIAL RESIDENTIAL APARTMENT APARTMENTS CONDO FIT-OUT FITOUT FIT OUT BUILDOUT BUILD-OUT BUILD PREBUILD PRE-BUILD PREBUILT PRE-BUILT PRE WHITEBOX WHITE BOX SPEC SPECULATIVE WARM VACANT NEUROLOGY CARDIOLOGY RADIOLOGY ONCOLOGY DERMATOLOGY PEDIATRICS PEDIATRIC ORTHOPEDIC ORTHOPEDICS DIALYSIS IMAGING PHARMACY VETERINARY SURGICAL PATIENT TREATMENT EXAM RENOVATION RENOVATIONS ALTERATION ALTERATIONS ADDITION DEMO DEMOLITION CONSTRUCTION EXPANSION RELOCATION IMPROVEMENT IMPROVEMENTS MARKETING TEMPORARY').split(' '));
// "Amenity lounge", "Place of assembly", "Medical office LLC". Two names that happen to be built
// of such words are let through.
export const isGeneric = (s) => { const t = plain(s); return !/^(THE )?(TEMPLE UNIVERSITY|COLLEGE BOARD)\b/.test(t) && squash(t.replace(new RegExp(LEGAL.source, 'g'), ' ').replace(/[&,#/'’-]+/g, (x) => (x === '-' ? '-' : ' '))).split(' ').every((w) => !w || w === '-' || GENERIC.has(w) || /^\d+(ST|ND|RD|TH)?$/.test(w)); };
const LEGAL = /\b(INC|INCORPORATED|LLC|LLP|LLLP|LP|PC|PLLC|DPC|APC|CORP|CORPORATION|LTD|LIMITED|COMPANY|CO)\b/;
const FIRM = /\b(ASSOCIATES|ASSOC|PARTNERS|PARTNERSHIP|GROUP|ARCHITECTS|ENGINEERS|CONSULTANTS|CONSULTING|BUILDERS|CONTRACTORS|STUDIOS?|WORKSHOP|COLLABORATIVE|ARCHITECTURE|ENGINEERING|CONSTRUCTION|CONTRACTING|DESIGNS?|DEVELOPMENT|DEVELOPERS|REALTY|PROPERTIES|MANAGEMENT|HOLDINGS?|CAPITAL|SERVICES|SOLUTIONS|TECHNOLOGIES|BANK|FUND|ENTERPRISES|VENTURES|INTERNATIONAL|INDUSTRIES)\b/;
const INSTITUTION = /\b(UNIVERSITY|COLLEGES?|SCHOOLS?|ACADEMY|SEMINARY|YESHIVA|CHURCH|CATHEDRAL|PARISH|DIOCESE|ARCHDIOCESE|MINISTRIES|CONGREGATION|SYNAGOGUE|TEMPLE|MOSQUE|MASJID|HOSPITALS?|MEDICAL CENTER|HEALTH SYSTEM|MUSEUM|LIBRARY|FOUNDATION|ASSOCIATION|SOCIETY|INSTITUTE|AUTHORITY|DEPARTMENT|DEPT OF|CITY OF|TOWN OF|COUNTY|STATE OF|DISTRICT OF|UNITED STATES|EMBASSY|CONSULATE|UNION|COUNCIL|LEAGUE|THEATRE|THEATER|CONDOMINIUM|CONDOMINIUMS|COOPERATIVE|YMCA|YWCA|JCC|BOARD OF)\b/;
const REAL_TRUST = /\b(REAL ESTATE|REALTY|BANK|CHURCH|INVESTMENT|LAND|NATIONAL|TRUST (COMPANY|CO)|LLC|INC|LP)\b/;
function isTrust(t) {
  if (/\b(ESTATE OF|FAMILY TRUST|LIVING TRUST|REVOCABLE|IRREVOCABLE|TESTAMENTARY|ET AL|ET UX|ET VIR)\b/.test(t)) return !/\b(LLC|INC|LP)\b/.test(t);
  if (/\bFAMILY( T(R(US?)?)?)?$/.test(t)) return true; // "The Example Family", or a family trust whose last word is cut off
  if (/\bTRUSTEES?\b/.test(t)) return !INSTITUTION.test(t) && !/\bTRUSTEES OF\b/.test(t) && !REAL_TRUST.test(t);
  return /\bTRUST\b/.test(t) && !REAL_TRUST.test(t) && !INSTITUTION.test(t);
}
const TITLE_END = /[ ,](ARCHITECT|ENGINEER|RA|PE|AIA|MD|DO|DDS|DMD|DPM|OD|PHD|ESQ|ESQUIRE|CONTRACTOR|BUILDER|DESIGNER|JR|SR|II|III)$/;
const COMMA = /^[A-Z'’-]+( [A-Z'’-]+)?, ?[A-Z'’-]+( [A-Z]+)?( (JR|SR|II|III))?$/;
// Two or three plain words that open with a common given name: "First Last", "First M Last".
const looksPersonal = (t) => { const w = t.replace(/[,&]/g, ' ').split(/[ -]+/).filter(Boolean); return w.length >= 2 && w.length <= 3 && w.every((x) => /^[A-Z'’]+$/.test(x)) && GIVEN.has(w[0]); };
// "Martin & Wexmoor": two surnames joined by "&" are a firm. Two given names are a couple.
const isPair = (t) => { const m = /^[A-Z][A-Z'’-]+ (?:&|AND) ([A-Z][A-Z'’-]+)$/.exec(t); return !!m && !GIVEN.has(m[1]); };
const escapeRe = (s) => s.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');

// Nothing on the line names a business: junk, or only words such as "Church" or "Building owner".
export const isNameless = (s) => isJunk(s) || (!LEGAL.test(plain(s)) && isGeneric(s));
// A firm's name that fills its field was cut there, unless it ends in a whole legal form. The text
// stays as published; the contact is marked. limit: the length at which the source cuts.
export const isCut = (name, limit) => String(name ?? '').length === limit && !/\b(LLC|LLP|LLLP|LP|PC|PLLC|DPC|INC|INCORPORATED|CORP|CORPORATION|LTD|LIMITED|COMPANY)$/.test(plain(name));
// New York cuts an owner's name at 35 characters, often in the middle of a word. What is left of
// the last word goes, with the "of the" before it; a name that ends whole stays as it is. An
// "in care of" clause names somebody else and goes too. Returns { text, cut }.
const WHOLE = /^(LLC|LLP|LP|INC|CORP|CORPORATION|LTD|CO|COMPANY|TRUST|CENTER|BUILDING|YORK|AVENUE|STREET|ART)$/;
export function uncut(name, limit = 0) {
  let t = squash(name), cut = false; const last = plain(t).split(' ').pop();
  if (limit && String(name ?? '').length === limit && !WHOLE.test(last) && !new RegExp(`^${FIRM.source}$`).test(last) && !new RegExp(`^${INSTITUTION.source}$`).test(last)) { cut = true; t = t.replace(/\s*\S+$/, ''); }
  t = t.replace(/^C ?\/ ?O\b[ :]*/i, '').replace(/[\s,]*\bC ?\/ ?O\b.*$/i, '');
  if (cut) { t = t.replace(/\s+DBA\b.*$/i, '').replace(/\s*\([^)]*$/, ''); while (/[\s,&(-]+(OF|THE|AND|FOR|AT|IN|BY|ST\.?|&|-)$|[\s,&(-]+$/i.test(t)) t = t.replace(/[\s,&(-]+(OF|THE|AND|FOR|AT|IN|BY|ST\.?|&|-)$|[\s,&(-]+$/i, ''); }
  return { text: t, cut };
}

// For fields where a person is common. personLast: the surname on the same row, read for this
// comparison only. strict: owner fields, where anything unproven is hidden.
export function orgName(name, { personLast = '', strict = false, legalOnly = false } = {}) {
  const t = plain(name);
  if (isNameless(name) || isTrust(t)) return null;
  if (LEGAL.test(t)) return properName(name);
  if (legalOnly) return null;
  if (FIRM.test(t) || INSTITUTION.test(t)) return properName(name);
  const last = plain(personLast), end = t.split(' ').pop(); if (last.length > 1 && (new RegExp(`\\b${escapeRe(last)}\\b`).test(t) || (end.length > 2 && last.startsWith(end)))) return null; // the surname, or what a cut left of it
  if (COMMA.test(t) || TITLE_END.test(t) || looksPersonal(t)) return null;
  return strict ? null : properName(name);
}
// For fields that are trade names by definition (certificates, names cut from permit text).
export function tradeName(name) {
  const t = plain(name);
  if (isNameless(name) || isTrust(t)) return null;
  if (LEGAL.test(t) || FIRM.test(t) || INSTITUTION.test(t) || isPair(t)) return properName(name);
  return COMMA.test(t) || TITLE_END.test(t) || looksPersonal(t) ? null : properName(name);
}
export const hasLegalOrInstitution = (s) => { const t = plain(s); return LEGAL.test(t) || INSTITUTION.test(t); };
// An LLC called "Union Square" or "County Line" is not an institution; a school's LLC is.
const STRONG = /\b(UNIVERSITY|COLLEGES?|SCHOOLS?|ACADEMY|HOSPITALS?|MEDICAL CENTER|HEALTH SYSTEM|MUSEUM|FOUNDATION)\b/;
export const isInstitution = (s) => { const t = plain(s); return INSTITUTION.test(t) && !/\b(CONDOMINIUMS?|COOPERATIVE)\b/.test(t) && (STRONG.test(t) || !/\b(LLC|LP|LLP|REALTY|PROPERTIES|REAL ESTATE|INVESTMENTS?|GMBH)\b/.test(t)); };
// For matching only, never shown.
export const orgKey = (s) => squash(plain(s).replace(/['’]/g, '').replace(/&/g, ' AND ').replace(/[^A-Z0-9 ]/g, ' ').replace(/\b(THE|INC|INCORPORATED|LLC|LLP|LLLP|LP|PC|PLLC|DPC|CORP|CORPORATION|LTD|LIMITED|COMPANY|CO)\b/g, ' '));
export const sameOrg = (a, b) => { const x = orgKey(a), y = orgKey(b); return !!x && !!y && (x === y || (Math.min(x.length, y.length) >= 5 && (` ${x} `.includes(` ${y} `) || ` ${y} `.includes(` ${x} `)))); };

// A public body. A private company named for a place ("County Line Realty LLC") is not one.
const PUBLIC = /\b(DISTRICT OF COLUMBIA(?= *$| (GOVERNMENT|PUBLIC|HOUSING|WATER|DEPARTMENT|DEPT|OFFICE|COURTS?)\b)|D ?C GOVERNMENT|(METROPOLITAN|COUNTY|CITY|STATE) POLICE|(POLICE|FIRE) DEPARTMENT|UNITED STATES( OF AMERICA| GOVERNMENT| POSTAL)?|U ?S GOVERNMENT|STATE OF|COMMONWEALTH OF|CITY OF|TOWN OF|VILLAGE OF|(^| )COUNTY( OF)?|TOWNSHIP|BOROUGH OF|BOARD OF (EDUCATION|ED)|PUBLIC SCHOOLS|SCHOOL DISTRICT|AUTHORITY|DEPARTMENT OF|DEPT\.? OF|GSA|GENERAL SERVICES ADMINISTRATION|NYC (DCAS|DDC|DOE|SCA|PARKS|HPD|H ?\+ ?H|HEALTH (AND|&) HOSPITALS|ECONOMIC DEVELOPMENT|SCHOOL CONSTRUCTION)|NYCHHC|NYCSCA|DCAS|NYCHA|CUNY|SUNY|CITY UNIVERSITY OF NEW YORK|WMATA|MTA)\b/;
export const isPublic = (s) => { const t = plain(s); return PUBLIC.test(t) && !/\b(LLC|LP|LLP|REALTY|ASSOCIATION|FOUNDATION|MUSEUM|CONDOMINIUM)\b/.test(t) && !(/\bINC\b/.test(t) && !/AUTHORITY|DISTRICT/.test(t)); };
// An entity that only holds the property: named for its address, for owning it, or for the building
// ("Example Square LLC"). "Realty" or "Properties" in a name is no sign of one: those are the
// companies that run buildings, and they answer a letter.
export function isHolding(name, address = '') {
  const t = plain(name); if (isInstitution(name)) return false;
  if (/\b(OWNERS?|LANDLORD|LESSOR|LESSEE|LEASEHOLD(ER)?|PROPCO|LANDCO|HOLDCO|PROPERTY (LLC|LP|L P|INC|CORP|ASSOCIATES)|(RETIREMENT|PENSION) (FUND|SYSTEM|TRUST|PLAN)|CONDOMINIUMS?|COOPERATIVE|HOUSING DEVELOPMENT FUND|HDFC|SPE|FEE|TIC|TENANTS CORP|APARTMENTS?|HOUSE|PLAZA|TOWERS?|BUILDING|LAND)\b/.test(t)) return true;
  if (/\b(SQUARE|COURT|CENTER|CENTRE|CROSSING|CONDO|GARDENS?|LANDING|GATEWAY|COMMONS|TERRACE|HOTEL|RESIDENTIAL)( ([IVX]+|\d))?,? (LLC|LP|L P|INC|LTD)$|\bREIT\b.* (LLC|LP)$/.test(t)) return true;
  if (/\b(\d{2,5}(ST|ND|RD|TH)?|\d{3,5}[A-Z]|[2-9](ND|RD|TH))\b/.test(t)) return true;
  if (/\b(MANAGERS?|MANAGEMENT|MGMT)\b/.test(t)) return false;
  const street = plain(address).replace(/^[\d -]+/, '').replace(/\b(NW|NE|SW|SE|N|S|E|W|EAST|WEST|NORTH|SOUTH|STREET|ST|AVENUE|AVE|ROAD|RD|BOULEVARD|BLVD|PLACE|PL|DRIVE|DR|LANE|LN|COURT|CT|THE|OF|AMERICAS)\b/g, ' ').split(' ').filter((w) => w.length >= 5 && !/\d/.test(w));
  return street.some((w) => new RegExp(`\\b${escapeRe(w)}\\b`).test(t)) && /\b(LLC|LP|CORP|INC|ASSOCIATES|HOLDINGS?|GROUP|PARTNERS)\b/.test(t);
}
// What kind of owner a name is. pub and inst: what the publisher's own owner type says. An LLC or a
// museum ticked as government is neither: the first is a landlord, the second buys for itself.
export function ownerKind(name, address = '', { pub = false, inst = false } = {}) {
  if (isPublic(name) || (pub && !/\b(LLC|LP|LLP|MUSEUM)\b/.test(plain(name)))) return 'public';
  return isInstitution(name) || (inst && !isHolding(name, address)) ? 'institution' : isHolding(name, address) ? 'holding' : 'company';
}
// A law or accounting firm that owns its floors is working on its own offices.
export const isFirmOwner = (name) => /\bLLP\b/.test(plain(name)) && !/\b(ASSOCIATES|PARTNERS|REALTY|PROPERTIES)\b/.test(plain(name));
const COMPETITOR = /\b(AUDIO ?-?VISUALS?|AUDIO ?-?VIDEO|A ?\/ ?V|AV (SOLUTIONS?|SYSTEMS?|INTEGRATIONS?|INTEGRATORS?|DESIGNS?|SERVICES)|SOUND (AND|&) VIDEO|VIDEO CONFERENCING|HOME THEATERS?|LOW ?-?VOLTAGE|PRESENTATION (SYSTEMS|PRODUCTS)|SMART HOMES?|PROFOUND TECHNOLOGIES|CHESTER SPRINGS AV)\b/;
export const isCompetitor = (s) => COMPETITOR.test(plain(s));

// ------------------------------------------------------------ text and numbers
// Emails, phone numbers and "contact ..." clauses out, spaces tidied, cut at a word.
export function cleanText(s) {
  return squash(String(s ?? '').replace(/[\u0000-\u001f\u007f-\u009f]+/g, ' ').replace(/[\w.+-]+@[\w-]+(\.[\w-]+)+/g, ' ').replace(/(\+?1[ .-]?)?(\(\d{3}\) ?|\b\d{3}[ .-])\d{3}[ .-]?\d{4}\b/g, ' ')
    .replace(/[.;,( -]*\b(please )?(contact|call|attn:?|questions)\b(?! (cent|room|lens))[^.;]{0,80}[.;]?\s*$/i, ''));
}
export function cleanScope(s, max = 400) {
  const t = cleanText(s); if (t.length <= max) return t;
  return t.slice(0, max - 3).replace(/\s+\S*$/, '').replace(/[,;:. -]+$/, '') + '...';
}
// A company's own shared mailbox, or ''. Free mail is nobody's domain in particular, and a mailbox
// named for a person ("jdoe@") names that person, so only mailboxes named for a job, or for the
// company itself, are shown.
const FREE_MAIL = /^((g|google|y|rocket|hot|proton|fast|hush|in)?mail|yahoo|aol|aim|outlook|live|msn|icloud|me|mac|verizon|optonline|optimum|cablevision|comcast|xfinity|att|sbcglobal|bellsouth|earthlink|mindspring|juno|netzero|netscape|cox|charter|spectrum|twc|rcn|rr|roadrunner|frontier|frontiernet|windstream|gmx|pm|zoho|yandex|qq|163|126|inbox|usa|email|duck|compuserve|cs)$/;
const MAILBOX = /^((info|information|office|offices|admin|administration|contact|contactus|hello|mail|general|main|reception|sales|marketing|business|projects?|permits?|permitting|licen[cs](es?|ing)|legal|compliance|insurance|filings?|dob|now|nyc|ny|nj|usa|bids?|bidding|estimat(es?|ing|ors?)|construction|contracting|builders?|gc|operations|ops|accounting|accounts|team|support|service|services|safety)[._-]?)+\d{0,4}$/;
export function companyEmail(email, company = '') {
  const t = squash(email).toLowerCase(), m = /^([a-z0-9._+-]+)@((?:[a-z0-9-]+\.)+[a-z]{2,})$/.exec(t); if (!m) return '';
  const parts = m[2].split('.'), bare = (s) => s.toUpperCase().replace(/[^A-Z0-9]/g, '');
  if (parts.slice(0, -1).some((p) => FREE_MAIL.test(p))) return '';
  return MAILBOX.test(m[1]) || (bare(m[1]).length >= 5 && bare(company).startsWith(bare(m[1]))) ? t : '';
}
// "(212) 555-0199" or ''. Area code and exchange must be possible, and a fiction number is none.
// Assigned area codes (sources/area-codes.txt): a number in any other area code reaches nobody.
export const AREA_CODES = new Set(readFileSync(new URL('../sources/area-codes.txt', import.meta.url), 'utf8').split(/\r?\n/).filter((l) => !/^#/.test(l)).flatMap((l) => l.split(/\s+/).slice(1)).filter((c) => /^\d{3}$/.test(c)));
export function validPhone(s) {
  const d = String(s ?? '').replace(/\D/g, '').replace(/^1(?=\d{10}$)/, '');
  if (!/^[2-9]\d{2}[2-9]\d{6}$/.test(d) || !AREA_CODES.has(d.slice(0, 3)) || /^(\d)\1+$/.test(d) || /^.(11|9\d)/.test(d) || /^\d{3}55501\d\d$/.test(d) || /^\d{3}(\d)\1{6}$/.test(d)) return '';
  return `(${d.slice(0, 3)}) ${d.slice(3, 6)}-${d.slice(6)}`;
}
