// Pins the email policy shared by _shared/email.ts and lifecycle-push:
// transactional vs marketing classification, the cap exemption, Resend tag
// sanitising, what a lifecycle claim does with each gate result, and that the
// SQL classifier (migration 100400) mirrors the TypeScript lists exactly.

import { readFileSync, readdirSync } from 'fs';
import { join } from 'path';

import {
    CAP_EXEMPT_TOUCH_KEYS,
    CAP_WINDOW_DAYS,
    TRANSACTIONAL_TOUCH_KEYS,
    TRANSACTIONAL_TOUCH_PREFIXES,
    classifyEmailTouch,
    isCapExempt,
    lifecycleEmailClaimAction,
    resendTagValue,
    type SendResult,
} from '../supabase/functions/_shared/emailPolicy';

const MIGRATION_100400 = readFileSync(
    join(__dirname, '../supabase/migrations/20260923100400_lifecycle_messages_email_class.sql'),
    'utf8',
);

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
    it('is 7 days and exempts only the trigger welcome', () => {
        expect(CAP_WINDOW_DAYS).toBe(7);
        expect([...CAP_EXEMPT_TOUCH_KEYS]).toEqual(['email:welcome']);
        expect(isCapExempt('email:welcome')).toBe(true);
        expect(isCapExempt('email_welcome')).toBe(false);
        expect(isCapExempt('email_d3_no_log')).toBe(false);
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

    it('keeps the claim when the touch is spent', () => {
        for (const r of ['sent', 'suppressed', 'opted_out', 'unsendable', 'unconfirmed'] as SendResult[]) {
            expect(lifecycleEmailClaimAction(r)).toBe('keep');
        }
    });

    it('releases the claim when a later run may succeed', () => {
        for (const r of ['send_failed', 'disabled', 'no_unsubscribe', 'capped'] as SendResult[]) {
            expect(lifecycleEmailClaimAction(r)).toBe('release');
        }
    });

    it('answers for every result', () => {
        for (const r of ALL) expect(['keep', 'release']).toContain(lifecycleEmailClaimAction(r));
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
