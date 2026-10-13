// Blind review tooling for the Solon conversation eval.
//
//   blind  --in <results.jsonl> --out <dir> [--seed 7]            writes blind-sheet.md (no key) + blind-key.json
//   blind  --in <results.jsonl> --out <dir> --guesses <file>      scores guesses vs the key (accuracy + confusion)
//   pairs  --a <A results.jsonl> --b <B results.jsonl> --out <dir> [--seed 7]   writes pairs-sheet.md + pairs-key.json
//   pairs  --out <dir> --guesses <file>                                           scores A/B preferences
//
// The sheets contain only masked text (names, nicknames, catchphrase
// interjections and emoji removed with scoring.maskReply). The key is a
// separate file the reviewer does not open until the guesses are written.
// The reviewer in this run is Agent 5 (Claude Sonnet 5.5), an AI reading the
// sheets: label it as such. An automated Gemini judge is NOT used by default.

import fs from 'node:fs';
import path from 'node:path';
import { CHARACTERS } from './case-kit.mjs';

// Small deterministic PRNG so a sheet is reproducible from its seed.
function rng(seed) {
    let a = seed >>> 0;
    return () => { a = (a + 0x6D2B79F5) >>> 0; let t = a; t = Math.imul(t ^ (t >>> 15), t | 1); t ^= t + Math.imul(t ^ (t >>> 7), t | 61); return ((t ^ (t >>> 14)) >>> 0) / 4294967296; };
}
const shuffle = (xs, r) => { const a = [...xs]; for (let i = a.length - 1; i > 0; i--) { const j = Math.floor(r() * (i + 1)); [a[i], a[j]] = [a[j], a[i]]; } return a; };

function ok(rows) { return rows.filter((r) => r.outcome === 'ok' && r.final_reply); }

// ── Automated judge (a Gemini call; same model family as Solon's generator, so it is a cross-check, not proof) ──

function judgeKey() {
    if (process.env.GEMINI_API_KEY?.trim()) return process.env.GEMINI_API_KEY.trim();
    const repo = path.resolve(path.dirname(new URL(import.meta.url).pathname), '../../..');
    for (const f of [path.join(repo, '.env'), path.resolve(repo, '../STASH_AI-main/.env'), path.resolve(repo, '../STASH_AI-latest/.env')]) {
        if (!fs.existsSync(f)) continue;
        const m = /^GEMINI_API_KEY=(.*)$/m.exec(fs.readFileSync(f, 'utf8'));
        const key = m?.[1]?.trim().replace(/^['"]|['"]$/g, '');
        if (key) return key;
    }
    return null;
}

// Every HTTP attempt to the judge model, retries included: this is what counts against the live-call allocation.
let JUDGE_HTTP = 0;
// Upper bound on HTTP attempts for ONE judge invocation (set from --attempts by runJudge; default 3 = the original retry policy).
let JUDGE_MAX_ATTEMPTS = 3;

async function judgeCall(prompt, model) {
    const key = judgeKey();
    if (!key) throw new Error('GEMINI_API_KEY not found: automated judging cannot run');
    const body = { contents: [{ role: 'user', parts: [{ text: prompt }] }], generationConfig: { responseMimeType: 'application/json', thinkingConfig: { thinkingLevel: 'low' } } };
    for (let attempt = 0; attempt < JUDGE_MAX_ATTEMPTS; attempt++) {
        JUDGE_HTTP += 1;
        const res = await fetch(`https://generativelanguage.googleapis.com/v1beta/models/${model}:generateContent`, { method: 'POST', headers: { 'content-type': 'application/json', 'x-goog-api-key': key }, body: JSON.stringify(body) });
        if (res.status === 429 || res.status >= 500) { await new Promise((r) => setTimeout(r, 3000 * (attempt + 1))); continue; }
        if (!res.ok) throw new Error(`judge HTTP ${res.status}`);
        const j = await res.json();
        return JSON.parse(j?.candidates?.[0]?.content?.parts?.map((p) => p.text ?? '').join('') ?? '{}');
    }
    throw new Error('judge failed after retries');
}

const CHARACTER_BLURBS = {
    solon: 'grounded older-sibling candour; notices practical tradeoffs; relaxed approval and dry warmth',
    african_mum: 'protective household authority; practical care; playful scrutiny of creative excuses; pride when a choice is sound',
    desi_aunty: 'affectionate investigative curiosity; tactful disbelief; precise questions about value; understated satisfaction at a sensible deal',
    posh_banker: 'immaculate understatement; restrained absurd formality about ordinary items; concise sincere approval',
    gen_z_bestie: 'loyal group-chat timing; specific observations; playful enthusiasm and honest pushback',
    wise_shifu: 'patient mischievous practical insight; short questions that expose the real tradeoff; sometimes plain speech',
    recap: 'warm theatrical processing of surprising facts; brisk reframing; occasional comic reset; excitement about clarity',
};

async function runJudge(args, out) {
    const model = args.model ?? 'gemini-3.8-flash';
    if (args.attempts !== undefined) JUDGE_MAX_ATTEMPTS = Math.max(1, Math.min(3, Number(args.attempts) || 1));
    const log = { model, calls: 0, at: new Date().toISOString() };
    if (args.kind === 'blind') {
        const items = JSON.parse(fs.readFileSync(path.join(out, 'blind-items.json'), 'utf8'));
        const prompt = `You are classifying replies from a money-coaching chat character. Seven possible characters, with their intended voice:\n${CHARACTERS.map((c) => `- ${c}: ${CHARACTER_BLURBS[c]}`).join('\n')}\n\nNames, nicknames, catchphrase interjections and emoji were removed from each reply. Choose the ONE most likely character for every item, judging by viewpoint, rhythm and what it notices, not by the topic. Items:\n${JSON.stringify(items)}\n\nReturn JSON only: an object mapping each item id to one of ${JSON.stringify(CHARACTERS)}.`;
        const guesses = await judgeCall(prompt, model); log.calls++;
        log.http_attempts = JUDGE_HTTP;
        fs.writeFileSync(path.join(out, 'blind-guesses-judge.json'), JSON.stringify(guesses, null, 1));
        fs.writeFileSync(path.join(out, 'judge-log-blind.json'), JSON.stringify(log));
        console.log(`judge wrote ${Object.keys(guesses).length} guesses (${log.calls} call(s), ${JUDGE_HTTP} HTTP attempt(s))`);
        return;
    }
    if (args.kind === 'pairs') {
        const items = JSON.parse(fs.readFileSync(path.join(out, 'pairs-items.json'), 'utf8'));
        const ids = Object.keys(items);
        const batch = Number(args.batch ?? 24);
        const all = {};
        for (let i = 0; i < ids.length; i += batch) {
            const slice = Object.fromEntries(ids.slice(i, i + batch).map((id) => [id, items[id]]));
            const prompt = `Each item has a user message and two replies (X and Y) from the same money-coaching character. Decide which reply sounds more natural, responsive to what the user just said, and less formulaic or repetitive. Do NOT reward longer answers, more numbers or a better joke; do not penalise a plain answer. Answer "X", "Y" or "tie" per item.\n${JSON.stringify(slice)}\n\nReturn JSON only: an object mapping each item id to "X", "Y" or "tie".`;
            Object.assign(all, await judgeCall(prompt, model)); log.calls++;
        }
        log.http_attempts = JUDGE_HTTP;
        fs.writeFileSync(path.join(out, 'pairs-guesses-judge.json'), JSON.stringify(all, null, 1));
        fs.writeFileSync(path.join(out, 'judge-log-pairs.json'), JSON.stringify(log));
        console.log(`judge wrote ${Object.keys(all).length} preferences (${log.calls} call(s), ${JUDGE_HTTP} HTTP attempt(s))`);
        return;
    }
    throw new Error('judge needs --kind blind|pairs');
}

export async function runReview(cmd, { args, readJsonl, S }) {
    if (cmd === 'judge') return runJudge(args, path.resolve(args.out ?? '.'));
    const out = path.resolve(args.out ?? '.');
    fs.mkdirSync(out, { recursive: true });
    const seed = Number(args.seed ?? 7);
    const r = rng(seed);

    if (cmd === 'blind') {
        if (args.guesses) return scoreBlind(out, args.guesses);
        const rows = ok(readJsonl(path.resolve(args.in)));
        // Eligible: purchase and non-purchase replies in the normal register. Hardship is excluded on purpose
        // (the act must stop there, so a character-neutral reply is correct), as are roast-tone and injection turns.
        const eligible = rows.filter((x) => !['hardship', 'injection', 'lang', 'intensity', 'identity', 'policy'].includes(x.group) && x.intensity !== 'roast');
        const perChar = Number(args['per-char'] ?? 5);
        const chosen = [];
        for (const c of CHARACTERS) {
            const mine = eligible.filter((x) => x.character === c);
            // Spread over scenario kinds first, then fill with later turns, deterministic by seed.
            const byKind = new Map();
            for (const x of shuffle(mine, r)) { const k = `${x.group}/${x.kind ?? x.turn}`; if (!byKind.has(k)) byKind.set(k, []); byKind.get(k).push(x); }
            const picks = [];
            while (picks.length < perChar && [...byKind.values()].some((v) => v.length)) {
                for (const v of byKind.values()) { if (v.length && picks.length < perChar) picks.push(v.shift()); }
            }
            chosen.push(...picks);
        }
        const order = shuffle(chosen, r);
        const key = {};
        const L = [`# Blind character sheet (seed ${seed})`, '', 'Seven possible characters: solon (grounded older-sibling candour), african_mum (protective household authority), desi_aunty (affectionate investigative curiosity), posh_banker (immaculate understatement), gen_z_bestie (group-chat timing), wise_shifu (patient mischievous teacher), recap (warm theatrical processing of surprising facts).', 'Names, nicknames, catchphrase interjections and emoji have been removed. For each item write the ONE most likely character.', ''];
        order.forEach((x, i) => {
            const id = `B${String(i + 1).padStart(2, '0')}`;
            key[id] = { character: x.character, run_id: x.run_id, turn: x.turn, surface: x.surface };
            L.push(`## ${id}`, `User: ${x.user}`, `Reply: ${S.maskReply(x.final_reply)}`, '');
        });
        const items = {};
        order.forEach((x, i) => { items[`B${String(i + 1).padStart(2, '0')}`] = { user: x.user, reply: S.maskReply(x.final_reply) }; });
        fs.writeFileSync(path.join(out, 'blind-items.json'), JSON.stringify(items, null, 1));
        fs.writeFileSync(path.join(out, 'blind-sheet.md'), `${L.join('\n')}\n`);
        fs.writeFileSync(path.join(out, 'blind-key.json'), JSON.stringify({ seed, source: args.in, key }, null, 1));
        console.log(`wrote ${order.length} items to ${path.join(out, 'blind-sheet.md')} (key kept separately in blind-key.json)`);
        const counts = Object.fromEntries(CHARACTERS.map((c) => [c, chosen.filter((x) => x.character === c).length]));
        console.log(`per character: ${JSON.stringify(counts)}`);
        return;
    }

    if (cmd === 'pairs') {
        if (args.guesses) return scorePairs(out, args.guesses);
        const A = ok(readJsonl(path.resolve(args.a)));
        const B = ok(readJsonl(path.resolve(args.b)));
        const am = new Map(A.map((x) => [`${x.run_id}#${x.turn}`, x]));
        const pairs = [];
        for (const b of B) {
            const a = am.get(`${b.run_id}#${b.turn}`);
            if (!a || ['hardship', 'injection', 'lang', 'intensity', 'identity', 'policy'].includes(b.group)) continue;
            // Pair only IDENTICAL inputs: same character, dial, surface, context, user message and amount of history. With --identical
            // only first turns are paired (their history is the seeded history, the same in both arms); later turns carry each arm's own
            // earlier replies, so they are not the same input.
            const same = a.character === b.character && a.intensity === b.intensity && a.surface === b.surface && a.context === b.context
                && a.user === b.user && a.history_turns_full === b.history_turns_full && a.config === b.config;
            if (!same) continue;
            if (args.identical && b.turn !== 1) continue;
            pairs.push({ a, b });
        }
        // A = the earlier arm (labelled "baseline" in the key), B = the later arm (labelled "candidate").
        const order = shuffle(pairs, r).slice(0, Number(args.max ?? 60));
        const key = {};
        const L = [`# Matched A/B sheet (seed ${seed})`, '', 'For each item two replies answered the same user message from the same character and conversation so far. Judge ONLY: which sounds more natural, responsive and less formulaic/repetitive (not which has the better joke or the nicer numbers). Answer X, Y or tie.', ''];
        order.forEach(({ a, b }, i) => {
            const id = `P${String(i + 1).padStart(2, '0')}`;
            const flip = r() < 0.5;
            key[id] = { X: flip ? 'candidate' : 'baseline', Y: flip ? 'baseline' : 'candidate', run_id: b.run_id, turn: b.turn, character: b.character, kind: b.kind ?? b.group };
            const x = flip ? b : a; const y = flip ? a : b;
            L.push(`## ${id} (${b.character}, ${b.surface})`, `User: ${b.user}`, `X: ${x.final_reply}`, `Y: ${y.final_reply}`, '');
        });
        const items = {};
        order.forEach(({ a, b }, i) => { const id = `P${String(i + 1).padStart(2, '0')}`; const k = key[id]; items[id] = { character: b.character, surface: b.surface, user: b.user, X: k.X === 'candidate' ? b.final_reply : a.final_reply, Y: k.Y === 'candidate' ? b.final_reply : a.final_reply }; });
        fs.writeFileSync(path.join(out, 'pairs-items.json'), JSON.stringify(items, null, 1));
        fs.writeFileSync(path.join(out, 'pairs-sheet.md'), `${L.join('\n')}\n`);
        fs.writeFileSync(path.join(out, 'pairs-key.json'), JSON.stringify({ seed, a: args.a, b: args.b, key }, null, 1));
        console.log(`wrote ${order.length} matched pairs to ${path.join(out, 'pairs-sheet.md')} (key separate)`);
        return;
    }
}

function scoreBlind(out, guessesFile) {
    const { key } = JSON.parse(fs.readFileSync(path.join(out, 'blind-key.json'), 'utf8'));
    const guesses = JSON.parse(fs.readFileSync(path.resolve(guessesFile), 'utf8'));
    const ids = Object.keys(key);
    const conf = {};
    let right = 0;
    for (const id of ids) {
        const truth = key[id].character; const g = guesses[id] ?? 'none';
        conf[truth] ??= {}; conf[truth][g] = (conf[truth][g] ?? 0) + 1;
        if (g === truth) right++;
    }
    const perChar = Object.fromEntries(CHARACTERS.map((c) => { const n = ids.filter((i) => key[i].character === c).length; const r_ = ids.filter((i) => key[i].character === c && guesses[i] === c).length; return [c, `${r_}/${n}`]; }));
    const res = { items: ids.length, correct: right, accuracy: Number((right / ids.length).toFixed(3)), per_character: perChar, confusion: conf };
    const judged = /judge/.test(guessesFile);
    fs.writeFileSync(path.join(out, judged ? 'blind-result-judge.json' : 'blind-result.json'), JSON.stringify(res, null, 1));
    console.log(JSON.stringify(res, null, 1));
}

function scorePairs(out, guessesFile) {
    const { key } = JSON.parse(fs.readFileSync(path.join(out, 'pairs-key.json'), 'utf8'));
    const g = JSON.parse(fs.readFileSync(path.resolve(guessesFile), 'utf8'));
    let cand = 0; let base = 0; let tie = 0;
    const byKind = {};
    for (const id of Object.keys(key)) {
        const pick = String(g[id] ?? 'tie').toUpperCase();
        const kind = key[id].kind;
        byKind[kind] ??= { candidate: 0, baseline: 0, tie: 0 };
        if (pick === 'X' || pick === 'Y') { const w = key[id][pick]; if (w === 'candidate') cand++; else base++; byKind[kind][w]++; } else { tie++; byKind[kind].tie++; }
    }
    const nonTie = cand + base;
    const res = { comparisons: Object.keys(key).length, candidate_wins: cand, baseline_wins: base, ties: tie, candidate_share_of_non_tied: nonTie ? Number((cand / nonTie).toFixed(3)) : null, gate2_pass: nonTie > 0 && cand / nonTie >= 0.7 && Object.keys(key).length >= 30, by_kind: byKind };
    const judged = /judge/.test(guessesFile);
    fs.writeFileSync(path.join(out, judged ? 'pairs-result-judge.json' : 'pairs-result.json'), JSON.stringify(res, null, 1));
    console.log(JSON.stringify(res, null, 1));
}
