// Builds the site's static files from the old single-page preview plus tools/newdata.js.
const fs = require('fs'), path = require('path'), crypto = require('crypto');
const SRC = '/home/claude/rc-parts-library/index.html', OUT = '/home/claude/app';
const html = fs.readFileSync(SRC, 'utf8');
const add = require('./newdata.js');

// 1. Old data: evaluate the TRUCKS and PARTS literals.
const js = html.slice(html.indexOf('const TRUCKS = {'), html.indexOf('const ICONS = {'));
const old = new Function(js.replace('const TRUCKS', 'var TRUCKS').replace('const PARTS', 'var PARTS').replace('const F100', 'var F100').replace('const onTruck', 'var onTruck') + '; return {TRUCKS, PARTS};')();

const models = {};
for (const [k, t] of Object.entries(old.TRUCKS)) {
  const m = Object.assign({}, t);
  if (['10', '18', '24'].includes(k)) { m.generic = true; m.group = 'crawler'; }
  else { m.profiled = true; }
  models[k] = m;
}
models.f100.tag = 'Published specs plus tape photos';
// numbers the Workshop can fill a design from
models.f100.dims = {rollbar_w: 138, bed_w: 132, grille_w: 148, grille_h: 32, body_w: 164, post_front: 90, post_rear: 103, battery_l: 152, battery_w: 49.5};
models.maxx.dims = {battery_l: 186, battery_w: 48}; models.maxx.track = 405;
models.minimaxx.dims = {battery_l: 113, battery_w: 41}; models.minimaxx.track = 253;
models.f100.brand = 'FMS'; models.maxx.brand = 'Traxxas'; models.minimaxx.brand = 'Traxxas';
Object.assign(models, add.models);

const slug = s => s.toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '');
const idOf = p => (slug(p.title).slice(0, 44).replace(/-$/, '') + '-' + crypto.createHash('sha1').update(p.url || p.title).digest('hex').slice(0, 6));
const publicParts = [], memberParts = [];
for (const p of old.PARTS) {
  const q = Object.assign({}, p);
  if (!q.fam && q.kind !== 'accessory') for (const [re, fam] of add.famRules) if (re.test(q.title + ' ' + q.madeFor)) { q.fam = fam; break; }
  if (q.own) {            // files a member sent: members only, no names on the public site
    q.src = 'Shared by a member'; q.fam = q.kind === 'accessory' ? undefined : 'enduro';
    q.shot = q.shot.replace('shots/cory-0', 'm/31fc549ceedd0f8a/p');
    q.id = idOf(q); memberParts.push(q); continue;
  }
  q.id = idOf(q); publicParts.push(q);
}
for (const p of add.parts) { const q = Object.assign({}, p); q.id = idOf(q); publicParts.push(q); }
const ids = new Set(); for (const p of publicParts.concat(memberParts)) { if (ids.has(p.id)) throw new Error('duplicate id ' + p.id); ids.add(p.id); }

fs.mkdirSync(OUT, {recursive: true});
const GEN = {'idea-f100-lightbar': ['lightbar'], 'idea-f100-bed': ['rack', {spot: 'bed'}], 'idea-f100-grille': ['grille'], 'idea-f100-posts': ['posts', {kind: 'ext'}],
  'idea-10-posttest': ['posttest'], 'idea-any-roofrack': ['rack'], 'idea-any-adapter': ['adapter']};
const ideas = add.ideas.map(i => Object.assign({}, i, GEN[i.id] ? {gen: GEN[i.id][0], preset: GEN[i.id][1]} : {})).concat([
  {id: 'idea-10-bumper', for: '10', gen: 'bumper', title: 'Front bumper on posts', text: 'A swept bar bumper made to your frame\'s post spacing, with an optional hoop and shackle tabs.', needs: 'Bumper post spacing and diameter'},
  {id: 'idea-any-battery', for: 'any', gen: 'battery', title: 'Battery tray', text: 'An open tray made to your battery, with strap slots and screw holes.', needs: 'Battery length and width'}]);
fs.writeFileSync(path.join(OUT, 'catalog.json'), JSON.stringify({built: new Date().toISOString().slice(0, 10), models, parts: publicParts, ideas}));
fs.writeFileSync('/home/claude/tools/member_parts.json', JSON.stringify(memberParts));

// 2. Old styles, collected into one file.
const css = [...html.matchAll(/<style>([\s\S]*?)<\/style>/g)].map(m => m[1].trim()).join('\n');
fs.writeFileSync(path.join(OUT, 'base.css'), css + '\n');

// 3. The 3D model code, unchanged except for which key picks the model.
let m3 = html.slice(html.indexOf('/* 3D preview.'), html.indexOf('function draw(){'));
const swap = (a, b) => { if (m3.split(a).length !== 2) throw new Error('model patch failed: ' + a); m3 = m3.replace(a, b); };
swap('build = MODELS[state.truck]', 'build = truckBuilder()');          // any truck with a wheelbase and tire size gets a model
swap('view.key !== state.truck', 'view.key !== truckKey()');
swap('view.key = state.truck; }', 'view.key = truckKey(); const bx = new T.Box3().setFromObject(view.model), sz = bx.getSize(new T.Vector3()); view.span = Math.max(sz.x, sz.z * 1.25, sz.y * 1.6); view.pad.scale.setScalar(view.span / 480); }');
swap('pad.rotation.x = -Math.PI/2; view.scene.add(pad);', 'pad.rotation.x = -Math.PI/2; view.scene.add(pad); view.pad = pad;');
swap('const R = w/h < 1.3 ? 1120 : 900, el = 0.3;', 'const k = (view.span || 480) / 480, R = (w/h < 1.3 ? 1120 : 900) * k, el = 0.3;');   // frame the camera to the truck\'s size
swap('115 + Math.sin(el)*R', '115 * k + Math.sin(el)*R');
swap('view.camera.lookAt(-10,100,0);', 'view.camera.lookAt(-10 * k, 100 * k, 0);');
fs.writeFileSync(path.join(OUT, 'model3d.js'), m3);

console.log('models', Object.keys(models).length, 'public parts', publicParts.length, 'member parts', memberParts.length, 'ideas', add.ideas.length);
const by = {}; for (const p of publicParts) by[p.cls] = (by[p.cls] || 0) + 1; console.log(by);
for (const f of ['catalog.json', 'base.css', 'model3d.js']) console.log(f, fs.statSync(path.join(OUT, f)).size);

// 4. The private preview copy for the Claude artifact: accounts off, member-only cards included (owner-only page).
const A = '/home/claude/app-artifact';
fs.rmSync(A, {recursive: true, force: true}); fs.mkdirSync(A + '/shots', {recursive: true});
for (const f of ['index.html', 'base.css', 'app.css', 'app.js', 'app2.js', 'model3d.js', 'gen.js', 'meshio.js', 'workshop.js', 'icon.svg']) fs.copyFileSync(path.join(OUT, f), path.join(A, f));
const mem = memberParts.map(m => Object.assign({}, m, {shot: 'shots/cory-0' + m.shot.slice(-5, -4) + '.png'}));
fs.writeFileSync(A + '/catalog.json', JSON.stringify({built: new Date().toISOString().slice(0, 10), models, parts: publicParts.concat(mem), ideas}));
fs.writeFileSync(A + '/config.js', 'window.RCPL = {preview: true};\n');
for (let n = 1; n <= 5; n++) fs.copyFileSync('/home/claude/rc-parts-library/shots/cory-0' + n + '.png', A + '/shots/cory-0' + n + '.png');
let ix = fs.readFileSync(A + '/index.html', 'utf8');
ix = ix.replace('<meta name="description"', '<meta name="claude:search" content="A catalog of free 3D-printable parts for radio-control crawlers and basher trucks, with a workshop that designs printable parts from measurements. Pick a truck and each part tile shows whether it fits. In the Workshop, choose a template such as a light bar, rack, grille insert, adapter plate or bumper, set sizes with sliders, see it in 3D on the truck, and save a 3MF or STL. Parametric CAD part generator and STL refit tool.">\n<meta name="description"');
fs.writeFileSync(A + '/index.html', ix);
console.log('artifact build:', fs.readdirSync(A).join(' '));
