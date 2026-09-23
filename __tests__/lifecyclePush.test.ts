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
    type CohortUser,
} from '../supabase/functions/_shared/lifecycleTouches';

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

    it('has_expense: true gets d1_audit and never d1_log', () => {
        for (const age of [20, 24, 30, 43.9, 47]) {
            const k = keys(selectDueTouches(at({ account_age_hours: age, has_expense: true }), { channel: 'push', nowUtcHour: DAY }));
            expect(k).not.toContain('d1_log');
            expect(k).toEqual(age >= 24 ? ['d1_audit'] : []);
        }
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

    it('fires the weekly check-in around day 6', () => {
        expect(keys(selectDueTouches(at({ account_age_hours: 150 }), { channel: 'push', nowUtcHour: DAY }))).toEqual(['d6_checkin']);
    });

    it('NEVER backfills the whole sequence — an old account only matches its current window', () => {
        // A 240h (10-day) account is past every early window; it should ONLY get
        // the D8–D14 win-back, not the D0 intro burst. This is the anti-backfill
        // guarantee for the infra rollout.
        expect(keys(selectDueTouches(at({ account_age_hours: 240 }), { channel: 'push', nowUtcHour: DAY }))).toEqual(['d8_winback']);
    });

    it('gates push to daytime UTC hours', () => {
        const u = at({ account_age_hours: 150 }); // d6_checkin window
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
        at({ account_age_hours: 40 * 24, days_inactive: daysInactive });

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

    it('does not fire below 2 days idle or past the 120-day ceiling', () => {
        const opts = { channel: 'push' as const, nowUtcHour: DAY, includeInactivity: true };
        expect(keys(selectDueTouches(dormant(1.9), opts))).toEqual([]);
        expect(keys(selectDueTouches(dormant(200), opts))).toEqual([]);
    });

    it('never overlaps onboarding — a still-onboarding dormant user gets the onboarding touch, not the ladder', () => {
        // 10-day-old account (240h) below the 18-day inactivity floor, dormant 3d.
        // It should ONLY match its onboarding window (d8_winback), never inactive_2d.
        const onboardingAge = at({ account_age_hours: 240, days_inactive: 3 });
        expect(keys(selectDueTouches(onboardingAge, { channel: 'push', nowUtcHour: DAY, includeInactivity: true }))).toEqual(['d8_winback']);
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
            // Solon stays "Solon" everywhere except Arabic (سولون).
            const trial = getEmailCopy('email_d3_trial', lang, at({ nickname: 'Sam' }))!;
            expect(trial.body.join(' ')).toMatch(lang === 'ar' ? /سولون/ : /Solon/);
            // The invite email interpolates the name (no leftover placeholder)
            // and keeps Stash in Latin in every locale.
            const invite = getEmailCopy('email_d7_invite', lang, at({ nickname: 'Sam' }))!;
            expect(invite.heading).toContain('Sam');
            expect(invite.heading).not.toContain('{name}');
            expect(`${invite.subject} ${invite.body.join(' ')} ${trial.subject} ${trial.body.join(' ')}`).toContain('Stash');
        }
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
        expect(getPushCopy('d1_log', 'en', baseUser)).toEqual({ title: 'Takes 10 seconds', body: "Log yesterday's spending." });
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
