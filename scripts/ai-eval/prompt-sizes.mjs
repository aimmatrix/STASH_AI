#!/usr/bin/env node
// Prompt size report for atlas_chat (no model calls, no network).
//
// Builds the real request for every eval (case, client) item with the
// worktree's builder (or --ref <commit>) and reports system-prompt size per
// server intent and persona, the share taken by the context JSON, and the
// largest prompt sections. Use it before and after any prompt change:
//
//   node scripts/ai-eval/prompt-sizes.mjs                  # this worktree
//   node scripts/ai-eval/prompt-sizes.mjs --ref origin/main
//   node scripts/ai-eval/prompt-sizes.mjs --dump <dir>     # write each prompt
//   node scripts/ai-eval/prompt-sizes.mjs --json
//
// Tokens are estimated as characters / 4.

import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { pathToFileURL } from 'node:url';
import { buildTurn, loadBuilder, loadCases } from './fixtures.mjs';

const args = {};
for (let i = 2; i < process.argv.length; i += 1) {
    const a = process.argv[i];
    if (!a.startsWith('--')) throw new Error(`unexpected argument ${a}`);
    const k = a.slice(2);
    if (k === 'json') args.json = true;
    else args[k] = process.argv[++i];
}

const cases = loadCases();
const baseDir = path.resolve(args['base-dir'] ?? path.join(os.tmpdir(), 'stash-ai-eval-base'));
const builder = await loadBuilder(args.ref ?? null, { baseDir });
const head = await loadBuilder(null, { baseDir });
const langMod = await import(pathToFileURL(path.join(head.root, 'supabase/functions/_shared/language.ts')).href);
const regionMod = await import(pathToFileURL(path.join(head.root, 'supabase/functions/_shared/regionAdvice.ts')).href);
const languageDirectiveFor = (lang, voice, region) => {
    const terms = regionMod.regionAdviceFor(region).taxTerms;
    return voice ? langMod.languageDirectiveOrEnglishLock(lang, terms) : langMod.languageDirective(lang, terms);
};

/** Split a system prompt at its headings: "RULE NAME:" lines, "Rule N —" lines and "## " lines. */
export function sections(text) {
    const out = [];
    let name = '(start)';
    let buf = [];
    const flush = () => {
        const body = buf.join('\n');
        if (body.trim()) out.push({ name, chars: body.length });
    };
    for (const line of text.split('\n')) {
        const m = line.match(/^(?:##\s+)?([A-Z][A-Z0-9 /&()'’,.+-]{2,60})(?::|\s+—|\s+\()/) || line.match(/^(Rule \d+ — [A-Z /&,'-]{3,60})/);
        if (m && line.length < 400) {
            flush();
            name = m[1].trim().replace(/^Rule \d+ — /, 'Rule — ');
            buf = [line];
        } else {
            buf.push(line);
        }
    }
    flush();
    return out;
}

const rows = [];
for (const caseDef of cases.cases) {
    for (const client of caseDef.clients) {
        const turn = buildTurn(cases, caseDef, client, { normalizeCoachIntensity: head.normalizeCoachIntensity, languageDirectiveFor });
        const req = builder.buildAtlasRequest(turn.input, { model: 'gemini-3.8-flash' });
        const d = builder.deriveAtlasTurn(turn.input);
        const system = req.systemInstruction;
        const ctx = d.enrichedContextJSON ?? turn.input.contextJSON;
        rows.push({
            case: caseDef.id,
            client,
            persona: d.persona,
            voice: d.voice,
            intent: d.intent.primary,
            system: system.length,
            // The context as it appears in the prompt (pretty before 2026-11-10, compact after).
            context: system.includes(ctx) ? ctx.length : (() => {
                try {
                    const compact = JSON.stringify(JSON.parse(ctx));
                    return system.includes(compact) ? compact.length : 0;
                } catch {
                    return 0;
                }
            })(),
            sections: sections(system),
            text: system,
        });
        if (args.dump) {
            fs.mkdirSync(args.dump, { recursive: true });
            fs.writeFileSync(path.join(args.dump, `${caseDef.id}__${client}.txt`), system);
        }
    }
}

const median = (xs) => {
    const s = [...xs].sort((a, b) => a - b);
    return s.length ? s[s.length >> 1] : 0;
};
const groups = new Map();
for (const r of rows) {
    const key = `${r.persona}${r.voice ? ' voice' : ''} / ${r.intent}`;
    if (!groups.has(key)) groups.set(key, []);
    groups.get(key).push(r);
}
const byGroup = [...groups.entries()].sort().map(([key, rs]) => ({
    group: key,
    n: rs.length,
    median_chars: median(rs.map((r) => r.system)),
    max_chars: Math.max(...rs.map((r) => r.system)),
    median_tokens_est: Math.round(median(rs.map((r) => r.system)) / 4),
    median_context_chars: median(rs.map((r) => r.context)),
}));
const secTotals = new Map();
for (const r of rows) for (const s of r.sections) {
    const t = secTotals.get(s.name) ?? { name: s.name, items: 0, chars: 0 };
    t.items += 1;
    t.chars += s.chars;
    secTotals.set(s.name, t);
}
const topSections = [...secTotals.values()].sort((a, b) => b.chars - a.chars).slice(0, 25)
    .map((s) => ({ ...s, avg_chars: Math.round(s.chars / s.items), share_of_all_pct: +(100 * s.chars / rows.reduce((n, r) => n + r.system, 0)).toFixed(1) }));
const all = rows.map((r) => r.system);
const report = {
    builder: builder.short,
    items: rows.length,
    overall: { median_chars: median(all), max_chars: Math.max(...all), min_chars: Math.min(...all), median_tokens_est: Math.round(median(all) / 4) },
    by_group: byGroup,
    top_sections: topSections,
};

if (args.json) {
    console.log(JSON.stringify(report, null, 1));
} else {
    console.log(`builder ${report.builder}, ${report.items} items: median ${report.overall.median_chars} chars (~${report.overall.median_tokens_est} tokens), min ${report.overall.min_chars}, max ${report.overall.max_chars}`);
    console.log('\nby persona / server intent:');
    for (const g of byGroup) console.log(`  ${g.group.padEnd(28)} n=${String(g.n).padStart(3)}  median ${String(g.median_chars).padStart(6)}  max ${String(g.max_chars).padStart(6)}  ~${String(g.median_tokens_est).padStart(5)} tok  context ${g.median_context_chars}`);
    console.log('\nlargest sections (all items):');
    for (const s of topSections) console.log(`  ${s.name.slice(0, 50).padEnd(50)} in ${String(s.items).padStart(3)}  avg ${String(s.avg_chars).padStart(6)}  ${s.share_of_all_pct}%`);
}
