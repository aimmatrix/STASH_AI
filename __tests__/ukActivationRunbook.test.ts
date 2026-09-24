/**
 * __tests__/ukActivationRunbook.test.ts
 *
 * Safety lines in docs/deploy/uk-activation-2026-09.md that a copy edit must
 * not lose (W11 verification):
 *   - A free-path demote is undone within 10 minutes by the live promo top-up
 *     cron (`promo-all-pro-topup-aug2026`, every 10 min, matches exactly the
 *     demoted row), so every demote step pauses it and the runbook re-enables it.
 *   - lifecycle-push's "dry run" is only a dry run on the NEW code: the old
 *     function ignores the body and does a real run. So 100450 (which makes
 *     the old function mail almost every new user) is applied only after a
 *     preview came back with dry_run true, and the deploy loop stops on a
 *     failed deploy, not just a failed check.
 */
import { readFileSync } from 'node:fs';
import { join } from 'node:path';

const runbook = readFileSync(join(__dirname, '..', 'docs', 'deploy', 'uk-activation-2026-09.md'), 'utf8');

function section(from: string, to: string): string {
    const start = runbook.indexOf(from);
    const end = runbook.indexOf(to, start + from.length);
    expect(start).toBeGreaterThan(-1);
    expect(end).toBeGreaterThan(start);
    return runbook.slice(start, end);
}

const PAUSE = "select cron.alter_job((select jobid from cron.job where jobname = 'promo-all-pro-topup-aug2026'), active := false);";
const RESUME = "select cron.alter_job((select jobid from cron.job where jobname = 'promo-all-pro-topup-aug2026'), active := true);";

describe('free-path demotes vs the promo top-up cron', () => {
    it('2.4 pauses the top-up before the probe demote and re-enables it', () => {
        const probe = section('### 2.4 Hard gate', '### 2.5');
        expect(probe.indexOf(PAUSE)).toBeGreaterThan(-1);
        expect(probe.indexOf(PAUSE)).toBeLessThan(probe.indexOf('update public.profiles'));
        expect(probe).toContain(RESUME);
        // A missing ledger row means re-demote and retry, not "wait for 1 Oct".
        expect(probe).not.toContain('redo after 1 Oct');
        expect(probe).toMatch(/re-run the demote/);
    });

    it('2.5 checks the top-up is paused before demoting, and re-checks is_pro before each check', () => {
        const sim = section('### 2.5 On a spare simulator', '## 3.');
        expect(sim).toContain("select jobname, active from cron.job where jobname = 'promo-all-pro-topup-aug2026';   -- false (paused)");
        expect(sim).toContain("select id, is_pro, referral_pro_until from public.profiles where id in ('<ANON_ID>', '<TEST_ACCOUNT_ID>');");
    });

    it('4.1 runs its free-path checks with the top-up paused', () => {
        const ota = section('### 4.1 ', '### 4.2');
        expect(ota).toContain('with the promo top-up paused (2.4)');
        expect(ota).toMatch(/For the demoted case, pause the top-up\s+\(2\.4\)/);
    });
});

describe('lifecycle-push deploy before 100450', () => {
    const lifecycle = section('### 3.3 Lifecycle', '### 3.4');

    it('the deploy loop stops on a failed deploy, not only on a failed check', () => {
        expect(lifecycle).toMatch(/deno check supabase\/functions\/\$f\/index\.ts \\\s*&& supabase functions deploy \$f --project-ref inilmwnucqhxdnznlidt \\\s*\|\| \{ echo "STOPPED at \$f/);
        expect(lifecycle).not.toMatch(/\|\| break\s*# add --unstable on Deno 1\.x\s*\n\s*supabase functions deploy/);
    });

    it('100450 is applied only after a preview answered with dry_run true', () => {
        const proof = lifecycle.indexOf("content::jsonb ->> 'dry_run' as dry_run from net._http_response");
        const apply = lifecycle.indexOf('apply `20260923100450_lifecycle_activation_real_expense`');
        expect(proof).toBeGreaterThan(-1);
        expect(apply).toBeGreaterThan(proof);
        expect(lifecycle).toContain('Only after that `dry_run = true`');
    });

    it('the step 5 preview reads dry_run too', () => {
        expect(lifecycle).toContain("select status_code, content::jsonb ->> 'dry_run' as dry_run, content::jsonb -> 'cohort' as cohort,");
    });
});
