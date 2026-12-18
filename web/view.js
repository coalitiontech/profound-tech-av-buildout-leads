// view.js: the topbar-split layout. Filters in one bar under the header, the list on the
// left, the selected record always open on the right. State, counts, status and exports come
// from core.js; labels, facts, why-now lines and letters come from config.js.
(function () {
  'use strict';
  const $ = (id) => document.getElementById(id);
  const data = window.__DATA__ || { meta: {}, leads: [], sources: [], rules: [], grades: [] };
  const fmt = LeadCore.formatters(data.meta || {});
  const cfg = window.LEAD_CONFIG(data, fmt);
  const core = LeadCore.create(data, cfg);
  if (cfg.setDir) cfg.setDir(() => core.sort.dir);
  const { esc, n0, date, short, lc, list } = fmt;
  const M = data.meta || {};
  const PAGE = 250;
  const narrow = window.matchMedia('(max-width: 900px)');
  let rows = [], limit = PAGE, selected = null;
  const many = cfg.many;
  const icon = (d) => `<svg viewBox="0 0 16 16" aria-hidden="true"><path d="${d}"/></svg>`;
  const UP = 'M3 10l5-5 5 5', DOWN = 'M3 6l5 5 5-5', CROSS = 'M3 3l10 10M13 3L3 13';
  const ext = (url, text) => `<a href="${esc(url)}" target="_blank" rel="noopener">${esc(text)}</a>`;

  // ------------------------------------------------------------ source health (meta.health from collect.mjs)
  // A source that is no longer read leaves the status table at the next build, whatever the last scan said of it.
  const HL = M.health ? { ...M.health, sources: (M.health.sources || []).filter((x) => !(data.sources || []).length || data.sources.some((y) => y.key === x.key)) } : null;
  const LEVEL = { ok: 'ok', partial: 'note', delayed: 'note', capped: 'wait', paused: 'wait', down: 'bad', auth: 'bad', manual: 'manual' };
  // Status words say what happened and what the page shows meanwhile; "rate limit" reads as an error to most people.
  const STATUS = { partial: 'Connected, some lookups left for the next scan', delayed: 'Connected, publisher running late', capped: 'Paused at the request limit', paused: 'Paused until the request limit clears', down: 'No answer this scan', auth: 'Access refused this scan' };
  const PAST = { partial: 'some lookups left for the next scan', delayed: 'publisher running late', capped: 'paused at the request limit, earlier records kept', paused: 'paused until the request limit cleared, earlier records kept', down: 'no answer, earlier records kept', auth: 'access refused, earlier records kept' };
  const when = (t) => (t ? new Date(t).toLocaleString(M.locale || 'en-US', { month: 'short', day: 'numeric', hour: 'numeric', minute: '2-digit', timeZone: M.timezone || undefined, timeZoneName: 'short' }) : 'never');
  const localTimes = (t) => String(t || '').replace(/(\d{4}-\d{2}-\d{2}) (\d{2}:\d{2}) UTC/g, (m, d, h) => when(`${d}T${h}:00Z`));
  const differs = (a, b) => a && b && Math.abs(Date.parse(a) - Date.parse(b)) > 60e3;
  const mark = (status) => `<i class="hmark hmark-${LEVEL[status] || 'manual'}" aria-hidden="true"></i>`;
  // When the sources were last read. health.at is the scan time (a rescore sets rescoredAt and leaves it alone); the newest run is the fallback.
  const scanAt = () => HL.at || (HL.runs || []).map((r) => r.at).filter(Boolean).sort().pop();
  function healthLine() {
    if (!HL) return `Snapshot of ${date(M.asOf)}`;
    const auto = HL.sources.filter((x) => x.status !== 'manual');
    const at = (lv) => auto.filter((x) => LEVEL[x.status] === lv), bad = at('bad'), wait = at('wait');
    const kept = (xs) => (xs.every((x) => x.dataFrom) ? 'earlier records shown' : 'no earlier records for all of them');
    const back = wait.map((x) => x.retryAt).filter(Boolean).sort()[0];
    const [level, text] = bad.length ? ['down', `${many(bad.length, 'source')} did not answer, ${kept(bad)}, next scan tries again`]
      : wait.length ? ['capped', `${many(wait.length, 'source')} paused at ${wait.length === 1 ? 'its' : 'their'} request limit, ${kept(wait)}, next try ${back ? `after ${when(back)}` : 'at the next scan'}`]
        : at('note').length ? ['partial', 'Sources connected, some lookups left for the next scan'] : ['ok', 'Sources connected'];
    return `<a href="#sources">${mark(level)}${text}</a><span class="checked">, checked ${when(scanAt())}</span>`;
  }

  // ------------------------------------------------------------ header
  function renderMeta() {
    document.title = `${M.title || 'AV project leads'} | ${M.name || ''}`;
    $('h1').textContent = M.title || 'AV project leads';
    $('asof').innerHTML = healthLine();
    $('notes').innerHTML = `Public records, read ${date(M.asOf)}. Homeowners are never named. <a href="#sources">Where the leads come from</a>`;
    if (M.sample) {
      $('sample').hidden = false;
      $('sample').innerHTML = '<b>Sample data.</b> Every name, contact and record on this page is invented for layout review. Real leads replace it when the collectors finish.';
      document.title = 'Sample data | ' + document.title;
    }
  }
  function renderFigs() {
    const g = cfg.figures(data.leads, core.statusOf), b = (n, words) => `<span class="fig"><b>${n0(n)}</b> ${words}</span>`;
    $('figs').innerHTML = `${b(g.leads, `${g.leads === 1 ? 'lead' : 'leads'} on the list.`)} ${b(g.a, `${g.a === 1 ? 'is' : 'are'} grade A,`)} ${b(g.named, `${g.named === 1 ? 'names' : 'name'} a company to call${g.fresh ? ',' : '.'}`)}${g.fresh ? ` ${b(g.fresh, `${g.fresh === 1 ? 'is' : 'are'} new.`)}` : ''} ${g.worked ? `<span class="fig">You have worked ${`<b>${n0(g.worked)}</b>`}.</span>` : 'None worked yet.'}${g.hidden ? ` <span class="fig">${n0(g.hidden)} marked Do not contact ${g.hidden === 1 ? 'is' : 'are'} hidden.</span>` : ''}`;
  }

  // ------------------------------------------------------------ filters
  const G = Object.fromEntries(core.groups.map((g) => [g.key, g]));
  const PRIMARY = ['state', 'stage', 'space', 'size', 'named'], MORE = ['source', 'brand', 'status', 'fresh'].filter((k) => G[k]);
  const label = (g, k) => (g.labels && g.labels[k]) || k;
  const isDefault = (g) => { const d = g.def || g.order, s = core.F.sets[g.key]; return s.size === d.length && d.every((v) => s.has(v)); };
  const options = (g) => `<div class="opts" data-group="${g.key}">${g.order.map((k) => `<div class="opt"><label><input type="checkbox" data-g="${g.key}" value="${esc(k)}"><span>${esc(label(g, k))}</span><span class="n" data-n="${esc(k)}"></span></label><button type="button" class="only" data-only="${g.key}" data-v="${esc(k)}" aria-label="Only ${esc(label(g, k))}">Only</button></div>`).join('')}<button type="button" class="link all" data-all="${g.key}">Show all</button></div>`;
  function buildFilters() {
    $('grades').innerHTML = G.grade.order.map((k) => `<button type="button" data-grade="${k}" title="Grade ${k}, ${esc(label(G.grade, k))} points"><span class="chip g-${k}">${k}</span><span class="n" data-gn="${k}"></span></button>`).join('');
    const iso = (n) => new Date(Date.parse(M.asOf + 'T00:00:00Z') - n * 864e5).toISOString().slice(0, 10);
    $('menus').innerHTML = PRIMARY.map((k) => `<details class="menu" data-menu="${k}"><summary><span>${esc(G[k].label)}</span>${icon(DOWN)}</summary><div class="pop">${options(G[k])}</div></details>`).join('') +
      `<details class="menu more" data-menu="more"><summary><span>More</span>${icon(DOWN)}</summary><div class="pop wide">${MORE.map((k) => `<fieldset><legend>${esc(G[k].label)}</legend>${options(G[k])}</fieldset>`).join('')}
        <fieldset><legend>Event date</legend><div class="presets">${[7, 14, 30].map((n) => `<button type="button" class="link" data-days="${iso(n)}">Last ${n} days</button>`).join('')}<button type="button" class="link" data-days="">Any date</button></div>
        <label class="dl">From <input type="date" id="dfrom"></label><label class="dl">To <input type="date" id="dto"></label></fieldset></div></details>`;
  }
  function renderFilters() {
    for (const g of core.groups) {
      const c = core.counts(g.key), set = core.F.sets[g.key];
      if (g.key === 'grade') { for (const k of g.order) { const b = document.querySelector(`[data-grade="${k}"]`); b.setAttribute('aria-pressed', set.has(k)); b.querySelector('.n').textContent = n0(c[k] || 0); b.setAttribute('aria-label', `Grade ${k}, ${many(c[k] || 0, 'lead')}`); } continue; }
      const box = document.querySelector(`.opts[data-group="${g.key}"]`); if (!box) continue;
      box.querySelectorAll('input').forEach((i) => { i.checked = set.has(i.value); });
      box.querySelectorAll('.n').forEach((n) => { n.textContent = n0(c[n.dataset.n] || 0); n.closest('.opt').classList.toggle('zero', !c[n.dataset.n]); });
    }
    if ($('dfrom').value !== core.F.dfrom) $('dfrom').value = core.F.dfrom;
    if ($('dto').value !== core.F.dto) $('dto').value = core.F.dto;
    const changed = core.groups.filter((g) => !isDefault(g));
    document.querySelectorAll('.menu').forEach((m) => { const k = m.dataset.menu; const on = k === 'more' ? changed.some((g) => MORE.includes(g.key)) || core.F.dfrom || core.F.dto : changed.some((g) => g.key === k); m.classList.toggle('on', !!on); });
    const chips = changed.filter((g) => g.key !== 'grade').map((g) => {
      const on = g.order.filter((k) => core.F.sets[g.key].has(k)), off = g.order.filter((k) => !core.F.sets[g.key].has(k));
      const text = !on.length ? 'none ticked' : on.length <= 2 ? on.map((k) => label(g, k)).join(', ') : off.length <= 2 ? `without ${off.map((k) => label(g, k)).join(', ')}` : `${on.length} of ${g.order.length}`;
      return [g.key, `${g.label}: ${text}`];
    });
    if (core.F.dfrom || core.F.dto) chips.push(['dates', `Event date: ${core.F.dfrom ? short(core.F.dfrom) : 'any'} to ${core.F.dto ? short(core.F.dto) : short(M.asOf)}`]);
    if (core.F.q) chips.push(['q', `Search: ${$('q').value.trim()}`]);
    const grade = !isDefault(G.grade), n = chips.length + (grade ? 1 : 0);
    $('active').hidden = !n;
    $('active').innerHTML = chips.map(([k, t]) => `<button type="button" class="tag" data-clear="${k}" aria-label="Remove filter. ${esc(t)}">${esc(t)}${icon(CROSS)}</button>`).join('') + '<button type="button" class="link" data-reset>Reset filters</button>';
    $('openfilters').textContent = chips.length ? `Filters (${chips.length})` : 'Filters';
  }
  const setGroup = (key, values) => { const s = core.F.sets[key]; s.clear(); values.forEach((v) => s.add(v)); core.emit(); };
  const clearGroup = (key) => setGroup(key, G[key].def || G[key].order);

  // ------------------------------------------------------------ list
  const STAGE_LINE = (l) => (l.kind === 'bid' ? cfg.dueIn(l.f.dueIn) : cfg.ago(l.age));
  const known = (l) => l.f.tenant && l.title === l.f.tenant;
  function rowHTML(l) {
    const [size, unit] = cfg.sizeCell(l), st = core.statusOf(l), worked = st !== core.statuses[0], c = l.first;
    const title = known(l) ? `<b>${esc(l.title)}</b>` : esc(l.title);
    const head = l.address ? `<b class="site">${esc(l.address)}</b><span class="city">, ${esc(l.city)}${['DC', 'NY'].includes(l.region) ? '' : ', ' + esc(l.region)}</span>` : `<b class="site">${esc(l.title)}</b>`;
    const second = l.address ? title : `${esc(l.city ? l.city + ', ' : '')}${esc(cfg.STATE[l.region] || l.region)}${l.kind === 'bid' ? '' : ', no street address'}`;
    const stage = esc(cfg.STAGE_SHORT[l.f.stage] || l.type), line = STAGE_LINE(l);
    return `<tr data-id="${esc(l.id)}" tabindex="-1"${selected === l.id ? ' class="sel" aria-current="true"' : ''}>
      <td class="c-g"><span class="chip g-${l.grade}">${l.grade}</span><span class="sc">${l.score}</span></td>
      <td class="c-p"><span class="l1" title="${esc([l.address, l.city, l.region].filter(Boolean).join(', '))}">${head}</span><span class="l2" title="${esc(l.title)}">${l.fresh ? '<span class="new">New</span>' : ''}${second}</span></td>
      <td class="c-s"><span class="l1">${size ? `<b>${esc(size)}</b> ${esc(unit)}` : `<span class="muted">${esc(unit)}</span>`}</span><span class="l2">${stage}${line ? ', ' + line : ''}</span></td>
      <td class="c-f"><span class="l1">${c ? esc(c.org || c.name) : '<span class="muted">No company named</span>'}</span><span class="l2">${worked ? `<span class="worked">${esc(st)}</span>` : c ? esc(cfg.shortRole(c).replace(/^General c/, 'C')) + (c.phone ? ', phone' : '') : esc(l.kind === 'bid' ? 'See the notice' : 'Look it up first')}</span></td></tr>`;
  }
  function renderHead() {
    // Size and stage share a column, so its header carries both sort buttons.
    const on = (k) => core.sort.k === k, btn = (c) => `<button type="button" data-k="${c.k}"${on(c.k) ? ' class="on"' : ''}>${esc(c.t)}${on(c.k) ? icon(core.sort.dir === 'asc' ? UP : DOWN) : ''}</button>`;
    $('head').innerHTML = [['g', 'grade'], ['p', 'title'], ['s', 'size', 'date'], ['f', 'first']].map(([cls, ...ks]) => `<th scope="col" class="c-${cls}"${ks.some(on) ? ` aria-sort="${core.sort.dir === 'asc' ? 'ascending' : 'descending'}"` : ''}>${ks.map((k) => btn(cfg.columns.find((c) => c.k === k))).join('')}</th>`).join('');
  }
  function renderRows() {
    $('rows').innerHTML = rows.slice(0, limit).map(rowHTML).join('') || '<tr class="none"><td colspan="4">No leads match these filters. <button type="button" class="link" data-reset>Reset filters</button></td></tr>';
    $('listmore').innerHTML = rows.length > limit ? `The first ${n0(limit)} are shown. <button type="button" class="link" id="showall">Show all ${n0(rows.length)}</button>` : '';
    $('count').innerHTML = `<b>${n0(rows.length)}</b> of ${many(data.leads.length, 'lead')}`;
    $('csv').disabled = !rows.length;
    const sendable = rows.filter((l) => !['Not interested', 'Do not contact'].includes(core.statusOf(l))), letters = sendable.reduce((n, l) => n + cfg.mail.rows(l).length, 0), withRows = sendable.filter((l) => cfg.mail.rows(l).length).length;
    $('mail').disabled = !letters; $('mail').title = letters ? `${many(letters, 'mailing row')}, one per company with a street and a ZIP, from ${many(withRows, 'lead')}. Leads marked Not interested or Do not contact are left out.` : 'No company on these leads has a street and a ZIP';
    roving();
  }
  const trOf = (id) => id && document.querySelector(`#rows tr[data-id="${CSS.escape(id)}"]`);
  function roving() { const t = trOf(selected) || $('rows').querySelector('tr[data-id]'); $('rows').querySelectorAll('tr[tabindex="0"]').forEach((x) => { x.tabIndex = -1; }); if (t) t.tabIndex = 0; }
  // `refine` is true when a filter moved, so a record that just left the list gives way to the first match.
  let refine = false;
  function render() {
    rows = core.view(); renderFilters(); renderHead(); renderRows(); renderFigs();
    if (refine && !narrow.matches && !rows.some((l) => l.id === selected)) { if (rows[0]) select(rows[0].id); else emptyRecord(); }
    refine = false;
  }
  core.on(render);
  const refined = (fn) => { refine = true; limit = PAGE; $('scroll').scrollTop = 0; fn(); };

  // ------------------------------------------------------------ record
  const dl = (pairs) => `<dl>${pairs.map(([k, v]) => `<dt>${k}</dt><dd>${v}</dd>`).join('')}</dl>`;
  const tel = (p) => `<a class="tel" href="tel:${esc(p.replace(/[^\d+]/g, ''))}">${esc(p)}</a>`;
  function contactHTML(l, c, main) {
    const note = (c.bare ? cfg.CAUTION.bare : '') || c.note || (c.roleKey === 'tenant' || c.roleKey === 'occupant' ? cfg.TENANT_NOTE[l.f.tenantBasis] : '') || (cfg.CAUTION[c.roleKey] && c.roleKey !== 'occupant' ? cfg.CAUTION[c.roleKey] : '') || '';
    const name = c.org || c.name || c.role;
    return `<div class="contact${main ? ' lead' : ''}"><p class="org">${esc(name)}</p>
      <p class="role">${esc(name === c.role ? note : c.role)}${c.org && c.name ? `: ${esc(c.name)}` : ''}</p>
      ${c.phone ? `<p>${tel(c.phone)}</p>` : ''}${c.email ? `<p><a class="eml" href="mailto:${esc(c.email)}">${esc(c.email)}</a></p>` : ''}
      ${c.address ? `<p class="adr">${esc(c.address)}</p>` : ''}
      ${c.license ? `<p class="muted">${/lic/i.test(c.license) ? '' : 'License '}${c.licenseUrl ? ext(c.licenseUrl, c.license) : esc(c.license)}</p>` : ''}
      ${note && name !== c.role ? `<p class="muted">${esc(note.charAt(0).toUpperCase() + note.slice(1))}</p>` : ''}${c.cut ? `<p class="muted">${esc(cfg.CUT_NOTE)}</p>` : ''}</div>`;
  }
  function labelHTML(c, brand) {
    const p = cfg.mailParts(c), ok = cfg.mailable(c), store = brand === 'store';
    return `<div class="postal${ok ? '' : ' unready'}${store ? ' store' : ''}">
      <div class="from"><img src="${store ? 'logo-chestersprings.png' : 'logo-profound-color.svg'}" alt="${store ? cfg.STORE : esc(M.name)}"><p>${cfg.office.map(esc).join('<br>')}</p></div>
      <div class="to"><span>To</span><p>${esc(c.org)}${p && p.street ? `<br>${esc(p.street)}` : '<br><i>Street address not on the record</i>'}${p && p.city ? `<br>${esc(p.city)}, ${esc(p.region)} ${esc(p.zip)}` : '<br><i>City and ZIP not on the record</i>'}</p></div>
      <div class="zip" aria-hidden="true">${ok ? esc(p.zip) : '<i>No ZIP</i>'}</div></div>`;
  }
  const addrForm = (c) => { const p = cfg.mailParts(c) || {}, f = (k, t, w) => `<label class="${w}">${t}<input type="text" data-a="${k}" value="${esc(p[k] || '')}" autocomplete="off"></label>`;
    return `<p class="muted">The record has no full address for this company. Look it up once and it is used on every lead that names them.</p><div class="addr">${f('street', 'Street', 'full')}${f('city', 'City', '')}${f('region', 'State', '')}${f('zip', 'ZIP', '')}</div><button type="button" class="btn line" data-addr>Save the address</button> <span class="muted" id="addrmsg" role="alert"></span><p class="muted">Saved in this browser only.</p>`; };
  function emptyRecord() { selected = null; $('record').innerHTML = '<div class="blank"><h2>No record to show</h2><p>No leads match these filters.</p><button type="button" class="btn" data-reset>Reset filters</button></div>'; $('record').querySelector('[data-reset]').onclick = doReset; }

  function select(id, opts) {
    const l = core.byId(id); if (!l) return;
    selected = id;
    document.querySelectorAll('#rows tr.sel').forEach((t) => { t.classList.remove('sel'); t.removeAttribute('aria-current'); });
    const tr = trOf(id); if (tr) { tr.classList.add('sel'); tr.setAttribute('aria-current', 'true'); }
    roving();
    const bid = l.kind === 'bid', { main, caution } = cfg.recipients(l), why = cfg.whyNow(l), c1 = l.first;
    const others = l.contacts.filter((c) => c !== c1);
    const q = l.address ? `${l.address}, ${l.city}, ${l.region} ${l.zip}` : '';
    const brandOf = { profound: 'Profound Technologies', chestersprings: cfg.STORE };
    const svc = [...new Set((l.products || []).map((p) => p.brand))].map((b) => [b, l.products.filter((p) => p.brand === b)]);
    $('record').innerHTML = `
      <header class="rhead">
        <div class="rtop"><span class="chip g-${l.grade}" aria-hidden="true">${l.grade}</span><span class="rgrade">Grade ${l.grade}, ${l.score} of 100</span>
          <label class="rstatus">Status <select data-status>${core.statuses.map((s) => `<option${core.statusOf(l) === s ? ' selected' : ''}>${esc(s)}</option>`).join('')}</select></label>
          <span class="step"><button type="button" data-step="-1" aria-label="Previous lead" title="Previous lead (K)">${icon(UP)}</button><button type="button" data-step="1" aria-label="Next lead" title="Next lead (J)">${icon(DOWN)}</button></span>
          <button type="button" class="x" data-close aria-label="Close the record">${icon(CROSS)}</button></div>
        <h2 tabindex="-1">${esc(l.address || l.title)}</h2>
        <p class="what">${l.address ? `${known(l) ? `<b>${esc(l.title)}</b>` : esc(l.title)}${/\.$/.test(l.title) ? '' : '.'} ` : ''}${esc([l.city, l.city ? l.region : cfg.STATE[l.region]].filter(Boolean).join(', '))}${l.zip ? ' ' + esc(l.zip) : ''}. ${esc(l.type)}.</p>
        ${rows.some((x) => x.id === id) ? '' : '<p class="outside">The filters on the list hide this lead. <button type="button" class="link" data-reset>Reset filters</button></p>'}
        <nav class="jump" aria-label="Parts of this record">${[['who', 'Who to call'], ['facts', 'Facts'], ['letter', bid ? 'How to respond' : 'Letter'], ['score', 'Score']].map(([k, t]) => `<button type="button" data-jump="${k}">${t}</button>`).join('')}</nav>
      </header>
      <section data-sec="who"><h3>${bid ? 'Who to ask' : 'Who to call first'}</h3>
        <div class="contacts">${c1 ? contactHTML(l, c1, true) : `<div class="contact lead none"><p class="org">No one to call yet</p><p>${esc(cfg.noFirst(l))} ${esc(cfg.lookup(l))}</p></div>`}
        ${others.length ? `<div class="others"><h4>Also on the record</h4>${others.map((c) => contactHTML(l, c, false)).join('')}</div>` : ''}</div>
        ${c1 && !c1.phone && !c1.email ? '<p class="muted hint">The record has no phone or email for this company.</p>' : ''}
      </section>
      <section><h3>Why now</h3><p class="why">${esc(why.main)}</p>${why.more.map((t) => `<p class="whymore">${esc(t)}</p>`).join('')}</section>
      <section data-sec="facts"><h3>Facts</h3><div class="facts">${cfg.facts(l).map(([t, r]) => `<div><h4>${esc(t)}</h4>${dl(r)}</div>`).join('')}</div></section>
      ${svc.length ? `<section><h3>Services that fit</h3>${svc.map(([b, ps]) => `<div class="svc">${svc.length > 1 ? `<h4>${esc(brandOf[b] || b)}</h4>` : ''}<ul>${ps.map((p) => `<li>${ext(p.url, p.need)}<span>${esc(p.summary.split(/(?<=\.)\s/)[0])}</span></li>`).join('')}</ul></div>`).join('')}</section>` : ''}
      ${bid ? `<section data-sec="letter"><h3>How to respond</h3><ol class="respond">${cfg.respond(l).map((t) => `<li>${esc(t)}</li>`).join('')}</ol>${l.links[0] ? `<a class="btn" href="${esc(l.links[0].url)}" target="_blank" rel="noopener">Open the notice</a>` : ''}</section>`
      : `<section data-sec="letter"><h3>Letter</h3><div id="letterbox"></div></section>`}
      <section><h3><label for="note">Notes</label></h3><textarea id="note" data-note rows="3" placeholder="What was said, who to ask for, when to call back">${esc(core.noteOf(l))}</textarea><p class="muted hint">Status and notes are saved in this browser only.</p></section>
      <section data-sec="score"><h3>Why grade ${l.grade}</h3><table class="score"><tbody>${(l.why || []).map((r) => `<tr><td>${esc(r.label)}</td><td class="num">${r.pts > 0 ? '+' : '−'}${Math.abs(r.pts)}</td></tr>`).join('')}<tr class="sum"><td>Score</td><td class="num">${l.score}</td></tr></tbody></table></section>
      <section class="links"><h3>Links</h3><p>${[...(l.links || []).map((k) => ext(k.url, k.label)), q ? ext(`https://www.google.com/maps/search/?api=1&query=${encodeURIComponent(q)}`, 'Map') : ''].filter(Boolean).join('')}</p></section>`;

    const R = $('record');
    if (narrow.matches && opts && opts.open) openSheet(opts.linked); // before the letter is sized
    R.scrollTop = 0;
    R.querySelector('[data-status]').onchange = (e) => core.setStatus(l, e.target.value);
    R.querySelector('[data-note]').oninput = (e) => core.setNote(l, e.target.value);
    R.querySelectorAll('[data-step]').forEach((b) => { b.onclick = () => step(+b.dataset.step); });
    R.querySelector('[data-close]').onclick = () => closeRecord();
    const out = R.querySelector('.outside [data-reset]'); if (out) out.onclick = () => { doReset(); select(id); const t = trOf(id); if (t) t.scrollIntoView({ block: 'nearest' }); };
    R.querySelectorAll('[data-jump]').forEach((b) => { b.onclick = () => { const s = R.querySelector(`[data-sec="${b.dataset.jump}"]`); R.scrollTop = s.offsetTop - R.querySelector('.rhead').offsetHeight; }; });
    if (!bid) letterBox(l, main, caution);
  }

  function letterBox(l, main, caution) {
    let brand = 'profound', who = main[0] || null, sender = false;
    const box = $('letterbox');
    const draw = () => {
      const set = cfg.recipients(l, brand), all = [...set.main, ...set.caution];
      if (who && !all.includes(who)) who = set.main[0] || null;
      const letter = who ? cfg.letters.draft(l, who, core.sender, brand) : '';
      box.innerHTML = `<div class="letterhead"><div class="choose">
          ${l.f.equipLetter ? `<h4>Sent by</h4><div class="seg" role="group" aria-label="Sent by"><button type="button" data-brand="profound" aria-pressed="${brand === 'profound'}">Profound</button><button type="button" data-brand="store" aria-pressed="${brand === 'store'}">${cfg.STORE}</button></div>` : ''}
          ${all.length ? `<fieldset class="to-pick"><legend>Addressed to</legend>${all.map((c, i) => `<label><input type="radio" name="recipient" value="${i}"${c === who ? ' checked' : ''}><span><b>${esc(c.org)}</b><span class="muted">${esc(c.role)}${set.caution.includes(c) ? `. ${esc(cfg.cautionOf(l, c))}` : c.cut ? `. ${esc(cfg.CUT_NOTE)}` : ''}</span></span></label>`).join('')}</fieldset>` : `<p>${esc(cfg.noFirst(l))} A letter needs a company to go to. ${esc(cfg.lookup(l))}</p>`}
        </div>
        ${who ? `<div class="labelbox">${labelHTML(who, brand)}${cfg.mailable(who) ? `<button type="button" class="btn line" data-print>Print this label</button>${/^address of the building/i.test(who.note || '') ? '<p class="muted">This is the building’s address. The record gives no office address for the company.</p>' : ''}` : addrForm(who)}</div>` : ''}</div>
        ${who ? `<textarea class="letter" id="letter" aria-label="Draft letter" spellcheck="true">${esc(letter)}</textarea>
        <div class="acts"><button class="btn" type="button" data-copy>Copy the letter</button><button class="btn line" type="button" data-sender aria-expanded="${sender}">Your details</button><span class="muted" id="copied" role="status"></span></div>
        <div class="sender" id="senderbox"${sender ? '' : ' hidden'}>${[['Your name', 'name'], ...(brand === 'store' ? [['Store email', 'storeEmail']] : [['Title or company', 'title'], ['Phone', 'phone'], ['Email', 'email']])].map(([t, f]) => `<label>${t}<input type="text" data-s="${f}" value="${esc(core.sender[f] || '')}"></label>`).join('')}<p class="muted">Saved in this browser only, and used in every letter.</p></div>` : all.length ? '<p class="pickone">Pick who the letter goes to. None of these is a safe first choice, for the reason beside each name.</p>' : ''}`;
      const ta = $('letter'); if (ta) { ta.style.height = 'auto'; ta.style.height = ta.scrollHeight + 4 + 'px'; }
    };
    draw();
    box.onclick = (e) => {
      const b = e.target.closest('button'); if (!b) return;
      if (b.dataset.brand) { brand = b.dataset.brand; draw(); box.querySelector(`[data-brand="${brand}"]`).focus(); }
      else if ('copy' in b.dataset) navigator.clipboard.writeText($('letter').value).then(() => { $('copied').textContent = /\[[A-Z]/.test($('letter').value) ? 'Copied. Fill in the parts in [brackets] before you send it.' : 'Copied.'; }, () => { $('letter').select(); $('copied').textContent = 'Press Ctrl+C to copy the selected letter.'; });
      else if ('sender' in b.dataset) { sender = !sender; $('senderbox').hidden = !sender; b.setAttribute('aria-expanded', sender); if (sender) $('senderbox').querySelector('input').focus(); }
      else if ('print' in b.dataset) printLabel(who, brand);
      else if ('addr' in b.dataset) {
        const v = (k) => box.querySelector(`[data-a="${k}"]`).value.trim(), p = { street: v('street'), city: v('city'), region: v('region').toUpperCase(), zip: v('zip') };
        const miss = !p.street ? 'street' : !p.city ? 'city' : !/^[A-Z]{2}$/.test(p.region) ? 'region' : !/^\d{5}(-\d{4})?$/.test(p.zip) ? 'zip' : '';
        if (miss) { $('addrmsg').textContent = { street: 'Add the street.', city: 'Add the city.', region: 'Use the two-letter state.', zip: 'The ZIP needs five digits.' }[miss]; box.querySelector(`[data-a="${miss}"]`).focus(); return; }
        cfg.setAddress(who.org, p); draw(); box.querySelector('[data-print]').focus();
      }
    };
    box.onchange = (e) => { if (e.target.name === 'recipient') { const set = cfg.recipients(l, brand); who = [...set.main, ...set.caution][+e.target.value]; const i = e.target.value; draw(); box.querySelector(`input[name="recipient"][value="${i}"]`).focus(); } };
    box.oninput = (e) => { if (e.target.dataset.s) { core.setSender(e.target.dataset.s, e.target.value); $('letter').value = cfg.letters.draft(l, who, core.sender, brand); } };
  }
  function printLabel(c, brand) {
    $('printlabel').innerHTML = labelHTML(c, brand);
    const img = $('printlabel').querySelector('img');
    const go = () => { document.body.classList.add('printing-label'); window.print(); document.body.classList.remove('printing-label'); };
    if (img.complete) go(); else { img.onload = go; img.onerror = go; }
  }

  // ------------------------------------------------------------ moving between leads; the phone sheet
  function step(d) {
    const i = rows.findIndex((l) => l.id === selected), next = rows[Math.max(0, Math.min(rows.length - 1, i + d))];
    if (!next || next.id === selected) return;
    if (i + d >= limit) { limit += PAGE; renderRows(); }
    const open = document.body.classList.contains('sheet');
    select(next.id); const tr = trOf(next.id); if (tr) tr.scrollIntoView({ block: 'nearest' });
    if (!open && $('rows').contains(document.activeElement)) tr.focus();
  }
  // A record reached from the Companies tab already has its own history entry, so Back and Close both return there.
  let viaCompany = false;
  function openSheet(linked) { if (document.body.classList.contains('sheet')) return; document.body.classList.add('sheet'); if (!linked) history.pushState({ sheet: 1 }, ''); $('record').setAttribute('role', 'dialog'); $('record').setAttribute('aria-modal', 'true'); $('record').querySelector('h2').focus(); }
  function closeRecord(fromPop) {
    if (!document.body.classList.contains('sheet')) return;
    document.body.classList.remove('sheet'); $('record').removeAttribute('role'); $('record').removeAttribute('aria-modal');
    if (!fromPop && (viaCompany || (history.state && history.state.sheet))) { const back = viaCompany; viaCompany = false; history.back(); if (back) return; }
    const tr = trOf(selected); if (tr) { tr.focus(); tr.scrollIntoView({ block: 'nearest' }); }
  }
  window.addEventListener('popstate', () => closeRecord(true));
  narrow.addEventListener('change', () => { if (!narrow.matches) { document.body.classList.remove('sheet'); if (!selected && rows[0]) select(rows[0].id); } });

  // ------------------------------------------------------------ Sources tab
  const host = (u) => esc(String(u || '').replace(/^https?:\/\//, '').replace(/\/$/, ''));
  // On a phone each row becomes a block with its column names beside the values, so the names are copied onto the cells.
  const fold = (root) => root.querySelectorAll('table').forEach((t) => {
    const heads = [...t.querySelectorAll('thead th')].map((h) => h.textContent);
    t.setAttribute('role', 'table'); t.querySelectorAll('thead, tbody').forEach((x) => x.setAttribute('role', 'rowgroup')); t.querySelectorAll('tr').forEach((x) => x.setAttribute('role', 'row')); t.querySelectorAll('th').forEach((x) => x.setAttribute('role', 'columnheader'));
    t.querySelectorAll('tbody tr').forEach((tr) => [...tr.cells].forEach((c, i) => { c.setAttribute('role', 'cell'); if (heads[i]) c.dataset.h = heads[i]; }));
  });
  const table = (head, body, cls) => `<div class="wrap"><table class="${cls || ''}"><thead><tr>${head.map((h) => `<th scope="col"${h[0] === '#' ? ' class="num"' : ''}>${esc(h.replace(/^#/, ''))}</th>`).join('')}</tr></thead><tbody>${body}</tbody></table></div>`;
  const DAY = 864e5, dayNo = (d) => Math.round(Date.parse(d + 'T00:00:00Z') / DAY), dayIso = (n) => new Date(n * DAY).toISOString().slice(0, 10);
  const bySource = (k) => data.leads.filter((l) => l.source === k);

  // Leads per day by source, all on one time axis so a late source shows as an empty right side.
  let spans = [];
  function multiples() {
    const end = dayNo(M.asOf), src = (data.sources || []).filter((s) => bySource(s.key).some((l) => l.kind !== 'bid'));
    if (!src.length) return '';
    const start = Math.min(...src.flatMap((s) => bySource(s.key).filter((l) => l.kind !== 'bid').map((l) => dayNo(l.date)))), n = end - start + 1;
    const W = 360, H = 64, step = W / n, bar = Math.max(1.4, Math.min(8, step - 1));
    spans = src.map((s) => { const a = new Array(n).fill(0); for (const l of bySource(s.key)) if (l.kind !== 'bid') a[dayNo(l.date) - start]++; return { s, a, start }; });
    const figs = spans.map(({ s, a }, i) => {
      const max = Math.max(...a), sum = a.reduce((x, y) => x + y, 0), peak = a.indexOf(max), last = a.length - 1 - [...a].reverse().findIndex((v) => v);
      const bars = a.map((v, d) => (v ? `<rect x="${(d * step + (step - bar) / 2).toFixed(2)}" y="${(H - (v / max) * (H - 4)).toFixed(2)}" width="${bar.toFixed(2)}" height="${((v / max) * (H - 4)).toFixed(2)}"/>` : '')).join('');
      return `<figure><figcaption><b>${esc(s.short || s.name)}</b><span>${many(sum, 'lead')}</span></figcaption>
        <svg viewBox="0 0 ${W} ${H + 1}" data-fig="${i}" role="img" aria-label="${esc(`${s.name}: ${many(sum, 'lead')}, newest ${date(dayIso(start + last))}, busiest day ${date(dayIso(start + peak))} with ${max}`)}"><g class="bars">${bars}</g><path class="axis" d="M0 ${H + .5}H${W}"/><path class="cross" d="M0 0V${H}" hidden/></svg>
        <p class="ax"><span>${short(dayIso(start))}</span><span>Busiest day ${max}</span><span>${short(M.asOf)}</span></p></figure>`;
    }).join('');
    const monday = (d) => d - ((d + 3) % 7), weeks = [...new Set(Array.from({ length: n }, (_, d) => monday(start + d)))].reverse();
    const wk = weeks.map((w) => `<tr><td class="nw">${short(dayIso(Math.max(w, start)))}</td>${spans.map(({ a }) => { let t = 0; for (let d = w; d < w + 7; d++) t += a[d - start] || 0; return `<td class="num">${t || ''}</td>`; }).join('')}</tr>`).join('');
    return `<h3>Leads per day, by source</h3><p>One column per day, by the date of the event and not the day it was read. Every chart ends on the day of the scan, so a blank right side means the publisher is behind. Each chart has its own height; the busiest day is printed under it. Open bids are left out because they stay listed until they are due.</p>
      <div class="multiples">${figs}</div>
      <details class="numbers"><summary>Show these numbers by week</summary>${table(['Week of', ...spans.map(({ s }) => '#' + (s.short || s.name))], wk)}</details>`;
  }
  function chartTips() {
    const tip = $('tip');
    document.querySelectorAll('.multiples svg').forEach((svg) => {
      const { s, a, start } = spans[+svg.dataset.fig], cross = svg.querySelector('.cross');
      svg.onpointermove = (e) => {
        const r = svg.getBoundingClientRect(), d = Math.max(0, Math.min(a.length - 1, Math.floor(((e.clientX - r.left) / r.width) * a.length)));
        cross.removeAttribute('hidden'); cross.setAttribute('d', `M${((d + .5) * 360) / a.length} 0V64`);
        tip.hidden = false; tip.textContent = ''; const b = document.createElement('b'); b.textContent = many(a[d], 'lead'); tip.append(b, ` ${short(dayIso(start + d))}, ${s.short || s.name}`);
        const w = tip.offsetWidth; tip.style.left = Math.max(8, Math.min(innerWidth - w - 8, e.clientX - w / 2)) + 'px'; tip.style.top = r.top - tip.offsetHeight - 6 + 'px';
      };
      svg.onpointerleave = () => { tip.hidden = true; cross.setAttribute('hidden', ''); };
    });
  }
  function renderSources() {
    const S = data.sources || [], used = S.filter((s) => s.count || bySource(s.key).length);
    const status = HL ? `<h3>Source status</h3><p>${esc(HL.schedule || '')} Last scan ${when(HL.at)}. Publishers limit how often they can be asked, so a pause now and then is normal. While a source is paused or not answering, the page keeps the records from its last good pull, and this table says when it is tried again. A lead built from several records is counted once, under its main source.</p>
      ${table(['Source', 'Status', 'Last good pull', '#Leads', 'Detail'], HL.sources.map((x) => `<tr><td><b>${esc(x.name)}</b></td><td class="status">${mark(x.status)}${esc(STATUS[x.status] || x.label)}</td><td class="nw">${x.status === 'manual' ? '' : when(x.lastOk)}${x.status !== 'manual' && differs(x.dataFrom, x.lastOk) ? `<br><span class="muted">showing pull of ${when(x.dataFrom)}</span>` : ''}</td><td class="num">${n0(x.leads)}</td><td>${esc(localTimes(x.detail))}${x.calls ? `${x.detail ? '<br>' : ''}<span class="muted">${many(x.calls, 'API call')} this scan${x.waited ? `, ${many(x.waited, 'second')} waiting` : ''}</span>` : ''}</td></tr>`).join(''))}` : '';
    const names = Object.fromEntries(S.map((x) => [x.key, x.short || x.name]));
    const runs = HL && (HL.runs || []).length ? `<h3>Recent scans</h3>${table(['Scan', 'Result', '#Leads'], HL.runs.map((r) => { const ks = Object.keys(r.s), bad = ks.filter((k) => !['ok', 'manual'].includes(r.s[k])); return `<tr><td class="nw">${when(r.at)}</td><td>${bad.length ? bad.map((k) => `<span class="item">${mark(r.s[k])}${esc(names[k] || k)}: ${esc(PAST[r.s[k]] || r.s[k])}</span>`).join('') + (ks.length > bad.length ? `<span class="muted">${ks.length - bad.length === 1 ? 'The other one' : `The other ${n0(ks.length - bad.length)}`} connected.</span>` : '') : `${mark('ok')}${ks.length === 1 ? 'The source connected' : `All ${n0(ks.length)} sources connected`}`}</td><td class="num">${n0(r.leads)}</td></tr>`; }).join(''), 'mid')}` : '';
    const win = used.map((s) => {
      const ls = bySource(s.key), open = ls.length && ls.every((l) => l.kind === 'bid'), newest = ls.map((l) => l.date).sort().pop(), lag = newest ? dayNo(M.asOf) - dayNo(newest) : null;
      return `<tr><td><b>${esc(s.name)}</b><br><span class="muted">${esc(s.publisher)}</span></td><td class="nw">${open ? 'While open' : s.days ? `Last ${many(s.days, 'day')}` : `Last ${many(M.days, 'day')}`}</td><td class="nw">${newest ? `${short(newest)}<br><span class="muted">${cfg.ago(lag)}</span>` : 'None'}</td><td>${esc(s.lag)}</td><td class="num">${n0(ls.length)}</td></tr>`;
    }).join('');
    const days = used.map((s) => s.days || 0).filter(Boolean), lo = Math.min(...days), hi = Math.max(...days);
    const cover = cfg.coverage.map(([st, parts, gap]) => {
      const inUse = parts.filter(([k]) => S.some((s) => s.key === k)), n = data.leads.filter((l) => l.region === st).length;
      const t = list(inUse.map(([k, text]) => { const c = data.leads.filter((l) => l.source === k && l.region === st).length; return `${text} (${n0(c)})`; }));
      return `<tr><td><b>${esc(cfg.STATE[st])}</b></td><td class="num">${n0(n)}</td><td>${t ? esc(t.charAt(0).toUpperCase() + t.slice(1)) + '.' : 'No source in use.'} <span class="muted">${esc(gap)}</span></td></tr>`;
    }).join('');
    const dropped = (M.dropped || []).filter((d) => d.n).sort((a, b) => b.n - a.n), out = dropped.reduce((a, d) => a + d.n, 0);
    const cap = (t) => { const s = String(t).trim(); return s.charAt(0).toUpperCase() + s.slice(1) + (/[.!?]$/.test(s) ? '' : '.'); };
    $('view-sources').innerHTML = `<h2>Sources</h2>
      <p class="lede">${many(data.leads.length, 'lead')} from ${many(used.length, 'public source')}, read ${date(M.asOf)}. Homeowners are never named on this page or in its files.</p>
      ${status}${runs}
      <h3>How far back each source goes</h3><p>${lo < hi ? `Windows run from ${n0(lo)} to ${n0(hi)} days because some publishers release their records late. A longer window lets those records in at all. The age on a lead is always counted from the date of the event.` : 'The age on a lead is counted from the date of the event.'}</p>
      ${table(['Source', 'Window', 'Newest lead', 'How soon it is published', '#Leads'], win)}
      ${multiples()}
      <h3>Coverage by state</h3>${table(['State', '#Leads', 'What is covered'], cover, 'mid')}
      ${dropped.length ? `<h3>Left out, and why</h3><p>${many(out, 'record was', 'records were')} read and left out. Each one is counted once, under the first reason that fits.</p>${table(['#Records', 'Reason'], dropped.map((d) => `<tr><td class="num">${n0(d.n)}</td><td>${esc(cap(d.text))}</td></tr>`).join(''), 'mid keep')}` : ''}
      <h3>What each source gives</h3>${table(['Source', 'Fields', 'Contacts'], S.map((s) => `<tr><td><b>${esc(s.name)}</b><br>${ext(s.url, host(s.url).split('/')[0])}</td><td>${esc(s.provides)}${s.attribution ? `<br><span class="muted">${esc(s.attribution)}</span>` : ''}</td><td>${esc(s.contact)}</td></tr>`).join(''))}
      <h3>How a lead is built</h3>${cfg.howBuilt.map((x) => `<p>${esc(x)}</p>`).join('')}
      ${(data.checked || []).length ? `<h3>Checked and not used</h3>${table(['Source', 'Why not'], data.checked.map((s) => `<tr><td><b>${esc(s.name)}</b>${s.url ? `<br>${ext(s.url, host(s.url).split('/')[0])}` : ''}</td><td>${esc(s.why)}</td></tr>`).join(''), 'mid')}` : ''}`;
    fold($('view-sources')); chartTips();
  }

  // ------------------------------------------------------------ Scoring tab, generated from the scoring rules
  function renderScoring() {
    const n = data.leads.length || 1, Gr = data.grades || [], by = {};
    data.leads.forEach((l) => { by[l.grade] = (by[l.grade] || 0) + 1; });
    const max = Math.max(1, ...Object.values(by)), pts = (p) => (p > 0 ? '+' : '−') + Math.abs(p);
    const groups = [...new Set((data.rules || []).map((r) => r.group))], ex = [...data.leads].sort((a, b) => b.score - a.score || b.date.localeCompare(a.date))[0];
    const R = new Map((data.rules || []).map((r) => [r.id, r]));
    // How many lines of a group one lead can earn, counted on this pull: one means the group is a ladder.
    const most = (g) => Math.max(0, ...data.leads.map((l) => (l.why || []).filter((w) => w.pts > 0 && (R.get(w.id) || {}).group === g).length));
    const note = (g) => { const minus = data.rules.some((r) => r.group === g && r.pts < 0); return most(g) === 1 && data.rules.filter((r) => r.group === g && r.pts > 0).length > 2 ? ` Each lead takes one line of this group, the highest its record supports${minus ? ', and a line with minus points can come on top' : ''}.` : ''; };
    // Where a rule counts something a filter or a button also counts, say how the two differ.
    const reachAll = data.leads.filter((l) => l.contacts.some((c) => c.phone || c.email)).length, reachBids = cfg.reachBids(data.leads);
    const ruleNote = (r) => (r.id === 'c-phone' && reachBids ? `Bids are left out here, because their contact is scored on its own line. The "Phone or email on the record" filter counts every lead, ${n0(reachAll)} in all.`
      : r.id === 'c-mail' ? 'Counts leads. The mailing list counts one row for each company named with a street and a ZIP, so the two numbers differ.' : '');
    const raw = ex ? (ex.why || []).reduce((a, r) => a + r.pts, 0) : 0;
    $('view-scoring').innerHTML = `<h2>Scoring</h2>
      <p class="lede">A lead earns points for every line below that is true of its record. The points are added and held between 0 and 100. This tab is written from the scoring code, so it always matches the grades on the list.</p>
      <h3>Grades</h3>${table(['Grade', 'Score', 'What to do', '#Leads', ''], Gr.map((g, i) => `<tr><td><span class="chip g-${g.g}">${g.g}</span></td><td class="nw">${g.min < 0 ? 0 : g.min} to ${i ? Gr[i - 1].min - 1 : 100}</td><td>${esc(g.action || '')}</td><td class="num">${n0(by[g.g] || 0)}</td><td class="gradebar" aria-hidden="true">${by[g.g] ? `<span class="gbar b-${g.g}" style="width:${((100 * by[g.g]) / max).toFixed(1)}%"></span>` : ''}</td></tr>`).join(''), 'mid')}
      <h3>Grades by source</h3>${table(['Source', ...Gr.map((g) => '#' + g.g), '#Total'], (data.sources || []).map((s) => { const ls = bySource(s.key); return `<tr><td>${esc(s.name)}</td>${Gr.map((g) => `<td class="num">${n0(ls.filter((l) => l.grade === g.g).length)}</td>`).join('')}<td class="num">${n0(ls.length)}</td></tr>`; }).join(''), 'mid keep')}
      <h3>Rules</h3>${groups.map((g) => `<h4>${esc(g)}</h4><p>${esc((data.groups || {})[g] || '')}.${note(g)}</p>${table(['Rule', '#Points', '#Leads'], data.rules.filter((r) => r.group === g).map((r) => `<tr><td>${esc(r.label)}${ruleNote(r) ? `<span class="rnote">${esc(ruleNote(r))}</span>` : ''}</td><td class="num">${pts(r.pts)}</td><td class="num">${n0(r.n)} <span class="muted">${r.n && r.n * 100 < n / 2 ? "under 1" : Math.round((100 * r.n) / n)}%</span></td></tr>`).join(''), 'mid rules keep')}`).join('')}
      ${ex ? `<h3>Worked example</h3><p>The lead with the highest score: ${esc(ex.address || ex.title)}, ${esc(ex.city)}. ${esc(ex.type)}, ${date(ex.date)}. Each line below is a rule above that its record meets.</p>${table(['Group', 'Rule', '#Points'], `${(ex.why || []).map((r) => `<tr><td>${esc((R.get(r.id) || {}).group || '')}</td><td>${esc(r.label)}</td><td class="num">${pts(r.pts)}</td></tr>`).join('')}${raw !== ex.score ? `<tr><td></td><td>Total ${raw}, held at ${ex.score}</td><td></td></tr>` : ''}<tr class="sum"><td></td><td>Score, grade ${ex.grade}</td><td class="num">${ex.score}</td></tr>`, 'mid keep')}` : ''}`;
    fold($('view-scoring'));
  }

  // ------------------------------------------------------------ Services tab: what the leads are matched to
  function renderServices() {
    const all = new Map();
    for (const l of data.leads) for (const p of l.products || []) { const e = all.get(p.id) || { ...p, n: 0 }; e.n++; all.set(p.id, e); }
    const part = (b) => [...all.values()].filter((p) => p.brand === b).sort((a, c) => c.n - a.n);
    const t = (ps) => table(['Service', 'What it covers', '#Leads matched'], ps.map((p) => `<tr><td><b>${ext(p.url, p.title)}</b></td><td>${esc(p.summary)}</td><td class="num">${n0(p.n)}</td></tr>`).join(''));
    const P = part('profound'), C = part('chestersprings'), both = data.leads.filter((l) => l.f.equipLetter).length;
    $('view-services').innerHTML = `<h2>Services</h2><p class="lede">What each lead is matched to, from the two companies' own sites.</p>
      <h3>${esc(M.name)}</h3><p>Every lead gets a match here. Plans get design, permits get installation, and a newly occupied space gets support.</p>${t(P)}
      ${C.length ? `<h3 class="brandhead"><span class="plate"><img src="logo-chestersprings.png" alt="${cfg.STORE}" width="500" height="85"></span></h3><p>An equipment letter is offered on ${many(both, 'lead')}: a named business that has just moved in, or one fitting out a smaller space. Large jobs, new buildings, public owners and homes get the ${esc(M.name)} letter only.</p>${t(C)}` : ''}`;
    fold($('view-services'));
  }

  // ------------------------------------------------------------ Companies tab: who comes up, how often, how lately
  const firms = cfg.companies(data.leads), C = { q: '', part: '', state: '', sort: 'date', dir: -1, limit: PAGE, open: new Set() };
  const FIRM_SORT = { name: (a, b) => a.name.localeCompare(b.name), n: (a, b) => a.n - b.n || a.date.localeCompare(b.date), date: (a, b) => a.date.localeCompare(b.date) || a.n - b.n };
  const firmPass = (c, skip) => (skip === 'part' || !C.part || c.parts.includes(C.part)) && (skip === 'state' || !C.state || c.states.includes(C.state)) && (!C.q || C.q.split(/\s+/).every((w) => c.hay.includes(w)));
  const firmRows = () => firms.filter((c) => firmPass(c)).sort((a, b) => C.dir * FIRM_SORT[C.sort](a, b) || a.name.localeCompare(b.name));
  function buildCompanies() {
    const out = cfg.notCompanies(data.leads);
    $('view-companies').innerHTML = `<h2>Companies</h2>
      <p class="lede">${many(firms.length, 'company is', 'companies are')} named on the leads as contractor, owner or manager, architect, engineer, tenant or occupant. Open one to see its leads, newest first.</p>
      <div class="ctools" role="search">
        <input type="search" id="cq" placeholder="Company, place, address" aria-label="Search companies">
        <label>Role <select id="cpart"></select></label>
        <label>State <select id="cstate"></select></label>
        <p id="ccount" role="status"></p>
        <button type="button" class="btn line" id="ccsv">Export companies (CSV)</button>
      </div>
      <table class="firms"><caption class="sr">Companies named on the leads. Each opens to a list of its leads.</caption><thead><tr id="chead"></tr></thead><tbody id="crows"></tbody></table>
      <div id="cmore"></div>
      <p class="muted cnote">Spellings that differ only in punctuation or legal form are counted as one company. Anything looser is left apart, so a firm can appear twice.${out.length ? ` Not listed here: ${list(out)}.` : ''}</p>`;
    $('cq').oninput = (e) => { C.q = e.target.value.trim().toUpperCase(); C.limit = PAGE; renderCompanies(); };
    $('cpart').onchange = (e) => { C.part = e.target.value; C.limit = PAGE; renderCompanies(); };
    $('cstate').onchange = (e) => { C.state = e.target.value; C.limit = PAGE; renderCompanies(); };
    $('ccsv').onclick = () => saveCsv('companies', [cfg.companyCsv.head, ...firmRows().map(cfg.companyCsv.row)]);
    $('chead').onclick = (e) => { const b = e.target.closest('[data-c]'); if (!b) return; const k = b.dataset.c; C.dir = C.sort === k ? -C.dir : k === 'name' ? 1 : -1; C.sort = k; renderCompanies(); $('chead').querySelector(`[data-c="${k}"]`).focus(); };
    $('cmore').onclick = (e) => { if (e.target.id === 'callfirms') { C.limit = 1e6; renderCompanies(); } };
    $('crows').onclick = (e) => {
      const a = e.target.closest('a[data-lead]'); if (a) { viaCompany = true; backTo = { y: window.scrollY, key: a.closest('tr').dataset.of, lead: a.dataset.lead }; return; }
      if (e.target.closest('a')) return;
      if (e.target.closest('[data-creset]')) { C.q = C.part = C.state = ''; $('cq').value = ''; renderCompanies(); $('cq').focus(); return; }
      const tr = e.target.closest('tr[data-firm]'); if (!tr || String(window.getSelection())) return;
      const k = tr.dataset.firm; if (C.open.has(k)) C.open.delete(k); else C.open.add(k);
      renderCompanies(); firmRow(k).querySelector('button').focus({ preventScroll: true });
    };
  }
  const firmRow = (k) => document.querySelector(`#crows tr[data-firm="${CSS.escape(k)}"]`);
  function firmLead({ l, roles }, c) {
    const st = core.statusOf(l), line = STAGE_LINE(l), [size, unit] = cfg.sizeCell(l), where = [l.city, l.region === 'DC' ? '' : l.region].filter(Boolean).join(', ');
    return `<li><span class="chip g-${l.grade}"><span class="sr">Grade </span>${l.grade}</span>
      <span class="fl-what"><a href="#leads/${encodeURIComponent(l.id)}" data-lead="${esc(l.id)}">${esc(l.address || l.title)}${where ? `, ${esc(where)}` : ''}</a><span class="muted">${l.address ? esc(l.title) : ''}${c.roles.length > 1 ? `${l.address ? '. ' : ''}${esc(roles.map((x, i) => (i ? lc(x) : x)).join(', '))} on this one` : ''}</span></span>
      <span class="fl-size">${size ? `${esc(size)} <span class="muted">${esc(unit)}</span>` : '<span class="muted">Size not stated</span>'}</span>
      <span class="fl-when">${esc(cfg.STAGE_SHORT[l.f.stage] || l.type)}, ${short(l.date)}<span class="muted">${line}${st !== core.statuses[0] ? `${line ? ', ' : ''}<b class="worked">${esc(st)}</b>` : ''}</span></span></li>`;
  }
  function renderCompanies() {
    const rs = firmRows(), th = (k, t, cls) => `<th scope="col" class="${cls}"${C.sort === k ? ` aria-sort="${C.dir > 0 ? 'ascending' : 'descending'}"` : ''}><button type="button" data-c="${k}"${C.sort === k ? ' class="on"' : ''}>${t}${C.sort === k ? icon(C.dir > 0 ? UP : DOWN) : ''}</button></th>`;
    $('chead').innerHTML = `${th('name', 'Company', 'f-who')}${th('n', 'Leads, best grade', 'f-n')}<th scope="col" class="f-where">Places</th>${th('date', 'Latest record', 'f-date')}`;
    $('crows').innerHTML = rs.slice(0, C.limit).map((c) => {
      const open = C.open.has(c.key), more = c.places.length > 3, shown = more ? c.places.slice(0, 2) : c.places;
      return `<tr data-firm="${esc(c.key)}"${open ? ' class="open"' : ''}>
        <td class="f-who"><button type="button" aria-expanded="${open}">${icon(DOWN)}<span>${esc(c.name)}</span></button><p><span class="muted">${esc(c.roles[0])}${c.roles.slice(1).map((x) => `, also ${esc(lc(x))}`).join('')}${c.cut ? ', name cut short on the record' : ''}</span>${c.phones.map((p) => ` ${tel(p)}`).join('')}${c.emails.map((m) => ` <a class="eml" href="mailto:${esc(m)}">${esc(m)}</a>`).join('')}</p></td>
        <td class="f-n"><b>${n0(c.n)}</b><span class="f-word"> ${c.n === 1 ? 'lead' : 'leads, best'}</span> <span class="chip g-${c.best}"><span class="sr">${c.n === 1 ? ', grade ' : 'grade '}</span>${c.best}</span></td>
        <td class="f-where">${shown.map(([p, n]) => `<span>${esc(p)}${c.places.length > 1 ? ` (${n0(n)})` : ''}</span>`).join(', ')}${more ? ` and ${many(c.places.length - 2, 'other place')}` : ''}</td>
        <td class="f-date">${short(c.date)}<span class="muted">${cfg.ago(c.age)}</span></td></tr>${open ? `<tr class="opened" data-of="${esc(c.key)}"><td colspan="4"><ol>${c.on.map((x) => firmLead(x, c)).join('')}</ol></td></tr>` : ''}`;
    }).join('') || '<tr class="nofirm"><td colspan="4">No companies match. <button type="button" class="link" data-creset>Reset search and filters</button></td></tr>';
    $('cmore').innerHTML = rs.length > C.limit ? `The first ${n0(C.limit)} are shown. <button type="button" class="link" id="callfirms">Show all ${n0(rs.length)}</button>` : '';
    $('ccount').innerHTML = `<b>${n0(rs.length)}</b> of ${many(firms.length, 'company', 'companies')}`; $('ccsv').disabled = !rs.length;
    const opts = (key, all, vals, text, on) => { const left = firms.filter((c) => firmPass(c, key)); return `<option value="">${all} (${n0(left.length)})</option>${vals.map((v) => `<option value="${v}"${C[key] === v ? ' selected' : ''}>${esc(text[v])} (${n0(left.filter((c) => on(c).includes(v)).length)})</option>`).join('')}`; };
    $('cpart').innerHTML = opts('part', 'Any role', Object.keys(cfg.PARTS).filter((k) => firms.some((c) => c.parts.includes(k))), cfg.PARTS, (c) => c.parts);
    $('cstate').innerHTML = opts('state', 'Any state', Object.keys(cfg.STATE).filter((k) => firms.some((c) => c.states.includes(k))), cfg.STATE, (c) => c.states);
  }
  // core.js exports leads and letters only, so this tab writes its own file, in the same form.
  function saveCsv(name, lines) {
    const csv = lines.map((r) => r.map((v) => { const t = v == null ? '' : String(v); return /[",\n\r]/.test(t) ? '"' + t.replace(/"/g, '""') + '"' : t; }).join(',')).join('\r\n'), a = document.createElement('a');
    a.href = URL.createObjectURL(new Blob(['\ufeff' + csv], { type: 'text/csv;charset=utf-8' })); a.download = `${(M.name || 'leads').toLowerCase().replace(/[^a-z0-9]+/g, '-')}-${name}-${fmt.today()}.csv`;
    document.body.appendChild(a); a.click(); a.remove(); setTimeout(() => URL.revokeObjectURL(a.href), 2000);
  }

  // ------------------------------------------------------------ tabs and events
  // #leads/<id> opens one lead; the Companies tab links that way.
  const TABS = ['leads', 'companies', 'sources', 'scoring', 'services'];
  let backTo = null;
  function openLinked() {
    const id = decodeURIComponent((location.hash.split('/')[1] || '')); if (!id || !core.byId(id)) return false;
    const i = rows.findIndex((l) => l.id === id); if (i >= limit) { limit = i + PAGE; renderRows(); }
    select(id, { open: true, linked: true }); const tr = trOf(id);
    if (tr && !narrow.matches) { tr.scrollIntoView({ block: 'center' }); tr.focus({ preventScroll: true }); } else if (!narrow.matches) $('record').querySelector('h2').focus();
    return true;
  }
  function showTab() {
    const t = (location.hash || '#leads').slice(1).split('/')[0], tab = TABS.includes(t) ? t : 'leads';
    TABS.forEach((k) => { $('view-' + k).hidden = k !== tab; });
    document.body.dataset.tab = tab;
    document.querySelectorAll('#tabs a').forEach((x) => { if (x.dataset.tab === tab) x.setAttribute('aria-current', 'page'); else x.removeAttribute('aria-current'); });
    $('tip').hidden = true; if (tab !== 'leads') { closeRecord(true); viaCompany = false; window.scrollTo(0, 0); }
    if (tab === 'companies') {
      renderCompanies();
      if (backTo) { window.scrollTo(0, backTo.y); const a = document.querySelector(`#crows a[data-lead="${CSS.escape(backTo.lead)}"]`); if (a) a.focus({ preventScroll: true }); backTo = null; }
    }
  }
  window.addEventListener('hashchange', () => { showTab(); if (document.body.dataset.tab === 'leads') openLinked(); });
  // Choosing a tab starts it at the top; only Back and Close return to the open company.
  $('tabs').addEventListener('click', () => { backTo = null; viaCompany = false; });
  function doReset() { $('q').value = ''; refined(() => core.reset()); }
  const closeMenus = (but) => document.querySelectorAll('.menu[open]').forEach((m) => { if (m !== but) m.open = false; });
  $('filters').addEventListener('change', (e) => {
    const t = e.target;
    if (t.dataset.g) refined(() => core.toggle(t.dataset.g, t.value, t.checked));
    else if (t.id === 'dfrom' || t.id === 'dto') refined(() => core.setDates($('dfrom').value, $('dto').value));
  });
  $('filters').addEventListener('click', (e) => {
    const b = e.target.closest('button'); if (!b) return;
    if (b.dataset.grade) { // from "all shown", the first press means "only this grade"
      const s = core.F.sets.grade, k = b.dataset.grade;
      refined(() => { if (s.size === G.grade.order.length) core.only('grade', k); else if (s.has(k) && s.size === 1) clearGroup('grade'); else core.toggle('grade', k, !s.has(k)); });
    } else if (b.dataset.only) refined(() => core.only(b.dataset.only, b.dataset.v));
    else if (b.dataset.all) refined(() => setGroup(b.dataset.all, G[b.dataset.all].order));
    else if ('days' in b.dataset) refined(() => core.setDates(b.dataset.days, ''));
    else if (b.id === 'openfilters') { const on = $('menus').classList.toggle('open'); b.setAttribute('aria-expanded', on); }
  });
  $('menus').addEventListener('toggle', (e) => {
    const m = e.target; if (!m.open) return; closeMenus(m);
    const p = m.querySelector('.pop'); p.classList.remove('flip'); if (!narrow.matches && p.getBoundingClientRect().right > innerWidth - 8) p.classList.add('flip');
  }, true);
  document.addEventListener('click', (e) => { if (!e.target.closest('.menu')) closeMenus(); if (e.target.closest('[data-reset]') && !e.target.closest('#record')) doReset(); });
  let qt;
  $('q').addEventListener('input', (e) => { clearTimeout(qt); qt = setTimeout(() => refined(() => core.setQuery(e.target.value)), 120); });
  $('active').onclick = (e) => { const b = e.target.closest('[data-clear]'); if (!b) return; const k = b.dataset.clear; refined(() => { if (k === 'q') { $('q').value = ''; core.setQuery(''); } else if (k === 'dates') core.setDates('', ''); else clearGroup(k); }); };
  $('head').onclick = (e) => { const b = e.target.closest('[data-k]'); if (b) { const k = b.dataset.k; core.setSort(k); $('head').querySelector(`[data-k="${k}"]`).focus(); } };
  $('rows').onclick = (e) => { const tr = e.target.closest('tr[data-id]'); if (tr) { select(tr.dataset.id, { open: true }); if (!narrow.matches) tr.focus({ preventScroll: true }); } };
  $('listmore').onclick = (e) => { if (e.target.id === 'showall') { limit = 1e6; renderRows(); } };
  $('csv').onclick = () => core.exportLeads(rows);
  $('mail').onclick = () => core.exportMail(rows);
  document.addEventListener('keydown', (e) => {
    if (e.key === 'Escape') { const m = document.querySelector('.menu[open]'); if (m) { m.open = false; m.querySelector('summary').focus(); } else closeRecord(); return; }
    if (e.ctrlKey || e.metaKey || e.altKey || document.body.dataset.tab !== 'leads' || e.target.closest('input, textarea, select, .menu')) return;
    const inRows = $('rows').contains(e.target);
    if (e.key === 'j' || (e.key === 'ArrowDown' && inRows)) { e.preventDefault(); step(1); }
    else if (e.key === 'k' || (e.key === 'ArrowUp' && inRows)) { e.preventDefault(); step(-1); }
    else if (e.key === 'Enter' && inRows) { const tr = e.target.closest('tr[data-id]'); if (tr) select(tr.dataset.id, { open: true }); }
  });

  renderMeta(); buildFilters(); renderSources(); renderScoring(); renderServices(); buildCompanies(); showTab(); render();
  if (document.body.dataset.tab === 'leads' && openLinked()) { /* the link named a lead */ } else if (!narrow.matches && rows[0]) select(rows[0].id); else if (!rows[0]) emptyRecord();
})();
