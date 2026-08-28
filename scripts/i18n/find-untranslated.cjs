#!/usr/bin/env node
/* Finds user-facing UI strings the global <Text> auto-translator can match at
 * runtime but that are NOT yet in any constants/i18n translation table.
 *
 * The auto-translator (components/Text.tsx + lib/i18n/translationStore.ts) does
 * an exact source-string lookup against AUTO_TRANSLATIONS (curated strings.ts +
 * bulkStrings.ts + supplementalStrings.ts). This script AST-parses every .tsx in
 * app/ and components/ and extracts the literal strings that reach a <Text>:
 *   - JSXText segments (each is a separate string child at runtime), and
 *   - fully-static string literals in Text children / ternaries.
 * Template literals with interpolation are skipped: at runtime they collapse to a
 * single interpolated string that can never match a source key.
 *
 * Usage:  node scripts/i18n/find-untranslated.cjs
 * Output: prints counts and writes the missing list to scripts/i18n/missing.json.
 * Feed missing.json to the translation workflow, then regenerate
 * constants/i18n/supplementalStrings.ts.
 */
const fs = require('fs');
const path = require('path');
const parser = require('@babel/parser');
const traverse = require('@babel/traverse').default;

const ROOT = path.resolve(__dirname, '../..');

// These modules are TS object literals, not JSON: keys are unquoted, strings are
// single-quoted, and the declaration carries a type annotation. Slicing the text
// and calling JSON.parse (as this used to) only ever worked on the two
// JSON.stringify-generated modules and silently skipped the hand-written ones.
// Parse them with the same babel the rest of this script already uses.
function loadTableKeys(file, covered) {
  const before = covered.size;
  try {
    const src = fs.readFileSync(path.join(ROOT, file), 'utf8');
    const ast = parser.parse(src, { sourceType: 'module', plugins: ['typescript'] });
    let found = false;
    traverse(ast, {
      // `export const X: ... = { ar: { 'source': 'translation' }, ... }`
      ObjectExpression(p) {
        // Only the outer language map: its values are themselves objects.
        if (!p.parentPath.isVariableDeclarator()) return;
        for (const langProp of p.node.properties) {
          if (langProp.type !== 'ObjectProperty') continue;
          if (langProp.value.type !== 'ObjectExpression') continue;
          for (const entry of langProp.value.properties) {
            if (entry.type !== 'ObjectProperty') continue;
            const k = entry.key;
            const name = k.type === 'StringLiteral' ? k.value : k.type === 'Identifier' ? k.name : null;
            if (name !== null) { covered.add(name); found = true; }
          }
        }
        p.skip();
      },
    });
    return { file, keys: covered.size - before, ok: found };
  } catch {
    return { file, keys: 0, ok: false };
  }
}

// autoStrings.ts merges a growing list of per-feature modules, so enumerate the
// directory rather than naming them. Hardcoding two of them (as this did) made
// every module added since invisible to the sweep, which reported strings as
// untranslated that the app has been translating for months.
const NOT_TABLES = new Set(['autoStrings.ts', 'strings.ts', 'languages.ts', 'index.ts', 'translationStore.ts']);

function loadCoverage() {
  const covered = new Set();
  const dir = path.join(ROOT, 'constants/i18n');
  const modules = fs.readdirSync(dir)
    .filter((f) => f.endsWith('.ts') && !f.endsWith('.d.ts') && !NOT_TABLES.has(f))
    .sort();
  const loaded = [];
  for (const f of modules) loaded.push(loadTableKeys(`constants/i18n/${f}`, covered));
  // curated EN_STRINGS values
  try {
    const s = fs.readFileSync(path.join(ROOT, 'constants/i18n/strings.ts'), 'utf8');
    const block = s.slice(s.indexOf('EN_STRINGS = {'), s.indexOf('} as const;'));
    for (const m of block.matchAll(/:\s*'([^']*)'/g)) covered.add(m[1]);
  } catch { /* ignore */ }
  // A module that fails to parse contributes nothing and would silently inflate
  // the missing list — say so rather than swallowing it.
  const failed = loaded.filter((r) => !r.ok);
  if (failed.length) {
    console.log(`WARNING: ${failed.length} module(s) unreadable, coverage understated:`);
    failed.forEach((r) => console.log(`  - ${r.file}`));
  }
  console.log(`translation modules: ${loaded.length - failed.length}/${loaded.length} parsed`);
  return covered;
}

function cleanJSXText(raw) {
  const lines = raw.split('\n');
  const acc = [];
  for (let k = 0; k < lines.length; k++) {
    let line = lines[k];
    if (k > 0) line = line.replace(/^[\t ]+/, '');
    if (k < lines.length - 1) line = line.replace(/[\t ]+$/, '');
    if (line) acc.push(line);
  }
  return acc.join(' ');
}

function isCandidate(s) {
  const t = s.trim();
  if (t.length < 2) return false;
  if (!/[A-Za-z]/.test(t)) return false;
  if (/^https?:\/\//.test(t)) return false;
  if (/^[a-z]+([A-Z][a-z]+)+$/.test(t) && !t.includes(' ')) return false; // camelCase ids
  return true;
}

function walk(dir, out) {
  for (const entry of fs.readdirSync(dir, { withFileTypes: true })) {
    if (entry.name === 'node_modules' || entry.name.startsWith('.')) continue;
    const p = path.join(dir, entry.name);
    if (entry.isDirectory()) walk(p, out);
    else if (entry.name.endsWith('.tsx')) out.push(p);
  }
}

const covered = loadCoverage();
const files = [];
walk(path.join(ROOT, 'app'), files);
walk(path.join(ROOT, 'components'), files);

const found = new Map();
const record = (token, file) => {
  const t = token.trim();
  if (!isCandidate(t) || covered.has(t)) return;
  if (!found.has(t)) found.set(t, new Set());
  found.get(t).add(path.relative(ROOT, file));
};

let parseErrors = 0;
for (const file of files) {
  let ast;
  try {
    ast = parser.parse(fs.readFileSync(file, 'utf8'), { sourceType: 'module', plugins: ['typescript', 'jsx'] });
  } catch { parseErrors++; continue; }
  traverse(ast, {
    JSXText(p) { const c = cleanJSXText(p.node.value); if (c) record(c, file); },
    JSXExpressionContainer(p) {
      if (!p.parentPath.isJSXElement()) return;
      const collect = (n) => {
        if (!n) return;
        if (n.type === 'StringLiteral') record(n.value, file);
        else if (n.type === 'ConditionalExpression') { collect(n.consequent); collect(n.alternate); }
        else if (n.type === 'LogicalExpression') { collect(n.left); collect(n.right); }
        else if (n.type === 'TemplateLiteral' && n.expressions.length === 0 && n.quasis[0]) record(n.quasis[0].value.cooked || '', file);
      };
      collect(p.node.expression);
    },
  });
}

const missing = [...found.keys()].sort((a, b) => a.localeCompare(b));
fs.writeFileSync(path.join(__dirname, 'missing.json'), JSON.stringify(missing, null, 2));
console.log(`files scanned:      ${files.length}`);
console.log(`parse errors:       ${parseErrors}`);
console.log(`covered keys:       ${covered.size}`);
console.log(`MISSING UI strings: ${missing.length}  (written to scripts/i18n/missing.json)`);
