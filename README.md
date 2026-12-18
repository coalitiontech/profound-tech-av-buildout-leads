# Profound Technologies: AV Project Desk

A password-protected list of offices, schools, public buildings, apartment buildings and high-end homes that are being planned, built or newly occupied in Pennsylvania, New York, New Jersey, Delaware, Maryland, Virginia and Washington, DC. Each one is scored as a lead for [Profound Technologies](https://profound-tech.com/) and matched to its AV design, installation and support services. Where a business that could order equipment online is named, the same lead also offers a letter from [Chester Springs AV](https://chesterspringsav.com/).

AV has to be drawn into the plans before the ceilings close and the cabling goes in. Building departments publish plan filings, permits and occupancy certificates, and public bodies publish their bids. Each record becomes a lead with a date, an address, the size of the job, the companies named on it, a grade, the matching services and a drafted letter.

**Live site:** https://hamzaaslamcoalition.github.io/profound-tech-av-buildout-leads/ (password required)

**Refreshed twice a day.** A scheduled GitHub Actions job reads every source at 6:17 am and 6:17 pm Eastern in winter (7:17 in summer, since the schedule runs on UTC) and republishes the page. The first scheduled scan, on the evening of Dec 17, 2026, found 671 leads from 11 public sources: 51 grade A, 197 grade B, 332 grade C and 91 grade D. 499 of them name a company to write to, and 219 carry a published phone number. 3,182 records were read and left out, each counted under its reason on the Sources tab; 120 of those were further records of a job already listed. The Sources tab always shows the latest scan's numbers.

## What a lead is

| Type | Leads | What it is | Who the letter goes to |
|---|---|---|---|
| Permit issued | 413 | A building permit for office, school, civic, assembly, worship, health or similar space | The general contractor, then the tenant, then the owner |
| Plans filed | 83 | New York City plans filed, before the permit, while AV can still go into the drawings | The architect or engineer firm, then the tenant, then the owner |
| New occupancy certificate | 47 | A Washington, DC business taking a space it has just finished | The occupant, then the owner |
| High-end home | 71 | A house or single apartment renovation or build of $750,000 or more | The architect or contractor. Never the homeowner |
| Apartment building | 29 | A building of 50 units or more, or apartment work that names shared rooms | The owner company, then the architect |
| Public building bid | 3 | An open bid for a building project where AV would be one part | No letter: the record says how to respond |
| Public bid for AV | 1 | An open bid whose notice names AV work | No letter: the record says how to respond |

130 leads offer the Chester Springs AV equipment letter as well: a named business that has just moved in, or one fitting out a smaller space. Large jobs, new buildings, public owners, apartment buildings and homes get the Profound Technologies letter only.

## How the twice-daily refresh handles trouble

A source pausing for its rate limit, or a publisher running a few days late, is normal. The page keeps showing that source's last good pull and says when it tries again.

| What happens | What the scan does | What the page shows |
|---|---|---|
| A publisher asks for a short wait | Waits and carries on | Connected |
| A publisher asks for a long wait | Stops asking, records when the limit clears, and skips that source until then | "Paused at the request limit" or "Paused until the request limit clears", with the records from the last good pull and the time of the next try |
| A lookup (building class, parcel address, contractor license) runs out of time | Keeps the leads and finishes the lookups on the next scan | "Connected, some lookups left for the next scan" |
| A source is down or answers with errors | Retries, then uses the last good pull | "No answer this scan", with the time of the pull shown |
| A main source answers with nothing at all | Treated as an outage; a good pull is never replaced by an empty one | "No answer this scan" |
| A publisher has sent nothing new for longer than usual | Keeps reading it | "Connected, publisher running late" |
| Access refused, four failed scans in a row, or data too old | Publishes with the last good pull and marks the run failed, so GitHub emails the repository owner | The source in question, with what to do |
| No leads at all, the page check fails, or the code is broken | Leaves the live page as it was and marks the run failed | The last published page |

The Sources tab has a Source status table (status, last good pull, leads, API calls, detail) and the recent scans; the header shows a one-line summary with the time in Eastern time. Each GitHub Actions run also writes a status table to its run page. The repository is public, so logs and run summaries carry counts and statuses only, never a lead or company name.

Between scans the collector keeps its history (cached lookups, each source's last good pull, the first date each lead was seen, and the status record) in `state/cache.enc`, encrypted with the site password.

`npm test` runs the failure tests against mock APIs: short waits, long rate limits, scans during and after a limit, outages, empty answers, refused access, repeated failures, stale data, the encrypted history and the page check. Other tests cover the scoring rules, the source readers, and that nothing on the page needs hand updates. The scheduled job runs them before every scan.

## Tabs

- **Leads**: the working list beside the open record. Filter by grade, state, stage, kind of space, size, who is named, source, brand, outreach status and event date; search any address, company or permit number. A record shows who to call first, why now, the facts of the job, the services that fit, a drafted letter with a mailing label, notes and status, and the score line by line. Export the filtered leads, or a mailing list of the companies with a full street address and ZIP, to CSV. Status, notes, sender details and any address you look up are saved in your own browser.
- **Companies**: every contractor, owner or manager, architect, engineer, tenant and occupant named on the leads, with each one's latest record, best grade and places. Open a company to see its leads, newest first. Export to CSV.
- **Sources**: the status of each source, how far back each one reads and how late its publisher reports, leads per day, coverage by state, what was left out and why, what each source gives, and the sources checked and not used.
- **Scoring**: grade bands, the grade spread by source, every rule with its points and how many leads meet it, and a worked example. Built from `scripts/rules.mjs`, so it always matches the grades on the list.
- **Services**: the Profound Technologies and Chester Springs AV services each lead is matched to, from the two companies' own sites, with how many leads each one fits.

## Where the data comes from

| Source | Publisher | Reads back | Leads, Dec 17 scan | Contact fields |
|---|---|---|---|---|
| New York City plan filings | NYC Department of Buildings | 30 days | 165 | Owner company and the architecture or engineering firm |
| New York City building permits | NYC Department of Buildings | 30 days | 217 | General contractor with license, and the owner company. Address, phone and email from the City's license file when the names agree |
| Washington, DC building permits | DC Department of Buildings | 30 days | 50 | Owner company |
| Washington, DC certificates of occupancy | DC Department of Buildings | 30 days | 47 | The business moving in, and the owner with its address |
| New Jersey construction permits | NJ Department of Community Affairs | 60 days | 126 | None on the permit. The street address and any named school or facility come from the state parcel file |
| Maryland statewide building permits | State of Maryland | 120 days | 45 | None, unless the description names the tenant |
| Pittsburgh permits | City of Pittsburgh, through WPRDC | 30 days | 9 | The contractor, on the few permits that name one |
| Norfolk, VA permits | City of Norfolk | 30 days | 7 | None |
| City Record Online solicitations | NYC Department of Citywide Administrative Services | While open | 2 | The contracting contact the notice publishes |
| Delaware open bids | State of Delaware | While open | 2 | Agency code and the bid link |
| SAM.gov contract opportunities | US General Services Administration | 30 days, while open | 1 | The contracting contact the notice publishes |

Lookups: the New York City tax lot file (building class), the New Jersey parcels file (street address) and the New York City license file (contractor address and phone). A lead built from several records is counted once, under its main source.

New Jersey and Maryland publish late. New Jersey towns report once a month, and Maryland's counties report weeks after a permit is issued, so those sources read further back and their leads are older.

**SAM.gov** reads federal notices whose titles name audio, video or conference rooms, and keeps those in the seven states. It needs a free SAM.gov API key, stored as the `SAM_API_KEY` repository secret. SAM.gov keys expire after 90 days: when the key lapses, the source shows as refusing the key on the Sources tab, the run is marked for attention, and the other sources carry on. Renew the key on SAM.gov and set the secret again.

**Checked and not used:**

- Terms that bar this use or need written permission: Philadelphia building permits (commercial use needs the City's written permission; with it, this would be the best Pennsylvania source), Montgomery County, MD permits and solicitations (non-commercial, personal use only), USAspending (its data notice prohibits collection by software), Virginia Beach (the terms page needs a sign-in to read), Alexandria and Arlington County permits, and the New York State Contract Reporter.
- Closed to programs, so their terms were not read: eMaryland Marketplace Advantage, PASSPort NYC and PennBid (robots.txt asks programs not to read the pages) and Fairfax County permits (the portal refused programs). Each can be searched by hand.
- Sites that refuse automated requests, worth a look by hand: Loudoun County permit reports, Henrico County permit files, Pennsylvania eMarketplace, eVA, NJSTART, DASNY bids, Port Authority of NY and NJ solicitations, BidNet Direct and PASBO school bids.
- Free, but too thin, too late or the wrong signal: Baltimore region permits (quarterly), DC solicitations, NYC school project lists, New York, Pennsylvania and DC company registrations, Norfolk and Delaware business licenses, NYC landmarks permits, NYC certificates of occupancy, NYC electrical permits, the older NYC permit file, Buffalo permits, E-Rate requests, State University Construction Fund projects, NYC and DC property sales, NYC planning reviews, DC zoning cases, Prince William County planning cases, Delaware planning reviews, Delaware storm water notices and Chester County plan reviews.
- Paid: Shovels and BuildZoom permit data, Dodge and ConstructConnect project leads, OpenCorporates and the Virginia entity file.

The Sources tab gives the reason for each one.

## Coverage, plainly

New York is New York City only. Pennsylvania is Pittsburgh only: there is no usable feed for Philadelphia, Chester County or the Main Line. Virginia is Norfolk only. Delaware is open state bids only. Washington, DC records carry no job cost, so size comes from the floor area or the permit fee, and the page says which.

## Phone and email

- New York City contractors: business address, phone and company email from the City's license file, shown only when the name on the license matches the name on the permit.
- Public bids: the contracting contact's phone and email as the notice publishes them.
- Everyone else: no phone or email is in these records. Owners, architects and tenants need a lookup before a call; the record says so on each lead.
- A mailing row needs a street address and a ZIP. New Jersey, Norfolk and most Maryland leads have no ZIP on the record, so they get no mailing row until someone looks the address up.
- Before calling, check numbers against the National Do Not Call Registry. Honor every request to stop, and mark the lead "Do not contact": it then leaves the mailing list.

## Privacy

- Homeowners are never named. A home shows its address and the architect or contractor on the permit.
- No other private person is named. A firm that trades under only its owner's own name is listed by its role. The one exception is a contracting contact, whom a public bid notice names for that purpose.
- Companies, institutions and public bodies are shown as the publisher prints them.
- The free-text description is not kept for homes.

## How a lead is scored

Points in five groups. Timing: how recent the event is against how long a job of that size stays open (a job of about $1M or more stays fresh for 30 days, a smaller one for 14), or for bids, the days left to the due date. Event: plans filed, permit issued, occupancy certificate, or an open bid. Fit: AV named in the scope scores most, then a room where AV goes, then the kind of space; homes score little, and a name that reads like a shop or clinic loses points. Size: major, large and mid-size jobs; a small or unstated size earns nothing. Contact: a named tenant or occupant counts most, then the owner, design firm and contractor, a phone or email, and a full street address. **A** is 75 and up, **B** 60 to 74, **C** 45 to 59, **D** under 45.

## Password protection

`docs/index.html` holds the whole page encrypted with AES-256-GCM, using a key derived from the password (PBKDF2-SHA256, 310,000 rounds). The repository and the site are public, but the leads cannot be read without the password. No plaintext data is committed: `data/`, `.cache/` and `.env` are git-ignored.

## Rebuild locally

The scheduled job does all of this on its own. To run it by hand: Node 20.12 or later (22 is what the job uses), no packages. Every source but SAM.gov needs no key; put `SAM_API_KEY=...` in `.env` to include it in a run by hand.

```bash
node scripts/collect.mjs                             # read every source and score -> data/leads.json
node scripts/collect.mjs --rescore                   # re-grade the last pull after changing points, no API calls
node scripts/collect.mjs --only dc-cofo              # check one source, into .cache/check.json
node scripts/build.mjs --preview                     # plaintext preview -> data/preview.html
SITE_PASSWORD='...' node scripts/build.mjs           # encrypted page -> docs/index.html
SITE_PASSWORD='...' node scripts/verify-page.mjs     # check the page before publishing
node scripts/leak-check.mjs                          # no lead or company name in a file git would publish
npm test                                             # failure and rules tests
```

Before a local run, pull the latest history so the scan does not start from scratch, and save it after:

```bash
git pull
SITE_PASSWORD='...' node scripts/state.mjs unpack
node scripts/collect.mjs
SITE_PASSWORD='...' node scripts/state.mjs pack
```

To run a scan now instead of waiting: GitHub, Actions, Refresh data, Run workflow. A manual run asks the publishers the same questions as a scheduled one, so use it sparingly.

## Files

```
web/app.html, app.css, view.js   page layout and styles
web/config.js                    labels, filters, why-now lines, letters, CSV layouts
web/core.js                      filters, sorting, status, exports
web/gate.html                    password page
scripts/collect.mjs              runs every source, then scores
scripts/source-info.mjs          what the Sources tab says about each source, and the ones not used
scripts/read/                    how each source is read
scripts/classify.mjs             kind of space, kind of work, size
scripts/names.mjs                who may be named
scripts/model.mjs                what is kept, merging, titles
scripts/rules.mjs                points, grades, services
scripts/state.mjs                encrypted history between scheduled scans
scripts/verify-page.mjs          the check before publishing
scripts/leak-check.mjs           the check before a push
scripts/publish.sh               the push, merging history if main moved
scripts/build.mjs                inlines and encrypts the page into docs/
sources/services.json            the services each lead is matched to
test/                            failure, rules and source tests against mock APIs
.github/workflows/refresh.yml    the twice-daily job
state/cache.enc                  encrypted collector history
DESIGN-BRIEF.md, DESIGN-AUDIT.md design direction and each visual decision
```
