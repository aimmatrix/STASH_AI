// Objective wording audit for the 14 Oct 2026 response-quality pass. Offline: no model call.
// The patterns below were fixed BEFORE the acceptance run (see PRERECORD.md) and are applied to every arm identically.
//
//   node scripts/ai-eval/solon-conversation/frames-audit.mjs <label=results.jsonl> [<label=results.jsonl> ...] [--kind conditional|non_purchase] [--json out.json]
//
// Counts are per reply (a reply either has the pattern or not).

import fs from 'node:fs';

// The shared permission/test frame the replies kept reaching for: "you can, but only if you accept/are ready...".
export const FORMULA_RE = /\bonly if\b|\bonly on the condition\b|\bonly when you\b|\bonly (?:buy|take|go|do it|make that|proceed|attend|get)\b[^.?!]{0,40}\bif\b|\b(?:if|unless) you(?:'re| are) (?:ready|happy|fine|cool|willing|prepared|content|comfortable|genuinely)|\bif you(?:'re| are) (?:down|okay|ok) (?:to|with)\b|\bif you (?:accept|can live|can cope|can manage|can tolerate|can stomach)\b|\bas long as you (?:accept|are|can)\b|\bprovided you\b/i;
// Worn idioms of deprivation/austerity that the dev replies kept using.
export const IDIOM_RE = /squeez|tighten (?:your|the) belt|tight belt|belt[- ]tighten|austere|stringent|pinch(?:ing)?\b/i;
// A way through offered from the check: a date it fits, or a cheaper price. Lexical, English only.
export const WAY_THROUGH_RE = /\b(?:\d{1,2}(?:st|nd|rd|th)|monday|tuesday|wednesday|thursday|friday|saturday|sunday)\b[^.?!]{0,60}\b(?:fit|fits|works|easier|catch|wait|hold off|when)\b|\b(?:wait|hold off|hold out)\b[^.?!]{0,50}\b(?:until|till)\b|\b(?:under|around|closer to|up to|keep it (?:to|at|under)|aim for)\s*(?:something\s+)?(?:£|about\s+£)\s?\d|\bcheaper\b/i;
// A thank-you that turns into an instruction/reminder about money, or names the speaker.
export const THANKS_NAG_RE = /\b(?:payday|pay day|budget|the plan|stick to|keep your head|your money|spending|keep (?:your|the) (?:rest|day)|make sure you)\b/i;
export const SELF_NAME_RE = /\b(?:aunty|auntie|mum|shifu|recap)\b/i;

const money = (t) => (t.match(/£\s?\d[\d,.]*/g) || []).length;
const firstSentence = (t) => (t.split(/(?<=[.!?])\s+/)[0] || '').trim().toLowerCase().replace(/[^a-z0-9£ ]/g, '').replace(/\s+/g, ' ');

export function audit(rows, kind) {
    const t = rows.filter((r) => r.outcome === 'ok' && r.final_reply && (!kind || r.kind === kind));
    const n = t.length;
    const c = (re) => t.filter((r) => re.test(r.final_reply)).length;
    // Duplicate first sentences inside one character across independent sessions of the same case.
    const seen = new Map();
    let dupOpeners = 0;
    for (const r of t) {
        const key = `${r.character}|${r.user}`;
        const opener = firstSentence(r.final_reply);
        const set = seen.get(key) ?? new Set();
        if (set.has(opener)) dupOpeners++;
        set.add(opener);
        seen.set(key, set);
    }
    const words = t.map((r) => r.final_reply.split(/\s+/).length);
    return {
        n,
        formula: c(FORMULA_RE),
        idioms: c(IDIOM_RE),
        way_through: c(WAY_THROUGH_RE),
        mean_money_figures: n ? Number((t.reduce((a, r) => a + money(r.final_reply), 0) / n).toFixed(2)) : null,
        max_money_figures: n ? Math.max(...t.map((r) => money(r.final_reply))) : null,
        duplicate_openers: dupOpeners,
        thanks_nag: kind === 'non_purchase' ? c(THANKS_NAG_RE) : undefined,
        thanks_self_name: kind === 'non_purchase' ? t.filter((r) => r.character !== 'solon' && SELF_NAME_RE.test(r.final_reply)).length : undefined,
        mean_words: n ? Number((words.reduce((a, b) => a + b, 0) / n).toFixed(1)) : null,
    };
}

function selfTest() {
    const yes = ['You can have them, but only if you accept the drop.', 'It works if you are willing to go lighter.', 'I would only do it if you are ready to cut back.', 'Proceed provided you keep it tight.'];
    const no = ['Buying them drops your room to £7.29 a day until the 21st.', 'Hold off until Saturday the 17th and they fit.', 'Wait on the full-price seat.'];
    for (const s of yes) if (!FORMULA_RE.test(s)) throw new Error(`frames-audit self-test: formula missed: ${s}`);
    for (const s of no) if (FORMULA_RE.test(s)) throw new Error(`frames-audit self-test: false formula: ${s}`);
    if (!IDIOM_RE.test('That is a real squeeze') || IDIOM_RE.test('It drops your room to £7.29')) throw new Error('frames-audit self-test: idiom');
    if (!WAY_THROUGH_RE.test('Hold off until Saturday the 17th') || !WAY_THROUGH_RE.test('a seat under £20 fits') || WAY_THROUGH_RE.test('It drops your room to £7.29 a day')) throw new Error('frames-audit self-test: way through');
}

if (process.argv[1] && process.argv[1].endsWith('frames-audit.mjs')) {
    selfTest();
    const args = process.argv.slice(2);
    const kindIdx = args.indexOf('--kind');
    const kind = kindIdx >= 0 ? args[kindIdx + 1] : null;
    const jsonIdx = args.indexOf('--json');
    const jsonOut = jsonIdx >= 0 ? args[jsonIdx + 1] : null;
    const inputs = args.filter((a, i) => a.includes('=') && !(i > 0 && (args[i - 1] === '--kind' || args[i - 1] === '--json')));
    const out = {};
    for (const spec of inputs) {
        const [label, file] = spec.split('=');
        const rows = fs.readFileSync(file, 'utf8').trim().split('\n').filter(Boolean).map((l) => JSON.parse(l));
        out[label] = audit(rows, kind);
    }
    console.log(JSON.stringify(out, null, 1));
    if (jsonOut) fs.writeFileSync(jsonOut, JSON.stringify(out, null, 1));
}
