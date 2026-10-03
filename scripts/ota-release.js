#!/usr/bin/env node
/** Export once, verify, and publish only the verified bytes. See docs/deploy/ota-safety.md. */
const fs = require('fs');
const { Buffer } = require('buffer');
const path = require('path');
const { createHash } = require('crypto');
const { execFileSync } = require('child_process');
const { deriveRequiredPublicNames, findMissingInlinedVars, OPTIONAL_NAMES } = require('./ota-verify-bundle');

const ROOT = path.resolve(__dirname, '..');
const RECEIPT = 'ota-verified.json';
const CONFIG_NAMES = ['POSTHOG_PROJECT_TOKEN', 'POSTHOG_HOST', 'APPSFLYER_DEV_KEY', 'APPSFLYER_APP_ID'];
// Optional config values still affect the resolved manifest and must be sealed.
const OPTIONAL_CONFIG_NAMES = ['STASH_SWIPE_ONBOARDING'];
const hash = (value) => createHash('sha256').update(value).digest('hex');
const quote = (value) => `'${String(value).replace(/'/g, "'\\''")}'`;
const envCommand = (args) => ['node', 'scripts/ota-release.js', ...args]
  .map((value, index) => index === 0 ? value : quote(value)).join(' ');

function run(command, args, env = process.env) {
  execFileSync(command, args, { cwd: ROOT, env, stdio: 'inherit' });
}

function checkEnvironment(env) {
  const required = [...deriveRequiredPublicNames().filter(n => !OPTIONAL_NAMES.has(n)),
    'EXPO_PUBLIC_SENTRY_DSN', ...CONFIG_NAMES];
  const missing = required.filter(n => !env[n]?.trim());
  if (missing.length) throw new Error(`Missing production configuration: ${missing.join(', ')}. Set readable EAS production variables before preparing an OTA.`);
}

function verifyBundles(dir, env) {
  checkEnvironment(env);
  const metadata = JSON.parse(fs.readFileSync(path.join(dir, 'metadata.json'), 'utf8'));
  const platforms = Object.keys(metadata.fileMetadata || {}).sort();
  if (!platforms.length || platforms.some(p => !['ios', 'android'].includes(p))) {
    throw new Error('Expected an iOS and/or Android export in metadata.json.');
  }
  const optional = new Set([...OPTIONAL_NAMES].filter(n => n !== 'EXPO_PUBLIC_SENTRY_DSN'));
  for (const platform of platforms) {
    const file = metadata.fileMetadata[platform].bundle;
    if (typeof file !== 'string' || !file.startsWith(`_expo/static/js/${platform}/`) || file.includes('..')) {
      throw new Error(`Invalid ${platform} launch bundle path.`);
    }
    const bytes = fs.readFileSync(path.join(dir, file));
    const result = findMissingInlinedVars(bytes, env, deriveRequiredPublicNames(), optional);
    const missing = [...result.emptyInShell, ...result.missingFromBundle];
    if (missing.length) throw new Error(`${platform} bundle is missing: ${missing.join(', ')}. Re-run ota:prepare; do not publish.`);
    const sourceMap = JSON.parse(fs.readFileSync(path.join(dir, `${file}.map`), 'utf8'));
    const debugId = sourceMap.debug_id || sourceMap.debugId;
    if (typeof debugId !== 'string' || !debugId.length || !bytes.includes(Buffer.from(debugId))) {
      throw new Error(`${platform} bundle and source map must contain a matching Sentry debug ID.`);
    }
  }
  return platforms;
}

// Seal every output file (assets and source maps too), not just the launch bundle.
function artifactHashes(dir) {
  const hashes = {};
  function walk(current) {
    for (const entry of fs.readdirSync(current, { withFileTypes: true }).sort((a, b) => a.name.localeCompare(b.name))) {
      const full = path.join(current, entry.name);
      const rel = path.relative(dir, full);
      if (rel === RECEIPT) continue;
      if (entry.isSymbolicLink()) throw new Error('Symlinks are not allowed in an OTA export.');
      if (entry.isDirectory()) walk(full);
      else if (entry.isFile()) hashes[rel] = hash(fs.readFileSync(full));
    }
  }
  walk(dir);
  return hashes;
}

function configurationHash(env) {
  // EAS re-resolves app.config.js even with --skip-bundler. Bind the receipt to
  // the config, native plugins, dependency lockfile, and values used at export.
  const files = ['app.json', 'app.config.js', 'eas.json', 'package.json', 'package-lock.json', 'metro.config.js', 'babel.config.js'];
  function plugins(dir) {
    for (const entry of fs.readdirSync(path.join(ROOT, dir), { withFileTypes: true })) {
      const rel = path.join(dir, entry.name);
      if (entry.isDirectory()) plugins(rel);
      else files.push(rel);
    }
  }
  plugins('plugins');
  const config = files.sort().map(f => [f, hash(fs.readFileSync(path.join(ROOT, f)))]);
  const names = [...new Set([...deriveRequiredPublicNames(), ...CONFIG_NAMES, ...OPTIONAL_CONFIG_NAMES])].sort();
  return hash(JSON.stringify({ config, env: names.map(n => [n, env[n] || '']) }));
}

function seal(dir, env) {
  const platforms = verifyBundles(dir, env);
  fs.writeFileSync(path.join(dir, RECEIPT), JSON.stringify({
    version: 1, environment: 'production', platforms,
    configuration: configurationHash(env), files: artifactHashes(dir),
  }, null, 2));
}

function verifyReceipt(dir, env) {
  const receipt = JSON.parse(fs.readFileSync(path.join(dir, RECEIPT), 'utf8'));
  if (receipt.version !== 1 || receipt.environment !== 'production' ||
      receipt.configuration !== configurationHash(env) ||
      JSON.stringify(receipt.files) !== JSON.stringify(artifactHashes(dir))) {
    throw new Error('OTA files, configuration, or environment changed since verification. Re-run ota:prepare.');
  }
  const platforms = verifyBundles(dir, env);
  if (JSON.stringify(platforms) !== JSON.stringify(receipt.platforms)) throw new Error('OTA platforms changed.');
  return platforms;
}

function publish(dir, message, env = process.env, execute = run) {
  if (!message?.trim()) throw new Error('A release message is required.');
  const platforms = verifyReceipt(dir, env);
  execute('eas', ['update', '--channel', 'production', '--environment', 'production',
    '--platform', platforms.length === 2 ? 'all' : platforms[0],
    '--input-dir', dir, '--skip-bundler', '--message', message, '--non-interactive'], env);
}

function main(args = process.argv.slice(2)) {
  const [action, ...rest] = args;
  if (!['prepare', 'publish', '_prepare', '_publish'].includes(action)) throw new Error('Use ota:prepare [--platform ios|android|all] or ota:publish -- <export-dir> <message>.');
  if (!action.startsWith('_')) {
    // Do not let a local .env or inherited shell hide missing EAS client values.
    const env = { ...process.env, EXPO_NO_DOTENV: '1' };
    for (const name of Object.keys(env)) {
      if (name.startsWith('EXPO_PUBLIC_') || CONFIG_NAMES.includes(name) || OPTIONAL_CONFIG_NAMES.includes(name)) delete env[name];
    }
    run('eas', ['env:exec', 'production',
      envCommand([`_${action}`, ...rest]), '--non-interactive'], env);
    return;
  }
  const env = { ...process.env, EXPO_NO_DOTENV: '1', SENTRY_URL: process.env.SENTRY_URL || 'https://sentry.io/' };
  // Native builds may tolerate upload failures; a verified OTA must not.
  delete env.SENTRY_ALLOW_FAILURE;
  checkEnvironment(env);
  if (action === '_publish') {
    if (rest.length !== 2) throw new Error('Use ota:publish -- <export-dir> "<message>".');
    publish(path.resolve(rest[0]), rest[1], env);
    return;
  }
  // Default to every platform the channel already serves. CLAUDE.md tells the
  // operator to run `npm run ota:prepare` with no arguments, and every shipped
  // production group to date carries android+ios; defaulting to ios alone
  // silently published a narrower update than the one before it.
  const platform = rest.length === 0 ? 'all' : rest[0] === '--platform' && rest.length === 2 ? rest[1] : '';
  if (!['ios', 'android', 'all'].includes(platform)) throw new Error('Use --platform ios|android|all.');
  if (!env.SENTRY_AUTH_TOKEN?.trim() || !env.SENTRY_ORG?.trim() || !env.SENTRY_PROJECT?.trim()) {
    throw new Error('SENTRY_AUTH_TOKEN, SENTRY_ORG and SENTRY_PROJECT are required to upload source maps.');
  }
  fs.mkdirSync(path.join(ROOT, 'dist'), { recursive: true });
  const dir = fs.mkdtempSync(path.join(ROOT, 'dist', 'ota-'));
  const platformArgs = platform === 'all' ? ['--platform', 'ios', '--platform', 'android'] : ['--platform', platform];
  run('npx', ['--no-install', 'expo', 'export', ...platformArgs, '--clear', '--source-maps', '--output-dir', dir], env);
  verifyBundles(dir, env);
  run('npx', ['--no-install', 'sentry-expo-upload-sourcemaps', dir], env);
  seal(dir, env);
  console.log(`Verified OTA and source maps prepared. Nothing published.\nAfter release-build device testing and native-runtime compatibility review:\nnpm run ota:publish -- ${quote(dir)} '<release message>'`);
}

module.exports = { main, checkEnvironment, verifyBundles, artifactHashes, seal, verifyReceipt, publish, quote, envCommand };
if (require.main === module) {
  try { main(); } catch (err) {
    console.error(`[ota-release] STOP: ${err.message}`);
    process.exitCode = 1;
  }
}
