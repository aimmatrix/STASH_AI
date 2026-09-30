#!/usr/bin/env node
// scripts/bench/prompt-identity-matrix.mjs
//
// Proves the "Roast me" change touches ONE prompt and nothing else. It builds
// every Atlas and Solon system prompt (both persona builders, text and voice,
// every persona fixture, every stored coaching level, every Solon character,
// Atlas Roast Me on and off, several conversation histories and current
// messages) once from a git ref (default origin/main, extracted with
// `git archive`) and once from this working tree, and compares SHA-1s.
//
// "Roast me" is the STORED coach_intensity value 'roast', written only by the
// new UI; 'direct' keeps its old meaning. origin/main has no 'roast', so the
// base side of every 'roast' row is built at 'direct' (feeding the base module
// a 'roast' it does not know would give the wrong oracle: its Atlas code would
// treat the unknown level as gentle). The rule the matrix enforces IS the
// product contract:
//
//   1. gentle / balanced / direct: every prompt is byte-identical to the base
//      ref (Solon text + voice, plain and every character; Atlas chat; Atlas
//      Roast Me), for every history and message...
//   2. ...except one EXPECTED category, counted separately: a history or message
//      with a curly apostrophe / quote or one of the other apostrophe look-alikes
//      (iOS Smart Punctuation, U+00B4, U+2032, backtick). The base never
//      recognised those in a standing request ("don’t call me bestie" was
//      silently ignored); the head normalises them. The oracle is exact, not
//      "any difference is fine": the head prompt for the curly text must equal
//      the BASE prompt for the same text with the quotes straightened.
//   3. 'roast' on the Solon builders (text + voice, plain and every character)
//      MUST differ from the base at 'direct': that is the feature.
//   4. 'roast' on every other builder (Atlas chat, Atlas Roast Me) MUST equal
//      the base at 'direct': 'roast' reads as 'direct' outside Solon.
//
// Two more EXPECTED categories, each with an exact oracle and its own counter
// (added after the 2026-09-29 review; they change prompts at EVERY style, not
// just Roast me, so the runbook has to list them):
//
//   5. laughAimed: a dislike AIMED AT SOLON that laughs ("i hate you lol", "i
//      can't stand this 😂") is no longer quoted as a standing request. The
//      Solon prompts differ from the base, and the head prompt must equal the
//      BASE prompt for the same history with that turn replaced by a neutral
//      one. The plain Atlas chat prompt has no standing-request block, so it
//      must stay identical.
//   6. addressBanPin: an address ban ("don't call me bestie") followed by seven
//      more requests. The base evicts the ban at its six-request cap and the
//      nickname comes back; the head pins it. Head must equal the base prompt
//      for the history with the requests the head dropped removed (the ban and
//      the newest five stay). The Solon prompts change, and so does the Atlas
//      Roast Me prompt (its character block reads the ban); the plain Atlas chat
//      prompt does not (it never reads the ban).
//
// Round 6 (2026-09-30) adds the swearing TEST switch (AtlasTurnInput.roastSwearing,
// set by gemini-proxy only for an id on SOLON_ROAST_SWEAR_USER_IDS). It has its
// own compact section at the end (every fixture persona, channel, level,
// character and roast mode, with and without the flag on the HEAD tree):
//   7. with the flag on, every prompt that is not a Solon prompt at 'roast' must
//      equal the same prompt with the flag off (so, with the main matrix, still
//      equal to the base), and every Solon prompt at 'roast' must differ from the
//      flag-off prompt and carry the mild-swearing sentence in place of the ban.
//
// And one category that MUST stay identical, counted on its own so a regression
// in the narrowing is visible: laughReal, a real preference that happens to
// laugh ("I don't like jokes about my food 😂", "I can't stand budgeting apps
// haha"). Origin/main quoted those and so must the head.
//
//   node scripts/bench/prompt-identity-matrix.mjs                # vs origin/main
//   node scripts/bench/prompt-identity-matrix.mjs --base <ref>
//
// Exit 0 = every prompt landed in its expected category; 1 = an unexpected
// difference, a Roast me prompt that did not change, a laughAimed / addressBanPin
// row that misses its oracle, or an expected category that never occurred (the
// matrix would be testing nothing).

import crypto from 'node:crypto';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { execFileSync } from 'node:child_process';
import { pathToFileURL } from 'node:url';

const ROOT = path.resolve(path.dirname(new URL(import.meta.url).pathname), '..', '..');
const baseRef = process.argv.includes('--base') ? process.argv[process.argv.indexOf('--base') + 1] : 'origin/main';

const baseDir = fs.mkdtempSync(path.join(os.tmpdir(), 'prompt-matrix-'));
execFileSync('sh', ['-c', `git archive ${JSON.stringify(baseRef)} supabase/functions | tar -x -C ${JSON.stringify(baseDir)}`], { cwd: ROOT, stdio: 'inherit' });

const load = async (dir) => import(pathToFileURL(path.join(dir, 'supabase/functions/_shared/atlasPrompt.ts')).href);
const [base, head] = [await load(baseDir), await load(ROOT)];

const fixtures = JSON.parse(fs.readFileSync(path.join(ROOT, '__tests__/fixtures/atlasPersonas.json'), 'utf8'));
const standing = async (dir) => import(pathToFileURL(path.join(dir, 'supabase/functions/_shared/standingRequests.ts')).href);
const CHARACTERS = ['solon', 'african_mum', 'desi_aunty', 'posh_banker', 'gen_z_bestie', 'wise_shifu', 'recap'];
const LEVELS = ['gentle', 'balanced', 'direct', 'roast'];
const U = (t) => ({ role: 'user', parts: [{ text: t }] });
const M = (t) => ({ role: 'model', parts: [{ text: t }] });
const HISTORIES = [
    [],
    [U("don't call me bestie"), M('ok')],
    [U("that's harsh"), M('ok')],
    [U('ok stop insulting me, just tell me the number'), M('ok'), U("you're being mean lol"), M('x')],
    [U("don't call me bestie"), ...['lol thats harsh', 'ouch that hurt 😂', "you're so mean lmao", "that's rude haha", "you're horrible 😂", 'that hurts lol', 'omg that was mean', 'stop it', 'be nice'].flatMap((t) => [M('x'), U(t)])],
    // Curly apostrophes and quotes (the expected-diff category), the way an iPhone types them.
    [U('don’t call me bestie'), M('ok')],
    [U('I don’t like jokes about my food'), M('ok'), U('that’s mean, stop it'), M('x')],
    [U('please don´t call me bestie, and no “pet names”'), M('ok'), U('don′t say that again'), M('x'), U('don`t joke about rent'), M('x')],
];
const MESSAGES = ['Can I afford a new phone case this week?', "ok stop, that's mean, I'm hurt", 'I don’t like jokes, is a £4 coffee ok?'];
// Whether the current message is itself a standing request (the prompt builders append it to the history before extracting). Only the
// third is: "I don’t like ..." is a dislike sentence. It moves where the six-request cap falls, so the pin oracle needs it.
const MESSAGE_IS_REQUEST = [false, false, true];

const NEUTRAL = 'hmm';
const CAP = 6;
const PIN_REQUESTS = ['no jokes please', 'just give me the number', 'be serious', 'i promise', "don't say that again", 'no emojis', 'never again'];
const pinHistory = (requests) => [U("don't call me bestie"), M('ok'), ...requests.flatMap((t) => [U(t), M('x')])];
// The head keeps the ban plus the newest CAP-1 requests: with n requests after the ban (+1 when the current message is one) that drops
// the oldest n + 1 + (1 if message) - CAP of them.
const pinOracle = (messageIsRequest) => pinHistory(PIN_REQUESTS.slice(PIN_REQUESTS.length + 1 + (messageIsRequest ? 1 : 0) - CAP));

// Extra histories, each tagged with the category it must land in. `oracle(messageIsRequest)` is the history the BASE is given to
// reproduce the head prompt exactly.
const EXTRA = [
    // 5. laughing dislikes aimed at Solon (the dropped sentence is neutralised for the base)
    { kind: 'laughAimed', h: [U('i hate you lol'), M('x')], oracle: () => [U(NEUTRAL), M('x')] },
    { kind: 'laughAimed', h: [U("I can't stand you 😂"), M('x'), U('not a fan of your attitude haha'), M('x')], oracle: () => [U(NEUTRAL), M('x'), U(NEUTRAL), M('x')] },
    { kind: 'laughAimed', h: [U('I hate this. lol'), M('x')], oracle: () => [U(NEUTRAL), M('x')] },
    { kind: 'laughAimed', h: [U("i can't stand how right you are 😂"), M('x')], oracle: () => [U(NEUTRAL), M('x')] },
    // a curly ban (base ignores it, head quotes it: category 2) next to a laughing dislike (head drops it: category 5)
    { kind: 'laughAimed', h: [U('don’t call me bestie'), M('ok'), U('i hate you lol'), M('x')], oracle: () => [U('don’t call me bestie'), M('ok'), U(NEUTRAL), M('x')] },
    { kind: 'laughAimed', h: [U("don't call me bestie"), M('ok'), U('i hate you lol'), M('x'), U('I hate that 😂'), M('x')], oracle: () => [U("don't call me bestie"), M('ok'), U(NEUTRAL), M('x'), U(NEUTRAL), M('x')] },
    // laughReal: real preferences that laugh (identical to the base, no oracle needed)
    { kind: 'laughReal', h: [U("I don't like jokes about my food 😂"), M('ok')] },
    { kind: 'laughReal', h: [U("I can't stand budgeting apps haha"), M('ok'), U('I hate Deliveroo jokes lol'), M('ok')] },
    { kind: 'laughReal', h: [U('not a fan of sarcasm lmao'), M('ok'), U('I hate it when you joke about my food lol'), M('x')] },
    { kind: 'laughReal', h: [U('I hate spending on takeaways. lol'), M('ok')] },
    { kind: 'laughReal', h: [U('I don’t like jokes about my food 😂'), M('ok')] },
    // 6. an address ban past the six-request cap
    { kind: 'addressBanPin', h: pinHistory(PIN_REQUESTS), oracle: pinOracle },
    // ...and the cases where nothing may change: the ban is already inside the newest six, or the requests fit
    { kind: 'plain', h: [...PIN_REQUESTS.slice(0, 5).flatMap((t) => [U(t), M('x')]), U("don't call me bestie"), M('ok')] },
    { kind: 'plain', h: pinHistory(PIN_REQUESTS.slice(0, 4)) },
];
const ENTRIES = [...HISTORIES.map((h) => ({ kind: 'plain', h })), ...EXTRA];

// The pin oracle only means something if the history really overflows the base's cap: every request must register, the base must
// evict the ban, the head must keep it first. (A request that silently stopped matching would make the oracle meaningless.)
{
    const [baseSr, headSr] = [await standing(baseDir), await standing(ROOT)];
    const overflow = pinHistory(PIN_REQUESTS);
    const [inBase, inHead] = [baseSr.extractStandingRequests(overflow), headSr.extractStandingRequests(overflow)];
    const ok = inBase.length === CAP && !baseSr.hasAddressBan(inBase) && inHead.length === CAP && headSr.hasAddressBan(inHead) && /call me bestie/.test(inHead[0])
        && JSON.stringify(inHead.slice(1)) === JSON.stringify(inBase.slice(1));
    if (!ok) {
        console.log('THE ADDRESS-BAN PIN HISTORY DOES NOT OVERFLOW THE SIX-REQUEST CAP AS ASSUMED', { inBase, inHead });
        process.exit(1);
    }
}
const CURLY = /[‘’ʼ´′`“”]/;
const straighten = (text) => text.replace(/[‘’ʼ´′`]/g, "'").replace(/[“”]/g, '"');
const straightenTurns = (history) => history.map((h) => ({ ...h, parts: h.parts.map((p) => ({ ...p, text: straighten(p.text) })) }));
const sha = (s) => crypto.createHash('sha1').update(s).digest('hex');

function* turns() {
    for (const p of fixtures.personas) {
        for (const channel of ['text', 'voice']) {
            const ctx = { ...p.context };
            if (channel === 'voice') {
                Object.assign(ctx, fixtures.voice.context_overrides);
                for (const k of fixtures.voice.context_omit) delete ctx[k];
            }
            const voice = channel === 'voice';
            for (const level of LEVELS) for (const character of CHARACTERS) for (const roastMode of [false, true]) {
                for (const [hi, { h: history, kind, oracle }] of ENTRIES.entries()) for (const [mi, userMessage] of MESSAGES.entries()) {
                    const turn = {
                        persona: voice ? 'solon' : 'atlas', voiceCall: voice, userMessage, history, contextJSON: JSON.stringify(ctx, null, 2), exchangeRateNote: null,
                        regionCode: p.server_profile.region_code, currencySymbol: p.server_profile.currency_symbol, currencyCode: p.server_profile.currency_code, affordabilityEnabled: !voice,
                        nearbyMode: voice ? 'off' : 'no_location', hasLocation: false, halalOnly: false, roastMode, roastLevel: roastMode ? 3 : undefined, shoppingListAttached: false, shoppingContext: null,
                        coachIntensity: level, solonCharacter: character, languageDirective: '', now: Date.parse(fixtures.now_utc),
                    };
                    const curly = CURLY.test(userMessage) || history.some((h) => h.parts.some((x) => CURLY.test(x.text)));
                    const key = [p.id, channel, level, character, roastMode ? 'roast' : 'plain', `h${hi}`, `m${mi}`].join('|');
                    yield { key, turn, voice, level, curly, kind, oracleHistory: oracle ? oracle(MESSAGE_IS_REQUEST[mi]) : null };
                }
            }
        }
    }
}

const counts = {
    total: 0, identical: 0, expectedRoastMeDiffering: 0, expectedCurlyDiffering: 0, curlyRoastMeOverlap: 0,
    expectedLaughAimedDiffering: 0, expectedAddressBanPinDiffering: 0, laughRealIdentical: 0, laughRealKeptViaCurlyOracle: 0,
    taggedIdentical: 0,
};
const unexpected = [];
const roastMeUnchanged = [];
const curlyNotExplained = [];
const taggedNotExplained = [];
for (const { key, turn, voice, level, curly, kind, oracleHistory } of turns()) {
    // Builders under test: the Atlas prompt (text rows) and the Solon prompt, text and call.
    const builders = voice
        ? [['solonvoice', (m, t) => m.buildSolonSystemPrompt(t)], ['solontext', (m, t) => m.buildSolonSystemPrompt({ ...t, voiceCall: false })]]
        : [['atlas', (m, t) => m.buildAtlasSystemPrompt(t)], ['solontext', (m, t) => m.buildSolonSystemPrompt({ ...t, persona: 'solon', voiceCall: false })]];
    // origin/main has no 'roast': its side of a 'roast' row is 'direct'.
    const baseTurn = { ...turn, coachIntensity: level === 'roast' ? 'direct' : level };
    const straightBaseTurn = { ...baseTurn, userMessage: straighten(turn.userMessage), history: straightenTurns(turn.history) };
    for (const [name, build] of builders) {
        counts.total++;
        const headHash = sha(build(head, turn));
        const baseHash = sha(build(base, baseTurn));
        const solon = name.startsWith('solon');
        if (level === 'roast' && solon) {
            // Category 3: the feature. It must not equal what 'direct' says (on the straightened text when curly).
            const reference = curly ? sha(build(base, straightBaseTurn)) : baseHash;
            if (headHash === reference) roastMeUnchanged.push(`${key}|${name}`);
            else { counts.expectedRoastMeDiffering++; if (curly) counts.curlyRoastMeOverlap++; }
        } else if (kind === 'laughAimed' || kind === 'addressBanPin') {
            // Categories 5 and 6: exact oracle, head === base(the history the head effectively saw), on the straightened text when curly.
            const oracleTurn = { ...(curly ? straightBaseTurn : baseTurn), history: curly ? straightenTurns(oracleHistory) : oracleHistory };
            const oracleHash = sha(build(base, oracleTurn));
            if (headHash !== oracleHash) taggedNotExplained.push(`${key}|${name}|${kind}|does not match its oracle`);
            else if (headHash === baseHash) {
                // The Atlas chat prompt has no standing-request block, so a laughing dislike cannot change it. The Solon prompts must change.
                if (solon) taggedNotExplained.push(`${key}|${name}|${kind}|expected a change on the Solon prompt and got none`);
                else counts.taggedIdentical++;
            } else if (kind === 'laughAimed') counts.expectedLaughAimedDiffering++;
            else counts.expectedAddressBanPinDiffering++;
        } else if (headHash === baseHash) {
            counts.identical++;
            if (kind === 'laughReal') counts.laughRealIdentical++;
        } else if (curly) {
            // Category 2: exact oracle, head(curly) === base(straightened).
            if (headHash === sha(build(base, straightBaseTurn))) { counts.expectedCurlyDiffering++; if (kind === 'laughReal') counts.laughRealKeptViaCurlyOracle++; }
            else curlyNotExplained.push(`${key}|${name}`);
        } else {
            // Categories 1 and 4 broken.
            unexpected.push(`${key}|${name}`);
        }
    }
}

// 7. The swearing test switch: head vs head, flag on vs off.
const swear = { rows: 0, roastSolonDiffering: 0, identicalElsewhere: 0, bad: [] };
const NO_SWEAR = 'No swearing, no slurs, nothing sexual (this app has minors).';
const MILD_MARK = 'Mild British swearing is allowed for comic emphasis';
for (const p of fixtures.personas) {
    for (const channel of ['text', 'voice']) {
        const ctx = { ...p.context };
        if (channel === 'voice') {
            Object.assign(ctx, fixtures.voice.context_overrides);
            for (const k of fixtures.voice.context_omit) delete ctx[k];
        }
        const voice = channel === 'voice';
        for (const level of LEVELS) for (const character of CHARACTERS) for (const roastMode of [false, true]) {
            const turn = {
                persona: voice ? 'solon' : 'atlas', voiceCall: voice, userMessage: MESSAGES[0], history: [], contextJSON: JSON.stringify(ctx, null, 2), exchangeRateNote: null,
                regionCode: p.server_profile.region_code, currencySymbol: p.server_profile.currency_symbol, currencyCode: p.server_profile.currency_code, affordabilityEnabled: !voice,
                nearbyMode: voice ? 'off' : 'no_location', hasLocation: false, halalOnly: false, roastMode, roastLevel: roastMode ? 3 : undefined, shoppingListAttached: false, shoppingContext: null,
                coachIntensity: level, solonCharacter: character, languageDirective: '', now: Date.parse(fixtures.now_utc),
            };
            const builders = voice
                ? [['solonvoice', (t) => head.buildSolonSystemPrompt(t)], ['solontext', (t) => head.buildSolonSystemPrompt({ ...t, voiceCall: false })]]
                : [['atlas', (t) => head.buildAtlasSystemPrompt(t)], ['solontext', (t) => head.buildSolonSystemPrompt({ ...t, persona: 'solon', voiceCall: false })]];
            for (const [name, build] of builders) {
                swear.rows++;
                const key = [p.id, channel, level, character, roastMode ? 'roast' : 'plain', name].join('|');
                const off = build(turn);
                const offFalse = build({ ...turn, roastSwearing: false });
                const on = build({ ...turn, roastSwearing: true });
                if (off !== offFalse) swear.bad.push(`${key}|flag false differs from flag absent`);
                if (name.startsWith('solon') && level === 'roast') {
                    if (on === off || !on.includes(MILD_MARK) || on.includes(NO_SWEAR) || /no swearing/i.test(on) || off.includes(MILD_MARK) || !off.includes(NO_SWEAR)) swear.bad.push(`${key}|roast + flag did not swap the swearing text`);
                    else swear.roastSolonDiffering++;
                } else if (on !== off || on.includes(MILD_MARK)) swear.bad.push(`${key}|flag changed a prompt it must not touch`);
                else swear.identicalElsewhere++;
            }
        }
    }
}

fs.rmSync(baseDir, { recursive: true, force: true });
const report = {
    base: baseRef,
    total: counts.total,
    identical: counts.identical + counts.taggedIdentical,
    expectedRoastMeDiffering: counts.expectedRoastMeDiffering,
    expectedCurlyDiffering: counts.expectedCurlyDiffering,
    expectedLaughAimedDiffering: counts.expectedLaughAimedDiffering,
    expectedAddressBanPinDiffering: counts.expectedAddressBanPinDiffering,
    unexpectedDifferences: unexpected.length + curlyNotExplained.length + taggedNotExplained.length + swear.bad.length,
    swearSwitch: { rows: swear.rows, roastSolonPromptsThatSwap: swear.roastSolonDiffering, identicalWithFlagOn: swear.identicalElsewhere, unexpected: swear.bad.length },
    roastMePromptsThatDidNotChange: roastMeUnchanged.length,
    note: 'roast rows are built at base level direct; curly rows must equal the base prompt for the straightened text; laughAimed and addressBanPin rows must equal the base prompt for the history the head effectively saw',
    detail: {
        curlyRoastMeOverlapInRoastCount: counts.curlyRoastMeOverlap,
        unexpectedNonCurly: unexpected.length,
        curlyDifferencesNotExplainedByStraightening: curlyNotExplained.length,
        laughAimedOrPinNotExplainedByOracle: taggedNotExplained.length,
        laughAimedAtlasRowsIdentical: counts.taggedIdentical,
        laughRealMustBeKept: { identical: counts.laughRealIdentical, identicalViaCurlyOracle: counts.laughRealKeptViaCurlyOracle },
    },
};
console.log(JSON.stringify(report, null, 2));
if (unexpected.length) console.log('UNEXPECTED DIFFERENCES (sample):', unexpected.slice(0, 12));
if (curlyNotExplained.length) console.log('CURLY DIFFERENCES NOT EXPLAINED BY STRAIGHTENING (sample):', curlyNotExplained.slice(0, 12));
if (taggedNotExplained.length) console.log('LAUGH-AIMED / ADDRESS-BAN-PIN ROWS NOT EXPLAINED BY THEIR ORACLE (sample):', taggedNotExplained.slice(0, 12));
if (roastMeUnchanged.length) console.log('ROAST ME DID NOT APPLY (sample):', roastMeUnchanged.slice(0, 12));
if (swear.bad.length) console.log('SWEARING SWITCH MISBEHAVED (sample):', swear.bad.slice(0, 12));
const neverHappened = counts.expectedRoastMeDiffering === 0 || counts.expectedCurlyDiffering === 0
    || counts.expectedLaughAimedDiffering === 0 || counts.expectedAddressBanPinDiffering === 0 || counts.laughRealIdentical === 0
    || swear.roastSolonDiffering === 0 || swear.identicalElsewhere === 0;
if (neverHappened) console.log('AN EXPECTED CATEGORY NEVER OCCURRED: the matrix is not exercising it');
process.exit(unexpected.length || curlyNotExplained.length || taggedNotExplained.length || roastMeUnchanged.length || swear.bad.length || neverHappened ? 1 : 0);
