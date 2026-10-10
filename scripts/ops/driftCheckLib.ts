// Pure logic for scripts/ops/drift-check.ts: compares a saved snapshot of
// production (migration rows + deployed edge functions) with the repository,
// by NAME AND VERSION, and reports only drift the committed baseline does not
// already accept. No I/O here so it can be unit-tested on fixtures
// (__tests__/driftCheck.test.ts). Keep it erasable-TypeScript only (no enums,
// namespaces or parameter properties) so Node >= 22.18 can run the CLI directly.
//
// Background: docs/ops/migration-drift-2026-10.md.

export type RemoteMigration = { version: string; name: string };
export type DeployedFunction = {
    slug: string;
    version: number;
    status?: string;
    verify_jwt?: boolean;
};
export type DriftInputs = {
    captured_at?: string;
    project_ref?: string;
    migrations: RemoteMigration[];
    functions: DeployedFunction[];
};

export type LocalMigration = { file: string; version: string | null; name: string };
export type RepoState = {
    migrations: LocalMigration[];
    /** supabase/functions/<dir> entries that hold an index.ts (excludes `_shared`). */
    functionDirs: string[];
    /** `[functions.<slug>] verify_jwt = ...` from supabase/config.toml. Undeclared = absent. */
    configVerifyJwt: Record<string, boolean>;
};

export type Baseline = {
    captured_at: string;
    note?: string;
    /** Row counts at capture; a later snapshot with fewer migrations is truncated, not "less drift". */
    captured_counts?: { migrations: number; functions: number };
    migrations: {
        /** `<version> <name>`: applied in production, no local file with that version. */
        remote_only: string[];
        /** file names with no production row of the same version (unversioned legacy files included). */
        local_only: string[];
    };
    /** Last reconciled deployed version per slug. A deploy since then = drift until re-baselined. */
    functions: Record<string, { version: number; note?: string }>;
    accepted: {
        /** deployed with no supabase/functions/<slug>/index.ts */
        source_missing: string[];
        /** source dir with no deployment */
        undeployed: string[];
        /** deployed verify_jwt differs from supabase/config.toml, or config.toml does not declare it */
        verify_jwt: string[];
    };
    /** Known cases where the deployed code is NOT what the repo holds. Shown every run, never failing. */
    known_divergence: Record<string, string>;
};

export type DriftKind =
    | 'migration_remote_only'
    | 'migration_local_only'
    | 'migration_name_mismatch'
    | 'function_new'
    | 'function_version_moved'
    | 'function_source_missing'
    | 'function_undeployed'
    | 'function_not_active'
    | 'function_verify_jwt';

export type DriftItem = { kind: DriftKind; key: string; detail: string };

export type DriftReport = {
    new_drift: DriftItem[];
    /** new local-only migrations tolerated by `allowPending`. */
    pending: DriftItem[];
    /** baseline entries that no longer apply: the baseline can be pruned. */
    resolved: string[];
    known_divergence: { slug: string; note: string }[];
    counts: {
        remote_migrations: number;
        local_migrations: number;
        remote_only: number;
        local_only: number;
        deployed_functions: number;
        function_dirs: number;
    };
};

const TIMESTAMP_PREFIX = /^\d{14}_/;

/** Some production names carry the local file's timestamp prefix; compare without it. */
export function normalizeName(name: string): string {
    return name.replace(TIMESTAMP_PREFIX, '').toLowerCase();
}

export function parseMigrationFile(file: string): LocalMigration {
    const base = file.replace(/\.sql$/i, '');
    const m = /^(\d{14})_(.+)$/.exec(base);
    return m ? { file, version: m[1], name: m[2] } : { file, version: null, name: base };
}

export function remoteKey(m: RemoteMigration): string {
    return `${m.version} ${m.name}`;
}

/** `[functions.<slug>]` tables and their `verify_jwt` values. Comment lines are ignored. */
export function parseConfigVerifyJwt(toml: string): Record<string, boolean> {
    const out: Record<string, boolean> = {};
    let current: string | null = null;
    for (const raw of toml.split('\n')) {
        const line = raw.trim();
        if (!line || line.startsWith('#')) continue;
        const table = /^\[functions\.([A-Za-z0-9_-]+)\]$/.exec(line);
        if (table) {
            current = table[1];
            continue;
        }
        if (line.startsWith('[')) {
            current = null;
            continue;
        }
        const kv = /^verify_jwt\s*=\s*(true|false)\b/.exec(line);
        if (kv && current) out[current] = kv[1] === 'true';
    }
    return out;
}

/**
 * Accepts the shapes the owner's session actually has to hand: one combined
 * object, the one-row SQL result (`{ inputs: {...} }` or `[ { inputs } ]`), or
 * the raw list_edge_functions result for `functions`.
 */
export function normalizeInputs(raw: unknown): DriftInputs {
    let obj: unknown = raw;
    if (Array.isArray(obj) && obj.length === 1 && typeof obj[0] === 'object' && obj[0] !== null) obj = obj[0];
    if (obj && typeof obj === 'object' && 'inputs' in (obj as Record<string, unknown>)) {
        obj = (obj as Record<string, unknown>).inputs;
    }
    if (typeof obj === 'string') obj = JSON.parse(obj);
    const o = (obj ?? {}) as Record<string, unknown>;
    const migrations = normalizeMigrations(o.migrations);
    const functions = normalizeFunctions(o.functions);
    return {
        captured_at: typeof o.captured_at === 'string' ? o.captured_at : undefined,
        project_ref: typeof o.project_ref === 'string' ? o.project_ref : undefined,
        migrations,
        functions,
    };
}

export function normalizeMigrations(raw: unknown): RemoteMigration[] {
    if (!Array.isArray(raw)) throw new Error('inputs.migrations must be an array of { version, name }');
    return raw.map((r, i) => {
        const row = r as Record<string, unknown>;
        if (typeof row?.version !== 'string' || !/^\d{14}$/.test(row.version) || typeof row?.name !== 'string') {
            throw new Error(`inputs.migrations[${i}] needs a 14-digit string "version" and a string "name"`);
        }
        return { version: row.version, name: row.name };
    });
}

export function normalizeFunctions(raw: unknown): DeployedFunction[] {
    if (!Array.isArray(raw)) throw new Error('inputs.functions must be an array (the list_edge_functions result)');
    return raw.map((r, i) => {
        const row = r as Record<string, unknown>;
        const slug = row?.slug ?? row?.name;
        const version = typeof row?.version === 'string' ? Number(row.version) : row?.version;
        if (typeof slug !== 'string' || typeof version !== 'number' || !Number.isFinite(version)) {
            throw new Error(`inputs.functions[${i}] needs a "slug" (or "name") and a numeric "version"`);
        }
        return {
            slug,
            version,
            status: typeof row.status === 'string' ? row.status : undefined,
            verify_jwt: typeof row.verify_jwt === 'boolean' ? row.verify_jwt : undefined,
        };
    });
}

/** An empty or truncated capture must fail loudly, never read as "no drift". */
export function assertPlausibleCapture(inputs: DriftInputs, baseline: Baseline | null): void {
    if (inputs.migrations.length === 0) throw new Error('capture has 0 migrations: refusing to compare');
    if (inputs.functions.length === 0) throw new Error('capture has 0 functions: refusing to compare');
    const dupSlugs = inputs.functions.map((f) => f.slug).filter((s, i, a) => a.indexOf(s) !== i);
    if (dupSlugs.length) throw new Error(`capture lists a function twice: ${dupSlugs.join(', ')}`);
    if (!baseline) return;
    const knownFns = Object.keys(baseline.functions).length;
    if (inputs.functions.length < knownFns * 0.8) {
        throw new Error(
            `capture has ${inputs.functions.length} functions but the baseline knows ${knownFns}: looks truncated`,
        );
    }
    const knownMigs = Math.max(baseline.migrations.remote_only.length, baseline.captured_counts?.migrations ?? 0);
    if (inputs.migrations.length < knownMigs) {
        throw new Error(
            `capture has ${inputs.migrations.length} migrations, fewer than the ${knownMigs} the baseline was captured with: looks truncated`,
        );
    }
}

export type CompareOptions = {
    /** New LOCAL-only migrations (a migration PR not applied yet) are reported in `pending`, not as drift. */
    allowPending?: boolean;
};

export function compare(
    inputs: DriftInputs,
    repo: RepoState,
    baseline: Baseline,
    options: CompareOptions = {},
): DriftReport {
    const items: DriftItem[] = [];
    const resolved: string[] = [];

    // ── migrations: name AND version ───────────────────────────────────────
    const localByVersion = new Map<string, LocalMigration[]>();
    for (const l of repo.migrations) {
        if (!l.version) continue;
        localByVersion.set(l.version, [...(localByVersion.get(l.version) ?? []), l]);
    }
    const remoteVersions = new Set(inputs.migrations.map((r) => r.version));

    const remoteOnly: string[] = [];
    for (const r of inputs.migrations) {
        const locals = localByVersion.get(r.version);
        if (!locals) {
            remoteOnly.push(remoteKey(r));
            continue;
        }
        const want = normalizeName(r.name);
        if (!locals.some((l) => normalizeName(l.name) === want)) {
            items.push({
                kind: 'migration_name_mismatch',
                key: remoteKey(r),
                detail: `version ${r.version} is "${r.name}" in production but ${locals.map((l) => l.file).join(', ')} in the repo`,
            });
        }
    }
    const localOnly = repo.migrations.filter((l) => !l.version || !remoteVersions.has(l.version)).map((l) => l.file);

    const baseRemote = new Set(baseline.migrations.remote_only);
    const baseLocal = new Set(baseline.migrations.local_only);
    for (const k of remoteOnly) {
        if (!baseRemote.has(k)) {
            items.push({
                kind: 'migration_remote_only',
                key: k,
                detail: 'applied in production, no file with this version in supabase/migrations/',
            });
        }
    }
    for (const f of localOnly) {
        if (!baseLocal.has(f)) {
            items.push({
                kind: 'migration_local_only',
                key: f,
                detail: 'in the repo, no production row with this version (not applied yet, or applied under another version)',
            });
        }
    }
    const remoteOnlySet = new Set(remoteOnly);
    const localOnlySet = new Set(localOnly);
    for (const k of baseline.migrations.remote_only) if (!remoteOnlySet.has(k)) resolved.push(`migration remote_only: ${k}`);
    for (const f of baseline.migrations.local_only) if (!localOnlySet.has(f)) resolved.push(`migration local_only: ${f}`);

    // ── functions: name AND version ────────────────────────────────────────
    const dirs = new Set(repo.functionDirs);
    const deployed = new Map(inputs.functions.map((f) => [f.slug, f]));
    const acc = baseline.accepted;
    for (const f of inputs.functions) {
        const known = baseline.functions[f.slug];
        if (!known) {
            items.push({
                kind: 'function_new',
                key: f.slug,
                detail: `deployed at v${f.version}, unknown to the baseline: reconcile its source, then --write-baseline`,
            });
        } else if (known.version !== f.version) {
            items.push({
                kind: 'function_version_moved',
                key: f.slug,
                detail: `deployed v${f.version}, baseline reconciled at v${known.version}: confirm the repo holds the deployed source, then --write-baseline`,
            });
        }
        if (f.status && f.status !== 'ACTIVE') {
            items.push({ kind: 'function_not_active', key: f.slug, detail: `status is ${f.status}` });
        }
        if (!dirs.has(f.slug) && !acc.source_missing.includes(f.slug)) {
            items.push({
                kind: 'function_source_missing',
                key: f.slug,
                detail: 'deployed, but supabase/functions/<slug>/index.ts does not exist',
            });
        }
        if (typeof f.verify_jwt === 'boolean' && !acc.verify_jwt.includes(f.slug)) {
            const declared = repo.configVerifyJwt[f.slug];
            if (declared === undefined) {
                items.push({
                    kind: 'function_verify_jwt',
                    key: f.slug,
                    detail: `live verify_jwt=${f.verify_jwt} but supabase/config.toml does not declare it (a plain deploy would reset it to true)`,
                });
            } else if (declared !== f.verify_jwt) {
                items.push({
                    kind: 'function_verify_jwt',
                    key: f.slug,
                    detail: `live verify_jwt=${f.verify_jwt} but supabase/config.toml says ${declared}`,
                });
            }
        }
    }
    for (const dir of repo.functionDirs) {
        if (!deployed.has(dir) && !acc.undeployed.includes(dir)) {
            items.push({
                kind: 'function_undeployed',
                key: dir,
                detail: 'source in supabase/functions/, not deployed',
            });
        }
    }
    for (const slug of acc.source_missing) if (!deployed.has(slug) || dirs.has(slug)) resolved.push(`function source_missing: ${slug}`);
    for (const slug of acc.undeployed) if (deployed.has(slug) || !dirs.has(slug)) resolved.push(`function undeployed: ${slug}`);
    for (const slug of Object.keys(baseline.functions)) if (!deployed.has(slug)) resolved.push(`function no longer deployed: ${slug}`);

    const pending = options.allowPending ? items.filter((i) => i.kind === 'migration_local_only') : [];
    return {
        new_drift: options.allowPending ? items.filter((i) => i.kind !== 'migration_local_only') : items,
        pending,
        resolved,
        known_divergence: Object.entries(baseline.known_divergence).map(([slug, note]) => ({ slug, note })),
        counts: {
            remote_migrations: inputs.migrations.length,
            local_migrations: repo.migrations.length,
            remote_only: remoteOnly.length,
            local_only: localOnly.length,
            deployed_functions: inputs.functions.length,
            function_dirs: repo.functionDirs.length,
        },
    };
}

/**
 * Accept today's state as the baseline. Notes and known_divergence from the
 * previous baseline are carried over so intent is not lost on re-baselining.
 */
export function buildBaseline(inputs: DriftInputs, repo: RepoState, previous: Baseline | null): Baseline {
    const localVersions = new Set(repo.migrations.map((l) => l.version).filter((v): v is string => !!v));
    const remoteVersions = new Set(inputs.migrations.map((r) => r.version));
    const dirs = new Set(repo.functionDirs);
    const deployed = new Map(inputs.functions.map((f) => [f.slug, f]));
    const functions: Baseline['functions'] = {};
    for (const f of [...inputs.functions].sort((a, b) => a.slug.localeCompare(b.slug))) {
        const note = previous?.functions[f.slug]?.note;
        functions[f.slug] = note ? { version: f.version, note } : { version: f.version };
    }
    const mismatch = (f: DeployedFunction) =>
        typeof f.verify_jwt === 'boolean' && repo.configVerifyJwt[f.slug] !== f.verify_jwt;
    return {
        captured_at: inputs.captured_at ?? new Date().toISOString(),
        note: previous?.note,
        captured_counts: { migrations: inputs.migrations.length, functions: inputs.functions.length },
        migrations: {
            remote_only: inputs.migrations
                .filter((r) => !localVersions.has(r.version))
                .map(remoteKey)
                .sort(),
            local_only: repo.migrations
                .filter((l) => !l.version || !remoteVersions.has(l.version))
                .map((l) => l.file)
                .sort(),
        },
        functions,
        accepted: {
            source_missing: inputs.functions.filter((f) => !dirs.has(f.slug)).map((f) => f.slug).sort(),
            undeployed: repo.functionDirs.filter((d) => !deployed.has(d)).sort(),
            verify_jwt: inputs.functions.filter(mismatch).map((f) => f.slug).sort(),
        },
        known_divergence: previous?.known_divergence ?? {},
    };
}

export function formatReport(report: DriftReport): string {
    const c = report.counts;
    const lines: string[] = [];
    lines.push(
        `production: ${c.remote_migrations} migrations, ${c.deployed_functions} functions | repo: ${c.local_migrations} migration files, ${c.function_dirs} function dirs`,
    );
    lines.push(`accepted by baseline: ${c.remote_only} remote-only, ${c.local_only} local-only migrations`);
    for (const d of report.known_divergence) lines.push(`known divergence (not failing): ${d.slug}: ${d.note}`);
    if (report.resolved.length) {
        lines.push(`baseline entries that no longer apply (prune with --write-baseline): ${report.resolved.length}`);
        for (const r of report.resolved.slice(0, 20)) lines.push(`  - ${r}`);
        if (report.resolved.length > 20) lines.push(`  ... and ${report.resolved.length - 20} more`);
    }
    for (const p of report.pending) lines.push(`pending (not failing, --allow-pending): ${p.key}`);
    if (report.new_drift.length === 0) {
        lines.push('NO NEW DRIFT');
    } else {
        lines.push(`NEW DRIFT: ${report.new_drift.length}`);
        for (const i of report.new_drift) lines.push(`  [${i.kind}] ${i.key}: ${i.detail}`);
    }
    return lines.join('\n');
}
