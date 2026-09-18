#!/usr/bin/env node
/**
 * Stage a production OTA *with* Sentry source maps.
 *
 * Why this exists: `SENTRY_ALLOW_FAILURE`/auto-upload in eas.json only covers
 * native EAS *builds*. Almost all of our JS reaches users through `eas update`,
 * and an update publishes no source maps at all — which is why a crash in an
 * OTA bundle arrives as minified Hermes frames with no file or line.
 *
 * Both steps run through `eas env:exec production` so the export sees the same
 * EAS environment a build does. Exporting with a bare local shell would inline
 * an empty EXPO_PUBLIC_SENTRY_DSN (it is not in .env) and silently ship an OTA
 * with crash reporting switched off — the same failure that dropped the PostHog
 * keys from a live update on 2026-09-12.
 *
 * This script deliberately stops before publishing: it prints the `eas update`
 * command for you to fire.
 *
 * Usage: npm run ota:prepare
 */
const { execSync } = require('child_process');
const { existsSync, rmSync } = require('fs');

const colour = process.stdout.isTTY;
const bold = (s) => (colour ? `\x1b[1m${s}\x1b[0m` : s);
const green = (s) => (colour ? `\x1b[32m${s}\x1b[0m` : s);
const yellow = (s) => (colour ? `\x1b[33m${s}\x1b[0m` : s);

const ENVIRONMENT = 'production';
const CHANNEL = 'production';
const OUT_DIR = 'dist';

function run(label, command) {
  console.log(`\n${bold(`▸ ${label}`)}\n  ${command}\n`);
  execSync(command, { stdio: 'inherit' });
}

try {
  if (existsSync(OUT_DIR)) rmSync(OUT_DIR, { recursive: true, force: true });

  run(
    'Export the bundle with source maps (EAS production env)',
    `eas env:exec ${ENVIRONMENT} "npx expo export --platform all --dump-sourcemap --output-dir ${OUT_DIR}"`,
  );

  run(
    'Upload source maps to Sentry',
    `eas env:exec ${ENVIRONMENT} "npx sentry-expo-upload-sourcemaps ${OUT_DIR}"`,
  );

  console.log(`\n${green('Source maps uploaded.')} Nothing has been published yet.\n`);
  console.log(`${bold('Publish the exported bundle with:')}`);
  console.log(
    `\n  eas update --channel ${CHANNEL} --environment ${ENVIRONMENT} \\\n` +
      `    --input-dir ${OUT_DIR} --skip-bundler -m "<message>"\n`,
  );
  console.log(
    `${yellow('Use --input-dir')} — publishing without it re-bundles and the maps you just\n` +
      `uploaded will not match the bundle users actually download.\n`,
  );
} catch (err) {
  console.error(`\n${yellow('OTA staging failed.')} ${err.message}`);
  console.error('Nothing was published. Fix the error above and re-run.\n');
  process.exit(1);
}
