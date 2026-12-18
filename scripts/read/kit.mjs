// What every source reader shares: one paced client per host, cached lookups, contacts.
//
// A reader is { fetch(w), map(row, w), enrich(w, kept)? }
//   fetch(w)         raw rows, every query with its columns named. A lookup that fails marks
//                    the source partial with a note; the leads still publish.
//   map(row, w)      one lead, or null. l._ holds the inputs classify() needs; it never reaches
//                    the page or the saved history.
//   enrich(w, kept)  runs after KEEP, for lookups worth making only for real leads.
//
// Columns that name a private person are either never requested (filing representatives, lot
// owners, permit expediters, record creators) or read for one comparison inside map() and left
// behind there (surnames of filers and owners, people on a DC certificate).
import { apiClient, BAD, trouble, NOW, dur, readJSON, saveJSON, num } from '../lib.mjs';
import { orgName, uncut, isNameless, isPublic, isHolding, isInstitution } from '../names.mjs';

// ------------------------------------------------------------ hosts
// A long rate limit closes the whole host: every source and lookup on it stops asking until it
// clears, in this scan and the next ones (holds is kept in .cache/health.json).
const clients = {}; let holds = {};
export const useHolds = (h) => { for (const [k, t] of Object.entries(h)) if (!(t > NOW())) delete h[k]; holds = h; };
export const HOSTS = {
  nyc: { host: 'data.cityofnewyork.us', name: 'NYC Open Data', bad: BAD.socrata },
  dc: { host: 'maps2.dcgis.dc.gov', name: 'Open Data DC', bad: BAD.arcgis },
  nj: { host: 'data.nj.gov', name: 'New Jersey Open Data', bad: BAD.socrata },
  njgis: { host: 'services2.arcgis.com', name: 'New Jersey parcels', bad: BAD.arcgis },
  md: { host: 'opendata.maryland.gov', name: 'Maryland Open Data', bad: BAD.socrata },
  pgh: { host: 'data.wprdc.org', name: 'WPRDC', bad: BAD.ckan },
  nor: { host: 'data.norfolk.gov', name: 'Norfolk Open Data', bad: BAD.socrata },
  de: { host: 'data.delaware.gov', name: 'Delaware Open Data', bad: BAD.socrata },
  // A small daily allowance: a refusal without a stated wait means it is used up.
  sam: { host: 'api.sam.gov', name: 'SAM.gov', bad: (v) => (v && Array.isArray(v.opportunitiesData) ? '' : 'an answer without records'), keyless: false, capMs: 12 * 36e5, maxCalls: 3 },
};
export function client(k) {
  if (clients[k]) return clients[k];
  const h = HOSTS[k], api = apiClient({ keyless: true, ...h });
  const guard = (fn) => async (...a) => {
    if (holds[h.host] > NOW()) throw trouble('paused', `${h.name} is at its rate limit`, { retryAt: holds[h.host] });
    try { return await fn(...a); } catch (e) { if (e.retryAt) holds[h.host] = e.retryAt; throw e; }
  };
  return (clients[k] = { get: guard(api.get), form: guard(api.form), api });
}
// Running totals; collect.mjs takes the difference before and after each source.
export const tally = () => Object.values(clients).reduce((a, c) => ({ calls: a.calls + c.api.calls, waited: a.waited + c.api.waited }), { calls: 0, waited: 0 });

// ------------------------------------------------------------ cached lookups
// .cache/lookups/<name>.json keeps answers for 30 days, a miss for 7. Keys this scan did not
// ask for are dropped, so the file stays the size of one scan. Returns key -> value or null.
export async function lookup(w, name, keys, size, batch, failed) {
  const file = `.cache/lookups/${name}.json`, old = await readJSON(file, {}), want = [...new Set(keys.filter(Boolean))], out = {}, day = Math.floor(NOW() / 864e5);
  for (const k of want) if (old[k] && day - old[k].t < (old[k].v === null ? 7 : 30)) out[k] = old[k];
  const need = want.filter((k) => !out[k]); let done = 0;
  try {
    for (; done < need.length; done += size) {
      const part = need.slice(done, done + size), found = await batch(part);
      for (const k of part) out[k] = { t: day, v: found.get(k) ?? null };
    }
  } catch (e) {
    if (!e.kind) throw e;
    for (const k of need.slice(done)) if (old[k]) out[k] = old[k]; // an old answer beats none
    const left = need.slice(done).filter((k) => !old[k]).length;
    w.status.partial = true;
    w.status.notes.push(`${failed} for ${left} of ${want.length} records: ${['cap', 'paused'].includes(e.kind) ? `the publisher asked for a wait${e.wait ? ` of ${dur(e.wait * 1000)}` : ''}` : e.kind === 'auth' ? 'the publisher refused the request' : 'the publisher did not answer'}.`);
  }
  if (want.length) await saveJSON(file, out);
  w.status.lookups[name] = { asked: want.length, found: want.filter((k) => out[k] && out[k].v !== null).length };
  return (k) => (k && out[k] ? out[k].v : null);
}

// ------------------------------------------------------------ leads and contacts
export const ROLES = {
  tenant: 'Tenant named in the permit text', occupant: 'Occupant on the certificate', 'occupant-short': 'Occupant on the certificate, name shortened',
  // Building managers and brokers file as the owner, and the record does not say which it is.
  owner: 'Owner or manager named on the permit', 'owner-certificate': 'Property owner named on the certificate', 'owner-holding': 'Owner entity named for the property', 'owner-public': 'Public owner',
  architect: 'Architect of record', engineer: 'Engineer of record', gc: 'General contractor', contractor: 'Contractor on the permit',
  facility: 'Facility named on the tax record', buyer: 'Contracting contact', agency: 'Buying agency', 'on-file': 'Named on the record',
};
const filled = (o) => Object.fromEntries(Object.entries(o).filter(([, v]) => v));
// "9 Example St, , " and "." are no address: parts with no letter or digit go.
export const tidy = (s) => String(s ?? '').split(',').map((p) => p.trim()).filter((p) => /[A-Za-z0-9]/.test(p)).join(', ');
export const contact = (roleKey, o) => ({ role: ROLES[roleKey], roleKey: roleKey.replace(/-(short|certificate)$/, ''), ...filled({ ...o, ...(o.address !== undefined ? { address: tidy(o.address) } : {}) }) });
export const lead = (source, kind, key, o) => ({ key, source, kind, lat: null, lon: null, zip: '', address: '', city: '', contacts: [], links: [], ...o, address: tidy(o.address), f: { ...filled(o.f) } });
// The owner of a record: f.ownerKind, f.gov and a contact. The name passes orgName() first, with
// the tests its field needs (personLast, strict, legalOnly). limit: the length at which the
// source cuts the field. contact.cut marks a name the source cut off.
export function owner(l, published, { pub = false, inst = false, individual = false, address = '', role = 'owner', limit = 0, ...limits } = {}) {
  const f = l.f, { text, cut } = uncut(published, limit), name = orgName(text, { legalOnly: individual, ...limits });
  if (!name) { f.ownerKind = pub ? 'public' : isNameless(published) && !individual ? 'unknown' : 'private'; if (pub) f.gov = true; return; }
  const kind = pub || isPublic(name) ? 'public' : isInstitution(name) || (inst && !isHolding(name, l.address)) ? 'institution' : isHolding(name, l.address) ? 'holding' : 'company';
  f.owner = name; f.ownerKind = kind; if (kind === 'public') f.gov = true;
  l.contacts.push(contact(kind === 'public' ? 'owner-public' : kind === 'holding' ? 'owner-holding' : role, { org: name, address, cut }));
}
export const coord = (v) => { const n = num(v); return n && Math.abs(n) > 1 ? Math.round(n * 1e5) / 1e5 : null; };
export const page = (label, url) => ({ label, url });
export const between = (w, col) => `${col} between '${w.FROM}' and '${w.AS_OF}T23:59:59'`;
export const list = (a) => a.map((x) => `'${String(x).replace(/'/g, "''")}'`).join(',');
