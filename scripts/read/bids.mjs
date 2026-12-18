// Open public bids: City Record Online, Delaware, and SAM.gov once a key is set. A name here is
// the contracting contact that the notice itself publishes for questions about that bid.
import { socrata, squash, iso, zip5, unescapeHtml, readJSON, saveJSON } from '../lib.mjs';
import { isJunk, properName, cleanText, validPhone, ordinalStreets } from '../names.mjs';
import { client, contact, lead, page } from './kit.mjs';
import { NYC } from './nyc.mjs';

// "FAMILY COURT RENOVATION" -> "Family court renovation"; mixed case is left as published.
const KEEP = new Set('NYC NYCHA CUNY SUNY HVAC ADA IT AV VTC RFP RFQ IDIQ FY US USA VA DC NJ NY PA MD DE UPS'.split(' '));
export function sentenceCase(s) {
  const t = squash(String(s ?? '').replace(/[\u0000-\u001f\u007f-\u009f]/g, ' ')); if (!t || /[a-z]{3}/.test(t)) return ordinalStreets(t, false);
  const low = t.split(' ').map((w) => (KEEP.has(w.replace(/[^A-Z]/g, '')) || /\d/.test(w) ? w : w.toLowerCase())).join(' ');
  return ordinalStreets(low[0].toUpperCase() + low.slice(1), false);
}
const bid = (source, key, o, text, inputs) => { const l = lead(source, 'bid', key, o); Object.assign(l.f, { stage: 'bid-open', gov: true, ownerKind: 'public' }); l._ = { text: cleanText(text), ...inputs }; return l; };

export const cityRecord = {
  fetch: (w) => socrata(client('nyc'), NYC, 'dg92-zbpx', { select: 'request_id,start_date,agency_name,type_of_notice_description,short_title,selection_method_description,pin,due_date,address_to_request,contact_name,contact_phone,email,additional_description_1', order: 'start_date DESC,request_id', where: `type_of_notice_description='Solicitation' and start_date between '${w.FROM}' and '${w.AS_OF}T23:59:59' and due_date >= '${w.AS_OF}'` }),
  map(r) {
    const title = squash(unescapeHtml(r.short_title)).replace(/^(((Bid )?(Extension|Correction)( #\d+)?|Addendum #?\d+( & )?)\s*[:&-]+\s*)+/i, ''), agency = squash(r.agency_name), pin = squash(r.pin), id = squash(r.request_id), who = squash(r.contact_name), email = squash(r.email);
    const l = bid('nyc-city-record', `cr:${pin || id}`, { date: iso(r.start_date), city: 'New York', region: 'NY', title: sentenceCase(title), links: [page('Notice in City Record Online', `https://a856-cityrecord.nyc.gov/RequestDetail/${encodeURIComponent(id)}`), page('City Record Online, NYC Open Data', `https://${NYC}/d/dg92-zbpx`)],
      f: { due: iso(r.due_date), permit: pin, agency, noticeType: squash(r.selection_method_description) || squash(r.type_of_notice_description), status: 'Open' } }, `${title}. ${unescapeHtml(String(r.additional_description_1 || '').replace(/\u001a/g, "'"))}`, { title });
    l.contacts.push(contact('buyer', { org: agency, name: isJunk(who) ? '' : properName(who), address: squash(r.address_to_request), phone: validPhone(String(r.contact_phone || '').slice(0, 16)), email: /^[^@\s]+@[^@\s]+\.\w+$/.test(email) ? email : '' }));
    return l;
  },
};

export const delawareBids = {
  fetch: () => socrata(client('de'), 'data.delaware.gov', '2hnj-zwix', { select: 'contractnumber,contracttitle,opendate,deadlinedate,agencycode,bidurl', order: 'opendate DESC,contractnumber' }),
  map(r) {
    const title = squash(unescapeHtml(r.contracttitle)), code = squash(r.agencycode), raw = (r.bidurl && r.bidurl.url) || '', url = /^https:\/\/[\w.-]*delaware\.gov\//.test(raw) ? raw : '', agency = code ? `Delaware agency code ${code}` : 'State of Delaware';
    const l = bid('delaware-bids', `de:${squash(r.contractnumber)}`, { date: iso(r.opendate), region: 'DE', title: sentenceCase(title), links: [...(url ? [page('Bid on the State of Delaware bid site', url)] : []), page('Delaware open bids, Delaware Open Data', 'https://data.delaware.gov/d/2hnj-zwix')],
      f: { due: iso(r.deadlinedate), permit: squash(r.contractnumber), agency, noticeType: 'Open bid', status: 'Open' } }, title, { title });
    l.contacts.push(contact('agency', { org: agency, url }));
    return l;
  },
};

// SAM.gov public opportunities. Three title searches a scan at most, and one scan's answer
// serves the second scan of the same day. The key sits in the address, so no address is logged.
const WORDS = ['audio', 'video', 'conference room'];
export const samKey = () => (process.env.SAM_API_KEY || '').trim();
export const samGov = {
  async fetch(w) {
    const file = '.cache/lookups/sam-gov.json', saved = await readJSON(file, null);
    if (saved && saved.day === w.AS_OF && saved.done === WORDS.length) { w.status.notes.push('Read once a day; this scan used the answer from earlier today.'); return saved.rows; }
    const us = (d) => `${d.slice(5, 7)}/${d.slice(8)}/${d.slice(0, 4)}`, rows = new Map(), one = (o) => o.pointOfContact && (o.pointOfContact.find((p) => p.type === 'primary') || o.pointOfContact[0]), at = (o, k) => (o.placeOfPerformance && o.placeOfPerformance[k]) || {}; let done = 0;
    try {
      for (const title of WORDS) {
        const d = await client('sam').get(`https://api.sam.gov/opportunities/v2/search?${new URLSearchParams({ api_key: samKey(), postedFrom: us(w.FROM), postedTo: us(w.AS_OF), title, limit: 1000, offset: 0 })}`);
        for (const o of d.opportunitiesData) { const p = one(o); rows.set(o.noticeId, { id: o.noticeId, sol: o.solicitationNumber, title: o.title, agency: o.fullParentPathName, posted: iso(o.postedDate), type: o.type, due: iso(o.responseDeadLine), naics: o.naicsCode, psc: o.classificationCode, active: o.active, link: o.uiLink, state: at(o, 'state').code, city: at(o, 'city').name, zip: o.placeOfPerformance && o.placeOfPerformance.zip, who: p ? { name: p.fullName, email: p.email, phone: p.phone } : null }); }
        done++;
      }
    } catch (e) { if (!e.kind || !done) throw e; w.status.partial = true; w.status.notes.push(`${WORDS.length - done} of ${WORDS.length} searches wait for the next scan.`); }
    const out = [...rows.values()]; await saveJSON(file, { day: w.AS_OF, done, rows: out });
    return out;
  },
  map(r) {
    const title = squash(r.title), agency = properName(String(r.agency || '').split('.').map(squash).filter(Boolean).slice(0, 2).reverse().join(', ')), link = /^https:\/\/(www\.)?sam\.gov\//.test(r.link || '') ? r.link : '', id = squash(r.sol) || squash(r.id);
    const l = bid('sam-gov', `sam:${id}`, { date: r.posted, city: properName(r.city, true), region: squash(r.state).toUpperCase(), zip: zip5(r.zip), title: sentenceCase(title), links: [...(link ? [page('Notice on SAM.gov', link)] : []), page('SAM.gov contract opportunities', 'https://sam.gov/search/?index=opp')],
      f: { due: r.due, permit: id, agency, noticeType: squash(r.type), naics: squash(r.naics), psc: squash(r.psc), status: 'Open' } }, title, { title, award: /award/i.test(r.type || ''), inactive: /^no$/i.test(r.active || '') });
    l.contacts.push(r.who ? contact('buyer', { org: agency, name: isJunk(r.who.name) ? '' : properName(r.who.name), phone: validPhone(r.who.phone), email: squash(r.who.email) }) : contact('agency', { org: agency, url: link }));
    return l;
  },
};
