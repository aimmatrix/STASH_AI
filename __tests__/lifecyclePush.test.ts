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
    const DAY = 10; // a daytime UTC hour

    it('fires d0_intro just after signup, not before the 0.5h floor', () => {
        expect(keys(selectDueTouches(at({ account_age_hours: 0.4 }), { channel: 'push', nowUtcHour: DAY }))).toEqual([]);
        expect(keys(selectDueTouches(at({ account_age_hours: 0.6 }), { channel: 'push', nowUtcHour: DAY }))).toEqual(['d0_intro']);
    });

    it('preserves catalog order and lets the caller drain one-per-run via sentKeys', () => {
        const u = at({ account_age_hours: 12 }); // d0_intro + d0_solon both in window
        expect(keys(selectDueTouches(u, { channel: 'push', nowUtcHour: DAY }))).toEqual(['d0_intro', 'd0_solon']);
        // After d0_intro is sent, the next run picks up d0_solon.
        expect(keys(selectDueTouches(u, { channel: 'push', nowUtcHour: DAY, sentKeys: ['d0_intro'] }))).toEqual(['d0_solon']);
    });

    it('fires d1_audit on day 1', () => {
        expect(keys(selectDueTouches(at({ account_age_hours: 36 }), { channel: 'push', nowUtcHour: DAY }))).toEqual(['d1_audit']);
    });

    it('only fires d2_no_aha for users who have NOT activated', () => {
        const inWindow = { account_age_hours: 50 };
        expect(keys(selectDueTouches(at({ ...inWindow, activated: false }), { channel: 'push', nowUtcHour: DAY }))).toEqual(['d2_no_aha']);
        expect(keys(selectDueTouches(at({ ...inWindow, activated: true }), { channel: 'push', nowUtcHour: DAY }))).toEqual([]);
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
        const u = at({ account_age_hours: 1 });
        expect(keys(selectDueTouches(u, { channel: 'push', nowUtcHour: 3 }))).toEqual([]);   // 3am — quiet
        expect(keys(selectDueTouches(u, { channel: 'push', nowUtcHour: 23 }))).toEqual([]);  // 11pm — quiet
        expect(keys(selectDueTouches(u, { channel: 'push', nowUtcHour: 8 }))).toEqual(['d0_intro']); // 8am — ok
    });

    it('suppresses already-sent touches', () => {
        const u = at({ account_age_hours: 12 });
        expect(keys(selectDueTouches(u, { channel: 'push', nowUtcHour: DAY, sentKeys: new Set(['d0_intro', 'd0_solon']) }))).toEqual([]);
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
    it('email_welcome needs an email and ignores the hour', () => {
        const u = at({ account_age_hours: 1 });
        expect(keys(selectDueTouches(u, { channel: 'email' }))).toEqual(['email_welcome']);
        expect(keys(selectDueTouches(at({ account_age_hours: 1, email: null }), { channel: 'email' }))).toEqual([]);
    });

    it('email_d3_trial only targets free users with an email', () => {
        const win = { account_age_hours: 80 };
        expect(keys(selectDueTouches(at({ ...win, is_pro: false }), { channel: 'email' }))).toEqual(['email_d3_trial']);
        expect(keys(selectDueTouches(at({ ...win, is_pro: true }), { channel: 'email' }))).toEqual([]);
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

    it('preserves brand names, {name} and emoji across all locales', () => {
        for (const lang of ['en', ...SUPPORTED]) {
            // Solon stays "Solon" everywhere except Arabic (سولون).
            const solon = getPushCopy('d0_solon', lang, at({ nickname: 'Sam' }));
            expect(solon.title + solon.body).toMatch(lang === 'ar' ? /سولون/ : /Solon/);
            // Welcome email keeps the emoji, interpolates the name (no leftover
            // placeholder), and keeps Atlas/Stash in Latin in every locale.
            const welcome = getEmailCopy('email_welcome', lang, at({ nickname: 'Sam' }));
            expect(welcome.heading).toContain('👋');
            expect(welcome.heading).toContain('Sam');
            expect(welcome.heading).not.toContain('{name}');
            expect(welcome.body.join(' ')).toContain('Atlas');
            expect(`${welcome.subject} ${welcome.body.join(' ')}`).toContain('Stash');
        }
    });

    it('keeps brand names untranslated', () => {
        expect(getPushCopy('d0_solon', 'en', baseUser).title).toContain('Solon');
        expect(getEmailCopy('email_welcome', 'en', baseUser).body.join(' ')).toMatch(/Atlas|Solon/);
    });

    it('interpolates a friendly first name', () => {
        expect(getEmailCopy('email_welcome', 'en', at({ nickname: 'Sam' })).heading).toBe('Welcome, Sam 👋');
        // full_name → first token only
        expect(getEmailCopy('email_welcome', 'en', at({ nickname: null, full_name: 'Alex Carter' })).heading).toBe('Welcome, Alex 👋');
    });

    it('never echoes an email-looking name; defaults to "there"', () => {
        expect(getEmailCopy('email_welcome', 'en', at({ nickname: 'foo@bar.com', full_name: null })).heading).toBe('Welcome, there 👋');
        expect(getEmailCopy('email_welcome', 'en', at({ nickname: null, full_name: null })).heading).toBe('Welcome, there 👋');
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
            expect(copy.subject.length).toBeGreaterThan(0);
            expect(copy.body.length).toBeGreaterThan(0);
            expect(t.requires).toContain('has_email');
        }
    });

    it('isPushSendableHour matches the documented daytime window', () => {
        expect(isPushSendableHour(7)).toBe(false);
        expect(isPushSendableHour(8)).toBe(true);
        expect(isPushSendableHour(20)).toBe(true);
        expect(isPushSendableHour(21)).toBe(false);
    });
});
