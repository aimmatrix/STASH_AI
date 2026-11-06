import * as THREE from 'three';
import { OrbitControls } from 'three/addons/controls/OrbitControls.js';
import { RoundedBoxGeometry } from 'three/addons/geometries/RoundedBoxGeometry.js';
import { RoomEnvironment } from 'three/addons/environments/RoomEnvironment.js';
import { EffectComposer } from 'three/addons/postprocessing/EffectComposer.js';
import { RenderPass } from 'three/addons/postprocessing/RenderPass.js';
import { UnrealBloomPass } from 'three/addons/postprocessing/UnrealBloomPass.js';
import { OutputPass } from 'three/addons/postprocessing/OutputPass.js';
import { ShaderPass } from 'three/addons/postprocessing/ShaderPass.js';
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js';
import { MeshoptDecoder } from 'three/addons/libs/meshopt_decoder.module.js';
import BED_GLB from './bed.glb'; // modelled in Blender: stash-pet/blender/build_bed.py
import { buildBatteryRack, buildSpareBattery, buildChestPanel, buildWallSocket, buildPowerCable, buildPaperPlane, buildBall, CHEST_PANEL_AT } from './models/index.js'; // the props (stash-pet/models: see its contract)

/* Stash, the money pet: the shared 3D scene.
 * One source for the app (lib/stashPet/sceneHtml.generated.ts, inside a WebView) and the
 * playground page (marketing-site/pet). Build: node scripts/build-stash-pet-scene.mjs.
 * The page around it owns every number (points, stage, battery); this file only draws
 * and animates. Talk to it through window.StashScene (see the end of this file). */
window.__stashBooted = true;
const $ = (s) => document.querySelector(s);
// Events go to the host: the app's WebView bridge, or the playground's handler.
const emitHost = (type, data) => {
  const msg = { type, ...(data || {}) };
  try { if (window.ReactNativeWebView) window.ReactNativeWebView.postMessage(JSON.stringify(msg)); } catch (e) {}
  try { if (typeof window.onStashEvent === 'function') window.onStashEvent(msg); } catch (e) {}
};
const track = (name, props) => emitHost('track', { name, props: props || {} });
const clamp = (v, a, b) => Math.max(a, Math.min(b, v));
const lerp = (a, b, t) => a + (b - a) * t;
const damp = (a, b, k, dt) => lerp(a, b, 1 - Math.exp(-k * dt));
const rand = (a, b) => a + Math.random() * (b - a);
const pick = (arr) => arr[Math.floor(Math.random() * arr.length)];
let reduceMotion = window.matchMedia && matchMedia('(prefers-reduced-motion: reduce)').matches;

/* =====================================================================
   Catalogue (names, colours and prices from the Stash pet spec)
   ===================================================================== */
// The free shells are 500/600-level colours on purpose: the stage's key light and ACES tone mapping
// drain light colours to cream, so pastels (and even 400s) all read as the same pale bot on a phone.
const SHELLS = [
  { id: 'cloud', name: 'Cloud', shell: '#eef2f7', shade: '#c3ccd9', price: 0 },
  { id: 'mint', name: 'Mint', shell: '#10b981', shade: '#047857', price: 0 },
  { id: 'peach', name: 'Peach', shell: '#f97316', shade: '#c2410c', price: 0 },
  { id: 'blush', name: 'Blush', shell: '#ec4899', shade: '#be185d', price: 0 },
  { id: 'lilac', name: 'Lilac', shell: '#8b5cf6', shade: '#6d28d9', price: 0 },
  { id: 'sky', name: 'Sky', shell: '#0284c7', shade: '#075985', price: 0 },
  { id: 'lemon', name: 'Lemon', shell: '#eab308', shade: '#a16207', price: 0 },
  { id: 'coral', name: 'Coral', shell: '#ef4444', shade: '#b91c1c', price: 0 },
  { id: 'graphite', name: 'Graphite', shell: '#64748b', shade: '#3f4b5e', price: 120 },
  { id: 'cherry', name: 'Cherry', shell: '#fb7185', shade: '#be123c', price: 150 },
  { id: 'ocean', name: 'Ocean', shell: '#60a5fa', shade: '#1d4ed8', price: 150 },
  { id: 'gold', name: 'Gold', shell: '#fcd34d', shade: '#c08a0c', price: 250, metal: true },
  // Black is lifted a touch off pure black and kept glossy, so the rim light still draws its shape on a dark stage.
  { id: 'black', name: 'Black', shell: '#23272f', shade: '#121419', price: 150, gloss: true },
  // Pro: a pearly shell that shifts colour as the light moves over it
  { id: 'holo', name: 'Holo', shell: '#eef0ff', shade: '#b9b4ee', price: 0, holo: true, pro: true }
];
const LEDS = [
  { id: 'green', name: 'Green', hex: '#34d399', price: 0 },
  { id: 'blue', name: 'Blue', hex: '#60a5fa', price: 0 },
  { id: 'pink', name: 'Pink', hex: '#f472b6', price: 0 },
  { id: 'white', name: 'White', hex: '#f1f5f9', price: 0 },
  { id: 'teal', name: 'Teal', hex: '#2dd4bf', price: 60 },
  { id: 'cyan', name: 'Cyan', hex: '#22d3ee', price: 60 },
  { id: 'purple', name: 'Purple', hex: '#a78bfa', price: 60 },
  { id: 'lime', name: 'Lime', hex: '#a3e635', price: 60 }
];
const FACES = [
  { id: 'dots', name: 'Dots', price: 0 }, { id: 'big', name: 'Big eyes', price: 0 },
  { id: 'cat', name: 'Cat', price: 0 }, { id: 'sunny', name: 'Sunny', price: 0 },
  { id: 'robot', name: 'Robot', price: 0 }, { id: 'calm', name: 'Calm', price: 0 },
  { id: 'wink', name: 'Wink', price: 80 }, { id: 'smirk', name: 'Smirk', price: 80 },
  { id: 'tongue', name: 'Cheeky', price: 80 }, { id: 'kawaii', name: 'Squee', price: 90 },
  { id: 'shy', name: 'Shy', price: 90 }, { id: 'heart', name: 'Heart eyes', price: 100 },
  { id: 'star', name: 'Star eyes', price: 100 }, { id: 'sparkle', name: 'Sparkle', price: 120 },
  { id: 'pixel', name: 'Pixel', price: 120 }, { id: 'money', name: 'Money eyes', price: 150 },
  { id: 'matrix', name: 'Glitch code', price: 100000, founder: true }
];
const SLOTS = [['hat', 'Hats'], ['top', 'Tops'], ['neck', 'Neck'], ['hand', 'Hand'], ['back', 'Back'], ['bag', 'Bags'], ['glasses', 'Glasses'], ['watch', 'Watches']];
const ITEMS = {
  hat: [{ id: 'bow', name: 'Bow', price: 60 }, { id: 'beanie', name: 'Beanie', price: 80 }, { id: 'cap', name: 'Cap', price: 100 }, { id: 'bucket', name: 'Bucket hat', price: 120 }, { id: 'headphones', name: 'Headphones', price: 150 }, { id: 'crown', name: 'Crown', price: 600 }, { id: 'party', name: 'Party hat', price: 70 }, { id: 'beret', name: 'Beret', price: 90 }, { id: 'chef', name: 'Chef hat', price: 110 }, { id: 'tophat', name: 'Top hat', price: 140 }, { id: 'flowercrown', name: 'Flower crown', price: 160 }, { id: 'foundercap', name: 'Founder cap', price: 100000, founder: true }, { id: 'halo', name: 'Golden halo', price: 0, pro: true }, { id: 'wizard', name: 'Wizard hat', price: 0, pro: true }, { id: 'viking', name: 'Viking helmet', price: 0, pro: true }, { id: 'cowboy', name: 'Cowboy hat', price: 0, pro: true }, { id: 'propeller', name: 'Propeller cap', price: 100000, invite: true }],
  top: [{ id: 'tee', name: 'Coin tee', price: 60 }, { id: 'stripes', name: 'Stripes', price: 90 }, { id: 'hawaiian', name: 'Hawaiian', price: 120 }, { id: 'hoodie', name: 'Hoodie', price: 150 }, { id: 'varsity', name: 'Varsity', price: 200 }, { id: 'suit', name: 'Suit', price: 250 }, { id: 'tiedye', name: 'Tie-dye', price: 110 }, { id: 'football', name: 'Football shirt', price: 140 }, { id: 'denim', name: 'Denim jacket', price: 180 }, { id: 'puffer', name: 'Puffer jacket', price: 220 }, { id: 'founderjacket', name: 'Founder jacket', price: 100000, founder: true }, { id: 'galaxy', name: 'Galaxy hoodie', price: 0, pro: true }, { id: 'tracksuit', name: 'Gold tracksuit', price: 0, pro: true }],
  neck: [{ id: 'bowtie', name: 'Bow tie', price: 50 }, { id: 'scarf', name: 'Scarf', price: 100 }, { id: 'chain', name: 'Gold chain', price: 180 }, { id: 'chain67', name: '67 chain', price: 67 }, { id: 'bandana', name: 'Bandana', price: 70 }, { id: 'medal', name: 'Gold medal', price: 120 }, { id: 'pearls', name: 'Pearls', price: 160 }, { id: 'icechain', name: 'Iced-out chain', price: 0, pro: true }],
  hand: [{ id: 'matcha', name: 'Iced matcha', price: 90 }, { id: 'boba', name: 'Boba tea', price: 90 }, { id: 'coin', name: 'Gold coin', price: 50 }, { id: 'balloon', name: 'Balloon', price: 70 }, { id: 'receipt', name: 'Receipt', price: 40 }, { id: 'icecream', name: 'Ice cream', price: 60 }, { id: 'coffee', name: 'Coffee', price: 80 }, { id: 'piggy', name: 'Piggy bank', price: 100 }, { id: 'phone', name: 'Phone', price: 130 }, { id: 'trophy', name: 'Gold trophy', price: 0, pro: true }],
  back: [{ id: 'backpack', name: 'Backpack', price: 150 }, { id: 'cape', name: 'Cape', price: 300 }, { id: 'wings', name: 'Wings', price: 350 }, { id: 'jetpack', name: 'Jetpack', price: 400 }, { id: 'skateboard', name: 'Skateboard', price: 220 }, { id: 'guitar', name: 'Guitar', price: 280 }, { id: 'goldpack', name: 'Gold backpack', price: 0, pro: true }],
  bag: [{ id: 'bumbag', name: 'Bum bag', price: 90 }, { id: 'crossbody', name: 'Crossbody', price: 120 }, { id: 'moneysack', name: 'Money sack', price: 200 }, { id: 'tote', name: 'Tote bag', price: 100 }, { id: 'designer', name: 'Designer bag', price: 0, pro: true }],
  glasses: [{ id: 'round', name: 'Round specs', price: 90 }, { id: 'star', name: 'Star specs', price: 120 }, { id: 'shades', name: 'Shades', price: 150 }, { id: 'visor', name: 'Cyber visor', price: 200 }, { id: 'hearts', name: 'Heart specs', price: 110 }, { id: 'goggles', name: 'Ski goggles', price: 170 }, { id: 'foundershades', name: 'Founder shades', price: 100000, founder: true }, { id: 'aviators', name: 'Gold aviators', price: 0, pro: true }],
  watch: [{ id: 'sport', name: 'Sport', price: 80 }, { id: 'classic', name: 'Classic', price: 120 }, { id: 'smart', name: 'Smart', price: 150 }, { id: 'diamond', name: 'Diamond', price: 500 }, { id: 'beads', name: 'Bead bracelet', price: 60 }, { id: 'fitband', name: 'Fitness band', price: 160 }, { id: 'goldwatch', name: 'Gold watch', price: 0, pro: true }]
};
// invite: true = unlocked by inviting a friend who signs up (the server grants it; never sold).
// pro: true = only for Pro users, free while they have Pro (supabase/migrations/20261019120000_stash_pet_pro_perks.sql).
// founder: true = the founder's own set. Never sold or shown in a shop; the server grants it to one account
// (supabase/migrations/20261016150000_stash_pet_founder.sql), and the app lists it only once it is owned.
// Hats and glasses fit a Baby. Everything else needs arms and a body (Kid and up).
const BABY_OK = new Set(['hat', 'glasses']);
const HIDES_ANTENNA = new Set(['beanie', 'cap', 'foundercap', 'bucket', 'headphones', 'tophat', 'beret', 'chef', 'wizard', 'viking', 'cowboy', 'propeller']); // hats over the crown cover the stalk; the crown, bow, party hat, flowers and halo leave it standing
// Growth (stage) and battery (life) are separate: a Teen can be low on battery.
const STAGES = ['baby', 'kid', 'teen', 'grown'];
const LIVES = ['ok', 'low', 'glitch', 'critical', 'dead'];
const priceOf = (list, id) => (list.find((x) => x.id === id) || {}).price ?? null;
const STAGE_SCALE = { baby: .84, kid: .88, teen: .96, grown: 1.04 };
const DEAD_SHELL = { shell: '#a8b0bc', shade: '#7c8594' };

/* =====================================================================
   State (set by the host through StashScene; never saved here)
   ===================================================================== */
const EMPTY_WEAR = { hat: null, top: null, neck: null, hand: null, back: null, bag: null, glasses: null, watch: null };
const DEFAULT_LOOK = { colour: 'cloud', led: 'green', face: 'dots', wear: { ...EMPTY_WEAR } };
const state = { ...DEFAULT_LOOK, wear: { ...EMPTY_WEAR }, stage: 'baby', life: 'ok', mood: 'happy' };
const stageOf = () => (STAGES.includes(state.stage) ? state.stage : 'baby');
const isAlive = () => state.life !== 'dead';
const isDecay = () => ['low', 'glitch', 'critical'].includes(state.life);
const ledHex = () => (LEDS.find((l) => l.id === state.led) || LEDS[0]).hex;
const shellDef = () => SHELLS.find((s) => s.id === state.colour) || SHELLS[0];

/* =====================================================================
   Renderer, scene, camera
   ===================================================================== */
const canvas = $('#c');
const stageEl = $('#stage');
// Some phones refuse the first ask (Low Power Mode, a busy GPU): try again with lighter settings
// before giving up, so the host only falls back to the flat Stash when WebGL is really not there.
let renderer;
for (const opts of [{ antialias: true, powerPreference: 'high-performance' }, { antialias: false, powerPreference: 'default' }, { antialias: false, powerPreference: 'low-power' }]) {
  try {
    renderer = new THREE.WebGLRenderer({ canvas, alpha: true, ...opts });
    break;
  } catch (e) {
    renderer = null;
  }
}
if (!renderer) {
  emitHost('error', { reason: 'no_webgl' });
  throw new Error('no_webgl');
}
renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, 2));
renderer.toneMapping = THREE.ACESFilmicToneMapping;
renderer.toneMappingExposure = 0.86;
renderer.shadowMap.enabled = true;
renderer.shadowMap.type = THREE.PCFSoftShadowMap;
const scene = new THREE.Scene();
const pmrem = new THREE.PMREMGenerator(renderer);
scene.environment = pmrem.fromScene(new RoomEnvironment(), 0.04).texture;
const stageBg = (inner, mid, outer) => { const c = document.createElement('canvas'); c.width = 64; c.height = 256; const x = c.getContext('2d'); const g = x.createRadialGradient(32, 100, 0, 32, 110, 190); g.addColorStop(0, inner); g.addColorStop(0.48, mid); g.addColorStop(1, outer); x.fillStyle = g; x.fillRect(0, 0, 64, 256); const tx = new THREE.CanvasTexture(c); tx.colorSpace = THREE.SRGBColorSpace; return tx; };
const BG = { live: stageBg('#2a3f66', '#182644', '#0f182b'), dead: stageBg('#323b4b', '#1e2430', '#10141b') }; // a touch brighter than the page: tone mapping darkens it
scene.background = BG.live;
const camera = new THREE.PerspectiveCamera(34, 1, 0.1, 60);
camera.position.set(0.9, 1.3, 5);
// Selective glow: only things that give off light (the screen face, antenna tip, chest light, ear rings,
// watch screens) bloom. Everything else is swapped to black for the glow pass, so a brightly lit white
// shell never haloes. The glow is then added on top of the normal picture.
let composer = null, bloomComposer = null, bloomPass = null;
const darkMat = new THREE.MeshBasicMaterial({ color: 0x000000 }), darkLine = new THREE.LineBasicMaterial({ color: 0x000000 }), darkSprite = new THREE.SpriteMaterial({ color: 0x000000, transparent: true, opacity: 0 });
const swapped = new Map();
const glows = (o) => {
  const m = o.material; if (!m || Array.isArray(m)) return false;
  if (m === screenMat || o.userData.glow) return true;
  return !!(m.emissive && (m.emissiveIntensity || 0) * Math.max(m.emissive.r, m.emissive.g, m.emissive.b) > 0.9);
};
try {
  const rt = () => new THREE.WebGLRenderTarget(1, 1, { type: THREE.HalfFloatType, samples: 4 }); // multisampled: edges stay smooth
  bloomComposer = new EffectComposer(renderer, rt()); bloomComposer.renderToScreen = false;
  bloomComposer.addPass(new RenderPass(scene, camera));
  bloomPass = new UnrealBloomPass(new THREE.Vector2(256, 256), 0.55, 0.3, 0.32);
  bloomComposer.addPass(bloomPass);
  const mixPass = new ShaderPass(new THREE.ShaderMaterial({
    uniforms: { baseTexture: { value: null }, bloomTexture: { value: bloomComposer.renderTarget2.texture } },
    vertexShader: 'varying vec2 vUv; void main() { vUv = uv; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0); }',
    fragmentShader: 'uniform sampler2D baseTexture; uniform sampler2D bloomTexture; varying vec2 vUv; void main() { gl_FragColor = texture2D(baseTexture, vUv) + vec4(texture2D(bloomTexture, vUv).rgb, 0.0); }',
  }), 'baseTexture');
  mixPass.needsSwap = true;
  composer = new EffectComposer(renderer, rt());
  composer.addPass(new RenderPass(scene, camera));
  composer.addPass(mixPass);
  composer.addPass(new OutputPass());
} catch (e) { composer = null; bloomComposer = null; }
// If the phone can't keep up, the glow switches off and the picture gets a little softer, so it stays smooth.
const perf = { frames: 0, time: 0, checked: false };
const draw = () => {
  if (!composer || !bloomComposer) { renderer.render(scene, camera); return; }
  const bg = scene.background; scene.background = null;
  scene.traverse((o) => {
    if (o.isSprite && o.userData.noGlow) { swapped.set(o, o.material); o.material = darkSprite; }
    else if (o.isMesh && o.material === screenMat) { swapped.set(o, o.material); o.material = screenGlowMat; }
    else if ((o.isMesh && !glows(o)) || o.isLine) { swapped.set(o, o.material); o.material = o.isLine ? darkLine : darkMat; }
  });
  bloomComposer.render();
  swapped.forEach((m, o) => { o.material = m; }); swapped.clear();
  scene.background = bg;
  composer.render();
};
const controls = new OrbitControls(camera, canvas);
controls.enableDamping = true; controls.dampingFactor = 0.08; controls.enablePan = false;
controls.rotateSpeed = 0.75; controls.zoomSpeed = 0.8;
controls.minPolarAngle = 0.28; controls.maxPolarAngle = Math.PI * 0.54;
controls.target.set(0, 0.9, 0);

const hemi = new THREE.HemisphereLight(0xdde8ff, 0x1a2338, 0.85); scene.add(hemi);
const key = new THREE.DirectionalLight(0xfff6ea, 2.3); key.position.set(2.4, 4.2, 3.2);
key.castShadow = true; key.shadow.mapSize.set(2048, 2048);
Object.assign(key.shadow.camera, { left: -2.2, right: 2.2, top: 3.2, bottom: -1.2, near: 0.5, far: 14 });
key.shadow.bias = -0.0004; key.shadow.normalBias = 0.025; scene.add(key);
const rim = new THREE.DirectionalLight(0x7dd3fc, 1.7); rim.position.set(-3, 2.6, -3.2); scene.add(rim);
const fill = new THREE.DirectionalLight(0xc4b5fd, 0.5); fill.position.set(-3, 1.2, 2.5); scene.add(fill);

function canvasTex(w, h, draw, opts = {}) {
  const c = document.createElement('canvas'); c.width = w; c.height = h;
  const x = c.getContext('2d'); draw(x, w, h);
  const t = new THREE.CanvasTexture(c); t.colorSpace = opts.linear ? THREE.NoColorSpace : THREE.SRGBColorSpace; t.anisotropy = 4;
  if (opts.repeat) { t.wrapS = t.wrapT = THREE.RepeatWrapping; t.repeat.set(opts.repeat[0], opts.repeat[1]); }
  return t;
}
function radial(stops) { return (x, w, h) => { const g = x.createRadialGradient(w / 2, h / 2, 0, w / 2, h / 2, w / 2); stops.forEach(([o, c]) => g.addColorStop(o, c)); x.fillStyle = g; x.fillRect(0, 0, w, h); }; }

// Floor: a soft lit disc, a thin ring, contact shadow and real shadow.
const floorMat = new THREE.MeshBasicMaterial({ map: canvasTex(256, 256, radial([[0, 'rgba(148,170,210,0.20)'], [.55, 'rgba(120,140,180,0.08)'], [1, 'rgba(0,0,0,0)']])), transparent: true, depthWrite: false });
const floor = new THREE.Mesh(new THREE.CircleGeometry(2.6, 64), floorMat); floor.rotation.x = -Math.PI / 2; scene.add(floor);
const ringMat = new THREE.MeshBasicMaterial({ color: 0x34d399, transparent: true, opacity: 0.16, depthWrite: false });
const ring = new THREE.Mesh(new THREE.RingGeometry(1.62, 1.645, 96), ringMat); ring.rotation.x = -Math.PI / 2; ring.position.y = 0.003; scene.add(ring);
const shadowPlane = new THREE.Mesh(new THREE.PlaneGeometry(7, 7), new THREE.ShadowMaterial({ opacity: 0.3 }));
shadowPlane.rotation.x = -Math.PI / 2; shadowPlane.position.y = 0.002; shadowPlane.receiveShadow = true; scene.add(shadowPlane);
const blob = new THREE.Mesh(new THREE.PlaneGeometry(1.7, 1.7), new THREE.MeshBasicMaterial({ map: canvasTex(128, 128, radial([[0, 'rgba(2,6,14,0.75)'], [.5, 'rgba(2,6,14,0.3)'], [1, 'rgba(2,6,14,0)']])), transparent: true, depthWrite: false }));
blob.rotation.x = -Math.PI / 2; blob.position.y = 0.004; scene.add(blob);

/* =====================================================================
   Materials
   ===================================================================== */
const phys = (color, o = {}) => new THREE.MeshPhysicalMaterial({ color, roughness: 0.42, metalness: 0, clearcoat: 0.6, clearcoatRoughness: 0.28, ...o });
const M = {
  shell: phys('#eef2f7', { sheen: 0.4, sheenColor: new THREE.Color('#ffffff'), sheenRoughness: 0.6 }),
  shade: phys('#c3ccd9', { roughness: 0.5 }),
  sleeve: phys('#eef2f7'),
  fore: phys('#eef2f7'),
  leg: phys('#c3ccd9', { roughness: 0.5 }),
  dark: phys('#0b1220', { roughness: 0.25, clearcoat: 1 }),
  led: new THREE.MeshStandardMaterial({ color: 0x000000, emissive: new THREE.Color('#34d399'), emissiveIntensity: 2.4, roughness: 0.3 }),
  gold: new THREE.MeshPhysicalMaterial({ color: '#f5c542', metalness: 1, roughness: 0.2, clearcoat: 0.5 }),
  silver: new THREE.MeshPhysicalMaterial({ color: '#eef2f7', metalness: 1, roughness: 0.14, clearcoat: 0.6 }),
  glass: new THREE.MeshPhysicalMaterial({ color: '#ffffff', roughness: 0.05, metalness: 0, transparent: true, opacity: 0.28, clearcoat: 1, side: THREE.DoubleSide, depthWrite: false })
};
const matCache = new Map();
const col = (hex, o) => { const k = hex + JSON.stringify(o || {}); if (!matCache.has(k)) matCache.set(k, phys(hex, o)); return matCache.get(k); };
const glowMat = (hex, i = 2) => new THREE.MeshStandardMaterial({ color: 0x000000, emissive: new THREE.Color(hex), emissiveIntensity: i });

function mesh(geo, mat, parent, part) {
  const m = new THREE.Mesh(geo, mat); m.castShadow = true; m.receiveShadow = true;
  if (part) m.userData.part = part;
  if (parent) parent.add(m);
  return m;
}
const grp = (parent, x = 0, y = 0, z = 0) => { const g = new THREE.Group(); g.position.set(x, y, z); if (parent) parent.add(g); return g; };

/* Point on a rounded box's front surface (half sizes, corner radius). */
function surfZ(half, r, x, y) {
  const ix = half[0] - r, iy = half[1] - r, iz = half[2] - r;
  const dx = Math.max(Math.abs(x) - ix, 0), dy = Math.max(Math.abs(y) - iy, 0);
  const d2 = dx * dx + dy * dy;
  return d2 >= r * r ? iz : iz + Math.sqrt(r * r - d2);
}
/* A grid plane bent onto the front of a rounded box, so screens and visors hug the head. */
function conformPlane(w, h, cx, cy, half, r, off, sx = 44, sy = 30) {
  const g = new THREE.PlaneGeometry(w, h, sx, sy); const p = g.attributes.position;
  for (let i = 0; i < p.count; i++) { const x = p.getX(i) + cx, y = p.getY(i) + cy; p.setXYZ(i, x, y, surfZ(half, r, x, y) + off); }
  g.computeVertexNormals(); return g;
}
const HEAD = [0.64, 0.54, 0.5], HEAD_R = 0.4;
const POD = [0.56, 0.54, 0.49], POD_R = 0.48;
const BODY = [0.4, 0.3, 0.31], BODY_R = 0.24, BODY_Y = 0.48;
const HEM_Y = 0.3; // tops stop here (body space), so the shell shows below like shorts

/* =====================================================================
   The screen face (drawn on a canvas, glows through the glass)
   ===================================================================== */
const FW = 512, FH = 348;
const faceCanvas = document.createElement('canvas'); faceCanvas.width = FW; faceCanvas.height = FH;
const faceCtx = faceCanvas.getContext('2d');
const faceTex = new THREE.CanvasTexture(faceCanvas); faceTex.colorSpace = THREE.SRGBColorSpace; faceTex.anisotropy = 8;
// A soft, satin glass: the face glows through it, but the key light and the room no longer
// leave a bright white streak across it (a mirror-like clearcoat used to glare over the eyes).
const screenMat = new THREE.MeshPhysicalMaterial({ color: 0xffffff, map: faceTex, emissive: 0xffffff, emissiveMap: faceTex, emissiveIntensity: 1.3, roughness: 0.6, metalness: 0, clearcoat: 0.18, clearcoatRoughness: 0.55, specularIntensity: 0.2, envMapIntensity: 0.2, alphaTest: 0.5 });
// In the glow pass the screen is only its picture, so light on the glass never blooms into a haze.
const screenGlowMat = new THREE.MeshBasicMaterial({ map: faceTex, alphaTest: 0.5 });

function rr(c, x, y, w, h, r) { c.beginPath(); c.moveTo(x + r, y); c.arcTo(x + w, y, x + w, y + h, r); c.arcTo(x + w, y + h, x, y + h, r); c.arcTo(x, y + h, x, y, r); c.arcTo(x, y, x + w, y, r); c.closePath(); }

function drawFace(c, W, H, p) {
  const u = W / FW;
  c.save(); c.setTransform(1, 0, 0, 1, 0, 0); c.clearRect(0, 0, W, H);
  rr(c, 0, 0, W, H, H * 0.44); c.fillStyle = p.expr === 'off' ? '#070b13' : '#0b1220'; c.fill(); c.clip();
  const vg = c.createRadialGradient(W * 0.38, H * 0.3, 4, W * 0.5, H * 0.5, W * 0.62);
  vg.addColorStop(0, 'rgba(120,160,255,0.06)'); vg.addColorStop(1, 'rgba(0,0,0,0.3)'); c.fillStyle = vg; c.fillRect(0, 0, W, H);

  c.save();
  if (p.crt) { // switching off like an old telly
    const sy = Math.max(0.015, 1 - p.crt * 1.25), sx = p.crt > 0.8 ? Math.max(0.02, 1 - (p.crt - 0.8) * 5) : 1;
    c.translate(W / 2, H / 2); c.scale(sx, sy); c.translate(-W / 2, -H / 2);
  }
  const C = p.col, glow = p.glow ?? 1;
  c.fillStyle = C; c.strokeStyle = C; c.lineCap = 'round'; c.lineJoin = 'round';
  c.shadowColor = C; c.shadowBlur = 26 * u * glow;
  const ox = (p.lx || 0) * 24 * u, oy = (p.ly || 0) * 16 * u;
  const x1 = 164 * u + ox, x2 = 348 * u + ox, ey = 164 * u + oy, mx = 256 * u + ox, my = 250 * u + oy;
  const bl = p.blink || 0;
  const eye = (x, y, fn) => { c.save(); c.translate(x, y); c.scale(1, Math.max(0.1, 1 - bl)); fn(); c.restore(); };
  const circ = (x, y, r) => { c.beginPath(); c.arc(x, y, r, 0, Math.PI * 2); c.fill(); };
  const smile = (w, d, lw, yy = my) => { c.lineWidth = lw * u; c.beginPath(); c.moveTo(mx - w * u, yy); c.quadraticCurveTo(mx, yy + d * u, mx + w * u, yy); c.stroke(); };
  const openSmile = (w, d) => { c.beginPath(); c.moveTo(mx - w * u, my - 8 * u); c.quadraticCurveTo(mx, my + d * u, mx + w * u, my - 8 * u); c.closePath(); c.fill(); };
  const arcEye = (x, y, r, lw) => { c.lineWidth = lw * u; c.beginPath(); c.arc(x, y + r * 0.45 * u, r * u, Math.PI * 1.12, Math.PI * 1.88); c.stroke(); };
  const hl = (x, y, r) => { c.save(); c.shadowBlur = 0; c.fillStyle = 'rgba(255,255,255,0.92)'; circ(x * u, y * u, r * u); c.restore(); };
  const ch = 1 + (p.chub || 0) * 0.7; // eating out puffs the cheeks out
  const cheeks = (a = 0.42) => { c.save(); c.shadowBlur = 0; c.fillStyle = `rgba(251,113,133,${Math.min(0.85, a * (1 + (p.chub || 0) * 0.5))})`; c.beginPath(); c.ellipse(90 * u + ox * 0.5, 240 * u + oy * 0.5, 34 * u * ch, 18 * u * ch, 0, 0, Math.PI * 2); c.ellipse(422 * u + ox * 0.5, 240 * u + oy * 0.5, 34 * u * ch, 18 * u * ch, 0, 0, Math.PI * 2); c.fill(); c.restore(); };
  const cracks = (a) => { c.save(); c.shadowBlur = 0; c.strokeStyle = `rgba(226,232,240,${a})`; c.lineWidth = 5 * u; c.beginPath(); c.moveTo(430 * u, 0); c.lineTo(388 * u, 72 * u); c.lineTo(428 * u, 124 * u); c.lineTo(356 * u, 206 * u); c.lineTo(386 * u, 300 * u); c.moveTo(388 * u, 72 * u); c.lineTo(318 * u, 60 * u); c.moveTo(428 * u, 124 * u); c.lineTo(500 * u, 150 * u); c.moveTo(356 * u, 206 * u); c.lineTo(300 * u, 236 * u); c.stroke(); c.restore(); };


  switch (p.expr) {
    case 'big':
      eye(x1, ey, () => { circ(0, 0, 54 * u); hl(-16, -18, 15); }); eye(x2, ey, () => { circ(0, 0, 54 * u); hl(-16, -18, 15); });
      smile(34, 28, 18, my + 10 * u); cheeks(); break;
    case 'cat':
      eye(x1, ey, () => circ(0, 0, 30 * u)); eye(x2, ey, () => circ(0, 0, 30 * u));
      c.beginPath(); c.moveTo(mx - 14 * u, my - 36 * u); c.lineTo(mx + 14 * u, my - 36 * u); c.lineTo(mx, my - 22 * u); c.closePath(); c.fill();
      c.lineWidth = 15 * u; c.beginPath(); c.moveTo(mx - 52 * u, my - 4 * u); c.quadraticCurveTo(mx - 26 * u, my + 32 * u, mx, my - 6 * u); c.quadraticCurveTo(mx + 26 * u, my + 32 * u, mx + 52 * u, my - 4 * u); c.stroke();
      c.lineWidth = 7 * u; c.beginPath();
      c.moveTo(34 * u, 206 * u); c.lineTo(104 * u, 220 * u); c.moveTo(34 * u, 250 * u); c.lineTo(104 * u, 240 * u);
      c.moveTo(478 * u, 206 * u); c.lineTo(408 * u, 220 * u); c.moveTo(478 * u, 250 * u); c.lineTo(408 * u, 240 * u); c.stroke();
      cheeks(0.3); break;
    case 'sunny':
      arcEye(x1, ey, 40, 20); arcEye(x2, ey, 40, 20); openSmile(62, 78); cheeks(0.5); break;
    case 'wink':
      eye(x1, ey, () => circ(0, 0, 36 * u)); c.lineWidth = 20 * u; c.beginPath(); c.moveTo(x2 - 36 * u, ey + 6 * u); c.quadraticCurveTo(x2, ey - 30 * u, x2 + 36 * u, ey + 6 * u); c.stroke();
      smile(54, 40, 20); c.save(); c.shadowBlur = 0; c.fillStyle = '#fb7185'; c.beginPath(); c.ellipse(mx + 22 * u, my + 26 * u, 16 * u, 13 * u, 0, 0, Math.PI); c.fill(); c.restore(); cheeks(); break;
    case 'pixel': {
      const px = 22 * u;
      const blk = (gx, gy, x0, y0) => c.fillRect(x0 + gx * px - px / 2, y0 + gy * px - px / 2, px * 0.9, px * 0.9);
      eye(x1, ey, () => { blk(-0.5, -0.5, 0, 0); blk(0.5, -0.5, 0, 0); blk(-0.5, 0.5, 0, 0); blk(0.5, 0.5, 0, 0); });
      eye(x2, ey, () => { blk(-0.5, -0.5, 0, 0); blk(0.5, -0.5, 0, 0); blk(-0.5, 0.5, 0, 0); blk(0.5, 0.5, 0, 0); });
      [[-3, 0], [-2, 1], [-1, 1], [0, 1], [1, 1], [2, 1], [3, 0]].forEach(([gx, gy]) => blk(gx, gy, mx, my - 6 * u));
      c.save(); c.shadowBlur = 0; c.fillStyle = 'rgba(11,18,32,0.55)'; for (let x = 0; x < W; x += 8 * u) c.fillRect(x, 0, 2 * u, H); for (let y = 0; y < H; y += 8 * u) c.fillRect(0, y, W, 2 * u); c.restore();
      break; }
    case 'worried':
      eye(x1, ey + 18 * u, () => circ(0, 0, 26 * u)); eye(x2, ey + 18 * u, () => circ(0, 0, 26 * u));
      c.lineWidth = 15 * u; c.beginPath(); c.moveTo(x1 - 44 * u, ey - 36 * u); c.lineTo(x1 + 30 * u, ey - 14 * u); c.moveTo(x2 + 44 * u, ey - 36 * u); c.lineTo(x2 - 30 * u, ey - 14 * u); c.stroke();
      c.lineWidth = 17 * u; c.beginPath(); c.moveTo(mx - 60 * u, my + 20 * u); c.quadraticCurveTo(mx - 30 * u, my - 6 * u, mx, my + 12 * u); c.quadraticCurveTo(mx + 30 * u, my + 30 * u, mx + 60 * u, my + 6 * u); c.stroke();
      c.save(); c.shadowBlur = 0; c.fillStyle = '#7dd3fc'; c.beginPath(); c.moveTo(452 * u, 56 * u); c.quadraticCurveTo(474 * u, 92 * u, 452 * u, 100 * u); c.quadraticCurveTo(430 * u, 92 * u, 452 * u, 56 * u); c.fill(); c.restore();
      break;
    case 'cheer':
      arcEye(x1, ey, 44, 24); arcEye(x2, ey, 44, 24); openSmile(66, 92); cheeks(0.55); break;
    case 'squint':
      c.lineWidth = 22 * u; [x1, x2].forEach((x) => { c.beginPath(); c.moveTo(x - 36 * u, ey + 18 * u); c.lineTo(x, ey - 16 * u); c.lineTo(x + 36 * u, ey + 18 * u); c.stroke(); });
      openSmile(60, 84); cheeks(0.6); break;
    case 'sleepy':
      [x1, x2].forEach((x) => { c.beginPath(); c.arc(x, ey + 4 * u, 34 * u, 0, Math.PI); c.closePath(); c.fill(); c.lineWidth = 10 * u; c.beginPath(); c.moveTo(x - 42 * u, ey + 2 * u); c.lineTo(x + 42 * u, ey + 2 * u); c.stroke(); });
      smile(22, 6, 16, my + 8 * u); break;
    case 'asleep': // under the mask: eyes shut, mouth open on each snore
      c.lineWidth = 14 * u; [x1, x2].forEach((x) => { c.beginPath(); c.moveTo(x - 36 * u, ey + 4 * u); c.quadraticCurveTo(x, ey + 22 * u, x + 36 * u, ey + 4 * u); c.stroke(); });
      c.beginPath(); c.ellipse(mx, my + 12 * u, (12 + 10 * (p.snore || 0)) * u, (8 + 20 * (p.snore || 0)) * u, 0, 0, Math.PI * 2); c.fill();
      c.save(); c.shadowBlur = 0; c.fillStyle = '#0b1220'; c.beginPath(); c.ellipse(mx, my + 13 * u, (6 + 7 * (p.snore || 0)) * u, (3 + 14 * (p.snore || 0)) * u, 0, 0, Math.PI * 2); c.fill(); c.restore();
      cheeks(0.5); break;
    case 'dizzy':
      c.lineWidth = 11 * u; [x1, x2].forEach((x, k) => { c.beginPath(); for (let a = 0; a < Math.PI * 4.2; a += 0.2) { const r = (4 + a * 6.5) * u; const aa = a * (k ? -1 : 1) + p.t * 6; const px = x + Math.cos(aa) * r, py = ey + Math.sin(aa) * r; a === 0 ? c.moveTo(px, py) : c.lineTo(px, py); } c.stroke(); });
      c.lineWidth = 15 * u; c.beginPath(); c.moveTo(mx - 56 * u, my + 10 * u); for (let i = 1; i <= 8; i++) c.lineTo(mx - 56 * u + i * 14 * u, my + 10 * u + (i % 2 ? -12 : 12) * u); c.stroke(); break;
    case 'glitch': {
      eye(x1, ey, () => circ(0, 0, 34 * u)); c.fillRect(x2 - 40 * u, ey - 6 * u, 80 * u, 24 * u);
      c.lineWidth = 15 * u; c.beginPath(); c.moveTo(mx - 64 * u, my + 10 * u); for (let i = 1; i <= 6; i++) c.lineTo(mx - 64 * u + i * 21.3 * u, my + 10 * u + (i % 2 ? -22 : 0) * u); c.stroke();
      c.shadowBlur = 0; c.globalAlpha = 0.3; c.fillRect(0, 70 * u, W, 16 * u); c.fillRect(70 * u, 284 * u, W * 0.6, 10 * u); c.globalAlpha = 1;
      const n = 3 + Math.floor(Math.random() * 4);
      for (let k = 0; k < n; k++) { const y = Math.random() * H, h = (6 + Math.random() * 34) * u, dx = (Math.random() - 0.5) * 80 * u; c.drawImage(faceCanvas === c.canvas ? c.canvas : c.canvas, 0, y, W, h, dx, y, W, h); }
      for (let k = 0; k < 6; k++) { c.globalAlpha = 0.22; c.fillRect(Math.random() * W, Math.random() * H, rand(8, 60) * u, rand(4, 14) * u); } c.globalAlpha = 1;
      break; }
    case 'critical':
      c.lineWidth = 20 * u; [x1, x2].forEach((x) => { c.beginPath(); c.moveTo(x - 30 * u, ey - 30 * u); c.lineTo(x + 30 * u, ey + 30 * u); c.moveTo(x + 30 * u, ey - 30 * u); c.lineTo(x - 30 * u, ey + 30 * u); c.stroke(); });
      c.lineWidth = 18 * u; c.beginPath(); c.moveTo(mx - 56 * u, my + 26 * u); c.quadraticCurveTo(mx, my - 28 * u, mx + 56 * u, my + 26 * u); c.stroke();
      cracks(0.85); break;
    case 'off':
      c.shadowBlur = 0; c.strokeStyle = '#2b3646'; c.lineWidth = 14 * u; c.beginPath(); c.arc(256 * u, 176 * u, 46 * u, -Math.PI / 2 + 0.65, -Math.PI / 2 - 0.65 + Math.PI * 2); c.stroke();
      c.beginPath(); c.moveTo(256 * u, 112 * u); c.lineTo(256 * u, 172 * u); c.stroke(); cracks(0.55); break;
    case 'dark': // switched off: the screen is simply dark
      break;
    case 'powerup': { // switching back on, with no words: a ring fills round the power mark
      const R = 62 * u, cx = W / 2, cy = H * 0.46, k = clamp(p.progress ?? 0, 0, 1);
      c.lineWidth = 12 * u; c.globalAlpha = 0.25; c.beginPath(); c.arc(cx, cy, R, 0, Math.PI * 2); c.stroke(); c.globalAlpha = 1;
      c.beginPath(); c.arc(cx, cy, R, -Math.PI / 2, -Math.PI / 2 + Math.PI * 2 * Math.max(0.02, k)); c.stroke();
      c.lineWidth = 13 * u; c.beginPath(); c.arc(cx, cy, R * 0.5, -Math.PI / 2 + 0.75, -Math.PI / 2 - 0.75 + Math.PI * 2); c.stroke();
      c.beginPath(); c.moveTo(cx, cy - R * 0.72); c.lineTo(cx, cy - R * 0.08); c.stroke(); break; }
    case 'peek': { // peekaboo: two little paws over the eyes, a smile peeping out under them
      smile(40, 26, 16, my + 8 * u); cheeks(0.6);
      c.save(); c.shadowBlur = 8 * u; c.fillStyle = C;
      [x1, x2].forEach((x, k) => { const px = x + (k ? -10 : 10) * u; c.beginPath(); c.ellipse(px, ey + 14 * u, 70 * u, 50 * u, 0, 0, Math.PI * 2); c.fill();
        [-40, -13, 14, 40].forEach((d, i) => { c.beginPath(); c.ellipse(px + d * u, ey - 34 * u + (i === 0 || i === 3 ? 10 : 0) * u, 17 * u, 24 * u, d * 0.006, 0, Math.PI * 2); c.fill(); }); }); // a palm and four fingers on each eye
      c.restore(); break; }
    case 'boot': {
      c.font = `700 ${78 * u}px Fredoka, 'DM Sans', sans-serif`; c.textAlign = 'center'; c.textBaseline = 'middle'; c.fillText('STASH', W / 2, H * 0.42);
      c.lineWidth = 6 * u; rr(c, W * 0.25, H * 0.62, W * 0.5, 24 * u, 12 * u); c.stroke();
      rr(c, W * 0.25 + 6 * u, H * 0.62 + 6 * u, Math.max(1, (W * 0.5 - 12 * u) * clamp(p.progress, 0, 1)), 12 * u, 6 * u); c.fill(); break; }
    case 'charge': {
      const bx = W * 0.3, by = H * 0.28, bw = W * 0.36, bh = H * 0.44;
      c.lineWidth = 14 * u; rr(c, bx, by, bw, bh, 22 * u); c.stroke(); c.fillRect(bx + bw + 8 * u, by + bh * 0.32, 18 * u, bh * 0.36);
      rr(c, bx + 18 * u, by + 18 * u, Math.max(1, (bw - 36 * u) * clamp(p.progress, 0, 1)), bh - 36 * u, 10 * u); c.fill();
      c.shadowBlur = 0; c.fillStyle = '#0b1220'; c.beginPath(); c.moveTo(W * 0.5 + 6 * u, by + 26 * u); c.lineTo(W * 0.45, H * 0.52); c.lineTo(W * 0.5, H * 0.52); c.lineTo(W * 0.48, by + bh - 26 * u); c.lineTo(W * 0.56, H * 0.46); c.lineTo(W * 0.51, H * 0.46); c.closePath(); c.fill(); break; }
    case 'robot':
      eye(x1, ey, () => { rr(c, -36 * u, -26 * u, 72 * u, 52 * u, 12 * u); c.fill(); });
      eye(x2, ey, () => { rr(c, -36 * u, -26 * u, 72 * u, 52 * u, 12 * u); c.fill(); });
      rr(c, mx - 64 * u, my - 6 * u, 128 * u, 20 * u, 8 * u); c.fill();
      c.save(); c.shadowBlur = 0; c.fillStyle = '#0b1220'; [-22, 0, 22].forEach((dx) => c.fillRect(mx + (dx - 3) * u, my - 8 * u, 6 * u, 24 * u)); c.restore();
      break;
    case 'calm':
      c.lineWidth = 18 * u; [x1, x2].forEach((x) => { c.beginPath(); c.arc(x, ey - 14 * u, 36 * u, Math.PI * 0.15, Math.PI * 0.85); c.stroke(); });
      smile(36, 22, 16, my + 4 * u); cheeks(0.38); break;
    case 'smirk':
      eye(x1, ey + 6 * u, () => circ(0, 0, 32 * u)); eye(x2, ey + 6 * u, () => circ(0, 0, 32 * u));
      c.lineWidth = 13 * u; c.beginPath(); c.moveTo(x2 - 40 * u, ey - 48 * u); c.quadraticCurveTo(x2, ey - 74 * u, x2 + 42 * u, ey - 52 * u); c.stroke();
      c.lineWidth = 18 * u; c.beginPath(); c.moveTo(mx - 52 * u, my + 14 * u); c.quadraticCurveTo(mx + 10 * u, my + 30 * u, mx + 58 * u, my - 14 * u); c.stroke();
      cheeks(0.3); break;
    case 'tongue':
      eye(x1, ey, () => circ(0, 0, 32 * u)); c.lineWidth = 18 * u; c.beginPath(); c.moveTo(x2 - 34 * u, ey - 18 * u); c.lineTo(x2 + 30 * u, ey); c.lineTo(x2 - 34 * u, ey + 18 * u); c.stroke();
      openSmile(58, 62);
      c.save(); c.shadowBlur = 0; c.fillStyle = '#fb7185'; c.beginPath(); c.ellipse(mx + 14 * u, my + 30 * u, 24 * u, 26 * u, 0, 0, Math.PI * 2); c.fill();
      c.strokeStyle = '#be123c'; c.lineWidth = 4 * u; c.beginPath(); c.moveTo(mx + 14 * u, my + 14 * u); c.lineTo(mx + 14 * u, my + 38 * u); c.stroke(); c.restore();
      cheeks(0.45); break;
    case 'kawaii':
      c.lineWidth = 20 * u;
      c.beginPath(); c.moveTo(x1 - 32 * u, ey - 30 * u); c.lineTo(x1 + 26 * u, ey); c.lineTo(x1 - 32 * u, ey + 30 * u); c.stroke();
      c.beginPath(); c.moveTo(x2 + 32 * u, ey - 30 * u); c.lineTo(x2 - 26 * u, ey); c.lineTo(x2 + 32 * u, ey + 30 * u); c.stroke();
      c.lineWidth = 14 * u; c.beginPath(); c.moveTo(mx - 40 * u, my); c.quadraticCurveTo(mx - 20 * u, my + 30 * u, mx, my + 2 * u); c.quadraticCurveTo(mx + 20 * u, my + 30 * u, mx + 40 * u, my); c.stroke();
      cheeks(0.7); break;
    case 'shy':
      eye(x1 - 10 * u, ey + 20 * u, () => circ(0, 0, 31 * u)); eye(x2 - 10 * u, ey + 20 * u, () => circ(0, 0, 31 * u));
      c.lineWidth = 12 * u; c.beginPath(); c.moveTo(mx - 30 * u, my + 14 * u); c.quadraticCurveTo(mx - 15 * u, my + 4 * u, mx, my + 14 * u); c.quadraticCurveTo(mx + 15 * u, my + 24 * u, mx + 30 * u, my + 14 * u); c.stroke();
      cheeks(0.8);
      c.save(); c.shadowBlur = 0; c.strokeStyle = 'rgba(251,113,133,0.9)'; c.lineWidth = 5 * u; [70, 92, 114, 398, 420, 442].forEach((x) => { c.beginPath(); c.moveTo(x * u + ox * 0.5, 228 * u + oy * 0.5); c.lineTo((x - 10) * u + ox * 0.5, 252 * u + oy * 0.5); c.stroke(); }); c.restore();
      break;
    case 'heart': {
      const heart = (x, y, s) => { c.beginPath(); c.moveTo(x, y + s * 0.9); c.bezierCurveTo(x - s * 1.6, y - s * 0.1, x - s * 0.9, y - s * 1.3, x, y - s * 0.45); c.bezierCurveTo(x + s * 0.9, y - s * 1.3, x + s * 1.6, y - s * 0.1, x, y + s * 0.9); c.fill(); };
      c.save(); c.fillStyle = '#fb7185'; c.shadowColor = '#fb7185'; const pulse = 1 + Math.sin((p.t || 0) * 7) * 0.06;
      eye(x1, ey, () => heart(0, 0, 44 * u * pulse)); eye(x2, ey, () => heart(0, 0, 44 * u * pulse)); c.restore();
      openSmile(54, 70); break; }
    case 'star': {
      const starP = (x, y, R, r) => { c.beginPath(); for (let i = 0; i < 10; i++) { const a = i / 10 * Math.PI * 2 - Math.PI / 2, rad = i % 2 ? r : R; c.lineTo(x + Math.cos(a) * rad, y + Math.sin(a) * rad); } c.closePath(); c.fill(); };
      c.save(); c.fillStyle = '#fde047'; c.shadowColor = '#fde047'; const spin = Math.sin((p.t || 0) * 3) * 0.12;
      [x1, x2].forEach((x) => eye(x, ey, () => { c.rotate(spin); starP(0, 0, 52 * u, 22 * u); })); c.restore();
      openSmile(60, 80); cheeks(0.4); break; }
    case 'sparkle':
      eye(x1, ey, () => { circ(0, 0, 56 * u); hl(-18, -20, 17); hl(16, 18, 8); }); eye(x2, ey, () => { circ(0, 0, 56 * u); hl(-18, -20, 17); hl(16, 18, 8); });
      c.lineWidth = 14 * u; c.beginPath(); c.arc(mx, my + 8 * u, 16 * u, 0, Math.PI * 2); c.stroke();
      c.save(); c.shadowBlur = 0; c.fillStyle = 'rgba(255,255,255,0.9)'; [[70, 80, 12], [450, 70, 10], [440, 270, 8]].forEach(([x, y, r]) => { const k = 0.6 + 0.4 * Math.abs(Math.sin((p.t || 0) * 4 + x)); c.beginPath(); c.moveTo(x * u, (y - r * 1.8 * k) * u); c.lineTo((x + r * 0.4) * u, y * u); c.lineTo(x * u, (y + r * 1.8 * k) * u); c.lineTo((x - r * 0.4) * u, y * u); c.closePath(); c.fill(); c.beginPath(); c.moveTo((x - r * 1.8 * k) * u, y * u); c.lineTo(x * u, (y + r * 0.4) * u); c.lineTo((x + r * 1.8 * k) * u, y * u); c.lineTo(x * u, (y - r * 0.4) * u); c.closePath(); c.fill(); }); c.restore();
      cheeks(0.5); break;
    case 'money':
      c.save(); c.fillStyle = '#fbbf24'; c.shadowColor = '#fbbf24'; c.font = `800 ${128 * u}px -apple-system, 'Helvetica Neue', Arial, sans-serif`; c.textAlign = 'center'; c.textBaseline = 'middle';
      [x1, x2].forEach((x) => eye(x, ey + 6 * u, () => c.fillText('£', 0, 0))); c.restore();
      openSmile(70, 86);
      c.save(); c.shadowBlur = 0; c.fillStyle = '#0b1220'; c.fillRect(mx - 64 * u, my - 8 * u, 128 * u, 10 * u); c.restore();
      break;
    case 'sip': // eyes shut in bliss, lips pursed on the straw
      c.lineWidth = 18 * u; [x1, x2].forEach((x) => { c.beginPath(); c.arc(x, ey - 10 * u, 34 * u, Math.PI * 0.18, Math.PI * 0.82); c.stroke(); });
      c.beginPath(); c.ellipse(mx - 20 * u, my + 6 * u, 15 * u, 12 * u, 0, 0, Math.PI * 2); c.fill();
      c.save(); c.shadowBlur = 0; c.fillStyle = '#0b1220'; c.beginPath(); c.ellipse(mx - 20 * u, my + 6 * u, 6 * u, 5 * u, 0, 0, Math.PI * 2); c.fill(); c.restore();
      cheeks(0.6); break;
    case 'content': // happy closed eyes, soft smile
      c.lineWidth = 18 * u; [x1, x2].forEach((x) => { c.beginPath(); c.arc(x, ey + 18 * u, 36 * u, Math.PI * 1.15, Math.PI * 1.85); c.stroke(); });
      smile(40, 26, 16, my + 4 * u); cheeks(0.7); break;
    case 'yawn':
      c.lineWidth = 14 * u; [x1, x2].forEach((x) => { c.beginPath(); c.moveTo(x - 36 * u, ey + 4 * u); c.quadraticCurveTo(x, ey + 18 * u, x + 36 * u, ey + 4 * u); c.stroke(); });
      c.beginPath(); c.ellipse(mx, my + 14 * u, 30 * u, 40 * u, 0, 0, Math.PI * 2); c.fill();
      c.save(); c.shadowBlur = 0; c.fillStyle = '#0b1220'; c.beginPath(); c.ellipse(mx, my + 16 * u, 19 * u, 28 * u, 0, 0, Math.PI * 2); c.fill(); c.restore(); break;
    case 'surprised':
      eye(x1, ey - 6 * u, () => { circ(0, 0, 40 * u); hl(-12, -14, 11); }); eye(x2, ey - 6 * u, () => { circ(0, 0, 40 * u); hl(-12, -14, 11); });
      c.lineWidth = 14 * u; c.beginPath(); c.ellipse(mx, my + 12 * u, 20 * u, 26 * u, 0, 0, Math.PI * 2); c.stroke(); break;
    case 'angry': // brows down in a V, narrowed eyes, a frown
      c.lineWidth = 17 * u; c.beginPath(); c.moveTo(x1 - 46 * u, ey - 44 * u); c.lineTo(x1 + 36 * u, ey - 12 * u); c.moveTo(x2 + 46 * u, ey - 44 * u); c.lineTo(x2 - 36 * u, ey - 12 * u); c.stroke();
      [x1, x2].forEach((x) => { c.beginPath(); c.arc(x, ey + 8 * u, 30 * u, 0, Math.PI); c.closePath(); c.fill(); });
      c.lineWidth = 18 * u; c.beginPath(); c.moveTo(mx - 50 * u, my + 26 * u); c.quadraticCurveTo(mx, my - 18 * u, mx + 50 * u, my + 26 * u); c.stroke(); break;
    case 'pant': // out of breath: eyes squeezed, mouth open, a bead of sweat
      c.lineWidth = 16 * u; [x1, x2].forEach((x, i) => { const s = i ? -1 : 1; c.beginPath(); c.moveTo(x - 30 * u * s, ey - 16 * u); c.lineTo(x + 18 * u * s, ey + 4 * u); c.lineTo(x - 30 * u * s, ey + 22 * u); c.stroke(); });
      c.beginPath(); c.ellipse(mx, my + 14 * u, 26 * u, 22 * u + Math.sin((p.t || 0) * 12) * 6 * u, 0, 0, Math.PI * 2); c.fill();
      c.save(); c.shadowBlur = 0; c.fillStyle = '#0b1220'; c.beginPath(); c.ellipse(mx, my + 16 * u, 15 * u, 12 * u + Math.sin((p.t || 0) * 12) * 4 * u, 0, 0, Math.PI * 2); c.fill();
      c.fillStyle = '#7dd3fc'; c.beginPath(); c.moveTo(452 * u, 56 * u); c.quadraticCurveTo(474 * u, 92 * u, 452 * u, 100 * u); c.quadraticCurveTo(430 * u, 92 * u, 452 * u, 56 * u); c.fill(); c.restore();
      cheeks(0.7); break;
    case 'stuffed': // so full: eyes shut happy, cheeks puffed out, a tiny 'o'
      c.lineWidth = 18 * u; [x1, x2].forEach((x) => { c.beginPath(); c.arc(x, ey + 18 * u, 34 * u, Math.PI * 1.15, Math.PI * 1.85); c.stroke(); });
      c.lineWidth = 12 * u; c.beginPath(); c.ellipse(mx, my + 8 * u, 13 * u, 15 * u, 0, 0, Math.PI * 2); c.stroke();
      c.save(); c.shadowBlur = 0; c.fillStyle = 'rgba(251,113,133,0.75)'; c.beginPath(); c.ellipse(96 * u, 236 * u, 48 * u, 30 * u, 0, 0, Math.PI * 2); c.ellipse(416 * u, 236 * u, 48 * u, 30 * u, 0, 0, Math.PI * 2); c.fill(); c.restore(); break;
    case 'buzzed': { // too much coffee: huge eyes with tiny pupils that won't sit still, a wobbly grin
      const jx = Math.sin((p.t || 0) * 61) * 4 * u, jy = Math.cos((p.t || 0) * 53) * 3 * u;
      [x1, x2].forEach((x) => { c.lineWidth = 12 * u; c.beginPath(); c.arc(x + jx, ey + jy, 46 * u, 0, Math.PI * 2); c.stroke(); circ(x + jx * 2, ey + jy * 2, 13 * u); });
      c.lineWidth = 12 * u; c.beginPath(); for (let i = 0; i <= 8; i++) { const xx = mx - 56 * u + i * 14 * u, yy = my + 8 * u + (i % 2 ? -9 : 9) * u; if (i) c.lineTo(xx, yy); else c.moveTo(xx, yy); } c.stroke(); break;
    }
    case 'matrix': { // the founder's face: code raining down the screen, and a face that keeps glitching and jumping about
      const tt = p.t || 0, hash = (a, b) => { const v = Math.sin(a * 127.1 + b * 311.7) * 43758.5453; return v - Math.floor(v); };
      // the rain
      c.save(); c.shadowBlur = 0; c.font = `700 ${20 * u}px 'Hiragino Kaku Gothic ProN', 'Hiragino Sans', 'Noto Sans JP', monospace`; c.textAlign = 'center'; c.textBaseline = 'middle';
      const cw = 22 * u, cols = Math.ceil(W / cw), rows = Math.ceil(H / cw) + 1, tick = Math.floor(tt * 9);
      for (let i = 0; i < cols; i++) {
        const sp = 5 + hash(i, 1) * 7, len = 5 + Math.floor(hash(i, 2) * 8), head = (tt * sp + hash(i, 3) * 40) % (rows + len);
        for (let k = 0; k < len; k++) {
          const row = Math.floor(head) - k; if (row < 0 || row >= rows) continue;
          c.globalAlpha = k === 0 ? 0.7 : 0.42 * (1 - k / len); c.fillStyle = k === 0 ? '#bbf7d0' : '#16a34a'; // dim, so the face reads on top
          c.save(); c.translate(i * cw + cw / 2, row * cw); c.scale(-1, 1); c.fillText(GLYPHS[Math.floor(hash(i * 31 + row, tick + (k ? 0 : 7)) * GLYPHS.length)], 0, 0); c.restore();
        }
      }
      c.restore(); c.globalAlpha = 1;
      // the face jumps: most moments it sits still, then it twitches somewhere else
      const j = Math.floor(tt * 6), twitch = hash(j, 9) < 0.45, big = hash(j, 10) < 0.12;
      const jx = twitch ? (hash(j, 11) - 0.5) * (big ? 120 : 44) * u : 0, jy = twitch ? (hash(j, 12) - 0.5) * (big ? 60 : 22) * u : 0;
      const drawMe = (dx, dy, colr) => { c.save(); c.translate(dx, dy); c.fillStyle = colr; c.strokeStyle = colr;
        const blocky = hash(j, 13) < 0.2; // now and then the eyes go square
        [x1, x2].forEach((x) => eye(x, ey, () => { if (blocky) c.fillRect(-32 * u, -32 * u, 64 * u, 64 * u); else circ(0, 0, 36 * u); }));
        smile(52, 42, 20); c.restore(); };
      // a split of red and cyan behind the face when it glitches
      if (twitch) { c.save(); c.globalCompositeOperation = 'lighter'; c.shadowBlur = 0; drawMe(jx - 9 * u, jy, 'rgba(248,113,113,0.75)'); drawMe(jx + 9 * u, jy, 'rgba(34,211,238,0.75)'); c.restore(); }
      drawMe(jx, jy, C);
      // torn strips: slices of the picture slid sideways
      if (twitch) { const n = 2 + Math.floor(hash(j, 14) * 3); for (let k = 0; k < n; k++) { const y = hash(j, 20 + k) * H, h = (8 + hash(j, 30 + k) * 30) * u, dx = (hash(j, 40 + k) - 0.5) * 90 * u; c.drawImage(c.canvas, 0, y, W, h, dx, y, W, h); } }
      break; }
    // Working out (not for sale: the gym picks these)
    case 'strain': { // mid-lift: eyes squeezed shut, teeth gritted, red in the face, effort marks
      const k = 1 + Math.sin((p.t || 0) * 30) * 0.04; // a tremble
      c.lineWidth = 21 * u; [x1, x2].forEach((x, i) => { const s = i ? -1 : 1; c.beginPath(); c.moveTo(x - 38 * u * s, ey - 26 * u * k); c.lineTo(x + 20 * u * s, ey + 2 * u); c.lineTo(x - 38 * u * s, ey + 28 * u * k); c.stroke(); });
      c.lineWidth = 12 * u; rr(c, mx - 62 * u, my - 14 * u, 124 * u, 50 * u, 18 * u); c.stroke();
      c.save(); c.shadowBlur = 0; c.globalAlpha = 0.9; rr(c, mx - 56 * u, my - 8 * u, 112 * u, 38 * u, 14 * u); c.fill(); c.globalAlpha = 1;
      c.fillStyle = '#0b1220'; c.fillRect(mx - 56 * u, my + 9 * u, 112 * u, 4 * u); [-28, 0, 28].forEach((dx) => c.fillRect(mx + (dx - 2) * u, my - 8 * u, 4 * u, 38 * u)); c.restore();
      cheeks(0.85);
      c.save(); c.shadowBlur = 0; c.strokeStyle = 'rgba(248,113,113,0.9)'; c.lineWidth = 7 * u; [[60, 70, -1], [452, 70, 1]].forEach(([x, y, s]) => { for (let j = 0; j < 3; j++) { c.beginPath(); c.moveTo((x + s * j * 4) * u, (y + j * 22) * u); c.lineTo((x + s * (26 + j * 4)) * u, (y + j * 22 - 8) * u); c.stroke(); } }); c.restore();
      break; }
    case 'puff': // holding a breath through the hard part: eyes shut tight, cheeks blown out, lips pressed
      c.lineWidth = 18 * u; [x1, x2].forEach((x) => { c.beginPath(); c.moveTo(x - 40 * u, ey + 4 * u); c.quadraticCurveTo(x, ey - 18 * u, x + 40 * u, ey + 4 * u); c.stroke(); });
      c.lineWidth = 14 * u; c.beginPath(); c.moveTo(mx - 22 * u, my + 10 * u); c.lineTo(mx + 22 * u, my + 10 * u); c.stroke();
      c.save(); c.shadowBlur = 0; c.fillStyle = 'rgba(251,113,133,0.8)'; c.beginPath(); c.ellipse(104 * u, 236 * u, 56 * u, 40 * u, 0, 0, Math.PI * 2); c.ellipse(408 * u, 236 * u, 56 * u, 40 * u, 0, 0, Math.PI * 2); c.fill();
      c.strokeStyle = C; c.lineWidth = 8 * u; c.beginPath(); c.arc(104 * u, 236 * u, 56 * u, Math.PI * 0.75, Math.PI * 1.25); c.stroke(); c.beginPath(); c.arc(408 * u, 236 * u, 56 * u, -Math.PI * 0.25, Math.PI * 0.25); c.stroke(); c.restore();
      break;
    case 'focus': // locked in: brows down flat over half-closed eyes, mouth set
      [x1, x2].forEach((x, i) => { const s = i ? -1 : 1; c.save(); c.beginPath(); c.moveTo(x - 50 * u, ey - 12 * u - s * 10 * u); c.lineTo(x + 50 * u, ey - 12 * u + s * 10 * u); c.lineTo(x + 50 * u, ey + 60 * u); c.lineTo(x - 50 * u, ey + 60 * u); c.closePath(); c.clip(); eye(x, ey + 6 * u, () => circ(0, 0, 34 * u)); c.restore();
        c.lineWidth = 15 * u; c.beginPath(); c.moveTo(x - 46 * u, ey - 22 * u - s * 12 * u); c.lineTo(x + 40 * u, ey - 22 * u + s * 12 * u); c.stroke(); });
      c.lineWidth = 16 * u; c.beginPath(); c.moveTo(mx - 34 * u, my + 14 * u); c.quadraticCurveTo(mx, my + 6 * u, mx + 34 * u, my + 14 * u); c.stroke();
      cheeks(0.5); break;
    case 'phew': // done: happy shut eyes, a big breath out
      c.lineWidth = 18 * u; [x1, x2].forEach((x) => { c.beginPath(); c.arc(x, ey + 18 * u, 36 * u, Math.PI * 1.15, Math.PI * 1.85); c.stroke(); });
      c.beginPath(); c.ellipse(mx, my + 14 * u, 22 * u, 26 * u, 0, 0, Math.PI * 2); c.fill();
      c.save(); c.shadowBlur = 0; c.fillStyle = '#0b1220'; c.beginPath(); c.ellipse(mx, my + 16 * u, 12 * u, 16 * u, 0, 0, Math.PI * 2); c.fill(); c.restore();
      cheeks(0.75); break;
    default: // dots
      eye(x1, ey, () => circ(0, 0, 36 * u)); eye(x2, ey, () => circ(0, 0, 36 * u)); smile(52, 42, 20); cheeks();
  }
  c.restore();
  if (p.tired) tiredLids(c, W, p);
  // sweat: beads that roll down the glass, more of them the harder Stash works
  if (p.sweat > 0.05 && p.expr !== 'off') {
    c.save(); c.shadowBlur = 0;
    const n = Math.min(4, 1 + Math.floor(p.sweat * 4));
    for (let i = 0; i < n; i++) {
      const side = i % 2 ? 1 : -1, sp = 0.32 + 0.11 * i, k = (((p.t || 0) * sp + i * 0.37) % 1);
      const x = (256 + side * (196 + (i >> 1) * 26)) * u, y = (28 + k * 250) * u, r = (9 + 3 * p.sweat) * u, a = Math.min(1, 1.6 - k * 1.6) * Math.min(1, p.sweat * 3);
      c.globalAlpha = a; c.strokeStyle = 'rgba(186,230,253,0.35)'; c.lineWidth = 4 * u; c.beginPath(); c.moveTo(x, y - r * 4); c.lineTo(x, y - r); c.stroke();
      c.fillStyle = '#7dd3fc'; c.beginPath(); c.moveTo(x, y - r * 1.9); c.quadraticCurveTo(x + r * 1.1, y - r * 0.2, x, y + r); c.quadraticCurveTo(x - r * 1.1, y - r * 0.2, x, y - r * 1.9); c.fill();
      c.fillStyle = 'rgba(255,255,255,0.9)'; c.beginPath(); c.arc(x - r * 0.3, y - r * 0.1, r * 0.28, 0, 7); c.fill();
    }
    c.restore();
  }

  if (p.crt) { c.save(); c.globalAlpha = Math.min(1, p.crt * 2) * (1 - Math.max(0, p.crt - 0.85) * 6); c.fillStyle = '#e2e8f0'; c.fillRect(W * 0.1, H / 2 - 2 * u, W * 0.8 * (p.crt > 0.8 ? Math.max(0, 1 - (p.crt - 0.8) * 5) : 1), 4 * u); c.restore(); }
  // glass sheen + scanlines
  c.shadowBlur = 0;
  const sh = c.createLinearGradient(0, 0, W * 0.55, H * 0.7); sh.addColorStop(0, 'rgba(255,255,255,0.07)'); sh.addColorStop(0.5, 'rgba(255,255,255,0)'); c.fillStyle = sh; c.fillRect(0, 0, W, H);
  c.fillStyle = 'rgba(255,255,255,0.022)'; for (let y = 0; y < H; y += 6 * u) c.fillRect(0, y, W, 2 * u);
  c.restore();
}

/* =====================================================================
   Build Stash
   ===================================================================== */
const root = grp(scene);              // whole pet (scale, hop, spin)
const torso = grp(root);              // leans from the feet
const HIP_Y = 0.26; // the legs hang from here, so Stash can lie down and sit up (bench press, Pilates)
const legsG = grp(torso, 0, HIP_Y, 0);
const legs = [-1, 1].map((s) => {
  const g = grp(legsG, s * 0.14, -HIP_Y, 0);
  mesh(new THREE.CapsuleGeometry(0.1, 0.14, 6, 18), M.leg, g, 'leg').position.y = 0.2;
  const f = mesh(new THREE.SphereGeometry(0.12, 32, 20), M.leg, g, 'leg'); f.position.set(0, 0.065, 0.03); f.scale.set(1, 0.62, 1.25);
  const sole = mesh(new THREE.CylinderGeometry(0.112, 0.118, 0.026, 32), col('#334155', { roughness: 0.85, clearcoat: 0 }), g, 'leg'); sole.position.set(0, 0.016, 0.03); sole.scale.z = 1.25; // a grippy sole
  return g;
});
const babyFeet = grp(torso);
[-1, 1].forEach((s) => { const f = mesh(new THREE.SphereGeometry(1, 24, 16), M.shade, babyFeet, 'leg'); f.position.set(s * 0.2, 0.07, 0.08); f.scale.set(0.16, 0.085, 0.19); });

const bodyG = grp(torso);
const body = mesh(new RoundedBoxGeometry(0.8, 0.6, 0.62, 5, BODY_R), M.shell, bodyG, 'body'); body.position.y = BODY_Y;
const belly = mesh(new RoundedBoxGeometry(0.805, 0.2, 0.625, 4, 0.09), M.shade, bodyG, 'body'); belly.position.y = 0.26; belly.scale.set(1, 1, 1);
const slot = mesh(new RoundedBoxGeometry(0.26, 0.055, 0.06, 2, 0.025), M.dark, bodyG, 'slot');
slot.position.set(0, 0.63, surfZ(BODY, BODY_R, 0, 0.63 - BODY_Y) - 0.018);
const chest = mesh(new THREE.SphereGeometry(0.07, 24, 16), M.led, bodyG, 'body'); chest.position.set(0, 0.44, 0.305); chest.scale.z = 0.45;
// A top is the body's own shape, a few percent bigger, cut off at the hem. It follows every curve, so the body never pokes through.
const shirt = mesh(new RoundedBoxGeometry(0.8, 0.6, 0.62, 6, BODY_R), M.sleeve, bodyG, 'body'); shirt.position.y = BODY_Y; shirt.scale.set(1.045, 1.035, 1.06); shirt.visible = false;
const hemPlane = new THREE.Plane(new THREE.Vector3(0, 1, 0), -HEM_Y);
renderer.localClippingEnabled = true;
const hem = (() => {
  const dy = Math.abs(HEM_Y - BODY_Y) - (BODY[1] - BODY_R), rc = Math.sqrt(BODY_R * BODY_R - dy * dy);
  const hx = (BODY[0] - BODY_R + rc) * 1.05, hz = (BODY[2] - BODY_R + rc) * 1.066, r = rc * 1.05;
  const shp = new THREE.Shape();
  shp.moveTo(-hx + r, -hz); shp.lineTo(hx - r, -hz); shp.absarc(hx - r, -hz + r, r, -Math.PI / 2, 0); shp.lineTo(hx, hz - r);
  shp.absarc(hx - r, hz - r, r, 0, Math.PI / 2); shp.lineTo(-hx + r, hz); shp.absarc(-hx + r, hz - r, r, Math.PI / 2, Math.PI);
  shp.lineTo(-hx, -hz + r); shp.absarc(-hx + r, -hz + r, r, Math.PI, Math.PI * 1.5);
  const pts = shp.getSpacedPoints(120).map((q) => new THREE.Vector3(q.x, HEM_Y + 0.006, q.y)); pts.pop();
  const m = mesh(new THREE.TubeGeometry(new THREE.CatmullRomCurve3(pts, true), 160, 0.018, 8, true), phys('#ffffff', { roughness: 0.8, clearcoat: 0.04 }), bodyG, 'body');
  m.visible = false; return m;
})();

function makeArm(s) {
  // shoulder -> upper arm -> elbow -> forearm -> hand. Waves use the forearm so the hand stays clear of the big head.
  const g = grp(torso, s * 0.45, 0.6, 0);
  const upper = mesh(new THREE.CapsuleGeometry(0.074, 0.12, 8, 20), M.sleeve, g, 'arm'); upper.position.y = -0.095;
  const elbow = grp(g, 0, -0.19, 0);
  const fore = mesh(new THREE.CapsuleGeometry(0.068, 0.1, 8, 20), M.fore, elbow, 'arm'); fore.position.y = -0.085;
  const wrist = grp(elbow, 0, -0.13, 0);
  // The hand follows the forearm, and turns upright (blended each frame) while it holds something,
  // so a cup stays level and the fingers can wrap it. Everything inside is modelled for the RIGHT
  // hand; the left hand is the same group mirrored.
  const hand = grp(elbow, 0, -0.205, 0);
  const handUp = grp(hand);
  const side = grp(handUp); side.scale.x = s;
  const palm = mesh(new THREE.SphereGeometry(1, 32, 22), M.shade, side, 'arm'); palm.scale.set(0.078, 0.084, 0.064);
  const knuckle = mesh(new THREE.SphereGeometry(1, 24, 16), M.shade, side, 'arm'); knuckle.scale.set(0.05, 0.03, 0.045); knuckle.position.set(0.02, 0.05, -0.01);
  const fingers = grp(side); // three soft fingers, curled by setGrip
  fingers.rotation.order = 'YXZ'; // tip the arcs flat first, then turn them round the item
  [0, 1, 2].forEach(() => mesh(new THREE.BufferGeometry(), M.shade, fingers, 'arm'));
  const thumb = grp(side);
  mesh(new THREE.CapsuleGeometry(0.024, 0.036, 6, 14), M.shade, thumb, 'arm').position.y = -0.026;
  const holdIn = grp(side);       // where the held thing sits (set by setGrip)
  const holdFix = grp(holdIn);    // un-mirrors the held thing, so text and logos read the right way
  holdFix.scale.x = s;
  const arm = { g, elbow, upper, fore, hand, handUp, side, palm, fingers, thumb, holdIn, holdFix, wrist, s, grip: '', upright: 0 };
  setGrip(arm, 'open');
  return arm;
}

/* Grips, in the hand's own frame (y up, z toward the camera, x outward for the right hand).
   wrap  : fingers curl round a cylinder of radius r in front of the palm (cups, cones, phones)
   fist  : fingers curl into the palm round a thin thing (a balloon string, a stick)
   pinch : thumb and fingers meet above the palm (a coin, a receipt)
   open  : relaxed, a little curled                                                          */
const fingerGeoCache = new Map();
const STRAIGHT_FINGER = new THREE.CapsuleGeometry(0.02, 0.05, 6, 14);
function fingerArc(radius, arc, tube = 0.022) {
  const k = radius.toFixed(3) + ':' + arc.toFixed(2) + ':' + tube;
  if (!fingerGeoCache.has(k)) fingerGeoCache.set(k, new THREE.TorusGeometry(radius, tube, 12, 24, arc));
  return fingerGeoCache.get(k);
}
function setGrip(arm, type, r = 0.09, o = {}) {
  const key = [type, r, o.dz, o.dy, o.dt, o.w, o.h, o.rf].join(':');
  if (arm.grip === key) return;
  arm.grip = key;
  const f = arm.fingers, th = arm.thumb, hold = arm.holdIn;
  f.rotation.set(0, 0, 0); f.position.set(0, 0, 0); f.scale.set(1, 1, 1);
  th.rotation.set(0, 0, 0); th.position.set(0, 0, 0); hold.position.set(0, 0, 0); hold.rotation.set(0, 0, 0);
  const fs = f.children;
  const curl = (radius, arcs, zs, tube, rf) => fs.forEach((m, i) => { m.geometry = fingerArc(radius + (rf ? rf[i] : 0), arcs[i], tube); m.position.set(0, 0, zs[i]); m.rotation.set(0, 0, 0); });
  if (type === 'wrap') {
    // item centre in front of the palm; three fingers hug its outer side and front, thumb its inner front
    const C = new THREE.Vector3(0.005, -0.005, r + 0.045 + (o.dz || 0)); // dz: how far the item sits off the palm
    curl(r + 0.016, [Math.PI * 0.8, Math.PI * 0.86, Math.PI * 0.72], [-0.036, 0.002, 0.04], 0.022, o.rf); // rf: per-finger radius, for tapered things
    f.rotation.set(Math.PI / 2, Math.PI * 0.32, 0);
    f.position.copy(C);
    const a = Math.PI * 0.74;
    const rt = r + 0.026 + (o.dt || 0); th.position.set(C.x + Math.cos(a) * rt, C.y + 0.03, C.z + Math.sin(a) * rt); // the thumb lies on the surface, not in it
    th.rotation.set(0.35, 0, -0.5);
    hold.position.copy(C);
  } else if (type === 'flat') {
    // a slab (a phone): its back against the palm, three fingers hooked round its outer edge, the thumb on the other edge
    const w = o.w || 0.13, t = o.t || 0.018, C = new THREE.Vector3(0, 0.0, 0.064 + t / 2 + (o.dz || 0));
    const R = t / 2 + 0.017;
    curl(R, [Math.PI * 1.08, Math.PI * 1.12, Math.PI * 1.02], [-0.036, 0.002, 0.04], 0.02);
    f.rotation.set(Math.PI / 2, Math.PI / 2, 0);
    f.position.set(C.x + w / 2 - R + 0.022, C.y, C.z);
    th.position.set(C.x - w / 2 - 0.006, C.y + 0.035, C.z + 0.004); th.rotation.set(0, 0, 0.18);
    hold.position.copy(C);
  } else if (type === 'cradle') {
    // something bigger than the hand (the piggy bank) sits on the flat of the hand, fingers curled up its front
    const h = o.h || 0.12;
    curl(0.05, [Math.PI * 0.42, Math.PI * 0.46, Math.PI * 0.4], [-0.034, 0, 0.034], 0.021);
    f.rotation.set(Math.PI / 2, -Math.PI * 0.5, 0); f.position.set(0, 0.03, 0.03);
    th.position.set(-0.06, 0.05, 0.02); th.rotation.set(0.2, 0, 0.5);
    hold.position.set(0, 0.084 + h + (o.dy || 0), 0.01 + (o.dz || 0)); // dy, dz: room for a thick arm
  } else if (type === 'peace') {
    // two fingers up in a V, the third folded down under the thumb
    fs.forEach((m, i) => { if (i < 2) { m.geometry = STRAIGHT_FINGER; m.position.set(i ? 0.024 : -0.022, 0.118, 0.012); m.rotation.set(-0.12, 0, i ? -0.22 : 0.24); } else { m.geometry = fingerArc(0.026, Math.PI * 1.25, 0.02); m.position.set(0.035, 0.03, 0.052); m.rotation.set(0, Math.PI / 2, 0); } });
    th.position.set(-0.03, 0.03, 0.06); th.rotation.set(1.0, 0, -1.4);
  } else if (type === 'fist') {
    const C = new THREE.Vector3(0.0, -0.01, 0.05);
    curl(0.026, [Math.PI * 1.3, Math.PI * 1.35, Math.PI * 1.2], [-0.032, 0, 0.032], 0.02);
    f.rotation.set(Math.PI / 2, Math.PI * 0.42, 0);
    f.position.copy(C);
    th.position.set(-0.045, 0.035, 0.07); th.rotation.set(1.0, 0, -1.3);
    hold.position.copy(C);
  } else if (type === 'thumbs') { // a fist with the thumb up
    curl(0.026, [Math.PI * 1.3, Math.PI * 1.35, Math.PI * 1.2], [-0.032, 0, 0.032], 0.02);
    f.rotation.set(Math.PI / 2, Math.PI * 0.42, 0); f.position.set(0.0, -0.01, 0.05);
    th.position.set(-0.05, 0.075, 0.045); th.rotation.set(0, 0, 0.12);
  } else if (type === 'pinch') {
    curl(0.04, [Math.PI * 0.62, Math.PI * 0.55, Math.PI * 0.45], [-0.026, 0.0, 0.026], 0.02);
    f.rotation.set(0, Math.PI / 2, Math.PI * 0.12);
    f.position.set(0.0, 0.04, 0.05);
    th.position.set(-0.05, 0.05, 0.05); th.rotation.set(0.2, 0, -2.4);
    hold.position.set(0.0, 0.09 + (o.dy || 0), 0.06);
  } else { // open: relaxed, a little curled
    curl(0.045, [Math.PI * 0.45, Math.PI * 0.5, Math.PI * 0.42], [-0.034, 0, 0.034], 0.021);
    f.rotation.set(0, 0, -Math.PI * 0.22);
    f.position.set(0.012, -0.03, 0.0);
    th.position.set(-0.055, 0.0, 0.035); th.rotation.set(0.4, 0, -0.75);
  }
}
const armL = makeArm(-1), armR = makeArm(1);

const headPivot = grp(torso, 0, 0.74, 0);
const headG = grp(headPivot, 0, 0.5, 0);
const headShell = mesh(new RoundedBoxGeometry(1.28, 1.08, 1.0, 7, HEAD_R), M.shell, headG, 'head');
const podShell = mesh(new RoundedBoxGeometry(1.12, 1.08, 0.98, 7, POD_R), M.shell, headG, 'head');
const screenFull = mesh(conformPlane(1.0, 0.68, 0, 0, HEAD, HEAD_R, 0.004), screenMat, headG, 'head');
const screenBaby = mesh(conformPlane(0.76, 0.5, 0, -0.03, POD, POD_R, 0.004), screenMat, headG, 'head');
screenFull.castShadow = screenBaby.castShadow = false;
const podRingMat = new THREE.MeshStandardMaterial({ color: 0x000000, emissive: new THREE.Color('#34d399'), emissiveIntensity: 1.4, roughness: 0.4 });
const pods = [-1, 1].map((s) => { const m = mesh(new THREE.SphereGeometry(0.135, 32, 20), M.shade, headG, 'head'); m.position.set(s * 0.655, -0.02, 0); m.scale.set(0.55, 1, 1); const ring = mesh(new THREE.TorusGeometry(0.075, 0.012, 10, 36), podRingMat, m, 'head'); ring.rotation.y = Math.PI / 2; ring.position.x = s * 0.118; ring.scale.set(1 / 0.55 * 0.55, 1, 1); ring.castShadow = false; return m; });
const antenna = grp(headG, 0, 0.5, 0);
const stalk = mesh(new THREE.CylinderGeometry(0.026, 0.032, 0.28, 14), M.shade, antenna, 'antenna'); stalk.position.y = 0.14;
const tip = mesh(new THREE.SphereGeometry(0.066, 24, 16), M.led, antenna, 'antenna'); tip.position.y = 0.3;

const glowTex = canvasTex(128, 128, radial([[0, 'rgba(255,255,255,1)'], [0.25, 'rgba(255,255,255,0.45)'], [1, 'rgba(255,255,255,0)']]));
const halo = new THREE.Sprite(new THREE.SpriteMaterial({ map: glowTex, color: 0x34d399, transparent: true, depthWrite: false, blending: THREE.AdditiveBlending, opacity: 0.9 }));
halo.scale.setScalar(0.5); halo.userData.noHit = true; tip.add(halo);
const chestHalo = new THREE.Sprite(halo.material.clone()); chestHalo.scale.setScalar(0.42); chestHalo.userData.noHit = true; chestHalo.position.z = 0.06; chest.add(chestHalo);
const ledLight = new THREE.PointLight(0x34d399, 0.9, 2.2, 2); ledLight.position.set(0, -0.05, 0.85); headG.add(ledLight);

// anchors for things to wear
const hatAnchor = grp(headG, 0, 0.54, 0);
const glassesAnchor = grp(headG, 0, 0.02, 0.5);
const visorHolder = grp(headG);
const neckAnchor = grp(bodyG);
const backAnchor = grp(bodyG);
const bagAnchor = grp(bodyG);

/* ---- plant and grass for the shut-down state ---- */
const plant = grp(headG, 0.27, 0.12, 0.42);
{
  const pts = [new THREE.Vector3(0, 0, 0), new THREE.Vector3(0.05, 0.16, 0.03), new THREE.Vector3(-0.02, 0.34, 0.05), new THREE.Vector3(0.07, 0.52, 0.04), new THREE.Vector3(0.16, 0.66, 0.02)];
  const stem = new THREE.CatmullRomCurve3(pts);
  mesh(new THREE.TubeGeometry(stem, 40, 0.022, 8), col('#16a34a', { roughness: 0.6 }), plant, 'plant');
  const leaf = (t, ang, s, c2) => { const p = stem.getPoint(t); const l = mesh(new THREE.SphereGeometry(1, 18, 12), col(c2, { roughness: 0.5 }), plant, 'plant'); l.position.copy(p); l.scale.set(0.13 * s, 0.045 * s, 0.06 * s); l.rotation.set(0.2, 0, ang); l.translateX(0.1 * s * Math.sign(ang)); };
  leaf(0.3, 0.6, 1, '#22c55e'); leaf(0.52, -0.7, 0.9, '#4ade80'); leaf(0.74, 0.5, 0.8, '#22c55e');
  const top = stem.getPoint(1); const flower = grp(plant, top.x, top.y, top.z);
  for (let i = 0; i < 6; i++) { const a = (i / 6) * Math.PI * 2; const pet = mesh(new THREE.SphereGeometry(0.055, 16, 12), col('#f9a8d4', { roughness: 0.5, sheen: 1, sheenColor: new THREE.Color('#fff') }), flower, 'plant'); pet.position.set(Math.cos(a) * 0.065, Math.sin(a) * 0.065, 0); pet.scale.z = 0.5; }
  mesh(new THREE.SphereGeometry(0.04, 16, 12), col('#fde047', { roughness: 0.6 }), flower, 'plant').position.z = 0.02;
  flower.rotation.x = -0.4;
}
plant.scale.setScalar(0.001); plant.visible = false;
const grass = grp(scene);
{
  const gm = col('#22c55e', { roughness: 0.7, clearcoat: 0 }), gm2 = col('#16a34a', { roughness: 0.7, clearcoat: 0 });
  for (let i = 0; i < 26; i++) {
    const a = rand(0, Math.PI * 2), r = rand(0.38, 1.05);
    const tuft = grp(grass, Math.cos(a) * r - 0.15, 0, Math.sin(a) * r * 0.8);
    for (let k = 0; k < 3; k++) { const b = mesh(new THREE.ConeGeometry(0.018, rand(0.08, 0.17), 5), k % 2 ? gm : gm2, tuft); b.position.set(rand(-0.03, 0.03), 0.05, rand(-0.03, 0.03)); b.rotation.z = rand(-0.4, 0.4); b.rotation.x = rand(-0.3, 0.3); }
    if (i % 6 === 0) { const d = mesh(new THREE.SphereGeometry(0.022, 10, 8), col('#f8fafc'), tuft); d.position.set(0, 0.14, 0); mesh(new THREE.SphereGeometry(0.01, 8, 6), col('#fde047'), d).position.z = 0.016; }
  }
}
grass.scale.setScalar(0.001); grass.visible = false;

/* =====================================================================
   Textures for clothes
   ===================================================================== */
function printTex(base, draw, w = 512, h = 256, repeat) { return canvasTex(w, h, (x, W, H) => { x.fillStyle = base; x.fillRect(0, 0, W, H); if (draw) draw(x, W, H); }, repeat ? { repeat } : {}); }
const coinDraw = (x, cx, cy, r) => buckFace(x, cx, cy, r); // a Stash Buck
const stripeDraw = (x, W, H) => { x.fillStyle = '#1e3a8a'; for (let y = H * 0.06; y < H; y += H / 5.2) x.fillRect(0, y, W, H / 14); };
const flowerDraw = (x, W, H) => {
  const rnd = mulberry(7);
  for (let i = 0; i < 26; i++) {
    const cx = rnd() * W, cy = rnd() * H, r = 10 + rnd() * 14;
    x.fillStyle = '#15803d'; x.beginPath(); x.ellipse(cx + r, cy + r * 0.6, r * 0.9, r * 0.35, 0.6, 0, 7); x.fill();
    x.fillStyle = i % 3 ? '#fde68a' : '#fff7ed';
    for (let k = 0; k < 5; k++) { const a = k / 5 * Math.PI * 2; x.beginPath(); x.arc(cx + Math.cos(a) * r * 0.55, cy + Math.sin(a) * r * 0.55, r * 0.45, 0, 7); x.fill(); }
    x.fillStyle = '#ea580c'; x.beginPath(); x.arc(cx, cy, r * 0.28, 0, 7); x.fill();
  }
};
function mulberry(a) { return () => { a |= 0; a = a + 0x6D2B79F5 | 0; let t = Math.imul(a ^ a >>> 15, 1 | a); t = t + Math.imul(t ^ t >>> 7, 61 | t) ^ t; return ((t ^ t >>> 14) >>> 0) / 4294967296; }; }

// Falling code, Matrix style: columns of mirrored katakana and digits, a bright head, a fading green tail.
// Drawn on black, so it can light things up (an emissive map) or float in the air (additive blending).
const GLYPHS = 'ｱｲｳｴｵｶｷｸｹｺｻｼｽｾｿﾀﾁﾂﾃﾄﾅﾆﾇﾈﾉﾊﾋﾌﾍﾎﾏﾐﾑﾒﾓﾔﾕﾖﾗﾘﾙﾚﾛﾜﾝ0123456789£$';
function codeRain(w, h, cell, o = {}) {
  const tex = canvasTex(w, h, (x) => { x.fillStyle = '#000'; x.fillRect(0, 0, w, h); }, o.repeat ? { repeat: o.repeat } : {});
  const cv = tex.image, x = cv.getContext('2d'), cols = Math.floor(w / cell), rows = Math.ceil(h / cell);
  const rnd = mulberry(o.seed || 17), drops = Array.from({ length: cols }, () => ({ y: -rnd() * rows, v: 0.5 + rnd() * 0.9 }));
  let acc = 0;
  const step = (dt) => {
    acc += dt; if (acc < 1 / 18) return; const d = acc; acc = 0; // about 18 updates a second
    x.fillStyle = `rgba(0,0,0,${o.fade ?? 0.16})`; x.fillRect(0, 0, w, h);
    x.font = `700 ${cell * 0.92}px 'Hiragino Kaku Gothic ProN', 'Hiragino Sans', 'Noto Sans JP', 'MS Gothic', monospace`; x.textAlign = 'center'; x.textBaseline = 'middle';
    drops.forEach((dr, i) => {
      const prev = Math.floor(dr.y); dr.y += dr.v * d * 18 * (o.speed || 1); const row = Math.floor(dr.y);
      if (row < 0 || row === prev) return;
      const cx = i * cell + cell / 2, cy = row * cell + cell / 2, g = GLYPHS[Math.floor(Math.random() * GLYPHS.length)];
      x.save(); x.translate(cx, cy - cell); x.scale(-1, 1); x.fillStyle = o.tail || '#16a34a'; x.fillText(g, 0, 0); x.restore(); // the one behind the head dims to green
      x.save(); x.translate(cx, cy); x.scale(-1, 1); x.fillStyle = o.head || '#dcfce7'; x.fillText(GLYPHS[Math.floor(Math.random() * GLYPHS.length)], 0, 0); x.restore();
      if (row > rows + 4 && Math.random() < 0.08) { dr.y = -Math.random() * 6; dr.v = 0.5 + Math.random() * 0.9; }
    });
    tex.needsUpdate = true;
  };
  for (let i = 0; i < 90; i++) step(1 / 17); // start mid-fall, not on an empty screen
  return { tex, step };
}
const founderCode = codeRain(256, 256, 16, { seed: 1, fade: 0.14 }); // runs down the founder's shades

const TOPS = {
  tee: { base: '#10b981', sleeve: '#10b981', hem: '#047857', front: (x, W, H) => coinDraw(x, W * 0.5, H * 0.46, H * 0.2) },
  stripes: { base: '#f8fafc', sleeve: '#f8fafc', hem: '#1e3a8a', all: stripeDraw },
  hawaiian: { base: '#f97316', sleeve: '#f97316', hem: '#c2410c', all: flowerDraw, front: (x, W, H) => { x.fillStyle = 'rgba(0,0,0,0.12)'; x.fillRect(W * 0.495, 0, W * 0.012, H); x.fillStyle = '#fff7ed'; [0.25, 0.5, 0.75].forEach((t) => { x.beginPath(); x.arc(W * 0.52, H * t, 7, 0, 7); x.fill(); }); } },
  hoodie: { base: '#64748b', sleeve: '#64748b', long: true, hem: '#475569', front: (x, W, H) => { x.fillStyle = '#4b5a70'; x.beginPath(); x.moveTo(W * 0.3, H * 0.95); x.lineTo(W * 0.34, H * 0.55); x.lineTo(W * 0.66, H * 0.55); x.lineTo(W * 0.7, H * 0.95); x.closePath(); x.fill(); x.strokeStyle = '#f1f5f9'; x.lineWidth = 7; x.lineCap = 'round'; x.beginPath(); x.moveTo(W * 0.45, 0); x.lineTo(W * 0.44, H * 0.34); x.moveTo(W * 0.55, 0); x.lineTo(W * 0.56, H * 0.3); x.stroke(); } },
  varsity: { base: '#1e3a8a', sleeve: '#f1f5f9', long: true, hem: '#f8fafc', front: (x, W, H) => { x.fillStyle = '#f8fafc'; x.font = `800 ${H * 0.42}px Fredoka, 'DM Sans', Arial, sans-serif`; x.textAlign = 'center'; x.textBaseline = 'middle'; x.fillText('S', W * 0.32, H * 0.42); [0.2, 0.42, 0.64].forEach((t) => { x.beginPath(); x.arc(W * 0.56, H * t, 8, 0, 7); x.fill(); }); x.fillRect(0, H * 0.86, W, H * 0.04); x.fillRect(0, H * 0.93, W, H * 0.04); } , all: (x, W, H) => { x.fillStyle = '#f8fafc'; x.fillRect(0, H * 0.86, W, H * 0.04); x.fillRect(0, H * 0.93, W, H * 0.04); } },
  puffer: { base: '#0ea5e9', sleeve: '#0ea5e9', long: true, hem: '#0369a1', puffy: true, extra: 'puffer_collar', all: (x, W, H) => { for (let y = 0; y < H; y += H / 6) { const gr = x.createLinearGradient(0, y, 0, y + H / 6); gr.addColorStop(0, 'rgba(255,255,255,0.18)'); gr.addColorStop(0.55, 'rgba(255,255,255,0)'); gr.addColorStop(1, 'rgba(0,0,0,0.22)'); x.fillStyle = gr; x.fillRect(0, y, W, H / 6); } }, front: (x, W, H) => { x.fillStyle = '#e2e8f0'; x.fillRect(W * 0.495, 0, W * 0.012, H); } },
  denim: { base: '#3b6ea5', sleeve: '#3b6ea5', long: true, hem: '#284f78', all: (x, W, H) => { x.strokeStyle = 'rgba(255,255,255,0.08)'; x.lineWidth = 2; for (let i = -H; i < W; i += 6) { x.beginPath(); x.moveTo(i, 0); x.lineTo(i + H, H); x.stroke(); } }, front: (x, W, H) => { x.strokeStyle = '#f59e0b'; x.setLineDash([6, 5]); x.lineWidth = 3; [[0.28, 0.25], [0.6, 0.25]].forEach(([px, py]) => { x.strokeRect(W * px, H * py, W * 0.12, H * 0.2); }); x.beginPath(); x.moveTo(W * 0.5, 0); x.lineTo(W * 0.5, H); x.stroke(); x.setLineDash([]); x.fillStyle = '#d1d5db'; [0.2, 0.45, 0.7].forEach((ty) => { x.beginPath(); x.arc(W * 0.52, H * ty, 6, 0, 7); x.fill(); }); } },
  football: { base: '#16a34a', sleeve: '#f8fafc', hem: '#f8fafc', all: (x, W, H) => { x.fillStyle = '#15803d'; for (let i = 0; i < W; i += 40) x.fillRect(i, 0, 20, H); }, front: (x, W, H) => { x.fillStyle = '#f8fafc'; x.font = `800 ${H * 0.55}px -apple-system, Arial, sans-serif`; x.textAlign = 'center'; x.textBaseline = 'middle'; x.fillText('10', W * 0.5, H * 0.5); }, back: (x, W, H) => { x.fillStyle = '#f8fafc'; x.font = `800 ${H * 0.25}px -apple-system, Arial`; x.textAlign = 'center'; x.fillText('STASH', W / 2, H * 0.3); x.font = `800 ${H * 0.5}px -apple-system, Arial`; x.fillText('10', W / 2, H * 0.75); } },
  tiedye: { base: '#f472b6', sleeve: '#f472b6', hem: '#be185d', all: (x, W, H) => { const cs = ['#f472b6', '#fde047', '#60a5fa', '#a78bfa', '#34d399']; for (let r = Math.max(W, H); r > 0; r -= 18) { x.fillStyle = cs[Math.floor(r / 18) % cs.length]; x.beginPath(); for (let a = 0; a < Math.PI * 2; a += 0.1) { const rr2 = r + Math.sin(a * 6 + r * 0.05) * 10; x.lineTo(W / 2 + Math.cos(a) * rr2, H * 0.45 + Math.sin(a) * rr2 * 0.8); } x.fill(); } } },
  // Pro tops
  galaxy: { base: '#2e1065', sleeve: '#2e1065', long: true, hem: '#1e1b4b',
    all: (x, W, H) => {
      const rnd = mulberry(7);
      [['rgba(168,85,247,0.35)', 0.3, 0.4], ['rgba(59,130,246,0.3)', 0.72, 0.62], ['rgba(236,72,153,0.25)', 0.5, 0.15]].forEach(([c, u, v]) => { const g = x.createRadialGradient(W * u, H * v, 0, W * u, H * v, W * 0.35); g.addColorStop(0, c); g.addColorStop(1, 'rgba(0,0,0,0)'); x.fillStyle = g; x.fillRect(0, 0, W, H); });
      for (let i = 0; i < 160; i++) { x.fillStyle = rnd() < 0.8 ? 'rgba(255,255,255,0.85)' : '#fde68a'; const r = rnd() < 0.9 ? 1.2 : 2.6; x.beginPath(); x.arc(rnd() * W, rnd() * H, r, 0, 7); x.fill(); }
    },
    front: (x, W, H) => { x.fillStyle = '#fde047'; x.beginPath(); for (let j = 0; j < 10; j++) { const a = (j / 10) * Math.PI * 2 - Math.PI / 2, r = j % 2 ? H * 0.06 : H * 0.15; x.lineTo(W * 0.5 + Math.cos(a) * r, H * 0.48 + Math.sin(a) * r); } x.fill(); } },
  tracksuit: { base: '#111827', sleeve: '#111827', long: true, hem: '#c9a227',
    all: (x, W, H) => { x.fillStyle = '#c9a227'; [0.02, 0.47, 0.51, 0.96].forEach((u) => x.fillRect(W * u, 0, W * 0.02, H)); },
    front: (x, W, H) => { x.fillStyle = '#d1d5db'; x.fillRect(W * 0.497, 0, W * 0.006, H); drawLogo(x, W * 0.3, H * 0.4, H * 0.22, { fg: '#e9b949', dot: '#22c55e' }); } },
  // the founder's jacket: brown faux leather, worn open over a black tee, the Stash mark on the chest and back
  founderjacket: { base: '#6b4226', sleeve: '#6b4226', long: true, hem: '#4a2c18', extra: 'founder_collar', leather: true, open: 0.13,
    all: (x, W, H) => { // a fine grain and a few soft creases
      const rnd = mulberry(11);
      for (let i = 0; i < 2600; i++) { x.fillStyle = rnd() < 0.5 ? 'rgba(255,236,214,0.05)' : 'rgba(40,20,8,0.28)'; x.fillRect(rnd() * W, rnd() * H, 1.5, 1.5); }
      x.strokeStyle = 'rgba(255,236,214,0.07)'; x.lineWidth = 2; for (let i = 0; i < 9; i++) { const y = rnd() * H, x0 = rnd() * W; x.beginPath(); x.moveTo(x0, y); x.quadraticCurveTo(x0 + 30, y - 6, x0 + 60 + rnd() * 40, y + 2); x.stroke(); }
    },
    front: (x, W, H) => {
      const o = 0.13, l = W * (0.5 - o), r = W * (0.5 + o);
      // the black tee in the opening, darker where the jacket shades it
      x.fillStyle = '#16181d'; x.fillRect(l, -H * 0.2, r - l, H * 1.4);
      [[l, 1], [r, -1]].forEach(([e, sd]) => { const g = x.createLinearGradient(e, 0, e + sd * W * 0.05, 0); g.addColorStop(0, 'rgba(0,0,0,0.6)'); g.addColorStop(1, 'rgba(0,0,0,0)'); x.fillStyle = g; x.fillRect(Math.min(e, e + sd * W * 0.05), -H * 0.2, W * 0.05, H * 1.4); });
      x.fillStyle = '#16181d'; x.beginPath(); x.moveTo(l, -H * 0.2); x.lineTo(W * 0.5, H * 0.08); x.lineTo(r, -H * 0.2); x.closePath(); x.fill(); // the tee's neckline
      // the open edges: a turned-back lapel at the top, a lit edge and a stitched zip tape down each side
      [-1, 1].forEach((sd) => {
        const e = W * (0.5 + sd * o);
        x.fillStyle = '#4a2c18'; x.beginPath(); x.moveTo(e, -H * 0.2); x.lineTo(e + sd * W * 0.17, -H * 0.2); x.lineTo(e + sd * W * 0.03, H * 0.42); x.lineTo(e, H * 0.46); x.closePath(); x.fill();
        x.strokeStyle = 'rgba(255,236,214,0.22)'; x.lineWidth = 3; x.beginPath(); x.moveTo(e + sd * W * 0.17, -H * 0.2); x.lineTo(e + sd * W * 0.03, H * 0.42); x.lineTo(e, H * 0.46); x.lineTo(e, H * 1.2); x.stroke();
        x.strokeStyle = '#a8a29e'; x.lineWidth = 3; x.setLineDash([5, 4]); x.beginPath(); x.moveTo(e + sd * 7, H * 0.48); x.lineTo(e + sd * 7, H * 1.2); x.stroke(); x.setLineDash([]);
      });
      drawLogo(x, W * 0.24, H * 0.62, H * 0.28, { fg: '#fef3c7', dot: '#22c55e' });
    },
    back: (x, W, H) => { drawLogo(x, W / 2, H * 0.42, H * 0.5, { fg: '#fef3c7', dot: '#22c55e' }); } },
  suit: { base: '#111827', sleeve: '#111827', long: true, hem: '#030712', front: (x, W, H) => { x.fillStyle = '#f8fafc'; x.beginPath(); x.moveTo(W * 0.38, 0); x.lineTo(W * 0.62, 0); x.lineTo(W * 0.5, H * 0.72); x.closePath(); x.fill(); x.fillStyle = '#dc2626'; x.beginPath(); x.moveTo(W * 0.47, H * 0.04); x.lineTo(W * 0.53, H * 0.04); x.lineTo(W * 0.545, H * 0.5); x.lineTo(W * 0.5, H * 0.62); x.lineTo(W * 0.455, H * 0.5); x.closePath(); x.fill(); x.strokeStyle = '#374151'; x.lineWidth = 5; x.beginPath(); x.moveTo(W * 0.36, 0); x.lineTo(W * 0.48, H * 0.75); x.moveTo(W * 0.64, 0); x.lineTo(W * 0.52, H * 0.75); x.stroke(); x.fillStyle = '#4b5563'; [0.8, 0.92].forEach((t) => { x.beginPath(); x.arc(W * 0.5, H * t, 7, 0, 7); x.fill(); }); } }
};
function star(x, cx, cy, R, r) { x.beginPath(); for (let i = 0; i < 10; i++) { const a = i / 10 * Math.PI * 2 - Math.PI / 2, rad = i % 2 ? r : R; x.lineTo(cx + Math.cos(a) * rad, cy + Math.sin(a) * rad); } x.closePath(); x.fill(); }

const shirtMatCache = new Map();
// The visible part of a top runs from just under the chin to the hem, so squeeze prints into that band.
function fitPrint(x, H, draw) { x.save(); x.translate(0, H * 0.1); x.scale(1, 0.68); draw(); x.restore(); }
function setFabric(m, on, leather) {
  if (on && leather) { if (m.roughness !== 0.34) { m.roughness = 0.34; m.clearcoat = 0.55; m.sheen = 0.08; m.needsUpdate = true; } return; }
  const r = on ? 0.78 : 0.42, c = on ? 0.04 : 0.6, sh = on ? 0.22 : 0;
  if (m.roughness === r && m.sheen === sh) return;
  m.roughness = r; m.clearcoat = c; m.sheen = sh; m.sheenColor = new THREE.Color('#ffffff'); m.sheenRoughness = 0.6; m.needsUpdate = true;
}
function shirtMaterials(id0, def, aspect = 1) {
  const id = id0 + '@' + aspect; // a round body is wider, so prints are drawn narrower to stay round
  if (shirtMatCache.has(id)) return shirtMatCache.get(id);
  const squeeze = (x, W, draw) => { x.save(); x.translate(W / 2, 0); x.scale(1 / aspect, 1); x.translate(-W / 2, 0); draw(); x.restore(); };
  const o = { roughness: 0.78, clearcoat: 0.04, sheen: 0.22, sheenColor: new THREE.Color('#ffffff'), sheenRoughness: 0.6, clippingPlanes: [hemPlane], clipShadows: true };
  const allTex = def.all ? printTex(def.base, def.all, 256, 256) : null;
  const side = new THREE.MeshPhysicalMaterial({ color: '#ffffff', map: allTex || printTex(def.base, null, 8, 8), ...o });
  const front = new THREE.MeshPhysicalMaterial({ color: '#ffffff', map: printTex(def.base, (x, W, H) => { if (def.all) def.all(x, W, H); if (def.front) fitPrint(x, H, () => squeeze(x, W, () => def.front(x, W, H))); }), ...o });
  const back = def.back ? new THREE.MeshPhysicalMaterial({ color: '#ffffff', map: printTex(def.base, (x, W, H) => fitPrint(x, H, () => squeeze(x, W, () => def.back(x, W, H)))), ...o }) : side;
  const mats = [side, side, side, side, front, back];
  if (def.leather) mats.forEach((m) => { m.roughness = 0.34; m.clearcoat = 0.55; m.clearcoatRoughness = 0.35; m.sheen = 0.08; });
  shirtMatCache.set(id, mats); return mats;
}

/* =====================================================================
   Items (built the first time they are worn)
   ===================================================================== */
const built = new Map();
const animated = []; // {obj, fn(t,dt)}
function onFrame(obj, fn) { animated.push({ obj, fn }); }

function cone(r, h, mat, parent, seg = 20) { return mesh(new THREE.ConeGeometry(r, h, seg), mat, parent, 'item'); }
function bowShape(parent, c1, c2, size = 1) {
  const g = grp(parent);
  [-1, 1].forEach((s) => { const lobe = cone(0.13 * size, 0.23 * size, col(c1, { roughness: 0.5 }), g); lobe.position.x = s * 0.11 * size; lobe.rotation.z = s * Math.PI / 2; lobe.scale.z = 0.55; });
  mesh(new THREE.SphereGeometry(0.058 * size, 16, 12), col(c2), g, 'item');
  return g;
}
function tube(points, r, mat, parent, closed = false, seg = 64) { const c = new THREE.CatmullRomCurve3(points, closed); return mesh(new THREE.TubeGeometry(c, seg, r, 10, closed), mat, parent, 'item'); }
function dome(sx, sy, sz, mat, parent) { const m = mesh(new THREE.SphereGeometry(1, 40, 20, 0, Math.PI * 2, 0, Math.PI / 2), mat, parent, 'item'); m.scale.set(sx, sy, sz); return m; }
const chainBump = canvasTex(256, 32, (x, W, H) => { x.fillStyle = '#000'; x.fillRect(0, 0, W, H); x.strokeStyle = '#fff'; x.lineWidth = 6; for (let i = 0; i < 8; i++) { x.beginPath(); x.ellipse(i * 32 + 16, H / 2, 13, 9, 0, 0, 7); x.stroke(); } }, { linear: true, repeat: [18, 1] });

/* =====================================================================
   Fitting: worn things are built from Stash's own surfaces.
   Hats ray-cast the head (a rounded box from Kid up, a rounder pod for
   Baby, each built separately), and straps and belts are pressed onto
   the body, so nothing floats above the shell or sinks into it.
   ===================================================================== */
const HEADFIT = {
  full: { key: 'f', half: HEAD, r: HEAD_R, screenTop: 0.34, pods: false },
  pods: { key: 'p', half: HEAD, r: HEAD_R, screenTop: 0.34, pods: true }, // Teen and Grown have ear pods
  baby: { key: 'b', half: POD, r: POD_R, screenTop: 0.22, pods: false },
};
const UP = new THREE.Vector3(0, 1, 0);
const _fv = new THREE.Vector3(), _bq = new THREE.Vector3();
const headSdf = (hd) => (p) => sdRoundBox(p, hd.half, hd.r);
const bodySdf = (p) => sdRoundBox(_bq.set(p.x, p.y - BODY_Y, p.z), BODY, BODY_R);
// first point along o + d*t that is `off` outside the surface (o must be inside)
function hitAlong(sdf, o, d, off, tMax = 2) {
  let lo = 0, hi = tMax;
  for (let i = 0; i < 28; i++) { const m = (lo + hi) / 2; _fv.copy(d).multiplyScalar(m).add(o); if (sdf(_fv) < off) lo = m; else hi = m; }
  return d.clone().multiplyScalar((lo + hi) / 2).add(o);
}
// a point on the head (head space): a = round the head (0 = the face), phi = up from level, seen from the top rounding's centre
function headPt(hd, a, phi, off = 0) {
  const c = new THREE.Vector3(0, hd.half[1] - hd.r, 0);
  return hitAlong(headSdf(hd), c, new THREE.Vector3(Math.cos(phi) * Math.sin(a), Math.sin(phi), Math.cos(phi) * Math.cos(a)), off);
}
function phiAt(hd, a, y, off = 0) { let lo = -1.45, hi = Math.PI / 2; for (let i = 0; i < 24; i++) { const m = (lo + hi) / 2; if (headPt(hd, a, m, off).y < y) lo = m; else hi = m; } return (lo + hi) / 2; }
const headAt = (hd, a, y, off = 0) => headPt(hd, a, phiAt(hd, a, y, off), off);
function sdfNormal(sdf, p, e = 0.002) {
  const q = new THREE.Vector3(); const f = (x, y, z) => sdf(q.set(p.x + x, p.y + y, p.z + z));
  return new THREE.Vector3(f(e, 0, 0) - f(-e, 0, 0), f(0, e, 0) - f(0, -e, 0), f(0, 0, e) - f(0, 0, -e)).normalize();
}
function snapTo(sdf, p, off) { for (let i = 0; i < 6; i++) { const d = sdf(p) - off; if (Math.abs(d) < 1e-4) break; p.addScaledVector(sdfNormal(sdf, p), -d); } return p; }
const orient = (o, n) => { o.quaternion.setFromUnitVectors(UP, n.clone().normalize()); return o; };
const ringAngles = (n) => Array.from({ length: n }, (_, i) => -Math.PI + (2 * Math.PI * i) / n); // seam at the back
// Lofts rings of points (all the same length) into one surface: u runs round each ring, v from ring to ring.
function loft(rings, closeU = true) {
  const n = rings[0].length, cols = closeU ? n + 1 : n, m = rings.length;
  const pos = new Float32Array(cols * m * 3), uv = new Float32Array(cols * m * 2), idx = [];
  for (let j = 0; j < m; j++) for (let i = 0; i < cols; i++) { const p = rings[j][i % n], k = j * cols + i; pos[k * 3] = p.x; pos[k * 3 + 1] = p.y; pos[k * 3 + 2] = p.z; uv[k * 2] = i / (cols - 1); uv[k * 2 + 1] = j / (m - 1); }
  for (let j = 0; j < m - 1; j++) for (let i = 0; i < cols - 1; i++) { const a = j * cols + i, b = a + 1, c = a + cols, d = c + 1; idx.push(a, b, c, b, d, c); }
  const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.BufferAttribute(pos, 3)); g.setAttribute('uv', new THREE.BufferAttribute(uv, 2)); g.setIndex(idx); g.computeVertexNormals();
  if (closeU) { const nr = g.attributes.normal; for (let j = 0; j < m; j++) { const a = j * cols, b = a + n; const x = nr.getX(a) + nr.getX(b), y = nr.getY(a) + nr.getY(b), z = nr.getZ(a) + nr.getZ(b), l = Math.hypot(x, y, z) || 1; nr.setXYZ(a, x / l, y / l, z / l); nr.setXYZ(b, x / l, y / l, z / l); } }
  return g;
}
// A shell over the head from a rim line (yb, head space, by angle) up to the crown, or to a top line (yt) for bands.
function hatShell(hd, { yb, yt = null, off = 0.03, n = 72, m = 26 }) {
  const A = ringAngles(n), offF = typeof off === 'function' ? off : () => off;
  const pb = A.map((a) => phiAt(hd, a, yb(a), offF(0, a)));
  const pt = A.map((a) => (yt ? phiAt(hd, a, yt(a), offF(1, a)) : Math.PI / 2));
  const rings = [];
  for (let j = 0; j <= m; j++) { const v = j / m; rings.push(A.map((a, i) => headPt(hd, a, lerp(pb[i], pt[i], v), offF(v, a)))); }
  return { geo: loft(rings), rings, A };
}
// A brim: a thick band flaring out of a rim ring. w(a) = width, dy(t, a) = rise at fraction t across.
function brimGeo(rim, A, { w, dy = () => 0, thick = 0.022, steps = 7, closeU = true }) {
  const N = rim.map((p, i) => { const a = rim[(i - 1 + rim.length) % rim.length], b = rim[(i + 1) % rim.length]; const ends = !closeU && (i === 0 || i === rim.length - 1); const t = ends ? (i === 0 ? rim[1].clone().sub(p) : p.clone().sub(rim[i - 1])) : b.clone().sub(a); return new THREE.Vector3(-t.z, 0, t.x).normalize(); });
  const at = (t, h) => rim.map((p, i) => p.clone().addScaledVector(N[i], w(A[i]) * t).add(new THREE.Vector3(0, dy(t, A[i]) + h, 0)));
  const rings = [];
  for (let k = 0; k <= steps; k++) rings.push(at(k / steps, -thick / 2));
  for (let k = steps; k >= 0; k--) rings.push(at(k / steps, thick / 2));
  rings.push(rings[0]);
  return loft(rings, closeU);
}
// A flat strap lying on a surface: the points are pressed onto it, then a ribbon w wide and t thick is swept along.
function strapGeo(sdf, pts, { w = 0.06, t = 0.016, off = 0.022, closed = false, seg = 90 } = {}) {
  const curve = new THREE.CatmullRomCurve3(pts.map((p) => snapTo(sdf, p.clone(), off + t / 2)), closed);
  const S = curve.getSpacedPoints(seg); if (closed) S.pop();
  const L = S.length;
  const rings = S.map((p0, i) => {
    const q = snapTo(sdf, p0.clone(), off + t / 2), n = sdfNormal(sdf, q);
    const tan = closed || (i > 0 && i < L - 1) ? S[(i + 1) % L].clone().sub(S[(i - 1 + L) % L]) : i === 0 ? S[1].clone().sub(S[0]) : S[i].clone().sub(S[i - 1]);
    const b = new THREE.Vector3().crossVectors(tan.normalize(), n).normalize();
    const c = (sb, sn) => q.clone().addScaledVector(b, sb * w / 2).addScaledVector(n, sn * t / 2);
    return [c(1, 1), c(1, -1), c(-1, -1), c(-1, 1)];
  });
  if (closed) rings.push(rings[0]);
  return loft(rings, true);
}
// Presses the body side of a thing onto the body's curve: side -1 = on the back, +1 = on the front.
// z0 = the face nearest the body, d = the thing's depth; the far face keeps its shape.
function hugBody(geo, side, z0, d, off = 0.01) {
  const p = geo.attributes.position;
  for (let i = 0; i < p.count; i++) {
    const x = p.getX(i), y = p.getY(i), z = p.getZ(i);
    const k = clamp(side < 0 ? (z - (z0 - d)) / d : (z0 + d - z) / d, 0, 1);
    p.setZ(i, z + (side * (surfZ(BODY, BODY_R, x, y - BODY_Y) + off) - z0) * Math.pow(k, 1.5));
  }
  geo.computeVertexNormals(); return geo;
}
// Backpack-style straps: from the pack over each shoulder (under the head), down the chest, round under the arm, with a chest strap.
function shoulderStraps(g, mat, yLow, yHigh, w = 0.062) {
  [-1, 1].forEach((s) => {
    const pts = [[0.2, yHigh, -0.33], [0.22, 0.79, -0.12], [0.22, 0.79, 0.12], [0.2, 0.68, 0.33], [0.2, 0.5, 0.34], [0.27, 0.3, 0.29], [0.39, 0.22, 0.06], [0.35, 0.23, -0.2], [0.22, yLow, -0.32]].map(([x, y, z]) => new THREE.Vector3(s * x, y, z));
    mesh(strapGeo(bodySdf, pts, { w, t: 0.016, off: 0.012 }), mat, g, 'item').userData.underHead = true; // over the shoulder, under the head
    const bk = mesh(new RoundedBoxGeometry(0.075, 0.034, 0.016, 2, 0.006), M.silver, g, 'item'); bk.position.copy(snapTo(bodySdf, new THREE.Vector3(s * 0.2, 0.44, 0.34), 0.032));
  });
  mesh(strapGeo(bodySdf, [new THREE.Vector3(-0.2, 0.57, 0.33), new THREE.Vector3(0, 0.57, 0.34), new THREE.Vector3(0.2, 0.57, 0.33)], { w: 0.03, t: 0.012, off: 0.03, seg: 30 }), mat, g, 'item');
  const clip = mesh(new RoundedBoxGeometry(0.06, 0.04, 0.02, 2, 0.008), col('#0f172a', { roughness: 0.4 }), g, 'item'); clip.position.copy(snapTo(bodySdf, new THREE.Vector3(0, 0.57, 0.34), 0.046));
}
// Round the neck there is a gap between the sloping shoulders and the underside of the big head. A ring t thick is fitted
// into it: as high as it goes while staying clear of the head (standing, slim), pressed onto the body all the way round.
// dip lowers the front into a V that lies on the chest (chains, pearls); out adds room for a top underneath (a collar);
// from/to make an open ring (round the back, a = 0 is the front). Returns the ring's centre line, in body space.
const HEAD_AT_REST = new THREE.Vector3(0, 1.24, 0); // the head pivot (0.74) plus the head (0.5)
function neckRing(t, { dip = 0, out = 0, n = 72, from = null, to = null } = {}) {
  const open = from !== null, _h = new THREE.Vector3();
  const at = (y) => Array.from({ length: n }, (_, i) => {
    const a = open ? lerp(from, to, i / (n - 1)) : -Math.PI + (2 * Math.PI * i) / n, f = Math.max(0, Math.cos(a));
    return hitAlong(bodySdf, new THREE.Vector3(0, y - dip * Math.pow(f, 1.6), 0), new THREE.Vector3(Math.sin(a), 0, Math.cos(a)), t + out + 0.004);
  });
  let y = 0.78; while (y > 0.5 && at(y).some((p) => sdRoundBox(_h.copy(p).sub(HEAD_AT_REST), HEAD, HEAD_R) < t + 0.012)) y -= 0.005;
  return at(y);
}
// The Stash mark: a dollar sign resting in a chevron, with the green dot.
function drawLogo(x, cx, cy, s, o = {}) {
  const P = (u, v) => [cx + u * s, cy + v * s];
  x.save();
  if (o.bg) { rr(x, cx - s / 2, cy - s / 2, s, s, s * 0.22); x.fillStyle = o.bg; x.fill(); }
  x.fillStyle = o.fg || '#ffffff'; x.strokeStyle = o.fg || '#ffffff'; x.lineCap = 'butt'; x.lineJoin = 'round'; x.lineWidth = s * 0.08;
  x.font = `800 ${s * 0.66}px 'DM Sans', 'Arial Black', Arial, sans-serif`; x.textAlign = 'center'; x.textBaseline = 'middle';
  x.fillText('$', ...P(0, -0.08));
  x.beginPath(); x.moveTo(...P(-0.37, -0.04)); x.lineTo(...P(-0.17, 0.16)); x.moveTo(...P(0.37, -0.04)); x.lineTo(...P(0.17, 0.16)); x.stroke();
  x.beginPath(); x.moveTo(...P(-0.37, 0.15)); x.lineTo(...P(0, 0.35)); x.lineTo(...P(0.37, 0.15)); x.stroke();
  x.fillStyle = o.dot || '#22c55e'; x.beginPath(); x.arc(...P(0.3, -0.3), s * 0.08, 0, 7); x.fill();
  x.restore();
}
const logoTex = (o = {}) => canvasTex(256, 256, (x, W, H) => { if (o.fill) { x.fillStyle = o.fill; x.fillRect(0, 0, W, H); } drawLogo(x, W / 2, H / 2, W * (o.size || 0.86), o); });
// A Stash Buck's face: warm gold with the Stash mark struck into it (a darker cut with a light
// lip under it, all in gold), so the mark reads as part of the metal, not a sticker on it.
function buckFace(x, cx, cy, r) {
  const g = x.createRadialGradient(cx - r * 0.25, cy - r * 0.35, r * 0.05, cx, cy, r);
  g.addColorStop(0, '#fff1b8'); g.addColorStop(0.55, '#f5c542'); g.addColorStop(1, '#c48a14');
  x.fillStyle = g; x.beginPath(); x.arc(cx, cy, r, 0, 7); x.fill();
  x.strokeStyle = 'rgba(138,90,7,0.55)'; x.lineWidth = r * 0.07; x.beginPath(); x.arc(cx, cy, r * 0.84, 0, 7); x.stroke(); // the raised rim
  x.strokeStyle = 'rgba(255,246,214,0.45)'; x.lineWidth = r * 0.03; x.beginPath(); x.arc(cx, cy, r * 0.9, Math.PI * 0.15, Math.PI * 0.85); x.stroke();
  const s = r * 1.18, lip = 'rgba(255,248,222,0.6)', cut = '#8a5a07';
  drawLogo(x, cx + r * 0.018, cy + r * 0.03, s, { fg: lip, dot: lip });
  drawLogo(x, cx, cy, s, { fg: cut, dot: cut });
}
const buckFaceTex = canvasTex(256, 256, (x, W, H) => buckFace(x, W / 2, H / 2, W / 2));
const buckFaceMat = new THREE.MeshPhysicalMaterial({ map: buckFaceTex, metalness: 0.75, roughness: 0.32, clearcoat: 0.35, clearcoatRoughness: 0.4 });
// A Stash Buck facing +z: a gold edge and a round face each side, both upright (a cylinder's
// own caps map their picture sideways, which is why the old coin's £ lay on its side).
function buckMesh(r, depth, parent, part) {
  const g = new THREE.Group(); if (parent) parent.add(g);
  const edge = mesh(new THREE.CylinderGeometry(r, r, depth, 40), M.gold, g, part); edge.rotation.x = Math.PI / 2;
  const front = mesh(new THREE.CircleGeometry(r * 0.998, 40), buckFaceMat, g, part); front.position.z = depth / 2 + 0.0006;
  const back = mesh(new THREE.CircleGeometry(r * 0.998, 40), buckFaceMat, g, part); back.position.z = -depth / 2 - 0.0006; back.rotation.y = Math.PI;
  front.castShadow = back.castShadow = false;
  return g;
}
// a round or square badge with the mark, facing +z
function logoBadge(parent, size, o = {}) {
  const m = new THREE.Mesh(o.round ? new THREE.CircleGeometry(size / 2, 40) : new THREE.PlaneGeometry(size, size), new THREE.MeshPhysicalMaterial({ map: logoTex(o), transparent: !o.fill && !o.bg, roughness: o.roughness ?? 0.5, clearcoat: o.clearcoat ?? 0.3, alphaTest: 0.05 }));
  m.userData.part = 'item'; parent.add(m); return m;
}

// The cape hangs from the shoulders: its top lies on the upper back just under the head, and from there it falls away
// from the body and billows. It is soft, so a head tipped back pushes it down rather than through.
const CAPE_TOP = 0.7;
let capeWind = 0; // 0 still air … 1 a hero's wind (the cape signature move)
function makeCape(outer, inner, len = 0.7, widthBottom = 1.06) {
  const g = grp(null);
  const geo = new THREE.PlaneGeometry(1, 1, 12, 16);
  const base = geo.attributes.position.array.slice();
  const outerM = new THREE.MeshPhysicalMaterial({ color: outer, roughness: 0.6, sheen: 1, sheenColor: new THREE.Color('#ffffff'), sheenRoughness: 0.5, side: THREE.BackSide });
  const innerM = new THREE.MeshPhysicalMaterial({ color: inner, roughness: 0.55, sheen: 1, sheenColor: new THREE.Color('#ffffff'), sheenRoughness: 0.5, side: THREE.FrontSide });
  const m1 = mesh(geo, outerM, g, 'item'), m2 = mesh(geo, innerM, g, 'item'); // one shape, two sides
  m1.castShadow = true; m2.castShadow = false;
  const pos = geo.attributes.position;
  const shape = (t) => {
    for (let i = 0; i < pos.count; i++) {
      const u = base[i * 3] + 0.5, v = base[i * 3 + 1] + 0.5; // v=1 is the top
      const w = lerp(widthBottom, 0.6, v); const X = (u - 0.5) * w; const Y = CAPE_TOP + lerp(-len, 0, v);
      const k = 1 - v; const side = (2 * u - 1);
      const away = -0.33 - 0.16 * k - 0.1 * (1 - side * side) * (0.4 + k) + Math.sin(t * (2.3 + 4 * capeWind) + v * 5 + u * 3.2) * (0.03 + 0.05 * capeWind) * k - capeWind * (0.22 * k + 0.12 * k * k);
      const onBack = -(surfZ(BODY, BODY_R, X, Y - BODY_Y) + 0.014); // lying on the back
      pos.setXYZ(i, X, Y, lerp(onBack, Math.min(onBack, away), smooth(k / 0.3)));
    }
    pos.needsUpdate = true; geo.computeVertexNormals();
  };
  shape(0);
  soft(m1).userData.soft.live = true; // reshaped every frame (m2 shares the shape)
  onFrame(g, (t) => { if (g.visible && g.parent && g.parent.visible) shape(t); });
  return g;
}

// Fitted in the lab against each item's real shape: every finger, the thumb and the palm touch it, none sinks in more than 6 mm.
// r = wrap radius, dz = gap off the palm, dt = thumb, rf = per-finger radius (tapered cups and cones), dy = pinch height.
const GRIPS = {
  matcha: { type: 'wrap', r: 0.095, dz: 0.005, dt: -0.01, rf: [0, -0.009, -0.018], kind: 'drink' },
  boba: { type: 'wrap', r: 0.088, dz: 0.005, dt: -0.01, rf: [0, 0, -0.009], kind: 'drink' },
  coffee: { type: 'wrap', r: 0.08, dz: 0.005, dt: -0.01, rf: [0, 0, -0.012], kind: 'drink' },
  icecream: { type: 'wrap', r: 0.052, dz: 0.005, rf: [0, -0.015, -0.024], kind: 'icecream' },
  coin: { type: 'pinch', dy: 0.024, kind: 'coin' }, receipt: { type: 'pinch', dy: -0.03, kind: 'receipt' },
  balloon: { type: 'fist', kind: 'balloon' },
  phone: { type: 'flat', w: 0.13, t: 0.018, kind: 'phone' },
  piggy: { type: 'cradle', h: 0.122, kind: 'piggy' },
  trophy: { type: 'wrap', r: 0.06, dz: 0.005, dt: -0.01, rf: [0, 0, -0.006], kind: 'trophy' }, // the hand wraps the stem
};
// A six-panel cap: panels meeting at a button, the Stash mark on the front, and a curved brim.
function makeCap(hd, o) {
  const g = grp(null, 0, -hd.half[1], 0), st = hd.screenTop;
  const tex = canvasTex(1024, 256, (x, W, H) => {
    x.fillStyle = o.crown; x.fillRect(0, 0, W, H);
    x.fillStyle = 'rgba(255,255,255,0.05)'; for (let y = 0; y < H; y += 4) x.fillRect(0, y, W, 1);
    x.strokeStyle = o.seam; x.lineWidth = 5; for (let i = 0; i <= 6; i++) { x.beginPath(); x.moveTo(i * W / 6, H); x.lineTo(i * W / 6, 0); x.stroke(); }
    x.fillStyle = o.seam; for (let i = 0; i < 6; i++) { x.beginPath(); x.arc((i + 0.5) * W / 6, H * 0.2, 4, 0, 7); x.fill(); } // vent holes
    // the mark goes on the front panel; worn backwards that panel is at the back (the texture seam), so it is drawn across it
    (o.backward ? [0, W] : [W * 0.5]).forEach((cx) => { x.save(); x.translate(cx, H * 0.6); x.scale(0.62, 1); drawLogo(x, 0, 0, H * 0.48, o.logo); x.restore(); });
    if (o.extra) o.extra(x, W, H);
  });
  const rim = (a) => st + 0.04 - 0.11 * (1 - Math.cos(a)) / 2;
  const crown = hatShell(hd, { yb: rim, off: (v) => 0.026 + 0.018 * Math.sin(v * Math.PI) });
  const cm = new THREE.MeshPhysicalMaterial({ map: tex, roughness: 0.78, clearcoat: 0.05, sheen: 0.4, side: THREE.DoubleSide });
  mesh(crown.geo, cm, g, 'item');
  const trim = col(o.brim, { roughness: 0.7, side: THREE.DoubleSide });
  mesh(new THREE.SphereGeometry(0.036, 16, 12), trim, g, 'item').position.copy(headPt(hd, 0, Math.PI / 2, 0.035));
  tube(crown.rings[0], 0.012, trim, g, true, 144); // taped edge
  // the brim, round the front, or round the back for a cap worn backwards (the rim stays high over the screen either way)
  const mid = o.backward ? Math.PI : 0, rel = (a) => a - mid;
  const FA = Array.from({ length: 41 }, (_, i) => mid + lerp(-1.3, 1.3, i / 40));
  const front = FA.map((a) => headAt(hd, a, rim(a) + 0.01, 0.04));
  const bw = (a) => (o.backward ? 0.3 : 0.36) * Math.pow(Math.max(0, Math.cos((rel(a) / 1.3) * Math.PI / 2)), 0.55) + 0.004, bdy = (t, a) => (o.backward ? -0.02 * t : -0.06 * t - 0.03 * t * t) - 0.05 * (rel(a) / 1.3) * (rel(a) / 1.3) * t * Math.min(1, bw(a) / 0.12); // the sides dip, but the thin tips stay off the head
  const brim = mesh(brimGeo(front, FA, { closeU: false, w: bw, dy: bdy, thick: 0.024 }), trim, g, 'item');
  brim.castShadow = true;
  if (o.edge) { // a line of light round the edge of the brim
    const pts = FA.map((a, i) => { const p0 = front[i], out = new THREE.Vector3(p0.x, 0, p0.z).normalize(); return p0.clone().addScaledVector(out, bw(a) - 0.004).add(new THREE.Vector3(0, bdy(1, a) - 0.006, 0)); });
    tube(pts, 0.009, new THREE.MeshStandardMaterial({ color: '#052e16', emissive: new THREE.Color(o.edge), emissiveIntensity: 1.6 }), g, false, 80);
  }
  return g;
}
const BUILD = {
  /* hats (anchor: top of head) */
  bow: (hd = HEADFIT.full) => {
    const g = grp(null, 0, -hd.half[1], 0);
    const p = headAt(hd, 0.95, hd.half[1] - 0.075, 0.02), n = sdfNormal(headSdf(hd), p);
    const b = bowShape(g, '#f472b6', '#db2777'); b.position.copy(p).addScaledVector(n, 0.042);
    b.quaternion.setFromUnitVectors(new THREE.Vector3(0, 0, 1), n); b.rotateZ(-0.4);
    return g;
  },
  beanie: (hd = HEADFIT.full) => {
    // a cuffed knit: the crown hugs the head down to just above the screen, the rolled cuff sits proud of it
    const g = grp(null, 0, -hd.half[1], 0), st = hd.screenTop;
    const knit = (c1, c2, ribs) => canvasTex(1024, 32, (x, W, H) => { x.fillStyle = c1; x.fillRect(0, 0, W, H); const w = W / ribs; for (let i = 0; i < ribs; i++) { const gr = x.createLinearGradient(i * w, 0, (i + 1) * w, 0); gr.addColorStop(0, c2); gr.addColorStop(0.5, c1); gr.addColorStop(1, c2); x.fillStyle = gr; x.fillRect(i * w, 0, w, H); } });
    const rim = (a) => st + 0.035 - 0.14 * (1 - Math.cos(a)) / 2;
    const crown = hatShell(hd, { yb: rim, off: (v) => 0.028 + 0.05 * v * v });
    mesh(crown.geo, new THREE.MeshPhysicalMaterial({ map: knit('#f97316', '#dc5f0c', 70), roughness: 0.95, sheen: 1, sheenColor: new THREE.Color('#fed7aa'), sheenRoughness: 0.7, side: THREE.DoubleSide }), g, 'item');
    const cuff = hatShell(hd, { yb: (a) => rim(a) - 0.015, yt: (a) => rim(a) + 0.12, off: 0.062, m: 6 });
    const cuffM = new THREE.MeshPhysicalMaterial({ map: knit('#c2410c', '#9a3412', 90), roughness: 0.95, sheen: 1, sheenColor: new THREE.Color('#fdba74'), sheenRoughness: 0.7, side: THREE.DoubleSide });
    mesh(cuff.geo, cuffM, g, 'item');
    [cuff.rings[0], cuff.rings[cuff.rings.length - 1]].forEach((ring) => tube(ring, 0.026, cuffM, g, true, 144));
    // a fluffy pom: a sphere roughed up so it reads as yarn
    const pg = new THREE.SphereGeometry(0.11, 32, 24); const pp = pg.attributes.position, rnd = mulberry(3);
    for (let i = 0; i < pp.count; i++) { const k = 1 + (rnd() - 0.5) * 0.16; pp.setXYZ(i, pp.getX(i) * k, pp.getY(i) * k, pp.getZ(i) * k); } pg.computeVertexNormals();
    const top = headPt(hd, 0, Math.PI / 2, 0.078);
    mesh(pg, col('#fdba74', { roughness: 1, clearcoat: 0, sheen: 1, sheenColor: new THREE.Color('#fff7ed') }), g, 'item').position.copy(top).add(new THREE.Vector3(0, 0.085, 0));
    return g;
  },
  cap: (hd = HEADFIT.full) => makeCap(hd, { crown: '#2563eb', seam: '#1e40af', brim: '#1e3a8a', logo: { fg: '#ffffff', dot: '#4ade80' } }),
  // the founder's cap: a black Stash cap worn backwards (brim at the back, the strap and the Stash mark over the screen)
  foundercap: (hd = HEADFIT.full) => makeCap(hd, { crown: '#0d0f12', seam: '#1f2937', brim: '#08090b', logo: { fg: '#ffffff', dot: '#22c55e' }, backward: true, edge: '#22c55e',
    extra: (x, W, H) => { // the back of the cap faces forward: the strap opening, with the mark above it
      x.fillStyle = '#050608'; x.beginPath(); x.ellipse(W * 0.5, H, W * 0.055, H * 0.3, 0, Math.PI, 0); x.fill();
      x.fillStyle = '#374151'; rr(x, W * 0.43, H * 0.84, W * 0.14, H * 0.07, 6); x.fill(); x.fillStyle = '#9ca3af'; [0.455, 0.48, 0.505, 0.53].forEach((u) => { x.beginPath(); x.arc(W * u, H * 0.875, 3.5, 0, 7); x.fill(); }); // snapback
      x.save(); x.translate(W * 0.5, H * 0.52); x.scale(0.62, 1); drawLogo(x, 0, 0, H * 0.42, { fg: '#ffffff', dot: '#22c55e' }); x.restore();
    } }),
  bucket: (hd = HEADFIT.full) => {
    const g = grp(null, 0, -hd.half[1], 0), st = hd.screenTop;
    const cloth = canvasTex(512, 128, (x, W, H) => { x.fillStyle = '#84cc16'; x.fillRect(0, 0, W, H); x.fillStyle = 'rgba(0,0,0,0.07)'; for (let i = 0; i < W; i += 3) x.fillRect(i, 0, 1, H); for (let y = 0; y < H; y += 3) x.fillRect(0, y, W, 1); });
    const m = new THREE.MeshPhysicalMaterial({ map: cloth, roughness: 0.85, sheen: 0.5, side: THREE.DoubleSide });
    const rim = (a) => st + 0.03 - 0.05 * (1 - Math.cos(a)) / 2;
    const crown = hatShell(hd, { yb: rim, off: (v) => 0.034 + 0.03 * v });
    mesh(crown.geo, m, g, 'item');
    const band = hatShell(hd, { yb: (a) => rim(a) + 0.005, yt: (a) => rim(a) + 0.065, off: 0.05, m: 3 });
    mesh(band.geo, col('#4d7c0f', { roughness: 0.7, side: THREE.DoubleSide }), g, 'item');
    const brim = mesh(brimGeo(crown.rings[0], crown.A, { w: () => 0.21, dy: (t) => -0.075 * t - 0.025 * t * t, thick: 0.026 }), m, g, 'item'); brim.castShadow = true;
    return g;
  },
  headphones: (hd = HEADFIT.full) => {
    // the band lies over the head; the cups sit outside the ear pods when Stash has them
    const g = grp(null, 0, -hd.half[1], 0), sdf = headSdf(hd);
    const yC = -0.02, xi = hd.pods ? 0.745 : hd.half[0] + 0.004, cx = xi + 0.095;
    const dark = col('#1f2937', { roughness: 0.38, clearcoat: 0.6 }), pad = col('#f43f5e', { roughness: 0.7, sheen: 0.6 });
    const pts = []; for (let k = 0; k <= 20; k++) { const u = lerp(0.22, Math.PI - 0.22, k / 20); pts.push(headPt(hd, u < Math.PI / 2 ? Math.PI / 2 : -Math.PI / 2, u < Math.PI / 2 ? u : Math.PI - u, 0.05)); }
    mesh(strapGeo(sdf, pts, { w: 0.1, t: 0.04, off: 0.03, seg: 80 }), dark, g, 'item');
    const cushion = mesh(new THREE.CapsuleGeometry(0.032, 0.34, 6, 16), pad, g, 'item'); cushion.rotation.z = Math.PI / 2; cushion.position.copy(headPt(hd, 0, Math.PI / 2, 0.034)); cushion.scale.set(1, 1, 1.3);
    const capM = new THREE.MeshPhysicalMaterial({ map: logoTex({ fill: '#1f2937', size: 0.62 }), roughness: 0.4, clearcoat: 0.6 });
    [-1, 1].forEach((s) => {
      const end = pts[s > 0 ? 0 : pts.length - 1];
      const cup = mesh(new THREE.CylinderGeometry(0.17, 0.17, 0.13, 40), [dark, capM, capM], g, 'item'); cup.rotation.z = Math.PI / 2; cup.rotation.x = s > 0 ? 0 : Math.PI; cup.position.set(s * cx, yC, 0);
      const p2 = mesh(new THREE.CylinderGeometry(0.135, 0.135, 0.032, 32), pad, g, 'item'); p2.rotation.z = Math.PI / 2; p2.position.set(s * (xi + 0.016), yC, 0);
      tube([end, new THREE.Vector3(s * lerp(end.x * s, cx, 0.6), lerp(end.y, yC + 0.17, 0.55), 0), new THREE.Vector3(s * cx, yC + 0.165, 0)], 0.022, M.silver, g, false, 16); // the slider
    });
    return g;
  },
  crown: (hd = HEADFIT.full) => {
    // a gold band round the crown of the head (the antenna stands up through it), points and gems
    const g = grp(null, 0, -hd.half[1], 0), gold = M.gold;
    const A = ringAngles(72), y0 = hd.half[1] - 0.075, H = 0.16;
    const rim = A.map((a) => headAt(hd, a, y0, 0.022));
    const ring = (s, dy) => rim.map((p) => new THREE.Vector3(p.x * s, p.y + dy, p.z * s));
    mesh(loft([ring(1, 0), ring(1.03, H * 0.5), ring(1.05, H)]), gold, g, 'item');
    mesh(loft([ring(0.985, 0), ring(1.015, H * 0.5), ring(1.035, H)]), col('#a16207', { roughness: 0.5, metalness: 0.6, side: THREE.BackSide }), g, 'item');
    tube(ring(1.005, 0.004), 0.017, gold, g, true, 144); tube(ring(1.045, H), 0.015, gold, g, true, 144);
    for (let k = 0; k < 8; k++) {
      const i = Math.round((k + 0.5) * 72 / 8) % 72, p = ring(1.045, H)[i], out = new THREE.Vector3(p.x, 0, p.z).normalize();
      const sp = grp(g); sp.position.copy(p); orient(sp, UP.clone().addScaledVector(out, 0.22));
      const c = cone(0.05, 0.16, gold, sp, 4); c.position.y = 0.075; c.rotation.y = Math.PI / 4;
      mesh(new THREE.SphereGeometry(0.026, 12, 10), gold, sp, 'item').position.y = 0.165;
    }
    [['#ef4444', 0], ['#3b82f6', 0.62], ['#10b981', -0.62]].forEach(([c2, a]) => {
      const i = Math.round(((a + Math.PI) / (2 * Math.PI)) * 72) % 72, p = ring(1.03, H * 0.48)[i], n = new THREE.Vector3(p.x, 0, p.z).normalize();
      const gem = mesh(new THREE.OctahedronGeometry(0.042), new THREE.MeshPhysicalMaterial({ color: c2, roughness: 0.05, metalness: 0.1, clearcoat: 1, emissive: c2, emissiveIntensity: 0.25 }), g, 'item');
      gem.position.copy(p).addScaledVector(n, 0.012); gem.scale.set(1, 1.2, 0.55); gem.lookAt(gem.position.clone().add(n));
    });
    return g;
  },
  /* tops are textures on the shirt; hoodie adds a hood */
  hoodie_hood: () => {
    // the hood lies rolled round the back of the neck, shoulder to shoulder, pressed onto the body so it fits any build
    const g = grp(null); const m = col('#64748b', { roughness: 0.85, clearcoat: 0, sheen: 0.6 });
    const ring = neckRing(0.08, { out: 0.02, from: 1.1, to: Math.PI * 2 - 1.1, n: 40 }), y0 = ring[0].y;
    soft(tube(ring, 0.08, m, g, false, 48)); [ring[0], ring[ring.length - 1]].forEach((p) => { soft(mesh(new THREE.SphereGeometry(0.08, 20, 14), m, g, 'item')).position.copy(p); });
    const cord = col('#e2e8f0', { roughness: 0.8 });
    [-1, 1].forEach((sd) => { const a = snapTo(bodySdf, new THREE.Vector3(sd * 0.1, y0 - 0.02, 0.33), 0.04), b = snapTo(bodySdf, new THREE.Vector3(sd * 0.11, y0 - 0.17, 0.34), 0.04); soft(tube([a, a.clone().lerp(b, 0.5), b], 0.009, cord, g, false, 10)); soft(mesh(new THREE.SphereGeometry(0.016, 10, 8), cord, g, 'item')).position.copy(b); });
    return g;
  },
  /* neck (bodyG) */
  bowtie: () => { const g = firm(bowShape(null, '#f43f5e', '#be123c', 0.72)); g.position.set(0, 0.6, 0.36); return g; },
  scarf: () => {
    const g = grp(null), m = col('#10b981', { roughness: 0.9, clearcoat: 0, sheen: 1, sheenColor: new THREE.Color('#a7f3d0') });
    const ring = neckRing(0.07), f = ring[ring.length / 2]; // the front
    soft(tube(ring, 0.07, m, g, true, 96));
    const tail = soft(mesh(new RoundedBoxGeometry(0.14, 0.34, 0.05, 3, 0.02), col('#047857', { roughness: 0.9, clearcoat: 0 }), g, 'item'));
    const ty = f.y - 0.17; tail.position.set(0.17, ty, surfZ(BODY, BODY_R, 0.17, ty - BODY_Y) + 0.032); tail.rotation.z = 0.14;
    return g;
  },
  chain: () => {
    const g = grp(null), ring = neckRing(0.018, { dip: 0.19 }), f = ring[ring.length / 2];
    const mat = M.gold.clone(); mat.bumpMap = chainBump; mat.bumpScale = 2; soft(tube(ring, 0.018, mat, g, true, 120));
    const cy = f.y - 0.065, coin = firm(mesh(new THREE.CylinderGeometry(0.068, 0.068, 0.022, 32), M.gold, g, 'item')); coin.rotation.x = Math.PI / 2; coin.position.set(0, cy, surfZ(BODY, BODY_R, 0, cy - BODY_Y) + 0.016);
    return g;
  },
  chain67: () => {
    const g = grp(null), ring = neckRing(0.022, { dip: 0.16 }), f = ring[ring.length / 2];
    const mat = M.silver.clone(); mat.bumpMap = chainBump; mat.bumpScale = 3; soft(tube(ring, 0.022, mat, g, true, 120));
    const pend = firm(grp(g, 0, f.y + 0.005, surfZ(BODY, BODY_R, 0, f.y - 0.11 - BODY_Y) + 0.04));
    const shp = new THREE.Shape(); const w = 0.24, h = 0.16, r = 0.045; shp.moveTo(-w / 2 + r, -h / 2); shp.lineTo(w / 2 - r, -h / 2); shp.quadraticCurveTo(w / 2, -h / 2, w / 2, -h / 2 + r); shp.lineTo(w / 2, h / 2 - r); shp.quadraticCurveTo(w / 2, h / 2, w / 2 - r, h / 2); shp.lineTo(-w / 2 + r, h / 2); shp.quadraticCurveTo(-w / 2, h / 2, -w / 2, h / 2 - r); shp.lineTo(-w / 2, -h / 2 + r); shp.quadraticCurveTo(-w / 2, -h / 2, -w / 2 + r, -h / 2);
    const plaque = mesh(new THREE.ExtrudeGeometry(shp, { depth: 0.025, bevelEnabled: true, bevelThickness: 0.01, bevelSize: 0.01, bevelSegments: 3 }), M.gold, pend, 'item'); plaque.position.set(0, -0.11, -0.005);
    const faceT = canvasTex(256, 172, (x, W, H) => { const gr = x.createLinearGradient(0, 0, 0, H); gr.addColorStop(0, '#fff3c4'); gr.addColorStop(0.5, '#f5c542'); gr.addColorStop(1, '#b7791f'); x.clearRect(0, 0, W, H); x.font = `800 ${H * 0.82}px 'DM Sans', 'Arial Black', Arial, sans-serif`; x.textAlign = 'center'; x.textBaseline = 'middle'; x.lineWidth = 10; x.strokeStyle = '#7c4a03'; x.strokeText('67', W / 2, H * 0.56); x.fillStyle = gr; x.fillText('67', W / 2, H * 0.56); x.fillStyle = '#ffffff'; for (let i = 0; i < 22; i++) { const t = i / 22; const px = t < 0.5 ? lerp(10, W - 10, t * 2) : lerp(W - 10, 10, (t - 0.5) * 2); const py = t < 0.5 ? 9 : H - 9; x.beginPath(); x.arc(px, py, 5, 0, 7); x.fill(); } });
    const label = new THREE.Mesh(new THREE.PlaneGeometry(0.235, 0.158), new THREE.MeshPhysicalMaterial({ map: faceT, transparent: true, metalness: 0.7, roughness: 0.25, emissive: '#ffffff', emissiveMap: faceT, emissiveIntensity: 0.35 })); label.position.set(0, -0.11, 0.032); label.userData.part = 'item'; pend.add(label);
    const bail = mesh(new THREE.TorusGeometry(0.025, 0.008, 8, 16), M.silver, pend, 'item'); bail.position.y = -0.02;
    onFrame(pend, (t) => { pend.rotation.z = Math.sin(t * 1.7) * 0.06; });
    pend.userData.sparkle = true; return g;
  },
  // ---- Pro: one for every slot (neck, hand, back, bag, watch; hats, tops and glasses are with theirs) ----
  icechain: () => {
    // a heavy silver chain with a big round diamond pendant that catches the light
    const g = grp(null), ring = neckRing(0.024, { dip: 0.2 }), f = ring[ring.length / 2];
    const mat = M.silver.clone(); mat.bumpMap = chainBump; mat.bumpScale = 3; soft(tube(ring, 0.024, mat, g, true, 120));
    const cy = f.y - 0.08, pend = firm(grp(g, 0, cy, surfZ(BODY, BODY_R, 0, cy - BODY_Y) + 0.035));
    mesh(new THREE.TorusGeometry(0.07, 0.016, 12, 36), M.silver, pend, 'item');
    const gem = mesh(new THREE.OctahedronGeometry(0.06, 0), new THREE.MeshPhysicalMaterial({ color: '#e0f2fe', roughness: 0, clearcoat: 1, emissive: '#7dd3fc', emissiveIntensity: 0.45 }), pend, 'item');
    gem.scale.set(1, 1, 0.45); onFrame(gem, (t) => { gem.rotation.z = Math.sin(t * 1.3) * 0.3; });
    pend.userData.sparkle = true; return g;
  },
  trophy: () => {
    // a gold cup: the hand wraps the stem, the bowl and its two handles stand above the fist
    const g = grp(null), gold = new THREE.MeshPhysicalMaterial({ color: '#f5c542', metalness: 0.55, roughness: 0.25, clearcoat: 0.8, emissive: new THREE.Color('#7c5a00'), emissiveIntensity: 0.25 });
    mesh(new THREE.CylinderGeometry(0.058, 0.058, 0.18, 28), gold, g, 'item');
    mesh(new THREE.CylinderGeometry(0.09, 0.1, 0.04, 28), gold, g, 'item').position.y = -0.11;
    const bowl = mesh(new THREE.LatheGeometry([[0.06, 0], [0.11, 0.04], [0.15, 0.12], [0.16, 0.22], [0.15, 0.23]].map(([x, y]) => new THREE.Vector2(x, y)), 40), new THREE.MeshPhysicalMaterial({ color: '#f5c542', metalness: 0.55, roughness: 0.22, clearcoat: 0.8, emissive: new THREE.Color('#7c5a00'), emissiveIntensity: 0.25, side: THREE.DoubleSide }), g, 'item');
    bowl.position.y = 0.09;
    [-1, 1].forEach((sd) => { const h = mesh(new THREE.TorusGeometry(0.055, 0.014, 10, 24, Math.PI * 1.2), gold, g, 'item'); h.position.set(sd * 0.16, 0.22, 0); h.rotation.z = sd > 0 ? -Math.PI * 0.6 : Math.PI * 1.6; });
    const star = mesh(new THREE.CircleGeometry(0.04, 5), col('#ffffff', { roughness: 0.3 }), g, 'item'); star.position.set(0, 0.2, 0.152);
    g.userData.sparkle = true; return g;
  },
  /* hand (left hand, kept upright) */
  matcha: () => {
    const g = grp(null, 0, 0.0, 0.0);
    const liquidT = canvasTex(64, 256, (x, W, H) => { const gr = x.createLinearGradient(0, 0, 0, H); gr.addColorStop(0, '#9bd067'); gr.addColorStop(0.42, '#7cb342'); gr.addColorStop(0.55, '#c8dfa6'); gr.addColorStop(0.62, '#f4f1e6'); gr.addColorStop(1, '#f7f4ea'); x.fillStyle = gr; x.fillRect(0, 0, W, H); x.fillStyle = 'rgba(124,179,66,0.5)'; for (let i = 0; i < 5; i++) { x.beginPath(); x.ellipse(rand(0, W), rand(H * 0.5, H * 0.75), rand(6, 16), rand(10, 26), 0, 0, 7); x.fill(); } });
    mesh(new THREE.CylinderGeometry(0.088, 0.07, 0.22, 32), new THREE.MeshPhysicalMaterial({ map: liquidT, roughness: 0.25, clearcoat: 0.5 }), g, 'item').position.y = 0.0;
    const cup = mesh(new THREE.CylinderGeometry(0.098, 0.078, 0.27, 32, 1, true), M.glass, g, 'item'); cup.position.y = 0.02; cup.castShadow = false;
    const lid = mesh(new THREE.SphereGeometry(0.1, 28, 12, 0, Math.PI * 2, 0, Math.PI / 2), M.glass, g, 'item'); lid.scale.y = 0.42; lid.position.y = 0.155; lid.castShadow = false;
    const rim2 = mesh(new THREE.TorusGeometry(0.099, 0.008, 8, 32), col('#e2e8f0'), g, 'item'); rim2.rotation.x = Math.PI / 2; rim2.position.y = 0.155;
    for (let i = 0; i < 3; i++) { const ice = mesh(new RoundedBoxGeometry(0.055, 0.055, 0.055, 2, 0.012), new THREE.MeshPhysicalMaterial({ color: '#e0f2fe', roughness: 0.05, transparent: true, opacity: 0.55, clearcoat: 1 }), g, 'item'); ice.position.set(rand(-0.03, 0.03), 0.075 + i * 0.02, rand(-0.03, 0.03)); ice.rotation.set(rand(0, 3), rand(0, 3), 0); }
    const straw = mesh(new THREE.CylinderGeometry(0.013, 0.013, 0.36, 12), col('#34d399', { roughness: 0.3 }), g, 'item'); straw.position.set(0.03, 0.2, 0); straw.rotation.z = -0.18;
    const sleeveC = mesh(new THREE.CylinderGeometry(0.094, 0.084, 0.07, 32, 1, true), col('#f4f1e6', { roughness: 0.9, clearcoat: 0, side: THREE.DoubleSide }), g, 'item'); sleeveC.position.y = 0.03;
    const leafT = canvasTex(128, 40, (x, W, H) => { x.fillStyle = '#f4f1e6'; x.fillRect(0, 0, W, H); x.fillStyle = '#4d7c0f'; x.beginPath(); x.ellipse(W * 0.5, H * 0.5, 16, 8, -0.5, 0, 7); x.fill(); x.font = `700 14px 'DM Sans', Arial`; x.fillStyle = '#365314'; x.textAlign = 'left'; x.fillText('matcha', W * 0.6, H * 0.62); x.textAlign = 'right'; x.fillText('matcha', W * 0.4, H * 0.62); });
    sleeveC.material = new THREE.MeshPhysicalMaterial({ map: leafT, roughness: 0.9, side: THREE.DoubleSide });
    return g;
  },
  boba: () => {
    const g = grp(null, 0, 0.0, 0.0);
    mesh(new THREE.CylinderGeometry(0.088, 0.07, 0.22, 32), col('#c08457', { roughness: 0.3 }), g, 'item');
    const cup = mesh(new THREE.CylinderGeometry(0.098, 0.078, 0.27, 32, 1, true), M.glass, g, 'item'); cup.position.y = 0.02; cup.castShadow = false;
    const film = mesh(new THREE.CircleGeometry(0.1, 32), new THREE.MeshPhysicalMaterial({ color: '#fbcfe8', transparent: true, opacity: 0.7, roughness: 0.1, clearcoat: 1 }), g, 'item'); film.rotation.x = -Math.PI / 2; film.position.y = 0.155;
    const pearl = col('#1f1308', { roughness: 0.15, clearcoat: 1 });
    for (let i = 0; i < 12; i++) { const a = i * 2.4; const p = mesh(new THREE.SphereGeometry(0.019, 12, 10), pearl, g, 'item'); p.position.set(Math.cos(a) * 0.045 * (i % 3 ? 1 : 0.4), -0.085 + Math.floor(i / 6) * 0.03, Math.sin(a) * 0.045 * (i % 3 ? 1 : 0.4)); }
    const straw = mesh(new THREE.CylinderGeometry(0.02, 0.02, 0.38, 14), col('#f472b6', { roughness: 0.3 }), g, 'item'); straw.position.set(0.025, 0.19, 0); straw.rotation.z = -0.16;
    return g;
  },
  coin: () => { const g = grp(null, 0, 0, 0); g.userData.baseY = 0.11; buckMesh(0.13, 0.034, g, 'item'); g.userData.sparkle = true; return g; }, // a Stash Buck
  // The string leans out from the hand so the balloon floats beside the head, never through it.
  balloon: () => {
    // a string of 10 links hanging off the fist, pulled up by the balloon and swung by Stash's moves (verlet)
    const g = grp(null); const N = 10, LEN = 0.82, seg = LEN / N;
    const pts = Array.from({ length: N + 1 }, (_, i) => new THREE.Vector3(-0.35 * (i / N), seg * i, 0.08 * (i / N)));
    const prev = pts.map((v) => v.clone()); const world = pts.map(() => new THREE.Vector3()); let primed = false;
    const geo = new THREE.BufferGeometry().setFromPoints(pts); const line = new THREE.Line(geo, new THREE.LineBasicMaterial({ color: '#e2e8f0' })); g.add(line);
    const b = grp(g); const ball = mesh(new THREE.SphereGeometry(0.2, 40, 28), col('#fb7185', { roughness: 0.1, clearcoat: 1 }), b, 'item'); ball.scale.set(1, 1.16, 1); ball.position.y = 0.23;
    const shine = mesh(new THREE.SphereGeometry(0.04, 12, 10), new THREE.MeshBasicMaterial({ color: '#ffffff', transparent: true, opacity: 0.6 }), b, 'item'); shine.position.set(-0.07, 0.33, 0.15); shine.scale.set(1, 1.6, 0.4);
    cone(0.035, 0.05, col('#e11d48'), b).position.y = 0.0;
    const anchor = new THREE.Vector3(), tmp = new THREE.Vector3();
    onFrame(g, (t, dt) => {
      if (!visibleChain(g)) { primed = false; return; }
      g.updateWorldMatrix(true, false); g.getWorldPosition(anchor);
      if (!primed) { for (let i = 0; i <= N; i++) { world[i].copy(pts[i]).applyMatrix4(g.matrixWorld); prev[i].copy(world[i]); } primed = true; }
      const step = Math.min(dt || 0.016, 0.033);
      for (let i = 1; i <= N; i++) { // verlet: lift near the balloon, a little sway in the air
        const v = tmp.copy(world[i]).sub(prev[i]).multiplyScalar(0.94); prev[i].copy(world[i]);
        const lift = i === N ? 3.2 : 0.6; world[i].add(v); world[i].y += lift * step * step; world[i].x += Math.sin(t * 1.1 + i) * 0.00012;
      }
      world[0].copy(anchor);
      for (let k = 0; k < 6; k++) for (let i = 0; i < N; i++) { // keep each link the same length
        const a = world[i], c = world[i + 1]; tmp.copy(c).sub(a); const d = tmp.length() || 1e-6; const diff = (d - seg * root.scale.y) / d;
        if (i === 0) c.addScaledVector(tmp, -diff); else { a.addScaledVector(tmp, 0.5 * diff); c.addScaledVector(tmp, -0.5 * diff); }
      }
      // keep the balloon off Stash's head
      // (the ball, not just the knot: its centre sits 0.23 above the knot, measured against the head's real shape)
      const c = headG.worldToLocal(world[N].clone().add(new THREE.Vector3(0, 0.23 * root.scale.y, 0)));
      const gap = sdRoundBox(c, HEAD, HEAD_R) - 0.26;
      if (gap < 0) { const pushed = c.clone().addScaledVector(sdfNormal(headSdf(HEADFIT.full), c), -gap); world[N].add(headG.localToWorld(pushed).sub(headG.localToWorld(c.clone()))); }
      // and off its (maybe round) body and its ear pods
      if (visibleChain(body)) [[0.23, 0.27], [0, 0.07]].forEach(([up, rad]) => { // the ball, then the knot under it
        const bc = body.worldToLocal(world[N].clone().add(new THREE.Vector3(0, up * root.scale.y, 0)));
        const bg = sdRoundBox(bc, BODY, BODY_R) - (rad + 0.04) / Math.max(1e-3, Math.min(bodyG.scale.x, bodyG.scale.y, bodyG.scale.z) * root.scale.x); // a top sits a little proud of the body
        if (bg < 0) { const sdfB = (q) => sdRoundBox(q, BODY, BODY_R); const pushed = bc.clone().addScaledVector(sdfNormal(sdfB, bc), -bg); world[N].add(body.localToWorld(pushed).sub(body.localToWorld(bc.clone()))); }
      });
      pods.forEach((pd) => { if (!visibleChain(pd)) return; pd.getWorldPosition(tmp); const ball = world[N].clone().add(new THREE.Vector3(0, 0.23 * root.scale.y, 0)); const d = ball.distanceTo(tmp), min = (0.135 + 0.26) * root.scale.y; if (d < min) world[N].add(ball.sub(tmp).multiplyScalar((min - d) / Math.max(d, 1e-4))); });
      const inv = new THREE.Matrix4().copy(g.matrixWorld).invert(); const p = geo.attributes.position;
      for (let i = 0; i <= N; i++) { tmp.copy(world[i]).applyMatrix4(inv); p.setXYZ(i, tmp.x, tmp.y, tmp.z); }
      p.needsUpdate = true; geo.computeBoundingSphere();
      tmp.copy(world[N]).applyMatrix4(inv); b.position.copy(tmp);
      const dir = world[N].clone().sub(world[N - 1]).normalize(); b.rotation.z = -Math.atan2(dir.x, dir.y) * 0.6; b.rotation.x = Math.atan2(dir.z, dir.y) * 0.6;
    });
    return g;
  },
  /* back */
  backpack: () => {
    // a soft pack pressed against the curve of the back, high under the head, with a branded pocket and padded straps
    const g = grp(null); const m = col('#f59e0b', { roughness: 0.62, sheen: 0.3 }), dk = col('#b45309', { roughness: 0.6 });
    const W = 0.6, H = 0.46, D = 0.24, cy = 0.47, z0 = -0.312;
    const pack = new RoundedBoxGeometry(W, H, D, 6, 0.1); pack.translate(0, cy, z0 - D / 2); hugBody(pack, -1, z0, D, 0.008);
    mesh(pack, m, g, 'item');
    const pk = new RoundedBoxGeometry(0.42, 0.24, 0.09, 4, 0.04); pk.translate(0, cy - 0.07, z0 - D + 0.015); mesh(pk, dk, g, 'item');
    const badge = logoBadge(g, 0.15, { bg: '#78350f', size: 0.8, roughness: 0.6 }); badge.rotation.y = Math.PI; badge.position.set(0, cy - 0.06, z0 - D - 0.032);
    tube([new THREE.Vector3(-0.22, cy + 0.17, z0 - D + 0.01), new THREE.Vector3(-0.1, cy + 0.215, z0 - D * 0.55), new THREE.Vector3(0.1, cy + 0.215, z0 - D * 0.55), new THREE.Vector3(0.22, cy + 0.17, z0 - D + 0.01)], 0.008, dk, g, false, 24); // zip
    const pull = mesh(new RoundedBoxGeometry(0.03, 0.05, 0.012, 2, 0.005), M.silver, g, 'item'); pull.position.set(0.22, cy + 0.15, z0 - D + 0.0);
    const handle = mesh(new THREE.TorusGeometry(0.06, 0.016, 8, 20, Math.PI), dk, g, 'item'); handle.position.set(0, cy + H / 2 - 0.01, z0 - D * 0.45);
    shoulderStraps(g, col('#92400e', { roughness: 0.7 }), cy - 0.16, cy + 0.2);
    return g;
  },
  cape: () => makeCape('#8b5cf6', '#6d28d9'),
  wings: () => {
    // fairy wings from the shoulder blades, leaning back so the tips clear the head, beating slowly
    const g = grp(null); const shp = new THREE.Shape(); shp.moveTo(0, 0); shp.bezierCurveTo(0.15, 0.35, 0.55, 0.58, 0.8, 0.52); shp.quadraticCurveTo(0.74, 0.32, 0.65, 0.34); shp.quadraticCurveTo(0.58, 0.16, 0.47, 0.2); shp.quadraticCurveTo(0.37, 0.02, 0.26, 0.08); shp.quadraticCurveTo(0.13, -0.08, 0, 0);
    const geo = new THREE.ExtrudeGeometry(shp, { depth: 0.022, bevelEnabled: true, bevelThickness: 0.01, bevelSize: 0.01, bevelSegments: 2 }); geo.translate(0, 0, -0.011);
    const m = new THREE.MeshPhysicalMaterial({ color: '#e0f2fe', roughness: 0.25, sheen: 1, sheenColor: new THREE.Color('#bae6fd'), clearcoat: 0.6, iridescence: 0.7, transmission: 0.25, thickness: 0.05 });
    const hub = new RoundedBoxGeometry(0.22, 0.16, 0.1, 3, 0.045); hub.translate(0, 0.52, -0.36); hugBody(hub, -1, -0.312, 0.1, 0.006);
    mesh(hub, col('#e0f2fe', { roughness: 0.35, clearcoat: 0.6 }), g, 'item');
    const ws = [-1, 1].map((s) => { const pv = grp(g, s * 0.07, 0.5, -0.41); const tilt = grp(pv); tilt.rotation.set(-0.62, 0, s * 0.18); const w = mesh(geo, m, tilt, 'item'); w.scale.x = s; return pv; });
    onFrame(g, (t) => { const f = 0.28 + Math.sin(t * 4.2) * 0.2; ws[0].rotation.y = f; ws[1].rotation.y = -f; });
    return g;
  },
  jetpack: () => {
    const g = grp(null); const dark = col('#334155', { roughness: 0.4, clearcoat: 0.5 });
    const z0 = -0.312, cy = 0.47;
    const plate = new RoundedBoxGeometry(0.5, 0.4, 0.09, 4, 0.04); plate.translate(0, cy, z0 - 0.045); hugBody(plate, -1, z0, 0.09, 0.006); mesh(plate, dark, g, 'item');
    const tankT = canvasTex(512, 256, (x, W, H) => { const gr = x.createLinearGradient(0, 0, W, 0); gr.addColorStop(0, '#94a3b8'); gr.addColorStop(0.5, '#e2e8f0'); gr.addColorStop(1, '#94a3b8'); x.fillStyle = '#cbd5e1'; x.fillRect(0, 0, W, H); x.fillStyle = '#ef4444'; x.fillRect(0, H * 0.06, W, H * 0.07); x.fillRect(0, H * 0.87, W, H * 0.07); drawLogo(x, W * 0.5, H * 0.5, H * 0.46, { fg: '#0f172a', dot: '#16a34a' }); });
    const tankM = new THREE.MeshPhysicalMaterial({ map: tankT, metalness: 0.75, roughness: 0.28, clearcoat: 0.6 });
    [-1, 1].forEach((s) => {
      const x0 = s * 0.155, zc = z0 - 0.09 - 0.075;
      mesh(new THREE.CylinderGeometry(0.105, 0.105, 0.36, 32), tankM, g, 'item').position.set(x0, cy + 0.02, zc);
      dome(0.105, 0.1, 0.105, col('#ef4444', { roughness: 0.3, clearcoat: 1 }), g).position.set(x0, cy + 0.2, zc);
      mesh(new THREE.CylinderGeometry(0.058, 0.085, 0.08, 20), dark, g, 'item').position.set(x0, cy - 0.2, zc);
      const fl = new THREE.Mesh(new THREE.ConeGeometry(0.07, 0.3, 16), new THREE.MeshBasicMaterial({ color: '#fb923c', transparent: true, opacity: 0.85, blending: THREE.AdditiveBlending, depthWrite: false })); fl.rotation.x = Math.PI; fl.position.set(x0, cy - 0.38, zc); g.add(fl);
      const fl2 = new THREE.Mesh(new THREE.ConeGeometry(0.035, 0.18, 12), new THREE.MeshBasicMaterial({ color: '#fde68a', transparent: true, opacity: 0.95, blending: THREE.AdditiveBlending, depthWrite: false })); fl2.rotation.x = Math.PI; fl2.position.set(x0, cy - 0.33, zc); g.add(fl2);
      onFrame(fl, () => { const k = 0.8 + Math.random() * 0.45; fl.scale.set(1, k, 1); fl2.scale.set(1, 0.7 + Math.random() * 0.5, 1); });
    });
    shoulderStraps(g, col('#1f2937', { roughness: 0.6 }), cy - 0.14, cy + 0.18);
    g.userData.hover = true; return g;
  },
  goldpack: () => {
    // the backpack in black and gold, with a gold Stash badge
    const g = grp(null); const m = col('#111827', { roughness: 0.5, clearcoat: 0.4 }), dk = col('#c9a227', { roughness: 0.3, metalness: 0.8 });
    const W = 0.6, H = 0.46, D = 0.24, cy = 0.47, z0 = -0.312;
    const pack = new RoundedBoxGeometry(W, H, D, 6, 0.1); pack.translate(0, cy, z0 - D / 2); hugBody(pack, -1, z0, D, 0.008);
    mesh(pack, m, g, 'item');
    const pk = new RoundedBoxGeometry(0.42, 0.24, 0.09, 4, 0.04); pk.translate(0, cy - 0.07, z0 - D + 0.015); mesh(pk, col('#1f2937', { roughness: 0.5 }), g, 'item');
    const badge = logoBadge(g, 0.15, { bg: '#c9a227', fg: '#111827', size: 0.8, roughness: 0.3 }); badge.rotation.y = Math.PI; badge.position.set(0, cy - 0.06, z0 - D - 0.032);
    tube([new THREE.Vector3(-0.22, cy + 0.17, z0 - D + 0.01), new THREE.Vector3(-0.1, cy + 0.215, z0 - D * 0.55), new THREE.Vector3(0.1, cy + 0.215, z0 - D * 0.55), new THREE.Vector3(0.22, cy + 0.17, z0 - D + 0.01)], 0.008, dk, g, false, 24);
    const handle = soft(mesh(new THREE.TorusGeometry(0.06, 0.016, 8, 20, Math.PI), dk, g, 'item')); // the carry loop gives way to a backward head tilt handle.position.set(0, cy + H / 2 - 0.01, z0 - D * 0.75);
    shoulderStraps(g, col('#c9a227', { roughness: 0.35, metalness: 0.6 }), cy - 0.16, cy + 0.2);
    g.userData.sparkle = true; return g;
  },
  /* bags */
  bumbag: () => {
    // a belt pressed round the waist and a pouch that sits on the tummy
    const g = grp(null); const pts = []; for (let i = 0; i < 16; i++) { const a = (i / 16) * Math.PI * 2; pts.push(new THREE.Vector3(Math.sin(a) * 0.42, 0.37, Math.cos(a) * 0.34)); }
    mesh(strapGeo(bodySdf, pts, { w: 0.045, t: 0.014, off: 0.01, closed: true, seg: 120 }), col('#1f2937', { roughness: 0.6 }), g, 'item');
    const z0 = 0.31; const pouch = new RoundedBoxGeometry(0.34, 0.17, 0.12, 4, 0.055); pouch.translate(0, 0.35, z0 + 0.06); hugBody(pouch, 1, z0, 0.12, 0.012);
    mesh(pouch, col('#ec4899', { roughness: 0.5 }), g, 'item');
    const fz = z0 + 0.12 + 0.002, zip = mesh(new THREE.BoxGeometry(0.27, 0.008, 0.008), col('#9d174d'), g, 'item'); zip.position.set(0, 0.395, fz - 0.01);
    const badge = logoBadge(g, 0.085, { bg: '#ffffff', fg: '#ec4899', dot: '#22c55e', size: 0.8 }); badge.position.set(0, 0.338, fz);
    const pull = mesh(new RoundedBoxGeometry(0.02, 0.035, 0.008, 2, 0.004), M.silver, g, 'item'); pull.position.set(0.12, 0.38, fz);
    return g;
  },
  crossbody: () => {
    const g = grp(null);
    const pts = [new THREE.Vector3(0.3, 0.8, 0.0), new THREE.Vector3(0.22, 0.7, 0.3), new THREE.Vector3(0, 0.52, 0.33), new THREE.Vector3(-0.24, 0.36, 0.3), new THREE.Vector3(-0.42, 0.3, 0.0), new THREE.Vector3(-0.24, 0.38, -0.3), new THREE.Vector3(0.02, 0.56, -0.33), new THREE.Vector3(0.24, 0.72, -0.28)];
    mesh(strapGeo(bodySdf, pts, { w: 0.04, t: 0.012, off: 0.01, closed: true, seg: 120 }), col('#7c2d12', { roughness: 0.6 }), g, 'item').userData.underHead = true;
    const z0 = 0.27; const bag = new RoundedBoxGeometry(0.25, 0.2, 0.08, 3, 0.03); bag.translate(-0.26, 0.31, z0 + 0.04); hugBody(bag, 1, z0, 0.08, 0.012);
    mesh(bag, col('#a16207', { roughness: 0.55 }), g, 'item');
    const fz = surfZ(BODY, BODY_R, -0.26, 0.36 - BODY_Y) + 0.012 + 0.08;
    const flap = mesh(new RoundedBoxGeometry(0.25, 0.1, 0.02, 3, 0.008), col('#854d0e', { roughness: 0.55 }), g, 'item'); flap.position.set(-0.26, 0.37, fz); flap.rotation.y = -0.35;
    const badge = logoBadge(g, 0.07, { bg: '#fde68a', fg: '#78350f', dot: '#16a34a', size: 0.8, round: true }); badge.position.set(-0.26, 0.36, fz + 0.012); badge.rotation.y = -0.35;
    return g;
  },
  designer: () => {
    // a quilted black bag on a gold chain, worn across the body, with a gold clasp
    const g = grp(null);
    const pts = [new THREE.Vector3(0.3, 0.8, 0.0), new THREE.Vector3(0.22, 0.7, 0.3), new THREE.Vector3(0, 0.52, 0.33), new THREE.Vector3(-0.24, 0.36, 0.3), new THREE.Vector3(-0.42, 0.3, 0.0), new THREE.Vector3(-0.24, 0.38, -0.3), new THREE.Vector3(0.02, 0.56, -0.33), new THREE.Vector3(0.24, 0.72, -0.28)];
    const chain = M.gold.clone(); chain.bumpMap = chainBump; chain.bumpScale = 2;
    mesh(strapGeo(bodySdf, pts, { w: 0.026, t: 0.014, off: 0.01, closed: true, seg: 120 }), chain, g, 'item').userData.underHead = true;
    const quilt = canvasTex(256, 256, (x, W, H) => { x.fillStyle = '#111111'; x.fillRect(0, 0, W, H); x.strokeStyle = 'rgba(255,255,255,0.13)'; x.lineWidth = 3; for (let i = -W; i < W * 2; i += 42) { x.beginPath(); x.moveTo(i, 0); x.lineTo(i + H, H); x.stroke(); x.beginPath(); x.moveTo(i, H); x.lineTo(i + H, 0); x.stroke(); } });
    const z0 = 0.27; const bag = new RoundedBoxGeometry(0.27, 0.2, 0.08, 3, 0.03); bag.translate(-0.26, 0.31, z0 + 0.04); hugBody(bag, 1, z0, 0.08, 0.012);
    mesh(bag, new THREE.MeshPhysicalMaterial({ map: quilt, roughness: 0.45, clearcoat: 0.5 }), g, 'item');
    const fz = surfZ(BODY, BODY_R, -0.26, 0.36 - BODY_Y) + 0.012 + 0.08;
    const flap = mesh(new RoundedBoxGeometry(0.27, 0.1, 0.02, 3, 0.008), col('#0a0a0a', { roughness: 0.4, clearcoat: 0.6 }), g, 'item'); flap.position.set(-0.26, 0.37, fz); flap.rotation.y = -0.35;
    const clasp = mesh(new THREE.TorusGeometry(0.022, 0.008, 8, 20), M.gold, g, 'item'); clasp.position.set(-0.255, 0.335, fz + 0.016); clasp.rotation.y = -0.35;
    g.userData.sparkle = true; return g;
  },
  moneysack: () => { const g = grp(null, 0.85, 0, 0.3); const prof = [[0.001, 0], [0.12, 0.01], [0.2, 0.06], [0.23, 0.15], [0.2, 0.25], [0.12, 0.31], [0.06, 0.34], [0.08, 0.38], [0.11, 0.41], [0.001, 0.42]].map(([x, y]) => new THREE.Vector2(x, y)); const sackT = canvasTex(256, 128, (x, W, H) => { x.fillStyle = '#d6b37a'; x.fillRect(0, 0, W, H); x.fillStyle = '#78350f'; x.font = `800 ${H * 0.5}px 'DM Sans', Arial`; x.textAlign = 'center'; x.textBaseline = 'middle'; x.fillText('£', W * 0.5, H * 0.58); }); const sack = mesh(new THREE.LatheGeometry(prof, 36, Math.PI), new THREE.MeshPhysicalMaterial({ map: sackT, roughness: 0.9, sheen: 0.6 }), g, 'item'); sack.scale.set(1, 1, 0.9); const tie = mesh(new THREE.TorusGeometry(0.065, 0.015, 8, 20), col('#a16207', { roughness: 0.8 }), g, 'item'); tie.rotation.x = Math.PI / 2; tie.position.y = 0.345; g.rotation.set(0, -0.6, -0.05); g.userData.sparkle = true; return g; },
  /* glasses (anchor: between the eyes on the screen) */
  round: () => { const g = grp(null); const m = col('#f59e0b', { roughness: 0.3, metalness: 0.3 }); [-1, 1].forEach((s) => { mesh(new THREE.TorusGeometry(0.125, 0.02, 10, 36), m, g, 'item').position.set(s * 0.18, 0, 0.05); }); const br = mesh(new THREE.CylinderGeometry(0.014, 0.014, 0.11, 8), m, g, 'item'); br.rotation.z = Math.PI / 2; br.position.set(0, 0.03, 0.05); const lens = new THREE.MeshPhysicalMaterial({ color: '#fff7ed', transparent: true, opacity: 0.12, roughness: 0, clearcoat: 1 }); [-1, 1].forEach((s) => { const l = mesh(new THREE.CircleGeometry(0.115, 32), lens, g, 'item'); l.position.set(s * 0.18, 0, 0.05); l.castShadow = false; }); return g; },
  star: () => { const g = grp(null); const s1 = new THREE.Shape(); const hole = new THREE.Path(); for (let i = 0; i < 10; i++) { const a = i / 10 * Math.PI * 2 + Math.PI / 2, r = i % 2 ? 0.075 : 0.16; const x = Math.cos(a) * r, y = Math.sin(a) * r; i ? s1.lineTo(x, y) : s1.moveTo(x, y); const r2 = i % 2 ? 0.045 : 0.105; const hx = Math.cos(a) * r2, hy = Math.sin(a) * r2; i ? hole.lineTo(hx, hy) : hole.moveTo(hx, hy); } s1.holes.push(hole); const geo = new THREE.ExtrudeGeometry(s1, { depth: 0.025, bevelEnabled: true, bevelThickness: 0.01, bevelSize: 0.008, bevelSegments: 2 }); const m = col('#f472b6', { roughness: 0.25 }); [-1, 1].forEach((s) => mesh(geo, m, g, 'item').position.set(s * 0.18, 0, 0.03)); const br = mesh(new THREE.CylinderGeometry(0.014, 0.014, 0.1, 8), m, g, 'item'); br.rotation.z = Math.PI / 2; br.position.set(0, 0.02, 0.045); return g; },
  shades: () => { const g = grp(null); const shp = new THREE.Shape(); const w = 0.28, h = 0.19, r = 0.07; shp.moveTo(-w / 2 + r, -h / 2); shp.lineTo(w / 2 - r, -h / 2); shp.quadraticCurveTo(w / 2, -h / 2, w / 2, -h / 2 + r); shp.lineTo(w / 2, h / 2); shp.lineTo(-w / 2, h / 2); shp.lineTo(-w / 2, -h / 2 + r); shp.quadraticCurveTo(-w / 2, -h / 2, -w / 2 + r, -h / 2); const geo = new THREE.ExtrudeGeometry(shp, { depth: 0.02, bevelEnabled: true, bevelThickness: 0.012, bevelSize: 0.012, bevelSegments: 3 }); const lens = new THREE.MeshPhysicalMaterial({ color: '#0b0f19', roughness: 0.04, clearcoat: 1, transparent: true, opacity: 0.9, metalness: 0.2 }); [-1, 1].forEach((s) => mesh(geo, lens, g, 'item').position.set(s * 0.18, 0, 0.03)); const bar = mesh(new RoundedBoxGeometry(0.62, 0.035, 0.03, 2, 0.012), col('#111827', { roughness: 0.3 }), g, 'item'); bar.position.set(0, 0.095, 0.05); return g; },
  visor: () => { const g = grp(null); const m = new THREE.MeshPhysicalMaterial({ color: '#22d3ee', emissive: '#0891b2', emissiveIntensity: 0.7, roughness: 0.05, transparent: true, opacity: 0.55, clearcoat: 1, side: THREE.DoubleSide, depthWrite: false }); const full = mesh(conformPlane(1.18, 0.22, 0, 0.02, HEAD, HEAD_R, 0.055, 40, 6), m, g, 'item'); const baby = mesh(conformPlane(0.92, 0.18, 0, -0.016, POD, POD_R, 0.05, 40, 6), m, g, 'item'); full.castShadow = baby.castShadow = false; g.userData.full = full; g.userData.baby = baby; const lineM = new THREE.MeshBasicMaterial({ color: '#ecfeff' }); const ln = new THREE.Mesh(conformPlane(0.3, 0.018, -0.3, 0.07, HEAD, HEAD_R, 0.062, 10, 1), lineM); g.add(ln); g.userData.full2 = ln; return g; },
  /* watches (right wrist) */
  /* ---- new hats (anchor: top of head) ---- */
  tophat: (hd = HEADFIT.full) => {
    // the crown rises straight off a rim that hugs the head; the brim curls up at the sides
    const g = grp(null, 0, -hd.half[1], 0); const felt = col('#111827', { roughness: 0.4, clearcoat: 0.5, side: THREE.DoubleSide });
    const A = ringAngles(72), y0 = hd.half[1] - 0.1, H = 0.5;
    const rim = A.map((a) => headAt(hd, a, y0, 0.03));
    const ring = (s, y) => rim.map((p) => new THREE.Vector3(p.x * s, y, p.z * s));
    const prof = [[0, 1], [0.12, 0.98], [0.55, 0.965], [0.9, 0.995], [0.98, 1.0]];
    const rings = prof.map(([t, s]) => ring(s, y0 + t * H));
    rings.push(ring(0.985, y0 + H), ring(0.7, y0 + H), ring(0.3, y0 + H), ring(0, y0 + H));
    mesh(loft(rings), felt, g, 'item');
    mesh(loft([ring(1.012, y0 + 0.012), ring(0.995, y0 + 0.1)]), col('#dc2626', { roughness: 0.55, side: THREE.DoubleSide }), g, 'item');
    const bk = mesh(new RoundedBoxGeometry(0.085, 0.06, 0.02, 2, 0.008), M.gold, g, 'item'); bk.position.copy(ring(1.0, y0 + 0.056)[36]).add(new THREE.Vector3(0, 0, 0.012));
    const brim = mesh(brimGeo(ring(1, y0 + 0.004), A, { w: () => 0.13, dy: (t, a) => (0.08 * Math.pow(Math.sin(a), 2) - 0.012) * t * t, thick: 0.024 }), felt, g, 'item'); brim.castShadow = true;
    return g;
  },
  beret: (hd = HEADFIT.full) => {
    const g = grp(null, 0, -hd.half[1], 0);
    const felt = col('#b91c1c', { roughness: 0.92, clearcoat: 0, sheen: 1, sheenColor: new THREE.Color('#fecaca'), side: THREE.DoubleSide });
    const rim = (a) => hd.half[1] - 0.115 + 0.045 * Math.sin(a); // slouched toward one side
    const band = hatShell(hd, { yb: rim, yt: (a) => rim(a) + 0.045, off: 0.024, m: 3 });
    mesh(band.geo, felt, g, 'item');
    const top = band.rings[band.rings.length - 1], cy = Math.max(...top.map((p) => p.y));
    const prof = [[1, 0], [1.13, 0.025], [1.23, 0.06], [1.25, 0.1], [1.13, 0.145], [0.8, 0.18], [0.42, 0.198], [0, 0.205]];
    const rings = prof.map(([s, h], j) => top.map((p) => new THREE.Vector3(p.x * s + 0.08 * (j / 7) * s, lerp(p.y, cy, smooth(j / 3)) + h, p.z * s)));
    mesh(loft(rings), felt, g, 'item');
    const nub = mesh(new THREE.CylinderGeometry(0.018, 0.028, 0.06, 10), felt, g, 'item'); nub.position.set(0.08, cy + 0.225, 0);
    return g;
  },
  party: (hd = HEADFIT.full) => {
    // perched on the side of the crown, standing square to the head there, beside the antenna
    const g = grp(null, 0, -hd.half[1], 0);
    const stripes = canvasTex(256, 256, (x, W, H) => { x.fillStyle = '#f472b6'; x.fillRect(0, 0, W, H); x.fillStyle = '#fde047'; for (let i = -W; i < W * 2; i += 46) { x.save(); x.translate(i, 0); x.rotate(0.6); x.fillRect(0, -H, 20, H * 3); x.restore(); } x.fillStyle = '#60a5fa'; const r = mulberry(5); for (let i = 0; i < 26; i++) { x.beginPath(); x.arc(r() * W, r() * H, 5, 0, 7); x.fill(); } });
    const base = headPt(hd, Math.PI * 0.4, 0.74, 0), n = sdfNormal(headSdf(hd), base);
    const pv = grp(g); pv.position.copy(base).addScaledVector(n, 0.004); orient(pv, n); // its rim touches the head
    const c1 = mesh(new THREE.ConeGeometry(0.17, 0.42, 40, 1, true), new THREE.MeshPhysicalMaterial({ map: stripes, roughness: 0.55, clearcoat: 0.3, side: THREE.DoubleSide }), pv, 'item'); c1.position.y = 0.21;
    const pom = mesh(new THREE.SphereGeometry(0.055, 18, 14), col('#fde047', { roughness: 0.95, clearcoat: 0, sheen: 1 }), pv, 'item'); pom.position.y = 0.43;
    const ruff = mesh(new THREE.TorusGeometry(0.165, 0.026, 10, 40), col('#ffffff', { roughness: 0.95, clearcoat: 0, sheen: 1 }), pv, 'item'); ruff.rotation.x = Math.PI / 2; ruff.position.y = 0.03;
    onFrame(pom, (t) => { pom.position.x = Math.sin(t * 3) * 0.008; });
    return g;
  },
  chef: (hd = HEADFIT.full) => {
    // a band that hugs the head, then a pleated puff that billows out above it
    const g = grp(null, 0, -hd.half[1], 0), st = hd.screenTop;
    const cotton = col('#f8fafc', { roughness: 0.9, clearcoat: 0, sheen: 0.8, sheenColor: new THREE.Color('#ffffff'), side: THREE.DoubleSide });
    const rim = (a) => st + 0.035 - 0.07 * (1 - Math.cos(a)) / 2;
    const band = hatShell(hd, { yb: rim, yt: (a) => rim(a) + 0.15, off: 0.03, m: 6 });
    mesh(band.geo, cotton, g, 'item');
    const top = band.rings[band.rings.length - 1], cy = Math.max(...top.map((p) => p.y)), A = band.A;
    const prof = [[1.0, 0], [1.1, 0.05], [1.2, 0.15], [1.23, 0.26], [1.15, 0.36], [0.93, 0.43], [0.56, 0.47], [0.22, 0.485], [0, 0.49]];
    const rings = prof.map(([s, h], j) => top.map((p, i) => { const pl = 1 + 0.05 * Math.sin(A[i] * 9) * Math.sin((Math.PI * j) / (prof.length - 1)); return new THREE.Vector3(p.x * s * pl, lerp(p.y, cy, Math.min(1, j / 2)) + h, p.z * s * pl); }));
    mesh(loft(rings), cotton, g, 'item');
    tube(band.rings[0], 0.014, col('#e2e8f0', { roughness: 0.9 }), g, true, 144);
    return g;
  },
  flowercrown: (hd = HEADFIT.full) => {
    const g = grp(null, 0, -hd.half[1], 0);
    const A = ringAngles(64), ring = A.map((a) => headAt(hd, a, hd.half[1] - 0.13, 0.026));
    const vine = col('#16a34a', { roughness: 0.7 }); tube(ring, 0.02, vine, g, true, 128);
    const leafM = col('#22c55e', { roughness: 0.6 });
    for (let i = 2; i < 64; i += 5) { const p = ring[i], q = ring[(i + 1) % 64]; const lf = mesh(new THREE.SphereGeometry(1, 12, 8), leafM, g, 'item'); lf.position.copy(p).add(new THREE.Vector3(0, 0.012, 0)); lf.scale.set(0.045, 0.012, 0.022); lf.lookAt(q.clone().add(new THREE.Vector3(0, 0.04, 0))); }
    const cols = ['#f9a8d4', '#fde047', '#ffffff', '#c4b5fd', '#fb7185', '#fde047', '#f9a8d4', '#ffffff', '#c4b5fd'];
    cols.forEach((c2, k) => {
      const p = ring[Math.round((k * 64) / cols.length) % 64], n = new THREE.Vector3(p.x, 0, p.z).normalize().add(new THREE.Vector3(0, 0.75, 0)).normalize();
      const fl = grp(g); fl.position.copy(p).addScaledVector(n, 0.012); fl.quaternion.setFromUnitVectors(new THREE.Vector3(0, 0, 1), n);
      for (let b = 0; b < 5; b++) { const ang = (b / 5) * Math.PI * 2; const pet = mesh(new THREE.SphereGeometry(0.035, 12, 10), col(c2, { roughness: 0.5, sheen: 1 }), fl, 'item'); pet.position.set(Math.cos(ang) * 0.038, Math.sin(ang) * 0.038, 0); pet.scale.z = 0.45; }
      mesh(new THREE.SphereGeometry(0.022, 10, 8), col('#f59e0b'), fl, 'item').position.z = 0.012;
    });
    return g;
  },
  /* ---- Pro hats (anchor: top of head). Pro only, and every one fits a Baby ---- */
  halo: (hd = HEADFIT.full) => {
    // a gold ring floating over the head, tipped a little toward you, with a soft glow; it bobs as Stash moves
    const g = grp(null, 0, -hd.half[1], 0), k = hd.half[0] / HEADFIT.full.half[0];
    const y0 = headPt(hd, 0, Math.PI / 2, 0).y + 0.15 * k, R = hd.half[0] * 0.6;
    const ringG = grp(g, 0, y0, -0.02); ringG.rotation.x = 0.28;
    const goldGlow = new THREE.MeshPhysicalMaterial({ color: '#fcd34d', emissive: new THREE.Color('#f59e0b'), emissiveIntensity: 0.85, metalness: 0.6, roughness: 0.18, clearcoat: 1 });
    const ring = mesh(new THREE.TorusGeometry(R, 0.03 * k, 16, 72), goldGlow, ringG, 'item'); ring.rotation.x = Math.PI / 2; ring.castShadow = false;
    const glow = new THREE.Sprite(new THREE.SpriteMaterial({ map: glowTex, color: 0xfde68a, transparent: true, depthWrite: false, blending: THREE.AdditiveBlending, opacity: 0.5 }));
    glow.scale.set(R * 3.2, R * 1.3, 1); glow.userData.noHit = true; ringG.add(glow);
    onFrame(ringG, (t) => { ringG.position.y = y0 + Math.sin(t * 2.1) * 0.014 * k; });
    g.userData.sparkle = true;
    return g;
  },
  wizard: (hd = HEADFIT.full) => {
    // a tall starry cone off a rim that hugs the head; the tip leans back and flops, with a gold star on the end
    const g = grp(null, 0, -hd.half[1], 0), k = hd.half[0] / HEADFIT.full.half[0];
    const starry = canvasTex(512, 512, (x, W, H) => {
      x.fillStyle = '#4c1d95'; x.fillRect(0, 0, W, H);
      const r = mulberry(11);
      for (let i = 0; i < 30; i++) {
        const cx = r() * W, cy = r() * H, s = 7 + r() * 11; x.fillStyle = i % 3 ? '#fde047' : '#e9d5ff'; x.beginPath();
        for (let j = 0; j < 10; j++) { const a = (j / 10) * Math.PI * 2 - Math.PI / 2, rr = j % 2 ? s * 0.42 : s; x.lineTo(cx + Math.cos(a) * rr, cy + Math.sin(a) * rr); }
        x.fill();
      }
    });
    const felt = new THREE.MeshPhysicalMaterial({ map: starry, roughness: 0.8, sheen: 0.7, sheenColor: new THREE.Color('#c4b5fd'), side: THREE.DoubleSide });
    const A = ringAngles(72), y0 = hd.half[1] - 0.1, H = 0.95 * k;
    const rim = A.map((a) => headAt(hd, a, y0, 0.03));
    const at = (v) => { const s = 0.98 * (1 - v) + 0.02 * Math.pow(1 - v, 3), back = 0.26 * k * v * v * v, y = y0 + H * v - 0.2 * k * Math.pow(v, 4); return rim.map((p) => new THREE.Vector3(p.x * s, y, p.z * s - back)); };
    const rings = []; for (let j = 0; j <= 20; j++) rings.push(at(j / 20));
    mesh(loft(rings), felt, g, 'item');
    tube(rim.map((p) => new THREE.Vector3(p.x * 1.01, y0 + 0.035, p.z * 1.01)), 0.024, M.gold, g, true, 144); // the band
    const brim = mesh(brimGeo(rim.map((p) => new THREE.Vector3(p.x, y0 + 0.004, p.z)), A, { w: () => 0.15 * k, dy: (t) => -0.035 * t * t, thick: 0.022 }), col('#3b0764', { roughness: 0.8, side: THREE.DoubleSide }), g, 'item'); brim.castShadow = true;
    const tip = at(1)[0], shp = new THREE.Shape();
    for (let j = 0; j < 10; j++) { const a = (j / 10) * Math.PI * 2 + Math.PI / 2, rr = (j % 2 ? 0.032 : 0.075) * k; j ? shp.lineTo(Math.cos(a) * rr, Math.sin(a) * rr) : shp.moveTo(Math.cos(a) * rr, Math.sin(a) * rr); }
    const star = mesh(new THREE.ExtrudeGeometry(shp, { depth: 0.022 * k, bevelEnabled: true, bevelThickness: 0.006, bevelSize: 0.006, bevelSegments: 2 }), new THREE.MeshPhysicalMaterial({ color: '#fde047', emissive: new THREE.Color('#f59e0b'), emissiveIntensity: 0.6, metalness: 0.5, roughness: 0.25 }), g, 'item');
    star.position.copy(tip).add(new THREE.Vector3(0, 0.02 * k, -0.01));
    onFrame(star, (t) => { star.rotation.y = Math.sin(t * 1.4) * 0.5; });
    g.userData.sparkle = true;
    return g;
  },
  viking: (hd = HEADFIT.full) => {
    // a steel dome down to just above the screen, a brass band with rivets and a ridge over the top, and two ivory horns
    const g = grp(null, 0, -hd.half[1], 0), st = hd.screenTop, k = hd.half[0] / HEADFIT.full.half[0];
    const steel = new THREE.MeshPhysicalMaterial({ color: '#cbd5e1', metalness: 0.85, roughness: 0.3, clearcoat: 0.6, side: THREE.DoubleSide });
    const brass = col('#c08a0c', { roughness: 0.35, metalness: 0.8 });
    const rim = (a) => st + 0.03 - 0.06 * (1 - Math.cos(a)) / 2;
    const dome = hatShell(hd, { yb: rim, off: (v) => 0.03 + 0.02 * Math.sin(v * Math.PI) });
    mesh(dome.geo, steel, g, 'item');
    tube(dome.rings[0], 0.03, brass, g, true, 144);
    const ridge = [], frontPhi = phiAt(hd, 0, rim(0), 0.06), backPhi = phiAt(hd, Math.PI, rim(Math.PI), 0.06);
    for (let j = 0; j <= 20; j++) { const u = lerp(frontPhi, Math.PI - backPhi, j / 20); ridge.push(headPt(hd, u < Math.PI / 2 ? 0 : Math.PI, u < Math.PI / 2 ? u : Math.PI - u, 0.06)); }
    tube(ridge, 0.022, brass, g, false, 48);
    for (let i = 0; i < 72; i += 6) { const p = dome.rings[0][i], out = new THREE.Vector3(p.x, 0, p.z).normalize(); mesh(new THREE.SphereGeometry(0.016, 10, 8), M.gold, g, 'item').position.copy(p).addScaledVector(out, 0.028); }
    const ivory = col('#f5ecd7', { roughness: 0.45, clearcoat: 0.4 });
    [-1, 1].forEach((sd) => {
      // a horn: a tube that tapers from the helmet out, up and curling in at the tip
      const b = headAt(hd, sd * Math.PI / 2, hd.half[1] - 0.2 * k, 0.035);
      const curve = new THREE.CatmullRomCurve3([[0, 0, 0], [0.16, 0.05, 0.01], [0.29, 0.2, 0.02], [0.32, 0.4, 0.03], [0.25, 0.53, 0.04]].map(([x, y, z]) => new THREE.Vector3(b.x + sd * x * k, b.y + y * k, b.z + z * k)));
      const F = curve.computeFrenetFrames(24, false), rings = [];
      for (let j = 0; j <= 24; j++) {
        const v = j / 24, c = curve.getPointAt(v), r = lerp(0.085, 0.008, Math.pow(v, 0.9)) * k;
        rings.push(Array.from({ length: 16 }, (_, i) => { const a = (i / 16) * Math.PI * 2; return c.clone().addScaledVector(F.normals[j], Math.cos(a) * r).addScaledVector(F.binormals[j], Math.sin(a) * r); }));
      }
      mesh(loft(rings), ivory, g, 'item').castShadow = true;
    });
    return g;
  },
  cowboy: (hd = HEADFIT.full) => {
    // a creased crown with a dark band and a gold star, on a wide brim that curls up at the sides
    const g = grp(null, 0, -hd.half[1], 0), k = hd.half[0] / HEADFIT.full.half[0];
    const felt = col('#7a4a22', { roughness: 0.8, clearcoat: 0.05, sheen: 0.25, sheenColor: new THREE.Color('#c08457'), side: THREE.DoubleSide });
    const A = ringAngles(72), y0 = hd.half[1] - 0.1, H = 0.4 * k;
    const rim = A.map((a) => headAt(hd, a, y0, 0.03));
    // crown: straight-ish sides, then a top that dips along the middle (the crease) and pinches at the front
    // crease = 0 on the sides, 1 at the top; the dip is deepest along the middle, front to back
    const ring = (s, y, crease = 0) => rim.map((p, i) => {
      const pinch = 1 - 0.18 * crease * Math.max(0, Math.cos(A[i])), mid = 1 - Math.min(1, Math.abs(p.x) / hd.half[0]);
      return new THREE.Vector3(p.x * s * pinch, y - 0.06 * k * crease * mid, p.z * s);
    });
    const rings = [[0, 1], [0.35, 1.02], [0.75, 0.98], [0.95, 0.9]].map(([t, s]) => ring(s, y0 + t * H, t * t));
    rings.push(ring(0.8, y0 + H, 1), ring(0.5, y0 + H - 0.02 * k, 1), ring(0.2, y0 + H - 0.035 * k, 1), ring(0, y0 + H - 0.04 * k, 1));
    mesh(loft(rings), felt, g, 'item');
    mesh(loft([ring(1.014, y0 + 0.012), ring(1.018, y0 + 0.07)]), col('#3f2a14', { roughness: 0.55, side: THREE.DoubleSide }), g, 'item');
    const shp = new THREE.Shape();
    for (let j = 0; j < 10; j++) { const a = (j / 10) * Math.PI * 2 + Math.PI / 2, rr = (j % 2 ? 0.018 : 0.042) * k; j ? shp.lineTo(Math.cos(a) * rr, Math.sin(a) * rr) : shp.moveTo(Math.cos(a) * rr, Math.sin(a) * rr); }
    const star = mesh(new THREE.ExtrudeGeometry(shp, { depth: 0.01, bevelEnabled: true, bevelThickness: 0.004, bevelSize: 0.004, bevelSegments: 2 }), M.gold, g, 'item');
    star.position.copy(ring(1.018, y0 + 0.041)[36]).add(new THREE.Vector3(0, 0, 0.004));
    const brim = mesh(brimGeo(ring(1, y0 + 0.004), A, { w: () => 0.25 * k, dy: (t, a) => (0.17 * Math.pow(Math.sin(a), 2) - 0.035) * t * t * k, thick: 0.024 }), felt, g, 'item'); brim.castShadow = true;
    return g;
  },
  propeller: (hd = HEADFIT.full) => {
    // the invite reward: a rainbow beanie cap with a little propeller on top that spins
    const g = grp(null, 0, -hd.half[1], 0), st = hd.screenTop, k = hd.half[0] / HEADFIT.full.half[0];
    const rainbow = canvasTex(1024, 128, (x, W, H) => { ['#ef4444', '#f97316', '#facc15', '#22c55e', '#3b82f6', '#a855f7'].forEach((c, i) => { x.fillStyle = c; x.fillRect((i * W) / 6, 0, W / 6 + 1, H); }); });
    const rim = (a) => st + 0.04 - 0.08 * (1 - Math.cos(a)) / 2;
    const cap = hatShell(hd, { yb: rim, off: (v) => 0.028 + 0.016 * Math.sin(v * Math.PI) });
    mesh(cap.geo, new THREE.MeshPhysicalMaterial({ map: rainbow, roughness: 0.45, clearcoat: 0.4, side: THREE.DoubleSide }), g, 'item');
    tube(cap.rings[0], 0.014, col('#1f2937', { roughness: 0.6 }), g, true, 144);
    const top = headPt(hd, 0, Math.PI / 2, 0.04);
    const stem = mesh(new THREE.CylinderGeometry(0.014, 0.018, 0.11 * k, 10), col('#f8fafc', { roughness: 0.4 }), g, 'item'); stem.position.copy(top).add(new THREE.Vector3(0, 0.055 * k, 0));
    const spin = grp(g); spin.position.copy(top).add(new THREE.Vector3(0, 0.115 * k, 0));
    mesh(new THREE.SphereGeometry(0.03, 14, 10), col('#facc15', { roughness: 0.3 }), spin, 'item');
    [['#ef4444', 0], ['#3b82f6', Math.PI]].forEach(([c, a]) => { const bl = mesh(new RoundedBoxGeometry(0.28 * k, 0.014, 0.08 * k, 2, 0.006), col(c, { roughness: 0.35, clearcoat: 0.6 }), spin, 'item'); bl.position.set(Math.cos(a) * 0.15 * k, 0, -Math.sin(a) * 0.15 * k); bl.rotation.set(0.3 * Math.cos(a), 0, 0); });
    onFrame(spin, (t) => { spin.rotation.y = t * (reduceMotion ? 0.6 : 7); });
    return g;
  },
  // Pro: gold teardrop aviators with a warm, mirrored lens and a double bridge
  aviators: () => {
    const g = grp(null), gold = col('#e9b949', { roughness: 0.2, metalness: 0.9, clearcoat: 0.6 });
    const lens = new THREE.MeshPhysicalMaterial({ color: '#9a3412', roughness: 0.05, clearcoat: 1, metalness: 0.35, transparent: true, opacity: 0.82, iridescence: 0.8, iridescenceIOR: 1.6, side: THREE.DoubleSide });
    [-1, 1].forEach((sd) => {
      const pts = Array.from({ length: 40 }, (_, i) => { const a = (i / 40) * Math.PI * 2, c = Math.cos(a), sn = Math.sin(a); return new THREE.Vector2(0.135 * c, 0.092 * sn * (sn < 0 ? 1.2 : 1) - 0.028 * Math.max(0, sd * c) * Math.max(0, -sn)); });
      const shp = new THREE.Shape(pts);
      const l = mesh(new THREE.ShapeGeometry(shp, 24), lens, g, 'item'); l.position.set(sd * 0.18, 0, 0.045); l.castShadow = false;
      tube(pts.map((p) => new THREE.Vector3(sd * 0.18 + p.x, p.y, 0.048)), 0.011, gold, g, true, 80);
    });
    [0.075, 0.03].forEach((y, i) => { const br = mesh(new THREE.CylinderGeometry(0.009, 0.009, i ? 0.075 : 0.1, 8), gold, g, 'item'); br.rotation.z = Math.PI / 2; br.position.set(0, y, 0.05); });
    return g;
  },
  /* ---- new tops: extras that tops add ---- */
  // the founder's shades: small oval lenses in a thin black frame, with the code running across the glass
  foundershades: () => {
    const g = grp(null), frame = col('#0b0b0c', { roughness: 0.25, metalness: 0.6 });
    const glass = new THREE.MeshPhysicalMaterial({ color: '#020403', roughness: 0.05, clearcoat: 1, metalness: 0.3 });
    const lens = new THREE.MeshPhysicalMaterial({ color: '#020403', roughness: 0.05, clearcoat: 1, metalness: 0.3, emissive: new THREE.Color('#ffffff'), emissiveMap: founderCode.tex, emissiveIntensity: 0.9 });
    [-1, 1].forEach((sd) => {
      const l = mesh(new THREE.CylinderGeometry(1, 1, 0.02, 40), glass, g, 'item'); l.rotation.x = Math.PI / 2; l.scale.set(0.135, 1, 0.085); l.position.set(sd * 0.19, 0, 0.035);
      const face = mesh(new THREE.CircleGeometry(1, 40), lens, g, 'item'); face.scale.set(0.133, 0.083, 1); face.position.set(sd * 0.19, 0, 0.0455); // flat, so the code falls straight down the glass
      const rim = mesh(new THREE.TorusGeometry(1, 0.1, 10, 48), frame, g, 'item'); rim.scale.set(0.137, 0.088, 0.12); rim.position.set(sd * 0.19, 0, 0.046);
    });
    const bridge = mesh(new THREE.CylinderGeometry(0.008, 0.008, 0.12, 8), frame, g, 'item'); bridge.rotation.z = Math.PI / 2; bridge.position.set(0, 0.03, 0.05);
    return g;
  },
  founder_collar: () => { const gap = 0.55, m = col('#6b4226', { roughness: 0.34, clearcoat: 0.55 }), g = grp(null), ring = neckRing(0.06, { out: 0.03, from: gap, to: Math.PI * 2 - gap, n: 64 }); soft(tube(ring, 0.06, m, g, false, 96)); [ring[0], ring[ring.length - 1]].forEach((p) => { soft(mesh(new THREE.SphereGeometry(0.06, 20, 14), m, g, 'item')).position.copy(p); }); return g; }, // open at the front, like the jacket
  puffer_collar: () => soft(tube(neckRing(0.075, { out: 0.04 }), 0.075, col('#0ea5e9', { roughness: 0.4, clearcoat: 0.7 }), null, true, 120)),
  /* ---- new neck things (bodyG) ---- */
  medal: () => {
    const g = grp(null);
    [-1, 1].forEach((s) => { const r = soft(mesh(new RoundedBoxGeometry(0.07, 0.26, 0.012, 2, 0.004), col(s < 0 ? '#2563eb' : '#dc2626', { roughness: 0.6 }), g, 'item')); r.position.set(s * 0.055, 0.6, surfZ(BODY, BODY_R, s * 0.055, 0.6 - BODY_Y) + 0.012); r.rotation.z = -s * 0.38; }); // a V: they meet at the medal and part up round the neck, under the head
    const faceT = canvasTex(256, 256, (x, W, H) => { const gr = x.createRadialGradient(W * 0.4, H * 0.35, 10, W / 2, H / 2, W / 2); gr.addColorStop(0, '#fff3c4'); gr.addColorStop(0.6, '#f5c542'); gr.addColorStop(1, '#b7791f'); x.fillStyle = gr; x.fillRect(0, 0, W, H); x.fillStyle = '#7c4a03'; x.font = `800 ${H * 0.55}px -apple-system, Arial, sans-serif`; x.textAlign = 'center'; x.textBaseline = 'middle'; x.fillText('1', W / 2, H * 0.54); });
    // a gold edge with a round face in front, so the 1 stands upright (a cylinder's own cap turned it on its side)
    const disc = firm(grp(g, 0, 0.47, surfZ(BODY, BODY_R, 0, 0.47 - BODY_Y) + 0.03));
    mesh(new THREE.CylinderGeometry(0.085, 0.085, 0.02, 40), M.gold, disc, 'item').rotation.x = Math.PI / 2;
    mesh(new THREE.CircleGeometry(0.0848, 40), new THREE.MeshPhysicalMaterial({ map: faceT, metalness: 0.75, roughness: 0.3, clearcoat: 0.5 }), disc, 'item').position.z = 0.0106;
    g.userData.sparkle = true; return g;
  },
  pearls: () => {
    const g = grp(null); const pearl = new THREE.MeshPhysicalMaterial({ color: '#fdf8f2', roughness: 0.15, clearcoat: 1, sheen: 1, sheenColor: new THREE.Color('#fbcfe8'), iridescence: 0.4 });
    neckRing(0.024, { dip: 0.15, n: 30 }).forEach((at) => { const p = firm(mesh(new THREE.SphereGeometry(0.024, 14, 10), pearl, g, 'item')); p.position.copy(at); p.userData.onRing = true; });
    return g;
  },
  bandana: () => {
    const g = grp(null);
    const dots = canvasTex(256, 256, (x, W, H) => { x.fillStyle = '#dc2626'; x.fillRect(0, 0, W, H); x.fillStyle = '#ffffff'; for (let yy = 12; yy < H; yy += 32) for (let xx = (yy / 32 % 2) * 16; xx < W; xx += 32) { x.beginPath(); x.arc(xx, yy, 5, 0, 7); x.fill(); } x.strokeStyle = '#fff'; x.lineWidth = 4; x.strokeRect(10, 10, W - 20, H - 20); });
    const shp = new THREE.Shape(); shp.moveTo(-0.24, 0); shp.lineTo(0.24, 0); shp.lineTo(0, -0.24); shp.closePath();
    const geo = new THREE.ShapeGeometry(shp, 8); const uv = geo.attributes.uv; const pos = geo.attributes.position;
    for (let i = 0; i < pos.count; i++) { uv.setXY(i, pos.getX(i) / 0.48 + 0.5, -pos.getY(i) / 0.24); const x0 = pos.getX(i), y0 = pos.getY(i); pos.setZ(i, -0.06 * (x0 * x0) / 0.06 + 0.02 * (y0 / -0.24)); }
    geo.computeVertexNormals();
    const ring = neckRing(0.03), f = ring[ring.length / 2];
    const cloth = soft(mesh(geo, new THREE.MeshPhysicalMaterial({ map: dots, roughness: 0.85, side: THREE.DoubleSide }), g, 'item')); cloth.position.set(0, f.y - 0.005, f.z); cloth.rotation.x = -0.18;
    soft(tube(ring, 0.03, new THREE.MeshPhysicalMaterial({ map: dots, roughness: 0.85 }), g, true, 96));
    return g;
  },
  /* ---- new hand things (anchor: the left hand's grip point) ---- */
  phone: () => {
    const g = grp(null);
    const body = mesh(new RoundedBoxGeometry(0.13, 0.24, 0.018, 3, 0.012), col('#111827', { roughness: 0.25, clearcoat: 1, metalness: 0.3 }), g, 'item');
    const screenC = document.createElement('canvas'); screenC.width = 128; screenC.height = 240; const sx = screenC.getContext('2d');
    const screenT = new THREE.CanvasTexture(screenC); screenT.colorSpace = THREE.SRGBColorSpace;
    const draw = (off) => { // the Stash app, of course: a balance card and a chart that grows
      sx.fillStyle = '#0b1220'; sx.fillRect(0, 0, 128, 240); sx.fillStyle = '#121b2c'; sx.fillRect(8, 14 - off % 60, 112, 44); sx.fillStyle = '#34d399'; sx.font = '700 16px -apple-system, Arial'; sx.fillText('£128', 16, 42 - off % 60);
      sx.strokeStyle = '#34d399'; sx.lineWidth = 3; sx.beginPath(); for (let i = 0; i < 10; i++) sx.lineTo(10 + i * 12, 150 - (i * 7 + Math.sin(i + off * 0.05) * 6) - (off % 60) * 0.3); sx.stroke();
      for (let i = 0; i < 4; i++) { sx.fillStyle = '#18233a'; sx.fillRect(8, 168 + i * 22 - off % 22, 112, 16); } screenT.needsUpdate = true;
    };
    draw(0); g.userData.drawScreen = draw;
    // the front camera: a live view of Stash, a white flash, then the photo it took
    const shot = document.createElement('canvas'); shot.width = 192; shot.height = 130; const shx = shot.getContext('2d');
    g.userData.selfie = (mode, t) => {
      if (mode === 'flash') { sx.fillStyle = '#ffffff'; sx.fillRect(0, 0, 128, 240); screenT.needsUpdate = true; return; }
      if (mode === 'view' || !g.userData.took) { drawFace(shx, 192, 130, { expr: mode === 'view' ? 'big' : 'wink', col: ledHex(), glow: 0.9, t }); g.userData.took = mode !== 'view'; }
      sx.fillStyle = '#0b1220'; sx.fillRect(0, 0, 128, 240);
      if (mode === 'view') {
        const gr = sx.createLinearGradient(0, 0, 0, 240); gr.addColorStop(0, '#1e3a5f'); gr.addColorStop(1, '#0f172a'); sx.fillStyle = gr; sx.fillRect(0, 20, 128, 170);
        sx.fillStyle = '#e2e8f0'; rr(sx, 16, 52, 96, 90, 30); sx.fill(); sx.drawImage(shot, 22, 64, 84, 57);
        sx.strokeStyle = 'rgba(255,255,255,0.5)'; sx.lineWidth = 1; for (let i = 1; i < 3; i++) { sx.beginPath(); sx.moveTo(i * 128 / 3, 20); sx.lineTo(i * 128 / 3, 190); sx.stroke(); sx.beginPath(); sx.moveTo(0, 20 + i * 170 / 3); sx.lineTo(128, 20 + i * 170 / 3); sx.stroke(); }
        sx.fillStyle = '#ffffff'; sx.beginPath(); sx.arc(64, 214, 14, 0, 7); sx.fill(); sx.strokeStyle = '#0b1220'; sx.lineWidth = 3; sx.beginPath(); sx.arc(64, 214, 10, 0, 7); sx.stroke();
      } else {
        sx.fillStyle = '#111827'; sx.fillRect(0, 0, 128, 240);
        sx.fillStyle = '#f8fafc'; rr(sx, 12, 38, 104, 140, 6); sx.fill();
        const gr = sx.createLinearGradient(0, 46, 0, 136); gr.addColorStop(0, '#38bdf8'); gr.addColorStop(1, '#a78bfa'); sx.fillStyle = gr; sx.fillRect(20, 46, 88, 90);
        sx.fillStyle = '#e2e8f0'; rr(sx, 30, 58, 68, 64, 22); sx.fill(); sx.drawImage(shot, 34, 68, 60, 41);
        sx.fillStyle = '#0f172a'; sx.font = '700 13px -apple-system, Arial'; sx.textAlign = 'center'; sx.fillText('me + my stash', 64, 160);
        sx.fillStyle = '#fb7185'; sx.font = '700 22px -apple-system, Arial'; sx.fillText('\u2665 1', 64, 206);
      }
      screenT.needsUpdate = true;
    };
    const screen = new THREE.Mesh(new THREE.PlaneGeometry(0.115, 0.215), new THREE.MeshBasicMaterial({ map: screenT })); screen.position.z = -0.0095; screen.rotation.y = Math.PI; g.add(screen); screen.userData.part = 'item';
    const cam = mesh(new THREE.CylinderGeometry(0.012, 0.012, 0.006, 16), col('#334155', { roughness: 0.1 }), g, 'item'); cam.rotation.x = Math.PI / 2; cam.position.set(-0.035, 0.09, 0.011);
    const back = logoBadge(g, 0.05, { size: 0.9, fg: '#e2e8f0', dot: '#34d399' }); back.position.set(0, -0.01, 0.0095); // the mark on the back
    return g;
  },
  icecream: () => {
    const g = grp(null);
    const waffle = canvasTex(128, 128, (x, W, H) => { x.fillStyle = '#d6a061'; x.fillRect(0, 0, W, H); x.strokeStyle = '#a16207'; x.lineWidth = 4; for (let i = -W; i < W * 2; i += 18) { x.beginPath(); x.moveTo(i, 0); x.lineTo(i + H, H); x.moveTo(i, H); x.lineTo(i + H, 0); x.stroke(); } }, { repeat: [2, 1] });
    const coneM = mesh(new THREE.ConeGeometry(0.055, 0.18, 28, 1, true), new THREE.MeshPhysicalMaterial({ map: waffle, roughness: 0.8, side: THREE.DoubleSide }), g, 'item'); coneM.rotation.x = Math.PI; coneM.position.y = -0.03;
    const s1 = mesh(new THREE.SphereGeometry(0.065, 28, 20), col('#f9a8d4', { roughness: 0.6, clearcoat: 0.3 }), g, 'item'); s1.position.y = 0.085; s1.scale.y = 0.92;
    const s2 = mesh(new THREE.SphereGeometry(0.058, 28, 20), col('#a7f3d0', { roughness: 0.6, clearcoat: 0.3 }), g, 'item'); s2.position.y = 0.17; s2.scale.y = 0.9;
    const cherry = mesh(new THREE.SphereGeometry(0.02, 16, 12), col('#dc2626', { roughness: 0.15, clearcoat: 1 }), g, 'item'); cherry.position.y = 0.235;
    const drip = mesh(new THREE.SphereGeometry(0.014, 10, 8), col('#f9a8d4', { roughness: 0.5 }), g, 'item'); drip.position.set(0.05, 0.05, 0.02); drip.scale.y = 1.6;
    onFrame(drip, (t) => { const k = (t * 0.25) % 1; drip.position.y = 0.06 - k * 0.07; drip.scale.setScalar(k < 0.9 ? 1 : 0.001); drip.scale.y = k < 0.9 ? 1.6 : 0.001; });
    g.userData.scoops = [s1, s2]; return g;
  },
  piggy: () => {
    const g = grp(null); const pink = col('#f9a8d4', { roughness: 0.3, clearcoat: 0.8 }); const dark = col('#db2777', { roughness: 0.4 });
    const b = mesh(new THREE.SphereGeometry(0.11, 32, 24), pink, g, 'item'); b.scale.set(1, 0.88, 1.3);
    const snout = mesh(new THREE.CylinderGeometry(0.04, 0.045, 0.03, 24), pink, g, 'item'); snout.rotation.x = Math.PI / 2; snout.position.z = 0.15;
    [-1, 1].forEach((s) => { mesh(new THREE.SphereGeometry(0.008, 8, 6), dark, g, 'item').position.set(s * 0.014, 0, 0.166); const ear = cone(0.03, 0.05, pink, g, 12); ear.position.set(s * 0.06, 0.09, 0.07); ear.rotation.z = -s * 0.4; [-1, 1].forEach((t2) => { const leg = mesh(new THREE.CylinderGeometry(0.02, 0.018, 0.04, 12), pink, g, 'item'); leg.position.set(s * 0.06, -0.09, t2 * 0.07); }); });
    [-1, 1].forEach((s) => { const eye = mesh(new THREE.SphereGeometry(0.01, 8, 6), col('#111827'), g, 'item'); eye.position.set(s * 0.04, 0.035, 0.125); });
    const slotP = mesh(new RoundedBoxGeometry(0.05, 0.008, 0.014, 1, 0.003), col('#111827'), g, 'item'); slotP.position.y = 0.097;
    tube([new THREE.Vector3(0, 0.01, -0.14), new THREE.Vector3(0.02, 0.04, -0.17), new THREE.Vector3(-0.01, 0.06, -0.17), new THREE.Vector3(0.01, 0.05, -0.155)], 0.006, pink, g, false, 20);
    g.rotation.y = 0.5; g.scale.setScalar(1.15); return g; // stands on its feet in Stash's palm (cradle grip)
  },
  coffee: () => {
    const g = grp(null);
    const cupM = mesh(new THREE.CylinderGeometry(0.075, 0.058, 0.2, 32, 1, true), col('#f8fafc', { roughness: 0.75, side: THREE.DoubleSide }), g, 'item');
    const sleeveT = canvasTex(256, 64, (x, W, H) => { x.fillStyle = '#92400e'; x.fillRect(0, 0, W, H); x.fillStyle = '#fde68a'; x.font = '800 30px -apple-system, Arial'; x.textAlign = 'center'; x.textBaseline = 'middle'; x.fillText('★ STASH ★', W / 2, H / 2 + 2); });
    const sl = mesh(new THREE.CylinderGeometry(0.073, 0.066, 0.075, 32, 1, true), new THREE.MeshPhysicalMaterial({ map: sleeveT, roughness: 0.9, side: THREE.DoubleSide }), g, 'item'); sl.position.y = -0.005; sl.scale.setScalar(1.015);
    const lid = mesh(new THREE.CylinderGeometry(0.08, 0.08, 0.025, 32), col('#1f2937', { roughness: 0.4 }), g, 'item'); lid.position.y = 0.112;
    const top = mesh(new THREE.CylinderGeometry(0.068, 0.078, 0.02, 32), col('#334155', { roughness: 0.4 }), g, 'item'); top.position.y = 0.13;
    mesh(new THREE.CylinderGeometry(0.075, 0.075, 0.004, 32), col('#3f2a1d'), g, 'item').position.y = 0.098;
    g.userData.steam = true; return g;
  },
  receipt: () => {
    const g = grp(null);
    const paperT = canvasTex(128, 512, (x, W, H) => { x.fillStyle = '#fafaf9'; x.fillRect(0, 0, W, H); x.fillStyle = '#78716c'; x.font = '700 14px Menlo, monospace'; x.fillText('STASH MART', 18, 26); for (let i = 0; i < 16; i++) { x.fillRect(12, 50 + i * 24, 40 + Math.random() * 30, 5); x.fillRect(W - 40, 50 + i * 24, 26, 5); } x.fillStyle = '#111827'; x.font = '800 16px Menlo, monospace'; x.fillText('TOTAL £12', 14, H - 30); });
    const geo = new THREE.PlaneGeometry(0.12, 0.36, 1, 24); const pos = geo.attributes.position;
    for (let i = 0; i < pos.count; i++) { const y = pos.getY(i); pos.setZ(i, Math.max(0, -y - 0.05) * Math.max(0, -y - 0.05) * 1.6); } geo.computeVertexNormals();
    const strip = mesh(geo, new THREE.MeshPhysicalMaterial({ map: paperT, roughness: 0.95, side: THREE.DoubleSide }), g, 'item'); strip.position.y = -0.17; strip.castShadow = true;
    g.userData.strip = strip; return g;
  },
  /* ---- new back things ---- */
  guitar: () => {
    // slung across the back: the body peeks out by the right hip, the neck leans back past the head, the strap crosses the chest
    const g = grp(null);
    const wood = col('#c2763a', { roughness: 0.45, clearcoat: 0.9 }); const dark = col('#3f2a1d', { roughness: 0.5 });
    const shp = new THREE.Shape(); shp.absarc(0, -0.12, 0.16, 0, Math.PI * 2, false); const shp2 = new THREE.Shape(); shp2.absarc(0, 0.1, 0.12, 0, Math.PI * 2, false);
    const geoA = new THREE.ExtrudeGeometry(shp, { depth: 0.07, bevelEnabled: true, bevelThickness: 0.01, bevelSize: 0.01, bevelSegments: 2, curveSegments: 32 });
    const geoB = new THREE.ExtrudeGeometry(shp2, { depth: 0.07, bevelEnabled: true, bevelThickness: 0.01, bevelSize: 0.01, bevelSegments: 2, curveSegments: 32 });
    const lean = grp(g, 0.2, 0.36, -0.335); lean.rotation.x = -0.34;
    const gt = grp(lean); gt.rotation.set(0, Math.PI, 0.66); gt.scale.setScalar(1.25);
    mesh(geoA, wood, gt, 'item'); mesh(geoB, wood, gt, 'item');
    const hole = mesh(new THREE.CircleGeometry(0.045, 24), col('#1c1008'), gt, 'item'); hole.position.set(0, 0.0, 0.081);
    const bridge = mesh(new RoundedBoxGeometry(0.09, 0.02, 0.012, 2, 0.004), dark, gt, 'item'); bridge.position.set(0, -0.16, 0.083);
    const sticker = logoBadge(gt, 0.07, { bg: '#0f172a', size: 0.82, round: true }); sticker.position.set(0.075, -0.2, 0.0805);
    const neck = mesh(new RoundedBoxGeometry(0.05, 0.42, 0.03, 2, 0.01), dark, gt, 'item'); neck.position.set(0, 0.42, 0.05);
    const head2 = mesh(new RoundedBoxGeometry(0.07, 0.1, 0.03, 2, 0.01), dark, gt, 'item'); head2.position.set(0, 0.67, 0.05);
    for (let i = 0; i < 4; i++) { const s2 = mesh(new THREE.CylinderGeometry(0.0025, 0.0025, 0.62, 4), M.silver, gt, 'item'); s2.position.set(-0.012 + i * 0.008, 0.25, 0.083); }
    const strapM = col('#111827', { roughness: 0.6 });
    mesh(strapGeo(bodySdf, [new THREE.Vector3(0.34, 0.3, -0.22), new THREE.Vector3(0.4, 0.3, 0.05), new THREE.Vector3(0.24, 0.4, 0.3), new THREE.Vector3(0, 0.55, 0.32), new THREE.Vector3(-0.22, 0.7, 0.28), new THREE.Vector3(-0.3, 0.8, 0), new THREE.Vector3(-0.22, 0.72, -0.28), new THREE.Vector3(-0.12, 0.66, -0.31)], { w: 0.05, t: 0.014, off: 0.012 }), strapM, g, 'item').userData.underHead = true;
    return g;
  },
  skateboard: () => {
    // across the back, wheels out, ends poking out past the body; two straps hold it on
    const g = grp(null);
    const art = canvasTex(1024, 256, (x, W, H) => { const gr = x.createLinearGradient(0, 0, W, 0); gr.addColorStop(0, '#22d3ee'); gr.addColorStop(0.5, '#a78bfa'); gr.addColorStop(1, '#f472b6'); x.fillStyle = gr; x.fillRect(0, 0, W, H); drawLogo(x, W * 0.3, H * 0.5, H * 0.78, { fg: '#0f172a', dot: '#fde047' }); x.fillStyle = '#0f172a'; x.font = `800 ${H * 0.42}px 'DM Sans', 'Arial Black', Arial, sans-serif`; x.textAlign = 'left'; x.textBaseline = 'middle'; x.fillText('STASH', W * 0.42, H * 0.54); });
    const deckG = grp(g, 0, 0.45, -0.37); deckG.rotation.z = 0.12;
    const dg = new RoundedBoxGeometry(0.96, 0.26, 0.026, 5, 0.012);
    const dp = dg.attributes.position; for (let i = 0; i < dp.count; i++) { const x = dp.getX(i), k = Math.max(0, Math.abs(x) - 0.36) / 0.12; dp.setZ(i, dp.getZ(i) + k * k * 0.05); } dg.computeVertexNormals(); // kicktails
    const grip = col('#111827', { roughness: 0.95, clearcoat: 0 }), edge = col('#1f2937');
    mesh(dg, [edge, edge, edge, edge, grip, new THREE.MeshPhysicalMaterial({ map: art, roughness: 0.4, clearcoat: 0.6 })], deckG, 'item');
    [-1, 1].forEach((s) => { const tr = mesh(new RoundedBoxGeometry(0.03, 0.17, 0.03, 2, 0.008), M.silver, deckG, 'item'); tr.position.set(s * 0.3, 0, -0.03); [-1, 1].forEach((w) => { const wh = mesh(new THREE.CylinderGeometry(0.032, 0.032, 0.032, 20), col('#fde68a', { roughness: 0.5 }), deckG, 'item'); wh.position.set(s * 0.3, w * 0.095, -0.052); }); });
    shoulderStraps(g, col('#111827', { roughness: 0.6 }), 0.32, 0.6);
    return g;
  },
  /* ---- new bag ---- */
  tote: () => {
    // hangs off the shoulder behind Stash's side, clear of the swinging arm
    const g = grp(null);
    const canvasT = canvasTex(256, 288, (x, W, H) => { x.fillStyle = '#f5f0e6'; x.fillRect(0, 0, W, H); x.fillStyle = 'rgba(0,0,0,0.04)'; for (let i = 0; i < W; i += 3) x.fillRect(i, 0, 1, H); drawLogo(x, W / 2, H * 0.4, W * 0.5, { bg: '#0f172a', fg: '#ffffff', dot: '#22c55e' }); x.fillStyle = '#0f172a'; x.font = `800 ${H * 0.13}px 'DM Sans', 'Arial Black', Arial, sans-serif`; x.textAlign = 'center'; x.textBaseline = 'middle'; x.fillText('STASH', W / 2, H * 0.8); });
    const plain = col('#ece4d4', { roughness: 0.95 }), face = new THREE.MeshPhysicalMaterial({ map: canvasT, roughness: 0.95 });
    const bag = mesh(new RoundedBoxGeometry(0.26, 0.29, 0.06, 3, 0.02), [plain, plain, plain, plain, face, face], g, 'item');
    bag.position.set(0.42, 0.33, -0.37); bag.rotation.set(0, 0.62, 0.04); bag.updateMatrix();
    const c0 = new THREE.Vector3(-0.1, 0.13, 0).applyMatrix4(bag.matrix), c1 = new THREE.Vector3(0.1, 0.13, 0).applyMatrix4(bag.matrix); // the handle roots, on the bag's top edge
    const sp = [[0.34, 0.58, -0.24], [0.3, 0.66, -0.13], [0.2, 0.8, -0.02], [0.27, 0.68, -0.27], [0.35, 0.58, -0.31]].map(([x, y, z]) => snapTo(bodySdf, new THREE.Vector3(x, y, z), 0.02));
    mesh(strapGeo(bodySdf, sp, { w: 0.034, t: 0.012, off: 0.012, seg: 50 }), plain, g, 'item').userData.underHead = true;
    tube([c0, c0.clone().lerp(sp[0], 0.5).add(new THREE.Vector3(0, 0.02, 0)), sp[0]], 0.012, plain, g, false, 12); tube([c1, c1.clone().lerp(sp[4], 0.5).add(new THREE.Vector3(0, 0.02, 0)), sp[4]], 0.012, plain, g, false, 12);
    return g;
  },
  /* ---- new glasses ---- */
  hearts: () => {
    const g = grp(null);
    const heart = new THREE.Shape(); heart.moveTo(0, -0.09); heart.bezierCurveTo(-0.17, 0.0, -0.11, 0.12, 0, 0.05); heart.bezierCurveTo(0.11, 0.12, 0.17, 0.0, 0, -0.09);
    const holeP = new THREE.Path(); holeP.moveTo(0, -0.065); holeP.bezierCurveTo(-0.13, 0.0, -0.085, 0.09, 0, 0.03); holeP.bezierCurveTo(0.085, 0.09, 0.13, 0.0, 0, -0.065); heart.holes.push(holeP);
    const geo = new THREE.ExtrudeGeometry(heart, { depth: 0.02, bevelEnabled: true, bevelThickness: 0.008, bevelSize: 0.006, bevelSegments: 2, curveSegments: 18 });
    const m = col('#ef4444', { roughness: 0.25 });
    const lensShape = new THREE.Shape(holeP.getPoints(24));
    const lensM = new THREE.MeshPhysicalMaterial({ color: '#fb7185', transparent: true, opacity: 0.45, roughness: 0.05, clearcoat: 1 });
    [-1, 1].forEach((s) => { mesh(geo, m, g, 'item').position.set(s * 0.18, 0, 0.03); const l = mesh(new THREE.ShapeGeometry(lensShape), lensM, g, 'item'); l.position.set(s * 0.18, 0, 0.04); l.castShadow = false; });
    const br = mesh(new THREE.CylinderGeometry(0.012, 0.012, 0.12, 8), m, g, 'item'); br.rotation.z = Math.PI / 2; br.position.set(0, 0.03, 0.045);
    return g;
  },
  goggles: () => {
    const g = grp(null);
    const lensT = canvasTex(256, 64, (x, W, H) => { const gr = x.createLinearGradient(0, 0, W, H); gr.addColorStop(0, '#f97316'); gr.addColorStop(0.5, '#facc15'); gr.addColorStop(1, '#a855f7'); x.fillStyle = gr; x.fillRect(0, 0, W, H); x.fillStyle = 'rgba(255,255,255,0.35)'; x.fillRect(W * 0.1, H * 0.15, W * 0.25, H * 0.12); });
    const frameM = col('#111827', { roughness: 0.4 }), lensM = new THREE.MeshPhysicalMaterial({ map: lensT, roughness: 0.05, metalness: 0.4, clearcoat: 1 }), strapM = col('#2563eb', { roughness: 0.7 });
    // one pair for the Kid-and-up head and one for the Baby's rounder pod, each built on its own head: the strap follows
    // the head's real outline (above the ear pods), the frame and lens are bent onto the screen
    const pair = (hd, w, cy, y) => { const p = grp(g);
      const frame = mesh(conformPlane(w, 0.28 * w, 0, cy, hd.half, hd.r, 0.045, 40, 8), frameM, p, 'item'), lens = mesh(conformPlane(w * 0.9, 0.2 * w, 0, cy, hd.half, hd.r, 0.06, 40, 8), lensM, p, 'item');
      frame.castShadow = lens.castShadow = false;
      tube(ringAngles(72).map((a) => headAt(hd, a, y, 0.04)), 0.035, strapM, p, true, 144); return p; };
    g.userData.full = pair(HEADFIT.full, 1.0, 0.06, 0.15); g.userData.baby = pair(HEADFIT.baby, 0.8, 0.0, 0.09);
    g.userData.onHead = true; return g;
  },
  /* ---- new wrist things (right wrist) ---- */
  fitband: () => {
    // a screenless knit fitness band with a little sensor pod, like the ones runners wear
    const g = grp(null);
    const knit = canvasTex(256, 32, (x, W, H) => { x.fillStyle = '#1f2937'; x.fillRect(0, 0, W, H); x.strokeStyle = '#374151'; x.lineWidth = 2; for (let i = 0; i < W; i += 6) { x.beginPath(); x.moveTo(i, 0); x.lineTo(i + 3, H); x.stroke(); } }, { repeat: [3, 1] });
    const band = mesh(new THREE.TorusGeometry(0.093, 0.024, 12, 40), new THREE.MeshPhysicalMaterial({ map: knit, roughness: 0.95, sheen: 0.6 }), g, 'item'); band.rotation.x = Math.PI / 2; band.scale.set(1, 1, 1.25);
    const pod = mesh(new RoundedBoxGeometry(0.075, 0.032, 0.05, 3, 0.012), col('#0b0f19', { roughness: 0.3, clearcoat: 1 }), g, 'item'); pod.position.set(0, 0, 0.11);
    const led = mesh(new THREE.PlaneGeometry(0.014, 0.014), glowMat('#34d399', 2.2), g, 'item'); led.position.set(0.024, 0.017, 0.11); led.rotation.x = -Math.PI / 2;
    onFrame(led, (t) => { led.material.emissiveIntensity = 1 + Math.max(0, Math.sin(t * 7.5)) * 2.5; });
    return g;
  },
  beads: () => {
    const g = grp(null); const cs = ['#f472b6', '#fde047', '#60a5fa', '#34d399', '#a78bfa', '#fb923c'];
    for (let i = 0; i < 14; i++) { const a = i / 14 * Math.PI * 2; const b = mesh(new THREE.SphereGeometry(0.022, 14, 10), col(cs[i % cs.length], { roughness: 0.2, clearcoat: 1 }), g, 'item'); b.position.set(Math.cos(a) * 0.093, 0, Math.sin(a) * 0.093); }
    const letter = mesh(new RoundedBoxGeometry(0.04, 0.04, 0.03, 2, 0.008), col('#ffffff', { roughness: 0.3 }), g, 'item'); letter.position.set(0, 0, 0.11);
    return g;
  },
  sport: () => watch('#a3e635', '#0b1220'), classic: () => watch('#92400e', '#fde68a', true), smart: () => watch('#111827', 'led'), diamond: () => watch('#e5e7eb', 'gem'),
  goldwatch: () => { const g = watch('#c9a227', '#111827', true); g.position.y = -0.03; g.userData.sparkle = true; return g; } // Pro: a gold band and case, black dial
};
function watch(band, face, gold) {
  const g = grp(null);
  const b = mesh(new THREE.TorusGeometry(0.095, 0.026, 10, 30), col(band, { roughness: 0.4, metalness: band === '#e5e7eb' ? 0.9 : 0 }), g, 'item'); b.rotation.x = Math.PI / 2;
  const f = grp(g, 0, 0, 0.106);
  if (face === 'led') { const sc = mesh(new RoundedBoxGeometry(0.1, 0.1, 0.03, 2, 0.02), col('#111827'), f, 'item'); const lit = mesh(new THREE.PlaneGeometry(0.075, 0.075), M.led, f, 'item'); lit.position.z = 0.017; }
  else if (face === 'gem') { mesh(new THREE.CylinderGeometry(0.05, 0.05, 0.03, 24), M.silver, f, 'item').rotation.x = Math.PI / 2; const gem = mesh(new THREE.OctahedronGeometry(0.045), new THREE.MeshPhysicalMaterial({ color: '#e0f2fe', roughness: 0, metalness: 0, clearcoat: 1, emissive: '#7dd3fc', emissiveIntensity: 0.4 }), f, 'item'); gem.position.z = 0.03; g.userData.sparkle = true; }
  else { const cyl = mesh(new THREE.CylinderGeometry(0.055, 0.055, 0.03, 28), gold ? M.gold : col('#1f2937'), f, 'item'); cyl.rotation.x = Math.PI / 2; const dial = mesh(new THREE.CircleGeometry(0.045, 28), col(face, { roughness: 0.3 }), f, 'item'); dial.position.z = 0.016; }
  return g;
}

// Hats are built for the head they sit on: the Baby pod, the Kid head, or the Teen/Grown head with ear pods (only headphones care about those).
const hatFit = (stage) => (stage === 'baby' ? HEADFIT.baby : stage === 'teen' || stage === 'grown' ? HEADFIT.pods : HEADFIT.full);
function wornKey(slot, id, stage = stageOf()) { if (slot !== 'hat') return id; const k = hatFit(stage).key; return id + '@' + (k === 'p' && id !== 'headphones' ? 'f' : k); }
function getBuilt(key, maker) {
  if (!built.has(key)) { const o = maker(); o.traverse((c) => { if (c.userData.soft || c.userData.firm) o.userData.fits = true; }); built.set(key, o); } // fits: settled onto Stash every frame
  return built.get(key);
}
function attachOnce(obj, parent) { if (obj.parent !== parent) parent.add(obj); }

/* =====================================================================
   Apply the look and stage
   ===================================================================== */
let lookTargets = { shell: new THREE.Color('#eef2f7'), shade: new THREE.Color('#c3ccd9') };
function applyLook() {
  const stage = stageOf(), baby = stage === 'baby';
  const usable = (slot) => !baby || BABY_OK.has(slot);
  // hide everything we have built
  built.forEach((o) => { o.visible = false; });
  shirt.visible = false; hem.visible = false;
  for (const [slot] of SLOTS) {
    const id = state.wear[slot]; if (!id || !BUILD[id] || !usable(slot)) continue;
    if (slot === 'top') continue;
    const anchor = { hat: hatAnchor, glasses: glassesAnchor, neck: neckAnchor, hand: armL.holdFix, back: backAnchor, bag: bagAnchor, watch: armR.wrist }[slot];
    const o = slot === 'hat' ? getBuilt(wornKey(slot, id, stage), () => BUILD[id](hatFit(stage))) : getBuilt(id, BUILD[id]);
    attachOnce(o, id === 'visor' || id === 'goggles' ? visorHolder : anchor);
    if (id === 'goggles') { o.userData.full.visible = !baby; o.userData.baby.visible = baby; }
    o.visible = true;
    if (id === 'visor') { o.userData.full.visible = !baby; o.userData.full2.visible = !baby; o.userData.baby.visible = baby; }
  }
  const heldId = usable('hand') ? state.wear.hand : null;
  const gr = (heldId && GRIPS[heldId]) || { type: 'open' };
  setGrip(armL, gr.type, gr.r, gr); setGrip(armR, 'open'); armL.fat = 0;
  state._held = heldId;
  // top
  let sleeve = null, longSleeve = false;
  const topId = !baby && TOPS[state.wear.top] ? state.wear.top : null;
  if (topId) {
    const def = TOPS[topId];
    shirt.material = shirtMaterials('t:' + topId, def, shirt.userData.aspect || 1); shirt.visible = true; sleeve = def.sleeve; longSleeve = !!def.long;
    hem.material.color.set(def.hem || mixHex(def.base, '#000000', 0.3)); hem.visible = true;
    if (topId === 'hoodie') { const hood = getBuilt('hoodie_hood', BUILD.hoodie_hood); attachOnce(hood, bodyG); hood.visible = true; }
    if (def.extra && BUILD[def.extra]) { const ex = getBuilt(def.extra, BUILD[def.extra]); attachOnce(ex, bodyG); ex.visible = true; }
    shirt.scale.set(def.puffy ? 1.08 : 1.045, def.puffy ? 1.05 : 1.035, def.puffy ? 1.1 : 1.06);
  }
  // bags and back things are fitted to the body, so over a top they scale with it and lie on the fabric
  [bagAnchor, backAnchor].forEach((a) => a.scale.set(shirt.visible ? shirt.scale.x * 1.01 : 1, 1, shirt.visible ? shirt.scale.z * 1.01 : 1));
  // materials
  const sd = shellDef();
  M.shell.metalness = sd.metal ? 0.65 : sd.holo ? 0.3 : 0; M.shell.roughness = sd.metal ? 0.25 : sd.gloss || sd.holo ? 0.3 : 0.42;
  M.shell.clearcoat = sd.gloss || sd.holo ? 1 : 0.6; M.shell.sheen = sd.gloss ? 0.15 : 0.4;
  M.shell.iridescence = sd.holo ? 1 : 0; M.shell.iridescenceIOR = 1.8; M.shell.iridescenceThicknessRange = [180, 720];
  lookTargets.shell.set(sd.shell); lookTargets.shade.set(sd.shade);
  lookTargets.sleeve = new THREE.Color(sleeve || sd.shell);
  lookTargets.fore = new THREE.Color(longSleeve ? sleeve : sd.shell); lookTargets.longSleeve = longSleeve;
  const leather = !!(topId && TOPS[topId].leather);
  setFabric(M.sleeve, !!sleeve, leather); setFabric(M.fore, longSleeve, leather);
  const k = sleeve ? 1.13 : 1, k2 = longSleeve ? 1.1 : 1; state._armK = { k, k2 }; // arm thickness; saving thickens it further in updateBody
  [armL, armR].forEach((a) => { a.upper.scale.set(k, 1, k); a.fore.scale.set(k2, 1, k2); });
  lookTargets.leg = new THREE.Color(sd.shade);
  // antenna hidden by some hats
  const hatId = usable('hat') ? state.wear.hat : null;
  state._antennaHidden = !!(hatId && HIDES_ANTENNA.has(hatId));
  state._hover = !baby && state.wear.back === 'jetpack';
  codeCurtain.visible = hatId === 'foundercap';
  applyStage();
  updateA11y();
  if (bedKit.visible) hideForBed(); // dressed while in bed: still nothing on but the mask (getting out hides the bed first)
}

function applyStage() {
  const stage = stageOf(), baby = stage === 'baby';
  podShell.visible = screenBaby.visible = baby;
  headShell.visible = screenFull.visible = !baby;
  bodyG.visible = !baby; legsG.visible = !baby; babyFeet.visible = baby;
  armL.g.visible = armR.g.visible = !baby;
  pods.forEach((p) => { p.visible = stage === 'teen' || stage === 'grown'; });
  antenna.visible = !state._antennaHidden && stage !== 'kid';
  if (baby) { stalk.scale.y = 0.45; stalk.position.y = 0.063; tip.position.y = 0.15; tip.scale.setScalar(0.75); }
  else { stalk.scale.y = 1; stalk.position.y = 0.14; tip.position.y = 0.3; tip.scale.setScalar(1); }
  halo.visible = stage === 'grown' && state.life !== 'dead';
  chest.visible = stage === 'grown' && !shirt.visible;
  headPivot.position.y = baby ? 0.1 : 0.74;
  headG.position.y = baby ? 0.54 : 0.5;
  if (baby) { glassesAnchor.position.set(0, -0.016, 0.476); glassesAnchor.scale.setScalar(0.76); } else { glassesAnchor.position.set(0, 0.02, 0.5); glassesAnchor.scale.setScalar(1); }
  ledLight.position.z = baby ? 0.8 : 0.85;
  plant.position.set(baby ? 0.2 : 0.27, baby ? 0.08 : 0.12, baby ? 0.4 : 0.42);
}
function updateA11y() {
  const worn = SLOTS.map(([s]) => state.wear[s]).filter(Boolean).map((id) => Object.values(ITEMS).flat().find((i) => i.id === id)?.name).filter(Boolean);
  canvas.setAttribute('aria-label', `Stash, ${state.stage}, ${shellDef().name} shell${worn.length ? ', wearing ' + worn.join(', ') : ''}`);
}

/* =====================================================================
   Particles, coins, props
   ===================================================================== */
const TEX = {
  glow: glowTex,
  heart: canvasTex(128, 128, (x, W) => { x.fillStyle = '#fb7185'; x.shadowColor = '#fb7185'; x.shadowBlur = 16; x.beginPath(); x.moveTo(W / 2, W * 0.82); x.bezierCurveTo(W * 0.1, W * 0.55, W * 0.12, W * 0.18, W / 2, W * 0.34); x.bezierCurveTo(W * 0.88, W * 0.18, W * 0.9, W * 0.55, W / 2, W * 0.82); x.fill(); }),
  spark: canvasTex(64, 64, radial([[0, 'rgba(255,255,240,1)'], [0.2, 'rgba(253,224,71,0.9)'], [0.55, 'rgba(251,146,60,0.25)'], [1, 'rgba(251,146,60,0)']])),
  star: canvasTex(128, 128, (x, W) => { const g = x.createRadialGradient(W / 2, W / 2, 0, W / 2, W / 2, W / 2); g.addColorStop(0, 'rgba(255,255,255,1)'); g.addColorStop(1, 'rgba(255,255,255,0)'); x.fillStyle = g; x.beginPath(); x.moveTo(W / 2, 0); x.quadraticCurveTo(W * 0.55, W * 0.45, W, W / 2); x.quadraticCurveTo(W * 0.55, W * 0.55, W / 2, W); x.quadraticCurveTo(W * 0.45, W * 0.55, 0, W / 2); x.quadraticCurveTo(W * 0.45, W * 0.45, W / 2, 0); x.fill(); }),
  z: canvasTex(128, 128, (x, W) => { x.fillStyle = '#cbd5e1'; x.font = `600 ${W * 0.8}px Fredoka, 'DM Sans', sans-serif`; x.textAlign = 'center'; x.textBaseline = 'middle'; x.fillText('z', W / 2, W / 2); }),
  plus: canvasTex(256, 128, (x, W, H) => { x.font = `800 ${H * 0.62}px 'DM Sans', sans-serif`; x.textAlign = 'center'; x.textBaseline = 'middle'; x.lineWidth = 10; x.strokeStyle = 'rgba(4,20,14,0.85)'; x.strokeText('+10', W / 2, H / 2); x.fillStyle = '#fbbf24'; x.fillText('+10', W / 2, H / 2); }),
};
// a bead of sweat: a teardrop, tip up, with a highlight (falling drops point their tip back along their path)
TEX.drop = canvasTex(64, 96, (x, W, H) => {
  const g = x.createLinearGradient(0, H * 0.2, 0, H); g.addColorStop(0, '#e0f2fe'); g.addColorStop(1, '#38bdf8');
  x.fillStyle = g; x.beginPath(); x.moveTo(W / 2, H * 0.04); x.bezierCurveTo(W * 0.62, H * 0.3, W * 0.94, H * 0.5, W * 0.94, H * 0.68); x.arc(W / 2, H * 0.68, W * 0.44, 0, Math.PI); x.bezierCurveTo(W * 0.06, H * 0.5, W * 0.38, H * 0.3, W / 2, H * 0.04); x.fill();
  x.strokeStyle = 'rgba(14,116,144,0.55)'; x.lineWidth = 3; x.stroke();
  x.fillStyle = 'rgba(255,255,255,0.95)'; x.beginPath(); x.ellipse(W * 0.36, H * 0.66, W * 0.1, H * 0.09, -0.5, 0, 7); x.fill();
});
TEX.note = canvasTex(128, 128, (x, W) => { x.fillStyle = '#ffffff'; x.beginPath(); x.ellipse(W * 0.38, W * 0.72, W * 0.16, W * 0.12, -0.4, 0, 7); x.fill(); x.fillRect(W * 0.5, W * 0.18, W * 0.07, W * 0.55); x.beginPath(); x.moveTo(W * 0.57, W * 0.18); x.quadraticCurveTo(W * 0.85, W * 0.3, W * 0.78, W * 0.48); x.lineTo(W * 0.57, W * 0.34); x.fill(); });
const parts = [];
function emit(type, pos, o = {}) {
  if (parts.length > 170) return;
  const mat = new THREE.SpriteMaterial({ map: TEX[type], color: o.color || 0xffffff, transparent: true, depthWrite: false, blending: o.add ? THREE.AdditiveBlending : THREE.NormalBlending });
  const s = new THREE.Sprite(mat); s.position.copy(pos); const size = o.size || 0.15; s.scale.set(size * (o.aspect || 1), size, 1); scene.add(s);
  parts.push({ s, v: (o.v || new THREE.Vector3()).clone(), g: o.g ?? 0, life: o.life || 1, age: 0, size, aspect: o.aspect || 1, grow: o.grow || 0, drag: o.drag || 0, wob: o.wob || 0, ph: Math.random() * 6, align: !!o.align, splash: !!o.splash });
}
function updateParts(dt) {
  for (let i = parts.length - 1; i >= 0; i--) {
    const p = parts[i]; p.age += dt;
    if (p.age >= p.life) { scene.remove(p.s); p.s.material.dispose(); parts.splice(i, 1); continue; }
    p.v.y -= p.g * dt; if (p.drag) p.v.multiplyScalar(1 - p.drag * dt);
    p.s.position.addScaledVector(p.v, dt); if (p.wob) p.s.position.x += Math.sin(p.age * 6 + p.ph) * p.wob * dt;
    if (p.align) p.s.material.rotation = Math.atan2(p.v.x, -p.v.y); // the drop's tip trails behind it
    // a drop that lands makes a tiny splash on the floor
    if (p.splash && p.s.position.y < 0.015) { const at = p.s.position.clone().setY(0.02); for (let k = 0; k < 3; k++) emit('glow', at, { v: new THREE.Vector3(rand(-0.25, 0.25), rand(0.25, 0.5), rand(-0.1, 0.25)), g: 3, size: 0.022, life: 0.32, color: 0x7dd3fc, add: true }); scene.remove(p.s); p.s.material.dispose(); parts.splice(i, 1); continue; }
    const k = p.age / p.life; p.s.material.opacity = k < 0.15 ? k / 0.15 : 1 - Math.pow((k - 0.15) / 0.85, 2);
    const sc = p.size * (1 + p.grow * p.age); p.s.scale.set(sc * p.aspect, sc, 1);
  }
}
const coins = [];
function popCoin(from, n = 1, spread = 1) {
  for (let i = 0; i < n; i++) {
    const m = buckMesh(0.07, 0.018, scene); m.position.copy(from); m.traverse((o) => { o.userData.noHit = true; });
    coins.push({ m, v: new THREE.Vector3(rand(-0.5, 0.5) * spread, rand(2.0, 2.8), rand(0.4, 0.9)), w: new THREE.Vector3(rand(4, 9), rand(-3, 3), rand(-2, 2)), age: 0, bounced: 0 });
  }
}
function updateCoins(dt) {
  for (let i = coins.length - 1; i >= 0; i--) {
    const c = coins[i]; c.age += dt; c.v.y -= 6.5 * dt; c.m.position.addScaledVector(c.v, dt);
    c.m.rotation.x += c.w.x * dt; c.m.rotation.y += c.w.y * dt;
    if (c.m.position.y < 0.01) { c.m.position.y = 0.01; if (c.bounced < 2) { c.v.y = -c.v.y * 0.4; c.v.x *= 0.6; c.v.z *= 0.6; c.bounced++; } else { c.v.set(0, 0, 0); c.w.multiplyScalar(0.9); } }
    if (c.age > 2.2) { const s = Math.max(0, 1 - (c.age - 2.2) / 0.5); c.m.scale.setScalar(s); if (s <= 0) { scene.remove(c.m); coins.splice(i, 1); } }
  }
}

/* =====================================================================
   Sound (tiny synth, starts after the first tap)
   ===================================================================== */
let ac = null, soundOn = true, touched = false;
function audio() { if (!soundOn) return null; if (!ac) { try { ac = new (window.AudioContext || window.webkitAudioContext)(); } catch (e) { return null; } } if (ac.state === 'suspended') ac.resume(); return ac; }
function tone(freq, dur, o = {}) {
  const a = audio(); if (!a) return; const t = a.currentTime + (o.delay || 0);
  const osc = a.createOscillator(), g = a.createGain(); osc.type = o.type || 'sine';
  osc.frequency.setValueAtTime(freq, t); if (o.slide) osc.frequency.exponentialRampToValueAtTime(Math.max(30, freq * o.slide), t + dur);
  g.gain.setValueAtTime(0.0001, t); g.gain.exponentialRampToValueAtTime(o.vol || 0.1, t + (o.attack || 0.01)); g.gain.exponentialRampToValueAtTime(0.0001, t + dur);
  osc.connect(g).connect(a.destination); osc.start(t); osc.stop(t + dur + 0.05);
}
const SFX = {
  boop() { tone(520, 0.16, { slide: 1.7 }); tone(780, 0.14, { delay: 0.07, slide: 1.35, vol: 0.08 }); },
  coin() { tone(988, 0.08, { type: 'square', vol: 0.04 }); tone(1319, 0.28, { type: 'square', vol: 0.04, delay: 0.07 }); },
  up() { [523, 659, 784, 1047].forEach((f, i) => tone(f, 0.22, { type: 'triangle', vol: 0.09, delay: i * 0.08 })); },
  sad() { [392, 349, 311, 262].forEach((f, i) => tone(f, 0.42, { type: 'triangle', vol: 0.07, delay: i * 0.3 })); },
  zap() { tone(160, 0.22, { type: 'sawtooth', vol: 0.035, slide: 0.45 }); tone(900, 0.06, { type: 'square', vol: 0.025, delay: 0.05 }); },
  bleep() { tone(1200, 0.08, { type: 'square', vol: 0.035 }); tone(1600, 0.09, { type: 'square', vol: 0.035, delay: 0.09 }); },
  pick() { tone(660, 0.08, { type: 'triangle', vol: 0.06 }); tone(990, 0.08, { type: 'triangle', vol: 0.05, delay: 0.05 }); },
  off() { tone(440, 1.0, { vol: 0.09, slide: 0.12 }); },
  boot() { [262, 392, 523, 784].forEach((f, i) => tone(f, 0.2, { vol: 0.08, delay: 0.2 + i * 0.13 })); },
  charge() { tone(200, 1.2, { type: 'sawtooth', vol: 0.03, slide: 4.5 }); },
  snore() { tone(130, 0.7, { vol: 0.05, slide: 0.8, attack: 0.2 }); tone(96, 0.9, { type: 'sawtooth', vol: 0.018, slide: 0.85, attack: 0.3 }); tone(1180, 0.7, { type: 'sine', vol: 0.012, slide: 0.62, attack: 0.2, delay: 1.5 }); },
  grr() { tone(110, 0.32, { type: 'sawtooth', vol: 0.05, slide: 0.8 }); tone(140, 0.22, { type: 'sawtooth', vol: 0.035, delay: 0.12, slide: 0.7 }); },
  thudStep() { tone(85, 0.12, { type: 'sine', vol: 0.09, slide: 0.7 }); },
  puff() { [0, 0.35, 0.7].forEach((d) => tone(240, 0.16, { type: 'triangle', vol: 0.035, delay: d, slide: 0.6 })); },
  thud() { tone(70, 0.18, { type: 'sine', vol: 0.12, slide: 0.6 }); },
  burp() { tone(120, 0.26, { type: 'sawtooth', vol: 0.05, slide: 0.65 }); tone(95, 0.18, { type: 'triangle', vol: 0.05, delay: 0.1, slide: 0.8 }); },
  chomp() { tone(260, 0.05, { type: 'square', vol: 0.03 }); tone(200, 0.06, { type: 'square', vol: 0.025, delay: 0.06 }); },
  ding() { tone(1568, 0.12, { type: 'sine', vol: 0.03 }); tone(2093, 0.16, { type: 'sine', vol: 0.025, delay: 0.08 }); },
  lift() { tone(330, 0.1, { type: 'triangle', vol: 0.05, slide: 1.4 }); },
  shutter() { tone(2600, 0.025, { type: 'square', vol: 0.05 }); tone(900, 0.05, { type: 'square', vol: 0.045, delay: 0.05, slide: 0.6 }); },
  giggle() { [700, 820, 700, 900].forEach((f, i) => tone(f, 0.07, { type: 'triangle', vol: 0.06, delay: i * 0.075 })); },
  whoosh() { tone(300, 0.5, { type: 'sine', vol: 0.05, slide: 3 }); },
  slurp() { tone(520, 0.07, { type: 'triangle', vol: 0.025, slide: 1.4 }); },
  ahh() { tone(392, 0.35, { type: 'sine', vol: 0.05, slide: 0.8 }); },
  beat() { tone(90, 0.12, { type: 'sine', vol: 0.08 }); tone(90, 0.12, { type: 'sine', vol: 0.06, delay: 0.18 }); },
  yawn() { tone(330, 0.9, { type: 'sine', vol: 0.05, slide: 0.55, attack: 0.25 }); },
  note() { tone(pick([523, 587, 659, 784]), 0.14, { type: 'triangle', vol: 0.04 }); },
  step() { tone(140, 0.05, { type: 'sine', vol: 0.03 }); },
  purr() { for (let i = 0; i < 6; i++) tone(110 + (i % 2) * 8, 0.12, { type: 'sine', vol: 0.04, delay: i * 0.1 }); }
};
const buzz = () => {}; // the host plays haptics
function firstTouch() { if (touched) return; touched = true; audio(); }

/* =====================================================================
   Animation state
   ===================================================================== */
const anim = { t: 0, blink: 0, nextBlink: 2, look: new THREE.Vector2(), lookTarget: new THREE.Vector2(), lastPointer: -10, nextWander: 1,
  squint: 0, dizzy: 0, taps: [], spin: 0, bounceY: 0, bounceV: 0, scale: STAGE_SCALE.grown, scaleV: 0, crt: 0, crtOn: false, boot: 0, charge: 0, plant: 0, plantWiggle: 0, deadAt: -1, lean: 0, flicker: 1, nextZ: 0, nextSpark: 0, nextCheer: 0, hoverY: 0, glitchJit: 0, sparkle: 0, flash: 0, surprise: 0, idleFace: null, idleFaceT: 0, nextIdle: 7, wave: 0, paused: false, dizzyAt: -99, madUntil: 0 };
const ARM_KEYS = ['lz', 'lx', 'lez', 'lex', 'rz', 'rx', 'rez', 'rex'];
const arms = { lz: -0.38, lx: 0, lez: 0.18, lex: -0.1, rz: 0.38, rx: 0, rez: -0.18, rex: -0.1 };
const armV = {}; // arm speeds, for the spring
let faceKey = '';

function setLookFromPointer(e) {
  const r = canvas.getBoundingClientRect();
  const nx = ((e.clientX - r.left) / r.width) * 2 - 1, ny = -((e.clientY - r.top) / r.height) * 2 + 1;
  anim.lookTarget.set(clamp(nx * 1.2, -1, 1), clamp((ny - 0.15) * 1.2, -1, 1)); anim.lastPointer = anim.t;
}

// Arm poses. z = shoulder out (left arm negative), x = forward (negative), lez/rez + lex/rex = elbow.
// Tuned so hands and forearms never pass through the head, body or clothes.
const POSES = {
  down: { lz: -0.38, lx: 0, lez: 0.18, lex: -0.1, rz: 0.38, rx: 0, rez: -0.18, rex: -0.1 },
  wave: { rz: 1.32, rx: 0, rez: 1.3, rex: 0, swing: 0.32 },
  hold: { lz: -0.5, lx: -0.2, lez: 0.08, lex: -1.25 },
  holdLow: { lz: -0.5, lx: -0.08, lez: 0.08, lex: -0.9 },
  cheer: { lz: -2.0, lx: 0, lez: -0.4, lex: 0, rz: 2.0, rx: 0, rez: 0.4, rex: 0, swing: 0.14 },
  hips: { lz: -0.95, lx: 0.12, lez: 1.75, lex: 0.25, rz: 0.95, rx: 0.12, rez: -1.75, rex: 0.25 },
  worried: { lz: -0.25, lx: -0.6, lez: 0.5, lex: -0.7, rz: 0.25, rx: -0.6, rez: -0.5, rex: -0.7 },
  low: { lz: -0.36, lx: 0.06, lez: 0.14, lex: 0, rz: 0.36, rx: 0.06, rez: -0.14, rex: 0 },
  critical: { lz: -0.38, lx: 0, lez: 0.16, lex: -0.05, rz: 0.6, rx: 0.12, rez: -0.25, rex: 0 },
  dead: { lz: -0.4, lx: 0.12, lez: 0.12, lex: 0, rz: 0.46, rx: 0.15, rez: -0.06, rex: 0 }
};
function poseTarget(t) {
  const stage = stageOf(), L = state.life;
  // Something in the hand keeps the left arm in the hold pose for every mood, so the drink,
  // coin or balloon string never swings through the head or body. Only the free arm acts.
  const hold = !!state.wear.hand && stage !== 'baby';
  const P = (k) => ({ ...POSES[k] });
  let p = { ...P('down'), lean: 0, headZ: 0, headX: 0 };
  const decay = L === 'dead' || L === 'critical' || L === 'glitch' || L === 'low';
  if (L === 'dead') p = { ...P('dead'), lean: -0.24, headZ: -0.1, headX: 0.34 };
  else if (L === 'critical') p = { ...P('critical'), lean: -0.085, headZ: -0.06 + Math.sin(t * 9) * 0.01, headX: 0.12 };
  else if (L === 'glitch') { p = { ...P('down'), lean: 0, headZ: 0, headX: 0.05 }; if (Math.random() < 0.04) anim.glitchJit = rand(-0.06, 0.06); p.headZ += anim.glitchJit; }
  else if (L === 'low') p = { ...P('low'), lean: 0, headZ: 0.05 * Math.sin(t * 0.8), headX: 0.16 };
  else if (state.mood === 'cheer') { const w = Math.sin(t * 9) * POSES.cheer.swing; p = { ...P('cheer'), lean: 0, headZ: Math.sin(t * 4.5) * 0.05, headX: -0.06 }; p.lz -= w; p.lez += w; p.rz += w; p.rez -= w; }
  else if (state.mood === 'worried') p = { ...P('worried'), lean: 0, headZ: Math.sin(t * 13) * 0.012, headX: 0.06 };
  else if (state.mood === 'angry') p = { ...P('hips'), lean: 0, headZ: Math.sin(t * 1.6) * 0.025, headX: 0.09 }; // hands on hips
  else if (stage === 'teen' || stage === 'grown') { const w = POSES.wave; p.rz = w.rz; p.rx = w.rx; p.rez = w.rez + Math.sin(t * 7.5) * w.swing; p.rex = w.rex; }
  const cradle = GRIPS[state.wear.hand] && GRIPS[state.wear.hand].type === 'cradle'; // the piggy sits on the flat hand: a drooping forearm would push into its back
  if (hold) Object.assign(p, (L === 'low' || L === 'critical' || L === 'dead') && !cradle ? POSES.holdLow : POSES.hold); // shut down, it still keeps hold, low
  if (anim.wave > 0 && !decay) { const w = POSES.wave; p.rz = w.rz; p.rx = w.rx; p.rez = w.rez + Math.sin(t * 15) * (w.swing + 0.06); p.rex = w.rex; }
  if (power.off && L !== 'dead' && !act.name) offPose(p); // switched off (Sequences)
  const seqDef = curSeq(); // care sequences play on low battery too; Baby-capable ones play for a Baby
  if ((!decay || (seqDef && seqDef.care)) && (stage !== 'baby' || BED_ACTIONS.has(act.name) || (seqDef && seqDef.baby))) applyAction(p, t);
  if (cradle && hold && !anim.kit && p.lex > -1.2) p.lex = -1.2; // the piggy rides on the flat hand: a drooping forearm would push into its back
  return p;
}

/* =====================================================================
   Face selection per frame
   ===================================================================== */
function faceParams(t) {
  const L = state.life;
  let led = ledHex(), expr = state.face, glow = 1;
  if (anim.crt > 0 && anim.crtOn) { return { expr: 'critical', col: '#f87171', glow: 1, crt: anim.crt, t }; }
  if (anim.boot > 0) return { expr: 'boot', col: led, glow: 1, progress: 1 - anim.boot / 1.9, t };
  if (anim.charge > 0) return { expr: 'charge', col: '#34d399', glow: 1.2, progress: 1 - anim.charge / 1.5, t };
  if (L === 'dead') return { expr: 'off', col: '#334155', glow: 0, t };
  const sq = curSeq(); // a sequence steers the face (care ones on low battery too), before the battery faces
  if (sq && act.face && (sq.care || L === 'ok')) return { expr: act.face, col: act.faceCol || led, glow: act.faceGlow ?? 1.1, blink: ['sip', 'content', 'yawn', 'calm', 'charge', 'powerup', 'peek', 'dark'].includes(act.face) ? 0 : anim.blink, lx: anim.look.x, ly: anim.look.y, progress: act.progress, t };
  if (power.off) return { expr: 'dark', col: '#1e293b', glow: 0, t }; // switched off: a dark screen, no cracks (that is the gravestone's face)
  // Size changes briefly take over the chosen face, without hiding battery emergencies.
  // The selection itself stays untouched, so matrix/custom faces return afterwards.
  if (sizeReveal && (L === 'ok' || L === 'low')) {
    const growing = sizeReveal.to > sizeReveal.from, rt = sizeReveal.t;
    const expr = reduceMotion ? (growing ? 'surprised' : 'content')
      : rt < 1.2 ? (growing ? 'big' : 'focus')
      : rt < 3.6 ? (growing ? 'surprised' : 'cheer')
      : growing ? 'shy' : 'content';
    return { expr, col: led, glow: 1.1, blink: 0, lx: 0,
      ly: growing && rt < 1.2 && !reduceMotion ? 0.3 : 0, t };
  }
  if (anim.dizzy > 0) return { expr: 'dizzy', col: led, glow: 1, t };
  if (L === 'critical') return { expr: 'critical', col: '#f87171', glow: anim.flicker, t };
  if (L === 'glitch') return { expr: 'glitch', col: '#fbbf24', glow: 1, t: Math.floor(t * 14) };
  if (anim.squint > 0) return { expr: 'squint', col: led, glow: 1.15, t, lx: anim.look.x, ly: anim.look.y };
  if (anim.surprise > 0) return { expr: 'surprised', col: led, glow: 1.1, t, lx: anim.look.x, ly: anim.look.y };
  if (act.face && L === 'ok') return { expr: act.face, col: led, glow: 1.1, blink: act.face === 'sip' || act.face === 'content' || act.face === 'yawn' ? 0 : anim.blink, lx: anim.look.x, ly: anim.look.y, t };
  if (L === 'low') return { expr: 'sleepy', col: mixHex(led, '#0b1220', 0.45), glow: 0.5, lx: anim.look.x * 0.4, ly: anim.look.y * 0.4, t };
  if (state.mood === 'worried') { expr = 'worried'; led = '#fbbf24'; }
  else if (state.mood === 'angry') { expr = 'angry'; led = '#fb923c'; }
  else if (state.mood === 'cheer') expr = 'cheer';
  else if (anim.idleFace && anim.idleFaceT > 0) expr = anim.idleFace; // a little flash of personality
  // animated faces redraw every frame tick
  const tt = expr === 'heart' || expr === 'star' || expr === 'sparkle' || expr === 'matrix' ? Math.floor(t * 20) / 20 : t;
  return { expr, col: led, glow, blink: anim.blink, lx: anim.look.x, ly: anim.look.y, t: tt };
}
function mixHex(a, b, k) { const c = new THREE.Color(a).lerp(new THREE.Color(b), k); return '#' + c.getHexString(); }
function effectiveLed() {
  const L = state.life;
  if (L === 'dead') return '#000000';
  if (L === 'critical') return '#f87171';
  if (L === 'glitch') return '#fbbf24';
  if (state.mood === 'worried' && L !== 'low') return '#fbbf24';
  if (state.mood === 'angry' && L === 'ok') return '#fb923c'; // cross: an orange-red glow
  if (L === 'ok' && bodyNow.party > 0.3) return mixHex(ledHex(), '#' + new THREE.Color().setHSL((anim.t * 0.35) % 1, 0.9, 0.6).getHexString(), Math.min(1, bodyNow.party)); // party lights
  return ledHex();
}

/* =====================================================================
   Stage and battery changes (called by the host)
   ===================================================================== */
function burst(type, n) {
  const c = new THREE.Vector3(); headG.getWorldPosition(c);
  for (let i = 0; i < n; i++) emit(type, c.clone().add(new THREE.Vector3(rand(-0.7, 0.7), rand(-0.6, 0.6), rand(0.2, 0.6))), { v: new THREE.Vector3(rand(-0.6, 0.6), rand(0.2, 1.2), rand(0, 0.5)), size: rand(0.08, 0.2), life: rand(0.7, 1.3), add: true, color: type === 'star' ? 0xfef3c7 : 0xffffff });
}
// quiet: first paint, so nothing plays.
function setStatus(next, quiet) {
  const prevStage = state.stage, prevLife = state.life;
  const stage = STAGES.includes(next.stage) ? next.stage : prevStage;
  const life = LIVES.includes(next.life) ? next.life : prevLife;
  const mood = ['happy', 'worried', 'cheer', 'angry'].includes(next.mood) ? next.mood : state.mood;
  state.stage = stage; state.life = life; state.mood = life === 'dead' ? 'happy' : mood;
  anim.crt = 0; anim.crtOn = false;
  if (quiet) { if (life === 'dead') { anim.plant = 1; anim.deadAt = -10; } applyLook(); return; }
  if (prevLife === 'dead' && life !== 'dead') { power.off = false; power.lit = 1; } // a new bot starts plugged in
  if (prevLife === 'dead' && life !== 'dead') { anim.plant = Math.min(anim.plant, 0.4); anim.boot = 1.9; SFX.boot(); anim.scaleV += 1.4; setTimeout(() => burst('star', 14), 1900); }
  else if (life === 'dead' && prevLife !== 'dead') { anim.crtOn = true; anim.crt = 0.0001; anim.deadAt = anim.t; SFX.off(); setTimeout(() => SFX.sad(), 900); }
  else if (life === 'ok' && prevLife !== 'ok' && ((curSeq() && curSeq().care) || anim.t - (care.lastCareEnd ?? -99) < 4)) { /* a spare just went in: that sequence already showed the charge */ }
  else if (life === 'ok' && prevLife !== 'ok') { anim.charge = 1.5; SFX.charge(); setTimeout(() => { SFX.up(); burst('star', 16); popFromSlot(4); }, 1500); }
  else if (life !== prevLife) {
    if (life === 'low') SFX.snore(); else if (life === 'glitch') SFX.zap(); else if (life === 'critical') { SFX.zap(); setTimeout(() => SFX.zap(), 180); }
  }
  if (STAGES.indexOf(stage) > STAGES.indexOf(prevStage)) { anim.scaleV += 1.6; burst('star', 18); SFX.up(); setTimeout(() => popFromSlot(3), 300); }
  if (prevStage === 'baby' && stage === 'kid' && next.growUp !== false) setTimeout(() => { if (stageOf() === 'kid') play('growUp', { id: 'growUp-auto' }); }, 1100); // its first look at its new hands and feet
  if (mood === 'cheer' && life !== 'dead') { SFX.up(); burst('star', 10); }
  applyLook();
}
function popFromSlot(n) { const p = new THREE.Vector3(); slot.getWorldPosition(p); if (stageOf() === 'baby') headG.getWorldPosition(p); popCoin(p, n); }
function plusText(text) {
  const p = new THREE.Vector3(); headG.getWorldPosition(p);
  const tex = canvasTex(256, 128, (x, W, H) => { x.font = `800 ${H * 0.56}px -apple-system, 'Helvetica Neue', Arial, sans-serif`; x.textAlign = 'center'; x.textBaseline = 'middle'; x.lineWidth = 10; x.strokeStyle = 'rgba(4,20,14,0.85)'; x.strokeText(text, W / 2, H / 2); x.fillStyle = '#fbbf24'; x.fillText(text, W / 2, H / 2); });
  TEX._plus = tex; emit('_plus', p.add(new THREE.Vector3(0, 0.7, 0.4)), { v: new THREE.Vector3(0, 0.6, 0), size: 0.34, aspect: 2, life: 1.6 });
}

/* =====================================================================
   Actions: little things Stash does, one at a time.
   Each eases in and out of the current pose, and can steer the face,
   the head, the held thing and the free hand. Picked by context (what
   Stash holds or wears), by taps, and by the host (try-ons, earning).
   ===================================================================== */
const act = { name: null, t: 0, dur: 0, rightUpright: 0, fired: {}, lastBeat: -1 };
const smooth = (x) => { x = clamp(x, 0, 1); return x * x * (3 - 2 * x); };
const window01 = (u, a, b) => (u <= a || u >= b ? 0 : 1); // inside [a, b]
const envelope = (u, a = 0.18, b = 0.2) => (u < a ? smooth(u / a) : u > 1 - b ? smooth((1 - u) / b) : 1);
// One rep, as a fraction of its period: up (concentric) quicker, a squeeze at the top, then down slow and controlled.
// k: 0 at rest, 1 at the top. Before the first rep (tt < 0) it rests.
function repAt(tt, period, up = 0.36, hold = 0.14) {
  if (tt < 0) return { k: 0, rising: false, top: false, n: -1 };
  const n = Math.floor(tt / period), f = (tt / period) % 1;
  const k = f < up ? smooth(f / up) : f < up + hold ? 1 : 1 - smooth((f - up - hold) / (1 - up - hold));
  return { k, rising: f < up, top: f >= up && f < up + hold, n };
}
// The end of a workout: shake the sweat off (a quick head shake, drops flying), then a big breath out.
function phew(p, u, a, b) {
  const w = clamp((u - a) / (b - a), 0, 1), on = smooth(w / 0.12);
  const shake = Math.sin(w * Math.PI * 9) * Math.max(0, 1 - w * 1.6) * on;
  act.headY = shake * 0.42; p.headZ += shake * 0.08; p.headX += 0.06 * on - 0.12 * smooth((w - 0.6) / 0.3); // then the head tips back for the breath out
  act.effort = 0; act.strain = 0;
  act.face = w < 0.55 ? 'strain' : 'phew';
  if (act.once('fling', w > 0.06)) { sweat(4, 1.5); SFX.whoosh(); }
  if (act.once('fling2', w > 0.22)) sweat(3, 1.2);
  if (act.once('ahh', w > 0.6)) { SFX.ahh(); headG.getWorldPosition(tmpV); emit('glow', tmpV.clone().add(new THREE.Vector3(0, -0.2, 0.62)), { v: new THREE.Vector3(0, 0.25, 0.25), size: 0.18, grow: 1.8, life: 1.1, color: 0xe2e8f0 }); }
}
const tummyReach = () => -0.8 - 0.45 * bodyNow.round - (state.wear.bag === 'bumbag' ? 0.35 : 0) - (state.wear.top && TOPS[state.wear.top] && TOPS[state.wear.top].puffy ? 0.15 : 0);
const freeArms = (q) => { if (!state._held) return q; const o = { ...q }; ['lz', 'lx', 'lez', 'lex'].forEach((k) => delete o[k]); return o; }; // the holding arm keeps its hold
const mixPose = (p, q, e) => { for (const k in q) if (typeof q[k] === 'number' && typeof p[k] === 'number') p[k] = lerp(p[k], q[k], e); };
const DRINKS = new Set(['matcha', 'boba', 'coffee']);
const ACTIONS = {
  // bring the drink up, lean in to the straw, sip, sigh
  sip: {
    dur: 3.2,
    pose: (u, p) => {
      const e = envelope(u, 0.22, 0.22);
      mixPose(p, { lz: -0.14, lx: -1.55, lez: 0.44, lex: -0.5, headX: 0.18, headZ: 0.08, lean: 0.03 }, e); // swept with clipReport: closest sip with no overlap
      act.headY = -0.42 * e;
      act.item = { rz: -0.2 * e, rx: 0.12 * e };
      act.face = u > 0.24 && u < 0.78 ? 'sip' : u >= 0.78 ? 'content' : null;
      if (u > 0.3 && u < 0.74 && act.beat(0.13)) bubble();
    },
    end: () => { burst('star', 5); SFX.ahh(); },
  },
  // dip, toss the coin, watch it spin, catch it
  flip: {
    dur: 1.7,
    pose: (u, p) => {
      const dip = u < 0.16 ? smooth(u / 0.16) : u < 0.24 ? 1 - smooth((u - 0.16) / 0.08) : 0;
      mixPose(p, { lex: -1.25 + 0.35 * dip, lx: -0.2 + 0.15 * dip }, 1);
      const f = clamp((u - 0.22) / 0.6, 0, 1);
      act.item = { x: -0.35 * Math.sin(f * Math.PI), y: Math.sin(f * Math.PI) * 0.72, rx: f * Math.PI * 8 }; // up and outward, clear of the head
      anim.lookTarget.set(-0.4, 0.2 + Math.sin(f * Math.PI) * 0.8); anim.lastPointer = anim.t;
      act.face = f > 0 && f < 1 ? 'surprised' : u >= 0.82 ? 'squint' : null;
      if (act.once('toss', u > 0.22)) SFX.coin();
      if (act.once('catch', u > 0.82)) { SFX.coin(); anim.bounceV += 0.6; }
    },
  },
  // tug the balloon down and let it bob back up
  tug: {
    dur: 1.9,
    pose: (u, p) => {
      const k = Math.sin(u * Math.PI * 3) * envelope(u, 0.1, 0.25);
      mixPose(p, { lex: -1.25 + 0.4 * k, lx: -0.2 + 0.2 * k }, 1);
      anim.lookTarget.set(-0.6, 0.9); anim.lastPointer = anim.t;
      act.face = 'sunny';
    },
  },
  // lift the wrist, look at it
  wrist: {
    dur: 2.6,
    pose: (u, p) => {
      const e = envelope(u, 0.22, 0.22);
      mixPose(p, { rz: 0.32, rx: -1.25, rez: -0.9, rex: -0.55, headX: 0.12, headZ: -0.05 }, e); // the head tips to the watch, not onto it
      act.headY = 0.36 * e;
      if (e > 0.5) { anim.lookTarget.set(0.75, -0.7); anim.lastPointer = anim.t; }
      act.face = u > 0.25 && u < 0.8 ? (state.wear.watch === 'fitband' ? 'calm' : 'big') : null;
      if (act.once('read', u > 0.35)) {
        if (state.wear.watch === 'fitband') { const p2 = new THREE.Vector3(); armR.wrist.getWorldPosition(p2); emit('heart', p2.add(new THREE.Vector3(0, 0.1, 0.1)), { v: new THREE.Vector3(0, 0.5, 0), size: 0.12, life: 1.2 }); plusText(`${68 + Math.floor(Math.random() * 14)} bpm`); SFX.beat(); }
        else { anim.flash = 0.6; SFX.bleep(); }
      }
    },
  },
  // big stretch with a yawn
  stretch: {
    dur: 2.8,
    pose: (u, p) => {
      const e = envelope(u, 0.3, 0.3);
      const holding = !!state._held;
      const back = state.wear.back ? -0.08 : -0.18; // with something on its back the head tips back less, so it never lands on it
      mixPose(p, holding ? { rz: 2.2, rx: 0, rez: 0.25, rex: 0, headX: back, lean: 0 } : { lz: -2.2, lx: 0, lez: -0.25, lex: 0, rz: 2.2, rx: 0, rez: 0.25, rex: 0, headX: back }, e);
      act.face = u > 0.2 && u < 0.75 ? 'yawn' : null;
      if (act.once('yawn', u > 0.2)) SFX.yawn();
    },
  },
  // a little dance
  dance: {
    dur: 4.4,
    pose: (u, p, t) => {
      const e = envelope(u, 0.1, 0.12);
      const beat = Math.sin(t * 9);
      const free = !state._held;
      mixPose(p, { rz: 1.6 + beat * 0.5, rx: 0, rez: 0.7 - beat * 0.5, rex: 0, headZ: beat * 0.12, lean: beat * 0.05 }, e);
      if (free) mixPose(p, { lz: -1.6 + beat * 0.5, lx: 0, lez: -0.7 - beat * 0.5, lex: 0 }, e);
      act.bob = Math.abs(beat) * 0.06 * e; act.sway = Math.sin(t * 4.5) * 0.35 * e;
      act.face = 'sunny';
      if (act.beat(0.42)) { headG.getWorldPosition(tmpV); emit('note', tmpV.clone().add(new THREE.Vector3(rand(-0.6, 0.6), 0.4, 0.3)), { v: new THREE.Vector3(rand(-0.2, 0.2), 0.6, 0), size: 0.16, life: 1.4, wob: 0.6, color: 0xa7f3d0 }); SFX.note(); }
    },
  },
  // show off something new: a turn, then hands on hips
  admire: {
    dur: 2.2,
    pose: (u, p) => {
      const e = envelope(u, 0.35, 0.2);
      if (!state._held) mixPose(p, { lz: -0.95, lx: 0, lez: 1.25, lex: 0.15 }, e);
      mixPose(p, { rz: 0.95, rx: 0, rez: -1.25, rex: 0.15, headX: -0.08 }, e);
      act.face = 'squint';
    },
  },
  // being patted on the head
  pet: {
    dur: 1.4,
    pose: (u, p, t) => {
      const e = envelope(u, 0.15, 0.3);
      const away = state._held ? -1 : 1; // lean into the pat, away from anything in the hand
      mixPose(p, { headZ: away * (0.14 + Math.sin(t * 11) * 0.04), headX: 0.12 }, e);
      act.face = 'content';
      if (act.beat(0.32)) { headG.getWorldPosition(tmpV); emit('heart', tmpV.clone().add(new THREE.Vector3(rand(-0.4, 0.4), 0.55, 0.3)), { v: new THREE.Vector3(0, 0.6, 0.1), size: 0.12, life: 1.1, wob: 0.4 }); }
    },
  },
  // hold the phone up and scroll; giggle at something
  scroll: {
    dur: 3.4,
    pose: (u, p) => {
      const e = envelope(u, 0.2, 0.2);
      mixPose(p, { lz: -0.12, lx: -1.15, lez: 0.6, lex: -0.85, headX: 0.3, headZ: 0.04 }, e);
      act.headY = -0.3 * e; act.item = { ry: Math.PI * e, rx: -0.35 * e, rz: 0.25 * e };
      anim.lookTarget.set(-0.4, -0.7); anim.lastPointer = anim.t;
      act.face = u > 0.2 && u < 0.62 ? 'big' : u >= 0.62 && u < 0.85 ? 'squint' : null;
      const it = built.get('phone'); if (it && it.userData.drawScreen && act.beat(0.08)) it.userData.drawScreen(act.t * 40);
      if (act.once('giggle', u > 0.62)) SFX.giggle();
    },
  },
  // a selfie: phone up at arm's length, a peace sign, the flash, then turn the phone round to show the photo
  selfie: {
    dur: 4.6,
    pose: (u, p, t) => {
      const e = envelope(u, 0.14, 0.16), show = smooth((u - 0.6) / 0.12);
      // arms are short next to that head, so it's a low selfie from the side: phone up and out, screen turned to the face
      mixPose(p, { lz: -0.6, lx: -2.39, lez: 0.08, lex: -0.08, headX: -0.1, headZ: -0.1, rz: 1.2, rx: -0.3, rez: 1.6, rex: -0.25 }, e * (1 - show));
      mixPose(p, { lz: -0.3, lx: -1.3, lez: 0.35, lex: -0.5, headX: 0.04, headZ: -0.08 }, e * show);
      act.headY = -0.32 * e * (1 - show);
      act.item = { rx: -0.3 * e * (1 - show), ry: (-2.0 * (1 - show) + Math.PI * show) * e };
      act.rightUpright = e * (1 - show);
      setGrip(armR, u > 0.1 && u < 0.6 ? 'peace' : 'open');
      const ph = built.get('phone'); if (ph && ph.userData.selfie && act.beat(0.06)) ph.userData.selfie(u < 0.5 ? 'view' : u < 0.56 ? 'flash' : 'photo', t);
      act.face = u < 0.16 ? null : u < 0.48 ? 'big' : u < 0.6 ? 'wink' : u < 0.9 ? 'heart' : null;
      if (act.once('shutter', u > 0.5)) cameraFlash();
      if (act.once('photo', u > 0.535)) popPhoto(); // on the action's clock, so a paused scene never fires it late
      if (act.once('giggle', u > 0.72)) SFX.giggle();
    },
    end: () => { const ph = built.get('phone'); if (ph) { ph.userData.took = false; if (ph.userData.drawScreen) ph.userData.drawScreen(0); } },
  },
  // a meal out: grab a burger, chomp it down, rub the belly, burp
  munch: {
    dur: 4.4,
    pose: (u, p) => {
      const e = envelope(u, 0.14, 0.18), eating = u < 0.64, rub = smooth((u - 0.66) / 0.1) * e;
      mixPose(p, { rz: 0.2, rx: -1.66, rez: -0.5, rex: -0.62, headX: 0.2, headZ: -0.08 }, e * (eating ? 1 : 0)); // the burger reaches the mouth, the wrist (and a watch) stays off the face
      mixPose(p, { rz: 0.42, rx: tummyReach(), rez: -0.7, rex: -0.35, headX: 0.04 }, rub);
      if (eating) p.rex += Math.sin(act.t * 20) * 0.04 * e; // little bites
      act.rightUpright = eating ? e : 0;
      if (act.once('grab', u > 0.13)) { setGrip(armR, 'pinch', 0.09, { dy: 0.035 + Math.max(0, armR.fore.scale.x - 1) * 0.07 }); burger.scale.setScalar(1); burger.visible = true; } // held up between thumb and fingers
      const bite = Math.floor(act.t / 0.42);
      if (u > 0.24 && eating && act.once('bite' + bite, true)) { SFX.chomp(); burger.scale.multiplyScalar(0.85); burger.getWorldPosition(tmpV); for (let i = 0; i < 3; i++) emit('glow', tmpV.clone(), { v: new THREE.Vector3(rand(-0.3, 0.3), rand(0, 0.3), rand(0.1, 0.4)), g: 1.6, size: 0.025, life: 0.7, color: 0xf59e0b }); }
      if (act.once('gone', u > 0.64)) { burger.visible = false; setGrip(armR, 'open'); }
      if (act.once('burp', u > 0.84)) { SFX.burp(); anim.puff = 1; headG.getWorldPosition(tmpV); emit('glow', tmpV.clone().add(new THREE.Vector3(0, -0.1, 0.6)), { v: new THREE.Vector3(0, 0.3, 0.2), size: 0.16, grow: 1.6, life: 1, color: 0xe2e8f0 }); }
      act.face = u < 0.2 ? 'big' : eating ? 'kawaii' : 'stuffed';
    },
    cleanup: () => { if (burger.visible) { burger.visible = false; setGrip(armR, 'open'); } },
  },
  // saving makes Stash strong: a double biceps flex
  flex: {
    dur: 2.4,
    pose: (u, p) => {
      const e = envelope(u, 0.2, 0.25);
      mixPose(p, freeArms({ lz: -1.3, lx: -0.25, lez: -1.75, lex: -0.2, rz: 1.3, rx: -0.25, rez: 1.75, rex: -0.2, headX: -0.06 }), e);
      act.rightUpright = e;
      act.face = u > 0.18 && u < 0.86 ? 'smirk' : null;
      if (act.once('pow', u > 0.32)) { SFX.up(); burst('star', 8); anim.bounceV += 0.6; }
    },
  },
  // the gym: sweatband on, alternating hammer curls that get harder, the dumbbells down, shake the sweat off, then a flex
  gym: {
    dur: 9.4,
    pose: (u, p) => {
      const e = envelope(u, 0.07, 0.1), T = act.t - 0.75, work = u > 0.075 && u < 0.7 ? 1 : 0;
      if (act.once('kit', u > 0.05)) gymKit(true, 'gym'); // once the arms are in place
      const per = 1.2, L = repAt(T, per), R = repAt(T - per / 2, per), late = smooth((u - 0.38) / 0.24); // the last reps are hard
      const cl = L.k * work, cr = R.k * work, down = smooth((u - 0.7) / 0.04) * (1 - smooth((u - 0.86) / 0.05)), show = smooth((u - 0.87) / 0.05) * e;
      const rest = 1 - Math.max(down, show);
      const cc = 1.62 - 0.16 * bodyNow.buff; // big forearms stop a little lower, clear of the head
      mixPose(p, { lz: -0.48, lx: -0.12 - 0.42 * cl, lez: 0.14, lex: -0.2 - cc * cl, rz: 0.48, rx: -0.12 - 0.42 * cr, rez: -0.14, rex: -0.2 - cc * cr, headX: 0.02 - 0.08 * late * Math.max(cl, cr), headZ: (cr - cl) * 0.06 }, e * rest); // the head tips back as the weight comes up
      mixPose(p, { lz: -0.5, lx: 0.12, lez: 0.1, lex: 0, rz: 0.5, rx: 0.12, rez: -0.1, rex: 0 }, down); // arms hang, the weights go down
      mixPose(p, { lz: -1.3, lx: -0.25, lez: -1.75, lex: -0.2, rz: 1.3, rx: -0.25, rez: 1.75, rex: -0.2, headX: -0.06 }, show);
      act.rightUpright = 0; act.freeHands = true; // the hands follow the forearms, so the weights curl with them
      act.bob = (-0.015 * (cl + cr) - 0.02 * late * Math.max(cl, cr)) * e;
      p.lean += (cr - cl) * 0.04 * late; // a little cheat to the side on the hard ones
      const topNow = work && ((L.top && L.n >= 0) || (R.top && R.n >= 0));
      act.effort = work ? 0.55 + 0.45 * late : 0;
      act.strain = topNow ? 0.4 + 0.6 * late : 0;
      if (work && T > 0 && act.once('L' + L.n, L.top)) { SFX.lift(); if (L.n > 1) sweat(1 + (late > 0.5 ? 1 : 0)); }
      if (work && T > 0 && act.once('R' + R.n, R.top)) { SFX.lift(); if (R.n > 1 && late > 0.3) sweat(1); }
      if (act.once('drop', u > 0.74)) { dumbbells.forEach((d) => { d.visible = false; }); SFX.thud(); anim.bounceV -= 0.4; }
      if (u >= 0.74 && u < 0.86) phew(p, u, 0.74, 0.86);
      else act.face = u < 0.075 ? 'calm' : work ? (topNow ? 'strain' : late > 0.55 ? 'puff' : 'focus') : 'smirk';
      if (act.once('pow', u > 0.9)) { SFX.up(); burst('star', 10); anim.bounceV += 0.7; }
    },
    cleanup: () => kitOff(), // also when the gym is cut short
  },
  // incline bench press: sit on the bench, lean back on the backrest, press the bar up and away from the chest
  bench: {
    dur: 9.6,
    pose: (u, p) => {
      const e = envelope(u, 0.1, 0.1);
      if (act.once('kit', u > 0.01)) gymKit(true, 'bench');
      act.benchPress = u > 0.14 && u < 0.79;
      const lying = smooth((u - 0.06) / 0.08) * (1 - smooth((u - 0.8) / 0.08));
      barbell.visible = lying > 0.92; // the bar is in the hands only while lying back on the bench
      Object.assign(act, { freeHands: true, tilt: -0.95 * lying, legTilt: (-0.5 + 0.95 * lying) * e, floorY: BENCH_SEAT, headFree: true, liftK: e, facing: -0.5 * e });
      const T = act.t - 1.5, R = repAt(T, 1.45, 0.34, 0.16), work = u > 0.15 && u < 0.76 ? 1 : 0, pr = work ? R.k : 0, late = smooth((u - 0.42) / 0.24);
      // the bar comes down to the chest with the elbows out wide, then straight up and a little forward of the face
      const bot = { lz: -1.05, lx: -0.62, lez: 0.0, lex: -0.98, rz: 1.05, rx: -0.62, rez: 0.0, rex: -0.98 };
      const top = { lz: -0.3, lx: -1.32, lez: 0.0, lex: -0.02, rz: 0.3, rx: -1.32, rez: 0.0, rex: -0.02 };
      act.press = pr;
      const arm = {}; for (const k in bot) arm[k] = lerp(bot[k], top[k], pr);
      mixPose(p, { ...arm, headX: 0.3, headZ: 0, lean: 0 }, lying);
      act.headY = 0;
      const topNow = work && R.top && R.n >= 0;
      act.effort = work ? 0.6 + 0.4 * late : 0; act.strain = topNow ? 0.5 + 0.5 * late : work && R.rising ? 0.25 : 0;
      act.legKick = work ? Math.sin(act.t * 9) * 0.06 * late : 0; // little feet kicking on the hard reps
      if (u >= 0.8 && u < 0.92) { phew(p, u, 0.8, 0.92); }
      else act.face = u < 0.12 ? null : u < 0.8 ? (topNow || (R.rising && pr > 0.45) ? 'strain' : late > 0.5 ? 'puff' : 'focus') : 'smirk';
      if (work && T > 0 && act.once('rep' + R.n, R.top)) { SFX.lift(); if (R.n >= 1) sweat(1 + (late > 0.5 ? 1 : 0)); }
      if (act.once('pow', u > 0.93)) { SFX.up(); burst('star', 8); anim.bounceV += 0.5; }
    },
    cleanup: () => kitOff(),
  },
  // Pilates on a mat: roll-ups (lie back, curl up, reach for the toes), then the hundred, then sit up tall
  pilates: {
    dur: 11.5,
    pose: (u, p, t) => {
      const e = envelope(u, 0.08, 0.1);
      if (act.once('kit', u > 0.01)) gymKit(true, 'pilates');
      let tilt = 0, lift = 0;
      const toCam = -0.75; // turned three-quarters, so you see the face working
      if (u < 0.52) {
        const ph = Math.max(0, act.t - 0.8) * 1.45, q = (1 - Math.cos(ph)) / 2, rising = Math.sin(ph) < 0;
        tilt = lerp(0.3, -1.3, q) * smooth(u / 0.08);
        mixPose(p, { lz: -0.3, lx: -1.35, lez: 0.1, lex: -0.1, rz: 0.3, rx: -1.35, rez: -0.1, rex: -0.1, headX: 0.22 + 0.12 * (1 - q) }, e);
        act.face = q > 0.6 ? 'focus' : rising && q < 0.5 ? 'strain' : 'focus';
        act.strain = rising && q < 0.45 ? 0.6 : 0; act.effort = 0.6;
        act.headY = 0.35 * smooth(-tilt);
      } else if (u < 0.84) {
        tilt = -1.15; lift = -0.7;
        const pump = Math.sin(t * 16) * 0.16;
        mixPose(p, { lz: -0.22, lx: 0.22 + pump, lez: 0.05, lex: 0, rz: 0.22, rx: 0.22 + pump, rez: -0.05, rex: 0, headX: 0.36 }, e);
        act.face = Math.floor(act.t / 1.1) % 2 ? 'puff' : 'strain'; act.strain = 0.55; act.effort = 1;
        act.headY = 0.4;
        if (act.beat(0.9)) sweat(1);
      } else {
        mixPose(p, { lz: -1.15, rz: 1.15, lez: 0.3, rez: -0.3, headX: -0.05 }, e); act.effort = 0; act.strain = 0; act.headY = 0;
        if (u < 0.93) phew(p, u, 0.84, 0.93); else act.face = 'content';
      }
      Object.assign(act, { freeHands: true, tilt: tilt * e, legTilt: (-Math.PI / 2 - tilt + lift) * e, floorY: 0.025, headFree: false, liftK: e, facing: toCam * e });
      if (act.once('breathe', u > 0.6)) SFX.puff();
    },
    cleanup: () => kitOff(),
  },
  // the treadmill: side on, a proper run with pumping arms, getting puffed, then a slow-down and a breather
  treadmill: {
    dur: 8.6,
    pose: (u, p, t) => {
      const e = envelope(u, 0.1, 0.12), r = bodyNow.round;
      if (act.once('kit', u > 0.02)) gymKit(true, 'treadmill');
      const dtp = clamp(t - (act.lastT ?? t), 0, 0.1); act.lastT = t;
      const pace = e * (u < 0.76 ? 1 : 1 - 0.75 * smooth((u - 0.76) / 0.08)); // slows to a walk at the end
      act.step = (act.step || 0) + 12 * (1 - 0.3 * r) * dtp * pace;
      const ph = Math.sin(act.step), late = smooth((u - 0.35) / 0.3);
      Object.assign(act, { freeHands: true, facing: 1.0 * e, stepAmp: 0.6 * pace, tilt: 0.12 * pace }); // three-quarters, so you see its face
      act.runPace = pace;
      act.bob = 0;
      mixPose(p, { lz: -0.4, lx: ph * 0.75 * pace, lez: 0.15, lex: -1.3, rz: 0.4, rx: -ph * 0.75 * pace, rez: -0.15, rex: -1.3, headX: 0.06 + 0.08 * late, headZ: ph * 0.04 * pace }, e);
      treadmill.userData.speed = 1.6 * pace;
      act.effort = u < 0.8 ? 0.5 + 0.5 * late : 0; act.strain = 0;
      if (u >= 0.82 && u < 0.94) phew(p, u, 0.82, 0.94);
      else act.face = u < 0.12 ? null : u < 0.35 ? 'focus' : u < 0.82 ? (Math.floor(act.t / 1.6) % 3 === 2 ? 'puff' : 'pant') : 'content';
      const n = Math.floor(act.step / Math.PI);
      if (u > 0.08 && u < 0.92 && act.once('s' + n, true)) { SFX.step(); if (n % 5 === 4 && u < 0.8) sweat(1 + (late > 0.5 ? 1 : 0)); }
    },
    cleanup: () => { treadmill.userData.speed = 1.6; kitOff(); },
  },
  // star jumps: arms out and up, feet apart, hop, together again
  jacks: {
    dur: 6.4,
    pose: (u, p) => {
      const e = envelope(u, 0.08, 0.12), jump = jackMotion(act.t), work = jump.active;
      if (act.once('kit', u > 0.01)) gymKit(true, 'jacks');
      act.freeHands = true;
      const q = jump.spread;
      mixPose(p, { lz: -0.38 - 1.45 * q, lez: 0.12, lx: 0, lex: 0, rz: 0.38 + 1.45 * q, rez: -0.12, rx: 0, rex: 0, headX: -0.04 * q }, e);
      act.legSpread = q;
      act.jumpHeight = jump.height;
      const late = smooth((u - 0.3) / 0.3);
      // Sound on contact, not at takeoff. Each open/close pair contains two actual hops.
      if (jump.landing > 0 && act.once('land' + jump.landing, true)) {
        SFX.step();
        if (jump.landing % 3 === 0) sweat(1 + (late > 0.6 ? 1 : 0), 1.1);
      }
      act.effort = work ? 0.5 + 0.5 * late : 0;
      if (u >= 0.8 && u < 0.93) phew(p, u, 0.8, 0.93);
      else act.face = u < 0.3 ? 'kawaii' : u < 0.55 ? 'focus' : u < 0.8 ? 'pant' : 'content';
    },
    cleanup: () => kitOff(),
  },
  // a full belly gets a pat
  belly: {
    dur: 2.6,
    pose: (u, p, t) => {
      const e = envelope(u, 0.2, 0.25), held = !!state._held;
      const fw = tummyReach(); // a rounder tummy (or a belt bag) sits further forward
      mixPose(p, { rz: 0.42, rx: fw, rez: -0.7 + Math.sin(t * 9) * 0.1, rex: -0.35, headX: 0.12 }, e);
      if (!held) mixPose(p, { lz: -0.42, lx: fw, lez: 0.7 - Math.sin(t * 9) * 0.1, lex: -0.35 }, e);
      act.face = u > 0.15 && u < 0.85 ? 'stuffed' : null;
      if (act.once('burp', u > 0.6) && Math.random() < 0.6) SFX.burp();
    },
  },
  // over budget: a cross little stomp, with steam
  stomp: {
    dur: 1.8,
    pose: (u, p, t) => {
      const e = envelope(u, 0.1, 0.25);
      mixPose(p, freeArms({ lz: -0.66, lx: 0.08, lez: 0.32, lex: -0.12, rz: 0.66, rx: 0.08, rez: -0.32, rex: -0.12, headX: 0.12, headZ: Math.sin(t * 14) * 0.05 }), e); // fists out by its sides
      act.face = 'angry';
      if (act.once('hop', u > 0.12)) anim.bounceV += 1.2;
      if (act.once('thud', u > 0.42)) { SFX.thud(); SFX.grr(); headG.getWorldPosition(tmpV); [-1, 1].forEach((s) => { for (let i = 0; i < 3; i++) emit('glow', tmpV.clone().add(new THREE.Vector3(s * 0.62, 0.3, 0)), { v: new THREE.Vector3(s * rand(0.2, 0.5), rand(0.4, 0.8), 0), size: 0.13, grow: 1.5, life: 1, color: 0xe2e8f0 }); }); }
    },
  },
  // too much coffee: a jittery buzz and a look round
  buzz: {
    dur: 1.8,
    pose: (u, p, t) => {
      const e = envelope(u, 0.1, 0.2);
      mixPose(p, { headZ: Math.sin(t * 38) * 0.06, headX: -0.04 }, e);
      root.position.x += Math.sin(t * 70) * 0.012 * e;
      anim.lookTarget.set(Math.sin(t * 9) * 0.8, 0.1); anim.lastPointer = anim.t;
      act.face = 'buzzed';
      if (act.once('zip', u > 0.1)) tone(880, 0.25, { type: 'square', vol: 0.025, slide: 1.6 });
    },
  },
  // subscriptions keep pinging: swat one away
  swat: {
    dur: 1.6,
    pose: (u, p) => {
      const e = envelope(u, 0.15, 0.3), sw = Math.sin(clamp(u / 0.5, 0, 1) * Math.PI);
      mixPose(p, { rz: 1.5 + sw * 0.4, rx: -0.3, rez: 0.5 + sw * 0.8, rex: 0, headZ: -0.06 }, e);
      act.face = u < 0.4 ? 'worried' : 'squint';
      if (act.once('hit', u > 0.3)) { const pg = pings.find((x) => x.s.visible); if (pg) { pg.pop = 1.4; SFX.ding(); emit('spark', pg.s.position.clone(), { size: 0.12, life: 0.4, add: true }); } }
    },
  },
  // lick the ice cream; the scoops squash a little
  lick: {
    dur: 3.0,
    pose: (u, p, t) => {
      const e = envelope(u, 0.22, 0.22);
      mixPose(p, { lz: -0.14, lx: -1.56, lez: 0.44, lex: -0.52, headX: 0.16, headZ: 0.06 }, e); // swept with clipReport
      act.headY = -0.4 * e; act.item = { rz: -0.3 * e };
      act.face = u > 0.24 && u < 0.8 ? 'tongue' : u >= 0.8 ? 'content' : null;
      const it = built.get('icecream'); if (it) it.userData.scoops.forEach((s, i) => { s.scale.x = s.scale.z = 1 + Math.max(0, Math.sin(t * 9 + i)) * 0.06 * e; });
      if (u > 0.3 && u < 0.76 && act.beat(0.35)) SFX.slurp();
    },
  },
  // shake the piggy bank and listen
  shake: {
    dur: 2.0,
    pose: (u, p, t) => {
      const e = envelope(u, 0.15, 0.25);
      const k = Math.sin(t * 28) * e;
      mixPose(p, { lez: 0.08 + 0.25 * k, lex: -1.1 + 0.12 * k, lx: -0.35, headZ: -0.12 * e }, 1);
      act.item = { rz: 0.3 * k };
      anim.lookTarget.set(-0.5, -0.3); anim.lastPointer = anim.t;
      act.face = u > 0.15 && u < 0.7 ? 'big' : u >= 0.7 ? 'money' : null;
      if (u > 0.15 && u < 0.7 && act.beat(0.11)) SFX.coin();
      if (act.once('pop', u > 0.72)) { const it = built.get('piggy'); if (it) { it.getWorldPosition(tmpV); popCoin(tmpV.clone().add(new THREE.Vector3(0, 0.1, 0)), 1, 0.5); } }
    },
  },
  // read the receipt, worry, then shrug it off
  read: {
    dur: 3.4,
    pose: (u, p) => {
      const e = envelope(u, 0.2, 0.2);
      mixPose(p, { lz: -0.2, lx: -1.2, lez: 0.5, lex: -0.7, headX: 0.25 }, e);
      act.headY = -0.25 * e; act.item = { rx: -0.25 * e };
      const it = built.get('receipt'); if (it) it.userData.strip.scale.y = 1 + 0.6 * smooth((u - 0.1) / 0.4) * e;
      anim.lookTarget.set(-0.35 + Math.sin(u * 30) * 0.12, -0.7 + u * 0.3); anim.lastPointer = anim.t;
      act.face = u > 0.2 && u < 0.55 ? 'big' : u >= 0.55 && u < 0.72 ? 'surprised' : u >= 0.72 ? 'content' : null;
    },
  },
  // sit down on the floor for a rest, legs out front
  sit: {
    dur: 7,
    pose: (u, p, t) => {
      const e = envelope(u, 0.14, 0.14);
      act.bob = -0.17 * e; act.legX = -1.35 * e;
      mixPose(p, { lez: 0.3, lex: -0.2, rez: -0.3, rex: -0.2 }, state._held ? 0 : e);
      mixPose(p, { lz: state._held ? p.lz : -0.62, rz: 0.62, lean: Math.sin(t * 0.9) * 0.03, headX: 0.04 + Math.sin(t * 0.5) * 0.04 }, e);
      act.face = u > 0.2 && u < 0.85 ? 'calm' : null;
      if (act.once('plop', u > 0.13)) { SFX.step(); anim.bounceV += 0.3; }
    },
  },
  // nod off, then jolt awake
  nod: {
    dur: 3.4,
    pose: (u, p) => {
      const droop = smooth(u / 0.7) * (u < 0.72 ? 1 : 0);
      const jolt = u >= 0.72 ? envelope((u - 0.72) / 0.28, 0.1, 0.5) : 0;
      const holding = !!state._held;
      const piggy = holding && GRIPS[state._held] && GRIPS[state._held].type === 'cradle'; // held up on a flat hand: the head only dips, so it never lands on it
      mixPose(p, { headX: (piggy ? 0.2 : holding ? 0.34 : 0.45) * droop - 0.12 * jolt, headZ: 0.12 * droop, lean: 0.04 * droop }, 1);
      if (holding && !piggy) mixPose(p, { lz: -0.66, lx: 0.08, lez: 0.1, lex: -0.55 }, droop); // a dozing hand sags out to the side, so the head never lands on what it holds
      act.face = u < 0.72 ? 'sleepy' : 'surprised';
      if (act.once('jolt', u > 0.72)) { anim.bounceV += 1.0; SFX.bleep(); }
      if (u < 0.7 && act.beat(1.1)) { headG.getWorldPosition(tmpV); emit('z', tmpV.clone().add(new THREE.Vector3(0.55, 0.45, 0.1)), { v: new THREE.Vector3(0.12, 0.35, 0), size: 0.16, life: 1.8, grow: 0.4, wob: 0.3 }); }
    },
  },
  // hello again: a big wave and a hop
  hello: {
    dur: 1.8,
    pose: (u, p, t) => {
      const e = envelope(u, 0.15, 0.25);
      mixPose(p, { rz: 1.4, rx: 0, rez: 1.25 + Math.sin(t * 16) * 0.35, rex: 0, headZ: -0.08 }, e);
      act.face = 'sunny';
      if (act.once('hop', u > 0.1)) { anim.bounceV += 1.3; SFX.boop(); }
    },
  },
  // a short stroll round the stage and back
  walk: {
    // how Stash walks follows its habits: a round Stash waddles (slow, short steps, side to side,
    // feet out, arms wide) and stops halfway to catch its breath; coffee makes it quick and twitchy;
    // saving gives it a proud strut
    dur: 6,
    pose: (u, p, t) => {
      const r = bodyNow.round, j = bodyNow.jitter, b = bodyNow.buff;
      const e = envelope(u, 0.1, 0.14);
      const rest = r > 0.45 && u > 0.42 && u < 0.6; // catching its breath
      const s = r > 0.45 ? (u < 0.42 ? u : u < 0.6 ? 0.42 : u - 0.18) / 0.82 : u;
      const x = Math.sin(s * Math.PI * 2) * 0.5 * (1 - 0.3 * r);
      const dx = Math.cos(s * Math.PI * 2);
      const cadence = 10 * (1 - 0.42 * r) * (1 + 0.55 * j);
      act.walkX = x * e; act.facing = rest ? 0 : Math.atan2(dx, 0.35) * 0.9 * e * (dx === 0 ? 0 : 1); // turns to you to pant
      const dtp = clamp(t - (act.lastT ?? t), 0, 0.1); act.lastT = t; // the pose has no dt; measure it
      if (!rest) act.step = (act.step || 0) + cadence * dtp;
      const st = act.step, amp = rest ? 0 : (0.42 * (1 - 0.38 * r) + 0.08 * b) * e;
      act.stepAmp = amp;
      const ph = Math.sin(st);
      // waddle: lean over the foot that's down, bob down on every step
      p.lean += ph * (0.035 + 0.13 * r) * e * (rest ? 0 : 1);
      act.bob = -Math.abs(ph) * (0.012 + 0.04 * r) * e * (rest ? 0 : 1) + (j > 0.3 ? Math.abs(Math.sin(st * 2)) * 0.02 * j * e : 0);
      const wide = 0.32 * r; // a round Stash holds its arms out
      mixPose(p, { lz: -0.38 - wide + ph * 0.25 * (1 - 0.5 * r), rz: 0.38 + wide + ph * 0.25 * (1 - 0.5 * r) }, state._held ? 0 : e);
      if (!state._held) mixPose(p, { lx: ph * (0.45 + 0.2 * b) * (1 - 0.4 * r) }, e);
      mixPose(p, { rx: -ph * (0.45 + 0.2 * b) * (1 - 0.4 * r), headX: -0.07 * b + 0.08 * r }, e);
      if (rest) {
        mixPose(p, { headX: 0.18, rz: 0.42, rx: -0.75, rez: -0.7, rex: -0.35 }, e); // hand on the tummy
        act.face = 'pant';
        if (act.once('puff', true)) { SFX.puff(); sweat(); }
      } else act.face = j > 0.5 ? 'buzzed' : b > 0.5 ? 'smirk' : null;
      const n = Math.floor(st / Math.PI);
      if (!rest && act.once('step' + n, true)) { if (r > 0.35) SFX.thudStep(); else SFX.step(); if (r > 0.5) anim.bounceV -= 0.15; }
    },
  },
};
/* =====================================================================
   Habits: Stash wears how you spend (host message 'body', from
   lib/stashPet/habits.ts). Every dial eases in, so a change in your
   spending shows as Stash slowly changing shape, never a jump.
     round  eating out: a rounder, wider body, arms and feet spread
     jitter coffee runs: a buzz in its whole body, wide eyes
     bags   shopping: paper bags piling up at its feet
     pings  subscriptions: notification bubbles buzzing round its head
     party  nights out: party lights in the antenna, more dancing
     buff   saving: stronger arms
   ===================================================================== */
state.body = { round: 0, jitter: 0, bags: 0, pings: 0, party: 0, buff: 0 };
const bodyNow = { round: 0, jitter: 0, party: 0, buff: 0 };
// A deliberate before/after reveal. Hold the old size while the host explains it,
// then smoothly morph every body/clothing attachment through the normal geometry path.
let sizeReveal = null;
function revealSize(msg) {
  if (sizeReveal?.id === msg.id) return;
  endAction(true); focusOn('all');
  const from = clamp(Number(msg.from) || 0, 0, 1), to = clamp(Number(msg.to) || 0, 0, 1);
  bodyNow.round = from; state.body.round = to;
  sizeReveal = { id: msg.id, from, to, t: 0 };
  anim.nextIdle = 8;
}
function updateSizeReveal(dt) {
  if (!sizeReveal) return false;
  const r = sizeReveal; r.t += dt;
  const u = clamp((r.t - 1.2) / 2.4, 0, 1);
  bodyNow.round = reduceMotion ? (r.t < 1.2 ? r.from : r.to) : lerp(r.from, r.to, u * u * (3 - 2 * u));
  if (r.t >= 4.2) { bodyNow.round = r.to; sizeReveal = null; emitHost('sizeComplete', { id: r.id }); }
  return true;
}

function setBody(b, quiet) {
  if (!b || typeof b !== 'object') return;
  const n = (v, max = 1) => (typeof v === 'number' && Number.isFinite(v) ? clamp(v, 0, max) : 0);
  state.body = { round: n(b.round), jitter: n(b.jitter), bags: Math.round(n(b.bags, 3)), pings: Math.round(n(b.pings, 5)), party: n(b.party), buff: n(b.buff) };
  if (quiet) Object.assign(bodyNow, { round: state.body.round, jitter: state.body.jitter, party: state.body.party, buff: state.body.buff });
}

// shopping bags on the floor, each with the Stash mark
const shopBags = grp(scene);
const BAG_SPOTS = [[0.62, 0.58, -0.45], [-0.6, 0.66, 0.4], [0.94, -0.14, -0.9]]; // clear of the held thing (left hand) and the money sack
const bagMeshes = BAG_SPOTS.map(([x, z, ry], i) => {
  const g = grp(shopBags, x, 0, z); g.rotation.y = ry;
  const c = ['#f472b6', '#fbbf24', '#60a5fa'][i], paper = col(c, { roughness: 0.85, clearcoat: 0 });
  const box = mesh(new RoundedBoxGeometry(0.22, 0.26, 0.11, 2, 0.012), paper, g, 'item'); box.position.y = 0.13;
  const rim = mesh(new RoundedBoxGeometry(0.225, 0.03, 0.115, 2, 0.008), col(mixHex(c, '#000000', 0.18), { roughness: 0.8 }), g, 'item'); rim.position.y = 0.25;
  const rope = mesh(new THREE.TorusGeometry(0.055, 0.008, 6, 20, Math.PI), col('#f8fafc', { roughness: 0.9 }), g, 'item'); rope.position.set(0, 0.26, 0.0);
  const badge = logoBadge(g, 0.1, { bg: '#ffffff', fg: c, dot: '#22c55e', size: 0.78 }); badge.position.set(0, 0.13, 0.0565);
  g.scale.setScalar(0.001); g.visible = false; return g;
});

// notification bubbles for subscriptions
const pingTex = canvasTex(128, 128, (x, W) => {
  x.fillStyle = '#ef4444'; x.beginPath(); x.arc(W / 2, W / 2, W * 0.42, 0, 7); x.fill();
  x.fillStyle = '#ffffff'; x.beginPath(); x.moveTo(W * 0.32, W * 0.62); x.quadraticCurveTo(W * 0.32, W * 0.3, W / 2, W * 0.3); x.quadraticCurveTo(W * 0.68, W * 0.3, W * 0.68, W * 0.62); x.lineTo(W * 0.74, W * 0.68); x.lineTo(W * 0.26, W * 0.68); x.closePath(); x.fill();
  x.beginPath(); x.arc(W / 2, W * 0.74, W * 0.06, 0, 7); x.fill();
});
// a belly button that shows on a round tummy
const bellyDot = grp(bodyG, 0, 0.36, surfZ(BODY, BODY_R, 0, 0.36 - BODY_Y) - 0.004); bellyDot.visible = false;
const bellyButton = mesh(new THREE.SphereGeometry(0.024, 16, 12), M.shade, bellyDot, 'body'); bellyButton.scale.set(1, 1.3, 0.35);
const pings = Array.from({ length: 5 }, (_, i) => { const s = new THREE.Sprite(new THREE.SpriteMaterial({ map: pingTex, transparent: true, depthWrite: false })); s.userData.noHit = true; s.scale.setScalar(0.001); s.visible = false; scene.add(s); return { s, pop: 0, k: 0, ph: i * 1.7 }; });

// gym kit: a dumbbell for each hand (held upright, hammer curls) and a sweatband
function makeDumbbell() {
  const g = grp(null); const iron = col('#334155', { roughness: 0.35, metalness: 0.6 });
  mesh(new THREE.CylinderGeometry(0.018, 0.018, 0.29, 12), M.silver, g, 'item');
  [-1, 1].forEach((s) => { const w = mesh(new THREE.CylinderGeometry(0.056, 0.056, 0.04, 24), iron, g, 'item'); w.position.y = s * 0.132; }); // clear of a thick forearm
  g.visible = false; return g;
}
const dumbbells = [armL, armR].map((a) => { const d = makeDumbbell(); d.rotation.x = Math.PI / 2; a.holdFix.add(d); return d; }); // handle front to back through the fist: square to the forearm, clear of the body and head
const sweatband = (() => { const g = grp(null); g.visible = false; return g; })(); hatAnchor.add(sweatband);
let sweatFit = '';
function showSweatband(on) {
  const fit = hatFit(stageOf());
  if (on && sweatFit !== fit.key) { sweatband.clear(); const b = hatShell(fit, { yb: () => fit.screenTop + 0.02, yt: () => fit.screenTop + 0.1, off: 0.03, m: 4 }); const m = mesh(b.geo, col('#ef4444', { roughness: 0.9, clearcoat: 0, side: THREE.DoubleSide }), sweatband, 'item'); m.position.y = -fit.half[1]; sweatFit = fit.key; }
  sweatband.visible = on; // hats come off for the gym
}

// a burger, for munching
const burger = (() => {
  const g = grp(null); const bun = col('#f59e0b', { roughness: 0.55 });
  const bot = mesh(new THREE.CylinderGeometry(0.068, 0.062, 0.03, 24), bun, g, 'item'); bot.position.y = -0.04;
  const patty = mesh(new THREE.CylinderGeometry(0.072, 0.072, 0.026, 24), col('#78350f', { roughness: 0.8 }), g, 'item'); patty.position.y = -0.013;
  const cheese = mesh(new THREE.BoxGeometry(0.11, 0.006, 0.11), col('#facc15', { roughness: 0.5 }), g, 'item'); cheese.position.y = 0.003; cheese.rotation.y = 0.4;
  const leaf = mesh(new THREE.CylinderGeometry(0.076, 0.07, 0.008, 18), col('#22c55e', { roughness: 0.6 }), g, 'item'); leaf.position.y = 0.011;
  const top = dome(0.07, 0.05, 0.07, bun, g); top.position.y = 0.015;
  for (let i = 0; i < 7; i++) { const a = (i / 7) * Math.PI * 2; const seed = mesh(new THREE.SphereGeometry(0.005, 6, 4), col('#fef3c7'), g, 'item'); seed.position.set(Math.cos(a) * 0.035, 0.055, Math.sin(a) * 0.035); seed.scale.set(1.6, 0.6, 1); }
  g.visible = false; armR.holdFix.add(g); return g;
})();

function jackMotion(time) {
  const start = 0.48, hopDuration = 0.44, hops = 10;
  const elapsed = clamp(time - start, 0, hopDuration * hops);
  const hop = Math.min(hops - 1, Math.floor(elapsed / hopDuration));
  const phase = (elapsed - hop * hopDuration) / hopDuration;
  const flight = clamp((phase - 0.2) / 0.8, 0, 1); // brief planted beat, then a full flight arc
  const opening = hop % 2 === 0;
  const spread = opening ? smooth(flight) : 1 - smooth(flight);
  return {
    active: time >= start && time < start + hopDuration * hops,
    spread,
    height: 0.24 * 4 * flight * (1 - flight),
    landing: Math.min(hops, Math.floor(elapsed / hopDuration)),
  };
}

// How far to lift a tilted torso so its lowest point sits on floorY (root space). Rounded boxes:
// the drop below the centre is (h - r)|cos| + (d - r)|sin| + r. headFree: only the body rests
// (the head hangs past the end of a bench), but the head still never goes through the floor.
// The lowest point of a mesh (every third vertex), in root space.
const _lv = new THREE.Vector3();
function lowestY(m, above = -9, stride = 3) { // above: only points above this height (own space), e.g. a top cut at the hem
  m.updateWorldMatrix(true, false); const p = m.geometry.attributes.position; let low = 9;
  for (let i = 0; i < p.count; i += stride) { if (p.getY(i) < above) continue; _lv.fromBufferAttribute(p, i).applyMatrix4(m.matrixWorld); root.worldToLocal(_lv); if (_lv.y < low) low = _lv.y; }
  return low;
}
function lieLift(tilt, floorY, headFree) {
  const sy = bodyG.scale.y, sz = bodyG.scale.z, c = Math.cos(tilt), sn = Math.sin(tilt);
  const rb = BODY_R * Math.min(sy, sz), hy = BODY[1] * sy, hz = BODY[2] * sz;
  const lowB = HIP_Y + (BODY_Y * sy - HIP_Y) * c - ((hy - rb) * Math.abs(c) + (hz - rb) * Math.abs(sn) + rb);
  const th = tilt + headPivot.rotation.x, ch = Math.cos(th), shh = Math.sin(th);
  const pivot = headPivot.position.y - HIP_Y; // head pivot above the hips, then the head centre above the pivot
  const hcY = HIP_Y + pivot * c + headG.position.y * ch;
  const lowH = hcY - ((HEAD[1] - HEAD_R) * Math.abs(ch) + (HEAD[2] - HEAD_R) * Math.abs(shh) + HEAD_R);
  return headFree ? Math.max(floorY - lowB, 0.01 - lowH) : floorY - Math.min(lowB, lowH);
}
// gym kit that stands on the floor (root space, so it grows with Stash and turns with it)
const gymProps = grp(root);
// an incline bench: a low seat, and a backrest that reclines with Stash (it rides on the torso, so it is
// always right behind the back, however round Stash is)
const BENCH_SEAT = 0.17;
const benchPad = col('#111827', { roughness: 0.7 }), benchFrame = col('#334155', { roughness: 0.4, metalness: 0.5 });
const benchKit = (() => {
  const g = grp(gymProps, 0, 0, -0.24); // set back, so the seat's front edge is clear of the heels while Stash stands up or sits down
  const seat = mesh(new RoundedBoxGeometry(0.5, 0.07, 0.56, 3, 0.03), benchPad, g, 'item'); seat.position.set(0, BENCH_SEAT - 0.035, -0.24);
  [[-0.16, -0.02], [0.16, -0.02], [-0.16, -0.46], [0.16, -0.46]].forEach(([x, z]) => { const l = mesh(new THREE.CylinderGeometry(0.02, 0.02, BENCH_SEAT - 0.07, 10), benchFrame, g, 'item'); l.position.set(x, (BENCH_SEAT - 0.07) / 2, z); });
  const foot = mesh(new RoundedBoxGeometry(0.46, 0.03, 0.06, 2, 0.012), benchFrame, g, 'item'); foot.position.set(0, 0.015, -0.46);
  const badge = logoBadge(g, 0.06, { bg: '#22c55e', size: 0.8 }); badge.position.set(0, BENCH_SEAT - 0.035, 0.041); // the mark on the front of the seat
  g.visible = false; return g;
})();
const benchBack = (() => {
  const g = grp(torso);
  const pad = mesh(new RoundedBoxGeometry(0.5, 0.48, 0.07, 3, 0.03), benchPad, g, 'item'); pad.position.z = -0.035;
  const bar = mesh(new THREE.CylinderGeometry(0.018, 0.018, 0.4, 10), benchFrame, g, 'item'); bar.position.set(0, -0.06, -0.09);
  g.visible = false; return g;
})();
const barbell = (() => {
  const g = grp(torso); const iron = col('#1f2937', { roughness: 0.35, metalness: 0.6 });
  const bar = mesh(new THREE.CylinderGeometry(0.016, 0.016, 1, 12), M.silver, g, 'item'); bar.rotation.z = Math.PI / 2;
  const plates = [-1, 1].map((s) => { const p = grp(g); [0, 0.05].forEach((o, i) => { const w = mesh(new THREE.CylinderGeometry(i ? 0.11 : 0.15, i ? 0.11 : 0.15, 0.04, 28), iron, p, 'item'); w.rotation.z = Math.PI / 2; w.position.x = s * o; }); return p; });
  // Fit once when the kit comes out. The shaft and plates stay rigid throughout a rep.
  g.userData.fit = (halfGrip) => {
    g.userData.halfGrip = halfGrip;
    bar.scale.y = halfGrip * 2 + 0.5;
    plates[0].position.x = -halfGrip - 0.14;
    plates[1].position.x = halfGrip + 0.14;
  };
  g.visible = false; return g;
})();
const pilatesMat = (() => {
  const g = grp(gymProps); const m = mesh(new RoundedBoxGeometry(1.0, 0.025, 2.1, 2, 0.012), col('#a78bfa', { roughness: 0.9, clearcoat: 0 }), g, 'item'); m.position.set(0, 0.0125, -0.55);
  const b = logoBadge(g, 0.16, { fg: '#ffffff', dot: '#22c55e', size: 0.85 }); b.rotation.x = -Math.PI / 2; b.position.set(0, 0.026, 0.38);
  g.visible = false; return g;
})();
const treadmill = (() => {
  const g = grp(gymProps); const frame = col('#334155', { roughness: 0.4, metalness: 0.4 });
  const beltT = canvasTex(64, 256, (x, W, H) => { x.fillStyle = '#111827'; x.fillRect(0, 0, W, H); x.fillStyle = '#1f2937'; for (let y = 0; y < H; y += 16) x.fillRect(0, y, W, 6); }, { repeat: [1, 4] });
  const base = mesh(new RoundedBoxGeometry(0.86, 0.1, 1.5, 3, 0.04), frame, g, 'item'); base.position.set(0, 0.05, 0.05);
  const belt = mesh(new THREE.PlaneGeometry(0.7, 1.4), new THREE.MeshStandardMaterial({ map: beltT, roughness: 0.9 }), g, 'item'); belt.rotation.x = -Math.PI / 2; belt.position.set(0, 0.102, 0.05);
  [-1, 1].forEach((s) => { tube([new THREE.Vector3(s * 0.4, 0.1, 0.66), new THREE.Vector3(s * 0.43, 0.75, 0.74), new THREE.Vector3(s * 0.86, 0.78, 0.5), new THREE.Vector3(s * 0.88, 0.78, 0.15)], 0.022, M.silver, g, false, 30); });
  const screenT = canvasTex(256, 128, (x, W, H) => { x.fillStyle = '#0b1220'; x.fillRect(0, 0, W, H); drawLogo(x, 46, H / 2, 64, {}); x.fillStyle = '#34d399'; x.font = '700 40px -apple-system, Arial'; x.fillText('2.4 km', 92, 64); x.fillStyle = '#94a3b8'; x.font = '600 24px -apple-system, Arial'; x.fillText('keep going!', 92, 98); });
  const consoleBox = mesh(new RoundedBoxGeometry(0.5, 0.2, 0.08, 3, 0.03), frame, g, 'item'); consoleBox.position.set(0, 0.62, 0.8); consoleBox.rotation.x = 0.5; // below the big head, so the face stays in view
  const scr = new THREE.Mesh(new THREE.PlaneGeometry(0.42, 0.16), new THREE.MeshBasicMaterial({ map: screenT })); scr.position.set(0, 0.62 + 0.02, 0.8 - 0.048); scr.rotation.set(0.5, Math.PI, 0); scr.userData.part = 'item'; g.add(scr);
  onFrame(g, (t, dt) => { if (g.visible) beltT.offset.y -= (dt || 0.016) * (g.userData.speed ?? 1.6); });
  g.userData.base = new THREE.Vector3(1.32, 1, 1.12); g.scale.copy(g.userData.base); // roomy: the rails stay clear of pumping arms, round and strong ones too
  g.userData.beltY = 0.102;
  g.visible = false; return g;
})();
sweatband.name = 'sweatband'; burger.name = 'burger'; benchKit.name = 'bench'; benchBack.name = 'backrest'; barbell.name = 'barbell'; pilatesMat.name = 'mat'; treadmill.name = 'treadmill'; dumbbells.forEach((d, i) => { d.name = 'dumbbell' + i; });
const WORKOUT_KIT = { gym: [], bench: [benchKit, benchBack, barbell], pilates: [pilatesMat], treadmill: [treadmill], jacks: [] };

/* =====================================================================
   Bedtime. Stash keeps the user's hours, on the phone's own clock:
   from 23:00 to 06:00 it is in bed with a sleep mask on, snoring, and a
   tap wakes it. Once woken it stays up for the rest of that night, and
   from 22:00 it looks tired (heavy lids, bags under the eyes).
   ===================================================================== */
const BED_HOUR = 23, WAKE_HOUR = 6, TIRED_HOUR = 22;
const SNORE_S = 3.6; // one breath in and out while asleep
let clockHour = null; // the host (or a test) can set the hour; otherwise the phone's clock
const hourNow = () => (clockHour ?? new Date().getHours());
const isBedtime = (h = hourNow()) => h >= BED_HOUR || h < WAKE_HOUR;
const isLate = (h = hourNow()) => h >= TIRED_HOUR || h < WAKE_HOUR;
// 23:30 on Monday and 02:00 on Tuesday are the same night: the date of the evening it started.
function nightKey(d, h = d.getHours()) {
  const x = new Date(d.getFullYear(), d.getMonth(), d.getDate() - (h < WAKE_HOUR ? 1 : 0));
  return `${x.getFullYear()}-${x.getMonth() + 1}-${x.getDate()}`;
}
// When the user last woke Stash. The host keeps it between visits (this file stores nothing) and passes it in.
let wokeAt = null;
const wokenTonight = () => wokeAt !== null && nightKey(new Date(wokeAt)) === nightKey(new Date(), hourNow());
function markWoken() { wokeAt = Date.now(); }
const BED_ACTIONS = new Set(['sleep', 'wake', 'morning']);
const WAKING_FX = new Set(['gym', 'buy']); // you started a workout or bought something: up it gets
const inBed = () => BED_ACTIONS.has(act.name);
const asleep = () => act.name === 'sleep';

// the bed: modelled in Blender (stash-pet/blender/build_bed.py) and bundled in (root space, so it
// grows with Stash and turns with it). The duvet is a cloth simulation draped over Stash lying here,
// with morph targets the scene blends: tucked in (the base), round (over a round Stash), turned
// (kicked back to the foot: getting in and out) and flat (an empty bed, for the baby).
const MATTRESS_TOP = 0.3, BED_TILT = -0.8; // propped up on the pillows, so the face still shows
const LEG_DIP = 0.3; // legs angle down into the mattress a little, so the feet stay under the duvet
const bedKit = (() => {
  const g = grp(gymProps);
  g.userData = { pop: 1, duvet: null, pillows: null };
  g.visible = false; return g;
})();
bedKit.name = 'bed';
(() => {
  const duvetT = canvasTex(256, 256, (x, W, H) => {
    // quilted squares, each a little lighter in the middle so the duvet reads as padded
    x.fillStyle = '#4f62d6'; x.fillRect(0, 0, W, H);
    for (let i = 0; i < 2; i++) for (let j = 0; j < 2; j++) { const g = x.createRadialGradient(64 + i * 128, 64 + j * 128, 8, 64 + i * 128, 64 + j * 128, 90); g.addColorStop(0, 'rgba(255,255,255,0.13)'); g.addColorStop(1, 'rgba(0,0,30,0.12)'); x.fillStyle = g; x.fillRect(i * 128, j * 128, 128, 128); }
    x.strokeStyle = 'rgba(30,41,120,0.55)'; x.lineWidth = 3; x.setLineDash([7, 6]); x.beginPath(); x.moveTo(128, 0); x.lineTo(128, H); x.moveTo(0, 128); x.lineTo(W, 128); x.stroke(); x.setLineDash([]);
    x.fillStyle = '#ffd66b'; [[40, 50, 9], [170, 34, 7], [210, 160, 10], [84, 168, 8], [30, 226, 7], [150, 222, 9]].forEach(([cx, cy, R]) => star(x, cx, cy, R, R * 0.45));
    x.fillStyle = '#fef3c7'; x.beginPath(); x.arc(196, 84, 14, 0, 7); x.fill(); x.fillStyle = '#4f62d6'; x.beginPath(); x.arc(204, 79, 12, 0, 7); x.fill(); // a little moon
  }, { repeat: [3, 3] });
  const pillowT = canvasTex(256, 128, (x, W, H) => { x.fillStyle = '#f8fafc'; x.fillRect(0, 0, W, H); x.fillStyle = '#dbeafe'; for (let i = 0; i < W; i += 28) x.fillRect(i, 0, 9, H); });
  const paint = {
    duvet: () => new THREE.MeshPhysicalMaterial({ map: duvetT, roughness: 0.9, sheen: 0.25, sheenColor: new THREE.Color('#c7d2fe'), side: THREE.DoubleSide }),
    pillow: () => new THREE.MeshPhysicalMaterial({ map: pillowT, roughness: 0.9, sheen: 0.6, sheenColor: new THREE.Color('#ffffff') }),
    wood: () => col('#9a6a43', { roughness: 0.5, clearcoat: 0.35 }), woodDark: () => col('#6f4a2f', { roughness: 0.55, clearcoat: 0.2 }),
    cushion: () => new THREE.MeshPhysicalMaterial({ color: '#3d4486', roughness: 0.8, sheen: 1, sheenColor: new THREE.Color('#a5b4fc') }), // velvet
    sheet: () => col('#f1f5f9', { roughness: 0.85, clearcoat: 0 }), piping: () => col('#c7d2fe', { roughness: 0.7, clearcoat: 0 }), button: () => col('#e2e8f0', { roughness: 0.3, clearcoat: 1 }),
  };
  const glb = BED_GLB.buffer.slice(BED_GLB.byteOffset, BED_GLB.byteOffset + BED_GLB.byteLength);
  new GLTFLoader().setMeshoptDecoder(MeshoptDecoder).parse(glb, '', (gltf) => {
    gltf.scene.traverse((o) => {
      if (!o.isMesh) return;
      o.userData.part = 'bed'; o.castShadow = o.name !== 'duvet'; o.receiveShadow = true;
      const mats = Array.isArray(o.material) ? o.material : [o.material];
      const swapped = mats.map((m) => (paint[m.name] ? paint[m.name]() : m));
      o.material = Array.isArray(o.material) ? swapped : swapped[0];
      if (o.name === 'duvet') bedKit.userData.duvet = o;
      if (o.name === 'pillows') bedKit.userData.pillows = o;
    });
    bedKit.add(gltf.scene);
  }, () => {});
})();

// the sleep mask: a soft satin band over the eyes with two closed eyes stitched on, the strap round the head
const sleepMask = (() => {
  const g = grp(visorHolder);
  const maskT = canvasTex(512, 160, (x, W, H) => {
    const gr = x.createLinearGradient(0, 0, 0, H); gr.addColorStop(0, '#c4b5fd'); gr.addColorStop(1, '#a78bfa'); x.fillStyle = gr; x.fillRect(0, 0, W, H);
    x.strokeStyle = 'rgba(255,255,255,0.55)'; x.lineWidth = 6; x.setLineDash([14, 10]); x.strokeRect(10, 10, W - 20, H - 20); x.setLineDash([]);
    x.strokeStyle = '#4c1d95'; x.lineCap = 'round'; x.lineWidth = 12;
    [W * 0.3, W * 0.7].forEach((cx) => {
      x.beginPath(); x.moveTo(cx - 62, H * 0.44); x.quadraticCurveTo(cx, H * 0.78, cx + 62, H * 0.44); x.stroke();
      x.lineWidth = 8; [-40, 0, 40].forEach((dx) => { x.beginPath(); x.moveTo(cx + dx, H * 0.66 + (dx ? -4 : 0)); x.lineTo(cx + dx * 1.3, H * 0.84); x.stroke(); }); x.lineWidth = 12;
    });
    x.fillStyle = 'rgba(255,255,255,0.28)'; x.beginPath(); x.ellipse(W * 0.22, H * 0.22, W * 0.12, H * 0.07, -0.1, 0, 7); x.fill(); // satin sheen
  });
  const satin = new THREE.MeshPhysicalMaterial({ map: maskT, roughness: 0.35, sheen: 1, sheenColor: new THREE.Color('#ede9fe'), clearcoat: 0.4 });
  const band = mesh(conformPlane(1.02, 0.32, 0, 0.06, HEAD, HEAD_R, 0.03, 40, 8), satin, g, 'item');
  band.castShadow = false;
  const ring = ringAngles(72).map((a) => headAt(HEADFIT.full, a, 0.13, 0.028)); // round the head above the ear pods, like the goggles' strap
  g.userData.strap = tube(ring, 0.03, col('#8b5cf6', { roughness: 0.6 }), g, true, 144);
  g.visible = false; return g;
})();
sleepMask.name = 'sleepMask';
const BABY_MASK_Z = 0.07; // the baby pod's face is rounder and further forward than the scaled-down head

function hideForBed() {
  const held = state._held && built.get(state._held); if (held) held.visible = false;
  ['hat', 'glasses', 'back', 'bag'].forEach((slot) => { const id = state.wear[slot]; const o = id && built.get(slot === 'hat' ? wornKey(slot, id) : id); if (o) o.visible = false; });
  state._hover = false; codeCurtain.visible = false; antenna.visible = stageOf() !== 'kid';
}
// Into bed: the held thing and what's worn on the head and back come off (like the gym), the mask goes on.
function bedOn(on) {
  if (on) {
    kitOff();
    hideForBed();
    bedKit.visible = true; sleepMask.visible = true;
    sleepMask.position.set(0, 0, 0); sleepMask.rotation.set(0, 0, 0); sleepMask.scale.setScalar(stageOf() === 'baby' ? 0.86 : 1);
    sleepMask.userData.strap.visible = stageOf() !== 'baby'; // round the baby pod the strap would float
    if (stageOf() === 'baby') sleepMask.position.set(0, -0.05, BABY_MASK_Z);
    setGrip(armL, 'open'); setGrip(armR, 'open');
  } else {
    bedKit.visible = false; sleepMask.visible = false;
    applyLook(); // everything back on
  }
  updateA11y();
  if (on) canvas.setAttribute('aria-label', `${canvas.getAttribute('aria-label')}, asleep. Tap Stash to wake it up`);
}

ACTIONS.sleep = {
  dur: Infinity, // until it is woken
  pose: (u, p, t) => {
    // Climbing in: the bed comes up first, then Stash lies back, then the duvet floats up and settles over it.
    const lieAt = act.instant ? 0 : 0.45, settle = smooth((act.t - lieAt) / 1.4), baby = stageOf() === 'baby';
    if (act.once('bed', true)) bedOn(true);
    const tilt = baby ? 0 : BED_TILT;
    // hands folded on the duvet, head tipped to one side on the pillow
    mixPose(p, { lz: -0.18, lx: -0.62, lez: 0.95, lex: -0.95, rz: 0.18, rx: -0.62, rez: -0.95, rex: -0.95, headX: baby ? 0.25 : 0.32, headZ: 0.26 }, settle);
    act.headY = 0; act.face = 'asleep'; act.freeHands = true; anim.lookTarget.set(0, 0); anim.lastPointer = anim.t;
    act.duvetPull = act.instant ? 1 : smooth((act.t - lieAt - 1.25) / 1.0); // 0 turned back at the foot … 1 tucked in
    Object.assign(act, { tilt: tilt * settle, legTilt: baby ? 0 : (-Math.PI / 2 - tilt + LEG_DIP) * settle, floorY: MATTRESS_TOP + (baby ? 0.1 : 0.02), headFree: false, liftK: settle, facing: 0.42 * settle });
    // a snore on every breath in, z's on every breath out
    const breath = Math.floor((t + SNORE_S * 0.25) / SNORE_S), out = Math.floor((t - SNORE_S * 0.25) / SNORE_S);
    if (act.once('snore' + breath, act.t > 1)) SFX.snore();
    if (act.once('z' + out, act.t > 1)) { headG.getWorldPosition(tmpV); emit('z', tmpV.clone().add(new THREE.Vector3(0.5, 0.35, 0.15)), { v: new THREE.Vector3(0.14, 0.32, 0), size: 0.2, life: 2.4, grow: 0.5, wob: 0.3 }); }
  },
  cleanup: () => { bedOn(false); emitHost('bedtime', { asleep: false, wokeAt }); },
};
// Tapped awake: a start, the mask flips up, a big sit-up yawn and stretch, then out of bed.
ACTIONS.wake = {
  dur: 3.4,
  pose: (u, p) => {
    const baby = stageOf() === 'baby';
    const up = smooth((u - 0.18) / 0.32); // sitting up
    const out = smooth((u - 0.62) / 0.22); // out of bed
    const tilt = baby ? 0 : BED_TILT * (1 - up);
    if (u < 0.18) { act.face = 'surprised'; mixPose(p, { lz: -0.5, lx: -0.3, lez: 0.4, lex: -0.4, rz: 0.5, rx: -0.3, rez: -0.4, rex: -0.4 }, 1); }
    else if (u < 0.62) { act.face = 'yawn'; const s = envelope((u - 0.18) / 0.44, 0.3, 0.3); mixPose(p, { lz: -2.5, lx: 0, lez: -0.3, lex: 0, rz: 2.5, rx: 0, rez: 0.3, rex: 0, headX: -0.15 }, s); }
    else act.face = u < 0.85 ? 'sleepy' : null;
    act.headY = 0; act.freeHands = true;
    Object.assign(act, { tilt, legTilt: baby ? 0 : (-Math.PI / 2 - tilt + LEG_DIP) * (1 - out), floorY: (MATTRESS_TOP + (baby ? 0.1 : 0.02)) * (1 - out), headFree: false, liftK: 1 - out, facing: 0.42 * (1 - out) });
    // the mask flips up onto the forehead, then off
    const flip = smooth(u / 0.12), gone = smooth((u - 0.6) / 0.15);
    sleepMask.rotation.x = -0.9 * flip; sleepMask.position.y = (baby ? -0.05 : 0) + 0.28 * flip; sleepMask.position.z = (baby ? BABY_MASK_Z : 0) - 0.12 * flip;
    sleepMask.scale.setScalar(Math.max(0.001, (baby ? 0.86 : 1) * (1 - gone)));
    bedKit.userData.pop = 1 - out; bedKit.visible = out < 0.98; act.duvetOff = up > 0.05 ? 1 : 0; // kicked off as it sits up; the bed sinks into the floor
    if (act.once('start', true)) { anim.bounceV += 1.2; SFX.bleep(); emitHost('bedtime', { asleep: false, wokeAt }); }
    if (act.once('yawn', u > 0.2)) SFX.yawn();
    if (act.once('hop', u > 0.66)) { anim.bounceV += 1; SFX.thudStep(); }
  },
  cleanup: () => bedOn(false),
};

function goToBed(instant) {
  if (!startAction('sleep', true)) return false;
  act.instant = !!instant;
  if (instant) { // already asleep when the screen opens: no climbing in
    act.t = 2; const baby = stageOf() === 'baby';
    anim.tilt = baby ? 0 : BED_TILT; anim.legTilt = baby ? 0 : -Math.PI / 2 - BED_TILT + LEG_DIP; anim.facing = 0.42;
    bedDuvet.k = 0; bedDuvet.v = 0;
  } else { bedKit.userData.pop = 0; bedDuvet.k = 1; bedDuvet.v = 0; }
  emitHost('bedtime', { asleep: true });
  track('stash_pet_asleep', { instant: !!instant });
  return true;
}
function wakeUp() {
  if (!asleep()) return false;
  markWoken();
  track('stash_pet_woken', {});
  if (reduceMotion) { endAction(true); emitHost('bedtime', { asleep: false, wokeAt }); return true; }
  act.name = 'wake'; act.t = 0; act.dur = ACTIONS.wake.dur; act.fired = {}; act.duvetPull = null; // keep the bed and the pose, play the wake-up from there
  return true;
}

// Dressing up at night. The host says when its Dress up tab is open: Stash gets out of bed to be
// dressed (that isn't waking it, so nothing is remembered and it goes back to bed when you're done)
// and stays up, tired and yawning, until you leave the tab. Without this every try-on got it up and
// the next bedtime check put it straight back to bed.
let dressing = false;
function setDressing(on) {
  if (dressing === on) return;
  dressing = on; nextBedCheck = 0;
  if (!on) return;
  anim.nextIdle = Math.min(anim.nextIdle, 4); // a first yawn soon
  if (!asleep()) return;
  if (reduceMotion) { endAction(true); emitHost('bedtime', { asleep: false, wokeAt }); return; }
  act.name = 'wake'; act.t = 0; act.dur = ACTIONS.wake.dur; act.fired = {}; act.duvetPull = null; // up it gets, yawning
}
// Morning. Only when the clock crosses 06:00 while Stash is still in bed: it gets up on its own,
// drinks a coffee and throws the cup in the bin, and that is what wakes it up. A tap at night,
// or opening the app later in the day, never plays it.
const BIN_AT = new THREE.Vector3(1.25, 0, 0.3);
const morningBin = (() => {
  const g = grp(gymProps); g.position.copy(BIN_AT);
  const can = mesh(new THREE.CylinderGeometry(0.17, 0.13, 0.38, 32, 1, true), col('#64748b', { roughness: 0.45, metalness: 0.3, side: THREE.DoubleSide }), g, 'item'); can.position.y = 0.19;
  mesh(new THREE.CylinderGeometry(0.13, 0.13, 0.01, 32), col('#334155'), g, 'item').position.y = 0.005;
  const rim = mesh(new THREE.TorusGeometry(0.17, 0.016, 10, 40), col('#22c55e', { roughness: 0.4 }), g, 'item'); rim.rotation.x = Math.PI / 2; rim.position.y = 0.38;
  const badge = logoBadge(g, 0.07, { bg: '#22c55e', size: 0.8 }); badge.position.set(0, 0.2, 0.155);
  g.userData.pop = 1; g.visible = false; return g;
})();
morningBin.name = 'bin';
let morningCup = null;
const cupFlight = { on: false, from: new THREE.Vector3(), to: new THREE.Vector3(), t: 0 };
function morningCupOn(on) {
  if (on) {
    if (!morningCup) morningCup = BUILD.coffee();
    attachOnce(morningCup, armR.holdFix); morningCup.position.set(0, 0, 0); morningCup.rotation.set(0, 0, 0); morningCup.visible = true;
    const gr = GRIPS.coffee; setGrip(armR, gr.type, gr.r, gr);
  } else if (morningCup) { morningCup.visible = false; attachOnce(morningCup, armR.holdFix); setGrip(armR, 'open'); }
  cupFlight.on = false;
}
ACTIONS.morning = {
  dur: 7.6,
  pose: (u, p, t) => {
    const baby = stageOf() === 'baby', k = (a, b) => smooth((u - a) / (b - a));
    const up = k(0.06, 0.24), out = k(0.26, 0.36), tilt = baby ? 0 : BED_TILT * (1 - up);
    Object.assign(act, { tilt, legTilt: baby ? 0 : (-Math.PI / 2 - tilt + LEG_DIP) * (1 - out), floorY: (MATTRESS_TOP + (baby ? 0.1 : 0.02)) * (1 - out), headFree: false, liftK: 1 - out, facing: 0.42 * (1 - out), freeHands: true });
    act.headY = 0;
    // the mask goes up onto the forehead as it stirs, and off as it gets out of bed
    const flip = k(0, 0.08), gone = k(0.28, 0.36);
    sleepMask.rotation.x = -0.9 * flip; sleepMask.position.y = (baby ? -0.05 : 0) + 0.28 * flip; sleepMask.position.z = (baby ? BABY_MASK_Z : 0) - 0.12 * flip;
    sleepMask.scale.setScalar(Math.max(0.001, (baby ? 0.86 : 1) * (1 - gone)));
    bedKit.userData.pop = 1 - out; bedKit.visible = out < 0.98; act.duvetOff = up > 0.05 ? 1 : 0; // kicked off as it sits up; the bed sinks into the floor
    if (act.once('start', true)) { emitHost('bedtime', { asleep: false, wokeAt }); track('stash_pet_morning', {}); }
    if (u < 0.06) act.face = 'sleepy';
    else if (u < 0.3) { act.face = 'yawn'; mixPose(p, { lz: -2.5, lx: 0, lez: -0.3, lex: 0, rz: 2.5, rx: 0, rez: 0.3, rex: 0, headX: -0.15 }, envelope((u - 0.06) / 0.24, 0.3, 0.3)); }
    if (act.once('yawn', u > 0.08)) SFX.yawn();
    if (baby) { // no hands: a big yawn, then a hop
      if (u >= 0.3) act.face = u < 0.8 ? 'sleepy' : 'cheer';
      if (act.once('hop', u > 0.8)) { anim.bounceV += 1.4; SFX.up(); burst('star', 10); }
      return;
    }
    // the coffee and the bin appear
    if (act.once('cup', u > 0.36)) { morningCupOn(true); morningBin.visible = true; morningBin.userData.pop = 0; SFX.pick(); }
    if (morningCup && morningCup.visible && !cupFlight.on) morningCup.scale.setScalar(Math.max(0.001, k(0.36, 0.4)));
    act.rightUpright = u > 0.36 && u < 0.72 ? 1 : 0;
    if (u >= 0.3 && u < 0.4) act.face = 'sleepy';
    else if (u >= 0.4 && u < 0.66) { // sip, sip, sip
      const e = envelope((u - 0.4) / 0.26, 0.2, 0.2);
      mixPose(p, { rz: 0.14, rx: -1.55, rez: -0.44, rex: -0.5, headX: 0.18, headZ: -0.08, lean: 0.03 }, e);
      act.headY = 0.42 * e; act.face = e > 0.6 ? 'sip' : 'sleepy';
      if (e > 0.6 && act.beat(0.45)) SFX.slurp();
    } else if (u >= 0.66 && u < 0.72) { // wind up
      act.face = 'squint'; mixPose(p, { rz: 0.35, rx: -1.3, rez: -1.2, rex: -0.6 }, k(0.66, 0.7));
    } else if (u >= 0.72 && u < 0.84) { // flick it at the bin and watch it go
      mixPose(p, { rz: 1.25, rx: -0.5, rez: -0.2, rex: -0.1 }, k(0.72, 0.75));
      act.face = 'surprised'; anim.lookTarget.set(0.9, -0.2); anim.lastPointer = anim.t;
    } else if (u >= 0.84) { // the caffeine lands: wide awake
      act.face = u < 0.9 ? 'big' : 'cheer';
      mixPose(p, { lz: -2.0, lex: 0, rz: 2.0, rex: 0 }, envelope((u - 0.84) / 0.16, 0.25, 0.3));
    }
    if (act.once('throw', u > 0.73) && morningCup) {
      scene.attach(morningCup); // keep where it is in the world, then fly
      cupFlight.on = true; cupFlight.t = 0; cupFlight.from.copy(morningCup.position);
      morningBin.updateWorldMatrix(true, false); morningBin.localToWorld(cupFlight.to.set(0, 0.42, 0));
      setGrip(armR, 'open'); SFX.whoosh();
    }
    if (act.once('awake', u > 0.85)) { anim.bounceV += 1.6; anim.surprise = 0; SFX.up(); burst('star', 14); anim.flash = 1; }
    if (u > 0.9) morningBin.userData.pop = Math.max(0, 1 - (u - 0.9) / 0.08); // the bin goes back down
  },
  cleanup: () => { bedOn(false); morningCupOn(false); morningBin.visible = false; },
};
function startMorning() {
  if (!asleep()) return false;
  if (reduceMotion) { endAction(true); return true; }
  act.name = 'morning'; act.t = 0; act.dur = ACTIONS.morning.dur; act.fired = {}; act.lastBeat = -1; act.duvetPull = null; // from the bed, as it lies
  return true;
}
function updateMorning(dt) {
  if (morningBin.visible) { const q = morningBin.userData.pop; if ((act.name === 'morning' ? act.t / act.dur < 0.9 : act.bin) && q < 1) morningBin.userData.pop = Math.min(1, q + dt * 2.6); const s = morningBin.userData.pop >= 1 ? 1 : 1 + 2.2 * Math.pow(morningBin.userData.pop - 1, 3) + 1.2 * Math.pow(morningBin.userData.pop - 1, 2); morningBin.scale.set(1, Math.max(0.001, s), 1); }
  if (!cupFlight.on || !morningCup) return;
  cupFlight.t = Math.min(1, cupFlight.t + dt / 0.7);
  const f = cupFlight.t; morningCup.position.lerpVectors(cupFlight.from, cupFlight.to, f); morningCup.position.y += Math.sin(f * Math.PI) * 0.7 * anim.scale;
  morningCup.rotation.x += dt * 9; morningCup.rotation.z -= dt * 5;
  if (f >= 1) { cupFlight.on = false; morningCup.visible = false; SFX.thud(); setTimeout(() => SFX.ding(), 90); } // in the bin
}
// The duvet's state: k = 0 tucked in, 1 kicked back. It moves on a soft spring, so it billows
// up over Stash and settles with a little overshoot instead of sliding linearly.
const bedDuvet = { k: 1, v: 0 };
// Checked every few seconds: past bedtime, idle and not woken tonight, Stash goes to bed.
let nextBedCheck = 0, hostAt = null, lastNight = null;
function updateBedtime(dt, t) {
  // while in bed: the bed rises out of the floor, the duvet is pulled up or kicked off, and breathes
  if (bedKit.visible) {
    const ud = bedKit.userData, baby = stageOf() === 'baby';
    if (act.name === 'sleep' && ud.pop < 1) ud.pop = Math.min(1, ud.pop + dt * 2.4);
    const k = ud.pop >= 1 ? 1 : 1 + 2.2 * Math.pow(ud.pop - 1, 3) + 1.2 * Math.pow(ud.pop - 1, 2);
    bedKit.scale.set(1, Math.max(0.001, k), 1);
    // Pulled up (climbing in): it lifts off the foot of the bed, floats over Stash already in its tucked
    // shape, and settles down onto it, so it never sweeps through Stash. Kicked off (waking): a spring.
    let float = 0;
    if (act.duvetPull !== null && act.duvetPull !== undefined) {
      const a = reduceMotion ? 1 : act.duvetPull;
      bedDuvet.k = smooth(1 - a / 0.55); bedDuvet.v = 0; // folded at the foot until it is halfway up
      float = Math.sin(Math.PI * clamp(a, 0, 1)) * 0.42; // up and over…
    } else {
      const want = act.duvetOff ?? 0;
      if (reduceMotion) { bedDuvet.k = want; bedDuvet.v = 0; } else { bedDuvet.v += ((want - bedDuvet.k) * 70 - bedDuvet.v * 9) * dt; bedDuvet.k = clamp(bedDuvet.k + bedDuvet.v * dt, -0.08, 1.08); }
    }
    const d = ud.duvet;
    if (d && d.morphTargetDictionary) {
      const m = d.morphTargetDictionary, inf = d.morphTargetInfluences, off = clamp(bedDuvet.k, 0, 1), on = 1 - off;
      d.position.y = float; // …and down
      // the baby sits on top of a flat duvet; anyone else is tucked in, rounder over a round Stash
      inf[m.turned] = off; inf[m.flat] = baby ? on : 0; inf[m.round] = baby ? 0 : on * clamp(bodyNow.round, 0, 1);
      const breath = asleep() && !reduceMotion ? Math.sin(snorePhase(t) * Math.PI * 2) : 0; // rises and falls with each snore
      d.scale.y = 1 + 0.012 * breath * on + Math.min(0, bedDuvet.k) * 0.3; // a tiny dip when it lands
    }
    // a round Stash lies higher, so its pillows come up with it
    if (ud.pillows) ud.pillows.position.set(0, 0.13 * bodyNow.round, 0.07 * bodyNow.round);
  }
  updateMorning(dt);
  if (t < nextBedCheck) return;
  nextBedCheck = t + 5;
  const night = isBedtime();
  if (night !== lastNight) { lastNight = night; emitHost('night', { on: night }); } // so the host can offer "put to bed"
  if (asleep() && !isBedtime()) { startMorning(); return; } // 06:00 came round while it slept
  // Wait for the host's first word (its status and when Stash was last woken) before deciding; the
  // playground sends none, so after a moment it goes ahead without. Asleep on open: no climbing in.
  if (hostAt === null && t < 1.2) { nextBedCheck = 0; return; }
  if (isBedtime() && !wokenTonight() && !dressing && state.life === 'ok' && !act.name && !sizeReveal && !anim.kit && !power.off && !seqQueue.length) goToBed(t - (hostAt ?? 0) < 1.5);
}
// Where a sleeper is in its breath: 0 the snore, rising to 1 just before the next.
const snorePhase = (t) => ((t + SNORE_S * 0.25) / SNORE_S) % 1;
// Up late: heavy lids and bags under the eyes, drawn over whichever face Stash wears.
function tiredLids(c, W, p) {
  const u = W / FW, ox = (p.lx || 0) * 24 * u, oy = (p.ly || 0) * 16 * u, ey = 164 * u + oy;
  c.save(); c.shadowBlur = 0;
  [164 * u + ox, 348 * u + ox].forEach((x) => {
    // the lid comes down past the middle of the eye and droops at the outer corner
    const s = x < W / 2 ? -1 : 1;
    c.fillStyle = '#0b1220'; c.beginPath(); c.moveTo(x - 72 * u, ey - 84 * u); c.lineTo(x + 72 * u, ey - 84 * u); c.lineTo(x + 72 * u, ey + (s > 0 ? 14 : 2) * u); c.quadraticCurveTo(x, ey + 16 * u, x - 72 * u, ey + (s < 0 ? 14 : 2) * u); c.closePath(); c.fill();
    c.strokeStyle = p.col; c.globalAlpha = 0.95; c.lineWidth = 10 * u; c.lineCap = 'round'; c.beginPath(); c.moveTo(x - 48 * u, ey + (s < 0 ? 12 : 4) * u); c.quadraticCurveTo(x, ey + 14 * u, x + 48 * u, ey + (s > 0 ? 12 : 4) * u); c.stroke();
    c.globalAlpha = 0.5; c.lineWidth = 7 * u; c.beginPath(); c.moveTo(x - 38 * u, ey + 52 * u); c.quadraticCurveTo(x, ey + 68 * u, x + 38 * u, ey + 52 * u); c.stroke(); // bags
  });
  c.restore();
}

// The founder's cap pours code: a ring of falling green glyphs from the brim to the floor, all round Stash.
const codeCurtain = (() => { // open at the front (+z), so the face stays clear
  const rain = codeRain(512, 256, 16, { seed: 5, fade: 0.12, speed: 1.2, repeat: [3, 1] });
  const fade = canvasTex(4, 128, (x, W, H) => { const g = x.createLinearGradient(0, 0, 0, H); g.addColorStop(0, '#000'); g.addColorStop(0.12, '#fff'); g.addColorStop(0.7, '#aaa'); g.addColorStop(1, '#000'); x.fillStyle = g; x.fillRect(0, 0, W, H); });
  const m = new THREE.Mesh(new THREE.CylinderGeometry(0.98, 1.08, 1.7, 64, 1, true, 0.7, Math.PI * 2 - 1.4), new THREE.MeshBasicMaterial({ map: rain.tex, alphaMap: fade, color: '#4ade80', transparent: true, opacity: 0.75, blending: THREE.AdditiveBlending, depthWrite: false, side: THREE.DoubleSide }));
  m.position.y = 0.85; m.userData.noHit = true; m.userData.glow = true; m.castShadow = false; m.visible = false; root.add(m);
  m.userData.step = rain.step; return m;
})();
function stashGround() { return Math.max(0, anim.bounceY || 0); }
const _mS = new THREE.Matrix4(), _mS2 = new THREE.Matrix4(), _mR = new THREE.Matrix4();
function updateBody(dt, t) {
  const L = state.life, alive = L !== 'dead', stage = stageOf(), baby = stage === 'baby';
  const b = state.body;
  if (!updateSizeReveal(dt)) bodyNow.round = damp(bodyNow.round, alive ? b.round : b.round * 0.6, 1.4, dt);
  bodyNow.jitter = damp(bodyNow.jitter, alive && L === 'ok' ? b.jitter : 0, 2, dt);
  bodyNow.party = damp(bodyNow.party, alive && L === 'ok' ? b.party : 0, 2, dt);
  bodyNow.buff = damp(bodyNow.buff, b.buff, 1.4, dt);
  const r = bodyNow.round, puff = anim.puff || 0;
  // rounder: wider and deeper, a little squash, a belly jiggle when it lands
  const jig = 1 + clamp(-anim.bounceV * 0.012, -0.03, 0.05) * r;
  const sx = (1 + 0.72 * r + 0.06 * puff) * jig, sz = 1 + 0.86 * r + 0.1 * puff; // at full, wider than the head
  if (!baby) bodyG.scale.set(sx, bodyG.scale.y * (1 + 0.1 * r), sz); // y already carries the breathing
  // arms and feet move out with the body, so nothing sinks in
  const sw = shirt.visible ? shirt.scale.x : 1;
  const sleeveRadius = 0.074 * (state._armK?.k || 1) * (1 + 0.6 * bodyNow.buff) * (1 + 0.28 * r);
  const ax = Math.max((0.45 + 0.31 * r + 0.025 * puff) * sw + 0.05 * bodyNow.buff, BODY[0] * sx * sw + sleeveRadius * 0.7 + 0.018); // a puffer and big arms need more room
  armL.g.position.x = -ax; armR.g.position.x = ax;
  // Bring the shoulders around the sides of a round chest before taking the bar.
  const front = BODY[2] * sz * (shirt.visible ? shirt.scale.z : 1);
  const shoulderZ = act.name === 'bench' ? Math.max(0, front - 0.17) * envelope(act.t / act.dur, 0.12, 0.12) : 0;
  [armL, armR].forEach((a) => { a.g.position.z = shoulderZ; });
  anim.legSpread = act.name === 'jacks' ? act.legSpread : damp(anim.legSpread || 0, act.legSpread || 0, 14, dt);
  legs.forEach((lg, i) => { const sd = i ? 1 : -1; lg.position.x = sd * (0.14 + 0.13 * r + 0.15 * anim.legSpread); lg.rotation.z = sd * 0.32 * anim.legSpread; lg.scale.set(1 + 0.5 * r, 1 - 0.14 * r, 1 + 0.4 * r); lg.rotation.y = sd * 0.32 * r; }); // chubby little legs, feet turned out
  bellyDot.visible = !baby && r > 0.2 && !shirt.visible; bellyButton.scale.setScalar(clamp((r - 0.2) * 2, 0.001, 1));
  // clothes on a round body: rings and straps follow the body, but pendants, bows and prints keep their shape
  const F = new THREE.Vector3(bodyG.scale.x * neckAnchor.scale.x, bodyG.scale.y * neckAnchor.scale.y, bodyG.scale.z * neckAnchor.scale.z), grow = 1 + 0.12 * r;
  // rings round the neck (scarves, chains, collars, the hood) don't stretch with a round body into a hoop round the head:
  // they grow a little, and the fitting presses them into the crease where the head sits on the tummy
  const ringK = 1 + 0.3 * r, rx = ringK / bodyG.scale.x, rz = ringK / bodyG.scale.z, topDef = !baby && TOPS[state.wear.top];
  const neckItem = state.wear.neck && built.get(state.wear.neck);
  if (neckItem && neckItem.visible) {
    const ring = (c) => c.isMesh && (c.geometry.type === 'TorusGeometry' || c.geometry.type === 'TubeGeometry');
    neckItem.children.forEach((c) => { if (ring(c)) c.scale.set(rx / neckAnchor.scale.x, 1, rz / neckAnchor.scale.z); });
    const parts = neckItem.position.z > 0.15 ? [neckItem] : neckItem.children.filter((c) => !ring(c)); // the bow tie is placed as a whole; the rest piece by piece
    parts.forEach((c) => {
      // position follows the stretched body, but the shape is undone exactly (a matrix, so a tilted ribbon doesn't skew)
      if (!c.userData.base) { c.updateMatrix(); c.userData.base = { p: c.position.clone(), q: c.quaternion.clone(), s: c.scale.clone() }; c.matrixAutoUpdate = false; }
      const b0 = c.userData.base;
      // a front piece keeps its gap to the body's front surface, which a round body pushes forward differently
      let pz = b0.p.z;
      if (b0.p.z > 0.15 && neckItem !== c) { const s0 = surfZ(BODY, BODY_R, b0.p.x * neckAnchor.scale.x, b0.p.y - BODY_Y); pz = s0 + (b0.p.z - s0) / F.z; }
      else if (neckItem === c) { const s0 = surfZ(BODY, BODY_R, b0.p.x, b0.p.y - BODY_Y); pz = s0 + (b0.p.z - s0) / F.z; }
      if (c.userData.onRing) pz = b0.p.z * rz; // a pearl stays on its ring
      c.matrix.makeTranslation(b0.p.x * (c.userData.onRing ? rx : 1), b0.p.y, pz).multiply(_mS.makeScale(1 / F.x, 1 / F.y, 1 / F.z)).multiply(_mR.makeRotationFromQuaternion(b0.q)).multiply(_mS2.makeScale(b0.s.x * grow, b0.s.y * grow, b0.s.z * grow));
      c.matrixWorldNeedsUpdate = true;
    });
  }
  ['hoodie_hood', topDef && topDef.extra].forEach((k) => { const o = k && built.get(k); if (o && o.visible) o.scale.set(rx, 1, rz); });
  const topId = !baby && shirt.visible && TOPS[state.wear.top] ? state.wear.top : null;
  if (topId) { const asp = Math.round((bodyG.scale.x / bodyG.scale.y) * 5) / 5; if (asp !== shirt.userData.aspect) { shirt.userData.aspect = asp; shirt.material = shirtMaterials('t:' + topId, TOPS[topId], asp); } }
  // stronger arms from saving
  const bf = (1 + 0.6 * bodyNow.buff) * (1 + 0.28 * r); // stronger from saving, chubbier from eating out
  [armL, armR].forEach((a) => { const k = state._armK || { k: 1, k2: 1 }; a.upper.scale.set(k.k * bf, 1, k.k * bf); const ff = (1 + 0.32 * bodyNow.buff) * (1 + 0.22 * r); a.fore.scale.set(k.k2 * ff, 1, k.k2 * ff); });
  { const k = state._armK || { k: 1, k2: 1 }, thick = k.k2 * (1 + 0.32 * bodyNow.buff) * (1 + 0.22 * r); dumbbells.forEach((d) => d.scale.set(1, 1 + 0.9 * (thick - 1), 1)); // a thicker forearm needs a longer handle
    const w = state.wear.watch && built.get(state.wear.watch); if (w) w.scale.set(thick, 1, thick); // and a bigger watch strap
    const gr = state._held && GRIPS[state._held], fat = Math.round(Math.max(0, armL.fore.scale.x - 1) * 0.07 * 400) / 400; // what the hand holds sits a little further out of a thick hand
    if (gr && !anim.kit && fat !== armL.fat) { armL.fat = fat; setGrip(armL, gr.type, gr.r, { ...gr, dz: (gr.dz || 0) + (gr.type === 'wrap' || gr.type === 'flat' || gr.type === 'cradle' ? fat : 0), dy: (gr.dy || 0) + (gr.type === 'pinch' || gr.type === 'cradle' ? fat : 0) }); } }
  // coffee: a buzz
  const j = bodyNow.jitter;
  if (j > 0.01) { root.position.x += Math.sin(t * 57) * 0.008 * j; headPivot.rotation.z += Math.sin(t * 43) * 0.022 * j;
    if (alive && t > (anim.nextZap || 0)) { anim.nextZap = t + rand(1.2, 2.6) / Math.max(0.3, j); emit('spark', tmpV.clone().add(new THREE.Vector3(rand(-0.5, 0.5), 0.75 * anim.scale, rand(0, 0.3))), { v: new THREE.Vector3(rand(-0.4, 0.4), 0.5, 0), size: 0.09, life: 0.4, add: true }); } }
  // shopping bags
  bagMeshes.forEach((g, i) => { const on = alive && i < b.bags && !anim.kit && !bedKit.visible; /* tidied away during a workout */ const k = damp(g.scale.x, on ? 1 : 0.001, 6, dt); g.scale.setScalar(k); g.visible = k > 0.01; });
  // subscription pings orbit the head and buzz now and then
  headG.getWorldPosition(tmpV);
  pings.forEach((p, i) => {
    const on = alive && i < b.pings; p.k = damp(p.k, on ? 1 : 0, 5, dt);
    p.s.visible = p.k > 0.02; if (!p.s.visible) return;
    const n = Math.max(1, b.pings), a = t * 0.55 + (i / n) * Math.PI * 2;
    if (on && Math.random() < dt * 0.12) { p.pop = 1; if (i === 0) SFX.ding(); }
    p.pop = Math.max(0, p.pop - dt * 3);
    p.s.position.set(tmpV.x + Math.cos(a) * 0.98 * anim.scale, tmpV.y + (0.38 + Math.sin(t * 2.2 + p.ph) * 0.06) * anim.scale, tmpV.z + Math.sin(a) * 0.62 * anim.scale + 0.05);
    p.s.scale.setScalar((0.22 + p.pop * 0.09 + Math.sin(t * 9 + p.ph) * 0.006) * p.k * anim.scale);
  });
  // party: the antenna and halo flash party colours, confetti now and then
  if (bodyNow.party > 0.3 && alive) {
    if (t > (anim.nextConfetti || 0)) { anim.nextConfetti = t + rand(4, 7); for (let i = 0; i < 10; i++) emit('glow', tmpV.clone().add(new THREE.Vector3(rand(-0.6, 0.6), 0.9, rand(0, 0.4))), { v: new THREE.Vector3(rand(-0.3, 0.3), rand(-0.2, 0.3), rand(-0.1, 0.2)), g: 0.8, size: 0.05, life: 1.6, add: true, color: new THREE.Color().setHSL(Math.random(), 0.9, 0.6).getHex() }); }
  }
  // cross: steam out of the sides of the head
  if (state.mood === 'angry' && alive && L === 'ok' && t > (anim.nextSteam2 || 0)) {
    anim.nextSteam2 = t + 0.45; const s = Math.random() < 0.5 ? -1 : 1;
    emit('glow', tmpV.clone().add(new THREE.Vector3(s * 0.62 * anim.scale, 0.3 * anim.scale, 0)), { v: new THREE.Vector3(s * 0.25, 0.5, 0), size: 0.12, grow: 1.4, life: 0.9, color: 0xe2e8f0, wob: 0.2 });
  }
  anim.puff = Math.max(0, puff - dt * 0.6);
  updateBenchPress(dt, front);
}

// Both hands follow fixed points on one rigid bar. Solve the two arm links in torso space;
// only joint rotations change, so neither limbs nor equipment stretch to reach the target.
const benchDown = new THREE.Vector3(0, -1, 0);
function updateBenchPress(dt, front) {
  if (anim.kit !== 'bench') return;
  const holding = !!act.benchPress;
  const blend = smooth((act.t / act.dur - 0.14) / 0.04) * (1 - smooth((act.t / act.dur - 0.75) / 0.04));
  anim.press = damp(anim.press || 0, act.press || 0, 12, dt);
  barbell.visible = holding && blend > 0.98;
  if (!holding) return;
  const pr = anim.press, half = barbell.userData.halfGrip;
  barbell.position.set(0, 0.48 + 0.12 * pr, front + 0.125 + 0.09 * pr);
  barbell.quaternion.identity();
  [armL, armR].forEach((a) => {
    const handQ = new THREE.Quaternion().setFromAxisAngle(new THREE.Vector3(0, 1, 0), a.s * Math.PI / 2);
    const gripOffset = a.holdIn.position.clone(); gripOffset.x *= a.s; gripOffset.applyQuaternion(handQ);
    const target = new THREE.Vector3(a.s * half, barbell.position.y, barbell.position.z).sub(gripOffset);
    const delta = target.clone().sub(a.g.position), distance = delta.length();
    const upper = 0.19, fore = 0.205, d = clamp(distance, 0.016, upper + fore - 0.001);
    const direction = delta.normalize();
    const along = (upper * upper - fore * fore + d * d) / (2 * d);
    const height = Math.sqrt(Math.max(0, upper * upper - along * along));
    const bend = new THREE.Vector3(a.s, 0, 0).addScaledVector(direction, -a.s * direction.x).normalize();
    const elbow = a.g.position.clone().addScaledVector(direction, along).addScaledVector(bend, height);
    const upperQ = new THREE.Quaternion().setFromUnitVectors(benchDown, elbow.clone().sub(a.g.position).normalize());
    const foreQ = new THREE.Quaternion().setFromUnitVectors(benchDown, target.clone().sub(elbow).normalize());
    a.g.quaternion.slerp(upperQ, blend);
    a.elbow.quaternion.slerp(upperQ.clone().invert().multiply(foreQ), blend);
    a.handUp.quaternion.slerp(foreQ.clone().invert().multiply(handQ), blend);
  });
}

// Contact is solved in root space after the torso pose and equipment scale are final.
// Moving the root cannot fix contact with equipment parented to that same root.
function footY(leg) {
  return Math.min(lowestY(leg.children[1], -9, 1), lowestY(leg.children[2], -9, 1));
}
function updateWorkoutFootwork() {
  if (act.name === 'treadmill' && treadmill.visible) {
    // Anchor the machine to the stage even when Stash carries an idle hop into the workout.
    treadmill.position.y = -root.position.y / root.scale.y;
    const beltY = treadmill.position.y + treadmill.userData.beltY * treadmill.scale.y;
    const pace = act.runPace || 0;
    const lift = [];
    legs.forEach((leg, i) => {
      const phase = ((act.step / (Math.PI * 2) + i * 0.5) % 1 + 1) % 1;
      const swing = phase >= 0.5;
      const progress = swing ? (phase - 0.5) * 2 : phase * 2;
      const stride = 0.15 * pace;
      // Support foot travels back with the belt; the other foot returns forward above it.
      const z = swing ? lerp(-stride, stride, smooth(progress)) : lerp(stride, -stride, progress);
      leg.position.z = z;
      leg.rotation.x = -Math.atan2(z, HIP_Y) * 0.55;
      lift[i] = swing ? Math.sin(progress * Math.PI) * 0.12 * pace : 0;
    });
    // Raise the hips with the machine, then solve each sole's clearance independently.
    torso.position.y += beltY + 0.025 * pace;
    legs.forEach((leg, i) => {
      const soleY = footY(leg);
      const target = beltY + 0.004 + lift[i];
      // A local leg translation follows the tilted torso's up axis.
      const origin = root.worldToLocal(leg.parent.localToWorld(new THREE.Vector3()));
      const up = root.worldToLocal(leg.parent.localToWorld(new THREE.Vector3(0, 1, 0)));
      leg.position.y += (target - soleY) / (up.y - origin.y);
    });
  } else if (act.name === 'jacks') {
    root.position.y = (act.jumpHeight || 0) * root.scale.y;
    // Keep the outward-turned soles clear at both landings; lift the whole pet in flight.
    const low = Math.min(...legs.map(footY));
    torso.position.y += 0.004 - low;
  }
}

// Actions that use the held thing only run while Stash holds that kind of thing (a sip needs a drink).
// What a sequence (Sequences section) keeps on act, cleared whenever an action starts or ends.
const SEQ_RESET = { seqName: null, seqId: null, opts: null, rm: false, lit: undefined, cable: false, cableGone: false, respondAt: null, waiting: false, inviteOpen: false, more: false, batch: false, flap: 0, faceGlow: undefined, faceCol: undefined, progress: undefined, bin: false, empty: false, familiar: false, dir: 0, legKick: 0, seat: null, boardLift: 0 };
const LIE_RESET = { duvetOff: 0, duvetPull: null, instant: false, tilt: 0, legTilt: 0, floorY: null, headFree: false, freeHands: false, legSpread: 0, liftK: 1, effort: 0, strain: 0, legKick: 0, benchPress: false, press: 0, runPace: 0, jumpHeight: 0 };
const NEEDS = { sip: 'drink', flip: 'coin', tug: 'balloon', scroll: 'phone', selfie: 'phone', lick: 'icecream', shake: 'piggy', read: 'receipt' };
function startAction(name, force) {
  const a = ACTIONS[name]; if (!a || sizeReveal) return false;
  if (NEEDS[name] && !(state._held && GRIPS[state._held] && GRIPS[state._held].kind === NEEDS[name])) return false;
  if (a.seq && a.needs && !a.needs()) return false; // a signature move only while its item is worn
  if (act.name && !force) return false;
  if (act.name) endAction(true);
  if (WORKOUT_KIT[name]) { const h = state._held && built.get(state._held); if (h) h.visible = false; } // put down at once, before the arms swing it about
  Object.assign(act, { name, t: 0, dur: a.dur, face: null, headY: null, item: null, rightUpright: 0, bob: 0, sway: 0, walkX: 0, facing: 0, step: 0, stepAmp: 0, legX: 0, fired: {}, lastBeat: -1, lastT: undefined, ...LIE_RESET, ...SEQ_RESET, prio: force ? 2 : 1 });
  return true;
}
function endAction(quiet) {
  const finished = act.name;
  const a = ACTIONS[act.name];
  if (a && a.end && !quiet) a.end();
  if (a && a.cleanup) a.cleanup(); // props away, however the action ended
  if (a && a.care) care.lastCareEnd = anim.t;
  const asked = act.seqName, askedO = act.opts || { id: act.seqId };
  Object.assign(act, { name: null, face: null, headY: null, item: null, rightUpright: 0, bob: 0, sway: 0, walkX: 0, facing: 0, stepAmp: 0, legX: 0, ...LIE_RESET, ...SEQ_RESET, prio: 1 });
  if (asked) { seqDone(asked, askedO, !quiet, quiet ? 'interrupted' : undefined); if (reduceMotion) anim.snap = 0.15; }
  setGrip(armR, 'open');
  if (WORKOUT_KIT[finished]) emitHost('workoutComplete', { completed: !quiet, workout: finished });
}
act.once = (key, cond) => { if (!cond || act.fired[key]) return false; act.fired[key] = true; return true; };
act.beat = (every) => { const n = Math.floor(act.t / every); if (n === act.lastBeat) return false; act.lastBeat = n; return true; };
function applyAction(p, t) {
  if (!act.name) return;
  ACTIONS[act.name].pose(clamp(act.t / act.dur, 0, 1), p, t);
}
// What Stash does on its own, given what it holds and wears.
function idleActions() {
  const h = new Date().getHours(); const night = h >= 22 || h < 6;
  const out = night ? ['nod', 'nod', 'stretch', 'sit'] : ['stretch', 'walk', 'dance', 'sit'];
  const kind = state._held && GRIPS[state._held] ? GRIPS[state._held].kind : null;
  if (kind) out.push(...Array(3).fill({ drink: 'sip', coin: 'flip', balloon: 'tug', phone: 'scroll', icecream: 'lick', piggy: 'shake', receipt: 'read' }[kind]).filter(Boolean));
  if (kind === 'phone') out.push('selfie', 'selfie');
  if (state.wear.watch) out.push('wrist', 'wrist');
  // habits show in what Stash does on its own
  const b = state.body || {};
  if (b.round > 0.3) out.push('belly', 'belly', 'munch');
  if (b.party > 0.3) out.push('dance', 'dance');
  if (b.jitter > 0.3) out.push('buzz', 'buzz');
  if (b.pings > 0) out.push('swat');
  if (b.buff > 0.3) out.push('flex', 'flex');
  return out;
}
// Kit on for a workout: the held thing is put down, the right gear comes out, a sweatband goes on.
function gymKit(on, workout = 'gym') {
  const held = state._held && built.get(state._held);
  Object.values(WORKOUT_KIT).flat().forEach((o) => { o.visible = false; });
  if (on) {
    if (held) held.visible = false;
    // at the gym the hat, backpack and bag come off (a sweatband goes on), so nothing ends up under Stash on the bench or mat
    ['hat', 'back', 'bag'].forEach((slot) => { const id = state.wear[slot]; const o = id && built.get(wornKey(slot, id)); if (o) o.visible = false; });
    state._hover = false; antenna.visible = stageOf() !== 'kid'; codeCurtain.visible = false; // its hat is off
    const grip = workout === 'pilates' || workout === 'jacks' ? 'open' : 'fist';
    setGrip(armL, grip); setGrip(armR, grip);
    dumbbells.forEach((d) => { d.visible = workout === 'gym'; });
    (WORKOUT_KIT[workout] || []).forEach((o) => { o.visible = true; o.userData.pop = o.parent === gymProps && o !== barbell ? 0 : 1; });
    if (workout === 'bench') { barbell.userData.fit(Math.abs(armR.g.position.x) + 0.05); barbell.visible = false; anim.press = 0; }
    showSweatband(true); anim.kit = workout;
  } else { dumbbells.forEach((d) => { d.visible = false; }); showSweatband(false); anim.kit = null; applyLook(); }
}
const kitOff = () => { if (anim.kit) gymKit(false); else applyLook(); anim.heldBack = anim.t + 0.6; }; // applyLook: a held thing put down before the kit came out; it is picked up again once the arm is back
// Sweat flies off the head: n drops thrown outward from the sides and top, landing with a splash.
function sweat(n = 2, power = 1) {
  if (state.life !== 'ok') return;
  const c = new THREE.Vector3(); headG.getWorldPosition(c);
  for (let i = 0; i < n; i++) {
    const sd = Math.random() < 0.5 ? -1 : 1, up = Math.random() < 0.3;
    tmpV.set(up ? rand(-0.4, 0.4) : sd * 0.64, up ? 0.5 : rand(0.05, 0.38), rand(0.05, 0.4)); headG.localToWorld(tmpV);
    const out = tmpV.clone().sub(c).setY(0).normalize();
    emit('drop', tmpV.clone(), { v: out.multiplyScalar(rand(0.5, 0.9) * power).add(new THREE.Vector3(0, rand(0.6, 1.1) * power, rand(0, 0.3))), g: 4.2, size: rand(0.055, 0.075) * anim.scale, life: 1.6, aspect: 0.66, align: true, splash: true });
  }
}
// A drop that runs down the side of the head and falls.
function drip() {
  const sd = Math.random() < 0.5 ? -1 : 1;
  tmpV.set(sd * 0.66, rand(-0.15, 0.3), rand(-0.1, 0.35)); headG.localToWorld(tmpV);
  emit('drop', tmpV.clone(), { v: new THREE.Vector3(sd * 0.08, -0.15, 0.04), g: 3.2, size: rand(0.045, 0.06) * anim.scale, life: 1.5, aspect: 0.66, align: true, splash: true });
}
// The camera flash: a burst of light at the phone that lights Stash's face, a blink of the whole picture, and the photo pops out.
const flashLight = new THREE.PointLight(0xffffff, 0, 2.6, 2); scene.add(flashLight);
function cameraFlash() {
  const ph = built.get('phone'); if (!ph) return;
  ph.getWorldPosition(tmpV); flashLight.position.copy(tmpV); anim.camFlash = 1; SFX.shutter();
  emit('glow', tmpV.clone(), { size: 0.9, life: 0.28, add: true, color: 0xffffff });
  for (let i = 0; i < 6; i++) emit('spark', tmpV.clone(), { v: new THREE.Vector3(rand(-0.6, 0.6), rand(-0.3, 0.6), rand(0, 0.5)), size: 0.06, life: 0.45, add: true, drag: 3 });
  const face = document.createElement('canvas'); face.width = 192; face.height = 130; drawFace(face.getContext('2d'), 192, 130, { expr: 'wink', col: ledHex(), glow: 0.9, t: anim.t });
  TEX._photo = canvasTex(220, 260, (x, W, H) => {
    x.fillStyle = '#f8fafc'; rr(x, 0, 0, W, H, 10); x.fill();
    const gr = x.createLinearGradient(0, 14, 0, 196); gr.addColorStop(0, '#38bdf8'); gr.addColorStop(1, '#a78bfa'); x.fillStyle = gr; x.fillRect(14, 14, W - 28, 182);
    x.fillStyle = '#e2e8f0'; rr(x, 40, 44, W - 80, 120, 40); x.fill(); x.drawImage(face, 50, 62, W - 100, 82);
    x.fillStyle = '#0f172a'; x.font = '700 22px -apple-system, Arial'; x.textAlign = 'center'; x.fillText('me + my stash', W / 2, 232);
  });
}
function popPhoto() { const ph = built.get('phone'); if (!ph || !TEX._photo) return; ph.getWorldPosition(tmpV); emit('_photo', tmpV.clone().add(new THREE.Vector3(0, 0.1, 0.1)), { v: new THREE.Vector3(0.12, 0.42, 0.2), size: 0.34, aspect: 220 / 260, life: 2.2, drag: 1.2, wob: 0.12 }); }
function bubble() {
  const it = state._held && built.get(state._held); if (!it) return;
  it.getWorldPosition(tmpV); emit('glow', tmpV.clone().add(new THREE.Vector3(rand(-0.03, 0.03), 0.16, 0.02)), { v: new THREE.Vector3(0, 0.25, 0), size: 0.03, life: 0.6, add: true, color: 0xffffff });
  SFX.slurp();
}

/* =====================================================================
   Taps on Stash
   ===================================================================== */
const ray = new THREE.Raycaster(); const ndc = new THREE.Vector2();
let down = null;
// A drag that starts on Stash's head is a pat, not a spin: the camera stays put and Stash leans into it.
let patting = null;
canvas.addEventListener('pointerdown', (e) => {
  down = { x: e.clientX, y: e.clientY, t: performance.now() }; firstTouch(); setLookFromPointer(e);
  const hit = partAt(e), waiting = curSeq() && curSeq().respond && act.waiting; patting = hit && hit.part === 'head' && state.life === 'ok' && !waiting ? { x: e.clientX, y: e.clientY, dist: 0 } : null;
  if (patting) controls.enabled = false;
});
canvas.addEventListener('pointermove', (e) => {
  setLookFromPointer(e);
  if (patting) {
    patting.dist += Math.hypot(e.clientX - patting.x, e.clientY - patting.y); patting.x = e.clientX; patting.y = e.clientY;
    if (patting.dist > 60 && !(curSeq() && act.prio > 1) && !power.off) { patting.dist = 0; if (act.name !== 'pet') { startAction('pet', true); SFX.purr(); emitHost('tap', { part: 'pat' }); } else act.t = Math.min(act.t, 0.4); }
  }
});
const endPointer = (e) => {
  if (down && !patting && !widget.on) { // a quick upward swipe on the stage throws the ball (the 'throwBall' command does the same)
    const dx = e.clientX - down.x, dy = e.clientY - down.y;
    if (-dy > 70 && -dy > Math.abs(dx) * 0.9 && performance.now() - down.t < 600) {
      const dir = clamp(dx / -dy, -1, 1); emitHost('throw', { dir: +dir.toFixed(2) }); if (act.name === 'throwBall' && seqRespond()) { down = null; patting = null; controls.enabled = true; return; } play('throwBall', { id: 'swipe-' + Math.round(performance.now()), dir }); if (lastFocus === 'all') focusOn('all');
      down = null; patting = null; controls.enabled = true; return;
    }
  }
  if (down && !patting?.dist && Math.hypot(e.clientX - down.x, e.clientY - down.y) < 10 && performance.now() - down.t < 450) onTap(e);
  down = null; patting = null; controls.enabled = true;
};
canvas.addEventListener('pointerup', endPointer); canvas.addEventListener('pointercancel', endPointer);
function partAt(e) {
  const r = canvas.getBoundingClientRect();
  ndc.set(((e.clientX - r.left) / r.width) * 2 - 1, -((e.clientY - r.top) / r.height) * 2 + 1);
  ray.setFromCamera(ndc, camera);
  const hits = ray.intersectObject(root, true).filter((h) => !h.object.userData.noHit && !h.object.isSprite && !h.object.isLine && visibleChain(h.object));
  if (!hits.length) return null;
  let o = hits[0].object, part = null; while (o && !part) { part = o.userData.part; o = o.parent; }
  return { part: part || 'body', point: hits[0].point, object: hits[0].object };
}
function visibleChain(o) { while (o) { if (!o.visible) return false; o = o.parent; } return true; }
function onTap(e) {
  const r = canvas.getBoundingClientRect();
  ndc.set(((e.clientX - r.left) / r.width) * 2 - 1, -((e.clientY - r.top) / r.height) * 2 + 1);
  ray.setFromCamera(ndc, camera);
  if (tombTap()) return; // gone: the stone and its ghost answer instead
  if (seqRespond()) { emitHost('tap', { part: 'play' }); return; } // it's waiting on you: a tap anywhere counts, small fingers miss
  const hits = ray.intersectObject(root, true).filter((h) => !h.object.userData.noHit && !h.object.isSprite && !h.object.isLine && visibleChain(h.object));
  if (!hits.length) return;
  let o = hits[0].object, part = null; while (o && !part) { part = o.userData.part; o = o.parent; }
  react(part || 'body', hits[0].point);
}
function react(part, point) {
  const L = state.life; emitHost('tap', { part });
  const now = anim.t; anim.taps = anim.taps.filter((x) => now - x < 2.2); anim.taps.push(now);
  if (L === 'dead') { anim.plantWiggle = 1; tone(220, 0.4, { vol: 0.05, slide: 0.8 }); return; }
  if (power.off) { care.wiggle = 1; tone(150, 0.12, { type: 'triangle', vol: 0.04, slide: 0.8 }); return; } // switched off: only the loose plug twitches (nothing earned)
  if (seqRespond()) return; // the high five, or the peekaboo reveal (Sequences)
  if (curSeq() && act.prio > 1) { anim.squint = 0.5; SFX.boop(); return; } // something is playing: a little hello, nothing that cuts it short
  if (inBed()) { wakeUp(); return; } // a tap wakes it (and a tap while it wakes does nothing more)
  // Too many taps: first it gets dizzy, and if you keep going it gets cross ("Stop!") and stops enjoying it.
  if (now < anim.madUntil) { anim.bounceV += 0.4; SFX.grr(); anim.taps = []; return; }
  if (L !== 'critical' && now - anim.dizzyAt < 6) { // still reeling: more taps only make it worse, and three is too many
    if (anim.taps.length >= 3) { getMad(); return; }
    anim.dizzy = Math.max(anim.dizzy, 1.2); anim.spin = Math.max(anim.spin, 0.5); anim.bounceV += 0.3; SFX.whoosh(); return;
  }
  if (anim.taps.length >= 5 && L !== 'critical') { anim.taps = []; anim.dizzyAt = now; anim.spin = 1; anim.dizzy = 1.8; SFX.whoosh(); setTimeout(() => SFX.giggle(), 500); emitHost('annoyed', { level: 1 }); return; }
  if (L === 'critical') { sparks(10); SFX.zap(); anim.bounceV += 0.6; return; }
  if (L === 'glitch') { anim.glitchJit = rand(-0.2, 0.2); SFX.zap(); return; }
  if (L === 'low') { anim.squint = 0.6; SFX.snore(); return; }
  if (part === 'antenna') { anim.flash = 1; SFX.bleep(); burst('star', 6); return; }
  if (part === 'slot' || (part === 'body' && point.y < 0.9)) { const p = new THREE.Vector3(); slot.getWorldPosition(p); popCoin(p, 1, 0.6); emit('plus', p.clone().add(new THREE.Vector3(0, 0.15, 0.2)), { v: new THREE.Vector3(0, 0.7, 0), size: 0.24, aspect: 2, life: 1.1 }); SFX.coin(); anim.bounceV += 0.9; return; }
  if (part === 'arm') { if (state.wear.watch && point.x > 0 && startAction('wrist', true)) return; anim.wave = 1.2; SFX.giggle(); return; }
  if (part === 'item') {
    // tapping the thing in Stash's hand makes Stash use it
    const kind = state._held && GRIPS[state._held] ? GRIPS[state._held].kind : null;
    let use = { drink: 'sip', coin: 'flip', balloon: 'tug', phone: 'selfie', icecream: 'lick', piggy: 'shake', receipt: 'read' }[kind];
    if (kind === 'phone') use = (anim.phoneTaps = (anim.phoneTaps || 0) + 1) % 2 ? 'selfie' : 'scroll'; // selfie, then a scroll, then a selfie…
    if (use && isHeldPart(point) && startAction(use, true)) return;
    anim.bounceV += 0.8; SFX.pick(); burst('star', 5); return;
  }
  if (part === 'plant') { anim.bounceV += 0.8; SFX.pick(); burst('star', 5); return; }
  // head / screen / anything else: a happy boop
  anim.squint = 1.1; anim.bounceV += 1.5; SFX.boop();
  const c = new THREE.Vector3(); headG.getWorldPosition(c);
  for (let i = 0; i < 5; i++) emit('heart', c.clone().add(new THREE.Vector3(rand(-0.5, 0.5), rand(0.1, 0.5), 0.5)), { v: new THREE.Vector3(rand(-0.3, 0.3), rand(0.7, 1.2), 0.1), size: rand(0.1, 0.17), life: rand(1, 1.5), wob: 0.4 });
}
function getMad() {
  anim.taps = []; anim.dizzy = 0; anim.spin = 0; anim.squint = 0; anim.surprise = 0; anim.idleFaceT = 0; anim.dizzyAt = -99; anim.madUntil = anim.t + 4;
  startAction('stomp', true); // fists out, a stamp, steam: the angry face
  emitHost('annoyed', { level: 2 }); // the host says "Stop!" in the user's language (FX.shout)
}
// Words over Stash's head for a moment (the host sends them already translated).
function shoutText(text) {
  if (!text || widget.on) return;
  const p = new THREE.Vector3(); headG.getWorldPosition(p);
  const tex = canvasTex(512, 160, (x, W, H) => {
    rr(x, 8, 8, W - 16, H - 40, 44); x.fillStyle = '#ffffff'; x.fill();
    x.beginPath(); x.moveTo(W * 0.3, H - 34); x.lineTo(W * 0.24, H - 4); x.lineTo(W * 0.42, H - 34); x.fill(); // the tail
    x.font = `800 ${H * 0.42}px -apple-system, 'Helvetica Neue', Arial, sans-serif`; x.textAlign = 'center'; x.textBaseline = 'middle';
    x.fillStyle = '#dc2626'; x.fillText(String(text).slice(0, 18), W / 2, (H - 32) / 2 + 6);
  });
  TEX._shout = tex; emit('_shout', p.add(new THREE.Vector3(0.6, 0.42, 0.6)), { v: new THREE.Vector3(0, 0.08, 0), size: 0.25, aspect: 3.2, life: 2.2 }); // by the top of the head, never off the edge
  const last = parts[parts.length - 1];
  if (last) { last.s.userData.noGlow = true; last.s.material.depthTest = false; last.s.renderOrder = 10; } // words, not light: no halo, and never behind a hat
}
function isHeldPart(point) { const it = state._held && built.get(state._held); if (!it) return false; it.getWorldPosition(tmpV); return tmpV.distanceTo(point) < 0.45; }
function sparks(n) { const p = new THREE.Vector3(); pods[1].getWorldPosition(p); for (let i = 0; i < n; i++) emit('spark', p.clone().add(new THREE.Vector3(0.06, 0.05, 0.05)), { v: new THREE.Vector3(rand(0.2, 1.4), rand(0.4, 1.6), rand(-0.4, 0.6)), g: 4, size: rand(0.04, 0.09), life: rand(0.35, 0.7), add: true }); }

/* =====================================================================
   Gravestone. When Stash Bot dies it is gone for good. After it switches off
   and slumps, it fades away in a puff and a little gravestone rises where it
   stood, engraved with its name, its dates and an epitaph (the host sends
   them: the AI writes them from what the bot remembered). Its ghost floats
   above the stone, bobbing, and blows a raspberry when tapped. The host's
   'tomb' message sets the words; nothing is stored here. Starting a new bot
   sinks the stone again.
   Also here: Stash Bot talking. 'talk' babbles a few blips in the bot's own
   pitch and flaps its mouth while the app shows what it said.
   ===================================================================== */
const TOMB_H = 1.22, TOMB_W = 0.92, TOMB_D = 0.2;
const tombG = grp(scene, 0, 0, 0.02);
const tomb = { k: 0, puffed: false, words: { name: 'Stash Bot', dates: '', epitaph: '' }, wobble: 0, boo: 0 };
const stoneMat = phys('#8d97a7', { roughness: 0.93, clearcoat: 0 });
const stoneDark = phys('#69727f', { roughness: 0.96, clearcoat: 0 });
{
  const r = TOMB_W / 2, arch = new THREE.Shape();
  arch.moveTo(-r, 0); arch.lineTo(-r, TOMB_H - r); arch.absarc(0, TOMB_H - r, r, Math.PI, 0, true); arch.lineTo(r, 0); arch.lineTo(-r, 0);
  const geo = new THREE.ExtrudeGeometry(arch, { depth: TOMB_D, bevelEnabled: true, bevelThickness: 0.035, bevelSize: 0.03, bevelSegments: 3, curveSegments: 40 });
  geo.translate(0, 0.1, -TOMB_D / 2);
  mesh(geo, stoneMat, tombG, 'tomb');
  const base = mesh(new RoundedBoxGeometry(TOMB_W + 0.3, 0.12, TOMB_D + 0.34, 3, 0.03), stoneDark, tombG, 'tomb'); base.position.y = 0.06;
  // moss on the shoulders, and a mound with flowers in front
  const moss = col('#4d7c4a', { roughness: 1, clearcoat: 0 });
  [[-0.36, 0.86, 0.6], [-0.27, 1.06, 0.45], [0.4, 0.5, 0.5]].forEach(([x, y, s]) => { const m = mesh(new THREE.SphereGeometry(0.07, 12, 8), moss, tombG, 'tomb'); m.position.set(x, y, TOMB_D / 2 + 0.01); m.scale.set(s * 1.4, s, 0.35); });
  const mound = mesh(new THREE.SphereGeometry(1, 28, 14, 0, Math.PI * 2, 0, Math.PI / 2), col('#5a4535', { roughness: 1, clearcoat: 0 }), tombG, 'tomb');
  mound.scale.set(0.5, 0.11, 0.42); mound.position.set(0, 0.0, 0.62);
  const flower = (x, z, hex, h) => {
    const f = grp(tombG, x, 0.06, z);
    const stem = mesh(new THREE.CylinderGeometry(0.008, 0.01, h, 6), col('#16a34a', { roughness: 0.6 }), f, 'tomb'); stem.position.y = h / 2;
    const head = grp(f, 0, h, 0); head.rotation.x = -0.5;
    for (let i = 0; i < 5; i++) { const a = (i / 5) * Math.PI * 2; const p = mesh(new THREE.SphereGeometry(0.03, 12, 8), col(hex, { roughness: 0.5 }), head, 'tomb'); p.position.set(Math.cos(a) * 0.035, Math.sin(a) * 0.035, 0); p.scale.z = 0.5; }
    mesh(new THREE.SphereGeometry(0.022, 10, 8), col('#fde047'), head, 'tomb').position.z = 0.01;
    return f;
  };
  tomb.flowers = [flower(-0.2, 0.62, '#f9a8d4', 0.2), flower(0.06, 0.74, '#fef3c7', 0.16), flower(0.24, 0.58, '#c4b5fd', 0.22)];
  // the coin it loved, leaning on the stone
  const coin = buckMesh(0.09, 0.022, tombG, 'tomb'); coin.rotation.set(-0.35, 0, 0.1); coin.position.set(0.3, 0.2, TOMB_D / 2 + 0.06);
  // a candle
  const candle = mesh(new THREE.CylinderGeometry(0.035, 0.035, 0.16, 16), col('#f8fafc', { roughness: 0.6 }), tombG, 'tomb'); candle.position.set(-0.36, 0.2, TOMB_D / 2 + 0.12);
  tomb.flame = mesh(new THREE.SphereGeometry(0.025, 12, 8), glowMat('#fbbf24', 2.4), tombG); tomb.flame.position.set(-0.36, 0.31, TOMB_D / 2 + 0.12); tomb.flame.scale.set(1, 1.7, 1);
  tomb.flame.userData.noHit = true;
}
// The engraving, drawn again whenever the words change.
const tombCanvas = document.createElement('canvas'); tombCanvas.width = 512; tombCanvas.height = 680;
const tombTex = new THREE.CanvasTexture(tombCanvas); tombTex.colorSpace = THREE.SRGBColorSpace; tombTex.anisotropy = 4;
const engraving = mesh(new THREE.PlaneGeometry(TOMB_W * 0.86, TOMB_W * 0.86 * 680 / 512), new THREE.MeshStandardMaterial({ map: tombTex, transparent: true, roughness: 1, depthWrite: false }), tombG, 'tomb');
engraving.position.set(0, 0.1 + TOMB_H * 0.5, TOMB_D / 2 + 0.036); engraving.castShadow = false;
function wrapLines(x, text, maxW, maxLines) {
  const words = String(text || '').split(/\s+/).filter(Boolean), lines = [];
  let line = '';
  for (const w of words) { const next = line ? `${line} ${w}` : w; if (x.measureText(next).width > maxW && line) { lines.push(line); line = w; } else line = next; }
  if (line) lines.push(line);
  if (lines.length > maxLines) { lines.length = maxLines; lines[maxLines - 1] = lines[maxLines - 1].replace(/\s*\S*$/, '') + '…'; }
  return lines;
}
function drawTomb() {
  const x = tombCanvas.getContext('2d'), W = tombCanvas.width, H = tombCanvas.height, w = tomb.words;
  x.clearRect(0, 0, W, H);
  const rtl = /[֐-ࣿ]/.test(`${w.name}${w.epitaph}`);
  x.direction = rtl ? 'rtl' : 'ltr'; x.textAlign = 'center'; x.textBaseline = 'middle';
  // Chiselled: a light edge under a dark cut.
  const cut = (draw) => { x.save(); x.translate(0, 2.5); x.fillStyle = 'rgba(226,232,240,0.55)'; x.strokeStyle = 'rgba(226,232,240,0.55)'; draw(); x.restore(); x.fillStyle = '#262c36'; x.strokeStyle = '#262c36'; draw(); };
  const serif = 'Georgia, "Times New Roman", serif';
  x.font = `700 46px ${serif}`; cut(() => x.fillText('R.I.P.', W / 2, 92));
  // a little Stash Bot screen with X eyes
  cut(() => {
    x.lineWidth = 7; x.beginPath(); x.roundRect ? x.roundRect(W / 2 - 56, 136, 112, 76, 26) : x.rect(W / 2 - 56, 136, 112, 76); x.stroke();
    [[-22, 174], [22, 174]].forEach(([dx, cy]) => { x.beginPath(); x.moveTo(W / 2 + dx - 9, cy - 9); x.lineTo(W / 2 + dx + 9, cy + 9); x.moveTo(W / 2 + dx + 9, cy - 9); x.lineTo(W / 2 + dx - 9, cy + 9); x.stroke(); });
  });
  let size = 62; x.font = `800 ${size}px ${serif}`;
  while (x.measureText(w.name).width > W * 0.84 && size > 34) { size -= 2; x.font = `800 ${size}px ${serif}`; }
  cut(() => x.fillText(w.name, W / 2, 268));
  if (w.dates) { x.font = `700 32px ${serif}`; cut(() => x.fillText(w.dates, W / 2, 326)); }
  cut(() => { x.fillRect(W / 2 - 70, 364, 140, 4); });
  let es = 44; x.font = `italic 700 ${es}px ${serif}`;
  let lines = wrapLines(x, w.epitaph, W * 0.84, 4);
  while (lines.length > 3 && es > 32) { es -= 3; x.font = `italic 700 ${es}px ${serif}`; lines = wrapLines(x, w.epitaph, W * 0.84, 4); }
  lines.forEach((l, i) => cut(() => x.fillText(l, W / 2, 420 + i * (es + 10))));
  // a crack, like its screen
  x.strokeStyle = 'rgba(40,46,56,0.7)'; x.lineWidth = 3; x.beginPath(); x.moveTo(W * 0.86, 40); x.lineTo(W * 0.8, 96); x.lineTo(W * 0.85, 130); x.lineTo(W * 0.78, 190); x.stroke();
  tombTex.needsUpdate = true;
}
function setTomb(words) {
  if (!words || typeof words !== 'object') return;
  const clip = (v, n) => String(v ?? '').slice(0, n);
  tomb.words = { name: clip(words.name, 40) || 'Stash Bot', dates: clip(words.dates, 48), epitaph: clip(words.epitaph, 90) };
  drawTomb();
}
drawTomb();
tombG.visible = false; tombG.position.y = -TOMB_H * 1.2;

// The ghost: a see-through little Stash Bot with a halo.
const ghostG = grp(scene, 0.66, 1.2, 0.42);
const ghostMat = new THREE.MeshPhysicalMaterial({ color: '#f8fafc', roughness: 0.35, transparent: true, opacity: 0.6, emissive: new THREE.Color('#c7d2fe'), emissiveIntensity: 0.35, depthWrite: false, side: THREE.DoubleSide });
{
  const head = mesh(new RoundedBoxGeometry(0.42, 0.34, 0.3, 4, 0.12), ghostMat, ghostG, 'ghost'); head.castShadow = false;
  const sheetGeo = new THREE.CylinderGeometry(0.15, 0.22, 0.3, 28, 4, true);
  const pos = sheetGeo.attributes.position;
  for (let i = 0; i < pos.count; i++) { const y = pos.getY(i); if (y < -0.149) pos.setY(i, y + Math.sin(Math.atan2(pos.getZ(i), pos.getX(i)) * 6) * 0.03); }
  sheetGeo.computeVertexNormals();
  const sheet = mesh(sheetGeo, ghostMat, ghostG, 'ghost'); sheet.position.y = -0.27; sheet.castShadow = false;
  [-1, 1].forEach((sd) => { const a = mesh(new THREE.SphereGeometry(0.05, 12, 8), ghostMat, ghostG, 'ghost'); a.position.set(sd * 0.23, -0.2, 0); a.castShadow = false; });
  const face = canvasTex(256, 192, (x, W, H) => {
    x.fillStyle = 'rgba(15,23,42,0.85)';
    [[W * 0.33, H * 0.42], [W * 0.67, H * 0.42]].forEach(([cx, cy]) => { x.beginPath(); x.ellipse(cx, cy, 22, 30, 0, 0, 7); x.fill(); });
    x.beginPath(); x.ellipse(W / 2, H * 0.74, 14, 18, 0, 0, 7); x.fill();
    x.fillStyle = 'rgba(244,114,182,0.45)'; [[W * 0.2, H * 0.62], [W * 0.8, H * 0.62]].forEach(([cx, cy]) => { x.beginPath(); x.ellipse(cx, cy, 20, 11, 0, 0, 7); x.fill(); });
  });
  const facePlane = mesh(new THREE.PlaneGeometry(0.34, 0.255), new THREE.MeshBasicMaterial({ map: face, transparent: true, depthWrite: false }), ghostG, 'ghost');
  facePlane.position.z = 0.156; facePlane.castShadow = false;
  const halo = mesh(new THREE.TorusGeometry(0.12, 0.014, 10, 40), glowMat('#fde68a', 1.8), ghostG); halo.rotation.x = Math.PI / 2 - 0.25; halo.position.y = 0.27; halo.userData.noHit = true;
}
ghostG.visible = false;

function ghostBoo() {
  tomb.boo = 1;
  tone(180, 0.35, { type: 'sawtooth', vol: 0.05, slide: 0.75 }); tone(140, 0.25, { type: 'square', vol: 0.025, delay: 0.05, slide: 0.8 }); // a raspberry
  ghostG.getWorldPosition(tmpV);
  for (let i = 0; i < 4; i++) emit('heart', tmpV.clone().add(new THREE.Vector3(rand(-0.3, 0.3), rand(0, 0.3), 0.3)), { v: new THREE.Vector3(rand(-0.2, 0.2), rand(0.5, 0.9), 0.1), size: rand(0.08, 0.13), life: 1.2, wob: 0.4 });
}
// A tap on the stone or the ghost (checked before Stash Bot itself, who is gone).
function tombTap() {
  if (!tombG.visible || tomb.k < 0.6) return false;
  const hits = ray.intersectObjects([tombG, ghostG], true).filter((h) => !h.object.userData.noHit && visibleChain(h.object));
  if (!hits.length) return false;
  const part = hits[0].object.userData.part === 'ghost' ? 'ghost' : 'tomb';
  emitHost('tap', { part });
  if (part === 'ghost') ghostBoo();
  else { tomb.wobble = 1; tone(220, 0.4, { vol: 0.05, slide: 0.8 }); }
  return true;
}
function updateTomb(dt, t) {
  const dead = state.life === 'dead';
  if (dead && anim.deadAt === -10 && tomb.k === 0) { tomb.k = 1; tomb.puffed = true; } // opened already gone: no animation
  const rising = dead && t - anim.deadAt > 2.6;
  tomb.k = rising ? Math.min(1, tomb.k + dt / 1.7) : dead ? tomb.k : Math.max(0, tomb.k - dt / 0.6);
  if (!dead) tomb.puffed = false;
  // Stash Bot fades away as the stone comes up.
  const gone = smooth(tomb.k / 0.35);
  if (gone > 0.5 && !tomb.puffed) {
    tomb.puffed = true; SFX.puff();
    for (let i = 0; i < 14; i++) emit('glow', new THREE.Vector3(rand(-0.5, 0.5), rand(0.2, 1.4), rand(-0.3, 0.4)), { v: new THREE.Vector3(rand(-0.4, 0.4), rand(0.2, 0.8), rand(-0.1, 0.3)), size: rand(0.12, 0.26), grow: 1.8, life: rand(0.8, 1.4), color: 0xe2e8f0 });
  }
  if (gone > 0) { root.scale.multiplyScalar(Math.max(0.001, 1 - gone)); blob.scale.multiplyScalar(Math.max(0.001, 1 - gone)); }
  root.visible = gone < 0.995;
  tombG.visible = tomb.k > 0.001;
  if (tombG.visible) {
    const k = tomb.k, back = 1 + 2.2 * Math.pow(k - 1, 3) + 1.2 * Math.pow(k - 1, 2); // ease out, a little overshoot
    tombG.position.y = -TOMB_H * 1.2 * (1 - clamp(back, 0, 1.06));
    tomb.wobble = Math.max(0, tomb.wobble - dt * 1.6);
    tombG.rotation.z = Math.sin(t * 22) * 0.02 * tomb.wobble;
    tomb.flowers.forEach((f, i) => { f.rotation.z = Math.sin(t * 1.3 + i * 1.7) * 0.08 + Math.sin(t * 18) * 0.15 * tomb.wobble; });
    tomb.flame.scale.set(1 + Math.sin(t * 13) * 0.12, 1.7 + Math.sin(t * 9.3) * 0.3, 1);
  }
  const g = smooth((tomb.k - 0.75) / 0.25);
  ghostG.visible = g > 0.01;
  if (ghostG.visible) {
    tomb.boo = Math.max(0, tomb.boo - dt * 1.3);
    ghostG.position.set(0.66 + Math.sin(t * 0.7) * 0.06, 1.02 + 0.2 * g + Math.sin(t * 1.7) * 0.06 + tomb.boo * 0.12, 0.42);
    ghostG.rotation.set(0, (reduceMotion ? 0 : Math.sin(t * 0.9) * 0.35) + tomb.boo * Math.PI * 2, Math.sin(t * 1.7 + 1) * 0.08);
    ghostG.scale.setScalar(0.92 + 0.08 * Math.sin(t * 2.4) + tomb.boo * 0.2);
    ghostMat.opacity = 0.6 * g;
  }
}

function botTalk(o) {
  if (!isAlive() || inBed() || reduceMotion && !soundOn) return;
  const n = clamp(Math.round(Number(o && o.n) || 5), 2, 14), pitch = clamp(Number(o && o.pitch) || 1, 0.6, 1.6);
  const was = state.face;
  for (let i = 0; i < n; i++) {
    setTimeout(() => {
      if (!isAlive()) return;
      tone(420 * pitch * rand(0.85, 1.3), 0.075, { type: 'triangle', vol: 0.045, slide: rand(0.8, 1.35) });
      anim.idleFace = i % 2 ? 'big' : was; anim.idleFaceT = 0.13;
      if (!reduceMotion) anim.bounceV += 0.12;
    }, i * 115);
  }
}

/* =====================================================================
   Sequences (batch 1 of docs/design/stash-bot-animation-plan-2026-11-03.md): care and conversion,
   logging moments, the Baby and Kid repertoire and item signature moves. Each one is an ACTIONS
   entry with `seq`, played through play(), the one coordinator, so only one full-body action runs at
   a time. Priority (plan section 4): care 4 > the user's own play 3 > a confirmed outcome 2 > ambient 1.
   A higher one cuts a lower one at its next safe point (`lock` says when it may not be cut); an equal
   or lower one waits in a small queue (two at most, ten seconds at most, deduped by id). Off, dead and
   asleep block play (care sequences end bedtime first; the replug is the only thing that runs off).
   Reduced motion holds still key poses (`keys`) with the same outcome. No words or numbers are drawn.
   The page decides everything (battery counts, power, what happened); the scene only shows it.

   host → scene
     {type:'power', on:false, quiet?}   switched off: unplugged, the cable loose on the floor, slumped,
                                        its lights dark. quiet: already off when the screen opens.
     {type:'power', on:true, quiet?}    plugged back in (plays 'replug' unless quiet). Send only once
                                        access is confirmed; never while a purchase is pending.
     {type:'rack', filled:0..3, on?}    the spare-battery rack beside the bot (on:false hides it).
     {type:'invites', on}               now and then, when you're just looking, it offers a game
     {type:'fx', name, id?, ...}        one of:
        lastChance                      takes a spare out of the rack and looks at you (empty rack: looks
                                        at the rack, then you). Puts it back.
        spareInsert                     takes a spare, opens its chest hatch, clicks it in, lights fill.
                                        Send the new rack count afterwards.
        replug                          the same as {type:'power', on:true}
        paperPlane                      reads a receipt, folds it into a plane and throws it in the bin
        catch, batch?                   catches something dropped in, thumbs up. batch:true for an
                                        import: one bigger catch, never one per item
        peekaboo                        hands over its eyes; a tap (or 'respond') reveals
        firstSteps                      Baby: wobbly steps, sits down with a bump (older: a walk)
        ballBonk                        Baby: a ball bonks it gently, it giggles (older: throwBall)
        highFive, familiar?             offers a palm; a tap (or 'respond') in the window is the high five.
                                        Ignored: the hand comes down, no sadness. familiar: the learned one
        throwBall, dir?                 you throw it a ball: it catches and throws it back (Baby: ballBonk).
                                        An upward swipe on the stage does the same.
        growUp                          looks at its new hands and feet, then tries a move (also plays by
                                        itself when a Baby grows into a Kid, unless the status says growUp:false)
        signature, item?                the worn item's own move (guitar strum, skateboard ollie, wings
                                        flutter-hop, cape hero pose, headphones head-bop, trophy raise).
                                        Also plays when one is put on (look with slot; signature:false skips)
                                        and now and then on its own while worn.
        respond                         the accessible stand-in for the tap a high five or peekaboo waits for
   scene → host
     {type:'sequenceDone', name, id, completed, reason?}   always, once per request: reason is one of
        dead | off | asleep | battery | widget | busy | needs | unknown | interrupted | expired |
        dropped | coalesced | duplicate (ambient ones started by the scene itself send nothing)
     {type:'invite', name, open}        a response window opened or closed (show an accessible button)
     {type:'throw', dir}                an upward swipe on the stage threw the ball
     {type:'rally', n}                  you sent the ball back, n times so far this game
     {type:'combo', name, n}            a high five or a rally reached its big finish
   ===================================================================== */
let playInvites = false; // the host's room layout: now and then it asks you to play
const SEQ_PRIO = { care: 4, user: 3, outcome: 2, ambient: 1 };
const SIGNATURE = { guitar: 'strum', skateboard: 'ollie', wings: 'flutter', cape: 'hero', headphones: 'bop', trophy: 'trophyRaise' };
const SIG_SLOT = { guitar: 'back', skateboard: 'back', wings: 'back', cape: 'back', headphones: 'hat', trophy: 'hand' };
const seqQueue = [];
const power = { off: false, lit: 1 };
const care = { filled: 0, rackOn: false, taken: 0, rackK: 0, cableK: 0, panelK: 0, plug: 'rest', pips: 0 };
const k01 = (s, a, b) => smooth((s - a) / (b - a));
const fxOk = () => !reduceMotion;
const isSeq = (name) => !!(name && ACTIONS[name] && ACTIONS[name].seq);
const curSeq = () => (isSeq(act.name) ? ACTIONS[act.name] : null);
function seqDone(name, o, completed, reason) {
  if (o && o.ambient) return;
  emitHost('sequenceDone', { name, id: String((o && o.id) ?? ''), completed: !!completed, ...(reason ? { reason } : {}) });
}
function seqBlocked(def) {
  if (!isAlive()) return 'dead';
  if (power.off && !def.offOk) return 'off';
  if (inBed() && !def.care) return 'asleep';
  if (widget.on || art.busy) return 'widget';
  if (sizeReveal) return 'busy';
  if (state.life !== 'ok' && !def.care) return 'battery';
  if (def.needs && !def.needs()) return 'needs';
  return null;
}
// The one way in: lifecycle first, then priority (cut at a safe point, or wait in the queue).
function play(name, o = {}) {
  let def = ACTIONS[name];
  if (def && def.alt) { const alt = def.alt(); if (alt && alt !== name) { if (!ACTIONS[alt].seq) return playPlain(alt, name, o); name = alt; def = ACTIONS[alt]; } }
  if (!def || !def.seq) { seqDone(name, o, false, 'unknown'); return false; }
  const block = seqBlocked(def);
  if (block) { seqDone(name, o, false, block); return false; }
  if (o.id && (act.seqId === String(o.id) || seqQueue.some((q) => String(q.o.id) === String(o.id)))) { seqDone(name, o, false, 'duplicate'); return false; }
  if (def.coalesce) { // a batch of logs is one catch, never one per item
    const q = seqQueue.find((x) => x.name === name);
    if (q || act.name === name) { if (q) q.o.batch = true; else act.more = true; seqDone(name, o, false, 'coalesced'); return false; }
  }
  const prio = o.ambient ? SEQ_PRIO.ambient : def.prio;
  if (act.name && act.name !== 'sleep') {
    const cur = ACTIONS[act.name], curPrio = act.prio ?? 1;
    if (prio <= curPrio || (cur.lock && cur.lock(act.t))) {
      if (o.ambient) return false;
      seqQueue.push({ name, o, prio, at: anim.t });
      while (seqQueue.length > 2) { let lo = 0; seqQueue.forEach((x, i) => { if (x.prio < seqQueue[lo].prio) lo = i; }); const [d] = seqQueue.splice(lo, 1); seqDone(d.name, d.o, false, 'dropped'); }
      return true;
    }
  }
  return beginSeq(name, o, prio);
}
function playPlain(name, asked, o) { // an older stage's equivalent is an existing action (firstSteps for a Kid is a walk)
  const block = seqBlocked({});
  if (block) { seqDone(asked, o, false, block); return false; }
  if (!startAction(name, true)) { seqDone(asked, o, false, 'busy'); return false; }
  act.prio = SEQ_PRIO.user; act.seqName = asked; act.seqId = String(o.id ?? ''); act.opts = o;
  return true;
}
function beginSeq(name, o, prio) {
  const def = ACTIONS[name];
  if (inBed()) { markWoken(); endAction(true); emitHost('bedtime', { asleep: false, wokeAt }); } // only care gets here asleep: you acted, so up it gets
  if (!startAction(name, true)) { seqDone(name, o, false, 'busy'); return false; }
  act.prio = prio; act.seqName = name; act.seqId = String(o.id ?? ''); act.opts = o; act.rm = reduceMotion;
  if (def.setup) def.setup(o);
  if (!o.ambient) track('stash_pet_sequence', { name });
  return true;
}
// Reduced motion: hold still key poses, one after another (seconds), with the same outcome.
function seqTime(def) {
  if (!act.rm || def.live) return act.t;
  const keys = typeof def.keys === 'function' ? def.keys() : def.keys || [act.dur * 0.9];
  let s = keys[0];
  for (const k of keys) if (act.t >= k - keys[0]) s = k;
  return s;
}
function defSeq(name, cfg) {
  ACTIONS[name] = {
    seq: true, care: !!cfg.care, baby: cfg.baby !== false, offOk: !!cfg.offOk, prio: SEQ_PRIO[cfg.prio || 'outcome'],
    dur: cfg.dur, keys: cfg.keys, lock: cfg.lock, needs: cfg.needs, alt: cfg.alt, coalesce: !!cfg.coalesce, respond: !!cfg.respond,
    setup: (o) => { Object.keys(act).forEach((k) => { if (/^w[A-Z]/.test(k)) act[k] = 0; }); act.ls = undefined; act.tl = undefined; act.pulse = null; act.bonked = null; act.hang = null; act.turn = 0; if (cfg.setup) cfg.setup(o); },
    live: !!cfg.live,
    pose: (u, p, t) => {
      act.headY = 0;
      cfg.seq(seqTime(ACTIONS[name]), p, t, stageOf() === 'baby');
      // the head follows the eyes, a beat behind, so it reads as looking at things
      const dt = clamp(anim.t - (act.tl ?? anim.t), 0, 0.05); act.tl = anim.t;
      act.turn = (act.turn || 0) + (clamp(anim.lookTarget.x, -1, 1) * 0.34 - (act.turn || 0)) * (1 - Math.exp(-7.5 * dt)); if (!act.rm && !power.off) act.headY += act.turn;
    },
    cleanup: () => { if (cfg.cleanup) cfg.cleanup(); seqCleanup(); },
  };
}
// Props and pose left behind by any sequence are put away, however it ended.
function seqCleanup() {
  if (act.inviteOpen) { act.inviteOpen = false; emitHost('invite', { name: act.seqName, open: false }); }
  flights.length = 0;
  [paper, spare, ball].forEach((o) => { o.visible = false; if (o.parent !== careProps) careProps.add(o); });
  board.visible = false; capeWind = 0; care.panelK = 0; care.pips = 0; act.lit = undefined;
  babyFeet.children.forEach((f) => { f.position.y = 0.07; });
  if (anim.kit) return;
  applyLook(); // the worn things (a skateboard under the feet goes back on the back)
}

/* ---- care props: a world group (not the bot's, so a step never drags them along), at the bot's scale ---- */
const careProps = grp(scene);
const RACK_AT = new THREE.Vector3(1.0, 0, 0.12), SOCKET_AT = new THREE.Vector3(0.95, 0, -0.55), PLUG_REST = new THREE.Vector3(0.72, 0.02, 0.42);
const rack = buildBatteryRack(); careProps.add(rack); rack.position.copy(RACK_AT); rack.rotation.y = -0.5; rack.visible = false;
const wallSocket = buildWallSocket(); careProps.add(wallSocket); wallSocket.position.copy(SOCKET_AT); wallSocket.rotation.y = -0.75; wallSocket.visible = false;
const cable = buildPowerCable(); careProps.add(cable); cable.visible = false;
const spare = buildSpareBattery(); careProps.add(spare); spare.visible = false;
const paper = buildPaperPlane(); careProps.add(paper); paper.visible = false;
const ball = buildBall(); careProps.add(ball); ball.visible = false;
[rack, wallSocket, cable, spare, paper, ball].forEach((o) => o.traverse((c) => { c.userData.noHit = true; }));
const bundle = grp(paper); // a batch of logs: two more sheets behind the first
[[-0.02, 0.012, -0.012, 0.12], [0.022, -0.01, -0.024, -0.1]].forEach(([x, y, z, r]) => { const s = buildPaperPlane(); s.position.set(x, y, z); s.rotation.z = r; s.userData.setFold(0); bundle.add(s); });
bundle.visible = false;
// the power port on the bot's right side (the plug goes in here), and the chest battery hatch
const port = mesh(new RoundedBoxGeometry(0.03, 0.075, 0.075, 2, 0.012), M.dark, bodyG, 'body'); port.visible = false;
const portBaby = mesh(new RoundedBoxGeometry(0.03, 0.07, 0.07, 2, 0.012), M.dark, headG, 'head'); portBaby.position.set(0.53, -0.2, 0.12); portBaby.rotation.y = 0.3; portBaby.visible = false;
const chestPanel = buildChestPanel(); bodyG.add(chestPanel); chestPanel.visible = false;
chestPanel.traverse((c) => { if (c.isMesh) c.userData.part = 'body'; });
const panelSocket = chestPanel.getObjectByName('socket');
const panelC = new THREE.Box3().setFromObject(chestPanel).getCenter(new THREE.Vector3()); // its middle, in its own space
// a skateboard to ride (the worn one's deck, put under the feet for the ollie)
const board = grp(root); board.visible = false;
let boardDeck = null;
const outletAt = new THREE.Vector3(), plugAt = new THREE.Vector3(), plugDir = new THREE.Vector3(), handAt = new THREE.Vector3(), tmpS = new THREE.Vector3();
// Where the plug end goes: lying on the floor, in the bot's hand, or in its port.
function portWorld(out) {
  const baby = stageOf() === 'baby', p = baby ? portBaby : port;
  p.updateWorldMatrix(true, false);
  return p.localToWorld(out.set(baby ? 0.03 : 0.02, 0, 0));
}

/* ---- flights: something thrown, dropped or handed over, in world space ---- */
const flights = [];
const flTo = new THREE.Vector3(), flPrev = new THREE.Vector3(); // a flight's own scratch (its target may come back in tmpS)
function fly(obj, from, to, dur, o = {}) {
  scene.attach(obj); obj.visible = true;
  const f = { obj, from: from.clone(), to: typeof to === 'function' ? to : () => to, dur, t: 0, arc: o.arc ?? 0.3, spin: o.spin || 0, face: !!o.face, shrink: !!o.shrink, scale: o.scale ?? anim.scale, end: o.end };
  flights.push(f); return f;
}
function updateFlights(dt) {
  for (let i = flights.length - 1; i >= 0; i--) {
    const f = flights[i]; f.t = Math.min(1, f.t + dt / f.dur);
    const k = f.t, to = flTo.copy(f.to()), prev = flPrev.copy(f.obj.position);
    f.obj.position.lerpVectors(f.from, to, k); f.obj.position.y += Math.sin(k * Math.PI) * f.arc * anim.scale;
    f.obj.scale.setScalar(Math.max(0.001, f.scale * (f.shrink ? 1 - 0.85 * k * k : 1)));
    if (f.spin) { f.obj.rotation.x += f.spin * dt; f.obj.rotation.z += f.spin * 0.6 * dt; }
    if (f.face && k > 0.02) { const d = prev.sub(f.obj.position).negate(); if (d.lengthSq() > 1e-9) f.obj.lookAt(tmpV.copy(f.obj.position).add(d)); }
    if (k >= 1) { flights.splice(i, 1); if (f.end) f.end(f); }
  }
}
// Hold something in the free (right) hand: snap it into the pinch, one way up.
function holdRight(obj, grip = 'pinch') { armR.holdFix.add(obj); obj.position.set(0, 0, 0); obj.rotation.set(0, 0, 0); obj.scale.setScalar(1); obj.visible = true; setGrip(armR, grip); }
const lookAtWorld = (w) => { // eyes (and the face) towards a point in the world
  tmpV.copy(w); headG.parent.worldToLocal(tmpV); const d = tmpV.sub(headG.position);
  anim.lookTarget.set(clamp(d.x * 1.6, -1, 1), clamp(d.y * 1.3, -1, 1)); anim.lastPointer = anim.t;
};
const lookAtYou = () => { anim.lookTarget.set(0.05, 0.08); anim.lastPointer = anim.t; };
function rackSlotWorld(i, out) { const s = rack.getObjectByName('slot' + clamp(i, 0, 2)); const b = s.userData.battery || s; b.updateWorldMatrix(true, false); return b.getWorldPosition(out); } // the top of the battery standing in that slot
const rackShown = () => clamp(care.filled - care.taken, 0, 3);
const sfxClick = () => { tone(1900, 0.03, { type: 'square', vol: 0.04 }); tone(240, 0.08, { type: 'sine', vol: 0.08, delay: 0.02, slide: 0.7 }); };
const sfxClap = () => { tone(2400, 0.04, { type: 'square', vol: 0.05 }); tone(700, 0.08, { type: 'triangle', vol: 0.06, slide: 0.6 }); };

/* ---- the per-frame part: power light, props, queue ---- */
function seqTick(dt, t) {
  const alive = isAlive(), cur = curSeq();
  if (cur && (widget.on || !alive)) endAction(true); // a card only plays its own reactions; gone, nothing plays
  // switched off: the light goes out (a care sequence drives it while it plays)
  const litWant = act.lit !== undefined ? act.lit : power.off ? 0 : 1;
  power.lit = reduceMotion ? litWant : damp(power.lit, litWant, 3.2, dt);
  if (power.off && !act.name && alive) { // the slump: sitting on the floor, head down
    if (stageOf() === 'baby') act.bob = -0.02; else if (offSeated()) { act.bob = OFF_BOB; act.legX = -1.35; } else act.bob = -0.03;
  }
  // the queue: the next one starts when nothing plays, or cuts in at the running one's safe point
  for (let i = seqQueue.length - 1; i >= 0; i--) if (t - seqQueue[i].at > 10) { const [d] = seqQueue.splice(i, 1); seqDone(d.name, d.o, false, 'expired'); }
  if (seqQueue.length) {
    let best = 0; seqQueue.forEach((x, i) => { if (x.prio > seqQueue[best].prio) best = i; });
    const q = seqQueue[best], running = act.name ? ACTIONS[act.name] : null;
    const free = !act.name || (q.prio > (act.prio ?? 1) && !(running.lock && running.lock(act.t)) && act.name !== 'sleep');
    if (free) { seqQueue.splice(best, 1); const block = seqBlocked(ACTIONS[q.name]); if (block) seqDone(q.name, q.o, false, block); else { if (act.name) endAction(true); beginSeq(q.name, q.o, q.prio); } }
  }
  // the rack pops up out of the floor, the socket and cable with the switched-off state
  const rackWant = alive && care.rackOn && !widget.on ? 1 : 0, cableWant = alive && !widget.on && (power.off || act.cable) ? 1 : 0;
  care.rackK = reduceMotion ? rackWant : clamp(care.rackK + (rackWant ? dt * 2.6 : -dt * 3), 0, 1);
  care.cableK = reduceMotion ? cableWant : clamp(care.cableK + (cableWant ? dt * 2.6 : -dt * 2), 0, 1);
  const pop = (k) => (k >= 1 ? 1 : Math.max(0.001, 1 + 2.2 * Math.pow(k - 1, 3) + 1.2 * Math.pow(k - 1, 2)));
  careProps.scale.setScalar(anim.scale); careProps.visible = alive && tomb.k < 0.05;
  rack.visible = care.rackK > 0.01; rack.scale.set(1, pop(care.rackK), 1);
  if (rack.visible) rack.userData.setFilled(rackShown());
  wallSocket.visible = cable.visible = care.cableK > 0.01; wallSocket.scale.set(1, pop(care.cableK), 1);
  port.visible = portBaby.visible = false;
  if (cable.visible) {
    const baby = stageOf() === 'baby';
    (baby ? portBaby : port).visible = true;
    if (!baby) { const sw = shirt.visible ? shirt.scale.x : 1; port.position.set(BODY[0] * sw + 0.012, 0.34, -0.1); port.scale.set(1 / bodyG.scale.x, 1 / bodyG.scale.y, 1 / bodyG.scale.z); }
    const o = wallSocket.getObjectByName('outlet') || wallSocket;
    careProps.updateWorldMatrix(true, true); o.updateWorldMatrix(true, false);
    careProps.worldToLocal(o.localToWorld(outletAt.set(0, 0, 0)));
    if (care.plug === 'hand') { armR.holdFix.updateWorldMatrix(true, false); armR.holdFix.getWorldPosition(plugAt); }
    else if (care.plug === 'port') portWorld(plugAt);
    else if (care.plug === 'fly') plugAt.copy(care.plugFly);
    else { plugAt.copy(PLUG_REST).multiplyScalar(anim.scale); care.wiggle = Math.max(0, (care.wiggle || 0) - dt * 2.5); if (care.wiggle && !reduceMotion) plugAt.y += Math.abs(Math.sin(t * 30)) * 0.03 * care.wiggle; }
    if (care.plug !== 'rest') careProps.worldToLocal(plugAt);
    let dir = null;
    if (care.plug === 'port') { // prongs into the port, so the plug's back sits one plug length out (careProps has no turn, only the bot's scale)
      const pp = stageOf() === 'baby' ? portBaby : port; pp.updateWorldMatrix(true, false);
      dir = plugDir.set(-1, 0, 0).transformDirection(pp.matrixWorld);
      plugAt.addScaledVector(dir, -(cable.getObjectByName('plug')?.userData.length ?? 0.145));
    }
    plugAt.y = Math.max(0.02, plugAt.y);
    cable.userData.setEnds(outletAt, plugAt, care.plug === 'rest' ? 0.6 : 0.35, dir || undefined);
    if (wallSocket.userData.setOn) wallSocket.userData.setOn(care.plug === 'port');
  }
  // the chest hatch (Kid and up): over a top or a round tummy it keeps its own shape and sits on the front
  chestPanel.visible = care.panelK > 0.01 && stageOf() !== 'baby';
  if (chestPanel.visible) {
    const s = bodyG.scale, extra = shirt.visible ? BODY[2] * (shirt.scale.z - 1) + 0.006 : 0, k = care.panelK;
    chestPanel.scale.set(k / s.x, k / s.y, k / s.z);
    // the panel's middle stays on the body's front (CHEST_PANEL_AT, plus a top's thickness), keeping its own shape
    chestPanel.position.set(CHEST_PANEL_AT.x + panelC.x * (1 - k / s.x), CHEST_PANEL_AT.y + panelC.y * (1 - k / s.y), CHEST_PANEL_AT.z + extra + panelC.z * (1 - k / s.z));
    const ud = chestPanel.userData; if (ud.setLevel) ud.setLevel(care.pips / 3); if (ud.setLight) ud.setLight(power.lit > 0.5 ? effectiveLed() : null); // it covers the chest light: its lens is the light now
  }
  if (stageOf() !== 'baby') chest.visible = stageOf() === 'grown' && !shirt.visible && !chestPanel.visible;
}
// After the pose, the clothes and the arms are final: things in flight and in the hands, wings and the board.
function seqLate(dt, t) {
  updateFlights(dt);
  const n = act.name;
  if (n === 'ollie' && board.visible) board.position.set(0, -root.position.y / root.scale.y - (board.userData.minY ?? -0.05) + (act.boardLift || 0) / root.scale.y, 0.03); // wheels on the floor, up with the feet in the pop
  if (n === 'flutter' && act.flap) { const w = built.get('wings'); if (w && w.visible) { const f = 0.28 + Math.sin(t * 16) * 0.3 * act.flap; w.children.filter((c) => c.isGroup).forEach((pv, i) => { pv.rotation.y = i ? -f : f; }); } }
}

/* ---- care: switched off (unplugged), back on (replug), the rack, last chance, a spare ---- */
const tipBack = (x) => (state.wear.back && stageOf() !== 'baby' ? x * 0.3 : x); // with something on its back the head tips back less, so it never lands on it
// Sitting slumped on the floor; standing slumped instead when a guitar hangs low or the hand holds something (no room for the legs).
const OFF_BOB = -0.09; // sitting on the floor: the feet stay on top of it
const offSeated = () => stageOf() !== 'baby' && state.wear.back !== 'guitar' && !state._held;
const OFF_ARMS = { lz: -0.3, lx: -0.25, lez: 0.3, lex: -0.4, rz: 0.3, rx: -0.25, rez: -0.3, rex: -0.4 };
function offPose(p) { // hands in the lap, head down: a robot with its power out, not asleep (no bed) and not gone (no stone)
  const baby = stageOf() === 'baby';
  const cradled = state._held && GRIPS[state._held] && GRIPS[state._held].type === 'cradle';
  mixPose(p, freeArms(OFF_ARMS), 1); p.lean = 0; p.headX = baby ? 0.32 : cradled ? 0.2 : 0.2; p.headZ = baby ? 0.22 : 0.17;
}
function setPower(on, quiet) {
  const was = power.off; power.off = !on;
  if (!was === on) { if (quiet) power.lit = on ? 1 : 0; return; }
  if (!on) {
    seqQueue.splice(0).forEach((d) => seqDone(d.name, d.o, false, 'off'));
    if (act.name) endAction(true);
    care.plug = 'rest';
    if (quiet || !isAlive()) { power.lit = 0; care.cableK = 1; updateA11y(); return; }
    beginSeq('unplug', { ambient: true }, SEQ_PRIO.care + 1);
  } else {
    if (quiet || !isAlive()) { power.lit = 1; care.plug = 'rest'; updateA11y(); return; }
    power.off = true; // the replug switches it on at the click
    if (!play('replug', { id: 'power-on' }) && !seqQueue.some((q) => q.name === 'replug')) { power.off = false; power.lit = 1; } // nothing to show it with (a card, say): just on
  }
  updateA11y();
}
defSeq('unplug', {
  care: true, offOk: true, prio: 'care', dur: 3.4, keys: [3.3],
  setup: () => { care.plug = 'port'; care.cableK = reduceMotion ? 1 : 0; act.cable = true; },
  seq: (s, p, t, baby) => {
    act.cable = true;
    if (s < 0.6) { act.face = 'sleepy'; lookAtYou(); }
    if (act.once('out', s >= 0.6)) { // the plug comes out and drops to the floor
      if (act.rm) care.plug = 'rest';
      else { care.plug = 'fly'; care.plugFly = portWorld(new THREE.Vector3()); const from = care.plugFly.clone(); const to = PLUG_REST.clone().multiplyScalar(anim.scale);
        const dummy = new THREE.Object3D(); scene.add(dummy); fly(dummy, from, to, 0.5, { arc: 0.12, end: () => { scene.remove(dummy); care.plug = 'rest'; SFX.thud(); } }); care.plugDummy = dummy; }
      SFX.off();
    }
    if (care.plug === 'fly' && care.plugDummy) care.plugFly.copy(care.plugDummy.position);
    const fade = act.rm ? 1 : k01(s, 0.8, 2.0), slump = act.rm ? 1 : k01(s, 1.0, 2.8);
    act.lit = 1 - fade; act.faceGlow = 1 - fade; act.faceCol = mixHex(ledHex(), '#0b1220', fade);
    if (fade < 0.95) act.face = s < 1.4 ? 'sleepy' : 'calm'; else act.face = 'dark';
    const q = {}; offPose(q); mixPose(p, q, slump);
    if (offSeated()) { act.bob = OFF_BOB * slump; act.legX = -1.35 * slump; } else act.bob = (baby ? -0.02 : -0.03) * slump;
  },
  cleanup: () => { if (care.plugDummy) { scene.remove(care.plugDummy); care.plugDummy = null; } if (care.plug === 'fly') care.plug = 'rest'; act.cable = false; },
});
// Back on: picks up the plug, plugs in, powers up, stretches and knows you.
defSeq('replug', {
  care: true, offOk: true, prio: 'care', dur: 8.8, keys: [1.0, 4.2, 6.5, 8.4], needs: () => power.off,
  setup: () => { act.dur = stageOf() === 'baby' ? 6.4 : 8.8; act.cable = true; },
  lock: (s) => s > 1.6 && s < 6.2,
  seq: (s, p, t, baby) => {
    act.cable = true;
    const q = {}; offPose(q);
    if (baby) {
      // no hands: it wiggles awake, hops to the plug and the plug hops into its side
      const up = k01(s, 2.6, 3.4);
      mixPose(p, q, 1 - up);
      act.bob = -0.02 * (1 - up);
      if (s > 1.0 && s < 2.6) { p.headZ += Math.sin(t * 9) * 0.05 * k01(s, 1.0, 1.4); lookAtWorld(tmpV.copy(PLUG_REST).multiplyScalar(anim.scale)); }
      if (act.once('hop', s >= 2.2)) { if (fxOk()) anim.bounceV += 0.9; SFX.step(); }
      if (act.once('in', s >= 2.6)) {
        if (act.rm) care.plug = 'port';
        else { care.plug = 'fly'; care.plugFly = PLUG_REST.clone().multiplyScalar(anim.scale); const dummy = new THREE.Object3D(); scene.add(dummy); care.plugDummy = dummy; fly(dummy, care.plugFly, () => portWorld(tmpS), 0.5, { arc: 0.35, end: () => { scene.remove(dummy); care.plugDummy = null; care.plug = 'port'; } }); }
      }
      if (care.plug === 'fly' && care.plugDummy) care.plugFly.copy(care.plugDummy.position);
      if (act.once('click', s >= 3.1)) { sfxClick(); power.off = false; }
      act.lit = s < 3.1 ? 0 : k01(s, 3.1, 4.4);
      act.face = s < 1.0 ? 'dark' : s < 3.1 ? 'dark' : s < 4.4 ? 'powerup' : 'sunny'; act.progress = k01(s, 3.1, 4.4); act.faceGlow = s < 3.1 ? 0 : 1.1;
      if (act.once('up', s >= 4.4)) { SFX.boot(); if (fxOk()) { anim.bounceV += 1.2; burst('star', 10); } care.plug = 'rest'; act.cableGone = true; }
      if (act.cableGone) act.cable = s < 4.6;
      if (s > 4.6) lookAtYou();
      return;
    }
    // Kid and up: sitting slumped, lifts its head, reaches down for the plug, stands, plugs into its side
    const look = k01(s, 0.8, 1.5), reach = k01(s, 1.6, 2.5) * (1 - k01(s, 2.7, 3.4)), stand = k01(s, 2.7, 3.6), toPort = k01(s, 3.0, 3.8) * (1 - k01(s, 4.3, 4.9));
    mixPose(p, q, 1 - stand);
    p.headX -= 0.3 * look * (1 - stand);
    const sat = offSeated() ? 1 : 0; act.bob = (sat ? OFF_BOB : -0.03) * (1 - stand) - 0.04 * reach; act.legX = -1.35 * sat * (1 - stand);
    mixPose(p, { rz: 0.62, rx: -0.75, rez: -0.15, rex: -0.35, headX: 0.32, lean: -0.06 }, reach); // down to the floor on its right
    mixPose(p, { rz: 0.42, rx: 0.12, rez: -1.05, rex: -0.7, headZ: -0.06 }, toPort); // the hand at its right side
    if (s > 0.8 && s < 2.7) lookAtWorld(tmpV.copy(PLUG_REST).multiplyScalar(anim.scale));
    if (act.once('grab', s >= 2.45)) { care.plug = 'hand'; setGrip(armR, 'pinch'); SFX.pick(); }
    if (act.once('in', s >= 4.0)) { care.plug = 'port'; setGrip(armR, 'open'); sfxClick(); power.off = false; }
    act.lit = s < 4.0 ? 0 : k01(s, 4.0, 5.6);
    act.progress = k01(s, 4.0, 5.6); act.faceGlow = s < 4.0 ? 0 : 1.1;
    if (act.once('boot', s >= 5.6)) { SFX.boot(); if (fxOk()) burst('star', 12); }
    if (act.once('unplug', s >= 6.0)) { care.plug = 'rest'; act.cableGone = true; SFX.pick(); } // charged: the cable goes back into the floor
    if (act.cableGone) act.cable = false;
    const stretch = envelope(clamp((s - 6.2) / 1.2, 0, 1), 0.3, 0.3) * (s > 6.2 && s < 7.4 ? 1 : 0);
    mixPose(p, freeArms({ lz: -2.2, lx: 0, lez: -0.25, lex: 0, rz: 2.2, rx: 0, rez: 0.25, rex: 0, headX: tipBack(-0.12) }), stretch);
    const hi = s > 7.5 ? envelope(clamp((s - 7.5) / 1.2, 0, 1), 0.2, 0.3) : 0;
    mixPose(p, { rz: 1.4, rx: 0, rez: 1.25 + (act.rm ? 0 : Math.sin(t * 16) * 0.3), rex: 0, headZ: -0.06 }, hi);
    if (act.once('hello', s >= 7.5)) { SFX.boop(); if (fxOk()) anim.bounceV += 1.0; }
    if (act.once('yawn', s >= 6.3)) SFX.yawn();
    if (s > 7.3) lookAtYou();
    act.face = s < 4.0 ? 'dark' : s < 5.6 ? 'powerup' : s < 6.2 ? 'big' : s < 7.4 ? 'yawn' : 'sunny';
  },
  cleanup: () => { if (care.plugDummy) { scene.remove(care.plugDummy); care.plugDummy = null; } if (!power.off) { care.plug = 'rest'; act.lit = undefined; } act.cable = false; },
});
// Day 6: it takes a spare out of the rack and looks at you, then puts it back. No collapse.
function takeSpare(baby) {
  const i = rackShown() - 1;
  if (i < 0) { if (!baby) holdRight(spare); return; } // nothing in the rack: it has its own last one
  const from = rackSlotWorld(i, new THREE.Vector3()); care.taken += 1;
  if (baby) { fly(spare, from, () => { headG.getWorldPosition(tmpS); return tmpS.add(tmpV.set(0.78, 0.0, 0.5).multiplyScalar(anim.scale)); }, act.rm ? 0.001 : 0.5, { arc: 0.15 }); return; }
  fly(spare, from, () => armR.holdFix.getWorldPosition(tmpS), act.rm ? 0.001 : 0.2, { arc: 0.05, end: () => holdRight(spare) });
}
function returnSpare() {
  if (!spare.visible || care.filled - care.taken + 1 > 3) { spare.visible = false; return; }
  const i = rackShown(), to = rackSlotWorld(i, new THREE.Vector3()), from = spare.getWorldPosition(new THREE.Vector3());
  fly(spare, from, to, act.rm ? 0.001 : 0.35, { arc: 0.15, end: () => { spare.visible = false; careProps.add(spare); care.taken = Math.max(0, care.taken - 1); } });
}
const STEP_TO_RACK = { walkX: 0.3, facing: 0.35 };
defSeq('lastChance', {
  care: true, prio: 'care', dur: 6.4, keys: [0.4, 2.6, 6.2],
  setup: () => { act.empty = rackShown() === 0; act.dur = act.empty ? 4.0 : stageOf() === 'baby' ? 5.0 : 6.4; },
  seq: (s, p, t, baby) => {
    const rackAt = rackSlotWorld(1, new THREE.Vector3());
    if (act.empty) { // looks at the empty rack, then at you; a hand on its chest (its own last battery)
      if (s < 1.6) { lookAtWorld(rackAt); act.face = s < 0.8 ? 'surprised' : 'calm'; act.headY = 0.4 * k01(s, 0, 0.4); }
      else { lookAtYou(); act.face = 'big'; act.headY = 0.4 * (1 - k01(s, 1.6, 2.0)); }
      if (!baby) mixPose(p, { rz: 0.32, rx: -0.95, rez: -1.1, rex: -0.6, headX: 0.06 }, k01(s, 1.6, 2.2) * (1 - k01(s, 3.4, 4.0)));
      else p.headZ += 0.08 * k01(s, 1.6, 2.2) * (1 - k01(s, 3.4, 4.0));
      return;
    }
    if (baby) { // the spare hops out and floats by its face; it looks at it, then at you
      if (act.once('take', s >= 0.6)) { takeSpare(true); SFX.pick(); }
      const f = flights.find((x) => x.obj === spare);
      if (!f && spare.visible && s < 4.0 && !act.rm) { headG.getWorldPosition(tmpS); spare.position.copy(tmpS.add(tmpV.set(0.78, Math.sin(t * 2.2) * 0.03, 0.5).multiplyScalar(anim.scale))); }
      if (s < 2.2) { lookAtWorld(spare.visible ? spare.position : rackAt); act.face = 'big'; } else { lookAtYou(); act.face = s < 4 ? 'big' : 'calm'; }
      if (act.once('back', s >= 4.0)) returnSpare();
      return;
    }
    const go = k01(s, 0.3, 1.2) * (1 - k01(s, 1.5, 2.3)), back = k01(s, 4.0, 4.6) * (1 - k01(s, 5.0, 5.8));
    const step = Math.max(go, back);
    act.walkX = STEP_TO_RACK.walkX * step; act.facing = STEP_TO_RACK.facing * step;
    mixPose(p, { rz: 0.78, rx: -0.32, rez: -0.12, rex: -0.3, headX: 0.22, lean: -0.05 }, step); act.bob = -0.04 * step;
    if (act.once('take', s >= 1.15)) { takeSpare(false); SFX.pick(); }
    const show = k01(s, 1.6, 2.4) * (1 - k01(s, 3.9, 4.4));
    mixPose(p, { rz: 0.12, rx: -1.45, rez: -0.95, rex: -0.75, headX: 0.04 }, show); act.rightUpright = show;
    if (spare.parent === armR.holdFix && !act.rm) spare.userData.setCharge(0.7 + 0.3 * Math.sin(t * 2.4)); // a slow, gentle glow (no flashing)
    if (act.once('back', s >= 4.9)) { returnSpare(); setGrip(armR, 'open'); }
    if (s < 1.6) { lookAtWorld(rackAt); act.face = 'calm'; } else if (s < 4.0) { lookAtYou(); act.face = s < 2.4 ? 'calm' : 'big'; } else { lookAtWorld(rackAt); act.face = 'calm'; }
  },
  cleanup: () => { spare.userData.setCharge(1); if (spare.visible) { spare.visible = false; care.taken = Math.max(0, care.taken - 1); } },
});
// A spare goes in: the chest hatch opens, it clicks in, the lights fill one by one, the hatch shuts, phew.
defSeq('spareInsert', {
  care: true, prio: 'care', dur: 7.0, keys: [1.2, 3.4, 6.6],
  setup: () => { act.dur = stageOf() === 'baby' ? 4.6 : 7.0; },
  lock: (s) => s > 1.1 && s < 4.9,
  seq: (s, p, t, baby) => {
    const rackAt = rackSlotWorld(1, new THREE.Vector3());
    if (baby) {
      if (act.once('take', s >= 0.5)) { takeSpare(true); SFX.pick(); }
      if (act.once('in', s >= 1.2)) { const f = flights.find((x) => x.obj === spare); if (f) flights.splice(flights.indexOf(f), 1); const from = spare.getWorldPosition(new THREE.Vector3()); fly(spare, from, () => headG.localToWorld(tmpS.set(0, 0.42, -0.3)), act.rm ? 0.001 : 0.5, { arc: 0.08, shrink: true, end: () => { spare.visible = false; careProps.add(spare); sfxClick(); if (fxOk()) { headG.getWorldPosition(tmpV); emit('glow', tmpV.clone(), { size: 1.3 * anim.scale, grow: 0.3, life: 1.6, add: true, color: new THREE.Color(ledHex()).getHex() }); } } }); } // into the back of the pod, by the antenna
      act.face = s < 1.5 ? 'calm' : s < 3.0 ? 'charge' : s < 3.8 ? 'big' : 'content'; act.progress = k01(s, 1.7, 3.0); act.faceGlow = s < 1.7 ? 0.5 : 1.1; // the pod fills, then the eyes come on
      if (s < 1.5) lookAtWorld(spare.visible ? spare.getWorldPosition(tmpS) : rackAt); else lookAtYou();
      [1.8, 2.2, 2.6, 3.0].forEach((k, i) => { if (act.once('pip' + i, s >= k)) tone(523 * Math.pow(1.26, i), 0.12, { type: 'triangle', vol: 0.05 }); });
      if (act.once('phew', s >= 3.0)) { SFX.ahh(); if (fxOk()) anim.bounceV += 0.8; }
      return;
    }
    const go = k01(s, 0.3, 1.0) * (1 - k01(s, 1.3, 2.0));
    act.walkX = STEP_TO_RACK.walkX * go; act.facing = STEP_TO_RACK.facing * go;
    mixPose(p, { rz: 0.78, rx: -0.32, rez: -0.12, rex: -0.3, headX: 0.22, lean: -0.05 }, go); act.bob = -0.04 * go;
    if (act.once('take', s >= 0.95)) { takeSpare(false); SFX.pick(); }
    const toChest = k01(s, 1.4, 2.2) * (1 - k01(s, 3.0, 3.5));
    mixPose(p, { rz: 0, rx: -1.05, rez: -0.95, rex: -0.3, headX: 0.3 }, toChest); act.rightUpright = toChest; // as close as the arm gets: the last bit is a little toss into the hatch
    care.panelK = act.rm ? (s < 6 ? 1 : 0) : k01(s, 1.5, 1.8) * (1 - k01(s, 5.6, 5.9));
    const open = act.rm ? (s > 1.3 && s < 3.6 ? 1 : 0) : k01(s, 1.8, 2.3) * (1 - k01(s, 4.5, 5.0));
    if (chestPanel.userData.setOpen) chestPanel.userData.setOpen(open);
    if (act.once('in', s >= 2.4) && spare.visible) {
      const from = spare.getWorldPosition(new THREE.Vector3()); setGrip(armR, 'open');
      const out = () => (panelSocket ? panelSocket.localToWorld(tmpS.set(0, 0.16, 0)) : chestPanel.getWorldPosition(tmpS));
      fly(spare, from, out, act.rm ? 0.001 : 0.4, { arc: 0.04, end: () => { if (panelSocket) { panelSocket.add(spare); spare.position.set(0, 0.16, 0); spare.rotation.set(0, 0, 0); spare.scale.setScalar(1); act.seat = act.t; } else spare.visible = false; } });
    }
    if (act.seat != null && spare.parent === panelSocket) { const k = act.rm ? 1 : k01(act.t, act.seat, act.seat + 0.3); spare.position.y = 0.16 * (1 - k); if (act.once('click', k >= 1)) sfxClick(); } // pushed home: only its nub shows
    care.pips = s < 3.0 ? 0 : Math.min(3, 1 + Math.floor((s - 3.0) / 0.45));
    [3.0, 3.45, 3.9].forEach((k, i) => { if (act.once('pip' + i, s >= k)) tone(523 * Math.pow(1.26, i), 0.12, { type: 'triangle', vol: 0.05 }); });
    act.face = s < 1.4 ? 'calm' : s < 3.0 ? 'big' : s < 4.4 ? 'charge' : s < 5.6 ? 'phew' : 'content'; act.progress = k01(s, 3.0, 4.4);
    if (s < 1.4) lookAtWorld(rackAt); else if (s < 3.0) anim.lookTarget.set(0, -0.8); else lookAtYou();
    const relief = s > 4.9 ? envelope(clamp((s - 4.9) / 1.6, 0, 1), 0.25, 0.35) : 0;
    p.headX += 0.14 * relief * Math.sin(clamp((s - 4.9) / 1.6, 0, 1) * Math.PI); // a breath out, then a nod
    if (act.once('phew', s >= 4.9)) { SFX.ahh(); if (fxOk()) { headG.getWorldPosition(tmpV); emit('glow', tmpV.clone().add(new THREE.Vector3(0, -0.2, 0.62)), { v: new THREE.Vector3(0, 0.25, 0.25), size: 0.18, grow: 1.8, life: 1.1, color: 0xe2e8f0 }); } }
    if (act.once('nod', s >= 6.0) && fxOk()) anim.bounceV += 0.5;
  },
  cleanup: () => { if (chestPanel.userData.setOpen) chestPanel.userData.setOpen(0); },
});

/* ---- logging moments ---- */
// After a scan: reads the receipt, folds it into a paper plane and throws it in the bin.
const binSpot = () => (care.rackOn ? tmpS.set(0.95, 0, 0.78) : tmpS.copy(BIN_AT));
defSeq('paperPlane', {
  prio: 'outcome', dur: 5.4, keys: [1.2, 5.2],
  setup: () => { act.landAt = null; act.dur = stageOf() === 'baby' ? 3.4 : 5.6; morningBin.position.copy(binSpot()); paper.userData.setFold(0); act.bin = true; },
  seq: (s, p, t, baby) => {
    act.bin = s < act.dur - 0.5;
    if (s > act.dur - 0.6 && morningBin.visible) morningBin.userData.pop = Math.max(0, 1 - (s - (act.dur - 0.6)) / 0.5); // the bin goes back down
    if (act.once('binUp', s >= (baby ? 0.2 : 2.6))) { morningBin.visible = true; morningBin.userData.pop = act.rm ? 1 : 0; }
    const binTop = () => { morningBin.updateWorldMatrix(true, false); return morningBin.localToWorld(tmpS.set(0, 0.42, 0)); };
    if (baby) { // a plane glides in from the side and lands in the bin; the baby watches it and winks
      if (act.once('fly', s >= 0.3)) { paper.userData.setFold(1); const from = new THREE.Vector3(-1.6, 1.4, 0.6).multiplyScalar(anim.scale); fly(paper, from, binTop, act.rm ? 0.001 : 1.4, { arc: 0.25, face: true, end: () => { paper.visible = false; careProps.add(paper); SFX.ding(); } }); SFX.whoosh(); }
      if (paper.visible) lookAtWorld(paper.getWorldPosition(tmpV)); else lookAtYou();
      act.face = s < 1.7 ? 'big' : s < 2.4 ? 'wink' : 'sunny';
      if (act.once('hop', s >= 1.8) && fxOk()) { anim.bounceV += 1.0; burst('star', 6); }
      return;
    }
    if (act.once('grab', s >= 0.15)) holdRight(paper);
    const read = envelope(clamp(s / 2.8, 0, 1), 0.18, 0.12) * (s < 2.8 ? 1 : 0);
    mixPose(p, { rz: 0.2, rx: -1.2, rez: -0.5, rex: -0.7, headX: 0.25 }, read); // the receipt read, in the free hand
    act.headY = 0.25 * read; act.rightUpright = s < 3.1 ? 1 : 0;
    if (s < 1.8) { anim.lookTarget.set(0.35 + (act.rm ? 0 : Math.sin(s * 9) * 0.12), -0.7 + s * 0.15); anim.lastPointer = anim.t; }
    const fold = k01(s, 1.8, 2.7); paper.userData.setFold(fold);
    if (s > 1.8 && s < 2.7 && !act.rm) p.rex += Math.sin(t * 22) * 0.06;
    if (act.once('fold', s >= 1.8)) SFX.pick();
    const wind = k01(s, 2.8, 3.1) * (1 - k01(s, 3.15, 3.3));
    mixPose(p, { rz: 0.35, rx: -1.3, rez: -1.2, rex: -0.6 }, wind);
    const release = s >= 3.15 ? envelope(clamp((s - 3.15) / 1.4, 0, 1), 0.1, 0.5) : 0;
    mixPose(p, { rz: 1.25, rx: -0.5, rez: -0.2, rex: -0.1 }, release);
    if (act.once('throw', s >= 3.2) && paper.parent === armR.holdFix) {
      const from = paper.getWorldPosition(new THREE.Vector3()); setGrip(armR, 'open'); SFX.whoosh();
      const land = () => { paper.visible = false; careProps.add(paper); SFX.thud(); setTimeout(() => SFX.ding(), 90); morningBin.userData.wob = 1; act.landAt = act.t; if (fxOk()) { const top = binTop().clone(); emit('glow', top, { size: 0.12, grow: 3, life: 0.4, add: true, color: 0x86efac }); for (let i = 0; i < 6; i++) emit('star', top.clone(), { v: new THREE.Vector3(rand(-0.5, 0.5), rand(0.5, 1.1), rand(-0.2, 0.3)), g: 1.6, size: 0.06, life: 0.6 }); } };
      if (!act.rm && Math.random() < 0.35) { // it clips the rim, wobbles, and drops in
        const edge = binTop().clone().add(tmpV.set(-0.16 * anim.scale, 0.03, 0));
        fly(paper, from, edge, 0.8, { arc: 0.45, face: true, end: () => { tone(1400, 0.05, { type: 'square', vol: 0.04 }); morningBin.userData.wob = 0.6; fly(paper, paper.position, binTop, 0.42, { arc: 0.16, face: true, end: land }); } });
      } else fly(paper, from, binTop, act.rm ? 0.001 : 0.9, { arc: 0.45, face: true, end: land });
    }
    if (s >= 3.2 && s < 4.2) { lookAtWorld(paper.visible ? paper.getWorldPosition(tmpV) : binTop()); }
    act.face = s < 0.4 ? null : s < 1.6 ? 'big' : s < 2.8 ? 'content' : s < 3.2 ? 'squint' : s < 4.1 ? 'surprised' : s < 4.8 ? 'wink' : 'sunny';
    const binDt = seqDt(s); if (morningBin.userData.wob > 0) { morningBin.userData.wob = Math.max(0, morningBin.userData.wob - binDt * 1.5); morningBin.rotation.z = fxOk() ? Math.sin(t * 28) * 0.1 * morningBin.userData.wob : 0; }
    const pump = act.landAt != null ? envelope(clamp((act.t - act.landAt) / 1.1, 0, 1), 0.15, 0.35) : 0; // yes!
    mixPose(p, freeArms({ lz: -2.2, lx: -0.2, lez: -0.3, lex: 0, rz: 2.2, rx: -0.2, rez: 0.3, rex: 0, headX: tipBack(-0.08) }), pump);
    if (act.landAt != null) act.face = act.t < act.landAt + 0.8 ? 'cheer' : 'sunny';
    if (act.once('yes', act.landAt != null) && fxOk()) anim.bounceV += 1.2;
    if (s >= 4.8) lookAtYou();
  },
  cleanup: () => { act.bin = false; act.landAt = null; morningBin.userData.wob = 0; morningBin.rotation.z = 0; morningBin.visible = false; morningBin.position.copy(BIN_AT); paper.userData.setFold(0); },
});
// A manual log: something small drops in, it catches it, thumbs up. An import is one bigger catch.
defSeq('catch', {
  prio: 'outcome', dur: 3.8, keys: [0.3, 1.3, 2.6], coalesce: true,
  setup: (o) => { act.batch = !!(o && o.batch); act.dur = stageOf() === 'baby' ? 2.8 : act.batch ? 4.4 : 3.8; paper.userData.setFold(0); bundle.visible = act.batch; },
  seq: (s, p, t, baby) => {
    if (act.more && !act.batch) { act.batch = true; bundle.visible = true; } // another arrived while it played: this catch stands for both
    const big = act.batch ? 1 : 0, sc = (act.batch ? 1.25 : 0.8) * anim.scale;
    if (act.once('drop', true)) {
      const target = () => (baby ? headG.getWorldPosition(tmpS).add(tmpV.set(0, 0.56 * anim.scale, 0.05)) : armR.holdFix.getWorldPosition(tmpS));
      root.updateWorldMatrix(true, true);
      const from = (baby ? headG.getWorldPosition(new THREE.Vector3()) : armR.holdFix.getWorldPosition(new THREE.Vector3())).add(new THREE.Vector3(0.05, 1.5, 0.1).multiplyScalar(anim.scale));
      fly(paper, from, target, act.rm ? 0.001 : 0.7, { arc: 0, spin: 3, scale: sc, end: () => { if (baby) { SFX.boop(); if (fxOk()) anim.bounceV -= 0.6; } else { holdRight(paper); paper.scale.setScalar(act.batch ? 1.25 : 0.8); SFX.pick(); if (fxOk()) anim.bounceV += 0.4 + 0.5 * big; } } });
      if (fxOk()) SFX.whoosh();
    }
    if (baby) { // it lands on its head, it wobbles, it's tucked away with a little glow, a cheer
      const f = flights.find((x) => x.obj === paper);
      if (!f && paper.visible && s < 1.6) { headG.getWorldPosition(tmpS); paper.position.copy(tmpS.add(tmpV.set(0, 0.56 * anim.scale, 0.05))); paper.rotation.set(-1.4, 0, 0.2); }
      if (act.once('tuck', s >= 1.6)) { paper.visible = false; careProps.add(paper); if (fxOk()) burst('star', 6); SFX.ding(); }
      if (s > 0.7 && s < 1.6 && !act.rm) p.headZ += Math.sin(t * 14) * 0.06;
      anim.lookTarget.set(0, s < 1.6 ? 0.9 : 0.05); anim.lastPointer = anim.t;
      act.face = s < 0.7 ? 'surprised' : s < 1.6 ? 'big' : 'cheer';
      if (act.once('hop', s >= 1.7) && fxOk()) anim.bounceV += 1.0;
      return;
    }
    const reach = k01(s, 0.05, 0.5) * (1 - k01(s, 1.0, 1.4));
    mixPose(p, { rz: 0.45, rx: -1.85, rez: -0.25, rex: -0.35, headX: tipBack(-0.1) }, reach); // up to meet it
    p.lean -= 0.06 * big * k01(s, 0.7, 0.9) * (1 - k01(s, 1.1, 1.5)); // a big one rocks it back
    const look = k01(s, 1.0, 1.4) * (1 - k01(s, 1.9, 2.1));
    mixPose(p, { rz: 0.25, rx: -1.25, rez: -0.6, rex: -0.65, headX: 0.12 }, look); act.rightUpright = Math.max(look, reach);
    if (s < 0.8) { anim.lookTarget.set(0.2, 0.9); anim.lastPointer = anim.t; } else if (s < 2.0) anim.lookTarget.set(0.25, -0.5);
    if (act.once('tuck', s >= 1.95)) { if (paper.parent === armR.holdFix) { paper.getWorldPosition(tmpV); if (fxOk()) for (let i = 0; i < 6; i++) emit('star', tmpV.clone(), { v: new THREE.Vector3(rand(-0.3, 0.3), rand(0.2, 0.6), rand(0, 0.3)), size: 0.07, life: 0.6, add: true }); } paper.visible = false; careProps.add(paper); SFX.ding(); }
    const thumb = s >= 2.0 ? envelope(clamp((s - 2.0) / (act.dur - 2.2), 0, 1), 0.2, 0.3) : 0;
    if (act.once('thumbs', s >= 2.0)) { setGrip(armR, 'thumbs'); if (big && !state._held) setGrip(armL, 'thumbs'); }
    mixPose(p, { rz: 0.5, rx: -1.05, rez: -1.15, rex: -0.25 }, thumb);
    if (big) mixPose(p, freeArms({ lz: -0.5, lx: -1.05, lez: 1.15, lex: -0.25 }), thumb);
    if (s >= 2.0) lookAtYou();
    act.face = s < 0.8 ? 'surprised' : s < 2.0 ? 'big' : 'wink';
    if (act.once('hop', s >= 2.2) && fxOk()) { anim.bounceV += 0.8 + 0.4 * big; if (big) burst('star', 8); }
  },
  cleanup: () => { bundle.visible = false; paper.scale.setScalar(1); if (!state._held) setGrip(armL, 'open'); else applyLook(); },
});

/* ---- Baby and Kid ---- */
// Smoothed weights: a pose eases towards where the moment wants it, so phases never snap.
function seqW(key, want, rate, dt) { act[key] = (act[key] || 0) + (want - (act[key] || 0)) * (1 - Math.exp(-rate * dt)); return act[key]; }
function seqDt(s) { const d = act.rm ? 1 / 60 : clamp(s - (act.ls ?? s), 0, 0.05); act.ls = s; return d; } // held key poses don't advance s, so reduced motion eases on a steady step
const setBeat = (name, open) => { act.waiting = open; if (act.inviteOpen !== open) { act.inviteOpen = open; emitHost('invite', { name, open }); } };

// Peekaboo: hands up over its eyes (a Baby has paws on its screen). It can't resist a peep round the
// side now and then; a tap anywhere, or 'respond', and out it pops.
const PEEK_WINDOW = 7.0, PEEPS = [2.2, 4.4];
defSeq('peekaboo', {
  prio: 'user', dur: 8.6, respond: true,
  keys: () => (act.respondAt != null ? [0.6, act.respondAt + 0.3] : [0.6, PEEK_WINDOW + 0.8]),
  setup: () => { act.respondAt = null; act.dur = PEEK_WINDOW + 1.6; act.waiting = true; act.inviteOpen = true; emitHost('invite', { name: 'peekaboo', open: true }); },
  seq: (s, p, t, baby) => {
    const r = act.respondAt;
    if (r == null && s >= PEEK_WINDOW && act.waiting) setBeat('peekaboo', false);
    const hide = k01(s, 0, 0.45) * (r != null ? 1 - k01(s, r, r + 0.12) : 1 - k01(s, PEEK_WINDOW, PEEK_WINDOW + 0.6));
    const reveal = r != null ? envelope(clamp((s - r) / 1.5, 0, 1), 0.06, 0.35) : 0;
    const peep = r == null && !act.rm ? Math.max(...PEEPS.map((a) => k01(s, a, a + 0.18) * (1 - k01(s, a + 0.75, a + 0.95)))) : 0;
    const side = s > PEEPS[1] - 0.2 ? -1 : 1;
    if (!baby) {
      mixPose(p, freeArms({ lz: -0.2, lx: -1.72, lez: 0.5, lex: -0.68, rz: 0.2, rx: -1.72, rez: -0.5, rex: -0.68, headX: 0.26 }), hide);
      if (peep > 0) mixPose(p, side > 0 ? { rz: 1.5, rx: -1.3, rez: -0.2, headZ: -0.2, headX: 0.12, lean: -0.06 } : freeArms({ lz: -1.5, lx: -1.3, lez: 0.2, headZ: 0.2, headX: 0.12, lean: 0.06 }), peep);
      mixPose(p, freeArms({ lz: -2.3, lx: -0.5, lez: -0.3, lex: 0, rz: 2.3, rx: -0.5, rez: 0.3, rex: 0, headX: tipBack(-0.14) }), reveal);
    } else { p.headX += 0.14 * hide; if (peep > 0) p.headZ += 0.16 * side * peep; }
    if (hide > 0.5 && peep === 0 && !act.rm) p.headZ += Math.sin(t * 2.4) * 0.05;
    if (r != null) {
      act.face = s < r + 0.5 ? 'big' : 'cheer'; act.bob = 0.05 * reveal;
      if (act.once('boo', true)) { SFX.giggle(); if (fxOk()) { anim.bounceV += 1.6; burst('star', 12); } }
      act.dur = r + 1.7;
    } else act.face = peep > 0.4 ? 'smirk' : hide > 0.3 ? 'peek' : s > PEEK_WINDOW ? 'surprised' : null;
    if (peep > 0.4 && act.once('peep' + (side > 0 ? 'a' : 'b'), true)) tone(880, 0.08, { type: 'triangle', vol: 0.04 });
    if (s > PEEK_WINDOW || r != null || peep > 0) lookAtYou();
  },
});
// Wobbly first steps, then down it sits with a bump, and a giggle (Baby; older bots take a walk).
defSeq('firstSteps', {
  prio: 'user', dur: 6.2, keys: [0.4, 2.0, 3.6, 5.8],
  alt: () => (stageOf() === 'baby' ? null : 'walk'),
  seq: (s, p, t, baby) => {
    const out = k01(s, 0.4, 3.0), home = k01(s, 4.6, 6.0);
    act.walkX = 0.24 * out * (1 - home);
    const wob = act.rm ? 0 : Math.sin(t * 7.5) * (s > 0.4 && s < 3.4 ? 1 : 0);
    p.lean += wob * 0.12; p.headZ += wob * 0.06;
    const step = s > 0.4 && s < 3.2 && !act.rm ? Math.floor(s / 0.42) : -1;
    babyFeet.children.forEach((f, i) => { f.position.y = 0.07 + (step >= 0 && step % 2 === i ? 0.045 * Math.abs(Math.sin(s * Math.PI / 0.42)) : 0); });
    if (step >= 0 && act.once('st' + step, true)) SFX.step();
    const sit = k01(s, 3.3, 3.45) * (1 - k01(s, 4.4, 4.8));
    act.bob = -0.05 * sit;
    if (act.once('bump', s >= 3.4)) { SFX.thud(); if (fxOk()) anim.bounceV -= 0.9; }
    if (act.once('giggle', s >= 3.8)) SFX.giggle();
    if (act.once('hop', s >= 5.0) && fxOk()) anim.bounceV += 0.6;
    act.face = s < 0.4 ? 'big' : s < 3.4 ? (Math.floor(s / 0.9) % 2 ? 'big' : 'surprised') : s < 3.8 ? 'surprised' : s < 4.8 ? 'cheer' : 'sunny';
    if (s < 3.4) { anim.lookTarget.set(0.3, -0.6); anim.lastPointer = anim.t; } else lookAtYou();
  },
});
// A soft ball drops on a Baby's head, bonk, and it giggles (older bots catch it: throwBall).
defSeq('ballBonk', {
  prio: 'user', dur: 3.4, keys: [0.4, 1.2, 2.6],
  alt: () => (stageOf() === 'baby' ? null : 'throwBall'),
  seq: (s, p, t) => {
    const top = () => headG.getWorldPosition(tmpS).add(tmpV.set(0.05, 0.62 * anim.scale, 0.1));
    if (act.once('drop', true)) { const from = headG.getWorldPosition(new THREE.Vector3()).add(new THREE.Vector3(0.5, 1.6, 0.9).multiplyScalar(anim.scale)); fly(ball, from, top, act.rm ? 0.001 : 0.75, { arc: 0.2, spin: 4 }); }
    if (act.once('bonk', s >= 0.8)) {
      SFX.boop(); tone(220, 0.12, { type: 'sine', vol: 0.06, slide: 0.7 }); if (fxOk()) anim.bounceV -= 1.0;
      const from = ball.getWorldPosition(new THREE.Vector3()), to = new THREE.Vector3(0.75, 0.09, 0.7).multiplyScalar(anim.scale);
      flights.length = 0; fly(ball, from, to, act.rm ? 0.001 : 0.7, { arc: 0.45, spin: 6, end: () => { const f2 = fly(ball, ball.position, new THREE.Vector3(1.4, 0.09, 1.1).multiplyScalar(anim.scale), 0.8, { arc: 0.06, spin: 8, shrink: true, end: () => { ball.visible = false; careProps.add(ball); } }); f2.scale = anim.scale; } });
    }
    if (s > 0.8 && s < 1.4 && !act.rm) p.headZ += Math.sin((s - 0.8) * 20) * 0.08 * (1 - k01(s, 0.8, 1.4));
    if (act.once('giggle', s >= 1.5)) { SFX.giggle(); if (fxOk()) anim.bounceV += 0.9; }
    if (s < 0.8) lookAtWorld(ball.getWorldPosition(tmpV)); else if (s < 1.5) lookAtWorld(ball.getWorldPosition(tmpV)); else lookAtYou();
    act.face = s < 0.8 ? 'big' : s < 1.5 ? 'surprised' : s < 2.8 ? 'squint' : 'sunny';
  },
});
// High five: it holds a palm up to you; each tap is a smack, and it
// offers the next hand faster, then both. Ignored, the hand comes down, no sadness. A Baby leans in for a boop.
const HI5_FIRST = 3.0, HI5_NEXT = 1.7;
const HI5_R = { rz: 1.4, rx: -1.0, rez: 0.2, rex: -1.2 }, HI5_L = { lz: -1.4, lx: -1.0, lez: -0.2, lex: -1.2 };
defSeq('highFive', {
  prio: 'user', dur: 30, respond: true,
  keys: () => (act.respondAt != null ? [0.5, act.respondAt + 0.3] : [0.5, HI5_FIRST + 0.4]),
  setup: (o) => { act.respondAt = null; act.familiar = !!(o && o.familiar); act.dur = 30; act.waiting = false; act.beats = stageOf() === 'baby' || reduceMotion ? ['r'] : state._held ? ['r', 'r'] : ['r', 'l', 'b']; act.hiBeat = 0; act.b0 = 0; act.fin = null; act.quit = null; act.kick = 0; },
  seq: (s, p, t, baby) => {
    const dt = seqDt(s), name = 'highFive', cur = act.beats[act.hiBeat], r = act.respondAt, done = act.fin != null || act.quit != null;
    const win = (act.hiBeat === 0 ? HI5_FIRST : HI5_NEXT) * (act.familiar ? 0.75 : 1);
    if (!done && r == null && !act.waiting && s - act.b0 >= 0.3) setBeat(name, true);
    if (!done && r == null && s - act.b0 >= win) { setBeat(name, false); act.quit = s; act.dur = s + 1.2; }
    if (r != null && act.once('hit' + act.hiBeat, true)) { // the smack
      act.kick = 1; sfxClap(); tone(660 * Math.pow(1.26, act.hiBeat), 0.09, { type: 'triangle', vol: 0.05 });
      if (fxOk()) { anim.bounceV += 0.55; (cur === 'l' ? armL : armR).hand.getWorldPosition(tmpV); emit('glow', tmpV.clone().add(new THREE.Vector3(0, 0, 0.12)), { size: 0.14, grow: 3.4, life: 0.32, add: true, color: 0xfef3c7 }); for (let i = 0; i < 8; i++) emit('star', tmpV.clone(), { v: new THREE.Vector3(rand(-0.8, 0.8), rand(0.3, 1.1), rand(0, 0.6)), g: 1.6, size: 0.07, life: 0.6 }); if (cur === 'b') { armL.hand.getWorldPosition(tmpV); emit('glow', tmpV.clone().add(new THREE.Vector3(0, 0, 0.12)), { size: 0.14, grow: 3.4, life: 0.32, add: true, color: 0xfef3c7 }); } }
    }
    if (r != null && s >= r + 0.26 && !done) {
      if (act.hiBeat < act.beats.length - 1) { act.hiBeat += 1; act.b0 = s; act.respondAt = null; act.waiting = false; }
      else { act.fin = s; act.dur = s + 1.9; SFX.up(); if (fxOk()) { anim.bounceV += 1.5; burst('star', 14); } emitHost('combo', { name, n: act.beats.length }); }
    }
    act.kick = Math.max(0, act.kick - dt * 5);
    const live = !done || (r != null && s < r + 0.26);
    const wR = seqW('wR', !baby && live && (cur === 'r' || cur === 'b') ? 1 : 0, 13, dt), wL = seqW('wL', !baby && live && (cur === 'l' || cur === 'b') ? 1 : 0, 13, dt), wFin = seqW('wFin', act.fin != null ? 1 : 0, 10, dt);
    if (baby) {
      const lean = seqW('wLean', live ? 1 : 0, 9, dt); p.headX -= 0.14 * lean; act.bob = 0.03 * lean;
      if (r != null && act.once('boop', true)) { SFX.boop(); if (fxOk()) { anim.bounceV += 1.1; burst('star', 6); } }
    } else {
      mixPose(p, HI5_R, wR); mixPose(p, freeArms(HI5_L), wL);
      armR.hand.scale.setScalar(1 + 0.85 * wR); if (!state._held) armL.hand.scale.setScalar(1 + 0.85 * wL); // an animator's cheat: a big palm reads at a glance
      if (act.waiting && fxOk() && s - (act.pulse ?? -1) > 0.55) { act.pulse = s; (cur === 'l' ? armL : armR).hand.getWorldPosition(tmpV); emit('glow', tmpV.clone().add(new THREE.Vector3(0, 0, 0.1)), { size: 0.15, grow: 2.6, life: 0.5, add: true, color: 0x34d399 }); if (cur === 'b') { armL.hand.getWorldPosition(tmpV); emit('glow', tmpV.clone().add(new THREE.Vector3(0, 0, 0.1)), { size: 0.15, grow: 2.6, life: 0.5, add: true, color: 0x34d399 }); } } // tap here
      p.rx -= 0.35 * act.kick * (cur === 'l' ? 0 : 1); if (!state._held) p.lx -= 0.35 * act.kick * (cur === 'r' ? 0 : 1); // the hand gives under the smack
      p.headZ += 0.1 * (wL - wR); p.lean += 0.05 * (wR - wL); p.headX -= 0.05 * Math.max(wR, wL) + 0.1 * act.kick; act.bob = -0.03 * act.kick;
      if (r == null && !done && !act.rm && !act.familiar) { p.rez += Math.sin(t * 7) * 0.05 * wR; p.lez += Math.sin(t * 7) * 0.05 * wL; } // a little eager
      mixPose(p, freeArms({ lz: -2.3, lx: -0.3, lez: -0.3, lex: 0, rz: 2.3, rx: -0.3, rez: 0.3, rex: 0, headX: tipBack(-0.1) }), wFin);
      if (wFin > 0.5 && !act.rm) { p.lean += Math.sin(t * 11) * 0.05; p.headZ += Math.sin(t * 11 + 1) * 0.04; }
    }
    if (act.fin != null) act.face = 'cheer';
    else if (act.quit != null) { act.face = act.hiBeat ? 'smirk' : 'calm'; if (!act.hiBeat) { anim.lookTarget.set(0.5, 0.1); anim.lastPointer = anim.t; } else lookAtYou(); }
    else { act.face = r != null ? 'cheer' : act.familiar || act.hiBeat ? 'smirk' : 'big'; lookAtYou(); }
  },
  cleanup: () => { armR.hand.scale.setScalar(1); armL.hand.scale.setScalar(1); act.pulse = null; },
});
function seqRespond() {
  const def = curSeq();
  if (!def || !def.respond || !act.waiting || act.respondAt != null) return false;
  const s = act.t, name = act.name;
  if (name === 'throwBall') { rallyReturn(s); return true; }
  act.respondAt = s; act.waiting = false;
  if (act.inviteOpen) { act.inviteOpen = false; emitHost('invite', { name, open: false }); }
  return true;
}
// Throw and catch, a real rally. You send the ball, it catches it, winds up and lobs it back at you. It
// hangs there for a moment: tap it, or swipe up, to send it back, and every return is a little faster.
// Keep it going long enough and it bonks Stash on the head. Miss, and the ball bounces off, no harm done.
const BALL_K = 2.6, RALLY_WINDOW = 1.9, RALLY_END = 4;
const rallyPace = () => Math.max(0.68, 1 - 0.1 * (act.round || 0));
function rallyGo(ph, s) { act.phase = ph; act.p0 = s; }
function rallyReturn(s) {
  setBeat('throwBall', false);
  act.round += 1; emitHost('rally', { n: act.round }); sfxClap();
  if (fxOk()) { ball.getWorldPosition(tmpV); emit('glow', tmpV.clone(), { size: 0.12, grow: 3, life: 0.3, add: true, color: 0xfef3c7 }); }
  act.dir = act.round % 2 ? 1 : -1;
  rallyGo(act.round >= RALLY_END ? 'bonk' : 'in', s);
}
defSeq('throwBall', {
  prio: 'user', dur: 60, respond: true, live: true,
  alt: () => (stageOf() === 'baby' ? 'ballBonk' : null),
  setup: (o) => { act.dir = clamp(Number(o && o.dir) || 0, -1, 1); act.round = 0; act.dur = 60; act.waiting = false; act.respondAt = null; act.kick = 0; act.sq = 0; act.offer = !!(o && o.offer); act.phase = act.offer ? 'hand' : 'in'; act.p0 = 0; },
  seq: (s, p, t) => {
    const dt = seqDt(s), oneHand = !!state._held, pace = rallyPace(), l = s - act.p0, ph = act.phase, k = BALL_K * anim.scale;
    const catchAt = () => { if (oneHand) return armR.holdFix.getWorldPosition(tmpS); armL.holdFix.getWorldPosition(tmpS); return tmpS.add(armR.holdFix.getWorldPosition(tmpV)).multiplyScalar(0.5).add(tmpV.set(0, 0.05, 0.09)); };
    const fast = act.rm ? 0.001 : 1;
    if (ph === 'hand' && act.once('hand', true)) { root.updateWorldMatrix(true, true); scene.attach(ball); ball.visible = true; ball.scale.setScalar(k); rallyGo('held', s); }
    if (ph === 'in' && act.once('in' + act.round, true)) {
      root.updateWorldMatrix(true, true);
      const from = act.round ? ball.getWorldPosition(new THREE.Vector3()) : camera.position.clone().lerp(controls.target, 0.3).add(new THREE.Vector3(act.dir * 0.6, -0.5, 0));
      flights.length = 0; fly(ball, from, catchAt, 0.62 * pace * fast, { arc: 0.3, spin: 5, scale: k, end: () => { act.kick = 1; act.sq = 1; SFX.pick(); if (fxOk()) anim.bounceV -= 0.5; rallyGo('held', act.t); } });
      SFX.whoosh();
    }
    if (ph === 'held') { ball.position.copy(catchAt()); if (l >= (act.round || act.offer ? 0.5 : 0.8) * pace) rallyGo('wind', s); }
    if (ph === 'wind') { ball.position.copy(catchAt()); if (l >= 0.34 * pace) rallyGo('toss', s); }
    if (ph === 'toss' && act.once('out' + act.round, true)) {
      const from = ball.getWorldPosition(new THREE.Vector3()), to = camera.position.clone().lerp(controls.target, 0.5).add(new THREE.Vector3(rand(-0.12, 0.12), -0.1, 0));
      fly(ball, from, to, 0.6 * pace * fast, { arc: 0.28, spin: 6, scale: k * 1.15, end: () => { act.hang = ball.position.clone(); rallyGo('wait', act.t); setBeat('throwBall', true); } });
      SFX.whoosh(); if (fxOk()) anim.bounceV += 1.15;
    }
    if (ph === 'wait') {
      if (act.hang) { ball.position.copy(act.hang); ball.position.y -= 0.07 * l * l; ball.rotation.x += dt * 2; }
      if (fxOk() && s - (act.pulse ?? -1) > 0.5) { act.pulse = s; emit('glow', ball.position.clone(), { size: 0.3, grow: 2, life: 0.5, add: true, color: 0x34d399 }); } // tap here
      if (l >= RALLY_WINDOW * pace) { setBeat('throwBall', false); rallyGo('miss', s); }
    }
    if (ph === 'miss' && act.once('miss', true)) {
      const from = ball.getWorldPosition(new THREE.Vector3()), floor = new THREE.Vector3(from.x * 0.5 + 0.2, 0.1 * anim.scale, 0.95 * anim.scale);
      fly(ball, from, floor, 0.42 * fast, { arc: 0, spin: 7, scale: k, end: () => { SFX.thud(); fly(ball, ball.position, floor.clone().add(new THREE.Vector3(0.55, 0, 0.3).multiplyScalar(anim.scale)), 0.6 * fast, { arc: 0.22, spin: 9, scale: k, shrink: true, end: () => { ball.visible = false; } }); } });
      act.dur = s + 2.2;
    }
    if (ph === 'bonk' && act.once('bonk', true)) {
      const from = ball.getWorldPosition(new THREE.Vector3());
      flights.length = 0;
      fly(ball, from, () => headG.getWorldPosition(tmpS).add(tmpV.set(0.03, 0.6 * anim.scale, 0.08)), 0.55 * fast, { arc: 0.22, spin: 6, scale: k, end: () => {
        SFX.boop(); tone(220, 0.14, { type: 'sine', vol: 0.07, slide: 0.7 }); if (fxOk()) anim.bounceV -= 1.2; act.bonked = act.t;
        const f2 = new THREE.Vector3(0.75, 0.1, 0.72).multiplyScalar(anim.scale);
        fly(ball, ball.position, f2, 0.7 * fast, { arc: 0.5, spin: 8, scale: k, end: () => { SFX.thud(); fly(ball, ball.position, new THREE.Vector3(1.35, 0.1, 1.1).multiplyScalar(anim.scale), 0.7 * fast, { arc: 0.08, spin: 8, scale: k, shrink: true, end: () => { ball.visible = false; } }); } });
      } });
      act.dur = s + 3.6;
    }
    if (act.bonked != null && act.once('cheer', act.t > act.bonked + 0.9)) { SFX.giggle(); SFX.up(); if (fxOk()) { anim.bounceV += 1.5; burst('star', 16); } emitHost('combo', { name: 'throwBall', n: act.round }); }
    act.kick = Math.max(0, act.kick - dt * 4.5); act.sq = Math.max(0, act.sq - dt * 7);
    if ((ph === 'held' || ph === 'wind') && ball.visible) { const q = act.sq; ball.scale.set(k * (1 + 0.2 * q), k * (1 - 0.26 * q), k * (1 + 0.2 * q)); ball.rotation.set(0.25, t * 0.8, 0.12); } // its colours to the front
    const inPlay = ph === 'in' || ph === 'held' || ph === 'wait' || ph === 'hand';
    const ready = seqW('wReady', inPlay ? 1 : 0, 12, dt), wind = seqW('wWind', ph === 'wind' ? 1 : 0, 18, dt), toss = seqW('wToss', ph === 'toss' ? 1 : 0, 20, dt), shrug = seqW('wShrug', ph === 'miss' ? 1 : 0, 8, dt), side = seqW('wSide', ph === 'in' || ph === 'held' ? act.dir : 0, 7, dt);
    mixPose(p, freeArms({ lz: -0.42, lx: -1.5, lez: 0.85, lex: -0.5, rz: 0.42, rx: -1.5, rez: -0.85, rex: -0.5, headX: 0.04 }), ready);
    mixPose(p, freeArms({ lz: -0.3, lx: -0.55, lez: 0.5, lex: -0.3, rz: 0.3, rx: -0.55, rez: -0.5, rex: -0.3, headX: 0.14 }), wind);
    mixPose(p, freeArms({ lz: -0.3, lx: -2.3, lez: 0.15, lex: -0.05, rz: 0.3, rx: -2.3, rez: -0.15, rex: -0.05, headX: tipBack(-0.12) }), toss);
    mixPose(p, freeArms({ lz: -0.95, lx: -0.5, lez: -0.9, lex: -0.4, rz: 0.95, rx: -0.5, rez: 0.9, rex: -0.4, headZ: 0.12 }), shrug);
    act.bob = -0.07 * wind - 0.05 * act.kick; p.headX -= 0.16 * act.kick; p.lean -= 0.1 * side; act.walkX = 0.2 * side; act.facing = 0.25 * side; act.rightUpright = Math.max(ready, wind);
    if (ph === 'wait' && !act.rm) { p.headZ += Math.sin(t * 6) * 0.03; act.bob = 0.012 * Math.abs(Math.sin(t * 6)); }
    if (ball.visible && ph !== 'toss') lookAtWorld(ball.getWorldPosition(tmpV)); else lookAtYou();
    if (act.bonked != null && act.t < act.bonked + 0.8 && !act.rm) p.headZ += Math.sin(act.t * 22) * 0.09 * (1 - (act.t - act.bonked) / 0.8);
    act.face = ph === 'miss' ? 'squint' : ph === 'bonk' ? (act.bonked != null ? (act.t < act.bonked + 0.9 ? 'surprised' : 'cheer') : 'big') : ph === 'wait' ? 'big' : ph === 'wind' ? 'smirk' : ph === 'toss' ? 'surprised' : ph === 'held' ? 'cheer' : 'big';
  },
  cleanup: () => { setBeat('throwBall', false); ball.scale.setScalar(1); },
});
// Growing up (Baby to Kid): looks at its new hands, then its feet, then tries a move.
defSeq('growUp', {
  prio: 'outcome', dur: 5.4, keys: [0.4, 1.4, 2.6, 4.0],
  seq: (s, p, t, baby) => {
    if (baby) { act.face = s < 2 ? 'big' : 'cheer'; if (act.once('hop', s > 2) && fxOk()) anim.bounceV += 1; return; }
    const hands = k01(s, 0.4, 0.9) * (1 - k01(s, 1.9, 2.2)), feet = k01(s, 2.0, 2.4) * (1 - k01(s, 3.1, 3.4));
    mixPose(p, freeArms({ lz: -0.35, lx: -1.15, lez: 0.9, lex: -0.9, rz: 0.35, rx: -1.15, rez: -0.9, rex: -0.9, headX: 0.3 }), hands);
    if (hands > 0.5 && !act.rm) { const w = Math.sin(t * 5) * 0.18; if (!state._held) p.lez += w; p.rez -= w; } // turning them over
    const cradled = state._held && GRIPS[state._held] && GRIPS[state._held].type === 'cradle'; // a piggy held up on a flat hand: the head only dips
    mixPose(p, { headX: cradled ? 0.2 : 0.42, lean: 0.04 * Math.sin(t * 4) * (act.rm ? 0 : 1) }, feet);
    act.legKick = act.rm ? 0 : Math.sin(t * 7) * 0.22 * feet; // wiggles its feet
    if (s < 3.2) { anim.lookTarget.set(0, -0.9); anim.lastPointer = anim.t; } else lookAtYou();
    const move = s > 3.4 ? envelope(clamp((s - 3.4) / 1.8, 0, 1), 0.2, 0.3) : 0;
    mixPose(p, freeArms({ lz: -2.0, lx: 0, lez: -0.4, lex: 0, rz: 2.0, rx: 0, rez: 0.4, rex: 0, headX: tipBack(-0.06) }), move);
    if (act.once('try', s >= 3.5)) { SFX.up(); if (fxOk()) { anim.bounceV += 1.3; burst('star', 12); } }
    act.face = s < 0.4 ? 'surprised' : s < 2.0 ? 'big' : s < 3.2 ? 'surprised' : 'cheer';
  },
});

/* ---- item signature moves: only while the item is worn ---- */
const wearing = (id) => state.wear[SIG_SLOT[id]] === id && (stageOf() !== 'baby' || BABY_OK.has(SIG_SLOT[id]));
const noteFrom = (obj, col = 0xa7f3d0) => { if (!fxOk() || !obj) return; obj.getWorldPosition(tmpV); emit('note', tmpV.clone().add(new THREE.Vector3(rand(-0.15, 0.15), 0.25, 0.25)), { v: new THREE.Vector3(rand(-0.25, 0.25), 0.6, 0.1), size: 0.15, life: 1.3, wob: 0.6, color: col }); };
defSeq('strum', { // guitar: the strumming hand at the body by its right hip, notes, a nodding head
  prio: 'outcome', dur: 3.6, baby: false, keys: [0.5, 2.0], needs: () => wearing('guitar'),
  seq: (s, p, t) => {
    const e = envelope(clamp(s / 3.6, 0, 1), 0.15, 0.18), strum = act.rm ? 0 : Math.sin(t * 15);
    mixPose(p, { rz: 0.62, rx: 0.32, rez: -0.85 + strum * 0.12, rex: -0.75, headX: 0.08 + (act.rm ? 0 : Math.sin(t * 6) * 0.05), headZ: 0.06 }, e);
    act.facing = -0.7 * e; act.headY = 0.5 * e; // its right side (the guitar) to you, its face still on you
    act.face = s < 0.5 ? null : 'calm';
    if (s > 0.5 && s < 3.2 && act.beat(0.32)) { const g = built.get('guitar'); noteFrom(g && g.children[0], pick([0xa7f3d0, 0xfde68a, 0xc4b5fd])); SFX.note(); }
  },
});
defSeq('ollie', { // skateboard: on the board, a crouch, pop, land, off again
  prio: 'outcome', dur: 3.5, baby: false, keys: [0.6, 2.0, 2.6], needs: () => wearing('skateboard'),
  setup: () => {
    const sb = built.get('skateboard'), deck = sb && sb.children.find((c) => c.isGroup);
    if (deck && !boardDeck) {
      boardDeck = deck.clone(); boardDeck.traverse((c) => { c.userData.noHit = true; }); board.add(boardDeck); boardDeck.position.set(0, 0, 0); boardDeck.rotation.set(-Math.PI / 2, 0, 0);
      board.updateWorldMatrix(true, true); const bx = new THREE.Box3(); boardDeck.traverse((c) => { if (c.isMesh) { c.geometry.computeBoundingBox(); bx.union(c.geometry.boundingBox.clone().applyMatrix4(new THREE.Matrix4().copy(board.matrixWorld).invert().multiply(c.matrixWorld))); } });
      board.userData.minY = bx.min.y; board.userData.top = bx.max.y;
    }
  },
  seq: (s, p, t) => {
    const sb = built.get('skateboard');
    const on = act.rm ? (s < 3.2 ? 1 : 0) : k01(s, 0.05, 0.4) * (1 - k01(s, 3.0, 3.35));
    board.visible = on > 0.01 && !!boardDeck; board.scale.setScalar(Math.max(0.001, on));
    if (sb) sb.visible = !board.visible;
    const crouch = k01(s, 1.2, 1.5) * (1 - k01(s, 1.55, 1.65)), air = s > 1.6 && s < 2.25 ? Math.sin((s - 1.6) / 0.65 * Math.PI) : 0, land = k01(s, 2.25, 2.35) * (1 - k01(s, 2.4, 2.6));
    const deckY = (board.userData.top ?? 0.04) - (board.userData.minY ?? -0.05), lift = (act.rm ? 0 : air * 0.32);
    act.bob = deckY * on - 0.06 * crouch - 0.04 * land + lift; act.boardLift = lift * 0.9;
    board.rotation.z = act.rm ? 0 : -0.35 * k01(s, 1.6, 1.7) * (1 - k01(s, 1.75, 2.0));
    if (!act.rm && s > 0.5 && s < 1.2) { act.sway = Math.sin(t * 3) * 0.12; p.lean += Math.sin(t * 3) * 0.03; }
    mixPose(p, freeArms({ lz: -1.1, lx: 0, lez: -0.2, lex: 0, rz: 1.1, rx: 0, rez: 0.2, rex: 0 }), Math.max(crouch, air, k01(s, 0.5, 0.9) * (1 - k01(s, 2.5, 2.9))) * 0.9);
    act.legX = -0.4 * Math.max(crouch, air);
    if (act.once('pop', s >= 1.6)) { tone(160, 0.06, { type: 'square', vol: 0.05 }); SFX.whoosh(); }
    if (act.once('land', s >= 2.25)) { SFX.thud(); if (fxOk()) burst('star', 6); }
    act.face = s < 0.5 ? 'sunny' : s < 1.6 ? 'big' : s < 2.3 ? 'surprised' : 'cheer';
  },
  cleanup: () => { board.visible = false; },
});
defSeq('flutter', { // wings: a crouch, fast wings, up it floats a moment, and down
  prio: 'outcome', dur: 3.0, baby: false, keys: [0.4, 1.4], needs: () => wearing('wings'),
  seq: (s, p, t) => {
    act.flap = act.rm ? 0 : k01(s, 0.2, 0.5) * (1 - k01(s, 2.3, 2.7));
    const up = act.rm ? (s > 1 && s < 2.4 ? 1 : 0) : k01(s, 0.5, 1.0) * (1 - k01(s, 1.9, 2.4));
    act.bob = 0.26 * up - 0.05 * k01(s, 0.1, 0.4) * (1 - k01(s, 0.45, 0.6)) + (act.rm ? 0 : Math.sin(t * 8) * 0.015 * up);
    act.legX = -0.25 * up;
    mixPose(p, freeArms({ lz: -0.9, lx: 0.1, lez: -0.3, lex: 0, rz: 0.9, rx: 0.1, rez: 0.3, rex: 0, headX: tipBack(-0.08) }), up);
    if (act.once('flap', s >= 0.3)) SFX.whoosh();
    if (act.once('land', s >= 2.4)) SFX.step();
    act.face = s < 0.5 ? 'big' : s < 2.3 ? 'kawaii' : 'cheer';
  },
});
defSeq('hero', { // cape: fists on hips, chin up, the cape in the wind
  prio: 'outcome', dur: 3.4, baby: false, keys: [1.0], needs: () => wearing('cape'),
  seq: (s, p) => {
    const e = envelope(clamp(s / 3.4, 0, 1), 0.2, 0.2);
    mixPose(p, freeArms({ ...POSES.hips, headX: tipBack(-0.14), lean: 0 }), e);
    act.headY = 0.25 * e; act.facing = -0.6 * e; // side on, so the cape flies out behind
    capeWind = act.rm ? 0.6 : e;
    if (act.once('sparkle', s >= 1.0) && fxOk()) { headG.getWorldPosition(tmpV); emit('star', tmpV.clone().add(new THREE.Vector3(0.35, 0.3, 0.55)), { size: 0.2, life: 0.6, add: true }); SFX.ding(); }
    act.face = s < 0.5 ? null : 'smirk';
  },
  cleanup: () => { capeWind = 0; },
});
defSeq('bop', { // headphones: head-bop to the beat, eyes shut, notes (a Baby can wear these)
  prio: 'outcome', dur: 4.0, keys: [0.5, 2.0], needs: () => wearing('headphones'),
  seq: (s, p, t, baby) => {
    const e = envelope(clamp(s / 4, 0, 1), 0.1, 0.15), beat = act.rm ? 0 : Math.abs(Math.sin(t * 6.3));
    p.headX += (0.04 + 0.1 * beat) * e; p.headZ += (act.rm ? 0 : Math.sin(t * 3.15) * 0.05) * e;
    act.bob = -0.02 * beat * e;
    if (!baby) mixPose(p, freeArms({ lz: -0.55, lx: -0.2, lez: 0.9, lex: -0.4, rz: 0.55, rx: -0.2, rez: -0.9, rex: -0.4 }), e * 0.6);
    act.face = s < 0.4 ? null : 'calm';
    if (s > 0.4 && s < 3.6 && act.beat(0.5)) { noteFrom(headG, pick([0xa7f3d0, 0xc4b5fd])); if (fxOk()) SFX.beat(); }
  },
});
defSeq('trophyRaise', { // trophy: up over its head, a cheer, a sparkle
  prio: 'outcome', dur: 3.0, baby: false, keys: [1.2], needs: () => wearing('trophy'),
  seq: (s, p) => {
    const e = envelope(clamp(s / 3, 0, 1), 0.25, 0.25);
    mixPose(p, { lz: -2.35, lx: 0, lez: 0.3, lex: 0, rz: 2.3, rx: 0, rez: 0.7, rex: 0, headX: tipBack(-0.1), lean: -0.12, headZ: -0.06 }, e); // the head is too big to go right over: up at its side, leaning away so it rides high
    if (act.once('shine', s >= 0.9)) { SFX.up(); if (fxOk()) { const tr = built.get('trophy'); if (tr) { tr.getWorldPosition(tmpV); for (let i = 0; i < 10; i++) emit('star', tmpV.clone().add(new THREE.Vector3(0, 0.25, 0)), { v: new THREE.Vector3(rand(-0.6, 0.6), rand(0.2, 0.9), rand(0, 0.4)), size: 0.1, life: 0.8, add: true, drag: 1.5 }); } anim.bounceV += 0.8; } }
    act.face = s < 0.4 ? null : 'cheer';
  },
});
const signatureFor = (id) => { const ids = id ? [id] : Object.keys(SIGNATURE); const hit = ids.find((x) => SIGNATURE[x] && wearing(x)); return hit ? SIGNATURE[hit] : null; };
function playSignature(o = {}) { const name = signatureFor(o.item); if (!name) { seqDone('signature', o, false, 'needs'); return false; } return play(name, o); }

/* =====================================================================
   Main loop
   ===================================================================== */
const tmpV = new THREE.Vector3();
const tmpQ = new THREE.Quaternion(), IDENTITY_Q = new THREE.Quaternion();
let last = performance.now(), firstFrame = true;
let rafId = 0;
function frame(now) {
  const dt = Math.min(0.05, (now - last) / 1000); last = now; anim.t += dt;
  update(dt); updateCam(dt); coastSpin(dt); controls.update(); trackSpin(dt); draw();
  if (!perf.checked && anim.t > 1) { perf.frames++; perf.time += dt; if (perf.time > 2.5) { perf.checked = true; if (perf.time / perf.frames > 0.024) { composer = null; bloomComposer = null; renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, 1.5)); resize(); } } }
  if (firstFrame) { firstFrame = false; emitHost('ready', { ms: Math.round(performance.now()) }); }
  rafId = anim.paused ? 0 : requestAnimationFrame(frame);
}
function update(dt) {
  const t = anim.t, L = state.life, stage = stageOf(L);
  // timers
  ['squint', 'dizzy', 'spin', 'boot', 'charge', 'wave', 'flash', 'plantWiggle', 'surprise', 'idleFaceT'].forEach((k) => { if (anim[k] > 0) anim[k] = Math.max(0, anim[k] - dt * (k === 'spin' ? 1.25 : k === 'flash' ? 2.5 : 1)); });
  if (anim.crtOn) { anim.crt = Math.min(1, anim.crt + dt / 0.9); if (anim.crt >= 1) { anim.crtOn = false; anim.crt = 0; } }
  // blink
  anim.nextBlink -= dt; if (anim.nextBlink <= 0) { anim.blinkT = 0.16; anim.nextBlink = rand(2, 5.2); if (Math.random() < 0.2) anim.nextBlink = 0.25; }
  if (anim.blinkT > 0) { anim.blinkT -= dt; anim.blink = Math.sin(clamp(1 - anim.blinkT / 0.16, 0, 1) * Math.PI); } else anim.blink = 0;
  // now and then a flash of personality, so Stash never feels frozen
  anim.nextIdle -= dt;
  if (anim.nextIdle <= 0 && !inBed() && !power.off) {
    anim.nextIdle = rand(8, 15);
    const upLate = L === 'ok' && isLate() && !reduceMotion && !act.name && !widget.on;
    if (upLate && Math.random() < (dressing ? 0.8 : 0.5)) { // up late (or being dressed at night): it yawns and nods off
      anim.nextIdle = rand(5, 9);
      if (stage === 'baby') { anim.idleFace = 'yawn'; anim.idleFaceT = 1.6; SFX.yawn(); } // no arms to stretch
      else startAction(Math.random() < 0.65 ? 'stretch' : 'nod');
    } else if (L === 'ok' && state.mood === 'angry' && !reduceMotion && stage !== 'baby' && !act.name) startAction(Math.random() < 0.6 ? 'stomp' : pick(idleActions()));
    else if (L === 'ok' && state.mood === 'happy' && !reduceMotion) {
      const r = Math.random();
      if (playInvites && !act.name && !widget.on && anim.t > 25 && anim.t - (anim.lastInvite ?? -999) > 150 && r < 0.2) { anim.lastInvite = anim.t; play(stage === 'baby' ? 'peekaboo' : pick(['highFive', 'peekaboo', 'throwBall']), { ambient: true, offer: true }); } // now and then it asks you to play
      else if (stage !== 'baby' && !act.name && r < 0.55) { const nm = pick(idleActions()); if (isSeq(nm)) play(nm, { ambient: true }); else startAction(nm); }
      else if (stage === 'baby' && !act.name && r < 0.12 && signatureFor()) play(signatureFor(), { ambient: true }); // a Baby's headphones
      else if (r < 0.66) anim.squint = 0.9;
      else if (r < 0.8) { anim.idleFace = pick(['calm', 'smirk', 'tongue', 'kawaii'].filter((f) => f !== state.face)); anim.idleFaceT = 1.4; }
      else if (r < 0.9 && stage !== 'baby') anim.wave = 1.1;
      else { anim.surprise = 0.7; anim.bounceV += 0.7; }
    }
  }
  // look: follow the finger, otherwise wander
  if (t - anim.lastPointer > 3) { anim.nextWander -= dt; if (anim.nextWander <= 0) { anim.lookTarget.set(rand(-0.7, 0.7), rand(-0.4, 0.5)); anim.nextWander = rand(1.6, 3.6); } }
  const canLook = L !== 'dead';
  anim.look.x = damp(anim.look.x, canLook ? anim.lookTarget.x : 0, 6, dt); anim.look.y = damp(anim.look.y, canLook ? anim.lookTarget.y : 0, 6, dt);

  // scale spring (pop on grow)
  const target = STAGE_SCALE[stage];
  anim.scaleV += (target - anim.scale) * 120 * dt; anim.scaleV *= Math.exp(-9 * dt); anim.scale += anim.scaleV * dt;
  // hop spring
  anim.bounceV += -anim.bounceY * 160 * dt; anim.bounceV *= Math.exp(-7 * dt); anim.bounceY += anim.bounceV * dt;
  const cheerHop = state.mood === 'cheer' && L !== 'dead' && !isDecay() ? Math.abs(Math.sin(t * 4.5)) * 0.12 : 0;
  const hoverT = state._hover && L !== 'dead' ? 0.16 + Math.sin(t * 2.2) * 0.05 : 0; anim.hoverY = damp(anim.hoverY, hoverT, 3, dt);
  const br = bodyNow.round; // a round Stash breathes slower and deeper
  const breathe = Math.sin(t * (L === 'low' ? 1.2 : 2.1 - 0.7 * br)) * (reduceMotion ? 0.004 : 0.012 + 0.018 * br);
  const squash = act.name && WORKOUT_KIT[act.name] ? 1 : 1 - clamp(anim.bounceV * 0.02, -0.06, 0.06);
  root.scale.set(anim.scale / Math.sqrt(squash), anim.scale * squash, anim.scale / Math.sqrt(squash));
  root.position.y = Math.max(0, anim.bounceY) + cheerHop + anim.hoverY;
  root.rotation.y = (anim.spin > 0 ? (1 - anim.spin) * Math.PI * 2 : 0) + (anim.facing || 0);
  bodyG.scale.y = 1 + breathe; headPivot.position.y = (stage === 'baby' ? 0.1 : 0.74 - 0.07 * br) + breathe * 0.6; // no neck when round: the head rests on the tummy

  // action clock
  if (act.name) { const keep = ACTIONS[act.name].care && L !== 'dead'; act.t += dt; if (act.t >= act.dur || (L !== 'ok' && !keep)) endAction(L !== 'ok' && !keep); } // care sequences play on low battery
  updateBedtime(dt, t);
  seqTick(dt, t); // switched off, the rack, the queue (Sequences)
  // sweat: builds while Stash works out and dries off slowly afterwards; drips, and steam when it's really going
  const effort = act.name ? act.effort || 0 : 0;
  anim.sweat = clamp((anim.sweat || 0) + (effort ? effort * 0.2 : L === 'ok' ? -0.045 : -0.3) * dt, 0, 1);
  if (L === 'ok' && stage !== 'baby' && anim.sweat > 0.12 && Math.random() < dt * anim.sweat * 2.4) drip();
  if (L === 'ok' && stage !== 'baby' && anim.sweat > 0.5 && effort > 0.7 && t > (anim.nextHeat || 0)) {
    anim.nextHeat = t + rand(0.5, 1.1); headG.getWorldPosition(tmpV);
    emit('glow', tmpV.clone().add(new THREE.Vector3(rand(-0.4, 0.4), 0.6 * anim.scale, rand(-0.1, 0.2))), { v: new THREE.Vector3(rand(-0.05, 0.05), 0.45, 0), size: 0.1, grow: 1.6, life: 1.1, wob: 0.25, color: 0xe2e8f0 });
  }
  // pose
  const p = poseTarget(t);
  // arms move on a spring (a natural ease in and out, not a snap), slow and heavy when shut down
  const w = L === 'dead' ? 4 : 12.5, z = 0.9;
  ARM_KEYS.forEach((key) => { const v = (armV[key] || 0) + (w * w * (p[key] - arms[key]) - 2 * z * w * (armV[key] || 0)) * dt; armV[key] = v; arms[key] += v * dt; });
  const snap = (act.rm && isSeq(act.name)) || anim.snap > 0; anim.snap = Math.max(0, (anim.snap || 0) - dt); // reduced motion: sequences hold still poses
  const dS = snap ? 10 : dt;
  if (act.name === 'jacks' || snap) ARM_KEYS.forEach((key) => { arms[key] = p[key]; armV[key] = 0; });
  const tr = act.strain ? Math.sin(t * 43) * 0.03 * act.strain : 0; // arms shaking at the top of a hard rep
  armL.g.rotation.set(arms.lx + tr, 0, arms.lz); armL.elbow.rotation.set(arms.lex - tr, 0, arms.lez);
  armR.g.rotation.set(arms.rx - tr, 0, arms.rz); armR.elbow.rotation.set(arms.rex + tr, 0, arms.rez);
  // hands: the holding hand turns upright so its cup stays level; free hands follow the forearm
  [armL, armR].forEach((a) => {
    const want = a === armL ? (state._held && stage !== 'baby' && !act.freeHands ? 1 : 0) : (act.rightUpright || 0);
    a.upright = damp(a.upright, want, 10, dt);
  });
  standHandsUp();
  const shift = L === 'ok' && !act.name ? Math.sin(t * 0.7) * 0.018 : 0; // weight shifts from foot to foot
  anim.lean = damp(anim.lean, p.lean + shift, L === 'dead' ? 1.6 : 5, dS); torso.rotation.z = anim.lean;
  const deadK = L === 'dead' ? 1.6 : 7;
  headPivot.rotation.z = damp(headPivot.rotation.z, p.headZ, deadK, dS) + (act.strain ? Math.sin(t * 37) * 0.012 * act.strain : 0);
  headPivot.rotation.x = damp(headPivot.rotation.x, p.headX + (canLook ? -anim.look.y * 0.12 : 0), deadK, dS);
  headG.rotation.y = damp(headG.rotation.y, act.headY !== null && act.headY !== undefined ? act.headY : canLook ? anim.look.x * 0.28 : 0, 6, dS);
  // walking: move across the stage, face the way it goes, swing the legs
  anim.walkX = damp(anim.walkX || 0, act.walkX || 0, 4, dS);
  anim.facing = damp(anim.facing || 0, act.facing || 0, 5, dS);
  root.position.x = anim.walkX;
  root.position.y += anim.bob = damp(anim.bob || 0, act.bob || 0, 6, dS);
  anim.legX = damp(anim.legX || 0, act.legX || 0, 6, dS);
  legs.forEach((lg, i) => { lg.position.y = -HIP_Y; lg.position.z = 0; lg.rotation.x = Math.sin((act.step || 0) + i * Math.PI) * (act.stepAmp || 0) + anim.legX + (act.legKick || 0) * (i ? -1 : 1); });
  torso.rotation.y = act.sway || 0;
  // lying down and sitting up: the torso turns about the hips and the legs turn about the hips,
  // lifted so the lowest point of the body (or the head) rests on the floor, mat or bench
  anim.tilt = damp(anim.tilt || 0, act.tilt || 0, 4.5, dt); anim.legTilt = damp(anim.legTilt || 0, act.legTilt || 0, 4.5, dt);
  torso.rotation.x = anim.tilt; legsG.rotation.x = anim.legTilt;
  const wantLift = act.floorY !== undefined && act.floorY !== null ? lieLift(anim.tilt, act.floorY, act.headFree) * (act.liftK ?? 1) : 0;
  anim.lift = damp(anim.lift || 0, wantLift, 7, dt);
  torso.position.set(0, HIP_Y - HIP_Y * Math.cos(anim.tilt) + anim.lift, -HIP_Y * Math.sin(anim.tilt));
  if (act.floorY !== undefined && act.floorY !== null) {
    // the formula is close for a round (stretched) body; measure the real lowest point and make up the rest
    const lowB = Math.min(lowestY(body), shirt.visible ? lowestY(shirt, (HEM_Y - BODY_Y) / shirt.scale.y) : 9), lowH = lowestY(headShell), k = act.liftK ?? 1; // a top rests on the bench, not the body inside it
    const need = act.headFree ? Math.max(act.floorY * k + 0.004 - lowB, 0.012 - lowH) : act.floorY * k + 0.004 - Math.min(lowB, lowH);
    if (need > 0) { torso.position.y += need; anim.lift += need; }
  }
  updateBody(dt, t);
  // the backrest sits right behind the back (a top makes the back a little deeper)
  if (benchBack.visible) benchBack.position.set(0, 0.5 * bodyG.scale.y, -(BODY[2] * bodyG.scale.z * (shirt.visible ? shirt.scale.z : 1) + 0.006));
  // gym kit pops up out of the floor with a little overshoot
  for (const o of [benchKit, pilatesMat, treadmill]) {
    if (!o.visible || (o.userData.pop ?? 1) >= 1) continue;
    o.userData.pop = Math.min(1, o.userData.pop + dt * 2.6); const q = o.userData.pop, k = 1 + 2.2 * Math.pow(q - 1, 3) + 1.2 * Math.pow(q - 1, 2);
    const b0 = o.userData.base || tmpV.set(1, 1, 1); o.scale.set(b0.x, b0.y * Math.max(0.001, k), b0.z); // rises out of the floor; never shrinks into Stash
  }
  updateWorkoutFootwork();
  // Clip the hem with this frame's final transform, including the workout lean and body size.
  if (shirt.visible) { bodyG.updateWorldMatrix(true, false); hemPlane.normal.set(0, 1, 0); hemPlane.constant = -HEM_Y; hemPlane.applyMatrix4(bodyG.matrixWorld); }
  // the held thing: rest pose plus whatever the action does with it
  const held = state._held && built.get(state._held);
  if (held && anim.heldBack) { if (anim.t < anim.heldBack) held.visible = false; else { held.visible = !anim.kit && !bedKit.visible; anim.heldBack = 0; } } // not picked up again in bed
  if (held) {
    const it = act.item || {};
    held.position.set(it.x || 0, (held.userData.baseY || 0) + (it.y || 0), it.z || 0);
    held.rotation.set(it.rx || 0, it.ry || 0, it.rz || 0);
  }
  // the antenna is on a spring: it lags behind the head and wobbles when Stash hops or turns
  {
    const hz = headPivot.rotation.z + torso.rotation.z, hx = headPivot.rotation.x, hop = root.position.y;
    const drive = (anim.antPrev ? { z: hz - anim.antPrev.z, x: hx - anim.antPrev.x, y: hop - anim.antPrev.y } : { z: 0, x: 0, y: 0 });
    anim.antPrev = { z: hz, x: hx, y: hop };
    anim.antV = anim.antV || { z: 0, x: 0 }; anim.ant = anim.ant || { z: 0, x: 0 };
    const restZ = L === 'dead' ? -0.9 : power.lit < 0.5 ? -0.5 * (1 - power.lit * 2) : Math.sin(t * 3) * 0.03, restX = power.off ? 0.2 : 0; // switched off: it droops
    anim.antV.z += (-drive.z * 40 + (restZ - anim.ant.z) * 120 * dt) ; anim.antV.x += (-drive.x * 40 - drive.y * 12 + (restX - anim.ant.x) * 120 * dt);
    anim.antV.z *= Math.exp(-6 * dt); anim.antV.x *= Math.exp(-6 * dt);
    anim.ant.z = clamp(anim.ant.z + anim.antV.z * dt, -1.0, 1.0); anim.ant.x = clamp(anim.ant.x + anim.antV.x * dt, -0.6, 0.6);
    antenna.rotation.z = anim.ant.z; antenna.rotation.x = anim.ant.x;
  }
  // glitch screen jitter
  screenFull.position.x = screenBaby.position.x = L === 'glitch' && Math.random() < 0.15 ? rand(-0.01, 0.01) : 0;

  // colours (fade to grey when shut down)
  const dead = L === 'dead';
  const tgtShell = dead ? tmpCol.set(DEAD_SHELL.shell) : lookTargets.shell;
  M.shell.color.lerp(tgtShell, 1 - Math.exp(-4 * dt));
  M.shell.sheenColor.copy(M.shell.color); // a white sheen washed every light shell out to white
  M.shade.color.lerp(dead ? tmpCol2.set(DEAD_SHELL.shade) : lookTargets.shade, 1 - Math.exp(-4 * dt));
  M.sleeve.color.lerp(dead && !shirt.visible ? tmpCol3.set(DEAD_SHELL.shell) : lookTargets.sleeve, 1 - Math.exp(-6 * dt));
  M.fore.color.lerp(dead && !(shirt.visible && lookTargets.longSleeve) ? tmpCol7.set(DEAD_SHELL.shell) : lookTargets.fore, 1 - Math.exp(-6 * dt));
  M.leg.color.lerp(dead ? tmpCol4.set(DEAD_SHELL.shade) : lookTargets.leg, 1 - Math.exp(-6 * dt));
  const led = effectiveLed();
  ledCol.set(led);
  if (anim.camFlash > 0) { anim.camFlash = Math.max(0, anim.camFlash - dt * 4.5); }
  flashLight.intensity = (anim.camFlash || 0) * 9; renderer.toneMappingExposure = 0.86 + (anim.camFlash || 0) * 0.55;
  let ledI = stage === 'grown' ? 2.6 : 1.6; if (L === 'low') ledI = 0.8; if (dead) ledI = 0; if (anim.flash > 0) ledI += anim.flash * 6;
  const litK = power.lit; ledI *= litK; // switched off: its lights go out (Sequences)
  if (L === 'critical') { if (Math.random() < 0.08) anim.flicker = rand(0.15, 1); else anim.flicker = damp(anim.flicker, 1, 4, dt); ledI *= anim.flicker; }
  M.led.emissive.copy(ledCol); M.led.emissiveIntensity = ledI;
  podRingMat.emissive.copy(ledCol); podRingMat.emissiveIntensity = dead ? 0 : ledI * 0.55;
  halo.material.color.copy(ledCol); halo.material.opacity = ((L === 'low' ? 0.4 : 0.9) + anim.flash * 0.6) * litK; halo.scale.setScalar(0.5 + Math.sin(t * 3) * 0.04 + anim.flash * 0.5);
  chestHalo.material.color.copy(ledCol); chestHalo.material.opacity = dead ? 0 : 0.7 * litK; chestHalo.visible = !dead;
  ledLight.color.copy(ledCol); ledLight.intensity = dead ? 0 : (L === 'low' ? 0.35 : 0.9) * (L === 'critical' ? anim.flicker : 1) * litK;
  screenMat.emissiveIntensity = dead ? 0.6 : (L === 'low' ? 0.85 : 1.3) * (0.45 + 0.55 * litK); screenGlowMat.color.setScalar(screenMat.emissiveIntensity / 1.3); // the glow dims with it

  // face
  const fp = faceParams(t);
  if (fp.expr === 'asleep') fp.snore = Math.round(Math.exp(-snorePhase(t) * 5) * 10) / 10;
  fp.tired = L === 'ok' && isLate() && !inBed() && ['dots', 'big', 'cat', 'robot', 'smirk', 'tongue', 'shy', 'sparkle', 'pixel', 'wink', 'heart', 'star', 'money'].includes(fp.expr);
  fp.chub = Math.round(bodyNow.round * 10) / 10; // eating out shows in the cheeks too
  fp.sweat = L === 'ok' && stage !== 'baby' ? Math.round(anim.sweat * 10) / 10 : 0;
  const key2 = [fp.chub, fp.expr, fp.col, (fp.glow || 0).toFixed(2), Math.round((fp.lx || 0) * 30), Math.round((fp.ly || 0) * 30), Math.round((fp.blink || 0) * 12), fp.crt ? fp.crt.toFixed(3) : 0, fp.progress ? fp.progress.toFixed(2) : 0, fp.expr === 'glitch' || fp.expr === 'dizzy' || fp.expr === 'buzzed' || fp.expr === 'pant' || fp.expr === 'strain' || fp.expr === 'matrix' || fp.sweat > 0.05 ? fp.t.toFixed(2) : 0, fp.sweat, fp.mask || '', fp.fangs ? 1 : 0, fp.snore ?? '', fp.tired ? 1 : 0].join('|');
  if (key2 !== faceKey) { faceKey = key2; drawFace(faceCtx, FW, FH, fp); faceTex.needsUpdate = true; }

  // shut-down plant + grass
  const plantT = dead && t - anim.deadAt > 1.4 ? 1 : 0;
  anim.plant = damp(anim.plant, plantT, plantT ? 1.3 : 4, dt);
  plant.visible = anim.plant > 0.01; grass.visible = plant.visible;
  const ease = anim.plant < 1 ? 1 - Math.pow(1 - anim.plant, 3) : 1;
  plant.scale.setScalar(Math.max(0.001, ease * (stage === 'baby' ? 0.75 : 1)));
  plant.rotation.z = Math.sin(t * 1.4) * 0.05 + Math.sin(t * 18) * 0.12 * anim.plantWiggle;
  grass.scale.setScalar(Math.max(0.001, ease));

  // ambient particles
  if (L === 'low' && t > anim.nextZ) { anim.nextZ = t + 1.3; headG.getWorldPosition(tmpV); emit('z', tmpV.clone().add(new THREE.Vector3(0.55, 0.45, 0.1)), { v: new THREE.Vector3(0.12, 0.35, 0), size: 0.18, life: 2.2, grow: 0.4, wob: 0.3 }); }
  if (L === 'critical' && t > anim.nextSpark) { anim.nextSpark = t + rand(0.4, 1.4); sparks(6); if (Math.random() < 0.4) SFX.zap(); }
  if (state.mood === 'cheer' && !isDecay() && L !== 'dead' && t > anim.nextCheer) { anim.nextCheer = t + 0.9; headG.getWorldPosition(tmpV); popCoin(tmpV.clone().add(new THREE.Vector3(0, 0.6, 0)), 1, 1.4); }
  if (state._held === 'coffee' && t > (anim.nextSteam || 0)) { anim.nextSteam = t + 0.5; const it = built.get('coffee'); if (it && visibleChain(it)) { it.getWorldPosition(tmpV); emit('glow', tmpV.clone().add(new THREE.Vector3(rand(-0.02, 0.02), 0.17, 0)), { v: new THREE.Vector3(rand(-0.03, 0.03), 0.18, 0), size: 0.07, life: 1.8, grow: 1.2, wob: 0.2, color: 0xcbd5e1 }); } }
  anim.sparkle -= dt;
  if (anim.sparkle <= 0) { anim.sparkle = 0.35; built.forEach((o) => { if (o.visible && o.userData.sparkle && visibleChain(o)) { const bx = new THREE.Box3().setFromObject(o); if (!bx.isEmpty()) emit('star', new THREE.Vector3(rand(bx.min.x, bx.max.x), rand(bx.min.y, bx.max.y), bx.max.z + 0.02), { size: rand(0.05, 0.1), life: 0.5, add: true }); } }); }
  // scene mood
  const blackShell = shellDef().id === 'black' && !dead;
  hemi.intensity = damp(hemi.intensity, dead ? 0.6 : 0.85, 3, dt);
  rim.color.lerp(dead ? tmpCol5.set('#94a3b8') : tmpCol5.set('#7dd3fc'), 1 - Math.exp(-3 * dt));
  rim.intensity = damp(rim.intensity, blackShell ? 2.6 : 1.7, 3, dt); // a black shell needs a stronger rim to read
  key.intensity = damp(key.intensity, dead ? 1.7 : 2.3, 3, dt);
  ringMat.color.lerp(dead ? tmpCol6.set('#64748b') : tmpCol6.set(effectiveLed() === '#000000' ? '#34d399' : effectiveLed()), 1 - Math.exp(-3 * dt));
  stageEl.classList.toggle('dead', dead);
  scene.background = dead ? BG.dead : BG.live;
  blob.scale.setScalar(anim.scale * (1 - Math.min(0.5, root.position.y)));
  updateTomb(dt, t); // Stash Bot fades and its gravestone rises (Gravestone)

  animated.forEach((a) => a.fn(t, dt));
  // keep the arms clear of Stash and what it wears, then fit the soft things to Stash and the arms as they are this frame
  root.updateMatrixWorld(true);
  if (fitOn) { const t0 = performance.now(); if (!(anim.kit === 'bench' && act.benchPress)) clearArms(); /* the bench press solves both arms to the bar itself */ const t1 = performance.now(); settleWorn(); fitMs.arms += t1 - t0; fitMs.settle += performance.now() - t1; fitMs.frames++; }
  // the founder's code keeps falling (only drawn while the set is worn)
  const w0 = state.wear;
  if (w0.glasses === 'foundershades' && !dead) founderCode.step(dt);
  codeCurtain.visible = w0.hat === 'foundercap' && !dead && !anim.kit; // not at the gym: the cap is off
  if (codeCurtain.visible) { codeCurtain.userData.step(dt); codeCurtain.material.opacity = (L === 'ok' ? 0.7 : 0.3) * (0.92 + Math.sin(t * 2.3) * 0.08); }
  seqLate(dt, t); // things in flight and in hand, after the arms are final (Sequences)
  updateParts(dt); updateCoins(dt);
}
const tmpCol = new THREE.Color(), tmpCol2 = new THREE.Color(), tmpCol3 = new THREE.Color(), tmpCol4 = new THREE.Color(), tmpCol5 = new THREE.Color(), tmpCol6 = new THREE.Color(), tmpCol7 = new THREE.Color(), ledCol = new THREE.Color();

/* =====================================================================
   Camera framing
   ===================================================================== */
let baseDist = 5;
function resize() {
  const r = stageEl.getBoundingClientRect(); const w = Math.max(1, r.width), h = Math.max(1, r.height);
  renderer.setSize(w, h, false); camera.aspect = w / h;
  const tanH = Math.tan(THREE.MathUtils.degToRad(camera.fov / 2));
  const dV = 1.9 / tanH, dH = 1.25 / (tanH * camera.aspect);
  const nd = Math.max(dV, dH);
  const dir = camera.position.clone().sub(controls.target); const cur = dir.length();
  dir.setLength(cur * (nd / baseDist)); camera.position.copy(controls.target).add(dir); baseDist = nd;
  controls.minDistance = nd * 0.5; controls.maxDistance = nd * 1.7;
  camera.updateProjectionMatrix();
  if (composer) { composer.setPixelRatio(renderer.getPixelRatio()); composer.setSize(w, h); }
  if (bloomComposer) { bloomComposer.setPixelRatio(renderer.getPixelRatio()); bloomComposer.setSize(w, h); }
  if (anim.paused) draw(); // a resize clears the canvas; keep the still frame
}
new ResizeObserver(resize).observe(stageEl);

// The new hats extend beyond the old bare-head frame. Cache their mesh bounds in
// head space so a glow sprite cannot zoom the camera out, and animation cannot
// make the dashboard camera pump in and out on every nod.
const FRAMED_HATS = new Set(['halo', 'wizard', 'viking', 'cowboy', 'propeller']);
function headWearBounds() {
  const id = state.wear.hat, o = id && built.get(wornKey('hat', id));
  if (!FRAMED_HATS.has(id) || !o || !visibleChain(o)) return null;
  if (!o.userData.headBounds) {
    headG.updateWorldMatrix(true, true);
    const hd = hatFit(stageOf()), inv = headG.matrixWorld.clone().invert();
    const box = new THREE.Box3(new THREE.Vector3(...hd.half).negate(), new THREE.Vector3(...hd.half));
    o.traverseVisible((m) => {
      if (!m.isMesh || m.userData.noHit) return;
      if (!m.geometry.boundingBox) m.geometry.computeBoundingBox();
      box.union(m.geometry.boundingBox.clone().applyMatrix4(new THREE.Matrix4().multiplyMatrices(inv, m.matrixWorld)));
    });
    o.userData.headBounds = box.expandByScalar(0.04); // the halo bob and spinning tip
  }
  return o.userData.headBounds;
}

// Glide the camera to what was just picked: head things, body things, or round the back for capes and wings.
const SLOT_FOCUS = { hat: 'head', glasses: 'head', top: 'body', neck: 'body', bag: 'body', hand: 'body', watch: 'body', back: 'back' };
const camMove = { on: false, t: 0, fromT: new THREE.Vector3(), toT: new THREE.Vector3(), from: new THREE.Spherical(), to: new THREE.Spherical() };
function focusOn(kind) {
  lastFocus = kind || 'all'; returnAt = 0;
  if (reduceMotion) return;
  const baby = stageOf(state.life) === 'baby';
  if (baby && kind !== 'all') kind = 'head';
  const tgt = new THREE.Vector3(); const cur = new THREE.Spherical().setFromVector3(camera.position.clone().sub(controls.target));
  let dist = 1, theta = Math.abs(cur.theta) > 1.1 ? 0.3 * Math.sign(cur.theta || 1) : cur.theta, phi = 1.42;
  if (kind === 'head') {
    headG.getWorldPosition(tgt); tgt.y += 0.04; dist = 0.64;
    const bounds = headWearBounds();
    if (bounds) {
      const sphere = bounds.clone().applyMatrix4(headG.matrixWorld).getBoundingSphere(new THREE.Sphere());
      const halfV = THREE.MathUtils.degToRad(camera.fov / 2), halfH = Math.atan(Math.tan(halfV) * camera.aspect);
      tgt.copy(sphere.center); dist = Math.max(dist, sphere.radius * 1.12 / Math.sin(Math.min(halfV, halfH)) / baseDist);
    }
  }
  else if (kind === 'body') { body.getWorldPosition(tgt); tgt.y += 0.08; dist = 0.56; phi = 1.4; }
  else if (kind === 'back') { body.getWorldPosition(tgt); tgt.y += 0.26; dist = 0.86; theta = 2.45; phi = 1.32; }
  else { tgt.set(0, 0.9, 0); theta = 0.18; phi = 1.45; }
  camMove.fromT.copy(controls.target); camMove.toT.copy(tgt);
  camMove.from.copy(cur); camMove.to.set(baseDist * dist, phi, theta);
  let dth = camMove.to.theta - camMove.from.theta; while (dth > Math.PI) dth -= Math.PI * 2; while (dth < -Math.PI) dth += Math.PI * 2; camMove.to.theta = camMove.from.theta + dth;
  camMove.t = 0; camMove.on = true;
}
function updateCam(dt) {
  if (returnAt && anim.t > returnAt) focusOn(lastFocus); // drift back to a good view after a spin
  if (!camMove.on) return;
  camMove.t = Math.min(1, camMove.t + dt / 0.9); const e = camMove.t < 0.5 ? 2 * camMove.t * camMove.t : 1 - Math.pow(-2 * camMove.t + 2, 2) / 2;
  controls.target.lerpVectors(camMove.fromT, camMove.toT, e);
  const s = new THREE.Spherical(lerp(camMove.from.radius, camMove.to.radius, e), lerp(camMove.from.phi, camMove.to.phi, e), lerp(camMove.from.theta, camMove.to.theta, e));
  camera.position.copy(controls.target).add(new THREE.Vector3().setFromSpherical(s));
  if (camMove.t >= 1) camMove.on = false;
}
let lastFocus = 'all', returnAt = 0;
canvas.addEventListener('pointerdown', () => { camMove.on = false; returnAt = 0; });
canvas.addEventListener('pointerup', () => { returnAt = anim.t + 5; });

// A flick keeps Stash turning and slows it to a stop, like a spinning top. OrbitControls' own damping
// stops a spin within a fraction of a second, which read as the drag catching. The host is told while
// a finger is down, so a scrolling screen round the stage can hold still instead of taking the drag.
const SPIN_AXIS = new THREE.Vector3(0, 1, 0), spinOff = new THREE.Vector3();
const flick = { v: 0, last: 0, down: false };
canvas.addEventListener('pointerdown', () => { flick.down = true; flick.v = 0; flick.last = controls.getAzimuthalAngle(); emitHost('drag', { on: true }); });
const endFlick = () => {
  if (!flick.down) return;
  flick.down = false; emitHost('drag', { on: false });
  if (Math.abs(flick.v) < 0.8 || reduceMotion) flick.v = 0; // a slow drag places Stash; only a flick coasts
  flick.v = clamp(flick.v, -9, 9);
};
canvas.addEventListener('pointerup', endFlick); canvas.addEventListener('pointercancel', endFlick);
function coastSpin(dt) {
  if (flick.down || !flick.v) return;
  if (camMove.on || !controls.enabled) { flick.v = 0; return; }
  spinOff.copy(camera.position).sub(controls.target).applyAxisAngle(SPIN_AXIS, flick.v * dt);
  camera.position.copy(controls.target).add(spinOff);
  flick.v *= Math.exp(-1.3 * dt);
  if (Math.abs(flick.v) < 0.05) flick.v = 0;
}
function trackSpin(dt) {
  const a = controls.getAzimuthalAngle();
  if (flick.down && dt > 0) {
    let d = a - flick.last; while (d > Math.PI) d -= Math.PI * 2; while (d < -Math.PI) d += Math.PI * 2;
    flick.v = lerp(flick.v, d / dt, 0.4);
  }
  flick.last = a;
}

/* =====================================================================
   Keeping clear. Stash changes shape and moves (a round body, a head that
   tips forward, arms that swing), so worn things are fitted again every frame:
   - soft things round the neck (collars, scarves, chains, the hood) are pushed
     out of the head, the ear pods, the top and the body, so they squash into
     the gap under the head the way fabric does; firm bits (a pendant, a bow tie)
     move as one piece;
   - each arm turns at the shoulder just enough that the sleeve, the hand, the
     watch and whatever it holds stay clear of Stash and of everything it wears.
   The clipping check below tests the same shapes, so the two agree.
   ===================================================================== */
function sdRoundBox(p, half, r) {
  const qx = Math.abs(p.x) - (half[0] - r), qy = Math.abs(p.y) - (half[1] - r), qz = Math.abs(p.z) - (half[2] - r);
  const ox = Math.max(qx, 0), oy = Math.max(qy, 0), oz = Math.max(qz, 0);
  return Math.sqrt(ox * ox + oy * oy + oz * oz) + Math.min(Math.max(qx, Math.max(qy, qz)), 0) - r;
}
// The same distances, and the outward direction at p (written to n).
function sdRoundBoxN(p, half, r, n) {
  const qx = Math.abs(p.x) - (half[0] - r), qy = Math.abs(p.y) - (half[1] - r), qz = Math.abs(p.z) - (half[2] - r);
  const ox = Math.max(qx, 0), oy = Math.max(qy, 0), oz = Math.max(qz, 0), L = Math.sqrt(ox * ox + oy * oy + oz * oz);
  if (L > 1e-9) n.set(Math.sign(p.x) * ox / L, Math.sign(p.y) * oy / L, Math.sign(p.z) * oz / L);
  else if (qx >= qy && qx >= qz) n.set(p.x < 0 ? -1 : 1, 0, 0); else if (qy >= qz) n.set(0, p.y < 0 ? -1 : 1, 0); else n.set(0, 0, p.z < 0 ? -1 : 1);
  return L + Math.min(Math.max(qx, qy, qz), 0) - r;
}
function sdCapsuleN(p, r, L, n) { n.set(p.x, p.y - clamp(p.y, -L / 2, L / 2), p.z); const l = n.length(); if (l > 1e-9) n.divideScalar(l); else n.set(1, 0, 0); return l - r; }
function sdSphereN(p, r, n) { const l = p.length(); if (l > 1e-9) n.copy(p).divideScalar(l); else n.set(0, 1, 0); return l - r; }
const sdCapsule = (p, r, L) => Math.hypot(p.x, p.y - clamp(p.y, -L / 2, L / 2), p.z) - r;

// Stash's own shapes, each exact in its mesh's own space. k turns their distances into (at least) world distances.
const solid = (name, m, d, br, side) => ({ name, m, d, br, side, inv: new THREE.Matrix4(), k: 1, c: new THREE.Vector3(), r: 0 }); // br: bounding radius, own space
const SOLID = {
  head: Object.assign(solid('head', headShell, (p, n) => sdRoundBoxN(p, HEAD, HEAD_R, n), 0.98), { under: (p) => underside(p, HEAD, HEAD_R) }),
  babyHead: Object.assign(solid('head', podShell, (p, n) => sdRoundBoxN(p, POD, POD_R, n), 0.93), { under: (p) => underside(p, POD, POD_R) }),
  body: solid('body', body, (p, n) => sdRoundBoxN(p, BODY, BODY_R, n), 0.63),
  top: solid('top', shirt, (p, n) => (p.y < (HEM_Y - BODY_Y) / shirt.scale.y ? (n.set(0, -1, 0), 9) : sdRoundBoxN(p, BODY, BODY_R, n)), 0.63), // it stops at the hem
  ears: pods.map((m) => solid('ear', m, (p, n) => sdSphereN(p, 0.135, n), 0.135)),
  legs: legs.flatMap((g) => [solid('leg', g.children[0], (p, n) => sdCapsuleN(p, 0.1, 0.14, n), 0.17), solid('leg', g.children[1], (p, n) => sdSphereN(p, 0.12, n), 0.12)]),
  // the upper arm only from its middle down: its top half is the shoulder joint, inside the body and the top by design
  arms: [armL, armR].map((a, i) => { const sd = i ? 'R' : 'L'; return [solid('upper', a.upper, (p, n) => (_u.copy(p).y += 0.03, sdCapsuleN(_u, 0.074, 0.06, n)), 0.11, sd), solid('fore', a.fore, (p, n) => sdCapsuleN(p, 0.068, 0.1, n), 0.12, sd), solid('hand', a.palm, (p, n) => sdSphereN(p, 1, n), 1, sd)]; }),
};
// The height of a rounded box's underside straight below p (own space), or null if p is not over it.
function underside(p, half, r) { const dx = Math.max(Math.abs(p.x) - (half[0] - r), 0), dz = Math.max(Math.abs(p.z) - (half[2] - r), 0), q = r * r - dx * dx - dz * dz; return q > 0 ? -(half[1] - r) - Math.sqrt(q) : null; }
SOLID.top.lip = (p, n) => sdRoundBoxN(p, BODY, BODY_R, n); // the whole shape, hem and all: remembered distances need a smooth one
const colLen = (e, i) => Math.hypot(e[i], e[i + 1], e[i + 2]);
function ready(s) { s.inv.copy(s.m.matrixWorld).invert(); const e = s.m.matrixWorld.elements; s.k = Math.min(colLen(e, 0), colLen(e, 4), colLen(e, 8)); s.c.setFromMatrixPosition(s.m.matrixWorld); s.r = s.br * Math.max(colLen(e, 0), colLen(e, 4), colLen(e, 8)); return s; }
// The solids a mesh could touch (its bounding sphere, world, plus room).
function near(m, list, room = 0.02) { if (!m.geometry.boundingSphere) m.geometry.computeBoundingSphere(); _sph.copy(m.geometry.boundingSphere).applyMatrix4(m.matrixWorld); return list.filter((s) => s.c.distanceTo(_sph.center) < s.r + _sph.radius + room); }
// What Stash is made of this frame (head, ear pods, body, top, legs), ready to test against.
function stashSolids() {
  if (stageOf() === 'baby') return [ready(SOLID.babyHead)];
  const out = [SOLID.head, SOLID.body];
  if (shirt.visible) out.push(SOLID.top);
  SOLID.ears.forEach((s) => { if (s.m.visible) out.push(s); });
  return out.concat(SOLID.legs).map(ready);
}
const _u = new THREE.Vector3(), _q = new THREE.Vector3(), _n = new THREE.Vector3(), _n2 = new THREE.Vector3(), _p = new THREE.Vector3(), _w = new THREE.Vector3(), _w2 = new THREE.Vector3(), _a3 = new THREE.Vector3(), _b3 = new THREE.Vector3();
const _hitAt = new THREE.Vector3(), _hitPush = new THREE.Vector3(), _inv = new THREE.Matrix4(), _T = new THREE.Matrix4(), _qa = new THREE.Quaternion(), _qp = new THREE.Quaternion(), _sph = new THREE.Sphere();
const FIT_GAP = 0.006, ARM_GAP = 0.008;
let fitOn = true; // debug.fit(false) shows the scene without it
const fitMs = { arms: 0, settle: 0, frames: 0 }; // debug.fitMs: time spent fitting
// Moves world point p until it is `gap` clear of every solid (a few rounds: clearing one can press into another). True if it moved.
// The head pushes things worn below it down and out through its underside, so a head tipping forward squashes a collar onto
// the chest instead of pushing it out through the face; only where there is no room below (a round body, where the head
// sinks into the tummy) do they go out sideways, round the base of the head.
function pushOut(p, list, gap) {
  let moved = false;
  for (let round = 0; round < 8; round++) {
    let any = false;
    for (const s of list) {
      if (s.c.distanceToSquared(p) > (s.r + gap) * (s.r + gap)) continue; // nowhere near it
      _q.copy(p).applyMatrix4(s.inv); const d = s.d(_q, _n) * s.k; if (d >= gap) continue;
      if (s.under && d < 0 && inBody(p, list)) return moved; // inside the head and the body at once: inside Stash, out of sight
      const y = s.under && round < 4 && _q.y < 0 ? s.under(_q) : null;
      if (y !== null) _q.y = y - gap / s.k - 1e-4; else _q.addScaledVector(_n, (gap - d) / s.k + 1e-4);
      p.copy(_q).applyMatrix4(s.m.matrixWorld); any = true;
    }
    if (!any) break; moved = true;
  }
  return moved;
}
// Where the head sinks into the body (more so on a round body, or a head tipped forward) a point inside both is inside
// Stash's own solid: nothing there can be seen.
function inBody(p, list) {
  for (const s of list) { if ((s.name === 'body' || s.name === 'top') && (_u.copy(p).applyMatrix4(s.inv), s.d(_u, _n2) < 0)) return true; } // own scratch: pushOut still needs _n
  return false;
}
// soft: every point is pushed clear on its own (fabric squashes). firm: the piece moves as one (a pendant, a bow tie).
// Firm pieces are the neck things whose matrix updateBody sets every frame, so the move never builds up.
function soft(m) {
  const g = m.geometry; g.computeBoundingSphere(); g.boundingSphere.radius += 0.25;
  m.userData.soft = { rest: Float32Array.from(g.attributes.position.array), restN: Float32Array.from(g.attributes.normal.array) };
  return m;
}
const firm = (o) => { o.userData.firm = true; return o; };
const _cms = Array.from({ length: 24 }, () => new THREE.Matrix4()), _moveBy = [], _d0s = [];
const boxCorners = (r) => { const b = new THREE.Box3(); for (let i = 0; i < r.length; i += 3) b.expandByPoint(_q.set(r[i], r[i + 1], r[i + 2])); return [0, 1, 2, 3, 4, 5, 6, 7].map((c) => [c & 1 ? b.max.x : b.min.x, c & 2 ? b.max.y : b.min.y, c & 4 ? b.max.z : b.min.z]); };
function settleSoft(m, list) {
  const sf = m.userData.soft, pos = m.geometry.attributes.position;
  if (sf.live) sf.rest.set(pos.array); // reshaped this frame: that shape is the rest
  list = near(m, list, FIT_GAP);
  // dressed over the top (and the body's shape) once, when they change; each frame only what moves needs fixing
  const key = sf.live ? 'live' : (shirt.visible ? state.wear.top + shirt.scale.x : 'bare') + ':' + Math.round(bodyNow.round * 10) + ':' + Math.round(bodyNow.buff * 10);
  if (sf.key !== key) { sf.key = key; sf.dressed = Float32Array.from(sf.rest); if (!sf.live) dressSoft(m, sf, list); sf.fresh = true; }
  const r = sf.live ? sf.rest : sf.dressed, restore = !sf.live && (sf.moved || sf.fresh); // put back what was pushed last frame
  list.forEach((s, k) => _cms[k].multiplyMatrices(s.inv, m.matrixWorld)); // straight from the mesh into each solid
  // Each point's distance to each solid is remembered, with how far that solid has moved (relative to this thing) since:
  // a point can only have come closer by that much, so only points that could now touch are checked again.
  const cache = sf.cache || (sf.cache = new Map()), moveBy = _moveBy;
  if (sf.fresh || sf.live) { cache.clear(); sf.corners = boxCorners(r); }
  list.forEach((s, k) => {
    const C = _cms[k], e = C.elements; let c = cache.get(s), mv = 0;
    if (c) { const f = c.ref.elements; for (const [bx, by, bz] of sf.corners) mv = Math.max(mv, Math.hypot((e[0] - f[0]) * bx + (e[4] - f[4]) * by + (e[8] - f[8]) * bz + e[12] - f[12], (e[1] - f[1]) * bx + (e[5] - f[5]) * by + (e[9] - f[9]) * bz + e[13] - f[13], (e[2] - f[2]) * bx + (e[6] - f[6]) * by + (e[10] - f[10]) * bz + e[14] - f[14])); }
    if (!c || mv > 0.03) { // measure again
      if (!c) { c = { ref: new THREE.Matrix4(), d0: new Float32Array(pos.count) }; cache.set(s, c); }
      c.ref.copy(C); mv = 0; const d = s.lip || s.d;
      for (let i = 0; i < pos.count; i++) { const x = r[i * 3], y = r[i * 3 + 1], z = r[i * 3 + 2]; c.d0[i] = d(_q.set(e[0] * x + e[4] * y + e[8] * z + e[12], e[1] * x + e[5] * y + e[9] * z + e[13], e[2] * x + e[6] * y + e[10] * z + e[14]), _n); }
    }
    moveBy[k] = mv; _d0s[k] = c.d0;
  });
  _inv.copy(m.matrixWorld).invert(); let moved = 0;
  for (let i = 0; i < pos.count; i++) {
    const x = r[i * 3], y = r[i * 3 + 1], z = r[i * 3 + 2];
    let hit = false;
    for (let k = 0; k < list.length && !hit; k++) {
      if (_d0s[k][i] - moveBy[k] >= FIT_GAP / list[k].k) continue; // can't be touching
      const e = _cms[k].elements; _q.set(e[0] * x + e[4] * y + e[8] * z + e[12], e[1] * x + e[5] * y + e[9] * z + e[13], e[2] * x + e[6] * y + e[10] * z + e[14]); hit = list[k].d(_q, _n) * list[k].k < FIT_GAP;
    }
    if (hit && pushOut(_p.set(x, y, z).applyMatrix4(m.matrixWorld), list, FIT_GAP)) { moved++; _p.applyMatrix4(_inv); pos.setXYZ(i, _p.x, _p.y, _p.z); }
    else if (restore) pos.setXYZ(i, x, y, z);
  }
  if (moved || restore) pos.needsUpdate = true;
  // shading: worked out again only when the shape changed enough to show (a few points nudged a few mm don't)
  if (sf.fresh || Math.abs(moved - (sf.shaded || 0)) > pos.count * 0.02 || (restore && !moved) || (sf.live && moved)) {
    if (moved || sf.dressedBent) m.geometry.computeVertexNormals();
    else if (!sf.live) { m.geometry.attributes.normal.array.set(sf.restN); m.geometry.attributes.normal.needsUpdate = true; }
    sf.shaded = moved;
  }
  sf.moved = moved > 0; sf.fresh = false;
}
// The rest shape pushed clear of the body and the top (they only change with the outfit and the body's shape).
function dressSoft(m, sf, list) {
  const r = sf.dressed, under = list.filter((s) => s.name === 'body' || s.name === 'top');
  _inv.copy(m.matrixWorld).invert(); sf.dressedBent = false;
  for (let i = 0; i < r.length; i += 3) {
    _p.set(r[i], r[i + 1], r[i + 2]).applyMatrix4(m.matrixWorld);
    if (pushOut(_p, under, FIT_GAP * 1.5)) { _p.applyMatrix4(_inv); r[i] = _p.x; r[i + 1] = _p.y; r[i + 2] = _p.z; sf.dressedBent = true; }
  }
}
// The deepest point of a mesh (or group) inside any solid, if deeper than `worst`: sets _hitAt, and _hitPush (world) to clear it by `gap`.
// Returns the new worst depth (< 0), or `worst` unchanged.
function deepest(o, list, gap, step = 1, worst = 0) {
  o.traverseVisible((m) => {
    if (!m.isMesh || !m.userData.part) return;
    const touch = near(m, list, gap); if (!touch.length) return;
    const pos = m.geometry.attributes.position, st = pos.count > 900 ? step * 2 : step;
    for (let i = 0; i < pos.count; i += st) {
      _p.fromBufferAttribute(pos, i).applyMatrix4(m.matrixWorld);
      for (const s of touch) {
        _q.copy(_p).applyMatrix4(s.inv); const d = s.d(_q, _n) * s.k - gap;
        if (d < worst) { worst = d; _hitAt.copy(_p); _hitPush.copy(_q).addScaledVector(_n, -d / s.k + 1e-4).applyMatrix4(s.m.matrixWorld).sub(_p); }
      }
    }
  });
  return worst;
}
// True if every mesh of o is clear of every solid by its bounding sphere alone (most frames, for a pendant or a pearl).
function clearOf(o, list, gap = FIT_GAP) {
  let ok = true;
  o.traverseVisible((m) => {
    if (!ok || !m.isMesh) return; if (!m.geometry.boundingSphere) m.geometry.computeBoundingSphere();
    _sph.copy(m.geometry.boundingSphere).applyMatrix4(m.matrixWorld);
    for (const s of list) { if (s.c.distanceTo(_sph.center) > s.r + _sph.radius + gap) continue; _q.copy(_sph.center).applyMatrix4(s.inv); if (s.d(_q, _n) * s.k - _sph.radius < gap) { ok = false; return; } }
  });
  return ok;
}
function settleFirm(o, list) {
  // dressed over the top once (worked out against the body and top only), then each frame only what moves
  const key = (shirt.visible ? state.wear.top + shirt.scale.x : 'bare') + ':' + Math.round(bodyNow.round * 10);
  if (o.userData.firmKey !== key) {
    const before = o.matrix.clone(); nudgeFirm(o, list.filter((s) => s.name === 'body' || s.name === 'top'), FIT_GAP * 1.5);
    o.userData.dress = o.matrix.clone().multiply(before.clone().invert()); o.matrix.copy(before); o.userData.firmKey = key; // the move, in its parent's space
  }
  o.matrix.premultiply(o.userData.dress); o.matrixWorldNeedsUpdate = true;
  o.updateMatrixWorld(true); if (clearOf(o, list)) return;
  nudgeFirm(o, list);
}
function nudgeFirm(o, list, gap = FIT_GAP) {
  if (o.isMesh && o.geometry.type === 'SphereGeometry') { // a bead or a pearl: its centre and radius say it all
    const R = o.geometry.parameters.radius * Math.max(colLen(o.matrixWorld.elements, 0), colLen(o.matrixWorld.elements, 4), colLen(o.matrixWorld.elements, 8));
    _p.setFromMatrixPosition(o.matrixWorld); _w.copy(_p);
    if (pushOut(_p, list, gap + R)) { _a3.copy(_w); _b3.copy(_p); o.parent.worldToLocal(_a3); o.parent.worldToLocal(_b3); _b3.sub(_a3); o.matrix.premultiply(_T.makeTranslation(_b3.x, _b3.y, _b3.z)); o.matrixWorldNeedsUpdate = true; o.updateMatrixWorld(true); }
    return;
  }
  for (let round = 0; round < 4; round++) {
    o.updateMatrixWorld(true);
    if (deepest(o, list, gap) === 0) return;
    // move it by the push, in its parent's space
    _a3.setFromMatrixPosition(o.matrixWorld); _b3.copy(_a3).add(_hitPush); o.parent.worldToLocal(_a3); o.parent.worldToLocal(_b3); _b3.sub(_a3);
    o.matrix.premultiply(_T.makeTranslation(_b3.x, _b3.y, _b3.z)); o.matrixWorldNeedsUpdate = true;
  }
  o.updateMatrixWorld(true);
}
function settleWorn() {
  let list = null;
  built.forEach((o) => {
    if (!o.userData.fits || !visibleChain(o)) return;
    if (!list) { list = stashSolids(); if (stageOf() !== 'baby') SOLID.arms.forEach((A) => A.forEach((s) => list.push(ready(s)))); } // soft things give way to the arms too
    o.traverseVisible((c) => { if (c.userData.soft) settleSoft(c, list); });
    o.traverseVisible((c) => { if (c.userData.firm) settleFirm(c, list); });
  });
}

// The arm's own shapes, as spheres along it ([part, y along the part, radius]): the far half of the upper arm (its top
// joins the body at the shoulder), the forearm, the hand.
const ARM_BALLS = [['upper', -0.06, 0.074], ['fore', -0.05, 0.068], ['fore', 0, 0.068], ['fore', 0.05, 0.068], ['palm', 0, 0.09]];
const armObstacles = [];
// Things the arms keep clear of: everything worn that does not give way (soft and firm neck things squash or move for the
// arms instead), the gym kit on the floor. owner: the held thing is the left hand's, the watch the right's.
function gatherObstacles() {
  armObstacles.length = 0;
  const add = (o, owner) => o.traverse((m) => { if (m.isMesh && m.userData.part === 'item' && !m.userData.soft && visibleChain(m) && !(owner === null && isFirm(m))) armObstacles.push({ m, owner }); });
  built.forEach((o, key) => { if (!o.parent || !o.visible) return; const id = key.split('@')[0]; add(o, id === state._held ? 'L' : state.wear.watch === id ? 'R' : null); });
  [benchKit, benchBack, pilatesMat, treadmill].forEach((o) => { if (o.visible) add(o, null); });
  add(dumbbells[0], 'L'); add(dumbbells[1], 'R'); add(burger, 'R'); // in the fists
  if (sweatband.visible) add(sweatband, null);
}
const isFirm = (m) => { for (let o = m; o; o = o.parent) if (o.userData.firm) return true; return false; };
// Every overlap of one arm with Stash or with what it wears: [where (world), how that point must move (world)].
const contacts = [];
function armOverlap(a, side, list) {
  contacts.length = 0;
  const add = (at, push) => contacts.push([at.clone(), push.clone()]);
  const own = SOLID.arms[side === 'L' ? 0 : 1].map(ready);
  // the arm against Stash
  for (const [part, y, r] of ARM_BALLS) {
    const m = a[part]; _w.set(0, y, 0).applyMatrix4(m.matrixWorld); const R = r * colLen((part === 'palm' ? a.hand : m).matrixWorld.elements, 0);
    for (const s of list) {
      _q.copy(_w).applyMatrix4(s.inv); const d = s.d(_q, _n) * s.k - R - ARM_GAP;
      if (d < 0) add(_w, _p.copy(_q).add(_n).applyMatrix4(s.m.matrixWorld).sub(_w).setLength(-d));
    }
  }
  // what it holds (left) or wears (right) against Stash, and everything else worn against the arm
  for (const { m, owner } of armObstacles) {
    if (owner === side) { if (clearOf(m, list, ARM_GAP)) continue; if (deepest(m, list, ARM_GAP, m.geometry.attributes.position.count > 400 ? 2 : 1) < 0) add(_hitAt, _hitPush); continue; } // small things every point (a gem's tip is one point)
    if (owner) continue;
    const touch = near(m, own, ARM_GAP); if (!touch.length) continue;
    const pos = m.geometry.attributes.position, st = pos.count > 900 ? 3 : pos.count > 300 ? 2 : 1;
    let worst = 0;
    for (let i = 0; i < pos.count; i += st) {
      _p.fromBufferAttribute(pos, i).applyMatrix4(m.matrixWorld);
      for (const s of touch) {
        _q.copy(_p).applyMatrix4(s.inv); const d = s.d(_q, _n) * s.k - ARM_GAP;
        if (d < worst) { worst = d; _hitAt.copy(_p); _hitPush.copy(_q).add(_n).applyMatrix4(s.m.matrixWorld).sub(_p).setLength(d); } // the arm moves away from it
      }
    }
    if (worst < 0) add(_hitAt, _hitPush);
  }
  return contacts.length;
}
// Turns the arm at the shoulder so each contact point moves by its push: the turns are added up, but never turned
// further than the biggest one needs (two pushes the same way are one push).
const _rv = new THREE.Vector3(), _rs = new THREE.Vector3();
function turnArm(a) {
  a.g.getWorldPosition(_a3); _rs.set(0, 0, 0); let most = 0;
  for (const [at, push] of contacts) {
    const v = _b3.copy(at).sub(_a3), L2 = v.lengthSq(); if (L2 < 1e-6) continue;
    const perp = _w2.copy(push).addScaledVector(v, -v.dot(push) / L2), pl = perp.length(); if (pl < 1e-6) continue;
    const ang = Math.atan2(pl, Math.sqrt(L2)); _rv.crossVectors(v, perp).setLength(ang); _rs.add(_rv); most = Math.max(most, ang);
  }
  const ang = _rs.length(); if (ang < 1e-6) return;
  if (ang > most * 1.2) _rs.setLength(most * 1.2); else _rs.multiplyScalar(1.2);
  a.g.parent.getWorldQuaternion(_qp); _w.copy(_rs).normalize().applyQuaternion(_qp.invert());
  a.g.quaternion.premultiply(_qa.setFromAxisAngle(_w, _rs.length())); a.g.updateMatrixWorld(true);
}
function standHandsUp() { [armL, armR].forEach((a) => { tmpQ.copy(a.g.quaternion).multiply(a.elbow.quaternion).invert(); a.handUp.quaternion.copy(IDENTITY_Q).slerp(tmpQ, a.upright); }); }
function clearArms() {
  if (stageOf() === 'baby') return;
  const list = stashSolids(); gatherObstacles();
  // a watch on a thick arm can't fold right back into the biceps: the elbow opens just enough
  const w = state.wear.watch && built.get(state.wear.watch);
  if (w && visibleChain(w)) { const up = [ready(SOLID.arms[1][0])]; for (let i = 0; i < 10 && (armR.g.updateMatrixWorld(true), ready(up[0]), deepest(w, up, ARM_GAP) < 0); i++) { armR.elbow.rotation.x *= 0.88; armR.elbow.rotation.z *= 0.88; } }
  [[armL, 'L'], [armR, 'R']].forEach(([a, side]) => {
    for (let i = 0; i < 8; i++) { a.g.updateMatrixWorld(true); standHandsUp(); a.g.updateMatrixWorld(true); if (!armOverlap(a, side, list)) break; turnArm(a); }
    // still touching (a wrist right up at the mouth, which the shoulder can't move away): bend the elbow a little more or less
    const overlap = () => { a.g.updateMatrixWorld(true); standHandsUp(); a.g.updateMatrixWorld(true); armOverlap(a, side, list); return contacts.reduce((t, [, push]) => t + Math.max(0, push.length() - (ARM_GAP - 0.004)), 0); }; // real overlaps only, not the safety margin
    for (let i = 0, now = contacts.length ? overlap() : 0; i < 4 && now > 0; i++) {
      const x = a.elbow.rotation.x, z = a.elbow.rotation.z; let best = now, bx = x, bz = z;
      for (const f of [0.88, 1.12]) { a.elbow.rotation.set(x * f, 0, z * f); const o = overlap(); if (o < best) { best = o; bx = x * f; bz = z * f; } }
      a.elbow.rotation.set(bx, 0, bz); if (best >= now) break; now = best;
    }
  });
  standHandsUp();
}
/* =====================================================================
   Clipping check (used by the playground's ?debug=clip and clipSweep)
   Samples every vertex of what Stash wears (all eight slots, a top's collar
   or hood, the top itself, held things, gym kit) and of its sleeves and hands,
   and reports any that sit inside Stash: head, ear pods, body, top, legs or
   arms (rounded boxes, capsules and spheres, exact shapes).
   Allowed by design: the held thing touches its own hand (the grip lab checks
   that with o.hand); dumbbells and the barbell sit in closed fists (the barbell may touch the wrist
   that holds it, under 1 cm); anything
   inside the head and the body at once is inside Stash and out of sight; a
   strap that goes over the shoulder may pass under the head where it lies on
   the body or the top (it disappears in the crease where the head meets it).
   ===================================================================== */
const STRAP_TUCK = 0.04;
function clipReport(slots = ['hand'], o = {}) {
  root.updateMatrixWorld(true);
  const all = slots === 'all', tol = o.tol ?? 0.004, baby = stageOf() === 'baby';
  const solids = stashSolids().slice();
  if ((o.arms || all) && !baby) SOLID.arms.forEach((A) => A.forEach((s) => solids.push(ready(s))));
  // the holding hand in detail: palm, three curled fingers (partial tori) and the thumb
  if (o.hand) {
    const a = armL;
    solids.push(ready(solid('palm', a.palm, (p, n) => sdSphereN(p, 1, n))));
    a.fingers.children.forEach((f, i) => { const { radius: R, tube: T, arc } = f.geometry.parameters; solids.push(ready(solid('finger' + i, f, (p) => { let th = Math.atan2(p.y, p.x); if (th < 0) th += Math.PI * 2; if (th <= arc) return Math.hypot(Math.hypot(p.x, p.y) - R, p.z) - T; return Math.min(Math.hypot(p.x - R, p.y, p.z), Math.hypot(p.x - R * Math.cos(arc), p.y - R * Math.sin(arc), p.z)) - T; }))); });
    solids.push(ready(solid('thumb', a.thumb.children[0], (p) => sdCapsule(p, 0.024, 0.036))));
  }
  const tuck = baby ? [] : [SOLID.body, ...(shirt.visible ? [SOLID.top] : [])];
  const targets = [];
  if (all) {
    built.forEach((ob, key) => { if (ob.parent && visibleChain(ob)) targets.push([key.split('@')[0], ob]); });
    [...Object.values(WORKOUT_KIT).flat(), ...dumbbells, sweatband, burger].forEach((ob) => { if (visibleChain(ob)) targets.push([ob.name, ob]); });
    if (!baby) [armL, armR].forEach((a, i) => targets.push([(shirt.visible ? 'sleeve' : 'arm') + (i ? 'R' : 'L'), a.fore, i ? 'R' : 'L'], [(i ? 'handR' : 'handL'), a.palm, i ? 'R' : 'L']));
  } else slots.forEach((slotId) => { const id = state.wear[slotId], key = id && wornKey(slotId, id); if (key && built.has(key)) targets.push([id, built.get(key)]); });
  (o.objects || []).forEach((ob, i) => targets.push([ob.name || 'object' + i, ob]));
  const out = [], v = new THREE.Vector3(), gaps = {};
  for (const [id, obj, armSide] of targets) {
    if (!visibleChain(obj)) continue;
    let worst = null;
    obj.traverseVisible((m) => {
      if (!m.isMesh || !m.geometry || !m.geometry.attributes.position) return;
      if (!armSide && !m.userData.part) return;
      const pos = m.geometry.attributes.position;
      for (const s of near(m, solids, 0.01)) {
        if (armSide && (s.side || s.name === 'palm' || s.name.startsWith('finger') || s.name === 'thumb')) continue; // an arm against the rest of Stash
        if (id === state._held && s.side === 'L' && s.name === 'hand') continue;
        if ((id === 'barbell' || id.startsWith('dumbbell')) && s.name === 'hand') continue;
        if (id === 'burger' && s.side === 'R' && s.name === 'hand') continue;
        for (let i = 0; i < pos.count; i++) {
          v.fromBufferAttribute(pos, i).applyMatrix4(m.matrixWorld);
          _q.copy(v).applyMatrix4(s.inv); const d = s.d(_q, _n) * s.k;
          if (o.gaps && d < (gaps[s.name] ?? 9)) gaps[s.name] = d;
          if (d >= -tol || (worst && d >= worst.depth)) continue;
          if (id === 'barbell' && s.name === 'fore' && d > -0.012) continue; // the bar rests on the wrist of the fist that holds it (under 1 cm)
          if (s.name === 'head' && tuck.some((t) => (_q.copy(v).applyMatrix4(t.inv), t.d(_q, _n) * t.k < (m.userData.underHead ? STRAP_TUCK : 0)))) continue; // hidden where the head sinks into the body; a strap may lie on it there
          worst = { item: id, part: s.name + (s.side || ''), depth: +d.toFixed(3) };
        }
      }
    });
    if (worst) out.push(worst);
  }
  if (o.gaps) return { out, gaps: Object.fromEntries(Object.entries(gaps).map(([k, d]) => [k, +d.toFixed(3)])) };
  return out;
}
// Every wearable, at every stage, on a slim and a round (and strong) body, in every mood and battery pose, and
// sampled all the way through every action and workout. Returns each kind of clip once, with its worst case.
// Slow (minutes); the playground runs it with ?debug=clip as stashClipSweep().
function clipSweep(o = {}) {
  const BODIES = { slim: { round: 0, buff: 0 }, round: { round: 1, buff: 0 }, strong: { round: 0, buff: 1 }, roundstrong: { round: 1, buff: 1 } };
  const POSES = [['happy', {}], ['wave', {}], ['cheer', { mood: 'cheer' }], ['angry', { mood: 'angry' }], ['worried', { mood: 'worried' }], ['low', { life: 'low' }], ['critical', { life: 'critical' }], ['glitch', { life: 'glitch' }], ['dead', { life: 'dead' }]];
  const ids = (slot) => ITEMS[slot].filter((x) => !o.items || o.items.includes(x.id)).map((x) => x.id), tops = [null, ...ids('top')], hands = [null, ...ids('hand')];
  const necks = [null, ...ids('neck')], outfitCount = Math.max(tops.length, hands.length, ...SLOTS.map(([slot]) => ids(slot).length));
  const pickN = (arr, i) => arr.length ? arr[((i % arr.length) + arr.length) % arr.length] : null;
  // outfits: every top with every neck, back and bag thing; hats, glasses, watches and held things rotate through
  const outfit = (ti, j, index = ti + j) => ({ top: tops[ti % tops.length], neck: pickN(necks, j), back: pickN(ids('back'), j + ti), bag: pickN(ids('bag'), j + 2 * ti), hat: pickN(ids('hat'), index), glasses: pickN(ids('glasses'), index), watch: pickN(ids('watch'), index), hand: hands[(j + ti) % hands.length] });
  const saved = { stage: state.stage, life: state.life, mood: state.mood, look: { colour: state.colour, led: state.led, face: state.face, wear: { ...state.wear } }, body: { ...state.body } };
  const found = new Map(); let checks = 0;
  const check = (cfg) => { checks++; for (const c of clipReport('all', { tol: o.tol })) { const k = c.item + '|' + c.part, f = found.get(k); if (!f || c.depth < f.depth) found.set(k, { ...c, n: (f ? f.n : 0) + 1, at: cfg }); else f.n++; } };
  const dress = (wear, stage, bk, st = {}) => { endAction(true); setStatus({ stage, life: 'ok', mood: 'happy', ...st }, true); setLookFromHost({ wear }, { quiet: true }); setBody(BODIES[bk], true); anim.nextIdle = 1e9; anim.wave = 0; };
  const stages = o.stages || ['kid', 'teen', 'grown'], bodies = o.bodies || Object.keys(BODIES);
  if (o.poses !== false) for (let ti = 0; ti < tops.length; ti++) for (let j = 0; j < outfitCount; j++) for (const stage of stages) for (const bk of bodies) for (const [pn, st] of POSES) {
    const wear = outfit(ti, j); dress(wear, stage, bk, st); if (pn === 'wave') anim.wave = 1.4; simulate(1.2); check({ wear, stage, body: bk, pose: pn });
  }
  if (o.actions !== false) {
    const HOLD = { drink: 'matcha', coin: 'coin', balloon: 'balloon', phone: 'phone', icecream: 'icecream', piggy: 'piggy', receipt: 'receipt' };
    for (const name of o.actionNames || Object.keys(ACTIONS)) for (let j = 0; j < (o.outfits ?? outfitCount); j++) for (const stage of stages) for (const bk of o.actionBodies || ['slim', 'round', 'roundstrong']) {
      const wear = outfit(j, j % necks.length, j), need = NEEDS[name];
      if (need) wear.hand = need === 'drink' ? ['matcha', 'boba', 'coffee'][j % 3] : HOLD[need];
      dress(wear, stage, bk); simulate(0.6);
      if (name === 'wake' || name === 'morning') { goToBed(true); simulate(0.1); if (name === 'wake') wakeUp(); else startMorning(); }
      else if (!startAction(name, true)) continue;
      const duration = Number.isFinite(ACTIONS[name].dur) ? ACTIONS[name].dur : 8;
      for (let tt = 0; act.name === name && tt < duration + 0.01; tt += o.step || 0.2) { simulate(o.step || 0.2); check({ wear, stage, body: bk, action: name, t: +tt.toFixed(1) }); }
      endAction(true); simulate(0.2);
    }
  }
  if (o.baby !== false) for (const hat of [null, ...ids('hat')]) for (const glasses of [null, ...ids('glasses')]) for (const [pn, st] of POSES) { dress({ hat, glasses }, 'baby', 'slim', st); simulate(1.2); check({ wear: { hat, glasses }, stage: 'baby', pose: pn }); }
  dress(saved.look.wear, saved.stage, 'slim', { life: saved.life, mood: saved.mood }); setLookFromHost(saved.look, { quiet: true }); setBody(saved.body, true);
  return { checks, clips: [...found.values()].sort((a, b) => a.depth - b.depth) };
}
/* =====================================================================
   Shop pictures. Each thing to wear is built on its own in a small studio
   (the stage's lights and reflections), drawn into the top-left corner of
   the canvas, copied out, and the stage drawn again in the same task, so the
   picture is never shown. Tops are fabric on the body, so a top is shown as
   the shirt itself with sleeves. A few per tick, so Stash never stutters.
   ===================================================================== */
const THUMB_W = 288, THUMB_H = 224;
const thumbCache = new Map();
const thumbQueue = [];
let thumbTimer = 0;
const studio = new THREE.Scene();
studio.environment = scene.environment;
studio.add(new THREE.HemisphereLight(0xdde8ff, 0x1a2338, 0.9));
{
  const k = new THREE.DirectionalLight(0xfff6ea, 2.4); k.position.set(2.4, 4.2, 3.2); studio.add(k);
  const r = new THREE.DirectionalLight(0x7dd3fc, 1.6); r.position.set(-3, 2.6, -3.2); studio.add(r);
  const f = new THREE.DirectionalLight(0xc4b5fd, 0.6); f.position.set(-3, 1.2, 2.5); studio.add(f);
}
const studioCam = new THREE.PerspectiveCamera(28, THUMB_W / THUMB_H, 0.01, 30);
const thumbCanvas = document.createElement('canvas'); thumbCanvas.width = THUMB_W; thumbCanvas.height = THUMB_H;
const thumbCtx = thumbCanvas.getContext('2d');
const SLOT_OF = {}; for (const [slot] of SLOTS) for (const it of ITEMS[slot]) SLOT_OF[it.id] = slot;
SLOT_OF.foundercap = 'hat'; SLOT_OF.founderjacket = 'top'; SLOT_OF.foundershades = 'glasses';
const unclipped = new Map(); // shirt materials without the hem cut (that plane sits where Stash's body is, not the studio's)
function studioTop(id) {
  const def = TOPS[id], g = grp(null);
  if (!unclipped.has(id)) unclipped.set(id, shirtMaterials('t:' + id, def, 1).map((m) => { const c = m.clone(); c.clippingPlanes = null; return c; }));
  const s = new THREE.Mesh(shirt.geometry, unclipped.get(id)); s.position.y = BODY_Y;
  s.scale.set(def.puffy ? 1.08 : 1.045, def.puffy ? 1.05 : 1.035, def.puffy ? 1.1 : 1.06); g.add(s);
  const sm = phys(def.sleeve || def.base, { roughness: 0.78, clearcoat: 0.04 });
  [-1, 1].forEach((sd) => {
    const c = new THREE.Mesh(new THREE.CapsuleGeometry(0.1, def.long ? 0.3 : 0.12, 6, 16), sm);
    c.position.set(sd * (def.long ? 0.5 : 0.52), BODY_Y + (def.long ? -0.02 : 0.08), 0); c.rotation.z = sd * (def.long ? 0.3 : 0.75); g.add(c);
  });
  [id === 'hoodie' ? 'hoodie_hood' : null, def.extra].forEach((k) => { if (k && BUILD[k]) g.add(BUILD[k]()); });
  return g;
}
function studioItem(id) {
  const slot = SLOT_OF[id];
  if (slot === 'top') return TOPS[id] ? studioTop(id) : null;
  if (!BUILD[id]) return null;
  const o = slot === 'hat' ? BUILD[id](HEADFIT.full) : BUILD[id]();
  ['full', 'full2'].forEach((k) => { if (o.userData[k]) o.userData[k].visible = true; });
  if (o.userData.baby) o.userData.baby.visible = false;
  return o;
}
function renderThumb(id) {
  const before = animated.length;
  const o = studioItem(id);
  if (!o) return null;
  o.traverse((c) => { if (c.isMesh) { c.castShadow = false; c.receiveShadow = false; } });
  studio.add(o); o.updateMatrixWorld(true);
  const sph = new THREE.Box3().setFromObject(o).getBoundingSphere(new THREE.Sphere());
  const dist = sph.radius / Math.sin(THREE.MathUtils.degToRad(studioCam.fov / 2)) * 0.92;
  const slot = SLOT_OF[id];
  const theta = slot === 'back' ? Math.PI - 0.95 : slot === 'top' ? 0.3 : 0.5; // capes and wings are worn on the back, so show the back; tops face front
  studioCam.position.copy(sph.center).add(new THREE.Vector3().setFromSpherical(new THREE.Spherical(dist, slot === 'top' ? 1.4 : 1.25, theta)));
  studioCam.lookAt(sph.center); studioCam.updateMatrixWorld();
  const pr = renderer.getPixelRatio(), w = THUMB_W / pr, h = THUMB_H / pr, size = renderer.getSize(new THREE.Vector2());
  const exposure = renderer.toneMappingExposure; renderer.toneMappingExposure = 0.95;
  renderer.setScissorTest(true); renderer.setViewport(0, size.y - h, w, h); renderer.setScissor(0, size.y - h, w, h);
  renderer.setClearColor(0x000000, 0); renderer.clear(); renderer.render(studio, studioCam);
  thumbCtx.clearRect(0, 0, THUMB_W, THUMB_H);
  thumbCtx.drawImage(canvas, 0, 0, THUMB_W, THUMB_H, 0, 0, THUMB_W, THUMB_H); // the corner just drawn, read before it is shown
  const url = thumbCanvas.toDataURL('image/png');
  renderer.setScissorTest(false); renderer.setViewport(0, 0, size.x, size.y); renderer.toneMappingExposure = exposure;
  studio.remove(o);
  animated.splice(before); // the copy's own animations go with it
  o.traverse((c) => { if (c.isMesh && c.geometry !== shirt.geometry) c.geometry.dispose(); });
  return url;
}
function pumpThumbs() {
  thumbTimer = 0;
  const out = {};
  for (let n = 0; n < 3 && thumbQueue.length; n++) {
    const id = thumbQueue.shift();
    let url = null; try { url = renderThumb(id); } catch (e) { url = null; }
    if (url) { thumbCache.set(id, url); out[id] = url; }
  }
  draw(); // the stage back over the corner before the frame is shown
  if (Object.keys(out).length) emitHost('itemThumbs', { thumbs: out });
  if (thumbQueue.length) thumbTimer = setTimeout(pumpThumbs, 30);
}
function queueItemThumbs(ids) {
  if (!Array.isArray(ids)) return;
  const ready = {};
  ids.forEach((id) => {
    if (typeof id !== 'string' || !SLOT_OF[id]) return;
    if (thumbCache.has(id)) ready[id] = thumbCache.get(id); else if (!thumbQueue.includes(id)) thumbQueue.push(id);
  });
  if (Object.keys(ready).length) emitHost('itemThumbs', { thumbs: ready });
  if (thumbQueue.length && !thumbTimer) thumbTimer = setTimeout(pumpThumbs, 16);
}

// Steps the animation without drawing, for tests.
function simulate(seconds, step = 1 / 30) { for (let s = 0; s < seconds; s += step) { anim.t += step; update(step); } }

/* =====================================================================
   Widget mode. Stash Bot inside a small dashboard card (about 343×140 pt):
   head and shoulders, a see-through background so the card shows through,
   about 30 frames a second, and nothing but the bot (no floor, no workout
   kit, no numbers or photos floating over it). The bot sits in the card's
   left square (its right square when the card is right to left) and leaves
   the rest for the card's words and its button. When the card comes into
   view the host plays one short reaction (1.2–2.5 s, then back to idle):
     host → scene  {type:'widget', on, rtl?}   rtl: the card is mirrored
     host → scene  {type:'react', name, id}    name: a key of WIDGET_REACTIONS
     scene → host  {type:'reactionDone', id, name}
   'reactionDone' always comes, so the host never waits: at the end, when a
   reaction is cut short (another one, a tap that starts something, the card
   scrolling away), or at once when there is nothing to play. 'pause' stops
   drawing altogether; a reaction playing then is cut short.
   Asleep, the app's own reactions never wake it (as with 'fx'): it only
   stirs. Gone (the gravestone), only 'sleepy' does anything: the ghost bobs.
   Reduced motion: every reaction is only a change of face.
   ===================================================================== */
const WIDGET_FPS = 30;
const WIDGET_REACTIONS = {
  peekIn: { action: 'widgetPeek', dur: 1.8, face: 'sunny' }, // pops up from the bottom edge of the card
  wave: { action: 'hello', dur: 1.8, face: 'sunny' },
  point: { action: 'widgetPoint', dur: 2.2, face: 'big' }, // at the card's button
  celebrate: { action: 'widgetCheer', dur: 2.0, face: 'cheer' },
  worried: { action: 'widgetWorry', dur: 2.0, face: 'worried' },
  sleepy: { action: 'widgetYawn', dur: 2.4, face: 'sleepy' },
  nudge: { action: 'widgetNudge', dur: 1.8, face: 'big' }, // taps on the glass, at you
};
const WIDGET_STIR_S = 1.6, WIDGET_GHOST_S = 2.0;
const widget = { on: false, rtl: false, drawnAt: 0, target: null, view: '', span: 1.3, saved: null, pad: 1 }; // pad: extra room round the bot (1 in a card; more for the Home Screen widget's pictures)
let reaction = null; // { name, id, t, dur, kind: 'act' | 'face' | 'stir' | 'ghost' | 'still', action }
const towardButton = () => (widget.rtl ? -1 : 1); // screen right in a left-to-right card
// The hand on the button's side. The left hand holds things: busy, Stash only looks that way.
const pointArm = () => (towardButton() > 0 ? 'r' : state._held ? null : 'l');

ACTIONS.widgetPeek = {
  dur: 1.8, // the rise itself is the root dropping and coming back (widgetTick)
  pose: (u, p, t) => {
    const up = smooth((u - 0.3) / 0.15) * envelope(u, 0.3, 0.2), hi = smooth((u - 0.55) / 0.1) * envelope(u, 0.55, 0.25);
    mixPose(p, freeArms({ lz: -1.0, lx: 0, lez: -0.3, lex: 0, rz: 1.0, rx: 0, rez: 0.3, rex: 0 }), up * (1 - hi)); // ta-da
    mixPose(p, { rz: 1.4, rx: 0, rez: 1.25 + Math.sin(t * 16) * 0.35, rex: 0, headZ: -0.06 }, hi); // and hello
    act.face = u < 0.5 ? 'big' : 'sunny';
    if (act.once('pop', u > 0.3)) SFX.boop();
  },
};
ACTIONS.widgetPoint = {
  dur: 2.2,
  pose: (u, p, t) => {
    const e = envelope(u, 0.2, 0.2), dir = towardButton(), beat = u > 0.3 && u < 0.8 ? Math.sin(t * 10) * 0.07 : 0; // "this way"
    if (pointArm() === 'r') mixPose(p, { rz: 1.45 + beat, rx: -0.35, rez: 0.12, rex: -0.1 }, e);
    else if (pointArm() === 'l') mixPose(p, { lz: -1.45 - beat, lx: -0.35, lez: -0.12, lex: -0.1 }, e);
    if (pointArm() !== 'r') mixPose(p, { rz: POSES.down.rz, rx: 0, rez: POSES.down.rez, rex: POSES.down.rex }, e); // no wave the wrong way
    mixPose(p, { headZ: -0.05 * dir }, e);
    act.headY = 0.38 * dir * e; act.facing = 0.25 * dir * e;
    anim.lookTarget.set(0.95 * dir, 0); anim.lastPointer = anim.t;
    act.face = u < 0.15 ? null : u < 0.75 ? 'big' : 'sunny';
    if (act.once('look', u > 0.2)) SFX.bleep();
  },
};
ACTIONS.widgetCheer = {
  dur: 2.0,
  pose: (u, p, t) => {
    const e = envelope(u, 0.12, 0.22), w = Math.sin(t * 9) * POSES.cheer.swing;
    mixPose(p, freeArms({ lz: -2.0 - w, lx: 0, lez: -0.4 + w, lex: 0, rz: 2.0 + w, rx: 0, rez: 0.4 - w, rex: 0, headX: -0.06, headZ: Math.sin(t * 4.5) * 0.05 }), e);
    act.face = 'cheer';
    if (act.once('hop', u > 0.1)) { anim.bounceV += 1.1; SFX.up(); burst('star', 8); }
  },
};
ACTIONS.widgetWorry = {
  dur: 2.0,
  pose: (u, p, t) => {
    const e = envelope(u, 0.15, 0.25), wring = Math.sin(t * 14) * 0.12;
    mixPose(p, freeArms({ ...POSES.worried, lez: POSES.worried.lez + wring, rez: POSES.worried.rez - wring, headX: 0.08, headZ: Math.sin(t * 13) * 0.03 }), e);
    anim.lookTarget.set(Math.sin(t * 3.2) * 0.7, -0.2); anim.lastPointer = anim.t; // eyes darting about
    act.face = 'worried';
    if (act.once('gulp', u > 0.3)) { tone(300, 0.18, { type: 'triangle', vol: 0.05, slide: 0.6 }); if (stageOf() !== 'baby') drip(); }
  },
};
ACTIONS.widgetYawn = {
  dur: 2.4,
  pose: (u, p) => {
    const s = smooth((u - 0.12) / 0.2) * (1 - smooth((u - 0.6) / 0.25)), droop = smooth((u - 0.7) / 0.2) * envelope(u, 0.7, 0.1);
    mixPose(p, freeArms({ lz: -2.1, lx: 0, lez: -0.25, lex: 0, rz: 2.1, rx: 0, rez: 0.25, rex: 0, headX: -0.14 }), s); // a stretch with the yawn
    mixPose(p, { headX: 0.22, headZ: 0.08 }, droop); // then a heavy head
    act.face = u < 0.12 ? 'sleepy' : u < 0.66 ? 'yawn' : 'sleepy';
    if (act.once('yawn', u > 0.12)) SFX.yawn();
  },
};
ACTIONS.widgetNudge = {
  dur: 1.8,
  pose: (u, p) => {
    const e = envelope(u, 0.18, 0.22); // the right hand: the left one may be holding something
    const w = clamp((u - 0.3) / 0.45, 0, 1), knock = w > 0 && w < 1 ? Math.max(0, Math.sin(w * Math.PI * 3)) : 0; // three knocks
    mixPose(p, { rz: 0.25, rx: -2.35, rez: -0.2, rex: -0.15 - 0.5 * knock, headX: -0.08 }, e); // the hand up in front, knuckles to the glass
    act.tilt = 0.12 * e; // leaning in (widgetTick also brings it closer)
    anim.lookTarget.set(0, 0.1); anim.lastPointer = anim.t;
    act.face = u < 0.3 ? 'big' : u < 0.8 ? 'wink' : 'sunny';
    const n = Math.floor(w * 3);
    if (w > 0 && w < 1 && knock > 0.95 && act.once('knock' + n, true)) {
      tone(1500, 0.03, { type: 'square', vol: 0.03 });
      armR.hand.getWorldPosition(tmpV);
      emit('glow', tmpV.clone().add(new THREE.Vector3(0, 0, 0.12)), { size: 0.08, grow: 3, life: 0.4, add: true, color: 0xe0f2fe }); // a ring on the glass
    }
  },
};
// Reduced motion: the face changes, nothing moves.
ACTIONS.widgetFace = { dur: 2, pose: () => { act.face = reaction ? WIDGET_REACTIONS[reaction.name].face : null; } };

function finishReaction() {
  const r = reaction; if (!r) return;
  reaction = null;
  if ((r.kind === 'act' || r.kind === 'face') && act.name === r.action) endAction(true);
  headG.rotation.z = 0; root.position.z = 0;
  emitHost('reactionDone', { id: r.id, name: r.name });
}
function startReaction(msg) {
  const name = String(msg.name ?? ''), id = String(msg.id ?? ''), def = WIDGET_REACTIONS[name];
  finishReaction();
  let kind = 'still', action = null, dur = def ? def.dur : 0;
  if (!def || !isAlive()) {
    // gone: only 'sleepy' does anything, and only once the ghost is up
    if (def && name === 'sleepy' && ghostG.visible) { kind = 'ghost'; dur = WIDGET_GHOST_S; } else { emitHost('reactionDone', { id, name }); return; }
  } else if (power.off) { /* switched off: nothing plays (Sequences) */ }
  else if (inBed()) { kind = asleep() ? 'stir' : 'still'; dur = asleep() ? WIDGET_STIR_S : dur; } // waking up: let it finish
  else if (state.life !== 'ok') anim.flash = 0.5; // low on battery: a blink of its light, nothing more
  else if (reduceMotion) { if (startAction('widgetFace', true)) { kind = 'face'; action = 'widgetFace'; act.dur = dur; } }
  else if (startAction(def.action, true)) { kind = 'act'; action = def.action; }
  reaction = { name, id, t: 0, dur, kind, action };
  if (kind === 'stir' && !reduceMotion) { tone(180, 0.4, { vol: 0.03, slide: 0.8, attack: 0.1 }); headG.getWorldPosition(tmpV); emit('z', tmpV.clone().add(new THREE.Vector3(0.5, 0.35, 0.15)), { v: new THREE.Vector3(0.14, 0.32, 0), size: 0.2, life: 2.4, grow: 0.5, wob: 0.3 }); }
}

function setWidget(on, rtl) {
  widget.rtl = !!rtl;
  if (on === widget.on) return;
  widget.on = on;
  const page = [document.documentElement, document.body, stageEl];
  if (on) {
    // the glow passes cost too much for a card; the perf check would read the 30 fps cap as a slow phone
    widget.saved = { composer, bloomComposer, checked: perf.checked, pos: camera.position.clone(), target: controls.target.clone() };
    composer = null; bloomComposer = null; perf.checked = true;
    page.forEach((el) => { el.style.background = 'transparent'; });
    widget.target = null; widget.view = '';
  } else {
    finishReaction();
    const s = widget.saved; widget.saved = null;
    composer = s.composer; bloomComposer = s.bloomComposer; perf.checked = s.checked;
    page.forEach((el) => { el.style.background = ''; });
    camera.clearViewOffset(); camera.position.copy(s.pos); controls.target.copy(s.target); controls.enabled = true;
    resize();
  }
  [floor, ring, shadowPlane, blob].forEach((o) => { o.visible = !on; });
}

const WIDGET_SPRITES = new Set(['glow', 'heart', 'spark', 'star', 'z', 'drop', 'note'].map((k) => TEX[k])); // pictures, not words or numbers
const widgetHead = new THREE.Vector3(), widgetRoot = new THREE.Vector3(), widgetAim = new THREE.Vector3();
// Head and shoulders, where the head rests (hops and steps move the bot inside a still frame).
function frameWidget(dt) {
  widgetHead.setFromMatrixPosition(headG.matrixWorld).sub(widgetRoot.setFromMatrixPosition(root.matrixWorld));
  widgetAim.copy(widgetHead).add(tmpV.set(0, (stageOf() === 'baby' ? -0.1 : -0.08) * anim.scale, 0));
  let span = 1.85 * anim.scale * widget.pad; // the head, its antenna and the shoulders fit the card's height
  const bounds = headWearBounds();
  if (bounds) {
    const low = Math.min(-0.92, bounds.min.y), high = Math.max(0.85, bounds.max.y);
    const width = 2 * Math.max(Math.abs(bounds.min.x), Math.abs(bounds.max.x));
    span = Math.max(1.85, high - low, width) * 1.18 * anim.scale * widget.pad;
    widgetAim.copy(widgetHead).add(tmpV.set(0, (high + low) / 2 * anim.scale, 0));
  }
  const g = smooth(tomb.k); // gone: the ghost and the top of the stone
  if (g > 0) { widgetAim.lerp(tmpV.set(0.33, 1.02, 0.2), g); span = lerp(span, 1.45, g); }
  if (!widget.target) { widget.target = widgetAim.clone(); widget.span = span; } else { widget.target.lerp(widgetAim, 1 - Math.exp(-2.5 * dt)); widget.span = damp(widget.span, span, 2.5, dt); }
  const dist = widget.span / 2 / Math.tan(THREE.MathUtils.degToRad(camera.fov / 2));
  controls.target.copy(widget.target);
  camera.position.copy(widget.target).add(tmpV.setFromSpherical(new THREE.Spherical(dist, 1.42, 0.18 * towardButton())));
  camera.lookAt(widget.target);
  controls.enabled = false; controls.minDistance = 0.05; controls.maxDistance = 100; camMove.on = false; returnAt = 0;
  // the bot's square: the left one, or the right one in a mirrored card
  const w = canvas.clientWidth || 1, h = canvas.clientHeight || 1, x = clamp(h / 2 / w, 0.2, 0.5), cx = widget.rtl ? 1 - x : x;
  const view = `${w}x${h}@${cx.toFixed(3)}`;
  if (view !== widget.view) { widget.view = view; camera.setViewOffset(w, h, (0.5 - cx) * w, 0, w, h); }
}
function widgetTick(t, dt) {
  if (!widget.on) return;
  scene.background = null;
  parts.forEach((p) => { if (!WIDGET_SPRITES.has(p.s.material.map)) p.s.visible = false; });
  // only the host's reactions here: no workouts, and no strolling or sitting out of the frame
  if (act.name && (WORKOUT_KIT[act.name] || (!reaction && (act.name === 'walk' || act.name === 'sit')))) endAction(true);
  const r = reaction;
  if (r) {
    r.t += dt;
    const u = clamp(r.t / r.dur, 0, 1), wave = Math.sin(u * Math.PI);
    // a baby has no arms, so its actions are skipped (poseTarget): the face, the sounds and the hops still play
    if ((r.kind === 'act' || r.kind === 'face') && act.name === r.action && stageOf() === 'baby') ACTIONS[r.action].pose(clamp(act.t / act.dur, 0, 1), { ...POSES.down, lean: 0, headZ: 0, headX: 0 }, t);
    if (r.kind === 'act' && r.name === 'peekIn') {
      const drop = widget.span * 0.5 + 0.75 * anim.scale; // all the way below the card's bottom edge
      const k = clamp((u - 0.15) / 0.4, 0, 1), back = 1 + 2.2 * Math.pow(k - 1, 3) + 1.2 * Math.pow(k - 1, 2);
      root.position.y -= drop * (u < 0.15 ? smooth(u / 0.15) : 1 - back);
    }
    if (r.kind === 'act' && r.name === 'nudge') root.position.z = 0.35 * anim.scale * envelope(u, 0.2, 0.25); // up to the glass
    if (r.kind === 'stir' && !reduceMotion) headG.rotation.z = Math.sin(u * Math.PI * 3) * 0.07 * wave;
    if (r.kind === 'ghost') {
      if (reduceMotion) ghostMat.opacity = Math.min(0.85, ghostMat.opacity * (1 + 0.35 * wave)); // brighter, not moving
      else { ghostG.position.y += 0.1 * wave; ghostG.rotation.z += Math.sin(u * Math.PI * 2) * 0.12 * wave; }
    }
    if (r.t >= r.dur || ((r.kind === 'act' || r.kind === 'face') && act.name !== r.action)) finishReaction();
  }
  frameWidget(dt);
}
onFrame(null, widgetTick); // after the pose and the gravestone, before the arms are kept clear

// About 30 frames a second in a card. Off screen ('pause') nothing is drawn at all, a reaction
// still playing is cut short, and the scene's own welcome-back wave (Host API, 'pause') is
// skipped: in a card the host chooses what plays when it scrolls back into view.
const fullFrame = frame;
frame = function widgetFrame(now) {
  if (art.busy) { rafId = requestAnimationFrame(frame); return; } // widget pictures are being stepped by hand
  if (!widget.on) { fullFrame(now); return; }
  if (anim.paused) { rafId = 0; anim.pausedAt = Infinity; finishReaction(); return; }
  if (now - widget.drawnAt < 1000 / WIDGET_FPS - 4) { rafId = requestAnimationFrame(frame); return; }
  widget.drawnAt = now;
  fullFrame(now);
};

/* =====================================================================
   Widget art. The Home Screen widget is drawn by WidgetKit, which has no WebGL, so it shows
   still pictures of the bot. The host asks for them here, in the bot's own look and stage:
     host → scene  {type:'widgetArt', key, poses?: [names], size?: px}
     scene → host  {type:'widgetArtFrame', key, pose, png}   one per pose: a see-through PNG data URL
     scene → host  {type:'widgetArtDone', key, poses: [names sent]}   always last, even if some failed
   The scene is stepped by hand (no clock, no chance), so one look always gives the same pictures.
   The hidden scene that takes them is thrown away afterwards. Names must match lib/widgetBotArt.ts
   (__tests__/widgetBotArt.test.ts compares them).
   ===================================================================== */
const art = { busy: false };
const ART_SETTLE = 18, ART_PAD = 1.16, ART_STEP = 1 / 30;
const ART_POSES = {
  idle: {}, // arms down, looking ahead, the owner's own face
  wave: { action: 'hello', at: 0.5 },
  lookL: { look: [-0.95, 0.1] },
  lookR: { look: [0.95, 0.1] },
  happy: { action: 'widgetCheer', at: 0.5 },
  sad: { action: 'widgetWorry', at: 0.5, mood: 'worried' },
  angry: { mood: 'angry' }, // hands on hips, the cross face and its orange light
  shocked: { surprise: true },
  sleepy: { life: 'low' }, // low battery: dim light, half-shut eyes and its z
  tired: { action: 'widgetYawn', at: 0.4 }, // up too late: a stretch and a big yawn
  asleep: { action: 'widgetSnooze' },
};
// Teens and grown-ups wave by default (poseTarget), so a calm picture needs the arms put down.
ACTIONS.widgetStill = { dur: Infinity, pose: (u, p) => { mixPose(p, freeArms({ ...POSES.down }), 1); } };
ACTIONS.widgetSnooze = {
  dur: Infinity,
  pose: (u, p, t) => {
    mixPose(p, freeArms({ ...POSES.down, headX: 0.3, headZ: 0.2 }), 1); // chin down, head to one side
    act.face = 'asleep';
    ['z0', 'z1'].forEach((k, i) => { if (act.once(k, act.t >= i * 0.25)) { headG.getWorldPosition(tmpV); emit('z', tmpV.clone().add(new THREE.Vector3(0.5 + i * 0.12, 0.35 + i * 0.3, 0.15)), { v: new THREE.Vector3(0.14, 0.32, 0), size: 0.2 - i * 0.04, life: 2.4, grow: 0.5, wob: 0.3 }); } });
  },
};
const artResample = (url, size) => new Promise((resolve, reject) => {
  const img = new Image();
  img.onload = () => {
    const c = document.createElement('canvas'); c.width = size; c.height = size;
    const x = c.getContext('2d'), s = Math.min(img.width, img.height);
    x.imageSmoothingQuality = 'high'; x.drawImage(img, (img.width - s) / 2, (img.height - s) / 2, s, s, 0, 0, size, size);
    const probe = x.getImageData(0, 0, size, size).data; let seen = false;
    for (let i = 3; i < probe.length; i += 16) if (probe[i] > 24) { seen = true; break; }
    if (!seen) reject(new Error('blank')); else resolve(c.toDataURL('image/png'));
  };
  img.onerror = () => reject(new Error('decode'));
  img.src = url;
});
async function artFrame(name, size) {
  const def = ART_POSES[name];
  endAction(true); if (reaction) finishReaction();
  Object.assign(anim, { idleFace: null, idleFaceT: 0, squint: 0, surprise: 0, dizzy: 0, wave: 0, blink: 0, blinkT: 0, nextBlink: 1e9, nextIdle: 1e9, nextWander: 1e9, nextZ: 0 });
  const look = def.look || [0, 0];
  anim.lookTarget.set(look[0], look[1]); anim.lastPointer = anim.t + 1e6; // no wandering eyes
  setStatus({ life: def.life || 'ok', mood: def.mood || 'happy' }, true);
  if (def.surprise) { anim.surprise = 1e6; anim.bounceV += 0.9; }
  const action = def.action || (def.life || def.mood === 'angry' || def.surprise ? null : 'widgetStill');
  if (action && startAction(action, true)) {
    const a = ACTIONS[action];
    if (Number.isFinite(a.dur) && def.at != null) act.t = Math.max(0, def.at * a.dur - ART_SETTLE * ART_STEP);
  }
  for (let i = 0; i < ART_SETTLE; i++) {
    anim.t += ART_STEP; update(ART_STEP); updateCam(ART_STEP); controls.update();
    // a baby has no arms, so its actions are skipped (poseTarget): run them for the face
    if (stageOf() === 'baby' && act.name) ACTIONS[act.name].pose(Number.isFinite(act.dur) ? clamp(act.t / act.dur, 0, 1) : 0, { ...POSES.down, lean: 0, headZ: 0, headX: 0 }, anim.t);
  }
  draw(); // toDataURL straight after a draw: drawImage() from the WebGL canvas reads a stale buffer
  return artResample(canvas.toDataURL('image/png'), size);
}
async function captureWidgetArt(msg) {
  const key = String(msg.key ?? '');
  const size = clamp(Math.round(Number(msg.size) || 256), 64, 512);
  const names = Array.isArray(msg.poses) ? msg.poses.filter((n) => ART_POSES[n]) : Object.keys(ART_POSES);
  const sent = [];
  if (art.busy) { emitHost('widgetArtDone', { key, poses: sent }); return; }
  const saved = { reduceMotion, hour: clockHour, pad: widget.pad, off: power.off, lit: power.lit };
  art.busy = true; power.off = false; power.lit = 1;
  try {
    if (!widget.on) setWidget(true, false);
    handle({ type: 'clock', hour: 14 }); // daytime: no bedtime
    reduceMotion = false;
    widget.pad = ART_PAD; widget.target = null; widget.view = ''; // frame again from scratch, with room for the antenna
    for (let i = 0; i < 2 * ART_SETTLE; i++) { anim.t += ART_STEP; update(ART_STEP); updateCam(ART_STEP); controls.update(); } // settle the look, the camera and the light colour first
    draw();
    await new Promise((r) => requestAnimationFrame(() => requestAnimationFrame(r))); // let the page present a frame in widget mode before the first read-back
    for (const name of names) {
      try { emitHost('widgetArtFrame', { key, pose: name, png: await artFrame(name, size) }); sent.push(name); } catch (e) { /* a missing picture falls back in the widget */ }
    }
  } catch (e) { /* done below */ } finally {
    reduceMotion = saved.reduceMotion; widget.pad = saved.pad; clockHour = saved.hour; power.off = saved.off; power.lit = saved.lit;
    art.busy = false;
    last = performance.now();
    emitHost('widgetArtDone', { key, poses: sent });
  }
}

/* =====================================================================
   Host API
   ===================================================================== */
function setLookFromHost(look, o = {}) {
  if (!look || typeof look !== 'object') return;
  const before = JSON.stringify({ c: state.colour, l: state.led, f: state.face, w: state.wear });
  if (SHELLS.some((s) => s.id === look.colour)) state.colour = look.colour;
  if (LEDS.some((s) => s.id === look.led)) state.led = look.led;
  if (FACES.some((s) => s.id === look.face)) state.face = look.face;
  if (look.wear && typeof look.wear === 'object') {
    const w = { ...EMPTY_WEAR };
    for (const [slotId] of SLOTS) { const id = look.wear[slotId]; if (id && (ITEMS[slotId] || []).some((it) => it.id === id)) w[slotId] = id; }
    state.wear = w;
  }
  const changed = before !== JSON.stringify({ c: state.colour, l: state.led, f: state.face, w: state.wear });
  applyLook();
  if (changed && !o.quiet) {
    anim.bounceV += 0.8; burst('star', 6); SFX.pick();
    if (o.slot) setTimeout(() => focusOn(SLOT_FOCUS[o.slot] || 'all'), 60);
    // a new thing gets shown off: held things get used, worn things get a twirl
    const sig = o.slot && o.signature !== false && SIGNATURE[state.wear[o.slot]] && wearing(state.wear[o.slot]) ? SIGNATURE[state.wear[o.slot]] : null;
    if (sig && state.life === 'ok' && !power.off) setTimeout(() => play(sig, { id: 'equip-' + state.wear[o.slot] }), 700); // its signature move (Sequences)
    else if (o.slot && state.wear[o.slot] && state.life === 'ok' && stageOf() !== 'baby') {
      const kind = o.slot === 'hand' && GRIPS[state.wear.hand] ? GRIPS[state.wear.hand].kind : null;
      const use = { drink: 'sip', coin: 'flip', balloon: 'tug', phone: 'selfie', icecream: 'lick', piggy: 'shake', receipt: 'read' }[kind];
      setTimeout(() => startAction(use || (o.slot === 'watch' ? 'wrist' : 'admire'), true), 700);
    }
    if (state.wear.back === 'jetpack' && o.slot === 'back') SFX.whoosh();
    if (o.kind === 'led') anim.flash = 1;
    if (o.kind === 'face') { anim.squint = 0; anim.idleFaceT = 0; }
  }
}
const FX = {
  buy: () => { SFX.coin(); setTimeout(() => SFX.up(), 120); burst('star', 18); anim.bounceV += 1.4; anim.spin = 1; popFromSlot(3); },
  earn: (o) => { SFX.coin(); popFromSlot(Math.min(6, Math.max(1, Math.round((o && o.points || 10) / 10)))); if (o && o.points) plusText('+' + o.points); anim.bounceV += 1; anim.squint = 0.8; },
  cheer: () => { const was = state.mood; state.mood = 'cheer'; SFX.up(); burst('star', 12); setTimeout(() => { if (state.mood === 'cheer') state.mood = was === 'cheer' ? 'happy' : was; }, 2600); },
  wave: () => { anim.wave = 1.4; SFX.giggle(); },
  spin: () => { anim.spin = 1; anim.dizzy = 1.4; SFX.whoosh(); setTimeout(() => SFX.giggle(), 500); },
  surprise: () => { anim.spin = 1; burst('star', 14); SFX.up(); anim.bounceV += 1.3; },
  dance: () => startAction('dance', true),
  cross: () => startAction('stomp', true),
  munch: () => startAction('munch', true),
  buzz: () => startAction('buzz', true),
  flex: () => startAction('flex', true),
  gym: (o) => startAction(o && o.workout && WORKOUT_KIT[o.workout] ? o.workout : 'gym', true), // weights, bench, pilates, treadmill, jacks
  bags: () => { anim.bounceV += 0.6; SFX.thud(); },
  act: (o) => o && startAction(o.action, true),
  shake: () => { anim.bounceV += 0.5; tone(300, 0.12, { type: 'triangle', vol: 0.05, slide: 0.7 }); },
  talk: (o) => botTalk(o), // Stash Bot says something (Gravestone section)
  shout: (o) => shoutText(o && o.text), // "Stop!" after too many taps, in the user's language
};
// The batch-1 sequences, as 'fx' names (Sequences section). Each answers with 'sequenceDone'.
const SEQ_FX = {
  lastChance: (o) => play('lastChance', o), spareInsert: (o) => play('spareInsert', o), replug: (o) => (power.off ? setPower(true) : seqDone('replug', o, false, 'needs')),
  paperPlane: (o) => play('paperPlane', o), catch: (o) => play('catch', o),
  peekaboo: (o) => play('peekaboo', o), firstSteps: (o) => play('firstSteps', o), ballBonk: (o) => play('ballBonk', o),
  highFive: (o) => play('highFive', o), throwBall: (o) => play('throwBall', o), growUp: (o) => play('growUp', o),
  signature: (o) => playSignature(o), respond: () => seqRespond(),
};
function handle(msg) {
  if (!msg || typeof msg !== 'object') return;
  switch (msg.type) {
    case 'power': setPower(msg.on !== false, !!msg.quiet); break; // switched off (unplugged) or back on (Sequences)
    case 'rack': care.filled = clamp(Math.round(Number(msg.filled) || 0), 0, 3); care.taken = 0; care.rackOn = msg.on !== false; break; // the spare-battery rack: the page says how many
    case 'init': if (curSeq()) endAction(true); seqQueue.splice(0).forEach((d) => seqDone(d.name, d.o, false, 'expired')); power.off = msg.power === false; power.lit = power.off ? 0 : 1; care.plug = 'rest'; care.cableK = power.off ? 1 : 0; care.rackOn = !!msg.rack; care.filled = clamp(Math.round(Number(msg.rack && msg.rack.filled) || 0), 0, 3); care.taken = 0; // (Sequences)
      sizeReveal = null; hostAt = anim.t; if (msg.tomb) setTomb(msg.tomb); if (Number.isFinite(msg.wokeAt)) wokeAt = msg.wokeAt; if (msg.body) setBody(msg.body, true); if (typeof msg.sound === 'boolean') soundOn = msg.sound; if (msg.status) setStatus(msg.status, true); setLookFromHost(msg.look, { quiet: true }); if (msg.focus) focusOn(msg.focus); break;
    case 'look': setLookFromHost(msg.look, msg); break;
    case 'status': setStatus(msg.status || {}, !!msg.quiet); break;
    case 'body': setBody(msg.body, !!msg.quiet); break;
    case 'sizeReveal': revealSize(msg); break;
    case 'reducedMotion': reduceMotion = !!msg.on; break;
    case 'focus': focusOn(msg.kind || 'all'); break;
    case 'dressing': setDressing(!!msg.on); break; // the Dress up tab is open (Bedtime)
    case 'fx': // asleep, the app's own reactions (a habit, a mood, points) wait; only what you do wakes it
      if (SEQ_FX[msg.name]) { SEQ_FX[msg.name](msg); break; } // the sequences decide for themselves (play)
      if (power.off) break; // switched off: nothing plays
      if (sizeReveal || !FX[msg.name] || (asleep() && !WAKING_FX.has(msg.name))) break;
      if (asleep()) { markWoken(); endAction(true); }
      FX[msg.name](msg); break;
    case 'clock': clockHour = Number.isInteger(msg.hour) && msg.hour >= 0 && msg.hour < 24 ? msg.hour : null; nextBedCheck = 0; break;
    case 'bedtime': // the host's memory of when Stash was woken, or a request (playground) to sleep or wake
      if (Number.isFinite(msg.wokeAt)) { wokeAt = msg.wokeAt; if (asleep() && wokenTonight()) endAction(true); } // already woken tonight: no bed
      if (msg.asleep === true) { if (msg.tuck) wokeAt = null; goToBed(!!msg.instant); } else if (msg.asleep === false) wakeUp(); // tuck: put back to bed by you, so it sleeps the rest of the night
      break;
    case 'invites': playInvites = !!msg.on; break;
    case 'sound': soundOn = !!msg.on; if (soundOn) SFX.pick(); break;
    case 'tomb': setTomb(msg.tomb); break;
    case 'pause': if (msg.on) { seqQueue.splice(0).forEach((d) => seqDone(d.name, d.o, false, 'expired')); anim.paused = true; // backgrounded: reconcile on return, never replay a backlog (Sequences)
       anim.pausedAt = performance.now(); } else if (anim.paused) { anim.paused = false; const away = performance.now() - (anim.pausedAt || 0); last = performance.now(); if (!rafId) rafId = requestAnimationFrame(frame); if (away > 8000 && state.life === 'ok' && !power.off && stageOf() !== 'baby' && !inBed()) setTimeout(() => { if (!inBed()) startAction('hello', true); }, 400); nextBedCheck = 0; } break;
    case 'touch': firstTouch(); break;
    case 'faceThumbs': { // pictures of every face for the host's Face tab, in the given light colour
      const col = (LEDS.find((l) => l.id === msg.led) || LEDS[0]).hex; const thumbs = {};
      const cv = document.createElement('canvas'); cv.width = 192; cv.height = 130; const cx = cv.getContext('2d');
      for (const f of FACES) { drawFace(cx, cv.width, cv.height, { expr: f.id, col, glow: 0.9, t: 1.3 }); thumbs[f.id] = cv.toDataURL('image/png'); }
      emitHost('faceThumbs', { led: msg.led, thumbs }); break; }
    case 'itemThumbs': queueItemThumbs(msg.ids); break; // 3D pictures of things to wear, for the host's shop tiles
    case 'widget': setWidget(!!msg.on, !!msg.rtl); break; // in a dashboard card (Widget mode)
    case 'widgetArt': captureWidgetArt(msg); break; // stills of the bot for the Home Screen widget
    case 'react': if (widget.on) startReaction(msg); else emitHost('reactionDone', { id: String(msg.id ?? ''), name: String(msg.name ?? '') }); break;
    default:
  }
}
const onRaw = (e) => { let d = e && e.data; if (typeof d === 'string') { try { d = JSON.parse(d); } catch (err) { return; } } handle(d); };
window.addEventListener('message', onRaw); document.addEventListener('message', onRaw);

window.StashScene = {
  handle,
  catalogue: { SHELLS, LEDS, FACES, SLOTS, ITEMS, BABY_OK, HIDES_ANTENNA },
  drawFace, ledHex, state,
  debug: {
    clipReport, clipSweep, fit: (on) => { fitOn = !!on; }, fitMs, simulate, anim, faceParams, setStatus, setLookFromHost, focusOn, built, act, startAction: (n) => startAction(n, true),
    render: () => draw(), ACTIONS, play, power, care, seqQueue, respond: () => seqRespond(), SIGNATURE, rack, chestPanel, cable, wallSocket, sleep: (instant) => goToBed(!!instant), wake: () => wakeUp(), morning: () => startMorning(), setHour: (h) => handle({ type: 'clock', hour: h }), inBed: () => inBed(), bedKit, sleepMask, GRIPS, NEEDS, gymProps, WORKOUT_KIT, dumbbells, headShell, body, shirt, hemPlane, torso, root, legs, lowestY, footY, jackMotion, setBody, bodyNow, armL, armR, setGrip, applyLook, poseTarget,
    bloom: (on) => { if (!on) { composer = null; bloomComposer = null; } return !!composer; },
    pause: (on) => handle({ type: "pause", on: !!on }),
    cam: () => ({ pos: camera.position.toArray().map((v) => +v.toFixed(2)), target: controls.target.toArray().map((v) => +v.toFixed(2)), baseDist, min: controls.minDistance }),
    // lab camera: frame one part from a given angle (theta round the pet, phi from the top)
    camAt: (part = 'all', dist = 1, theta = 0.25, phi = 1.4) => {
      const obj = { handL: armL.hand, handR: armR.hand, head: headG, body, all: root }[part] || root;
      returnAt = 0; camMove.on = false; controls.minDistance = 0.05; scene.updateMatrixWorld(true);
      const tg = new THREE.Vector3(); obj.getWorldPosition(tg); if (part === 'all') tg.set(0, 0.9, 0);
      controls.target.copy(tg); camera.position.copy(tg).add(new THREE.Vector3().setFromSpherical(new THREE.Spherical(baseDist * dist, phi, theta))); camera.lookAt(tg); camera.updateMatrixWorld(); draw();
    },
  },
};

/* =====================================================================
   Start
   ===================================================================== */
const start = () => { applyLook(); resize(); rafId = requestAnimationFrame((n) => { last = n; frame(n); }); };
start();
emitHost('booted');

