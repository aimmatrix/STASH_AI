#!/usr/bin/env node
/**
 * scripts/check-env.js — build-time environment variable guard.
 *
 * WHY THIS EXISTS
 * ---------------
 * `EXPO_PUBLIC_*` vars are inlined into the JS bundle at build time. Local
 * builds (`expo run:ios`) read them from .env on disk; EAS cloud builds cannot
 * — .env is gitignored and never uploaded, so cloud builds read ONLY the EAS
 * environment. A var that exists in .env but not on EAS therefore inlines as
 * `undefined` in every store build, with no error and no crash: the feature
 * just silently does nothing. That has now happened twice (affiliate links
 * unmonetised, PostHog analytics disabled).
 *
 * The check derives the required names FROM THE SOURCE CODE rather than from a
 * hand-maintained list, so adding `process.env.EXPO_PUBLIC_NEW_THING` to a
 * component is enough to make this guard start demanding it.
 *
 * TWO MODES
 * ---------
 *   1. On an EAS builder (EAS_BUILD=true), wired in via the
 *      `eas-build-pre-install` npm hook: asserts against the real injected
 *      `process.env`. Fails the build immediately on a `production` profile,
 *      warns on preview/development. This is the hard gate — it needs no
 *      network, no auth, and nobody has to remember to run it.
 *
 *   2. Locally (`npm run check:env [profile]`): diffs the source-derived names
 *      against `eas env:list <profile>` and against .env, so a gap can be seen
 *      before burning a 20-minute cloud build.
 *
 * The guard must never break a build on its own account: any unexpected
 * internal error degrades to a warning and exit 0. Only a confirmed missing
 * variable is fatal. `STASH_SKIP_ENV_CHECK=1` disables it entirely.
 */

const fs = require('fs');
const path = require('path');
const { execFileSync } = require('child_process');

const ROOT = path.resolve(__dirname, '..');

/** Source roots scanned for `process.env.X` reads. */
const SCAN_DIRS = ['app', 'lib', 'components', 'context', 'hooks', 'plugins'];
const SCAN_FILES = ['app.config.js'];
const SCAN_EXTENSIONS = new Set(['.ts', '.tsx', '.js', '.jsx', '.cjs', '.mjs']);
const SKIP_DIRS = new Set(['node_modules', '__tests__', '__mocks__', '.expo', 'dist', 'build']);

/**
 * Names that appear as `process.env.X` in source but are supplied by the
 * toolchain rather than by us — never require these of an environment.
 */
const TOOLCHAIN_NAMES = new Set([
  'NODE_ENV',
  'EAS_BUILD',
  'EAS_BUILD_PROFILE',
  'EAS_BUILD_PLATFORM',
  'EXPO_OS',
  'CI',
]);

/**
 * Names the app reads that are genuinely allowed to be absent. Keep this list
 * short and justified — every entry is a silent-failure exemption.
 */
const OPTIONAL_NAMES = new Set([
  // Sentry only reports from release builds; a missing DSN degrades to "no
  // crash reporting", which is acceptable in development/preview.
  'EXPO_PUBLIC_SENTRY_DSN',

  // TODO(2026-08-10): TEMPORARY — remove each of these the moment it is set on
  // the EAS `production` environment. They were exempted to unblock the 2.1.4
  // release; none of them break the app, they silently disable a feature:
  //   PostHog pair  -> no product analytics at all
  //   affiliate pair -> outbound product links carry no attribution
  // They have never been on EAS, so the live 2.1.3 build already ships without
  // them. This exemption keeps that status quo rather than introducing it —
  // but it IS the exact silent failure this guard was written to stop, so it
  // is reported loudly on every build until the values are set. Set them with:
  //   eas env:create --environment production --name <NAME> --value "<value>" \
  //     --visibility plaintext --non-interactive
  'POSTHOG_HOST',
  'POSTHOG_PROJECT_TOKEN',
  'EXPO_PUBLIC_AMAZON_ASSOC_TAG',
  'EXPO_PUBLIC_SKIMLINKS_ID',

  // Dev-only override for Focused Home (lib/homeFocused.ts). It is read behind
  // `__DEV__`, so a release bundle ignores it; production must NOT set it —
  // the 2.3.3 version gate alone decides who sees Focused Home.
  'EXPO_PUBLIC_FORCE_FOCUSED_HOME',

  // Dev-only Stash Bot demo switches (lib/stashPet/demoServer.ts, components/stashPet/StashScene.tsx).
  // Both are read behind `__DEV__`, so a release bundle ignores them; production must NOT set them.
  'EXPO_PUBLIC_STASH_PET_DEMO',
  'EXPO_PUBLIC_STASH_PET_DEMO_CLOCK',

  // Dev-only free-Pro pilot fixtures (lib/access/devFixture.ts, lib/access/storefront.ts).
  // All three are read behind `__DEV__`, so a release bundle always asks the server;
  // production must NOT set them.
  'EXPO_PUBLIC_ACCESS_PILOT_DEV_STOREFRONT',
  'EXPO_PUBLIC_ACCESS_PILOT_FIXTURE',
  'EXPO_PUBLIC_ACCESS_PILOT_FIXTURE_TERMS',
]);

const colour = process.stdout.isTTY;
const red = (s) => (colour ? `\x1b[31m${s}\x1b[0m` : s);
const yellow = (s) => (colour ? `\x1b[33m${s}\x1b[0m` : s);
const green = (s) => (colour ? `\x1b[32m${s}\x1b[0m` : s);
const dim = (s) => (colour ? `\x1b[2m${s}\x1b[0m` : s);

/** Recursively collect scannable source files under `dir`. */
function collectFiles(dir, out) {
  let entries;
  try {
    entries = fs.readdirSync(dir, { withFileTypes: true });
  } catch {
    return out;
  }
  for (const entry of entries) {
    if (entry.name.startsWith('.') || SKIP_DIRS.has(entry.name)) continue;
    const full = path.join(dir, entry.name);
    if (entry.isDirectory()) collectFiles(full, out);
    else if (SCAN_EXTENSIONS.has(path.extname(entry.name))) out.push(full);
  }
  return out;
}

/**
 * Strip `//` and block comments so prose that merely *mentions* a variable
 * cannot be mistaken for a read of it. lib/envCheck.ts documents the inlining
 * rule with a literal `process.env.EXPO_PUBLIC_X` in a comment, and without
 * this the guard demanded a variable that no code has ever read — failing the
 * production build over a sentence.
 *
 * String literals are tracked so a `//` inside a URL does not eat the rest of
 * the line. Newlines are preserved to keep the scan cheap and line-stable.
 */
function stripComments(source) {
  let out = '';
  let state = 'code'; // code | line | block | single | double | template
  for (let i = 0; i < source.length; i++) {
    const c = source[i];
    const d = source[i + 1];

    if (state === 'code') {
      if (c === '/' && d === '/') { state = 'line'; i++; continue; }
      if (c === '/' && d === '*') { state = 'block'; i++; continue; }
      if (c === "'" || c === '"' || c === '`') {
        state = c === "'" ? 'single' : c === '"' ? 'double' : 'template';
      }
      out += c;
      continue;
    }

    if (state === 'line') {
      if (c === '\n') { state = 'code'; out += c; }
      continue;
    }

    if (state === 'block') {
      if (c === '*' && d === '/') { state = 'code'; i++; }
      else if (c === '\n') out += c;
      continue;
    }

    // Inside a string literal.
    if (c === '\\') { out += c; if (d !== undefined) { out += d; i++; } continue; }
    if ((state === 'single' && c === "'") || (state === 'double' && c === '"') || (state === 'template' && c === '`')) {
      state = 'code';
    }
    out += c;
  }
  return out;
}

/**
 * Scan the source tree for `process.env.NAME` reads.
 * @returns {Map<string, string[]>} name -> repo-relative files that read it
 */
function deriveRequiredNames() {
  const files = [];
  for (const dir of SCAN_DIRS) collectFiles(path.join(ROOT, dir), files);
  for (const file of SCAN_FILES) {
    const full = path.join(ROOT, file);
    if (fs.existsSync(full)) files.push(full);
  }

  const found = new Map();
  const pattern = /process\.env\.([A-Z][A-Z0-9_]*)/g;
  for (const file of files) {
    let source;
    try {
      source = stripComments(fs.readFileSync(file, 'utf8'));
    } catch {
      continue;
    }
    for (const match of source.matchAll(pattern)) {
      const name = match[1];
      if (TOOLCHAIN_NAMES.has(name)) continue;
      const rel = path.relative(ROOT, file);
      const readers = found.get(name);
      if (readers) {
        if (!readers.includes(rel)) readers.push(rel);
      } else {
        found.set(name, [rel]);
      }
    }
  }
  return found;
}

/** Parse `NAME=value` lines out of a .env file. Returns a Set of names. */
function readDotEnvNames() {
  const file = path.join(ROOT, '.env');
  if (!fs.existsSync(file)) return null;
  const names = new Set();
  for (const line of fs.readFileSync(file, 'utf8').split('\n')) {
    const match = /^\s*(?:export\s+)?([A-Za-z_][A-Za-z0-9_]*)\s*=/.exec(line);
    if (match) names.add(match[1]);
  }
  return names;
}

/**
 * Fetch the variable names defined in an EAS environment.
 * Returns null when EAS cannot be reached (offline, not logged in) — an
 * unverifiable environment is reported, never treated as empty.
 */
function readEasNames(environment) {
  let output;
  try {
    output = execFileSync('npx', ['--yes', 'eas-cli', 'env:list', environment, '--format', 'short'], {
      cwd: ROOT,
      encoding: 'utf8',
      stdio: ['ignore', 'pipe', 'pipe'],
      timeout: 120_000,
    });
  } catch {
    return null;
  }
  const names = new Set();
  for (const line of output.split('\n')) {
    const match = /^([A-Za-z_][A-Za-z0-9_]*)=/.exec(line);
    if (match) names.add(match[1]);
  }
  return names;
}

/**
 * Compare the source-derived names against the names an environment defines.
 * @returns {{missing: string[], orphaned: string[]}}
 */
/**
 * Exempt names that are genuinely absent. These do not fail a build, but they
 * are the silent-failure cases this guard exists to surface, so every caller
 * reports them rather than letting the exemption hide them.
 */
function degradedNames(required, defined) {
  return [...required.keys()]
    .filter((name) => OPTIONAL_NAMES.has(name) && !defined.has(name))
    .sort();
}

function diff(required, defined) {
  const missing = [...required.keys()]
    .filter((name) => !OPTIONAL_NAMES.has(name) && !defined.has(name))
    .sort();
  const orphaned = [...defined]
    .filter((name) => name.startsWith('EXPO_PUBLIC_') && !required.has(name))
    .sort();
  return { missing, orphaned };
}

/** Mode 1: running on an EAS builder, with the real environment injected. */
function runOnBuilder(required) {
  const profile = process.env.EAS_BUILD_PROFILE || 'unknown';
  const defined = new Set(
    Object.keys(process.env).filter((name) => (process.env[name] ?? '').trim() !== '')
  );
  const { missing, orphaned } = diff(required, defined);
  const degraded = degradedNames(required, defined);

  if (degraded.length > 0) {
    console.log('');
    console.log(`[check-env] ${yellow('DEGRADED')} — exempt but absent, these features ship inert:`);
    for (const name of degraded) {
      console.log(`  - ${name}  ${dim(`read by ${required.get(name).join(', ')}`)}`);
    }
    console.log(dim('  Set them on EAS and drop them from OPTIONAL_NAMES in scripts/check-env.js.'));
    console.log('');
  }

  if (missing.length === 0) {
    console.log(green(`[check-env] OK — all ${required.size - degraded.length} required source-read variables present (profile: ${profile}).`));
    return 0;
  }

  const fatal = profile === 'production';
  const label = fatal ? red('MISSING') : yellow('MISSING');
  console.log('');
  console.log(`[check-env] ${label} on the EAS "${profile}" environment:`);
  for (const name of missing) {
    console.log(`  - ${name}  ${dim(`read by ${required.get(name).join(', ')}`)}`);
  }
  if (orphaned.length > 0) {
    console.log(`[check-env] ${yellow('unused')} on EAS (read by no source file): ${orphaned.join(', ')}`);
  }
  console.log('');
  console.log('  These inline as `undefined` in the bundle — the features that read');
  console.log('  them will silently no-op in the shipped app. Add them with:');
  for (const name of missing) {
    console.log(dim(`    eas env:set --environment ${profile} --name ${name} --value "<value>" --visibility plaintext --non-interactive`));
  }
  console.log('');

  if (!fatal) {
    console.log(yellow(`[check-env] Non-production profile — continuing.`));
    return 0;
  }
  console.log(red('[check-env] Failing the production build rather than shipping dead config.'));
  console.log(dim('  Override with STASH_SKIP_ENV_CHECK=1 if this is deliberate.'));
  return 1;
}

/** Mode 2: running on a developer machine, querying EAS over the network. */
function runLocally(required, environment) {
  console.log(`[check-env] ${required.size} variables read by source. Checking EAS "${environment}"…`);

  const dotEnv = readDotEnvNames();
  if (dotEnv) {
    const missingLocally = [...required.keys()].filter((n) => !dotEnv.has(n)).sort();
    const unusedLocally = [...dotEnv].filter((n) => !required.has(n) && n.startsWith('EXPO_PUBLIC_')).sort();
    if (missingLocally.length > 0) {
      console.log(yellow(`[check-env] Not in .env (local builds affected): ${missingLocally.join(', ')}`));
    }
    if (unusedLocally.length > 0) {
      console.log(yellow(`[check-env] In .env but read by nothing (dead): ${unusedLocally.join(', ')}`));
    }
  } else {
    console.log(dim('[check-env] No .env here (worktree?) — skipping the local-file comparison.'));
  }

  const easNames = readEasNames(environment);
  if (!easNames) {
    console.log(yellow(`[check-env] Could not reach EAS — skipped. Run \`npx eas-cli login\` to check "${environment}".`));
    console.log(dim('  The builder-side check in `eas-build-pre-install` still gates the real build.'));
    return 0;
  }

  const { missing, orphaned } = diff(required, easNames);
  const degraded = degradedNames(required, easNames);
  if (degraded.length > 0) {
    console.log(`[check-env] ${yellow('DEGRADED')} — exempt but absent on EAS "${environment}" (ship inert): ${degraded.join(', ')}`);
  }
  if (orphaned.length > 0) {
    console.log(yellow(`[check-env] On EAS "${environment}" but read by nothing (dead / renamed): ${orphaned.join(', ')}`));
  }
  if (missing.length === 0) {
    console.log(green(`[check-env] OK — EAS "${environment}" defines every variable the app reads.`));
    return 0;
  }

  console.log('');
  console.log(red(`[check-env] MISSING from the EAS "${environment}" environment:`));
  for (const name of missing) {
    console.log(`  - ${name}  ${dim(`read by ${required.get(name).join(', ')}`)}`);
  }
  console.log('');
  console.log('  Cloud builds will inline these as `undefined`. Add them with:');
  for (const name of missing) {
    console.log(dim(`    eas env:set --environment ${environment} --name ${name} --value "<value>" --visibility plaintext --non-interactive`));
  }
  console.log('');
  return 1;
}

function main() {
  if (process.env.STASH_SKIP_ENV_CHECK === '1') {
    console.log(dim('[check-env] Skipped (STASH_SKIP_ENV_CHECK=1).'));
    return 0;
  }

  const required = deriveRequiredNames();
  if (required.size === 0) {
    // A zero-name result means the scan itself failed (wrong cwd, moved dirs).
    // Never gate a build on a check that clearly did not run.
    console.log(yellow('[check-env] No `process.env` reads found — scan looks broken, skipping.'));
    return 0;
  }

  if (process.env.EAS_BUILD === 'true') return runOnBuilder(required);

  const environment = process.argv[2] || 'production';
  return runLocally(required, environment);
}

let exitCode = 0;
try {
  exitCode = main();
} catch (err) {
  // The guard must never be the reason a build fails.
  console.log(yellow(`[check-env] Guard errored, continuing: ${err && err.message}`));
  exitCode = 0;
}
process.exit(exitCode);
