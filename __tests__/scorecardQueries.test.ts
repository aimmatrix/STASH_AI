/**
 * scripts/ops/scorecard/*.sql and *.hogql are run against PRODUCTION by someone else, with no code
 * review at run time. They must be read-only, set their own limits, carry no PII, and produce
 * the columns render.ts reads (the fixtures in __tests__/fixtures/scorecard are that contract for
 * the v1 files; V2_TABLE_COLUMNS in render.ts is the contract for the classification-v2 files).
 */

import fs from 'node:fs';
import path from 'node:path';
import { QUERY_TABLES, V2_QUERY_TABLES, V2_TABLE_COLUMNS } from '../scripts/ops/scorecard/render';

const DIR = path.join(__dirname, '..', 'scripts', 'ops', 'scorecard');
const FIXTURES = path.join(__dirname, 'fixtures', 'scorecard');
const files = fs.readdirSync(DIR).filter((f) => /\.(sql|hogql)$/.test(f)).sort();
const read = (f: string) => fs.readFileSync(path.join(DIR, f), 'utf8');
/** Code only: comment lines (`--`) removed. */
const code = (f: string) => read(f).split('\n').filter((l) => !l.trim().startsWith('--')).join('\n');
const V2_SQL = ['weekly_money_task_users_v2.sql', 'activation_v2.sql', 'value_retention_v2.sql', 'timing_v2.sql'];
const V2_HOGQL = ['expense_journeys_v2.hogql', 'measurement_coverage_v2.hogql'];
/** The shared classification-v2 CTE: from its `-- V2_TASKS:` line to the `-- lenient v2 =` line. */
function v2TasksBlock(f: string): string {
    const text = read(f);
    const start = text.indexOf('-- V2_TASKS:');
    const end = text.indexOf('\n', text.indexOf('-- lenient v2 ='));
    return start === -1 || end === -1 ? '' : text.slice(start, end + 1);
}

describe('scorecard query files', () => {
    it('are exactly the outputs the renderer reads', () => {
        expect(files.map((f) => f.replace(/\.(sql|hogql)$/, '')).sort()).toEqual([...QUERY_TABLES, ...V2_QUERY_TABLES].sort());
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

    it.each(files.filter((f) => f.endsWith('.sql') && !V2_SQL.includes(f)))('%s reads only the analytics views, never raw auth or profile tables', (f) => {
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

describe('classification-v2 / analytics_schema 2 scorecard files', () => {
    /* eslint-disable @typescript-eslint/no-var-requires */
    const EJ = require('../scripts/posthog/expenseJourneyQueries.cjs') as {
        scorecardExpenseJourneysSql: () => string;
        scorecardCoverageSql: () => string;
    };
    const H = require('../scripts/posthog/lib.cjs') as { canonicalFilterSql: () => string };

    it('every v2 table has its file', () => {
        for (const f of [...V2_SQL, ...V2_HOGQL]) expect(files).toContain(f);
        expect(V2_QUERY_TABLES.map((t) => files.find((f) => f.startsWith(`${t}.`))).every(Boolean)).toBe(true);
    });

    it.each([...V2_SQL, ...V2_HOGQL])('%s is a single read-only statement', (f) => {
        const statement = code(f).trim().replace(/;\s*$/, '');
        expect(statement).not.toContain(';');
        expect(statement).toMatch(/^(with|select)\b/i);
    });

    it('the four SQL files share a byte-identical V2_TASKS CTE, at the top of the statement', () => {
        const blocks = V2_SQL.map(v2TasksBlock);
        expect(blocks[0].length).toBeGreaterThan(500);
        for (const b of blocks) expect(b).toBe(blocks[0]);
        for (const f of V2_SQL) expect(code(f).trim().startsWith('with cand as (')).toBe(true);
        // Every reclassification rule is there, and the strict set is the v2 one.
        for (const rule of ['R1', 'R2', 'R3', 'R4', 'R5', 'R6', 'R7']) expect(blocks[0]).toContain(`-- ${rule}`);
        expect(blocks[0]).toContain('strict_v2 as (select * from v2 where excluded_reason_v2 is null)');
    });

    it('call analytics.safe_tz once per account, never once per row (the live statement timeout)', () => {
        // safe_tz (~55 ms a call on the live DB, never inlined) is behind the view's week_start /
        // action_local_date and real_accounts.tz_effective. `m.*` and direct real_accounts reads ran three
        // of these files into the 2-minute timeout on 12 Oct 2026; views-smoke.mjs pins the plan itself.
        for (const f of V2_SQL) {
            const text = code(f);
            const cand = text.slice(text.indexOf('with cand as ('), text.indexOf('from analytics.money_action_candidates m'));
            expect(cand).toMatch(/select m\.user_id,/);
            expect(cand).not.toMatch(/\bm\.\*|\bm\.(week_start|action_local_date)\b/);
            expect(text.match(/\banalytics\.money_action_candidates\b/g)).toHaveLength(1);
            // real_accounts is read exactly once, through a materialized CTE that carries tz_effective.
            expect(text.match(/\banalytics\.real_accounts\b/g)).toHaveLength(1);
            expect(text).toMatch(/\bra as materialized \(\s*select [^()]*\btz_effective from analytics\.real_accounts\s*\)/);
        }
    });

    it('reads public tables only where classification v2 needs them, and never anything personal', () => {
        for (const f of V2_SQL) {
            const outside = code(f).replace(v2TasksBlock(f).split('\n').filter((l) => !l.trim().startsWith('--')).join('\n'), '');
            // public.transactions only inside the shared CTE (merchant / category / type / external_id, never selected out).
            expect(v2TasksBlock(f)).toContain('left join public.transactions t');
            expect(outside).not.toMatch(/\bpublic\.transactions\b/);
            expect(code(f)).not.toMatch(/\bauth\.users\b/);
            expect(code(f)).not.toMatch(/\b(email|full_name|raw_user_meta_data|amount)\b/i);
            // No row-level money detail leaves the database: merchant is only ever compared, never selected.
            expect(code(f)).not.toMatch(/select[^;]*\bmerchant\s+as\b/i);
            if (f === 'timing_v2.sql') {
                expect(outside.match(/\bpublic\.profiles\b/g)).toHaveLength(1);
                expect(outside).toMatch(/select p\.id as user_id, p\.logging_reminder_minutes as reminder_min\s+from public\.profiles p/);
            } else {
                expect(outside).not.toMatch(/\bpublic\.profiles\b/);
            }
        }
    });

    it('do local-day maths with date arithmetic in the profile time zone', () => {
        for (const f of V2_SQL) {
            const text = code(f);
            // WMTU derives the local ISO week / local date (the view's own expressions); all convert in the profile zone.
            expect(text).toMatch(f === 'weekly_money_task_users_v2.sql' ? /\bweek_start\b[\s\S]*\baction_local_date\b/ : /tz_effective/);
            expect(text).not.toMatch(/extract\s*\(\s*epoch|86400|\/\s*24\b/i);
        }
    });

    it('only count a window once it has closed, and report what is still open', () => {
        expect(code('weekly_money_task_users_v2.sql')).toMatch(/week_complete/);
        expect(code('weekly_money_task_users_v2.sql')).toMatch(/case when week_complete then churned_any::int end/);
        expect(code('weekly_money_task_users_v2.sql')).toMatch(/cross join mk m/);
        expect(code('activation_v2.sql')).toMatch(/closed_7d/);
        expect(code('activation_v2.sql')).toMatch(/immature_7d/);
        expect(code('value_retention_v2.sql')).toMatch(/closed_w4/);
        expect(code('value_retention_v2.sql')).toMatch(/as immature/);
        expect(code('timing_v2.sql')).toMatch(/today_local - 28 and l\.today_local - 1/);
    });

    it('the HogQL slices are exactly the generated v2 query text, behind the canonical filter', () => {
        expect(code('expense_journeys_v2.hogql').trim()).toBe(EJ.scorecardExpenseJourneysSql().trim());
        expect(code('measurement_coverage_v2.hogql').trim()).toBe(EJ.scorecardCoverageSql().trim());
        for (const f of V2_HOGQL) expect(code(f)).toContain(H.canonicalFilterSql());
        expect(code('expense_journeys_v2.hogql')).toMatch(/'provisional', 'final'/);
    });

    it.each(Object.keys(V2_TABLE_COLUMNS))('%s produces every column section 7 reads', (name) => {
        const queryFile = files.find((f) => f.startsWith(`${name}.`)) as string;
        expect(queryFile).toBeDefined();
        const text = code(queryFile);
        for (const column of V2_TABLE_COLUMNS[name]) {
            const produced = new RegExp(`\\bas\\s+${column}\\b|(^|[\\s,(.])${column}\\s*(,|\\n|$)`, 'im');
            expect({ column, produced: produced.test(text) }).toEqual({ column, produced: true });
        }
    });
});
