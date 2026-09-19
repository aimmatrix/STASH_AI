#!/usr/bin/env node
// Kept as the existing npm ota:prepare entry point. All release gates live together.
try {
  require('./ota-release').main(['prepare', ...process.argv.slice(2)]);
} catch (err) {
  console.error(`[ota-release] STOP: ${err.message}`);
  process.exitCode = 1;
}
