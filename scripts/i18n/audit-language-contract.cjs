#!/usr/bin/env node
// Reproducible static evidence. No app config, sessions, network, or user data.
const fs = require('fs');
const { cwd } = require('process');
const path = require('path');
const ts = require('typescript');
const parser = require('@babel/parser');
const traverse = require('@babel/traverse').default;
const root = cwd();
const dir = path.join(root, 'constants/i18n');
const output = process.argv[2];
if (!output) throw new Error('Pass an output JSON path');
const previous = require.extensions['.ts'];
require.extensions['.ts'] = (module, file) => {
  if (!file.startsWith(dir + path.sep)) throw new Error('Catalog audit only loads catalog modules');
  module._compile(ts.transpileModule(fs.readFileSync(file, 'utf8'), { compilerOptions: { module: ts.ModuleKind.CommonJS, target: ts.ScriptTarget.ES2020 } }).outputText, file);
};
const { getAutoTranslations } = require(path.join(dir, 'autoStrings.ts'));
const { EN_STRINGS, STRINGS } = require(path.join(dir, 'strings.ts'));
const languages = ['ar', 'de', 'fr', 'es', 'it', 'nl', 'tr'];
const tokens = text => [...text.matchAll(/\{[\w]+\}/g)].map(match => match[0]).sort();
const punctuation = text => text.trim().replace(/[‘’]/g, "'").replace(/[“”]/g, '"').replace(/…/g, '...').replace(/[–—]/g, '-').replace(/\s+/g, ' ');
const report = { base: '3a9cca3999014eec90a5ac0dda3bf5c9472beb43', limits: 'Static candidates require semantic triage. Dynamic templates, computed props, navigation reachability, provider output and native layout need behavioral review. Equal source/target may be legitimate. Catalog completeness is not fluent linguistic review.', catalogs: [], duplicateObjectKeys: [], curatedMissing: {}, surfaces: {}, languages: {} };
for (const language of languages) report.curatedMissing[language] = Object.keys(EN_STRINGS).filter(key => !STRINGS[language]?.[key]);
for (const file of fs.readdirSync(dir).filter(file => file.endsWith('.ts')).sort()) {
  const source = fs.readFileSync(path.join(dir, file), 'utf8');
  const ast = parser.parse(source, { sourceType: 'module', plugins: ['typescript'] });
  traverse(ast, { ObjectExpression(p) {
    const seen = new Map();
    for (const prop of p.node.properties) {
      if (prop.type !== 'ObjectProperty') continue;
      const key = prop.key.type === 'Identifier' ? prop.key.name : prop.key.value;
      if (seen.has(key)) report.duplicateObjectKeys.push({ file, key, line: prop.loc.start.line, previousLine: seen.get(key) });
      seen.set(key, prop.loc.start.line);
    }
  } });
  const exports = require(path.join(dir, file));
  for (const [name, table] of Object.entries(exports)) {
    if (!name.endsWith('_TRANSLATIONS') || file === 'autoStrings.ts') continue;
    const all = [...new Set(languages.flatMap(language => Object.keys(table[language] ?? {})))];
    report.catalogs.push({ file, name, sourceCount: all.length, languages: Object.fromEntries(languages.map(language => [language, {
      missing: all.filter(key => !(key in (table[language] ?? {}))),
      equal: Object.entries(table[language] ?? {}).filter(([key,value]) => key === value).map(([key]) => key),
      placeholders: Object.entries(table[language] ?? {}).filter(([key,value]) => JSON.stringify(tokens(key)) !== JSON.stringify(tokens(value))).map(([key,value]) => ({ key, value })),
    }])) });
  }
}
// Preserve intentional generic-layer overrides in the inventory too. A conflict
// is a review candidate, not automatically an error; merge precedence is explicit.
report.crossCatalogSources = {};
for (const language of languages) {
  const owners = new Map();
  for (const catalog of report.catalogs) {
    const table = require(path.join(dir, catalog.file))[catalog.name][language] ?? {};
    for (const [source, target] of Object.entries(table)) {
      if (!owners.has(source)) owners.set(source, []);
      owners.get(source).push({ file: catalog.file, target });
    }
  }
  report.crossCatalogSources[language] = [...owners].filter(([, entries]) => entries.length > 1)
    .map(([source, entries]) => ({ source, owners: entries, conflicting: new Set(entries.map(entry => entry.target)).size > 1 }));
}
report.memoCandidates = [];
const candidates = new Map();
function add(text, file, line, kind) {
  if (!/[a-zA-Z]{2}/.test(text) || text.length < 3) return;
  if (!candidates.has(text)) candidates.set(text, []);
  candidates.get(text).push({ file: path.relative(root, file), line, kind });
}
function walk(dir) {
  for (const entry of fs.readdirSync(dir, { withFileTypes: true })) {
    const file = path.join(dir, entry.name);
    if (entry.isDirectory()) { walk(file); continue; }
    if (!/\.tsx?$/.test(file)) continue;
    const ast = parser.parse(fs.readFileSync(file, 'utf8'), { sourceType: 'module', plugins: ['typescript', 'jsx'] });
    traverse(ast, {
      JSXElement(p) {
        const node = p.node;
        const name = node.openingElement.name;
        if (name.type !== 'JSXIdentifier' || name.name !== 'Text') return;
        if (node.openingElement.attributes.some(a => a.type === 'JSXAttribute' && a.name.name === 'translate' && a.value?.expression?.value === false)) return;
        for (const child of node.children) {
          if (child.type === 'JSXText') {
            const text = child.value.split(/\r?\n/).map((line,i,all) => { if (i) line = line.trimStart(); if (i < all.length-1) line=line.trimEnd(); return line; }).filter(Boolean).join(' ');
            if (text.trim()) add(text.trim(), file, child.loc.start.line, 'Text');
          } else if (child.type === 'JSXExpressionContainer' && child.expression.type === 'StringLiteral') add(child.expression.value, file, child.loc.start.line, 'Text expression');
        }
      },
      JSXAttribute(p) {
        if (!['accessibilityLabel','accessibilityHint','placeholder'].includes(p.node.name.name)) return;
        const value = p.node.value;
        if (value?.type === 'StringLiteral') add(value.value, file, p.node.loc.start.line, p.node.name.name);
      },
      CallExpression(p) {
        if (p.node.callee.name === 'useMemo' && p.node.arguments[1]?.type === 'ArrayExpression') {
          let translates = false;
          p.traverse({ CallExpression(child) { if (child.node.callee.name === 'translateUiString') translates = true; } });
          const dependencies = p.node.arguments[1].elements.map(node => node?.type === 'Identifier' ? node.name : null);
          if (translates && !dependencies.some(name => /language|locale|translation/i.test(name ?? ''))) report.memoCandidates.push({ file: path.relative(root, file), line: p.node.loc.start.line, dependencies });
        }
        if (!['translateUiString','fillTemplate'].includes(p.node.callee.name)) return;
        const arg = p.node.arguments[0];
        if (arg?.type === 'StringLiteral') add(arg.value, file, arg.loc.start.line, p.node.callee.name);
      },
    });
  }
}
walk(path.join(root, 'app')); walk(path.join(root, 'components'));
const allSources = [...candidates.keys()];
for (const language of languages) {
  const table = getAutoTranslations(language);
  const normalized = new Map(Object.keys(table).map(key => [punctuation(key),key]));
  const missing = allSources.filter(key => !(key in table));
  report.languages[language] = { sourceCount: Object.keys(table).length, candidateCount: allSources.length, missingCount: missing.length,
    missing: missing.map(key => ({ key, sites: candidates.get(key), punctuationNearMatch: normalized.get(punctuation(key)) ?? null })),
    equal: Object.keys(table).filter(key => key === table[key]),
    placeholders: Object.entries(table).filter(([key,value]) => JSON.stringify(tokens(key)) !== JSON.stringify(tokens(value))).map(([key,value]) => ({ key,value })),
  };
}
for (const [key,sites] of candidates) for (const {file} of sites) {
  const surface = file.split('/').slice(0,2).join('/');
  const entry = report.surfaces[surface] ??= { candidates: 0, missingDutch: 0 };
  entry.candidates++;
  if (!(key in getAutoTranslations('nl'))) entry.missingDutch++;
}
fs.writeFileSync(output, JSON.stringify(report,null,2)+'\n');
require.extensions['.ts'] = previous;
console.log(JSON.stringify({ catalogs: report.catalogs.length, duplicateObjectKeys: report.duplicateObjectKeys.length, languages: Object.fromEntries(languages.map(language => [language, { sources: report.languages[language].sourceCount, uiCandidates: allSources.length, missing: report.languages[language].missingCount, placeholders: report.languages[language].placeholders.length }])) },null,2));
