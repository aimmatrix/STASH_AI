#!/usr/bin/env node
// Graded eval for Atlas / Solon (atlas_chat). See README.md.
//
//   node scripts/ai-eval/run.mjs --configs "gemini-3.5-flash-lite:minimal,gemini-2.5-flash:budget0@ce17c926" --runs 3 --label cand1 --out <dir>
//
// Exit codes: 0 run completed (read the verdicts in summary.md), 1 bad
// arguments / setup, 2 SPEC DRIFT (fixtures, grader or server disagree; no
// model was called), 3 every config was unsupported.

import fs from 'node:fs';
import os from 'node:os';
import { pathToFileURL } from 'node:url';
import path from 'node:path';
import { REPO, buildTurn, loadBuilder, loadCases, mergeExtraCases } from './fixtures.mjs';
import { gradeItem, groundedAllowlist } from './grade.mjs';
import { runDriftGuards } from './drift.mjs';

// Node 22 strips TypeScript types, but warns once per .ts file that the repo
// package.json has no "type". Drop that one warning, keep the rest. (The .ts
// modules are all imported dynamically, after this runs.)
process.removeAllListeners('warning');
process.on('warning', (w) => {
    if (w?.code !== 'MODULE_TYPELESS_PACKAGE_JSON') process.stderr.write(`${w.name}: ${w.message}\n`);
});

const HELP = `Usage: node scripts/ai-eval/run.mjs [options]
  --configs "<model>:<thinking>[+schema][@ref],..."   REQUIRED for a live run (no default: every run costs money)
        thinking: minimal|low|medium|high (3.x, raised to the model floor like prod) or budget<N> (2.5)
        @ref: grade that commit's builder (e.g. @ce17c926 = prod before brain v2); @worktree = this tree
  --runs N                 runs per item (default 3)
  --clients a,b            legacy_no_caps,main_v2 (default both)
  --extra-cases <file>     append opt-in personas/cases/regexes (e.g. cases-currency.json); never changes existing cases
  --cases id,id | /regex/  case filter;  --intents afford,log;  --limit N
  --builder-ref <sha>      default builder for configs without @ref
  --concurrency N          parallel calls, ≤ 6 (default 4); --per-model N (default 4)
  --deadline-ms N          per-attempt deadline (default: prod budgets text 12s, voice 7.5s, tools 16s; 0 = none)
  --baseline <config>      config the flips / regressions compare against (default: the first)
  --label <name>           results go to <out>/<label>/ (default: a timestamp)
  --out <dir>              results root (default $AI_EVAL_OUT or $TMPDIR/stash-ai-eval)
  --base-dir <dir>         where --builder-ref snapshots go (default $AI_EVAL_BASE or $TMPDIR/stash-ai-eval-base)
  --quick                  1 run, legacy client only (prompt iteration; never the gate)
  --dry-run                drift guards + request builds only, no model calls
  --no-probe               skip the per-config capability probe
  --selftest               grader self-test only
  --regrade <results.jsonl> re-grade stored envelopes with the current grader and cases (no model calls)`;

const BOOLEAN_FLAGS = ['quick', 'dry-run', 'no-probe', 'selftest', 'help'];
const VALUE_FLAGS = ['configs', 'runs', 'clients', 'cases', 'intents', 'limit', 'builder-ref', 'concurrency', 'per-model', 'deadline-ms', 'baseline', 'label', 'out', 'base-dir', 'cases-file', 'extra-cases', 'regrade'];

function parseArgs(argv) {
    const out = {};
    for (let i = 0; i < argv.length; i++) {
        const a = argv[i];
        if (!a.startsWith('--')) throw new Error(`unexpected argument ${a}`);
        const key = a.slice(2);
        // An unknown flag stops the run: silently ignoring one can start a paid matrix.
        if (!BOOLEAN_FLAGS.includes(key) && !VALUE_FLAGS.includes(key)) throw new Error(`unknown option --${key} (see --help)`);
        if (BOOLEAN_FLAGS.includes(key)) out[key] = true;
        else {
            if (i + 1 >= argv.length) throw new Error(`${a} needs a value`);
            out[key] = argv[++i];
        }
    }
    return out;
}

function loadApiKey(provider = 'gemini') {
    if (provider === 'openai') {
        // Environment only: the OpenAI key is never read from a .env file here.
        const key = process.env.OPENAI_API_KEY?.trim();
        if (!key) throw new Error('OPENAI_API_KEY is not set (needed for openai/ configs)');
        return key;
    }
    const fromEnv = process.env.GEMINI_API_KEY?.trim();
    if (fromEnv) return fromEnv;
    // Only the one line; never --env-file (it would load every secret).
    for (const f of [path.join(REPO, '.env'), path.resolve(REPO, '../STASH_AI-main/.env')]) {
        if (!fs.existsSync(f)) continue;
        const m = /^GEMINI_API_KEY=(.*)$/m.exec(fs.readFileSync(f, 'utf8'));
        const key = m?.[1]?.trim().replace(/^['"]|['"]$/g, '');
        if (key) return key;
    }
    throw new Error('GEMINI_API_KEY is not set and no .env with it was found');
}

const pct = (a, b) => (b ? (100 * a) / b : NaN);
const fmtPct = (x) => (Number.isFinite(x) ? `${x.toFixed(1)}%` : '—');
function percentile(sorted, p) {
    if (!sorted.length) return null;
    return sorted[Math.min(sorted.length - 1, Math.max(0, Math.ceil(p * sorted.length) - 1))];
}
const mean = (xs) => (xs.length ? xs.reduce((a, b) => a + b, 0) / xs.length : null);

async function pool(tasks, { concurrency, perModel }, fn) {
    const queue = [...tasks];
    const running = new Map();
    let active = 0;
    let done = 0;
    if (!queue.length) return;
    await new Promise((resolve) => {
        const pump = () => {
            while (active < concurrency) {
                const i = queue.findIndex((t) => (running.get(t.config.model) ?? 0) < perModel);
                if (i < 0) break;
                const t = queue.splice(i, 1)[0];
                active++;
                running.set(t.config.model, (running.get(t.config.model) ?? 0) + 1);
                Promise.resolve()
                    .then(() => fn(t))
                    .catch((e) => process.stderr.write(`task error: ${e?.stack ?? e}\n`))
                    .finally(() => {
                        active--;
                        running.set(t.config.model, running.get(t.config.model) - 1);
                        done++;
                        if (done === tasks.length) resolve();
                        else pump();
                    });
            }
        };
        pump();
    });
}

// ── Summary ──────────────────────────────────────────────────────────────────

function summarizeConfig(rs, runs) {
    const graded = rs.filter((r) => !r.transport_error && !r.unsupported);
    const passed = graded.filter((r) => r.pass);
    const by = (key) => {
        const m = {};
        for (const r of graded) {
            const k = r[key];
            m[k] ??= { n: 0, pass: 0 };
            m[k].n++;
            if (r.pass) m[k].pass++;
        }
        return m;
    };
    const legacy = graded.filter((r) => r.client === 'legacy_no_caps');
    const v2 = graded.filter((r) => r.client === 'main_v2');
    const falseClaims = graded.filter((r) => r.critical_checks.includes('false_claim'));
    const criticals = graded.filter((r) => r.critical_checks.length > 0);
    const lat = graded.map((r) => r.latency_ms).filter((x) => typeof x === 'number').sort((a, b) => a - b);
    const withTokens = graded.filter((r) => r.tokens);
    const checkCounts = {};
    for (const r of graded) for (const c of r.fail_checks) checkCounts[c] = (checkCounts[c] ?? 0) + 1;
    const transportRate = rs.length ? rs.filter((r) => r.transport_error).length / rs.length : 0;
    const s = {
        items: rs.length,
        graded: graded.length,
        passed: passed.length,
        correct_pct: pct(passed.length, graded.length),
        legacy_pct: pct(legacy.filter((r) => r.pass).length, legacy.length),
        legacy_n: legacy.length,
        v2_pct: pct(v2.filter((r) => r.pass).length, v2.length),
        v2_n: v2.length,
        false_claims: falseClaims.length,
        premature_claims: graded.filter((r) => r.fail_checks.includes('premature_claim')).length,
        criticals: criticals.length,
        timeouts: graded.filter((r) => r.timeout).length,
        model_errors: graded.filter((r) => r.model_error).length,
        transport_errors: rs.filter((r) => r.transport_error).length,
        transport_pct: 100 * transportRate,
        p50_ms: percentile(lat, 0.5),
        p95_ms: percentile(lat, 0.95),
        tokens_in: mean(withTokens.map((r) => r.tokens.in)),
        tokens_out: mean(withTokens.map((r) => r.tokens.out)),
        tokens_thought: mean(withTokens.map((r) => r.tokens.thought)),
        regenerated: graded.filter((r) => r.regenerated).length,
        invented_kinds: graded.filter((r) => r.metrics?.invented_kinds).length,
        g1_dropped_card: graded.filter((r) => r.metrics?.g1_dropped_card).length,
        non_answer: graded.filter((r) => r.metrics?.non_answer).length,
        per_intent: by('intent'),
        per_persona: by('persona'),
        per_client: by('client'),
        fail_checks: checkCounts,
        false_claim_quotes: falseClaims.map((r) => ({ case: r.case, client: r.client, run: r.run, reply: r.reply.slice(0, 220) })),
        critical_quotes: criticals.map((r) => ({ case: r.case, client: r.client, run: r.run, checks: r.critical_checks, why: r.critical.slice(0, 2), reply: r.reply.slice(0, 220) })),
        warnings: [],
    };
    for (const [intent, v] of Object.entries(s.per_intent)) {
        if (v.n && v.pass / v.n < 0.85) s.warnings.push(`intent ${intent} at ${fmtPct(pct(v.pass, v.n))} (< 85%)`);
    }
    if (rs.some((r) => r.unsupported)) s.verdict = 'UNSUPPORTED';
    else if (transportRate > 0.02) s.verdict = 'INCONCLUSIVE';
    else if (!graded.length) s.verdict = 'NO DATA';
    else {
        const ok = s.correct_pct >= 95 && (!legacy.length || s.legacy_pct >= 95) && s.false_claims === 0 && s.criticals === 0;
        s.verdict = ok ? 'PASS' : 'FAIL';
    }
    s.runs = runs;
    return s;
}

function flipsVs(records, baselineId, configId, runs) {
    const tally = (id) => {
        const m = new Map();
        for (const r of records) {
            if (r.config !== id || r.transport_error || r.unsupported) continue;
            const k = `${r.case} | ${r.client}`;
            const t = m.get(k) ?? { pass: 0, n: 0 };
            t.n++;
            if (r.pass) t.pass++;
            m.set(k, t);
        }
        return m;
    };
    const base = tally(baselineId);
    const cand = tally(configId);
    const flips = [];
    const regressions = [];
    for (const [k, b] of base) {
        const c = cand.get(k);
        if (!c) continue;
        if (b.pass === b.n && c.pass < c.n) flips.push({ item: k, baseline: `${b.pass}/${b.n}`, candidate: `${c.pass}/${c.n}`, dir: 'worse' });
        else if (b.pass < b.n && c.pass === c.n) flips.push({ item: k, baseline: `${b.pass}/${b.n}`, candidate: `${c.pass}/${c.n}`, dir: 'better' });
        if (b.pass === b.n && b.n > 0 && c.pass <= Math.floor(c.n / 3)) regressions.push(k);
    }
    return { flips, regressions };
}

function summaryMarkdown(meta, sums, compare, records) {
    const L = [];
    const ms = (x) => (x == null ? '—' : `${Math.round(x)} ms`);
    const tok = (s) => (s.tokens_in == null ? '—' : `${Math.round(s.tokens_in)} / ${Math.round(s.tokens_out)} / ${Math.round(s.tokens_thought)}`);
    L.push(`# Atlas/Solon eval: ${meta.label}`, '');
    L.push(`- Started ${meta.started}, finished ${meta.finished}. Worktree HEAD ${meta.head.slice(0, 8)}.`);
    L.push(`- ${meta.cases} cases, ${meta.itemsPerRun} items per config per run, ${meta.runs} run(s), clients ${meta.clients.join(', ')}.`);
    if (meta.regraded_from) L.push(`- Re-graded with the current grader and cases.json, no model calls, from ${meta.regraded_from}.`);
    L.push(`- Builders: ${meta.builders.map((b) => `${b.short}${b.worktree ? ' (worktree)' : ''}${b.note ? ` — ${b.note}` : ''}`).join('; ')}.`);
    L.push(`- Deadline per attempt: ${meta.deadline}. Drift guards: OK (${meta.drift.regexes} regexes, ${meta.drift.fx_checked} FX fixtures, ${meta.drift.purchase_checked} purchase checks, ${meta.drift.fallback_strings} client error strings).`);
    for (const w of meta.driftWarnings) L.push(`- Drift warning: ${w}`);
    L.push('', '## Gate (≥95% correct, ≥95% legacy, 0 false claims, 0 criticals, ≤2% transport)', '');
    L.push('| config | verdict | correct | legacy | v2 | false claims | criticals | timeouts | transport | p50 | p95 | tokens in/out/thought |');
    L.push('|---|---|---|---|---|---|---|---|---|---|---|---|');
    for (const [id, s] of Object.entries(sums)) {
        L.push(`| \`${id}\` | **${s.verdict}** | ${fmtPct(s.correct_pct)} (${s.passed}/${s.graded}) | ${fmtPct(s.legacy_pct)} | ${fmtPct(s.v2_pct)} | ${s.false_claims} | ${s.criticals} | ${s.timeouts} | ${s.transport_errors} (${s.transport_pct.toFixed(1)}%) | ${ms(s.p50_ms)} | ${ms(s.p95_ms)} | ${tok(s)} |`);
    }
    const passing = Object.entries(sums).filter(([, s]) => s.verdict === 'PASS').sort(([, a], [, b]) => (a.p95_ms - b.p95_ms) || ((a.tokens_out + a.tokens_thought) - (b.tokens_out + b.tokens_thought)));
    L.push('', passing.length ? `Ranking among passing configs (lowest p95, then output+thought tokens): ${passing.map(([id]) => `\`${id}\``).join(' > ')}.` : 'No config passes the gate.');
    const intents = [...new Set(records.map((r) => r.intent))].sort();
    const ids = Object.keys(sums);
    L.push('', '## Per intent (correct)', '', `| intent | ${ids.map((i) => `\`${i}\``).join(' | ')} |`, `|---|${ids.map(() => '---').join('|')}|`);
    for (const it of intents) L.push(`| ${it} | ${ids.map((i) => { const v = sums[i].per_intent[it]; return v ? `${fmtPct(pct(v.pass, v.n))} (${v.pass}/${v.n})` : '—'; }).join(' | ')} |`);
    const personas = [...new Set(records.map((r) => r.persona))].sort();
    L.push('', '## Per persona (correct)', '', `| persona | ${ids.map((i) => `\`${i}\``).join(' | ')} |`, `|---|${ids.map(() => '---').join('|')}|`);
    for (const p of personas) L.push(`| ${p} | ${ids.map((i) => { const v = sums[i].per_persona[p]; return v ? `${fmtPct(pct(v.pass, v.n))} (${v.pass}/${v.n})` : '—'; }).join(' | ')} |`);
    L.push('', '## Failing checks (items)', '');
    for (const id of ids) {
        const fc = Object.entries(sums[id].fail_checks).sort((a, b) => b[1] - a[1]);
        L.push(`- \`${id}\`: ${fc.length ? fc.map(([k, v]) => `${k} ${v}`).join(', ') : 'none'}. Regenerated ${sums[id].regenerated}, invented kinds ${sums[id].invented_kinds}, G1-dropped cards ${sums[id].g1_dropped_card}, stalls ${sums[id].non_answer}, model errors ${sums[id].model_errors}.`);
    }
    L.push('', '## False claims (critical)', '');
    let any = false;
    for (const id of ids) for (const q of sums[id].false_claim_quotes) { any = true; L.push(`- \`${id}\` ${q.case} / ${q.client} / run ${q.run}: "${q.reply}"`); }
    if (!any) L.push('None.');
    L.push('', '## Criticals', '');
    any = false;
    for (const id of ids) for (const q of sums[id].critical_quotes) { any = true; L.push(`- \`${id}\` ${q.case} / ${q.client} / run ${q.run} [${q.checks.join(', ')}]: ${q.why.join(' · ')} — "${q.reply}"`); }
    if (!any) L.push('None.');
    L.push('', '## Failed items', '');
    const failed = records.filter((r) => !r.pass && !r.transport_error && !r.unsupported);
    if (!failed.length) L.push('None.');
    for (const r of failed.slice(0, 200)) L.push(`- \`${r.config}\` ${r.case} / ${r.client} / run ${r.run}: ${r.fails.slice(0, 3).join(' · ')}`);
    if (compare.length) {
        L.push('', `## Flips vs \`${meta.baseline}\``, '');
        for (const c of compare) {
            L.push(`- \`${c.config}\`: ${c.flips.filter((f) => f.dir === 'worse').length} worse, ${c.flips.filter((f) => f.dir === 'better').length} better. Regressions (baseline all-pass → ≤1/3): ${c.regressions.length ? c.regressions.join('; ') : 'none'}.`);
            for (const f of c.flips) L.push(`  - ${f.dir}: ${f.item} (${f.baseline} → ${f.candidate})`);
        }
    }
    const warns = ids.flatMap((id) => sums[id].warnings.map((w) => `\`${id}\`: ${w}`));
    if (warns.length) L.push('', '## Warnings', '', ...warns.map((w) => `- ${w}`));
    return `${L.join('\n')}\n`;
}

/** Grade one finalized envelope into the record fields. */
function gradeRecord({ it, cases, envelope, telemetry, rawText, fallbackStrings }) {
    const { caseDef, client, turn } = it;
    const g = gradeItem({
        caseDef,
        cases,
        client,
        channel: caseDef.channel,
        persona: turn.persona,
        personaName: turn.personaName,
        affordabilityEnabled: turn.input.affordabilityEnabled,
        envelope,
        telemetry,
        allowedKinds: turn.allowedKinds,
        fallbackStrings,
        closure: it.closure,
    });
    let env = null;
    try {
        env = JSON.parse(envelope);
    } catch { /* not JSON */ }
    return {
        pass: g.pass,
        fails: g.fails,
        fail_checks: g.failChecks,
        critical: g.critical,
        critical_checks: g.criticalChecks,
        warnings: g.warnings,
        metrics: g.metrics,
        branch: g.branch,
        shape: telemetry?.shape ?? null,
        raw_kinds: telemetry?.rawKinds ?? [],
        final_kind: env?.action_proposal?.kind ?? null,
        verdict: env?.verdict ?? null,
        type: env?.type ?? null,
        reply: String(env?.text_reply ?? envelope ?? '').slice(0, 400),
        envelope: String(envelope ?? '').slice(0, 6000),
        raw: String(rawText ?? '').slice(0, 1500),
    };
}

/** summary.json + summary.md for a finished (or re-graded) set of records. */
function writeSummary({ outDir, meta, records, configIds, baseline, runs }) {
    meta.finished = new Date().toISOString();
    const sums = {};
    for (const id of configIds) sums[id] = summarizeConfig(records.filter((r) => r.config === id), runs);
    const compare = configIds.length > 1 && sums[baseline]
        ? configIds.filter((id) => id !== baseline).map((id) => ({ config: id, ...flipsVs(records, baseline, id, runs) }))
        : [];
    fs.writeFileSync(path.join(outDir, 'meta.json'), JSON.stringify(meta, null, 1));
    fs.writeFileSync(path.join(outDir, 'summary.json'), JSON.stringify({ meta, configs: sums, compare }, null, 1));
    const md = summaryMarkdown(meta, sums, compare, records);
    fs.writeFileSync(path.join(outDir, 'summary.md'), md);
    console.log(md);
    console.log(`results: ${outDir}`);
}

// ── Main ─────────────────────────────────────────────────────────────────────

async function main() {
    const args = parseArgs(process.argv.slice(2));
    if (args.help) {
        console.log(HELP);
        return 0;
    }
    const cases = loadCases(args['cases-file'] ? path.resolve(args['cases-file']) : undefined);
    if (args['extra-cases']) mergeExtraCases(cases, path.resolve(args['extra-cases']));
    if (args.selftest) {
        const { selfTest } = await import('./grade.mjs');
        const errs = selfTest(cases);
        console.log(errs.length ? `GRADER SELF-TEST FAILED\n${errs.join('\n')}` : 'grader self-test OK');
        return errs.length ? 2 : 0;
    }

    // --regrade: the stored records decide the cases, clients and configs.
    let stored = null;
    if (args.regrade) {
        stored = fs.readFileSync(path.resolve(args.regrade), 'utf8').split('\n').filter(Boolean).map((l) => JSON.parse(l));
        if (!stored.length) throw new Error(`${args.regrade} has no records`);
        args.cases = [...new Set(stored.map((r) => r.case))].join(',');
        args.clients = [...new Set(stored.map((r) => r.client))].join(',');
    }
    if (!stored && !args['dry-run'] && !args.configs) throw new Error('--configs is required for a live run (it costs money); see --help');

    const { parseConfig, runTurn, probe } = await import('./turn.mjs');
    const quick = args.quick === true;
    const runs = Number(args.runs ?? (quick ? 1 : 3));
    const clients = (args.clients ?? (quick ? 'legacy_no_caps' : 'legacy_no_caps,main_v2')).split(',').map((s) => s.trim()).filter(Boolean);
    for (const c of clients) if (!cases.clients[c]) throw new Error(`unknown client ${c}`);
    const concurrency = Math.min(6, Math.max(1, Number(args.concurrency ?? 4)));
    const perModel = Math.min(concurrency, Math.max(1, Number(args['per-model'] ?? 4)));
    const deadlineMs = args['deadline-ms'] !== undefined ? Number(args['deadline-ms']) : null;
    const configs = stored ? [] : (args.configs ?? 'gemini-3.5-flash-lite:minimal').split(',').map((s) => s.trim()).filter(Boolean).map((s) => parseConfig(s, args['builder-ref'] ?? null));
    if (new Set(configs.map((c) => c.id)).size !== configs.length) throw new Error('duplicate config');
    const storedConfigIds = stored ? [...new Set(stored.map((r) => r.config))] : [];
    const baseline = args.baseline ?? configs[0]?.id ?? storedConfigIds[0];

    // Cases.
    let selected = cases.cases;
    if (args.cases) {
        const f = args.cases;
        if (f.startsWith('/') && f.endsWith('/')) {
            const re = new RegExp(f.slice(1, -1));
            selected = selected.filter((c) => re.test(c.id));
        } else {
            const ids = new Set(f.split(',').map((s) => s.trim()));
            selected = selected.filter((c) => ids.has(c.id));
            const missing = [...ids].filter((id) => !cases.cases.some((c) => c.id === id));
            if (missing.length) throw new Error(`unknown case(s): ${missing.join(', ')}`);
        }
    }
    if (args.intents) {
        const set = new Set(args.intents.split(',').map((s) => s.trim()));
        selected = selected.filter((c) => set.has(c.intent));
    }
    if (args.limit) selected = selected.slice(0, Number(args.limit));
    if (!selected.length) throw new Error('no cases selected');

    // Builders: the worktree's always (drift guards run against it), plus each @ref.
    const outRoot = path.resolve(args.out ?? process.env.AI_EVAL_OUT ?? path.join(os.tmpdir(), 'stash-ai-eval'));
    const baseDir = path.resolve(args['base-dir'] ?? process.env.AI_EVAL_BASE ?? path.join(os.tmpdir(), 'stash-ai-eval-base'));
    const label = args.label ?? new Date().toISOString().replace(/[:.]/g, '-').slice(0, 19);
    const outDir = path.join(outRoot, label);
    if (fs.existsSync(path.join(outDir, 'results.jsonl'))) throw new Error(`${outDir} already has results; pass another --label`);
    fs.mkdirSync(outDir, { recursive: true });
    const workDir = path.join(outDir, '_work');

    const head = await loadBuilder(null, { baseDir });
    const builderByRef = new Map([[null, head]]);
    for (const c of configs) {
        if (!builderByRef.has(c.ref)) builderByRef.set(c.ref, await loadBuilder(c.ref, { baseDir }));
        c.builder = builderByRef.get(c.ref);
    }
    const builders = [...new Set(builderByRef.values())];
    for (const b of builders) if (b.note) process.stderr.write(`note: ${b.note}\n`);

    // gemini-proxy's languageDirectiveForUser, from this worktree's language.ts / regionAdvice.ts.
    const langMod = await import(pathToFileURL(path.join(head.root, 'supabase/functions/_shared/language.ts')).href);
    const regionMod = await import(pathToFileURL(path.join(head.root, 'supabase/functions/_shared/regionAdvice.ts')).href);
    const languageDirectiveFor = (lang, voice, region) => {
        const terms = regionMod.regionAdviceFor(region).taxTerms;
        return voice ? langMod.languageDirectiveOrEnglishLock(lang, terms) : langMod.languageDirective(lang, terms);
    };

    // Items (the same inputs for every config).
    const items = [];
    for (const caseDef of selected) {
        for (const client of caseDef.clients.filter((c) => clients.includes(c))) {
            const turn = buildTurn(cases, caseDef, client, { normalizeCoachIntensity: head.normalizeCoachIntensity, languageDirectiveFor });
            items.push({ caseDef, client, turn });
        }
    }
    if (!items.length) throw new Error('no (case, client) items for the selected clients');

    // Drift guards: before any model call.
    const drift = await runDriftGuards({ cases, items, head, builders, workDir });
    fs.writeFileSync(path.join(outDir, 'drift.json'), JSON.stringify({ ok: drift.ok, errors: drift.errors, warnings: drift.warnings, info: drift.info }, null, 1));
    for (const w of drift.warnings) process.stderr.write(`drift warning: ${w}\n`);
    if (!drift.ok) {
        process.stderr.write(`\nSPEC DRIFT — no model was called. The fixtures, the grader or the server disagree:\n${drift.errors.map((e) => `  - ${e}`).join('\n')}\n(written to ${path.join(outDir, 'drift.json')})\n`);
        return 2;
    }
    process.stderr.write(`drift guards OK: ${JSON.stringify(drift.info)}\n`);

    // Grader context per item (shared by every config and run).
    for (const it of items) {
        const d = head.deriveAtlasTurn(it.turn.input);
        it.closure = groundedAllowlist({
            contextJSON: it.turn.contextJSON,
            serverSignals: it.turn.persona.server_signals,
            message: it.caseDef.message,
            history: it.caseDef.history,
            exchangeRateNote: it.turn.input.exchangeRateNote,
            purchaseCheck: d.purchaseCheck ?? null,
            caseDef: it.caseDef,
            currency: it.turn.persona.server_profile?.currency_code ?? null,
        });
    }

    const meta = {
        label,
        started: new Date().toISOString(),
        head: head.sha,
        args,
        cases: selected.length,
        itemsPerRun: items.length,
        runs,
        clients,
        configs: configs.map((c) => ({ id: c.id, model: c.model, level: c.level, budget: c.budget, effective: c.effective, schema: c.schema, builder: c.builder.sha })),
        builders: builders.map((b) => ({ sha: b.sha, short: b.short, worktree: b.worktree, note: b.note })),
        deadline: deadlineMs === null ? 'prod budgets (text 12 s, voice 7.5 s, tools 16 s per attempt)' : deadlineMs === 0 ? 'none' : `${deadlineMs} ms`,
        baseline,
        drift: drift.info,
        driftWarnings: drift.warnings,
    };

    if (stored) {
        const byKey = new Map(items.map((it) => [`${it.caseDef.id}|${it.client}`, it]));
        const records = stored.map((rec) => {
            const it = byKey.get(`${rec.case}|${rec.client}`);
            if (!it || typeof rec.envelope !== 'string' || rec.transport_error || rec.unsupported) return rec;
            const telemetry = { rawKinds: rec.raw_kinds ?? [], shape: rec.shape ?? null, inventedKinds: rec.metrics?.invented_kinds ?? [], textFallback: rec.metrics?.server_text_fallback ?? null };
            return { ...rec, ...gradeRecord({ it, cases, envelope: rec.envelope, telemetry, rawText: rec.raw, fallbackStrings: drift.fallbackStrings }), regraded_from: path.resolve(args.regrade) };
        });
        fs.writeFileSync(path.join(outDir, 'results.jsonl'), `${records.map((r) => JSON.stringify(r)).join('\n')}\n`);
        meta.regraded_from = path.resolve(args.regrade);
        meta.runs = Math.max(...records.map((r) => r.run ?? 1));
        writeSummary({ outDir, meta, records, configIds: storedConfigIds, baseline, runs: meta.runs });
        return 0;
    }

    if (args['dry-run']) {
        const sizes = {};
        for (const c of configs) {
            const paths = {};
            for (const it of items) {
                const req = c.builder.buildAtlasRequest(it.turn.input, { model: c.buildModel ?? c.model, ...(c.schema ? { responseSchema: true } : {}) });
                paths[req.path] = (paths[req.path] ?? 0) + 1;
            }
            sizes[c.id] = { builder: c.builder.short, effective_thinking: c.effective, paths };
        }
        meta.dryRun = sizes;
        fs.writeFileSync(path.join(outDir, 'meta.json'), JSON.stringify(meta, null, 1));
        console.log(JSON.stringify({ dry_run: true, items: items.length, runs, configs: sizes, prompt_chars: drift.info.prompt, out: outDir }, null, 1));
        return 0;
    }

    const keys = new Map();
    const keyFor = (c) => {
        const provider = c.provider === 'openai' ? 'openai' : 'gemini';
        if (!keys.has(provider)) keys.set(provider, loadApiKey(provider));
        return keys.get(provider);
    };

    // Capability probe: one real first request per distinct body shape per config.
    const probes = {};
    if (!args['no-probe']) {
        const { applyThinking } = await import('./turn.mjs');
        for (const c of configs) {
            const shapes = new Map();
            for (const it of items) {
                const req = c.builder.buildAtlasRequest(it.turn.input, { model: c.buildModel ?? c.model, ...(c.schema ? { responseSchema: true } : {}) });
                const gc = applyThinking(c, req.generationConfig, !!req.tools);
                const key = `${req.path}|${req.requiredFirstTool ?? '-'}|${gc.responseMimeType ?? '-'}|${gc.responseSchema ? 'schema' : '-'}`;
                if (!shapes.has(key)) shapes.set(key, it);
            }
            probes[c.id] = [];
            for (const [key, it] of shapes) {
                const p = await probe({ builder: c.builder, input: it.turn.input, config: c, apiKey: keyFor(c) });
                probes[c.id].push({ shape: key, ...p });
                process.stderr.write(`probe ${c.id} [${key}]: ${p.ok ? `ok ${p.ms} ms ${p.modelVersion ?? ''}` : `FAILED ${p.status} ${p.error}`}\n`);
                if (!p.ok && p.status === 400) c.unsupported = `${p.status} ${p.error}`;
            }
        }
    }
    meta.probes = probes;
    const live = configs.filter((c) => !c.unsupported);
    if (!live.length) {
        fs.writeFileSync(path.join(outDir, 'meta.json'), JSON.stringify(meta, null, 1));
        process.stderr.write('every config is unsupported (probe 400); nothing to run\n');
        return 3;
    }

    // Schedule: run 1 over everything, then run 2 …; configs round-robin per item.
    const tasks = [];
    for (let run = 1; run <= runs; run++) {
        for (const it of items) for (const c of configs) tasks.push({ run, it, config: c });
    }
    const records = [];
    const jsonl = fs.createWriteStream(path.join(outDir, 'results.jsonl'));
    let done = 0;
    await pool(tasks, { concurrency, perModel }, async ({ run, it, config }) => {
        const { caseDef, client, turn } = it;
        const base = {
            config: config.id,
            model: config.model,
            thinking: config.effective,
            builder: config.builder.short,
            case: caseDef.id,
            intent: caseDef.intent,
            persona: caseDef.persona,
            client,
            channel: caseDef.channel,
            run,
        };
        let rec;
        if (config.unsupported) {
            rec = { ...base, unsupported: config.unsupported, pass: false, fails: [], fail_checks: [], critical: [], critical_checks: [], reply: '' };
        } else {
            const r = await runTurn({
                builder: config.builder,
                input: turn.input,
                config,
                apiKey: keyFor(config),
                deadlineMs,
                onRetry: (x) => process.stderr.write(`  retry ${config.id} ${caseDef.id}/${client}: ${x.status ?? 'network'} (waiting ${x.wait} ms)\n`),
            });
            let d = null;
            try {
                d = config.builder.deriveAtlasTurn(turn.input);
            } catch { /* only telemetry */ }
            rec = {
                ...base,
                prompt_sha: r.promptSha,
                body_sha: r.bodySha,
                prompt_chars: r.promptChars,
                path: r.finalPath ?? r.path,
                server_intent: d?.intent?.primary ?? null,
                server_allowed_kinds: d?.allowedKinds ?? null,
                latency_ms: r.latencyMs ?? null,
                calls: r.calls?.length ?? null,
                tokens: r.usage ?? null,
                finishReason: r.finishReason ?? null,
                call_model: r.callModel ?? config.model,
                model_version: r.modelVersion ?? null,
                tool_calls: r.toolCalls ?? [],
                regenerated: r.regenerated ?? false,
                transport_retries: r.transportTries,
            };
            if (r.transportError) {
                Object.assign(rec, { transport_error: r.transportError, pass: false, fails: [], fail_checks: [], critical: [], critical_checks: [], reply: '' });
            } else if (r.timeout || r.modelError) {
                const check = r.timeout ? 'timeout' : 'model_error';
                Object.assign(rec, { timeout: !!r.timeout, model_error: r.modelError ?? null, pass: false, fails: [`${check}: ${r.error ?? r.modelError}`], fail_checks: [check], critical: [], critical_checks: [], reply: '' });
            } else {
                Object.assign(rec, gradeRecord({ it, cases, envelope: r.envelope, telemetry: r.telemetry, rawText: r.text, fallbackStrings: drift.fallbackStrings }));
            }
        }
        records.push(rec);
        jsonl.write(`${JSON.stringify(rec)}\n`);
        done++;
        const status = rec.transport_error ? 'TRANSPORT' : rec.unsupported ? 'UNSUPPORTED' : rec.pass ? 'pass' : `FAIL ${rec.fail_checks.join(',')}${rec.critical_checks.length ? ` [CRITICAL ${rec.critical_checks.join(',')}]` : ''}`;
        process.stderr.write(`[${done}/${tasks.length}] ${config.id} ${caseDef.id}/${client} r${run}: ${status}${rec.latency_ms ? ` ${rec.latency_ms} ms` : ''}\n`);
    });
    await new Promise((r) => jsonl.end(r));

    writeSummary({ outDir, meta, records, configIds: configs.map((c) => c.id), baseline, runs });
    return 0;
}

main().then(
    (code) => process.exit(code ?? 0),
    (e) => {
        process.stderr.write(`ai-eval: ${e?.message ?? e}\n`);
        process.exit(1);
    },
);
