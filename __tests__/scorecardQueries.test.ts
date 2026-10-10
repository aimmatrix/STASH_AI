/**
 * scripts/ops/scorecard/*.sql and *.hogql are run against PRODUCTION by someone else, with no code
 * review at run time. They must be read-only, set their own limits, carry no PII, and produce
 * the columns render.ts reads (the fixtures in __tests__/fixtures/scorecard are that contract).
 */

import fs from 'node:fs';
import path from 'node:path';
import { QUERY_TABLES } from '../scripts/ops/scorecard/render';

const DIR = path.join(__dirname, '..', 'scripts', 'ops', 'scorecard');
const FIXTURES = path.join(__dirname, 'fixtures', 'scorecard');
const files = fs.readdirSync(DIR).filter((f) => /\.(sql|hogql)$/.test(f)).sort();
const read = (f: string) => fs.readFileSync(path.join(DIR, f), 'utf8');
/** Code only: comment lines (`--`) removed. */
const code = (f: string) => read(f).split('\n').filter((l) => !l.trim().startsWith('--')).join('\n');

describe('scorecard query files', () => {
    it('are exactly the outputs the renderer reads', () => {
        expect(files.map((f) => f.replace(/\.(sql|hogql)$/, '')).sort()).toEqual([...QUERY_TABLES].sort());
    });

    it.each(files)('%s is read-only', (f) => {
        expect(code(f)).not.toMatch(/\b(insert|update|delete|truncate|drop|alter|create|grant|revoke|copy|vacuum|call|do)\b\s/i);
        expect(code(f)).not.toMatch(/\bset\s+(role|session|local)\b|\bpg_sleep\b|\bpg_terminate/i);
    });

    it.each(files)('%s says what it needs and how to save its output', (f) => {
        const head = read(f).split('\n').filter((l) => l.startsWith('--')).join('\n');
        expect(head).toMatch(/READ-ONLY/);
        expect(head).toMatch(/Save (the rows )?as/i);
    });

    it.each(files.filter((f) => f.endsWith('.hogql')))('%s sets a LIMIT, a one-week window and never reads PII', (f) => {
        const text = code(f);
        expect(text).toMatch(/LIMIT \d+/);
        expect(text).toContain("toDateTime('{{FROM}} 00:00:00', 'UTC')");
        expect(text).toContain("toDateTime('{{TO}} 00:00:00', 'UTC')");
        expect(text).not.toMatch(/properties\.\$?(email|name|phone)\b|\bemail\b/i);
        // The first line of the header must say it has not been run, so nobody trusts the syntax blindly.
        expect(read(f)).toMatch(/NOT YET RUN/);
    });

    it.each(files.filter((f) => f.endsWith('.sql')))('%s reads only the analytics views, never raw auth or profile tables', (f) => {
        const text = code(f);
        expect(text).not.toMatch(/\bauth\.users\b/);
        expect(text).not.toMatch(/\bpublic\.(profiles|transactions)\b/);
        expect(text).not.toMatch(/\b(email|full_name|raw_user_meta_data)\b/i);
    });

    it('count real accounts through analytics.real_accounts, so anonymous and internal are never in a rate', () => {
        for (const f of ['funnel_registered.sql', 'value_retention_w4.sql', 'acquisition_accounts.sql', 'measurement_coverage.sql']) {
            expect(code(f)).toContain('analytics.real_accounts');
        }
        expect(code('returning_weekly_value.sql')).toContain('analytics.returning_weekly_value_users');
        expect(code('population_reconcile.sql')).toContain('analytics.account_labels');
        expect(code('anonymous_sessions.sql')).toContain('analytics.anonymous_sessions');
    });

    it('do all local-day maths with date arithmetic in the profile time zone, never epoch or ms division', () => {
        for (const f of ['funnel_registered.sql', 'value_retention_w4.sql']) {
            const text = code(f);
            expect(text).toContain('tz_effective');
            expect(text).not.toMatch(/extract\s*\(\s*epoch|86400|\/\s*24\b/i);
        }
    });

    it('only count a window once it has closed, and report what is still open', () => {
        expect(code('funnel_registered.sql')).toMatch(/closed_7d/);
        expect(code('funnel_registered.sql')).toMatch(/immature_7d/);
        expect(code('value_retention_w4.sql')).toMatch(/closed_w4/);
        expect(code('value_retention_w4.sql')).toMatch(/immature_w4/);
        expect(code('returning_weekly_value.sql')).toMatch(/week_complete/);
    });

    it('anonymous and registered funnels are separate queries', () => {
        expect(files).toContain('funnel_prelogin.hogql');
        expect(files).toContain('funnel_registered.sql');
    });
});

describe('the fixtures are the contract: every column the renderer reads is selected by its query', () => {
    const fixtureFiles = fs.readdirSync(FIXTURES).filter((f) => f.endsWith('.json'));

    it.each(QUERY_TABLES)('%s', (name) => {
        const fixture = fixtureFiles.find((f) => f.replace(/\.json$/, '').replace(/\.\d{4}-\d{2}-\d{2}$/, '') === name);
        expect(fixture).toBeDefined();
        const raw = JSON.parse(fs.readFileSync(path.join(FIXTURES, fixture as string), 'utf8')) as unknown;
        const columns: string[] = Array.isArray(raw)
            ? Object.keys((raw as Record<string, unknown>[])[0] ?? {})
            : ((raw as { columns: string[] }).columns);
        expect(columns.length).toBeGreaterThan(2);
        const queryFile = files.find((f) => f.startsWith(`${name}.`)) as string;
        const text = code(queryFile);
        for (const column of columns) {
            // A column is produced by `... as <column>`, or by a bare select of that name.
            const produced = new RegExp(`\\bas\\s+${column}\\b|(^|[\\s,(.])${column}\\s*(,|\\n|$)`, 'im');
            expect({ column, produced: produced.test(text) }).toEqual({ column, produced: true });
        }
    });
});
