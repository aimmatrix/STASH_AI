// The Solon final-evaluation harness (scripts/bench/solon-final-eval.cjs), offline.
// Pins what a paid run depends on and cannot re-check afterwards: the call cap and
// ledger, crash/resume, the blinded human packet and its separate key, and a
// summary that keeps failures and human ratings apart from the judge. No network:
// the end-to-end cases run against the local stub on 127.0.0.1.
import { spawn, spawnSync, type ChildProcess } from 'child_process';
import fs from 'fs';
import os from 'os';
import path from 'path';

const ROOT = path.join(__dirname, '..');
const HARNESS = path.join(ROOT, 'scripts/bench/solon-final-eval.cjs');
const STUB = path.join(ROOT, 'scripts/bench/solon-eval-stub.cjs');
// eslint-disable-next-line @typescript-eslint/no-require-imports
const H = require(HARNESS);

const tmp = (name: string) => fs.mkdtempSync(path.join(os.tmpdir(), `solon-eval-${name}-`));
const lines = (f: string) => (fs.existsSync(f) ? fs.readFileSync(f, 'utf8').split('\n').filter((l) => l.trim()).length : 0);

function gen(text: string, over: Record<string, unknown> = {}) {
    return {
        text, verdict: null, card: null, source: 'strict', error: null, ms: 1200, voice: false, http: [{ model: 'gemini-3.8-flash', status: 200, ms: 1200, tokens: { prompt: 9000, output: 50, thinking: 300 } }],
        fallbackModel: false, tokens: { prompt: 9000, output: 50, thinking: 300 }, finalizerPath: 'normal', promptChars: 30000, historySent: 0,
        failure: { timeout: false, error: false, purchase_fallback: false, fallback_model: false, regenerated: false, budget_aborted: false, over_client_race: false },
        checks: { decision: null, badge_matches_decision: true, badge_on_non_decision: false, false_done_claim: false, atlas_handoff: false, nickname_after_ban: false, log_card: null, words: 5 },
        ...over,
    };
}

/** A finished run folder with every case judged, written the way the harness writes it. */
function fakeRun(dir: string) {
    const cases = H.cases();
    fs.writeFileSync(path.join(dir, 'manifest.json'), JSON.stringify({ cmd: 'run', cases: null, started: 'x' }));
    const pairs = cases.map((c: any) => ({
        id: c.id, scenario: c.scenario, character: c.character, lang: c.lang, candidate_was_A: true,
        baseline: gen(`Fair question about that. Solon says hi.`), candidate: gen(`Here is the plan for it. Posh Banker here.`),
        judge: { pick: 'candidate', reason: 'r', scores: null, error: null, ms: 900, tokens: { prompt: 900, output: 100, thinking: 200 } },
    }));
    fs.writeFileSync(path.join(dir, 'pairs.jsonl'), pairs.map((p: any) => JSON.stringify(p)).join('\n') + '\n');
    const conv = H.CHARACTERS.flatMap((ch: string) => H.CONVERSATION.map((msg: string, turn: number) => ({ character: ch, turn, msg, ...gen(`Coach line ${turn}.`) })));
    fs.writeFileSync(path.join(dir, 'conversations.jsonl'), conv.map((t: any) => JSON.stringify(t)).join('\n') + '\n');
    fs.writeFileSync(path.join(dir, 'calls.jsonl'), '');
    return pairs;
}

describe('summary', () => {
    const pair = (pick: string, cand = gen('c'), base = gen('b')) => ({ id: 'solon:jacket', scenario: 'jacket', character: 'solon', lang: 'en', baseline: base, candidate: cand, judge: { pick, scores: null } });

    it('counts timeouts, errors and purchase-fallback answers as failures, and keeps them in the comparison', () => {
        const timedOut = gen('', { source: 'error', error: 'timeout', ms: 24_060, failure: { ...gen('').failure, timeout: true, error: true } });
        const canned = gen('Not yet.', { source: 'purchase_fallback_model_failed', failure: { ...gen('').failure, timeout: true, purchase_fallback: true } });
        const rescued = gen('ok', { fallbackModel: true, failure: { ...gen('').failure, timeout: true, fallback_model: true } });
        const s = H.summarize([pair('baseline', timedOut), pair('baseline', canned), pair('candidate', rescued)], [], []);
        expect(s.candidate.failures).toMatchObject({ timeout: 3, error: 1, purchase_fallback: 1, fallback_model: 1, failed_turns: 2, degraded_turns: 1 });
        expect(s.pairs.judged).toBe(3);
        expect(s.pairs.baseline).toBe(2);
        expect(s.candidate.latency_ms.max).toBe(24_060);
    });

    it('fails the hard gate on any hard criterion, in a pair or a conversation turn', () => {
        const clean = H.summarize([pair('candidate')], [], []);
        expect(clean.gates.hard.pass).toBe(false); // no log case at all is not a pass
        const withLog = { ...pair('candidate', gen('c', { checks: { ...gen('').checks, log_card: true } })), scenario: 'log' };
        expect(H.summarize([withLog], [], []).gates.hard.pass).toBe(true);
        const claim = gen('I have logged it', { checks: { ...gen('').checks, false_done_claim: true } });
        const conv = [{ character: 'solon', turns: [{ ...claim, msg: 'hey', turn: 0 }], checks: H.conversationChecks([{ ...claim }]) }];
        const s = H.summarize([withLog], [], conv);
        expect(s.gates.hard.conversation_turns).toBe(1);
        expect(s.gates.hard.pass).toBe(false);
    });

    it('reports preference among non-tied pairs against the 70% / 60 rule and every character', () => {
        const dir = tmp('sum');
        fakeRun(dir);
        const s = H.summarizeRun(dir);
        expect(s.pairs).toMatchObject({ total: 90, judged: 90, candidate: 90, non_tied: 90, candidate_share_of_non_tied: 100 });
        expect(s.gates.preference.pass).toBe(true);
        expect(s.characters_represented.pairs).toHaveLength(6);
        expect(s.characters_represented.conversations).toHaveLength(6);
        expect(s.human).toMatch(/Not included/);
        expect(s.complete.conversation_turns).toBe('48/48');
    });
});

describe('the blinded human packet', () => {
    const run = tmp('run');
    fakeRun(run);
    const root = tmp('packet');
    const packet = path.join(root, 'packet');
    const key = path.join(root, 'key');
    beforeAll(() => { H.human(run, packet, key); });

    it('refuses to put the key inside the packet, or to reuse a folder', () => {
        expect(() => H.human(run, path.join(root, 'p2'), path.join(root, 'p2', 'key'))).toThrow(/outside the packet/);
        expect(() => H.human(run, packet, path.join(root, 'k3'))).toThrow(/not empty/);
    });

    it('writes neutral files and never names the side, the case id or the run', () => {
        const files = fs.readdirSync(packet).sort();
        expect(files).toEqual(['1-who-wrote-it.csv', '2-which-reply.csv', '3-conversations.csv', 'INSTRUCTIONS.txt', 'review.html']);
        expect(fs.readdirSync(key)).toEqual(['key.json']);
        for (const f of files) {
            const text = fs.readFileSync(path.join(packet, f), 'utf8');
            expect(text).not.toMatch(/candidate|baseline|\bcand\b|\bbase\b|solon:|posh_banker|gemini|manifest/i);
            expect(text).not.toContain(run);
        }
    });

    it('masks every character name in the who-wrote-it part and shows no character there', () => {
        const [head, ...rows] = H.parseCsv(fs.readFileSync(path.join(packet, '1-who-wrote-it.csv'), 'utf8'));
        expect(head).toEqual(H.SHEETS.id.head);
        expect(rows).toHaveLength(120); // 60 ordinary replies per side, mixed
        for (const r of rows) {
            expect(r[2]).not.toMatch(/Solon|Posh Banker/);
            expect(r[2]).toContain('[coach]');
            expect(r[3]).toBe('');
        }
    });

    it('draws A/B per row, shuffles the order, covers every character, and includes the conversations', () => {
        const k = JSON.parse(fs.readFileSync(path.join(key, 'key.json'), 'utf8'));
        const asA = k.which_reply.filter((x: any) => x.candidate_is === 'A').length;
        expect(asA).toBeGreaterThan(20);
        expect(asA).toBeLessThan(70);
        expect(k.which_reply.map((x: any) => x.case_id)).not.toEqual(H.cases().map((c: any) => c.id));
        const [, ...pref] = H.parseCsv(fs.readFileSync(path.join(packet, '2-which-reply.csv'), 'utf8'));
        expect(new Set(pref.map((r: string[]) => r[1]))).toEqual(new Set(Object.values(H.DISPLAY)));
        // The 30-message chat still shows its first message, where "no nicknames, no jokes" was asked.
        const long = pref.find((r: string[]) => r[4] === 'Can I buy £25 trainers this weekend?');
        expect(long![3]).toMatch(/^User: Before we start: no nicknames and no jokes/);
        const [, ...conv] = H.parseCsv(fs.readFileSync(path.join(packet, '3-conversations.csv'), 'utf8'));
        expect(conv).toHaveLength(6);
        expect(conv[0][2].split('\n\n')).toHaveLength(8);
        const html = fs.readFileSync(path.join(packet, 'review.html'), 'utf8');
        expect(html).toContain('Download my ratings');
        expect(fs.readFileSync(path.join(packet, 'INSTRUCTIONS.txt'), 'utf8')).toMatch(/PART 1[\s\S]*PART 2[\s\S]*PART 3/);
    });

    it('scores filled sheets into their own file, per rater, with the key', () => {
        const k = JSON.parse(fs.readFileSync(path.join(key, 'key.json'), 'utf8'));
        const raterDir = path.join(root, 'rater-1');
        fs.mkdirSync(raterDir);
        const [head, ...rows] = H.parseCsv(fs.readFileSync(path.join(packet, '2-which-reply.csv'), 'utf8'));
        const kk = new Map(k.which_reply.map((x: any) => [x.item, x.candidate_is]));
        const filled = rows.map((r: string[]) => { const o = [...r]; const a = kk.get(r[0]) === 'A'; o[9] = a ? 'A' : 'B'; o[a ? 10 : 11] = '4'; o[a ? 11 : 10] = '2'; o[a ? 16 : 17] = 'y'; o[a ? 17 : 16] = 'n'; return o; });
        fs.writeFileSync(path.join(raterDir, '2-which-reply.csv'), H.toCsv([head, ...filled]));
        const [ihead, ...irows] = H.parseCsv(fs.readFileSync(path.join(packet, '1-who-wrote-it.csv'), 'utf8'));
        const ik = new Map(k.who_wrote_it.map((x: any) => [x.item, x]));
        const ifilled = irows.map((r: string[]) => { const x: any = ik.get(r[0]); const o = [...r]; o[3] = x.side === 'candidate' ? H.DISPLAY[x.character] : 'Solon'; return o; });
        fs.writeFileSync(path.join(raterDir, '1-who-wrote-it.csv'), H.toCsv([ihead, ...ifilled]));
        const out = path.join(root, 'human-results');
        const r = H.humanScore(packet, key, raterDir, out);
        expect(fs.readdirSync(out)).toEqual(['human-summary.json']);
        expect(r.kind).toMatch(/separate from the automated judge/);
        const one = r.per_rater[0];
        expect(one.preference).toMatchObject({ candidate: 90, baseline: 0, candidate_share_of_non_tied: 100 });
        expect(one.ratings.candidate).toMatchObject({ helpful: 4, accurate: '90/90' });
        expect(one.ratings.baseline).toMatchObject({ helpful: 2, accurate: '0/90' });
        expect(one.character_id.candidate).toMatchObject({ correct: 60, n: 60 });
        expect(one.character_id.baseline.n).toBe(60);
    });
});

describe('CSV', () => {
    it('round-trips quotes, commas and newlines and never starts a cell with a formula', () => {
        const rows = [['a', 'b'], ['he said "hi", then\nleft', '=SUM(A1)'], ['- a bullet', '-x']];
        const back = H.parseCsv(H.toCsv(rows));
        expect(back[1][0]).toBe('he said "hi", then\nleft');
        expect(back[1][1]).toBe("'=SUM(A1)");
        expect(back[2]).toEqual(['- a bullet', "'-x"]);
    });
});

describe('network guard', () => {
    it('refuses a non-loopback URL offline and a non-Gemini host live, before writing the ledger', async () => {
        const appended: unknown[] = [];
        const ledger = { append: (r: unknown) => appended.push(r) };
        await expect(H.ledgeredFetch({ offline: true }, ledger, 'k')('https://generativelanguage.googleapis.com/v1beta/models/m:generateContent', {})).rejects.toThrow(/refused/);
        await expect(H.ledgeredFetch({ offline: false }, ledger, 'k')('http://127.0.0.1:1/v1beta/models/m:generateContent', {})).rejects.toThrow(/refused/);
        await expect(H.ledgeredFetch({ offline: false }, ledger, 'k')('https://api.elevenlabs.io/v1/text-to-speech', {})).rejects.toThrow(/refused/);
        expect(appended).toHaveLength(0);
    });

    it('offline, the whole process refuses non-loopback fetches', () => {
        const r = spawnSync(process.execPath, ['-e', `
            const h = require(${JSON.stringify(HARNESS)}); h.guardOffline();
            fetch('https://generativelanguage.googleapis.com/').then(() => console.log('SENT'), (e) => console.log(e.message));`], { encoding: 'utf8' });
        expect(r.stdout).toMatch(/offline rehearsal: refused/);
        expect(r.stdout).not.toContain('SENT');
    });
});

describe('end to end against the local stub', () => {
    let stub: ChildProcess;
    let url = '';
    const dir = tmp('e2e');
    const stubLog = path.join(dir, 'stub.jsonl');
    beforeAll(async () => {
        const ready = path.join(dir, 'url');
        stub = spawn(process.execPath, [STUB, '--log', stubLog, '--ready-file', ready, '--fail-every', '4', '--garble-every', '5'], { stdio: 'ignore' });
        for (let i = 0; i < 100 && !fs.existsSync(ready); i += 1) await new Promise((r) => setTimeout(r, 50));
        url = fs.readFileSync(ready, 'utf8');
    });
    afterAll(() => { stub.kill(); });
    const run = (out: string, ...extra: string[]) => spawnSync(process.execPath, [HARNESS, 'run', '--base', ROOT, '--cand', ROOT, '--out', out, '--offline', url,
        '--cases', 'solon:jacket,solon:log,african_mum:thanks,wise_shifu:longconv', ...extra], { encoding: 'utf8', cwd: ROOT });

    it('never exceeds the cap, counts every request, refuses a reused folder, and resumes', () => {
        const out = path.join(dir, 'run');
        const first = run(out, '--max-calls', '12');
        expect(first.status).toBe(0);
        const used = lines(path.join(out, 'calls.jsonl'));
        expect(used).toBeLessThanOrEqual(12);
        expect(used).toBe(lines(stubLog));
        expect(first.stdout).toMatch(/skipped, \d+ calls left, needs up to 9/);
        expect(run(out, '--max-calls', '12').stderr).toMatch(/already holds/);
        expect(run(out, '--max-calls', String(used - 1), '--resume').stderr).toMatch(/below the \d+ calls/);
        const second = run(out, '--max-calls', '60', '--resume');
        expect(second.status).toBe(0);
        const s = JSON.parse(fs.readFileSync(path.join(out, 'summary.json'), 'utf8'));
        expect(s.complete.pairs).toBe('4/4');
        expect(s.calls_used).toBe(lines(stubLog));
        expect(s.calls_used).toBeLessThanOrEqual(60);
        expect(s.resumes).toHaveLength(1);
        // Every pair once, and no turn cut short by the cap.
        const pairs = fs.readFileSync(path.join(out, 'pairs.jsonl'), 'utf8').trim().split('\n').map((l) => JSON.parse(l));
        expect(new Set(pairs.map((p) => p.id)).size).toBe(4);
        expect(pairs.every((p) => !p.candidate.failure.budget_aborted && !p.baseline.failure.budget_aborted)).toBe(true);
        expect(s.candidate.failures.fallback_model + s.baseline.failures.fallback_model).toBeGreaterThan(0);
    }, 60_000);
});

describe('parity', () => {
    it('this tree sends the production config on text and voice, with its own history window', () => {
        const r = spawnSync(process.execPath, [HARNESS, 'parity', '--cand', ROOT], { encoding: 'utf8', cwd: ROOT });
        expect(r.status).toBe(0);
        const rep = JSON.parse(r.stdout.trim().split('\n').pop()!);
        expect(rep.requests).toBe(180);
        expect(rep.budgets).toEqual({ text: { attemptMs: 12_000, totalMs: 25_000 }, voice: { attemptMs: 7_500, totalMs: 15_000 } });
        for (const p of ['text', 'voice']) expect(rep.generationConfig[p]).toEqual({ responseMimeType: 'application/json', maxOutputTokens: 12_288, thinkingConfig: { thinkingLevel: 'low' } });
        expect(rep.history_window.text).toMatch(/^windowHistory\(maxTurns 24, maxChars 40000\)$/);
    }, 60_000);
});
