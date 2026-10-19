#!/usr/bin/env node
// Bundles Stash Bot's life engine (lib/stashBot/life, the same code the app runs) for the
// development playground, stash-pet/life-check.html, as window.StashLife.
//   node scripts/build-stash-bot-life-playground.mjs
// Output: stash-pet/.life-director.js (git-ignored; rebuilt by the "stash-bot-life-check" launch config).
// esbuild is build-time only (see scripts/build-stash-pet-scene.mjs for how to install it).
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
let esbuild;
try { esbuild = await import('esbuild'); } catch {
    console.error('esbuild is missing. Run: npm i --no-save --ignore-scripts three@0.160.0 esbuild@0.24.0');
    process.exit(1);
}
await esbuild.build({
    entryPoints: [path.join(root, 'lib/stashBot/life/index.ts')],
    bundle: true,
    format: 'iife',
    globalName: 'StashLife',
    target: ['safari15', 'chrome90'],
    outfile: path.join(root, 'stash-pet/.life-director.js'),
    legalComments: 'none',
});
console.log('life director bundled: stash-pet/.life-director.js');
