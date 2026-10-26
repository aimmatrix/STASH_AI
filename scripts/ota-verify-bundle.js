#!/usr/bin/env node
/* global Buffer */
/**
 * ota-verify-bundle — prove an exported JS bundle actually contains every
 * `EXPO_PUBLIC_*` value the source reads, BEFORE `eas update` publishes it.
 *
 * Why this exists (2026-09-18): `eas update --environment production` exports
 * with `EXPO_NO_DOTENV=1`, so a var that lives only in local `.env` (the
 * Supabase anon key, RevenueCat keys) inlines as `undefined`. Metro's transform
 * cache is not keyed on env values either, so a stale cache can hide the gap
 * for weeks and then a fresh worktree ships a bundle that throws
 * "Missing EXPO_PUBLIC_SUPABASE_ANON_KEY" on every launch. Two OTAs to
 * runtime 2.2.6 (17–18 Sep 2026) crashed every user this way.
 *
 * Usage: this runs inside `npm run ota:prepare`, which supplies the values from
 * EAS production variables. Do NOT source a local .env to satisfy it — that
 * makes the bundle pass here from values the next operator or worktree will not
 * have, which is exactly how 17–18 September shipped. Fix the EAS variable
 * instead (it must be plaintext or sensitive, not secret). To check an existing
 * export by hand:
 *   node scripts/ota-verify-bundle.js dist/ota-XXXXXX
 *
 * Exit 1 if any required var is missing from the shell OR absent from the
 * bundle bytes. Values are never printed — only names and counts.
 */
const fs = require('fs');
const path = require('path');

const ROOT = path.resolve(__dirname, '..');
const SCAN_DIRS = ['app', 'lib', 'components', 'hooks', 'context', 'contexts', 'constants'];
const SCAN_FILES = ['index.js', 'app.config.js'];

/** Names the app reads that may legitimately be absent (mirrors check-env.js). */
const OPTIONAL_NAMES = new Set([
  'EXPO_PUBLIC_SENTRY_DSN',
  'EXPO_PUBLIC_AMAZON_ASSOC_TAG',
  'EXPO_PUBLIC_SKIMLINKS_ID',
  // Dev-only Focused Home override, read behind __DEV__ (lib/homeFocused.ts).
  // Production must NOT set it, so it can never be required here.
  'EXPO_PUBLIC_FORCE_FOCUSED_HOME',
  // Dev-only Stash Bot demo switches, read behind __DEV__; production must NOT set them.
  'EXPO_PUBLIC_STASH_PET_DEMO',
  'EXPO_PUBLIC_STASH_PET_DEMO_CLOCK',
  // Dev-only free-Pro pilot fixtures, read behind __DEV__; production must NOT set them.
  'EXPO_PUBLIC_ACCESS_PILOT_DEV_STOREFRONT',
  'EXPO_PUBLIC_ACCESS_PILOT_FIXTURE',
  'EXPO_PUBLIC_ACCESS_PILOT_FIXTURE_TERMS',
]);

/**
 * Pure check: which of `names` are not inlined in `bundle`?
 * - `emptyInShell`: name has no value in `env` (so it could never be inlined)
 * - `missingFromBundle`: has a value, but the bytes are not in the bundle
 * `optional` names are reported separately and never fail the check.
 */
function findMissingInlinedVars(bundle, env, names, optional = OPTIONAL_NAMES) {
  const buf = Buffer.isBuffer(bundle) ? bundle : Buffer.from(bundle);
  const emptyInShell = [];
  const missingFromBundle = [];
  const optionalAbsent = [];
  const present = [];
  for (const name of [...names].sort()) {
    const value = (env[name] ?? '').trim();
    const isOptional = optional.has(name);
    if (!value) {
      (isOptional ? optionalAbsent : emptyInShell).push(name);
      continue;
    }
    if (buf.indexOf(Buffer.from(value)) === -1) {
      (isOptional ? optionalAbsent : missingFromBundle).push(name);
    } else {
      present.push(name);
    }
  }
  return { emptyInShell, missingFromBundle, optionalAbsent, present };
}

function collectFiles(dir, out) {
  if (!fs.existsSync(dir)) return;
  for (const entry of fs.readdirSync(dir, { withFileTypes: true })) {
    if (entry.name === 'node_modules' || entry.name.startsWith('.')) continue;
    const full = path.join(dir, entry.name);
    if (entry.isDirectory()) collectFiles(full, out);
    else if (/\.(tsx?|jsx?|mjs|cjs)$/.test(entry.name) && !/\.test\.tsx?$/.test(entry.name)) out.push(full);
  }
}

/** Every `process.env.EXPO_PUBLIC_*` the client source reads. */
function deriveRequiredPublicNames() {
  const files = [];
  for (const dir of SCAN_DIRS) collectFiles(path.join(ROOT, dir), files);
  for (const file of SCAN_FILES) if (fs.existsSync(path.join(ROOT, file))) files.push(path.join(ROOT, file));
  const names = new Set();
  const pattern = /process\.env\.(EXPO_PUBLIC_[A-Z0-9_]+)/g;
  for (const file of files) {
    const source = fs.readFileSync(file, 'utf8');
    for (const match of source.matchAll(pattern)) names.add(match[1]);
  }
  // `EXPO_PUBLIC_X` is the placeholder used in comments/docs, never a real var.
  names.delete('EXPO_PUBLIC_X');
  return [...names];
}

function findBundles(exportDir) {
  const out = [];
  const walk = (dir) => {
    if (!fs.existsSync(dir)) return;
    for (const entry of fs.readdirSync(dir, { withFileTypes: true })) {
      const full = path.join(dir, entry.name);
      if (entry.isDirectory()) walk(full);
      else if (/\.(hbc|js)$/.test(entry.name) && full.includes(path.join('_expo', 'static', 'js'))) out.push(full);
    }
  };
  walk(exportDir);
  return out;
}

function main() {
  const exportDir = process.argv[2];
  if (!exportDir) {
    console.error('usage: node scripts/ota-verify-bundle.js <expo-export-output-dir>');
    process.exit(2);
  }
  const bundles = findBundles(path.resolve(exportDir));
  if (bundles.length === 0) {
    console.error(`[ota-verify] no bundle under ${exportDir}/_expo/static/js — run \`npx expo export\` first.`);
    process.exit(2);
  }
  const names = deriveRequiredPublicNames();
  let failed = false;
  for (const bundle of bundles) {
    const result = findMissingInlinedVars(fs.readFileSync(bundle), process.env, names);
    console.log(`[ota-verify] ${path.relative(process.cwd(), bundle)}`);
    for (const n of result.present) console.log(`  ok       ${n}`);
    for (const n of result.optionalAbsent) console.log(`  optional ${n} (absent — feature silently off)`);
    for (const n of result.emptyInShell) console.log(`  MISSING  ${n} — no value in the environment; set it as a readable (plaintext or sensitive) EAS production variable, not from a local .env`);
    for (const n of result.missingFromBundle) console.log(`  MISSING  ${n} — has a shell value but is NOT in the bundle; export with --clear (stale Metro cache)`);
    if (result.emptyInShell.length || result.missingFromBundle.length) failed = true;
  }
  if (failed) {
    console.error('[ota-verify] FAIL — do not publish: required configuration is missing; startup or affected features can fail.');
    process.exit(1);
  }
  const requiredCount = names.filter((n) => !OPTIONAL_NAMES.has(n)).length;
  console.log(`[ota-verify] OK — all ${requiredCount} required public vars are inlined.`);
}

module.exports = { findMissingInlinedVars, deriveRequiredPublicNames, OPTIONAL_NAMES };

if (require.main === module) main();
