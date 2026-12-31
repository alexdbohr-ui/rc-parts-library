'use strict';
/* Truck shapes. One reusable 3D stand-in per model, built from its numbers and a body style, so everyone who
   picks the same model sees the same truck. Where a model has no numbers on file yet, the shape uses sizes
   typical for that type of truck at its scale, and the page says so. */
const TYP = {   // typical 1/10 sizes in mm: wheelbase, tire, width over tires, overall length, overall height
  pickup:  {wheelbase: 313, tire: 118, track: 249, len: 500, height: 245},
  suv:     {wheelbase: 313, tire: 118, track: 249, len: 500, height: 250},
  jeep:    {wheelbase: 313, tire: 118, track: 249, len: 470, height: 250},
  monster: {wheelbase: 285, tire: 135, track: 335, len: 480, height: 235},
  sct:     {wheelbase: 325, tire: 110, track: 296, len: 568, height: 193},
  truggy:  {wheelbase: 290, tire: 118, track: 315, len: 445, height: 180},
  buggy:   {wheelbase: 285, tire: 88,  track: 250, len: 410, height: 150}
};
const STYLE_NAME = {pickup: 'pickup crawler', suv: 'wagon crawler', jeep: 'open-top crawler', monster: 'monster truck', sct: 'short course truck', truggy: 'stadium truck', buggy: 'buggy'};
/* Side profiles. x runs from the rear (-0.5) to the nose (0.5) of the body, y from the sill (0) to the roof (1).
   sill: body bottom as a share of tire height. bodyK: body width as a share of the width over the tires. */
const PROFILE = {
  pickup:  {sill: .62, bodyK: .9,  cab: [-.11, .13], deck: .5,
            body: [[-.5, 0], [-.5, .5], [-.13, .5], [-.11, 1], [.13, 1], [.22, .56], [.5, .5], [.5, 0]],
            glass: [[-.1, .6], [-.095, .94], [.12, .94], [.195, .6]]},
  suv:     {sill: .62, bodyK: .9,  cab: [-.47, .13], deck: 1,
            body: [[-.5, 0], [-.5, .58], [-.47, 1], [.13, 1], [.22, .56], [.5, .5], [.5, 0]],
            glass: [[-.46, .62], [-.445, .94], [.12, .94], [.195, .62]]},
  jeep:    {sill: .62, bodyK: .88, cab: [-.48, .06], deck: 1,
            body: [[-.5, 0], [-.5, .6], [-.48, 1], [.06, 1], [.09, .58], [.5, .55], [.5, 0]],
            glass: [[-.45, .66], [-.45, .94], [.05, .94], [.07, .66]]},
  monster: {sill: .8,  bodyK: .56, cab: [-.11, .13], deck: .5,
            body: [[-.5, 0], [-.5, .5], [-.13, .5], [-.11, 1], [.13, 1], [.22, .56], [.5, .5], [.5, 0]],
            glass: [[-.1, .6], [-.095, .94], [.12, .94], [.195, .6]]},
  sct:     {sill: .45, bodyK: .98, cab: [-.1, .1], deck: .52,
            body: [[-.5, .05], [-.5, .5], [-.16, .56], [-.1, 1], [.1, 1], [.2, .56], [.5, .4], [.5, .05]],
            glass: [[-.09, .62], [-.085, .93], [.09, .93], [.175, .62]]},
  truggy:  {sill: .7,  bodyK: .5,  cab: [-.08, .1], deck: .47,
            body: [[-.5, .1], [-.5, .45], [-.15, .5], [-.08, 1], [.1, 1], [.22, .5], [.5, .3], [.5, .1]],
            glass: [[-.07, .58], [-.065, .93], [.09, .93], [.19, .56]]},
  buggy:   {sill: .5,  bodyK: .42, cab: [-.02, .12], deck: .45, wing: true,
            body: [[-.45, .1], [-.4, .4], [-.1, .5], [-.02, 1], [.12, 1], [.3, .45], [.5, .2], [.5, .1]],
            glass: [[0, .6], [.005, .92], [.11, .92], [.24, .55]]}
};
const PAINT = [0xb8442f, 0x2f6fb0, 0x4d7c4a, 0xd28a1e, 0x5b5f6b, 0x8b3f8f, 0x1f8a8a, 0xc9c2b2];

function shapeOf(M) {   // every number the drawing needs, and whether they are this model's own or typical ones
  M = M || {};
  const B = (M.base && TRUCKS[M.base]) || M, ms = (M.mine && M.mine.measurements) || {};
  const style = PROFILE[B.style] ? B.style : (B.group === 'basher' ? 'monster' : 'pickup'), t = TYP[style], P = PROFILE[style];
  const k = 10 / (B.scale || M.scale || 10), num = (...v) => { for (const x of v) if (+x > 0) return +x; return 0; };
  const wb = num(ms.wheelbase, B.wheelbase), tire = num(ms.tire, B.tire), own = !!wb;   // a wheelbase on file is enough to call the size this model's own
  const wheelbase = wb || Math.round(t.wheelbase * k), r = wheelbase / t.wheelbase;
  let hash = 0; for (const ch of String(B.name || M.name || style)) hash = (hash * 31 + ch.charCodeAt(0)) >>> 0;
  const o = {style, typical: !own, wheelbase, tire: tire || Math.round(t.tire * r),
    track: num(ms.width, B.track) || Math.round(t.track * r), len: num(B.len) || Math.round(t.len * r), height: num(B.height) || Math.round(t.height * r),
    color: typeof B.color === 'number' ? B.color : PAINT[hash % PAINT.length]};
  o.bodyW = num(ms.body_w, B.dims && B.dims.body_w) || Math.round(o.track * P.bodyK);
  if (+ms.body_len > 0) o.bodyLen = +ms.body_len;
  o.key = [style, o.wheelbase, o.tire, o.track, o.len, o.height, o.bodyW, o.bodyLen || 0, o.color].join(':');
  return o;
}
function shapeNote(M) {   // one honest line about where the drawing's numbers come from
  const B = (M.base && TRUCKS[M.base]) || M, o = shapeOf(M);
  if (typeof MODELS !== 'undefined' && MODELS[M.base || '']) return '';
  if (!o.typical) return 'Drawn from ' + (M.mine && (M.mine.measurements || {}).wheelbase ? 'your measurements' : 'published sizes') + '. The body shape is a stand-in.';
  return 'Drawn at a typical size for a 1/' + (B.scale || M.scale || 10) + ' ' + STYLE_NAME[o.style] + '. This model\'s own numbers are not on file yet.';
}
function buildStyled(T, o) {   // returns the group and where parts can go on it
  const g = new T.Group(), P = PROFILE[o.style] || PROFILE.pickup, WB = o.wheelbase, D = o.tire, W = o.track;
  const TW = Math.min(D * 0.42, W * 0.24), hz = W / 2 - TW / 2;
  const mat = (c, x) => new T.MeshStandardMaterial(Object.assign({color: c, roughness: .7, metalness: .1}, x || {}));
  const rubber = mat(0x17191d, {roughness: .95}), rim = mat(0xc9ced6, {metalness: .3, roughness: .35}), dark = mat(0x2a2e35);
  const paint = mat(o.color, {roughness: .45, metalness: .15}), glass = mat(0x1b2530, {roughness: .2, metalness: .4});
  const cyl = (r, len, m, x, y, z) => { const c = new T.Mesh(new T.CylinderGeometry(r, r, len, 32), m); c.rotation.x = Math.PI / 2; c.position.set(x, y, z); g.add(c); };
  const box = (l, h, w, m, x, y, z) => { const b = new T.Mesh(new T.BoxGeometry(l, h, w), m); b.position.set(x, y, z || 0); g.add(b); return b; };
  for (const sx of [1, -1]) {
    for (const sz of [1, -1]) { cyl(D / 2, TW, rubber, sx * WB / 2, D / 2, sz * hz); cyl(D * 0.27, TW + 1, rim, sx * WB / 2, D / 2, sz * hz); }
    box(D * 0.16, D * 0.16, hz * 2, dark, sx * WB / 2, D / 2, 0);
  }
  const railY = D * 0.62, L = o.bodyLen || o.len * 0.94, sill = D * P.sill, top = Math.max(o.height, sill + D * 0.55), H = top - sill, BW = o.bodyW;
  for (const sz of [1, -1]) box(o.len * 0.9, D * 0.09, D * 0.07, dark, 0, railY, sz * Math.min(BW, W) * 0.2);
  box(D * 0.1, D * 0.14, Math.min(BW, W * 0.8), dark, o.len / 2 - D * 0.05, railY, 0);
  box(D * 0.1, D * 0.14, Math.min(BW, W * 0.8), dark, -o.len / 2 + D * 0.05, railY, 0);
  const ext = (pts, w, m) => {
    const s = new T.Shape(); pts.forEach((p, i) => { const x = p[0] * L, y = sill + p[1] * H; if (i) s.lineTo(x, y); else s.moveTo(x, y); });
    const geo = new T.ExtrudeGeometry(s, {depth: w, bevelEnabled: false}); geo.translate(0, 0, -w / 2);
    const m3 = new T.Mesh(geo, m); g.add(m3); return m3;
  };
  ext(P.body, BW, paint); ext(P.glass, BW * 1.012, glass);
  const lamp = mat(0xf4e9c1, {roughness: .3, emissive: 0x3a3524}), tail = mat(0xb3261e, {roughness: .4}), trim = mat(0x14161a, {roughness: .8});
  const nose = P.body[P.body.length - 2], noseTop = sill + nose[1] * H, noseX = nose[0] * L, lw = Math.max(BW * 0.14, 4), lh = Math.max(H * 0.09, 3);
  if (o.style !== 'buggy') {
    box(1.2, (noseTop - sill) * 0.34, BW * 0.5, trim, noseX + 0.4, sill + (noseTop - sill) * 0.62, 0);                       // grille
    for (const sz of [1, -1]) box(1.6, lh, lw, lamp, noseX + 0.5, sill + (noseTop - sill) * 0.64, sz * BW * 0.37);         // headlights
    const rear = P.body[1], rearX = P.body[0][0] * L, rearTop = sill + rear[1] * H;
    for (const sz of [1, -1]) box(1.6, lh * 1.2, lw * 0.6, tail, rearX - 0.5, sill + (rearTop - sill) * 0.7, sz * BW * 0.42);  // tail lights
  }
  if (P.deck < 1 && o.style !== 'buggy' && o.style !== 'truggy') {                                                         // open bed
    const x0 = P.body[0][0] * L, x1 = P.cab[0] * L - L * 0.02, bl = x1 - x0 - L * 0.03;
    box(bl, 1.5, BW * 0.86, trim, (x0 + x1) / 2, sill + P.deck * H + 0.3, 0);
  }
  if (BW >= W * 0.8) for (const sx of [1, -1]) for (const sz of [1, -1]) {                                                  // wheel arch flares where the body covers the tires
    const arch = new T.Mesh(new T.TorusGeometry(D * 0.56, D * 0.045, 8, 28, Math.PI), trim);
    arch.position.set(sx * WB / 2, D * 0.5, sz * (BW / 2 + 0.4)); g.add(arch);
  }
  for (const sx of [1, -1]) for (const sz of [1, -1]) {                                                                    // tire sidewall ring
    const ring = new T.Mesh(new T.TorusGeometry(D * 0.39, D * 0.035, 6, 28), rubber); ring.position.set(sx * WB / 2, D / 2, sz * (hz + TW / 2)); g.add(ring);
  }
  if (P.wing) { box(L * 0.16, H * 0.04, BW * 1.5, paint, -L * 0.42, sill + H * 0.95, 0); for (const sz of [1, -1]) box(L * 0.03, H * 0.5, BW * 0.06, dark, -L * 0.4, sill + H * 0.7, sz * BW * 0.4); }
  const cabX = (P.cab[0] + P.cab[1]) / 2 * L, deckY = sill + P.deck * H, bedX = P.deck < 1 ? (-.5 + P.cab[0]) / 2 * L : cabX;
  return {group: g, anchors: {roof: [cabX, top, 0], bed: [bedX, deckY, 0], grille: [L / 2 + 0.6, sill + H * 0.3, 0], front: [o.len / 2 + 2, railY, 0],
    rollbar: [P.cab[0] * L - D * 0.1, P.deck < 1 ? deckY + (top - deckY) * 0.85 : top, 0], half: Math.max(W, BW) / 2}};
}

/* ---------- the garage line-up: your trucks side by side at true scale ---------- */
const LINE = {ready: false, key: '', az: 0.9, raf: 0};
function lineupShow(keys) {
  const holder = $('lineHolder'), T = window.THREE;
  if (!holder || !T || !keys.length) return;
  if (!LINE.el) { LINE.el = document.createElement('canvas'); LINE.el.id = 'lineCanvas'; }   // one canvas, kept across redraws
  const canvas = LINE.el; holder.appendChild(canvas);
  try {
    if (LINE.canvas !== canvas) {
      LINE.canvas = canvas; LINE.key = '';
      LINE.renderer = new T.WebGLRenderer({canvas, antialias: true, alpha: true});
      LINE.scene = new T.Scene(); LINE.camera = new T.PerspectiveCamera(30, 2, 10, 20000);
      LINE.scene.add(new T.HemisphereLight(0xffffff, 0x50545c, 1.0));
      const sun = new T.DirectionalLight(0xffffff, 0.85); sun.position.set(400, 900, 600); LINE.scene.add(sun);
      LINE.row = new T.Group(); LINE.scene.add(LINE.row);
      let last = null;
      canvas.addEventListener('pointerdown', e => { last = e.clientX; canvas.setPointerCapture(e.pointerId); });
      canvas.addEventListener('pointermove', e => { if (last === null) return; LINE.az -= (e.clientX - last) * 0.008; last = e.clientX; lineFrame(); });
      const up = () => { last = null; }; canvas.addEventListener('pointerup', up); canvas.addEventListener('pointercancel', up);
      if (!LINE.resize) { LINE.resize = true; addEventListener('resize', () => lineFrame()); }
    }
    const key = keys.map(k => k + '=' + (typeof MODELS !== 'undefined' && MODELS[TRUCKS[k].base || k] ? 'm' : shapeOf(TRUCKS[k]).key)).join('|') + '#' + state.truck;
    if (key !== LINE.key) {
      while (LINE.row.children.length) LINE.row.remove(LINE.row.children[0]);
      let z = 0, maxLen = 0; const gap = 60, spots = [];
      keys.forEach(k => {
        const M = TRUCKS[k], mk = M.base || k, g = (typeof MODELS !== 'undefined' && MODELS[mk]) ? MODELS[mk](T) : buildStyled(T, shapeOf(M)).group;
        const bx = new T.Box3().setFromObject(g), sz = bx.getSize(new T.Vector3());
        g.position.set(0, 0, z + sz.z / 2 - (bx.min.z + sz.z / 2));
        if (k === state.truck) { const ring = new T.Mesh(new T.PlaneGeometry(sz.x * 1.12, sz.z * 1.15), new T.MeshBasicMaterial({color: 0x3b82f6, transparent: true, opacity: .2})); ring.rotation.x = -Math.PI / 2; ring.position.set((bx.min.x + bx.max.x) / 2, 0.5, z + sz.z / 2); LINE.row.add(ring); }
        LINE.row.add(g); spots.push(z + sz.z / 2); z += sz.z + gap; maxLen = Math.max(maxLen, sz.x, sz.y * 1.4);
      });
      const depth = z - gap; LINE.row.position.z = -depth / 2; LINE.span = Math.max(depth, maxLen); LINE.h = maxLen * 0.3; LINE.key = key;
    }
  } catch (e) { canvas.hidden = true; return; }
  lineFrame();
}
function lineFrame() {
  const c = LINE.canvas; if (!c || !LINE.renderer) return;
  const w = c.clientWidth, h = c.clientHeight; if (!w || !h) return;
  const pr = Math.min(devicePixelRatio || 1, 2);
  if (c.width !== Math.round(w * pr) || c.height !== Math.round(h * pr)) { LINE.renderer.setPixelRatio(pr); LINE.renderer.setSize(w, h, false); LINE.camera.aspect = w / h; LINE.camera.updateProjectionMatrix(); }
  const R = LINE.span * (w / h < 1.3 ? 3.1 : 1.25) + 260, el = 0.3;
  LINE.camera.position.set(Math.cos(LINE.az) * Math.cos(el) * R, LINE.h + Math.sin(el) * R, Math.sin(LINE.az) * Math.cos(el) * R);
  LINE.camera.lookAt(0, LINE.h, 0);
  LINE.renderer.render(LINE.scene, LINE.camera);
}
