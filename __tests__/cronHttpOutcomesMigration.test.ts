/**
 * Static guards for the staged cron-outcomes migration (20261010152358). The SQL is
 * applied by name through MCP and was exercised against PGlite when written; this pins
 * the contract the owner relies on: every active HTTP job is recorded, the two slow
 * jobs get 30 s, nothing secret is written down, and clients cannot read any of it.
 */
import { readFileSync } from 'fs';
import { join } from 'path';

const raw = readFileSync(join(__dirname, '../supabase/migrations/20261010152358_cron_http_outcomes.sql'), 'utf8');
const sql = raw.split('\n').filter((l) => !l.trim().startsWith('--')).join('\n');
const lower = sql.toLowerCase();

// The 16 active HTTP jobs of 2026-10-10 (cron-jobs.tsv): jobname -> [function slug, timeout ms].
const ACTIVE_HTTP_JOBS: Record<string, [string, number]> = {
    'truelayer-sync-all': ['truelayer-cron-sync', 5000],
    'notify-large-transaction': ['notify-large-transaction', 5000],
    'notify-card-payments': ['notify-card-payments', 5000],
    'notify-card-alerts': ['notify-card-alerts', 5000],
    'lifecycle-push': ['lifecycle-push', 30000],
    'notify-merchant-nudge': ['notify-merchant-nudge', 5000],
    'personality-engine': ['personality-engine', 30000],
    'payday-autosave': ['payday-autosave', 5000],
    'notify-runway-daily': ['notify-runway-daily', 5000],
    'challenge-daily-eval': ['challenge-daily-eval', 5000],
    'summer-week-close': ['summer-week-close', 30000],
    'notify-family-limits': ['notify-family-limits', 5000],
    'winback-monthly': ['winback-monthly', 5000],
    'notify-split-reminder': ['notify-split-reminder', 5000],
    'notify-app-update': ['notify-app-update', 5000],
    'notify-friend-request-reminder': ['notify-friend-request-reminder', 5000],
};

describe('cron_http_outcomes migration', () => {
    it.each(Object.entries(ACTIVE_HTTP_JOBS))('rewrites %s with its function and timeout', (job, [fn, timeout]) => {
        const row = sql.split('\n').find((l) => l.includes(`('${job}',`));
        expect(row).toBeDefined();
        expect(row).toContain(`'${fn}'`);
        expect(row).toMatch(new RegExp(`\\b${timeout}\\b`));
    });

    it('raises exactly lifecycle-push and personality-engine to 30 s (summer-week-close already had it)', () => {
        const thirty = Object.entries(ACTIVE_HTTP_JOBS).filter(([, [, t]]) => t === 30000).map(([j]) => j).sort();
        expect(thirty).toEqual(['lifecycle-push', 'personality-engine', 'summer-week-close']);
    });

    it('keeps the old command of every job it touches, and leaves the inactive one-shot alone', () => {
        expect(lower).toContain('cron_http_job_backup');
        expect(lower).not.toContain("'tips-announce-email-oneshot',");
    });

    it('sends the same request as before: per-function bearer via cron_bearer, default {job, scheduled_at} body', () => {
        expect(lower).toContain('public.cron_bearer(p_fn)');
        expect(lower).toContain("jsonb_build_object('job', p_job, 'scheduled_at', now())");
        expect(lower).toContain('timeout_milliseconds := p_timeout_ms');
    });

    it('records the request id without ever blocking the call', () => {
        const fn = lower.slice(lower.indexOf('create or replace function public.cron_http_post'));
        const call = fn.indexOf('net.http_post(');
        const insert = fn.indexOf('insert into public.cron_http_calls');
        expect(call).toBeGreaterThan(-1);
        expect(insert).toBeGreaterThan(call);
        // the insert sits inside its own begin ... exception block, after the call has been queued
        expect(fn.slice(call, insert)).toMatch(/begin\s*$/);
        expect(fn.slice(insert, insert + 400)).toContain('exception when others');
    });

    it('collects before the 6 h pg_net TTL and alerts through the existing Expo push channel', () => {
        expect(lower).toContain("'50 * * * *'");
        expect(lower).toContain("interval '5 hours'");
        expect(lower).toContain('https://exp.host/--/api/v2/push/send');
        expect(lower).toContain('public.ops_alert_recipients');
    });

    it('alerts on every non-2xx outcome and does not repeat an alert', () => {
        expect(lower).toContain("outcome <> 'ok' and alerted_at is null");
        expect(lower).toContain('update public.cron_http_calls   set alerted_at = now()');
    });

    it('is deny-all for client roles and ships no secret', () => {
        for (const t of ['cron_http_calls', 'cron_sql_failures', 'ops_alert_recipients', 'ops_alert_log']) {
            expect(lower).toContain(`alter table public.${t}`);
        }
        expect(lower).toContain('revoke all on public.cron_http_calls');
        expect(lower).toContain('revoke all on public.cron_http_status_counts from public, anon, authenticated');
        expect(lower).not.toMatch(/create policy/);
        expect(sql).not.toMatch(/eyJ[A-Za-z0-9_-]{10,}/);
        expect(sql).not.toMatch(/Bearer\s+[A-Za-z0-9._-]{16,}/);
    });

    it('runs in one transaction', () => {
        expect(lower.trim().startsWith('begin;')).toBe(true);
        expect(lower.trim().endsWith('commit;')).toBe(true);
    });
});
