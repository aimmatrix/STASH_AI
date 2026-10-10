/**
 * scripts/ops/driftCheckLib.ts compares a saved snapshot of production with the
 * repo by name AND version. Fixtures only: no network, no real project data.
 * The CLI test runs scripts/ops/drift-check.ts on a temp repo and only runs on
 * a Node that can execute .ts directly (>= 22.18).
 */
import { spawnSync } from 'child_process';
import { mkdirSync, mkdtempSync, writeFileSync } from 'fs';
import { tmpdir } from 'os';
import { join } from 'path';
import {
    assertPlausibleCapture,
    buildBaseline,
    compare,
    formatReport,
    normalizeInputs,
    normalizeName,
    parseConfigVerifyJwt,
    parseMigrationFile,
} from '../scripts/ops/driftCheckLib.ts';
import type { Baseline, DriftInputs, RepoState } from '../scripts/ops/driftCheckLib.ts';

const inputs = (): DriftInputs => ({
    captured_at: '2026-10-10T14:45:00Z',
    migrations: [
        { version: '20260101000000', name: 'alpha' },
        { version: '20260102103015', name: 'beta' }, // repo file carries another timestamp
        { version: '20260103000000', name: '20260103000000_gamma' }, // name with timestamp prefix
    ],
    functions: [
        { slug: 'fn-a', version: 3, status: 'ACTIVE', verify_jwt: true },
        { slug: 'fn-b', version: 7, status: 'ACTIVE', verify_jwt: false },
    ],
});

const repo = (): RepoState => ({
    migrations: [
        parseMigrationFile('20260101000000_alpha.sql'),
        parseMigrationFile('20260102000000_beta.sql'),
        parseMigrationFile('20260103000000_gamma.sql'),
        parseMigrationFile('legacy_unversioned.sql'),
    ],
    functionDirs: ['fn-a', 'fn-b'],
    configVerifyJwt: { 'fn-a': true, 'fn-b': false },
});

/** Baseline = today's accepted state. */
const baseline = (): Baseline => buildBaseline(inputs(), repo(), null);

const kinds = (r: ReturnType<typeof compare>) => r.new_drift.map((i) => `${i.kind}:${i.key}`);

describe('parsing', () => {
    it('splits version and name, and leaves unversioned files unversioned', () => {
        expect(parseMigrationFile('20260101000000_alpha_beta.sql')).toEqual({
            file: '20260101000000_alpha_beta.sql',
            version: '20260101000000',
            name: 'alpha_beta',
        });
        expect(parseMigrationFile('create_waitlist.sql').version).toBeNull();
        expect(parseMigrationFile('1234_short.sql').version).toBeNull();
    });

    it('strips a leading timestamp so production names that carry one still match', () => {
        expect(normalizeName('20260728120000_income_mode')).toBe('income_mode');
        expect(normalizeName('Income_Mode')).toBe('income_mode');
    });

    it('reads verify_jwt per function table and ignores comments and other tables', () => {
        const toml = [
            '[api]',
            'verify_jwt = true',
            '# [functions.commented]',
            '[functions.fn-a]',
            'enabled = true',
            'verify_jwt = false # inline',
            '[functions.fn-b]',
            'enabled = true',
            '[auth]',
            'verify_jwt = true',
        ].join('\n');
        expect(parseConfigVerifyJwt(toml)).toEqual({ 'fn-a': false });
    });
});

describe('input shapes', () => {
    const combined = { captured_at: '2026-10-10T00:00:00Z', migrations: inputs().migrations, functions: inputs().functions };

    it('accepts the combined object, the one-row SQL result and a JSON-string result', () => {
        expect(normalizeInputs(combined).migrations).toHaveLength(3);
        expect(normalizeInputs([{ inputs: combined }]).functions).toHaveLength(2);
        expect(normalizeInputs({ inputs: JSON.stringify(combined) }).functions).toHaveLength(2);
    });

    it('accepts list_edge_functions rows with name instead of slug and a string version', () => {
        const r = normalizeInputs({ ...combined, functions: [{ name: 'x', version: '4', status: 'ACTIVE' }] });
        expect(r.functions).toEqual([{ slug: 'x', version: 4, status: 'ACTIVE', verify_jwt: undefined }]);
    });

    it('rejects malformed rows instead of guessing', () => {
        expect(() => normalizeInputs({ migrations: [{ version: '2026', name: 'x' }], functions: [] })).toThrow(/14-digit/);
        expect(() => normalizeInputs({ migrations: [], functions: [{ slug: 'x' }] })).toThrow(/numeric/);
        expect(() => normalizeInputs({ functions: [] })).toThrow(/migrations must be an array/);
    });
});

describe('compare', () => {
    it('reports nothing when production equals the baselined repo', () => {
        const r = compare(inputs(), repo(), baseline());
        expect(r.new_drift).toEqual([]);
        expect(r.resolved).toEqual([]);
        expect(r.counts.remote_only).toBe(1); // beta: same name, other timestamp: accepted by the baseline
        expect(r.counts.local_only).toBe(2); // beta (repo timestamp) + legacy
        expect(formatReport(r)).toContain('NO NEW DRIFT');
    });

    it('flags a migration applied in production with no repo file', () => {
        const i = inputs();
        i.migrations.push({ version: '20261010120000', name: 'hotfix_applied_via_mcp' });
        expect(kinds(compare(i, repo(), baseline()))).toEqual(['migration_remote_only:20261010120000 hotfix_applied_via_mcp']);
    });

    it('flags a new repo migration that production has not got, unless pending is allowed', () => {
        const r = repo();
        r.migrations.push(parseMigrationFile('20261011000000_new_thing.sql'));
        expect(kinds(compare(inputs(), r, baseline()))).toEqual(['migration_local_only:20261011000000_new_thing.sql']);
        const lenient = compare(inputs(), r, baseline(), { allowPending: true });
        expect(lenient.new_drift).toEqual([]);
        expect(lenient.pending.map((p) => p.key)).toEqual(['20261011000000_new_thing.sql']);
    });

    it('flags the same version carrying a different name', () => {
        const r = repo();
        r.migrations[0] = parseMigrationFile('20260101000000_renamed.sql');
        const out = kinds(compare(inputs(), r, baseline()));
        expect(out).toContain('migration_name_mismatch:20260101000000 alpha');
    });

    it('treats a production name with a timestamp prefix as the same name', () => {
        expect(kinds(compare(inputs(), repo(), baseline())).some((k) => k.includes('gamma'))).toBe(false);
    });

    it('flags a function deployed again since the baseline (version moved)', () => {
        const i = inputs();
        i.functions[0].version = 4;
        expect(kinds(compare(i, repo(), baseline()))).toEqual(['function_version_moved:fn-a']);
    });

    it('flags a function the baseline has never seen, and a missing source for it', () => {
        const i = inputs();
        i.functions.push({ slug: 'fn-new', version: 1, status: 'ACTIVE', verify_jwt: true });
        expect(kinds(compare(i, repo(), baseline())).sort()).toEqual([
            'function_new:fn-new',
            'function_source_missing:fn-new',
            'function_verify_jwt:fn-new', // live true, config.toml silent: the next plain deploy is unchecked
        ]);
    });

    it('flags source that is not deployed', () => {
        const r = repo();
        r.functionDirs.push('fn-orphan');
        expect(kinds(compare(inputs(), r, baseline()))).toEqual(['function_undeployed:fn-orphan']);
    });

    it('flags verify_jwt that disagrees with, or is missing from, config.toml', () => {
        const r1 = repo();
        r1.configVerifyJwt['fn-b'] = true;
        expect(kinds(compare(inputs(), r1, baseline()))).toEqual(['function_verify_jwt:fn-b']);
    });

    it('does not accept undeclared verify_jwt unless the baseline says so', () => {
        const r = repo();
        delete r.configVerifyJwt['fn-b'];
        const out = compare(inputs(), r, baseline()); // baseline built while config.toml still declared it
        expect(out.new_drift.map((i) => i.kind)).toEqual(['function_verify_jwt']);
        expect(out.new_drift[0].detail).toMatch(/does not declare it/);
    });

    it('flags a function that is not ACTIVE', () => {
        const i = inputs();
        i.functions[1].status = 'REMOVED';
        expect(kinds(compare(i, repo(), baseline()))).toEqual(['function_not_active:fn-b']);
    });

    it('lists baseline entries that no longer apply, without failing', () => {
        const b = baseline();
        const r = repo();
        r.migrations = r.migrations.filter((m) => m.name !== 'legacy_unversioned');
        const out = compare(inputs(), r, b);
        expect(out.new_drift).toEqual([]);
        expect(out.resolved).toContain('migration local_only: legacy_unversioned.sql');
    });

    it('carries known divergence notes into the report every run', () => {
        const b = baseline();
        b.known_divergence = { 'fn-a': 'deployed from an unmerged branch' };
        const out = compare(inputs(), repo(), b);
        expect(out.known_divergence).toEqual([{ slug: 'fn-a', note: 'deployed from an unmerged branch' }]);
        expect(formatReport(out)).toContain('known divergence');
    });
});

describe('baseline', () => {
    it('keeps notes and known divergence when re-baselining after a deploy', () => {
        const first = baseline();
        first.functions['fn-a'].note = 'owner note';
        first.known_divergence = { 'fn-a': 'x' };
        const i = inputs();
        i.functions[0].version = 9;
        const next = buildBaseline(i, repo(), first);
        expect(next.functions['fn-a']).toEqual({ version: 9, note: 'owner note' });
        expect(next.known_divergence).toEqual({ 'fn-a': 'x' });
        expect(compare(i, repo(), next).new_drift).toEqual([]);
    });
});

describe('assertPlausibleCapture', () => {
    it('refuses empty or truncated captures so they cannot read as "no drift"', () => {
        const b = baseline();
        expect(() => assertPlausibleCapture({ ...inputs(), migrations: [] }, b)).toThrow(/0 migrations/);
        expect(() => assertPlausibleCapture({ ...inputs(), functions: [] }, b)).toThrow(/0 functions/);
        const truncated = inputs();
        truncated.functions = [truncated.functions[0]];
        expect(() => assertPlausibleCapture(truncated, b)).toThrow(/truncated/);
        const fewMigs = inputs();
        fewMigs.migrations = fewMigs.migrations.slice(0, 2); // baseline was captured with 3
        expect(() => assertPlausibleCapture(fewMigs, b)).toThrow(/truncated/);
        const dup = inputs();
        dup.functions.push({ ...dup.functions[0] });
        expect(() => assertPlausibleCapture(dup, null)).toThrow(/twice/);
        expect(() => assertPlausibleCapture(inputs(), b)).not.toThrow();
    });
});

const [major, minor] = process.versions.node.split('.').map(Number);
const nodeRunsTs = major > 22 || (major === 22 && minor >= 18);

(nodeRunsTs ? describe : describe.skip)('drift-check CLI on a temp repo', () => {
    const script = join(__dirname, '../scripts/ops/drift-check.ts');
    const root = mkdtempSync(join(tmpdir(), 'drift-check-'));
    const write = (rel: string, body: string) => {
        mkdirSync(join(root, rel, '..'), { recursive: true });
        writeFileSync(join(root, rel), body);
    };
    write('supabase/migrations/20260101000000_alpha.sql', '-- a');
    write('supabase/functions/fn-a/index.ts', '// a');
    write('supabase/functions/_shared/x.ts', '// shared');
    write('supabase/config.toml', '[functions.fn-a]\nverify_jwt = true\n');
    const snapshot = (over: Partial<DriftInputs> = {}) => {
        const body = JSON.stringify({
            captured_at: new Date().toISOString(),
            migrations: [{ version: '20260101000000', name: 'alpha' }],
            functions: [{ slug: 'fn-a', version: 1, status: 'ACTIVE', verify_jwt: true }],
            ...over,
        });
        write('snap.json', body);
        return join(root, 'snap.json');
    };
    const run = (...args: string[]) =>
        spawnSync(process.execPath, ['--disable-warning=MODULE_TYPELESS_PACKAGE_JSON', script, '--repo', root, ...args], {
            encoding: 'utf8',
        });

    it('exits 2 without a baseline, 0 after --write-baseline, 1 on new drift, 2 on a stale snapshot', () => {
        expect(run('--input', snapshot()).status).toBe(2);
        expect(run('--input', snapshot(), '--write-baseline').status).toBe(0);
        const clean = run('--input', snapshot());
        expect(clean.status).toBe(0);
        expect(clean.stdout).toContain('NO NEW DRIFT');

        const drift = run('--input', snapshot({ functions: [{ slug: 'fn-a', version: 2, status: 'ACTIVE', verify_jwt: true } as never] }));
        expect(drift.status).toBe(1);
        expect(drift.stdout).toContain('function_version_moved');

        const stale = run('--input', snapshot({ captured_at: '2020-01-01T00:00:00Z' }));
        expect(stale.status).toBe(2);
        expect(stale.stderr).toContain('old');
    });
});
