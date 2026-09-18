#!/usr/bin/env node
// Runs a Deno-style *_test.ts file under Node 22 (type stripping) when Deno
// is not installed: node scripts/bench/run-deno-tests.mjs <path/to/x_test.ts>
import path from 'node:path';
import { pathToFileURL } from 'node:url';
const tests = [];
globalThis.Deno = { test: (name, fn) => tests.push({ name, fn }) };
const file = process.argv[2];
if (!file) { console.error('usage: run-deno-tests.mjs <file_test.ts>'); process.exit(2); }
await import(pathToFileURL(path.resolve(file)).href);
let failed = 0;
for (const t of tests) {
    try { await t.fn(); console.log(`ok   ${t.name}`); }
    catch (e) { failed++; console.log(`FAIL ${t.name}\n     ${e.message}`); }
}
console.log(`${tests.length - failed}/${tests.length} passed`);
process.exit(failed ? 1 : 0);
