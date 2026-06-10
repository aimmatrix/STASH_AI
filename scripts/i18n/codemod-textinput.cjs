#!/usr/bin/env node
/* One-shot codemod: swap `TextInput` imported from 'react-native' to the
 * placeholder-translating wrapper (components/TextInput.tsx), mirroring the
 * components/Text.tsx codemod.
 *
 * For every .tsx under app/ and components/ (except the wrapper itself):
 *   - remove the `TextInput` specifier from the react-native named import
 *     (other specifiers, incl. TextInputProps, stay put);
 *   - insert `import { TextInput } from '<rel>/components/TextInput';` after it.
 * Files already aliasing (e.g. `TextInput as RNTextInput`) are left alone.
 *
 * Usage: node scripts/i18n/codemod-textinput.cjs
 */
const fs = require('fs');
const path = require('path');

const ROOT = path.resolve(__dirname, '../..');
const WRAPPER = path.join(ROOT, 'components/TextInput.tsx');

function walk(dir, out) {
  for (const entry of fs.readdirSync(dir, { withFileTypes: true })) {
    if (entry.name === 'node_modules' || entry.name.startsWith('.')) continue;
    const p = path.join(dir, entry.name);
    if (entry.isDirectory()) walk(p, out);
    else if (entry.name.endsWith('.tsx')) out.push(p);
  }
}

const files = [];
walk(path.join(ROOT, 'app'), files);
walk(path.join(ROOT, 'components'), files);

const RN_IMPORT_RE = /import\s*\{([^}]*)\}\s*from\s*'react-native';?/;

let changed = 0;
for (const file of files) {
  if (path.resolve(file) === WRAPPER) continue;
  let src = fs.readFileSync(file, 'utf8');
  const m = src.match(RN_IMPORT_RE);
  if (!m) continue;
  const specifiers = m[1].split(',').map((s) => s.trim()).filter(Boolean);
  // Only the bare `TextInput` specifier (no alias, not a type import).
  if (!specifiers.includes('TextInput')) continue;

  const kept = specifiers.filter((s) => s !== 'TextInput');
  const relDir = path.relative(path.dirname(file), path.join(ROOT, 'components'));
  const rel = (relDir === '' ? './TextInput' : `${relDir}/TextInput`).replace(/\\/g, '/');
  const wrapperImport = `import { TextInput } from '${rel.startsWith('.') ? rel : `./${rel}`}';`;

  const replacement = kept.length
    ? `import { ${kept.join(', ')} } from 'react-native';\n${wrapperImport}`
    : wrapperImport;
  src = src.replace(RN_IMPORT_RE, replacement);
  fs.writeFileSync(file, src);
  changed++;
}
console.log(`rewrote ${changed} files`);
