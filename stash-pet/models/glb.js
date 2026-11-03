// stash-pet/models/glb.js
//
// The two modelled pieces, made in Blender and bundled in as meshopt-compressed GLBs (the
// same route as the bed): the memory shelf and the cardboard spaceship.
//   stash-pet/blender/build_shelf.py      -> shelf.glb
//   stash-pet/blender/build_spaceship.py  -> spaceship.glb
// A GLB is parsed the first time its builder is called (so the spaceship costs nothing until
// the project starts), once, and shared by every copy. Parsing is asynchronous: the builder
// returns its group at once, with its named anchors already in place, and the meshes arrive
// a frame or two later. Controls called before then are remembered and applied on arrival.
// userData.ready is a Promise that resolves to the group once the meshes are in.
import * as THREE from 'three';
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js';
import { MeshoptDecoder } from 'three/addons/libs/meshopt_decoder.module.js';
import SHELF_GLB from './shelf.glb';
import SPACESHIP_GLB from './spaceship.glb';
import { PALETTE, clamp, col, grp, phys } from './shared.js';

const parsed = new Map();
function loadGlb(key, bytes) {
  if (!parsed.has(key)) {
    parsed.set(key, new Promise((resolve, reject) => {
      const buf = bytes.buffer.slice(bytes.byteOffset, bytes.byteOffset + bytes.byteLength);
      new GLTFLoader().setMeshoptDecoder(MeshoptDecoder).parse(buf, '', (gltf) => resolve(gltf.scene), reject);
    }));
  }
  return parsed.get(key);
}
function prepare(o, paint) {
  o.traverse((m) => {
    if (!m.isMesh) return;
    m.castShadow = true; m.receiveShadow = true; m.userData.part = 'item';
    if (paint && m.material && paint[m.material.name]) m.material = paint[m.material.name];
  });
}

/* ===================================================================== */
/* Shelf: a low wooden shelf to stand behind the bot (SHELF_AT), origin at the middle of
   its base. Children spot0..spot3 (left to right) are where things stand on its top
   board: add a goal jar, a trophy or the finished spaceship to one and it sits on the board.
   They exist straight away; the wood arrives when the GLB is parsed.                    */
export const SHELF = { width: 2.7, depth: 0.3, top: 0.56, spots: [-1.2, -0.95, 0.95, 1.2] };
export const SHELF_AT = new THREE.Vector3(0, 0, -1.8);
export function buildShelf() {
  const g = grp(null); g.name = 'shelf';
  SHELF.spots.forEach((x, i) => grp(g, x, SHELF.top, 0, 'spot' + i));
  const paint = {
    wood: col(PALETTE.wood, { roughness: 0.5, clearcoat: 0.35 }),
    woodDark: col(PALETTE.woodDark, { roughness: 0.55, clearcoat: 0.2 }),
    trim: col(PALETTE.mint, { roughness: 0.4 }),
  };
  g.userData.ready = loadGlb('shelf', SHELF_GLB).then((src) => {
    const s = src.clone(true);
    // the GLB carries its own spot empties; the live ones above already sit at the same places
    for (let i = 0; i < 4; i++) { const e = s.getObjectByName('spot' + i); if (e) e.removeFromParent(); }
    prepare(s, paint);
    s.name = 'shelfModel';
    g.add(s);
    return g;
  });
  return g;
}

/* ===================================================================== */
/* Spaceship: a cardboard rocket the bot builds next to itself (SPACESHIP_AT), origin at the
   middle of its base. setStage(0..3): 0 a taped box, 1 the rocket cut from cardboard and
   taped, 2 painted, 3 trimmed and standing on its launch pad. setColour(hex) paints the hull
   (and a lighter tint on the fins); it shows from stage 2. Both are cheap and safe every frame.
   About 0.75 tall on its stand. Its paint is its own; the cardboard, trim and metal materials
   are shared with every other copy (and with other models of the same colour), so clone one
   before fading it.                                                                     */
export const SPACESHIP = { standHeight: 0.05, height: 0.73 };
export const SPACESHIP_AT = new THREE.Vector3(-1.1, 0, -0.2);
const _hsl = { h: 0, s: 0, l: 0 };
export function buildSpaceship() {
  const g = grp(null); g.name = 'spaceship';
  const card = col(PALETTE.card, { roughness: 0.85, clearcoat: 0.05 });
  const M = {
    card, cardDark: col(PALETTE.cardDark, { roughness: 0.9, clearcoat: 0 }),
    tape: col('#e7d3a8', { roughness: 0.45, clearcoat: 0.4 }),
    hole: col('#05080f', { roughness: 0.9, clearcoat: 0 }),
    glass: new THREE.MeshPhysicalMaterial({ color: '#bae6fd', roughness: 0.1, clearcoat: 1, emissive: new THREE.Color('#0ea5e9'), emissiveIntensity: 0.35 }),
    paint: phys('#7dd3fc', { roughness: 0.38 }), // per ship: setColour changes it
    finPaint: phys('#bae6fd', { roughness: 0.38 }),
    trim: col('#f8fafc', { roughness: 0.4 }),
    metal: col('#94a3b8', { roughness: 0.35, metalness: 0.6 }),
    pad: col('#475a7a', { roughness: 0.45 }),
  };
  const state = { stage: 0, colour: '#7dd3fc' };
  let parts = null;
  const apply = () => {
    if (!parts) return;
    const s = state.stage, raw = s <= 1;
    parts.box.visible = s === 0;
    parts.rocket.visible = s >= 1;
    parts.tape.visible = s === 1;
    parts.trimmed.visible = s === 3;
    parts.stand.visible = s === 3;
    parts.rocket.position.y = s === 3 ? SPACESHIP.standHeight : 0;
    for (let i = 0; i < parts.hull.length; i++) parts.hull[i].material = raw ? M.card : M.paint;
    for (let i = 0; i < parts.fins.length; i++) parts.fins[i].material = raw ? M.card : M.finPaint;
    for (let i = 0; i < parts.window.length; i++) parts.window[i].material = raw ? M.hole : M.glass;
  };
  g.userData.stage = 0;
  g.userData.setStage = (n) => { state.stage = clamp(Math.round(Number(n) || 0), 0, 3); g.userData.stage = state.stage; apply(); };
  g.userData.setColour = (hex) => {
    try { M.paint.color.set(hex); } catch (e) { return; }
    state.colour = hex;
    M.paint.color.getHSL(_hsl);
    M.finPaint.color.setHSL(_hsl.h, _hsl.s * 0.85, Math.min(0.92, _hsl.l + 0.18));
  };
  g.userData.setColour(state.colour);
  g.userData.ready = loadGlb('spaceship', SPACESHIP_GLB).then((src) => {
    const s = src.clone(true);
    prepare(s, { card: M.card, cardDark: M.cardDark, tape: M.tape, trim: M.trim, metal: M.metal, pad: M.pad });
    const meshes = (name) => { const o = s.getObjectByName(name), out = []; if (o) o.traverse((m) => { if (m.isMesh) out.push(m); }); return out; };
    parts = {
      box: s.getObjectByName('box'), rocket: s.getObjectByName('rocket'), tape: s.getObjectByName('tape'),
      trimmed: s.getObjectByName('trimmed'), stand: s.getObjectByName('stand'),
      hull: meshes('hull'), fins: meshes('fins'), window: meshes('window'),
    };
    s.name = 'spaceshipModel';
    g.add(s);
    apply();
    return g;
  });
  return g;
}
