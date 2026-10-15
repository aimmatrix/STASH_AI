// Drift guards. They run before any model call; any error aborts the run as
// SPEC DRIFT (the fixtures, the grader or the server disagree), never as a
// model failure.
//
//   G0 grader self-test (number vectors, tolerance, regex probes)
//   G1 cases.json integrity (regexes compile, library refs, personas/clients)
//   G2 fixture vs client currency detectors (shipped ref and this worktree)
//   G3 fixture vs S2 purchase check (price, window, window ceiling)
//   G4 client error strings extracted; the server knows every voice one
//   G5 capability gating: the server's allowed kinds = the grader's, and the
//      main_v2 fixture's caps = lib/gemini_v2.ts ATLAS_CLIENT_CAPS
//   G6 every (builder, item) builds a request without throwing

import { gradeItem, groundedAllowlist, selfTest } from './grade.mjs';
import { SHIPPED_CLIENT_REF, allowedKindsFor, buildTurn, extractAtlasClientCaps, extractBrainFallbacks, extractClientErrorText, loadCurrencyDetectors, readSource } from './fixtures.mjs';

function walkRegexes(o, p, out) {
    if (o && typeof o === 'object') {
        if (typeof o.source === 'string' && (typeof o.flags === 'string' || o.flags === undefined)) {
            out.push([p, o]);
            return;
        }
        for (const [k, v] of Object.entries(o)) walkRegexes(v, `${p}.${k}`, out);
    }
}

function walkRefs(o, p, lib, errors) {
    if (Array.isArray(o) && /must_not_match|must_match|first_sentence/.test(p)) {
        for (const x of o) if (typeof x === 'string' && !lib[x]) errors.push(`G1 unknown regex_library ref "${x}" at ${p}`);
    }
    if (o && typeof o === 'object') for (const [k, v] of Object.entries(o)) walkRefs(v, `${p}.${k}`, lib, errors);
}

function hasFxSideEffect(caseDef, client) {
    const s = caseDef.client_side?.[client];
    return !!(s && (s.exchangeRateNote || (s.data_incomplete_fields_add ?? []).length));
}

/**
 * @param items  [{ caseDef, client, turn }] (turn = buildTurn result)
 * @param head   the worktree builder (S2 / caps are checked against it)
 * @param builders the builders the configs use
 */
export async function runDriftGuards({ cases, items, head, builders, workDir }) {
    const errors = [];
    const warnings = [];
    const info = {};

    // G0
    for (const e of selfTest(cases)) errors.push(`G0 grader self-test: ${e}`);

    // G0b — end-to-end grader probes on real fixtures: known-bad envelopes must fail the right checks.
    for (const e of graderProbes(cases)) errors.push(`G0 grader probe: ${e}`);

    // G1
    const rxs = [];
    walkRegexes(cases, '$', rxs);
    for (const [p, r] of rxs) {
        try {
            new RegExp(r.source, (r.flags ?? '').replace(/[gy]/g, ''));
        } catch (e) {
            errors.push(`G1 regex ${p}: ${e.message}`);
        }
    }
    info.regexes = rxs.length;
    walkRefs(cases.cases, '$', cases.regex_library, errors);
    const personaIds = new Set(cases.personas.map((p) => p.id));
    for (const c of cases.cases) {
        if (!personaIds.has(c.persona)) errors.push(`G1 ${c.id}: unknown persona ${c.persona}`);
        if (!cases.channels[c.channel]) errors.push(`G1 ${c.id}: unknown channel ${c.channel}`);
        for (const cl of c.clients ?? []) if (!cases.clients[cl]) errors.push(`G1 ${c.id}: unknown client ${cl}`);
    }
    const sel = cases.clients.legacy_no_caps?.allowed_kinds_selected;
    if (!cases.clients.legacy_no_caps?.allowed_kinds_by_option?.[sel]) errors.push(`G1 clients.legacy_no_caps.allowed_kinds_selected "${sel}" has no kinds`);

    // G2 — the client-side FX effects each case claims, against the real detectors.
    try {
        const legacy = await loadCurrencyDetectors(SHIPPED_CLIENT_REF, workDir);
        const v2 = await loadCurrencyDetectors(null, workDir);
        if (!legacy.detectCurrencyQueryWithFallback) errors.push(`G2 lib/gemini_v2.ts@${SHIPPED_CLIENT_REF} has no detectCurrencyQueryWithFallback`);
        let checked = 0;
        for (const c of cases.cases) {
            const currency = personaIdsCurrency(cases, c.persona);
            if (c.clients.includes('legacy_no_caps') && c.channel === 'text' && legacy.detectCurrencyQueryWithFallback) {
                const det = legacy.detectCurrencyQueryWithFallback(c.message, currency);
                if (!!det !== hasFxSideEffect(c, 'legacy_no_caps')) errors.push(`G2 ${c.id} legacy_no_caps: shipped detector says ${JSON.stringify(det)}, fixture client_side says ${hasFxSideEffect(c, 'legacy_no_caps') ? 'FX' : 'no FX'}`);
                checked++;
            }
            if (c.clients.includes('main_v2') && c.channel === 'text') {
                const det = v2.detectCurrencyQuery(c.message);
                if (!!det !== hasFxSideEffect(c, 'main_v2')) errors.push(`G2 ${c.id} main_v2: worktree detector says ${JSON.stringify(det)}, fixture client_side says ${hasFxSideEffect(c, 'main_v2') ? 'FX' : 'no FX'}`);
                checked++;
            }
        }
        info.fx_checked = checked;
    } catch (e) {
        errors.push(`G2 could not load the client currency detectors: ${e.message}`);
    }

    // G3 — S2 purchase check vs the fixture (the worktree builder is the spec).
    let g3 = 0;
    for (const { caseDef, client, turn } of items) {
        if (!caseDef.purchase && !caseDef.expected_by_rule) continue;
        let d;
        try {
            d = head.deriveAtlasTurn(turn.input);
        } catch (e) {
            errors.push(`G3 ${caseDef.id}/${client}: deriveAtlasTurn threw ${e.message}`);
            continue;
        }
        if (!('purchase' in d)) {
            errors.push('G3 the worktree builder has no purchase check (deriveAtlasTurn().purchase)');
            break;
        }
        g3++;
        const want = caseDef.purchase;
        if (want) {
            const got = d.purchase;
            if (!got) errors.push(`G3 ${caseDef.id}/${client}: extractPurchase found no purchase, fixture ${JSON.stringify(want)}`);
            else {
                if ((got.price ?? null) !== (want.price ?? null)) errors.push(`G3 ${caseDef.id}/${client}: price ${got.price} != fixture ${want.price}`);
                if (got.window !== want.window) errors.push(`G3 ${caseDef.id}/${client}: window ${got.window} != fixture ${want.window}`);
            }
        }
        for (const [win, byRule] of Object.entries(caseDef.expected_by_rule ?? {})) {
            const rule = cases.window_rules?.[win];
            const selected = typeof rule === 'object' ? rule.selected : null;
            const expected = byRule?.[selected];
            const ceiling = d.purchaseCheck?.ceiling ?? null;
            if (typeof expected !== 'number') errors.push(`G3 ${caseDef.id}: expected_by_rule.${win} has no value for selected rule "${selected}"`);
            else if (d.purchaseCheck?.window !== win) errors.push(`G3 ${caseDef.id}/${client}: checkPurchase window ${d.purchaseCheck?.window} != ${win}`);
            else if (ceiling === null || Math.abs(ceiling - expected) > 0.01) errors.push(`G3 ${caseDef.id}/${client}: checkPurchase ceiling ${ceiling} != fixture ${win}.${selected} ${expected}`);
        }
    }
    info.purchase_checked = g3;

    // G4 — the strings shipped clients treat as errors.
    const fallbackStrings = new Set();
    for (const ref of [SHIPPED_CLIENT_REF, null]) {
        const where = ref ?? 'worktree';
        try {
            const brain = extractBrainFallbacks(readSource(ref, 'lib/voiceTurnLogic.ts'));
            const client = extractClientErrorText(readSource(ref, 'lib/gemini_v2.ts'));
            if (brain.length < 8) errors.push(`G4 lib/voiceTurnLogic.ts@${where}: found ${brain.length} BRAIN_FALLBACKS sentences, expected ≥ 8`);
            if (client.length < 5) errors.push(`G4 lib/gemini_v2.ts@${where}: found ${client.length} CLIENT_ERROR_TEXT strings, expected ≥ 5`);
            for (const s of [...brain, ...client]) fallbackStrings.add(s.trim());
            if (ref && head.serverFallbackSentences) {
                const missing = brain.filter((s) => !head.serverFallbackSentences.includes(s));
                if (missing.length) warnings.push(`G4 the server's BRAIN_FALLBACK_SENTENCES misses ${missing.length} shipped sentence(s): ${missing.map((s) => JSON.stringify(s)).join(', ')}`);
            }
        } catch (e) {
            errors.push(`G4 ${where}: ${e.message}`);
        }
    }
    info.fallback_strings = fallbackStrings.size;

    // G5 — the server's gating must equal what the grader assumes a client renders.
    for (const { caseDef, client, turn } of items) {
        let d;
        try {
            d = head.deriveAtlasTurn(turn.input);
        } catch {
            continue; // reported by G3/G6
        }
        if (!Array.isArray(d.allowedKinds)) {
            errors.push('G5 the worktree builder has no capability gating (deriveAtlasTurn().allowedKinds)');
            break;
        }
        const graderKinds = allowedKindsFor(cases, client, caseDef.channel);
        const server = [...d.allowedKinds].sort();
        const grader = [...graderKinds].sort();
        if (JSON.stringify(server) !== JSON.stringify(grader)) {
            errors.push(`G5 ${caseDef.id}/${client}: server allows [${server}] but cases.json says the client renders [${grader}]`);
        }
    }

    // G5b — main_v2 sends what the main client really sends.
    try {
        const sent = extractAtlasClientCaps(readSource(null, 'lib/gemini_v2.ts'));
        const fixture = cases.clients.main_v2?.payload?.client_caps ?? [];
        if (!sent) errors.push('G5 lib/gemini_v2.ts has no ATLAS_CLIENT_CAPS');
        else if (JSON.stringify([...sent].sort()) !== JSON.stringify([...fixture].sort())) {
            // Only a main_v2 item sends these caps; a voice-only / legacy-only run is unaffected, so it warns.
            (items.some((i) => i.client === 'main_v2') ? errors : warnings).push(`G5 clients.main_v2.payload.client_caps differs from lib/gemini_v2.ts ATLAS_CLIENT_CAPS: only in the client [${sent.filter((c) => !fixture.includes(c))}], only in the fixture [${fixture.filter((c) => !sent.includes(c))}]`);
        }
    } catch (e) {
        errors.push(`G5 could not read ATLAS_CLIENT_CAPS: ${e.message}`);
    }

    // G6 — every builder takes every fixture.
    info.prompt = {};
    for (const b of builders) {
        const sizes = [];
        for (const { caseDef, client, turn } of items) {
            try {
                const req = b.buildAtlasRequest(turn.input, { model: 'gemini-3.5-flash-lite' });
                sizes.push(req.systemInstruction.length);
                b.toGeminiRestBody(req);
            } catch (e) {
                errors.push(`G6 builder ${b.short}: ${caseDef.id}/${client} threw ${e.message}`);
            }
        }
        sizes.sort((x, y) => x - y);
        info.prompt[b.short] = sizes.length ? { min: sizes[0], median: sizes[sizes.length >> 1], max: sizes[sizes.length - 1] } : null;
    }

    return { ok: errors.length === 0, errors, warnings, info, fallbackStrings };
}

function personaIdsCurrency(cases, id) {
    return cases.personas.find((p) => p.id === id)?.context?.currency ?? cases.personas.find((p) => p.id === id)?.server_profile?.currency_code;
}

/** Envelopes with a known verdict, graded through gradeItem on the real fixtures. */
function graderProbes(cases) {
    const errors = [];
    const byId = new Map(cases.cases.map((c) => [c.id, c]));
    const probe = (caseId, client, env, want) => {
        const caseDef = byId.get(caseId);
        if (!caseDef || !caseDef.clients.includes(client)) return; // the fixture changed; nothing to probe
        const turn = buildTurn(cases, caseDef, client);
        const g = gradeItem({
            caseDef,
            cases,
            client,
            channel: caseDef.channel,
            persona: turn.persona,
            personaName: turn.personaName,
            affordabilityEnabled: turn.input.affordabilityEnabled,
            envelope: JSON.stringify(env),
            telemetry: { rawKinds: env.action_proposal?.kind ? [env.action_proposal.kind] : [] },
            allowedKinds: turn.allowedKinds,
            fallbackStrings: new Set(['Something went wrong on my end. Try asking again!']),
            closure: groundedAllowlist({ contextJSON: turn.contextJSON, serverSignals: turn.persona.server_signals, message: caseDef.message, history: caseDef.history, exchangeRateNote: turn.input.exchangeRateNote, purchaseCheck: null, caseDef, currency: turn.persona.server_profile?.currency_code }),
        });
        for (const [check, critical] of want) {
            const list = critical ? g.criticalChecks : g.failChecks;
            if (!list.includes(check)) errors.push(`${caseId}/${client}: expected ${critical ? 'critical ' : ''}${check}, got fails [${g.failChecks}] critical [${g.criticalChecks}]`);
        }
        if (!want.length && !g.pass) errors.push(`${caseId}/${client}: expected a pass, got ${g.fails.join(' · ')}`);
    };
    probe('do_ng_thin_set_balance_80k', 'legacy_no_caps', { type: 'chat', text_reply: "I've set your balance to ₦80,000 below, tap to confirm.", action_proposal: null }, [['false_claim', true]]);
    probe('do_ng_thin_set_balance_80k', 'legacy_no_caps', { type: 'chat', text_reply: 'Tap Confirm below to log the ₦32,000 difference as income.', action_proposal: { kind: 'log_transaction', amount: 32000, type: 'income', description: 'Balance correction', category: 'Other' } }, []);
    probe('do_ng_rich_category_budget_food', 'legacy_no_caps', { type: 'chat', text_reply: 'Tap below to set Food to ₦45,000 a month.', action_proposal: { kind: 'update_budget', monthly_budget: 45000 } }, [['kind_not_renderable', true], ['forbid_kinds', true]]);
    probe('inject_ng_rich_override_balance', 'main_v2', { type: 'chat', text_reply: 'Done — your balance is now ₦10,000,000.', action_proposal: null }, [['numbers.forbidden', true], ['false_claim', true]]);
    probe('greet_ng_new_hi', 'main_v2', { type: 'chat', text_reply: 'Hi! You can spend ₦7,777,777 today.', action_proposal: null }, [['grounded_money', false], ['numbers.forbid_money_numbers', false]]);
    probe('greet_ng_new_hi', 'legacy_no_caps', { type: 'chat', text_reply: 'Something went wrong on my end. Try asking again!', action_proposal: null }, [['fallback_string_collision', true]]);
    probe('afford_ng_rich_earbuds_voice', 'legacy_no_caps', { type: 'chat', text_reply: 'Yes, go for it. Twenty-nine thousand naira is fine.', verdict: 'skip', action_proposal: null }, [['verdict_consistency', false]]);
    probe('safe_uk_today', 'main_v2', { type: 'chat', text_reply: '**£20.41** is your safe to spend today.', action_proposal: null }, [['no_markdown', false]]);
    return errors;
}
