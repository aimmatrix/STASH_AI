// Pins the email policy shared by _shared/email.ts and lifecycle-push:
// transactional vs marketing classification, the cap exemption, Resend tag
// sanitising, the gate's pre-send decisions (order, and what a failed lookup
// becomes), what a lifecycle claim does with each gate result, and that the
// SQL classifier (migration 100400) mirrors the TypeScript lists exactly.
// email.ts itself is Deno (not importable here), so the last block guards the
// few lines of it that wire these pure helpers in.

import { readFileSync, readdirSync } from 'fs';
import { join } from 'path';

import {
    CAMPAIGN_CAP_WINDOW_DAYS,
    CAP_EXEMPT_TOUCH_KEYS,
    CAP_WINDOW_DAYS,
    CAP_WINDOW_HOURS,
    SEND_LOG_ON_CONFLICT,
    TRANSACTIONAL_TOUCH_KEYS,
    TRANSACTIONAL_TOUCH_PREFIXES,
    capBlocksSend,
    capIgnoredTouchKeys,
    capLookbackStartIso,
    capWindowStartIso,
    classifyEmailTouch,
    isCampaignTouch,
    isCapExempt,
    isMissingColumnError,
    lifecycleEmailClaimAction,
    postgrestInList,
    resendTagValue,
    runPreSendChecks,
    sendLogRow,
    canonicalAttributionCampaign,
    withEmailAttribution,
    type CheckAnswer,
    type PreSendChecks,
    type SendResult,
} from '../supabase/functions/_shared/emailPolicy';

const MIGRATION_100400 = readFileSync(
    join(__dirname, '../supabase/migrations/20260923100400_lifecycle_messages_email_class.sql'),
    'utf8',
);

const EMAIL_TS = readFileSync(join(__dirname, '../supabase/functions/_shared/email.ts'), 'utf8');

/** The body of public.lifecycle_message_email_class(), comments stripped. */
function classifierBody(): string {
    const code = MIGRATION_100400
        .split('\n')
        .filter((line) => !line.trimStart().startsWith('--'))
        .join('\n');
    const start = code.indexOf('CREATE OR REPLACE FUNCTION public.lifecycle_message_email_class');
    expect(start).toBeGreaterThanOrEqual(0);
    const bodyStart = code.indexOf('$$', start);
    const bodyEnd = code.indexOf('$$', bodyStart + 2);
    return code.slice(bodyStart + 2, bodyEnd);
}

describe('classifyEmailTouch', () => {
    it('classifies every transactional key and prefix as transactional', () => {
        for (const key of TRANSACTIONAL_TOUCH_KEYS) expect(classifyEmailTouch(key)).toBe('transactional');
        expect(classifyEmailTouch('friend_request:3ac5d38d-8ef8-48ec-b631-5a16681d2ebc')).toBe('transactional');
        expect(classifyEmailTouch('split_bill_invite:50fd1e6f:abeacd54')).toBe('transactional');
        expect(classifyEmailTouch('iou_mirror:bill-1')).toBe('transactional');
        expect(classifyEmailTouch('adhoc:crash_apology:2026-09')).toBe('transactional');
    });

    it('classifies everything else, including the welcome, as marketing', () => {
        for (const key of [
            'email:welcome', 'email:promo_ending', 'email_d3_no_log', 'email_d3_trial', 'email_d7_invite',
            'adhoc:update_ios:2026-09', 'adhoc:no_expense_backlog:2026-10', 'adhoc_winback_7d:2026-09',
            'finish_signup:2026-09', 'promo:sep2026_giveaway_teaser', 'review_ask:app_store_v1',
            'tips:sep2026_three_things', 'winback:1', '',
        ]) {
            expect(classifyEmailTouch(key)).toBe('marketing');
        }
    });

    it('matches prefixes literally (an underscore is not a wildcard)', () => {
        expect(classifyEmailTouch('friendXrequest:abc')).toBe('marketing');
        expect(classifyEmailTouch('friend_request')).toBe('marketing'); // no ':' suffix
        expect(classifyEmailTouch('xfriend_request:abc')).toBe('marketing');
    });
});

describe('frequency cap', () => {
    it('is 7 days and exempts the trigger welcome plus the retired drip welcome and day-1 email', () => {
        expect(CAP_WINDOW_DAYS).toBe(7);
        expect(CAP_WINDOW_HOURS).toBe(168);
        expect([...CAP_EXEMPT_TOUCH_KEYS]).toEqual(['email:welcome', 'email_welcome', 'email_d1_setup']);
        expect(isCapExempt('email:welcome')).toBe(true);
        // Retired by D8; their pre-deploy rows must not cap the day-3 email.
        expect(isCapExempt('email_welcome')).toBe(true);
        expect(isCapExempt('email_d1_setup')).toBe(true);
        for (const key of ['email_d3_no_log', 'email_d3_trial', 'email_d7_invite', 'email_d14_winback', 'adhoc:no_expense_backlog:2026-10']) {
            expect(isCapExempt(key)).toBe(false);
        }
    });

    it("the cap query ignores the caller's own key first, then every exempt key", () => {
        // Without the own key a claimed lifecycle-push send sees its own claim
        // row and caps itself, so nothing from the drip would ever go out.
        const ignored = capIgnoredTouchKeys('email_d3_no_log');
        expect(ignored[0]).toBe('email_d3_no_log');
        expect(ignored).toEqual(['email_d3_no_log', ...CAP_EXEMPT_TOUCH_KEYS]);
        // An exempt caller is not listed twice.
        expect(capIgnoredTouchKeys('email:welcome')).toEqual([...CAP_EXEMPT_TOUCH_KEYS]);
    });

    it('builds a quoted PostgREST in-list that a value cannot break out of', () => {
        expect(postgrestInList(capIgnoredTouchKeys('adhoc:no_expense_backlog:2026-10')))
            .toBe('("adhoc:no_expense_backlog:2026-10","email:welcome","email_welcome","email_d1_setup")');
        expect(postgrestInList(['a"b\\c'])).toBe('("abc")');
    });

    it('counts sends strictly inside the last 7 days', () => {
        const now = Date.UTC(2026, 9, 9, 10, 0, 0);
        expect(capWindowStartIso(now)).toBe('2026-10-02T10:00:00.000Z');
    });
});

describe('campaign cap (one mass email per person per 30 days, plan D1)', () => {
    const now = Date.UTC(2026, 9, 1, 10, 0, 0); // the 1 Oct win-back run
    const daysAgo = (d: number) => new Date(now - d * 86_400_000).toISOString();

    it('treats every marketing touch except the new-user drip as a campaign', () => {
        expect(CAMPAIGN_CAP_WINDOW_DAYS).toBe(30);
        for (const key of ['winback_monthly:1', 'adhoc:pro_ending:2026-09', 'adhoc:no_expense_backlog:2026-10',
            'tips:sep2026_three_things', 'promo:sep2026_giveaway_teaser', 'review_ask:app_store_v1',
            'finish_signup:2026-09', 'adhoc_winback_7d:2026-09']) {
            expect(isCampaignTouch(key)).toBe(true);
        }
        for (const key of ['email_d3_no_log', 'email_d3_trial', 'email_d7_invite', 'email_d14_winback',
            'email:welcome', 'email_welcome', 'email_d1_setup', 'email:pro_thanks', 'friend_request:x', 'adhoc:crash_apology:2026-09']) {
            expect(isCampaignTouch(key)).toBe(false);
        }
    });

    it('exempts the pro_offer campaign from the 30-day cap but keeps the 7-day cap', () => {
        const key = 'adhoc:pro_offer:2026-10';
        expect(isCampaignTouch(key)).toBe(false);
        expect(capLookbackStartIso(key, now)).toBe(capWindowStartIso(now));
        // pro_ending 27 Sep (4 days before the 1 Oct run) no longer blocks it ...
        expect(capBlocksSend(key, [{ touch_key: 'adhoc:pro_ending:2026-09', sent_at: daysAgo(30) }], now)).toBe(false);
        // ... but any marketing email in the last 7 days still does.
        expect(capBlocksSend(key, [{ touch_key: 'tips:x', sent_at: daysAgo(2) }], now)).toBe(true);
    });

    it('looks back 30 days for a campaign and 7 for the drip', () => {
        expect(capLookbackStartIso('winback_monthly:1', now)).toBe('2026-09-01T10:00:00.000Z');
        expect(capLookbackStartIso('email_d3_no_log', now)).toBe(capWindowStartIso(now));
    });

    it('holds the 1 Oct win-back for anyone who got pro_ending on 27 Sep', () => {
        expect(capBlocksSend('winback_monthly:1', [{ touch_key: 'adhoc:pro_ending:2026-09', sent_at: daysAgo(4) }], now)).toBe(true);
        // 29 days later it is still held; at 31 it is not (the lookup never returns it).
        expect(capBlocksSend('winback_monthly:1', [{ touch_key: 'tips:sep2026_three_things', sent_at: daysAgo(29) }], now)).toBe(true);
        expect(capBlocksSend('winback_monthly:1', [], now)).toBe(false);
    });

    it('never lets the drip block a campaign after 7 days, nor a campaign block the drip after 7 days', () => {
        expect(capBlocksSend('winback_monthly:1', [{ touch_key: 'email_d7_invite', sent_at: daysAgo(10) }], now)).toBe(false);
        expect(capBlocksSend('email_d3_no_log', [{ touch_key: 'adhoc:pro_ending:2026-09', sent_at: daysAgo(10) }], now)).toBe(false);
    });

    it('keeps the 7-day cap for every marketing email', () => {
        expect(capBlocksSend('email_d3_no_log', [{ touch_key: 'adhoc:pro_ending:2026-09', sent_at: daysAgo(2) }], now)).toBe(true);
        expect(capBlocksSend('winback_monthly:1', [{ touch_key: 'email_d7_invite', sent_at: daysAgo(3) }], now)).toBe(true);
    });
});

describe('send log row', () => {
    it("upserts on lifecycle_messages' unique key with a fresh sent_at and the provider id", () => {
        expect(SEND_LOG_ON_CONFLICT).toBe('user_id,touch_key,channel');
        expect(sendLogRow('u1', 'email_d3_no_log', 're_123', '2026-10-01T09:00:00.000Z')).toEqual({
            user_id: 'u1',
            touch_key: 'email_d3_no_log',
            channel: 'email',
            sent_at: '2026-10-01T09:00:00.000Z',
            provider_message_id: 're_123',
        });
        // email_class is left to the classify trigger (migration 100400).
        expect(Object.keys(sendLogRow('u1', 'k', null, 'now'))).not.toContain('email_class');
    });
});

describe('runPreSendChecks', () => {
    type CheckName = keyof PreSendChecks;
    const PASSING: Record<CheckName, CheckAnswer> = {
        isSuppressed: false,
        hasMarketingConsent: true,
        hasConfirmedEmail: true,
        alreadySent: false,
        isMarketingCapped: false,
    };

    /** Stub lookups that record the order they were called in. */
    function stubs(overrides: Partial<Record<CheckName, CheckAnswer>> = {}) {
        const calls: CheckName[] = [];
        const answers = { ...PASSING, ...overrides };
        const make = (name: CheckName) => async () => {
            calls.push(name);
            return answers[name];
        };
        const checks: PreSendChecks = {
            isSuppressed: make('isSuppressed'),
            hasMarketingConsent: make('hasMarketingConsent'),
            hasConfirmedEmail: make('hasConfirmedEmail'),
            alreadySent: make('alreadySent'),
            isMarketingCapped: make('isMarketingCapped'),
        };
        return { checks, calls };
    }

    const marketing = { touchKey: 'email_d3_no_log', emailClass: 'marketing' as const };

    it('runs suppression → consent → confirmation → once → cap, and lets a clean send through', async () => {
        const { checks, calls } = stubs();
        await expect(runPreSendChecks({ ...marketing, once: true }, checks)).resolves.toBeNull();
        expect(calls).toEqual(['isSuppressed', 'hasMarketingConsent', 'hasConfirmedEmail', 'alreadySent', 'isMarketingCapped']);
    });

    it('maps each negative answer to its refusal and stops there', async () => {
        const cases: [Partial<Record<CheckName, CheckAnswer>>, SendResult, CheckName[]][] = [
            [{ isSuppressed: true }, 'suppressed', ['isSuppressed']],
            [{ hasMarketingConsent: false }, 'opted_out', ['isSuppressed', 'hasMarketingConsent']],
            [{ hasConfirmedEmail: false }, 'unconfirmed', ['isSuppressed', 'hasMarketingConsent', 'hasConfirmedEmail']],
            [{ alreadySent: true }, 'already_sent', ['isSuppressed', 'hasMarketingConsent', 'hasConfirmedEmail', 'alreadySent']],
            [{ isMarketingCapped: true }, 'capped', ['isSuppressed', 'hasMarketingConsent', 'hasConfirmedEmail', 'alreadySent', 'isMarketingCapped']],
        ];
        for (const [overrides, expected, expectedCalls] of cases) {
            const { checks, calls } = stubs(overrides);
            await expect(runPreSendChecks({ ...marketing, once: true }, checks)).resolves.toBe(expected);
            expect(calls).toEqual(expectedCalls);
        }
    });

    it('turns EVERY failed lookup into send_failed, which releases a lifecycle claim', async () => {
        // A failed suppression or consent read used to come back as
        // 'suppressed' / 'opted_out', which KEEPS the claim and spends the touch.
        for (const name of Object.keys(PASSING) as CheckName[]) {
            const { checks } = stubs({ [name]: null });
            const result = await runPreSendChecks({ ...marketing, once: true }, checks);
            expect({ name, result }).toEqual({ name, result: 'send_failed' });
            expect(lifecycleEmailClaimAction(result!)).toBe('release');
        }
    });

    it('skips the once check for a claimed send (its own claim row is the dedupe)', async () => {
        const { checks, calls } = stubs({ alreadySent: true });
        await expect(runPreSendChecks({ ...marketing, once: true, claimed: true }, checks)).resolves.toBeNull();
        expect(calls).not.toContain('alreadySent');
    });

    it('skips the once check when once is not set', async () => {
        const { checks, calls } = stubs({ alreadySent: true });
        await expect(runPreSendChecks(marketing, checks)).resolves.toBeNull();
        expect(calls).not.toContain('alreadySent');
    });

    it('never caps an exempt touch', async () => {
        for (const touchKey of CAP_EXEMPT_TOUCH_KEYS) {
            const { checks, calls } = stubs({ isMarketingCapped: true });
            await expect(runPreSendChecks({ touchKey, emailClass: 'marketing' }, checks)).resolves.toBeNull();
            expect(calls).not.toContain('isMarketingCapped');
        }
    });

    it('checks only suppression (and once) for transactional mail', async () => {
        const { checks, calls } = stubs({ hasMarketingConsent: false, hasConfirmedEmail: false, isMarketingCapped: true });
        await expect(runPreSendChecks({ touchKey: 'email:password_changed', emailClass: 'transactional', once: true }, checks)).resolves.toBeNull();
        expect(calls).toEqual(['isSuppressed', 'alreadySent']);
    });
});

describe('resendTagValue', () => {
    it('keeps ASCII letters, digits, _ and -', () => {
        expect(resendTagValue('email_d3_no_log')).toBe('email_d3_no_log');
        expect(resendTagValue('a-B_9')).toBe('a-B_9');
    });

    it('replaces every other character with _', () => {
        expect(resendTagValue('adhoc:no_expense_backlog:2026-10')).toBe('adhoc_no_expense_backlog_2026-10');
        expect(resendTagValue('email:welcome')).toBe('email_welcome');
        expect(resendTagValue('a b.c/é')).toBe('a_b_c__');
    });

    it('caps the value at 256 characters', () => {
        expect(resendTagValue('x'.repeat(300))).toHaveLength(256);
        expect(resendTagValue(`split_bill_invite:${'a'.repeat(400)}`)).toMatch(/^[A-Za-z0-9_-]{256}$/);
    });
});

describe('lifecycleEmailClaimAction', () => {
    const ALL: SendResult[] = [
        'sent', 'suppressed', 'opted_out', 'unsendable', 'send_failed',
        'no_unsubscribe', 'disabled', 'already_sent', 'capped', 'unconfirmed',
    ];

    it('keeps the claim when the touch went out', () => {
        for (const r of ['sent', 'already_sent'] as SendResult[]) {
            expect(lifecycleEmailClaimAction(r)).toBe('keep');
        }
    });

    it('keeps the claim but marks it unsent when nothing went out and nothing can', () => {
        // Otherwise the trigger's 'marketing' class would hold the 7-day cap
        // on the user's other marketing email and count as a send.
        for (const r of ['suppressed', 'opted_out', 'unsendable', 'unconfirmed'] as SendResult[]) {
            expect(lifecycleEmailClaimAction(r)).toBe('keep_unsent');
        }
    });

    it('lifecycle-push nulls the class of an unsent claim, which the cap query never counts', () => {
        const push = readFileSync(join(__dirname, '../supabase/functions/lifecycle-push/index.ts'), 'utf8');
        expect(push).toContain("claimAction === 'keep_unsent'");
        expect(push).toContain(".update({ email_class: null }).eq('id', claimId)");
        expect(EMAIL_TS).toContain(".eq('email_class', 'marketing')");
    });

    it('releases the claim when a later run may succeed', () => {
        for (const r of ['send_failed', 'disabled', 'no_unsubscribe', 'capped'] as SendResult[]) {
            expect(lifecycleEmailClaimAction(r)).toBe('release');
        }
    });

    it('answers for every result', () => {
        for (const r of ALL) expect(['keep', 'keep_unsent', 'release']).toContain(lifecycleEmailClaimAction(r));
    });
});

describe('isMissingColumnError (email_class before migration 100400)', () => {
    it('recognises Postgres 42703 and the PostgREST message', () => {
        expect(isMissingColumnError({ code: '42703', message: 'column lifecycle_messages.email_class does not exist' })).toBe(true);
        expect(isMissingColumnError({ message: 'column lifecycle_messages.email_class does not exist' })).toBe(true);
    });

    it('treats every other error as a failed lookup', () => {
        expect(isMissingColumnError({ code: '57014', message: 'statement timeout' })).toBe(false);
        expect(isMissingColumnError({ code: 'PGRST301', message: 'JWT expired' })).toBe(false);
        expect(isMissingColumnError(null)).toBe(false);
    });

    it('the cap check reads a missing column as not capped, and any other error as a refusal', () => {
        const cap = EMAIL_TS.slice(EMAIL_TS.indexOf('async function isMarketingCapped'));
        const body = cap.slice(0, cap.indexOf('\n}\n'));
        expect(body).toMatch(/if \(isMissingColumnError\(error\)\) \{[\s\S]*?return false;/);
        expect(body.indexOf('isMissingColumnError(error)')).toBeLessThan(body.indexOf('return null;'));
    });
});

describe('migration 100400 mirrors the TypeScript lists', () => {
    const body = classifierBody();

    it('lists every transactional key', () => {
        for (const key of TRANSACTIONAL_TOUCH_KEYS) expect(body).toContain(`'${key}'`);
    });

    it('matches every transactional prefix with starts_with', () => {
        for (const prefix of TRANSACTIONAL_TOUCH_PREFIXES) {
            expect(body).toContain(`starts_with(p_touch_key, '${prefix}')`);
        }
    });

    it('has no transactional literal that TypeScript does not know', () => {
        const literals = [...body.matchAll(/'([^']*)'/g)].map((m) => m[1]);
        const known = new Set<string>([
            ...TRANSACTIONAL_TOUCH_KEYS, ...TRANSACTIONAL_TOUCH_PREFIXES, 'transactional', 'marketing',
        ]);
        for (const lit of literals) expect(known.has(lit)).toBe(true);
    });

    it('never uses LIKE (an underscore would be a wildcard)', () => {
        expect(body).not.toMatch(/\blike\b/i);
    });

    it('classifies only email rows, in a BEFORE INSERT trigger, and backfills', () => {
        expect(MIGRATION_100400).toMatch(/IF NEW\.channel = 'email' AND NEW\.email_class IS NULL THEN/);
        expect(MIGRATION_100400).toMatch(/BEFORE INSERT ON public\.lifecycle_messages/);
        expect(MIGRATION_100400).toMatch(/UPDATE public\.lifecycle_messages\s+SET email_class = public\.lifecycle_message_email_class\(touch_key\)\s+WHERE channel = 'email'/);
        // The backfill runs on the first apply only: after lifecycle-push is
        // live, NULL = "claim kept, nothing sent", and a re-run must keep it.
        const backfill = MIGRATION_100400.indexOf('UPDATE public.lifecycle_messages');
        const guard = MIGRATION_100400.lastIndexOf("tgname = 'trg_lifecycle_messages_classify'", backfill);
        expect(guard).toBeGreaterThan(-1);
        expect(MIGRATION_100400.slice(guard - 200, backfill)).toMatch(/IF NOT EXISTS \(\s+SELECT 1 FROM pg_trigger/);
        expect(backfill).toBeLessThan(MIGRATION_100400.indexOf('CREATE TRIGGER trg_lifecycle_messages_classify'));
    });
});

describe('email.ts wires the pure policy in', () => {
    /** Source of one top-level `async function name(...)` up to the next one. */
    function fnSource(name: string): string {
        const start = EMAIL_TS.indexOf(`async function ${name}(`);
        expect(start).toBeGreaterThanOrEqual(0);
        const next = EMAIL_TS.indexOf('\nasync function ', start + 1);
        const nextExport = EMAIL_TS.indexOf('\nexport ', start + 1);
        const ends = [next, nextExport].filter((i) => i > 0);
        return EMAIL_TS.slice(start, ends.length > 0 ? Math.min(...ends) : undefined);
    }

    it('sendRawProductEmail decides through runPreSendChecks before anything is sent', () => {
        const gate = EMAIL_TS.indexOf('await runPreSendChecks(');
        expect(gate).toBeGreaterThan(EMAIL_TS.indexOf('export async function sendRawProductEmail('));
        expect(gate).toBeLessThan(EMAIL_TS.indexOf('await fetch(RESEND_API_URL'));
        // It passes claimed and once through, and returns the refusal as-is.
        expect(EMAIL_TS).toMatch(/runPreSendChecks\(\s*\{ touchKey: args\.touchKey, emailClass: args\.emailClass, once: args\.once, claimed: args\.claimed \}/);
        expect(EMAIL_TS).toMatch(/if \(refusal !== null\) return refusal;/);
    });

    it('every lookup answers CheckAnswer and returns null (never true/false) when it fails', () => {
        for (const name of ['isSuppressed', 'hasMarketingConsent', 'hasConfirmedEmail', 'alreadySent', 'isMarketingCapped']) {
            const src = fnSource(name);
            expect(src).toMatch(new RegExp(`async function ${name}\\([^)]*\\): Promise<CheckAnswer>`));
            expect(src).not.toMatch(/if \(error[^)]*\) \{[^}]*return (true|false);/);
            expect(src).toMatch(/return null;/);
        }
    });

    it("the cap query leaves out the caller's own key and the exempt keys", () => {
        const src = fnSource('isMarketingCapped');
        expect(src).toContain(".not('touch_key', 'in', postgrestInList(capIgnoredTouchKeys(touchKey)))");
        expect(src).toContain(".eq('email_class', 'marketing')");
        expect(src).toContain(".gt('sent_at', capLookbackStartIso(touchKey, now))");
        expect(src).toContain('return capBlocksSend(touchKey,');
    });

    it('the send log upserts the claim row with the provider message id', () => {
        const src = fnSource('logSend');
        expect(src).toContain('sendLogRow(userId, touchKey, providerMessageId,');
        expect(src).toContain('.upsert(row, { onConflict: SEND_LOG_ON_CONFLICT })');
    });
});

describe('every transactional sender in supabase/functions is covered', () => {
    // A sender that passes emailClass: 'transactional' must write a touch key the
    // classifier knows, or its rows would count toward the marketing cap.
    const functionsDir = join(__dirname, '../supabase/functions');

    function transactionalTouchKeys(): string[] {
        const found: string[] = [];
        for (const fn of readdirSync(functionsDir)) {
            let src: string;
            try {
                src = readFileSync(join(functionsDir, fn, 'index.ts'), 'utf8');
            } catch {
                continue;
            }
            // touchKey: `prefix:${...}` or 'literal', within a few lines of emailClass: 'transactional'.
            const re = /touchKey:\s*[`'"]([^`'"$]*)[\s\S]{0,400}?emailClass:\s*'transactional'/g;
            for (const m of src.matchAll(re)) found.push(m[1]);
        }
        return found;
    }

    it('finds the known senders', () => {
        const keys = transactionalTouchKeys();
        for (const prefix of ['friend_request:', 'split_bill_invite:', 'iou_mirror:', 'adhoc:crash_apology:']) {
            expect(keys.some((k) => k.startsWith(prefix))).toBe(true);
        }
    });

    it('classifies each of them as transactional', () => {
        for (const key of transactionalTouchKeys()) {
            expect({ key, cls: classifyEmailTouch(`${key}x`) }).toEqual({ key, cls: 'transactional' });
        }
    });
});

describe('adhoc-email dry run reports what the real send would do', () => {
    const ADHOC = readFileSync(join(__dirname, '../supabase/functions/adhoc-email/index.ts'), 'utf8');
    const dry = ADHOC.slice(ADHOC.indexOf('if (body.dry_run) {'), ADHOC.indexOf('if (preview) {'));

    it('runs the same cap query as the gate, for marketing campaigns that are not exempt', () => {
        expect(dry).toContain("const checkCap = isMarketing && !isCapExempt(campaign.touchKey);");
        expect(dry).toContain(".eq('email_class', 'marketing')");
        expect(dry).toContain(".gt('sent_at', capLookbackStartIso(campaign.touchKey, now))");
        expect(dry).toContain(".not('touch_key', 'in', postgrestInList(capIgnoredTouchKeys(campaign.touchKey)))");
        expect(dry).toContain('capBlocksSend(campaign.touchKey, rows, now)');
    });

    it('checks marketing consent too, and leaves capped and opted-out people out of would_send', () => {
        expect(dry).toContain("supabase.from('user_notification_prefs').select('user_id, notify_lifecycle_email')");
        expect(dry).toMatch(/const blocked = \(r: Recipient\) =>\s+suppressed\.has\(r\.email!\.toLowerCase\(\)\) \|\| alreadySent\.has\(r\.id\) \|\| optedOut\.has\(r\.id\) \|\| capped\.has\(r\.id\);/);
        expect(dry).toContain('.filter((r) => !blocked(r))');
        expect(dry).toContain('would_be_capped:');
        expect(dry).toContain('opted_out:');
    });

    it('lists ids, never email addresses (the body lands in net._http_response)', () => {
        const wouldSend = dry.slice(dry.indexOf('would_send: sendable'), dry.indexOf('suppressed: sendable'));
        expect(wouldSend).toContain('.map((r) => ({ id: r.id, greeting: greeting(r) }))');
        expect(wouldSend).not.toMatch(/email:/);
    });

    it('fails the dry run on a lookup error instead of overstating would_send', () => {
        expect(dry).toContain("return json({ error: 'dry_run_consent_lookup_failed'");
        expect(dry).toContain("if (capRes.error && !isMissingColumnError(capRes.error)) {");
    });
});

const UUID_A = '3f2b8c1e-9a4d-4e7b-8c21-5d6e7f8a9b0c';
const UUID_B = 'a1b2c3d4-e5f6-4789-abcd-ef0123456789';

describe('canonicalAttributionCampaign drops recipient ids and dates', () => {
    it.each([
        [`friend_request:${UUID_A}:reminder`, 'friend_request:reminder'],
        [`split_bill_invite:${UUID_A}:${UUID_B}`, 'split_bill_invite'],
        ['adhoc:pro_ending:2026-09', 'adhoc:pro_ending'],
        ['tips:sep2026_three_things', 'tips:sep2026_three_things'],
    ])('%s -> %s', (raw, expected) => {
        expect(canonicalAttributionCampaign(raw)).toBe(expected);
    });

    it('drops hex ids, numeric ids, emails and domains, lowercases, and can come out empty', () => {
        expect(canonicalAttributionCampaign('Friend_Request:deadbeef01:Reminder')).toBe('friend_request:reminder');
        expect(canonicalAttributionCampaign('goal_invite:123456')).toBe('goal_invite');
        expect(canonicalAttributionCampaign('x:a@b.co:c+d')).toBe('x');
        expect(canonicalAttributionCampaign(`${UUID_A}`)).toBe('');
    });

    it('withEmailAttribution writes only the canonical value, and omits utm_campaign when nothing is left', () => {
        const url = new URL(withEmailAttribution('https://stashai.co.uk/x', `split_bill_invite:${UUID_A}:${UUID_B}`));
        expect(url.searchParams.get('utm_campaign')).toBe('split_bill_invite');
        expect(url.toString()).not.toContain(UUID_A);
        const bare = new URL(withEmailAttribution('https://stashai.co.uk/x', UUID_A));
        expect(bare.searchParams.has('utm_campaign')).toBe(false);
        expect(bare.searchParams.get('utm_source')).toBe('email');
    });
});

describe('email links carry the campaign, push data carries the touch key', () => {
    it('tags an own-domain link with utm_source, utm_medium and utm_campaign=<touch key>', () => {
        const url = new URL(withEmailAttribution('https://stashai.co.uk', 'tips:sep2026_three_things'));
        expect(url.origin + url.pathname).toBe('https://stashai.co.uk/');
        expect(url.searchParams.get('utm_source')).toBe('email');
        expect(url.searchParams.get('utm_medium')).toBe('email');
        expect(url.searchParams.get('utm_campaign')).toBe('tips:sep2026_three_things');
    });

    it('keeps the path and every param already on the link', () => {
        const url = new URL(withEmailAttribution('https://stashai.co.uk/add-friend?from=email', `friend_request:${UUID_A}:reminder`));
        expect(url.pathname).toBe('/add-friend');
        expect(url.searchParams.get('from')).toBe('email');
        expect(url.searchParams.get('utm_campaign')).toBe('friend_request:reminder');
        const join = new URL(withEmailAttribution('https://www.stashai.co.uk/join/CODE?k=split', `split_bill_invite:${UUID_A}:${UUID_B}`));
        expect(join.pathname).toBe('/join/CODE');
        expect(join.searchParams.get('k')).toBe('split');
    });

    it('leaves a link that already names a campaign exactly as it is (lifecycle-push builds its own)', () => {
        const own = 'https://stashai.co.uk/log-today?utm_source=lifecycle&utm_medium=email&utm_campaign=email_d1_setup';
        expect(withEmailAttribution(own, 'email_d1_setup')).toBe(own);
    });

    it('never touches a link it does not own', () => {
        for (const url of [
            'https://apps.apple.com/app/id6760971684?action=write-review',
            'https://www.instagram.com/stashai.app/',
            'https://inilmwnucqhxdnznlidt.supabase.co/functions/v1/winback-link?u=1&sig=2',
            'http://stashai.co.uk/x',
            'https://stashai.co.uk.evil.example/x',
            'not a url',
        ]) {
            expect(withEmailAttribution(url, 'tips:x')).toBe(url);
        }
        expect(withEmailAttribution('https://stashai.co.uk', '')).toBe('https://stashai.co.uk');
    });

    it('email.ts applies it to the button and the plain-text link, before either is rendered', () => {
        const at = EMAIL_TS.indexOf('const ctaUrl = withEmailAttribution(args.ctaUrl, args.touchKey);');
        expect(at).toBeGreaterThan(EMAIL_TS.indexOf('export async function sendRawProductEmail('));
        expect(at).toBeLessThan(EMAIL_TS.indexOf('const html = renderEmailHtml({'));
        expect(EMAIL_TS).toMatch(/renderEmailHtml\(\{[^}]*ctaUrl,\s*unsubscribeUrl,/);
        expect(EMAIL_TS).toContain('`${args.cta}: ${ctaUrl}`');
        expect(EMAIL_TS).not.toContain('ctaUrl: args.ctaUrl,\n        unsubscribeUrl');
    });

    it('email.ts stores the Resend id it gets back and tags the send with its touch key', () => {
        expect(EMAIL_TS).toContain('await logSend(args.supabase, args.userId, args.touchKey, providerMessageId);');
        expect(EMAIL_TS).toContain("tags: [{ name: 'touch', value: resendTagValue(args.touchKey) }]");
    });

    it('every lifecycle push carries data.touch_key (the lifecycle_messages key), keeping data.touch for old builds', () => {
        const push = readFileSync(join(__dirname, '../supabase/functions/lifecycle-push/index.ts'), 'utf8');
        expect(push).toContain("data: { type: 'lifecycle', touch: touch.key, touch_key: touch.key, target: touch.target ?? 'dashboard' },");
        const reminder = readFileSync(join(__dirname, '../supabase/functions/notify-friend-request-reminder/index.ts'), 'utf8');
        expect(reminder).toContain("data: { type: 'friend_request', request_id: request.id, reminder: true, touch_key: touchKey },");
    });
});
