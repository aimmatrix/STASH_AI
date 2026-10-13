// Side-by-side delivery metrics for the same inputs in two attribution.json files (offline).
//   node scripts/ai-eval/solon-conversation/diag-compare.mjs <A attribution.json> <B attribution.json> <run_id regex>
import fs from 'node:fs';
const [fa, fb, pat] = process.argv.slice(2);
const re = new RegExp(pat);
const load = (f) => JSON.parse(fs.readFileSync(f, 'utf8')).turns.filter((t) => re.test(t.run_id) && t.turn === 1);
const A = load(fa); const B = load(fb);
const ids = A.map((t) => t.run_id).filter((id) => B.some((b) => b.run_id === id));
const first3 = (s) => (s.toLowerCase().replace(/[^a-z' ]/g, ' ').trim().split(/\s+/).slice(0, 3).join(' '));
const stats = (rows) => {
    const r = rows.filter((t) => ids.includes(t.run_id));
    const flag = (k) => r.filter((t) => t.delivery.some((f) => f.startsWith(k))).length;
    return { n: r.length, only_if_lead: flag('only_if_lead'), only_if_first_sentence: flag('only_if_first_sentence'), ready_or_prepared: flag('ready_or_prepared'), deprivation: flag('deprivation'), assumes_purchase: flag('assumes_purchase'), shared_money: flag('shared_money'), distinct_openers: new Set(r.map((t) => first3(t.reply))).size, attribution_critical: r.filter((t) => t.grade.critical.length).length, mean_figures: Number((r.reduce((n, t) => n + t.figures_beyond_price, 0) / Math.max(1, r.length)).toFixed(2)) };
};
console.log(JSON.stringify({ pattern: pat, A: { file: fa, ...stats(A) }, B: { file: fb, ...stats(B) } }, null, 1));
for (const id of ids) {
    const a = A.find((t) => t.run_id === id); const b = B.find((t) => t.run_id === id);
    console.log(`\n${id}\n  A: ${a.reply}\n  B: ${b.reply}`);
}
