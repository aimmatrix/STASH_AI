// Prints the weekly scorecard as markdown from the JSON that the *.sql (Supabase) and *.hogql
// (PostHog) files produced.
//
//   node scripts/ops/scorecard/render.ts <folder> [--as-of YYYY-MM-DD]
//
// (Node 22.18+ runs .ts directly. Everything here is plain TypeScript with no enums or parameter
// properties for that reason, and the file imports nothing from the app: it must run on a laptop
// with no Metro, no Expo and no network.)
//
// A folder holds one JSON file per query, named after the query: funnel_registered.json,
// returning_weekly_value.json, ... The HogQL queries run one ISO week at a time, so a slice is
// named acquisition_first_opens.2026-10-05.json; every file whose name starts with the query name
// is read and its rows are concatenated. Three files come from the owner, not a query:
//   store_downloads.json  [{week_start, store, market, campaign, downloads}]   App Store Connect / Play Console
//   revenue.json          {as_of, source, paying_subscriptions, mrr_gbp, ...}  the S1 payer report
//   health_manual.json    {crash_free_sessions: {value, note}, ...}            Sentry, RevenueCat, cash
// Missing files render as "pending", never as zero.
//
// Rules the output keeps (plan 8, docs/metrics/definitions.md):
//   - every rate shows numerator / denominator, cohort dates, market, build or flow, the window and
//     its status; an immature cohort says "immature" and is never a failure;
//   - anonymous and registered funnels are separate tables;
//   - market, "internal-flagged" and "US-geo" are labels shown next to the numbers, not silent filters;
//   - 'unknown' stays a category.

import { readdirSync, readFileSync } from 'node:fs';
import { join } from 'node:path';

export type Row = Record<string, unknown>;

export interface ScorecardInput {
    /** The date the scorecard is read, YYYY-MM-DD. Decides what is still immature. */
    asOf: string;
    /** Query name -> rows (slices already concatenated). */
    tables: Record<string, Row[]>;
    storeDownloads?: Row[] | null;
    revenue?: Row | null;
    healthManual?: Row | null;
}

// ─── Dates (UTC date arithmetic: no local midnights, so a clock change cannot shift a day) ──────

const DAY_MS = 24 * 60 * 60 * 1000;

function dayNumber(key: string): number | null {
    const m = /^(\d{4})-(\d{2})-(\d{2})/.exec(String(key ?? ''));
    if (!m) return null;
    const t = Date.UTC(Number(m[1]), Number(m[2]) - 1, Number(m[3]));
    const d = new Date(t);
    if (d.getUTCFullYear() !== Number(m[1]) || d.getUTCMonth() !== Number(m[2]) - 1 || d.getUTCDate() !== Number(m[3])) return null;
    return Math.floor(t / DAY_MS);
}

export function addDays(key: string, days: number): string {
    const n = dayNumber(key);
    if (n === null) return key;
    return new Date((n + days) * DAY_MS).toISOString().slice(0, 10);
}

/** True when `a` is on or after `b` (both YYYY-MM-DD). */
function onOrAfter(a: string, b: string): boolean {
    const x = dayNumber(a);
    const y = dayNumber(b);
    return x !== null && y !== null && x >= y;
}

function shortRange(start: string, end: string): string {
    return `${start} → ${end.slice(5)}`;
}

// ─── Input shapes ───────────────────────────────────────────────────────────────────────────────

/** One query's JSON -> rows. Accepts a plain array, {rows}, {data}, or PostHog's {columns, results}. */
export function toRows(raw: unknown): Row[] {
    if (Array.isArray(raw)) {
        return raw.filter((r): r is Row => r !== null && typeof r === 'object' && !Array.isArray(r));
    }
    if (raw && typeof raw === 'object') {
        const obj = raw as Record<string, unknown>;
        if (Array.isArray(obj.results) && Array.isArray(obj.columns)) {
            const columns = obj.columns as string[];
            return (obj.results as unknown[][]).map((cells) => {
                const row: Row = {};
                columns.forEach((c, i) => {
                    row[c] = cells[i];
                });
                return row;
            });
        }
        for (const key of ['rows', 'data', 'results']) {
            if (Array.isArray(obj[key])) return toRows(obj[key]);
        }
    }
    return [];
}

const OWNER_FILES = ['store_downloads', 'revenue', 'health_manual'];

/** The query outputs the renderer reads: one scripts/ops/scorecard/<name>.sql or .hogql each. */
export const QUERY_TABLES = [
    'population_reconcile',
    'acquisition_first_opens',
    'acquisition_accounts',
    'anonymous_sessions',
    'funnel_prelogin',
    'funnel_registered',
    'returning_weekly_value',
    'value_retention_w4',
    'consulted_plan',
    'measurement_coverage',
    'health_internal_flag',
    'health_release_reach',
    'health_failures',
];

/**
 * The classification-v2 / analytics_schema 2 outputs behind section 7 (the founder weekly page).
 * Kept apart from QUERY_TABLES so the v1 sections and their fixtures stay exactly as they were.
 */
export const V2_QUERY_TABLES = [
    'weekly_money_task_users_v2',
    'activation_v2',
    'value_retention_v2',
    'timing_v2',
    'expense_journeys_v2',
    'measurement_coverage_v2',
];

/** Every column section 7 reads, per v2 table: the contract its query must produce. */
export const V2_TABLE_COLUMNS: Record<string, string[]> = {
    weekly_money_task_users_v2: [
        'week_start', 'week_complete', 'market', 'wmtu', 'new_users', 'retained_users', 'reactivated_users',
        'churned_users', 'returning_wmtu', 'wmtu_lenient', 'expense_family_users', 'expense_typed_users',
        'expense_typed_2plus_days', 'expense_import_users',
    ],
    activation_v2: ['cohort_kind', 'cohort_start', 'cohort_end', 'signups', 'eligible_7d', 'immature_7d', 'first_task_7d', 'first_task_7d_lenient'],
    value_retention_v2: ['metric', 'period_start', 'period_end', 'members', 'eligible', 'immature', 'achieved', 'achieved_lenient'],
    timing_v2: ['view', 'reminder_split', 'day_type', 'day_part', 'tasks', 'users', 'user_normalised_share', 'window_users'],
    expense_journeys_v2: [
        'week_start', 'period', 'os', 'started_people', 'durable_people', 'pending_people', 'lost_people',
        'started_journeys', 'durable_journeys', 'top_person_journeys', 'server_confirmed_people', 'immature_journeys',
    ],
    measurement_coverage_v2: ['week_start', 'os', 'ota_update_id', 'signed_in_active', 'v2_senders'],
};

/** Reads every *.json in the folder. Slice files (<query>.<date>.json) are concatenated. */
export function loadScorecardFolder(dir: string, asOf: string): ScorecardInput {
    const tables: Record<string, Row[]> = {};
    let storeDownloads: Row[] | null = null;
    let revenue: Row | null = null;
    let healthManual: Row | null = null;
    for (const file of readdirSync(dir).filter((f) => f.endsWith('.json')).sort()) {
        const base = file.replace(/\.json$/, '').replace(/\.\d{4}-\d{2}-\d{2}$/, '');
        const raw = JSON.parse(readFileSync(join(dir, file), 'utf8')) as unknown;
        if (base === 'store_downloads') storeDownloads = [...(storeDownloads ?? []), ...toRows(raw)];
        else if (base === 'revenue') revenue = raw && typeof raw === 'object' && !Array.isArray(raw) ? (raw as Row) : null;
        else if (base === 'health_manual') healthManual = raw && typeof raw === 'object' && !Array.isArray(raw) ? (raw as Row) : null;
        else if (!OWNER_FILES.includes(base)) tables[base] = [...(tables[base] ?? []), ...toRows(raw)];
    }
    return { asOf, tables, storeDownloads, revenue, healthManual };
}

// ─── Small helpers ──────────────────────────────────────────────────────────────────────────────

export function num(value: unknown): number {
    const n = typeof value === 'number' ? value : Number(value);
    return Number.isFinite(n) ? n : 0;
}

function str(value: unknown, fallback = ''): string {
    if (value === null || value === undefined) return fallback;
    const s = String(value);
    return s === '' ? fallback : s;
}

/** `3/12 (25%)`; `n/a (0)` when the denominator is 0. */
export function rate(numerator: number, denominator: number): string {
    if (denominator <= 0) return `n/a (${numerator}/0)`;
    const pct = Math.round((1000 * numerator) / denominator) / 10;
    return `${numerator}/${denominator} (${pct}%)`;
}

function cell(value: unknown): string {
    return String(value ?? '').replace(/\|/g, '\\|').replace(/\n/g, ' ');
}

export function table(headers: string[], rows: unknown[][]): string {
    if (rows.length === 0) return '_No rows._';
    const lines = [`| ${headers.map(cell).join(' | ')} |`, `| ${headers.map(() => '---').join(' | ')} |`];
    for (const r of rows) lines.push(`| ${headers.map((_, i) => cell(r[i])).join(' | ')} |`);
    return lines.join('\n');
}

function groupBy<T>(rows: T[], key: (r: T) => string): Map<string, T[]> {
    const out = new Map<string, T[]>();
    for (const r of rows) {
        const k = key(r);
        const list = out.get(k);
        if (list) list.push(r);
        else out.set(k, [r]);
    }
    return out;
}

function sum(rows: Row[], field: string): number {
    return rows.reduce((a, r) => a + num(r[field]), 0);
}

/** Country (geo-IP) -> market label. A label, never a filter. */
export function marketOfCountry(country: string): string {
    const c = country.trim().toUpperCase();
    if (c === 'GB' || c === 'UK') return 'uk';
    if (c === 'NG') return 'ng';
    return c === '' ? 'unknown' : 'other';
}

const MARKET_ORDER = ['uk', 'ng', 'other', 'unknown'];
function byMarket(a: string, b: string): number {
    const x = MARKET_ORDER.indexOf(a);
    const y = MARKET_ORDER.indexOf(b);
    return (x === -1 ? 99 : x) - (y === -1 ? 99 : y) || a.localeCompare(b);
}

/** Sample-size note for the proposed decision thresholds (plan 8): a read, not a verdict. */
function sampleNote(eligible: number, needed: number): string {
    return eligible >= needed ? `n=${eligible} (≥${needed}: readable, still not proof)` : `n=${eligible} of ${needed} needed: directional only`;
}

const MAX_ROWS = 40;
function cap(rows: unknown[][], what: string): { rows: unknown[][]; note: string } {
    if (rows.length <= MAX_ROWS) return { rows, note: '' };
    return { rows: rows.slice(0, MAX_ROWS), note: `\n\n_${rows.length - MAX_ROWS} more ${what} rows in the data files._` };
}

// ─── Sections ───────────────────────────────────────────────────────────────────────────────────

function populations(input: ScorecardInput): string {
    const rows = input.tables.population_reconcile ?? [];
    const out = ['## 0. Who is counted', ''];
    if (rows.length === 0) {
        out.push('_Pending: run population_reconcile.sql (needs the analytics views applied)._');
        return out.join('\n');
    }
    out.push(
        table(
            ['Population', 'Confidence', 'Accounts', 'UK', 'NG', 'Other', 'Unknown market', 'Uncertain because'],
            rows.map((r) => [
                str(r.population, '**all auth users**'),
                str(r.account_confidence, str(r.population) === '' ? '' : 'all'),
                num(r.n), num(r.uk), num(r.ng), num(r.other_market), num(r.unknown_market),
                str(r.uncertain_reasons, ''),
            ]),
        ),
        '',
        '_Real accounts = registered + registered_no_profile (uncertain accounts are kept and labelled). Anonymous sessions are not accounts but remain in the pre-sign-up denominators. Market is a label, never a filter._',
    );
    return out.join('\n');
}

function acquisition(input: ScorecardInput): string {
    const out = ['## 1. Acquisition', ''];
    const opens = input.tables.acquisition_first_opens ?? [];

    out.push('### 1a. Store downloads vs first opens', '');
    if (opens.length === 0) {
        out.push('_Pending: run acquisition_first_opens.hogql for each ISO week._', '');
    } else {
        const downloads = input.storeDownloads ?? null;
        const keyed = groupBy(opens, (r) => `${str(r.week_start)}|${marketOfCountry(str(r.country))}`);
        const tableRows: unknown[][] = [];
        for (const key of [...keyed.keys()].sort((a, b) => a.split('|')[0].localeCompare(b.split('|')[0]) || byMarket(a.split('|')[1], b.split('|')[1]))) {
            const [week, market] = key.split('|');
            const rows = keyed.get(key) ?? [];
            const all = sum(rows, 'first_opens');
            const internal = sum(rows.filter((r) => str(r.is_internal) === 'true'), 'first_opens');
            const usGeo = sum(rows.filter((r) => str(r.country).toUpperCase() === 'US' && str(r.is_internal) !== 'true'), 'first_opens');
            const matching = downloads === null
                ? []
                : downloads.filter((d) => str(d.week_start) === week && marketOfCountry(str(d.market)) === market);
            const dl = matching.length === 0 ? null : sum(matching, 'downloads');
            const open = !onOrAfter(input.asOf, addDays(week, 7));
            tableRows.push([
                shortRange(week, addDays(week, 6)), market, all, internal, usGeo,
                dl === null ? (downloads === null ? 'pending' : 'not in export') : dl,
                dl === null ? '' : rate(all - internal, dl),
                open ? 'week in progress' : 'complete',
            ]);
        }
        const capped = cap(tableRows, 'acquisition');
        out.push(
            table(['Cohort (first-open week)', 'Market', 'First opens (all)', 'of which internal-flagged', 'of which US-geo (label)', 'Store downloads', 'First opens (not internal) ÷ downloads', 'Status'], capped.rows),
            capped.note, '',
            '_First open = PostHog `Application Installed` (a reinstall is a new person). Internal-flagged = person property from profiles.is_internal; blank means not yet labelled, not real. US-geo is shown, not removed: App Review and test farms cluster there, but a real US user would too. Store downloads come from App Store Connect / Play Console exports (store_downloads.json); until supplied the column reads pending._', '',
        );

        out.push('#### First opens by recorded source', '');
        const bySource = groupBy(opens.filter((r) => str(r.is_internal) !== 'true'), (r) =>
            [marketOfCountry(str(r.country)), str(r.attribution_source, 'unknown'), str(r.attribution_campaign, '-'), str(r.attribution_method, 'none (before capture)'), str(r.attribution_confidence, '-')].join('|'));
        const total = sum(opens.filter((r) => str(r.is_internal) !== 'true'), 'first_opens');
        const srcRows = [...bySource.entries()]
            .map(([k, rows]) => [...k.split('|'), sum(rows, 'first_opens')] as unknown[])
            .sort((a, b) => num(b[5]) - num(a[5]) || byMarket(String(a[0]), String(b[0])))
            .map((r) => [...r.slice(0, 5), rate(num(r[5]), total)]);
        const cappedSrc = cap(srcRows, 'source');
        out.push(table(['Market', 'Source', 'Campaign', 'Method (how we know)', 'Confidence', 'First opens ÷ all non-internal'], cappedSrc.rows), cappedSrc.note, '',
            '_`unknown` is an honest answer. iOS App Store campaign links are invisible to the app: Apple reports them per campaign in App Store Connect, never per install. Nothing the app can see distinguishes an organic install from an untagged creator link, so it is stored as unknown._', '');
    }

    out.push('### 1b. New registered accounts by source', '');
    const accts = input.tables.acquisition_accounts ?? [];
    if (accts.length === 0) {
        out.push('_Pending: run acquisition_accounts.sql._', '');
    } else {
        const grouped = groupBy(accts, (r) => [str(r.market, 'unknown'), str(r.source, 'unknown'), str(r.method, 'unknown'), str(r.attribution_origin, 'none'), str(r.campaign, '-')].join('|'));
        const totalAccounts = sum(accts, 'accounts');
        const weeks = [...new Set(accts.map((r) => str(r.cohort_week)))].sort();
        const rows = [...grouped.entries()]
            .map(([k, list]) => [...k.split('|'), sum(list, 'accounts'), sum(list, 'uncertain_accounts')] as unknown[])
            .sort((a, b) => byMarket(String(a[0]), String(b[0])) || num(b[5]) - num(a[5]))
            .map((r) => [...r.slice(0, 5), rate(num(r[5]), totalAccounts), r[6]]);
        const capped = cap(rows, 'source');
        out.push(
            table(['Market', 'Source', 'Method', 'Origin', 'Campaign', 'Accounts ÷ all', 'of which uncertain'], capped.rows), capped.note, '',
            `_Cohorts ${weeks[0] ?? '?'} → ${weeks[weeks.length - 1] ?? '?'} (local ISO weeks). Origin: recorded = the app wrote it; derived = from a creator redemption / referral / claimed web money check; none = predates capture._`, '',
        );
    }

    out.push('### 1c. Anonymous sessions (not accounts)', '');
    const anon = input.tables.anonymous_sessions ?? [];
    if (anon.length === 0) out.push('_Pending: run anonymous_sessions.sql._');
    else {
        out.push(table(['Week', 'Web money-check session', 'Sessions'],
            anon.map((r) => [str(r.week_start), str(r.has_web_audit) === 'true' ? 'yes' : 'no', num(r.sessions)])),
        '', '_Created by the web money check, the onboarding statement scan and test scripts. Not counted as accounts; they stay in the pre-sign-up funnel denominator._');
    }
    return out.join('\n');
}

function funnels(input: ScorecardInput): string {
    const out = ['## 2. Funnels (anonymous and registered are separate)', ''];

    out.push('### 2a. Anonymous / pre-sign-up: first open → account', '');
    const pre = input.tables.funnel_prelogin ?? [];
    if (pre.length === 0) out.push('_Pending: run funnel_prelogin.hogql for each ISO week._', '');
    else {
        const grouped = groupBy(pre.filter((r) => str(r.is_internal) !== 'true'), (r) =>
            [str(r.week_start), marketOfCountry(str(r.country)), str(r.flow_version, 'no onboarding'), str(r.build, 'unknown')].join('|'));
        const rows: unknown[][] = [];
        for (const key of [...grouped.keys()].sort()) {
            const [week, market, flow, build] = key.split('|');
            const list = grouped.get(key) ?? [];
            const d = sum(list, 'first_opens');
            // Follow-up runs 7 days past the cohort week.
            const immature = !onOrAfter(input.asOf, addDays(week, 14));
            rows.push([
                shortRange(week, addDays(week, 6)), market, flow, build, d,
                rate(sum(list, 'started_onboarding'), d), rate(sum(list, 'finished_onboarding'), d),
                rate(sum(list, 'saw_signup_prompt'), d), rate(sum(list, 'signed_up'), d),
                immature ? 'immature (follow-up open)' : 'complete',
            ]);
        }
        const capped = cap(rows, 'funnel');
        out.push(
            table(['Cohort (first-open week)', 'Market', 'Flow', 'Build', 'First opens', 'Started onboarding', 'Finished', 'Saw sign-up prompt', 'Signed up', 'Status'], capped.rows), capped.note, '',
            '_Denominator = every non-internal-flagged first open, signed up or not, for the cohort week; steps within 7 days of the week\'s end. Internal-flagged persons are removed; US-geo and unlabelled persons stay in (see 1a)._', '',
        );
    }

    out.push('### 2b. Registered: sign-up → first value within 7 days', '');
    const reg = input.tables.funnel_registered ?? [];
    if (reg.length === 0) out.push('_Pending: run funnel_registered.sql (needs the analytics views applied)._', '');
    else {
        const byCohort = groupBy(reg, (r) => `${str(r.cohort_week)}|${str(r.market, 'unknown')}`);
        const rows: unknown[][] = [];
        for (const key of [...byCohort.keys()].sort((a, b) => a.split('|')[0].localeCompare(b.split('|')[0]) || byMarket(a.split('|')[1], b.split('|')[1]))) {
            const [week, market] = key.split('|');
            const list = byCohort.get(key) ?? [];
            const eligible = sum(list, 'eligible_7d');
            const immatureN = sum(list, 'immature_7d');
            const builds = [...new Set(list.map((r) => str(r.build, 'unknown')))].sort().join(', ');
            const platforms = [...new Set(list.map((r) => str(r.platform, 'unknown')))].sort().join(', ');
            const immature = immatureN > 0 || !onOrAfter(input.asOf, addDays(week, 13));
            rows.push([
                shortRange(week, addDays(week, 6)), market, `${platforms} / ${builds}`, sum(list, 'signups'),
                rate(sum(list, 'first_value_7d'), eligible), rate(sum(list, 'first_value_7d_lenient'), eligible),
                'days 0–6',
                immature ? `immature (${immatureN} still inside the window)` : 'complete',
            ]);
        }
        const capped = cap(rows, 'cohort');
        out.push(
            table(['Cohort (sign-up week)', 'Market', 'Platform / build', 'Sign-ups', 'First value ≤7d (strict)', 'Incl. onboarding rows (lenient)', 'Window', 'Status'], capped.rows), capped.note, '',
            '_Denominator = accounts whose own 7 days are over (a row says how many are still inside). Strict = a deliberate, persisted money action (docs/metrics/definitions.md); lenient also counts rows written inside the onboarding batch. Build = profiles.app_version, `unknown` when never written (213 of 263 accounts on 10 Oct)._', '',
        );
    }
    return out.join('\n');
}

function repetition(input: ScorecardInput): string {
    const out = ['## 3. First-week repetition (≥ 2 local-calendar days in days 0–6)', ''];
    const reg = input.tables.funnel_registered ?? [];
    if (reg.length === 0) return [...out, '_Pending: run funnel_registered.sql._'].join('\n');

    const byMarketKey = groupBy(reg, (r) => str(r.market, 'unknown'));
    const rows: unknown[][] = [];
    const markets = [...byMarketKey.keys()].sort(byMarket);
    const all = reg;
    for (const market of [...markets, 'all']) {
        const list = market === 'all' ? all : byMarketKey.get(market) ?? [];
        const eligible = sum(list, 'eligible_7d');
        const weeks = list.map((r) => str(r.cohort_week)).sort();
        const open = sum(list, 'immature_7d');
        rows.push([
            market, weeks.length ? shortRange(weeks[0], addDays(weeks[weeks.length - 1], 6)) : '-', 'days 0–6',
            rate(sum(list, 'repeat_2days_7d'), eligible), rate(sum(list, 'repeat_2days_7d_lenient'), eligible),
            sampleNote(eligible, 50), open > 0 ? `immature: ${open} account(s) still inside the window` : 'complete',
        ]);
    }
    out.push(
        table(['Market', 'Cohorts (sign-up weeks)', 'Window', 'Repeat on ≥2 days (strict)', 'Lenient', 'Sample vs the 50-account read', 'Status'], rows), '',
        '_Proposed decision threshold: ≥ 20% after ≥ 50 eligible accounts, ideally over two acquisition batches. The audit\'s related historic figure (2/31) used another definition and is not a baseline for this._',
    );
    return out.join('\n');
}

function repeatValue(input: ScorecardInput): string {
    const out = ['## 4. Repeat value', '', '### 4a. Returning weekly value users', ''];
    const weekly = input.tables.returning_weekly_value ?? [];
    if (weekly.length === 0) out.push('_Pending: run returning_weekly_value.sql._', '');
    else {
        const byWeek = groupBy(weekly, (r) => str(r.week_start));
        const rows: unknown[][] = [];
        for (const week of [...byWeek.keys()].sort()) {
            for (const market of [...byWeek.get(week)!.map((r) => str(r.market)), 'all'].sort(byMarket).filter((m, i, a) => a.indexOf(m) === i)) {
                const list = market === 'all' ? byWeek.get(week)! : byWeek.get(week)!.filter((r) => str(r.market) === market);
                const users = sum(list, 'weekly_value_users');
                if (users === 0 && sum(list, 'weekly_value_users_lenient') === 0) continue;
                const complete = list.every((r) => str(r.week_complete) !== 'false');
                rows.push([
                    shortRange(week, addDays(week, 6)), market, users, sum(list, 'returning_weekly_value_users'),
                    sum(list, 'new_value_users'), sum(list, 'weekly_value_users_lenient'), sum(list, 'returning_weekly_value_users_lenient'),
                    sum(list, 'uncertain_users'), complete ? 'complete' : 'week in progress (incomplete, not a drop)',
                ]);
            }
        }
        const capped = cap(rows, 'week');
        out.push(
            table(['Week', 'Market', 'Weekly value users', '**Returning weekly value users**', 'New value users', 'Weekly (lenient)', 'Returning (lenient)', 'Uncertain accounts', 'Status'], capped.rows), capped.note, '',
            '_Returning = a deliberate, persisted money action this local ISO week AND in an earlier week. New stricter baseline; the audit\'s 22 counts any activity and is not comparable. Lenient adds rows written in the onboarding batch (sensitivity)._', '',
        );
    }

    out.push('### 4b. Week-4 value retention (days 22–28)', '');
    const w4 = input.tables.value_retention_w4 ?? [];
    if (w4.length === 0) out.push('_Pending: run value_retention_w4.sql._', '');
    else {
        const byCohort = groupBy(w4, (r) => `${str(r.cohort_week)}|${str(r.market, 'unknown')}`);
        const rows: unknown[][] = [];
        for (const key of [...byCohort.keys()].sort((a, b) => a.split('|')[0].localeCompare(b.split('|')[0]) || byMarket(a.split('|')[1], b.split('|')[1]))) {
            const [week, market] = key.split('|');
            const list = byCohort.get(key) ?? [];
            const eligible = sum(list, 'eligible_w4');
            const open = sum(list, 'immature_w4');
            const builds = [...new Set(list.map((r) => str(r.build, 'unknown')))].sort().join(', ');
            const platforms = [...new Set(list.map((r) => str(r.platform, 'unknown')))].sort().join(', ');
            const immature = open > 0 || !onOrAfter(input.asOf, addDays(week, 35));
            rows.push([
                shortRange(week, addDays(week, 6)), market, `${platforms} / ${builds}`, sum(list, 'signups'),
                rate(sum(list, 'retained_w4'), eligible), rate(sum(list, 'retained_w4_lenient'), eligible), 'days 22–28',
                immature ? `immature (${open} still inside the window)` : 'complete',
            ]);
        }
        const capped = cap(rows, 'cohort');
        const eligibleAll = sum(w4, 'eligible_w4');
        out.push(
            table(['Cohort (sign-up week)', 'Market', 'Platform / build', 'Sign-ups', 'Active on days 22–28 (strict)', 'Lenient', 'Window', 'Status'], capped.rows), capped.note, '',
            `_Proposed threshold: ≥ 15% after ≥ 50 fully observed accounts (${sampleNote(eligibleAll, 50)}). A cohort with accounts still inside the window is immature, never a failure._`, '',
        );
    }

    out.push('### 4c. Consulted an existing plan (read-only use, tracked apart from value)', '');
    const consult = input.tables.consulted_plan ?? [];
    if (consult.length === 0) out.push('_Pending: run consulted_plan.hogql for each ISO week._');
    else {
        const byKey = groupBy(consult.filter((r) => str(r.is_internal) !== 'true'), (r) => `${str(r.week_start)}|${str(r.screen)}|${num(r.has_market) === 1 ? 'signed-in proxy' : 'other'}`);
        const rows = [...byKey.keys()].sort().map((k) => {
            const [week, screen, who] = k.split('|');
            const list = byKey.get(k) ?? [];
            return [shortRange(week, addDays(week, 6)), screen, who, sum(list, 'persons'), sum(list, 'views')];
        });
        const capped = cap(rows, 'screen');
        out.push(
            table(['Week', 'Screen', 'Who', 'People', 'Views'], capped.rows), capped.note, '',
            '_People are PostHog persons (installs), not accounts; "signed-in proxy" = the `market` person property set after a real sign-in. `/` is Home: any open shows it, so it is reach, not proof a plan exists. Never added to the value-user count._',
        );
    }
    return out.join('\n');
}

function revenue(input: ScorecardInput): string {
    const out = ['## 5. Revenue', ''];
    const r = input.revenue ?? null;
    if (r === null) {
        out.push('_Pending: the S1 payer report (revenue.json) has not been provided. RevenueCat is the only source of truth for payers and MRR; never count from profiles.is_pro / subscription_*. Promotional access and free trials are not paid revenue._');
        return out.join('\n');
    }
    const labels: [string, string][] = [
        ['paying_subscriptions', 'Paying subscriptions'], ['mrr_gbp', 'Normalised MRR (£)'], ['proceeds_28d_gbp', 'Proceeds, last 28 days (£)'],
        ['trials_active', 'Active trials'], ['new_paid_28d', 'New paid, last 28 days'], ['renewals_28d', 'Renewals, last 28 days'],
        ['cancellations_28d', 'Cancellations, last 28 days'], ['refunds_28d', 'Refunds, last 28 days'],
    ];
    const rows = labels.filter(([k]) => r[k] !== undefined && r[k] !== null).map(([k, label]) => [label, str(r[k])]);
    out.push(
        `Source: ${str(r.source, 'unspecified')} · read ${str(r.as_of, 'date not given')}${r.unreconciled === true ? ' · **not reconciled with store reports**' : ''}`, '',
        table(['Measure', 'Value'], rows), '',
        str(r.notes) ? `_${str(r.notes)}_` : '_Counts, not rates: four payers cannot support a churn or LTV estimate._',
    );
    return out.join('\n');
}

const MANUAL_HEALTH: [string, string][] = [
    ['crash_free_sessions', 'Crash-free sessions (Sentry)'],
    ['failed_money_writes', 'Failed money writes (not instrumented; Sentry / logs)'],
    ['purchase_failures', 'Purchase failures (RevenueCat / store)'],
    ['job_outcomes', 'Scheduled job outcomes (edge-function logs)'],
    ['cash_spend_gbp', 'Total cash spend this month (£)'],
];

function health(input: ScorecardInput): string {
    const out = ['## 6. Operating health', '', '### 6a. Can the scorecard be trusted? (coverage of the fields it splits by)', ''];
    const cov = input.tables.measurement_coverage ?? [];
    if (cov.length === 0) out.push('_Pending: run measurement_coverage.sql._', '');
    else {
        out.push(table(['Sign-up month', 'Real accounts', 'Platform known', 'Build known', 'Source recorded', 'Source derived', 'No source', 'Known source (any)', 'Market unknown', 'Uncertain'],
            cov.map((r) => {
                const n = num(r.real_accounts);
                return [str(r.signup_month), n, rate(num(r.with_platform), n), rate(num(r.with_app_version), n), rate(num(r.with_recorded_source), n),
                    num(r.with_derived_source), num(r.with_no_source), rate(num(r.with_known_source), n), num(r.market_unknown), num(r.uncertain)];
            })), '');
    }

    out.push('### 6a2. Internal-flag coverage (PostHog people who opened the app that week)', '');
    const flag = input.tables.health_internal_flag ?? [];
    if (flag.length === 0) out.push('_Pending: run health_internal_flag.hogql for each ISO week._', '');
    else {
        const byWeek = groupBy(flag, (r) => str(r.week_start));
        const rows = [...byWeek.keys()].sort().map((week) => {
            const list = byWeek.get(week) ?? [];
            const total = sum(list, 'persons');
            const of = (v: string) => sum(list.filter((r) => str(r.is_internal) === v), 'persons');
            return [shortRange(week, addDays(week, 6)), total, of('true'), of('false'), rate(of(''), total),
                onOrAfter(input.asOf, addDays(week, 7)) ? 'complete' : 'week in progress'];
        });
        out.push(table(['Week', 'People', 'Flagged internal', 'Flagged not internal', 'Unlabelled ÷ people', 'Status'], rows), '',
            '_Unlabelled = no `is_internal` person property: anonymous devices and people who have not signed in on a build that sends it. They are NOT assumed real; a dashboard that filters on the flag keeps them. Backfill: scripts/posthog/mark-internal.mjs._', '');
    }

    out.push('### 6b. Release reach (builds the app was opened on)', '');
    const reach = (input.tables.health_release_reach ?? []).filter((r) => str(r.is_internal) !== 'true');
    if (reach.length === 0) out.push('_Pending: run health_release_reach.hogql for each ISO week._', '');
    else {
        const weeks = [...new Set(reach.map((r) => str(r.week_start)))].sort();
        const last = weeks[weeks.length - 1];
        const lastRows = reach.filter((r) => str(r.week_start) === last);
        const total = sum(lastRows, 'persons');
        const byBuild = groupBy(lastRows, (r) => str(r.build, 'unknown'));
        const rows = [...byBuild.entries()].map(([b, l]) => [b, sum(l, 'persons')] as unknown[]).sort((a, b) => num(b[1]) - num(a[1])).map((r) => [r[0], rate(num(r[1]), total)]);
        const capped = cap(rows, 'build');
        out.push(`Week of ${last} (${total} people; a person on two builds counts in both):`, '', table(['Native build', 'People ÷ week total'], capped.rows), capped.note, '',
            '_`$app_version` is the native version; the OTA bundle a person runs is not on events, so this undercounts fixes that reached them._', '');
    }

    out.push('### 6c. Failures the app already reports', '');
    const fails = (input.tables.health_failures ?? []).filter((r) => str(r.is_internal) !== 'true');
    if (fails.length === 0) out.push('_Pending: run health_failures.hogql for each ISO week._', '');
    else {
        const byKey = groupBy(fails, (r) => `${str(r.week_start)}|${str(r.event)}`);
        out.push(table(['Week', 'Event', 'People', 'Events'], [...byKey.keys()].sort().map((k) => {
            const [week, event] = k.split('|');
            const l = byKey.get(k) ?? [];
            return [shortRange(week, addDays(week, 6)), event, sum(l, 'persons'), sum(l, 'events')];
        })), '',
        '_A flat line here is NOT "no failures": failed money writes, purchase failures, job outcomes and the crash-free rate are not events. They come from the owner in health_manual.json below._', '');
    }

    out.push('### 6d. Supplied by the owner', '');
    const manual = input.healthManual ?? null;
    const rows = MANUAL_HEALTH.map(([k, label]) => {
        const v = manual?.[k];
        if (v === undefined || v === null) return [label, 'pending', ''];
        if (typeof v === 'object') return [label, str((v as Row).value, 'pending'), str((v as Row).note)];
        return [label, str(v), ''];
    });
    out.push(table(['Measure', 'Value', 'Note'], rows));
    return out.join('\n');
}

// ─── 7. Founder weekly page (classification v2, analytics_schema 2) ────────────────────────────
//
// design/metrics.md §6.5 as amended by final_design §F. Status words are §0.3's: ok, zero
// (measured), unavailable, insufficient sample, n/a, immature, pending, partial coverage. A rate
// carries a Wilson 95% interval only from 20 in the denominator; below that it prints counts only.

/** Minimum denominator for a printed rate (metrics.md §0.1 rule 3 / §0.3). */
const MIN_RATE_D = 20;
/** Share of signed-in weekly active persons that must send analytics_schema 2 for cutover (per OS). */
const CUTOVER_SHARE = 0.8;

/** Wilson score 95% interval for n/d, or null without a denominator. */
export function wilson(n: number, d: number): [number, number] | null {
    if (d <= 0) return null;
    const z = 1.96;
    const p = n / d;
    const z2 = z * z;
    const denom = 1 + z2 / d;
    const centre = (p + z2 / (2 * d)) / denom;
    const half = (z * Math.sqrt((p * (1 - p)) / d + z2 / (4 * d * d))) / denom;
    return [Math.max(0, centre - half), Math.min(1, centre + half)];
}

const pct1 = (x: number): string => `${Math.round(1000 * x) / 10}%`;

/**
 * A v2 rate cell and its status: `n/d` only (insufficient sample) below 20, else
 * `n/d (x%, 95% CI a–b%)`; a zero numerator is "zero (measured)", never blank.
 */
export function v2Rate(n: number, d: number): { text: string; status: string } {
    if (d <= 0) return { text: `${n}/0`, status: 'n/a' };
    if (d < MIN_RATE_D) return { text: `${n}/${d}`, status: 'insufficient sample' };
    const ci = wilson(n, d) as [number, number];
    return {
        text: `${n}/${d} (${pct1(n / d)}, 95% CI ${pct1(ci[0])}–${pct1(ci[1])})`,
        status: n === 0 ? 'zero (measured)' : 'ok',
    };
}

/** Week-over-week count change: noise unless |a − b| > 2·√(a + b) (metrics.md §6.1 rule 6). */
export function noiseOrSignal(current: number, previous: number): string {
    if (current + previous === 0) return 'no change (both 0)';
    return Math.abs(current - previous) > 2 * Math.sqrt(current + previous) ? 'signal' : 'noise';
}

/** Cells under 5 accounts / people are printed as <5 (privacy and noise). */
const atLeast5 = (n: number): string | number => (n > 0 && n < 5 ? '<5' : n);

/** PostHog's last read week (W−1) is provisional until it is re-read a week later (W−2). */
function posthogPeriod(input: ScorecardInput, row: Row): string {
    const week = str(row.week_start);
    const fresh = !onOrAfter(input.asOf, addDays(week, 14));
    return str(row.period) === 'provisional' || fresh ? 'provisional' : 'final';
}

interface Cutover { os: string; week: string | null; latest: string }

/**
 * Per-OS cutover (final_design §A.6): the first final (not provisional) week in which ≥ 80% of
 * signed-in weekly active persons on that OS sent analytics_schema 2, with ≥ 20 persons.
 */
function cutovers(input: ScorecardInput): Cutover[] {
    const rows = (input.tables.measurement_coverage_v2 ?? []).filter((r) => str(r.ota_update_id, '(all)') === '(all)');
    const byOs = groupBy(rows.filter((r) => !['all', 'unknown'].includes(str(r.os))), (r) => str(r.os));
    const out: Cutover[] = [];
    for (const os of [...byOs.keys()].sort()) {
        const list = (byOs.get(os) ?? []).slice().sort((a, b) => str(a.week_start).localeCompare(str(b.week_start)));
        const done = list.find((r) => posthogPeriod(input, r) === 'final' && num(r.signed_in_active) >= MIN_RATE_D
            && num(r.v2_senders) / num(r.signed_in_active) >= CUTOVER_SHARE);
        const last = list[list.length - 1];
        out.push({
            os,
            week: done ? str(done.week_start) : null,
            latest: last ? `${num(last.v2_senders)}/${num(last.signed_in_active)} in the week of ${str(last.week_start)}` : 'no data',
        });
    }
    return out;
}

/** Coverage status of one PostHog week on one OS (or 'all'), for the journey rows. */
function coverageStatus(input: ScorecardInput, week: string, os: string): string | null {
    const row = (input.tables.measurement_coverage_v2 ?? []).find((r) =>
        str(r.week_start) === week && str(r.os) === os && str(r.ota_update_id, '(all)') === '(all)');
    if (!row) return null;
    const d = num(row.signed_in_active);
    return d > 0 && num(row.v2_senders) / d < CUTOVER_SHARE ? 'partial coverage' : null;
}

/** Sum of `field` over rows whose `key` equals `value`. */
const sumWhere = (rows: Row[], key: string, value: string, field: string): number =>
    sum(rows.filter((r) => str(r[key]) === value), field);

/** The latest YYYY-MM-DD in `field` across rows ('' when none is given). */
const latestDate = (rows: Row[], field: string): string =>
    rows.map((r) => str(r[field])).filter((d) => d !== '').sort().pop() ?? '';

function founderWeekly(input: ScorecardInput): string {
    const out = [
        '## 7. Founder weekly page (classification v2, analytics_schema 2)',
        '',
        '_Definitions: design/metrics.md §6.5 as amended by final_design §F. DB rows use classification v2 (R1–R8), recomputed once with no v1/v2 dual-run. PostHog rows are canonical schema-2 events only (app, real person, production device); the latest PostHog week is provisional and is re-read a week later as final. A rate under 20 in its denominator prints counts only (insufficient sample); from 20 it carries a 95% Wilson interval. Pending = an input was not supplied, never zero._',
        '',
    ];
    const weekly = input.tables.weekly_money_task_users_v2 ?? [];
    const act = input.tables.activation_v2 ?? [];
    const ret = input.tables.value_retention_v2 ?? [];
    const timing = input.tables.timing_v2 ?? [];
    const journeys = input.tables.expense_journeys_v2 ?? [];
    const coverage = input.tables.measurement_coverage_v2 ?? [];
    const cuts = cutovers(input);
    const cutoverDone = cuts.length > 0 && cuts.every((c) => c.week !== null);

    // ── 7a. The page ─────────────────────────────────────────────────────────────────────────
    const completeWeeks = [...new Set(weekly.filter((r) => str(r.week_complete) === 'true').map((r) => str(r.week_start)))].sort();
    const week = completeWeeks[completeWeeks.length - 1] ?? null;
    const prevWeek = week ? addDays(week, -7) : null;
    const at = (w: string | null, field: string) => (w ? sumWhere(weekly, 'week_start', w, field) : 0);
    const healthNotes: string[] = [];
    if (coverage.length === 0) healthNotes.push('coverage pending');
    for (const c of cuts) if (c.week === null) healthNotes.push(`${c.os} below ${pct1(CUTOVER_SHARE)} coverage (${c.latest})`);
    const health = healthNotes.length ? `amber: ${healthNotes.join('; ')}` : 'green';

    out.push('### 7a. The page', '');
    const lines: string[] = [];
    lines.push(`**Week:** ${week ? `${shortRange(week, addDays(week, 6))} (latest complete local week)` : 'pending: run weekly_money_task_users_v2.sql'} · data as of ${input.asOf} · measurement health: ${health}.`);
    if (week) {
        const returning = at(week, 'returning_wmtu');
        const returningPrev = at(prevWeek, 'returning_wmtu');
        const l28 = ret.filter((r) => str(r.metric) === 'l28');
        lines.push(
            `**Headline:** ${at(week, 'wmtu')} money-task users (${at(week, 'new_users')} new, ${at(week, 'retained_users')} retained, ${at(week, 'reactivated_users')} back), ${at(week, 'churned_users')} stopped.`,
            `Returning WMTU ${returning} (last week ${returningPrev}; change: ${noiseOrSignal(returning, returningPrev)}). L28 money-task users ${l28.length ? sum(l28, 'achieved') : 'pending'}.`,
        );
    } else {
        lines.push('**Headline:** pending (no complete week in weekly_money_task_users_v2.json).');
    }

    // A sign-up cohort is closed only when no member is still inside the window AND the cohort's own window
    // is over (its last sign-up day + the window, final_design §F.1). Without the date, a month whose
    // sign-ups so far are all 7+ days old reads as closed and flips back when the next one signs up.
    const months = groupBy(act.filter((r) => str(r.cohort_kind) === 'month'), (r) => str(r.cohort_start));
    const monthWindowEnd = (m: string): string => addDays(latestDate(months.get(m) ?? [], 'cohort_end'), 7);
    const monthClosed = (m: string): boolean =>
        sum(months.get(m) ?? [], 'immature_7d') === 0 && onOrAfter(input.asOf, monthWindowEnd(m));
    const closedMonths = [...months.keys()].sort().filter(monthClosed);
    const openMonths = [...months.keys()].filter((m) => !closedMonths.includes(m));
    const pooled = closedMonths.slice(-4);
    const pooledRows = pooled.flatMap((m) => months.get(m) ?? []);
    const a2 = v2Rate(sum(pooledRows, 'first_task_7d'), sum(pooledRows, 'eligible_7d'));
    lines.push(act.length === 0
        ? '**First week:** pending: run activation_v2.sql.'
        : `**First week:** A2.v2, last ${pooled.length} closed sign-up month(s) pooled (${pooled[0] ?? '-'} → ${pooled[pooled.length - 1] ?? '-'}): ${a2.text} reached a first money task within 7 local days [${a2.status}]; ${openMonths.length} cohort month(s) still immature (${sum(openMonths.flatMap((m) => months.get(m) ?? []), 'immature_7d')} accounts inside their window).`);

    const w4 = ret.filter((r) => str(r.metric) === 'w4');
    const w4Cohorts = groupBy(w4, (r) => str(r.period_start));
    // closed_w4 = local today > sign-up + 28, so the month's window is over from its last day + 29.
    const w4WindowEnd = (k: string): string => addDays(latestDate(w4Cohorts.get(k) ?? [], 'period_end'), 29);
    const w4Closed = (k: string): boolean =>
        sum(w4Cohorts.get(k) ?? [], 'immature') === 0 && onOrAfter(input.asOf, w4WindowEnd(k));
    const matureW4 = [...w4Cohorts.keys()].filter(w4Closed).flatMap((k) => w4Cohorts.get(k) ?? []);
    const w4Rate = v2Rate(sum(matureW4, 'achieved'), sum(matureW4, 'eligible'));
    const s5b = ret.filter((r) => str(r.metric) === 's5b');
    const s5bRate = v2Rate(sum(s5b, 'achieved'), sum(s5b, 'eligible'));
    lines.push(ret.length === 0
        ? '**Keeping going:** pending: run value_retention_v2.sql.'
        : `**Keeping going:** W4 value retention for mature cohorts ${w4Rate.text} [${w4Rate.status}]; cadence-adjusted retention (S5b) ${s5bRate.text} [${s5bRate.status}].`);

    const rev = input.revenue ?? null;
    lines.push(rev === null
        ? '**Money:** RevenueCat pending (revenue.json not supplied; never counted from profiles).'
        : `**Money:** RevenueCat ${str(rev.paying_subscriptions, '?')} paying subscriptions, MRR £${str(rev.mrr_gbp, '?')}, new paid 28 d ${str(rev.new_paid_28d, 'not given')}, trials ${str(rev.trials_active, 'not given')} (as of ${str(rev.as_of, 'date not given')}).`);

    if (week) {
        const loggers = at(week, 'expense_typed_users');
        const depth = v2Rate(at(week, 'expense_typed_2plus_days'), loggers);
        const jAll = journeys.find((r) => str(r.week_start) === week && str(r.os) === 'all');
        const save = jAll ? v2Rate(num(jAll.durable_people), num(jAll.started_people)) : null;
        lines.push(`**Expense logging:** ${loggers} typed-expense loggers, depth ${depth.text} on 2+ days [${depth.status}]; ` +
            (jAll
                ? `journey completion ${save?.text} [${save?.status}${posthogPeriod(input, jAll) === 'provisional' ? ', provisional' : ''}], offline losses ${num(jAll.lost_people)} people.`
                : 'journey completion and offline losses pending (expense_journeys_v2 for that week not supplied).'));
    } else {
        lines.push('**Expense logging:** pending.');
    }

    const expenseCells = timing.filter((r) => str(r.view) === 'expense' && str(r.day_part) !== '(time unknown)');
    const byCell = groupBy(expenseCells, (r) => `${str(r.day_type)} ${str(r.day_part)}`);
    const ranked = [...byCell.entries()].map(([k, l]) => [k, sum(l, 'user_normalised_share')] as [string, number]).sort((a, b) => b[1] - a[1]);
    const windowUsers = expenseCells.length ? Math.max(...expenseCells.map((r) => num(r.window_users))) : 0;
    lines.push(timing.length === 0
        ? '**When:** pending: run timing_v2.sql.'
        : ranked.length === 0
            ? '**When:** zero (measured): no expense tasks in the last 28 local days.'
            : `**When:** most expense tasks ${ranked[0][0]} (user-normalised share ${Math.round(ranked[0][1] * 1000) / 10}%, ${atLeast5(windowUsers)} accounts${windowUsers < 5 ? ': insufficient sample' : ''}).`);

    lines.push(
        '**Top friction:** _(from "Stash v2 · Expense journeys" J3/J4 at the review: blocked people per point)_',
        '**Feature verdicts that changed:** _(decision matrix not in v1)_',
        '**What people told us [SELF]:** _(feedback prompt answers with n and response rate, or "control disabled")_',
        '**Readouts:** _(brief → result → decision)_',
        '**Decisions this week:** _…_      **Next week\'s focus:** _one thing_',
    );
    out.push(lines.join('\n\n'), '');

    // ── 7b. WMTU table ───────────────────────────────────────────────────────────────────────
    out.push('### 7b. Weekly money-task users (classification v2)', '');
    if (weekly.length === 0) out.push('_Pending: run weekly_money_task_users_v2.sql._', '');
    else {
        const byWeek = groupBy(weekly, (r) => str(r.week_start));
        const rows: unknown[][] = [];
        const quiet: string[] = [];
        for (const w of [...byWeek.keys()].sort()) {
            const list = byWeek.get(w) ?? [];
            const complete = list.every((r) => str(r.week_complete) === 'true');
            const markets = [...new Set(list.map((r) => str(r.market)))].sort(byMarket);
            for (const market of [...markets, 'all']) {
                const l = market === 'all' ? list : list.filter((r) => str(r.market) === market);
                if (market !== 'all' && sum(l, 'wmtu') === 0 && sum(l, 'churned_users') === 0) {
                    quiet.push(`${w} ${market}`);
                    continue;
                }
                rows.push([
                    shortRange(w, addDays(w, 6)), market, sum(l, 'wmtu'), sum(l, 'new_users'), sum(l, 'retained_users'),
                    sum(l, 'reactivated_users'), complete ? sum(l, 'churned_users') : 'pending (week in progress)',
                    sum(l, 'returning_wmtu'), sum(l, 'wmtu_lenient'),
                    complete ? (sum(l, 'wmtu') === 0 ? 'zero (measured)' : 'ok') : 'immature (week in progress, not a drop)',
                ]);
            }
        }
        const capped = cap(rows, 'week');
        out.push(
            table(['Week', 'Market', 'WMTU', 'New', 'Retained', 'Reactivated', 'Churned', 'Returning', 'Lenient (sensitivity)', 'Status'], capped.rows), capped.note, '',
            `_The all-market row always prints (0 is a measured zero). Market rows with no task and no churn are left out${quiet.length ? ` (${quiet.length} week-market rows)` : ''}. Churned prints only once the week is complete (Monday 12:00 UTC)._`, '',
        );
    }

    // ── 7c. A2.v2 activation ─────────────────────────────────────────────────────────────────
    out.push('### 7c. Activation A2.v2 (first money task within 7 local days of sign-up)', '');
    if (act.length === 0) out.push('_Pending: run activation_v2.sql._', '');
    else {
        const monthRows = [...months.keys()].sort().map((m) => {
            const l = months.get(m) ?? [];
            const open = sum(l, 'immature_7d');
            const closed = monthClosed(m);
            const r = v2Rate(sum(l, 'first_task_7d'), sum(l, 'eligible_7d'));
            const lenient = sum(l, 'first_task_7d_lenient');
            return [m.slice(0, 7), sum(l, 'signups'), closed ? r.text : `${sum(l, 'first_task_7d')}/${sum(l, 'eligible_7d')} so far`, lenient,
                closed ? r.status : open > 0 ? `immature (${open} still inside the window)` : `immature (cohort window closes ${monthWindowEnd(m) || '?'})`];
        });
        out.push(table(['Sign-up month', 'Sign-ups', 'First task ≤ 7 days', 'Incl. onboarding rows (lenient)', 'Status'], monthRows), '',
            `Rolling pooled figure, last ${pooled.length} closed month(s): **${a2.text}** [${a2.status}].`, '');
        const weeks = groupBy(act.filter((r) => str(r.cohort_kind) === 'week'), (r) => str(r.cohort_start));
        const weekRows = [...weeks.keys()].sort().map((w) => {
            const l = weeks.get(w) ?? [];
            return [shortRange(w, addDays(w, 6)), sum(l, 'signups'), sum(l, 'eligible_7d'), sum(l, 'first_task_7d'), sum(l, 'immature_7d')];
        });
        out.push(table(['Sign-up week', 'Sign-ups', 'Window closed', 'First task ≤ 7 days', 'Still inside the window'], weekRows), '',
            '_Weekly cohorts are counts only: too small for a rate. Read the monthly rows, and only once a cohort has closed._', '');
    }

    // ── 7d. Value retention ──────────────────────────────────────────────────────────────────
    out.push('### 7d. Value retention (classification v2)', '');
    if (ret.length === 0) out.push('_Pending: run value_retention_v2.sql._', '');
    else {
        const rows = [...w4Cohorts.keys()].sort().map((k) => {
            const l = w4Cohorts.get(k) ?? [];
            const open = sum(l, 'immature');
            const closed = w4Closed(k);
            const r = v2Rate(sum(l, 'achieved'), sum(l, 'eligible'));
            return [k.slice(0, 7), sum(l, 'members'), closed ? r.text : `${sum(l, 'achieved')}/${sum(l, 'eligible')} so far`,
                sum(l, 'achieved_lenient'),
                closed ? r.status : open > 0 ? `immature (${open} still inside the window)` : `immature (cohort window closes ${w4WindowEnd(k) || '?'})`];
        });
        const l28 = ret.filter((r) => str(r.metric) === 'l28');
        out.push(
            table(['Sign-up month', 'Accounts', 'Task on local days 22–28 (W4)', 'Lenient', 'Status'], rows), '',
            `L28 money-task users (last 28 complete local days): **${sum(l28, 'achieved')}** of ${sum(l28, 'members')} real accounts.`, '',
            `Cadence-adjusted retention (S5b): of accounts with a task 29–56 local days ago, ${s5bRate.text} also had one in the last 28 [${s5bRate.status}].`, '',
        );
    }

    // ── 7e. Expense journeys (PostHog) ───────────────────────────────────────────────────────
    out.push('### 7e. Expense journeys (PostHog, analytics_schema 2)', '');
    if (journeys.length === 0) out.push('_Pending: run expense_journeys_v2.hogql for each ISO week._', '');
    else {
        const rows = journeys.slice().sort((a, b) => str(a.week_start).localeCompare(str(b.week_start)) || str(a.os).localeCompare(str(b.os))).map((r) => {
            const w = str(r.week_start);
            const period = posthogPeriod(input, r);
            const completion = v2Rate(num(r.durable_people), num(r.started_people));
            const flows = num(r.started_journeys);
            const partial = coverageStatus(input, w, str(r.os));
            const status = [partial ?? completion.status, ...(period === 'provisional' ? ['provisional'] : [])].join(', ');
            return [
                shortRange(w, addDays(w, 6)), str(r.os, 'all'), num(r.started_people), completion.text, num(r.pending_people), num(r.lost_people),
                flows > 0 ? `${num(r.durable_journeys)}/${flows}` : '0/0',
                flows > 0 ? pct1(num(r.top_person_journeys) / flows) : 'n/a', num(r.immature_journeys), status,
            ];
        });
        const capped = cap(rows, 'journey');
        out.push(
            table(['Week (UTC)', 'OS', 'People who started (user_open)', 'Completed (durable, user-weighted)', 'Pending', 'Lost (offline)', 'Journeys durable (flow-weighted)', 'Heaviest person\'s share', 'Not yet folded (< 24 h)', 'Status'], capped.rows), capped.note, '',
            '_Completion = people with ≥ 1 durable journey ÷ people who started one. Durable = server confirmed, or every queued row synced within 7 days. A week is provisional until re-read a week later; partial coverage = fewer than 80% of that OS\'s active people sent schema 2._', '',
        );
    }

    // ── 7f. When ─────────────────────────────────────────────────────────────────────────────
    out.push('### 7f. When money tasks happen (local time, last 28 complete local days)', '');
    if (timing.length === 0) out.push('_Pending: run timing_v2.sql._', '');
    else {
        const rows = timing.slice()
            .sort((a, b) => [str(a.view), str(a.reminder_split), str(a.day_type), str(a.day_part)].join('|').localeCompare([str(b.view), str(b.reminder_split), str(b.day_type), str(b.day_part)].join('|')))
            .map((r) => [str(r.view), str(r.reminder_split), str(r.day_type), str(r.day_part), num(r.tasks), atLeast5(num(r.users)),
                num(r.users) < 5 ? '<5 accounts' : `${Math.round(num(r.user_normalised_share) * 1000) / 10}%`,
                num(r.users) < 5 ? 'insufficient sample' : 'ok']);
        const capped = cap(rows, 'cell');
        out.push(
            table(['View', 'Own reminder', 'Day type', 'Day part', 'Tasks', 'Accounts', 'User-normalised share', 'Status'], capped.rows), capped.note, '',
            '_User-normalised: each account\'s tasks weigh 1 in total. Both reminders default to 20:30, so a reminder-time decision reads the "other times" rows of the expense view, never the raw peak. Balance check-ins are not in the expense view._', '',
        );
    }

    // ── 7g. Measurement health ───────────────────────────────────────────────────────────────
    out.push('### 7g. Measurement health (S8a coverage, cutover, S8b)', '');
    if (coverage.length === 0) out.push('_Pending: run measurement_coverage_v2.hogql for each ISO week._', '');
    else {
        const rows = coverage.filter((r) => str(r.ota_update_id, '(all)') === '(all)')
            .sort((a, b) => str(a.week_start).localeCompare(str(b.week_start)) || str(a.os).localeCompare(str(b.os)))
            .map((r) => {
                const d = num(r.signed_in_active);
                const n = num(r.v2_senders);
                const status = d < MIN_RATE_D ? 'insufficient sample' : n / d >= CUTOVER_SHARE ? 'cutover-ready' : 'partial coverage';
                return [shortRange(str(r.week_start), addDays(str(r.week_start), 6)), str(r.os), d, v2Rate(n, d).text,
                    posthogPeriod(input, r) === 'provisional' ? `${status}, provisional` : status];
            });
        out.push(table(['Week (UTC)', 'OS', 'Signed-in active people', 'Sending analytics_schema 2', 'Status'], rows), '');
        out.push(cuts.map((c) => `- ${c.os}: ${c.week ? `cutover in the week of ${c.week}` : `legacy-only population so far (latest ${c.latest})`}`).join('\n'), '');
    }
    if (!cutoverDone) {
        out.push('_S8b reconciliation (PostHog vs DB) is not reported before cutover on every platform._');
    } else {
        const finals = journeys.filter((r) => str(r.os) === 'all' && posthogPeriod(input, r) === 'final').map((r) => str(r.week_start)).sort();
        const w = finals[finals.length - 1];
        if (!w) out.push('_S8b: pending (no final expense_journeys_v2 week)._');
        else {
            const ph = num(journeys.find((r) => str(r.week_start) === w && str(r.os) === 'all')?.server_confirmed_people);
            const db = sumWhere(weekly, 'week_start', w, 'expense_family_users');
            const ratio = db > 0 ? ph / db : null;
            out.push(table(['Week', 'PostHog people with a durable server-confirmed expense journey', 'DB accounts with an expense-family task', 'Ratio', 'Status'],
                [[shortRange(w, addDays(w, 6)), ph, db, ratio === null ? 'n/a' : (Math.round(ratio * 100) / 100).toString(),
                    ratio === null ? 'n/a' : ratio >= 0.9 && ratio <= 1.1 ? 'ok' : 'partial coverage']]), '',
            '_Aggregates side by side (PostHog persons vs DB accounts; UTC vs local weeks): no row-level join. Outside 0.9–1.1 every PostHog journey chart for that week is partial coverage._');
        }
    }
    return out.join('\n').trimEnd();
}

// ─── Entry points ───────────────────────────────────────────────────────────────────────────────

export function renderScorecard(input: ScorecardInput): string {
    const header = [
        `# Stash scorecard — read ${input.asOf}`,
        '',
        '**How to read this.** Every rate is `numerator/denominator (%)` with its cohort dates, market, build or flow and window. **immature** = some accounts are still inside the window: it is not a failure. **pending** = the file or query has not been supplied: it is not zero. Market, internal-flagged and US-geo are labels next to the numbers, not silent filters. Anonymous and registered funnels are separate. `unknown` is a category.',
        '',
        'Primary measure: **returning weekly value users** (section 4a), a new stricter baseline. Proposed decision thresholds (not forecasts): first-week repetition ≥ 20% and week-4 value retention ≥ 15%, each only after ≥ 50 eligible accounts.',
    ];
    return [header.join('\n'), populations(input), acquisition(input), funnels(input), repetition(input), repeatValue(input), revenue(input), health(input), founderWeekly(input)].join('\n\n') + '\n';
}

function todayUtc(): string {
    return new Date().toISOString().slice(0, 10);
}

export function main(argv: string[]): number {
    const dir = argv.find((a) => !a.startsWith('--'));
    const flag = argv.indexOf('--as-of');
    const asOf = flag !== -1 && argv[flag + 1] ? argv[flag + 1] : todayUtc();
    if (!dir || dayNumber(asOf) === null) {
        process.stderr.write('usage: node scripts/ops/scorecard/render.ts <folder> [--as-of YYYY-MM-DD]\n');
        return 2;
    }
    process.stdout.write(renderScorecard(loadScorecardFolder(dir, asOf)));
    return 0;
}

// Run only when invoked as `node .../render.ts` (not when jest imports it).
if (typeof process !== 'undefined' && /(^|[\\/])render\.ts$/.test(String(process.argv[1] ?? ''))) {
    process.exitCode = main(process.argv.slice(2));
}
