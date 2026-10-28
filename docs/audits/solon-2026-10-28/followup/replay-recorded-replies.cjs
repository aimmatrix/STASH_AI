// Replay recorded live model output through the reviewed (b005fd35) and the current finalizer.
const fs = require('fs'); const path = require('path');
const WT = '/Users/ammad/Downloads/Projects/stash-wt-solon-audit';
const OLD = process.argv[2];
const H = require(path.join(WT, 'scripts/bench/solon-final-eval.cjs'));
const loader = (dir) => { const ts = require(path.join(dir, 'node_modules/typescript')); return (mod, f) => mod._compile(ts.transpileModule(fs.readFileSync(f, 'utf8'), { compilerOptions: { module: ts.ModuleKind.CommonJS, target: ts.ScriptTarget.ES2022, esModuleInterop: true } }).outputText, f); };
function load(dir) { require.extensions['.ts'] = loader(dir); const sh = path.join(dir, 'supabase/functions/_shared');
  return { fin: require(path.join(sh, 'atlasResponse.ts')).finalizeAtlasResponse, lang: require(path.join(sh, 'language.ts')), region: require(path.join(sh, 'regionAdvice.ts')) }; }
const oldT = load(OLD); const newT = load(WT);
const byId = Object.fromEntries(H.cases().map(c => [c.id, c]));
const EV = path.join(WT, 'docs/audits/solon-2026-10-28/eval');
const items = [];
for (const run of ['run-1', 'run-2']) for (const line of fs.readFileSync(path.join(EV, run, 'results.jsonl'), 'utf8').trim().split('\n')) {
  const r = JSON.parse(line); for (const side of ['baseline', 'candidate']) if (r[side]?.raw) items.push({ src: `${run}/${side}`, id: r.id, raw: r[side].raw });
}
const smokes = ['final-smoke/smoke.jsonl', 'final-smoke-2/smoke.jsonl', 'final-smoke-3/a/smoke.jsonl', 'final-smoke-3/b/smoke.jsonl', 'final-smoke-3/c/smoke.jsonl'];
for (const f of smokes) { const p = path.join(EV, f); if (!fs.existsSync(p)) continue;
  for (const line of fs.readFileSync(p, 'utf8').trim().split('\n').filter(Boolean)) { const r = JSON.parse(line); if (r.text) items.push({ src: f, id: r.id, raw: JSON.stringify({ type: 'chat', text_reply: r.text, verdict: r.verdict, action_proposal: null }) }); } }
let n = 0, same = 0; const diffs = []; const skipped = new Set();
for (const it of items) {
  const c = byId[it.id]; if (!c) { skipped.add(it.id); continue; }
  const mk = (t) => H.input({ lang: t.lang, region: t.region }, c);
  const run = (t) => { const r = t.fin({ path: 'json', text: it.raw }, mk(t)); const e = JSON.parse(r.envelope); return { text: e.text_reply, verdict: e.verdict, path: r.telemetry.solonReplyPath }; };
  const a = run(oldT), b = run(newT); n++;
  if (a.text === b.text && a.verdict === b.verdict && a.path === b.path) same++; else diffs.push({ src: it.src, id: it.id, old: a, new: b });
}
console.log(JSON.stringify({ replayed: n, identical: same, changed: diffs.length, skippedIds: [...skipped], diffs }, null, 2));
