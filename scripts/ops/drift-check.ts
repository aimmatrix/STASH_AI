// Does the repository still describe production? Compares a saved snapshot of
// the live Supabase project with supabase/migrations and supabase/functions,
// by name AND version, and exits non-zero on drift the baseline does not accept.
//
// OFFLINE and read-only: it never talks to Supabase. The owner's main session
// captures the snapshot (scripts/ops/sql/drift-inputs.sql + list_edge_functions);
// see docs/ops/migration-drift-2026-10.md for the full run book.
//
//   node scripts/ops/drift-check.ts --input /path/to/drift-inputs.json
//   node scripts/ops/drift-check.ts --migrations migs.json --functions fns.json
//   node scripts/ops/drift-check.ts --input snap.json --write-baseline   # accept today's state
//
// Needs Node >= 22.18 (runs .ts directly). Run from the repo root, or pass --repo.
//
// Exit codes: 0 no new drift | 1 new drift | 2 bad/stale/implausible input.
//
// Flags: --baseline <file> (default scripts/ops/drift-baseline.json), --repo <dir>,
//   --allow-pending   new LOCAL-only migrations are warnings (a migration PR that is not applied yet),
//   --max-age-hours N snapshot older than N hours is refused (default 24, 0 = off),
//   --json            machine-readable report.
// Never run `supabase db push` to "fix" drift: see docs/ops/migration-drift-2026-10.md.

import { existsSync, mkdirSync, readdirSync, readFileSync, writeFileSync } from 'node:fs';
import { dirname, join, resolve } from 'node:path';
import {
    assertPlausibleCapture,
    buildBaseline,
    compare,
    formatReport,
    normalizeFunctions,
    normalizeInputs,
    normalizeMigrations,
    parseConfigVerifyJwt,
    parseMigrationFile,
} from './driftCheckLib.ts';
import type { Baseline, DriftInputs, RepoState } from './driftCheckLib.ts';

declare const process: {
    argv: string[];
    cwd(): string;
    exit(code: number): never;
    stdout: { write(s: string): void };
    stderr: { write(s: string): void };
};

function arg(name: string): string | undefined {
    const argv = process.argv.slice(2);
    const i = argv.findIndex((a) => a === name || a.startsWith(`${name}=`));
    if (i < 0) return undefined;
    return argv[i].includes('=') ? argv[i].slice(name.length + 1) : argv[i + 1];
}
const flag = (name: string) => process.argv.slice(2).includes(name);

function fail(message: string): never {
    process.stderr.write(`drift-check: ${message}\n`);
    process.exit(2);
}

function readJson(path: string): unknown {
    if (!existsSync(path)) fail(`${path} does not exist`);
    try {
        return JSON.parse(readFileSync(path, 'utf8'));
    } catch (e) {
        return fail(`${path} is not valid JSON: ${(e as Error).message}`);
    }
}

function readRepo(root: string): RepoState {
    const migrationsDir = join(root, 'supabase', 'migrations');
    const functionsDir = join(root, 'supabase', 'functions');
    if (!existsSync(migrationsDir) || !existsSync(functionsDir)) fail(`${root} has no supabase/migrations or supabase/functions`);
    const migrations = readdirSync(migrationsDir)
        .filter((f: string) => f.toLowerCase().endsWith('.sql'))
        .sort()
        .map(parseMigrationFile);
    const functionDirs = readdirSync(functionsDir, { withFileTypes: true })
        .filter((d: { isDirectory(): boolean; name: string }) => d.isDirectory() && !d.name.startsWith('_'))
        .filter((d: { name: string }) => existsSync(join(functionsDir, d.name, 'index.ts')))
        .map((d: { name: string }) => d.name)
        .sort();
    const configPath = join(root, 'supabase', 'config.toml');
    const configVerifyJwt = existsSync(configPath) ? parseConfigVerifyJwt(readFileSync(configPath, 'utf8')) : {};
    return { migrations, functionDirs, configVerifyJwt };
}

function loadInputs(): DriftInputs {
    const combined = arg('--input');
    const migs = arg('--migrations');
    const fns = arg('--functions');
    if (combined) return normalizeInputs(readJson(combined));
    if (migs && fns) {
        const m = readJson(migs);
        const f = readJson(fns);
        const pick = (raw: unknown, key: string) => {
            const o = Array.isArray(raw) && raw.length === 1 && raw[0] && typeof raw[0] === 'object' ? raw[0] : raw;
            return o && !Array.isArray(o) && typeof o === 'object' && key in (o as object) ? (o as Record<string, unknown>)[key] : raw;
        };
        return { migrations: normalizeMigrations(pick(m, 'migrations')), functions: normalizeFunctions(pick(f, 'functions')) };
    }
    return fail('give --input <file>, or both --migrations <file> and --functions <file>');
}

function main(): void {
    const root = resolve(arg('--repo') ?? process.cwd());
    const baselinePath = resolve(root, arg('--baseline') ?? 'scripts/ops/drift-baseline.json');
    let inputs: DriftInputs;
    try {
        inputs = loadInputs();
    } catch (e) {
        return fail((e as Error).message);
    }
    const repo = readRepo(root);
    const previous = existsSync(baselinePath) ? (readJson(baselinePath) as Baseline) : null;

    const maxAge = Number(arg('--max-age-hours') ?? 24);
    if (maxAge > 0 && !flag('--write-baseline')) {
        const at = inputs.captured_at ? Date.parse(inputs.captured_at) : NaN;
        if (Number.isNaN(at)) fail('snapshot has no valid captured_at: capture it with scripts/ops/sql/drift-inputs.sql, or pass --max-age-hours=0');
        const ageH = (Date.now() - at) / 3_600_000;
        if (ageH > maxAge) fail(`snapshot is ${ageH.toFixed(1)}h old (limit ${maxAge}h): capture it again`);
        if (ageH < -0.1) fail('snapshot captured_at is in the future');
    }

    if (flag('--write-baseline')) {
        try {
            assertPlausibleCapture(inputs, null);
        } catch (e) {
            return fail((e as Error).message);
        }
        const next = buildBaseline(inputs, repo, previous);
        mkdirSync(dirname(baselinePath), { recursive: true });
        writeFileSync(baselinePath, `${JSON.stringify(next, null, 2)}\n`);
        process.stdout.write(
            `wrote ${baselinePath}: ${next.migrations.remote_only.length} remote-only, ${next.migrations.local_only.length} local-only, ${Object.keys(next.functions).length} functions. Review the diff before committing: every line is drift you are accepting.\n`,
        );
        return;
    }

    if (!previous) fail(`no baseline at ${baselinePath}: create one with --write-baseline after reviewing the drift`);
    try {
        assertPlausibleCapture(inputs, previous);
    } catch (e) {
        return fail((e as Error).message);
    }

    const report = compare(inputs, repo, previous, { allowPending: flag('--allow-pending') });
    process.stdout.write(flag('--json') ? `${JSON.stringify(report, null, 2)}\n` : `${formatReport(report)}\n`);
    process.exit(report.new_drift.length ? 1 : 0);
}

main();
