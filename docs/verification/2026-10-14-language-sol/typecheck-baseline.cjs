// Read-only baseline comparison: no checkout, index or source mutation.
// Run from repository root: node docs/verification/2026-10-14-language-sol/typecheck-baseline.cjs
const ts = require('typescript');
const cp = require('node:child_process');
const path = require('node:path');
const root = process.cwd();
const base = '3a9cca3999014eec90a5ac0dda3bf5c9472beb43';
const changes = cp.execFileSync('git', ['diff', '--name-status', base], { encoding: 'utf8', maxBuffer: 64 * 1024 * 1024 }).trim().split('\n');
const oldFiles = new Map();
const added = new Set();
for (const change of changes) {
  const [status, file] = change.split('\t');
  if (!file || !/\.(tsx?|jsx?|json)$/.test(file)) continue;
  const absolute = path.resolve(root, file);
  if (status === 'A') added.add(absolute);
  else oldFiles.set(absolute, cp.execFileSync('git', ['show', `${base}:${file}`], { encoding: 'utf8', maxBuffer: 64 * 1024 * 1024 }));
}
const readFile = file => added.has(path.resolve(file)) ? undefined : oldFiles.get(path.resolve(file)) ?? ts.sys.readFile(file);
const exists = file => !added.has(path.resolve(file)) && (oldFiles.has(path.resolve(file)) || ts.sys.fileExists(file));
const configPath = ts.findConfigFile(root, exists);
const config = ts.readConfigFile(configPath, readFile);
const parsed = ts.parseJsonConfigFileContent(config.config, { ...ts.sys, readFile, fileExists: exists }, root);
const host = ts.createCompilerHost(parsed.options);
host.readFile = readFile;
host.fileExists = exists;
host.getSourceFile = (file, languageVersion) => {
  const text = readFile(file);
  return text === undefined ? undefined : ts.createSourceFile(file, text, languageVersion, true);
};
const program = ts.createProgram(parsed.fileNames.filter(file => !added.has(path.resolve(file))), parsed.options, host);
const diagnostics = ts.getPreEmitDiagnostics(program);
console.log(`Baseline ${base}; ${oldFiles.size} changed files read from Git; ${added.size} new files excluded.`);
for (const diagnostic of diagnostics) {
  const where = diagnostic.file && diagnostic.start !== undefined ? diagnostic.file.getLineAndCharacterOfPosition(diagnostic.start) : null;
  console.log(`${diagnostic.file ? path.relative(root, diagnostic.file.fileName) : ''}${where ? `(${where.line + 1},${where.character + 1})` : ''}: error TS${diagnostic.code}: ${ts.flattenDiagnosticMessageText(diagnostic.messageText, '\n')}`);
}
console.log(`Diagnostics: ${diagnostics.length}`);
