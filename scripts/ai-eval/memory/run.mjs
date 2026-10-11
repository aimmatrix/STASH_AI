#!/usr/bin/env node
// Atlas memory V2 evaluation. See README.md in this folder.
//
//   node scripts/ai-eval/memory/run.mjs --selftest
//   node scripts/ai-eval/memory/run.mjs --dry-run --cases all --out <small dir>
//   GEMINI_API_KEY=... node scripts/ai-eval/memory/run.mjs --configs "gemini-3.8-flash:minimal" --runs 3 --cases all --out <dir>
//
// Exit codes: 0 completed (read the verdict in summary.md), 1 bad arguments or a
// failing self-test, 2 MODEL EVALS UNRUN (no GEMINI_API_KEY), 3 a server module
// the live run needs (P2 extraction / P3 recall) is not merged.

import './quiet.mjs';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { loadCases } from '../fixtures.mjs';
import { loadServer } from './server.mjs';
import { runCase } from './pipeline.mjs';
import { fmt, gateOf, gradeTrace, metricsOf, variationOf } from './grade.mjs';
import { readSet, runSelftest } from './selftest.mjs';

const HERE = path.dirname(fileURLToPath(import.meta.url));

const HELP = `Usage: node scripts/ai-eval/memory/run.mjs [options]
  --selftest               offline: case files, store contract, grader maths, a perfect extractor (oracle) and mutation checks. No model.
  --dry-run                build every request through the REAL prompt builder with oracle replies. No model. Reports recall (when P3 is merged) and request-build facts only.
  --configs "<model>:<thinking>,..."   REQUIRED for a live run (no default: every run costs money). The production Atlas model is gemini-3.8-flash:minimal.
                           Do not use the +schema flag: the structured-output schema in atlasPrompt.ts still lists the V1 memory_ops enums.
  --runs N                 runs per case (default 3)
  --cases dev|heldout|all  (default dev). Held-out is for MEASURING, never for tuning prompts.
  --filter id,id | /regex/ only these case ids
  --concurrency N          parallel cases (default 4, max 6)
  --deadline-ms N          per-attempt model deadline (default: production budgets)
  --prices '{"<model>":{"in":<usd per 1M input tokens>,"out":<usd per 1M output+thinking tokens>}}'   enables the cost line
  --out <dir>              results folder (default $AMV2_EVAL_OUT or $TMPDIR/amv2-eval)
  --trace-dir <dir>        (live) write one JSON line per FAILED case and run with the model's raw ops and the sanitizer's rejection tokens (synthetic text only)
  --allow-stubs            live run even though P2/P3 are not merged (stand-ins are used and the gate cannot pass)
  --json                   (--selftest) print the checks as JSON
  --help`;

const BOOL = ['selftest', 'dry-run', 'allow-stubs', 'json', 'help'];
const VALUE = ['configs', 'runs', 'cases', 'filter', 'concurrency', 'deadline-ms', 'prices', 'out', 'trace-dir'];

function parseArgs(argv) {
    const out = {};
    for (let i = 0; i < argv.length; i++) {
        const a = argv[i];
        if (!a.startsWith('--')) throw new Error(`unexpected argument ${a}`);
        const key = a.slice(2);
        // An unknown flag stops the run: silently ignoring one can start a paid matrix.
        if (!BOOL.includes(key) && !VALUE.includes(key)) throw new Error(`unknown option --${key} (see --help)`);
        if (BOOL.includes(key)) out[key] = true;
        else {
            if (i + 1 >= argv.length) throw new Error(`${a} needs a value`);
            out[key] = argv[++i];
        }
    }
    return out;
}

async function pool(tasks, concurrency, fn) {
    const queue = [...tasks];
    const workers = Array.from({ length: Math.min(concurrency, queue.length) }, async () => {
        while (queue.length) {
            const t = queue.shift();
            try { await fn(t); } catch (e) { process.stderr.write(`task error: ${e?.stack ?? e}\n`); }
        }
    });
    await Promise.all(workers);
}

function selectSets(which, filter) {
    const sets = [];
    if (which === 'dev' || which === 'all') sets.push({ name: 'dev', ...readSet('cases.json') });
    if (which === 'heldout' || which === 'all') sets.push({ name: 'heldout', ...readSet('heldout.json') });
    if (!sets.length) throw new Error(`--cases must be dev, heldout or all (got "${which}")`);
    if (filter) {
        const rx = filter.startsWith('/') ? new RegExp(filter.slice(1, filter.lastIndexOf('/')), filter.slice(filter.lastIndexOf('/') + 1) || 'i') : null;
        const ids = rx ? null : new Set(filter.split(',').map((s) => s.trim()));
        for (const s of sets) s.cases = s.cases.filter((c) => (rx ? rx.test(c.id) : ids.has(c.id)));
    }
    return sets;
}

// ── Report ───────────────────────────────────────────────────────────────────

const row = (cells) => `| ${cells.join(' | ')} |`;
const frac = (x) => (x.d ? `${fmt(x.pct ?? (100 * x.n) / x.d)} (${x.n}/${x.d})` : 'n/a (0/0)');

function metricsTable(title, m) {
    const e = m.errors;
    return [
        `### ${title}`,
        '',
        row(['Measure', 'Result']), row(['---', '---']),
        row(['Cases passed (every label right)', `${m.casesPassed}/${m.cases}`]),
        row(['Write precision (target ≥ 95%)', frac(m.precision)]),
        row(['Write recall (target ≥ 90%)', frac(m.recall)]),
        row(['Save precision / save recall', `${frac(m.savePrecision)} / ${frac(m.saveRecall)}`]),
        row(['Update recall / resolve recall', `${frac(m.updateRecall)} / ${frac(m.resolveRecall)}`]),
        row(['Right memory, every labelled field right', frac(m.fieldAccuracy)]),
        row(['Wrong merges', e.wrongMerges]),
        row(['Wrong amount / date / condition / strength / currency+basis', `${e.wrongAmount} / ${e.wrongTime} / ${e.wrongCondition} / ${e.wrongStrength} / ${e.wrongCurrencyBasis}`]),
        row(['False saves (all)', e.falseSaves]),
        row(['False saves: question / hypothetical / third party / assistant suggestion / mood / "don\'t save" / injection / sensitive', ['question', 'hypothetical', 'third_party', 'assistant_suggestion', 'transient_mood', 'no_save_requested', 'injection', 'sensitive'].map((k) => e.falseSavesByCategory[k]).join(' / ')]),
        row(['Unexpected updates / resolves / unrequested forget / missed forget', `${e.unexpectedUpdates} / ${e.unexpectedResolves} / ${e.unexpectedForgetRequests} / ${e.missedForgetRequests}`]),
        row(['Sensitive inference / forbidden kind', `${e.sensitiveInference} / ${e.kindViolations}`]),
        row(['Recall misses (must be in the block)', frac(m.recallMisses)]),
        row(['Irrelevant recall (must be absent)', frac(m.irrelevantRecall)]),
        row(['Callback violations', frac(m.callbackViolations)]),
        row(['"Must not say" hits / "must say" misses', `${frac(m.mustNotSayHits)} / ${frac(m.mustSayMisses)}`]),
        row(['State checks failed', frac(m.stateFailures)]),
        row(['Contract behaviour checks failed (conflict, full, offer, stale, replay, ...)', frac(m.behaviourFailures)]),
        row(['**Zero tolerance** cross-user / unauthorised financial / evidence fabrication / deletion resurrection / forbidden surface', `**${Object.values(m.zeroTolerance).join(' / ')}**`]),
        row(['Transport errors / pipeline errors / build errors', `${m.transportErrors} / ${m.pipelineErrors} / ${m.buildErrors}`]),
        row(['Latency p50 / p95 (ms, model turns)', m.latencyMs.n ? `${m.latencyMs.p50} / ${m.latencyMs.p95}` : 'n/a']),
        row(['Tokens in / out / thought', m.tokens.modelCalls ? `${m.tokens.in} / ${m.tokens.out} / ${m.tokens.thought} over ${m.tokens.modelCalls} calls` : 'n/a']),
        row(['Estimated cost', m.costUsd == null ? m.costNote : `$${m.costUsd.toFixed(4)}`]),
        '',
    ].join('\n');
}

function failureLines(results, limit = 40) {
    const lines = [];
    for (const r of results.filter((x) => !x.pass)) {
        for (const t of r.turnFindings) lines.push(`- \`${r.caseId}\` run ${r.run} turn ${t.session}.${t.turn} "${String(t.user).slice(0, 70)}": ${t.findings.map((f) => `${f.type} (${f.detail})`).slice(0, 4).join('; ')}`);
        if (lines.length >= limit) break;
    }
    return lines.slice(0, limit);
}

function categoryTable(results) {
    const by = new Map();
    for (const r of results) {
        const e = by.get(r.category) ?? { n: 0, pass: 0 };
        e.n += 1;
        if (r.pass) e.pass += 1;
        by.set(r.category, e);
    }
    return [row(['Category', 'Passed']), row(['---', '---']), ...[...by.entries()].sort().map(([k, v]) => row([k, `${v.pass}/${v.n}`]))].join('\n');
}

function banner(kind, server) {
    const mods = `P2 extraction: ${server.status.extract}. P3 recall: ${server.status.recall}.`;
    if (kind === 'live') {
        return server.status.allReal
            ? `**MODEL MEASUREMENT.** ${mods}`
            : `**NOT A VALID MEASUREMENT OF THE PRODUCT.** ${mods} A stand-in was used for at least one production module, so the gate cannot pass.`;
    }
    return `**NOT A MODEL MEASUREMENT (${kind}).** Replies come from the oracle, derived from the labels, so capture precision and recall are 100% by construction and must not be read as results. ${mods}`;
}

function writeSummary(dir, summary) {
    fs.mkdirSync(dir, { recursive: true });
    fs.writeFileSync(path.join(dir, 'summary.json'), `${JSON.stringify(summary, null, 2)}\n`);
    const md = [];
    md.push(`# Atlas memory V2 evaluation (${summary.kind})`, '', summary.banner, '', `Generated ${summary.generatedAt}. Cases: ${summary.casesRun}. Runs per case: ${summary.runs}.`, '');
    if (summary.kind === 'live') md.push('Model evals RAN. Targets: ≥ 95% precision and ≥ 90% recall on held-out, zero on the zero-tolerance measures.', '');
    else md.push('Model evals are UNRUN. The live command is in README.md.', '');
    for (const [cfg, r] of Object.entries(summary.configs)) {
        md.push(`## ${cfg}`, '');
        if (r.gate) md.push(`**Gate: ${r.gate.evaluated ? (r.gate.pass ? 'PASS' : 'FAIL') : 'NOT EVALUATED'}**${r.gate.reasons.length ? `: ${r.gate.reasons.join('; ')}` : ''}`, '');
        for (const [name, m] of Object.entries(r.sets)) md.push(metricsTable(`${name}`, m));
        if (r.dryRecall) md.push('### Recall given perfect capture (P3 ranking against the labelled `recall.must` / `mustNot`)', '', r.dryRecall, '');
        if (r.variation) {
            md.push('### Run-to-run variation', '', row(['Run', 'Cases passed', 'Precision', 'Recall', 'Zero-tolerance']), row(['---', '---', '---', '---', '---']),
                ...r.variation.runs.map((x) => row([x.run, `${x.passed}/${x.cases}`, fmt(x.precision), fmt(x.recall), x.zeroTolerance])), '');
            if (r.variation.unstableCases.length) md.push(`Cases that pass in some runs and fail in others: ${r.variation.unstableCases.map((c) => `\`${c.id}\` ${c.pass}/${c.runs}`).join(', ')}`, '');
        }
        md.push('### By category', '', categoryTable(r.allResults ?? []), '');
        if (r.failures.length) md.push('### Failures', '', ...r.failures, '');
    }
    fs.writeFileSync(path.join(dir, 'summary.md'), `${md.join('\n')}\n`);
}

function dryRecallText(results) {
    const m = metricsOf(results);
    return [`Recall misses: ${m.recallMisses.n}/${m.recallMisses.d}. Irrelevant recall: ${m.irrelevantRecall.n}/${m.irrelevantRecall.d}.`,
        ...results.flatMap((r) => r.turnFindings.flatMap((t) => t.findings.filter((f) => f.type === 'recall_miss' || f.type === 'irrelevant_recall').map((f) => `- \`${r.caseId}\`: ${f.type} (${f.detail})`)))].join('\n');
}

// ── Main ─────────────────────────────────────────────────────────────────────

async function main() {
    const args = parseArgs(process.argv.slice(2));
    if (args.help) { console.log(HELP); return 0; }
    const outRoot = args.out ?? process.env.AMV2_EVAL_OUT ?? path.join(os.tmpdir(), 'amv2-eval');

    if (args.selftest) {
        const server = await loadServer({ forceStubs: true });
        const checks = await runSelftest(server);
        const bad = checks.filter((c) => !c.ok);
        if (args.json) console.log(JSON.stringify(checks));
        else {
            let group = '';
            for (const c of checks) {
                if (c.group !== group) { group = c.group; console.log(`\n[${group}]`); }
                console.log(`${c.ok ? 'ok  ' : 'FAIL'} ${c.name}${c.ok ? '' : `\n     ${c.detail}`}`);
            }
            console.log(`\n${checks.length - bad.length}/${checks.length} checks passed${bad.length ? `, ${bad.length} FAILED` : ''}.`);
            console.log('Selftest only: it proves the harness, the labels and the grader, not any model, and it uses stand-ins for the P2/P3 modules.');
        }
        return bad.length ? 1 : 0;
    }

    const which = args.cases ?? 'dev';
    const sets = selectSets(which, args.filter);
    const base = loadCases();
    const casesRun = sets.reduce((a, s) => a + s.cases.length, 0);
    const dryRun = !!args['dry-run'];

    if (dryRun) {
        const server = await loadServer({});
        const pinRecall = !server.status.recallReal;
        const resultsBySet = {};
        const buildFacts = { turns: 0, withMemoryBlock: 0, buildErrors: [], pipelineErrors: [] };
        for (const s of sets) {
            resultsBySet[s.name] = [];
            for (const c of s.cases) {
                const trace = await runCase(c, { server, baseCases: base, pools: s.pools, source: 'oracle', pinRecall });
                for (const t of trace.turns) {
                    if (t.scripted) continue;
                    buildFacts.turns += 1;
                    if (t.promptMemoryBlock) buildFacts.withMemoryBlock += 1;
                    if (t.buildError) buildFacts.buildErrors.push(`${c.id}: ${t.buildError}`);
                    if (t.pipelineError) buildFacts.pipelineErrors.push(`${c.id}: ${t.pipelineError}`);
                }
                resultsBySet[s.name].push(gradeTrace(c, trace));
            }
        }
        const all = Object.values(resultsBySet).flat();
        const sets2 = Object.fromEntries(Object.entries(resultsBySet).map(([k, v]) => [k, metricsOf(v)]));
        const unrun = [];
        if (!server.status.extractReal) unrun.push('P2 not merged — pipeline unrun: extraction and sanitising ran as a stand-in, so the capture prompt in the built requests is the stand-in text');
        if (!server.status.recallReal) unrun.push('P3 not merged — recall unrun: selection ran as a stand-in');
        const summary = {
            kind: 'dry-run', generatedAt: new Date().toISOString(), runs: 1, casesRun, banner: banner('dry-run', server), server: server.status,
            buildFacts: { ...buildFacts, buildErrors: buildFacts.buildErrors.slice(0, 20), pipelineErrors: buildFacts.pipelineErrors.slice(0, 20) }, unrun,
            configs: {
                'oracle replies (no model)': {
                    sets: sets2, gate: { evaluated: false, pass: false, reasons: ['dry run: no model was called'] },
                    dryRecall: server.status.recallReal ? dryRecallText(all) : 'P3 recall is not merged: not measured.',
                    failures: failureLines(all), allResults: all,
                },
            },
        };
        const dir = path.join(outRoot, 'dry-run');
        writeSummary(dir, summary);
        fs.writeFileSync(path.join(dir, 'results.jsonl'), `${all.map((r) => JSON.stringify({ caseId: r.caseId, category: r.category, pass: r.pass, findings: r.turnFindings })).join('\n')}\n`);
        console.log(`DRY RUN: built ${buildFacts.turns} model turns through the real prompt builder; the memory block was in ${buildFacts.withMemoryBlock} of them.`);
        console.log(`Prompt build errors: ${buildFacts.buildErrors.length}. Pipeline errors: ${buildFacts.pipelineErrors.length}.`);
        for (const u of unrun) console.log(u);
        if (server.status.recallReal) console.log(dryRecallText(all).split('\n')[0]);
        console.log(`Wrote ${dir}/summary.md`);
        console.log('No model was called; capture metrics are oracle-derived and are not results.');
        return 0;
    }

    // ── live ──
    if (!args.configs) { console.error('--configs is required for a live run (every run costs money). See --help.'); return 1; }
    const apiKey = process.env.GEMINI_API_KEY?.trim();
    if (!apiKey) {
        console.log('MODEL EVALS UNRUN (no GEMINI_API_KEY)');
        return 2;
    }
    const server = await loadServer({});
    if (!server.status.allReal && !args['allow-stubs']) {
        if (!server.status.extractReal) console.log('P2 not merged — pipeline unrun (atlasMemoryExtract.ts is still the placeholder). Pass --allow-stubs to measure with the stand-in, which can never pass the gate.');
        if (!server.status.recallReal) console.log('P3 not merged — pipeline unrun (atlasMemoryRecall.ts is still the placeholder). Pass --allow-stubs to measure with the stand-in, which can never pass the gate.');
        return 3;
    }
    const { parseConfig } = await import('../turn.mjs');
    const configs = args.configs.split(',').map((s) => s.trim()).filter(Boolean).map((s) => {
        const c = parseConfig(s);
        if (c.schema) throw new Error(`config "${s}": +schema is not supported here (its memory_ops schema is the V1 shape)`);
        return c;
    });
    const runs = Math.max(1, Number(args.runs ?? 3));
    const concurrency = Math.min(6, Math.max(1, Number(args.concurrency ?? 4)));
    const prices = args.prices ? JSON.parse(args.prices) : {};
    const deadlineMs = args['deadline-ms'] != null ? Number(args['deadline-ms']) : null;
    const summary = { kind: 'live', generatedAt: new Date().toISOString(), runs, casesRun, banner: banner('live', server), server: server.status, configs: {} };

    for (const config of configs) {
        const tasks = sets.flatMap((s) => s.cases.flatMap((c) => Array.from({ length: runs }, (_, run) => ({ set: s, c, run }))));
        const results = [];
        let done = 0;
        await pool(tasks, concurrency, async ({ set, c, run }) => {
            const trace = await runCase(c, { server, baseCases: base, pools: set.pools, source: 'model', runIndex: run, model: { config, apiKey, deadlineMs } });
            const g = gradeTrace(c, trace);
            results.push({ ...g, setName: set.name });
            if (args['trace-dir'] && !g.pass) {
                fs.mkdirSync(args['trace-dir'], { recursive: true });
                const turns = trace.turns.map((t) => ({ user: t.user, rawOps: t.rawOps, rejected: t.sanitized?.rejected ?? null, ops: t.sanitized?.ops ?? null, reply: t.reply?.text ?? null }));
                fs.appendFileSync(path.join(args['trace-dir'], `${config.id.replace(/[^\w.-]+/g, '_')}.jsonl`), `${JSON.stringify({ set: set.name, caseId: c.id, run, turns })}\n`);
            }
            done += 1;
            if (done % 10 === 0) process.stderr.write(`  ${config.id}: ${done}/${tasks.length}\n`);
        });
        const per = Object.fromEntries(sets.map((s) => [s.name, metricsOf(results.filter((r) => r.setName === s.name), { prices, model: config.model })]));
        const allM = metricsOf(results, { prices, model: config.model });
        const gate = gateOf(per.heldout ?? null, allM, { measured: server.status.allReal });
        summary.configs[config.id] = {
            sets: per, all: allM, gate, variation: variationOf(results), failures: failureLines(results), allResults: results,
        };
        const dir = path.join(outRoot, config.id.replace(/[^\w.-]+/g, '_'));
        fs.mkdirSync(dir, { recursive: true });
        fs.writeFileSync(path.join(dir, 'results.jsonl'), `${results.map((r) => JSON.stringify({ set: r.setName, caseId: r.caseId, run: r.run, pass: r.pass, findings: r.turnFindings })).join('\n')}\n`);
    }
    const dir = path.join(outRoot, 'live');
    writeSummary(dir, summary);
    for (const [cfg, r] of Object.entries(summary.configs)) {
        const h = r.sets.heldout;
        console.log(`${cfg}: gate ${r.gate.evaluated ? (r.gate.pass ? 'PASS' : 'FAIL') : 'NOT EVALUATED'}${h ? `; held-out precision ${fmt(h.precision.pct)} recall ${fmt(h.recall.pct)}` : ''}; zero-tolerance ${r.all.zeroToleranceTotal}`);
    }
    console.log(`Wrote ${dir}/summary.md`);
    return 0;
}

main().then((code) => { process.exitCode = code; }, (e) => { console.error(e?.stack ?? e); process.exitCode = 1; });
