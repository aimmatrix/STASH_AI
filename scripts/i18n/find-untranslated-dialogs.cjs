#!/usr/bin/env node
/* Finds Alert.alert / Alert.prompt strings and TextInput placeholders that the
 * runtime translators can match but that are NOT yet in any constants/i18n table.
 *
 * Companion to find-untranslated.cjs (which covers <Text> children). Native
 * alert dialogs and placeholder props never render through components/Text, so
 * they are translated by lib/i18n/alertTranslator.ts and components/TextInput.tsx
 * instead — both do the same exact source-string lookup against AUTO_TRANSLATIONS.
 *
 * Extracted:
 *   - Alert.alert(title, message?, buttons?) / Alert.prompt(...): static string
 *     literals in title/message positions (incl. both arms of ternaries and
 *     logical fallbacks) and every button `text:` value.
 *   - placeholder JSX attribute string values on any element.
 * Template literals with interpolation are skipped: they collapse to a single
 * interpolated string at runtime that can never match a source key.
 *
 * Usage:  node scripts/i18n/find-untranslated-dialogs.cjs
 * Output: prints counts and writes the missing list to
 * scripts/i18n/missing-dialogs.json. Feed it to the translation workflow, then
 * regenerate constants/i18n/dialogStrings.ts.
 */
const fs = require('fs');
const path = require('path');
const parser = require('@babel/parser');
const traverse = require('@babel/traverse').default;

const ROOT = path.resolve(__dirname, '../..');

function loadTableKeys(file, covered) {
  try {
    const src = fs.readFileSync(path.join(ROOT, file), 'utf8');
    const i = src.indexOf('= {');
    const j = src.lastIndexOf('};');
    if (i === -1 || j === -1) return;
    // tolerate full-line // comments and trailing commas (valid TS, not valid JSON)
    const body = src.slice(i + 2, j + 1)
      .split('\n').filter((l) => !/^\s*\/\//.test(l)).join('\n')
      .replace(/,(\s*[}\]])/g, '$1');
    const obj = JSON.parse(body);
    for (const lang of Object.keys(obj)) for (const k of Object.keys(obj[lang])) covered.add(k);
  } catch { /* file may not exist yet */ }
}

function loadCoverage() {
  const covered = new Set();
  loadTableKeys('constants/i18n/bulkStrings.ts', covered);
  loadTableKeys('constants/i18n/supplementalStrings.ts', covered);
  loadTableKeys('constants/i18n/dialogStrings.ts', covered);
  try {
    const s = fs.readFileSync(path.join(ROOT, 'constants/i18n/strings.ts'), 'utf8');
    const block = s.slice(s.indexOf('EN_STRINGS = {'), s.indexOf('} as const;'));
    for (const m of block.matchAll(/:\s*'([^']*)'/g)) covered.add(m[1]);
  } catch { /* ignore */ }
  return covered;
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
    else if (entry.name.endsWith('.tsx') || entry.name.endsWith('.ts')) out.push(p);
  }
}

const covered = loadCoverage();
const files = [];
walk(path.join(ROOT, 'app'), files);
walk(path.join(ROOT, 'components'), files);
walk(path.join(ROOT, 'hooks'), files);
walk(path.join(ROOT, 'lib'), files);
walk(path.join(ROOT, 'context'), files);

const found = new Map();
const record = (token, file) => {
  if (typeof token !== 'string') return;
  const t = token.trim();
  if (!isCandidate(t) || covered.has(t)) return;
  if (!found.has(t)) found.set(t, new Set());
  found.get(t).add(path.relative(ROOT, file));
};

// Collect static strings from an expression node (both ternary arms etc.).
function collect(n, file) {
  if (!n) return;
  if (n.type === 'StringLiteral') record(n.value, file);
  else if (n.type === 'ConditionalExpression') { collect(n.consequent, file); collect(n.alternate, file); }
  else if (n.type === 'LogicalExpression') { collect(n.left, file); collect(n.right, file); }
  else if (n.type === 'TemplateLiteral' && n.expressions.length === 0 && n.quasis[0]) record(n.quasis[0].value.cooked || '', file);
}

function collectButtons(n, file) {
  if (!n || n.type !== 'ArrayExpression') return;
  for (const el of n.elements) {
    if (!el || el.type !== 'ObjectExpression') continue;
    for (const prop of el.properties) {
      if (prop.type === 'ObjectProperty' && !prop.computed
          && ((prop.key.type === 'Identifier' && prop.key.name === 'text')
            || (prop.key.type === 'StringLiteral' && prop.key.value === 'text'))) {
        collect(prop.value, file);
      }
    }
  }
}

let parseErrors = 0;
let alertCalls = 0;
let placeholders = 0;
for (const file of files) {
  let ast;
  try {
    ast = parser.parse(fs.readFileSync(file, 'utf8'), { sourceType: 'module', plugins: ['typescript', 'jsx'] });
  } catch { parseErrors++; continue; }
  traverse(ast, {
    CallExpression(p) {
      const callee = p.node.callee;
      if (callee.type !== 'MemberExpression' || callee.object.type !== 'Identifier'
          || callee.object.name !== 'Alert' || callee.property.type !== 'Identifier'
          || (callee.property.name !== 'alert' && callee.property.name !== 'prompt')) return;
      alertCalls++;
      const [title, message, buttons] = p.node.arguments;
      collect(title, file);
      collect(message, file);
      collectButtons(buttons, file);
    },
    JSXAttribute(p) {
      if (p.node.name.type !== 'JSXIdentifier' || p.node.name.name !== 'placeholder') return;
      placeholders++;
      const v = p.node.value;
      if (!v) return;
      if (v.type === 'StringLiteral') record(v.value, file);
      else if (v.type === 'JSXExpressionContainer') collect(v.expression, file);
    },
  });
}

const missing = [...found.keys()].sort((a, b) => a.localeCompare(b));
fs.writeFileSync(path.join(__dirname, 'missing-dialogs.json'), JSON.stringify(missing, null, 2));
console.log(`files scanned:      ${files.length}`);
console.log(`parse errors:       ${parseErrors}`);
console.log(`Alert calls seen:   ${alertCalls}`);
console.log(`placeholders seen:  ${placeholders}`);
console.log(`covered keys:       ${covered.size}`);
console.log(`missing strings:    ${missing.length}`);
console.log(`wrote scripts/i18n/missing-dialogs.json`);
