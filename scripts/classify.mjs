// What kind of space a record is about, what work is done there and how big it is.
// classify(lead) reads l._ (the inputs a source's map() put there: full description, stated use,
// building class, floors) and fills l.f. KEEP runs on its output. Evidence against beats
// evidence for, and a use the publisher states beats any word in the description.
import { squash } from './lib.mjs';
import { tradeName, hasLegalOrInstitution, isCompetitor, isGeneric, isHolding, isPublic, isInstitution, cleanText, cleanScope } from './names.mjs';

// ------------------------------------------------------------ words
// A word that is part of a street name ("at 16 Court Street") is not a space.
const NOT_STREET = '(?!\\s+(ST|STREET|AVE|AVENUE|RD|ROAD|PL|PLACE|LN|LANE|BLVD|DR|DRIVE|SQ|SQUARE|HWY|PARKWAY|PKWY)\\b)';
const re = (words, flags = '') => new RegExp(`\\b(${words})\\b${NOT_STREET}`, flags);
const STUDIO = '(BROADCAST(ING)?|TV|TELEVISION|PODCAST(ING)?|RECORDING|RADIO|VIDEO)( (AND|&) \\w+)? STUDIOS?|STUDIO ?\\/ ?PODCAST|PODCAST (ROOMS?|SUITES?|BOOTHS?)|STUDIO CONTROL';
// Plain room name -> pattern. These fill f.rooms.
export const ROOMS = [
  ['conference room', 'CONFERENCE (ROOMS?|CENTERS?|CENTRES?|AREAS?|SPACES?|SUITES?|FACILIT(Y|IES))|CONF\\.? (RM|ROOM)S?'], ['boardroom', 'BOARD ?ROOMS?'], ['meeting room', 'MEETING (ROOMS?|SPACES?|AREAS?|CENTER)'], ['huddle room', 'HUDDLE (ROOMS?|SPACES?|AREAS?)'],
  ['training room', 'TRAINING (ROOMS?|CENTERS?|SPACES?|AREAS?|FACILITY)'], ['auditorium', 'AUDITORIUMS?|AUDITORIA'], ['lecture hall', 'LECTURE (HALLS?|ROOMS?)'], ['classroom', 'CLASS ?ROOMS?'], ['courtroom', 'COURT ?ROOMS?'],
  ['council chamber', 'COUNCIL CHAMBERS?'], ['hearing room', 'HEARING ROOMS?'], ['multipurpose room', 'MULTI ?-?PURPOSE( \\w+)? (ROOMS?|SPACES?|AREAS?)|CAFETORIUM|GYMNATORIUM'], ['briefing room', 'BRIEFING ROOMS?'], ['command center', 'COMMAND (CENTER|POST)'],
  ['operations center', '(?<!\\b(SITE|MAINTENANCE|FACILIT(Y|IES)|PARKS?|HIGHWAYS?|PUBLIC WORKS|BUS|FLEET) )OPERATIONS? CENTER'], ['screening room', 'SCREENING ROOMS?|MEDIA ROOMS?'], ['amenity lounge', 'AMENITY (LOUNGES?|SPACES?|FLOORS?|AREAS?|ROOMS?)|TENANT (LOUNGE|AMENITY)|AMENITIES'], ['co-working space', 'CO ?-?WORKING'],
  ['event hall', 'EVENTS? (HALLS?|SPACES?|ROOMS?|CENTER)'], ['ballroom', 'BALL ?ROOMS?'], ['sanctuary', 'SANCTUARY'], ['fellowship hall', '(FELLOWSHIP|SOCIAL|PARISH) HALLS?'], ['recording or broadcast studio', STUDIO],
  ['rehearsal studio', 'REHEARSAL( (AND|&) \\w+)? (ROOMS?|STUDIOS?|SPACES?|HALLS?)'], ['room with a movable wall', '(?<!\\b(REMOV(E|AL)|DEMO(LITION|LISH)?)( OF)?( THE| EXISTING)? )(MOVE?ABLE|OPERABLE|FOLDING|ACCORDION) (PARTITIONS?|WALLS?)'], ['place of assembly', '(?<!\\b(TEMPORARY|FROM( AN?)?|EXISTING|REMOVE|ELIMINATE)( THE)? )(PLACES? OF ASSEMBLY|ASSEMBLY SPACES?|PA SPACES?)'],
].map(([k, v]) => [k, re(v)]);
// "Place of assembly" is the city's term for any room for 75 people, a restaurant included, so it
// does not save a record from the food and shop rules the way a conference room does.
const isRoom = (k) => k !== 'place of assembly';
// A classroom says that this is a school, and a lounge that the landlord is adding one. The other
// rooms are where AV goes.
export const avRooms = (rooms = []) => rooms.filter((k) => !['classroom', 'amenity lounge', 'co-working space'].includes(k));
// AV the description names. "5 AV" is a street and "A/V monitoring" a camera in an elevator.
const AV = [
  ['AV equipment', 'AUDIO ?[-/]? ?VISUALS?|A ?\\/ ?V(?! MONITOR)|AV (SYSTEMS?|EQUIPMENT|UPGRADES?|INTEGRATION|INFRASTRUCTURE|RACKS?|CABLING|DEVICES?)|AV ?(,|\\/|&|AND) ?(IT|SECURITY|DATA|MEDIA|TELECOM\\w*)|(IT|DATA|SECURITY) ?(,|\\/|&|AND) ?AV'],
  ['sound system', 'SOUND (SYSTEMS?|REINFORCEMENT|EQUIPMENT)|AUDIO (SYSTEMS?|EQUIPMENT)|SPEAKER SYSTEMS?|PUBLIC ADDRESS SYSTEMS?|ASSISTIVE LISTENING'],
  ['projection or display walls', 'PROJECTORS?|PROJECTION (SCREENS?|SYSTEMS?|EQUIPMENT|BOOTHS?|ROOMS?)|VIDEO WALLS?|DIGITAL SIGNAGE|INTERACTIVE (DISPLAYS?|PANELS?|FLAT PANELS?)|SMART ?BOARDS?'],
  ['video conferencing', 'VIDEO ?-?(TELE ?-?)?CONFERENC\\w*|VTC|(ZOOM|TEAMS) ROOMS?'], ['presentation or room technology', '(COURT ?|CLASS ?|CONFERENCE |MEETING )ROOM (TECHNOLOGY|EQUIPMENT)|PRESENTATION SYSTEMS?|BROADCAST SYSTEMS?|CRESTRON|EXTRON|BIAMP|SHURE'], ['stage lighting', 'STAGE (LIGHTING|SOUND|EQUIPMENT)|THEATRICAL (LIGHTING|SOUND|EQUIPMENT|SYSTEMS?)'], ['studio', STUDIO],
].map(([k, v]) => [k, re(v)]);
// Amenities of an apartment house that are not rooms with AV.
const SHARED = re('AMENIT(Y|IES)|LOUNGES?|CO ?-?WORKING|CONFERENCE|SCREENING ROOM|CLUB ?ROOM|CLUB ?HOUSE|BUSINESS CENTER|LIBRARY|COMMUNITY ROOM|PARTY ROOM|MEDIA ROOM');

// "Medical office" and the like are not offices.
const NOT_OFFICE = /\b(MEDICAL|DENTAL|DENTIST'?S?|DOCTOR'?S?|PHYSICIANS?'?|POST|LEASING|MANAGEMENT|MANAGER'?S|SALES|RENTAL|HOME|BOX|SECURITY|TICKET|SUPER'?S?|CHIROPRACTIC|VETERINARY|THERAPY|PSYCHOTHERAPY|KITCHEN)[ -]OFFICES?\b|\bOFFICES? OF\b|\bOFFICE FRONTS?\b|\bAS PER (THE )?OFFICE\b/g;
const SPACES = [
  ['civic', 'USED? (BY|FOR) THE (CITY|TOWN|COUNTY|VILLAGE|BOROUGH) OF'],
  ['worship', 'CHURCH(ES)?|SYNAGOGUE|TEMPLE|MOSQUE|MASJID|PARISH|CONGREGATION|WORSHIP|SANCTUARY|CHAPEL|MIKVAH|RECTORY|RELIGIOUS (BUILDING|FACILITY|CENTER|USE)'],
  ['education', 'SCHOOLS?|ACADEMY|UNIVERSITY|COLLEGE|CAMPUS|CLASS ?ROOMS?|LECTURE (HALLS?|ROOMS?)|YESHIVA|SEMINARY|STUDENT (CENTER|UNION|DINING|HALL|LIFE)|EDUCATIONAL|EDUCATION (BUILDING|FACILITY|CENTER|SPACE)|P\\.? ?S\\.? ?\\d+|[IJ]\\.?H?\\.?S\\.? ?\\d+'],
  ['civic', 'COURT ?HOUSE|COURT ?ROOMS?|FAMILY COURT|CITY HALL|TOWN HALL|MUNICIPAL (BUILDING|CENTER|OFFICES?)|POLICE (STATION|DEPARTMENT|HEADQUARTERS|PRECINCT)|FIRE ?(STATION|HOUSE)|PUBLIC LIBRARY|EMBASSY|CONSULATE|CHANCERY|COUNCIL CHAMBERS?|PUBLIC SAFETY|GOVERNMENT (OFFICES?|CENTER)'],
  ['assembly', 'AUDITORIUMS?|THEAT(ER|RE)S?|MUSEUMS?|LIBRARY|COMMUNITY (CENTERS?|FACILITY|ROOMS?|BUILDING|HALLS?)|MULTI ?-?PURPOSE BUILDING|CLUB ?HOUSE|(CULTURAL )?ARTS (CENTER|FACILITY)|PERFORMANCE CENTER|CONVENTION CENTER|CULTURAL CENTER|PERFORMING ARTS|EVENTS? (HALLS?|SPACES?)|RECREATION CENTER|SENIOR CENTER|ASSEMBLY SPACE|PLACE OF ASSEMBLY|VISITOR CENTER|FIELD ?HOUSE'],
  ['health', 'HOSPITALS?|MEDICAL CENTERS?|HEALTH CENTERS?|[NPMS]ICU|PATIENT TOWER|EMERGENCY DEPARTMENT|OPERATING ROOMS?|INPATIENT'],
  ['hotel', 'HOTELS?|BALL ?ROOMS?|BANQUET|GUEST ?ROOMS?|GUEST BATH ?ROOMS?'],
  ['lab', 'LABORATOR(Y|IES)|LABS?|RESEARCH FACILITY'],
  ['office', 'OFFICES?|HEADQUARTERS|LAW FIRM|WORK ?PLACE|WORK ?STATIONS?|CO ?-?WORKING|CONFERENCE ROOMS?|BOARD ?ROOMS?|OPEN WORK AREA|CORPORATE|CALL CENTER|TRADING FLOOR|PANTRY AND PHONE ROOMS?|PHONE ROOMS?|HUDDLE ROOMS?'],
].map(([k, v]) => [k, re(v)]);

const WHOLE = '(FULL|COMPLETE|TOTAL|ENTIRE|COMPREHENSIVE) (BUILDING |INTERIOR )?RENOVATIONS?';
// Fit-out words: somebody is building the inside of a room. They block the scope drops.
const FITOUT = re('PARTITIONS?|CEILINGS?|MILL ?WORK|FINISHES|INTERIOR (RENOVATIONS?|ALTERATIONS?|ALTS?|FIT ?-?OUTS?|IMPROVEMENTS?|BUILD ?-?OUTS?|REMODEL(L?ING)?|WORK|CONSTRUCTION|DEMOLITION)|FIT ?-?OUTS?|FIT ?-?UPS?|BUILD ?-?OUTS?|TENANT (IMPROVEMENTS?|LAYOUT|SPACE|SUITE|RENOVATION|ALTERATIONS?|REMODEL\\w*)|TENANT|SUITE|OFFICES?|REMODEL(L?ING)?|DRYWALL|GUT RENOVATION|INTERIOR RECONFIGURATION|WHITE ?-?BOX|WARM SHELL|RENOVAT\\w* (OF |THE |AN? |EXISTING )*(LABS?|CLASS ?ROOMS?|LIBRARY|SPACES?|ROOMS?)|(FULL|2ND|3RD|[4-9]TH|\\d\\dTH) FLOOR (RENOVATION|ALTERATION)|' + WHOLE);
const STRONG_FITOUT = re(WHOLE + '|PARTITIONS?|MILL ?WORK|INTERIOR (RENOVATIONS?|ALTERATIONS?|ALTS?|FIT ?-?OUTS?|BUILD ?-?OUTS?|REMODEL(L?ING)?|DEMOLITION)|FIT ?-?OUTS?|BUILD ?-?OUTS?|TENANT (IMPROVEMENTS?|LAYOUT|RENOVATION|ALTERATIONS?)|GUT RENOVATION|REMODEL(L?ING)?');
// Fit-out words that say what is built, without those that only say where (office, suite, tenant).
const INSIDE = re(WHOLE + '|CEILINGS?|FINISHES|DRYWALL|WHITE ?-?BOX|WARM SHELL|INTERIOR (WORK|CONSTRUCTION|RECONFIGURATION)|(OFFICES?|TENANT|SUITE|LABS?|CLASS ?ROOMS?|LIBRARY) (SPACE|AREAS?|RENOVATIONS?|ALTERATIONS?|EXPANSION|LAYOUT|IMPROVEMENTS?)|NEW (OFFICES?|CLASS ?ROOMS?|LABS?)|RENOVAT\\w* (OF |THE |AN? |EXISTING )*(LABS?|CLASS ?ROOMS?|LIBRARY|SPACES?|ROOMS?|OFFICES?|SUITES?)');
const W = {
  exterior: re('FA[CÇ]ADES?|ROOF(ING|S)?|RE ?-?ROOF(ING)?|PARAPETS?|WINDOWS? REPLACEMENTS?|REPLACE(MENT)?( OF)?( EXISTING)? WINDOWS?|STORE ?FRONTS?|CURTAIN ?WALLS?|CLADDING|WATER ?PROOFING|MASONRY|RE ?-?POINTING|REPOINT|SIDEWALK SHED|SCAFFOLD(ING)?|PLAZA|PLAYGROUND|SITE ?WORK|SEWERS?|PAVING|RETAINING WALLS?|SHEETING|SHORING|UNDERPINNING|FOUNDATION ONLY|STRUCTURAL (REPAIRS?|STABILIZATION|REINFORCEMENT|STEEL)|FIRE ESCAPES?|GARAGE REPAIRS?|PARKING (STRUCTURE|GARAGE|LOT)|FENC(E|ES|ING)|DECKS?|CANOP(Y|IES)|EXTERIOR|LOUVERS?|STRUCTURAL WORK|INFILL( OF)?( EXISTING)?( WALL| DOOR| SLAB| FLOOR| WINDOW)? OPENINGS?|LOCAL LAW 11|FISP|LINTELS?|BALCON(Y|IES)|AWNINGS?|RACKING|STORM ?WATER|GRADING|CONCRETE REPAIRS?|TRACK AND FIELD|ATHLETIC FIELDS?|BLEACHERS|POOLS?|PIER|BULKHEADS?|DOUBLE ?-?TEES?|PRECAST|STRUCTURAL MODIFICATIONS?|STRENGTHENING|STABILIZATION|WEATHER ?PROOFING|AREA ?WAYS?|BALUSTRADES?|PAVERS?|TREES?|WINDOW GUARDS?|(NEW|EXISTING) FOUNDATIONS?'),
  systems: re('BOILERS?|CHILLERS?|COOLING TOWERS?|HVAC( UNITS?)?|AIR HANDL(ING|ERS?)( UNITS?)?|AHUS?|RTUS?|ROOF ?TOP UNITS?|KITCHEN EXHAUST|GENERATORS?|FUEL TANKS?|SPRINKLERS?|STANDPIPES?|FIRE PUMPS?|FIRE ALARMS?|ELEVATORS?|ESCALATORS?|SOLAR|PHOTOVOLTAIC|BATTERY (STORAGE|ENERGY)|ANTENNAS?|WIRELESS (EQUIPMENT|FACILITY)|TELECOM\\w*|ELECTRICAL SERVICE|SWITCH ?GEAR|EV CHARG(ER|ERS|ING)|(ELECTRIC )?(CAR|VEHICLE) CHARG(ER|ERS|ING)|BESS|SUBSTATIONS?|TRANSFORMERS?|SMOKE (PURGE|EXHAUST|CONTROL)|MECHANICAL (EQUIPMENT|UPGRADES?|RENOVATIONS?)|ELECTRICAL CIRCUITS?|WATER TANKS?|DUCTWORK|STEAM|NITROGEN|MEP ONLY'),
  lighting: re('LIGHTING RETROFIT|LUMINAIRES? REPLACEMENT|LED (UPGRADES?|LIGHTING|RETROFIT)|LIGHTING (CONTROLS?|UPGRADES?|REPLACEMENT)|EXTERIOR LIGHTING|SPORTS? LIGHTING|RELAMP\\w*'),
  common: re('REST ?ROOMS?|TOILETS?( ROOMS?)?|BATH ?ROOMS?|LOCKER ROOMS?|CORRIDORS?|STAIRS?|STAIRWAYS?|STAIRWELLS?|LOBB(Y|IES)|VESTIBULES?|TURNSTILES?|ADA|ACCESSIB(LE|ILITY)|PATH OF TRAVEL|SIGNAGE|SIGNS?|RAMPS?|DOORS?|FLOORING|HANDRAILS?|ELEVATOR LOBB(Y|IES)|(FIRE|SMOKE)(/SMOKE)? BARRIERS?'),
  food: re('RESTAURANTS?|(?<!(WET|GRAB|COFFEE|JUICE|SNACK|RE|HEALTH|PANIC|TOWEL|LAYOUT|TEA|WATER|GENIUS|T|SNEEZE) ?-?)BARS?(?! (JOISTS?|STOOLS?|GRATING|CODE))|TAVERN|COFFEE SHOP|BAGELS?|BAKERY|PIZZ(A|ERIA)|FOOD HALL|COMMERCIAL KITCHEN|EATING (AND|&|OR) DRINKING( ESTABLISHMENTS?)?|FAST FOOD|DRIVE ?-?THRU|CHICK ?-?FIL ?-?A|STARBUCKS|DUNKIN|MCDONALDS?|BREWERY|WINE BAR|ICE CREAM|SUSHI|CAFE SHOP|CHIPOTLE|FOOD PREP(ARATION)?|HOOKAH?|DELI|RENOVATIONS? RELATED TO (THE )?(\\w+ )?KITCHENS?'),
  retail: re('RETAIL (TENANT|STORES?|SPACE|SHOP|USE)|(NAIL|HAIR|BEAUTY|TANNING|LASH) SALONS?|SALON|BARBER( SHOP)?|SPA|CLIMBING|FITNESS (STUDIO|CENTER|CLUB)|GYM (FACILITY|TENANT)|PILATES|YOGA(?! ROOMS?)|DISPENSAR(Y|IES)|CAR ?WASH|SUPER ?MARKET|GROCERY|PHARMACY|JEWELRY|BOUTIQUE|APPAREL|CLOTHING STORE|CONVENIENCE STORE|GAS STATION|SERVICE STATION|DEPARTMENT STORE|BANK BRANCH|BRANCH BANK|LAUNDROMAT|MASSAGE|TATTOO|PET (STORE|GROOMING)|PHYSICAL CULTURE ESTABLISHMENT|PCE|LIQUOR STORE|SMOKE SHOP|HOME DEPOT|DOLLAR TREE|HAIRCUTS?|ADVENTURE PARK|GOLF SIMULATORS?|PICKLE ?BALL|TRAMPOLINE|BOWLING'),
  retailSoft: re('RETAIL|STORES?|SHOPS?|SHOWROOMS?|CAF[EÉ]S?|FITNESS|GYM|MERCANTILE|SHOPPING (CENTER|MALL)|BANK'),
  clinic: re("CLINICS?|MEDICAL (OFFICES?|SUITES?|TENANT|SPACE|PRACTICE|FACILITY|USE|AMBULATORY)|AMBULATORY|DENTAL|DENTISTS?|DOCTORS?'?S?|EXAM(INATION)? ROOMS?|X ?-?RAY|IMAGING|MRI|SURGER(Y|IES)|SURGICAL|DIALYSIS|URGENT CARE|VETERINAR(Y|IAN)|ANIMAL HOSPITAL|PHYSICAL THERAPY|FERTILITY|ORTHODONTI\\w+|DERMATOLOGY|PEDIATRICS?|ONCOLOGY|INFUSION|TREATMENT ROOMS?|PATIENT ROOMS?|REHABILITATION CENTER|MED ?SPA|OPTOMETR\\w+|CHIROPRACT\\w+|DENTISTRY|PROSTHODONTI\\w+|ENDODONTI\\w+|(WELLNESS|VITALITY) CENTERS?|VASCULAR|CARDIAC|CARDIOLOGY|RADIOLOGY|RADIATION|LINAC|CATH LAB|PET[ -]?CT"),
  shop: re('RETAIL|STORES?|SHOPS?|SHOWROOMS?|MERCANTILE|SHOPPING (CENTER|MALL)|BANK'),
  care: re('DAY ?-?CARE|CHILD ?-?CARE|PRE ?-?SCHOOL|EARLY (LEARNING|CHILDHOOD)|ASSISTED LIVING|NURSING HOME|MEMORY CARE|SKILLED NURSING|ADULT DAY'),
  utility: re('SUBSTATIONS?|WATER TOWER|PUMP(ING)? STATION|GUARD BOOTHS?|CONCESSIONS? (STRUCTURE|STAND|BUILDING)|CON(SOLIDATED)? ?EDISON|MAUSOLEUM'),
  other: re('DETENTION|CELLS?|JAIL|CORRECTIONAL|MOTOR VEHICLES?|DEALERSHIPS?|(AUTO(MOTIVE)?|VEHICLE) (REPAIR|BODY|SERVICE|SALES|SHOWROOM)|WAREHOUSES?|(?<!\\b(MEP|UTILITY|POWER|ELECTRICAL|AIR|DUCT|HVAC|WATER|STEAM|MECHANICAL|PLUMBING|DATA) )DISTRIBUTION( CENTER)?(?! PANEL)|CONVEYORS?|MANUFACTUR(ING|E)|SELF ?-?STORAGE|STORAGE FACILITY|PARKING GARAGE|WASTE ?WATER|TREATMENT PLANT|PUMP(ING)? STATION|DATA CENTER|FUNERAL (HOME|HOUSE)|KENNEL|BARN|SHED|SHELTER|CAR RENTAL|RENTAL CAR|TIRES?|CEMETERY|MODULAR TRAILERS?|GREENHOUSE|MAINTENANCE (TEAMS?|BUILDINGS?|SHOPS?|FACILIT(Y|IES)|GARAGES?|YARDS?)'),
  temporary: re('TEMPORARY (STRUCTURES?|TENTS?|STAGES?|TRAILERS?|CLASSROOM TRAILERS?|USE|EVENT|CERTIFICATE|PLACE OF ASSEMBLY)|TENTS?|STAGE AND|POP ?-?UP|SEASONAL|CONSTRUCTION TRAILERS?|GRANDSTANDS?'),
  revision: /^\W*REVISIONS?\b|^\W*REVISED (CONSTRUCTION )?(PLANS?|DRAWINGS?)|^\W*PAA\b|\bREVISIONS? (TO|OF) (THE )?(PERMIT|APPROVED|PREVIOUS|ORIGINAL|B\d|PLANS?)|\bREVISE (THE )?(PERMIT|APPROVED|PLANS?)|\bPERMIT REVISION|\bRENEWAL OF\b|\bAMENDMENT TO\b|\bPERMIT EXTENSION|\bEXTENSION OF PERMIT|\bREINSTAT\w+ (OF )?PERMIT/,
};
// Fit-out words that are there for something else: partitions opened up for a duct, a ceiling over
// new restrooms, tiles and lights swapped one for one.
const REST = '((PUBLIC|CORE|MEN\'?S|WOMEN\'?S|EXISTING|NEW|THE) )*(REST ?ROOMS?|TOILETS?|BATH ?ROOMS?|ELEVATOR LOBB(Y|IES))';
const FOR_PLANT = new RegExp(`\\b(TO ACCOMMODATE|RELATED TO|ASSOCIATED WITH|IN CONJUNCTION WITH) ((THE|AN?|NEW|EXISTING|REPLACEMENT|INSTALLATION|OF) )*(${W.systems.source.replace(/^\\b\(|\)\\b.*$/g, '')})`);
const FOR_REST = new RegExp(`\\((?![^)]*(WHITE ?-?BOX|FIT ?-?OUT|OFFICE|SUITE))[^)]*${REST}[^)]*\\)|\\b(RENOVATIONS?|ALTERATIONS?|DEMO(LITION)?|UPGRADES?|MODERNIZATION) (OF|TO|AT) ${REST}|\\b(PARTITIONS?|CEILINGS?|DOORS?|FINISHES|WORK) (FOR|AT|IN) ((THE|\\d+\\w\\w FLOOR) )*${REST}`);
const SWAP = /\bREPLAC\w*( OF| THE| EXISTING| SELECTED| ALL| SUSPENDED| ACOUSTIC\w*)* (CEILINGS?|CEILING TILES?|LIGHT(ING)? FIXTURES?|DOORS?)\b|\bLL ?88\b/, REBUILT = /\b(PARTITIONS?|(NEW|CONSTRUCT\w*|BUILD\w*)( OF| NEW| INTERIOR| NON-?(LOAD ?-?)?BEARING)* WALLS?|TENANT (REMODEL\w*|IMPROVEMENTS?)|LAYOUT|RECONFIGUR\w*|FIT ?-?OUTS?|BUILD ?-?OUTS?|NEW (OFFICES?|ROOMS?|CLASS ?ROOMS?|SUITES?))\b/;
const DEMO = /\b(DEMOLITION|DEMOLISH\w*|DEMO|REMOVALS?|REMOVE|STRIP ?-?OUT|GUT)\b/, BUILDS = /\b(NEW|INST[AI]LL\w*|CONSTRUCT\w*|ERECT\w*|RENOVAT\w*|FIT ?-?OUTS?|BUILD ?-?OUTS?|REPLAC\w*|ALTERATIONS?|REMODEL\w*|RENOS?|LAYOUT)\b/;
const PREBUILT = /\b(PRE ?-?BUIL[DT]|WHITE ?-?BOX(ED)?|SPEC(ULATIVE)? (SUITES?|OFFICES?|SPACE|FIT ?-?OUT|BUILD ?-?OUT)|WARM SHELL|LANDLORD('?S)? WORK|FUTURE TENANT)\b/;
// "No change in use, occupancy or egress" is on almost every New York filing.
const NEGATED = /\b(NO|NOT|WITHOUT)( PROPOSED| ANY)? (CHANGES?|CHANGING)( (IN|OF|TO)( THE)?)?( EXISTING)?([ ,/&]+(USE|OCCUPANCY|EGRESS|BULK|EXITS?|UNITS?|AND|OR|ZONING|THE|LOAD|CERTIFICATE|OF|ENLARGEMENTS?|BUILDING)\b)+|\bNO (CHANGE|EXTERIOR|STRUCTURAL|STRUCTURE|STOREFRONT|ROOF|FA[CÇ]ADE|WORK)\b[^.;]{0,50}|\b(FIRE ALARM|SPRINKLERS?|MECHANICAL|PLUMBING|SIGNAGE|ELEVATORS?|HVAC|STOREFRONT|SIGNS?)[^.;]{0,30}(UNDER|BY|FILED) (A )?(SEPARATE|OTHERS?)[^.;]{0,40}|\bUNDER (A )?SEPARATE (PERMIT|APPLICATION|FILING)S?|\bSEPARATE PERMITS? REQUIRED[^.]{0,60}/g;
export const upper = (s) => ` ${squash(String(s ?? '').toUpperCase().replace(/[‘’]/g, "'").replace(/[“”]/g, '"'))} `;
export const scopeText = (s) => upper(s).replace(NEGATED, ' ').replace(/\bINTERIOR WORK ONLY\b/g, ' ').replace(/\bINTERIOR (AND|&) EXTERIOR\b/g, 'INTERIOR').replace(/(?<=\b(FLOORS?|CELLAR|BASEMENT|MEZZANINE|\d)[ ,&-]{1,3}(AND )?)ROOF(?= (LEVELS?|AND|AS PER)\b|[,.]| *$)/g, '').replace(/\b(CONSTRUCTION|MARKETING) (?=(FLOORS?|FL|LEVELS?)\b)|(?<=\bFLOORS? ?\(?)(CONSTRUCTION|MARKETING)(?=\))/g, ''); // "16th construction floor" is a way to number floors

// ------------------------------------------------------------ floors
// NYC work_on_floor: "Cellar, Floor Number(s) 017 through 019, Roof". Plan filings cut the field at
// 100 characters and permits at 200, so the last part of a field that long cannot be trusted:
// "Floor Number(s) 1" may have been 14. It is dropped, and the text says there is more.
export function nycFloors(s) {
  const nums = [], rest = new Set(), n = String(s || '').length, list = squash(s).split(',').map(squash).filter(Boolean), cut = (n >= 98 && n <= 100) || n >= 198; let outside = 0, all = 0;
  if (cut) list.pop();
  for (const raw of list) {
    const t = raw.replace(/-SO-.*$/i, ''), m = /^([A-Za-z /-]*[A-Za-z])(?:\(s\)?)?[ #-]*(\d+)?(?: through (\d+))?/.exec(t), k = m && m[1].toLowerCase(); if (!k) continue;
    all++;
    if (/^f(l(o(or?)?)?)?$|^floor/.test(k)) { if (m[2]) nums.push([+m[2], Math.max(+m[2], +m[3] || 0)]); }
    else { if (/^(facade|roof|open space|sidewalk|yard|underground)/.test(k)) outside++; rest.add(k.replace('basement/sub-basement', 'basement')); }
  }
  const merged = []; for (const [a, b] of nums.sort((x, y) => x[0] - y[0])) { const l = merged[merged.length - 1]; if (l && a <= l[1] + 1) l[1] = Math.max(l[1], b); else merged.push([a, b]); }
  const part = merged.map(([a, b]) => (a === b ? `${a}` : `${a} to ${b}`)), fl = part.length ? `${merged.length > 1 || merged[0][0] !== merged[0][1] ? 'floors' : 'floor'} ${part.length > 1 ? part.slice(0, -1).join(', ') + ' and ' + part[part.length - 1] : part[0]}` : '';
  const text = [...rest, fl].filter(Boolean).join(', ') + (cut && all ? ' and more' : '');
  return { text: text && text[0].toUpperCase() + text.slice(1), top: Math.max(0, ...nums.flat()), outsideOnly: all > 0 && outside === all && !cut };
}
const nth = (n) => `${+n}${/1[123]$/.test(n) ? 'th' : { 1: 'st', 2: 'nd', 3: 'rd' }[String(n).slice(-1)] || 'th'}`;
// "88 EXAMPLE AVE NW 2ND FL" -> street and "2nd floor"; "... #801" -> "Suite 801"
export function splitUnit(s, quadrant = false) {
  let t = squash(s).replace(/\s*,\s*$/, ''), unit = '', m;
  if ((m = /^(.*?\S)[ ,]+(\d+)(ST|ND|RD|TH)? ?(FL|FLR|FLOOR)\b\.?(.*)$/i.exec(t))) { t = m[1]; unit = `${nth(m[2])} floor${/\b(STE|SUITE|UNIT|#) ?([\w-]+)/i.test(m[5]) ? ', suite ' + /\b(?:STE|SUITE|UNIT|#) ?([\w-]+)/i.exec(m[5])[1] : ''}`; }
  else if ((m = /^(.*?\S)[ ,]+(?:STE|SUITE|SUITES|RM|ROOM)\b\.?[ #:]*(\w+(?:[&-]\w+)*)(.*)$/i.exec(t))) { t = squash(m[1] + ' '); unit = `Suite ${m[2].toUpperCase()}`; }
  else if ((m = /^(.*?\S)[ ,]+(?:UNIT|APT)\b\.?[ #:]*([\w-]+)/i.exec(t))) { t = m[1]; unit = `Unit ${m[2].toUpperCase()}`; }
  else if ((m = /^(.*?\S)[ ,]*#\s*([\w-]+)/.exec(t))) { t = m[1]; unit = `Suite ${m[2].toUpperCase()}`; }
  else if (quadrant && (m = /^(.*\b(?:NW|NE|SW|SE))[ ,]+(?:FL(?:OOR)? ?)?(\w[\w-]*)$/i.exec(t))) { t = m[1]; unit = /^FL(OOR)?/i.test(s.slice(m[1].length).trim()) ? `${nth(m[2])} floor` : `Unit ${m[2].toUpperCase()}`; }
  return { street: t, unit };
}
// Every floor the text names: "7TH, 8TH & 9TH FLOORS", "FLOORS 7 THROUGH 9", "7TH FLOOR: 35,713".
// One floor reads "7th floor", several "Floors 2 and 7 to 9".
export const floorsInText = (T) => {
  const m = /\b(?:SUITE|STE\.?)\s*#?\s*(\d\w*(?:-\w+)*)/.exec(T); if (m) return `Suite ${m[1]}`;
  const on = new Set(), O = '(\\d{1,2})(?:ST|ND|RD|TH)', TO = ' ?(?:-|TO|THROUGH|THRU) ?', add = (a, b = a) => { if (+b >= +a && b - a <= 60) for (let n = +a; n <= +b; n++) on.add(n); };
  for (const [, a, b] of T.matchAll(new RegExp(`\\bFLOORS (\\d{1,2})${TO}(\\d{1,2})\\b`, 'g'))) add(a, b);
  for (const [, a, b] of T.matchAll(new RegExp(`\\b${O}${TO}${O} (?:FLOORS|FLS)\\b`, 'g'))) add(a, b);
  for (const [, list] of T.matchAll(new RegExp(`\\b((?:\\d{1,2}(?:ST|ND|RD|TH),? (?:(?:&|AND) )?)+\\d{1,2}(?:ST|ND|RD|TH)) (?:FLOORS|FLS)\\b`, 'g'))) for (const [, n] of list.matchAll(/(\d+)/g)) add(n);
  for (const [, n] of T.matchAll(new RegExp(`\\b${O} (?:FLOOR|FL)\\b`, 'g'))) add(n);
  if (!on.size) { const f = /\b(?:FLOOR|LEVEL) (\d{1,2})\b/.exec(T); if (f) add(f[1]); }
  const n = [...on].filter((x) => x > 0).sort((a, b) => a - b); if (!n.length) return ''; if (n.length === 1) return `${nth(n[0])} floor`;
  const runs = []; for (const x of n) { const r = runs[runs.length - 1]; if (r && x === r[1] + 1) r[1] = x; else runs.push([x, x]); }
  const parts = runs.map(([a, b]) => (a === b ? `${a}` : `${a} to ${b}`)); return `Floors ${parts.length > 1 ? `${parts.slice(0, -1).join(', ')} and ${parts[parts.length - 1]}` : parts[0]}`;
};
const highest = (s) => (/suite|unit/i.test(s || '') ? 0 : Math.max(0, ...(String(s || '').match(/\d+/g) || []).map(Number))); // of "Floors 2, 14 and 21"
export const topFloor = (s) => Math.max(0, ...[...String(s || '').matchAll(/(\d+)(?:st|nd|rd|th)? floor|floors? (\d+)/gi)].map((m) => +(m[1] || m[2])));

// Area stated in a description: the working area when it says so, else the first figure.
export function areaInText(T) {
  const n = (s) => +s.replace(/[,' ]/g, ''), F = '(\\d{1,3}(?:,\\d{3})+|\\d{3,7})(?:\\.\\d+)?';
  const unit = '\\+?/?-? ?(?:SQ(?:UARE)?\\.? ?\\/?(?:FEET|FOOT|FT)\\.?|S\\.?F\\.?|GSF|RSF|SFT)\\b';
  const best = new RegExp(`(?:AREA AFFECTED BY WORK|WORK AREA|RENOVATION AREA|AREA OF WORK|SF OF WORK)\\W{0,4}(?:IS |OF )?${F}`).exec(T) || new RegExp(`${F} ?${unit} OF (?:WORK|RENOVATION)`).exec(T) || new RegExp(`${F} ?${unit}`).exec(T);
  // "7th floor: 12,500. 8th floor: 11,400." is one job on several floors.
  const each = [...T.matchAll(new RegExp(`\\b\\d{1,2}(?:ST|ND|RD|TH) (?:FLOOR|FL)\\.?: ?${F}`, 'g'))].map((m) => n(m[1]));
  const v = each.length > 1 ? each.reduce((a, b) => a + b, 0) : best ? n(best[1]) : 0; return v >= 200 && v <= 3e6 ? v : null;
}

// ------------------------------------------------------------ tenant names in permit text
const STOP = /^(PRE ?-?BUIL[DT]|WHITE ?-?BOX|SPEC SUITES?|LANDLORD|OWNERS?|TENANTS?|NEW TENANTS?|EXISTING TENANTS?|FUTURE TENANTS?|VACANT|TBD|PHASE.*|SCOPE.*|DEMO.*|FLOOR.*|SUITE.*|STE.*|BLDG.*|BUILDING.*|BASE BUILDING|OFFICES?|BATH ?ROOMS?|REST ?ROOMS?|CORRIDOR|PLANS?|INTERIOR.*|EXTERIOR.*|COMMERCIAL.*|RETAIL.*|MEDICAL.*|RESTAURANT.*|A |AN |THE |THIS .*|NEW .*|EXISTING.*|PROPOSED.*|RENOVATION.*|ALTERATION.*|TENANT .*|FIT.?OUT.*|BUSINESS|SHELL.*|LEVEL.*|UNIT.*|LOT .*|PARKING.*|ROOF.*|USE|OCCUPANCY|WORK|SPACE|LESSEE|SIGNS?|SIGNAGE|LIMITED .*|THE PROJECT.*|PERMIT.*|REVISION.*|CONSTRUCT.*|INSTALL.*|REPLACE.*|REMOVE.*|REPAIR.*|\d.*)$/;
const TRIM = /[\s,;:-]*\b(CORPORATE OFFICES?|OFFICES?|OFFICE SPACE|HEADQUARTERS|HQ|SPACE|FIT ?-?OUT|BUILD ?-?OUT|TENANT FIT ?-?OUT|RENOVATIONS?|INTERIOR|INTERIORS|PROJECT|EXPANSION|RELOCATION|SUITE|TENANT|IMPROVEMENTS?)$/;
const END = '(?=\\s*(?:[.,;:/()]|\\bTO (?:INCLUDE|BE|DEMO|CONSTRUCT)|\\b(?:ON|AT|IN|WITH|WHICH|INCLUDING|CONSISTING|LOCATED|AS|PER|INTERIOR|FOR)\\b|$))', NAME = "([A-Z0-9][A-Z0-9&'.\\-+ ]{1,59}?)";
const PATTERNS = {
  all: [new RegExp(`\\bTO SUIT (?:NEW )?TENANT[ :-]+${NAME}${END}`), new RegExp(`\\bFOR (?:NEW )?TENANT[ :-]+"?${NAME}"?${END}`), new RegExp(`\\bTENANT(?: NAME)? ?[:=] ?"?${NAME}"?${END}`), new RegExp(`\\bNEW TENANT[ :-]+"?${NAME}"?${END}`)],
  // "(EXAMPLE CO - BUILDOUT PHASE.)", "EXAMPLE CO - 9TH AVENUE OFFICE FIT-OUTS - ", "RENOVATION OF EXAMPLE CO INCLUDING"
  ny: [/\(([A-Z][A-Z0-9&'. ]{1,40}?) ?-? ?(?:OFFICES? )?(?:RENOVATIONS?|BUILD ?-?OUTS?|FIT ?-?OUTS?|EXPANSION|RELOCATION|DAY (?:2|TWO))\b[^)]*\)/, /^([A-Z][A-Z0-9&'. ]{2,40}?) - [^-]*\b(?:FIT ?-?OUTS?|BUILD ?-?OUTS?) - /, /\bRENOVATIONS? (?:OF|FOR) ([A-Z][A-Z&'.-]*(?: [A-Z&][A-Z&'.-]*){0,3}) INCLUDING\b/,
    /\bFOR ((?:[A-Z][A-Z0-9&'.-]*)(?: [A-Z&][A-Z0-9&'.-]*){0,4}) ON (?:THE )?(?:ENTIRE |PARTIAL |PART OF (?:THE )?)?\d+(?:ST|ND|RD|TH) (?:MARKETING |CONSTRUCTION )?FL/,
    /\bFLOORS? \(([A-Z][A-Z'.-]+ (?:&|AND) [A-Z][A-Z'.-]+)\)/], // a firm of two names, right after the floor it takes
  // "For ... as per plans" introduces a room as often as a client, so there the name must say what
  // it is: a school, a hospital, or a firm with its legal form.
  nyNamed: [/\bFOR (?:THE )?([A-Z][A-Z&'.-]*(?: [A-Z&][A-Z&'.-]*){1,6}?)(?= AS (?:PER|SHOWN|INDICATED)\b|\. *$|\. NO CHANGE)/],
  dc: [/\bSUITE [\w-]+ FOR ([A-Z][A-Z0-9&'. -]{2,50}?) TO INCLUDE\b/, /\b(?:SQUARE FEET|SQ\.? ?FT|SF|OCCUPANTS?)\. ?((?:[A-Z]+ [A-Z]\. )?[A-Z][A-Z0-9&'+ -]{1,50}?)\.?(?: FAST TRACK REVIEW REQUEST\.?)?$/],
  HOWA: [/^(?:BLDG\.? ?[\w-]+ ?[/,] ?)?(?:SUITES?|STE\.?|UNIT)[ #:]*[\w ,&-]{1,20}? ?\/ ?([^/]{2,60}?) ?\//, /^([^/]{2,60}?) ?\/ ?(?:SUITES?|STE\.?|UNIT)[ #:]*[\w ,&-]{1,20}? ?\//],
  FRED: [/\b(?:EXISTING|NEW) TENANT[ ,]+(?:CHANGE OF SPACE|ADDITION|ALTERATIONS?|RENOVATIONS?|FIT ?-?OUT|EXPANSION|INTERIOR ALTERATIONS?)? ?(?:-|FOR) ?([^-/.]{2,60}?) ?(?:-|\.|$)/],
  GAIT: [/^([A-Z][A-Z0-9&'. -]{2,40}?) USE (?:AND|&) OCCUPANCY$/],
  area: [/\bSUITE ?#? ?[\w-]+ ?= ?[\d,]+ ?SF ?\(([^)]{2,60})\)/],
};
// A name cut from permit text, or ''. Anything that could be a person, a competitor or a
// building word is left in the scope text for the reader.
export function tenantInText(raw, region, county = '') {
  const T = squash(cleanText(raw).toUpperCase().replace(/[‘’]/g, "'").replace(/[“”]/g, '"'));
  const list = [...PATTERNS.all, ...(region === 'NY' ? PATTERNS.ny : region === 'DC' ? PATTERNS.dc : []), ...(PATTERNS[county] || []), ...PATTERNS.area, ...(region === 'NY' ? PATTERNS.nyNamed : [])];
  for (const p of list) {
    let x = squash((p.exec(T) || [])[1]).replace(/^["'*( -]+|["'*) -]+$/g, ''); if (!x) continue;
    for (let i = 0; i < 4 && TRIM.test(x); i++) x = squash(x.replace(TRIM, ''));
    if (x.length < 2 || x.length > 60 || STOP.test(x) || FITOUT.test(x) || /\b(FLOOR|SQ|SF|(REST|BATH)?ROOMS?|TOILETS?|LOBB(Y|IES)|PERMIT|ALTERATIONS?|RENOVATIONS?|WALLS?|DOORS?|ONLY|EXISTING|WORK|SCOPE|USE|FROM|AND THE|VACANT|REVIEW|REQUEST|AFFECTED|PHASE|AVENUE|STREET)\b/.test(x) || (PATTERNS.nyNamed.includes(p) && !hasLegalOrInstitution(x)) || isCompetitor(x) || isGeneric(x) || /^PROJECT\b/.test(x)) continue;
    const name = tradeName(x); if (name) return name;
  }
  return '';
}

// ------------------------------------------------------------ classify
// The plain names of the AV a text asks for, such as "sound system".
export const avIn = (T) => AV.filter(([, r]) => r.test(T)).map(([k]) => k);
// What an occupant's name suggests when the certificate says no more than "office". It is weak
// evidence, so it only lowers a lead.
const NAME_HINT = re('THERAP(Y|IES|ISTS?)|PSYCHOTHERAPY|PSYCHIATR\\w*|COUNSELING|DENTAL|DENTISTRY|ORTHODONTI\\w+|CHIROPRACTIC|ACUPUNCTURE|DERMATOLOGY|PEDIATRICS?|OPTOMETRY|CLINICS?|WELLNESS|MED ?SPA|REHAB(ILITATION)?|HOME ?CARE|HOME HEALTH|MEDICAL (GROUP|PRACTICE|SOLUTIONS|ASSOCIATES|CENTERS?|OFFICES?)|CANNABIS|DISPENSARY|CBD|BUDZ?|YOGA|PILATES|FITNESS|GYM|SALONS?|SPA|BARBERS?|NAILS|LASH(ES)?|TATTOO|CASH EXPRESS|CHECK CASHING|PAWN|LIQUORS?|SMOKE SHOP|MARKET|GROCERY|CAFE|RESTAURANT|LAUNDR(Y|OMAT)|DRY CLEAN\\w*|CLEANING|JANITORIAL|LANDSCAP\\w*|MOVERS|TOWING|ROOFING|PLUMBING');
// A landlord's own company on the occupant line: "400 Example Street Owner LLC" at 400 Example St.
const isLandlord = (name, address) => isHolding(name, address) && (/\b(OWNERS?|LANDLORD|LESSOR|LESSEE|PROPCO|PROPERTY)\b/i.test(name) || new RegExp(`\\b${(/^\d+/.exec(address) || ['none'])[0]}[A-Z]?\\b`).test(name));
// How to attend the bid meeting is not what a bid is for.
const MEETING = /[^.;]*\b(PRE ?-?(BID|PROPOSAL|SUBMISSION)|BID OPENING|WILL BE (HELD|CONDUCTED)|ATTEND\w*)\b[^.;]*[.;]?/g;
const CLASS_SPACE = { O: 'office', W: 'education', M: 'worship', P: 'assembly', Q: 'assembly', J: 'assembly', I: 'health', Y: 'civic', H: 'hotel' };
const BECOMES = /\b(?:CONVER\w+|CHANG(?:E|ES|ED|ING))\b[^.;]{0,90}?\b(?:TO|INTO)\b(?: (?:AN?|THE|NEW|BE|PROPOSED))* ([^.;]{3,70})/;
const HOUSE = re('SINGLE ?-?FAMILY|TWO ?-?FAMILY|SFD|HOME ?-?OFFICE|BED ?ROOMS?|POWDER ROOMS?|LIVING (ROOM|AREA)|HOME ?OWNERS?|ROW ?HOUSE|TOWN ?HOUSE|DWELLING|RESIDENTIAL UNIT|(MAIN|EXISTING) RESIDENCE|RESIDENTIAL GARAGE');
const FLATS = re('CONDO(MINIUM)?S?|APARTMENTS?|MULTI ?-?FAMILY|RESIDENTIAL (BUILDING|UNITS)');
const spaceWords = (S) => (SPACES.find(([, r]) => r.test(S)) || [''])[0];
const has = (k, T) => W[k].test(T), FULL = new Set(['office', 'education', 'civic', 'assembly', 'worship']);

// A long notice is cut for the page; when the cut drops the sentence that names AV, that sentence is
// added after the cut so the record shows why the bid counts as AV.
export function bidScope(text, max = 400) {
  const t = cleanText(text), cut = cleanScope(t, max); if (!cut.endsWith('...')) return cut;
  const s = t.split(/(?<=[.;])\s+/).find((x) => avIn(upper(x).replace(MEETING, ' ')).length); if (!s || cut.includes(s)) return cut;
  const add = cleanScope(s, 220); return `${cleanScope(t, max - add.length - 1)} ${add}`;
}
export function classify(l) {
  const x = l._; if (!x || x.sealed) return l; // settled when it was fetched: from the last good pull, or a home
  const f = l.f, bid = l.kind === 'bid', T = bid ? scopeText(x.text).replace(MEETING, ' ') : scopeText(x.text), S = T.replace(NOT_OFFICE, ' ');
  f.rooms = ROOMS.filter(([, r]) => r.test(T)).map(([k]) => k); if (!f.rooms.length) delete f.rooms;
  // A bid is for what its title says. When only the notice text names AV ("exhibit casework,
  // interactives, AV/media"), f.av still lists it for the page, marked avInText: the bid is for
  // something wider and scores as such.
  f.av = avIn(bid ? upper(x.title || l.title) : T); if (bid && !f.av.length && (f.av = avIn(T)).length) f.avInText = true; if (!f.av.length) delete f.av;
  if (!f.floors) { const t = bid ? '' : floorsInText(T); if (t) f.floors = t; if (x.bclass !== undefined && topFloor(t) >= 2) x.upper = true; }
  if (!f.sqft && x.areaFromText) { const a = areaInText(T); if (a) { f.sqft = a; f.sqftOf = 'work'; } }
  const room = (f.rooms || []).some(isRoom), inside = room || !!f.av; // a named room, or AV, means somebody will use the inside
  if (bid) { f.space = 'civic'; f.spaceBasis = 'use'; x.sig = {}; f.scope = bidScope(x.text); return size(l); }
  const named = !f.tenant && l.kind === 'project' && x.text ? tenantInText(x.text, l.region, x.county) : '';
  if (l.kind === 'occupancy' && /\bCOMMUNITY CENTER\b/.test(upper(f.use))) { x.use = 'assembly'; x.codeNo = ''; } // a city's recreation centre, whatever game is played in it
  if (l.kind === 'occupancy' && f.tenant && isLandlord(f.tenant, l.address)) { f.owner ||= f.tenant; delete f.tenant; delete f.tenantBasis; }

  // A conversion is about what the space becomes: "medical office to school" is a school.
  const conv = /\b(CHANGE ((OF|IN|THE) )?(USE|OCCUPANCY)|CONVER(T|TS|SION|TING)|CHANGE OF THE USE|CHANGING (USE|THAT|THE)|ADAPTIVE RE ?-?USE)\b/.test(T);
  const to = (conv && (BECOMES.exec(T) || [])[1]) || '', toSpace = to && (spaceWords(` ${to} `.replace(NOT_OFFICE, ' ')) || (/\bASSEMBLY\b/.test(to) ? 'assembly' : '')), goal = ` ${to} `.replace(NOT_OFFICE, ' '), K = to && (toSpace || ['food', 'retail', 'retailSoft', 'clinic', 'care', 'other'].some((k) => has(k, ` ${to} `))) ? ` ${to} ` : T;

  // Work
  const adds = /\b(NEW|\d+ ?-?STORY|REAR|SIDE|SF|SQUARE FOOT|VERTICAL|HORIZONTAL|BUILDING|CLASS ?ROOM|STORY) ADDITION\b|(?<!\bIN )\bADDITION (TO (THE |AN? )?(EXISTING|BUILDING|SCHOOL|CHURCH)|AND (ALTERATION|RENOVATION|INTERIOR)|ON )|\bADDITION OF (AN? )?(NEW )?(\d|SECOND|THIRD|FLOOR|WING|STORY)|\bENLARGEMENT\b|\b(VERTICAL|HORIZONTAL|BUILDING|SCHOOL|CAMPUS) EXPANSION\b/.test(T);
  x.isNew ||= /\bFOUNDATIONS? (ONLY )?FOR (AN? |THE )?(FUTURE|NEW|PROPOSED)\b|^\W*NEW COMPLETE BUILD/.test(T) || undefined;
  f.demoOnly = !x.isNew && (x.demo || (DEMO.test(T) && !BUILDS.test(T))) || undefined;
  f.prebuilt = PREBUILT.test(T) || undefined;
  f.work = x.isNew ? 'new' : x.isAddition || adds ? 'addition' : f.demoOnly ? 'demo' : x.conv || conv ? 'conversion' : x.isFitout || /\b(FIT ?-?OUTS?|FIT ?-?UPS?|BUILD ?-?OUTS?|NEW (OFFICE )?TENANT|FOR NEW OFFICES?( SPACE)?|TENANT (IMPROVEMENTS?|LAYOUT)|FIRST TENANT|RELOCATION OF (THE )?(OFFICES?|TENANT|HEADQUARTERS))\b/.test(T) ? 'fitout' : 'alteration';
  f.newTenant = l.kind !== 'occupancy' && (['new', 'addition', 'conversion', 'fitout'].includes(f.work) || x.isFitout) || undefined;

  // Space: stated use, then class, then words
  const words = toSpace || spaceWords(S), about = to || T;
  // A condominium of offices, shops or clinics is no apartment building, whatever share of it the
  // tax lot file counts as offices. A unit in an office tower is not a home. And a church hall, a
  // classroom, a hospital's floor or a tenant's space in a building with flats above it is not
  // apartment work.
  const flats = FLATS.test(about) || /\b(DWELLINGS?|RESIDENTIAL|RESIDENCES?|AMENIT(Y|IES))\b/.test(about) || (words === 'assembly' && SHARED.test(about));
  if (x.residential && !f.units && !flats && BUSINESS_CONDO.test(x.bclass || '')) x.residential = x.home = false;
  if (x.residential && !x.isNew && (x.home ? x.officeShare >= 0.5 : !flats && (FULL.has(words) || room || (x.officeShare >= 0.5 && (x.upper || /\bTENANT\b/.test(T))) || (has('clinic', T) && f.valuation >= 1e6)))) x.residential = x.home = false;
  const toHomes = /\b(CONVER\w+|CHANGE)[^.]{0,60}\b(TO|INTO) (A )?(RESIDENTIAL|DWELLING|APARTMENTS?|MULTI ?-?FAMILY)/.test(T);
  // A change of use on the ground floor that names no new use may become a shop or a restaurant.
  const [byClass, how] = toSpace || (conv && !x.upper && !words) ? [''] : classSpace(l, T, S), free = l.kind === 'project' && !x.use && !byClass;
  x.homeWork = free && !x.residential && ['', 'office', 'lab'].includes(words) && HOUSE.test(T) || undefined; // a house in a feed that does not mark houses
  if (free && !x.homeWork && FLATS.test(T) && (!words || ((x.isNew || conv) && ['office', 'assembly'].includes(words)))) { x.residential = true; const n = +(/\b(\d{1,3}) ?-?(DWELLING |RESIDENTIAL |CONDO\w* |APARTMENT |RENTAL )?UNITS?\b/.exec(T) || [])[1]; if (n && !f.units) f.units = n; }
  if (x.residential || toHomes) residential(l, x, T);
  else if (x.useOfBuilding && narrowed(T, S)) { f.space = narrowed(T, S); f.spaceBasis = 'words'; }
  else if (x.use && x.use !== 'business') { f.space = x.use; f.spaceBasis = 'use'; }
  else if (x.use === 'business') { f.space = byClass || (words || 'business'); f.spaceBasis = 'use'; }
  else if (byClass) { f.space = byClass; f.spaceBasis = how === 'words' ? 'words' : 'class'; }
  else if (words) { f.space = words; f.spaceBasis = 'words'; }
  else if (l.kind === 'project' && has('clinic', T)) { f.space = 'health'; f.spaceBasis = 'words'; }
  else if (named && /\bUSE (AND|&) OCCUPANCY\b/.test(T)) { f.space = 'business'; f.spaceBasis = 'words'; }
  else { f.space = 'unstated'; f.spaceBasis = 'none'; }
  // The last thing to go by is who owns the building: a university, a hospital, a city. Not for a
  // suite let to somebody else.
  const own = l.kind === 'project' && f.owner ? ownerSays(f.owner) : '', orIts = own || (l.kind === 'project' && f.owner && /^(|-|[RLOY].*|[^A-Z].*)$/.test(x.bclass || '') ? ownerKindSays(f) : '');
  if (orIts && (conv || adds || FITOUT.test(T)) && (f.space === 'unstated' || how === 'thin') && !named && !/\b(TENANT|SUITE|LEASED SPACE)\b/.test(T)) { f.space = orIts; f.spaceBasis = 'owner'; }
  x.oneRoom = /\b(CLASS ?)?ROOM ?#? ?\d{1,4}[A-Z]?\b/.test(T) && !/ROOMS\b/.test(T) || undefined;
  if (l.kind === 'project' && f.space === 'assembly' && /\bLIBRARY\b/.test(T) && x.public) f.space = 'civic';
  // A prep room turned into a classroom is work in the same school, not a new use of the building.
  if (f.work === 'conversion' && toSpace && toSpace === (x.use || CLASS_SPACE[(x.bclass || '')[0]])) { f.work = 'alteration'; delete f.newTenant; if (f.space === toSpace && f.spaceBasis === 'words') f.spaceBasis = 'class'; }
  // How well the record shows the use: 'stated' by the publisher, by the building's class and the
  // description together, by the description and the owner's name together, or by a classroom being
  // built; 'class' when the description is silent and the class or the owner's name says it;
  // 'thin' for one weak sign. New Jersey's group A-4 holds gyms and pools as well as arenas.
  f.proof = x.njCode === 'A-4' ? 'thin' : f.spaceBasis === 'use' || (f.space === 'education' && (f.rooms || []).includes('classroom')) || (f.spaceBasis === 'class' && (words === f.space || inside)) || (own && own === f.space && words === own) ? 'stated' : (f.spaceBasis === 'class' && how === 'class') || (own && own === f.space) ? 'class' : f.spaceBasis === 'none' ? undefined : 'thin';
  if (l.kind === 'occupancy' && f.space === 'office' && f.tenant && NAME_HINT.test(upper(f.tenant))) f.nameHint = true;

  // Signals KEEP reads, so that a description that may not be kept (homes) need not be.
  const first = (r) => { const m = r.exec(T); return m ? m.index : 1e9; }, strong = STRONG_FITOUT.test(T), fit = FITOUT.test(T) || inside, inAt = first(INSIDE), office = re('OFFICES?').test(K === T ? S : goal);
  // Nothing in the text says what is being built, so a word about what the work is for decides.
  const plain = !inside && !words, swap = plain && SWAP.test(T) && !REBUILT.test(T);
  // Outside or plant work that comes first, with nothing but "finishes" or "office building" after it.
  const before = (k) => [...T.slice(0, first(STRONG_FITOUT)).matchAll(new RegExp(W[k].source, 'g'))].length;
  const leads = (k) => has(k, T) && (!fit || (plain && before(k) >= 2) || (!strong && !inside && first(W[k]) < inAt));
  x.sig = { room, fit, strong, office, adds, temporary: has('temporary', T), revision: W.revision.test(T.trim()), exterior: leads('exterior'), systems: leads('systems') || (plain && FOR_PLANT.test(T)), lighting: has('lighting', T), swap,
    common: !toSpace && has('common', T) && (!fit || (plain && FOR_REST.test(T) && !(f.valuation >= 1e6 && f.sqft >= 1e4)) || (plain && !/\b(PARTITIONS?|MILL ?WORK|CEILINGS?|TENANT|SUITE|SPACE|AREAS?|RECEPTION|FIT ?-?OUT|BUILD ?-?OUT)\b/.test(T) && /\bINTERIOR (RENOVATIONS?|ALTERATIONS?|REMODEL\w*)( WORK)?( (TO|OF|AT|ON|THE|IN|EXISTING|\w+ FLOORS?))* (LOBB|CORRIDOR|REST ?ROOM|BATH ?ROOM|TOILET|STAIR|ELEVATOR LOBB|VESTIBULE)/.test(T)) || (plain && /^\W*((BATH|REST|TOILET) ?ROOMS? (RENOVATION|ALTERATION|UPGRADE)|[^.]{0,60}\bFIRE[ -](RESISTANCE )?RATED PARTITION)/.test(T))),
    food: has('food', K), retail: has('retail', K), retailSoft: has('retailSoft', K), shop: has('shop', K), clinic: has('clinic', K), care: has('care', K), other: has('other', words ? K.replace(/\bPARKING GARAGES?\b|\bEXISTING WAREHOUSE\b(?! (BUILDING|SPACE|FACILITY))/g, ' ') : K), utility: has('utility', T), test: /^\W*TEST( PERMIT| RECORD| CASE)?\W*$/.test(T), words };
  if (named && l.kind === 'project') { f.tenant = named; f.tenantBasis = 'permit-text'; }
  if (x.text && l.kind !== 'occupancy' && f.space !== 'home') f.scope = cleanScope(x.text);
  return size(l);
}

// Tax classes of condominiums that hold offices, shops, clinics or hotels, and no homes.
const BUSINESS_CONDO = /^R[ABCGHIKPSW]/, CONDO_SPACE = { RB: 'office', RH: 'hotel' }, TENANT_WORK = /\b(TENANT|SUITE|LEASED SPACE|FIT ?-?OUTS?|BUILD ?-?OUTS?)\b/;
// [space, how]. how is 'class', 'words' when the description decided it, or 'thin' when the class
// is all there is and says little: interior work on the ground floor, or a downtown zone in DC.
function classSpace(l, T, S) {
  const x = l._, f = l.f;
  if (x.isNew) return ['']; // the lot's class is the building that stood there before
  if (x.njClass) return [/^15[AB]$/.test(x.njClass) ? 'education' : x.njClass === '15C' ? 'civic' : /\b(HOSPITAL|MEDICAL CENTER)\b/.test(upper(x.njText)) ? 'health' : x.njClass === '15D' && /\b(CHURCH|SYNAGOGUE|TEMPLE|MOSQUE|PARISH|CONGREGATION|WORSHIP|RECTORY)\b/.test(upper(x.njText)) ? 'worship' : '', 'class'];
  // Downtown Washington, or a tenant's suite upstairs in another commercial zone.
  if (x.zone !== undefined) return [((/^D(-|\d|$)/.test(x.zone || '') && (x.upper || f.sqft >= 5000) && (FITOUT.test(T) || /\bINTERIOR\b/.test(T))) || (/^(N?MU|CG|PDR|SEFC|STE|ARTS)\b/.test(x.zone || '') && x.upper && TENANT_WORK.test(T))) && !spaceOtherThanOffice(S) && !HOUSE.test(T) ? 'office' : '', 'thin'];
  if (x.bclass === undefined) return [''];
  // New York's lot file misses a lot now and then: a tenant's fit-out upstairs is an office there too.
  if (!x.bclass) return x.upper && TENANT_WORK.test(T) && !spaceOtherThanOffice(S) && !has('clinic', T) ? ['office', 'thin'] : [''];
  const own = CLASS_SPACE[x.bclass[0]] || CONDO_SPACE[x.bclass] || '', sp = own && own !== 'office' ? own : x.officeShare >= 0.5 ? 'office' : own; // a school's own building stays a school, however its floors are counted
  // A condominium of shops and offices has its shops on the lowest floors.
  if (!sp) return /^R[CI]/.test(x.bclass) && x.upper ? (narrowed(T, S) ? [narrowed(T, S), 'words'] : spaceWords(S) ? [''] : ['office', highest(f.floors) >= 4 ? 'class' : 'thin']) : [''];
  // Words for one kind of place beat a building of offices: a school or a clinic on floor 5, with
  // or without its own offices. A lab or a public office counts only when no office is named.
  const narrow = sp === 'office' && narrowed(T, S); if (narrow) return [narrow, 'words'];
  if (x.upper || spaceWords(S) || ROOMS.some(([, r]) => r.test(T))) return [sp, 'class'];
  return STRONG_FITOUT.test(T) || /\b(GENERAL CONSTRUCTION|INTERIOR|CEILINGS?)\b/.test(T) ? [sp, 'thin'] : [''];
}
// What an owner's own name says: a university, a hospital, a church, a museum, a hotel.
function ownerSays(owner) {
  const o = upper(owner); if (/\bHEALTH *$|\b(HOSPITALS?|MEDICAL CENTER|HEALTH SYSTEM)\b/.test(o)) return 'health';
  return isInstitution(owner) || /\bHOTELS?\b/.test(o) ? spaceWords(o) : '';
}
// And what its kind says when its name does not: a city's building is a public one, and a union's
// or a society's own building is its offices.
const ownerKindSays = (f) => (isPublic(f.owner) || f.ownerKind === 'public' ? 'civic' : (isInstitution(f.owner) || f.ownerKind === 'institution') && !/\bCEMETERY\b/.test(upper(f.owner)) ? 'office' : '');
const NARROW = [['health', new RegExp(`${W.clinic.source}|\\b(HOSPITALS?|HEALTH CENTERS?)\\b`)], ...['worship', 'lab', 'civic'].map((k) => SPACES.findLast(([n]) => n === k)), ['education', re('SCHOOLS?|ACADEMY|UNIVERSITY|COLLEGE|YESHIVA|P\\.? ?S\\.? ?\\d+')]];
const BEATS = new Set(['health', 'worship', 'education']);
const narrowed = (T, S) => (NARROW.find(([k, r]) => r.test(T) && (BEATS.has(k) || !re('OFFICES?').test(S))) || [''])[0];
const spaceOtherThanOffice = (S) => { const w = spaceWords(S); return w && w !== 'office'; };

function residential(l, x, T) {
  const f = l.f; l.kind = 'residential'; x.home = !!x.home && !(f.units > 3);
  if (x.home) { l.type = 'High-end home'; f.space = 'home'; f.spaceBasis = 'use'; return; }
  l.type = 'Apartment building'; x.shared = SHARED.test(T.replace(/\b(LOUNGE|LIBRARY) (CHAIR|AREA OF)/g, ' '));
  f.space = 'amenity'; f.spaceBasis = x.shared ? 'words' : 'none'; // a big new building may well have such rooms, but most records do not say so
  x.aptOk = x.shared ? f.units === undefined || f.units > 3 || !!x.multi : x.isNew && f.units >= 50;
}

// One band per lead, from the first measure that exists: cost, area, fee, units. Three kinds of job
// are measured another way. An apartment building by its homes, since its cost is the cost of a
// tower. A demolition by its floor area, since its cost is not the cost of what follows. A job under
// $1 million, and a public school's at any cost, by the smaller of cost and area: under 2,500 sq ft
// there is one meeting room at most, and New York's School Construction Authority files $400,000
// and more for one room. Work in one numbered room is small.
const BANDS = { cost: [5e6, 1e6, 25e4], area: [5e4, 1e4, 2500], fee: [1e5, 2e4, 5e3], units: [200, 100, 50] };
const bandOf = (basis, v) => BANDS[basis].findIndex((n) => v >= n) >>> 0;
export function size(l) {
  const f = l.f, work = f.sqft && (f.sqftOf !== 'building' || f.work === 'new') ? f.sqft : 0;
  const all = [['cost', f.valuation], ['area', work], ['fee', f.fee], ['units', f.units]].filter(([, v]) => v > 0);
  if (l.kind === 'residential' && f.space !== 'home') all.sort((a, b) => (b[0] === 'units') - (a[0] === 'units'));
  if (f.demoOnly) all.sort((a, b) => (b[0] === 'area') - (a[0] === 'area'));
  else if (f.valuation < 1e6 || (f.gov && f.space === 'education')) all.sort((a, b) => (['cost', 'area'].includes(a[0]) && ['cost', 'area'].includes(b[0]) ? bandOf(...b) - bandOf(...a) : 0));
  const [basis, v] = all[0] || ['', 0];
  delete f.sizeBasis;
  if (!basis) f.sizeBand = f.work === 'new' && l.kind === 'project' ? 'large' : 'unknown';
  else { const [a, b, c] = BANDS[basis]; f.sizeBand = v >= a ? 'major' : v >= b ? 'large' : v >= c ? 'mid' : 'small'; f.sizeBasis = basis; }
  if (l._ && l._.oneRoom) f.sizeBand = 'small';
  if (l.kind === 'occupancy' && !f.tenant) { f.sizeBand = 'unknown'; delete f.sizeBasis; }
  for (const k of Object.keys(f)) if (f[k] === undefined || f[k] === '' || f[k] === null) delete f[k];
  return l;
}
