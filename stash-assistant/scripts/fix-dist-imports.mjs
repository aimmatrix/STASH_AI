// Hardening R6 (OPS-16): after `tsc -p tsconfig.build.json`, makes dist/ runnable by plain `node`. The source is ES modules written for
// a bundler-style resolver ("./waitlist", "../brain"), which Node's ES module loader does not accept without the file extension. This
// adds it: "./waitlist" -> "./waitlist.js", "./bank" -> "./bank/index.js", for every relative import and export in every emitted file.
// FAIL-SAFE: a relative specifier that matches no emitted file stops the build (exit 1), so a broken image is never produced.
//   node scripts/fix-dist-imports.mjs dist
import { existsSync, readdirSync, readFileSync, statSync, writeFileSync } from 'node:fs';
import { dirname, join, resolve } from 'node:path';

const root = resolve(process.argv[2] ?? 'dist');
if (!existsSync(root)) {
  console.error(`fix-dist-imports: ${root} does not exist (run tsc first)`);
  process.exit(1);
}

const files = (dir) => readdirSync(dir).flatMap((f) => {
  const p = join(dir, f);
  return statSync(p).isDirectory() ? files(p) : p.endsWith('.js') ? [p] : [];
});

// `from '...'`, `import '...'`, `import('...')` and `export ... from '...'` with a relative specifier.
const SPEC = /(\bfrom\s*|\bimport\s*\(\s*|\bimport\s+)(['"])(\.{1,2}\/[^'"]*)\2/g;
let changed = 0;
const missing = [];
for (const file of files(root)) {
  const src = readFileSync(file, 'utf8');
  const out = src.replace(SPEC, (all, lead, q, spec) => {
    if (/\.(?:m?js|json|node)$/.test(spec)) return all;
    const base = resolve(dirname(file), spec);
    if (existsSync(`${base}.js`)) { changed += 1; return `${lead}${q}${spec}.js${q}`; }
    if (existsSync(join(base, 'index.js'))) { changed += 1; return `${lead}${q}${spec.replace(/\/$/, '')}/index.js${q}`; }
    missing.push(`${file.slice(root.length + 1)}: ${spec}`);
    return all;
  });
  if (out !== src) writeFileSync(file, out);
}
if (missing.length) {
  console.error(`fix-dist-imports: ${missing.length} import(s) match no file in ${root}:\n  ${missing.join('\n  ')}`);
  process.exit(1);
}
console.log(`fix-dist-imports: ${changed} import(s) given their file extension in ${root}`);
