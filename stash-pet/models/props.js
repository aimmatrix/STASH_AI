// stash-pet/models/props.js
//
// Small props built in code: the paper plane, the ball, the bottle cap, the goal jar, the tick
// stamp and the bill, the party popper and its confetti. Pictures only, never words or numbers.
import * as THREE from 'three';
import { RoundedBoxGeometry } from 'three/addons/geometries/RoundedBoxGeometry.js';
import { PALETTE, canvasTex, clamp, col, grp, lerp, mesh, mulberry, phys, smooth, tickShape } from './shared.js';

/* Faint grey bars, like the lines on a receipt or a bill. No text. */
function linesTex(w, h, o = {}) {
  return canvasTex(w, h, (x, W, H) => {
    x.fillStyle = o.bg || '#fafaf9'; x.fillRect(0, 0, W, H);
    const r = mulberry(o.seed || 7);
    if (o.header) { x.fillStyle = o.header; x.fillRect(0, 0, W, H * 0.12); }
    x.fillStyle = o.ink || '#cbd5e1';
    const top = H * (o.header ? 0.2 : 0.08), gap = H * (o.gap || 0.055);
    for (let y = top; y < H * (o.bottom || 0.92); y += gap) {
      x.fillRect(W * 0.1, y, W * (0.25 + r() * 0.35), H * 0.012 + 1);
      if (o.twoCol !== false) x.fillRect(W * 0.72, y, W * 0.16, H * 0.012 + 1);
    }
    if (o.box) { x.strokeStyle = '#94a3b8'; x.lineWidth = Math.max(2, W * 0.012); x.setLineDash([W * 0.03, W * 0.02]); x.strokeRect(...o.box.map((v, i) => v * (i % 2 ? H : W))); x.setLineDash([]); }
    if (o.zigzag) { x.fillStyle = '#0b1220'; x.globalCompositeOperation = 'destination-out'; const n = 10; for (let i = 0; i < n; i++) { x.beginPath(); x.moveTo(i * W / n, H); x.lineTo((i + 0.5) * W / n, H - W / n * 0.6); x.lineTo((i + 1) * W / n, H); x.fill(); } x.globalCompositeOperation = 'source-over'; }
  });
}

/* ===================================================================== */
/* Paper plane: hand prop (pinch). setFold(0..1): 0 is a flat receipt sheet hanging from
   the fingers (origin at the middle of its top edge, like the scene's receipt); 0.45 is the
   sheet folded in half down its length; 1 is a dart with its nose along +z, wings level, the
   fingers pinching under the keel (origin at the keel's middle). Safe every frame.          */
const PU = [-1, -0.72, -0.48, -0.26, -0.12, 0, 0.12, 0.26, 0.48, 0.72, 1], PK = 0.26, PV = 14;
export function buildPaperPlane() {
  const g = grp(null); g.name = 'paperPlane';
  const SW = 0.12, SL = 0.3; // sheet width and length
  const nu = PU.length, nv = PV + 1, n = nu * nv;
  const F0 = new Float32Array(n * 3), F1 = new Float32Array(n * 3), F2 = new Float32Array(n * 3);
  const uv = new Float32Array(n * 2), idx = [];
  const kDepth = (v) => 0.012 + 0.026 * (1 - v), span = (v) => 0.078 * Math.pow(1 - v, 0.75);
  for (let j = 0; j < nv; j++) {
    const v = j / PV;
    for (let i = 0; i < nu; i++) {
      const u = PU[i], k = (j * nu + i) * 3, au = Math.abs(u), su = Math.sign(u);
      uv[(j * nu + i) * 2] = (u + 1) / 2; uv[(j * nu + i) * 2 + 1] = 1 - v;
      // flat: the sheet in the xy plane, centred, top edge (v = 0) at +y
      F0[k] = u * SW / 2; F0[k + 1] = SL / 2 - v * SL; F0[k + 2] = 0.002 * Math.sin(v * 9);
      // folded in half down the middle: the halves close back like a book
      F1[k] = u * SW / 2 * 0.3; F1[k + 1] = SL / 2 - v * SL; F1[k + 2] = -au * SW / 2 * 0.9;
      // the dart (still in the sheet's frame: nose at the bottom, keel toward -z, wings out in x)
      const y = 0.14 - v * 0.28;
      if (au <= PK) { const f = au / PK; F2[k] = su * 0.003 * f; F2[k + 1] = y; F2[k + 2] = -kDepth(v) * (1 - f); }
      else { const s = (au - PK) / (1 - PK); F2[k] = su * (0.003 + s * span(v)); F2[k + 1] = y; F2[k + 2] = s * 0.012; }
    }
  }
  for (let j = 0; j < PV; j++) for (let i = 0; i < nu - 1; i++) { const a = j * nu + i, b = a + nu; idx.push(a, b, a + 1, b, b + 1, a + 1); }
  const pos = new Float32Array(F0);
  const geo = new THREE.BufferGeometry();
  geo.setIndex(idx);
  geo.setAttribute('position', new THREE.BufferAttribute(pos, 3).setUsage(THREE.DynamicDrawUsage));
  geo.setAttribute('uv', new THREE.BufferAttribute(uv, 2));
  geo.boundingSphere = new THREE.Sphere(new THREE.Vector3(), 0.2);
  const paper = new THREE.MeshPhysicalMaterial({ map: linesTex(128, 320, { zigzag: true, seed: 3 }), roughness: 0.92, side: THREE.DoubleSide, flatShading: true, alphaTest: 0.5 });
  const sheet = mesh(geo, paper, g, 'sheet');
  const D_MID = kDepth(0.5);
  g.userData.grip = 'pinch';
  g.userData.fold = 0;
  g.userData.setFold = (t) => {
    const f = clamp(Number(t) || 0, 0, 1);
    g.userData.fold = f;
    let a, b, e;
    if (f <= 0.45) { a = F0; b = F1; e = smooth(f / 0.45); } else { a = F1; b = F2; e = smooth((f - 0.45) / 0.55); }
    for (let i = 0; i < pos.length; i++) pos[i] = a[i] + (b[i] - a[i]) * e;
    geo.attributes.position.needsUpdate = true;
    const turn = f <= 0.45 ? 0 : e; // the last part also lays it flat, nose forward
    sheet.rotation.x = -Math.PI / 2 * turn;
    sheet.position.y = lerp(-SL / 2, D_MID, turn);
  };
  g.userData.setFold(0);
  return g;
}

/* ===================================================================== */
/* Ball: hand prop (fist). A soft toy ball in six colours. Origin at its centre. */
export const BALL_RADIUS = 0.075;
export function buildBall() {
  const g = grp(null); g.name = 'ball';
  const cols = ['#34d399', '#fb7185', '#fbbf24', '#7dd3fc', '#c4b5fd', '#f8fafc'];
  const tex = canvasTex(256, 128, (x, W, H) => {
    cols.forEach((c, i) => { x.fillStyle = c; x.fillRect(i * W / 6, 0, W / 6 + 1, H); });
    x.fillStyle = '#f8fafc'; x.fillRect(0, 0, W, H * 0.07); x.fillRect(0, H * 0.93, W, H * 0.07);
  });
  const m = new THREE.MeshPhysicalMaterial({ map: tex, roughness: 0.48, clearcoat: 0.5, clearcoatRoughness: 0.3, sheen: 0.5, sheenColor: new THREE.Color('#ffffff') });
  mesh(new THREE.SphereGeometry(BALL_RADIUS, 36, 24), m, g, 'ball');
  const cap = col('#f8fafc', { roughness: 0.4 });
  [-1, 1].forEach((s) => { const c = mesh(new THREE.SphereGeometry(0.012, 12, 8), cap, g, 'cap'); c.position.y = s * BALL_RADIUS * 0.98; c.scale.y = 0.4; });
  g.userData.grip = 'fist';
  g.userData.radius = BALL_RADIUS;
  return g;
}

/* ===================================================================== */
/* Bottle cap: hand prop (pinch). A crimped crown cap, coral with a white ring. Origin at
   its centre; it is 0.02 tall (userData.halfHeight for balancing it on something).   */
export function buildBottleCap() {
  const g = grp(null); g.name = 'bottleCap';
  const capM = phys(PALETTE.coral, { roughness: 0.3, metalness: 0.35, clearcoat: 0.8 });
  const H = 0.02, R = 0.04;
  const top = mesh(new THREE.CylinderGeometry(R * 0.96, R * 0.98, 0.005, 40), capM, g, 'top'); top.position.y = H / 2 - 0.0025;
  const skirt = new THREE.CylinderGeometry(R, R * 1.07, H - 0.004, 84, 2, true);
  { const p = skirt.attributes.position; for (let i = 0; i < p.count; i++) { const x = p.getX(i), z = p.getZ(i), a = Math.atan2(z, x), k = 1 + 0.055 * Math.max(0, Math.cos(a * 21)); p.setX(i, x * k); p.setZ(i, z * k); } skirt.computeVertexNormals(); }
  const sk = mesh(skirt, new THREE.MeshPhysicalMaterial({ color: PALETTE.coral, roughness: 0.3, metalness: 0.35, clearcoat: 0.8, side: THREE.DoubleSide }), g, 'skirt'); sk.position.y = -0.002;
  const ring = mesh(new THREE.TorusGeometry(R * 0.6, 0.0035, 8, 40), col('#f8fafc', { roughness: 0.3 }), g, 'ring'); ring.rotation.x = Math.PI / 2; ring.position.y = H / 2 + 0.0004; ring.scale.z = 0.4;
  const dot = mesh(new THREE.CylinderGeometry(R * 0.22, R * 0.22, 0.001, 24), col('#f8fafc', { roughness: 0.3 }), g, 'dot'); dot.position.y = H / 2 + 0.0006;
  g.userData.grip = 'pinch';
  g.userData.halfHeight = H / 2;
  return g;
}

/* ===================================================================== */
/* Goal jar: floor or shelf prop, origin at its base. setFill(0..1) raises a soft gold fill
   inside the glass (no marks, no numbers). Extra: child `star` sits above the lid,
   hidden; userData.setStar(0..1) pops it out (0 hidden, 1 settled).                    */
export const JAR = { radius: 0.11, height: 0.27, fillMax: 0.2 };
export function buildGoalJar() {
  const g = grp(null); g.name = 'goalJar';
  const R = JAR.radius;
  const prof = [[0, 0], [R * 0.8, 0], [R * 0.97, 0.02], [R, 0.06], [R, 0.18], [R * 0.9, 0.215], [R * 0.74, 0.228], [R * 0.74, 0.24]].map(([x, y]) => new THREE.Vector2(x, y));
  const glass = mesh(new THREE.LatheGeometry(prof, 40), new THREE.MeshPhysicalMaterial({ color: '#e0f2fe', roughness: 0.08, metalness: 0, transparent: true, opacity: 0.3, clearcoat: 1, side: THREE.DoubleSide, depthWrite: false }), g, 'glass');
  glass.castShadow = false; glass.renderOrder = 2;
  const lidM = phys(PALETTE.mint, { roughness: 0.35 });
  const lid = mesh(new THREE.CylinderGeometry(R * 0.8, R * 0.8, 0.04, 40), lidM, g, 'lid'); lid.position.y = 0.24 + 0.02;
  const lidTop = mesh(new THREE.SphereGeometry(R * 0.8, 40, 10, 0, Math.PI * 2, 0, Math.PI / 2), lidM, g); lidTop.scale.y = 0.18; lidTop.position.y = 0.28;
  const knob = mesh(new THREE.SphereGeometry(0.018, 16, 10), col('#f8fafc', { roughness: 0.35 }), g, 'knob'); knob.position.y = 0.295;
  const rim = mesh(new THREE.TorusGeometry(R * 0.8, 0.006, 8, 40), col(PALETTE.mintDeep, { roughness: 0.4 }), g); rim.rotation.x = Math.PI / 2; rim.position.y = 0.242;
  // the fill: a straight-sided slug that grows from the floor of the jar, with a soft domed top
  const fillM = phys('#fbbf24', { roughness: 0.3, clearcoat: 0.9, emissive: new THREE.Color('#b45309'), emissiveIntensity: 0.25 });
  const body = new THREE.CylinderGeometry(R * 0.9, R * 0.9, 1, 40); body.translate(0, 0.5, 0);
  const fill = mesh(body, fillM, g, 'fill'); fill.position.y = 0.012; fill.castShadow = false;
  const dome = mesh(new THREE.SphereGeometry(R * 0.9, 40, 8, 0, Math.PI * 2, 0, Math.PI / 2), fillM, g, 'fillTop'); dome.scale.y = 0.12; dome.castShadow = false;
  const shine = mesh(new THREE.PlaneGeometry(0.018, 0.12), new THREE.MeshBasicMaterial({ color: '#ffffff', transparent: true, opacity: 0.35, depthWrite: false }), g, 'shine');
  shine.position.set(-R * 0.55, 0.12, R * 0.84); shine.rotation.y = -0.55; shine.castShadow = false; shine.renderOrder = 3;
  // a sticker with a little star on the front (a picture, not a figure)
  const stickerT = canvasTex(64, 64, (x, W, H) => { x.fillStyle = '#f8fafc'; x.beginPath(); x.arc(W / 2, H / 2, W / 2 - 1, 0, 7); x.fill(); x.fillStyle = '#34d399'; starPath(x, W / 2, H / 2, W * 0.32, W * 0.14); x.fill(); });
  const sticker = mesh(new THREE.CircleGeometry(0.03, 24), new THREE.MeshPhysicalMaterial({ map: stickerT, roughness: 0.6, transparent: true }), g, 'sticker'); sticker.position.set(0, 0.12, R + 0.002); sticker.castShadow = false;
  // the star that pops out on "goal hit"
  const star = grp(g, 0, 0.36, 0, 'star');
  const sg = new THREE.ExtrudeGeometry(starShape(0.06, 0.027), { depth: 0.018, bevelEnabled: true, bevelThickness: 0.006, bevelSize: 0.005, bevelSegments: 2 }); sg.center();
  mesh(sg, phys('#fbbf24', { roughness: 0.25, emissive: new THREE.Color('#f59e0b'), emissiveIntensity: 0.6 }), star, 'starMesh');
  star.visible = false;
  g.userData.fill = 0;
  g.userData.setFill = (t) => {
    const f = clamp(Number(t) || 0, 0, 1);
    g.userData.fill = f;
    const h = f * JAR.fillMax;
    fill.visible = dome.visible = f > 0.003;
    fill.scale.y = Math.max(h, 1e-4);
    dome.position.y = 0.012 + h;
  };
  g.userData.setStar = (t) => {
    const k = clamp(Number(t) || 0, 0, 1);
    star.visible = k > 0.001;
    const s = k < 0.6 ? smooth(k / 0.6) * 1.25 : lerp(1.25, 1, smooth((k - 0.6) / 0.4)); // overshoots, then settles
    star.scale.setScalar(Math.max(s, 1e-3));
    star.position.y = 0.3 + 0.08 * smooth(k / 0.6);
    star.rotation.y = (1 - k) * Math.PI * 2;
  };
  g.userData.setFill(0.4);
  return g;
}
function starShape(R, r) { const s = new THREE.Shape(); for (let i = 0; i < 10; i++) { const a = i / 10 * Math.PI * 2 + Math.PI / 2, rad = i % 2 ? r : R; const x = Math.cos(a) * rad, y = Math.sin(a) * rad; if (i) s.lineTo(x, y); else s.moveTo(x, y); } s.closePath(); return s; }
function starPath(x, cx, cy, R, r) { x.beginPath(); for (let i = 0; i < 10; i++) { const a = i / 10 * Math.PI * 2 - Math.PI / 2, rad = i % 2 ? r : R; x.lineTo(cx + Math.cos(a) * rad, cy + Math.sin(a) * rad); } x.closePath(); }

/* ===================================================================== */
/* Tick stamp: hand prop (fist). Origin at the middle of the handle, where the fist closes;
   the rubber pad faces down, its face userData.padY below the origin. The pad's raised
   picture is a tick.                                                                      */
export function buildStamp() {
  const g = grp(null); g.name = 'stamp';
  const wood = col('#c2763a', { roughness: 0.45, clearcoat: 0.8 });
  const knob = mesh(new THREE.SphereGeometry(0.04, 28, 18), wood, g, 'knob'); knob.position.y = 0.06; knob.scale.y = 0.85;
  const stem = mesh(new THREE.CylinderGeometry(0.022, 0.026, 0.1, 20), wood, g, 'handle'); stem.position.y = 0.0;
  const collar = mesh(new THREE.CylinderGeometry(0.034, 0.04, 0.016, 24), col(PALETTE.slate, { roughness: 0.4 }), g, 'collar'); collar.position.y = -0.055;
  const block = mesh(new RoundedBoxGeometry(0.12, 0.034, 0.085, 3, 0.012), phys(PALETTE.mint, { roughness: 0.35 }), g, 'block'); block.position.y = -0.078;
  const pad = mesh(new RoundedBoxGeometry(0.108, 0.012, 0.074, 2, 0.004), col('#14532d', { roughness: 0.8, clearcoat: 0 }), g, 'pad'); pad.position.y = -0.099;
  const tg = new THREE.ExtrudeGeometry(tickShape(0.06, 0.24), { depth: 0.004, bevelEnabled: false }); tg.rotateX(Math.PI / 2);
  const tick = mesh(tg, col('#22c55e', { roughness: 0.6, clearcoat: 0 }), g, 'tick'); tick.position.y = -0.105; tick.rotation.y = Math.PI; tick.scale.x = -1; // reads the right way round on the paper
  g.userData.grip = 'fist';
  g.userData.padY = -0.109;
  return g;
}

/* ===================================================================== */
/* Bill sheet: a sheet of paper lying flat (origin at its middle, on the floor or table it
   lies on), with a header bar, grey lines and a dashed box. Child `tick` (a green tick in
   the box) is hidden until stamped. Extra: userData.setTick(0..1) shows it with a small
   squash-in (0 hidden, 1 settled); tick.visible works too.                                */
export function buildBillSheet() {
  const g = grp(null); g.name = 'billSheet';
  const W = 0.26, L = 0.34;
  const geo = new THREE.PlaneGeometry(W, L, 8, 10); geo.rotateX(-Math.PI / 2);
  { const p = geo.attributes.position; for (let i = 0; i < p.count; i++) { const x = p.getX(i) / (W / 2), z = p.getZ(i) / (L / 2); p.setY(i, 0.0015 + 0.008 * Math.pow(Math.max(Math.abs(x), Math.abs(z)), 4)); } geo.computeVertexNormals(); }
  const tex = linesTex(256, 336, { header: '#c4b5fd', seed: 11, bottom: 0.66, box: [0.6, 0.72, 0.28, 0.2] });
  const sheet = mesh(geo, new THREE.MeshPhysicalMaterial({ map: tex, roughness: 0.92, side: THREE.DoubleSide }), g, 'sheet'); sheet.castShadow = false;
  const tg = new THREE.ExtrudeGeometry(tickShape(0.07, 0.24), { depth: 0.002, bevelEnabled: false }); tg.rotateX(-Math.PI / 2);
  const tick = mesh(tg, phys('#16a34a', { roughness: 0.7, clearcoat: 0.2 }), g, 'tick');
  tick.position.set(W * (0.74 - 0.5), 0.004, L * (0.82 - 0.5)); tick.castShadow = false; tick.visible = false;
  g.userData.setTick = (t) => {
    const k = clamp(Number(t) || 0, 0, 1);
    tick.visible = k > 0.001;
    const s = 1 + 0.35 * (1 - smooth(k));
    tick.scale.set(s, 1, s);
  };
  return g;
}

/* ===================================================================== */
/* Party popper: hand prop (fist). A striped cone, open end up, with a gold foil cap and a
   pull string below. Origin at the fist, a third of the way up the cone. Extras: child
   `mouth` marks the open end (put the confetti there); child `cap` is the foil, and
   userData.setPopped(bool) hides it.                                                     */
export function buildPartyPopper() {
  const g = grp(null); g.name = 'partyPopper';
  const tex = canvasTex(128, 128, (x, W, H) => { x.fillStyle = '#f8fafc'; x.fillRect(0, 0, W, H); x.fillStyle = PALETTE.coral; for (let i = -W; i < W * 2; i += 32) { x.beginPath(); x.moveTo(i, 0); x.lineTo(i + 16, 0); x.lineTo(i + 16 + H * 0.6, H); x.lineTo(i + H * 0.6, H); x.fill(); } }, { repeat: [2, 1] });
  const cone = mesh(new THREE.CylinderGeometry(0.048, 0.016, 0.18, 32, 1, true), new THREE.MeshPhysicalMaterial({ map: tex, roughness: 0.45, clearcoat: 0.6, side: THREE.DoubleSide }), g, 'cone'); cone.position.y = 0.03;
  const lip = mesh(new THREE.TorusGeometry(0.048, 0.006, 8, 32), col(PALETTE.coral, { roughness: 0.4 }), g, 'lip'); lip.rotation.x = Math.PI / 2; lip.position.y = 0.12;
  const base = mesh(new THREE.SphereGeometry(0.018, 16, 10), col(PALETTE.coral, { roughness: 0.4 }), g, 'base'); base.position.y = -0.06;
  const cap = mesh(new THREE.SphereGeometry(0.047, 28, 8, 0, Math.PI * 2, 0, Math.PI / 2), phys('#fbbf24', { roughness: 0.2, metalness: 0.6 }), g, 'cap'); cap.position.y = 0.12; cap.scale.y = 0.35;
  grp(g, 0, 0.125, 0, 'mouth');
  const string = new THREE.CatmullRomCurve3([new THREE.Vector3(0, -0.07, 0), new THREE.Vector3(0.012, -0.11, 0.01), new THREE.Vector3(-0.006, -0.15, 0.004), new THREE.Vector3(0.006, -0.18, 0)]);
  mesh(new THREE.TubeGeometry(string, 16, 0.0028, 6), col('#f8fafc', { roughness: 0.7 }), g, 'string');
  const pull = mesh(new THREE.TorusGeometry(0.012, 0.004, 8, 18), col(PALETTE.coral, { roughness: 0.4 }), g, 'pull'); pull.position.set(0.006, -0.195, 0);
  g.userData.grip = 'fist';
  g.userData.setPopped = (on) => { cap.visible = !on; };
  return g;
}

/* ===================================================================== */
/* Confetti: a burst of 72 paper pieces from the group's origin, upward in a cone (turn
   the group to aim it). userData.update(t) with t from 0 to 1 plays the burst (about 1.6 s
   of flight if t runs at 1/1.6 per second); 0 and 1 hide it. Deterministic, and it
   allocates nothing per frame. userData.duration is the suggested length in seconds.     */
const CONFETTI_N = 72, CONFETTI_T = 1.6;
const _m = new THREE.Matrix4(), _q = new THREE.Quaternion(), _p = new THREE.Vector3(), _s = new THREE.Vector3(), _ax = new THREE.Vector3();
export function buildConfetti() {
  const g = grp(null); g.name = 'confetti';
  const geo = new THREE.PlaneGeometry(0.02, 0.032);
  const mat = new THREE.MeshStandardMaterial({ roughness: 0.55, side: THREE.DoubleSide, emissive: new THREE.Color('#222222') });
  const im = new THREE.InstancedMesh(geo, mat, CONFETTI_N); im.name = 'pieces';
  im.instanceMatrix.setUsage(THREE.DynamicDrawUsage); im.castShadow = false; im.frustumCulled = false;
  g.add(im);
  const r = mulberry(42), cols = ['#34d399', '#fb7185', '#fbbf24', '#7dd3fc', '#c4b5fd', '#f8fafc'];
  const P = new Float32Array(CONFETTI_N * 10); // vx vy vz, axis xyz, spin, phase, size, delay
  const c = new THREE.Color();
  for (let i = 0; i < CONFETTI_N; i++) {
    const a = r() * Math.PI * 2, tilt = Math.pow(r(), 0.7) * 0.62, sp = 1.5 + r() * 1.3;
    const k = i * 10;
    P[k] = Math.sin(tilt) * Math.cos(a) * sp; P[k + 1] = Math.cos(tilt) * sp; P[k + 2] = Math.sin(tilt) * Math.sin(a) * sp;
    _ax.set(r() - 0.5, r() - 0.5, r() - 0.5).normalize(); P[k + 3] = _ax.x; P[k + 4] = _ax.y; P[k + 5] = _ax.z;
    P[k + 6] = 8 + r() * 14; P[k + 7] = r() * 6.28; P[k + 8] = 0.7 + r() * 0.6; P[k + 9] = r() * 0.06;
    im.setColorAt(i, c.set(cols[i % cols.length]));
  }
  im.instanceColor.needsUpdate = true;
  const DRAG = 2.4, GRAV = -2.2;
  g.userData.duration = CONFETTI_T;
  g.userData.update = (t) => {
    const u = Number(t) || 0;
    if (u <= 0 || u >= 1) { im.visible = false; return; }
    im.visible = true;
    for (let i = 0; i < CONFETTI_N; i++) {
      const k = i * 10, tau = Math.max(0, u * CONFETTI_T - P[k + 9]);
      const e = (1 - Math.exp(-DRAG * tau)) / DRAG;
      _p.set(P[k] * e, P[k + 1] * e + (GRAV / DRAG) * (tau - e), P[k + 2] * e);
      _p.x += 0.025 * Math.sin(tau * 7 + P[k + 7]) * Math.min(1, tau * 2); // flutter as it falls
      _ax.set(P[k + 3], P[k + 4], P[k + 5]);
      _q.setFromAxisAngle(_ax, P[k + 7] + tau * P[k + 6]);
      const sc = P[k + 8] * Math.min(1, tau * 12) * (u > 0.8 ? 1 - (u - 0.8) / 0.2 : 1);
      _s.set(sc, sc, sc);
      im.setMatrixAt(i, _m.compose(_p, _q, _s));
    }
    im.instanceMatrix.needsUpdate = true;
  };
  g.userData.update(0);
  return g;
}

