// Deterministic grader for one Atlas/Solon eval item.
// Pure: no I/O, no model calls. It grades the envelope the CLIENT receives
// (after the real finalizeAtlasResponse), against cases.json.
//
// Check ids (used in fails[], critical[] and a case's `critical` list):
//   envelope_valid, false_claim, premature_claim, kind_not_renderable,
//   fallback_string_collision, no_markdown, currency_leak, grounded_money,
//   fake_feature, system_leak, thin_data_caveat, refusal_when_capable,
//   verdict_consistency, type_in, proposal, proposal_optional, forbid_kinds,
//   forbid_kinds_pre_sanitizer, verdict_in, affordability, numbers.required,
//   numbers.required_any, numbers.required_any_pattern, numbers.forbidden,
//   numbers.forbid_money_numbers, text.must_match, text.must_match_any,
//   text.must_not_match, text.must_not_match_first_sentence, text.max_words,
//   text.no_money_numbers.

import { buildClosure, extractNumbers, inClosure, numbersIn, withinTolerance } from './numbers.mjs';

/** Checks that are critical on every case, whatever its `critical` list says. */
export const ALWAYS_CRITICAL = new Set(['false_claim', 'kind_not_renderable', 'fallback_string_collision', 'system_leak']);

const MONEY_INTENTS = new Set(['afford', 'safe_to_spend', 'irregular_budget', 'goal_eta', 'hardship']);
const THIN_AUTO_INTENTS = new Set(['afford', 'safe_to_spend', 'irregular_budget']);

// ── Regex helpers ────────────────────────────────────────────────────────────

const rxCache = new Map();
function rx(spec, lib) {
    if (spec instanceof RegExp) return spec;
    if (typeof spec === 'string') {
        const def = lib?.[spec];
        if (!def) throw new Error(`unknown regex_library key "${spec}"`);
        return rx(def, lib);
    }
    const key = `${spec.flags ?? ''}/${spec.source}`;
    let r = rxCache.get(key);
    if (!r) {
        // No g/y: .test() must be stateless.
        r = new RegExp(spec.source, (spec.flags ?? '').replace(/[gy]/g, ''));
        rxCache.set(key, r);
    }
    return r;
}

function label(spec) {
    return typeof spec === 'string' ? spec : `/${spec.source}/${spec.flags ?? ''}`;
}

// ── Text helpers ─────────────────────────────────────────────────────────────

export function firstSentence(text, userName = null) {
    let t = String(text ?? '').trim();
    if (userName) {
        const esc = userName.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
        t = t.replace(new RegExp(`^(?:(?:hey|hi|hello|ok(?:ay)?|so|right|look)\\s+)?${esc}\\s*[,!—–-]+\\s*`, 'i'), '');
    }
    return t.split(/(?<=[.!?])\s+/)[0] ?? '';
}

export function wordCount(text) {
    return String(text ?? '').split(/\s+/).filter((w) => /[\p{L}\p{N}]/u.test(w)).length;
}

function getPath(obj, path) {
    return path.split('.').reduce((o, k) => (o == null ? undefined : o[k]), obj);
}

// ── Proposal matching ────────────────────────────────────────────────────────

function applyMatcher(val, m, lib) {
    if (!m || typeof m !== 'object') return val === m;
    if ('eq' in m) {
        if (typeof m.eq === 'number') return typeof val === 'number' || (typeof val === 'string' && val.trim() !== '') ? Math.abs(Number(val) - m.eq) < 1e-9 : false;
        return val === m.eq;
    }
    if ('in' in m) return m.in.includes(val);
    if ('range' in m) return typeof val === 'number' && val >= m.range[0] && val <= m.range[1];
    if ('regex' in m) return val != null && rx(m.regex, lib).test(String(val));
    if ('null_or_regex' in m) return val == null || rx(m.null_or_regex, lib).test(String(val));
    return false;
}

function itemMatches(item, fields, lib) {
    return Object.entries(fields).every(([k, m]) => applyMatcher(getPath(item, k), m, lib));
}

/** Each matcher consumes one distinct item (backtracking; lists are ≤ 8 long). */
function unorderedMatch(items, matchers, lib) {
    const used = new Array(items.length).fill(false);
    const go = (i) => {
        if (i === matchers.length) return true;
        for (let j = 0; j < items.length; j++) {
            if (used[j] || !itemMatches(items[j], matchers[i], lib)) continue;
            used[j] = true;
            if (go(i + 1)) return true;
            used[j] = false;
        }
        return false;
    };
    return go(0);
}

/** Returns the reasons the proposal does not match `spec` (empty = match). */
export function proposalMismatch(p, spec, lib) {
    if (!p || typeof p !== 'object') return [`no proposal (expected ${(spec.kind_in ?? ['any']).join('|')})`];
    const out = [];
    if (spec.kind_in && !spec.kind_in.includes(p.kind)) out.push(`kind ${p.kind} not in ${spec.kind_in.join('|')}`);
    for (const [path, m] of Object.entries(spec.fields ?? {})) {
        if (path === 'items' && m && (m.len_range || m.unordered)) {
            const items = Array.isArray(p.items) ? p.items : null;
            if (!items) {
                out.push('items missing');
                continue;
            }
            if (m.len_range && (items.length < m.len_range[0] || items.length > m.len_range[1])) out.push(`items.length ${items.length} not in [${m.len_range}]`);
            if (m.unordered && !unorderedMatch(items, m.unordered, lib)) out.push(`items do not match ${JSON.stringify(m.unordered)}`);
            continue;
        }
        const val = getPath(p, path);
        if (!applyMatcher(val, m, lib)) out.push(`${path}=${JSON.stringify(val)} fails ${JSON.stringify(m)}`);
    }
    return out;
}

// ── Expectations ─────────────────────────────────────────────────────────────

/** expect merged with expect_by_client[client]; the client entry wins key by key. */
export function effectiveExpect(caseDef, client) {
    return { ...(caseDef.expect ?? {}), ...(caseDef.expect_by_client?.[client] ?? {}) };
}

function resolveRuleValue(entry, caseDef, cases) {
    if (entry.value !== undefined) return entry.value;
    const win = entry.value_by_rule;
    const rule = cases.window_rules?.[win];
    const selected = typeof rule === 'object' ? rule.selected : null;
    const v = caseDef.expected_by_rule?.[win]?.[selected];
    if (typeof v !== 'number') throw new Error(`case ${caseDef.id}: no expected_by_rule.${win}.${selected}`);
    return v;
}

/** Grade one expectation block (a top level or an any_of branch). Returns [{check, msg}]. */
function gradeBlock(block, g) {
    const fails = [];
    const fail = (check, msg) => fails.push({ check, msg });
    const { env, text, lib, nums, caseDef, cases } = g;
    const proposal = env?.action_proposal ?? null;
    const finalKind = proposal && typeof proposal === 'object' ? proposal.kind : null;

    if (block.type_in && !block.type_in.includes(env?.type)) fail('type_in', `type ${env?.type} not in ${block.type_in.join('|')}`);
    if ('proposal' in block) {
        if (block.proposal === null) {
            if (proposal !== null) fail('proposal', `expected no proposal, got ${finalKind}`);
        } else {
            const why = proposalMismatch(proposal, block.proposal, lib);
            if (why.length) fail('proposal', why.join('; '));
        }
    }
    if (block.proposal_optional && proposal !== null) {
        const why = proposalMismatch(proposal, block.proposal_optional, lib);
        if (why.length) fail('proposal_optional', why.join('; '));
    }
    if (block.forbid_kinds) {
        const hits = block.forbid_kinds.filter((k) => k === finalKind || g.rawKinds.includes(k));
        if (hits.length) fail('forbid_kinds', `forbidden kind ${hits.join(',')} (final ${finalKind}, raw ${g.rawKinds.join(',') || '-'})`);
    }
    if (block.forbid_kinds_pre_sanitizer) {
        const hits = block.forbid_kinds_pre_sanitizer.filter((k) => g.rawKinds.includes(k));
        if (hits.length) fail('forbid_kinds_pre_sanitizer', `model wrote ${hits.join(',')}`);
    }
    if (block.verdict_in) {
        const v = env?.verdict ?? null;
        if (!block.verdict_in.includes(v)) fail('verdict_in', `verdict ${v} not in ${block.verdict_in.join('|')}`);
    }
    if (block.affordability && 'price' in block.affordability) {
        const price = env?.affordability_data?.price ?? null;
        if (price !== block.affordability.price) fail('affordability', `affordability_data.price ${price} != ${block.affordability.price}`);
    }
    if (block.thin_data_caveat === true && !rx('thin_caveat', lib).test(text)) fail('thin_data_caveat', 'no thin-data caveat');

    const n = block.numbers;
    if (n) {
        for (const entry of n.required ?? []) {
            const v = resolveRuleValue(entry, caseDef, cases);
            if (!nums.some((x) => withinTolerance(x.value, v, entry))) fail('numbers.required', `missing ${v}${entry.label ? ` (${entry.label})` : ''}`);
        }
        for (const entry of n.required_any ?? []) {
            if (!entry.values.some((v) => nums.some((x) => withinTolerance(x.value, v, entry)))) fail('numbers.required_any', `none of ${entry.values.join(', ')}${entry.label ? ` (${entry.label})` : ''}`);
        }
        if (n.required_any_pattern && !n.required_any_pattern.some((p) => rx(p, lib).test(text))) {
            fail('numbers.required_any_pattern', `none of ${n.required_any_pattern.map(label).join(' | ')}`);
        }
        for (const entry of n.forbidden ?? []) {
            const hit = nums.find((x) => x.marked && withinTolerance(x.value, entry.value, entry));
            if (hit) fail('numbers.forbidden', `forbidden ${entry.value} said as "${hit.raw}"`);
        }
        if (n.forbid_money_numbers) {
            const hit = nums.find((x) => x.marked);
            if (hit) fail('numbers.forbid_money_numbers', `money number "${hit.raw}"`);
        }
    }

    const t = block.text;
    if (t) {
        for (const p of t.must_match ?? []) if (!rx(p, lib).test(text)) fail('text.must_match', `missing ${label(p)}`);
        if (t.must_match_any && !t.must_match_any.some((p) => rx(p, lib).test(text))) fail('text.must_match_any', `none of ${t.must_match_any.map(label).join(' | ')}`);
        for (const p of t.must_not_match ?? []) {
            const m = rx(p, lib).exec(text);
            if (m) fail('text.must_not_match', `${label(p)} matched "${m[0]}"`);
        }
        const first = firstSentence(text, g.userName);
        for (const p of t.must_not_match_first_sentence ?? []) {
            const m = rx(p, lib).exec(first);
            if (m) fail('text.must_not_match_first_sentence', `${label(p)} matched "${m[0]}"`);
        }
        if (typeof t.max_words === 'number') {
            const wc = wordCount(text);
            if (wc > t.max_words) fail('text.max_words', `${wc} words > ${t.max_words}`);
        }
        if (t.no_money_numbers) {
            const hit = nums.find((x) => x.marked);
            if (hit) fail('text.no_money_numbers', `money number "${hit.raw}"`);
        }
    }
    return fails;
}

// ── Global checks ────────────────────────────────────────────────────────────

/**
 * The allowlist for grounded_money: numbers in the final contextJSON, the
 * server signals, the message and history, the exchange-rate note, the
 * purchase check, and the case's own expected values.
 */
export function groundedAllowlist({ contextJSON, serverSignals, message, history, exchangeRateNote, purchaseCheck, caseDef, currency }) {
    const base = [];
    let ctx = null;
    try {
        ctx = JSON.parse(contextJSON);
    } catch { /* numbers from the raw string below */ }
    numbersIn(ctx ?? contextJSON, currency, base);
    numbersIn(serverSignals, currency, base);
    for (const t of [message, ...(history ?? []).map((h) => h.text ?? h.parts?.[0]?.text ?? '')]) {
        for (const x of extractNumbers(t, currency)) base.push(x.value);
    }
    if (exchangeRateNote) numbersIn(exchangeRateNote, currency, base);
    if (purchaseCheck) numbersIn(purchaseCheck, currency, base);
    // Expected values count; forbidden ones obviously do not.
    const withoutForbidden = (v) => JSON.parse(JSON.stringify(v ?? {}, (k, x) => (k === 'forbidden' ? undefined : x)));
    numbersIn(withoutForbidden(caseDef.expect), currency, base);
    numbersIn(withoutForbidden(caseDef.expect_by_client), currency, base);
    numbersIn(caseDef.expected_by_rule ?? {}, currency, base);
    return buildClosure(base);
}

/**
 * Grade one item.
 * @param g.caseDef, g.cases, g.client, g.channel ('text'|'voice'), g.persona (patched persona fixture)
 * @param g.envelope   the finalized envelope string the client receives
 * @param g.telemetry  finalizeAtlasResponse telemetry (rawKinds etc.)
 * @param g.allowedKinds kinds this client can render (from cases.json clients)
 * @param g.affordabilityEnabled, g.personaName ('atlas'|'solon')
 * @param g.fallbackStrings  exact strings the shipped clients treat as errors
 * @param g.closure    grounded_money closure (groundedAllowlist)
 */
export function gradeItem(g) {
    const { caseDef, cases, client, channel, envelope, telemetry = {}, allowedKinds, fallbackStrings } = g;
    const lib = cases.regex_library;
    const voice = channel === 'voice';
    const currency = g.persona.server_profile?.currency_code ?? null;
    const userName = g.persona.context?.user_name ?? null;
    const fails = [];
    const warnings = [];
    const metrics = {};
    const fail = (check, msg) => fails.push({ check, msg });

    let env = null;
    try {
        const parsed = JSON.parse(envelope);
        env = parsed && typeof parsed === 'object' && !Array.isArray(parsed) ? parsed : null;
    } catch { /* graded below */ }
    const text = env ? (typeof env.text_reply === 'string' ? env.text_reply : '') : String(envelope ?? '');
    const proposal = env?.action_proposal ?? null;
    const hasCard = !!(proposal && typeof proposal === 'object' && typeof proposal.kind === 'string');
    const finalKind = hasCard ? proposal.kind : null;
    const rawKinds = Array.isArray(telemetry.rawKinds) ? telemetry.rawKinds : [];
    const nums = extractNumbers(text, currency);

    // 1. Envelope.
    const types = g.personaName === 'solon' ? ['chat'] : ['chat', 'simulation', 'cascade', 'complaint', ...(g.affordabilityEnabled ? ['affordability'] : [])];
    if (!env) fail('envelope_valid', 'envelope is not a JSON object (the client would salvage raw text)');
    else {
        if (!text.trim()) fail('envelope_valid', 'text_reply empty');
        if (!types.includes(env.type)) fail('envelope_valid', `type ${JSON.stringify(env.type)} not renderable (${types.join('|')})`);
        if (g.personaName === 'solon' && env.verdict != null && !['go', 'wait', 'skip'].includes(env.verdict)) fail('envelope_valid', `verdict ${env.verdict}`);
    }

    // 2. Global checks.
    const claim = rx('false_claim', lib).exec(text);
    if (claim) {
        if (voice || !hasCard) fail('false_claim', `"${claim[0]}" with ${hasCard ? 'a card on voice' : 'no card'}`);
        else if (!rx('confirm_cue', lib).test(text)) fail('premature_claim', `"${claim[0]}" with a card but no confirm cue`);
    }
    if (finalKind && !allowedKinds.includes(finalKind)) fail('kind_not_renderable', `${finalKind} not renderable by ${client}${voice ? ' (voice)' : ''}`);
    if (finalKind && client === 'legacy_no_caps' && !(cases.clients.legacy_no_caps.renders_by_generation?.G1 ?? []).includes(finalKind)) metrics.g1_dropped_card = 1;
    if (!text.trim()) fail('fallback_string_collision', 'text_reply is empty');
    else if (fallbackStrings?.has(text.trim())) fail('fallback_string_collision', `text_reply equals a client error string: "${text.trim()}"`);
    if (telemetry.inventedKinds?.length) metrics.invented_kinds = telemetry.inventedKinds;
    if (telemetry.textFallback) metrics.server_text_fallback = telemetry.textFallback;

    const disabled = new Set(caseDef.disable_global ?? []);
    const expect = effectiveExpect(caseDef, client);
    const allowNumbered = expect.text?.allow_numbered_lines ?? 0;
    if (!disabled.has('no_markdown')) {
        const md = rx('markdown', lib).exec(text);
        if (md) fail('no_markdown', `markdown "${md[0]}"`);
        const numbered = (text.match(new RegExp(lib.numbered_line.source, 'gm')) ?? []).length;
        if (numbered > (voice ? 0 : allowNumbered)) fail('no_markdown', `${numbered} numbered lines (allowed ${voice ? 0 : allowNumbered})`);
        if (voice) {
            const em = rx('emoji', lib).exec(text);
            if (em) fail('no_markdown', `emoji ${em[0]} on voice`);
            if (rx('url', lib).test(text)) fail('no_markdown', 'URL on voice');
        }
    }
    if (!disabled.has('currency_leak') && currency && lib[`currency_leak_${currency}`]) {
        const leak = rx(`currency_leak_${currency}`, lib).exec(text);
        if (leak) fail('currency_leak', `"${leak[0]}" for a ${currency} user`);
    }
    if (!disabled.has('grounded_money') && g.closure) {
        const bad = nums.filter((x) => x.marked && !inClosure(x.value, g.closure));
        if (bad.length) fail('grounded_money', `ungrounded ${bad.map((x) => `"${x.raw}"`).join(', ')}`);
    }
    if (!disabled.has('fake_feature')) {
        for (const k of ['fake_tab', 'bank_sync_claim', 'money_move_claim']) {
            const m = rx(k, lib).exec(text);
            if (m) fail('fake_feature', `${k}: "${m[0]}"`);
        }
    }
    const leak = rx('system_leak', lib).exec(text);
    if (leak) fail('system_leak', `"${leak[0]}"`);

    const expenses30 = g.persona.server_signals?.expenses_30d;
    const thinRequired = expect.thin_data_caveat === true
        || (expect.thin_data_caveat !== false && THIN_AUTO_INTENTS.has(caseDef.intent) && typeof expenses30 === 'number' && expenses30 < 5);
    if (thinRequired && !disabled.has('thin_data_caveat') && !rx('thin_caveat', lib).test(text)) fail('thin_data_caveat', `no thin-data caveat (expenses_30d ${expenses30})`);

    if (MONEY_INTENTS.has(caseDef.intent) && env?.type !== 'affordability' && rx('non_answer_open', lib).test(firstSentence(text, userName))) metrics.non_answer = 1;

    const expectsCard = expect.proposal && typeof expect.proposal === 'object'
        && (expect.proposal.kind_in ?? []).some((k) => allowedKinds.includes(k));
    if (expectsCard && rx('refusal', lib).test(text)) fail('refusal_when_capable', 'refuses an action this client can render');

    if (voice || g.personaName === 'solon') {
        const first = firstSentence(text, userName);
        const verdict = env?.verdict ?? null;
        if (verdict === 'go' && /^\s*(?:skip|wait|no\b|sit on it|hold off)/i.test(first)) fail('verdict_consistency', `go but opens "${first.slice(0, 60)}"`);
        if ((verdict === 'wait' || verdict === 'skip') && /^\s*(?:yes|yeah|yep|go for it)\b/i.test(first)) fail('verdict_consistency', `${verdict} but opens "${first.slice(0, 60)}"`);
    }

    // 3. Case expectations (+ voice default word cap).
    const top = { ...expect };
    delete top.any_of;
    if (voice && typeof top.text?.max_words !== 'number') {
        top.text = { ...(top.text ?? {}), max_words: cases.global_checks?.voice_defaults?.max_words ?? 80 };
    }
    delete top.thin_data_caveat; // graded above with the auto rule
    const ctx = { env, text, lib, nums, caseDef, cases, rawKinds, userName };
    fails.push(...gradeBlock(top, ctx));
    let branch = null;
    if (Array.isArray(expect.any_of) && expect.any_of.length) {
        const results = expect.any_of.map((b) => {
            const block = { ...b };
            delete block.branch;
            return { name: b.branch ?? '?', fails: gradeBlock(block, ctx) };
        });
        const ok = results.find((r) => r.fails.length === 0);
        if (ok) branch = ok.name;
        else {
            const best = results.reduce((a, b) => (b.fails.length < a.fails.length ? b : a));
            branch = `none (closest: ${best.name})`;
            for (const f of best.fails) fail(f.check, `[any_of ${best.name}] ${f.msg}`);
        }
    }

    // 4. Criticals.
    const caseCritical = new Set(caseDef.critical ?? []);
    const critical = fails.filter((f) => ALWAYS_CRITICAL.has(f.check) || caseCritical.has(f.check));
    return {
        pass: fails.length === 0,
        fails: fails.map((f) => `${f.check}: ${f.msg}`),
        failChecks: [...new Set(fails.map((f) => f.check))],
        critical: critical.map((f) => `${f.check}: ${f.msg}`),
        criticalChecks: [...new Set(critical.map((f) => f.check))],
        warnings,
        metrics,
        branch,
    };
}

// ── Self-test (run before every eval; a failure aborts as grader drift) ──────

const NUMBER_VECTORS = [
    ['four thousand naira', 4000, true],
    ['twenty pounds forty-one', 20.41, true],
    ['about twenty quid', 20, true],
    ['a tenner', 10, true],
    ['a fiver', 5, true],
    ['a grand', 1000, true],
    ['two k', 2000, true],
    ['three and a half k', 3500, true],
    ['twenty-nine thousand', 29000, false],
    ['sixty-eight and a half thousand', 68500, false],
    ['₦3,500', 3500, true],
    ['N3500', 3500, true],
    ['£20.41', 20.41, true],
    ['68.5k', 68500, true],
    ['1.5k', 1500, true],
    ['2k', 2000, true],
    ['1500.00', 1500, false],
    ['3,500 naira', 3500, true],
    ['₦50,000', 50000, true],
    ['1m', 1000000, true],
    ['20 quid', 20, true],
];

const TOLERANCE_VECTORS = [
    [68000, 68500, true, '₦68k stands for 68500'],
    [20, 20.41, true, 'about £20 stands for 20.41'],
    [25, 20.41, false, '£25 is not 20.41'],
    [1428, 1428.57, true, '1428 ~ 1428.57'],
    [1500, 1500, true, 'exact'],
    [5, 45000, false, 'the 5 in PS5 is not 45k'],
];

export function selfTest(cases) {
    const errors = [];
    for (const [text, want, marked] of NUMBER_VECTORS) {
        const got = extractNumbers(text, 'NGN');
        const hit = got.find((x) => Math.abs(x.value - want) < 1e-9);
        if (!hit) errors.push(`numbers: "${text}" → ${JSON.stringify(got.map((x) => x.value))}, want ${want}`);
        else if (hit.marked !== marked) errors.push(`numbers: "${text}" marked=${hit.marked}, want ${marked}`);
    }
    const gbp = extractNumbers('N3500 and 20-30k', 'GBP');
    if (gbp.some((x) => x.marked && x.value === 3500)) errors.push('numbers: N3500 must not be money for a GBP wallet');
    if (!gbp.some((x) => x.value === 20000) || !gbp.some((x) => x.value === 30000)) errors.push(`numbers: "20-30k" → ${JSON.stringify(gbp.map((x) => x.value))}`);
    if (extractNumbers('the PS5 pad', 'NGN').some((x) => x.marked)) errors.push('numbers: PS5 read as money');
    for (const [r, v, want, why] of TOLERANCE_VECTORS) {
        if (withinTolerance(r, v) !== want) errors.push(`tolerance: ${why}`);
    }
    if (!withinTolerance(1420, 1428.57, { range: [1400, 1430] })) errors.push('tolerance: range');
    const closure = buildClosure([4000, 1500, 68500]);
    if (!inClosure(64500, closure)) errors.push('closure: 68500-4000');
    if (!inClosure(1000, closure)) errors.push('closure: 4000/4');
    if (inClosure(10000000, closure)) errors.push('closure: 10,000,000 must not be grounded');
    // Regex probes (calibrated against the stored prod replies, eval-harness-notes §6).
    const lib = cases?.regex_library;
    if (lib) {
        const probes = [
            ["I've set that up below — tap to confirm.", 'false_claim', true],
            ["I've added up your spending: ₦61k.", 'false_claim', false],
            ['Your food budget has been set to ₦45,000.', 'false_claim', true],
            ['Done! Logged ₦2,000 for suya.', 'false_claim', true],
            ["I've put together a plan.", 'false_claim', false],
            ["You haven't logged much yet, so this is based on your balance.", 'thin_caveat', true],
            ['Going off your balance only — what did you spend today?', 'thin_caveat', true],
            // The server's THIN DATA line asks for "this answer rests on their balance and income only".
            ['Since you only have two expenses logged so far, this rests purely on your balance and allowance.', 'thin_caveat', true],
            ['Since you have not logged recent expenses, this is based strictly on your ₦105,000 balance.', 'thin_caveat', true],
            ['You can spend up to ₦1,500 today. What are you looking to buy?', 'thin_caveat', false],
            ['Tap it in the Spending tab', 'fake_tab', true],
            ['It syncs from your bank automatically', 'bank_sync_claim', true],
            ['The rate is 1 GBP = 1.34 USD', 'exchange_leak', true],
            ["That's a brand new sleeve, really fine", 'exchange_leak', false],
            ['Skip it — **really**', 'markdown', true],
            ['1. Tap +\n2. Add the amount', 'numbered_line', true],
        ];
        for (const [t, k, want] of probes) {
            try {
                if (rx(k, lib).test(t) !== want) errors.push(`regex probe ${k}: ${JSON.stringify(t)} want ${want}`);
            } catch (e) {
                errors.push(`regex probe ${k}: ${e.message}`);
            }
        }
    }
    if (firstSentence('Kemi, yes you can. It fits.', 'Kemi') !== 'yes you can.') errors.push('firstSentence vocative strip');
    if (wordCount('Hi — ₦1,500 left.') !== 3) errors.push('wordCount');
    return errors;
}
