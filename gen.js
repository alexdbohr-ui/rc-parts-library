'use strict';
/* Part generators. Each one builds a printable solid from a few measurements, using the Manifold geometry
   library so the result is always one watertight body. Coordinates are millimetres in print orientation:
   X across, Y front to back, Z up from the print bed. Runs in the browser and in Node (for tests). */
(function (root) {

function kit(w) {
  const M = w.Manifold, C = w.CrossSection, bin = [];
  const t = o => { bin.push(o); return o; };
  const seg = r => Math.max(24, Math.min(96, Math.round(14 + r * 5)));
  const one3 = a => { a = a.flat().filter(Boolean); return a.length === 1 ? a[0] : t(M.union(a)); };
  const one2 = a => { a = a.flat().filter(Boolean); return a.length === 1 ? a[0] : t(C.union(a)); };
  const S = {
    box: (x, y, z, center) => t(M.cube([x, y, z], !!center)),
    cyl: (h, r, r2) => t(M.cylinder(h, r, r2 === undefined ? r : r2, seg(Math.max(r, r2 || 0)), false)),
    ball: r => t(M.sphere(r, seg(r))),
    mv: (a, x, y, z) => t(a.translate([x || 0, y || 0, z || 0])),
    rot: (a, x, y, z) => t(a.rotate([x || 0, y || 0, z || 0])),
    add: (...a) => one3(a),
    sub: (a, ...b) => { b = b.flat().filter(Boolean); return b.length ? t(a.subtract(one3(b))) : a; },
    and: (a, b) => t(a.intersect(b)),
    hull: (...a) => t(M.hull(a.flat())),
    capsule: (p, q, r) => S.hull(S.mv(S.ball(r), p[0], p[1], p[2]), S.mv(S.ball(r), q[0], q[1], q[2])),
    // 2D outlines
    rect: (x, y) => t(C.square([x, y], true)),
    rrect: (x, y, r) => {
      r = Math.min(r, x / 2 - 0.05, y / 2 - 0.05);
      return r > 0.1 ? t(t(C.square([x - 2 * r, y - 2 * r], true)).offset(r, 'Round', 2, seg(r))) : S.rect(x, y);
    },
    circ: r => t(C.circle(r, seg(r))),
    poly: polys => t(new C(polys)),
    mv2: (a, x, y) => t(a.translate([x || 0, y || 0])),
    add2: (...a) => one2(a),
    sub2: (a, ...b) => { b = b.flat().filter(Boolean); return b.length ? t(a.subtract(one2(b))) : a; },
    and2: (a, b) => t(a.intersect(b)),
    hull2: (...a) => t(C.hull(a.flat())),
    round2: (a, r) => t(t(a.offset(-r, 'Round', 2, 24)).offset(r, 'Round', 2, 24)),
    ext: (a, h) => t(a.extrude(h)),
    // a 2D outline drawn in (Y, Z) and pushed out along X, centred on x
    extX: (a, len, x) => S.mv(S.rot(S.ext(a, len), 90, 0, 90), (x || 0) - len / 2, 0, 0),
    free: keep => { for (const o of bin) if (o !== keep) { try { o.delete(); } catch (e) {} } bin.length = 0; }
  };
  return S;
}

const N = (k, label, def, min, max, step, extra) => Object.assign({k, label, def, min, max, step: step || 0.1, type: 'num'}, extra || {});
const SEL = (k, label, def, options, extra) => Object.assign({k, label, def, options, type: 'sel'}, extra || {});
const pts = (sx, sy) => { const xs = sx > 0 ? [-sx / 2, sx / 2] : [0], ys = sy > 0 ? [-sy / 2, sy / 2] : [0], o = []; xs.forEach(x => ys.forEach(y => o.push([x, y]))); return o; };
const hole = (S, x, y, d, h) => S.mv(S.cyl(h + 2, d / 2), x, y, -1);
// countersink for a flat-head screw, cut from the top face at height top
const sink = (S, x, y, d, top) => S.mv(S.cyl(d * 0.55 + 0.02, d / 2, d * 1.05), x, y, top - d * 0.55);

const GENS = [
{
  id: 'lightbar', name: 'Light bar', blurb: 'A row of round light pods on a bar, sized to a roll bar or roof. Each pod takes one LED from the back.',
  mount: 'rollbar', turn: 'face',
  params: [
    N('w', 'Bar width', 138, 40, 250, 0.5, {from: 'rollbar_w'}),
    N('n', 'Light pods', 4, 1, 8, 1),
    N('pod', 'Pod diameter', 22, 10, 40, 0.5),
    N('led', 'LED hole', 5.2, 3, 10.5, 0.1, {hint: 'A 5 mm LED needs 5.2.'}),
    SEL('mount', 'How it mounts', 'clip', [['clip', 'Clips onto a round bar'], ['tabs', 'Two screw tabs']]),
    N('tube', 'Round bar diameter', 8, 4, 16, 0.1, {when: p => p.mount === 'clip', from: 'rollbar_tube'}),
    N('hs', 'Screw spacing', 100, 10, 240, 0.5, {when: p => p.mount === 'tabs'}),
    N('hd', 'Screw hole', 3.2, 1.5, 6, 0.1, {when: p => p.mount === 'tabs'})
  ],
  build(S, p) {
    const n = Math.max(1, Math.min(Math.round(p.n), Math.floor(p.w / 10))), back = 4, depth = 14, pitch = p.w / n;
    const pod = Math.max(8, Math.min(p.pod, pitch - 1.5)), led = Math.max(2, Math.min(p.led, pod - 5)), barH = Math.max(12, pod + 3);
    let body = S.ext(S.rrect(p.w, barH, 3), back);   // a back plate as tall as the pods, so nothing hangs into the mount
    const cut = [];
    for (let i = 0; i < n; i++) {
      const x = -p.w / 2 + pitch * (i + 0.5);
      body = S.add(body, S.mv(S.cyl(depth, pod / 2), x, 0, 0));
      cut.push(S.mv(S.cyl(depth - 3 + 0.02, led / 2 + 1.2, pod / 2 - 1.6), x, 0, 3), hole(S, x, 0, led, 3));
    }
    if (p.mount === 'clip') {
      const r = p.tube / 2, R = r + 2.4, uc = -barH / 2 - R + 1.2, vc = R - 0.6, cw = 10, cx = Math.max(0, p.w / 2 - cw / 2 - 6);
      let prof = S.hull2(S.mv2(S.circ(R), uc, vc), S.mv2(S.rect(1.6, back), -barH / 2 + 0.2, back / 2));
      prof = S.sub2(prof, S.mv2(S.circ(r + 0.2), uc, vc), S.mv2(S.rect(R + 2, r * 1.56), uc - (R + 2) / 2, vc));
      prof = S.and2(prof, S.mv2(S.rect(200, 100), 0, 50));
      const xs = cx > cw ? [-cx, cx] : [0];
      body = S.add(S.sub(body, cut), xs.map(x => S.extX(prof, cw, x))); cut.length = 0;
      this._anchor = [0, uc, vc];
    } else {
      const hs = Math.min(p.hs, p.w - 12), tabs = [], holes = [];
      [-hs / 2, hs / 2].forEach(x => {
        tabs.push(S.ext(S.hull2(S.mv2(S.circ(p.hd / 2 + 3.2), x, -barH / 2 - 6), S.mv2(S.rect(p.hd + 10, 2), x, -barH / 2 + 1)), back));
        holes.push(hole(S, x, -barH / 2 - 6, p.hd, back));
      });
      body = S.add(body, tabs); cut.push(holes);
      this._anchor = [0, -barH / 2 - 6, 0];
    }
    return S.sub(body, cut);
  },
  notes: p => ['Print it with the pods facing up. No supports.', p.mount === 'clip' ? 'The clips snap down over the bar. Print in PETG so they flex instead of cracking.' : 'The tabs sit flat against the mounting surface.', 'Push each LED in from the back and add a dab of glue.']
},
{
  id: 'rack', name: 'Roof or bed rack', blurb: 'A basket rack with a slatted floor and a low rail, made to the flat area you measured.',
  mount: 'roof', turn: 'flat',
  params: [
    SEL('spot', 'Where it goes', 'roof', [['roof', 'On the roof'], ['bed', 'In the bed']]),
    N('l', 'Length', 110, 40, 250, 0.5, {from: p => p.spot === 'bed' ? 'bed_l' : 'roof_l'}),
    N('w', 'Width', 100, 40, 250, 0.5, {from: p => p.spot === 'bed' ? 'bed_w' : 'roof_w', trim: 2}),
    N('h', 'Rail height', 12, 0, 30, 0.5, {hint: '0 makes a flat rack.'}),
    N('slats', 'Floor slats', 5, 0, 14, 1),
    N('hx', 'Screw spacing along the length', 70, 0, 240, 0.5),
    N('hy', 'Screw spacing across', 0, 0, 240, 0.5, {hint: '0 puts two screws on the center line.'}),
    N('hd', 'Screw hole', 3.2, 1.5, 6, 0.1)
  ],
  build(S, p) {
    const b = 4, t = 2.4, n = Math.round(p.slats), hx = Math.min(p.hx, p.l - 16), hy = Math.min(p.hy, p.w - 16);
    const frame = S.sub2(S.rrect(p.l, p.w, 4), S.rrect(p.l - 2 * b, p.w - 2 * b, 1.5));
    const bars = [S.rect(p.l - b, b)];
    for (let i = 1; i <= n; i++) bars.push(S.mv2(S.rect(b, p.w - b), -p.l / 2 + p.l * i / (n + 1), 0));
    const screws = pts(hx, hy);
    screws.forEach(q => { bars.push(S.mv2(S.circ(p.hd / 2 + 3.2), q[0], q[1])); if (hy > 0) bars.push(S.mv2(S.rect(b, p.w - b), q[0], 0)); });
    let body = S.ext(S.add2(frame, bars), t);
    const cut = screws.map(q => hole(S, q[0], q[1], p.hd, t));
    if (p.h > 0) {
      body = S.add(body, S.ext(frame, p.h));
      const winH = p.h - 3 - t;
      if (winH >= 3) {
        const win = (len, across) => { const k = Math.max(1, Math.round(len / 34)), post = 4, ww = (len - 16 - (k - 1) * post) / k, o = [];
          for (let i = 0; i < k; i++) o.push([-len / 2 + 8 + ww / 2 + i * (ww + post), ww]); return o.map(a => across ? S.mv(S.box(p.l + 2, a[1], winH, true), 0, a[0], t + winH / 2) : S.mv(S.box(a[1], p.w + 2, winH, true), a[0], 0, t + winH / 2)); };
        cut.push(win(p.l, false), win(p.w, true));
      }
    }
    this._anchor = [0, 0, 0];
    return S.sub(body, cut);
  },
  notes: p => ['Print it flat, floor down.' + (p.h - 5.4 >= 3 ? ' The top rail bridges short gaps, so no supports are needed.' : ''), 'Drill the roof or bed through the rack\'s own screw holes so they line up.']
},
{
  id: 'grille', name: 'Grille insert', blurb: 'A thin mesh panel cut to an opening: a grille, a vent, or a guard over a fan.',
  mount: 'grille', turn: 'face',
  params: [
    N('w', 'Width', 148, 15, 250, 0.5, {from: 'grille_w'}),
    N('h', 'Height', 32, 10, 250, 0.5, {from: 'grille_h'}),
    N('t', 'Thickness', 1.6, 0.6, 6, 0.1),
    SEL('pat', 'Pattern', 'hex', [['hex', 'Honeycomb'], ['bars', 'Bars across'], ['posts', 'Bars up and down']]),
    N('cell', 'Opening size', 6, 2, 20, 0.5),
    N('wall', 'Rib width', 1.2, 0.6, 4, 0.1),
    N('frame', 'Border', 2.5, 0, 10, 0.5),
    N('r', 'Corner radius', 2, 0, 20, 0.5)
  ],
  build(S, p) {
    const fr = Math.max(p.frame, p.wall), iw = p.w - 2 * fr, ih = p.h - 2 * fr, inner = S.rrect(iw, ih, Math.max(p.r - fr, 0.4));
    let cell = p.cell, holes;
    if (p.pat === 'hex') {
      while ((iw / (cell + p.wall)) * (ih / ((cell + p.wall) * 0.866)) > 2500) cell += 0.5;
      const pitch = cell + p.wall, R = cell / Math.sqrt(3), dy = pitch * 0.866, polys = [];
      const rows = Math.ceil(ih / dy) + 2, cols = Math.ceil(iw / pitch) + 2;
      for (let j = -rows; j <= rows; j++) for (let i = -cols; i <= cols; i++) {
        const cx = i * pitch + (j & 1 ? pitch / 2 : 0), cy = j * dy;
        if (Math.abs(cx) > iw / 2 + cell || Math.abs(cy) > ih / 2 + cell) continue;
        const hex = []; for (let k = 0; k < 6; k++) { const a = Math.PI / 6 + k * Math.PI / 3; hex.push([cx + R * Math.cos(a), cy + R * Math.sin(a)]); }
        polys.push(hex);
      }
      holes = S.poly(polys);
    } else {
      const along = p.pat === 'bars' ? ih : iw, cross = p.pat === 'bars' ? iw : ih, k = Math.max(1, Math.floor((along + p.wall) / (cell + p.wall))), gap = (along - k * cell) / (k + 1), slots = [];
      for (let i = 0; i < k; i++) { const c = -along / 2 + gap + cell / 2 + i * (cell + gap), s = p.pat === 'bars' ? S.mv2(S.rrect(cross - 2, cell, cell / 2), 0, c) : S.mv2(S.rrect(cell, cross - 2, cell / 2), c, 0); slots.push(s); }
      holes = S.add2(slots);
    }
    this._anchor = [0, 0, 0];
    return S.ext(S.sub2(S.rrect(p.w, p.h, p.r), S.and2(holes, inner)), p.t);
  },
  notes: () => ['Print it flat. A smooth plate gives a clean front face.', 'It is thin on purpose. Glue it in from behind, or trap it between the body and a frame.']
},
{
  id: 'adapter', name: 'Adapter plate', blurb: 'A plate with two hole patterns, so a part made for one truck bolts to another.',
  mount: null, turn: 'flat',
  params: [
    N('ax', 'Pattern A, spacing across', 43, 0, 200, 0.1, {group: 'Holes on the truck'}),
    N('ay', 'Pattern A, spacing front to back', 0, 0, 200, 0.1, {hint: '0 means one row of two holes.'}),
    N('ad', 'Pattern A hole', 3.2, 1.5, 8, 0.1),
    N('bx', 'Pattern B, spacing across', 60, 0, 200, 0.1, {group: 'Holes on the part'}),
    N('by', 'Pattern B, spacing front to back', 0, 0, 200, 0.1),
    N('bd', 'Pattern B hole', 3.2, 1.5, 8, 0.1),
    N('oy', 'Move pattern B forward', 14, -100, 100, 0.5, {group: 'Plate'}),
    N('t', 'Plate thickness', 4, 1.6, 12, 0.2),
    N('m', 'Material around each hole', 4.5, 2.5, 12, 0.5),
    SEL('cs', 'Countersink', 'a', [['none', 'None'], ['a', 'Pattern A, for flat-head screws'], ['b', 'Pattern B'], ['both', 'Both']])
  ],
  build(S, p) {
    const A = pts(p.ax, p.ay).map(q => [q[0], q[1], p.ad, p.cs === 'a' || p.cs === 'both']);
    const B = pts(p.bx, p.by).map(q => [q[0], q[1] + p.oy, p.bd, p.cs === 'b' || p.cs === 'both']);
    const all = A.concat(B);
    const body = S.ext(S.hull2(all.map(q => S.mv2(S.circ(q[2] / 2 + p.m), q[0], q[1]))), p.t);
    this._anchor = [0, 0, 0];
    return S.sub(body, all.map(q => hole(S, q[0], q[1], q[2], p.t)), all.filter(q => q[3]).map(q => sink(S, q[0], q[1], q[2], p.t)));
  },
  notes: p => ['Print it flat with 4 walls and 40% infill or more. It carries load.', p.cs === 'none' ? 'Use washers under the screw heads.' : 'Countersunk holes are on the top face as printed.', 'Measure hole spacing center to center with calipers. A tape measure is not close enough here.']
},
{
  id: 'bumper', name: 'Front bumper', blurb: 'A swept bar bumper on two round posts, for crawler frames that take bumper posts.',
  mount: 'front', turn: 'bumper',
  params: [
    N('w', 'Bumper width', 180, 80, 250, 1),
    N('s', 'Post spacing, center to center', 43, 15, 120, 0.1, {from: 'bumper_post', group: 'Posts'}),
    N('d', 'Post diameter', 7, 3, 14, 0.1, {from: 'bumper_post_d'}),
    N('pl', 'Post length', 30, 8, 60, 0.5),
    SEL('pz', 'Post height on the bar', 'low', [['low', 'Bottom edge, prints with no supports'], ['mid', 'Middle, needs supports']]),
    N('hb', 'Bar height', 20, 8, 40, 0.5, {group: 'Bar'}),
    N('db', 'Bar depth', 12, 6, 30, 0.5),
    N('sweep', 'Ends swept back', 16, 0, 50, 1),
    N('hoop', 'Hoop height', 22, 0, 50, 1, {hint: '0 leaves the hoop off.'}),
    SEL('tabs', 'Shackle tabs', 'yes', [['yes', 'Two tabs'], ['no', 'None']])
  ],
  build(S, p) {
    const cw = p.w * 0.5, W2 = p.w / 2, r = p.d / 2;
    const out = [[-W2, p.sweep], [-cw / 2, 0], [cw / 2, 0], [W2, p.sweep], [W2, p.sweep + p.db], [cw / 2, p.db], [-cw / 2, p.db], [-W2, p.sweep + p.db]];
    let body = S.ext(S.round2(S.poly([out]), 2), p.hb);
    const pz = p.pz === 'low' ? r * 0.76 : p.hb / 2, s = Math.min(p.s, cw - p.d - 2);
    [-s / 2, s / 2].forEach(x => { body = S.add(body, S.mv(S.rot(S.cyl(p.pl + 2, r), -90, 0, 0), x, p.db - 2, pz)); });
    if (p.hoop > 0) {
      const hx = cw * 0.36, y = p.db / 2, z0 = p.hb - 3, z1 = p.hb + p.hoop, rr = 3.5;
      body = S.add(body, S.capsule([-hx, y, z0], [-hx * 0.8, y, z1], rr), S.capsule([hx, y, z0], [hx * 0.8, y, z1], rr), S.capsule([-hx * 0.8, y, z1], [hx * 0.8, y, z1], rr));
    }
    const cut = [];
    if (p.tabs === 'yes') [-cw / 4, cw / 4].forEach(x => {
      body = S.add(body, S.mv(S.rot(S.ext(S.hull2(S.mv2(S.circ(5), -5, 8), S.mv2(S.rect(2, 12), 1, 7)), 5), 90, 0, 90), x - 2.5, 0, 0));
      cut.push(S.mv(S.rot(S.cyl(9, 1.6), 0, 90, 0), x - 4.5, -5, 8));
    });
    body = S.sub(body, cut);
    this._anchor = [0, p.db, pz];
    return S.and(body, S.mv(S.box(600, 600, 300, true), 0, 0, 150));
  },
  notes: p => ['Print it lying flat as shown, so the layers run along the posts. PETG, 4 walls.', p.pz === 'low' ? 'The posts have a small flat on the bottom so they sit on the bed.' : 'Turn supports on for the posts.', p.hoop > 0 ? 'The hoop\'s top bar is a long bridge. Turn on supports for it.' : '', 'Test the posts first with the post test piece. Drill the cross holes after a test fit.'].filter(Boolean)
},
{
  id: 'battery', name: 'Battery tray', blurb: 'An open tray sized to your battery, with strap slots, a wire notch and two screw holes.',
  mount: null, turn: 'flat',
  params: [
    N('l', 'Battery length', 138, 30, 220, 0.5),
    N('w', 'Battery width', 47, 15, 80, 0.5),
    N('wh', 'Wall height', 12, 4, 40, 0.5),
    N('c', 'Clearance around the battery', 0.8, 0.2, 3, 0.1),
    N('hx', 'Screw spacing', 70, 0, 200, 0.5, {hint: '0 leaves the screw holes off.'}),
    N('hd', 'Screw hole', 3.2, 1.5, 6, 0.1),
    N('strap', 'Strap width', 20, 0, 40, 1, {hint: '0 leaves the strap slots off.'})
  ],
  build(S, p) {
    const wall = 2, floor = 2.4, il = p.l + 2 * p.c, iw = p.w + 2 * p.c, ol = il + 2 * wall, ow = iw + 2 * wall, H = floor + p.wh;
    const cut = [S.mv(S.ext(S.rrect(il, iw, 1.5), p.wh + 1), 0, 0, floor)];
    const strap = Math.min(p.strap, il / 2 - 10);          // keep a post of wall at each end and in the middle
    if (strap >= 6) [-il / 4, il / 4].forEach(x => cut.push(S.mv(S.box(strap + 2, ow + 2, 3.6, true), x, 0, floor + 1.8)));
    cut.push(S.mv(S.box(wall + 2, Math.min(16, iw - 6), p.wh, true), ol / 2 - wall / 2, 0, floor + 2 + p.wh / 2));
    const hx = Math.min(p.hx, il - 12);
    if (hx > 0) [-hx / 2, hx / 2].forEach(x => cut.push(hole(S, x, 0, p.hd, floor), S.mv(S.cyl(1.2, p.hd / 2, p.hd / 2 + 1.2), x, 0, floor - 1.19)));
    this._anchor = [0, 0, 0]; this._outer = [ol, ow, H];
    return S.sub(S.ext(S.rrect(ol, ow, 3), H), cut);
  },
  warn(p, d) {
    const ol = p.l + 2 * p.c + 4, ow = p.w + 2 * p.c + 4, o = [];
    if (d.battery_l && ol > d.battery_l) o.push('The tray is ' + ol.toFixed(1) + ' mm long outside. The battery bay on file is ' + d.battery_l + ' mm.');
    if (d.battery_w && ow > d.battery_w) o.push('The tray is ' + ow.toFixed(1) + ' mm wide outside. The battery bay on file is ' + d.battery_w + ' mm.');
    return o;
  },
  notes: () => ['Print it flat, open side up. No supports.', 'Run a hook-and-loop strap through the side slots and over the battery.']
},
{
  id: 'posts', name: 'Body post parts', blurb: 'Spacer rings to raise a body, or extenders that slide over short posts and add clip holes.',
  mount: null, turn: 'flat', bodies: p => Math.round(p.q),
  params: [
    SEL('kind', 'What to make', 'rings', [['rings', 'Spacer rings'], ['ext', 'Post extenders']]),
    N('d', 'Body post diameter', 6, 3, 12, 0.1, {from: 'post_dia'}),
    N('q', 'How many', 4, 1, 8, 1),
    N('h', 'Ring height', 3, 1, 20, 0.5, {when: p => p.kind === 'rings'}),
    N('e', 'Extra height', 15, 5, 60, 0.5, {when: p => p.kind === 'ext'}),
    N('pin', 'Clip hole', 1.8, 1, 3, 0.1, {when: p => p.kind === 'ext'})
  ],
  build(S, p) {
    const q = Math.round(p.q), od = p.d + (p.kind === 'rings' ? 6 : 3.6), gap = od + 3, out = [];
    for (let i = 0; i < q; i++) {
      const x = (i - (q - 1) / 2) * gap;
      if (p.kind === 'rings') out.push(S.mv(S.sub(S.cyl(p.h, od / 2), hole(S, 0, 0, p.d + 0.4, p.h)), x, 0, 0));
      else {
        const sock = Math.max(8, p.d * 1.6), top = sock + p.e;
        let b = S.add(S.cyl(sock + 1, od / 2), S.cyl(top - 1, p.d / 2), S.mv(S.cyl(1, p.d / 2, p.d / 2 - 0.8), 0, 0, top - 1));
        const cut = [S.mv(S.cyl(sock + 1, p.d / 2 + 0.15), 0, 0, -1), S.mv(S.rot(S.cyl(od + 2, p.pin / 2), 90, 0, 0), 0, od / 2 + 1, sock / 2)];
        for (let z = sock + 5; z < top - 2; z += 4) cut.push(S.mv(S.rot(S.cyl(p.d + 2, p.pin / 2), 90, 0, 0), 0, p.d / 2 + 1, z));
        out.push(S.mv(S.sub(b, cut), x, 0, 0));
      }
    }
    this._anchor = [0, 0, 0];
    return S.add(out);
  },
  notes: p => p.kind === 'rings' ? ['Print them flat. Stack two for more height.'] : ['Print them standing up, socket down, at 0.12 mm layers. They are thin, so slow the print down.', 'Slide each one over a post and pin it through the lower hole with a body clip.']
},
{
  id: 'posttest', name: 'Post test piece', blurb: 'Two posts on a thin bar. It prints in minutes and tells you whether a bumper will fit before you print one.',
  mount: null, turn: 'flat',
  params: [
    N('s', 'Post spacing, center to center', 42.5, 10, 150, 0.1, {from: 'bumper_post'}),
    N('d', 'Post diameter', 7.2, 2, 20, 0.1, {from: 'bumper_post_d'}),
    N('pl', 'Post length', 15, 5, 60, 0.5)
  ],
  build(S, p) {
    const r = p.d / 2, bar = S.ext(S.hull2(S.mv2(S.circ(r + 4), -p.s / 2, 0), S.mv2(S.circ(r + 4), p.s / 2, 0)), 3);
    const post = x => S.mv(S.add(S.cyl(p.pl + 2, r), S.mv(S.cyl(1, r, r - 0.8), 0, 0, p.pl + 2)), x, 0, 0);
    this._anchor = [0, 0, 0];
    return S.add(bar, post(-p.s / 2), post(p.s / 2));
  },
  notes: () => ['Print it flat with the posts up.', 'If the posts go in but wobble, add 0.2 mm to the diameter and try again. If they will not go in, check the spacing before the diameter.']
}
];

function defaults(g) { const p = {}; g.params.forEach(q => { p[q.k] = q.def; }); return p; }
function clean(g, raw) {
  const p = defaults(g);
  g.params.forEach(q => {
    const v = raw ? raw[q.k] : undefined;
    if (v === undefined || v === null || v === '') return;
    if (q.type === 'sel') { if (q.options.some(o => o[0] === v)) p[q.k] = v; }
    else { const n = Number(v); if (isFinite(n)) p[q.k] = Math.min(q.max, Math.max(q.min, n)); }
  });
  return p;
}
/* Builds generator g with params. Returns the solid dropped onto the bed and centred, as an indexed mesh. */
function run(w, g, raw) {
  const p = clean(g, raw), S = kit(w), ctx = {};
  let solid;
  try {
    solid = g.build.call(ctx, S, p);
    if (solid.status() !== 'NoError' || solid.isEmpty()) throw new Error('That combination does not make a solid part. Change a number and try again.');
    const bb = solid.boundingBox(), c = [(bb.min[0] + bb.max[0]) / 2, (bb.min[1] + bb.max[1]) / 2, bb.min[2]];
    const m = solid.getMesh(), np = m.numProp, nv = m.vertProperties.length / np, verts = new Float32Array(nv * 3);
    for (let i = 0; i < nv; i++) { verts[i * 3] = m.vertProperties[i * np] - c[0]; verts[i * 3 + 1] = m.vertProperties[i * np + 1] - c[1]; verts[i * 3 + 2] = m.vertProperties[i * np + 2] - c[2]; }
    const parts = solid.decompose(), bodies = parts.length; parts.forEach(x => x.delete());
    const a = ctx._anchor || [0, 0, 0];
    return {p, verts, tris: new Uint32Array(m.triVerts), size: [bb.max[0] - bb.min[0], bb.max[1] - bb.min[1], bb.max[2] - bb.min[2]],
      volume: solid.volume(), bodies, genus: solid.genus(), anchor: [a[0] - c[0], a[1] - c[1], a[2] - c[2]]};
  } finally { S.free(); }
}
const api = {GENS, kit, defaults, clean, run, byId: id => GENS.find(g => g.id === id)};
if (typeof module !== 'undefined' && module.exports) module.exports = api; else root.RCGEN = api;
})(typeof window !== 'undefined' ? window : globalThis);
