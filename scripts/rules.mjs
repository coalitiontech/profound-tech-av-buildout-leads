// What a lead scores (RULES, GRADES) and which services fit it (NEEDS, PLAN).
import { isPublic, isFirmOwner } from './names.mjs';
import { avRooms } from './classify.mjs';
import { roomProject } from './bids.mjs';

// ============================================================ RULES
// [id, group, label, points, test(lead)]. The Scoring tab is generated from this table. One fact is
// paid once. A lead gets one Timing rule, one stage (ev-new and ev-prebuilt say something else and
// come on top), one step of the Fit ladder, from "names AV" down to "private home", and one Size
// rule. In Contact the tenant counts most, since it buys for its own rooms, and the landlord counts
// only while no tenant is named: otherwise the spelling of a landlord's name would decide a grade.
// The most a lead can have is 18 + 16 + 24 + 14 + 28.
const big = (l) => l.f.work === 'new' || ['large', 'major'].includes(l.f.sizeBand), huge = (l) => l.f.work === 'new' || l.f.sizeBand === 'major';
const bid = (l) => l.kind === 'bid', built = (l) => l.kind === 'project' || l.kind === 'residential', place = (l) => l.kind === 'project' || l.kind === 'occupancy';
const aged = (l, a, b) => !bid(l) && l.age >= a && l.age <= b, org = (l, ...k) => l.contacts.some((c) => c.org && k.includes(c.roleKey)), reach = (c) => !!(c.phone || c.email);
const FULL = ['office', 'education', 'civic', 'assembly', 'worship'], band = (l, b) => !bid(l) && l.f.sizeBand === b, avBid = (l) => l.type === 'Public bid for AV';
const av = (l) => !!l.f.av && !l.f.avInText && !l.f.demoOnly && (!bid(l) || avBid(l)), room = (l) => !bid(l) && !av(l) && !l.f.demoOnly && avRooms(l.f.rooms).length > 0, PART = ['health', 'hotel', 'lab', 'amenity'];
const space = (l, proof) => place(l) && !av(l) && !room(l) && FULL.includes(l.f.space) && l.f.proof === proof;
const buyer = (l) => l.contacts.some((c) => c.roleKey === 'buyer' && reach(c));
// Who will use the space: a tenant that is not a public body, or an owner that works there itself.
// An owner line names a church or a museum, not the office in it that buys, so it counts for less.
const publicBody = (l) => isPublic(l.f.tenant) || (l.f.ownerKind === 'public' && /\bSCHOOLS?\b/i.test(l.f.tenant)), named = (l) => !!l.f.tenant && !publicBody(l);
const ownUse = (l) => place(l) && !l.f.tenant && !!l.f.owner && (isFirmOwner(l.f.owner) || (l.f.ownerKind === 'institution' && FULL.includes(l.f.space) && l.f.space !== 'office'));
export const RULES = [
  ['t-14', 'Timing', 'Event in the last 14 days', 18, (l) => aged(l, 0, 14)],
  ['t-30-big', 'Timing', 'Event 15 to 30 days ago on a job of about $1M or more or a new building, which has barely started', 18, (l) => aged(l, 15, 30) && built(l) && big(l)],
  ['t-30', 'Timing', 'Event 15 to 30 days ago', 14, (l) => aged(l, 15, 30) && !(built(l) && big(l))],
  ['t-60-big', 'Timing', 'Event 31 to 60 days ago on a job of about $1M or more, still early for its size', 14, (l) => aged(l, 31, 60) && built(l) && big(l)],
  ['t-60', 'Timing', 'Event 31 to 60 days ago', 8, (l) => aged(l, 31, 60) && !(built(l) && big(l))],
  ['t-120-big', 'Timing', 'Event 61 to 120 days ago on a job of about $5M or more or a new building', 8, (l) => aged(l, 61, 120) && built(l) && huge(l)],
  ['t-120', 'Timing', 'Event 61 to 120 days ago', 3, (l) => aged(l, 61, 120) && !(built(l) && huge(l))],
  ['t-due-7', 'Timing', 'Bid due in 7 days or more', 18, (l) => bid(l) && l.f.dueIn >= 7],
  ['t-due-3', 'Timing', 'Bid due in 3 to 6 days', 10, (l) => bid(l) && l.f.dueIn >= 3 && l.f.dueIn < 7],
  ['t-due-soon', 'Timing', 'Bid due in under 3 days', 3, (l) => bid(l) && l.f.dueIn >= 0 && l.f.dueIn < 3],
  ['ev-permit', 'Event', 'Building permit issued', 13, (l) => built(l) && l.f.stage === 'permitted' && !l.f.demoOnly],
  ['ev-filed', 'Event', 'Plans filed, permit not issued yet', 11, (l) => built(l) && l.f.stage === 'filed' && !l.f.demoOnly],
  ['ev-demo', 'Event', 'Demolition only so far; the fit-out that follows is not filed yet', 5, (l) => built(l) && !!l.f.demoOnly],
  ['ev-new', 'Event', 'New tenant, first fit-out, change of use, addition or new building', 3, (l) => built(l) && !!l.f.newTenant && l.f.space !== 'home'],
  ['ev-prebuilt', 'Event', 'Landlord pre-build with no tenant named', -4, (l) => !!l.f.prebuilt && !l.f.tenant],
  ['ev-occupancy', 'Event', 'Occupancy certificate issued to the occupant: the build is finished or nearly so', 8, (l) => l.kind === 'occupancy'],
  ['ev-bid-av', 'Event', 'Open public bid that names AV', 16, avBid],
  ['ev-bid-building', 'Event', 'Open public bid for a building project', 8, (l) => l.type === 'Public building bid'],
  ['fit-av', 'Fit', 'The scope or the bid title names AV: sound, projection, conferencing, stage or studio equipment', 24, av],
  ['fit-room', 'Fit', 'The scope names a room where AV goes: conference, training, lecture, auditorium, sanctuary or similar', 21, (l) => room(l) && !PART.includes(l.f.space) && l.f.space !== 'home'],
  ['fit-av-part', 'Fit', 'Bid for something wider, with AV named in its text', 17, (l) => avBid(l) && !av(l)],
  ['fit-full', 'Fit', "Office, school, civic, assembly or worship space, stated on the record or shown by the building's class and the description together", 17, (l) => space(l, 'stated')],
  ['fit-class', 'Fit', "Same kinds of space by the building's class, or because a school or a congregation owns it; the description does not say", 15, (l) => space(l, 'class')],
  ['fit-part-room', 'Fit', 'Hospital, hotel, laboratory or apartment building, with such a room named', 15, (l) => room(l) && PART.includes(l.f.space)],
  ['fit-room-project', 'Fit', 'Bid is for a court, school, library or office building, or names conference or training rooms', 14, (l) => bid(l) && !avBid(l) && roomProject(l)],
  ['fit-words', 'Fit', "Same kinds of space, on one weak sign: the description alone, a low floor, a downtown zone, or the owner's line of work", 12, (l) => space(l, 'thin')],
  ['fit-business', 'Fit', 'Business use, kind not stated', 10, (l) => !av(l) && !room(l) && l.f.space === 'business'],
  ['fit-partial', 'Fit', 'Hospital, hotel or laboratory, or an amenity space named in an apartment building', 8, (l) => !av(l) && !room(l) && (['health', 'hotel', 'lab'].includes(l.f.space) || (l.f.space === 'amenity' && l.f.spaceBasis === 'words'))],
  ['fit-home', 'Fit', 'Private home: a market the client serves, but nobody to call is named beyond the design team', 2, (l) => l.f.space === 'home'],
  ['fit-name', 'Fit', "The occupant's name reads like a clinic, a shop or a trade, not an office with meeting rooms", -12, (l) => !!l.f.nameHint],
  ['size-major', 'Size', 'Major job (about $5M and up, or 50,000 sq ft and up)', 14, (l) => band(l, 'major')],
  ['size-large', 'Size', 'Large job (about $1M to $5M, or 10,000 sq ft and up)', 11, (l) => band(l, 'large')],
  ['size-mid', 'Size', 'Mid-size job (about $250,000 to $1M, or 2,500 sq ft and up)', 7, (l) => band(l, 'mid')],
  ['c-tenant', 'Contact', 'Tenant or occupant named: the company that will use the rooms', 13, (l) => named(l) && l.f.tenantBasis !== 'certificate-short'],
  ['c-tenant-short', 'Contact', 'Occupant named, in shortened form', 6, (l) => named(l) && l.f.tenantBasis === 'certificate-short'],
  ['c-user', 'Contact', 'The owner named is the school, congregation, museum or firm that uses the space', 8, ownUse],
  ['c-owner', 'Contact', 'Owner or manager is a named company or institution, and no tenant is named', 5, (l) => !l.f.tenant && !!l.f.owner && ['company', 'institution'].includes(l.f.ownerKind) && !ownUse(l)],
  ['c-design', 'Contact', 'Architect or engineering firm named', 5, (l) => org(l, 'architect', 'engineer')],
  ['c-gc', 'Contact', 'General contractor named', 5, (l) => org(l, 'gc', 'contractor')],
  ['c-facility', 'Contact', 'Facility named on the tax record', 2, (l) => org(l, 'facility')],
  ['c-buyer', 'Contact', 'Contracting contact named with phone or email', 17, (l) => bid(l) && buyer(l)],
  ['c-agency', 'Contact', 'Buying agency named with a link to the bid', 5, (l) => bid(l) && !buyer(l) && l.links.length > 0],
  ['c-phone', 'Contact', 'Phone or email published for a contact', 3, (l) => !bid(l) && l.contacts.some(reach)],
  ['c-mail', 'Contact', 'A named company and a full street address to write to', 2, (l) => !bid(l) && !!l.address && !!l.zip && l.contacts.some((c) => c.org && c.roleKey !== 'facility')],
];
export const GRADES = [['A', 75], ['B', 60], ['C', 45], ['D', -999]];
export const GRADE_ACTION = { A: 'Call or write this week', B: 'Contact this month', C: 'Add to the next mail drop, or watch for the next filing', D: 'Thin record; skip unless you already know the site' };
export const GROUP_WHY = {
  Timing: 'How recent the event is, set against how long a job of that size stays open',
  Event: 'How firmly the record shows a room being built or occupied',
  Fit: 'Whether the space is one that needs meeting, teaching or presentation AV',
  Size: 'How big the job or the space is; a small or unstated size earns nothing',
  Contact: 'Whether a business we may contact is named',
};
export function score(l) {
  const hits = RULES.filter((r) => r[4](l));
  l.score = Math.max(0, Math.min(100, hits.reduce((a, r) => a + r[3], 0)));
  l.grade = GRADES.find(([, m]) => l.score >= m)[0];
  l.why = hits.map((r) => ({ id: r[0], label: r[2], pts: r[3] }));
  return l;
}

// ============================================================ services
// need -> [label, service id in sources/services.json]
export const NEEDS = {
  integration: ['AV for the whole space', 'profound-commercial-av'], gov: ['Government AV', 'profound-government-av'], home: ['Home AV, lighting and shade control', 'profound-residential-av'],
  zoom: ['Zoom Rooms', 'profound-zoom-rooms'], teams: ['Microsoft Teams Rooms', 'profound-teams-rooms'], control: ['Crestron control', 'profound-crestron'],
  design: ['AV design alongside the architect', 'profound-av-design'], consult: ['Design and consulting', 'profound-design-consulting'], install: ['Installation and integration', 'profound-installation'],
  managed: ['Support after move-in', 'profound-managed-services'], visit: ['Experience Center demo', 'profound-experience-center'],
  'kit-room': ['Room kits by room size', 'chester-room-solutions'], 'kit-conf': ['Conference equipment', 'chester-conference-equipment'], 'kit-brands': ['Shop by brand', 'chester-brands'],
};
// f.segment -> needs, in the order the page shows them
export const PLAN = {
  'office-design': ['design', 'integration', 'zoom', 'teams'], 'office-build': ['integration', 'install', 'zoom', 'teams'], 'office-movein': ['managed', 'zoom', 'teams', 'visit'],
  education: ['integration', 'design', 'install', 'managed'], civic: ['gov', 'design', 'install', 'managed'], assembly: ['integration', 'design', 'control', 'install'], specialist: ['integration', 'design', 'install'],
  amenity: ['design', 'integration', 'control'], home: ['home', 'control', 'design'], bid: ['gov', 'install', 'managed'],
};
const EQUIPMENT = ['kit-room', 'kit-conf', 'kit-brands'];
// Prices never reach the page: a sentence that quotes one is left out of a summary.
export const noPrices = (s) => String(s || '').split(/(?<=\.)\s+(?=[A-Z])/).filter((x) => !/\$\s?\d/.test(x)).join(' ');
export function products(l, services) {
  return [...PLAN[l.f.segment], ...(l.f.equipLetter ? EQUIPMENT : [])].flatMap((k) => { const [need, id] = NEEDS[k], s = services.find((x) => x.id === id); return s ? [{ need, id, title: s.title, url: s.url, brand: s.brand, summary: noPrices(s.summary) }] : []; });
}
