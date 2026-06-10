#!/usr/bin/env node
/* Assembles constants/i18n/dialogStrings.ts from the per-language translation
 * files produced by the translation workflow (scripts/i18n/out/<lang>.json).
 *
 * Validates that every language covers every source string in
 * scripts/i18n/missing-dialogs.json and that no translation lost a {placeholder}.
 *
 * Usage: node scripts/i18n/build-dialog-strings.cjs
 */
const fs = require('fs');
const path = require('path');

const ROOT = path.resolve(__dirname, '../..');
const LANGS = ['ar', 'de', 'fr', 'es', 'it', 'nl', 'tr'];

const sources = JSON.parse(fs.readFileSync(path.join(__dirname, 'missing-dialogs.json'), 'utf8'));
const placeholdersOf = (s) => (s.match(/\{[a-zA-Z0-9_]+\}/g) || []).sort().join(',');

const tables = {};
let problems = 0;
for (const lang of LANGS) {
  const file = path.join(__dirname, 'out', `${lang}.json`);
  const table = JSON.parse(fs.readFileSync(file, 'utf8'));
  for (const src of sources) {
    if (typeof table[src] !== 'string' || !table[src].trim()) {
      console.error(`[${lang}] MISSING: ${JSON.stringify(src)}`);
      problems++;
    } else if (placeholdersOf(src) !== placeholdersOf(table[src])) {
      console.error(`[${lang}] PLACEHOLDER MISMATCH: ${JSON.stringify(src)} -> ${JSON.stringify(table[src])}`);
      problems++;
    }
  }
  for (const key of Object.keys(table)) {
    if (!sources.includes(key)) {
      console.error(`[${lang}] UNKNOWN KEY (not in missing-dialogs.json): ${JSON.stringify(key)}`);
      problems++;
    }
  }
  // Emit in source order for stable diffs.
  tables[lang] = Object.fromEntries(sources.map((s) => [s, table[s]]));
}

if (problems) {
  console.error(`\n${problems} problem(s) — dialogStrings.ts NOT written.`);
  process.exit(1);
}

const header = `// AUTO-GENERATED dialog & placeholder translations — i18n dialog pass (2026-06-11).
// Source(English)-keyed. Covers Alert.alert/Alert.prompt titles, messages and
// button labels (translated at call time by lib/i18n/alertTranslator.ts) and
// TextInput placeholders (components/TextInput.tsx). Merged ON TOP of
// supplementalStrings.ts in autoStrings.ts so these win on any key conflict.
// Do not hand-edit; regenerate via scripts/i18n/find-untranslated-dialogs.cjs
// + the translation workflow + scripts/i18n/build-dialog-strings.cjs.

import type { LanguageCode } from './languages';

export const DIALOG_TRANSLATIONS: Partial<Record<LanguageCode, Record<string, string>>> = `;

const body = JSON.stringify(tables, null, 2);
fs.writeFileSync(path.join(ROOT, 'constants/i18n/dialogStrings.ts'), `${header}${body};\n`);
console.log(`wrote constants/i18n/dialogStrings.ts (${sources.length} strings x ${LANGS.length} languages)`);
