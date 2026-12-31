'use strict';
/* Workshop: design a part from measurements, or refit an STL you already have, and see it on the truck.
   All of it runs in the browser. Files are never uploaded. Uses gen.js, meshio.js, three.js and globals from app.js. */

const WS = {mode: 'design', gen: 'lightbar', params: {}, fromTruck: {}, res: null, view: 'part', color: '#e8672a', busy: false, err: '',
  file: null, ops: null, az: -0.75, el: 0.42, zoom: 1, need: true, three: null, preset: null};
const PLA = 1.24, BED = 256;
const COUNT = ['n', 'slats', 'q'];
const COLORS = [['#e8672a', 'Orange'], ['#23272e', 'Black'], ['#e9ecef', 'White'], ['#8a929c', 'Gray'], ['#c22f2f', 'Red'], ['#2350c4', 'Blue'], ['#2f8f4e', 'Green'], ['#e3b41c', 'Yellow']];
let WASM = null, wasmTry = null;
function loadWasm() {
  if (WASM) return Promise.resolve(WASM);
  if (!wasmTry) wasmTry = (async () => {
    // Manifold (Apache 2.0) is loaded from the public npm CDN at a pinned version. It is not copied into this site.
    const mod = await import('https://cdn.jsdelivr.net/npm/manifold-3d@4.0.0/manifold.js');
    const w = await mod.default(); w.setup(); WASM = w; return w;
  })().catch(e => { wasmTry = null; throw new Error(CFG.preview ? 'The part builder cannot load inside this preview. It runs on the live site.' : 'The geometry engine did not load. Check your connection and try again.'); });
  return wasmTry;
}

/* ---------- trucks in 3D ---------- */
const ANCHORS = {f100: {rollbar: [-1, 218, 0], grille: [216, 137, 0], roof: [48, 211, 0], bed: [-101, 123, 0], front: [226, 76, 0], half: 168}};
function buildGeneric(T, o) {   // an estimated shape from wheelbase, tire and track. Returns the group and where parts can go.
  const g = new T.Group(), WB = o.wheelbase, D = o.tire, TW = D * 0.42, track = o.track || WB * 0.8, hz = track / 2 - TW / 2;
  const mat = (c, x) => new T.MeshStandardMaterial(Object.assign({color: c, roughness: .7, metalness: .1}, x || {}));
  const rubber = mat(0x17191d, {roughness: .95}), rim = mat(0xc9ced6, {metalness: .3, roughness: .35}), dark = mat(0x2a2e35), shell = mat(0x6f8fb8, {transparent: true, opacity: .5, roughness: .5});
  const cyl = (r, len, m, x, y, z) => { const c = new T.Mesh(new T.CylinderGeometry(r, r, len, 32), m); c.rotation.x = Math.PI / 2; c.position.set(x, y, z); g.add(c); };
  const box = (l, h, w, m, x, y, z) => { const b = new T.Mesh(new T.BoxGeometry(l, h, w), m); b.position.set(x, y, z || 0); g.add(b); return b; };
  for (const sx of [1, -1]) { for (const sz of [1, -1]) { cyl(D / 2, TW, rubber, sx * WB / 2, D / 2, sz * hz); cyl(D * 0.27, TW + 1, rim, sx * WB / 2, D / 2, sz * hz); } box(D * 0.16, D * 0.16, hz * 2, dark, sx * WB / 2, D / 2, 0); }
  const railY = D * 0.68, L = WB + D * 1.1, W = Math.max(track - TW * 1.5, track * 0.55);
  for (const sz of [1, -1]) box(L * 0.96, D * 0.1, D * 0.07, dark, 0, railY, sz * W * 0.26);
  const base = D * 0.8, low = D * 0.42, cabL = L * 0.3, cabH = D * 0.48, cabX = L * 0.04;
  box(L, low, W, shell, 0, base + low / 2); box(cabL, cabH, W * 0.94, shell, cabX, base + low + cabH / 2);
  const rearX = (cabX - cabL / 2 - L / 2) / 2;
  return {group: g, anchors: {roof: [cabX, base + low + cabH, 0], bed: [rearX, base + low, 0], grille: [L / 2 + 0.6, base + low * 0.55, 0], front: [L / 2 + 2, railY, 0], rollbar: [cabX - cabL / 2 - D * 0.1, base + low + cabH * 0.9, 0], half: track / 2}};
}
function truckKey() {
  const M = TRUCKS[state.truck] || {}, k = M.base || state.truck;
  if (MODELS[k]) return k;
  return M.wheelbase && M.tire ? 'g:' + M.wheelbase + ':' + M.tire + ':' + (M.track || 0) : '';
}
function truckBuilder() {   // used by the library's truck view and by the Workshop
  const k = truckKey(), M = TRUCKS[state.truck] || {};
  if (!k) return null;
  return MODELS[k] ? MODELS[k] : T => buildGeneric(T, M).group;
}
function truckDims() {   // numbers on file for the picked truck, for filling in a design
  const M = TRUCKS[state.truck] || {}, B = TRUCKS[M.base] || M, d = Object.assign({}, B.dims || {});
  if (M.mine) { const ms = M.mine.measurements || {}; for (const k in ms) if (+ms[k] > 0) d[k] = +ms[k]; }
  return d;
}

/* ---------- the 3D stage ---------- */
function stage() {
  if (WS.three) return WS.three;
  const T = window.THREE, canvas = $('wsCanvas');
  if (!T || !canvas || WS.noGL) return null;
  let R;
  try { R = new T.WebGLRenderer({canvas, antialias: true, alpha: true}); } catch (e) { WS.noGL = true; return null; }
  const scene = new T.Scene(), cam = new T.PerspectiveCamera(34, 1.5, 1, 20000);
  scene.add(new T.HemisphereLight(0xffffff, 0x5a606a, 1.0));
  const sun = new T.DirectionalLight(0xffffff, 0.8); sun.position.set(300, 600, 400); scene.add(sun);
  const bed = new T.Group(), part = new T.Group(), truck = new T.Group();
  part.matrixAutoUpdate = false;
  const plate = new T.Mesh(new T.BoxGeometry(BED, 2, BED), new T.MeshStandardMaterial({color: 0x8d96a3, transparent: true, opacity: .22, roughness: .9})); plate.position.y = -1.05; bed.add(plate);
  const grid = new T.GridHelper(BED, 8, 0x7f8894, 0x7f8894); grid.material.transparent = true; grid.material.opacity = .45; bed.add(grid);
  scene.add(bed, part, truck);
  const s = WS.three = {T, R, scene, cam, bed, part, truck, canvas, target: new T.Vector3(), radius: 150, key: ''};
  // orbit: one finger turns and tilts, two fingers or the wheel zoom
  const ptr = new Map(); let pinch = 0;
  canvas.addEventListener('pointerdown', e => { ptr.set(e.pointerId, [e.clientX, e.clientY]); canvas.setPointerCapture(e.pointerId); });
  canvas.addEventListener('pointermove', e => {
    const p = ptr.get(e.pointerId); if (!p) return;
    if (ptr.size === 1) { WS.az -= (e.clientX - p[0]) * 0.01; WS.el = Math.max(-0.2, Math.min(1.5, WS.el + (e.clientY - p[1]) * 0.008)); }
    ptr.set(e.pointerId, [e.clientX, e.clientY]);
    if (ptr.size === 2) { const a = [...ptr.values()], d = Math.hypot(a[0][0] - a[1][0], a[0][1] - a[1][1]); if (pinch) WS.zoom = Math.max(0.4, Math.min(4, WS.zoom * pinch / d)); pinch = d; }
    paint();
  });
  const up = e => { ptr.delete(e.pointerId); pinch = 0; };
  canvas.addEventListener('pointerup', up); canvas.addEventListener('pointercancel', up);
  canvas.addEventListener('wheel', e => { e.preventDefault(); WS.zoom = Math.max(0.4, Math.min(4, WS.zoom * (e.deltaY > 0 ? 1.1 : 0.9))); paint(); }, {passive: false});
  addEventListener('resize', paint);
  return s;
}
let painting = 0;
function paint() {
  if (painting) return;
  painting = requestAnimationFrame(() => {
    painting = 0;
    const s = WS.three; if (!s) return;
    const w = s.canvas.clientWidth, h = s.canvas.clientHeight; if (!w || !h) return;
    const pr = Math.min(devicePixelRatio || 1, 2);
    if (s.canvas.width !== Math.round(w * pr) || s.canvas.height !== Math.round(h * pr)) { s.R.setPixelRatio(pr); s.R.setSize(w, h, false); s.cam.aspect = w / h; s.cam.updateProjectionMatrix(); }
    const d = s.radius * (w / h < 1 ? 3.6 : 2.7) * WS.zoom, ce = Math.cos(WS.el);
    s.cam.position.set(s.target.x + Math.cos(WS.az) * ce * d, s.target.y + Math.sin(WS.el) * d, s.target.z + Math.sin(WS.az) * ce * d);
    s.cam.lookAt(s.target); s.R.render(s.scene, s.cam);
  });
}
const BASIS = {   // where print X, Y and Z point once the part is on the truck (truck: x forward, y up, z across)
  flat: [[1, 0, 0], [0, 0, -1], [0, 1, 0]], face: [[0, 0, -1], [0, 1, 0], [1, 0, 0]], bumper: [[0, 0, -1], [-1, 0, 0], [0, 1, 0]]
};
function show(mesh, opt) {   // mesh: {verts, tris} in print coordinates, sitting on the bed
  const s = stage(); if (!s) return;
  const T = s.T;
  while (s.part.children.length) { const c = s.part.children[0]; s.part.remove(c); c.geometry.dispose(); }
  const geo = new T.BufferGeometry();
  geo.setAttribute('position', new T.BufferAttribute(mesh.verts, 3)); geo.setIndex(new T.BufferAttribute(mesh.tris, 1));
  s.part.add(new T.Mesh(geo, new T.MeshStandardMaterial({color: WS.color, flatShading: true, roughness: .55, metalness: .05, side: T.DoubleSide})));
  if (mesh.tris.length < 180000) s.part.add(new T.LineSegments(new T.EdgesGeometry(geo, 28), new T.LineBasicMaterial({color: 0x000000, transparent: true, opacity: .28})));
  const size = opt.size, onTruck = WS.view === 'truck';
  let basis = BASIS.flat, pos = [0, 0, 0], note = '';
  // the truck
  const key = onTruck ? truckKey() : '';
  if (key !== s.key) {
    while (s.truck.children.length) s.truck.remove(s.truck.children[0]);
    s.anchors = null;
    if (key) { if (MODELS[key]) { s.truck.add(MODELS[key](T)); s.anchors = ANCHORS[key] || null; } else { const g = buildGeneric(T, TRUCKS[state.truck]); s.truck.add(g.group); s.anchors = g.anchors; } }
    s.key = key;
  }
  s.bed.visible = !(onTruck && key); s.truck.visible = !!(onTruck && key);
  if (onTruck && key) {
    const A = s.anchors || {}, at = opt.mount && A[opt.mount];
    if (at) { basis = BASIS[opt.turn] || BASIS.flat; const a = opt.anchor || [0, 0, 0]; pos = [0, 1, 2].map(i => at[i] - (basis[0][i] * a[0] + basis[1][i] * a[1] + basis[2][i] * a[2])); note = MODELS[key] ? 'Shown where it mounts. Heights on this truck model are estimates.' : 'Shown on an estimated truck shape built from its wheelbase and tire size.'; }
    else { pos = [0, 0, -((A.half || 120) + size[1] / 2 + 30)]; note = 'Shown beside the truck for size.'; }
  } else { s.target.set(0, size[2] / 2, 0); s.radius = Math.max(30, Math.hypot(size[0], size[1], size[2]) / 2); }
  const m = new T.Matrix4().makeBasis(new T.Vector3(...basis[0]), new T.Vector3(...basis[1]), new T.Vector3(...basis[2])); m.setPosition(pos[0], pos[1], pos[2]);
  s.part.matrix.copy(m); s.part.updateMatrixWorld(true);
  if (onTruck && key) { const box = new T.Box3().setFromObject(s.truck).expandByObject(s.part); box.getCenter(s.target); s.radius = box.getSize(new T.Vector3()).length() / 2; }
  const cap = $('wsCap'); if (cap) cap.textContent = onTruck ? (key ? note : 'No model for this truck yet. It needs a wheelbase and a tire size.') : 'Drag to turn. Pinch or scroll to zoom. The grid is the P1S plate, 256 mm square.';
  paint();
}

/* ---------- design mode ---------- */
function wsPrefill(g, preset) {
  const d = truckDims(), p = Object.assign(RCGEN.defaults(g), preset || {}); WS.fromTruck = {};
  g.params.forEach(q => { if (!q.from) return; const k = typeof q.from === 'function' ? q.from(p) : q.from; if (d[k] > 0) { p[q.k] = Math.min(q.max, Math.max(q.min, d[k] - (q.trim || 0))); WS.fromTruck[q.k] = d[k]; } });
  return p;
}
function wsPick(id, keep, preset) {
  const g = RCGEN.byId(id) || RCGEN.GENS[0];
  WS.gen = g.id; WS.params = keep ? RCGEN.clean(g, keep) : RCGEN.clean(g, wsPrefill(g, preset)); WS.mode = 'design';
  if (!keep && g.mount && truckKey()) WS.view = 'truck'; else if (!g.mount) WS.view = 'part';
}
function paramForm(g) {
  const p = WS.params; let h = '', grp = '';
  g.params.forEach(q => {
    if (q.when && !q.when(p)) return;
    if (q.group && q.group !== grp) { grp = q.group; h += '<h4 class="pg">' + esc(grp) + '</h4>'; }
    const id = 'wp-' + q.k, from = WS.fromTruck[q.k];
    if (q.type === 'sel') h += '<div class="pf"><label for="' + id + '">' + esc(q.label) + '</label><select id="' + id + '" data-wp="' + q.k + '">' + q.options.map(o => '<option value="' + o[0] + '"' + (p[q.k] === o[0] ? ' selected' : '') + '>' + esc(o[1]) + '</option>').join('') + '</select></div>';
    else h += '<div class="pf"><label for="' + id + '">' + esc(q.label) + (COUNT.includes(q.k) ? '' : ' <span class="unit">mm</span>') + '</label><div class="pf-row">' +
      '<input type="range" aria-label="' + esc(q.label) + '" data-wp="' + q.k + '" min="' + q.min + '" max="' + q.max + '" step="' + q.step + '" value="' + p[q.k] + '">' +
      '<input type="number" id="' + id + '" data-wp="' + q.k + '" min="' + q.min + '" max="' + q.max + '" step="' + q.step + '" value="' + p[q.k] + '" inputmode="decimal"></div>' +
      (from ? '<span class="hint from">From the ' + esc(TRUCKS[state.truck].name) + ': ' + from + ' mm</span>' : (q.hint ? '<span class="hint">' + esc(q.hint) + '</span>' : '')) + '</div>';
  });
  return h;
}
function bedCheck(size) {
  const a = Math.max(size[0], size[1]), b = Math.min(size[0], size[1]);
  if (size[2] > BED) return ['bad', 'Too tall for the P1S at ' + mm(size[2]) + ' mm. Turn it or cut it in two.'];
  if (a <= BED && b <= BED) return ['good', 'Fits the P1S plate'];
  if ((a + b) / Math.SQRT2 <= BED) return ['wait', 'Longer than the plate at ' + mm(a) + ' mm. Lay it corner to corner.'];
  return ['bad', 'Too long for the P1S at ' + mm(a) + ' mm. Cut it in two in the "Fit a file" tab.'];
}
function statsHtml(size, volume, bodies, extra) {
  const bc = bedCheck(size);
  return '<div class="ws-stats"><span><b>' + size.map(mm).join(' × ') + '</b> mm</span><span>' + mm(volume / 1000) + ' cm³, about ' + Math.round(volume / 1000 * PLA) + ' g of PLA if solid</span>' +
    (bodies > 1 ? '<span>' + bodies + ' pieces in one file</span>' : '') + '<span class="st ' + bc[0] + '">' + bc[1] + '</span>' + (extra || '') + '</div>';
}
let wsTimer = 0;
function wsQueue() { clearTimeout(wsTimer); wsTimer = setTimeout(wsBuild, 90); }
async function wsBuild() {
  const out = $('wsOut'); if (!out) return;
  try {
    if (WS.mode === 'design') {
      const w = await loadWasm(), g = RCGEN.byId(WS.gen), r = RCGEN.run(w, g, WS.params);
      WS.res = {mesh: r, name: g.name, size: r.size}; WS.err = '';
      show(r, {size: r.size, mount: g.id === 'rack' ? r.p.spot : g.mount, turn: g.turn, anchor: r.anchor});
      const warn = (g.warn ? g.warn(r.p, truckDims()) : []);
      out.innerHTML = statsHtml(r.size, r.volume, r.bodies) + (warn.length ? '<ul class="warn">' + warn.map(x => '<li>' + esc(x) + '</li>').join('') + '</ul>' : '');
      $('wsNotes').innerHTML = g.notes(r.p).map(x => '<li>' + esc(x) + '</li>').join('');
    } else if (WS.file) {
      const o = WS.ops, r = fitBuild(o.cuts.length || o.holes.length ? await loadWasm() : null); WS.res = {mesh: r.mesh, name: WS.file.name.replace(/\.stl$/i, '') + ' fitted', size: r.a.size}; WS.err = '';
      show(r.mesh, {size: r.a.size});
      out.innerHTML = statsHtml(r.a.size, r.a.volume, 1, r.a.open ? '<span class="st wait">' + r.a.open + ' open edges</span>' : '');
    }
  } catch (e) { WS.err = e.message || 'That did not build.'; WS.res = null; out.innerHTML = '<p class="st bad">' + esc(WS.err) + '</p>'; }
  document.querySelectorAll('[data-act^="ws-save"],[data-act="ws-request"]').forEach(b => { b.disabled = !WS.res; });
}

/* ---------- fit mode ---------- */
const AX = ['X', 'Y', 'Z'];
function newOps(scale) { return {turns: [], scale: scale || 100, keepZ: false, mir: [false, false, false], cuts: [], holes: []}; }
function fitBuild(w) {
  const X = RCMESH, o = WS.ops; let s = WS.file.soup;
  o.turns.forEach(a => { s = X.turn90(s, a); });
  const f = o.scale / 100; s = X.scale(s, [f, f, o.keepZ ? 1 : f]);
  o.mir.forEach((on, a) => { if (on) s = X.mirror(s, a); });
  if (s === WS.file.soup) s = new Float32Array(s);
  X.settle(s);
  let mesh = X.weld(s);
  if (o.cuts.length || o.holes.length) {
    let solid = X.toSolid(w, mesh); const junk = [solid];
    try {
      for (const c of o.cuts) { const bb = solid.boundingBox(), at = bb.min[c.axis] + c.at, n = [0, 0, 0]; n[c.axis] = c.keep === 'high' ? 1 : -1; solid = solid.trimByPlane(n, c.keep === 'high' ? at : -at); junk.push(solid); }
      for (const h of o.holes) { const cyl = w.Manifold.cylinder(4000, h.d / 2, h.d / 2, 48, true), mv = cyl.translate([h.x, h.y, 0]); solid = solid.subtract(mv); junk.push(cyl, mv, solid); }
      if (solid.isEmpty()) throw new Error('Those cuts leave nothing. Remove one.');
      mesh = X.fromSolid(solid); X.settle(mesh.verts);
    } finally { junk.forEach(j => { try { j.delete(); } catch (e) {} }); }
  }
  return {mesh, a: X.analyze(mesh)};
}
async function fitLoad(file) {
  if (!file) return;
  try {
    if (file.size > 80 * 1048576) throw new Error('That file is over 80 MB. Simplify it first.');
    const soup = RCMESH.parseSTL(await file.arrayBuffer()), m = RCMESH.weld(soup), a = RCMESH.analyze(m);
    let solid = false, w = null;
    try { w = await loadWasm(); } catch (e) { solid = null; }          // null: the engine is not here, so we cannot tell
    if (w) try { const s = RCMESH.toSolid(w, m); solid = true; s.delete(); } catch (e) {}
    WS.file = {name: file.name, soup, a, solid}; WS.ops = newOps(WS.preset && WS.preset.scale); WS.preset = null; WS.view = 'part';
    drawWorkshop();
  } catch (e) { toast(e.message || 'That file did not open.', true); }
}
function fitPanel() {
  if (!WS.file) return '<div class="panel"><h3>Fit a file you already have</h3><p class="lead">Load an STL you downloaded. Scale it for another size of truck, mirror it for the other side, cut it to fit the plate, or add screw holes. The file stays on your device.</p>' +
    (WS.preset && WS.preset.scale ? '<p class="hint from">Ready to scale to ' + WS.preset.scale + '% for the ' + esc(TRUCKS[state.truck].name) + '.</p>' : '') +
    field('STL file', '<input type="file" accept=".stl" data-wsfile>') + '</div>';
  const f = WS.file, o = WS.ops, sz = WS.res ? WS.res.size : f.a.size, sc = TRUCKS[state.truck].scale;
  const ratios = sc ? [10, 18, 24, 16, 8].filter(x => x !== sc).map(x => [x, Math.round(x / sc * 100)]).filter(r => r[1] >= 20 && r[1] <= 400).slice(0, 3) : [];
  return '<div class="panel"><h3>' + esc(f.name) + '</h3><p class="hint">As loaded: ' + f.a.size.map(mm).join(' × ') + ' mm, ' + f.a.tris.toLocaleString() + ' triangles. ' +
      (f.solid ? 'It is a clean solid, so cutting and drilling are on.' : f.solid === null ? 'Cutting and drilling need the part builder, which did not load here. Scaling, mirroring and turning still work.' : 'It is not one clean solid' + (f.a.open ? ' (' + f.a.open + ' open edges)' : '') + ', so cutting and drilling are off. Scaling, mirroring and turning still work.') + '</p>' +
    '<h4 class="pg">Scale</h4><div class="pf"><label for="fs">Size <span class="unit">%</span></label><div class="pf-row"><input type="range" aria-label="Size" data-fit="scale" min="10" max="400" step="1" value="' + o.scale + '"><input id="fs" type="number" data-fit="scale" min="5" max="1000" step="0.1" value="' + o.scale + '" inputmode="decimal"></div></div>' +
    (ratios.length ? '<div class="swatches">' + ratios.map(r => '<button type="button" data-act="fit-ratio" data-v="' + r[1] + '">Made for 1/' + r[0] + ': ' + r[1] + '%</button>').join('') + '</div>' : '') +
    '<label class="check"><input type="checkbox" data-fit="keepZ"' + (o.keepZ ? ' checked' : '') + '> Keep the thickness. Scale width and length only.</label>' +
    '<div class="row">' + field('Make this side', '<select data-fit="toAxis"><option value="0">Width (X)</option><option value="1">Length (Y)</option><option value="2">Height (Z)</option></select>') + field('this many mm', '<input type="number" data-fit="toMm" min="1" max="2000" step="0.1" placeholder="' + mm(sz[0]) + '" inputmode="decimal">') + '</div>' +
    '<div class="actions"><button type="button" class="btn small" data-act="fit-tosize">Scale to that size</button></div>' +
    '<h4 class="pg">Mirror and turn</h4><div class="swatches">' + AX.map((a, i) => '<button type="button" data-act="fit-mir" data-v="' + i + '" aria-pressed="' + o.mir[i] + '">Mirror ' + ['left to right', 'front to back', 'top to bottom'][i] + '</button>').join('') + '</div>' +
    '<div class="swatches">' + AX.map((a, i) => '<button type="button" data-act="fit-turn" data-v="' + i + '">Turn 90° about ' + a + '</button>').join('') + '</div>' +
    (f.solid ? '<h4 class="pg">Cut</h4><div class="row">' + field('Cut across', '<select data-fit="cutAxis"><option value="0">Width (X)</option><option value="1">Length (Y)</option><option value="2">Height (Z)</option></select>') +
        field('mm from the low end', '<input type="number" data-fit="cutAt" min="0.5" step="0.5" value="' + mm(sz[0] / 2) + '" inputmode="decimal">') + field('Keep', '<select data-fit="cutKeep"><option value="low">The low end</option><option value="high">The high end</option></select>') + '</div>' +
      '<div class="actions"><button type="button" class="btn small" data-act="fit-cut">Add cut</button></div>' +
      '<h4 class="pg">Screw holes</h4><p class="hint">Holes go straight down through the part. Positions are measured from its center.</p><div class="row">' + field('Across (X) mm', '<input type="number" data-fit="hx" step="0.5" value="0" inputmode="decimal">') + field('Front to back (Y) mm', '<input type="number" data-fit="hy" step="0.5" value="0" inputmode="decimal">') + field('Hole diameter mm', '<input type="number" data-fit="hd" min="0.5" max="60" step="0.1" value="3.2" inputmode="decimal">') + '</div>' +
      '<div class="actions"><button type="button" class="btn small" data-act="fit-hole">Add hole</button></div>' : '') +
    ((o.turns.length || o.cuts.length || o.holes.length) ? '<h4 class="pg">Changes so far</h4><ul class="oplist">' +
      o.turns.map((a, i) => '<li>Turned 90° about ' + AX[a] + '<button type="button" class="linkbtn" data-act="fit-undo" data-k="turns" data-i="' + i + '">remove</button></li>').join('') +
      o.cuts.map((c, i) => '<li>Cut across ' + AX[c.axis] + ' at ' + mm(c.at) + ' mm, kept the ' + c.keep + ' end<button type="button" class="linkbtn" data-act="fit-undo" data-k="cuts" data-i="' + i + '">remove</button></li>').join('') +
      o.holes.map((x, i) => '<li>' + mm(x.d) + ' mm hole at ' + mm(x.x) + ', ' + mm(x.y) + '<button type="button" class="linkbtn" data-act="fit-undo" data-k="holes" data-i="' + i + '">remove</button></li>').join('') + '</ul>' : '') +
    '<div class="actions"><button type="button" class="btn small" data-act="fit-reset">Start over</button><button type="button" class="btn small" data-act="fit-close">Load another file</button></div></div>';
}

/* ---------- view ---------- */
function drawWorkshop() {
  const v = $('view-workshop'); if (!v) return;
  if (!window.THREE || !window.RCGEN) { v.innerHTML = '<h2>Workshop</h2><p class="lead">The 3D tools did not load. Check your connection and reload.</p>'; return; }
  if (!WS.params || !RCGEN.byId(WS.gen) || !Object.keys(WS.params).length) { const mode = WS.mode, view = WS.view; wsPick(WS.gen); WS.mode = mode; if (mode === 'fit') WS.view = view; }
  const g = RCGEN.byId(WS.gen), design = WS.mode === 'design', saved = wsSaved();
  v.innerHTML = '<h2>Workshop</h2><p class="lead">Make a part from your truck\'s measurements, or refit a file you already have. Everything is built on your device, and each file comes out as one clean solid.</p>' +
    '<div class="seg" role="tablist"><button type="button" role="tab" aria-selected="' + design + '" aria-checked="' + design + '" data-act="ws-mode" data-v="design">Design a part</button><button type="button" role="tab" aria-selected="' + !design + '" aria-checked="' + !design + '" data-act="ws-mode" data-v="fit">Fit a file</button></div>' +
    '<div class="ws"><div class="ws-canvas" id="wsSlot"></div><div class="ws-info">' +
      '<div class="ws-bar"><div class="seg small"><button type="button" data-act="ws-view" data-v="part" aria-checked="' + (WS.view === 'part') + '">On the plate</button><button type="button" data-act="ws-view" data-v="truck" aria-checked="' + (WS.view === 'truck') + '">On the truck</button></div>' +
      '<div class="dots" role="group" aria-label="Preview color">' + COLORS.map(c => '<button type="button" class="dot" style="background:' + c[0] + '" title="' + c[1] + '" aria-label="' + c[1] + '" aria-pressed="' + (WS.color === c[0]) + '" data-act="ws-color" data-v="' + c[0] + '"></button>').join('') + '</div></div>' +
      '<p class="cap" id="wsCap"></p><div id="wsOut"></div>' +
      '<div class="actions"><button type="button" class="btn primary" data-act="ws-save-3mf" disabled>Download 3MF</button><button type="button" class="btn" data-act="ws-save-stl" disabled>Download STL</button>' +
      (design ? '<button type="button" class="btn" data-act="ws-request" disabled>Request this print</button><button type="button" class="btn" data-act="ws-keep">Save design</button>' : '') + '</div></div>' +
    '<div class="ws-panel">' + (design
      ? '<div class="tpl" role="listbox" aria-label="Part templates">' + RCGEN.GENS.map(x => '<button type="button" role="option" aria-selected="' + (x.id === g.id) + '" data-act="ws-gen" data-v="' + x.id + '">' + esc(x.name) + '</button>').join('') + '</div>' +
        '<div class="panel"><h3>' + esc(g.name) + '</h3><p class="hint">' + esc(g.blurb) + '</p><p class="hint">Sized for <b>' + esc(TRUCKS[state.truck].name) + '</b>. <button type="button" class="linkbtn inline" data-act="pick-open">Change truck</button></p>' +
        '<div id="wsForm">' + paramForm(g) + '</div><div class="actions"><button type="button" class="btn small" data-act="ws-reset">Reset to the truck\'s numbers</button></div>' +
        '<h4 class="pg">Printing it</h4><ul class="tips" id="wsNotes"></ul></div>' +
        (saved.length ? '<div class="panel"><h3>Saved designs</h3><ul class="oplist">' + saved.map((d, i) => '<li><button type="button" class="linkbtn" data-act="ws-open" data-i="' + i + '">' + esc(d.name) + '</button><button type="button" class="linkbtn" data-act="ws-drop" data-i="' + i + '">remove</button></li>').join('') + '</ul><p class="hint">Saved on this device.</p></div>' : '')
      : fitPanel()) + '</div></div>';
  let cv = WS.three && WS.three.canvas;
  if (!cv) { cv = document.createElement('canvas'); cv.id = 'wsCanvas'; cv.setAttribute('role', 'img'); cv.setAttribute('aria-label', '3D preview of the part'); }
  $('wsSlot').appendChild(cv);
  if (design || WS.file) wsBuild(); else { const s = stage(); if (s) { while (s.part.children.length) s.part.remove(s.part.children[0]); s.bed.visible = true; s.truck.visible = false; s.target.set(0, 20, 0); s.radius = 150; paint(); } $('wsCap').textContent = 'Load a file to see it here on the P1S plate.'; }
}
function wsSaved() { try { return JSON.parse(localStorage.getItem('rcpl-designs') || '[]'); } catch (e) { return []; } }
function wsShareUrl() { return location.origin + location.pathname + '?g=' + WS.gen + '&p=' + encodeURIComponent(JSON.stringify(WS.params)) + '#workshop'; }
function wsSummary() { const g = RCGEN.byId(WS.gen), p = WS.params; return g.params.filter(q => !q.when || q.when(p)).map(q => q.label + ': ' + (q.type === 'sel' ? (q.options.find(o => o[0] === p[q.k]) || ['', ''])[1] : p[q.k])).join('; '); }
async function saveFile(name, u8) {
  name = name.replace(/[^A-Za-z0-9 ._-]+/g, ' ').replace(/\s+/g, ' ').trim();
  const blob = new Blob([u8], {type: 'application/octet-stream'});
  if (window.claude && window.claude.use) {
    const dl = await Promise.race([window.claude.use('downloads').catch(() => null), new Promise(r => setTimeout(() => r(null), 5000))]);
    if (dl) { try { await dl.save({filename: name, data: blob}); toast('Saved ' + name); } catch (e) { if (e && e.code !== 'declined') toast('This view cannot save files. Open the page in a browser on a computer.', true); } return; }
    if (CFG.preview) { toast('This view cannot save files. Downloads work on the live site.', true); return; }
  }
  const a = document.createElement('a'); a.href = URL.createObjectURL(blob); a.download = name; document.body.appendChild(a); a.click(); a.remove();
  setTimeout(() => URL.revokeObjectURL(a.href), 8000); toast('Saved ' + name);
}
const WSACT = {
  'ws-mode': b => { WS.mode = b.dataset.v; WS.res = null; if (WS.mode === 'fit' && !WS.file) WS.view = 'part'; drawWorkshop(); },
  'ws-gen': b => { wsPick(b.dataset.v); drawWorkshop(); },
  'ws-view': b => { WS.view = b.dataset.v; b.parentNode.querySelectorAll('button').forEach(x => x.setAttribute('aria-checked', String(x === b))); wsBuild(); },
  'ws-color': b => { WS.color = b.dataset.v; b.parentNode.querySelectorAll('button').forEach(x => x.setAttribute('aria-pressed', String(x === b))); const s = WS.three; if (s && s.part.children[0]) { s.part.children[0].material.color.set(WS.color); paint(); } },
  'ws-reset': () => { wsPick(WS.gen); drawWorkshop(); },
  'ws-save-3mf': () => WS.res && saveFile(WS.res.name + '.3mf', RCMESH.write3MF(WS.res.mesh, WS.res.name)),
  'ws-save-stl': () => WS.res && saveFile(WS.res.name + '.stl', RCMESH.writeSTL(WS.res.mesh, WS.res.name)),
  'ws-keep': () => { const g = RCGEN.byId(WS.gen), list = wsSaved(); list.unshift({gen: g.id, name: g.name + (WS.res ? ', ' + WS.res.size.map(x => Math.round(x)).join(' × ') + ' mm' : ''), params: WS.params}); try { localStorage.setItem('rcpl-designs', JSON.stringify(list.slice(0, 30))); toast('Design saved on this device'); } catch (e) { toast('This browser would not save it.', true); } drawWorkshop(); },
  'ws-open': b => { const d = wsSaved()[+b.dataset.i]; if (d) { wsPick(d.gen, d.params); drawWorkshop(); } },
  'ws-drop': b => { const list = wsSaved(); list.splice(+b.dataset.i, 1); try { localStorage.setItem('rcpl-designs', JSON.stringify(list)); } catch (e) {} drawWorkshop(); },
  'ws-request': () => {
    if (!WS.res || !need()) return;
    const g = RCGEN.byId(WS.gen), cur = (TRUCKS[state.truck] || {}).mine;
    openDlg('<h3 id="dlgTitle">Request this print</h3><p class="lead">' + esc(g.name) + ', ' + WS.res.size.map(mm).join(' × ') + ' mm</p><form data-form="design-request">' +
      field('For which truck', '<select name="truck_id">' + truckOptions(cur && cur.id) + '</select>') + colorFields() +
      field('How many', '<input name="quantity" type="number" min="1" max="10" value="1" inputmode="numeric">') + field('Anything else', '<textarea name="notes" maxlength="400"></textarea>') +
      '<div class="actions"><button class="btn primary">Send request</button><button type="button" class="btn" data-act="close-dlg">Cancel</button></div></form>');
  },
  'fit-ratio': b => { WS.ops.scale = +b.dataset.v; drawWorkshop(); },
  'fit-tosize': () => { const a = +document.querySelector('[data-fit="toAxis"]').value, t = parseFloat(document.querySelector('[data-fit="toMm"]').value), now = WS.res && WS.res.size[a]; if (!(t > 0) || !now) return toast('Type the size you want in mm.', true); WS.ops.scale = Math.round(WS.ops.scale * t / now * 100) / 100; drawWorkshop(); },
  'fit-mir': b => { WS.ops.mir[+b.dataset.v] = !WS.ops.mir[+b.dataset.v]; drawWorkshop(); },
  'fit-turn': b => { WS.ops.turns.push(+b.dataset.v); drawWorkshop(); },
  'fit-cut': () => { const g = k => document.querySelector('[data-fit="' + k + '"]').value, axis = +g('cutAxis'), at = parseFloat(g('cutAt')), size = WS.res ? WS.res.size[axis] : 0; if (!(at > 0) || at >= size) return toast('Pick a spot inside the part: between 0 and ' + mm(size) + ' mm.', true); WS.ops.cuts.push({axis, at, keep: g('cutKeep')}); drawWorkshop(); },
  'fit-hole': () => { const g = k => parseFloat(document.querySelector('[data-fit="' + k + '"]').value), d = g('hd'); if (!(d > 0)) return toast('Type a hole diameter.', true); WS.ops.holes.push({x: g('hx') || 0, y: g('hy') || 0, d}); drawWorkshop(); },
  'fit-undo': b => { WS.ops[b.dataset.k].splice(+b.dataset.i, 1); drawWorkshop(); },
  'fit-reset': () => { WS.ops = newOps(); drawWorkshop(); },
  'fit-close': () => { WS.file = null; WS.ops = null; WS.res = null; drawWorkshop(); }
};
function wsInput(t) {   // called from app.js for input and change events inside the Workshop
  if (t.dataset.wp) {
    const g = RCGEN.byId(WS.gen), q = g.params.find(x => x.k === t.dataset.wp);
    if (q.type === 'sel') { WS.params[q.k] = t.value; if (g.params.some(x => typeof x.from === 'function')) { const keep = WS.params, fresh = wsPrefill(g, {[q.k]: t.value}); g.params.forEach(x => { if (typeof x.from !== 'function') fresh[x.k] = keep[x.k]; }); WS.params = fresh; } $('wsForm').innerHTML = paramForm(g); }
    else { const n = parseFloat(t.value); if (!isFinite(n)) return; WS.params[q.k] = Math.min(q.max, Math.max(q.min, n)); delete WS.fromTruck[q.k];
      t.closest('.pf').querySelectorAll('[data-wp]').forEach(x => { if (x !== t) x.value = WS.params[q.k]; }); const h = t.closest('.pf').querySelector('.from'); if (h) h.remove(); }
    wsQueue(); return true;
  }
  if (t.dataset.fit === 'scale') { const n = parseFloat(t.value); if (n > 0) { WS.ops.scale = n; document.querySelectorAll('[data-fit="scale"]').forEach(x => { if (x !== t) x.value = n; }); wsQueue(); } return true; }
  if (t.dataset.fit === 'keepZ') { WS.ops.keepZ = t.checked; wsQueue(); return true; }
  if (t.matches('[data-wsfile]')) { fitLoad(t.files[0]); return true; }
  return false;
}
