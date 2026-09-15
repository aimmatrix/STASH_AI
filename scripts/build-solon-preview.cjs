// Run with: node scripts/build-solon-preview.cjs
// Embeds the exact native geometry, keeping this preview dependency-free.
const fs = require('node:fs');
const path = require('node:path');
const ts = require('typescript');
const root = path.resolve(__dirname, '..');
const source = fs.readFileSync(path.join(root, 'lib/solonSculpture.ts'), 'utf8') + '\n' +
  fs.readFileSync(path.join(root, 'lib/solonSculptureCanvas.ts'), 'utf8').replace(/^import type .*;$/m, '');
const js = ts.transpileModule(source, { compilerOptions: { module: ts.ModuleKind.CommonJS, target: ts.ScriptTarget.ES2020 } }).outputText;
const template = fs.readFileSync(path.join(__dirname, 'previews/solon-sculpture.html'), 'utf8');
fs.writeFileSync(path.join(root, 'public/solon-sculpture-preview.html'), template.replace(/<script id="geometry">[\s\S]*?<\/script>/, () => `<script id="geometry">const exports = (() => { const exports = {};\n${js}\nreturn exports; })();</script>`));
console.log('Built public/solon-sculpture-preview.html');
