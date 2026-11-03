// stash-pet/models/care.js
//
// The care set: spare batteries and their rack, the battery door in the bot's chest, the wall
// socket and the power cable. Built in code from simple shapes, in the scene's satin style.
import * as THREE from 'three';
import { RoundedBoxGeometry } from 'three/addons/geometries/RoundedBoxGeometry.js';
import { BODY, BODY_R, BODY_Y, PALETTE, M, clamp, col, glowMat, grp, mesh, phys, surfZ } from './shared.js';

/* A cylinder with softly rounded ends, standing on y = 0 (a lathe, so it shades smoothly). */
function roundedCylinder(r, h, rr, seg = 28) {
  const pts = [new THREE.Vector2(0, 0)];
  for (let i = 0; i <= 5; i++) { const a = -Math.PI / 2 + (i / 5) * (Math.PI / 2); pts.push(new THREE.Vector2(r - rr + Math.cos(a) * rr, rr + Math.sin(a) * rr)); }
  for (let i = 0; i <= 5; i++) { const a = (i / 5) * (Math.PI / 2); pts.push(new THREE.Vector2(r - rr + Math.cos(a) * rr, h - rr + Math.sin(a) * rr)); }
  pts.push(new THREE.Vector2(0, h));
  return new THREE.LatheGeometry(pts, seg);
}

/* A rounded rectangle outline, centred. */
function roundRect(w, h, r, shape = new THREE.Shape()) {
  const x = -w / 2, y = -h / 2;
  shape.moveTo(x + r, y); shape.lineTo(x + w - r, y); shape.quadraticCurveTo(x + w, y, x + w, y + r);
  shape.lineTo(x + w, y + h - r); shape.quadraticCurveTo(x + w, y + h, x + w - r, y + h);
  shape.lineTo(x + r, y + h); shape.quadraticCurveTo(x, y + h, x, y + h - r);
  shape.lineTo(x, y + r); shape.quadraticCurveTo(x, y, x + r, y);
  return shape;
}

/* ===================================================================== */
/* Spare battery: hand prop (pinch). Origin = the grip point, at the top of the
   battery (where the fingers pinch, just under the terminal nub); the body hangs
   down along -y, 0.15 long. Child `glow` is the charge window on its front.     */
export const BATTERY = { length: 0.15, radius: 0.034 };
const CHARGE_LOW = new THREE.Color('#fb7185'), CHARGE_MID = new THREE.Color('#fbbf24'), CHARGE_FULL = new THREE.Color('#34d399');
export function buildSpareBattery() {
  const g = grp(null); g.name = 'spareBattery';
  const L = BATTERY.length, R = BATTERY.radius;
  const shell = mesh(roundedCylinder(R, L, 0.012), M.shell(), g, 'body'); shell.position.y = -L;
  const cap = mesh(new THREE.CylinderGeometry(R * 1.02, R * 1.02, 0.026, 28), col(PALETTE.mint, { roughness: 0.35 }), g, 'cap'); cap.position.y = -0.016;
  const nub = mesh(roundedCylinder(0.014, 0.014, 0.005, 18), M.silver(), g, 'nub'); nub.position.y = -0.004;
  const base = mesh(new THREE.CylinderGeometry(R * 0.7, R * 0.7, 0.004, 24), M.silver(), g); base.position.y = -L - 0.001;
  // the charge window: a dark slot down the front, a bar of light inside that fills from the bottom
  const WIN_H = 0.084, WIN_Y = -0.034 - WIN_H / 2 - 0.006;
  const win = mesh(new RoundedBoxGeometry(0.024, WIN_H + 0.012, 0.014, 2, 0.006), M.dark(), g, 'window'); win.position.set(0, WIN_Y, R - 0.004);
  const glowM = glowMat(PALETTE.mint, 1.8);
  const glow = mesh(new RoundedBoxGeometry(0.014, WIN_H, 0.008, 2, 0.004), glowM, g, 'glow');
  glow.castShadow = false; glow.position.set(0, WIN_Y, R + 0.002);
  const bottom = WIN_Y - WIN_H / 2;
  g.userData.grip = 'pinch';
  g.userData.length = L;
  g.userData.charge = 1;
  // setCharge(0..1): the bar shrinks toward the bottom and turns amber then coral as it empties.
  g.userData.setCharge = (c) => {
    const k = clamp(Number(c) || 0, 0, 1);
    g.userData.charge = k;
    glow.visible = k > 0.001;
    glow.scale.y = Math.max(k, 0.001);
    glow.position.y = bottom + (WIN_H * glow.scale.y) / 2;
    if (k < 0.5) glowM.emissive.copy(CHARGE_LOW).lerp(CHARGE_MID, k / 0.5); else glowM.emissive.copy(CHARGE_MID).lerp(CHARGE_FULL, (k - 0.5) / 0.5);
    glowM.emissiveIntensity = 1.2 + 0.8 * k;
  };
  g.userData.setCharge(1);
  return g;
}

/* ===================================================================== */
/* Battery rack: floor prop, origin at the middle of its base. Three slots,
   children slot0..slot2 (left to right). setFilled(n) shows n batteries (slot0 first);
   an empty slot shows a dark well and its light goes out.                       */
export const RACK = { width: 0.46, slotGap: 0.135, height: 0.36 };
export function buildBatteryRack() {
  const g = grp(null); g.name = 'batteryRack';
  const shell = phys(PALETTE.cloud, { sheen: 0.4, sheenColor: new THREE.Color('#ffffff'), sheenRoughness: 0.6 });
  const trim = col('#475a7a', { roughness: 0.45 });
  const plinth = mesh(new RoundedBoxGeometry(RACK.width, 0.05, 0.22, 3, 0.02), trim, g, 'plinth'); plinth.position.y = 0.025;
  const block = mesh(new RoundedBoxGeometry(RACK.width - 0.03, 0.13, 0.18, 4, 0.04), shell, g, 'holder'); block.position.y = 0.05 + 0.065;
  const back = mesh(new RoundedBoxGeometry(RACK.width - 0.03, 0.3, 0.05, 4, 0.024), shell, g, 'back'); back.position.set(0, 0.06 + 0.15, -0.085);
  const stripe = mesh(new RoundedBoxGeometry(RACK.width - 0.08, 0.026, 0.012, 2, 0.006), col(PALETTE.mint, { roughness: 0.35 }), g, 'stripe'); stripe.position.set(0, 0.32, -0.058);
  const wellM = col('#05080f', { roughness: 0.6, clearcoat: 0 });
  const ringM = col('#94a3b8', { roughness: 0.4 });
  const ledOn = glowMat(PALETTE.mint, 2.2), ledOff = col('#1e293b', { roughness: 0.35, clearcoat: 1 });
  const TOP = 0.05 + 0.13; // top of the holder
  const slots = [0, 1, 2].map((i) => {
    const s = grp(g, (i - 1) * RACK.slotGap, 0, 0.005, 'slot' + i);
    const well = mesh(new THREE.CylinderGeometry(0.043, 0.043, 0.004, 28), wellM, s, 'well'); well.position.y = TOP + 0.001; well.receiveShadow = true; well.castShadow = false;
    const ring = mesh(new THREE.TorusGeometry(0.045, 0.006, 8, 28), ringM, s, 'ring'); ring.rotation.x = Math.PI / 2; ring.position.y = TOP + 0.002;
    const led = mesh(new THREE.SphereGeometry(0.011, 14, 10), ledOff, s, 'light'); led.position.set(0, 0.11, 0.094); led.scale.z = 0.55; led.castShadow = false;
    const battery = buildSpareBattery(); battery.name = 'battery';
    battery.position.y = TOP - 0.04 + BATTERY.length; // stands in the well, the top 11 cm showing
    s.add(battery);
    s.userData.battery = battery; s.userData.led = led;
    return s;
  });
  g.userData.filled = 3;
  // setFilled(n): slots 0..n-1 hold a battery with a lit light; the rest are dark, empty wells.
  g.userData.setFilled = (n) => {
    const k = clamp(Math.round(Number(n) || 0), 0, 3);
    g.userData.filled = k;
    slots.forEach((s, i) => { const on = i < k; s.userData.battery.visible = on; s.userData.led.material = on ? ledOn : ledOff; });
  };
  g.userData.setFilled(3);
  return g;
}

/* ===================================================================== */
/* Chest panel: sits on the front of the bot's body. Add it to the body group
   (bodyG in scene.js) at CHEST_PANEL_AT; its origin is the middle of the panel on the
   body's surface and it is bent to the body's curve.
   - child `door`: hinged on its left edge as you look at the bot; door.rotation.y > 0
     swings it open toward the camera (about 1.9 is fully open). userData.setOpen(0..1)
     does the same.
   - child `socket`: the battery hole. Its local -y points into the body: add a spare
     battery to it at position (0, 0, 0) and it is seated (only the nub shows); raise
     battery.position.y to slide it out (0.16 is clear).
   - extras: child `lens` on the door is the chest light (the scene's own chest light
     sits under it, so hide that while the panel is on); userData.setLight(hex) colours
     it. Child `leds` is three little lights on the frame; userData.setLevel(0..1)
     fills them one by one.                                                     */
const PANEL_Y = 0.45; // body space
export const CHEST_PANEL_AT = new THREE.Vector3(0, PANEL_Y, surfZ(BODY, BODY_R, 0, PANEL_Y - BODY_Y));
export const CHEST_PANEL = { width: 0.25, height: 0.18 };
export function buildChestPanel() {
  const g = grp(null); g.name = 'chestPanel';
  const W = CHEST_PANEL.width, H = CHEST_PANEL.height, z0 = CHEST_PANEL_AT.z;
  // how far the body's surface falls back from the panel's middle at (x, y), panel space
  const sag = (x, y) => surfZ(BODY, BODY_R, x, y + PANEL_Y - BODY_Y) - z0;
  const bend = (geo, dx = 0, dz = 0, mirror = 1) => { const p = geo.attributes.position; for (let i = 0; i < p.count; i++) { const x = p.getX(i); p.setZ(i, p.getZ(i) + sag(dx + mirror * x, p.getY(i)) - dz); } geo.computeBoundingSphere(); return geo; };
  const trimM = phys(PALETTE.shade, { roughness: 0.5 });
  // the frame: a soft raised bezel round the opening
  const frameShape = roundRect(W, H, 0.05); frameShape.holes.push(roundRect(W - 0.04, H - 0.05, 0.034, new THREE.Path()));
  const frameGeo = new THREE.ExtrudeGeometry(frameShape, { depth: 0.006, bevelEnabled: true, bevelThickness: 0.004, bevelSize: 0.004, bevelSegments: 2, curveSegments: 10 });
  frameGeo.translate(0, 0, -0.004);
  mesh(bend(frameGeo), trimM, g, 'frame');
  // the bay: a dark, shaded recess painted on just in front of the body (the body itself is solid)
  const bayTex = (() => { const c = document.createElement('canvas'); c.width = c.height = 128; const x = c.getContext('2d'); const gr = x.createRadialGradient(64, 70, 6, 64, 64, 80); gr.addColorStop(0, '#000000'); gr.addColorStop(0.7, '#0b1220'); gr.addColorStop(1, '#1e293b'); x.fillStyle = gr; x.fillRect(0, 0, 128, 128); const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace; return t; })();
  const bayGeo = new THREE.ShapeGeometry(roundRect(W - 0.036, H - 0.046, 0.034), 10);
  { const p = bayGeo.attributes.position, uv = bayGeo.attributes.uv; for (let i = 0; i < p.count; i++) uv.setXY(i, p.getX(i) / (W - 0.036) + 0.5, p.getY(i) / (H - 0.046) + 0.5); }
  bayGeo.translate(0, 0, 0.0015);
  const bay = mesh(bend(bayGeo), new THREE.MeshStandardMaterial({ map: bayTex, roughness: 0.9 }), g, 'bay'); bay.castShadow = false;
  // the socket: a ringed hole in the middle of the bay
  const socket = grp(g, 0, 0.004, 0.004 + sag(0, 0.004), 'socket'); socket.rotation.x = Math.PI / 2; // local -y = into the body
  const face = grp(socket); face.rotation.x = -Math.PI / 2; // back to facing the camera, for the ring and hole
  const ringM = glowMat(PALETTE.mint, 0.9);
  const ring = mesh(new THREE.TorusGeometry(0.043, 0.007, 10, 32), ringM, face, 'ring'); ring.castShadow = false;
  mesh(new THREE.CircleGeometry(0.039, 28), col('#000000', { roughness: 1, clearcoat: 0 }), face, 'hole').position.z = 0.0005;
  // three charge lights on the bottom edge of the frame
  const leds = grp(g, 0, -H / 2 + 0.0125, 0, 'leds');
  const pipOn = glowMat(PALETTE.mint, 2.2), pipOff = col('#1e293b', { roughness: 0.35, clearcoat: 1 });
  const pips = [-1, 0, 1].map((i) => { const m = mesh(new THREE.SphereGeometry(0.0075, 12, 8), pipOff, leds); m.position.set(i * 0.032, 0, 0.007 + sag(i * 0.032, -H / 2 + 0.0125)); m.scale.z = 0.6; m.castShadow = false; return m; });
  // the door, hinged on its left edge (screen left). It lives in a mirrored hinge so that a
  // positive rotation.y swings it outward, toward the camera.
  const DW = W - 0.044, DH = H - 0.054, hingeX = -DW / 2;
  const hinge = grp(g, hingeX, 0, 0.003); hinge.scale.x = -1; hinge.name = 'hinge';
  const door = grp(hinge, 0, 0, 0, 'door');
  const doorShape = roundRect(DW, DH, 0.03);
  const doorGeo = new THREE.ExtrudeGeometry(doorShape, { depth: 0.006, bevelEnabled: true, bevelThickness: 0.003, bevelSize: 0.003, bevelSegments: 2, curveSegments: 10 });
  doorGeo.translate(-DW / 2, 0, 0); // local x in [-DW, 0]: mirrored, that runs from the hinge to the right
  const doorMat = phys(PALETTE.cloud, { sheen: 0.4, sheenColor: new THREE.Color('#ffffff'), sheenRoughness: 0.6 });
  mesh(bend(doorGeo, hingeX, 0.003, -1), doorMat, door, 'doorLeaf');
  // two little hinge knuckles on the left edge
  [-1, 1].forEach((s) => { const k = mesh(new THREE.CylinderGeometry(0.006, 0.006, 0.018, 10), trimM, door); k.position.set(0.002, s * DH * 0.3, 0.004 + sag(hingeX, s * DH * 0.3)); });
  // a soft pull tab on the right edge
  const tab = mesh(new RoundedBoxGeometry(0.012, 0.04, 0.012, 2, 0.005), trimM, door, 'pull'); tab.position.set(-DW + 0.012, 0, 0.011 + sag(hingeX + DW - 0.012, 0));
  // the chest light, now on the door
  const lensM = glowMat(PALETTE.mint, 2.4);
  const lens = mesh(new THREE.SphereGeometry(0.05, 24, 16), lensM, door, 'lens'); lens.scale.z = 0.4; lens.position.set(-DW / 2, 0, 0.009 + sag(0, 0)); lens.castShadow = false;
  g.userData.setOpen = (t) => { door.rotation.y = clamp(Number(t) || 0, 0, 1) * 1.9; };
  g.userData.setLight = (hex) => { if (hex == null) { lensM.emissiveIntensity = 0; ringM.emissiveIntensity = 0.25; } else { lensM.emissive.set(hex); lensM.emissiveIntensity = 2.4; ringM.emissive.set(hex); ringM.emissiveIntensity = 0.9; } };
  g.userData.setLevel = (t) => { const k = clamp(Number(t) || 0, 0, 1) * 3; pips.forEach((m, i) => { m.material = k >= i + 0.5 ? pipOn : pipOff; }); };
  g.userData.setLevel(0);
  return g;
}

/* ===================================================================== */
/* Wall socket: a small free-standing socket post (the stage has no wall), origin at
   its base. Place it behind and to one side of the bot (WALL_SOCKET_AT).
   Child `outlet` is the point a plug goes into, on the front face; a plug pushed into it
   points along the outlet's -z. Extra: userData.setOn(bool) lights the little lamp.   */
export const WALL_SOCKET_AT = new THREE.Vector3(1.0, 0, -0.75);
export function buildWallSocket() {
  const g = grp(null); g.name = 'wallSocket';
  const postM = col('#475a7a', { roughness: 0.45 });
  const plateM = phys(PALETTE.cloud, { sheen: 0.4, sheenColor: new THREE.Color('#ffffff'), sheenRoughness: 0.6 });
  const foot = mesh(new RoundedBoxGeometry(0.3, 0.05, 0.2, 3, 0.022), postM, g, 'foot'); foot.position.y = 0.025;
  const post = mesh(new RoundedBoxGeometry(0.22, 0.34, 0.12, 4, 0.05), postM, g, 'post'); post.position.y = 0.04 + 0.17;
  const plate = mesh(new RoundedBoxGeometry(0.17, 0.17, 0.02, 4, 0.009), plateM, g, 'plate'); plate.position.set(0, 0.24, 0.062);
  const outlet = grp(g, 0, 0.225, 0.073, 'outlet');
  const holeM = col('#0b1220', { roughness: 0.6, clearcoat: 0 });
  [-1, 1].forEach((s) => { const h = mesh(new RoundedBoxGeometry(0.014, 0.032, 0.004, 2, 0.006), holeM, outlet, 'hole'); h.position.set(s * 0.024, 0, 0); });
  const lampOn = glowMat('#fbbf24', 2), lampOff = col('#1e293b', { roughness: 0.35, clearcoat: 1 });
  const lamp = mesh(new THREE.SphereGeometry(0.011, 12, 8), lampOff, g, 'lamp'); lamp.position.set(0.05, 0.295, 0.072); lamp.scale.z = 0.6; lamp.castShadow = false;
  const sw = mesh(new RoundedBoxGeometry(0.03, 0.02, 0.014, 2, 0.006), col(PALETTE.shade, { roughness: 0.4 }), g, 'switch'); sw.position.set(-0.04, 0.295, 0.074);
  g.userData.setOn = (on) => { lamp.material = on ? lampOn : lampOff; };
  return g;
}

/* ===================================================================== */
/* Power cable: a soft cord that sags between two points, with a plug on one end.
   userData.setEnds(from, to, slack[, plugDir]) redraws it; points are in the cable
   group's own space (leave the group at the origin of the space you work in).
   - from: the fixed end (a little collar sits there)
   - to:   where the plug is; the cord meets the plug's back here and the plug's prongs
           point along the cord's direction (or along plugDir, a Vector3, if given)
   - slack: 0 = taut, 1 = loose; the cord droops and bows sideways, never below the floor
   Cost: rewrites one 41 x 9-vertex tube in place. No allocation, safe every frame.
   Child `plug` is also a hand prop (userData.grip = 'pinch').                      */
const CABLE_N = 40, CABLE_R = 8, CABLE_RAD = 0.013;
const _a = new THREE.Vector3(), _b = new THREE.Vector3(), _d = new THREE.Vector3(), _up = new THREE.Vector3(0, 1, 0), _z = new THREE.Vector3(0, 0, 1), _t = new THREE.Vector3();
export function buildPowerCable() {
  const g = grp(null); g.name = 'powerCable';
  const cordM = col('#e2e8f0', { roughness: 0.55, clearcoat: 0.3 });
  const NV = (CABLE_N + 1) * (CABLE_R + 1);
  const pos = new Float32Array(NV * 3), nor = new Float32Array(NV * 3), uv = new Float32Array(NV * 2), idx = [];
  for (let i = 0; i < CABLE_N; i++) for (let j = 0; j < CABLE_R; j++) { const a = i * (CABLE_R + 1) + j, b = a + CABLE_R + 1; idx.push(a, a + 1, b, b, a + 1, b + 1); } // wound so the faces point outward
  for (let i = 0; i <= CABLE_N; i++) for (let j = 0; j <= CABLE_R; j++) { const k = i * (CABLE_R + 1) + j; uv[k * 2] = i / CABLE_N; uv[k * 2 + 1] = j / CABLE_R; }
  const geo = new THREE.BufferGeometry();
  geo.setIndex(idx);
  geo.setAttribute('position', new THREE.BufferAttribute(pos, 3).setUsage(THREE.DynamicDrawUsage));
  geo.setAttribute('normal', new THREE.BufferAttribute(nor, 3).setUsage(THREE.DynamicDrawUsage));
  geo.setAttribute('uv', new THREE.BufferAttribute(uv, 2));
  geo.boundingSphere = new THREE.Sphere(new THREE.Vector3(), 1);
  const cord = mesh(geo, cordM, g, 'cord');
  // the fixed end's collar
  const collar = mesh(new THREE.CylinderGeometry(0.02, 0.024, 0.04, 16), col('#94a3b8', { roughness: 0.4 }), g, 'collar');
  // the plug: its back (where the cord goes in) is its origin; the body and prongs run along +z
  const plug = grp(g, 0, 0, 0, 'plug');
  const plugM = phys(PALETTE.cloud, { sheen: 0.4, sheenColor: new THREE.Color('#ffffff'), sheenRoughness: 0.6 });
  const boot = mesh(new THREE.CylinderGeometry(0.02, 0.015, 0.035, 16), col('#94a3b8', { roughness: 0.4 }), plug, 'boot'); boot.rotation.x = Math.PI / 2; boot.position.z = 0.0175;
  const body = mesh(new RoundedBoxGeometry(0.075, 0.055, 0.07, 3, 0.02), plugM, plug, 'plugBody'); body.position.z = 0.035 + 0.035;
  const band = mesh(new RoundedBoxGeometry(0.078, 0.058, 0.012, 2, 0.006), col(PALETTE.mint, { roughness: 0.35 }), plug, 'band'); band.position.z = 0.05;
  [-1, 1].forEach((s) => { const p = mesh(new THREE.CylinderGeometry(0.0055, 0.0055, 0.04, 10), M.silver(), plug, 'prong'); p.rotation.x = Math.PI / 2; p.position.set(s * 0.024, 0, 0.105 + 0.02); });
  plug.userData.grip = 'pinch';
  plug.userData.length = 0.145; // back to prong tips
  // scratch arrays, reused by every call
  const P = new Float32Array((CABLE_N + 1) * 3), T = new Float32Array((CABLE_N + 1) * 3), Nn = new Float32Array(3), Bn = new Float32Array(3);
  const A = new THREE.Vector3(), B = new THREE.Vector3(), C1 = new THREE.Vector3(), C2 = new THREE.Vector3(), dirB = new THREE.Vector3(), side = new THREE.Vector3();
  g.userData.setEnds = (from, to, slack = 0.5, plugDir) => {
    A.copy(from); B.copy(to);
    const s = clamp(Number(slack) || 0, 0, 1);
    _d.subVectors(B, A); const dist = Math.max(_d.length(), 1e-4);
    // the direction the cord arrives at the plug: given, or level from A toward B
    if (plugDir) dirB.copy(plugDir); else { dirB.set(_d.x, 0, _d.z); if (dirB.lengthSq() < 1e-8) dirB.set(0, 0, 1); }
    dirB.normalize();
    side.crossVectors(_up, dirB); if (side.lengthSq() < 1e-8) side.set(1, 0, 0); side.normalize();
    // a cubic curve: out of A level, into B along dirB, both handles pulled down and to the side by the slack
    const k = dist * (0.3 + 0.25 * s);
    C1.set(_d.x, 0, _d.z); if (C1.lengthSq() < 1e-8) C1.copy(dirB); C1.normalize().multiplyScalar(k).add(A);
    C2.copy(dirB).multiplyScalar(-k).add(B);
    const drop = s * dist * 0.6, bow = s * dist * 0.22;
    C1.y -= drop; C2.y -= drop; C1.addScaledVector(side, bow); C2.addScaledVector(side, -bow * 0.4);
    for (let i = 0; i <= CABLE_N; i++) {
      const t = i / CABLE_N, u = 1 - t, w0 = u * u * u, w1 = 3 * u * u * t, w2 = 3 * u * t * t, w3 = t * t * t;
      P[i * 3] = w0 * A.x + w1 * C1.x + w2 * C2.x + w3 * B.x;
      P[i * 3 + 1] = Math.max(CABLE_RAD, w0 * A.y + w1 * C1.y + w2 * C2.y + w3 * B.y); // lies on the floor, never through it
      P[i * 3 + 2] = w0 * A.z + w1 * C1.z + w2 * C2.z + w3 * B.z;
    }
    for (let i = 0; i <= CABLE_N; i++) { // tangents by central differences
      const i0 = Math.max(0, i - 1), i1 = Math.min(CABLE_N, i + 1);
      let tx = P[i1 * 3] - P[i0 * 3], ty = P[i1 * 3 + 1] - P[i0 * 3 + 1], tz = P[i1 * 3 + 2] - P[i0 * 3 + 2];
      const l = Math.hypot(tx, ty, tz) || 1; T[i * 3] = tx / l; T[i * 3 + 1] = ty / l; T[i * 3 + 2] = tz / l;
    }
    // parallel-transport frames, so the tube never twists
    { const tx = T[0], ty = T[1], tz = T[2]; let nx = -tz, ny = 0, nz = tx; if (Math.abs(ty) > 0.9) { nx = 0; ny = tz; nz = -ty; } const l = Math.hypot(nx, ny, nz) || 1; Nn[0] = nx / l; Nn[1] = ny / l; Nn[2] = nz / l; }
    for (let i = 0; i <= CABLE_N; i++) {
      const tx = T[i * 3], ty = T[i * 3 + 1], tz = T[i * 3 + 2];
      const dd = Nn[0] * tx + Nn[1] * ty + Nn[2] * tz; let nx = Nn[0] - tx * dd, ny = Nn[1] - ty * dd, nz = Nn[2] - tz * dd; const l = Math.hypot(nx, ny, nz) || 1; nx /= l; ny /= l; nz /= l;
      Nn[0] = nx; Nn[1] = ny; Nn[2] = nz;
      Bn[0] = ty * nz - tz * ny; Bn[1] = tz * nx - tx * nz; Bn[2] = tx * ny - ty * nx;
      for (let j = 0; j <= CABLE_R; j++) {
        const a = (j / CABLE_R) * Math.PI * 2, c = Math.cos(a), sn = Math.sin(a), k2 = (i * (CABLE_R + 1) + j) * 3;
        const ox = c * nx + sn * Bn[0], oy = c * ny + sn * Bn[1], oz = c * nz + sn * Bn[2];
        nor[k2] = ox; nor[k2 + 1] = oy; nor[k2 + 2] = oz;
        pos[k2] = P[i * 3] + ox * CABLE_RAD; pos[k2 + 1] = P[i * 3 + 1] + oy * CABLE_RAD; pos[k2 + 2] = P[i * 3 + 2] + oz * CABLE_RAD;
      }
    }
    geo.attributes.position.needsUpdate = true; geo.attributes.normal.needsUpdate = true;
    geo.boundingSphere.center.addVectors(A, B).multiplyScalar(0.5); geo.boundingSphere.radius = dist * 0.5 + drop + bow + 0.1;
    // the collar along the start, the plug along the end
    collar.position.set(P[0], P[1], P[2]); _t.set(T[0], T[1], T[2]); collar.quaternion.setFromUnitVectors(_up, _t);
    const e = CABLE_N * 3; plug.position.set(P[e], P[e + 1], P[e + 2]);
    _t.set(T[e], T[e + 1], T[e + 2]);
    if (plugDir) _t.copy(dirB);
    plug.quaternion.setFromUnitVectors(_z, _t);
    // keep the plug upright (prongs side by side): roll it round its own axis toward world up
    _a.set(0, 1, 0).applyQuaternion(plug.quaternion); _b.copy(_up).addScaledVector(_t, -_up.dot(_t));
    if (_b.lengthSq() > 1e-6) { _b.normalize(); _d.crossVectors(_a, _b); plug.rotateZ(Math.atan2(_t.dot(_d), _a.dot(_b))); }
  };
  g.userData.setEnds(new THREE.Vector3(-0.6, 0.2, -0.4), new THREE.Vector3(0.2, 0, 0.2), 0.6);
  return g;
}
