#!/usr/bin/env node
// Checks the Blender-built GLBs against what stash-pet/models/glb.js expects, without a browser:
//   node stash-pet/models/verify-glb.mjs
// - both are meshopt-compressed (EXT_meshopt_compression, like stash-pet/bed.glb)
// - the shelf's spot0..spot3 empties sit where SHELF in glb.js says
// - the spaceship has every node and material the stage switcher looks up
// - the new models stay inside the ~400 KB budget
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const here = path.dirname(fileURLToPath(import.meta.url));
const fails = [];
const ok = (c, msg) => { console.log((c ? 'ok   ' : 'FAIL ') + msg); if (!c) fails.push(msg); };
function readGlb(file) {
  const b = fs.readFileSync(file);
  ok(b.readUInt32LE(0) === 0x46546c67, `${path.basename(file)} is a GLB`);
  const len = b.readUInt32LE(12);
  return { json: JSON.parse(b.subarray(20, 20 + len).toString('utf8')), size: b.length };
}
const glbSrc = fs.readFileSync(path.join(here, 'glb.js'), 'utf8');
const shelfSpec = JSON.parse(glbSrc.match(/export const SHELF = (\{[^}]+\})/)[1].replace(/(\w+):/g, '"$1":'));
const standH = Number(glbSrc.match(/standHeight: ([\d.]+)/)[1]);

const shelf = readGlb(path.join(here, 'shelf.glb'));
const shipF = path.join(here, 'spaceship.glb');
const ship = readGlb(shipF);
for (const [name, g] of [['shelf', shelf], ['spaceship', ship]]) {
  ok((g.json.extensionsRequired || []).includes('EXT_meshopt_compression'), `${name}.glb is meshopt-compressed`);
}
const nodes = (g) => Object.fromEntries(g.json.nodes.map((n) => [n.name, n]));
const sn = nodes(shelf);
shelfSpec.spots.forEach((x, i) => {
  const n = sn['spot' + i]; ok(!!n, `shelf.glb has spot${i}`);
  if (n) { const t = n.translation || [0, 0, 0]; ok(Math.abs(t[0] - x) < 1e-4 && Math.abs(t[1] - shelfSpec.top) < 1e-4 && Math.abs(t[2]) < 1e-4, `spot${i} at (${t.map((v) => v.toFixed(3))}) matches glb.js (${x}, ${shelfSpec.top}, 0)`); }
});
const shipNodes = nodes(ship);
for (const n of ['box', 'rocket', 'hull', 'fins', 'window', 'tape', 'trimmed', 'stand']) ok(!!shipNodes[n], `spaceship.glb has node "${n}"`);
const rocket = shipNodes.rocket;
for (const c of ['hull', 'fins', 'window', 'tape', 'trimmed']) ok(rocket && (rocket.children || []).includes(ship.json.nodes.indexOf(shipNodes[c])), `"${c}" is a child of "rocket" (so the stand lift moves it)`);
const mats = ship.json.materials.map((m) => m.name);
for (const m of ['hull', 'fins', 'window', 'card', 'cardDark', 'tape', 'trim', 'metal', 'pad']) ok(mats.includes(m), `spaceship.glb has material "${m}"`);
ok(standH > 0, `glb.js lifts the rocket by standHeight ${standH} at stage 3 (build_spaceship.py STAND_H)`);
const py = fs.readFileSync(path.join(here, '..', 'blender', 'build_spaceship.py'), 'utf8');
ok(Number(py.match(/STAND_H = ([\d.]+)/)[1]) === standH, 'STAND_H in build_spaceship.py matches glb.js');

const files = ['shelf.glb', 'spaceship.glb', 'index.js', 'shared.js', 'care.js', 'props.js', 'glb.js'];
let total = 0;
for (const f of files) { const s = fs.statSync(path.join(here, f)).size; total += s; console.log(`     ${f.padEnd(14)} ${(s / 1024).toFixed(1)} KB`); }
ok(total < 400 * 1024, `new model files total ${(total / 1024).toFixed(1)} KB (budget about 400 KB; source, unminified)`);
if (fails.length) { console.error(`${fails.length} failed`); process.exit(1); }
console.log('all good');
