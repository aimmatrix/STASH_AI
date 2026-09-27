// Unit tests for the lifecycle drip scheduling logic (growth plan §6).
//
// These pin the CONTRACT of the pure touch-selection + copy helpers used by the
// `lifecycle-push` edge function. The module is Deno-free on purpose so it can
// be imported directly here (the edge function imports the same file).

import {
    selectDueTouches,
    getPushCopy,
    getEmailCopy,
    normaliseLang,
    isPushSendableHour,
    PUSH_TOUCHES,
    EMAIL_TOUCHES,
    INACTIVITY_TOUCHES,
    LOG_TODAY_ROUTE_SIGNUPS_FROM,
    emailCtaPath,
    type CohortUser,
    type LifecycleTouch,
} from '../supabase/functions/_shared/lifecycleTouches';
import { CAP_WINDOW_HOURS, isCapExempt } from '../supabase/functions/_shared/emailPolicy';

const baseUser: CohortUser = {
    user_id: 'u1',
    email: 'alex@example.com',
    language: 'en',
    full_name: 'Alex Carter',
    nickname: null,
    currency_symbol: '£',
    is_pro: false,
    has_push: true,
    activated: false,
    account_age_hours: 1,
    days_inactive: 0,
};

const at = (overrides: Partial<CohortUser>): CohortUser => ({ ...baseUser, ...overrides });
const keys = (touches: { key: string }[]) => touches.map((t) => t.key);

describe('selectDueTouches — push windows', () => {
    const DAY = 10; // a daytime UTC hour (also inside d1_log's 08–10 slot)

    it('is quiet in the first ~20 hours: no push on day 0', () => {
        for (const age of [0.1, 0.6, 8, 12, 19.9]) {
            for (const has_expense of [true, false, undefined]) {
                expect(keys(selectDueTouches(at({ account_age_hours: age, has_expense }), { channel: 'push', nowUtcHour: DAY }))).toEqual([]);
            }
        }
    });

    it('d0_intro, d0_solon and d2_no_aha are gone from the catalog', () => {
        expect(keys(PUSH_TOUCHES)).not.toContain('d0_solon');
        expect(keys(PUSH_TOUCHES)).not.toContain('d2_no_aha');
        expect(keys(PUSH_TOUCHES)).not.toContain('d0_intro');
    });

    it('orders d1_log before d1_audit in the catalog (the order is the priority)', () => {
        const k = keys(PUSH_TOUCHES);
        expect(k.indexOf('d1_log')).toBeGreaterThanOrEqual(0);
        expect(k.indexOf('d1_log')).toBeLessThan(k.indexOf('d1_audit'));
    });

    it('fires d1_log (target log) on day 1 for someone who has logged nothing', () => {
        const due = selectDueTouches(at({ account_age_hours: 30, has_expense: false }), { channel: 'push', nowUtcHour: DAY });
        expect(keys(due)).toEqual(['d1_log']);
        expect(due[0].target).toBe('log');
    });

    it('has_expense: true gets d1_audit (Pro only) and never d1_log', () => {
        for (const age of [20, 24, 30, 43.9, 47]) {
            const k = keys(selectDueTouches(at({ account_age_hours: age, has_expense: true, is_pro: true }), { channel: 'push', nowUtcHour: DAY }));
            expect(k).not.toContain('d1_log');
            expect(k).toEqual(age >= 24 ? ['d1_audit'] : []);
        }
    });

    it('never tells a free account its Strategic Audit is ready (it would open an upgrade card)', () => {
        for (const age of [24, 30, 47]) {
            expect(keys(selectDueTouches(at({ account_age_hours: age, has_expense: true, is_pro: false }), { channel: 'push', nowUtcHour: DAY }))).toEqual([]);
        }
        expect(PUSH_TOUCHES.find((t) => t.key === 'd1_audit')!.requires).toEqual(expect.arrayContaining(['is_pro', 'has_expense']));
    });

    it('has_expense undefined (cohort column missing) gets neither d1_log nor d1_audit', () => {
        for (const age of [20, 30, 47]) {
            expect(keys(selectDueTouches(at({ account_age_hours: age, has_expense: undefined }), { channel: 'push', nowUtcHour: DAY }))).toEqual([]);
        }
    });

    it('sends d1_log only between 08:00 and 10:59 UTC', () => {
        const u = at({ account_age_hours: 30, has_expense: false });
        for (let h = 0; h < 24; h++) {
            const expected = h >= 8 && h < 11 ? ['d1_log'] : [];
            expect(keys(selectDueTouches(u, { channel: 'push', nowUtcHour: h }))).toEqual(expected);
        }
    });

    it("d1_log's 20–44h window always contains an 08–10 UTC slot, whatever the sign-up hour", () => {
        const d1 = PUSH_TOUCHES.find((t) => t.key === 'd1_log')!;
        const [start, end] = d1.sendHoursUtc!;
        for (let signupHour = 0; signupHour < 24; signupHour++) {
            let found = false;
            for (let age = Math.ceil(d1.minAgeHours); age < d1.maxAgeHours; age++) {
                const hour = (signupHour + age) % 24;
                if (hour >= start && hour < end) found = true;
            }
            expect(found).toBe(true);
        }
    });

    it('does not repeat d1_log once sent', () => {
        const u = at({ account_age_hours: 30, has_expense: false });
        expect(keys(selectDueTouches(u, { channel: 'push', nowUtcHour: DAY, sentKeys: ['d1_log'] }))).toEqual([]);
    });

    it('fires the weekly check-in around day 6, for people who have logged', () => {
        expect(keys(selectDueTouches(at({ account_age_hours: 150, has_expense: true }), { channel: 'push', nowUtcHour: DAY }))).toEqual(['d6_checkin']);
        expect(keys(selectDueTouches(at({ account_age_hours: 150, has_expense: false }), { channel: 'push', nowUtcHour: DAY }))).toEqual([]);
        expect(keys(selectDueTouches(at({ account_age_hours: 150 }), { channel: 'push', nowUtcHour: DAY }))).toEqual([]);
    });

    it('d8_winback ("Atlas looked over your spending") never goes to someone who has logged nothing', () => {
        expect(keys(selectDueTouches(at({ account_age_hours: 240, has_expense: false }), { channel: 'push', nowUtcHour: DAY }))).toEqual([]);
        expect(keys(selectDueTouches(at({ account_age_hours: 240, has_expense: true }), { channel: 'push', nowUtcHour: DAY }))).toEqual(['d8_winback']);
    });

    it('NEVER backfills the whole sequence — an old account only matches its current window', () => {
        // A 240h (10-day) account is past every early window; it should ONLY get
        // the D8–D14 win-back, not the D0 intro burst. This is the anti-backfill
        // guarantee for the infra rollout.
        expect(keys(selectDueTouches(at({ account_age_hours: 240, has_expense: true }), { channel: 'push', nowUtcHour: DAY }))).toEqual(['d8_winback']);
    });

    it('gates push to daytime UTC hours', () => {
        const u = at({ account_age_hours: 150, has_expense: true }); // d6_checkin window
        expect(keys(selectDueTouches(u, { channel: 'push', nowUtcHour: 3 }))).toEqual([]);   // 3am — quiet
        expect(keys(selectDueTouches(u, { channel: 'push', nowUtcHour: 23 }))).toEqual([]);  // 11pm — quiet
        expect(keys(selectDueTouches(u, { channel: 'push', nowUtcHour: 8 }))).toEqual(['d6_checkin']); // 8am — ok
    });

    it('suppresses already-sent touches', () => {
        const u = at({ account_age_hours: 36, has_expense: true });
        expect(keys(selectDueTouches(u, { channel: 'push', nowUtcHour: DAY, sentKeys: new Set(['d1_audit']) }))).toEqual([]);
    });
});

describe('selectDueTouches — inactivity win-back ladder', () => {
    const DAY = 10; // a daytime UTC hour
    // An established (40-day-old) account, dormant by `days_inactive`.
    const dormant = (daysInactive: number) =>
        at({ account_age_hours: 40 * 24, days_inactive: daysInactive, has_expense: true });

    it('is OFF by default — no inactivity touch unless includeInactivity is set', () => {
        expect(keys(selectDueTouches(dormant(3), { channel: 'push', nowUtcHour: DAY }))).toEqual([]);
        expect(keys(selectDueTouches(dormant(3), { channel: 'push', nowUtcHour: DAY, includeInactivity: true }))).toEqual(['inactive_2d']);
    });

    it('walks the 2d → 7d → 21d ladder as dormancy deepens (bands are exclusive)', () => {
        const opts = { channel: 'push' as const, nowUtcHour: DAY, includeInactivity: true };
        expect(keys(selectDueTouches(dormant(2), opts))).toEqual(['inactive_2d']);
        expect(keys(selectDueTouches(dormant(6.9), opts))).toEqual(['inactive_2d']);
        expect(keys(selectDueTouches(dormant(7), opts))).toEqual(['inactive_7d']);
        expect(keys(selectDueTouches(dormant(20), opts))).toEqual(['inactive_7d']);
        expect(keys(selectDueTouches(dormant(21), opts))).toEqual(['inactive_21d']);
        expect(keys(selectDueTouches(dormant(119), opts))).toEqual(['inactive_21d']);
    });

    it('inactive_21d ("Atlas looked over your spending") skips someone who never logged', () => {
        const opts = { channel: 'push' as const, nowUtcHour: DAY, includeInactivity: true };
        expect(keys(selectDueTouches(at({ account_age_hours: 40 * 24, days_inactive: 30, has_expense: false }), opts))).toEqual([]);
        // The copy-neutral rungs still reach them.
        expect(keys(selectDueTouches(at({ account_age_hours: 40 * 24, days_inactive: 3, has_expense: false }), opts))).toEqual(['inactive_2d']);
    });

    it('does not fire below 2 days idle or past the 120-day ceiling', () => {
        const opts = { channel: 'push' as const, nowUtcHour: DAY, includeInactivity: true };
        expect(keys(selectDueTouches(dormant(1.9), opts))).toEqual([]);
        expect(keys(selectDueTouches(dormant(200), opts))).toEqual([]);
    });

    it('never overlaps onboarding — a still-onboarding dormant user gets the onboarding touch, not the ladder', () => {
        // 10-day-old account (240h) below the 18-day inactivity floor, dormant 3d.
        // It should ONLY match its onboarding window (d8_winback), never inactive_2d.
        const onboardingAge = at({ account_age_hours: 240, days_inactive: 3, has_expense: true });
        expect(keys(selectDueTouches(onboardingAge, { channel: 'push', nowUtcHour: DAY, includeInactivity: true }))).toEqual(['d8_winback']);
    });

    it('skips the 2d and 7d rungs for someone whose daily reminder is on (plan D4)', () => {
        const opts = { channel: 'push' as const, nowUtcHour: DAY, includeInactivity: true };
        const withReminder = (d: number) =>
            at({ account_age_hours: 40 * 24, days_inactive: d, has_expense: true, has_daily_reminder: true });
        expect(keys(selectDueTouches(withReminder(3), opts))).toEqual([]);
        expect(keys(selectDueTouches(withReminder(10), opts))).toEqual([]);
        // The 21d rung still reaches them, and an unreported reminder fails open.
        expect(keys(selectDueTouches(withReminder(30), opts))).toEqual(['inactive_21d']);
        expect(keys(selectDueTouches(at({ account_age_hours: 40 * 24, days_inactive: 3, has_expense: true, has_daily_reminder: false }), opts))).toEqual(['inactive_2d']);
    });

    it('suppresses an already-sent rung (re-arm happens server-side on re-activation)', () => {
        expect(keys(selectDueTouches(dormant(3), { channel: 'push', nowUtcHour: DAY, includeInactivity: true, sentKeys: ['inactive_2d'] }))).toEqual([]);
    });

    it('still respects the daytime UTC gate', () => {
        expect(keys(selectDueTouches(dormant(3), { channel: 'push', nowUtcHour: 3, includeInactivity: true }))).toEqual([]);
    });

    it('is push-only — never surfaces on the email channel', () => {
        expect(keys(selectDueTouches(dormant(3), { channel: 'email' }))).toEqual([]);
    });
});

describe('selectDueTouches — email', () => {
    it('the drip sends no welcome and no day-1 setup email (D8)', () => {
        expect(keys(EMAIL_TOUCHES)).not.toContain('email_welcome');
        expect(keys(EMAIL_TOUCHES)).not.toContain('email_d1_setup');
        for (const age of [0.3, 1, 12, 30, 47]) {
            expect(keys(selectDueTouches(at({ account_age_hours: age, has_expense: false }), { channel: 'email' }))).toEqual([]);
        }
    });

    it('email_d3_no_log goes to someone with an email who has logged nothing, at any hour', () => {
        const win = { account_age_hours: 80, has_expense: false };
        expect(keys(selectDueTouches(at(win), { channel: 'email' }))).toEqual(['email_d3_no_log']);
        expect(keys(selectDueTouches(at({ ...win, is_pro: true }), { channel: 'email' }))).toEqual(['email_d3_no_log']);
        expect(keys(selectDueTouches(at({ ...win, email: null }), { channel: 'email' }))).toEqual([]);
    });

    it('email_d3_trial only targets free users with an email who have logged an expense', () => {
        const win = { account_age_hours: 80 };
        expect(keys(selectDueTouches(at({ ...win, is_pro: false, has_expense: true }), { channel: 'email' }))).toEqual(['email_d3_trial']);
        expect(keys(selectDueTouches(at({ ...win, is_pro: true, has_expense: true }), { channel: 'email' }))).toEqual([]);
        // No expense yet: the no-log ask, never the trial pitch.
        expect(keys(selectDueTouches(at({ ...win, is_pro: false, has_expense: false }), { channel: 'email' }))).toEqual(['email_d3_no_log']);
    });

    it('sends neither day-3 email while has_expense is unknown (fail closed)', () => {
        expect(keys(selectDueTouches(at({ account_age_hours: 80, has_expense: undefined }), { channel: 'email' }))).toEqual([]);
    });

    it('email_d14_winback only targets users who have not activated', () => {
        const win = { account_age_hours: 350 };
        expect(keys(selectDueTouches(at({ ...win, activated: false }), { channel: 'email' }))).toEqual(['email_d14_winback']);
        expect(keys(selectDueTouches(at({ ...win, activated: true }), { channel: 'email' }))).toEqual([]);
    });

    it('email_d7_invite goes to people who are logging, from day 11 (after the day-3 cap lifts)', () => {
        const logging = { has_expense: true, activated: true };
        expect(keys(selectDueTouches(at({ ...logging, account_age_hours: 263.9 }), { channel: 'email' }))).toEqual([]);
        expect(keys(selectDueTouches(at({ ...logging, account_age_hours: 264 }), { channel: 'email' }))).toEqual(['email_d7_invite']);
        expect(keys(selectDueTouches(at({ ...logging, account_age_hours: 311.9, is_pro: true }), { channel: 'email' }))).toEqual(['email_d7_invite']);
        expect(keys(selectDueTouches(at({ ...logging, account_age_hours: 312 }), { channel: 'email' }))).toEqual([]);
        // Its "nice work this week" copy is not for someone who has logged nothing.
        expect(keys(selectDueTouches(at({ account_age_hours: 280, has_expense: false }), { channel: 'email' }))).toEqual([]);
        expect(keys(selectDueTouches(at({ account_age_hours: 280, has_expense: undefined }), { channel: 'email' }))).toEqual([]);
    });
});

describe('email touches and the 7-day marketing cap', () => {
    // lifecycle-push runs hourly and email has no hour gate, so a due touch
    // goes out on the first run inside its window. After it, _shared/email.ts
    // refuses every other counted marketing email for CAP_WINDOW_HOURS
    // ('capped', claim released, retried next hour).
    const LAST_COHORT_HOUR = 18 * 24; // get_lifecycle_cohort covers the first 18 days

    /**
     * Can a user who got `a` later satisfy `b`? has_expense only goes false →
     * true, and has_expense implies activated (migration 20260923100450), so
     * someone who got a has_expense touch can never later be no_expense or
     * not_activated. Anything else can change between the two.
     */
    function canFollow(a: LifecycleTouch, b: LifecycleTouch): boolean {
        const earlier = new Set(a.requires ?? []);
        const later = new Set(b.requires ?? []);
        if (earlier.has('has_expense') && (later.has('no_expense') || later.has('not_activated'))) return false;
        return true;
    }

    it('no email touch sits entirely inside the cap from an earlier touch its audience can get', () => {
        for (const a of EMAIL_TOUCHES) {
            for (const b of EMAIL_TOUCHES) {
                if (a === b || b.minAgeHours <= a.minAgeHours || !canFollow(a, b)) continue;
                // Worst case: `a` went out on the last hourly run of its window.
                const latestSendOfA = Math.ceil(a.maxAgeHours) - 1;
                const lastRunOfB = Math.ceil(b.maxAgeHours) - 1;
                expect({ a: a.key, b: b.key, reachable: lastRunOfB >= latestSendOfA + CAP_WINDOW_HOURS })
                    .toEqual({ a: a.key, b: b.key, reachable: true });
            }
        }
    });

    it('every email touch ends inside the lifecycle cohort (first 18 days)', () => {
        for (const t of EMAIL_TOUCHES) expect(t.maxAgeHours).toBeLessThanOrEqual(LAST_COHORT_HOUR);
    });

    /**
     * Replays the hourly cron from sign-up to the end of the cohort for one
     * user, applying the gate's cap the way email.ts does (another counted
     * marketing send strictly inside the window, own key and exempt keys
     * ignored). `prior` = rows already in lifecycle_messages.
     */
    function replay(user: Partial<CohortUser>, prior: { key: string; age: number }[] = []) {
        const sent = [...prior];
        for (let age = 0; age < LAST_COHORT_HOUR; age++) {
            const due = selectDueTouches(at({ ...user, account_age_hours: age }), { channel: 'email', sentKeys: sent.map((s) => s.key) });
            for (const touch of due) {
                const capped = !isCapExempt(touch.key) && sent.some((s) =>
                    s.key !== touch.key && !isCapExempt(s.key) && age - s.age < CAP_WINDOW_HOURS);
                if (!capped) sent.push({ key: touch.key, age });
            }
        }
        return sent.filter((s) => !prior.includes(s)).map((s) => `${s.key}@${s.age}h`);
    }

    it('someone who never logs gets the day-3 ask, then the day-14 ask, and nothing else', () => {
        expect(replay({ has_expense: false, activated: false })).toEqual(['email_d3_no_log@68h', 'email_d14_winback@336h']);
    });

    it('a free user who is logging gets the trial email, then the invite once the cap lifts', () => {
        // Day-3 email at 68h holds every other marketing email until 236h.
        expect(replay({ has_expense: true, activated: true })).toEqual(['email_d3_trial@68h', 'email_d7_invite@264h']);
    });

    it('a Pro user who is logging gets only the invite', () => {
        expect(replay({ has_expense: true, activated: true, is_pro: true })).toEqual(['email_d7_invite@264h']);
    });

    it('someone who only chatted to Atlas gets the day-3 ask and no win-back', () => {
        expect(replay({ has_expense: false, activated: true })).toEqual(['email_d3_no_log@68h']);
    });

    it('rows the retired drip wrote just before the deploy do not cap the day-3 email', () => {
        const oldDrip = [{ key: 'email:welcome', age: 0 }, { key: 'email_welcome', age: 1 }, { key: 'email_d1_setup', age: 24 }];
        expect(replay({ has_expense: false, activated: false }, oldDrip)).toEqual(['email_d3_no_log@68h', 'email_d14_winback@336h']);
    });

    it('another marketing email just before day 3 costs the day-3 touch, but not the one after it', () => {
        // e.g. a promo email at 60h holds the cap until 228h, past day-3's 96h
        // window, so day-3 never goes out; the day-14 ask still does.
        expect(replay({ has_expense: false, activated: false }, [{ key: 'promo:any', age: 60 }]))
            .toEqual(['email_d14_winback@336h']);
    });
});

describe('copy for people who have logged nothing', () => {
    // A touch that requires no_expense or not_activated goes to someone with no
    // real expense (not_activated = no real expense AND no Atlas message), so
    // its copy must never claim Stash or Atlas has seen their spending.
    const SPENDING_CLAIM = /your spending|in your spending|Atlas (noticed|looked|flagged|found|spotted)|what Atlas found|see what it found/i;
    const LOCALES = ['en', 'es', 'fr', 'de', 'it', 'nl', 'tr', 'ar'];
    const forNonLoggers = [...PUSH_TOUCHES, ...EMAIL_TOUCHES].filter((t) =>
        (t.requires ?? []).some((r) => r === 'no_expense' || r === 'not_activated'));

    it('covers the touches it should', () => {
        expect(keys(forNonLoggers).sort()).toEqual(['d1_log', 'email_d14_winback', 'email_d3_no_log']);
    });

    it('never claims to have seen their spending, in any locale', () => {
        for (const t of forNonLoggers) {
            for (const lang of LOCALES) {
                const text = t.channel === 'push'
                    ? Object.values(getPushCopy(t.key, lang, baseUser)).join(' ')
                    : (() => {
                        const c = getEmailCopy(t.key, lang, baseUser)!;
                        return [c.subject, c.heading, ...c.body, c.cta].join(' ');
                    })();
                expect({ key: t.key, lang, claims: SPENDING_CLAIM.test(text) }).toEqual({ key: t.key, lang, claims: false });
            }
        }
    });

    it('ships them in English only until a translation has been checked against this rule', () => {
        // The regex above only reads English. Adding a locale entry for one of
        // these touches fails here on purpose: check it makes no spending claim,
        // then add the language to this test.
        for (const t of forNonLoggers) {
            const en = t.channel === 'push' ? getPushCopy(t.key, 'en', baseUser) : getEmailCopy(t.key, 'en', baseUser);
            for (const lang of LOCALES) {
                const loc = t.channel === 'push' ? getPushCopy(t.key, lang, baseUser) : getEmailCopy(t.key, lang, baseUser);
                expect({ key: t.key, lang, copy: loc }).toEqual({ key: t.key, lang, copy: en });
            }
        }
    });

    it('email_d14_winback asks for a first log', () => {
        const c = getEmailCopy('email_d14_winback', 'en', baseUser)!;
        expect(c.cta).toBe("Log today's spending");
        expect(c.body.join(' ')).toMatch(/Log one thing you spent today/);
    });
});

describe('copy', () => {
    it('falls back to English for an unsupported locale', () => {
        const en = getPushCopy('d1_audit', 'en', baseUser);
        const ja = getPushCopy('d1_audit', 'ja', baseUser); // no ja catalog
        expect(ja.title).toBe(en.title);
        expect(ja.title).toContain('Strategic Audit');
    });

    const SUPPORTED = ['es', 'fr', 'de', 'it', 'nl', 'tr', 'ar'];

    it('returns genuinely localized copy for every supported locale', () => {
        const en = getPushCopy('d1_audit', 'en', baseUser).title;
        for (const lang of SUPPORTED) {
            const t = getPushCopy('d1_audit', lang, baseUser).title;
            expect(t.length).toBeGreaterThan(0);
            expect(t).not.toBe(en); // not an English fallback
        }
    });

    it('preserves brand names and {name} across all locales', () => {
        for (const lang of ['en', ...SUPPORTED]) {
            // The trial email is English-only until it is re-translated.
            const trial = getEmailCopy('email_d3_trial', lang, at({ nickname: 'Sam' }))!;
            expect(trial).toEqual(getEmailCopy('email_d3_trial', 'en', at({ nickname: 'Sam' })));
            expect(trial.body.join(' ')).toMatch(/Atlas/);
            // The invite email interpolates the name (no leftover placeholder)
            // and keeps Stash in Latin in every locale.
            const invite = getEmailCopy('email_d7_invite', lang, at({ nickname: 'Sam' }))!;
            expect(invite.heading).toContain('Sam');
            expect(invite.heading).not.toContain('{name}');
            expect(`${invite.subject} ${invite.body.join(' ')} ${trial.subject} ${trial.body.join(' ')}`).toContain('Stash');
        }
    });

    it('email_d3_trial talks about what a free student has seen, not a free audit or Solon', () => {
        const c = getEmailCopy('email_d3_trial', 'en', baseUser)!;
        const text = [c.subject, c.heading, ...c.body, c.cta].join(' ');
        expect(text).not.toMatch(/Solon/);
        expect(text).not.toMatch(/free Strategic Audit|health score/i);
        expect(text).toMatch(/daily number/);
    });

    it('keeps brand names untranslated', () => {
        expect(getPushCopy('d1_audit', 'en', baseUser).body).toContain('Atlas');
        expect(getEmailCopy('email_d3_trial', 'en', baseUser)!.body.join(' ')).toMatch(/Atlas|Solon/);
    });

    it('interpolates a friendly first name', () => {
        expect(getEmailCopy('email_d7_invite', 'en', at({ nickname: 'Sam' }))!.heading).toBe('Nice work this week, Sam');
        // full_name → first token only
        expect(getEmailCopy('email_d7_invite', 'en', at({ nickname: null, full_name: 'Alex Carter' }))!.heading).toBe('Nice work this week, Alex');
    });

    it('never echoes an email-looking name; defaults to "there"', () => {
        expect(getEmailCopy('email_d7_invite', 'en', at({ nickname: 'foo@bar.com', full_name: null }))!.heading).toBe('Nice work this week, there');
        expect(getEmailCopy('email_d7_invite', 'en', at({ nickname: null, full_name: null }))!.heading).toBe('Nice work this week, there');
    });

    it('has the agreed English copy for the new touches', () => {
        expect(getPushCopy('d1_log', 'en', baseUser)).toEqual({ title: 'Takes 10 seconds', body: 'Log what you spent.' });
        expect(getEmailCopy('email_d3_no_log', 'en', baseUser)).toEqual({
            subject: "We noticed you haven't logged anything yet",
            heading: 'Your first log takes 10 seconds',
            body: ['Type what you spent, or screenshot your banking app. Stash turns it into how much you have a day.'],
            cta: "Log today's spending",
        });
    });

    it('getEmailCopy falls back to English for a locale without the key', () => {
        // No locale has email_d3_no_log yet, and ja has no catalog at all.
        const en = getEmailCopy('email_d3_no_log', 'en', baseUser);
        expect(getEmailCopy('email_d3_no_log', 'fr', baseUser)).toEqual(en);
        expect(getEmailCopy('email_d3_no_log', 'ja', baseUser)).toEqual(en);
        expect(getEmailCopy('email_d3_no_log', null, baseUser)).toEqual(en);
    });

    it('getEmailCopy returns null for an unknown or removed key and never throws', () => {
        expect(getEmailCopy('no_such_touch', 'en', baseUser)).toBeNull();
        expect(getEmailCopy('email_welcome', 'fr', baseUser)).toBeNull();
        expect(getEmailCopy('email_d1_setup', 'en', baseUser)).toBeNull();
        expect(() => getEmailCopy('', undefined, baseUser)).not.toThrow();
    });

    it('normaliseLang strips region + lowercases', () => {
        expect(normaliseLang('en-GB')).toBe('en');
        expect(normaliseLang('AR')).toBe('ar');
        expect(normaliseLang(null)).toBe('en');
    });
});

describe('catalog integrity', () => {
    it('every push touch has copy and a target', () => {
        for (const t of [...PUSH_TOUCHES, ...INACTIVITY_TOUCHES]) {
            const copy = getPushCopy(t.key, 'en', baseUser);
            expect(copy.title.length).toBeGreaterThan(0);
            expect(copy.body.length).toBeGreaterThan(0);
            expect(t.target).toBeTruthy();
        }
    });

    it('localizes every inactivity rung for all supported locales (no English fallback)', () => {
        for (const t of INACTIVITY_TOUCHES) {
            const en = getPushCopy(t.key, 'en', baseUser);
            expect(en.title.length).toBeGreaterThan(0);
            expect(en.body.length).toBeGreaterThan(0);
            for (const lang of ['es', 'fr', 'de', 'it', 'nl', 'tr', 'ar']) {
                const loc = getPushCopy(t.key, lang, baseUser);
                expect(loc.title.length).toBeGreaterThan(0);
                expect(loc.body.length).toBeGreaterThan(0);
                expect(loc.title).not.toBe(en.title);
            }
        }
    });

    it('every email touch has copy and requires an email address', () => {
        for (const t of EMAIL_TOUCHES) {
            const copy = getEmailCopy(t.key, 'en', baseUser);
            expect(copy).not.toBeNull();
            expect(copy!.subject.length).toBeGreaterThan(0);
            expect(copy!.body.length).toBeGreaterThan(0);
            expect(t.requires).toContain('has_email');
        }
    });

    it('no locale still carries copy for a removed touch', () => {
        const removed = ['d0_intro', 'd0_solon', 'd2_no_aha'];
        for (const lang of ['en', 'es', 'fr', 'de', 'it', 'nl', 'tr', 'ar']) {
            for (const key of removed) {
                // getPushCopy's fallback for an unknown key is the bare brand.
                expect(getPushCopy(key, lang, baseUser)).toEqual({ title: 'Stash', body: '' });
            }
        }
    });

    it('isPushSendableHour matches the documented daytime window', () => {
        expect(isPushSendableHour(7)).toBe(false);
        expect(isPushSendableHour(8)).toBe(true);
        expect(isPushSendableHour(20)).toBe(true);
        expect(isPushSendableHour(21)).toBe(false);
    });
});

describe('emailCtaPath (the email CTA page)', () => {
    const from = Date.parse(LOG_TODAY_ROUTE_SIGNUPS_FROM);
    const now = new Date(from + 80 * 3_600_000);

    it('links email_d3_no_log to /log-today only for accounts created once the route is sure to be there', () => {
        // Created exactly at, and after, the cut-off.
        expect(emailCtaPath('email_d3_no_log', 80, now)).toBe('/log-today');
        expect(emailCtaPath('email_d3_no_log', 70, now)).toBe('/log-today');
        // Created before it (a pre-OTA sign-up still in the 68-96h window): the site home.
        expect(emailCtaPath('email_d3_no_log', 81, now)).toBe('');
        expect(emailCtaPath('email_d3_no_log', 90, new Date(from))).toBe('');
    });

    it('sends every other touch to the site home', () => {
        expect(emailCtaPath('email_d14_winback', 1, now)).toBe('');
        expect(emailCtaPath('email_d1_setup', 1, now)).toBe('');
    });

    it('is wired into lifecycle-push with the run clock', () => {
        const fs = jest.requireActual('fs') as typeof import('fs');
        const path = jest.requireActual('path') as typeof import('path');
        const src = fs.readFileSync(path.join(__dirname, '..', 'supabase', 'functions', 'lifecycle-push', 'index.ts'), 'utf8');
        expect(src).toContain('ctaUrl: buildEmailCtaUrl(touch.key, user.account_age_hours, now),');
        expect(src).toContain('await trySendEmail(serviceClient, user, touch, summary, now);');
        expect(src).toContain('${emailCtaPath(touchKey, accountAgeHours, now)}');
    });
});

describe('marketing-site/log-today.html (the 72h email\'s page)', () => {
    const fs = jest.requireActual('fs') as typeof import('fs');
    const path = jest.requireActual('path') as typeof import('path');
    const html = fs.readFileSync(path.join(__dirname, '..', 'marketing-site', 'log-today.html'), 'utf8');
    const script = html.slice(html.lastIndexOf('<script>'), html.lastIndexOf('</script>'));

    it('never jumps to the App Store on its own (desktop mail, or iOS still asking "Open in Stash?")', () => {
        expect(script).not.toMatch(/setTimeout/);
        expect(script).not.toMatch(/apps\.apple\.com/);
        // The store link stays on the page for anyone who needs it.
        expect(html).toContain('<a class="store-link" href="https://apps.apple.com/app/id6760971684"');
    });

    it('opens the app only on a tap, and only on a phone or tablet', () => {
        expect(script).toMatch(/openBtn\.addEventListener\('click', function \(\) \{\s*window\.location\.href = DEEP_LINK;/);
        expect(html).toContain('id="desktop-note" hidden');
        expect(html).toContain('[hidden] { display: none !important; }');
    });

    /** Run the page script against a fake browser; report what the visitor sees. */
    function runPage(nav: { userAgent: string; platform: string; maxTouchPoints: number }) {
        const openBtn: { hidden: boolean; onClick?: () => void; addEventListener: (t: string, cb: () => void) => void } = {
            hidden: false,
            addEventListener(_t, cb) { this.onClick = cb; },
        };
        const note = { hidden: true };
        const location = { href: 'https://stashai.co.uk/log-today' };
        const document = { getElementById: (id: string) => (id === 'open-app-btn' ? openBtn : id === 'desktop-note' ? note : null) };
        const code = script.replace('<script>', '');
        new Function('navigator', 'document', 'window', code)(nav, document, { location });
        openBtn.onClick?.();
        return { buttonShown: !openBtn.hidden, noteShown: !note.hidden, opened: location.href };
    }

    const IPHONE = 'Mozilla/5.0 (iPhone; CPU iPhone OS 18_0 like Mac OS X) AppleWebKit/605.1.15 (KHTML, like Gecko) Version/18.0 Mobile/15E148 Safari/604.1';
    const MAC = 'Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7) AppleWebKit/605.1.15 (KHTML, like Gecko) Version/18.0 Safari/605.1.15';

    it('iPhone: the button opens the app', () => {
        expect(runPage({ userAgent: IPHONE, platform: 'iPhone', maxTouchPoints: 5 }))
            .toEqual({ buttonShown: true, noteShown: false, opened: 'stashai://log-today' });
    });

    it('iPad on iPadOS 13+ (a Mac user agent with touch): the button opens the app', () => {
        expect(runPage({ userAgent: MAC, platform: 'MacIntel', maxTouchPoints: 5 }))
            .toEqual({ buttonShown: true, noteShown: false, opened: 'stashai://log-today' });
    });

    it('a desktop Mac: no button, the open-on-your-phone note instead', () => {
        expect(runPage({ userAgent: MAC, platform: 'MacIntel', maxTouchPoints: 0 }))
            .toEqual({ buttonShown: false, noteShown: true, opened: 'https://stashai.co.uk/log-today' });
    });
});

describe('lifecycle-push dry run (runbook 3.3 preview before the cron is re-enabled)', () => {
    const fs = jest.requireActual('fs') as typeof import('fs');
    const path = jest.requireActual('path') as typeof import('path');
    const src = fs.readFileSync(path.join(__dirname, '..', 'supabase', 'functions', 'lifecycle-push', 'index.ts'), 'utf8');
    const job = src.slice(src.indexOf('async function runLifecycleJob('), src.indexOf('async function trySendPush('));

    it('is opted into only by an explicit dry_run: true body (the cron posts job + scheduled_at)', () => {
        expect(src).toContain('if (body && body.dry_run === true) {');
        expect(src).toContain('const summary = await runLifecycleJob(serviceClient, options);');
    });

    it('lists due touches as ids and keys, and never claims, sends or prunes', () => {
        expect(job).toMatch(/if \(!dryRun\) \{\s*try \{\s*const sweep = await sweepPushReceipts/);
        expect(job).toMatch(/if \(touch && dryRun\) \{\s*summary\.due!\.push\(\{ user_id: user\.user_id, channel: 'push', touch: touch\.key \}\);\s*\} else if \(touch\) \{\s*await trySendPush/);
        expect(job).toMatch(/if \(dryRun\) summary\.due!\.push\(\{ user_id: user\.user_id, channel: 'email', touch: touch\.key \}\);\s*else await trySendEmail/);
        expect(job).not.toMatch(/due!\.push\([^)]*email:/);
    });
});
