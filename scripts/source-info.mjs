// What the Sources tab says about each source, in scan order. How they are read is in read/.
//   days        how far back the source is read, counted on the date of the event
//   late        days without a new record after which the source may be delayed
//   core        the page is pointless without it
//   mayBeEmpty  nothing new is normal. For every other source an empty answer is an outage
//   needs       off until this environment variable has a value; the Sources tab says so meanwhile
// No counts, dates or prices here: the page shows measured ones, and fixed ones go stale.
import { nycFilings, nycPermits } from './read/nyc.mjs';
import { dcPermits, dcCofo } from './read/dc.mjs';
import { njPermits, mdPermits, pghPermits, norPermits } from './read/states.mjs';
import { cityRecord, delawareBids, samGov } from './read/bids.mjs';

const SOON = 'Published within a few days of the event.', OPEN = 'Shown while the due date has not passed.';
const ALL = [
  { key: 'nyc-filings', name: 'New York City plan filings', short: 'NYC plan filings', publisher: 'NYC Department of Buildings', area: 'New York City', url: 'https://data.cityofnewyork.us/d/w9ak-ipjd', days: 30, late: 7, core: true, lag: SOON, read: nycFilings,
    provides: 'Address, floors, declared cost, floor area, description of the work, apartments planned, status. The class of the building comes from the City’s tax lot file.',
    contact: 'Owner company and the architecture or engineering firm. No phone. A firm whose name is only a person’s name, with no company form or trade word such as LLC or Architects, is listed by its role.' },
  { key: 'nyc-permits', name: 'New York City building permits', short: 'NYC permits', publisher: 'NYC Department of Buildings', area: 'New York City', url: 'https://data.cityofnewyork.us/d/rbx6-tga4', days: 30, late: 7, core: true, lag: SOON, read: nycPermits,
    provides: 'First general construction permits: address, floors, declared cost, description of the work. The filing date, design firm and floor area come from the plan filing with the same job number.',
    contact: 'General contractor with license number, and the owner company. The contractor’s mailing address, phone and company mailbox come from the City’s license file (DOB License Info), only when it gives the same business name for that license.' },
  { key: 'dc-permits', name: 'Washington, DC building permits', short: 'DC permits', publisher: 'DC Department of Buildings', area: 'Washington, DC', url: 'https://opendata.dc.gov/datasets/DCGIS::building-permits-in-last-30-days', days: 30, late: 7, core: true, lag: SOON, read: dcPermits, attribution: 'Data: Open Data DC, Creative Commons Attribution 4.0.',
    provides: 'Address with floor or suite, description of the work, permit fee, zone. The record has no job cost, so size is judged from the floor area in the text or from the fee.',
    contact: 'Owner company. The permit applicant is not shown, because it is mostly the agent who filed the papers.' },
  { key: 'dc-cofo', name: 'Washington, DC certificates of occupancy', short: 'DC certificates', publisher: 'DC Department of Buildings', area: 'Washington, DC', url: 'https://opendata.dc.gov/datasets/DCGIS::certificate-of-occupancy', days: 30, late: 7, core: true, lag: SOON, read: dcCofo, attribution: 'Data: Open Data DC, Creative Commons Attribution 4.0.',
    provides: 'Business that takes the space, address with floor or suite, approved use, square feet, occupant load.',
    contact: 'Trading name of the occupant, and the owner company with its address.' },
  { key: 'nj-permits', name: 'New Jersey construction permits', short: 'NJ permits', publisher: 'NJ Department of Community Affairs', area: 'New Jersey', url: 'https://data.nj.gov/d/w9se-dmra', days: 60, late: 50, core: true, lag: 'Towns report once a month, so a permit can appear weeks after its date.', read: njPermits, attribution: 'Street addresses: NJ Office of Information Technology, Office of GIS, parcels and MOD-IV composite.',
    provides: 'Town, lot, use group, type of work, cost and sometimes area. The street address comes from the state parcel file. There is no description of the work.',
    contact: 'None on the permit. A school, hospital or other facility is named when the tax record names it.' },
  { key: 'maryland-permits', name: 'Maryland statewide building permits', short: 'Maryland permits', publisher: 'State of Maryland', area: 'Maryland counties, Montgomery County included', url: 'https://opendata.maryland.gov/d/bjy7-trsw', days: 120, late: 90, lag: 'Counties report late, so even the newest permits are several weeks old.', read: mdPermits,
    provides: 'Address, cost, description of the work, county.',
    contact: 'None, unless the description names the tenant.' },
  { key: 'pittsburgh-permits', name: 'Pittsburgh permits', short: 'Pittsburgh permits', publisher: 'City of Pittsburgh, through the Western Pennsylvania Regional Data Center', area: 'Pittsburgh', url: 'https://data.wprdc.org/dataset/pli-permits', days: 30, late: 14, lag: SOON, read: pghPermits, attribution: 'Data: City of Pittsburgh and WPRDC, Creative Commons Attribution.',
    provides: 'Commercial building permits: address, project value, description of the work.',
    contact: 'The contractor, on the few permits that name one.' },
  { key: 'norfolk-permits', name: 'Norfolk, VA permits', short: 'Norfolk permits', publisher: 'City of Norfolk', area: 'Norfolk, Virginia', url: 'https://data.norfolk.gov/d/fahm-yuh4', days: 30, late: 14, lag: SOON, read: norPermits,
    provides: 'Commercial building applications and permits: address, use group, type of work, cost. There is no description of the work.',
    contact: 'None.' },
  { key: 'nyc-city-record', name: 'City Record Online solicitations', short: 'City Record bids', publisher: 'NYC Department of Citywide Administrative Services', area: 'New York City agencies', url: 'https://data.cityofnewyork.us/d/dg92-zbpx', days: 90, lag: OPEN, mayBeEmpty: true, read: cityRecord,
    provides: 'Open bids: agency, title, notice text, bid number, due date.',
    contact: 'The contracting contact that the notice publishes, with phone and email.' },
  { key: 'delaware-bids', name: 'Delaware open bids', short: 'Delaware bids', publisher: 'State of Delaware', area: 'Delaware state agencies', url: 'https://data.delaware.gov/d/2hnj-zwix', days: 0, lag: OPEN, mayBeEmpty: true, read: delawareBids,
    provides: 'Open bids: title, agency code, bid number, due date, link to the bid.',
    contact: 'Agency code only. The bid itself says who to ask.' },
  { key: 'sam-gov', name: 'SAM.gov contract opportunities', short: 'SAM.gov bids', publisher: 'US General Services Administration', area: 'Federal work in the seven states', url: 'https://sam.gov/search/?index=opp', days: 30, lag: OPEN, mayBeEmpty: true, needs: 'SAM_API_KEY', read: samGov,
    provides: 'Open federal notices whose title names audio, video or conference rooms: agency, place of work, due date, link to the notice.',
    contact: 'The contracting contact that the notice publishes.' },
];
const on = (s) => !s.needs || !!(process.env[s.needs] || '').trim();
export const SOURCES = ALL.filter(on);

const UNUSED = [
  ['Philadelphia building permits', 'https://opendataphilly.org/datasets/licenses-and-inspections-building-and-zoning-permits/', 'The City’s terms say commercial use needs its prior written permission. With that permission this would be the best Pennsylvania source: it names the contractor and often the owner. Nothing here reads it until then.'],
  ['USAspending contract awards', 'https://www.usaspending.gov/db_info', 'The site’s data notice prohibits systematic collection by software and limits marketing use of supplier data.'],
  ['Virginia Beach permit applications', 'https://data.virginiabeach.gov', 'The portal’s terms page asks for a sign-in, so the terms could not be read.'],
  ['Montgomery County, MD commercial permits', 'https://data.montgomerycountymd.gov/terms-of-use', 'The county’s terms limit use to non-commercial, personal use. Using its daily feed would need the county’s written permission. The State’s public domain file covers the same addresses, some weeks later.'],
  ['Baltimore region permits (BPDS)', 'https://www.arcgis.com/home/item.html?id=484ee4b24f52466aaf4cb5fdce46731a', 'Published about every three months, too late to act on. The statewide file covers most of the same counties.'],
  ['DC solicitations (PASS)', 'https://opendata.dc.gov', 'Few rows, and none about AV or renovation when checked.'],
  ['Montgomery County solicitations', 'https://data.montgomerycountymd.gov/d/eeq6-nnwe', 'The same county terms apply: non-commercial, personal use only. No AV work when checked.'],
  ['NYC school projects in design', 'https://data.cityofnewyork.us/d/tsak-vtv3', 'A list with a budget range and no dated event or contact.'],
  ['NYC new schools and additions', 'https://data.cityofnewyork.us/d/6m3u-8rbh', 'A list with no dated event or contact.'],
  ['New York corporation filings', 'https://data.ny.gov/d/63wc-4exh', 'No office address, and the related address file can name private people.'],
  ['Pennsylvania registered businesses', 'https://data.pa.gov/d/xvd7-5r2c', 'Most new registrations give a registered agent or a mailbox as the address, so they do not show a new office.'],
  ['DC corporate registrations', 'https://opendata.dc.gov', 'The occupancy certificate is the better record of the same event: it gives the space, the use and the size.'],
  ['Norfolk business licenses', 'https://data.norfolk.gov/d/dpi6-sct5', 'Mostly home and retail businesses, and the owner can be a private person.'],
  ['Delaware business licenses', 'https://data.delaware.gov/d/5zy2-grhr', 'Licenses follow incorporation in Delaware, not a move into an office.'],
  ['NYC building permits, older system', 'https://data.cityofnewyork.us/d/ipu4-2q9a', 'The City’s license file gives the same contractor phones, with a mailing address, and is updated daily.'],
  ['NYC landmarks permits', 'https://data.cityofnewyork.us/d/dpm2-m9mq', 'Repeats the building filings and is mostly facade work.'],
  ['NYC certificates of occupancy', 'https://data.cityofnewyork.us/d/pkdm-hqz6', 'Names nobody, and most rows are renewals.'],
  ['NYC electrical permits', 'https://data.cityofnewyork.us/d/dm9a-ab7w', 'Very few rows mention audio or low voltage work.'],
  ['Buffalo permits', 'https://data.buffalony.gov/d/9p2d-f3yt', 'Very few rows fit, and the applicant is often a private person.'],
  ['E-Rate requests (Form 470)', 'https://opendata.usac.org/d/jt8s-3q52', 'School and library network equipment, not AV.'],
  ['State University Construction Fund projects', 'https://data.ny.gov/d/7xmz-2ur8', 'No usable dates and no contacts.'],
  ['NYC and DC property sales', 'https://data.cityofnewyork.us/d/usep-8jbt', 'The buyer is not named.'],
  ['NYC planning and environmental reviews', 'https://data.cityofnewyork.us/d/hgx4-8ukb', 'Years before AV is bought.'],
  ['DC zoning cases', 'https://opendata.dc.gov', 'Mostly additions to private homes.'],
  ['Prince William County planning cases', 'https://gisweb.pwcva.gov', 'Case names only.'],
  ['Delaware state planning reviews (PLUS)', 'https://firstmap.delaware.gov', 'Only a handful of projects a year.'],
  ['Delaware storm water notices', 'https://data.delaware.gov/d/3s4n-3up9', 'The file is no longer updated.'],
  ['Chester County plan reviews', 'https://www.chescoplanning.org/planreview/reports.cfm', 'A monthly PDF with no contacts and no office projects when checked.'],
  ['BidNet Direct', 'https://www.bidnetdirect.com', 'Needs a login, and the site restricts automated readers.'],
  ['PASBO school bids', 'https://www.pasbo.org', 'The site restricts automated readers.'],
  ['Loudoun County permit reports', 'https://www.loudoun.gov', 'The site refuses automated requests. The reports can be read by hand.'],
  ['Henrico County permit files', 'https://henrico.gov/public-data/', 'The site checks for a person at a browser. The files can be downloaded by hand.'],
  ['Pennsylvania eMarketplace', 'https://www.emarketplace.state.pa.us', 'The site blocks automated requests. Bids can be searched by hand.'],
  ['eVA, Virginia state bids', 'https://eva.virginia.gov', 'The site blocks automated requests. Bids can be searched by hand.'],
  ['NJSTART, New Jersey state bids', 'https://www.njstart.gov', 'The site blocks automated requests. Bids can be searched by hand.'],
  ['DASNY bids', 'https://www.dasny.org/opportunities/rfps-bids', 'A web page with no data feed. Worth a look by hand.'],
  ['Port Authority of NY and NJ solicitations', 'https://www.panynj.gov', 'No data feed found. Can be searched by hand.'],
  ['Shovels and BuildZoom permit data', 'https://www.shovels.ai', 'Paid. May cover Delaware, the Philadelphia suburbs and more of Virginia; not verified.'],
  ['Dodge and ConstructConnect project leads', 'https://www.constructconnect.com', 'Paid; not verified.'],
  ['OpenCorporates and the Virginia entity file', 'https://opencorporates.com', 'Paid, and a registration does not show an office.'],
  ['Alexandria permits', 'https://www.alexandriava.gov', 'The terms do not allow this use.'],
  ['Arlington permits', 'https://www.arlingtonva.us', 'The terms do not allow this use.'],
  ['New York State Contract Reporter', 'https://www.nyscr.ny.gov', 'The terms do not allow automated collection.'],
  ['eMaryland Marketplace Advantage', 'https://emma.maryland.gov', 'Its robots.txt asks programs not to read any page, so the terms were not read. Bids can be searched by hand.'],
  ['PASSPort NYC', 'https://www.nyc.gov/site/mocs/passport/about-passport.page', 'Its robots.txt asks programs not to read any page, so the terms were not read. City Record Online, which is read, lists the City’s bids.'],
  ['PennBid', 'https://pennbid.bonfirehub.com', 'Its robots.txt asks programs not to read any page, so the terms were not read. Bids can be searched by hand.'],
  ['Fairfax County permits', 'https://www.fairfaxcounty.gov', 'The portal refused programs (HTTP 403), so the terms were not read. Permits can be searched by hand.'],
].map(([name, url, why]) => ({ name, url, why }));
export const CHECKED = [...ALL.filter((s) => !on(s)).map((s) => ({ name: s.name, url: s.url, why: 'Needs a free SAM.gov API key, which has to be renewed every 90 days. It is read as soon as the key is set.' })), ...UNUSED];
