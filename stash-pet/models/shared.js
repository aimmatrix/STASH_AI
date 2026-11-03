// stash-pet/models/shared.js
//
// Small helpers shared by the Stash Bot models. They are copies of the helpers in
// stash-pet/scene.js (materials, rounded-box surface maths, the bot's body sizes), kept here
// so the models never import from the scene and the scene can import the models.
// Units are the scene's: floor at y = 0, the bot at the origin facing +z.
import * as THREE from 'three';

/* ---- the bot's measurements (copied from scene.js; body space = bodyG, root space = root) ---- */
export const BODY = [0.4, 0.3, 0.31]; // half sizes of the body's rounded box
export const BODY_R = 0.24;           // its corner radius
export const BODY_Y = 0.48;           // body centre height in body space
export const HEAD = [0.64, 0.54, 0.5];
export const STAGE_SCALE = { baby: 0.84, kid: 0.88, teen: 0.96, grown: 1.04 };
export const BIN_AT = new THREE.Vector3(1.25, 0, 0.3);

/* ---- materials: the scene's soft satin (MeshPhysical, a little clearcoat) ---- */
export const phys = (color, o = {}) => new THREE.MeshPhysicalMaterial({ color, roughness: 0.42, metalness: 0, clearcoat: 0.6, clearcoatRoughness: 0.28, ...o });
const matCache = new Map();
// Shared, cached material for colours a model never changes at runtime.
export const col = (hex, o) => { const k = hex + JSON.stringify(o || {}); if (!matCache.has(k)) matCache.set(k, phys(hex, o)); return matCache.get(k); };
// Something that gives off light (the scene's bloom pass picks up emissive materials).
export const glowMat = (hex, i = 2) => new THREE.MeshStandardMaterial({ color: 0x000000, emissive: new THREE.Color(hex), emissiveIntensity: i, roughness: 0.35 });
export const PALETTE = {
  mint: '#34d399', mintDeep: '#059669', navy: '#0b1220', slate: '#334155', steel: '#64748b',
  cloud: '#eef2f7', shade: '#c3ccd9', paper: '#fafaf9', coral: '#fb7185', sun: '#fbbf24',
  sky: '#7dd3fc', lilac: '#c4b5fd', card: '#c9955c', cardDark: '#a8763f', wood: '#9a6a43', woodDark: '#6f4a2f',
};
export const M = {
  shell: () => phys(PALETTE.cloud, { sheen: 0.4, sheenColor: new THREE.Color('#ffffff'), sheenRoughness: 0.6 }),
  shade: () => col(PALETTE.shade, { roughness: 0.5 }),
  dark: () => col(PALETTE.navy, { roughness: 0.25, clearcoat: 1 }),
  steel: () => col(PALETTE.steel, { roughness: 0.4, metalness: 0.3 }),
  silver: () => col('#dfe5ee', { roughness: 0.18, metalness: 0.9, clearcoat: 0.6 }),
  paper: () => col(PALETTE.paper, { roughness: 0.92, clearcoat: 0, side: THREE.DoubleSide }),
  glass: () => new THREE.MeshPhysicalMaterial({ color: '#ffffff', roughness: 0.05, metalness: 0, transparent: true, opacity: 0.26, clearcoat: 1, side: THREE.DoubleSide, depthWrite: false }),
};

/* ---- object helpers ---- */
export function mesh(geo, mat, parent, name) {
  const m = new THREE.Mesh(geo, mat); m.castShadow = true; m.receiveShadow = true;
  m.userData.part = 'item';
  if (name) m.name = name;
  if (parent) parent.add(m);
  return m;
}
export const grp = (parent, x = 0, y = 0, z = 0, name) => { const g = new THREE.Group(); g.position.set(x, y, z); if (name) g.name = name; if (parent) parent.add(g); return g; };
export const clamp = (v, a, b) => Math.max(a, Math.min(b, v));
export const lerp = (a, b, t) => a + (b - a) * t;
export const smooth = (t) => { const x = clamp(t, 0, 1); return x * x * (3 - 2 * x); };
// A seeded random, so every build of a model looks the same (no Math.random in the models).
export function mulberry(a) { return () => { a |= 0; a = a + 0x6D2B79F5 | 0; let t = Math.imul(a ^ a >>> 15, 1 | a); t = t + Math.imul(t ^ t >>> 7, 61 | t) ^ t; return ((t ^ t >>> 14) >>> 0) / 4294967296; }; }

/* ---- canvas textures (pictures only: no words or numbers) ---- */
export function canvasTex(w, h, draw, opts = {}) {
  const c = document.createElement('canvas'); c.width = w; c.height = h;
  const x = c.getContext('2d'); draw(x, w, h);
  const t = new THREE.CanvasTexture(c); t.colorSpace = opts.linear ? THREE.NoColorSpace : THREE.SRGBColorSpace; t.anisotropy = 4;
  if (opts.repeat) { t.wrapS = t.wrapT = THREE.RepeatWrapping; t.repeat.set(opts.repeat[0], opts.repeat[1]); }
  return t;
}

/* ---- rounded-box surface maths (copied from scene.js) ---- */
// z of a rounded box's front surface at (x, y), box-centred; half sizes, corner radius.
export function surfZ(half, r, x, y) {
  const ix = half[0] - r, iy = half[1] - r, iz = half[2] - r;
  const dx = Math.max(Math.abs(x) - ix, 0), dy = Math.max(Math.abs(y) - iy, 0);
  const d2 = dx * dx + dy * dy;
  return d2 >= r * r ? iz : iz + Math.sqrt(r * r - d2);
}

/* ---- a tick (✓) outline, as a THREE.Shape, about 1 unit wide, centred ---- */
export function tickShape(s = 1, thick = 0.22) {
  const sh = new THREE.Shape();
  const t = thick;
  // short arm down-right, long arm up-right
  sh.moveTo(-0.5 * s, 0.02 * s);
  sh.lineTo(-0.5 * s + t * 0.7 * s, (0.02 + t * 0.7) * s);
  sh.lineTo(-0.16 * s, -0.22 * s);
  sh.lineTo(0.5 * s - t * 0.7 * s, 0.5 * s);
  sh.lineTo(0.5 * s, (0.5 - t * 0.7) * s);
  sh.lineTo(-0.16 * s, -0.22 * s - t * 1.0 * s);
  sh.closePath();
  return sh;
}
