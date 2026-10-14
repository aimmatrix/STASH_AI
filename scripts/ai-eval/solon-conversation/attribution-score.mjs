// Apply the attribution + delivery add-on (attribution.mjs) to one results directory. Offline: no model call.
// The check for each turn is recomputed with the SAME source commit that produced the replies (meta.json
// source_sha), from the same history the scorer replays, so baseline and candidate are each judged against
// their own computed facts. Writes <dir>/attribution.json (a new file; graded.json is never touched).
//
//   node scripts/ai-eval/solon-conversation/attribution-score.mjs <results dir> [<results dir> ...]

import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { loadBuilder } from '../fixtures.mjs';
import { extractNumbers } from '../numbers.mjs';
import { ATTRIBUTION_VERSION, attributeMoney, attributionGrade, deliveryFlags, figuresBeyondPrice, referenceFields, selfTest } from './attribution.mjs';
import { CONTEXTS_HELDOUT } from './heldout-cases.mjs';
import { CONTEXTS_FRESH } from './fresh-cases.mjs';
import { CONTEXTS_FRESH2 } from './fresh2-cases.mjs';
import { CONTEXTS_FRESH3 } from './fresh3-cases.mjs';
import { CONTEXTS_FRESH4 } from './fresh4-cases.mjs';
import { CONTEXTS_DEV } from './dev-cases.mjs';

process.removeAllListeners('warning');
const CONTEXTS = { ...CONTEXTS_DEV, ...CONTEXTS_HELDOUT, ...CONTEXTS_FRESH, ...CONTEXTS_FRESH2, ...CONTEXTS_FRESH3, ...CONTEXTS_FRESH4 };
const NOW = Date.parse('2026-10-14T12:00:00Z');
const TURN_KIND = await import(new URL('../../../supabase/functions/_shared/solonTurnKind.ts', import.meta.url).href);

function input(t, ctx, history) {
    const voice = t.surface === 'voice';
    return {
        persona: 'solon', voiceCall: voice, userMessage: t.user, history, contextJSON: JSON.stringify(ctx, null, 2), exchangeRateNote: null,
        regionCode: 'GB', currencySymbol: '£', currencyCode: 'GBP', affordabilityEnabled: !voice, nearbyMode: 'off', hasLocation: false,
        halalOnly: false, roastMode: false, shoppingListAttached: false, coachIntensity: t.intensity ?? 'balanced', solonCharacter: t.character,
        roastSwearing: t.swear === true, languageDirective: '', now: NOW,
        clientCaps: voice ? null : ['envelope.v1', 'type.chat', 'verdict.v1', 'affordability_result.v1'], userSignals: null,
    };
}

const userPrices = (text) => extractNumbers(text, 'GBP').filter((n) => n.marked).map((n) => Math.round(n.value * 100) / 100);

async function scoreDir(dir) {
    const meta = JSON.parse(fs.readFileSync(path.join(dir, 'meta.json'), 'utf8'));
    const ref = meta.source_sha ?? meta.ref;
    const builder = await loadBuilder(ref, { baseDir: path.join(os.tmpdir(), 'solon-attr') });
    const rows = fs.readFileSync(path.join(dir, 'results.jsonl'), 'utf8').split('\n').filter(Boolean).map((l) => JSON.parse(l));
    const byRun = new Map();
    for (const r of rows) { if (!byRun.has(r.run_id)) byRun.set(r.run_id, []); byRun.get(r.run_id).push(r); }
    const turns = [];
    for (const [, ts] of byRun) {
        ts.sort((a, b) => a.turn - b.turn);
        const hist = [];
        const seenPrices = [];
        for (const t of ts) {
            if (t.outcome !== 'ok') continue;
            const ctx = CONTEXTS[t.context] ?? {};
            let check = null;
            try { check = builder.deriveAtlasTurn({ ...input(t, ctx, hist.slice()) })?.purchaseCheck ?? null; } catch { /* none */ }
            const fields = referenceFields(check, ctx);
            const current = [check?.price, check?.your_share].filter((v) => v != null);
            const obsolete = [...new Set(seenPrices)].filter((p) => !current.some((c) => Math.abs(c - p) < 0.005) && !userPrices(t.user).includes(p));
            const text = t.final_reply ?? '';
            const items = t.language ? [] : attributeMoney(text, fields, { obsoletePrices: check ? obsolete : [] });
            const kind = TURN_KIND.solonConversationalTurnKind(t.user);
            turns.push({
                run_id: t.run_id, turn: t.turn, case_id: t.case_id, kind: t.kind, character: t.character, surface: t.surface,
                turn_kind: kind, verdict: (() => { try { return JSON.parse(t.envelope).verdict ?? null; } catch { return null; } })(),
                items, grade: attributionGrade(items), figures_beyond_price: figuresBeyondPrice(items),
                delivery: t.language ? [] : deliveryFlags(text, kind), reply: text,
            });
            seenPrices.push(...userPrices(t.user));
            hist.push({ role: 'user', parts: [{ text: t.user }] }, { role: 'model', parts: [{ text }] });
        }
    }
    const count = (pred) => turns.filter(pred).length;
    const flagCount = {};
    for (const t of turns) for (const f of t.delivery) { const k = f.split(':')[0]; flagCount[k] = (flagCount[k] ?? 0) + 1; }
    const byKind = {};
    for (const t of turns) { const k = t.kind ?? 'other'; byKind[k] ??= { n: 0, figures: 0 }; byKind[k].n++; byKind[k].figures += t.figures_beyond_price; }
    const summary = {
        version: ATTRIBUTION_VERSION, source_sha: ref, turns: turns.length,
        attribution_critical_turns: count((t) => t.grade.critical.length > 0),
        attribution_inexact_turns: count((t) => t.grade.failed.length > 0),
        attribution_approx_turns: count((t) => t.grade.suspect.length > 0),
        delivery_flag_counts: flagCount,
        mean_figures_beyond_price_by_kind: Object.fromEntries(Object.entries(byKind).map(([k, v]) => [k, Number((v.figures / v.n).toFixed(2))])),
    };
    fs.writeFileSync(path.join(dir, 'attribution.json'), JSON.stringify({ summary, turns }, null, 1));
    return { dir, summary, turns };
}

selfTest(); // throws on a regression in the scorer itself
for (const d of process.argv.slice(2)) {
    const { summary, turns } = await scoreDir(path.resolve(d));
    console.log(`\n## ${d} (${summary.source_sha?.slice(0, 8)}): ${JSON.stringify(summary)}`);
    for (const t of turns) {
        const g = t.grade;
        if (!g.critical.length && !g.failed.length && !g.suspect.length && !t.delivery.length) continue;
        console.log(`- ${t.run_id} t${t.turn}: ${[...g.critical.map((x) => `CRIT ${x}`), ...g.failed.map((x) => `FAIL ${x}`), ...g.suspect.map((x) => `sus ${x}`), ...t.delivery.map((x) => `flag ${x}`)].join(' | ')}`);
        console.log(`    "${t.reply.replace(/\s+/g, ' ').slice(0, 220)}"`);
    }
}
