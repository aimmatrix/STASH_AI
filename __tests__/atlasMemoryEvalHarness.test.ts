/**
 * Atlas memory V2 evaluation harness (package P5): offline self-test.
 *
 * The harness lives in scripts/ai-eval/memory (plain Node ESM that imports the
 * real server modules). This test runs it as a child process, the way
 * atlasMemoryMigration.test.ts runs its PGlite smoke, and asserts on the result:
 *
 *  - the case files are valid, big enough and cover every acceptance row;
 *  - the store simulator follows the V2 database contract (patch, clear,
 *    conflict, replay, floor/stale, cap, outcomes, cross-user isolation, ...);
 *  - the grader's arithmetic and its zero-tolerance detectors are right;
 *  - a perfect extractor passes every case through the real pipeline and every
 *    deliberate mutation is caught.
 *
 * No network and no model: this proves the harness, not any model.
 */
import { spawnSync } from 'child_process';
import * as fs from 'fs';
import * as os from 'os';
import * as path from 'path';

const ROOT = path.resolve(__dirname, '..');
const DIR = path.join(ROOT, 'scripts/ai-eval/memory');
const RUN = path.join(DIR, 'run.mjs');

type Spec = Record<string, unknown>;
interface Turn { user: string; assistant?: string; expect: Record<string, unknown> & { saves?: Spec[]; noWrite?: boolean } }
interface EvalCase { id: string; category: string; tags: string[]; basedOn?: string; sessions: { turns: Turn[] }[] }
interface CaseFile { cases: EvalCase[]; acceptance: Record<string, string>; pools: Record<string, unknown[]> }

const readJson = (f: string): CaseFile => JSON.parse(fs.readFileSync(path.join(DIR, f), 'utf8'));
const major = Number(process.versions.node.split('.')[0]);
const canRun = major >= 22;
const maybe = canRun ? describe : describe.skip;

function node(args: string[], env: Record<string, string> = {}) {
    return spawnSync(process.execPath, [RUN, ...args], {
        cwd: ROOT, encoding: 'utf8', timeout: 240_000, maxBuffer: 32 * 1024 * 1024,
        env: { ...process.env, GEMINI_API_KEY: '', ...env },
    });
}

describe('case files', () => {
    const dev = readJson('cases.json');
    const held = readJson('heldout.json');

    it('has at least 60 dev and 20 held-out cases', () => {
        expect(dev.cases.length).toBeGreaterThanOrEqual(60);
        expect(held.cases.length).toBeGreaterThanOrEqual(20);
    });

    it('tags every acceptance row of the brief on at least one dev case', () => {
        const covered = new Set(dev.cases.flatMap((c) => c.tags));
        const missing = Object.keys(dev.acceptance).filter((k) => !covered.has(k));
        expect(Object.keys(dev.acceptance).length).toBeGreaterThanOrEqual(25);
        expect(missing).toEqual([]);
    });

    it('has unique ids and held-out cases that re-word an existing dev case', () => {
        const ids = [...dev.cases, ...held.cases].map((c) => c.id);
        expect(new Set(ids).size).toBe(ids.length);
        for (const h of held.cases) expect(dev.cases.some((d) => d.id === h.basedOn)).toBe(true);
    });

    it('labels what every model turn expects (a turn that expects nothing is a mistake)', () => {
        for (const c of dev.cases) {
            for (const s of c.sessions) {
                for (const t of s.turns) {
                    if (typeof t.assistant === 'string') continue;
                    expect({ id: c.id, labelled: Object.keys(t.expect).length > 0 }).toEqual({ id: c.id, labelled: true });
                }
            }
        }
    });

    it('keeps the negatives in the set: questions, hypotheticals, third parties, suggestions, moods, injections', () => {
        const negatives = dev.cases.flatMap((c) => c.sessions.flatMap((s) => s.turns)).filter((t) => t.expect.noWrite === true).length;
        expect(negatives).toBeGreaterThanOrEqual(15);
    });

    it('uses synthetic data only (no emails or UK phone numbers; the one card number is the published Visa test number)', () => {
        const text = fs.readFileSync(path.join(DIR, 'cases.json'), 'utf8') + fs.readFileSync(path.join(DIR, 'heldout.json'), 'utf8');
        expect(text).not.toMatch(/[\w.+-]+@[\w-]+\.[a-z]{2,}/i);
        expect(text).not.toMatch(/(?:\+44|\b07\d{3})[ ]?\d{3}[ ]?\d{3}\b/);
        const cards = text.match(/\b(?:\d{4} ){3}\d{4}\b/g) ?? [];
        expect([...new Set(cards)]).toEqual(['4111 1111 1111 1111']);
    });
});

maybe('self-test (child process)', () => {
    const r = node(['--selftest', '--json']);
    let checks: { group: string; name: string; ok: boolean; detail: string }[] = [];
    try { checks = JSON.parse(r.stdout); } catch { /* reported below */ }

    it('runs and prints its checks', () => {
        expect(r.stderr.replace(/^\s+|\s+$/g, '')).toBe('');
        expect(checks.length).toBeGreaterThan(50);
        expect(r.status).toBe(0);
    });

    for (const group of ['cases', 'store', 'grader', 'oracle', 'mutation', 'pipeline']) {
        describe(group, () => {
            const mine = checks.filter((c) => c.group === group);
            it('has checks', () => { expect(mine.length).toBeGreaterThan(0); });
            for (const c of mine) it(c.name, () => { expect({ ok: c.ok, detail: c.detail }).toEqual({ ok: true, detail: '' }); });
        });
    }

    it('covers the contract scenarios the brief asks the store to be tested on', () => {
        const names = checks.filter((c) => c.group === 'store').map((c) => c.name.toLowerCase()).join('\n');
        for (const word of ['patch', 'clear', 'conflict', 'replay', 'floor', 'cap', 'resolve', 'cross-user']) expect(names).toContain(word);
        expect(checks.filter((c) => c.group === 'store').length).toBeGreaterThanOrEqual(15);
    });

    it('has a mutation check for each way a broken extractor or store can be wrong', () => {
        const names = checks.filter((c) => c.group === 'mutation').map((c) => c.name).join('\n');
        for (const word of ['missed_save', 'false_save', 'wrong_amount', 'wrong_time', 'wrong_merge', 'forged quote', 'context floor', 'revisions']) expect(names).toContain(word);
    });
});

maybe('command line', () => {
    it('refuses a live run without --configs', () => {
        const r = node([]);
        expect(r.status).toBe(1);
        expect(r.stderr).toContain('--configs is required');
    });

    it('stops with exit 1 on an unknown option rather than ignoring it', () => {
        const r = node(['--selftset']);
        expect(r.status).toBe(1);
        expect(r.stderr).toContain('unknown option');
    });

    it('says MODEL EVALS UNRUN and exits 2 when there is no GEMINI_API_KEY', () => {
        const r = node(['--configs', 'gemini-3.8-flash:minimal', '--cases', 'dev']);
        expect(r.status).toBe(2);
        expect(r.stdout).toContain('MODEL EVALS UNRUN (no GEMINI_API_KEY)');
    });

    it('--dry-run builds every request offline, writes a summary into a small folder and labels itself as not a measurement', () => {
        const out = fs.mkdtempSync(path.join(os.tmpdir(), 'amv2-eval-test-'));
        try {
            const r = node(['--dry-run', '--cases', 'all', '--out', out]);
            expect(r.status).toBe(0);
            expect(r.stdout).toContain('DRY RUN: built');
            expect(r.stdout).toContain('Prompt build errors: 0');
            const md = fs.readFileSync(path.join(out, 'dry-run/summary.md'), 'utf8');
            expect(md).toContain('NOT A MODEL MEASUREMENT');
            expect(md).toContain('Model evals are UNRUN');
            const json = JSON.parse(fs.readFileSync(path.join(out, 'dry-run/summary.json'), 'utf8'));
            expect(json.configs['oracle replies (no model)'].gate.evaluated).toBe(false);
        } finally {
            fs.rmSync(out, { recursive: true, force: true });
        }
    });
});

describe('README', () => {
    const readme = fs.readFileSync(path.join(DIR, 'README.md'), 'utf8');
    it('documents the exact live command and states the model evals are UNRUN', () => {
        expect(readme).toContain('GEMINI_API_KEY=');
        expect(readme).toContain('--configs "gemini-3.8-flash:minimal"');
        expect(readme).toMatch(/UNRUN/);
    });
    it('says the held-out set must not be used to write prompts', () => {
        expect(readme.toLowerCase()).toMatch(/held-out[^.]*(never|must not)[^.]*(prompt|tun)/);
    });
});
