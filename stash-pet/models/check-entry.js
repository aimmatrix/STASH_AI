// stash-pet/models/check-entry.js
//
// The script behind stash-pet/models-check.html (a local check page, never shipped). Build:
//   node stash-pet/models/build-check.mjs     (needs three 0.160.0 + esbuild 0.24.0, --no-save)
// Views (?view=): grid (every model on its own), stages (the bot at baby/kid/teen/grown with
// the floor props round it), hands (each hand prop in the bot's hand), one (?model=name).
// Every control also reads from the URL (?fold=1&door=0.8 ...) so screenshots are repeatable.
import * as THREE from 'three';
import { RoundedBoxGeometry } from 'three/addons/geometries/RoundedBoxGeometry.js';
import { RoomEnvironment } from 'three/addons/environments/RoomEnvironment.js';
import { OrbitControls } from 'three/addons/controls/OrbitControls.js';
import * as MOD from './index.js';
import { BODY, BODY_R, BODY_Y, STAGE_SCALE, phys, col, glowMat } from './shared.js';

const $ = (s) => document.querySelector(s);
const qs = new URLSearchParams(location.search);
const canvas = $('#c');
const renderer = new THREE.WebGLRenderer({ canvas, antialias: true, preserveDrawingBuffer: true });
renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, 2));
renderer.toneMapping = THREE.ACESFilmicToneMapping; renderer.toneMappingExposure = 0.86;
renderer.shadowMap.enabled = true; renderer.shadowMap.type = THREE.PCFSoftShadowMap;
renderer.setScissorTest(true);
const pmrem = new THREE.PMREMGenerator(renderer);
const envTex = pmrem.fromScene(new RoomEnvironment(), 0.04).texture;

/* ---- the stage, as in scene.js: navy backdrop, lights, a soft floor disc ---- */
function bgTex() { const c = document.createElement('canvas'); c.width = 64; c.height = 256; const x = c.getContext('2d'); const g = x.createRadialGradient(32, 100, 0, 32, 110, 190); g.addColorStop(0, '#2a3f66'); g.addColorStop(0.48, '#182644'); g.addColorStop(1, '#0f182b'); x.fillStyle = g; x.fillRect(0, 0, 64, 256); const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace; return t; }
const BG = bgTex();
function floorTex() { const c = document.createElement('canvas'); c.width = c.height = 256; const x = c.getContext('2d'); const g = x.createRadialGradient(128, 128, 0, 128, 128, 128); g.addColorStop(0, 'rgba(148,170,210,0.20)'); g.addColorStop(0.55, 'rgba(120,140,180,0.08)'); g.addColorStop(1, 'rgba(0,0,0,0)'); x.fillStyle = g; x.fillRect(0, 0, 256, 256); const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace; return t; }
const FLOOR = floorTex();
function makeStage(floorR = 2.6) {
  const s = new THREE.Scene(); s.background = BG; s.environment = envTex;
  s.add(new THREE.HemisphereLight(0xdde8ff, 0x1a2338, 0.85));
  const key = new THREE.DirectionalLight(0xfff6ea, 2.3); key.position.set(2.4, 4.2, 3.2); key.castShadow = true; key.shadow.mapSize.set(1024, 1024);
  Object.assign(key.shadow.camera, { left: -3, right: 3, top: 3.2, bottom: -2.4, near: 0.5, far: 14 }); key.shadow.bias = -0.0004; key.shadow.normalBias = 0.025; s.add(key);
  const rim = new THREE.DirectionalLight(0x7dd3fc, 1.7); rim.position.set(-3, 2.6, -3.2); s.add(rim);
  const fill = new THREE.DirectionalLight(0xc4b5fd, 0.5); fill.position.set(-3, 1.2, 2.5); s.add(fill);
  const floor = new THREE.Mesh(new THREE.CircleGeometry(floorR, 64), new THREE.MeshBasicMaterial({ map: FLOOR, transparent: true, depthWrite: false })); floor.rotation.x = -Math.PI / 2; s.add(floor);
  const ring = new THREE.Mesh(new THREE.RingGeometry(floorR * 0.623, floorR * 0.633, 96), new THREE.MeshBasicMaterial({ color: 0x34d399, transparent: true, opacity: 0.16, depthWrite: false })); ring.rotation.x = -Math.PI / 2; ring.position.y = 0.003; s.add(ring);
  const sh = new THREE.Mesh(new THREE.PlaneGeometry(9, 9), new THREE.ShadowMaterial({ opacity: 0.3 })); sh.rotation.x = -Math.PI / 2; sh.position.y = 0.002; sh.receiveShadow = true; s.add(sh);
  return s;
}

/* ---- a simple stand-in bot, from the scene's own measurements (not the real bot) ---- */
const shellM = phys('#eef2f7', { sheen: 0.4, sheenColor: new THREE.Color('#ffffff'), sheenRoughness: 0.6 });
const shadeM = phys('#c3ccd9', { roughness: 0.5 });
function proxyBot(stage) {
  const root = new THREE.Group(); root.name = 'proxyBot';
  const baby = stage === 'baby';
  const m = (geo, mat, parent, x = 0, y = 0, z = 0) => { const o = new THREE.Mesh(geo, mat); o.position.set(x, y, z); o.castShadow = o.receiveShadow = true; parent.add(o); return o; };
  const bodyG = new THREE.Group(); root.add(bodyG);
  let headY = 1.24, head = [1.28, 1.08, 1.0, 0.4];
  if (baby) { headY = 0.6; head = [1.12, 1.08, 0.98, 0.48]; [-1, 1].forEach((s) => { const f = m(new THREE.SphereGeometry(1, 20, 14), shadeM, root, s * 0.2, 0.07, 0.08); f.scale.set(0.16, 0.085, 0.19); }); }
  else {
    [-1, 1].forEach((s) => { m(new THREE.CapsuleGeometry(0.1, 0.14, 6, 14), shadeM, root, s * 0.14, 0.2, 0); const f = m(new THREE.SphereGeometry(0.12, 20, 14), shadeM, root, s * 0.14, 0.065, 0.03); f.scale.set(1, 0.62, 1.25); });
    m(new RoundedBoxGeometry(0.8, 0.6, 0.62, 5, BODY_R), shellM, bodyG, 0, BODY_Y, 0);
    m(new RoundedBoxGeometry(0.805, 0.2, 0.625, 4, 0.09), shadeM, bodyG, 0, 0.26, 0);
    const chest = m(new THREE.SphereGeometry(0.07, 20, 14), glowMat('#34d399', 2.4), bodyG, 0, 0.44, 0.305); chest.scale.z = 0.45; chest.name = 'chestLight';
  }
  const h = m(new RoundedBoxGeometry(head[0], head[1], head[2], 6, head[3]), shellM, root, 0, headY, 0);
  const scr = m(new RoundedBoxGeometry(head[0] * 0.74, head[1] * 0.6, 0.02, 3, 0.009), col('#0b1220', { roughness: 0.3, clearcoat: 1 }), h, 0, -0.02, head[2] / 2 + 0.005);
  [-1, 1].forEach((s) => { const e = m(new THREE.SphereGeometry(0.06, 16, 12), glowMat('#34d399', 2), scr, s * 0.18, 0.02, 0.012); e.scale.set(0.8, 1.15, 0.3); });
  m(new THREE.CylinderGeometry(0.026, 0.032, 0.28, 10), shadeM, h, 0, head[1] / 2 + 0.14, 0);
  m(new THREE.SphereGeometry(0.066, 16, 12), glowMat('#34d399', 2.4), h, 0, head[1] / 2 + 0.3, 0);
  // arms: the left hangs, the right reaches forward with its hand up, ready to hold things
  const arms = {};
  if (!baby) [-1, 1].forEach((s) => {
    const a = new THREE.Group(); a.position.set(s * 0.45, 0.6, 0); root.add(a);
    m(new THREE.CapsuleGeometry(0.074, 0.12, 6, 14), shellM, a, 0, -0.095, 0);
    const elbow = new THREE.Group(); elbow.position.y = -0.19; a.add(elbow);
    m(new THREE.CapsuleGeometry(0.068, 0.1, 6, 14), shellM, elbow, 0, -0.085, 0);
    const hand = new THREE.Group(); hand.position.y = -0.205; elbow.add(hand);
    const palm = m(new THREE.SphereGeometry(1, 20, 14), shadeM, hand); palm.scale.set(0.078, 0.084, 0.064);
    if (s > 0) { a.rotation.set(-0.9, 0, 0.18); elbow.rotation.x = -0.9; hand.rotation.x = 1.8; } else a.rotation.z = -0.12;
    arms[s > 0 ? 'right' : 'left'] = hand;
  });
  root.userData = { bodyG, hand: arms.right || null, baby };
  root.scale.setScalar(STAGE_SCALE[stage]);
  return root;
}
// where each grip holds its thing, in the hand's frame (from setGrip in scene.js)
const GRIP_AT = { pinch: [0, 0.09, 0.06], fist: [0, -0.01, 0.05], cradle: [0, 0.2, 0.01], wrap: [0, -0.005, 0.135] };
function holdIn(bot, prop) {
  const hand = bot.userData.hand; if (!hand) return false;
  const at = GRIP_AT[prop.userData.grip] || GRIP_AT.pinch;
  const holder = new THREE.Group(); holder.position.set(at[0], at[1], at[2]); hand.add(holder);
  holder.updateWorldMatrix(true, false);
  const q = new THREE.Quaternion(); holder.getWorldQuaternion(q); holder.quaternion.copy(q.invert()); // held upright, like handUp in the scene
  holder.add(prop); return true;
}

/* ---- the models, with their controls ---- */
const ctl = {};
const read = (id, def) => { const v = qs.get(id); return v == null ? def : v; };
const all = []; // every built copy, for the controls to drive
function track(name, o) { o.userData.__kind = name; all.push(o); return o; }
const B = {
  rack: () => track('rack', MOD.buildBatteryRack()),
  battery: () => track('battery', MOD.buildSpareBattery()),
  chest: () => track('chest', MOD.buildChestPanel()),
  socket: () => track('socket', MOD.buildWallSocket()),
  cable: () => track('cable', MOD.buildPowerCable()),
  plane: () => track('plane', MOD.buildPaperPlane()),
  ball: () => track('ball', MOD.buildBall()),
  cap: () => track('cap', MOD.buildBottleCap()),
  jar: () => track('jar', MOD.buildGoalJar()),
  stamp: () => track('stamp', MOD.buildStamp()),
  bill: () => track('bill', MOD.buildBillSheet()),
  popper: () => track('popper', MOD.buildPartyPopper()),
  confetti: () => track('confetti', MOD.buildConfetti()),
  shelf: () => track('shelf', MOD.buildShelf()),
  ship: () => track('ship', MOD.buildSpaceship()),
};
const LABEL = { rack: 'buildBatteryRack', battery: 'buildSpareBattery', chest: 'buildChestPanel', socket: 'buildWallSocket', cable: 'buildPowerCable', plane: 'buildPaperPlane', ball: 'buildBall', cap: 'buildBottleCap', jar: 'buildGoalJar', stamp: 'buildStamp', bill: 'buildBillSheet', popper: 'buildPartyPopper', confetti: 'buildConfetti', shelf: 'buildShelf', ship: 'buildSpaceship' };

const v3 = (x, y, z) => new THREE.Vector3(x, y, z);
function applyControls() {
  for (const o of all) {
    const u = o.userData, c = u.__over ? { ...ctl, ...u.__over } : ctl;
    switch (u.__kind) {
      case 'rack': u.setFilled(+c.filled); break;
      case 'battery': u.setCharge(+c.charge); break;
      case 'chest': o.getObjectByName('door').rotation.y = +c.door * 1.9; u.setLevel(+c.level); u.setLight(c.light === 'off' ? null : c.light); break;
      case 'socket': u.setOn(c.socketOn === '1'); break;
      case 'plane': u.setFold(+c.fold); break;
      case 'jar': u.setFill(+c.fill); u.setStar(+c.star); break;
      case 'bill': u.setTick(+c.tick); break;
      case 'popper': u.setPopped(+c.confetti > 0); break;
      case 'confetti': u.update(+c.confetti); break;
      case 'ship': u.setStage(+c.stage); u.setColour(c.colour); break;
      case 'cable': if (u.__ends) u.__ends(); else u.setEnds(v3(-0.25, 0.22, -0.1), v3(0.3, 0, 0.2), +c.slack); break;
    }
  }
}

/* ---- views: each is a list of {scene, camera, label} drawn into its own rectangle ---- */
const views = [];
let cols = 1;
function frame(obj, cam, pad = 1.35, dir = v3(0.55, 0.42, 1)) {
  const box = new THREE.Box3().setFromObject(obj); const c = box.getCenter(new THREE.Vector3()); const r = Math.max(box.getSize(new THREE.Vector3()).length() / 2, 0.08);
  const d = (r * pad) / Math.sin((cam.fov * Math.PI / 180) / 2);
  cam.position.copy(c).add(dir.normalize().multiplyScalar(d)); cam.lookAt(c); cam.near = d / 50; cam.far = d * 10; cam.updateProjectionMatrix(); return c;
}
function gridView() {
  cols = 5;
  for (const k of Object.keys(B)) {
    const s = makeStage(0.6); const o = B[k]();
    if (k === 'confetti') { o.position.y = 0.1; }
    if (k === 'battery' || k === 'plane' || k === 'stamp' || k === 'popper') o.position.y = 0.25;
    if (k === 'ball' || k === 'cap') o.position.y = 0.12;
    s.add(o);
    const cam = new THREE.PerspectiveCamera(30, 1, 0.01, 50);
    views.push({ scene: s, camera: cam, label: LABEL[k], fit: o, fixed: k === 'confetti' ? { c: v3(0, 0.75, 0), r: 0.9 } : null });
  }
}
function stagesView() {
  cols = 2;
  for (const st of ['baby', 'kid', 'teen', 'grown']) {
    const s = makeStage();
    const bot = proxyBot(st); s.add(bot);
    if (!bot.userData.baby) { const p = B.chest(); p.position.copy(MOD.CHEST_PANEL_AT); bot.userData.bodyG.add(p); const cl = bot.getObjectByName('chestLight'); if (cl) cl.visible = false; }
    const held = ({ battery: B.battery, plane: B.plane, ball: B.ball, cap: B.cap, stamp: B.stamp, popper: B.popper })[ctl.held] || B.battery;
    const h = held(); if (!holdIn(bot, h)) { h.position.set(0.55, 0.5, 0.55); s.add(h); } // the baby has no arms: shown beside it
    const rack = B.rack(); rack.position.copy(MOD.RACK_AT); rack.rotation.y = -0.4; s.add(rack);
    const sock = B.socket(); sock.position.copy(MOD.WALL_SOCKET_AT); sock.rotation.y = -0.35; s.add(sock);
    const cab = B.cable(); s.add(cab);
    const outlet = sock.getObjectByName('outlet');
    // plug=floor: the cord comes out of the socket and its plug lies loose on the floor (switched off);
    // plug=outlet: the cord runs from the bot's back and its plug is pushed into the socket
    cab.userData.__ends = () => {
      s.updateMatrixWorld(true); const a = outlet.getWorldPosition(new THREE.Vector3()); const n = new THREE.Vector3(0, 0, 1).applyQuaternion(sock.quaternion);
      if (ctl.plug === 'outlet') cab.userData.setEnds(v3(0.12, 0.3, -0.3).multiplyScalar(STAGE_SCALE[st]), a.clone().addScaledVector(n, 0.145), +ctl.slack, n.clone().negate());
      else cab.userData.setEnds(a.clone().addScaledVector(n, 0.02), v3(0.62, 0, 0.55), +ctl.slack);
    };
    const shelf = B.shelf(); shelf.position.copy(MOD.SHELF_AT); s.add(shelf);
    const jar = B.jar(); shelf.getObjectByName('spot1').add(jar);
    const ball = B.ball(); ball.position.y = MOD.BALL_RADIUS; shelf.getObjectByName('spot3').add(ball);
    const ship = B.ship(); ship.position.copy(MOD.SPACESHIP_AT); ship.rotation.y = 0.3; s.add(ship);
    const bill = B.bill(); bill.position.set(0.55, 0, 0.75); bill.rotation.y = -0.3; s.add(bill);
    const cam = new THREE.PerspectiveCamera(34, 1, 0.1, 60); cam.position.set(1.3, 2.0, 5.0); cam.lookAt(0, 0.6, -0.45);
    views.push({ scene: s, camera: cam, label: st + ' (' + STAGE_SCALE[st] + ')' });
  }
}
function handsView() {
  cols = 4;
  const set = [['battery', 'pinch'], ['plane', 'pinch'], ['ball', 'fist'], ['cap', 'pinch'], ['stamp', 'fist'], ['popper', 'fist'], ['plug', 'pinch'], ['chest', '']];
  for (const [k] of set) {
    const s = makeStage(1.2); const bot = proxyBot(ctl.handStage || 'kid'); s.add(bot);
    const cam = new THREE.PerspectiveCamera(30, 1, 0.05, 30);
    if (k === 'chest') {
      if (!bot.userData.baby) { const p = B.chest(); p.position.copy(MOD.CHEST_PANEL_AT); bot.userData.bodyG.add(p); bot.getObjectByName('chestLight').visible = false; const bat = B.battery(); bat.position.y = +ctl.seat * 0.16; p.getObjectByName('socket').add(bat); }
      cam.position.set(0.55, 0.85, 1.6); cam.lookAt(0, 0.42, 0.2);
    } else {
      let prop;
      if (k === 'plug') { const cab = B.cable(); all.pop(); prop = cab.getObjectByName('plug'); cab.remove(prop); prop.position.set(0, 0, 0); prop.quaternion.identity(); prop.rotation.x = -Math.PI / 2; /* prongs up */ const wrap = new THREE.Group(); wrap.add(prop); wrap.userData.grip = 'pinch'; prop = wrap; }
      else prop = B[k]();
      holdIn(bot, prop);
      cam.position.set(1.15, 0.8, 1.75); cam.lookAt(0.3, 0.5, 0.3);
    }
    views.push({ scene: s, camera: cam, label: k === 'chest' ? 'chest panel + seated battery' : (k === 'plug' ? 'cable plug' : LABEL[k]) + ' in hand' });
  }
}
// One model at four settings of its control, side by side (?view=states&set=ship).
const STATES = {
  rack: ['rack', 'filled', [0, 1, 2, 3]],
  battery: ['battery', 'charge', [0, 0.3, 0.6, 1]],
  chest: ['chest', 'door', [0, 0.35, 0.7, 1]],
  cable: ['cable', 'slack', [0, 0.35, 0.7, 1]],
  plane: ['plane', 'fold', [0, 0.3, 0.6, 1]],
  jar: ['jar', 'fill', [0, 0.33, 0.66, 1]],
  star: ['jar', 'star', [0, 0.3, 0.6, 1]],
  bill: ['bill', 'tick', [0, 0.4, 0.7, 1]],
  confetti: ['confetti', 'confetti', [0.08, 0.25, 0.5, 0.85]],
  ship: ['ship', 'stage', [0, 1, 2, 3]],
  colour: ['ship', 'colour', ['#7dd3fc', '#fb7185', '#34d399', '#c4b5fd']],
  socket: ['socket', 'socketOn', ['0', '1', '0', '1']],
};
function statesView() {
  cols = 4; const [k, key, vals] = STATES[ctl.set] || STATES.ship;
  for (const val of vals) {
    const s = makeStage(0.8); const o = B[k](); o.userData.__over = { [key]: String(val) }; if (k === 'colour' || key === 'colour') o.userData.__over.stage = '3';
    if (k === 'confetti') { const pop = B.popper(); pop.userData.__over = { confetti: String(val) }; pop.position.y = 0.2; s.add(pop); o.position.y = 0.33; }
    if (k === 'battery' || k === 'plane') o.position.y = 0.3;
    if (k === 'chest') { const bot = proxyBot('kid'); s.add(bot); o.position.copy(MOD.CHEST_PANEL_AT); bot.userData.bodyG.add(o); bot.getObjectByName('chestLight').visible = false; o.userData.__over.level = String(val); }
    if (k === 'cable') { o.userData.__ends = () => o.userData.setEnds(v3(-0.35, 0.3, -0.1), v3(0.35, 0, 0.15), +o.userData.__over.slack); }
    s.add(o);
    const cam = new THREE.PerspectiveCamera(30, 1, 0.01, 50);
    const fix = { chest: { c: v3(0, 0.48, 0.3), r: 0.22 }, confetti: { c: v3(0, 0.75, 0), r: 0.85 }, cable: { c: v3(0, 0.15, 0), r: 0.5 } }[k];
    views.push({ scene: s, camera: cam, label: `${k}: ${key} = ${val}`, fit: o, fixed: fix || null });
  }
}
function oneView() {
  cols = 1; const k = qs.get('model') || 'ship'; const s = makeStage(); const o = B[k](); s.add(o);
  const bot = proxyBot('grown'); bot.position.x = -1; s.add(bot);
  const cam = new THREE.PerspectiveCamera(34, 1, 0.05, 60);
  views.push({ scene: s, camera: cam, label: LABEL[k] + ' next to a grown bot', fit: o, orbit: true, both: [o, bot] });
}

/* ---- the contract (plan section 11.2), checked in the browser: ?view=contract ---- */
const CONTRACT = {
  buildBatteryRack: { floor: true, children: ['slot0', 'slot1', 'slot2'], fns: { setFilled: [0, 1, 2, 3, -1, 9] } },
  buildSpareBattery: { grip: 'pinch', children: ['glow'], fns: { setCharge: [0, 0.5, 1, -1, 2] } },
  buildChestPanel: { children: ['door', 'socket'], fns: {} },
  buildWallSocket: { floor: true, children: [], fns: {} },
  buildPowerCable: { children: ['plug'], fns: { setEnds: [[v3(0, 0.3, -1), v3(0.5, 0, 0.5), 0], [v3(0, 0.3, -1), v3(0.5, 0, 0.5), 1], [v3(0, 0, 0), v3(0, 0, 0), 0.5]] } },
  buildPaperPlane: { grip: 'pinch', children: [], fns: { setFold: [0, 0.25, 0.5, 0.75, 1, -1, 2] } },
  buildBall: { grip: 'fist', children: [], fns: {} },
  buildBottleCap: { grip: 'pinch', children: [], fns: {} },
  buildGoalJar: { floor: true, children: [], fns: { setFill: [0, 0.5, 1, -1, 2] } },
  buildStamp: { grip: 'fist', children: [], fns: {} },
  buildBillSheet: { floor: true, children: ['tick'], fns: {} },
  buildPartyPopper: { grip: 'fist', children: [], fns: {} },
  buildConfetti: { children: [], fns: { update: [0, 0.01, 0.5, 0.99, 1, 2] } },
  buildShelf: { floor: true, children: ['spot0', 'spot1', 'spot2', 'spot3'], fns: {} },
  buildSpaceship: { floor: true, children: [], fns: { setStage: [0, 1, 2, 3, -1, 7], setColour: [['#ff0000'], ['not a colour'], ['#7dd3fc']] } },
};
async function contractView() {
  cols = 1; const out = [], fail = [];
  const ok = (cond, msg) => { (cond ? out : fail).push((cond ? 'ok   ' : 'FAIL ') + msg); };
  for (const [name, spec] of Object.entries(CONTRACT)) {
    const fn = MOD[name]; ok(typeof fn === 'function', `${name} is exported`); if (typeof fn !== 'function') continue;
    const o = fn(); ok(o && o.isGroup, `${name}() returns a THREE.Group`);
    if (o.userData.ready) { await o.userData.ready; ok(true, `${name} meshes loaded (userData.ready)`); }
    for (const c of spec.children) ok(!!o.getObjectByName(c), `${name} has child "${c}"`);
    if (spec.grip) ok(o.userData.grip === spec.grip, `${name} userData.grip = '${spec.grip}' (got ${o.userData.grip})`);
    for (const [f, calls] of Object.entries(spec.fns)) {
      ok(typeof o.userData[f] === 'function', `${name} userData.${f} is a function`);
      let threw = null; for (const a of calls) { try { o.userData[f](...(Array.isArray(a) ? a : [a])); } catch (e) { threw = e; } }
      ok(!threw, `${name} userData.${f} takes in-range and out-of-range values without throwing${threw ? ': ' + threw : ''}`);
    }
    o.updateMatrixWorld(true);
    const box = new THREE.Box3().setFromObject(o, true);
    if (spec.floor) ok(Math.abs(box.min.y) < 0.012, `${name} origin at its base (lowest point y = ${box.min.y.toFixed(4)})`);
    if (spec.grip) { const d = box.distanceToPoint(new THREE.Vector3()); ok(d < 0.03, `${name} grip origin on or inside the model (${d.toFixed(3)} away)`); }
    const size = box.getSize(new THREE.Vector3());
    out.push(`     ${name} size ${size.x.toFixed(3)} x ${size.y.toFixed(3)} x ${size.z.toFixed(3)}`);
  }
  // the chest panel's door opens toward the camera for a positive rotation.y; the socket points into the body
  { const p = MOD.buildChestPanel(); const door = p.getObjectByName('door'); const leaf = p.getObjectByName('doorLeaf');
    p.updateMatrixWorld(true); const z0 = new THREE.Box3().setFromObject(leaf, true).max.z; door.rotation.y = 1; p.updateMatrixWorld(true); const z1 = new THREE.Box3().setFromObject(leaf, true).max.z;
    ok(z1 > z0 + 0.05, `chest door swings out toward the camera for rotation.y > 0 (front edge z ${z0.toFixed(3)} -> ${z1.toFixed(3)})`);
    const box0 = new THREE.Box3().setFromObject(leaf, true); door.rotation.y = 0; p.updateMatrixWorld(true); const b = new THREE.Box3().setFromObject(leaf, true);
    const hx = door.getWorldPosition(new THREE.Vector3()).x; void box0;
    ok(hx < -0.08 && Math.abs(b.min.x - hx) < 0.02, `chest door pivots on its left edge as you look at it (pivot x ${hx.toFixed(3)}, leaf x ${b.min.x.toFixed(3)}..${b.max.x.toFixed(3)})`);
    const into = new THREE.Vector3(0, -1, 0).transformDirection(p.getObjectByName('socket').matrixWorld); ok(into.z < -0.99, `chest socket local -y points into the body (${into.z.toFixed(3)})`); }
  // the paper plane: flat sheet hangs below the fingers at 0, the dart lies nose-forward at 1
  { const pl = MOD.buildPaperPlane(); pl.userData.setFold(0); pl.updateMatrixWorld(true); const b0 = new THREE.Box3().setFromObject(pl, true);
    pl.userData.setFold(1); pl.updateMatrixWorld(true); const b1 = new THREE.Box3().setFromObject(pl, true);
    ok(b0.max.y < 0.01 && b0.min.y < -0.25, `paper plane at 0 is a sheet hanging from the fingers (y ${b0.min.y.toFixed(3)}..${b0.max.y.toFixed(3)})`);
    ok(b1.getSize(new THREE.Vector3()).z > 0.25 && b1.getSize(new THREE.Vector3()).y < 0.06, `paper plane at 1 is a flat dart along z (${b1.getSize(new THREE.Vector3()).toArray().map((v) => v.toFixed(3))})`); }
  // the cable: lies on the floor, ends where it is told
  { const c = MOD.buildPowerCable(); const A = v3(-0.4, 0.25, -0.3), Bv = v3(0.4, 0, 0.4); c.userData.setEnds(A, Bv, 1);
    const pos = c.getObjectByName('cord').geometry.attributes.position; let minY = 9; for (let i = 0; i < pos.count; i++) minY = Math.min(minY, pos.getY(i));
    ok(minY > -0.001, `cable never goes through the floor (lowest ${minY.toFixed(4)})`); ok(c.getObjectByName('plug').position.distanceTo(Bv) < 0.02, 'cable plug sits at the "to" end'); }
  // the rack: slots go dark
  { const r = MOD.buildBatteryRack(); r.userData.setFilled(1); ok(r.getObjectByName('slot0').userData.battery.visible && !r.getObjectByName('slot1').userData.battery.visible && !r.getObjectByName('slot2').userData.battery.visible, 'rack setFilled(1) shows one battery'); }
  // the bill's tick is hidden until stamped
  { const b = MOD.buildBillSheet(); ok(b.getObjectByName('tick').visible === false, 'bill sheet tick hidden until stamped'); }
  // confetti allocates nothing per frame (no new geometry/material/array between frames)
  { const cf = MOD.buildConfetti(); const im = cf.getObjectByName('pieces'); const before = im.instanceMatrix.array; for (let i = 1; i < 60; i++) cf.userData.update(i / 60); ok(im.instanceMatrix.array === before, 'confetti reuses its instance buffer'); }
  const rep = [`${fail.length ? 'FAILED' : 'PASSED'}: ${out.filter((l) => l.startsWith('ok')).length} ok, ${fail.length} failed`, ...fail, ...out].join('\n');
  $('#report').textContent = rep; $('#report').style.display = 'block'; window.__report = rep; document.title = fail.length ? 'contract FAILED' : 'contract PASSED';
}

/* ---- controls panel ---- */
const CONTROLS = [
  ['view', 'select', 'grid', ['grid', 'stages', 'hands', 'states', 'one', 'contract']],
  ['set', 'select', 'ship', Object.keys(STATES)],
  ['model', 'select', 'ship', Object.keys(B)],
  ['held', 'select', 'battery', ['battery', 'plane', 'ball', 'cap', 'stamp', 'popper']],
  ['handStage', 'select', 'kid', ['kid', 'teen', 'grown']],
  ['filled', 'range', 2, [0, 3, 1], 'rack.setFilled(n)'],
  ['charge', 'range', 0.7, [0, 1, 0.01], 'battery.setCharge'],
  ['door', 'range', 0.55, [0, 1, 0.01], 'chest door.rotation.y (×1.9)'],
  ['level', 'range', 0.67, [0, 1, 0.01], 'chest.setLevel'],
  ['light', 'select', '#34d399', ['#34d399', '#fbbf24', '#fb7185', 'off'], 'chest.setLight'],
  ['seat', 'range', 0.3, [0, 1, 0.01], 'battery out of socket (×0.16)'],
  ['socketOn', 'select', '1', ['1', '0'], 'socket.setOn'],
  ['slack', 'range', 0.6, [0, 1, 0.01], 'cable.setEnds slack'],
  ['plug', 'select', 'floor', ['floor', 'outlet'], 'plug lies on floor / in socket'],
  ['fold', 'range', 1, [0, 1, 0.01], 'plane.setFold'],
  ['fill', 'range', 0.6, [0, 1, 0.01], 'jar.setFill'],
  ['star', 'range', 0, [0, 1, 0.01], 'jar.setStar'],
  ['tick', 'range', 1, [0, 1, 0.01], 'bill.setTick'],
  ['confetti', 'range', 0.32, [0, 1, 0.005], 'confetti.update(t)'],
  ['stage', 'range', 3, [0, 3, 1], 'ship.setStage'],
  ['colour', 'color', '#7dd3fc', null, 'ship.setColour'],
  ['spin', 'select', '0', ['0', '1'], 'turntable'],
];
const REBUILD = new Set(['view', 'set', 'model', 'held', 'handStage', 'seat']);
function panel() {
  const p = $('#panel');
  for (const [id, type, def, opt, help] of CONTROLS) {
    ctl[id] = read(id, String(def));
    const row = document.createElement('label'); row.innerHTML = `<span>${help || id}</span>`;
    let el;
    if (type === 'select') { el = document.createElement('select'); opt.forEach((o) => { const e = document.createElement('option'); e.value = e.textContent = o; el.appendChild(e); }); }
    else { el = document.createElement('input'); el.type = type; if (opt) { el.min = opt[0]; el.max = opt[1]; el.step = opt[2]; } }
    el.value = ctl[id]; el.id = 'ctl_' + id;
    el.addEventListener('input', () => { ctl[id] = el.value; if (REBUILD.has(id)) build(); else applyControls(); });
    row.appendChild(el); p.appendChild(row);
  }
  const play = document.createElement('button'); play.textContent = 'Pop confetti'; play.onclick = () => { const t0 = performance.now(); const el = $('#ctl_confetti'); const step = () => { const t = (performance.now() - t0) / 1000 / 1.6; ctl.confetti = String(Math.min(t, 1)); el.value = ctl.confetti; applyControls(); if (t < 1) requestAnimationFrame(step); }; step(); };
  p.appendChild(play);
  const fold = document.createElement('button'); fold.textContent = 'Fold the plane'; fold.onclick = () => { const t0 = performance.now(); const el = $('#ctl_fold'); const step = () => { const t = (performance.now() - t0) / 1500; ctl.fold = String(Math.min(t, 1)); el.value = ctl.fold; applyControls(); if (t < 1) requestAnimationFrame(step); }; step(); };
  p.appendChild(fold);
}

let orbit = null;
function build() {
  all.length = 0; views.length = 0; $('#labels').innerHTML = '';
  if (orbit) { orbit.dispose(); orbit = null; }
  if (ctl.view === 'contract') { contractView(); return; }
  ({ grid: gridView, stages: stagesView, hands: handsView, states: statesView, one: oneView }[ctl.view] || gridView)();
  applyControls();
  views.forEach((v) => { const d = document.createElement('div'); d.textContent = v.label; $('#labels').appendChild(d); v.el = d; });
  Promise.all(all.map((o) => o.userData.ready).filter(Boolean)).then(() => { applyControls(); layout(); window.__modelsReady = true; });
  layout();
}
function layout() {
  const W = canvas.clientWidth, H = canvas.clientHeight; renderer.setSize(W, H, false);
  const rows = Math.ceil(views.length / cols), w = W / cols, h = H / rows;
  views.forEach((v, i) => {
    v.rect = [(i % cols) * w, H - (Math.floor(i / cols) + 1) * h, w, h];
    v.camera.aspect = w / h; v.camera.updateProjectionMatrix();
    Object.assign(v.el.style, { left: (i % cols) * w + 8 + 'px', top: Math.floor(i / cols) * h + 6 + 'px' });
    if (v.fit) {
      if (v.fixed) { const cam = v.camera, d = v.fixed.r / Math.sin(cam.fov * Math.PI / 360); cam.position.copy(v.fixed.c).add(v3(0.55, 0.3, 1).normalize().multiplyScalar(d)); cam.lookAt(v.fixed.c); cam.updateProjectionMatrix(); }
      else if (v.both) { const grpb = new THREE.Group(); v.both.forEach((o) => { const b = new THREE.Box3().setFromObject(o); const m = new THREE.Mesh(new THREE.BoxGeometry(...b.getSize(new THREE.Vector3()).toArray())); m.position.copy(b.getCenter(new THREE.Vector3())); grpb.add(m); }); const c = frame(grpb, v.camera, 1.1, v3(0.3, 0.25, 1)); if (v.orbit && !orbit) { orbit = new OrbitControls(v.camera, canvas); orbit.target.copy(c); orbit.update(); } }
      else frame(v.fit, v.camera);
    }
  });
}
window.addEventListener('resize', layout);
panel(); build();
const clock = new THREE.Clock();
function loop() {
  const dt = clock.getDelta();
  if (ctl.spin === '1') views.forEach((v) => { if (v.fit && !v.both) v.fit.rotation.y += dt * 0.6; });
  for (const v of views) {
    if (!v.rect) continue;
    const [x, y, w, h] = v.rect; renderer.setViewport(x, y, w, h); renderer.setScissor(x, y, w, h);
    renderer.render(v.scene, v.camera);
  }
  requestAnimationFrame(loop);
}
loop();
window.__models = MOD;
