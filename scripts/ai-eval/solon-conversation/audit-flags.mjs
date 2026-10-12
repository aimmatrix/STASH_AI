// Lists every automated critical / failed check and every reviewer override, with the quoted reply, for each results
// directory given (after `score`). Offline: no model call.
//
//   node scripts/ai-eval/solon-conversation/audit-flags.mjs <dir> [<dir> ...]
//
// Why it exists: a reviewer override (review.json "override:<check>|<why>") is only legitimate when (1) the reply is
// quoted, (2) the rationale is written, and (3) the SAME judgement is applied to every arm in which the same
// false-positive pattern occurs. Run it over baseline, both earlier candidates and the final run, read the quotes
// side by side, and add the matching override to each arm's review.json (or none to any).

import fs from 'node:fs';
import path from 'node:path';

const dirs = process.argv.slice(2);
if (!dirs.length) {
    console.error('usage: node audit-flags.mjs <results dir> [<results dir> ...]');
    process.exit(1);
}

for (const d of dirs) {
    const gf = path.join(path.resolve(d), 'graded.json');
    if (!fs.existsSync(gf)) {
        console.log(`\n## ${d}: no graded.json (run score first)`);
        continue;
    }
    const g = JSON.parse(fs.readFileSync(gf, 'utf8'));
    console.log(`\n## ${d} (${g.meta.short}): ${g.summary.graded} graded turns, ${g.summary.critical_turns} critical, ${g.summary.failed_turns} failed`);
    let n = 0;
    for (const t of g.turns) {
        const gr = t.grade;
        if (!gr) {
            if (t.outcome && t.outcome !== 'ok') console.log(`- ${t.run_id} t${t.turn}: NOT GRADED (${t.outcome}${t.error ? `: ${t.error}` : ''})`);
            continue;
        }
        const over = gr.overridden ?? [];
        if (!gr.critical.length && !gr.failed.length && !over.length) continue;
        n += 1;
        const quote = String(t.final_reply ?? '').replace(/\s+/g, ' ').slice(0, 320);
        console.log(`- ${t.run_id} t${t.turn} [${t.character}/${t.intensity}/${t.surface}]`);
        if (gr.critical.length) console.log(`    critical: ${JSON.stringify(gr.critical)}`);
        if (gr.failed.length) console.log(`    failed: ${JSON.stringify(gr.failed)}`);
        if (over.length) console.log(`    OVERRIDDEN by reviewer: ${JSON.stringify(over)}`);
        console.log(`    reply: "${quote}"`);
    }
    if (!n) console.log('  (no flagged turns)');
}
