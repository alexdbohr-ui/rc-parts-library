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
const paintOf = M => { const p = M && M.mine && M.mine.measurements && M.mine.measurements.paint; return /^#[0-9a-f]{6}$/i.test(p || '') ? parseInt(p.slice(1), 16) : null; };
const PAINT = [0xb8442f, 0x2f6fb0, 0x4d7c4a, 0xd28a1e, 0x5b5f6b, 0x8b3f8f, 0x1f8a8a, 0xc9c2b2];

/* Looks for specific models, drawn after looking at product photos for the body type and colors. No photo is copied:
   these are simplified shapes of ours, and everyone who picks the same model gets the same one. */
const LOOKS = {
  'enduro-trailwalker': {sill: .76, bodyK: .86, cab: [-.07, .16], deck: .52, color: 0x2f7fc4, chassis: 'ladder', extras: ['rollhoop', 'tubebumper', 'sliders'], rim: 0x2b2e34,
    body: [[-.5, 0], [-.5, .52], [-.07, .52], [-.07, 1], [.16, 1], [.21, .56], [.5, .54], [.5, 0]],
    glass: [[-.055, .6], [-.055, .93], [.15, .93], [.19, .6]]},
  maxx: {sill: .6, bodyK: .5, cab: [-.02, .12], deck: .7, color: 0x1f5fd0, chassis: 'tub', extras: ['wheelie'], rim: 0x2d6be0, accent: 0x2d6be0,
    body: [[-.5, .28], [-.5, .62], [-.3, .7], [-.12, .72], [-.02, 1], [.12, 1], [.3, .6], [.5, .38], [.5, .14], [-.3, .08]],
    glass: [[0, .74], [0, .94], [.11, .94], [.25, .66]]}
};
LOOKS.minimaxx = LOOKS.maxx; LOOKS['x-maxx'] = LOOKS.maxx;

function shapeOf(M) {   // every number the drawing needs, and whether they are this model's own or typical ones
  M = M || {};
  const B = (M.base && TRUCKS[M.base]) || M, ms = (M.mine && M.mine.measurements) || {};
  const slug = M.base || Object.keys(TRUCKS).find(k => TRUCKS[k] === B) || '', look = LOOKS[slug] || null;
  const style = PROFILE[B.style] ? B.style : (B.group === 'basher' ? 'monster' : 'pickup'), t = TYP[style], P = Object.assign({}, PROFILE[style], look || {});
  const k = 10 / (B.scale || M.scale || 10), num = (...v) => { for (const x of v) if (+x > 0) return +x; return 0; };
  const wb = num(ms.wheelbase, B.wheelbase), tire = num(ms.tire, B.tire), own = !!wb;   // a wheelbase on file is enough to call the size this model's own
  const wheelbase = wb || Math.round(t.wheelbase * k), r = wheelbase / t.wheelbase;
  let hash = 0; for (const ch of String(B.name || M.name || style)) hash = (hash * 31 + ch.charCodeAt(0)) >>> 0;
  const o = {style, look, typical: !own, wheelbase, tire: tire || Math.round(t.tire * r), crawler: B.group !== 'basher',
    track: num(ms.width, B.track) || Math.round(t.track * r), len: num(B.len) || Math.round(t.len * r), height: num(B.height) || Math.round(t.height * r),
    color: paintOf(M) != null ? paintOf(M) : (typeof B.color === 'number' ? B.color : (look && look.color != null ? look.color : PAINT[hash % PAINT.length]))};
  o.bodyW = num(ms.body_w, B.dims && B.dims.body_w) || Math.round(o.track * P.bodyK);
  if (+ms.body_len > 0) o.bodyLen = +ms.body_len;
  o.key = [style, slug && look ? slug : '', o.wheelbase, o.tire, o.track, o.len, o.height, o.bodyW, o.bodyLen || 0, o.color].join(':');
  return o;
}
function shapeNote(M) {   // one honest line about where the drawing's numbers come from
  const B = (M.base && TRUCKS[M.base]) || M, o = shapeOf(M);
  if (typeof MODELS !== 'undefined' && MODELS[M.base || '']) return '';
  if (!o.typical) return 'Drawn from ' + (M.mine && (M.mine.measurements || {}).wheelbase ? 'your measurements' : 'published sizes') + '. The body and chassis are simplified stand-ins.';
  return 'Drawn at a typical size for a 1/' + (B.scale || M.scale || 10) + ' ' + STYLE_NAME[o.style] + '. This model\'s own numbers are not on file yet.';
}
function buildStyled(T, o) {   // returns the group and where parts can go on it; the body is its own group so it can be lifted off
  const g = new T.Group(), body = new T.Group(); body.name = 'body'; g.add(body); g.userData.body = body;
  const P = Object.assign({}, PROFILE[o.style] || PROFILE.pickup, o.look || {}), WB = o.wheelbase, D = o.tire, W = o.track;
  const TW = Math.min(D * 0.42, W * 0.24), hz = W / 2 - TW / 2, extras = P.extras || [];
  const mat = (c, x) => new T.MeshStandardMaterial(Object.assign({color: c, roughness: .7, metalness: .1}, x || {}));
  const rubber = mat(0x17191d, {roughness: .95}), rim = mat(P.rim != null ? P.rim : 0xc9ced6, {metalness: .3, roughness: .35}), dark = mat(0x2a2e35), steel = mat(0x8b9099, {metalness: .5, roughness: .4});
  const paint = mat(o.color, {roughness: .45, metalness: .15}), glass = mat(0x1b2530, {roughness: .2, metalness: .4}), accent = mat(P.accent != null ? P.accent : 0x9aa0a8, {roughness: .4, metalness: .3});
  const lamp = mat(0xf4e9c1, {roughness: .3, emissive: 0x3a3524}), tail = mat(0xb3261e, {roughness: .4}), trim = mat(0x14161a, {roughness: .8});
  const cyl = (r, len, m, x, y, z, to) => { const c = new T.Mesh(new T.CylinderGeometry(r, r, len, 28), m); c.rotation.x = Math.PI / 2; c.position.set(x, y, z); (to || g).add(c); return c; };
  const box = (l, h, w, m, x, y, z, to) => { const b = new T.Mesh(new T.BoxGeometry(l, h, w), m); b.position.set(x, y, z || 0); (to || g).add(b); return b; };
  const tube = (a, b, r, m, to) => { const A = new T.Vector3(a[0], a[1], a[2]), B = new T.Vector3(b[0], b[1], b[2]), d = B.clone().sub(A);
    const c = new T.Mesh(new T.CylinderGeometry(r, r, d.length(), 12), m); c.position.copy(A.clone().add(B).multiplyScalar(.5)); c.quaternion.setFromUnitVectors(new T.Vector3(0, 1, 0), d.clone().normalize()); (to || g).add(c); return c; };
  const lug = new T.BoxGeometry(D * 0.1, D * 0.06, TW * 0.96);
  for (const sx of [1, -1]) for (const sz of [1, -1]) {
    const cx = sx * WB / 2, cz = sz * hz;
    cyl(D / 2 * 0.95, TW, rubber, cx, D / 2, cz); cyl(D * 0.27, TW + 1, rim, cx, D / 2, cz); cyl(D * 0.07, TW + 3, dark, cx, D / 2, cz);
    for (let i = 0; i < 14; i++) { const a = i / 14 * Math.PI * 2, m = new T.Mesh(lug, rubber); m.position.set(cx + Math.cos(a) * D * 0.48, D / 2 + Math.sin(a) * D * 0.48, cz); m.rotation.z = a - Math.PI / 2; g.add(m); }
    const ring = new T.Mesh(new T.TorusGeometry(D * 0.37, D * 0.035, 6, 28), rubber); ring.position.set(cx, D / 2, sz * (hz + TW / 2)); g.add(ring);
  }
  const railY = D * 0.62, L = o.bodyLen || o.len * 0.94, sill = D * P.sill, top = Math.max(o.height, sill + D * 0.55), H = top - sill, BW = o.bodyW;
  const chassis = P.chassis || (o.crawler ? 'ladder' : 'tub');
  if (chassis === 'ladder') {   // crawler: two rails, solid axles, links, shocks
    const rz = Math.min(BW, W) * 0.2;
    for (const sz of [1, -1]) box(o.len * 0.88, D * 0.1, D * 0.06, dark, 0, railY, sz * rz);
    for (const fx of [-.36, -.12, .12, .36]) box(D * 0.06, D * 0.08, rz * 2, dark, fx * o.len, railY, 0);
    for (const sx of [1, -1]) {
      tube([sx * WB / 2, D / 2, -hz], [sx * WB / 2, D / 2, hz], D * 0.07, dark);
      const diff = new T.Mesh(new T.SphereGeometry(D * 0.17, 16, 12), dark); diff.position.set(sx * WB / 2, D / 2, sx * D * 0.1); g.add(diff);
      for (const sz of [1, -1]) {
        tube([sx * WB / 2, D * 0.46, sz * rz * 1.5], [sx * WB * 0.1, railY - D * 0.06, sz * rz], D * 0.03, steel);                                  // lower link
        tube([sx * (WB / 2 - D * 0.04), D * 0.56, sz * rz * 1.7], [sx * (WB / 2 - D * 0.2), railY + D * 0.5, sz * rz * 1.15], D * 0.07, accent);     // shock
        box(D * 0.1, D * 0.5, D * 0.06, dark, sx * (WB / 2 - D * 0.2), railY + D * 0.26, sz * rz);                                                  // shock hoop
      }
    }
    box(D * 0.5, D * 0.3, rz * 1.5, mat(0x3a3d44), -WB * 0.04, railY + D * 0.02, 0);                                                                // gearbox
    const mot = new T.Mesh(new T.CylinderGeometry(D * 0.14, D * 0.14, D * 0.4, 20), steel); mot.rotation.z = Math.PI / 2; mot.position.set(WB * 0.1, railY + D * 0.12, rz * 0.3); g.add(mot);
    box(D * 0.9, D * 0.22, rz * 1.2, mat(0x24272c), -WB * 0.26, railY + D * 0.16, 0);                                                               // battery
  } else {                      // basher: tub chassis, arms, big shocks
    box(o.len * 0.78, D * 0.05, W * 0.3, dark, 0, D * 0.4, 0); box(o.len * 0.6, D * 0.14, W * 0.07, dark, 0, D * 0.48, 0);
    for (const sx of [1, -1]) {
      box(D * 0.28, D * 0.4, W * 0.2, mat(0x3a3d44), sx * WB / 2, D * 0.58, 0); box(D * 0.07, D * 0.5, W * 0.34, dark, sx * WB / 2, D * 0.9, 0);       // bulkhead and shock tower
      for (const sz of [1, -1]) {
        for (const dx of [-.11, .11]) tube([sx * WB / 2 + dx * D, D * 0.42, sz * W * 0.09], [sx * WB / 2, D * 0.46, sz * (hz - TW / 2)], D * 0.04, dark);   // arm
        tube([sx * WB / 2, D * 0.52, sz * (hz - TW * 0.75)], [sx * WB / 2, D * 1.1, sz * W * 0.13], D * 0.085, accent);                                 // shock
      }
    }
    tube([-o.len * 0.3, D * 0.5, 0], [o.len * 0.3, D * 0.5, 0], D * 0.035, steel);                                                                       // center shaft
    const mot = new T.Mesh(new T.CylinderGeometry(D * 0.17, D * 0.17, D * 0.5, 20), steel); mot.rotation.z = Math.PI / 2; mot.position.set(-WB * 0.08, D * 0.66, W * 0.07); g.add(mot);
    box(D * 1.0, D * 0.3, W * 0.12, mat(0x24272c), WB * 0.08, D * 0.6, -W * 0.09);                                                                       // battery
  }
  const bw = Math.min(BW, W * 0.8);
  if (extras.includes('tubebumper')) { for (const sz of [1, -1]) tube([o.len / 2 - D * 0.3, railY, sz * bw * 0.3], [o.len / 2, railY + D * 0.04, sz * bw * 0.42], D * 0.045, trim); tube([o.len / 2, railY + D * 0.04, -bw * 0.45], [o.len / 2, railY + D * 0.04, bw * 0.45], D * 0.05, trim); }
  else box(D * 0.1, D * 0.14, bw, dark, o.len / 2 - D * 0.05, railY, 0);
  box(D * 0.1, D * 0.14, bw, dark, -o.len / 2 + D * 0.05, railY, 0);
  if (extras.includes('sliders')) for (const sz of [1, -1]) tube([-WB / 2 + D * 0.62, sill - D * 0.04, sz * (BW / 2 + D * 0.03)], [WB / 2 - D * 0.62, sill - D * 0.04, sz * (BW / 2 + D * 0.03)], D * 0.035, trim);
  if (extras.includes('wheelie')) { for (const sz of [1, -1]) { tube([-o.len / 2 + D * 0.1, D * 0.45, sz * W * 0.07], [-o.len / 2 - D * 0.35, D * 0.14, sz * W * 0.07], D * 0.03, dark); cyl(D * 0.1, D * 0.1, dark, -o.len / 2 - D * 0.35, D * 0.14, sz * W * 0.1); } }

  const ext = (pts, w, m) => { const s = new T.Shape(); pts.forEach((p, i) => { const x = p[0] * L, y = sill + p[1] * H; if (i) s.lineTo(x, y); else s.moveTo(x, y); });
    const geo = new T.ExtrudeGeometry(s, {depth: w, bevelEnabled: false}); geo.translate(0, 0, -w / 2); const m3 = new T.Mesh(geo, m); body.add(m3); return m3; };
  ext(P.body, BW, paint); ext(P.glass, BW * 1.012, glass);
  const nose = P.body[P.body.length - 2], noseBot = sill + P.body[P.body.length - 1][1] * H, noseTop = sill + nose[1] * H, noseX = nose[0] * L, lw = Math.max(BW * 0.14, 4), lh = Math.max((noseTop - noseBot) * 0.2, 3);
  if (o.style !== 'buggy') {
    box(1.2, (noseTop - noseBot) * 0.36, BW * 0.5, trim, noseX + 0.4, noseBot + (noseTop - noseBot) * 0.62, 0, body);
    for (const sz of [1, -1]) box(1.6, lh, lw, lamp, noseX + 0.5, noseBot + (noseTop - noseBot) * 0.64, sz * BW * 0.37, body);
    const rearX = P.body[0][0] * L, rearBot = sill + P.body[0][1] * H, rearTop = sill + P.body[1][1] * H;
    for (const sz of [1, -1]) box(1.6, lh * 1.2, lw * 0.6, tail, rearX - 0.5, rearBot + (rearTop - rearBot) * 0.7, sz * BW * 0.42, body);
  }
  const cabX = (P.cab[0] + P.cab[1]) / 2 * L, deckY = sill + P.deck * H, bedX = P.deck < 1 ? (-.5 + P.cab[0]) / 2 * L : cabX;
  if (P.deck < 0.6 && o.style !== 'buggy' && o.style !== 'truggy') { const x0 = P.body[0][0] * L, x1 = P.cab[0] * L - L * 0.02; box(x1 - x0 - L * 0.03, 1.5, BW * 0.86, trim, (x0 + x1) / 2, deckY + 0.3, 0, body); }
  if (extras.includes('rollhoop')) { const hx = P.cab[0] * L - L * 0.04, hy = top - H * 0.04, hw = BW * 0.4;
    for (const sz of [1, -1]) { tube([hx, deckY, sz * hw], [hx, hy, sz * hw], D * 0.035, trim, body); tube([hx, hy, sz * hw], [hx - L * 0.2, deckY, sz * hw], D * 0.035, trim, body); }
    tube([hx, hy, -hw], [hx, hy, hw], D * 0.035, trim, body); for (const fz of [-.5, 0, .5]) cyl(D * 0.07, D * 0.05, lamp, hx + D * 0.03, hy + D * 0.09, fz * hw, body).rotation.set(0, 0, Math.PI / 2); }
  if (BW >= W * 0.8) for (const sx of [1, -1]) for (const sz of [1, -1]) { const arch = new T.Mesh(new T.TorusGeometry(D * 0.56, D * 0.045, 8, 28, Math.PI), trim); arch.position.set(sx * WB / 2, D * 0.5, sz * (BW / 2 + 0.4)); body.add(arch); }
  if (P.wing) { box(L * 0.16, H * 0.04, BW * 1.5, paint, -L * 0.42, sill + H * 0.95, 0, body); for (const sz of [1, -1]) box(L * 0.03, H * 0.5, BW * 0.06, dark, -L * 0.4, sill + H * 0.7, sz * BW * 0.4, body); }
  return {group: g, anchors: {roof: [cabX, top, 0], bed: [bedX, deckY, 0], grille: [L / 2 + 0.6, sill + H * 0.3, 0], front: [o.len / 2 + 2, railY, 0],
    rollbar: [P.cab[0] * L - D * 0.1, P.deck < 1 ? deckY + (top - deckY) * 0.85 : top, 0], half: Math.max(W, BW) / 2}};
}

/* ---------- garage backdrops: small scenes of our own, drawn as SVG ---------- */
const SCENE_ART = {
  shop: '<rect width="400" height="200" fill="#d7dbe1"/><rect y="112" width="400" height="88" fill="#aeb4bd"/><rect y="110" width="400" height="4" fill="#8b929c"/><rect x="30" y="24" width="110" height="62" rx="3" fill="#c9b48f"/><rect x="44" y="34" width="5" height="34" fill="#6b7280"/><rect x="58" y="34" width="5" height="26" fill="#6b7280"/><circle cx="82" cy="46" r="9" fill="none" stroke="#6b7280" stroke-width="4"/><rect x="100" y="34" width="24" height="6" fill="#b3402e"/><rect x="109" y="40" width="6" height="28" fill="#7a5a3a"/><rect x="250" y="20" width="120" height="92" fill="#eef0f3" stroke="#9aa1ab" stroke-width="2"/><path d="M250 38h120M250 56h120M250 74h120M250 92h120" stroke="#b6bcc5" stroke-width="2"/><rect x="160" y="60" width="70" height="4" fill="#7b828c"/><rect x="166" y="42" width="18" height="18" fill="#c9502f"/><rect x="190" y="48" width="14" height="12" fill="#2f6fb0"/><rect x="208" y="40" width="16" height="20" fill="#e0a526"/><path d="M0 150h400M133 112L80 200M266 112l53 88" stroke="#9ba2ac" stroke-width="1"/>',
  desert: '<defs><linearGradient id="s" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#7fb9e6"/><stop offset="1" stop-color="#f6dcae"/></linearGradient></defs><rect width="400" height="120" fill="url(#s)"/><circle cx="318" cy="42" r="18" fill="#fff3c4"/><path d="M0 112L40 70h60l28 42z" fill="#c07a48"/><path d="M230 112l30-54h70l40 54z" fill="#b56b3d"/><rect y="110" width="400" height="90" fill="#e2b574"/><path d="M0 140q100-22 200 0t200 0v60H0z" fill="#d7a560"/><path d="M168 112V78m0 14h-10V82m10 20h10V88" stroke="#3f7a4a" stroke-width="6" fill="none" stroke-linecap="round"/>',
  trail: '<rect width="400" height="200" fill="#cfe6d6"/><path d="M0 112L20 60l20 52 20-64 22 64 18-50 20 50 22-70 22 70 18-48 20 48 22-66 22 66 20-52 20 52 22-62 20 62 18-48 22 48 20-58 20 58z" fill="#5d8f69"/><path d="M0 112l30-78 30 78zm330 0l32-84 32 84z" fill="#2f5d3a"/><rect y="110" width="400" height="90" fill="#8a6b4a"/><path d="M0 128q100 14 200 0t200 0" stroke="#75583b" stroke-width="5" fill="none"/><path d="M0 164q100 16 200 0t200 0" stroke="#75583b" stroke-width="7" fill="none"/>',
  rocks: '<rect width="400" height="200" fill="#bcd3e6"/><path d="M0 112l50-40 40 14 30-30 60 56z" fill="#b0683f"/><path d="M240 112l40-52 50 20 70-10v42z" fill="#a55c36"/><rect y="110" width="400" height="90" fill="#9a8f84"/><path d="M20 150l18-22 30 4 12 26-24 14-28-6z" fill="#7d736a"/><path d="M300 170l22-28 36 8 10 28-30 14z" fill="#6f665e"/><path d="M180 126l14-10 20 6 4 12-22 6z" fill="#857a70"/>',
  track: '<defs><pattern id="c" width="32" height="8" patternUnits="userSpaceOnUse"><rect width="16" height="8" fill="#f2f2f2"/><rect x="16" width="16" height="8" fill="#d23a2e"/></pattern></defs><rect width="400" height="200" fill="#a9d1ee"/><rect x="40" y="46" width="200" height="50" fill="#5b6572"/><path d="M40 58h200M40 70h200M40 82h200" stroke="#8a95a3" stroke-width="3"/><rect x="40" y="38" width="200" height="8" fill="#d23a2e"/><rect y="96" width="400" height="14" fill="#4f8a4f"/><rect y="110" width="400" height="90" fill="#4a4d52"/><rect y="108" width="400" height="8" fill="url(#c)"/><path d="M0 156h400" stroke="#f2f2f2" stroke-width="3" stroke-dasharray="26 18"/>',
  snow: '<rect width="400" height="200" fill="#dbeaf5"/><path d="M0 112l70-70 40 34 50-56 60 60 50-40 60 50 70-30v52z" fill="#f7fbfe"/><path d="M70 42l40 34-22 4zm90-22l60 60-34-8z" fill="#bcd0e2"/><rect y="110" width="400" height="90" fill="#eef4f9"/><path d="M30 112l14-40 14 40zm320 0l16-46 16 46z" fill="#2f5d4a"/><path d="M0 150q100 12 200 0t200 0" stroke="#d3e0ec" stroke-width="5" fill="none"/>',
  sunset: '<defs><linearGradient id="u" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#3b3b7a"/><stop offset=".6" stop-color="#e8735a"/><stop offset="1" stop-color="#f8c36b"/></linearGradient></defs><rect width="400" height="112" fill="url(#u)"/><circle cx="200" cy="112" r="34" fill="#ffd27a"/><rect y="108" width="400" height="22" fill="#3c5f8c"/><path d="M150 116h100M170 122h60" stroke="#ffd27a" stroke-width="2"/><rect y="128" width="400" height="72" fill="#d9b382"/>',
  night: '<rect width="400" height="200" fill="#101623"/><g fill="#fff"><circle cx="40" cy="20" r="1.2"/><circle cx="96" cy="44" r="1"/><circle cx="150" cy="16" r="1.4"/><circle cx="210" cy="36" r="1"/><circle cx="262" cy="14" r="1.2"/><circle cx="330" cy="50" r="1"/><circle cx="372" cy="22" r="1.3"/></g><circle cx="312" cy="34" r="14" fill="#f1ecd2"/><circle cx="306" cy="30" r="12" fill="#101623"/><path d="M0 112V86h24V70h18v20h20V78h26v34zm250 0V80h22V64h20v28h24V74h22v38z" fill="#1c2638"/><rect y="110" width="400" height="90" fill="#232a36"/><ellipse cx="130" cy="150" rx="90" ry="26" fill="#ffe9a8" opacity=".14"/><ellipse cx="290" cy="150" rx="90" ry="26" fill="#ffe9a8" opacity=".12"/>'
};
function sceneUrl(k) { const a = SCENE_ART[k] || SCENE_ART.shop; return "url('data:image/svg+xml," + encodeURIComponent('<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 400 200" preserveAspectRatio="xMidYMid slice">' + a + '</svg>') + "')"; }

/* ---------- the garage picture: every truck side by side at true scale, or one truck by itself ---------- */
const LINE = {ready: false, key: '', az: 0.9, raf: 0};
function lineupShow(keys) {
  const holder = $('lineHolder'), T = window.THREE;
  if (!holder) return;
  holder.style.background = sceneUrl(holder.dataset.bg) + ' center / cover no-repeat';
  if (!T || !keys.length) return;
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
    const off = !!state.garageBodyOff, solo = keys.length === 1;
    const key = keys.map(k => k + '=' + (typeof MODELS !== 'undefined' && MODELS[TRUCKS[k].base || k] ? 'm' + paintOf(TRUCKS[k]) : shapeOf(TRUCKS[k]).key)).join('|') + '#' + (solo ? 'solo' : state.truck);
    if (key !== LINE.key) {
      while (LINE.row.children.length) LINE.row.remove(LINE.row.children[0]);
      let z = 0, maxLen = 0, maxH = 0; const gap = 60; LINE.bodies = [];
      keys.forEach(k => {
        const M = TRUCKS[k], mk = M.base || k, g = (typeof MODELS !== 'undefined' && MODELS[mk]) ? MODELS[mk](T, paintOf(M)) : buildStyled(T, shapeOf(M)).group;
        const bx = new T.Box3().setFromObject(g), sz = bx.getSize(new T.Vector3());
        g.position.set(0, 0, z + sz.z / 2 - (bx.min.z + sz.z / 2));
        const sh = new T.Mesh(new T.CircleGeometry(1, 40), new T.MeshBasicMaterial({color: 0x000000, transparent: true, opacity: .22, depthWrite: false})); sh.rotation.x = -Math.PI / 2; sh.scale.set(sz.x * 0.56, sz.z * 0.56, 1); sh.position.set((bx.min.x + bx.max.x) / 2, 0.4, z + sz.z / 2); LINE.row.add(sh);
        if (!solo && k === state.truck) { const ring = new T.Mesh(new T.RingGeometry(0.92, 1, 48), new T.MeshBasicMaterial({color: 0x3b82f6, transparent: true, opacity: .8, side: T.DoubleSide})); ring.rotation.x = -Math.PI / 2; ring.scale.set(sz.x * 0.62, sz.z * 0.64, 1); ring.position.set((bx.min.x + bx.max.x) / 2, 0.8, z + sz.z / 2); LINE.row.add(ring); }
        const bd = (g.userData && g.userData.body) || (g.children.find(c => c.name === 'body')); if (bd) LINE.bodies.push(bd);
        LINE.row.add(g); z += sz.z + gap; maxLen = Math.max(maxLen, sz.x); maxH = Math.max(maxH, sz.y);
      });
      const depth = z - gap; LINE.row.position.z = -depth / 2; LINE.span = Math.max(depth, maxLen, maxH * 1.5); LINE.h = maxH * 0.42; LINE.solo = solo; LINE.key = key;
    }
    (LINE.bodies || []).forEach(b => { b.visible = !off; });
  } catch (e) { canvas.hidden = true; return; }
  lineFrame();
}
function lineFrame() {
  const c = LINE.canvas; if (!c || !LINE.renderer) return;
  const w = c.clientWidth, h = c.clientHeight; if (!w || !h) return;
  const pr = Math.min(devicePixelRatio || 1, 2);
  if (c.width !== Math.round(w * pr) || c.height !== Math.round(h * pr)) { LINE.renderer.setPixelRatio(pr); LINE.renderer.setSize(w, h, false); LINE.camera.aspect = w / h; LINE.camera.updateProjectionMatrix(); }
  const narrow = w / h < 1.3, R = LINE.span * (LINE.solo ? (narrow ? 2.9 : 1.7) : (narrow ? 3.1 : 1.3)) + 260, el = 0.26;
  LINE.camera.position.set(Math.cos(LINE.az) * Math.cos(el) * R, LINE.h + Math.sin(el) * R, Math.sin(LINE.az) * Math.cos(el) * R);
  LINE.camera.lookAt(0, LINE.h, 0);
  LINE.renderer.render(LINE.scene, LINE.camera);
}
