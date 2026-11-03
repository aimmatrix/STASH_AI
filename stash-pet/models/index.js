import * as THREE from 'three';

/* STUB for the Stash Bot model contract (docs/design/stash-bot-animation-plan-2026-11-03.md, 11.2).
 * Placeholder shapes only, with the same exports, named children and userData functions the real
 * models will have. The 3D-model agent's file (branch feat/stash-bot-models) replaces this whole file
 * at integration. Units match stash-pet/scene.js: floor at y = 0, the bot at the origin facing +z.
 * Hand props have their origin at the grip point (userData.grip); floor props at their base.
 * No words or numbers on any model. Every userData function is pure and safe to call every frame.
 *
 * Notes the scene relies on (also listed in the animation agent's report, as contract clarifications):
 *  - buildChestPanel(): the group's origin is the body group's origin (it is added to the body as is);
 *    `door` opens with a NEGATIVE rotation.y (the free edge swings out towards +z).
 *  - buildWallSocket(): child `outlet` marks where the cable leaves the socket (the scene anchors the cable there).
 *  - buildPowerCable(): setEnds(from, to, slack) works in the cable's parent space, places `plug` at `to`
 *    and points the plug's prongs (its local +z) away from the cable.
 *  - buildPaperPlane(): fold 0 is a flat sheet in the XY plane facing +z; fold 1 is a dart with its nose along +z.
 */

const satin = (color, o = {}) => new THREE.MeshPhysicalMaterial({ color, roughness: 0.5, metalness: 0, clearcoat: 0.35, clearcoatRoughness: 0.4, ...o });
const glow = (hex, i = 2) => new THREE.MeshStandardMaterial({ color: 0x000000, emissive: new THREE.Color(hex), emissiveIntensity: i, roughness: 0.4 });
const add = (parent, geo, mat, name) => { const m = new THREE.Mesh(geo, mat); m.castShadow = true; m.receiveShadow = true; if (name) m.name = name; parent.add(m); return m; };
const DARK = satin('#1e293b', { roughness: 0.7 });
const PLASTIC = satin('#e2e8f0');

/* ---- care and conversion ---- */

// A spare battery: a fat cell with a glowing charge band. Held in a pinch at its middle.
export function buildSpareBattery() {
  const g = new THREE.Group(); g.name = 'spareBattery';
  add(g, new THREE.CylinderGeometry(0.042, 0.042, 0.13, 24), satin('#334155', { roughness: 0.35 }));
  add(g, new THREE.CylinderGeometry(0.018, 0.018, 0.018, 16), satin('#cbd5e1', { metalness: 0.8, roughness: 0.25 })).position.y = 0.074;
  const bandMat = glow('#34d399', 1.8);
  const band = add(g, new THREE.CylinderGeometry(0.044, 0.044, 0.05, 24), bandMat, 'glow');
  band.castShadow = false;
  g.userData.grip = 'pinch';
  g.userData.setCharge = (k) => { const c = Math.max(0, Math.min(1, k)); bandMat.emissiveIntensity = 0.15 + 2 * c; band.scale.set(1, Math.max(0.05, c), 1); };
  g.userData.setCharge(1);
  return g;
}

// A low rack with three upright battery cradles in a row (slot0 on the left).
export function buildBatteryRack() {
  const g = new THREE.Group(); g.name = 'batteryRack';
  const base = add(g, new THREE.BoxGeometry(0.42, 0.06, 0.15), satin('#475569')); base.position.y = 0.03;
  const back = add(g, new THREE.BoxGeometry(0.42, 0.16, 0.03), satin('#475569')); back.position.set(0, 0.11, -0.06);
  const cells = [];
  for (let i = 0; i < 3; i++) {
    const slot = new THREE.Group(); slot.name = 'slot' + i; slot.position.set((i - 1) * 0.13, 0.06, 0.005); g.add(slot);
    const cup = add(slot, new THREE.CylinderGeometry(0.052, 0.052, 0.05, 24, 1, true), DARK); cup.position.y = 0.025; cup.material = DARK.clone(); cup.material.side = THREE.DoubleSide;
    const light = add(slot, new THREE.CircleGeometry(0.03, 20), glow('#34d399', 1.2), 'light'); light.position.set(0, 0.0, 0.0525); light.rotation.x = 0; light.position.y = -0.03; light.position.z = 0.078; light.castShadow = false;
    const cell = buildSpareBattery(); cell.position.y = 0.075; slot.add(cell);
    cells.push({ slot, cell, light });
  }
  g.userData.setFilled = (n) => {
    const k = Math.max(0, Math.min(3, Math.round(n)));
    cells.forEach((c, i) => { const on = i < k; c.cell.visible = on; c.light.material.emissiveIntensity = on ? 1.2 : 0; c.light.material.emissive.set(on ? '#34d399' : '#000000'); });
  };
  g.userData.setFilled(3);
  return g;
}

// The chest battery hatch, built in the body group's space: a plate on the front of the body,
// a door hinged on its left edge and the socket the battery clicks into.
export function buildChestPanel() {
  const g = new THREE.Group(); g.name = 'chestPanel';
  const cy = 0.4, front = 0.318; // BODY_Y 0.48, BODY half depth 0.31 (+ a hair, so it sits on the surface)
  const plate = add(g, new THREE.BoxGeometry(0.2, 0.16, 0.012), satin('#94a3b8', { roughness: 0.35 })); plate.position.set(0, cy, front);
  const socket = new THREE.Group(); socket.name = 'socket'; socket.position.set(0, cy, front + 0.004); g.add(socket);
  add(socket, new THREE.BoxGeometry(0.15, 0.1, 0.006), DARK);
  const door = new THREE.Group(); door.name = 'door'; door.position.set(-0.09, cy, front + 0.01); g.add(door); // hinge: the left edge
  const leaf = add(door, new THREE.BoxGeometry(0.18, 0.14, 0.012), satin('#cbd5e1', { roughness: 0.3 })); leaf.position.x = 0.09;
  const knob = add(door, new THREE.SphereGeometry(0.012, 12, 8), DARK); knob.position.set(0.16, 0, 0.008);
  return g;
}

// A wall socket on a short post, standing on the floor; it faces +z.
export function buildWallSocket() {
  const g = new THREE.Group(); g.name = 'wallSocket';
  add(g, new THREE.BoxGeometry(0.1, 0.34, 0.06), satin('#64748b')).position.y = 0.17;
  add(g, new THREE.BoxGeometry(0.18, 0.04, 0.14), satin('#475569')).position.y = 0.02;
  const face = add(g, new THREE.BoxGeometry(0.14, 0.14, 0.02), PLASTIC); face.position.set(0, 0.32, 0.035);
  [-1, 1].forEach((s) => { const h = add(g, new THREE.BoxGeometry(0.012, 0.03, 0.01), DARK); h.position.set(s * 0.025, 0.32, 0.046); });
  const outlet = new THREE.Group(); outlet.name = 'outlet'; outlet.position.set(0, 0.32, 0.05); g.add(outlet);
  return g;
}

// A soft cable drawn as a chain of short segments (no allocation per frame), and its plug.
export function buildPowerCable() {
  const g = new THREE.Group(); g.name = 'powerCable';
  const N = 18, mat = satin('#cbd5e1', { roughness: 0.6 }), segGeo = new THREE.CylinderGeometry(0.012, 0.012, 1, 8);
  const segs = Array.from({ length: N }, () => add(g, segGeo, mat));
  const plug = new THREE.Group(); plug.name = 'plug'; g.add(plug);
  add(plug, new THREE.BoxGeometry(0.05, 0.035, 0.07), PLASTIC).position.z = -0.01;
  [-1, 1].forEach((s) => { const pr = add(plug, new THREE.BoxGeometry(0.006, 0.016, 0.03), satin('#cbd5e1', { metalness: 0.9, roughness: 0.2 })); pr.position.set(s * 0.012, 0, 0.035); });
  plug.userData.grip = 'pinch';
  const a = new THREE.Vector3(), b = new THREE.Vector3(), m = new THREE.Vector3(), p0 = new THREE.Vector3(), p1 = new THREE.Vector3(), d = new THREE.Vector3(), up = new THREE.Vector3(0, 1, 0);
  const at = (t, out) => { // a quadratic sag between the ends, kept above the floor
    const u = 1 - t; out.set(u * u * a.x + 2 * u * t * m.x + t * t * b.x, u * u * a.y + 2 * u * t * m.y + t * t * b.y, u * u * a.z + 2 * u * t * m.z + t * t * b.z);
    out.y = Math.max(0.012, out.y); return out;
  };
  g.userData.setEnds = (from, to, slack = 0.3) => {
    a.copy(from); b.copy(to); m.addVectors(a, b).multiplyScalar(0.5); m.y -= slack * a.distanceTo(b);
    for (let i = 0; i < N; i++) {
      at(i / N, p0); at((i + 1) / N, p1); d.subVectors(p1, p0); const len = d.length() || 1e-4;
      const s = segs[i]; s.position.addVectors(p0, p1).multiplyScalar(0.5); s.scale.set(1, len + 0.004, 1); s.quaternion.setFromUnitVectors(up, d.divideScalar(len));
    }
    plug.position.copy(b); at(0.94, p0); d.subVectors(b, p0); if (d.lengthSq() < 1e-8) d.set(0, 0, 1); d.normalize();
    plug.quaternion.setFromUnitVectors(new THREE.Vector3(0, 0, 1), d);
  };
  g.userData.setEnds(new THREE.Vector3(0, 0.3, 0), new THREE.Vector3(0.5, 0.02, 0.3), 0.3);
  return g;
}

/* ---- logging ---- */

// A receipt that folds into a paper plane. 0: a flat sheet (XY plane, facing +z). 1: a dart, nose along +z.
export function buildPaperPlane() {
  const g = new THREE.Group(); g.name = 'paperPlane';
  const paper = satin('#f8fafc', { roughness: 0.85, clearcoat: 0, side: THREE.DoubleSide });
  const sheet = add(g, new THREE.PlaneGeometry(0.12, 0.2), paper); sheet.position.y = 0.06;
  const lineMat = satin('#cbd5e1', { roughness: 0.9, clearcoat: 0, side: THREE.DoubleSide });
  for (let i = 0; i < 5; i++) { const l = add(sheet, new THREE.PlaneGeometry(0.08, 0.008), lineMat); l.position.set(0, 0.07 - i * 0.032, 0.001); l.castShadow = false; }
  const plane = new THREE.Group(); g.add(plane);
  const wingShape = new THREE.Shape(); wingShape.moveTo(0, 0.12); wingShape.lineTo(0.09, -0.08); wingShape.lineTo(0, -0.05); wingShape.closePath();
  const wingGeo = new THREE.ShapeGeometry(wingShape);
  const wings = [-1, 1].map((s) => { const h = new THREE.Group(); plane.add(h); const w = add(h, wingGeo, paper); w.scale.x = s; w.rotation.x = -Math.PI / 2; return h; });
  const keel = add(plane, new THREE.ShapeGeometry(wingShape), paper); keel.rotation.set(-Math.PI / 2, Math.PI / 2, 0); keel.scale.set(0.5, 1, 1); keel.rotation.z = Math.PI / 2;
  g.userData.grip = 'pinch';
  g.userData.setFold = (k) => {
    const f = Math.max(0, Math.min(1, k));
    const a = Math.min(1, f / 0.55), b = Math.max(0, (f - 0.45) / 0.55);
    sheet.visible = a < 1; sheet.scale.set(Math.max(0.05, 1 - 0.75 * a), Math.max(0.05, 1 - 0.4 * a), 1); sheet.rotation.y = a * 0.8;
    plane.visible = b > 0; plane.scale.setScalar(Math.max(0.001, b));
    wings.forEach((w, i) => { w.rotation.z = (i ? -1 : 1) * 0.25 * (1 - b); });
  };
  g.userData.setFold(0);
  return g;
}

/* ---- play ---- */

// A soft toy ball (two colours, so its spin shows). Origin at its centre.
export function buildBall() {
  const g = new THREE.Group(); g.name = 'ball';
  const r = 0.085;
  add(g, new THREE.SphereGeometry(r, 28, 18), satin('#f472b6', { roughness: 0.7, sheen: 0.6, sheenColor: new THREE.Color('#ffffff') }));
  const band = add(g, new THREE.TorusGeometry(r * 0.995, r * 0.18, 10, 36), satin('#fde047', { roughness: 0.7 })); band.rotation.x = Math.PI / 2;
  g.userData.grip = 'fist'; g.userData.radius = r;
  return g;
}

// A bottle cap (instead of the Stash Buck in the balance gag).
export function buildBottleCap() {
  const g = new THREE.Group(); g.name = 'bottleCap';
  add(g, new THREE.CylinderGeometry(0.035, 0.035, 0.014, 21), satin('#ef4444', { metalness: 0.6, roughness: 0.3 }));
  g.userData.grip = 'pinch';
  return g;
}

/* ---- money moments (not animated in batch 1) ---- */

export function buildGoalJar() {
  const g = new THREE.Group(); g.name = 'goalJar';
  const glass = new THREE.MeshPhysicalMaterial({ color: '#ffffff', roughness: 0.05, transparent: true, opacity: 0.3, depthWrite: false, side: THREE.DoubleSide });
  add(g, new THREE.CylinderGeometry(0.09, 0.09, 0.22, 24, 1, true), glass).position.y = 0.11;
  const fill = add(g, new THREE.CylinderGeometry(0.085, 0.085, 1, 24), satin('#34d399'), 'fill');
  add(g, new THREE.CylinderGeometry(0.095, 0.095, 0.03, 24), satin('#f59e0b')).position.y = 0.235;
  g.userData.setFill = (k) => { const f = Math.max(0, Math.min(1, k)); fill.visible = f > 0.01; fill.scale.y = Math.max(0.001, 0.2 * f); fill.position.y = 0.005 + 0.1 * f; };
  g.userData.setFill(0);
  return g;
}

export function buildStamp() {
  const g = new THREE.Group(); g.name = 'stamp';
  add(g, new THREE.CylinderGeometry(0.02, 0.025, 0.08, 16), satin('#7c2d12')).position.y = 0.0;
  add(g, new THREE.BoxGeometry(0.08, 0.02, 0.06), satin('#334155')).position.y = -0.05;
  g.userData.grip = 'fist';
  return g;
}

export function buildBillSheet() {
  const g = new THREE.Group(); g.name = 'billSheet';
  const s = add(g, new THREE.BoxGeometry(0.16, 0.003, 0.22), satin('#f8fafc', { roughness: 0.9, clearcoat: 0 })); s.position.y = 0.0015;
  const tick = new THREE.Group(); tick.name = 'tick'; tick.position.y = 0.004; g.add(tick); tick.visible = false;
  const tm = satin('#16a34a');
  const a = add(tick, new THREE.BoxGeometry(0.03, 0.002, 0.012), tm); a.position.set(-0.02, 0, 0.01); a.rotation.y = -0.8;
  const b = add(tick, new THREE.BoxGeometry(0.07, 0.002, 0.012), tm); b.position.set(0.015, 0, -0.005); b.rotation.y = 0.8;
  return g;
}

export function buildPartyPopper() {
  const g = new THREE.Group(); g.name = 'partyPopper';
  add(g, new THREE.ConeGeometry(0.04, 0.14, 16), satin('#a78bfa')).rotation.x = Math.PI;
  g.userData.grip = 'fist';
  return g;
}

export function buildConfetti() {
  const g = new THREE.Group(); g.name = 'confetti';
  const N = 24, geo = new THREE.PlaneGeometry(0.02, 0.012), cols = ['#f472b6', '#fde047', '#60a5fa', '#34d399'];
  const bits = Array.from({ length: N }, (_, i) => { const m = add(g, geo, satin(cols[i % 4], { side: THREE.DoubleSide })); m.castShadow = false; return { m, a: (i / N) * Math.PI * 2, v: 0.6 + (i % 5) * 0.1 }; });
  g.userData.update = (t) => {
    const k = Math.max(0, Math.min(1, t));
    bits.forEach((b) => { b.m.visible = k > 0 && k < 1; b.m.position.set(Math.cos(b.a) * b.v * k * 0.4, b.v * k * 0.6 - k * k * 0.5, Math.sin(b.a) * b.v * k * 0.4); b.m.rotation.set(k * 9 * b.v, k * 7, 0); });
  };
  g.userData.update(0);
  return g;
}

/* ---- larger pieces (Blender GLBs in the real file) ---- */

export function buildShelf() {
  const g = new THREE.Group(); g.name = 'shelf';
  const wood = satin('#9a6a43');
  add(g, new THREE.BoxGeometry(1.2, 0.04, 0.24), wood).position.y = 0.42;
  [-1, 1].forEach((s) => { add(g, new THREE.BoxGeometry(0.04, 0.42, 0.22), wood).position.set(s * 0.58, 0.21, 0); });
  for (let i = 0; i < 4; i++) { const e = new THREE.Object3D(); e.name = 'spot' + i; e.position.set(-0.42 + i * 0.28, 0.44, 0); g.add(e); }
  return g;
}

export function buildSpaceship() {
  const g = new THREE.Group(); g.name = 'spaceship';
  const hullMat = satin('#c9a27a', { roughness: 0.9, clearcoat: 0 });
  const stages = [
    add(g, new THREE.BoxGeometry(0.4, 0.3, 0.3), hullMat),
    add(g, new THREE.CylinderGeometry(0.16, 0.2, 0.5, 8), hullMat),
    add(g, new THREE.CylinderGeometry(0.16, 0.2, 0.5, 8), hullMat),
    add(g, new THREE.ConeGeometry(0.2, 0.6, 8), hullMat),
  ];
  stages.forEach((m) => { m.position.y = 0.3; });
  g.userData.setStage = (n) => { const k = Math.max(0, Math.min(3, Math.round(n))); stages.forEach((m, i) => { m.visible = i === k; }); };
  g.userData.setColour = (hex) => { if (hex) hullMat.color.set(hex); };
  g.userData.setStage(0);
  return g;
}
