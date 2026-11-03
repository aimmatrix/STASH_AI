#!/usr/bin/env node
// Bundles the models check page script (stash-pet/models/check-entry.js) into
// stash-pet/models/check.bundle.js for stash-pet/models-check.html. Local only, not committed.
//   npm i --no-save --ignore-scripts three@0.160.0 esbuild@0.24.0
//   node stash-pet/models/build-check.mjs
// The .glb files are bundled the same way scripts/build-stash-pet-scene.mjs bundles the bed.
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const here = path.dirname(fileURLToPath(import.meta.url));
let esbuild;
try { esbuild = await import('esbuild'); } catch {
  console.error('esbuild is missing. Run: npm i --no-save --ignore-scripts three@0.160.0 esbuild@0.24.0');
  process.exit(1);
}
const r = await esbuild.build({
  entryPoints: [path.join(here, 'check-entry.js')],
  outfile: path.join(here, 'check.bundle.js'),
  bundle: true, format: 'iife', minify: false, target: ['safari15', 'chrome90'],
  legalComments: 'none', loader: { '.glb': 'binary' }, metafile: true,
});
const inputs = Object.entries(r.metafile.outputs)[0][1].inputs;
const mine = Object.entries(inputs).filter(([k]) => k.includes('stash-pet/models/') && !k.includes('check-entry'));
console.log('bundled', path.relative(process.cwd(), path.join(here, 'check.bundle.js')));
for (const [k, v] of mine) console.log(`  ${path.basename(k).padEnd(18)} ${(v.bytesInOutput / 1024).toFixed(1)} KB in the bundle`);
