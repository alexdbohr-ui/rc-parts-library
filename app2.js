'use strict';
/* Second half of the app: print requests, submissions, the owner inbox, events and start-up. Loaded after app.js. */

/* ---------- colors, submissions, requests ---------- */
function colorFields() {
  const fil = me.filaments.filter(f => f.in_stock);
  const sw = fil.length
    ? fil.map(f => '<button type="button" data-act="color" data-fil="' + f.id + '" data-val="' + esc(f.name + (f.material ? ' ' + f.material : '')) + '" aria-pressed="false"><span class="dot" style="background:' + esc(f.color_hex || 'transparent') + '"></span>' + esc(f.name) + (f.material ? ' · ' + esc(f.material) : '') + '</button>').join('')
    : QUICK.map(c => '<button type="button" data-act="color" data-val="' + esc(c) + '" aria-pressed="false">' + esc(c) + '</button>').join('');
  return '<fieldset><legend>Color</legend><p class="hint">' + (fil.length ? 'These are the filaments on the shelf right now. Tap one, or type something else.' : 'Tap a color or type your own.') + '</p>' +
    '<div class="swatches">' + sw + '</div>' +
    field('Color preference', '<input name="color_pref" maxlength="120" placeholder="Matte black, or match my red body">') +
    field('Second choice', '<input name="color_alt" maxlength="120" placeholder="Optional">') +
    '<input type="hidden" name="filament_id"></fieldset>';
}
function truckOptions(sel) {
  return '<option value="">No particular truck</option>' + me.trucks.map(t => '<option value="' + t.id + '"' + (t.id === sel ? ' selected' : '') + '>' + esc(truckLabel(t)) + '</option>').join('');
}
function colorsOf(d) { return {color_pref: val(d, 'color_pref'), color_alt: val(d, 'color_alt'), filament_id: val(d, 'filament_id')}; }
function openRequest(p) {
  if (!need()) return;
  const cur = (TRUCKS[state.truck] || {}).mine;
  openDlg('<h3 id="dlgTitle">Request a print</h3><p class="lead">' + esc(p.title) + '</p><form data-form="request" data-id="' + esc(p.id) + '">' +
    field('For which truck', '<select name="truck_id">' + truckOptions(cur && cur.id) + '</select>') + colorFields() +
    field('How many', '<input name="quantity" type="number" min="1" max="10" value="1" inputmode="numeric">') +
    field('Anything else', '<textarea name="notes" maxlength="1000" placeholder="Print a mirrored pair, scale it, needed by a date"></textarea>') +
    '<div class="actions"><button class="btn primary">Send request</button><button type="button" class="btn" data-act="close-dlg">Cancel</button></div></form>');
}
function subItem(s, owner) {
  const url = safeUrl(s.url), img = s.preview_image && /^https:\/\//i.test(s.preview_image) ? s.preview_image : '';
  const t = s.truck_id && (owner ? me.inbox.trucks : me.trucks).find(x => x.id === s.truck_id);
  const origin = {found: 'found online', own_design: 'own design', remix: 'a remix'}[s.origin] || '';
  return '<article class="item" data-id="' + s.id + '">' + pill(s.status) + '<h4>' + esc(s.title || s.preview_title || s.file_name || 'Untitled') + '</h4>' +
    '<p class="who">' + (owner ? 'from ' + esc((s.who && s.who.display_name) || 'a member') + ' · ' : '') + day(s.created_at) + ' · ' + origin +
      (t ? ' · for ' + esc(t.nickname) : (s.for_model ? ' · for ' + esc(s.for_model) : '')) + '</p>' +
    (img || s.preview_title ? '<div class="prev">' + (img ? '<img src="' + esc(img) + '" alt="" referrerpolicy="no-referrer" onerror="this.remove()">' : '') + '<span>' + esc(s.preview_title || '') + '</span></div>' : '') +
    (url ? '<p><a href="' + esc(url) + '" target="_blank" rel="noopener noreferrer">' + esc(url) + '</a></p>' : '') +
    (s.file_path ? '<div class="actions"><span>' + esc(s.file_name || 'file') + (s.file_size ? ' · ' + mm(s.file_size / 1048576) + ' MB' : '') + '</span><button type="button" class="btn small" data-act="dl-file" data-path="' + esc(s.file_path) + '">Download</button></div>' : '') +
    (s.notes ? '<p class="note">' + esc(s.notes) + '</p>' : '') +
    (owner
      ? field('Status', '<select data-k="status">' + ['new', 'reviewed', 'added', 'declined'].map(x => '<option value="' + x + '"' + (x === s.status ? ' selected' : '') + '>' + ST[x][0] + '</option>').join('') + '</select>') +
        field('Review notes', '<textarea data-k="review_notes" maxlength="4000" placeholder="Fit, what else that designer has, ideas it sparked">' + esc(s.review_notes || '') + '</textarea>', 'The sender sees these.') +
        '<div class="actions"><button type="button" class="btn small primary" data-act="save-sub" data-id="' + s.id + '">Save</button></div>'
      : (s.review_notes ? '<p class="note"><b>Review:</b> ' + esc(s.review_notes) + '</p>' : '') +
        (s.status === 'new' ? '<div class="actions"><button type="button" class="btn small danger" data-act="del-sub" data-id="' + s.id + '">Withdraw</button></div>' : '')) +
    '</article>';
}
function reqItem(r, owner) {
  const url = safeUrl(r.part_url);
  return '<article class="item" data-id="' + r.id + '">' + pill(r.status) + '<h4>' + (url ? '<a href="' + esc(url) + '" target="_blank" rel="noopener noreferrer">' + esc(r.part_title) + '</a>' : esc(r.part_title)) + '</h4>' +
    '<p class="who">' + (owner ? 'from ' + esc((r.who && r.who.display_name) || 'a member') + ' · ' : '') + day(r.created_at) + (r.quantity > 1 ? ' · ' + r.quantity + ' copies' : '') + (r.truck_label ? ' · ' + esc(r.truck_label) : '') + '</p>' +
    '<p><b>Color:</b> ' + esc(r.color_pref || 'no preference') + (r.color_alt ? ', or ' + esc(r.color_alt) : '') + '</p>' +
    (r.notes ? '<p class="note">' + esc(r.notes) + '</p>' : '') +
    (owner
      ? field('Status', '<select data-k="status">' + ['requested', 'accepted', 'printing', 'done', 'declined'].map(x => '<option value="' + x + '"' + (x === r.status ? ' selected' : '') + '>' + ST[x][0] + '</option>').join('') + '</select>') +
        field('Note to them', '<input data-k="owner_note" maxlength="1000" value="' + esc(r.owner_note || '') + '">') +
        '<div class="actions"><button type="button" class="btn small primary" data-act="save-req" data-id="' + r.id + '">Save</button></div>'
      : (r.owner_note ? '<p class="note"><b>From the owner:</b> ' + esc(r.owner_note) + '</p>' : '') +
        (r.status === 'requested' ? '<div class="actions"><button type="button" class="btn small danger" data-act="del-req" data-id="' + r.id + '">Cancel request</button></div>' : '')) +
    '</article>';
}
function drawSubmit() {
  const v = $('view-submit');
  if (!approved()) { v.innerHTML = gate('Submit a file', 'Found a part worth printing, or designed one? Send the link or the file. Each one gets checked for fit, and its source gets searched for more like it.'); return; }
  const models = Object.keys(TRUCKS).filter(k => !TRUCKS[k].mine).sort((a, b) => TRUCKS[a].name.localeCompare(TRUCKS[b].name));
  v.innerHTML = '<h2>Submit a file</h2><p class="lead">Send a link, a file, or both. Each one gets checked for fit, and its source gets searched for more parts and ideas.</p>' +
    '<form data-form="submission" class="panel">' +
    field('Link to the part', '<input name="url" type="url" inputmode="url" maxlength="600" placeholder="https://makerworld.com/models/…" data-prev>') + '<div id="sub-prev" class="prev"><span class="hint">A preview of the link shows here.</span></div>' +
    field('Or upload the file', '<input name="file" type="file" accept=".stl,.3mf,.step,.stp,.obj,.zip">', 'STL, 3MF, STEP, OBJ or ZIP, up to 50 MB.') +
    field('What is it', '<input name="title" maxlength="140" placeholder="Front bumper with winch mount">') +
    '<div class="row">' + field('Which truck is it for', '<select name="for"><option value="">Not sure, or any truck</option>' +
        (me.trucks.length ? '<optgroup label="My trucks">' + me.trucks.map(t => '<option value="t:' + t.id + '">' + esc(truckLabel(t)) + '</option>').join('') + '</optgroup>' : '') +
        '<optgroup label="Models">' + models.map(k => '<option value="m:' + esc(k) + '">' + esc(TRUCKS[k].name) + '</option>').join('') + '</optgroup></select>') +
      field('Where is it from', '<select name="origin"><option value="found">Found it online</option><option value="own_design">I designed it</option><option value="remix">I remixed someone\'s design</option></select>') + '</div>' +
    field('Notes', '<textarea name="notes" maxlength="2000" placeholder="Why you like it, what needs changing, where else to look"></textarea>') +
    '<label class="check"><input type="checkbox" name="want" data-want> I would like this printed</label><div id="sub-color" hidden>' + colorFields() + '</div>' +
    '<div class="actions"><button class="btn primary">Send it in</button></div></form>' +
    '<div class="sec-h"><h3>Your submissions</h3></div>' +
    (me.subs.length ? '<div class="list">' + me.subs.map(s => subItem(s, false)).join('') + '</div>' : '<p class="lead">Nothing sent yet.</p>');
}
function drawRequests() {
  const v = $('view-requests');
  if (!approved()) { v.innerHTML = gate('Print requests', 'Ask for a part to be printed, and say which color you want. Tap "Request a print" on any part in the library.'); return; }
  v.innerHTML = '<h2>Print requests</h2><p class="lead">Tap "Request a print" on any part in the library, or tick the box when you submit a file.</p>' +
    (me.reqs.length ? '<div class="list">' + me.reqs.map(r => reqItem(r, false)).join('') + '</div>' : '<p class="lead">No requests yet.</p>') +
    '<div class="actions"><a class="btn" href="#library">Browse the library</a></div>';
}

/* ---------- owner inbox ---------- */
async function loadInbox() {
  const all = (t, sel) => sb.from(t).select(sel).order('created_at', {ascending: false}).limit(300);
  const [people, subs, reqs, trucks, photos] = await Promise.all([
    q(all('profiles', '*')), q(all('submissions', '*, who:profiles!submissions_submitter_id_fkey(display_name)')),
    q(all('print_requests', '*, who:profiles!print_requests_requester_id_fkey(display_name)')),
    q(all('user_trucks', '*, who:profiles!user_trucks_owner_id_fkey(display_name)')), q(sb.from('truck_photos').select('*').order('created_at').limit(1000))]);
  me.inbox = {people, subs, reqs, trucks, photos};
  await sign('truck-photos', photos.map(p => p.path));
}
function drawInbox() {
  const v = $('view-inbox'), I = me.inbox;
  if (!isOwner() || !I) { v.innerHTML = ''; return; }
  const sec = (title, n, body) => '<section class="list"><div class="sec-h"><h3>' + title + '</h3>' + (n ? '<span class="count">' + n + '</span>' : '') + '</div>' + body + '</section>';
  const pending = I.people.filter(p => p.status === 'pending'), members = I.people.filter(p => p.status !== 'pending');
  const newSubs = I.subs.filter(s => s.status === 'new'), openReqs = I.reqs.filter(r => !['done', 'declined'].includes(r.status));
  const missing = PARTS.filter(p => safeUrl(p.url) && !THUMBS[p.url] && !p.img && !PICS[p.id]).length;
  v.innerHTML = '<h2>Inbox</h2>' +
    sec('Access requests', pending.length, pending.length ? pending.map(p => '<article class="item"><h4>' + esc(p.display_name) + '</h4><p class="who">' + esc(p.email) + ' · ' + day(p.created_at) + '</p>' +
      (p.note ? '<p class="note">' + esc(p.note) + '</p>' : '') + '<div class="actions"><button type="button" class="btn small primary" data-act="set-member" data-id="' + p.id + '" data-status="approved">Approve</button>' +
      '<button type="button" class="btn small danger" data-act="set-member" data-id="' + p.id + '" data-status="declined">Decline</button></div></article>').join('') : '<p class="lead">Nobody is waiting.</p>') +
    sec('Suggested parts', SUGGEST.length, '<p class="hint">Found by the weekly search. Nobody else sees these until you approve them.</p>' +
      (SUGGEST.length ? '<div class="actions"><button type="button" class="btn small" data-act="sug-all">Approve all ' + SUGGEST.length + '</button></div>' + SUGGEST.map(p => '<article class="item sug"><div class="sug-art">' + art(p) + '</div><h4>' + esc(p.title) + '</h4>' +
        '<p class="who">' + esc([p.src, p.by, p.time, p.full ? 'full body' : ''].filter(Boolean).join(' · ')) + '</p><p class="note">' + esc('For ' + (p.madeFor || 'unknown') + '. ' + ((p.same || [])[1] || '')) + '</p>' +
        '<div class="actions">' + (safeUrl(p.url) ? '<a class="btn small" href="' + esc(safeUrl(p.url)) + '" target="_blank" rel="noopener noreferrer">Open listing</a>' : '') +
        '<button type="button" class="btn small primary" data-act="sug-ok" data-id="' + esc(p.id) + '">Approve</button><button type="button" class="btn small danger" data-act="sug-no" data-id="' + esc(p.id) + '">Remove</button></div></article>').join('') : '<p class="lead">Nothing waiting.</p>')) +
    sec('New files and links', newSubs.length, '<p class="hint">To have each link checked for more parts and ideas from the same place, open a Claude chat and say "review the parts library inbox". Notes land on each item here.</p>' +
      (I.subs.length ? I.subs.map(s => subItem(s, true)).join('') : '<p class="lead">Nothing submitted yet.</p>')) +
    sec('Print requests', openReqs.filter(r => r.status === 'requested').length, I.reqs.length ? I.reqs.map(r => reqItem(r, true)).join('') : '<p class="lead">No requests yet.</p>') +
    sec('Trucks', I.trucks.filter(t => t.profile_status === 'submitted').length, I.trucks.length ? I.trucks.map(t => '<article class="item" data-id="' + t.id + '">' + pill(t.profile_status) +
      '<h4>' + esc(t.nickname) + '</h4><p class="who">' + esc((t.who && t.who.display_name) || 'a member') + ' · ' + esc(modelName(t)) + (t.scale ? ' · 1/' + t.scale : '') + '</p>' +
      photoStrip(I.photos.filter(p => p.truck_id === t.id), false) + measList(t.measurements) + (t.notes ? '<p class="note">' + esc(t.notes) + '</p>' : '') +
      field('Profile', '<select data-k="profile_status">' + ['submitted', 'in_review', 'profiled'].map(x => '<option value="' + x + '"' + (x === t.profile_status ? ' selected' : '') + '>' + ST[x][0] + '</option>').join('') + '</select>') +
      field('Note to them', '<input data-k="owner_note" maxlength="1000" value="' + esc(t.owner_note || '') + '" placeholder="Need a photo of the chassis with a ruler">') +
      '<div class="actions"><button type="button" class="btn small primary" data-act="save-truck" data-id="' + t.id + '">Save</button></div></article>').join('') : '<p class="lead">No trucks yet.</p>') +
    sec('Filaments', 0, '<p class="hint">List what is on the shelf and people pick from it when they ask for a print. With nothing listed they get a plain color box.</p>' +
      me.filaments.map(f => '<article class="item"><div class="actions"><span class="dot" style="background:' + esc(f.color_hex || 'transparent') + '"></span><b>' + esc(f.name) + '</b><span class="who">' + esc(f.material || '') + '</span>' + (f.in_stock ? '' : pill('declined').replace('Not approved', 'Out')) +
        '<button type="button" class="btn small" data-act="toggle-fil" data-id="' + f.id + '">' + (f.in_stock ? 'Mark out' : 'Mark in stock') + '</button><button type="button" class="btn small danger" data-act="del-fil" data-id="' + f.id + '">Remove</button></div></article>').join('') +
      '<form data-form="filament" class="panel"><div class="row">' + field('Name', '<input name="name" required maxlength="60" placeholder="Bambu Matte Charcoal">') +
        field('Material', '<select name="material"><option>PLA</option><option>PETG</option><option>TPU</option><option>ABS</option><option>ASA</option><option>Other</option></select>') +
        field('Color', '<input name="color_hex" type="color" value="#444444">') + '</div><div class="actions"><button class="btn primary">Add filament</button></div></form>') +
    sec('Members', 0, members.map(p => '<article class="item"><div class="actions"><b>' + esc(p.display_name) + '</b><span class="who">' + esc(p.email) + '</span>' + pill(p.status) + (p.is_owner ? '<span class="st">Owner</span>' : (p.status === 'approved'
        ? '<button type="button" class="btn small danger" data-act="set-member" data-id="' + p.id + '" data-status="declined">Remove access</button>'
        : '<button type="button" class="btn small" data-act="set-member" data-id="' + p.id + '" data-status="approved">Approve</button>')) + '</div></article>').join('')) +
    sec('Pictures', 0, '<p class="hint">' + missing + ' linked parts have no picture yet. This asks each source page for its preview picture. Some sites refuse.</p>' +
      '<div class="actions"><button type="button" class="btn" data-act="fetch-thumbs"' + (missing ? '' : ' disabled') + '>Fetch missing pictures</button></div>');
}
async function saveRow(table, btn, keys, extra) {
  const it = btn.closest('.item'), row = Object.assign({}, extra);
  keys.forEach(k => { const el = it.querySelector('[data-k="' + k + '"]'); row[k] = el.value.trim() || null; });
  await q(sb.from(table).update(row).eq('id', btn.dataset.id));
  toast('Saved'); await loadMine();
}

/* ---------- events ---------- */
async function setPaint(id, paint) {   // '' puts the stock color back
  const t = me.trucks.find(x => x.id === id); if (!t || !need()) return;
  if (paint && !/^#[0-9a-f]{6}$/i.test(paint)) return;
  const ms = Object.assign({}, t.measurements || {}); if (paint) ms.paint = paint.toLowerCase(); else delete ms.paint;
  await q(sb.from('user_trucks').update({measurements: ms}).eq('id', id));
  t.measurements = ms; rebuild(); drawGarage();
}
const ACT = {
  account: () => openAccount(),
  auth: b => openAuth(b.dataset.mode),
  'close-dlg': () => closeDlg(),
  signout: async () => { closeDlg(); await sb.auth.signOut(); location.hash = '#library'; toast('Signed out'); },
  'poss-cat': b => { state.cat = state.cat === b.dataset.cat ? 'all' : b.dataset.cat; drawParts(); },
  'pick-open': () => { openDlg('<h3 id="dlgTitle">Pick a truck</h3>' + pickerHtml() + '<div class="actions"><button type="button" class="btn" data-act="close-dlg">Close</button></div>'); fillTruckList(''); },
  'one-color': () => { state.one = !state.one; drawParts(); },
  'saved-only': () => { state.saved = !state.saved; drawParts(); },
  'clear-filters': () => { Object.assign(state, {cat: 'all', fit: 'all', q: '', time: 'all', one: false, saved: false, sort: 'fit'}); $('q').value = ''; drawParts(); },
  'save-part': b => { const on = toggleSaved(b.dataset.id); b.setAttribute('aria-pressed', String(on)); b.textContent = on ? 'Saved. Remove' : 'Save for later'; toast(on ? 'Saved on this device. Find it under Saved.' : 'Removed from Saved.'); drawParts(); },
  'part-open': b => { const p = PARTS.find(x => x.id === b.dataset.id); if (p) openPart(p); },
  'design-idea': b => { const i = IDEAS.find(x => x.id === b.dataset.id); if (i) { wsPick(i.gen, null, i.preset); go('workshop'); } },
  'design-for': () => go('workshop'),
  'fit-part': b => { const sc = +b.dataset.scale || 0; WS.mode = 'fit'; WS.res = null; WS.preset = sc ? {scale: sc} : null; if (WS.file && sc) WS.ops.scale = sc; closeDlg(); go('workshop'); },
  theme: () => {
    const root = document.documentElement, dark = root.dataset.theme ? root.dataset.theme === 'dark' : matchMedia('(prefers-color-scheme: dark)').matches;
    root.dataset.theme = dark ? 'light' : 'dark';
    try { localStorage.setItem('rcpl-theme', root.dataset.theme); } catch (e) {}
    if (state.tab === 'workshop') paint();
  },
  request: b => { const p = PARTS.find(x => x.id === b.dataset.id); if (p) openRequest(p); },
  color: b => {
    const f = b.closest('form'), on = b.getAttribute('aria-pressed') !== 'true';
    b.closest('.swatches').querySelectorAll('button').forEach(x => x.setAttribute('aria-pressed', 'false'));
    b.setAttribute('aria-pressed', String(on));
    f.elements.color_pref.value = on ? b.dataset.val : ''; f.elements.filament_id.value = on ? (b.dataset.fil || '') : '';
  },
  'pick-model': b => {
    const f = b.closest('form'), k = b.dataset.slug;
    f.elements.model_slug.value = k;
    f.querySelectorAll('[data-mlist] button').forEach(x => x.setAttribute('aria-selected', String(x === b)));
    f.querySelector('[data-picked]').textContent = 'Picked: ' + TRUCKS[k].name;
    f.querySelector('details').open = false;   // the "not listed" box, first in the form
    if (!f.elements.nickname.value) f.elements.nickname.placeholder = 'My ' + TRUCKS[k].name;
  },
  'use-truck': b => { pickTruck(b.dataset.id); go('library'); window.scrollTo(0, 0); },
  'edit-truck': b => { const t = me.trucks.find(x => x.id === b.dataset.id); if (!t) return; openDlg(truckForm(t)); fillModels($('dlgBody').querySelector('form'), ''); },
  'del-truck': async b => {
    const t = me.trucks.find(x => x.id === b.dataset.id);
    if (!t || !confirm('Delete ' + t.nickname + ' and its photos?')) return;
    const paths = me.photos.filter(p => p.truck_id === t.id).map(p => p.path);
    if (paths.length) await sb.storage.from('truck-photos').remove(paths);
    await q(sb.from('user_trucks').delete().eq('id', t.id));
    if (state.truck === 'u:' + t.id) state.truck = '24';
    toast('Deleted'); await loadMine();
  },
  'del-photo': async b => {
    const p = me.photos.find(x => x.id === b.dataset.id); if (!p) return;
    await sb.storage.from('truck-photos').remove([p.path]);
    await q(sb.from('truck_photos').delete().eq('id', p.id)); await loadMine();
  },
  'del-sub': async b => {
    const s = me.subs.find(x => x.id === b.dataset.id); if (!s || !confirm('Withdraw this submission?')) return;
    if (s.file_path) await sb.storage.from('part-files').remove([s.file_path]);
    await q(sb.from('submissions').delete().eq('id', s.id)); toast('Withdrawn'); await loadMine();
  },
  'del-req': async b => { if (!confirm('Cancel this print request?')) return; await q(sb.from('print_requests').delete().eq('id', b.dataset.id)); toast('Cancelled'); await loadMine(); },
  'dl-file': async b => {
    const {data, error} = await sb.storage.from('part-files').createSignedUrl(b.dataset.path, 300, {download: true});
    if (error) throw new Error(error.message);
    location.href = data.signedUrl;
  },
  'set-member': async b => { await q(sb.from('profiles').update({status: b.dataset.status}).eq('id', b.dataset.id)); toast(b.dataset.status === 'approved' ? 'Approved' : 'Access removed'); await loadMine(); },
  'save-sub': b => saveRow('submissions', b, ['status', 'review_notes'], {reviewed_at: new Date().toISOString()}),
  'save-req': b => saveRow('print_requests', b, ['status', 'owner_note'], {updated_at: new Date().toISOString()}),
  'save-truck': b => saveRow('user_trucks', b, ['profile_status', 'owner_note']),
  'toggle-fil': async b => { const f = me.filaments.find(x => x.id === b.dataset.id); await q(sb.from('filaments').update({in_stock: !f.in_stock}).eq('id', f.id)); await loadMine(); },
  'del-fil': async b => { await q(sb.from('filaments').delete().eq('id', b.dataset.id)); await loadMine(); },
  'sug-ok': async b => { const p = SUGGEST.find(x => x.id === b.dataset.id); if (!p) return; const d = Object.assign({}, p); delete d.pending; delete d.id;
    await q(sb.from('catalog_items').update({data: d}).eq('id', p.id)); await loadShared(); toast('Added to the library'); refresh(); },
  'sug-all': async b => { b.disabled = true; for (const p of SUGGEST.slice()) { const d = Object.assign({}, p); delete d.pending; delete d.id; await q(sb.from('catalog_items').update({data: d}).eq('id', p.id)); }
    await loadShared(); toast('All added to the library'); refresh(); },
  'sug-no': async b => { await q(sb.from('catalog_items').delete().eq('id', b.dataset.id)); await loadShared(); toast('Removed'); refresh(); },
  printed: b => {
    const p = PARTS.find(x => x.id === b.dataset.id); if (!p || !need()) return;
    const cur = (TRUCKS[state.truck] || {}).mine, sc = (/Scale it to (\d+)%/.exec(fitFor(p, state.truck).why) || [])[1] || '';
    openDlg('<form data-form="fit-report" data-id="' + esc(p.id) + '"><h3 id="dlgTitle">You printed it. How did it fit?</h3><p class="lead">' + esc(p.title) + '</p>' +
      field('Which truck', '<select name="truck_id" required>' + (me.trucks.length ? me.trucks.map(t => '<option value="' + t.id + '"' + (cur && cur.id === t.id ? ' selected' : '') + '>' + esc(truckLabel(t)) + '</option>').join('') : '<option value="">Add a truck in your garage first</option>') + '</select>') +
      '<fieldset class="choice"><legend>Result</legend>' + [['fit', 'It fit as printed'], ['adj', 'It fit after changes'], ['no', 'It did not fit']].map((o, i) => '<label><input type="radio" name="result" value="' + o[0] + '"' + (i ? '' : ' required') + '> ' + o[1] + '</label>').join('') + '</fieldset>' +
      '<div class="row">' + field('Scale you printed at (%)', '<input name="scale_pct" type="number" inputmode="decimal" min="10" max="400" step="1" placeholder="100" value="' + esc(sc) + '">') + field('Photo (optional)', '<input name="photo" type="file" accept="image/*">') + '</div>' +
      field('What you changed or noticed', '<textarea name="notes" maxlength="1000" placeholder="Drilled new holes 4 mm further apart"></textarea>') +
      '<div class="actions"><button class="btn primary">Save report</button><button type="button" class="btn" data-act="close-dlg">Cancel</button></div>' +
      '<p class="hint">Other people see only the part, the truck model, the result and the scale. Your name, notes and photo stay with members.</p></form>');
  },
  'garage-bg': b => { try { localStorage.setItem('rcpl-garage-bg', b.dataset.bg); } catch (e) {} const h = $('lineHolder'); if (h) { h.dataset.bg = b.dataset.bg; h.style.background = sceneUrl(b.dataset.bg) + ' center / cover no-repeat'; }
    document.querySelectorAll('.bgpick [data-bg]').forEach(x => x.setAttribute('aria-pressed', String(x === b))); },
  'truck-paint': b => setPaint(b.dataset.id, b.dataset.paint),
  'garage-show': b => { state.garageShow = b.dataset.id || ''; drawGarage(); },
  'garage-body': () => { state.garageBodyOff = !state.garageBodyOff; drawGarage(); },
  'body-toggle': () => { state.bodyOff = !state.bodyOff; view.spin = false; modelShow(); },
  'ws-adapter': b => { closeDlg(); wsPick('adapter'); go('workshop'); window.scrollTo(0, 0); },
  'fetch-thumbs': async b => {
    const todo = PARTS.filter(p => safeUrl(p.url) && !THUMBS[p.url] && !p.img && !PICS[p.id]).slice(0, 80); let got = 0;
    b.disabled = true;
    for (let i = 0; i < todo.length; i++) {
      b.textContent = 'Fetching ' + (i + 1) + ' of ' + todo.length + '…';
      try { const r = await fn('preview', {url: todo[i].url, store: true}); if (r.image) { THUMBS[todo[i].url] = r.image; got++; } } catch (e) {}
    }
    toast('Got pictures for ' + got + ' of ' + todo.length + ' links.'); drawInbox();
  }
};
Object.assign(ACT, WSACT);
const FORMS = {
  'design-request': async (f, d) => {
    const g = RCGEN.byId(WS.gen), tid = val(d, 'truck_id'), t = me.trucks.find(x => x.id === tid), link = wsShareUrl();
    await q(sb.from('print_requests').insert(Object.assign({requester_id: uid(), part_ref: 'design:' + g.id,
      part_title: ('Custom ' + g.name.toLowerCase() + ', ' + WS.res.size.map(x => Math.round(x)).join(' × ') + ' mm').slice(0, 160), part_url: /^https?:/.test(link) && link.length <= 600 ? link : null,
      truck_id: tid, truck_label: t ? truckLabel(t) : 'Sized for ' + TRUCKS[state.truck].name, quantity: Math.min(10, Math.max(1, parseInt(d.get('quantity'), 10) || 1)),
      notes: [val(d, 'notes'), wsSummary()].filter(Boolean).join('\n').slice(0, 1000)}, colorsOf(d))));
    closeDlg(); toast('Request sent'); await loadMine();
  },
  signin: async (f, d) => {
    const {error} = await sb.auth.signInWithPassword({email: val(d, 'email'), password: d.get('password')});
    if (error) throw new Error(/invalid/i.test(error.message) ? 'That email and password do not match an account.' : error.message);
    closeDlg();
  },
  access: async (f, d) => {
    const email = val(d, 'email'), password = d.get('password');
    await fn('request-access', {email, password, name: val(d, 'name'), note: val(d, 'note')});
    const {error} = await sb.auth.signInWithPassword({email, password});
    closeDlg();
    toast(error ? 'Request sent. Sign in to check on it.' : 'Request sent. You can look around while you wait.');
  },
  'fit-report': async (f, d) => {
    const p = PARTS.find(x => x.id === f.dataset.id), tid = val(d, 'truck_id'), t = me.trucks.find(x => x.id === tid), res = d.get('result');
    if (!t) throw new Error('Add the truck to your garage first, then report on it.');
    if (!['fit', 'adj', 'no'].includes(res)) throw new Error('Pick how it fit.');
    const file = d.get('photo'), sc = parseFloat(d.get('scale_pct')); let path = null;
    if (file && file.size) { const blob = await shrink(file); path = uid() + '/fit/' + crypto.randomUUID() + '.jpg'; const up = await sb.storage.from('truck-photos').upload(path, blob, {contentType: blob.type || 'image/jpeg'}); if (up.error) throw new Error(up.error.message); }
    await q(sb.from('fit_reports').insert({reporter_id: uid(), part_ref: p.id, part_title: p.title.slice(0, 160), truck_id: t.id, model_slug: t.model_slug || null, truck_label: truckLabel(t).slice(0, 120),
      result: res, scale_pct: sc >= 10 && sc <= 400 ? sc : null, notes: val(d, 'notes'), photo_path: path}));
    await loadShared(); closeDlg(); toast('Thanks. Your result now shows on this part.'); refresh();
  },
  'set-pic': async (f, d) => {
    const img = val(d, 'img'), id = f.dataset.id;
    if (img && !/^https:\/\//i.test(img)) throw new Error('The picture link has to start with https://');
    const pics = Object.assign({}, PICS); if (img) pics[id] = img.slice(0, 600); else delete pics[id];
    await q(sb.from('catalog_items').upsert({id: 'cfg-pictures', kind: 'idea', visibility: 'public', data: {pics}}));
    await loadShared(); closeDlg(); toast(img ? 'Picture saved' : 'Picture cleared'); refresh();
  },
  truck: async (f, d) => {
    const id = f.dataset.id || null, slug = val(d, 'model_slug'), ms = {};
    MEAS.concat(MEAS2).forEach(m => { const x = parseFloat(d.get('m_' + m[0])); if (x > 0 && x < 3000) ms[m[0]] = Math.round(x * 10) / 10; });
    const was = id && me.trucks.find(t => t.id === id); if (was && was.measurements && was.measurements.paint) ms.paint = was.measurements.paint;   // keep the chosen color
    const row = {model_slug: slug, custom_brand: slug ? null : val(d, 'custom_brand'), custom_model: slug ? null : val(d, 'custom_model'),
      scale: slug ? (TRUCKS[slug].scale || null) : (+d.get('scale') || null), nickname: val(d, 'nickname'), notes: val(d, 'notes'), measurements: ms};
    if (!slug && !row.custom_model) throw new Error('Pick your model from the list, or type it under "My truck isn\'t listed".');
    if (!row.nickname) row.nickname = (slug ? TRUCKS[slug].name : row.custom_model).slice(0, 60);
    if (id) await q(sb.from('user_trucks').update(row).eq('id', id));
    else await q(sb.from('user_trucks').insert(Object.assign(row, {owner_id: uid()})));
    closeDlg(); toast(id ? 'Saved' : 'Truck added. Next: four photos.'); await loadMine();
  },
  submission: async (f, d) => {
    const url = val(d, 'url'), file = f.elements.file.files[0];
    if (!url && !file) throw new Error('Add a link or a file.');
    if (url && !safeUrl(url)) throw new Error('The link has to start with https://');
    let file_path = null;
    if (file) {
      const ext = file.name.split('.').pop().toLowerCase();
      if (!EXT.includes(ext)) throw new Error('That file type is not accepted. Use STL, 3MF, STEP, OBJ or ZIP.');
      if (file.size > 50 * 1048576) throw new Error('That file is over 50 MB.');
      file_path = uid() + '/' + crypto.randomUUID() + '.' + ext;
      const up = await sb.storage.from('part-files').upload(file_path, file, {contentType: file.type || 'application/octet-stream'});
      if (up.error) throw new Error(up.error.message);
    }
    const tsel = String(d.get('for') || '');
    const row = {submitter_id: uid(), url, file_path, file_name: file ? file.name.slice(0, 200) : null, file_size: file ? file.size : null, title: val(d, 'title'), notes: val(d, 'notes'),
      truck_id: tsel.startsWith('t:') ? tsel.slice(2) : null, for_model: tsel.startsWith('m:') && TRUCKS[tsel.slice(2)] ? TRUCKS[tsel.slice(2)].name : null,
      origin: d.get('origin') || 'found', preview_title: f.dataset.pt || null, preview_image: f.dataset.pi || null};
    const sub = await q(sb.from('submissions').insert(row).select().single());
    if (d.get('want')) {
      const t = me.trucks.find(x => x.id === row.truck_id);
      await q(sb.from('print_requests').insert(Object.assign({requester_id: uid(), part_title: (row.title || row.preview_title || row.file_name || 'Submitted file').slice(0, 160),
        part_url: url, submission_id: sub.id, truck_id: row.truck_id, truck_label: t ? truckLabel(t) : row.for_model}, colorsOf(d))));
    }
    toast('Sent. Thanks!'); await loadMine();
  },
  request: async (f, d) => {
    const p = PARTS.find(x => x.id === f.dataset.id), tid = val(d, 'truck_id'), t = me.trucks.find(x => x.id === tid);
    await q(sb.from('print_requests').insert(Object.assign({requester_id: uid(), part_ref: p.id, part_title: p.title.slice(0, 160), part_url: safeUrl(p.url) || null, truck_id: tid,
      truck_label: t ? truckLabel(t) : 'Viewing as ' + TRUCKS[state.truck].name, quantity: Math.min(10, Math.max(1, parseInt(d.get('quantity'), 10) || 1)), notes: val(d, 'notes')}, colorsOf(d))));
    closeDlg(); toast('Request sent'); await loadMine();
  },
  filament: async (f, d) => {
    await q(sb.from('filaments').insert({name: val(d, 'name'), material: val(d, 'material'), color_hex: val(d, 'color_hex')}));
    toast('Added'); await loadMine();
  }
};
async function previewUrl(inp) {
  const f = inp.form, box = $('sub-prev'), u = inp.value.trim(), idle = '<span class="hint">A preview of the link shows here.</span>';
  if (f.dataset.pu === u) return;            // same link as last time: leave the box alone so the page does not jump
  f.dataset.pu = u; delete f.dataset.pt; delete f.dataset.pi;
  if (!safeUrl(u) || !approved()) { box.innerHTML = idle; return; }
  let r = {};
  try { r = await fn('preview', {url: u}); } catch (e) { /* a preview is a nicety */ }
  if (inp.value.trim() !== u) return;
  if (!(r.title || r.image)) { box.innerHTML = '<span class="hint">No preview for this link. You can still send it.</span>'; return; }
  if (r.title) f.dataset.pt = r.title.slice(0, 300);
  if (r.image) f.dataset.pi = r.image;
  box.innerHTML = (r.image ? '<img src="' + esc(r.image) + '" alt="" referrerpolicy="no-referrer" onerror="this.remove()">' : '') + '<span>' + esc(r.title || '') + '</span>';
  if (r.title && !f.elements.title.value) f.elements.title.value = r.title.slice(0, 140);
}
function wire() {
  document.addEventListener('click', async e => {
    const tr = e.target.closest('[data-truck]');
    if (tr) { closeDlg(); return pickTruck(tr.dataset.truck); }
    const fb = e.target.closest('#fitFilter [data-fit]');
    if (fb) { state.fit = fb.dataset.fit; return drawParts(); }
    const b = e.target.closest('[data-act]');
    if (!b || !ACT[b.dataset.act]) return;
    try { await ACT[b.dataset.act](b); } catch (err) { toast(err.message || 'Something went wrong.', true); }
  });
  document.addEventListener('submit', async e => {
    const f = e.target.closest('form[data-form]');
    if (!f) return;
    e.preventDefault();
    if (!sb) return toast('Accounts are not reachable right now.', true);
    const btn = f.querySelector('button.primary');
    if (btn) btn.disabled = true;
    try { await FORMS[f.dataset.form](f, new FormData(f)); } catch (err) { toast(err.message || 'Something went wrong.', true); }
    if (btn) btn.disabled = false;
  });
  document.addEventListener('change', e => {
    const t = e.target;
    if (t.matches('[data-paintpick]')) return setPaint(t.dataset.paintpick, t.value).catch(err => toast(err.message || 'Something went wrong.', true));
    if (t.id === 'timeSel') { state.time = t.value; return drawParts(); }
    if (t.id === 'sortSel') { state.sort = t.value; return drawParts(); }
    if (wsInput(t)) return;
    if (t.matches('[data-upload]')) uploadPhotos(t);
    else if (t.matches('[data-prev]')) previewUrl(t);
    else if (t.matches('[data-want]')) $('sub-color').hidden = !t.checked;
  });
  document.addEventListener('input', e => {
    const t = e.target;
    if (t.id === 'q') { state.q = t.value; drawParts(); }
    else if (t.matches('[data-mq]')) fillModels(t.form, t.value);
    else if (t.matches('[data-tq]')) fillTruckList(t.value);
    else if (t.type === 'range' || t.type === 'number') wsInput(t);
  });
  $('dlg').addEventListener('click', e => { if (e.target === $('dlg')) closeDlg(); });
  $('dlg').addEventListener('close', () => { $('dlgBody').innerHTML = ''; });
  addEventListener('hashchange', route);
}
async function boot() {
  try { const th = localStorage.getItem('rcpl-theme'); if (th === 'dark' || th === 'light') document.documentElement.dataset.theme = th; } catch (e) {}
  wire();
  try {
    const p = new URLSearchParams(location.search), c = p.get('claim');
    if (c) { sessionStorage.setItem('rcpl-claim', c); history.replaceState(null, '', location.pathname + location.hash); }
  } catch (e) {}
  try { STATIC = await (await fetch('catalog.json')).json(); }
  catch (e) { $('grid').innerHTML = '<p class="empty">The catalog did not load. Check your connection and reload.</p>'; return; }
  try { const t = localStorage.getItem('rcpl-truck'); if (t) state.truck = t; } catch (e) {}
  rebuild();
  try {
    const sp = new URLSearchParams(location.search), t = sp.get('truck'), g = sp.get('g');
    if (t && TRUCKS[t]) state.truck = t;
    if (g && RCGEN.byId(g)) { let p; try { p = JSON.parse(sp.get('p')); } catch (e) {} wsPick(g, p && typeof p === 'object' ? p : undefined); }
  } catch (e) {}
  refresh();
  // inside a Claude artifact: keep the picked truck and the open design across a reload of the page
  const hot = window.claude && window.claude.hot;
  if (hot) try {
    hot.snapshot(() => ({truck: state.truck, gen: WS.gen, params: WS.params}));
    if (hot.ready) hot.ready(d => { if (d && TRUCKS[d.truck]) { state.truck = d.truck; if (d.gen && RCGEN.byId(d.gen)) wsPick(d.gen, d.params && Object.keys(d.params).length ? d.params : null); route(); } });
  } catch (e) {}
  if (!window.supabase || !CFG.url) return;
  sb = window.supabase.createClient(CFG.url, CFG.key);
  sb.auth.onAuthStateChange((ev, session) => { setTimeout(() => onSession(session), 0); });
  let wantsOwner = false;
  try { wantsOwner = !!sessionStorage.getItem('rcpl-claim'); } catch (e) {}
  const {data} = await sb.auth.getSession();
  if (wantsOwner && !data.session) openAuth('access');
}
boot();
