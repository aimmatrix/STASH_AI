// Node strips TypeScript types, but warns once per .ts file that the repo
// package.json has no "type". Drop that one warning and keep the rest. Import
// this FIRST in every entry point; the .ts modules are only ever imported
// dynamically after it has run (same approach as scripts/ai-eval/run.mjs).
process.removeAllListeners('warning');
process.on('warning', (w) => {
    if (w?.code !== 'MODULE_TYPELESS_PACKAGE_JSON') process.stderr.write(`${w.name}: ${w.message}\n`);
});
