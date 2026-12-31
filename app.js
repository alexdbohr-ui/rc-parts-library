'use strict';
/* RC parts library. The catalog is a static file (catalog.json) so browsing works with no backend.
   Accounts, garages, submissions and print requests live in Supabase. */
const CFG = window.RCPL || {};   // set in config.js: {url, key} on the live site, {preview: true} in the Claude preview
const OFF = 'Accounts are switched off in this preview. They work on the live site.';

const $ = id => document.getElementById(id);
const esc = s => String(s ?? '').replace(/[&<>"']/g, c => ({'&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;'}[c]));
const safeUrl = u => /^https?:\/\//i.test(u || '') ? u : '';
const mm = n => (Math.round(n * 10) / 10).toString();
const day = d => new Date(d).toLocaleDateString(undefined, {month: 'short', day: 'numeric'});
const val = (d, k) => (String(d.get(k) || '').trim() || null);
const LABEL = {fit: 'Fits', adj: 'Needs adjusting', no: "Won't fit"};
const ORDER = {fit: 0, adj: 1, no: 2};
const HARD = ['Suspension', 'Drivetrain', 'Chassis', 'Electronics'];
const EXT = ['stl', '3mf', 'step', 'stp', 'obj', 'zip'];
const QUICK = ['Black', 'White', 'Gray', 'Red', 'Orange', 'Yellow', 'Green', 'Blue', "Printer's choice"];
const MEAS = [['wheelbase', 'Wheelbase'], ['width', 'Width over the tires'], ['tire', 'Tire diameter'], ['hex', 'Wheel hex'],
  ['post_front', 'Front body posts, center to center'], ['post_rear', 'Rear body posts, center to center'], ['body_len', 'Body length'], ['body_w', 'Body width']];
const MEAS2 = [['bumper_post', 'Bumper post spacing, center to center'], ['bumper_post_d', 'Bumper post diameter'], ['post_dia', 'Body post diameter'],
  ['roof_l', 'Roof flat area, length'], ['roof_w', 'Roof flat area, width'], ['bed_l', 'Bed inside length'], ['bed_w', 'Bed inside width'],
  ['rollbar_w', 'Roll bar width'], ['rollbar_tube', 'Roll bar tube diameter'], ['grille_w', 'Grille opening width'], ['grille_h', 'Grille opening height'],
  ['battery_l', 'Battery bay length'], ['battery_w', 'Battery bay width']];
const VIEWS = [['side', 'Side'], ['front', 'Front'], ['rear', 'Rear'], ['top', 'Top'], ['chassis', 'Chassis, body off'], ['underside', 'Underside'], ['detail', 'Close-up'], ['other', 'Other']];
const ST = {
  pending: ['Waiting for approval', 'wait'], approved: ['Approved', 'good'], declined: ['Not approved', 'bad'],
  new: ['New', 'wait'], reviewed: ['Reviewed', ''], added: ['Added to the library', 'good'],
  requested: ['Requested', 'wait'], accepted: ['Accepted', 'good'], printing: ['Printing', 'good'], done: ['Done', 'good'],
  submitted: ['Profile: submitted', 'wait'], in_review: ['Profile: in review', 'wait'], profiled: ['Profile built', 'good']
};
const ICONS = {
  'Rack': '<rect x="3" y="7" width="18" height="10" rx="1.5"/><path d="M8 7v10M12 7v10M16 7v10M3 12h18"/>',
  'Bumper': '<path d="M3 10h18v5H3z"/><path d="M6 15v3M18 15v3M8 10V7h8v3"/>',
  'Chassis': '<path d="M4 7h16M4 17h16M7 7v10M12 7v10M17 7v10"/>',
  'Body': '<path d="M2 16h20v-4l-3-1-2-4H9l-2 4-5 1z"/><circle cx="7" cy="17" r="2"/><circle cx="17" cy="17" r="2"/>',
  'Suspension': '<circle cx="5" cy="18" r="2.2"/><circle cx="19" cy="6" r="2.2"/><path d="M6.6 16.4 17.4 7.6"/>',
  'Drivetrain': '<circle cx="12" cy="12" r="3.5"/><path d="M2 12h6.5M15.5 12H22M12 5v3.5M12 15.5V19"/>',
  'Trailer': '<path d="M2 8h15v7H2zM17 13h5"/><circle cx="7" cy="17" r="2"/><circle cx="12" cy="17" r="2"/>',
  'Scale accessory': '<path d="M4 8l8-4 8 4v8l-8 4-8-4z"/><path d="M4 8l8 4 8-4M12 12v8"/>',
  'Wheelie bar': '<circle cx="18" cy="17" r="2.5"/><path d="M3 8h8l5.5 7.5"/>',
  'Wheels': '<circle cx="12" cy="12" r="8"/><circle cx="12" cy="12" r="3"/>',
  'Stand': '<path d="M4 18h16M7 18l2-9h6l2 9M8 9h8"/>',
  'Electronics': '<rect x="3" y="8" width="16" height="9" rx="1.5"/><path d="M19 11h2v3h-2M7 8V6M11 8V6"/>',
  'Protection': '<path d="M12 3l7 3v5c0 5-3.5 8-7 10-3.5-2-7-5-7-10V6z"/>',
  'Lights': '<circle cx="12" cy="12" r="4"/><path d="M12 3v3M12 18v3M3 12h3M18 12h3M5.6 5.6l2.1 2.1M16.3 16.3l2.1 2.1M5.6 18.4l2.1-2.1M16.3 7.7l2.1-2.1"/>'
};

let sb = null, STATIC = {models: {}, parts: [], ideas: []}, DBITEMS = [];
let TRUCKS = {}, PARTS = [], IDEAS = [], THUMBS = {}, SUGGEST = [];   // SUGGEST: parts found by the weekly search, waiting for the owner
const SIGNED = {};
let PICS = {};
let FITS = {};   // print reports from members, by part id: [{model_slug, result, scale_pct}]
function fitNote(p, t) {   // what members who printed this part found
  const all = FITS[p.id] || [], M = TRUCKS[t] || {}, slug = M.base || t, same = all.filter(r => r.model_slug && r.model_slug === slug);
  const c = k => same.filter(r => r.result === k).length;
  return {n: all.length, sameN: same.length, fit: c('fit'), adj: c('adj'), no: c('no')};
}   // pictures the owner set by hand, by part id
const me = {session: null, profile: null, trucks: [], photos: [], filaments: [], subs: [], reqs: [], inbox: null, loaded: false};
let state = {truck: '24', fit: 'all', cat: 'all', q: '', tab: 'library', time: 'all', sort: 'fit', one: false, saved: false};
/* print time as listed, in minutes; null when the listing gave none */
const mins = p => { const m = /^([\d.]+)\s*(h|min)/.exec(p.time || ''); return m ? (m[2] === 'h' ? Math.round(m[1] * 60) : +m[1]) : null; };
const TIMES = [['all', 'Any print time'], ['u1', 'Under 1 hour', 0, 60], ['1-4', '1 to 4 hours', 60, 240], ['4-12', '4 to 12 hours', 240, 720], ['o12', 'Over 12 hours', 720, 1e9], ['none', 'No time listed']];
const inTime = (p, k) => { if (k === 'all') return true; const m = mins(p); if (k === 'none') return m == null; const t = TIMES.find(x => x[0] === k); return !!t && m != null && m >= t[2] && m < t[3]; };
const hrs = m => m < 60 ? m + ' min' : (m < 600 ? (Math.round(m / 6) / 10) + ' h' : Math.round(m / 60) + ' h');
/* parts saved for later: kept on this device only */
let SAVED = new Set(); try { SAVED = new Set(JSON.parse(localStorage.getItem('rcpl-saved') || '[]')); } catch (e) {}
function toggleSaved(id) { if (SAVED.has(id)) SAVED.delete(id); else SAVED.add(id); try { localStorage.setItem('rcpl-saved', JSON.stringify([...SAVED])); } catch (e) {} return SAVED.has(id); }
let fid = 0;

const uid = () => me.session && me.session.user.id;
const approved = () => !!(me.profile && me.profile.status === 'approved');
const isOwner = () => approved() && me.profile.is_owner;
const modelKey = () => (TRUCKS[state.truck] || {}).base || state.truck;
const modelName = t => (t.model_slug && TRUCKS[t.model_slug]) ? TRUCKS[t.model_slug].name : ([t.custom_brand, t.custom_model].filter(Boolean).join(' ') || 'Custom truck');
const truckLabel = t => t.nickname === modelName(t) ? t.nickname : t.nickname + ' (' + modelName(t) + ')';
const pill = s => { const x = ST[s] || [s, '']; return '<span class="st ' + x[1] + '">' + esc(x[0]) + '</span>'; };
function field(label, ctl, hint) {
  const id = 'f' + (++fid);
  return '<div class="field"><label for="' + id + '">' + label + '</label>' + ctl.replace(/^<(\w+)/, '<$1 id="' + id + '"') + (hint ? '<span class="hint">' + hint + '</span>' : '') + '</div>';
}
let toastT = 0;
function toast(msg, bad) {
  const t = $('toast'); t.textContent = msg; t.className = 'on' + (bad ? ' bad' : '');
  clearTimeout(toastT); toastT = setTimeout(() => { t.className = ''; }, bad ? 6000 : 3500);
}
async function q(p) { const {data, error} = await p; if (error) throw new Error(error.message); return data; }
async function fn(name, body) {
  const r = await fetch(CFG.url + '/functions/v1/' + name, {method: 'POST',
    headers: {'Content-Type': 'application/json', apikey: CFG.key, Authorization: 'Bearer ' + ((me.session && me.session.access_token) || CFG.key)},
    body: JSON.stringify(body)});
  const j = await r.json().catch(() => ({}));
  if (!r.ok) throw new Error(j.error || 'That did not go through. Try again in a minute.');
  return j;
}
function need() {
  if (!sb) { toast(CFG.preview ? OFF : 'Accounts are not reachable right now.', true); return false; }
  if (!me.session) { openAuth('signin'); return false; }
  if (!approved()) { toast('Your account is waiting for approval.'); return false; }
  return true;
}

/* ---------- catalog and fit ---------- */
function rebuild() {
  TRUCKS = JSON.parse(JSON.stringify(STATIC.models));
  PARTS = STATIC.parts.slice(); IDEAS = STATIC.ideas.slice(); SUGGEST = [];
  for (const it of DBITEMS) {
    const d = Object.assign({}, it.data, {id: it.id});
    if (it.kind === 'model') TRUCKS[it.id] = Object.assign({common: true}, it.data);
    else if (it.kind === 'part' && d.title && d.cls && Array.isArray(d.same)) (d.pending ? SUGGEST : PARTS).push(d);
    else if (it.kind === 'idea' && d.title) IDEAS.push(d);
  }
  for (const t of me.trucks) {
    const base = t.model_slug && TRUCKS[t.model_slug] ? t.model_slug : null, B = base ? TRUCKS[base] : null, ms = t.measurements || {};
    TRUCKS['u:' + t.id] = Object.assign({}, B || {group: 'crawler', scale: t.scale}, {
      name: t.nickname, base, mine: t, common: false, profiled: false, generic: false,
      wheelbase: +ms.wheelbase || (B && B.wheelbase) || 0, tire: +ms.tire || (B && B.tire) || 0});
  }
  if (!TRUCKS[state.truck]) { state.lost = state.lost || state.truck; state.truck = '24'; }
  else if (state.lost && TRUCKS[state.lost]) { state.truck = state.lost; state.lost = null; }
}
function fitFor(p, t) {
  const M = TRUCKS[t] || {}, self = M.base || t, B = TRUCKS[self] || M, cls = B.fitClass || self;
  if (p.full && p.wb && typeof shapeOf === 'function') {   // a full body: match it to this truck by wheelbase
    const o = shapeOf(M), W = o.wheelbase, k = W / p.wb, pct = Math.round(k * 100), est = Math.round(p.wb * k * 1.5);
    if (k < 0.6 || k > 1.6) return {s: 'no', why: 'Its ' + p.wb + ' mm wheelbase is too far from this truck at ' + W + ' mm to scale sensibly.'};
    const home = (p.cls === self || p.cls === cls) && (!p.fam || !B.fam || p.fam === B.fam), near = Math.abs(k - 1) <= 0.02;
    return {s: 'adj', wbMatch: near, why: (near ? 'Its ' + p.wb + ' mm wheelbase matches this truck at ' + W + ' mm, so print it at 100%.' : 'Scale it to ' + pct + '% so its ' + p.wb + ' mm wheelbase matches this truck at ' + W + ' mm.') +
      (home ? ' It was made for this kind of truck, so the mounts should be close.' : ' The body mounts will need new holes or an adapter plate.') +
      (p.wbEst ? ' The body\'s wheelbase is assumed from the truck it was made for, so check the listing.' : '') +
      (o.typical ? ' This truck\'s wheelbase is a typical figure, not its own, so measure it first.' : '') +
      (est > 256 ? ' At that size it is roughly ' + est + ' mm long, longer than the 256 mm plate, so it prints in sections.' : '')};
  }
  if (p.fitOn && p.fitOn[self]) return {s: p.fitOn[self][0], why: p.fitOn[self][1]};
  if (p.cls === self || p.cls === cls) {
    if (p.kind === 'accessory' || p.cls === self || !p.fam || !B.fam || p.fam === B.fam) return {s: p.same[0], why: p.same[1]};
    return HARD.includes(p.cat)
      ? {s: 'no', why: 'Made for ' + p.madeFor + '. The ' + B.name + ' is the same size class but a different chassis, so this will not bolt on.'}
      : {s: 'adj', why: 'Made for ' + p.madeFor + '. The ' + B.name + ' is the same size class but a different truck, so expect to re-drill or make an adapter. It may not go on at all.'};
  }
  if (p.kind === 'accessory') {
    const from = (TRUCKS[p.cls] || {}).scale, to = B.scale;
    if (from && to) {
      const ratio = from / to;
      if (ratio === 1) return {s: p.same[0], why: p.same[1]};
      let why = 'Made at 1/' + from + ' scale. Scale it to ' + Math.round(ratio * 100) + '% in Bambu Studio.';
      if (p.dims) why += ' That makes it about ' + p.dims.map(d => mm(d * ratio)).join(' × ') + ' mm.';
      return {s: 'adj', why};
    }
  }
  return {s: 'no', why: 'Made for ' + p.madeFor + '. The mounts will not line up on ' + (B.generic ? 'a ' : 'the ') + (B.name || 'this truck') + '.'};
}

/* ---------- library view ---------- */
function pickerHtml() {
  const chip = (k, label) => '<button type="button" class="chip" role="radio" aria-checked="' + (k === state.truck) + '" data-truck="' + esc(k) + '">' + esc(label) + '</button>';
  const grp = (l, inner) => '<div class="grp"><span class="grp-l">' + l + '</span><div class="chips">' + inner + '</div></div>';
  const keys = Object.keys(TRUCKS);
  return '<div class="picker" role="radiogroup" aria-label="Truck">' +
    (me.trucks.length ? grp('My trucks', me.trucks.map(t => chip('u:' + t.id, t.nickname)).join('')) : '') +
    grp('Measured trucks', keys.filter(k => TRUCKS[k].profiled).map(k => chip(k, TRUCKS[k].name)).join('')) +
    grp('Not sure of the model? Pick a size', keys.filter(k => TRUCKS[k].generic).map(k => chip(k, TRUCKS[k].name)).join('')) +
    '<div class="grp">' + field('Or find a model', '<input type="search" data-tq placeholder="TRX-4M, Slash, SCX24" autocomplete="off">') + '<div class="mlist" data-tlist></div></div></div>';
}
function fillTruckList(text) {
  const box = document.querySelector('[data-tlist]'); if (!box) return;
  const s = (text || '').trim().toLowerCase();
  const list = Object.keys(TRUCKS).filter(k => TRUCKS[k].common && (!s || TRUCKS[k].name.toLowerCase().includes(s))).sort((a, b) => TRUCKS[a].name.localeCompare(TRUCKS[b].name));
  box.innerHTML = list.length
    ? list.map(k => '<button type="button" data-truck="' + esc(k) + '" aria-selected="' + (k === state.truck) + '">' + esc(TRUCKS[k].name) + '<span>' + (TRUCKS[k].scale ? '1/' + TRUCKS[k].scale + ' ' : '') + esc(TRUCKS[k].group || '') + '</span></button>').join('')
    : '<p class="hint" style="padding:10px 12px">No match. Add it in the Garage tab under "My truck isn\'t listed".</p>';
}
function drawStrip() {
  const M = TRUCKS[state.truck], self = M.base || state.truck, B = TRUCKS[self] || M;
  const keys = Object.keys(TRUCKS).filter(k => B.group === 'basher' ? TRUCKS[k].profiled : TRUCKS[k].generic);
  const rows = keys.map(k => ({key: k, name: TRUCKS[k].name, wheelbase: TRUCKS[k].wheelbase, tire: TRUCKS[k].tire}));
  const on = keys.includes(self) ? self : null, known = M.wheelbase && M.tire;
  if (!on && known) rows.unshift({key: 'sel', name: M.name, wheelbase: M.wheelbase, tire: M.tire});
  const W = Math.max(470, ...rows.map(r => r.wheelbase + r.tire + 40));
  let y = 0, out = '';
  for (const r of rows) {
    const rad = r.tire / 2, x1 = 12 + rad, x2 = x1 + r.wheelbase, ground = y + 24 + r.tire, cy = ground - rad;
    out += '<g class="' + (r.key === 'sel' || r.key === on ? 'on' : '') + '">' +
      '<text x="12" y="' + (y + 15) + '">' + esc(r.name) + ': ' + r.wheelbase + ' mm wheelbase, ' + r.tire + ' mm tire</text>' +
      '<line class="ground" x1="4" x2="' + (W - 4) + '" y1="' + (ground + 3) + '" y2="' + (ground + 3) + '"/>' +
      '<line class="rail" x1="' + x1 + '" x2="' + x2 + '" y1="' + cy + '" y2="' + cy + '"/>' +
      '<circle class="tire" cx="' + x1 + '" cy="' + cy + '" r="' + (rad - 2.5) + '"/>' +
      '<circle class="tire" cx="' + x2 + '" cy="' + cy + '" r="' + (rad - 2.5) + '"/></g>';
    y = ground + 18;
  }
  $('sizeStrip').setAttribute('viewBox', '0 0 ' + W + ' ' + y);
  $('sizeStrip').innerHTML = out;
  $('stripCap').textContent = 'Wheels and wheelbase drawn to one scale.' + (!on && !known ? ' Not enough numbers on file to draw the ' + M.name + ' yet.' : '');
}
function drawProfile() {
  const M = TRUCKS[state.truck], B = TRUCKS[M.base] || M;
  let rows;
  if (B.specs) rows = B.specs.slice();
  else if (B.generic) rows = [['Based on', B.ref], ['Wheelbase', B.wheelbase + ' mm'], ['Track width', B.track + ' mm'], ['Tire', (B.tireEst ? 'about ' : '') + B.tire + ' mm'], ['Wheel', B.wheel], ['Wheel hex', B.hex + ' mm']];
  else {
    rows = [];
    if (B.brand) rows.push(['Brand', B.brand]);
    if (B.scale) rows.push(['Scale', '1/' + B.scale]);
    if (B.fitClass && TRUCKS[B.fitClass]) rows.push(['Size class', TRUCKS[B.fitClass].name]);
    if (B.wheelbase) rows.push(['Wheelbase', B.wheelbase + ' mm']);
    if (B.tire) rows.push(['Tire', B.tire + ' mm']);
    if (B.len) rows.push(['Length', B.len + ' mm']);
    if (B.track) rows.push(['Width over tires', B.track + ' mm']);
    if (B.height) rows.push(['Height', B.height + ' mm']);
    if (B.specSrc) rows.push(['Source', B.specSrc]);
  }
  if (M.mine) {
    const ms = M.mine.measurements || {};
    rows = [['Model', modelName(M.mine)]].concat(MEAS.concat(MEAS2).filter(m => ms[m[0]]).map(m => [m[1] + ' (yours)', ms[m[0]] + ' mm']), rows.filter(r => r[0] !== 'Brand'));
  }
  const measured = B.specs || B.generic;
  $('profName').textContent = M.name;
  $('profTag').textContent = M.mine ? 'Your truck' : (B.tag || (B.generic ? 'Class profile: published specs, not measured' : (B.wheelbase ? 'Published sizes, not measured' : 'No profile yet')));
  $('profSpecs').innerHTML = rows.map(r => '<dt>' + esc(r[0]) + '</dt><dd>' + esc(r[1]) + '</dd>').join('');
  $('profNote').textContent = B.note || (measured ? '' : 'Nobody has measured this one yet. Add it to your garage with photos and a few measurements, and it becomes the first profile. Until then, fit is judged by size class.');
  const sn = typeof shapeNote === 'function' ? shapeNote(M) : '';
  if (sn) $('profNote').textContent = ($('profNote').textContent + ' ' + sn).trim();
}
const art = p => { const img = p.shot || PICS[p.id] || (p.url && THUMBS[p.url]) || p.img || '';
  return '<svg viewBox="0 0 24 24" aria-hidden="true">' + (ICONS[p.cat] || ICONS['Scale accessory']) + '</svg>' + (img ? '<img src="' + esc(img) + '" alt="" loading="lazy" referrerpolicy="no-referrer" onerror="this.remove()">' : ''); };
function tile(p, f) {
  const fn = fitNote(p, state.truck);
  const sub = [fn.fit ? 'Confirmed on this model' : (fn.n ? 'Printed by ' + fn.n : ''), p.full ? (f.why && /Scale it to (\d+)%/.test(f.why) ? 'Full body, print at ' + RegExp.$1 + '%' : (f.wbMatch ? 'Full body, wheelbase matches' : 'Full body')) : '', p.src, p.grams ? p.grams + ' g' : '', p.plates > 1 ? p.plates + ' plates' : ''].filter(Boolean).join(', ');
  return '<button type="button" class="tile ' + f.s + '" data-act="part-open" data-id="' + esc(p.id) + '"><span class="tile-top">' + art(p) + '<span class="pill ' + f.s + '">' + LABEL[f.s] + '</span>' +
    (SAVED.has(p.id) ? '<span class="tsaved" title="Saved">Saved</span>' : '') + (p.time ? '<span class="tbadge">' + esc(p.time) + '</span>' : '') + '</span>' +
    '<span class="tile-t">' + esc(p.title) + '</span><span class="tile-s">' + esc(sub) + '</span></button>';
}
function openPart(p) {
  const f = fitFor(p, state.truck), meta = [], url = safeUrl(p.url), sc = (/Scale it to (\d+)%/.exec(f.why) || [])[1] || '';
  if (p.time) meta.push('Print time ' + p.time + ', as listed');
  if (p.grams) meta.push('About ' + p.grams + ' g of filament');
  if (p.plates) meta.push(p.plates + (p.plates === 1 ? ' plate' : ' plates'));
  if (p.dims && !sc) meta.push(p.dims.join(' × ') + ' mm');
  if (p.hw) meta.push(p.hw);
  const warn = (p.warn || []).slice();
  if (p.full) warn.push('A full body. Expect several plates on a 256 mm bed, so check the plate list before you start.');
  if (p.ams) warn.push('The listed print profile uses more than one color.');
  if (p.plates > 1) warn.push(p.plates + ' plates. Print from Bambu Studio, since Handy may only print the first plate on a P1S.');
  if (p.priceUnknown) warn.push('Price not checked. Cults lists both free and paid files.');
  openDlg('<div class="sheet-top">' + art(p) + '</div><h3 id="dlgTitle">' + esc(p.title) + '</h3>' +
    '<p class="by">' + esc([p.by, p.src, 'made for ' + p.madeFor].filter(Boolean).join(', ')) + '</p>' +
    '<p class="fitline"><span class="pill ' + f.s + '">' + LABEL[f.s] + '</span>on the ' + esc(TRUCKS[state.truck].name) + '</p><p class="why">' + esc(f.why) + '</p>' +
    (() => { const n = fitNote(p, state.truck); if (!n.n) return ''; const bits = []; if (n.fit) bits.push(n.fit + ' said it fit'); if (n.adj) bits.push(n.adj + ' needed changes'); if (n.no) bits.push(n.no + ' said it did not fit');
      return '<p class="printed' + (n.fit ? ' ok' : '') + '">' + (n.sameN ? 'Printed for this model by ' + n.sameN + (n.sameN > 1 ? ' members: ' : ' member: ') + bits.join(', ') + '.' : 'Printed by ' + n.n + (n.n > 1 ? ' members' : ' member') + ' for other trucks. Nobody has reported on this model yet.') + '</p>'; })() +
    (f.s !== 'no' && meta.length ? '<ul class="meta">' + meta.map(m => '<li>' + esc(m) + '</li>').join('') + '</ul>' : '') +
    (f.s !== 'no' && warn.length ? '<ul class="warn">' + warn.map(w => '<li>' + esc(w) + '</li>').join('') + '</ul>' : '') +
    '<p class="lic"><b>License</b> ' + (p.lic ? esc(p.lic) : (p.own ? 'unknown. Ask where the file came from before sharing it.' : 'not shown, check the page')) + '</p>' +
    '<p class="src' + (p.checked ? ' ok' : '') + '">' + (p.own ? 'Size measured from the file' : (p.checked ? 'Details read on the source page' : 'From a search listing. Open the page to confirm.')) + '</p>' +
    '<div class="actions">' + (url ? '<a class="btn primary" href="' + esc(url) + '" target="_blank" rel="noopener noreferrer">Open on ' + esc(p.src) + '</a>' : '<p class="have">File on hand, no public page</p>') +
    (f.s !== 'no' ? '<button type="button" class="btn" data-act="request" data-id="' + esc(p.id) + '">Request a print</button>' : '') +
    '<button type="button" class="btn" data-act="save-part" data-id="' + esc(p.id) + '" aria-pressed="' + SAVED.has(p.id) + '">' + (SAVED.has(p.id) ? 'Saved. Remove' : 'Save for later') + '</button>' +
    (approved() ? '<button type="button" class="btn" data-act="printed" data-id="' + esc(p.id) + '">I printed this</button>' : '') +
    (p.full && f.s !== 'no' ? '<button type="button" class="btn" data-act="ws-adapter">Design a mount adapter</button>' : '') +
    (f.s === 'adj' ? '<button type="button" class="btn" data-act="fit-part" data-scale="' + sc + '">' + (sc ? 'Scale the file to ' + sc + '%' : 'Refit the file') + '</button>' : '') +
    '<button type="button" class="btn" data-act="close-dlg">Close</button></div>' +
    (isOwner() ? '<form data-form="set-pic" data-id="' + esc(p.id) + '" class="setpic">' + field('Picture link (owner only)', '<input name="img" type="url" inputmode="url" placeholder="https://" value="' + esc(PICS[p.id] || '') + '">', 'On the listing, press and hold the main photo, copy the image address, and paste it here. Leave it empty to clear.') + '<button class="btn small">Save picture</button></form>' : ''));
}
function drawParts() {
  const qs = state.q.trim().toLowerCase();
  const every = PARTS.map(p => ({p, f: fitFor(p, state.truck)}));
  const base = every.filter(x => state.cat === 'all' || x.p.cat === state.cat)
    .filter(x => !qs || (x.p.title + ' ' + x.p.by + ' ' + x.p.src + ' ' + x.p.cat + ' ' + x.p.madeFor).toLowerCase().includes(qs))
    .filter(x => !state.one || !x.p.ams).filter(x => !state.saved || SAVED.has(x.p.id));
  const all = base.filter(x => inTime(x.p, state.time));
  const n = {all: all.length, fit: 0, adj: 0, no: 0};
  all.forEach(x => n[x.f.s]++);
  for (const k in n) $('n-' + k).textContent = n[k];
  const byFit = (a, b) => ORDER[a.f.s] - ORDER[b.f.s] || Number(!!b.p.checked) - Number(!!a.p.checked);
  const dead = x => x.f.s === 'no' ? 1 : 0, last = v => v == null ? 1e9 : v;   // parts that will not fit, and parts with no figure, go to the end
  const SORTS = {fit: byFit,
    quick: (a, b) => dead(a) - dead(b) || last(mins(a.p)) - last(mins(b.p)) || byFit(a, b),
    light: (a, b) => dead(a) - dead(b) || last(a.p.grams || null) - last(b.p.grams || null) || byFit(a, b),
    new: (a, b) => dead(a) - dead(b) || String(b.p.added || '').localeCompare(String(a.p.added || '')) || byFit(a, b)};
  const shown = all.filter(x => state.fit === 'all' || x.f.s === state.fit).sort(SORTS[state.sort] || byFit);
  $('grid').innerHTML = shown.length ? shown.map(x => tile(x.p, x.f)).join('')
    : '<p class="empty">' + (state.saved && !SAVED.size ? 'Nothing saved yet. Open a part and choose Save for later.' : 'No parts match. Clear the search or pick another filter.') + '</p>';
  const ts = $('timeSel');
  if (ts) {
    ts.innerHTML = TIMES.map(t => '<option value="' + t[0] + '">' + t[1] + (t[0] === 'all' ? '' : ' (' + base.filter(x => inTime(x.p, t[0])).length + ')') + '</option>').join('');
    ts.value = state.time; ts.classList.toggle('on', state.time !== 'all');
    $('sortSel').value = state.sort; $('sortSel').classList.toggle('on', state.sort !== 'fit');
    $('oneColor').setAttribute('aria-pressed', String(state.one)); $('savedOnly').setAttribute('aria-pressed', String(state.saved));
    $('n-saved').textContent = PARTS.filter(p => SAVED.has(p.id)).length;
    $('clearF').hidden = !(state.cat !== 'all' || state.fit !== 'all' || qs || state.time !== 'all' || state.one || state.saved || state.sort !== 'fit');
    const sum = $('listSum'), narrowed = state.saved || state.time !== 'all';
    sum.hidden = !(narrowed && shown.length);
    if (!sum.hidden) {
      const tm = shown.map(x => mins(x.p)), have = tm.filter(m => m != null), g = shown.reduce((a, x) => a + (x.p.grams || 0), 0), noG = shown.filter(x => !x.p.grams).length;
      sum.textContent = shown.length + (state.saved ? ' saved' : '') + (shown.length === 1 ? ' part' : ' parts') +
        (have.length ? ': about ' + hrs(have.reduce((a, m) => a + m, 0)) + ' of printing' + (g ? ' and ' + (g >= 1000 ? (Math.round(g / 10) / 100) + ' kg' : g + ' g') + ' of filament' : '') + ' in total, as listed.' : '.') +
        (have.length && have.length < shown.length ? ' ' + (shown.length - have.length) + ' with no time listed.' : '') + (g && noG ? ' ' + noG + ' with no filament weight listed.' : '');
    }
  }
  document.querySelectorAll('#fitFilter button').forEach(b => b.setAttribute('aria-checked', String(b.dataset.fit === state.fit)));
  // What's possible for this truck, ignoring the filters: a count, and one chip per part type.
  const M = TRUCKS[state.truck], self = M.base || state.truck, B = TRUCKS[self] || M;
  const good = every.filter(x => x.f.s !== 'no'), cats = {};
  good.forEach(x => { cats[x.p.cat] = (cats[x.p.cat] || 0) + 1; });
  const ideas = IDEAS.filter(i => i.for === 'any' || i.for === self || i.for === B.fitClass);
  $('possSum').textContent = good.length + ' of ' + every.length + ' parts fit or can be adjusted.' + (ideas.length ? ' ' + ideas.length + ' more can be designed.' : '');
  $('possCats').innerHTML = '<button type="button" data-act="poss-cat" data-cat="all" aria-pressed="' + (state.cat === 'all') + '">All types</button>' +
    Object.keys(cats).sort((a, b) => cats[b] - cats[a]).map(c => '<button type="button" data-act="poss-cat" data-cat="' + esc(c) + '" aria-pressed="' + (state.cat === c) + '">' + esc(c) + '<b>' + cats[c] + '</b></button>').join('');
  $('ideasWrap').hidden = !ideas.length;
  $('ideas').innerHTML = ideas.map(i => '<article class="card idea"><h3>' + esc(i.title) + '</h3><p class="why">' + esc(i.text || '') + '</p>' +
    (i.needs ? '<p class="needs"><b>Still needed:</b> ' + esc(i.needs) + '</p>' : '') +
    (i.gen && window.RCGEN && RCGEN.byId(i.gen) ? '<button type="button" class="btn primary" data-act="design-idea" data-id="' + esc(i.id) + '">Design it now</button>' : '') + '</article>').join('');
}
function draw() { drawProfile(); drawStrip(); drawParts(); if (typeof modelShow === 'function') modelShow(); }
function pickTruck(k) {
  if (!TRUCKS[k]) return;
  state.truck = k; state.lost = null; WS.params = {};
  try { localStorage.setItem('rcpl-truck', k); } catch (e) {}
  if (state.tab === 'workshop') drawWorkshop(); else draw();
}
function go(tab) { if (location.hash === '#' + tab) route(); else location.hash = '#' + tab; }

/* ---------- shell ---------- */
function drawShell() {
  const b = $('acctBtn');
  b.textContent = me.session ? ((me.profile && me.profile.display_name) || 'Account') : 'Sign in';
  $('tabInbox').hidden = !isOwner();
  let n = 0;
  if (me.inbox) n = me.inbox.people.filter(p => p.status === 'pending').length + me.inbox.subs.filter(s => s.status === 'new').length +
    me.inbox.reqs.filter(r => r.status === 'requested').length + me.inbox.trucks.filter(t => t.profile_status === 'submitted').length + SUGGEST.length;
  $('inboxN').textContent = n || '';
  const ban = $('banner'); let msg = CFG.preview ? 'Preview of the new library. Sign-in, garages, file submissions and print requests switch on when the site goes live.' : '';
  if (me.session && me.profile) {
    if (me.profile.status === 'pending') msg = 'Your account is waiting for approval. You can look around now. Adding trucks, files and print requests opens up once you are approved.';
    else if (me.profile.status === 'declined') msg = 'This account was not approved.';
    else if (!me.trucks.length && state.tab === 'library') msg = 'Add your truck in the Garage tab and every part gets checked against it.';
  }
  ban.hidden = !msg; ban.textContent = msg;
}
function route() {
  let tab = (location.hash || '#library').slice(1);
  if (!['library', 'workshop', 'garage', 'submit', 'requests', 'inbox'].includes(tab) || (tab === 'inbox' && !isOwner())) tab = 'library';
  state.tab = tab;
  document.querySelectorAll('.view').forEach(v => { v.hidden = v.id !== 'view-' + tab; });
  document.querySelectorAll('#tabs a').forEach(a => { if (a.dataset.tab === tab) a.setAttribute('aria-current', 'page'); else a.removeAttribute('aria-current'); });
  drawShell();
  if (tab === 'library') draw();
  if (tab === 'workshop') drawWorkshop();
  if (tab === 'garage') drawGarage();
  if (tab === 'submit') drawSubmit();
  if (tab === 'requests') drawRequests();
  if (tab === 'inbox') drawInbox();
}
function refresh() { rebuild(); if (state.cat !== 'all' && !PARTS.some(p => p.cat === state.cat)) state.cat = 'all'; route(); }
function openDlg(html) { $('dlgBody').innerHTML = html; const d = $('dlg'); if (!d.open) d.showModal(); }
function closeDlg() { const d = $('dlg'); if (d.open) d.close(); $('dlgBody').innerHTML = ''; }
function gate(title, text) {
  const signed = !!me.session;
  return '<h2>' + title + '</h2><div class="panel"><p>' + text + '</p>' +
    (signed ? '<p class="hint">Your account is waiting for approval.</p>'
            : '<div class="actions"><button type="button" class="btn primary" data-act="auth" data-mode="signin">Sign in</button><button type="button" class="btn" data-act="auth" data-mode="access">Request access</button></div>') + '</div>';
}

/* ---------- accounts ---------- */
function openAuth(mode) {
  if (!sb) { toast(CFG.preview ? OFF : 'Accounts are not reachable right now.', true); return; }
  if (mode === 'access') {
    openDlg('<h3 id="dlgTitle">Request access</h3><p class="lead">The library is open to everyone. An account lets you keep a garage, send in files and ask for prints. Each account is approved by hand.</p>' +
      '<form data-form="access">' +
      field('Your name', '<input name="name" required maxlength="60" autocomplete="name">') +
      field('Email', '<input name="email" type="email" required maxlength="120" autocomplete="email">') +
      field('Password', '<input name="password" type="password" required minlength="8" maxlength="72" autocomplete="new-password">', 'At least 8 characters.') +
      field('Who invited you?', '<input name="note" maxlength="300" placeholder="Optional">') +
      '<div class="actions"><button class="btn primary">Request access</button><button type="button" class="btn" data-act="close-dlg">Cancel</button></div></form>' +
      '<button type="button" class="linkbtn" data-act="auth" data-mode="signin">Already have an account? Sign in</button>');
  } else {
    openDlg('<h3 id="dlgTitle">Sign in</h3><form data-form="signin">' +
      field('Email', '<input name="email" type="email" required autocomplete="email">') +
      field('Password', '<input name="password" type="password" required autocomplete="current-password">') +
      '<div class="actions"><button class="btn primary">Sign in</button><button type="button" class="btn" data-act="close-dlg">Cancel</button></div></form>' +
      '<button type="button" class="linkbtn" data-act="auth" data-mode="access">New here? Request access</button>');
  }
}
function openAccount() {
  if (!me.session) return openAuth('signin');
  const p = me.profile || {};
  openDlg('<h3 id="dlgTitle">' + esc(p.display_name || 'Account') + '</h3><p class="who">' + esc(p.email || me.session.user.email || '') + '</p>' + pill(p.status || 'pending') +
    (p.is_owner ? '<p class="hint">You run this library. New accounts, files and print requests land in the Inbox tab.</p>' : '') +
    '<div class="actions"><button type="button" class="btn" data-act="signout">Sign out</button><button type="button" class="btn" data-act="close-dlg">Close</button></div>');
}
async function onSession(session) {
  const was = uid(), now = session ? session.user.id : null;
  me.session = session;
  if (was === now && me.loaded) return;
  me.loaded = true;
  if (!now) { Object.assign(me, {profile: null, trucks: [], photos: [], filaments: [], subs: [], reqs: [], inbox: null}); await loadShared(); refresh(); return; }
  try { await loadMe(); } catch (e) { toast(e.message, true); }
}
async function loadMe() {
  me.profile = await q(sb.from('profiles').select('*').eq('id', uid()).maybeSingle());
  let code = null;
  try { code = sessionStorage.getItem('rcpl-claim'); } catch (e) {}
  if (code && me.profile && !me.profile.is_owner) {
    const ok = await q(sb.rpc('claim_owner', {code}));
    try { sessionStorage.removeItem('rcpl-claim'); } catch (e) {}
    if (ok) { me.profile = await q(sb.from('profiles').select('*').eq('id', uid()).maybeSingle()); toast('You are set up as the owner.'); }
    else toast('That setup link was already used.', true);
  }
  await Promise.all([loadMine(true), loadShared()]);
  let saved = null; try { saved = localStorage.getItem('rcpl-truck'); } catch (e) {}
  if (!saved && me.trucks.length && !String(state.truck).startsWith('u:')) state.truck = 'u:' + me.trucks[me.trucks.length - 1].id;   // first visit: your first truck
  refresh();
}
async function loadMine(quiet) {
  if (!uid()) return;
  const mine = (t, col) => sb.from(t).select('*').eq(col, uid()).order('created_at', {ascending: false});
  const [trucks, photos, subs, reqs, fils] = await Promise.all([
    q(mine('user_trucks', 'owner_id')), q(mine('truck_photos', 'owner_id')),
    q(mine('submissions', 'submitter_id')), q(mine('print_requests', 'requester_id')),
    approved() ? q(sb.from('filaments').select('*').order('name')) : []]);
  Object.assign(me, {trucks, photos, subs, reqs, filaments: fils});
  await sign('truck-photos', photos.map(p => p.path));
  if (isOwner()) await loadInbox();
  if (!quiet) refresh();
}
async function loadShared() {
  if (!sb) return;
  try {
    const [items, thumbs, fits] = await Promise.all([q(sb.from('catalog_items').select('id,kind,data')), q(sb.from('part_thumbs').select('url,image')),
      q(sb.from('fit_reports').select('part_ref,model_slug,result,scale_pct')).catch(() => [])]);
    FITS = {}; for (const r of fits || []) (FITS[r.part_ref] = FITS[r.part_ref] || []).push(r);
    const cfg = items.find(i => i.id === 'cfg-pictures'); PICS = (cfg && cfg.data && cfg.data.pics) || {};
    DBITEMS = items.filter(i => i.id !== 'cfg-pictures'); THUMBS = {};
    thumbs.forEach(t => { if (t.image) THUMBS[t.url] = t.image; });
  } catch (e) { /* the static catalog still works */ }
}
async function sign(bucket, paths) {
  const todo = paths.filter(p => !SIGNED[p]);
  if (!todo.length) return;
  const {data} = await sb.storage.from(bucket).createSignedUrls(todo, 3600);
  (data || []).forEach(d => { if (d.signedUrl) SIGNED[d.path] = d.signedUrl; });
}

/* ---------- garage ---------- */
function photoStrip(photos, canDelete) {
  if (!photos.length) return '';
  return '<div class="thumbs">' + photos.map(p => '<figure>' + (SIGNED[p.path] ? '<a href="' + esc(SIGNED[p.path]) + '" target="_blank" rel="noopener"><img src="' + esc(SIGNED[p.path]) + '" alt="' + esc(p.view) + ' view" loading="lazy"></a>' : '') +
    '<figcaption>' + esc((VIEWS.find(v => v[0] === p.view) || ['', p.view])[1]) + (canDelete ? ' · <button type="button" class="linkbtn" style="min-height:0;padding:0" data-act="del-photo" data-id="' + p.id + '">remove</button>' : '') + '</figcaption></figure>').join('') + '</div>';
}
function measList(ms) {
  const rows = MEAS.concat(MEAS2).filter(m => ms && ms[m[0]]);
  return rows.length ? '<dl class="specs">' + rows.map(m => '<dt>' + m[1] + '</dt><dd>' + esc(ms[m[0]]) + ' mm</dd>').join('') + '</dl>' : '';
}
const TRUCK_COLORS = [['#c0392b', 'Red'], ['#e67e22', 'Orange'], ['#f1c40f', 'Yellow'], ['#2e8b57', 'Green'], ['#1f8a8a', 'Teal'], ['#1f5fd0', 'Blue'], ['#1b2a4a', 'Navy'], ['#7d3c98', 'Purple'], ['#e84393', 'Pink'], ['#f2f2f2', 'White'], ['#9aa0a8', 'Silver'], ['#1d2025', 'Black']];
const BACKDROPS = [['shop', 'Workshop'], ['desert', 'Desert'], ['trail', 'Forest trail'], ['rocks', 'Rock garden'], ['track', 'Race track'], ['snow', 'Snow'], ['sunset', 'Sunset beach'], ['night', 'Night']];
function garageBg() { let b = ''; try { b = localStorage.getItem('rcpl-garage-bg') || ''; } catch (e) {} return BACKDROPS.some(x => x[0] === b) ? b : 'shop'; }
const KEY5 = [
  ['wheelbase', 'Wheelbase', 'Center of the front wheel to the center of the rear wheel.'],
  ['tire', 'Tire height', 'Across one tire, top to bottom.'],
  ['width', 'Width over the tires', 'Outside of the left tire to the outside of the right.'],
  ['post_front', 'Front body posts', 'Center of one front body post to the center of the other.'],
  ['bumper_post', 'Front bumper mounts', 'Center to center of the two posts or screws the bumper mounts on.']];
const SHOTS = [
  ['side', 'Side', 'Whole truck, camera level with the wheels.'],
  ['front', 'Front', 'Straight on, both front tires showing.'],
  ['top', 'Top', 'Straight down from above.'],
  ['chassis', 'Body off', 'Side view of the bare chassis.']];
const SV = b => '<svg viewBox="0 0 120 70" aria-hidden="true" class="diag">' + b + '</svg>';
const D_SIDE = '<path d="M14 40V28h30l4-12h26l8 11 24 2v11z" class="bd"/><circle cx="34" cy="46" r="10" class="wh"/><circle cx="88" cy="46" r="10" class="wh"/>';
const D_FRONT = '<rect x="36" y="14" width="48" height="26" rx="4" class="bd"/><rect x="20" y="34" width="12" height="24" rx="3" class="wh"/><rect x="88" y="34" width="12" height="24" rx="3" class="wh"/><path d="M32 46h56" class="ln"/>';
const D_TOP = '<rect x="14" y="12" width="92" height="46" rx="8" class="bd"/><path d="M78 14v42M44 14v42" class="ln"/>';
const D_RULE = '<rect x="14" y="61" width="92" height="6" class="rul"/><path d="M20 61v3M28 61v3M36 61v3M44 61v3M52 61v3M60 61v3M68 61v3M76 61v3M84 61v3M92 61v3M100 61v3" class="ln"/>';
const dim = (x1, y1, x2, y2) => '<path d="M' + x1 + ' ' + y1 + 'L' + x2 + ' ' + y2 + '" class="dm"/><circle cx="' + x1 + '" cy="' + y1 + '" r="2.2" class="dd"/><circle cx="' + x2 + '" cy="' + y2 + '" r="2.2" class="dd"/>';
const DIAG = {
  wheelbase: SV(D_SIDE + dim(34, 64, 88, 64) + '<path d="M34 46v18M88 46v18" class="ln"/>'),
  tire: SV(D_SIDE + dim(104, 36, 104, 56) + '<path d="M88 36h16M88 56h16" class="ln"/>'),
  width: SV(D_FRONT + dim(20, 66, 100, 66) + '<path d="M20 58v8M100 58v8" class="ln"/>'),
  post_front: SV(D_TOP + '<circle cx="88" cy="24" r="3" class="wh"/><circle cx="88" cy="46" r="3" class="wh"/>' + dim(98, 24, 98, 46)),
  bumper_post: SV('<rect x="98" y="12" width="8" height="46" rx="2" class="wh"/><path d="M70 25h28M70 45h28" class="pst"/><path d="M14 25h56M14 45h56" class="ln"/>' + dim(60, 25, 60, 45))};
const SHOTART = {
  side: SV(D_SIDE + D_RULE), front: SV(D_FRONT + D_RULE), top: SV(D_TOP + D_RULE),
  chassis: SV('<path d="M18 40h84" class="pst"/><path d="M34 40V30M88 40V30" class="ln"/><circle cx="34" cy="46" r="10" class="wh"/><circle cx="88" cy="46" r="10" class="wh"/><rect x="52" y="30" width="20" height="9" rx="2" class="bd"/>' + D_RULE)};
function mInput(k, ms) { return '<input name="m_' + k + '" type="number" inputmode="decimal" step="0.1" min="0" max="3000" placeholder="mm" value="' + esc(ms[k] ?? '') + '">'; }
function truckForm(t) {
  const ms = (t && t.measurements) || {}, v = k => esc((t && t[k]) || '');
  const pick = field('Find your model', '<input type="search" data-mq placeholder="TRX-4M, Slash, SCX24" autocomplete="off">') +
    '<div class="mlist" role="listbox" aria-label="Common models" data-mlist></div>' +
    '<input type="hidden" name="model_slug" value="' + v('model_slug') + '">' +
    '<p class="picked" data-picked>' + (t && t.model_slug && TRUCKS[t.model_slug] ? 'Picked: ' + esc(TRUCKS[t.model_slug].name) : '') + '</p>' +
    '<details' + (t && !t.model_slug ? ' open' : '') + '><summary>My truck isn\'t listed</summary><div class="row" style="margin-top:12px">' +
      field('Brand', '<input name="custom_brand" maxlength="60" value="' + v('custom_brand') + '">') +
      field('Model', '<input name="custom_model" maxlength="80" value="' + v('custom_model') + '">') +
      field('Scale', '<select name="scale">' + [10, 8, 12, 16, 18, 24, 6, 5].map(s => '<option value="' + s + '"' + (t && t.scale === s ? ' selected' : '') + '>1/' + s + '</option>').join('') + '</select>') +
    '</div></details>' +
    field('Nickname (optional)', '<input name="nickname" maxlength="60" placeholder="Red F100" value="' + v('nickname') + '">');
  if (!t) return '<form data-form="truck" class="panel">' +
    '<h3>Add a truck</h3><ol class="stepbar"><li aria-current="step">Pick your truck</li><li>Four photos</li><li>Five measurements</li></ol>' + pick +
    '<div class="actions"><button class="btn primary">Add truck</button></div>' +
    '<p class="hint">Photos and measurements come next, and you can stop after any step. Picking the model is enough to start checking parts.</p></form>';
  const rest = MEAS.concat(MEAS2).filter(m => !KEY5.some(k => k[0] === m[0]));
  return '<form data-form="truck" data-id="' + t.id + '"><h3 id="dlgTitle">' + esc(t.nickname) + '</h3>' +
    '<fieldset class="key5"><legend>Five measurements that matter most</legend><p class="hint">In millimeters. Calipers beat a tape measure. Skip any you can\'t reach.</p>' +
      KEY5.map(k => '<label class="keym">' + DIAG[k[0]] + '<span><b>' + k[1] + '</b><small>' + k[2] + '</small></span>' + mInput(k[0], ms) + '</label>').join('') + '</fieldset>' +
    '<details' + (rest.some(m => ms[m[0]]) ? ' open' : '') + '><summary>More measurements (optional)</summary><p class="hint" style="margin-top:10px">These feed the parts designed in the Workshop.</p><div class="row">' +
      rest.map(m => field(m[1], mInput(m[0], ms))).join('') + '</div></details>' +
    '<details><summary>Change the model or name</summary><div style="margin-top:12px;display:flex;flex-direction:column;gap:12px">' + pick + '</div></details>' +
    field('Notes', '<textarea name="notes" maxlength="2000" placeholder="Upgrades, which body, anything unusual">' + v('notes') + '</textarea>') +
    '<div class="actions"><button class="btn primary">Save</button><button type="button" class="btn" data-act="close-dlg">Cancel</button></div></form>';
}
function fillModels(form, text) {
  const cur = form.elements.model_slug.value, s = (text || '').trim().toLowerCase();
  const list = Object.keys(TRUCKS).filter(k => (TRUCKS[k].common || TRUCKS[k].profiled) && (!s || TRUCKS[k].name.toLowerCase().includes(s)))
    .sort((a, b) => TRUCKS[a].name.localeCompare(TRUCKS[b].name));
  form.querySelector('[data-mlist]').innerHTML = list.length
    ? list.map(k => '<button type="button" role="option" data-act="pick-model" data-slug="' + esc(k) + '" aria-selected="' + (k === cur) + '">' + esc(TRUCKS[k].name) +
        '<span>' + (TRUCKS[k].scale ? '1/' + TRUCKS[k].scale + ' ' : '') + esc(TRUCKS[k].group || '') + '</span></button>').join('')
    : '<p class="hint" style="padding:10px 12px">No match. Use "My truck isn\'t listed" below.</p>';
}
function drawGarage() {
  const v = $('view-garage');
  if (!approved()) { v.innerHTML = gate('Your garage', 'Keep every truck you own here, with photos and measurements. Parts get checked against each one, and custom parts can be fitted to it.'); return; }
  const keys = me.trucks.map(t => 'u:' + t.id).filter(k => TRUCKS[k]);
  const mine = ((me.profile && me.profile.display_name) || '').trim().split(/\s+/)[0];
  const showKey = keys.includes(state.garageShow) ? state.garageShow : '';
  v.innerHTML = '<h2>' + (mine ? esc(mine) + (/s$/i.test(mine) ? '\u2019' : '\u2019s') + ' garage' : 'Your garage') + '</h2>' +
    (keys.length ? '<div class="lineup" id="lineHolder" data-bg="' + garageBg() + '" aria-label="' + (showKey ? 'One of your trucks' : 'Your trucks side by side, to scale') + '"></div>' +
      '<div class="linepick" role="group" aria-label="Which trucks to show"><button type="button" class="chip" aria-pressed="' + !showKey + '" data-act="garage-show" data-id="">All trucks</button>' +
        me.trucks.map(t => '<button type="button" class="chip" aria-pressed="' + (showKey === 'u:' + t.id) + '" data-act="garage-show" data-id="u:' + t.id + '">' + esc(t.nickname) + '</button>').join('') + '</div>' +
      '<div class="actions lineacts">' + (showKey ? '<button type="button" class="btn small primary" data-act="use-truck" data-id="' + esc(showKey) + '">Shop for ' + esc(TRUCKS[showKey].name) + '</button>' : '') +
        '<button type="button" class="btn small" data-act="garage-body" aria-pressed="' + !!state.garageBodyOff + '">' + (state.garageBodyOff ? 'Body on' : 'Body off') + '</button></div>' +
      (() => { if (!showKey) return '<p class="hint paint-hint">Pick one truck above to change its color.</p>';
        const t = TRUCKS[showKey].mine, cur = ((t.measurements || {}).paint || '').toLowerCase();
        return '<div class="bgpick paint" role="group" aria-label="Body color for ' + esc(t.nickname) + '"><span>Color</span>' +
          '<button type="button" class="dot stock" data-act="truck-paint" data-id="' + t.id + '" data-paint="" aria-pressed="' + !cur + '" title="Stock color">Stock</button>' +
          TRUCK_COLORS.map(c => '<button type="button" class="dot" data-act="truck-paint" data-id="' + t.id + '" data-paint="' + c[0] + '" aria-pressed="' + (cur === c[0]) + '" aria-label="' + c[1] + '" title="' + c[1] + '" style="--dot:' + c[0] + '"></button>').join('') +
          '<label class="dot custom" title="Any color"><span class="vh">Any color</span><input type="color" data-paintpick="' + t.id + '" value="' + (/^#[0-9a-f]{6}$/.test(cur) ? cur : '#c0392b') + '" aria-label="Pick any color"></label></div>'; })() +
      '<div class="bgpick" role="group" aria-label="Garage backdrop"><span>Backdrop</span>' + BACKDROPS.map(b => '<button type="button" class="swatch-bg" data-bg="' + b[0] + '" data-act="garage-bg" aria-pressed="' + (garageBg() === b[0]) + '" title="' + b[1] + '"><i></i>' + b[1] + '</button>').join('') + '</div>' +
      '<p class="hint">Drag to turn. ' + (showKey ? '' : 'Trucks are drawn to scale with each other. ') + (keys.some(k => shapeOf(TRUCKS[k]).typical) ? 'Some use typical sizes until their numbers are on file.' : '') + '</p>' : '') +
    (me.trucks.length ? '<div class="list">' + me.trucks.map(t => {
      const ph = me.photos.filter(p => p.truck_id === t.id), k = 'u:' + t.id, ms = t.measurements || {};
      const got = SHOTS.filter(s => ph.some(p => p.view === s[0])).length, gm = KEY5.filter(m => ms[m[0]]).length;
      const others = ph.filter(p => !SHOTS.some(s => s[0] === p.view));
      return '<article class="item">' + pill(t.profile_status) + '<h4>' + esc(t.nickname) + '</h4><p class="who">' + esc(modelName(t)) + (t.scale ? ' · 1/' + t.scale : '') + '</p>' +
        '<p class="prog"><span class="' + (got === 4 ? 'ok' : '') + '">Photos ' + got + ' of 4</span><span class="' + (gm === 5 ? 'ok' : '') + '">Key measurements ' + gm + ' of 5</span></p>' +
        '<h5>Four photos</h5><p class="hint">Lay a tape measure or ruler flat against the truck in every shot. That is what lets sizes be read off the photo.</p>' +
        '<div class="slots">' + SHOTS.map(s => {
          const p = ph.find(x => x.view === s[0]);
          return '<label class="slot' + (p ? ' done' : '') + '">' + (p && SIGNED[p.path] ? '<img src="' + esc(SIGNED[p.path]) + '" alt="' + s[1] + ' photo" loading="lazy">' : SHOTART[s[0]]) +
            '<b>' + s[1] + (p ? ' ✓' : '') + '</b><span>' + (p ? 'Tap to add another' : s[2]) + '</span><input class="vh" type="file" accept="image/*" data-upload="' + t.id + '" data-view="' + s[0] + '"></label>';
        }).join('') + '</div>' +
        photoStrip(ph, true) +
        '<details><summary>Add other photos</summary><div class="row" style="margin-top:10px">' + field('What it shows', '<select data-pview>' + VIEWS.filter(x => !SHOTS.some(s => s[0] === x[0])).map(x => '<option value="' + x[0] + '">' + x[1] + '</option>').join('') + '</select>') +
          field('Photos', '<input type="file" accept="image/*" multiple data-upload="' + t.id + '">') + '</div></details>' +
        '<h5>Five measurements</h5>' +
        '<ul class="k5">' + KEY5.map(m => '<li class="' + (ms[m[0]] ? 'ok' : '') + '">' + m[1] + '<b>' + (ms[m[0]] ? esc(ms[m[0]]) + ' mm' : 'not yet') + '</b></li>').join('') + '</ul>' +
        (t.notes ? '<p class="note">' + esc(t.notes) + '</p>' : '') +
        (t.owner_note ? '<p class="note"><b>From the owner:</b> ' + esc(t.owner_note) + '</p>' : '') +
        '<div class="actions"><button type="button" class="btn small primary" data-act="edit-truck" data-id="' + t.id + '">' + (gm ? 'Edit measurements' : 'Add measurements') + '</button>' +
        '<button type="button" class="btn small" data-act="use-truck" data-id="' + esc(k) + '">Shop for this truck</button>' +
        '<button type="button" class="btn small danger" data-act="del-truck" data-id="' + t.id + '">Delete</button></div></article>';
    }).join('') + '</div>' : '<p class="lead">No trucks yet. Pick yours from the list to start.</p>') + truckForm(null);
  fillModels(v.querySelector('form[data-form="truck"]'), '');
  v.querySelectorAll('.swatch-bg i').forEach(i => { i.style.background = sceneUrl(i.parentNode.dataset.bg) + ' center / cover no-repeat'; });
  if (keys.length && typeof lineupShow === 'function') lineupShow(showKey ? [showKey] : keys);
}
async function shrink(file, max) {
  let bmp = null;
  try { bmp = await createImageBitmap(file); } catch (e) {}
  if (!bmp) {
    if (!['image/jpeg', 'image/png', 'image/webp'].includes(file.type)) throw new Error('That photo format is not supported here. Send a JPEG or PNG.');
    return file;
  }
  const k = Math.min(1, (max || 1600) / Math.max(bmp.width, bmp.height));
  const c = document.createElement('canvas'); c.width = Math.round(bmp.width * k); c.height = Math.round(bmp.height * k);
  c.getContext('2d').drawImage(bmp, 0, 0, c.width, c.height);
  return await new Promise(res => c.toBlob(b => res(b || file), 'image/jpeg', 0.85));
}
async function uploadPhotos(inp) {
  const tid = inp.dataset.upload, view = inp.dataset.view || inp.closest('.item').querySelector('[data-pview]').value, files = [...inp.files].slice(0, 8);
  if (!files.length || !need()) return;
  inp.disabled = true; toast('Uploading ' + files.length + (files.length > 1 ? ' photos…' : ' photo…'));
  try {
    for (const f of files) {
      const blob = await shrink(f), path = uid() + '/' + tid + '/' + crypto.randomUUID() + '.jpg';
      const up = await sb.storage.from('truck-photos').upload(path, blob, {contentType: blob.type || 'image/jpeg'});
      if (up.error) throw new Error(up.error.message);
      await q(sb.from('truck_photos').insert({truck_id: tid, owner_id: uid(), path, view}));
    }
    toast('Photos added');
  } catch (e) { toast(e.message, true); }
  await loadMine();
}
