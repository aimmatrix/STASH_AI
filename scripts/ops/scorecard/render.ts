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

// ─── Entry points ───────────────────────────────────────────────────────────────────────────────

export function renderScorecard(input: ScorecardInput): string {
    const header = [
        `# Stash scorecard — read ${input.asOf}`,
        '',
        '**How to read this.** Every rate is `numerator/denominator (%)` with its cohort dates, market, build or flow and window. **immature** = some accounts are still inside the window: it is not a failure. **pending** = the file or query has not been supplied: it is not zero. Market, internal-flagged and US-geo are labels next to the numbers, not silent filters. Anonymous and registered funnels are separate. `unknown` is a category.',
        '',
        'Primary measure: **returning weekly value users** (section 4a), a new stricter baseline. Proposed decision thresholds (not forecasts): first-week repetition ≥ 20% and week-4 value retention ≥ 15%, each only after ≥ 50 eligible accounts.',
    ];
    return [header.join('\n'), populations(input), acquisition(input), funnels(input), repetition(input), repeatValue(input), revenue(input), health(input)].join('\n\n') + '\n';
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
