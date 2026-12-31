/* 3D preview. Each model is built in millimetres from the truck's profile: x runs front (+) to rear, y is up, z is across. */
function buildF100(T, paint){
  const g = new T.Group(), body = new T.Group(); body.name = 'body'; g.add(body); g.userData.body = body; let tgt = g;
  const mat = (c, o) => new T.MeshStandardMaterial(Object.assign({color:c, roughness:.6, metalness:.1}, o || {}));
  const red = mat(paint != null ? paint : 0x7d1f26,{roughness:.35}), dark = mat(0x1d2025), rubber = mat(0x141518,{roughness:.95}),
        chrome = mat(0xd5dae1,{metalness:.25, roughness:.3}), glass = mat(0x202c38,{roughness:.15}), grey = mat(0x5d626a), lens = mat(0xe9edf2,{roughness:.2});
  const box = (len,h,wid,m,x,y,z) => { const b = new T.Mesh(new T.BoxGeometry(len,h,wid), m); b.position.set(x,y,z||0); tgt.add(b); return b; };
  const tube = (a,b,r,m) => { const A = new T.Vector3(a[0],a[1],a[2]), B = new T.Vector3(b[0],b[1],b[2]), d = B.clone().sub(A);
    const c = new T.Mesh(new T.CylinderGeometry(r,r,d.length(),14), m); c.position.copy(A.clone().add(B).multiplyScalar(.5));
    c.quaternion.setFromUnitVectors(new T.Vector3(0,1,0), d.clone().normalize()); tgt.add(c); };
  const disc = (r,len,m,x,y,z,axis) => { const c = new T.Mesh(new T.CylinderGeometry(r,r,len,36), m); if (axis === 'z') c.rotation.x = Math.PI/2; if (axis === 'x') c.rotation.z = Math.PI/2; c.position.set(x,y,z); tgt.add(c); };
  const slab = (p1,p2,wid,m,out) => { const dx = p2[0]-p1[0], dy = p2[1]-p1[1], len = Math.hypot(dx,dy);
    const b = new T.Mesh(new T.BoxGeometry(len,1.6,wid), m); b.position.set((p1[0]+p2[0])/2 + dy/len*out*.9, (p1[1]+p2[1])/2 - dx/len*out*.9, 0); b.rotation.z = Math.atan2(dy,dx); tgt.add(b); };

  // Measured: wheelbase 294, tire 130 x 70, overall width 335, body 424 x 164, grille 148 x 32, bumper 157 x 17, roll bar 138 wide.
  const WB = 294, TIRE = 130, TW = 70, TRACK = 335 - TW, W = 164, front = 212, rear = -212, cabBack = front - 203;
  // Estimated heights: sill, belt line, bed floor, roof.
  const sill = 100, belt = 160, floor = 122, roof = 210, cowl = 110;

  for (const sx of [1,-1]) for (const sz of [1,-1]){
    disc(TIRE/2, TW, rubber, sx*WB/2, TIRE/2, sz*TRACK/2, 'z');
    disc(31.5, TW + 2, chrome, sx*WB/2, TIRE/2, sz*TRACK/2, 'z');
    box(34,8,62,grey, sx*WB/2, 60, sz*68);
  }
  // Chassis, drawn from the owner's body-off photos. Positions are estimates; only the 80 mm plate width is measured.
  box(365,8,80,dark, -17,50);                                                       // floor plate, 80 wide
  for (const sz of [1,-1]) { box(250,22,5,dark, 0,64, sz*38); for (let i = -5; i <= 5; i++) box(3,20,6,grey, i*22,64, sz*38); }   // side rails with lattice ribs
  box(152,30,50,mat(0x2b2e34), 12,70);                                              // battery tray, 152 x 49.5 x 30 from the manual
  box(10,58,74,grey, 150,98); box(10,58,74,grey, -150,98);                          // shock towers
  for (const sx of [1,-1]) for (const sz of [1,-1]) {                              // coil-over shocks
    const lo = [sx*(WB/2 - 4), 58, sz*96], hi = [sx*150, 124, sz*40];
    tube(lo, hi, 4, chrome); tube([lo[0] + (hi[0]-lo[0])*.25, lo[1] + (hi[1]-lo[1])*.25, lo[2] + (hi[2]-lo[2])*.25], hi, 8.5, mat(0x30343b,{roughness:.5}));
    tube([sx*WB/2, 60, sz*(TRACK/2 - TW/2)], [sx*(WB/2 - 30), 58, sz*30], 4.5, dark);   // lower arm
  }
  disc(18,46,mat(0x3a3d44,{metalness:.4, roughness:.4}), -112,74, 8,'z'); disc(15,6,mat(0xc8642a), -112,74, 34,'z');   // motor and its fan
  box(44,20,34,mat(0x24272c), -62,96); box(30,6,30,grey, -62,108);                 // speed control and receiver box
  slab([190,48],[226,70],70,dark,0);                                                // front skid plate
  for (const sz of [1,-1]) { tube([150,127,sz*37],[160,belt - 6,sz*45],3.2,dark); tube([-150,127,sz*37],[-165,floor - 6,sz*51.5],3.2,dark);   // body post arms
    disc(7.5,2.4,dark, 160, belt - 1.2, sz*45,'y'); disc(7.5,2.4,dark, -165, floor - 1.2, sz*51.5,'y'); }                                     // collars the body rests on
  box(14,10,150,dark, 229,76); box(34,8,30,dark, 208,72);    // front bumper bar
  for (const sz of [1,-1]) tube([-195,56,sz*18],[-250,13,sz*18],4,dark);   // wheelie bar arms
  tube([-250,13,-27],[-250,13,27],3,dark);
  disc(11,10,dark, -250,13, 22,'z'); disc(11,10,dark, -250,13, -22,'z');

  tgt = body;
  box(front - cowl, belt - sill, W, red, (front + cowl)/2, (sill + belt)/2);       // hood
  box(cowl - cabBack, belt - sill, W, red, (cowl + cabBack)/2, (sill + belt)/2);  // cab, lower half
  const house = (inset, m, wid) => { const s = new T.Shape();
    s.moveTo(cabBack + inset, belt); s.lineTo(cowl - inset*1.6, belt); s.lineTo(85 - inset*.4, roof - inset); s.lineTo(cabBack + 6 + inset, roof - inset); s.closePath();
    const me = new T.Mesh(new T.ExtrudeGeometry(s,{depth:wid, bevelEnabled:false}), m); me.position.z = -wid/2; tgt.add(me); };
  house(0, red, 150); house(7, glass, 151.6);
  slab([107,166],[88,204],132,glass,1);            // windshield
  slab([cabBack + .7,166],[cabBack + 5.3,204],126,glass,-1);  // rear window

  const bedLen = cabBack - rear;
  box(bedLen, floor - sill, W, red, (cabBack + rear)/2, (sill + floor)/2);         // bed floor
  for (const sz of [1,-1]) box(bedLen, belt - floor, 16, red, (cabBack + rear)/2, (floor + belt)/2, sz*(W/2 - 8));  // bed sides, 132 inside
  box(8, belt - floor, W, red, rear + 4, (floor + belt)/2);                        // tailgate

  box(3,32,148,chrome, front + 1.5, 137); box(2,25,112,dark, front + 3.2, 137);    // plain grille panel
  box(12,17,157,chrome, front + 5, 109);                                           // front bumper
  for (const sz of [1,-1]){ disc(8.5,4,chrome, front + 3.5,137, sz*61,'x'); disc(6,5,lens, front + 4,137, sz*61,'x'); }

  const rb = 65, top = floor + 100 - 4;            // roll bar: 138 outside, 100 above the bed floor
  for (const sz of [1,-1]){ tube([cabBack - 10,floor,sz*rb],[cabBack - 10,top,sz*rb],4,dark); tube([cabBack - 10,top,sz*rb],[cabBack - 120,floor,sz*60],4,dark); }
  tube([cabBack - 10,top,-rb - 4],[cabBack - 10,top,rb + 4],4,dark);

  tgt = g;
  for (const sz of [1,-1]){ disc(3.2,9,dark, 160, belt + 4.5, sz*45,'y'); disc(3.2,9,dark, -165, floor + 4.5, sz*51.5,'y'); }   // body posts: 90 front, 103 rear
  return g;
}
const MODELS = {f100:buildF100};
const view = {ready:false, az:0.7, spin:true, raf:0};
function modelShow(){
  const wrap = $('modelWrap'), build = truckBuilder();
  if (!window.THREE || !build){ wrap.hidden = true; cancelAnimationFrame(view.raf); view.raf = 0; return; }
  wrap.hidden = false;
  const T = window.THREE, canvas = $('modelCanvas');
  try {
    if (!view.ready){
      view.renderer = new T.WebGLRenderer({canvas, antialias:true, alpha:true});
      view.scene = new T.Scene();
      view.camera = new T.PerspectiveCamera(32, 2, 10, 6000);
      view.scene.add(new T.HemisphereLight(0xffffff, 0x50545c, 1.0));
      const sun = new T.DirectionalLight(0xffffff, 0.85); sun.position.set(400,700,500); view.scene.add(sun);
      const pad = new T.Mesh(new T.CircleGeometry(430,64), new T.MeshBasicMaterial({color:0x7f8894, transparent:true, opacity:.16}));
      pad.rotation.x = -Math.PI/2; view.scene.add(pad); view.pad = pad;
      let last = null;
      canvas.addEventListener('pointerdown', e => { last = e.clientX; view.spin = false; canvas.setPointerCapture(e.pointerId); canvas.style.cursor = 'grabbing'; });
      canvas.addEventListener('pointermove', e => { if (last === null) return; view.az -= (e.clientX - last) * 0.01; last = e.clientX; frame(); });
      const up = () => { last = null; canvas.style.cursor = 'grab'; };
      canvas.addEventListener('pointerup', up); canvas.addEventListener('pointercancel', up);
      addEventListener('resize', frame);
      if (matchMedia('(prefers-reduced-motion: reduce)').matches) view.spin = false;
      view.ready = true;
    }
    if (view.key !== truckViewKey()){ if (view.model) view.scene.remove(view.model); view.model = build(T); view.scene.add(view.model); view.key = truckViewKey(); view.hasBody = !!view.model.userData.body; const bx = new T.Box3().setFromObject(view.model), sz = bx.getSize(new T.Vector3()); view.span = Math.max(sz.x, sz.z * 1.25, sz.y * 1.6); view.pad.scale.setScalar(view.span / 480); }
    if (view.model && view.model.userData.body) view.model.userData.body.visible = !state.bodyOff;
    const tg = $('bodyToggle'); if (tg) { tg.hidden = !view.hasBody; tg.textContent = state.bodyOff ? 'Body on' : 'Body off'; tg.setAttribute('aria-pressed', String(!!state.bodyOff)); }
  } catch (e) { wrap.hidden = true; return; }
  let prev = 0;
  function frame(ts){
    const w = canvas.clientWidth, h = canvas.clientHeight; if (!w || !h) return;
    const pr = Math.min(devicePixelRatio || 1, 2);
    if (canvas.width !== Math.round(w*pr) || canvas.height !== Math.round(h*pr)){ view.renderer.setPixelRatio(pr); view.renderer.setSize(w, h, false); view.camera.aspect = w/h; view.camera.updateProjectionMatrix(); }
    const k = (view.span || 480) / 480, R = (w/h < 1.3 ? 1120 : 900) * k, el = 0.3;
    view.camera.position.set(Math.cos(view.az)*Math.cos(el)*R, 115 * k + Math.sin(el)*R, Math.sin(view.az)*Math.cos(el)*R);
    view.camera.lookAt(-10 * k, 100 * k, 0);
    view.renderer.render(view.scene, view.camera);
  }
  function loop(ts){ if (view.spin){ view.az += prev ? (ts - prev) * 0.00025 : 0; prev = ts; } frame(); view.raf = view.spin ? requestAnimationFrame(loop) : 0; }
  cancelAnimationFrame(view.raf); view.raf = requestAnimationFrame(loop);
}

