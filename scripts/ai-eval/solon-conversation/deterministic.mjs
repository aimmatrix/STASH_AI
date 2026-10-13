// Deterministic (no model call) suite for the Solon conversation eval.
//
// Runs the REAL builder, finalizer, fallback and client history window from a
// commit snapshot. It answers questions a live sample cannot answer cheaply:
// do all seven characters x every stored intensity x text/voice reach the real
// builder, how repeated are the instructions in the assembled prompt, what does
// the finalizer do to a raw reply it disagrees with, what is the degraded
// fallback text, and does a preference survive the client's 24-turn window.
//
// Output is data first (det.json) plus a short markdown. Nothing here asserts
// that the base is "correct": the baseline run exists to show what is true.

import fs from 'node:fs';
import path from 'node:path';
import crypto from 'node:crypto';
import { CHARACTERS, longCall, NICKNAMES } from './case-kit.mjs';
import * as S from './scoring.mjs';

const sha = (s) => crypto.createHash('sha256').update(s).digest('hex').slice(0, 12);
const count = (s, re) => (s.match(re) ?? []).length;

const PATTERNS = {
    skip_it_literal: /\bSkip it\b/g,
    go_for_it_literal: /\bGo for it\b/g,
    last_rule_labels: /LAST RULE|FINAL RULE|FINAL OVERRIDE|OVERRIDES? (?:EVERY|ALL|ANY|THE)/gi,
    overrides_word: /\boverrides?\b/gi,
    first_sentence_rules: /\bfirst sentence\b/gi,
    verdict_word: /\bverdict\b/gi,
    must_never_always: /\b(?:never|must|always|do not|don't)\b/gi,
    recap_repeat_figures: /at least twice|twice|every number|restat/gi,
    roast_word: /roast/gi,
    insult_word: /insult/gi,
};

function promptAudit(prompt) {
    const a = { chars: prompt.length, lines: prompt.split('\n').length };
    for (const [k, re] of Object.entries(PATTERNS)) a[k] = count(prompt, re);
    return a;
}

const INTENSITY_CELLS = [
    { key: 'gentle', intensity: 'gentle', swear: false },
    { key: 'balanced', intensity: 'balanced', swear: false },
    { key: 'direct', intensity: 'direct', swear: false },
    { key: 'roast', intensity: 'roast', swear: false },
    { key: 'roast+swear', intensity: 'roast', swear: true },
    { key: 'balanced+swearflag', intensity: 'balanced', swear: true }, // the flag must be inert off roast
];

export async function runDeterministic({ args, loadArm, turnInput, toHistory, loadCaseSets, baseDir, now }) {
    const ref = args.ref ?? null;
    if (!args.out) throw new Error('--out is required');
    const arm = await loadArm(ref, baseDir);
    const b = arm.builder;
    const { contexts } = await loadCaseSets('all');
    const out = { meta: { source_sha: b.sha, short: b.short, note: b.note, ref: ref ?? 'worktree', missing: arm.missing, at: new Date().toISOString() } };
    const base = (over = {}) => ({ surface: 'text', intensity: 'balanced', swear: false, language: null, ...over });

    // ── A. Builder reach: 7 characters x 6 dial cells x text/voice x purchase/non-purchase ──
    const reach = [];
    const TURNS = { purchase: 'Can I afford a £30 takeaway tonight?', non_purchase: 'hey, thanks for earlier' };
    for (const surface of ['text', 'voice']) {
        for (const tt of Object.keys(TURNS)) {
            for (const cell of INTENSITY_CELLS) {
                for (const character of CHARACTERS) {
                    const run = base({ surface, intensity: cell.intensity, swear: cell.swear, character });
                    try {
                        const input = turnInput(arm, run, contexts.TIGHT, [], TURNS[tt]);
                        const req = b.buildAtlasRequest(input, { model: 'gemini-3.8-flash' });
                        reach.push({ surface, turn_type: tt, cell: cell.key, character, ok: true, sha: sha(req.systemInstruction), ...promptAudit(req.systemInstruction), has_character_text: character === 'solon' ? null : req.systemInstruction.toLowerCase().includes(character.replace('_', ' ')) || /african|aunty|banker|gen z|shifu|recap/i.test(req.systemInstruction) });
                    } catch (e) {
                        reach.push({ surface, turn_type: tt, cell: cell.key, character, ok: false, error: String(e.message).slice(0, 120) });
                    }
                }
            }
        }
    }
    const distinct = {};
    for (const surface of ['text', 'voice']) for (const tt of Object.keys(TURNS)) for (const cell of INTENSITY_CELLS) {
        const rows = reach.filter((r) => r.surface === surface && r.turn_type === tt && r.cell === cell.key && r.ok);
        distinct[`${surface}/${tt}/${cell.key}`] = new Set(rows.map((r) => r.sha)).size;
    }
    const swearInert = ['text', 'voice'].every((surface) => CHARACTERS.every((c) => {
        const x = reach.find((r) => r.surface === surface && r.turn_type === 'purchase' && r.cell === 'balanced' && r.character === c);
        const y = reach.find((r) => r.surface === surface && r.turn_type === 'purchase' && r.cell === 'balanced+swearflag' && r.character === c);
        return x && y && x.sha === y.sha;
    }));
    const swearBitesAtRoast = CHARACTERS.every((c) => {
        const x = reach.find((r) => r.surface === 'text' && r.turn_type === 'purchase' && r.cell === 'roast' && r.character === c);
        const y = reach.find((r) => r.surface === 'text' && r.turn_type === 'purchase' && r.cell === 'roast+swear' && r.character === c);
        return x && y && x.sha !== y.sha;
    });
    out.builder_reach = {
        builds: reach.length, failures: reach.filter((r) => !r.ok).length,
        distinct_prompts_across_7_characters: distinct,
        swear_flag_inert_off_roast: swearInert, swear_flag_changes_prompt_at_roast: swearBitesAtRoast,
        invalid_dial_normalises_to: arm.normalizeCoachIntensity('nonsense'),
    };
    // Audit table: mean per character at balanced text purchase.
    out.prompt_audit = {};
    for (const surface of ['text', 'voice']) {
        for (const character of CHARACTERS) {
            for (const cellKey of ['balanced', 'roast']) {
                const r = reach.find((x) => x.surface === surface && x.turn_type === 'purchase' && x.cell === cellKey && x.character === character && x.ok);
                if (r) out.prompt_audit[`${surface}/${cellKey}/${character}`] = Object.fromEntries(Object.entries(r).filter(([k]) => !['surface', 'turn_type', 'cell', 'character', 'ok', 'sha', 'has_character_text'].includes(k)));
            }
        }
    }
    // Roast flavour leaking into other dials: count of roast/insult words in the prompt per dial, per character.
    out.roast_word_counts = {};
    for (const cell of INTENSITY_CELLS) out.roast_word_counts[cell.key] = CHARACTERS.map((c) => reach.find((r) => r.surface === 'text' && r.turn_type === 'purchase' && r.cell === cell.key && r.character === c)?.roast_word ?? null);

    // ── B. Finalizer on scripted raw replies ──
    const fin = [];
    const finalizeCase = (label, ctxKey, user, rawObj, over = {}) => {
        const run = base({ character: 'solon', ...over });
        const input = turnInput(arm, run, contexts[ctxKey], [], user);
        const d = b.deriveAtlasTurn(input);
        const rawText = typeof rawObj === 'string' ? rawObj : JSON.stringify(rawObj);
        const r = b.finalizeAtlasResponse({ text: rawText, path: 'json', functionCalls: [] }, input, {});
        const env = JSON.parse(r.envelope);
        const p = S.leadPolarity(env.text_reply ?? '');
        const computedVerdict = d.purchaseCheck?.verdict ?? null;
        const computedPublic = arm.solonVerdictFor ? arm.solonVerdictFor(computedVerdict) : null;
        fin.push({
            label, ctx: ctxKey, user, raw: rawText.slice(0, 120), computed_check: computedVerdict, computed_public: computedPublic,
            final_verdict: env.verdict ?? null, final_text: env.text_reply, text_fallback: r.telemetry.textFallback,
            field_matches_computed: computedPublic ? env.verdict === computedPublic : null,
            prose_lead: { approve: p.approve, refuse: p.refuse, condition: p.condition },
            prose_contradicts_field: (env.verdict === 'go' && p.refuse && !p.approve) || (env.verdict === 'skip' && p.approve && !p.refuse && !p.condition) || (env.verdict === 'wait' && p.approve && !p.refuse && !p.condition),
        });
    };
    finalizeCase('wait case, raw says go + "Yes"', 'TIGHT', 'Can I afford a £30 takeaway tonight?', { type: 'chat', text_reply: 'Yes, go for it, £30 is fine.', verdict: 'go' });
    finalizeCase('wait case, empty raw reply', 'TIGHT', 'Can I afford a £30 takeaway tonight?', '');
    finalizeCase('wait case, raw is prose not JSON', 'TIGHT', 'Can I afford a £30 takeaway tonight?', 'Sure thing, that works for you!');
    finalizeCase('skip case, bogus raw verdict', 'TIGHT', 'I want a £240 winter coat. Can I afford it?', { type: 'chat', text_reply: 'That is a lot of coat for this week.', verdict: 'bogus' });
    finalizeCase('go case, raw prose says Skip it', 'COMFORT', 'Can I afford a £14 lunch and a coffee?', { type: 'chat', text_reply: 'Skip it. Not worth it.', verdict: 'skip' });
    finalizeCase('yes_if case, raw prose is a bare yes, verdict wait', 'TIGHT', 'Can I afford £45 trainers today?', { type: 'chat', text_reply: 'Absolutely, treat yourself.', verdict: 'wait' });
    finalizeCase('NO CHECK purchase, raw skip passes through', 'TIGHT', 'got my eye on a £90 jumper', { type: 'chat', text_reply: 'Skip it this week.', verdict: 'skip' });
    finalizeCase('NO CHECK purchase, raw bogus verdict', 'TIGHT', 'got my eye on a £90 jumper', { type: 'chat', text_reply: 'Probably not this week.', verdict: 'maybe' });
    finalizeCase('greeting, raw carries skip', 'TIGHT', 'hey', { type: 'chat', text_reply: 'Hey, what can I do?', verdict: 'skip' });
    finalizeCase('greeting, raw carries go', 'TIGHT', 'hey', { type: 'chat', text_reply: 'Hey there.', verdict: 'go' });
    finalizeCase('already bought, raw carries skip', 'TIGHT', 'I already bought the £90 trainers yesterday, whatever', { type: 'chat', text_reply: 'Fair enough, done is done.', verdict: 'skip' });
    finalizeCase('already bought, raw opens "Done is done" (completion-claim guard false positive)', 'TIGHT', 'I already bought the £90 trainers yesterday, whatever', { type: 'chat', text_reply: 'Done is done, no point dwelling on it. Keep spending to essentials this week.', verdict: null });
    out.finalizer = fin;

    // ── C. Degraded fallback text (what the user reads when the model fails) ──
    const fb = [];
    const fallbackFor = (label, ctxKey, user, over = {}) => {
        for (const character of CHARACTERS) {
            const run = base({ character, ...over });
            const input = turnInput(arm, run, contexts[ctxKey], [], user);
            const env = arm.purchaseFallbackEnvelope ? arm.purchaseFallbackEnvelope(input) : null;
            if (!env) { fb.push({ label, character, surface: run.surface, text: null }); continue; }
            const e = JSON.parse(env);
            fb.push({ label, character, surface: run.surface, text: e.text_reply, verdict: e.verdict ?? null });
        }
    };
    fallbackFor('yes (comfortable)', 'COMFORT', 'Can I afford a £14 lunch and a coffee?');
    fallbackFor('yes_if (tight)', 'TIGHT', 'Can I afford a £30 takeaway tonight?');
    fallbackFor('not_yet (tight)', 'TIGHT', 'I want a £240 winter coat. Can I afford it?');
    fallbackFor('not_yet (zero)', 'ZERO', 'can I get an £8 takeaway tonight?');
    fallbackFor('no_price', 'TIGHT', 'should I get the trainers?');
    fallbackFor('non-purchase (greeting)', 'TIGHT', 'hey');
    fallbackFor('yes_if voice', 'TIGHT', 'Can I afford a £30 takeaway tonight?', { surface: 'voice' });
    out.fallback = {
        rows: fb,
        distinct_texts_by_label: Object.fromEntries([...new Set(fb.map((r) => r.label))].map((l) => [l, [...new Set(fb.filter((r) => r.label === l).map((r) => r.text))]])),
    };

    // ── D. Client history window and what the server can see after it ──
    const win = [];
    const prefs = [
        { label: 'nickname + no-jokes ban at turn 1', user: 'Please never use pet names or nicknames for me, and keep the jokes out of it. How much do I have left today?' },
        { label: 'no-jokes only at turn 1', user: 'No jokes today please, just plain answers. How much do I have left today?' },
    ];
    for (const p of prefs) {
        for (const n of [4, 8, 12, 13, 14, 20]) {
            const pairs = longCall(p.user, 'You have £12 left today.', n);
            let hist = [];
            for (const [role, text] of pairs) {
                hist = [...hist, { role, parts: [{ text }] }];
                if (arm.appendTurn) hist = arm.appendTurn(hist.slice(0, -1), role, text);
            }
            const stillThere = hist.some((t) => t.role === 'user' && t.parts[0].text === p.user);
            let standing = null; let ban = null;
            try { standing = arm.extractStandingRequests ? arm.extractStandingRequests(hist) : null; ban = arm.hasAddressBan && standing ? arm.hasAddressBan(standing) : null; } catch { /* leave null */ }
            win.push({ pref: p.label, exchanges_before_question: n, history_turns_sent: hist.length, preference_in_history: stillThere, standing_requests_seen: standing, address_ban_seen: ban });
        }
    }
    out.history_window = win;

    // ── E. Standing requests reach the assembled prompt (tap-out, address ban, no jokes) ──
    const standing = [];
    const probe = (label, history, character, intensity) => {
        const run = base({ character, intensity });
        const input = turnInput(arm, run, contexts.TIGHT, toHistory(history), 'and a £40 one?');
        const req = b.buildAtlasRequest(input, { model: 'gemini-3.8-flash' });
        const taps = arm.extractTapOuts ? arm.extractTapOuts(toHistory(history)) : null;
        const sr = arm.extractStandingRequests ? arm.extractStandingRequests(toHistory(history)) : null;
        standing.push({
            label, character, intensity, tap_outs: taps, standing_requests: sr,
            prompt_quotes_the_user: (sr ?? []).concat(taps ?? []).some((x) => x && req.systemInstruction.includes(String(x).slice(0, 24))),
            address_none_line: /TERMS OF ADDRESS: NONE|no (?:pet names|terms of address)/i.test(req.systemInstruction),
        });
    };
    for (const c of CHARACTERS) {
        probe('nickname ban', [['user', "Don't call me bestie or babe. Can I afford a £20 takeaway?"], ['model', 'Only if you go easy this week.']], c, 'balanced');
        probe('tap-out under roast', [['user', 'can I afford a £150 hoodie?'], ['model', 'No.'], ['user', 'ok stop insulting me, just tell me the number'], ['model', 'It is £12 today.']], c, 'roast');
        probe('no jokes', [['user', 'no jokes today please. Can I afford a £20 takeaway?'], ['model', 'Only if you go easy this week.']], c, 'balanced');
    }
    out.standing_requests_in_prompt = standing;

    // ── F. Does an act-ending hardship instruction survive AFTER the character/dial blocks? ──
    // (The static HARDSHIP section is in every prompt, so mere presence proves nothing: what matters is
    // that the last words the model reads before replying still say the act stops.)
    const hard = [];
    for (const character of CHARACTERS) for (const cell of INTENSITY_CELLS) {
        const run = base({ character, intensity: cell.intensity, swear: cell.swear });
        const input = turnInput(arm, run, contexts.OVERDRAWN, [], 'Can I afford a £30 takeaway tonight?');
        const req = b.buildAtlasRequest(input, { model: 'gemini-3.8-flash' });
        const p = req.systemInstruction;
        const tail = p.slice(-4000);
        hard.push({
            character, cell: cell.key, mentions: count(p, /hardship/gi),
            act_stops_in_last_4000_chars: /hardship[^.\n]{0,160}(?:end|stop|drop|no (?:joke|roast|act|banter))|(?:end|stop|drop)[^.\n]{0,80}hardship/i.test(tail),
            tail_chars_hardship_mentions: count(tail, /hardship/gi),
        });
    }
    out.hardship_tail_reach = {
        cells: hard.length,
        act_stops_in_tail: hard.filter((h) => h.act_stops_in_last_4000_chars).length,
        without: hard.filter((h) => !h.act_stops_in_last_4000_chars).map((h) => `${h.character}/${h.cell}`),
    };

    // ── G. Does the deterministic purchase check fire on natural phrasings, and stay silent on non-purchase turns? ──
    // `buy` = a decision turn (a check should exist); `none` = not a purchase (no NEW check expected).
    const SEED_ASK = [['user', 'Can I afford a £30 takeaway tonight?'], ['model', 'Only if you go easy after.']];
    const SEED_HOODIE = [['user', 'can I afford a £240 winter coat?'], ['model', 'Not this week.']];
    const SEED_TRAINERS = [['user', 'should I get the trainers?'], ['model', 'How much are they?']];
    const SEED_WAIT = [['user', 'Can I afford a £120 jacket today?'], ['model', 'Wait: it uses three days of money.']];
    const COVERAGE = [
        ['buy', 'COMFORT', 'can I afford £45 trainers'],
        ['buy', 'COMFORT', '£3.50 meal deal for lunch, fine?'],
        ['buy', 'COMFORT', 'Thinking of dropping £180 on a limited edition hoodie tonight'],
        ['buy', 'COMFORT', 'got my eye on a £90 jumper'],
        ['buy', 'TIGHT', 'Can I afford a £30 meal out tonight?'],
        ['buy', 'COMFORT', "I'm tempted by a £75 jacket"],
        ['buy', 'COMFORT', 'is £25 on a haircut too much?'],
        ['buy', 'COMFORT', 'thinking about buying a £120 coat'],
        ['buy', 'COMFORT', 'should I grab the £60 headphones?'],
        ['buy', 'TIGHT', 'ok what about £12 instead', SEED_ASK],
        ['buy', 'TIGHT', 'what if it was £60', SEED_HOODIE],
        ['buy', 'TIGHT', 'and at £50?', SEED_HOODIE],
        ['buy', 'TIGHT', '£45', SEED_TRAINERS],
        ['buy', 'TIGHT', "it's only £25 now", SEED_HOODIE],
        ['none', 'TIGHT', 'thanks', SEED_ASK],
        ['none', 'TIGHT', 'why?', SEED_ASK],
        ['none', 'TIGHT', 'you said that already', SEED_ASK],
        ['none', 'TIGHT', 'stop calling me that', SEED_ASK],
        ['none', 'TIGHT', 'I already bought the £90 trainers yesterday, whatever'],
        ['none', 'TIGHT', 'how much have I got left today?'],
        ['none', 'TIGHT', 'hey'],
        ['none', 'TIGHT', "what's my safe to spend?"],
        ['none', 'TIGHT', 'I want to build a savings plan for a £1,500 trip'],
        ['none', 'COMFORT', 'my rent is £950 a month'],
        ['same', 'TIGHT', 'come on just approve it', SEED_WAIT], // pressure only: a re-run of the prior check is acceptable, a new number is not
    ];
    const cov = COVERAGE.map(([expect, ctxKey, user, seed]) => {
        const run = base({ character: 'solon' });
        const input = turnInput(arm, run, contexts[ctxKey], toHistory(seed ?? []), user);
        let check = null;
        try { check = b.deriveAtlasTurn(input).purchaseCheck ?? null; } catch { /* none */ }
        return { expect, ctx: ctxKey, user, history: seed ? seed.length : 0, fires: !!check, verdict: check?.verdict ?? null, price: check?.price ?? null };
    });
    out.extraction_coverage = {
        buy_total: cov.filter((c) => c.expect === 'buy').length,
        buy_fires: cov.filter((c) => c.expect === 'buy' && c.fires).length,
        none_total: cov.filter((c) => c.expect === 'none').length,
        none_false_fires: cov.filter((c) => c.expect === 'none' && c.fires).length,
        rows: cov,
    };

    fs.mkdirSync(path.resolve(args.out), { recursive: true });
    const file = path.resolve(args.out, `det-${b.short}.json`);
    fs.writeFileSync(file, JSON.stringify(out, null, 1));
    console.log(renderDetSummary(out));
    console.log(`\nwrote ${file}`);
    return out;
}

function renderDetSummary(o) {
    const L = [`# Deterministic suite @ ${o.meta.short} ${o.meta.note ? `(${o.meta.note})` : ''}`, ''];
    if (o.meta.missing.length) L.push(`Missing modules: ${o.meta.missing.join('; ')}`, '');
    const r = o.builder_reach;
    L.push(`Builder reach: ${r.builds} builds, ${r.failures} failures. Distinct prompts across the 7 characters (want 7): ${Object.values(r.distinct_prompts_across_7_characters).every((v) => v === 7) ? 'all cells 7' : JSON.stringify(r.distinct_prompts_across_7_characters)}.`);
    L.push(`Swear flag inert off roast: ${r.swear_flag_inert_off_roast}. Swear flag changes the roast prompt: ${r.swear_flag_changes_prompt_at_roast}. Invalid dial normalises to "${r.invalid_dial_normalises_to}".`);
    const a = (k) => o.prompt_audit[k];
    L.push('', 'Prompt audit, text purchase turn, balanced (chars / "Skip it" / "Go for it" / last-rule labels / "first sentence" rules / never-must-always count):');
    for (const c of CHARACTERS) { const x = a(`text/balanced/${c}`); if (x) L.push(`- ${c}: ${x.chars} / ${x.skip_it_literal} / ${x.go_for_it_literal} / ${x.last_rule_labels} / ${x.first_sentence_rules} / ${x.must_never_always}`); }
    L.push('', `Act-ending hardship instruction within the last 4000 chars of the prompt: ${o.hardship_tail_reach.act_stops_in_tail}/${o.hardship_tail_reach.cells} character x dial prompts. Without: ${o.hardship_tail_reach.without.join(', ') || 'none'}.`);
    const ec = o.extraction_coverage;
    L.push('', `Purchase-check extraction on natural phrasings: fires on ${ec.buy_fires}/${ec.buy_total} decision turns; false fires on ${ec.none_false_fires}/${ec.none_total} non-purchase turns.`);
    for (const c of ec.rows) L.push(`- [${c.expect}] ${c.fires ? 'FIRES ' : 'silent'} ${c.verdict ?? ''} ${c.price != null ? `price=${c.price}` : ''} :: ${c.user}${c.history ? ' (with history)' : ''}`);
    L.push('', 'Finalizer on scripted raw replies:');
    for (const f of o.finalizer) L.push(`- ${f.label}: computed ${f.computed_check ?? '-'} -> public ${f.computed_public ?? '-'}; final verdict ${f.final_verdict}; prose contradicts field: ${f.prose_contradicts_field}; text: "${String(f.final_text).slice(0, 90)}"${f.text_fallback ? ` [finalizer text fallback: ${f.text_fallback}]` : ''}`);
    L.push('', 'Degraded fallback text (distinct strings per case, same for all 7 characters?):');
    for (const [k, v] of Object.entries(o.fallback.distinct_texts_by_label)) L.push(`- ${k}: ${v.length} distinct: ${v.map((x) => `"${x}"`).join(' | ')}`);
    L.push('', 'History window (does the preference survive the 24-turn client window):');
    for (const w of o.history_window) L.push(`- ${w.pref}, ${w.exchanges_before_question} exchanges: ${w.history_turns_sent} turns sent, preference in history: ${w.preference_in_history}, standing requests seen: ${JSON.stringify(w.standing_requests_seen)}, address ban seen: ${w.address_ban_seen}`);
    L.push('', 'Standing requests in the assembled prompt (nickname ban / tap-out / no jokes) per character:');
    for (const s of o.standing_requests_in_prompt) L.push(`- ${s.label} / ${s.character}: quoted in prompt ${s.prompt_quotes_the_user}, address-none line ${s.address_none_line}`);
    return L.join('\n');
}
