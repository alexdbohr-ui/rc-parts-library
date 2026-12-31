'use strict';
/* Mesh files in and out: read STL, write STL and 3MF, measure a mesh, and the simple edits that need no geometry
   library (turn, scale, mirror). A "soup" is a Float32Array with 9 numbers per triangle. An indexed mesh is
   {verts: Float32Array xyz, tris: Uint32Array}. Runs in the browser and in Node (for tests). */
(function (root) {

function parseSTL(buf) {
  const dv = new DataView(buf), n = buf.byteLength >= 84 ? dv.getUint32(80, true) : 0;
  if (n > 0 && 84 + n * 50 === buf.byteLength) {
    const out = new Float32Array(n * 9);
    for (let i = 0, o = 96; i < n; i++, o += 50) for (let k = 0; k < 9; k++) out[i * 9 + k] = dv.getFloat32(o + k * 4, true);
    return out;
  }
  const text = new TextDecoder().decode(buf), re = /vertex\s+(\S+)\s+(\S+)\s+(\S+)/g, v = [];
  let m;
  while ((m = re.exec(text))) v.push(+m[1], +m[2], +m[3]);
  if (!v.length || v.length % 9 || v.some(x => !isFinite(x))) throw new Error('That does not read as an STL file.');
  return new Float32Array(v);
}
function weld(soup, tol) {
  const q = 1 / (tol || 1e-4), map = new Map(), verts = [], tris = [];
  const idx = i => {
    const x = soup[i], y = soup[i + 1], z = soup[i + 2], key = Math.round(x * q) + ',' + Math.round(y * q) + ',' + Math.round(z * q);
    let j = map.get(key);
    if (j === undefined) { j = verts.length / 3; map.set(key, j); verts.push(x, y, z); }
    return j;
  };
  for (let i = 0; i < soup.length; i += 9) {
    const a = idx(i), b = idx(i + 3), c = idx(i + 6);
    if (a !== b && b !== c && a !== c) tris.push(a, b, c);
  }
  return {verts: new Float32Array(verts), tris: new Uint32Array(tris)};
}
function unweld(m) {
  const out = new Float32Array(m.tris.length * 3);
  for (let i = 0; i < m.tris.length; i++) { const v = m.tris[i] * 3; out[i * 3] = m.verts[v]; out[i * 3 + 1] = m.verts[v + 1]; out[i * 3 + 2] = m.verts[v + 2]; }
  return out;
}
function bounds(a) {   // works on a soup or on verts
  const min = [Infinity, Infinity, Infinity], max = [-Infinity, -Infinity, -Infinity];
  for (let i = 0; i < a.length; i += 3) for (let k = 0; k < 3; k++) { const x = a[i + k]; if (x < min[k]) min[k] = x; if (x > max[k]) max[k] = x; }
  return {min, max, size: [max[0] - min[0], max[1] - min[1], max[2] - min[2]]};
}
function analyze(m) {
  const v = m.verts, t = m.tris, nv = v.length / 3, edges = new Set();
  let vol = 0;
  for (let i = 0; i < t.length; i += 3) {
    const a = t[i], b = t[i + 1], c = t[i + 2], A = a * 3, B = b * 3, C = c * 3;
    vol += (v[A] * (v[B + 1] * v[C + 2] - v[B + 2] * v[C + 1]) - v[A + 1] * (v[B] * v[C + 2] - v[B + 2] * v[C]) + v[A + 2] * (v[B] * v[C + 1] - v[B + 1] * v[C])) / 6;
    edges.add(a * nv + b); edges.add(b * nv + c); edges.add(c * nv + a);
  }
  let open = 0;
  edges.forEach(e => { const a = Math.floor(e / nv), b = e - a * nv; if (!edges.has(b * nv + a)) open++; });
  return Object.assign(bounds(v), {tris: t.length / 3, volume: Math.abs(vol), open});
}
/* Edits on a soup. axis is 0, 1 or 2. */
function turn90(s, axis) {   // a quarter turn about one axis
  const o = new Float32Array(s.length), a = (axis + 1) % 3, b = (axis + 2) % 3;
  for (let i = 0; i < s.length; i += 3) { o[i + axis] = s[i + axis]; o[i + a] = -s[i + b]; o[i + b] = s[i + a]; }
  return o;
}
function scale(s, f) {
  const o = new Float32Array(s.length);
  for (let i = 0; i < s.length; i += 3) { o[i] = s[i] * f[0]; o[i + 1] = s[i + 1] * f[1]; o[i + 2] = s[i + 2] * f[2]; }
  return o;
}
function mirror(s, axis) {   // flip one axis and reverse each triangle so it still faces outward
  const o = new Float32Array(s.length);
  for (let i = 0; i < s.length; i += 9) for (let k = 0; k < 3; k++) {
    const src = i + k * 3, dst = i + (k === 0 ? 0 : (k === 1 ? 6 : 3));
    o[dst] = s[src]; o[dst + 1] = s[src + 1]; o[dst + 2] = s[src + 2]; o[dst + axis] = -s[src + axis];
  }
  return o;
}
function settle(a) {   // centre on X and Y, sit on Z = 0. Works in place on a soup or on verts.
  const b = bounds(a), c = [(b.min[0] + b.max[0]) / 2, (b.min[1] + b.max[1]) / 2, b.min[2]];
  for (let i = 0; i < a.length; i += 3) { a[i] -= c[0]; a[i + 1] -= c[1]; a[i + 2] -= c[2]; }
  return a;
}

function writeSTL(m, title) {
  const n = m.tris.length / 3, buf = new ArrayBuffer(84 + n * 50), dv = new DataView(buf), v = m.verts;
  const head = new TextEncoder().encode((title || 'RC parts library').slice(0, 79));
  new Uint8Array(buf).set(head, 0);
  dv.setUint32(80, n, true);
  for (let i = 0, o = 84; i < n; i++, o += 50) {
    const A = m.tris[i * 3] * 3, B = m.tris[i * 3 + 1] * 3, C = m.tris[i * 3 + 2] * 3;
    const ux = v[B] - v[A], uy = v[B + 1] - v[A + 1], uz = v[B + 2] - v[A + 2], wx = v[C] - v[A], wy = v[C + 1] - v[A + 1], wz = v[C + 2] - v[A + 2];
    let nx = uy * wz - uz * wy, ny = uz * wx - ux * wz, nz = ux * wy - uy * wx; const len = Math.hypot(nx, ny, nz) || 1;
    dv.setFloat32(o, nx / len, true); dv.setFloat32(o + 4, ny / len, true); dv.setFloat32(o + 8, nz / len, true);
    [A, B, C].forEach((P, k) => { for (let j = 0; j < 3; j++) dv.setFloat32(o + 12 + k * 12 + j * 4, v[P + j], true); });
  }
  return new Uint8Array(buf);
}

let CRC = null;
function crc32(u8) {
  if (!CRC) { CRC = new Uint32Array(256); for (let n = 0; n < 256; n++) { let c = n; for (let k = 0; k < 8; k++) c = c & 1 ? 0xEDB88320 ^ (c >>> 1) : c >>> 1; CRC[n] = c >>> 0; } }
  let c = 0xFFFFFFFF;
  for (let i = 0; i < u8.length; i++) c = CRC[(c ^ u8[i]) & 0xFF] ^ (c >>> 8);
  return (c ^ 0xFFFFFFFF) >>> 0;
}
function zip(files) {   // stored, not compressed: small and simple, and every unzip tool reads it
  const enc = new TextEncoder(), parts = [], central = [];
  let off = 0;
  for (const f of files) {
    const name = enc.encode(f.name), data = f.data, crc = crc32(data);
    const h = new DataView(new ArrayBuffer(30));
    h.setUint32(0, 0x04034b50, true); h.setUint16(4, 20, true); h.setUint16(8, 0, true); h.setUint16(10, 0, true); h.setUint16(12, 0x21, true);
    h.setUint32(14, crc, true); h.setUint32(18, data.length, true); h.setUint32(22, data.length, true); h.setUint16(26, name.length, true);
    const c = new DataView(new ArrayBuffer(46));
    c.setUint32(0, 0x02014b50, true); c.setUint16(4, 20, true); c.setUint16(6, 20, true); c.setUint16(14, 0x21, true);
    c.setUint32(16, crc, true); c.setUint32(20, data.length, true); c.setUint32(24, data.length, true); c.setUint16(28, name.length, true); c.setUint32(42, off, true);
    parts.push(new Uint8Array(h.buffer), name, data); central.push(new Uint8Array(c.buffer), name);
    off += 30 + name.length + data.length;
  }
  const csize = central.reduce((s, x) => s + x.length, 0), e = new DataView(new ArrayBuffer(22));
  e.setUint32(0, 0x06054b50, true); e.setUint16(8, files.length, true); e.setUint16(10, files.length, true); e.setUint32(12, csize, true); e.setUint32(16, off, true);
  const all = parts.concat(central, [new Uint8Array(e.buffer)]), out = new Uint8Array(off + csize + 22);
  let p = 0; for (const x of all) { out.set(x, p); p += x.length; }
  return out;
}
const xml = s => String(s).replace(/[&<>"]/g, c => ({'&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;'}[c]));
const num = x => { const s = x.toFixed(4); return s.indexOf('.') < 0 ? s : s.replace(/0+$/, '').replace(/\.$/, ''); };
function write3MF(m, title) {
  const v = m.verts, t = m.tris, out = ['<?xml version="1.0" encoding="UTF-8"?>\n<model unit="millimeter" xml:lang="en-US" xmlns="http://schemas.microsoft.com/3dmanufacturing/core/2015/02">\n' +
    ' <metadata name="Title">' + xml(title || 'Part') + '</metadata>\n <metadata name="Application">RC parts library</metadata>\n <resources>\n  <object id="1" type="model" name="' + xml(title || 'Part') + '">\n   <mesh>\n    <vertices>\n'];
  let chunk = [];
  for (let i = 0; i < v.length; i += 3) { chunk.push('<vertex x="' + num(v[i]) + '" y="' + num(v[i + 1]) + '" z="' + num(v[i + 2]) + '"/>'); if (chunk.length > 4000) { out.push(chunk.join('\n') + '\n'); chunk = []; } }
  out.push(chunk.join('\n') + '\n    </vertices>\n    <triangles>\n'); chunk = [];
  for (let i = 0; i < t.length; i += 3) { chunk.push('<triangle v1="' + t[i] + '" v2="' + t[i + 1] + '" v3="' + t[i + 2] + '"/>'); if (chunk.length > 4000) { out.push(chunk.join('\n') + '\n'); chunk = []; } }
  out.push(chunk.join('\n') + '\n    </triangles>\n   </mesh>\n  </object>\n </resources>\n <build>\n  <item objectid="1"/>\n </build>\n</model>\n');
  const enc = new TextEncoder();
  return zip([
    {name: '[Content_Types].xml', data: enc.encode('<?xml version="1.0" encoding="UTF-8"?>\n<Types xmlns="http://schemas.openxmlformats.org/package/2006/content-types"><Default Extension="rels" ContentType="application/vnd.openxmlformats-package.relationships+xml"/><Default Extension="model" ContentType="application/vnd.ms-package.3dmanufacturing-3dmodel+xml"/></Types>')},
    {name: '_rels/.rels', data: enc.encode('<?xml version="1.0" encoding="UTF-8"?>\n<Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships"><Relationship Target="/3D/3dmodel.model" Id="rel0" Type="http://schemas.microsoft.com/3dmanufacturing/2013/01/3dmodel"/></Relationships>')},
    {name: '3D/3dmodel.model', data: enc.encode(out.join(''))}
  ]);
}

/* Bridges to the Manifold library, for cutting and drilling. toSolid throws when the mesh is not a closed solid. */
function toSolid(w, m) {
  const mesh = new w.Mesh({numProp: 3, vertProperties: m.verts, triVerts: m.tris});
  mesh.merge();
  const s = new w.Manifold(mesh);
  if (s.status() !== 'NoError' || s.isEmpty()) { s.delete(); throw new Error('not a closed solid'); }
  return s;
}
function fromSolid(s) {
  const g = s.getMesh(), np = g.numProp, nv = g.vertProperties.length / np, verts = new Float32Array(nv * 3);
  for (let i = 0; i < nv; i++) { verts[i * 3] = g.vertProperties[i * np]; verts[i * 3 + 1] = g.vertProperties[i * np + 1]; verts[i * 3 + 2] = g.vertProperties[i * np + 2]; }
  return {verts, tris: new Uint32Array(g.triVerts)};
}
const api = {parseSTL, weld, unweld, bounds, analyze, turn90, scale, mirror, settle, writeSTL, write3MF, zip, crc32, toSolid, fromSolid};
if (typeof module !== 'undefined' && module.exports) module.exports = api; else root.RCMESH = api;
})(typeof window !== 'undefined' ? window : globalThis);
