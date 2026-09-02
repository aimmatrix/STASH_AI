// Giveaway fraud scorer — a real MacBook is on the line, so every weight in
// docs/GIVEAWAY_BTS_2026.md is pinned here. If a weight changes, the doc and
// this file change together or the promo can't be defended to a loser.

import {
    emailBase,
    isDisposableEmailDomain,
    mapSignals,
    RISK_DEFAULT_THRESHOLDS,
    scoreRisk,
    type RiskSignals,
} from '../supabase/functions/_shared/giveawayRisk';

const THRESHOLDS = { review: 40, exclude: 70 };

/** A spotless entrant: real device, own IP, own email, no referral. */
const clean: RiskSignals = {
    shared_device_users: 0,
    shared_device_with_referrer: false,
    shared_ip_with_referrer: false,
    shared_ip_users_max: 0,
    shared_prefix_users_max: 0,
    is_physical: true,
    is_rooted: false,
    email_disposable: false,
    email_plus_addressed: false,
    email_base_shared_users: 0,
    referred: false,
    minutes_signup_to_entry: null,
    minutes_signup_to_first_log: null,
    logged_days: 0,
    distinct_amounts: 0,
    max_abs_amount: null,
    referees_total: 0,
    referees_flagged: 0,
};

const s = (over: Partial<RiskSignals>): RiskSignals => ({ ...clean, ...over });
const codes = (sig: Partial<RiskSignals>) => scoreRisk(s(sig), THRESHOLDS).reasons.map((r) => r.code);
const weightOf = (sig: Partial<RiskSignals>, code: string) =>
    scoreRisk(s(sig), THRESHOLDS).reasons.find((r) => r.code === code)?.weight;

describe('scoreRisk — clean profile', () => {
    it('scores 0, level ok, no reasons', () => {
        const r = scoreRisk(clean, THRESHOLDS);
        expect(r.score).toBe(0);
        expect(r.level).toBe('ok');
        expect(r.reasons).toEqual([]);
    });

    it('does not flag unknown device capability (null is_physical/is_rooted)', () => {
        expect(scoreRisk(s({ is_physical: null, is_rooted: null }), THRESHOLDS).score).toBe(0);
    });
});

describe('scoreRisk — device', () => {
    it('45 for one other entrant on the device, +15 each, capped at 75', () => {
        expect(weightOf({ shared_device_users: 1 }, 'shared_device')).toBe(45);
        expect(weightOf({ shared_device_users: 2 }, 'shared_device')).toBe(60);
        expect(weightOf({ shared_device_users: 3 }, 'shared_device')).toBe(75);
        expect(weightOf({ shared_device_users: 9 }, 'shared_device')).toBe(75);
    });

    it('60 when a referred friend shares the referrer’s device', () => {
        expect(weightOf({ referred: true, shared_device_with_referrer: true }, 'device_with_referrer')).toBe(60);
    });

    it('ignores the referrer-device signal for a user who was not referred', () => {
        expect(codes({ referred: false, shared_device_with_referrer: true })).not.toContain('device_with_referrer');
    });

    it('40 for a simulator, 15 for a rooted device', () => {
        expect(weightOf({ is_physical: false }, 'simulator')).toBe(40);
        expect(weightOf({ is_rooted: true }, 'rooted')).toBe(15);
    });
});

describe('scoreRisk — network', () => {
    it('15 when a referred friend shares the referrer’s IP', () => {
        expect(weightOf({ referred: true, shared_ip_with_referrer: true }, 'ip_with_referrer')).toBe(15);
        expect(codes({ referred: false, shared_ip_with_referrer: true })).not.toContain('ip_with_referrer');
    });

    it('10 at 3 others on an IP, 25 at 6, and nothing below 3', () => {
        expect(codes({ shared_ip_users_max: 2 })).not.toContain('shared_ip');
        expect(weightOf({ shared_ip_users_max: 3 }, 'shared_ip')).toBe(10);
        expect(weightOf({ shared_ip_users_max: 5 }, 'shared_ip')).toBe(10);
        expect(weightOf({ shared_ip_users_max: 6 }, 'shared_ip')).toBe(25);
        expect(weightOf({ shared_ip_users_max: 40 }, 'shared_ip')).toBe(25);
    });

    it('emits the IP band once, never both tiers', () => {
        expect(codes({ shared_ip_users_max: 7 }).filter((c) => c === 'shared_ip')).toHaveLength(1);
    });

    it('10 at 8 others on the same /24', () => {
        expect(codes({ shared_prefix_users_max: 7 })).not.toContain('shared_prefix');
        expect(weightOf({ shared_prefix_users_max: 8 }, 'shared_prefix')).toBe(10);
    });
});

describe('scoreRisk — email', () => {
    it('30 for a disposable domain', () => {
        expect(weightOf({ email_disposable: true }, 'disposable_email')).toBe(30);
    });

    it('5 for a lone plus-address, 35 when the base matches another entrant', () => {
        expect(weightOf({ email_plus_addressed: true }, 'plus_address')).toBe(5);
        expect(codes({ email_plus_addressed: true })).not.toContain('plus_address_shared');
        expect(weightOf({ email_plus_addressed: true, email_base_shared_users: 1 }, 'plus_address_shared')).toBe(35);
        expect(codes({ email_plus_addressed: true, email_base_shared_users: 1 })).not.toContain('plus_address');
    });

    it('ignores a shared base when the address is not plus-addressed', () => {
        expect(codes({ email_base_shared_users: 4 })).toEqual([]);
    });
});

describe('scoreRisk — behaviour', () => {
    const speedy = { referred: true, minutes_signup_to_entry: 2, minutes_signup_to_first_log: 4 };

    it('15 for a referred signup that enters <10m and logs <15m', () => {
        expect(weightOf(speedy, 'speed_run')).toBe(15);
    });

    it('needs the referral, both timings, and both under the limit', () => {
        expect(codes({ ...speedy, referred: false })).not.toContain('speed_run');
        expect(codes({ ...speedy, minutes_signup_to_entry: 11 })).not.toContain('speed_run');
        expect(codes({ ...speedy, minutes_signup_to_first_log: 15 })).not.toContain('speed_run');
        expect(codes({ ...speedy, minutes_signup_to_first_log: null })).not.toContain('speed_run');
    });

    it('15 for ≥3 logged days on a single distinct amount', () => {
        expect(weightOf({ logged_days: 3, distinct_amounts: 1, max_abs_amount: 12 }, 'token_amounts')).toBe(15);
        expect(codes({ logged_days: 2, distinct_amounts: 1, max_abs_amount: 12 })).not.toContain('token_amounts');
        expect(codes({ logged_days: 5, distinct_amounts: 2, max_abs_amount: 12 })).not.toContain('token_amounts');
    });

    it('10 for ≥3 logged days where every amount is under 1', () => {
        expect(weightOf({ logged_days: 4, distinct_amounts: 3, max_abs_amount: 0.5 }, 'tiny_amounts')).toBe(10);
        expect(codes({ logged_days: 4, distinct_amounts: 3, max_abs_amount: 1 })).not.toContain('tiny_amounts');
        expect(codes({ logged_days: 4, distinct_amounts: 3, max_abs_amount: null })).not.toContain('tiny_amounts');
    });

    it('30 on a referrer with ≥3 referees and ≥50% flagged', () => {
        expect(weightOf({ referees_total: 4, referees_flagged: 2 }, 'referral_ring')).toBe(30);
        expect(codes({ referees_total: 2, referees_flagged: 2 })).not.toContain('referral_ring');
        expect(codes({ referees_total: 4, referees_flagged: 1 })).not.toContain('referral_ring');
    });
});

describe('scoreRisk — levels and clamping', () => {
    it('ok below review, review at the threshold, excluded at the exclude threshold', () => {
        // 30 (disposable) → below 40.
        expect(scoreRisk(s({ email_disposable: true }), THRESHOLDS).level).toBe('ok');
        // 30 + 10 = exactly 40.
        expect(scoreRisk(s({ email_disposable: true, shared_ip_users_max: 3 }), THRESHOLDS).level).toBe('review');
        // 45 + 25 = exactly 70.
        const excluded = scoreRisk(s({ shared_device_users: 1, shared_ip_users_max: 6 }), THRESHOLDS);
        expect(excluded.score).toBe(70);
        expect(excluded.level).toBe('excluded');
    });

    it('honours custom thresholds', () => {
        expect(scoreRisk(s({ is_rooted: true }), { review: 10, exclude: 15 }).level).toBe('excluded');
        expect(scoreRisk(s({ is_rooted: true }), { review: 99, exclude: 100 }).level).toBe('ok');
    });

    it('clamps the total at 100 (the entries CHECK is 0..100)', () => {
        const worst = scoreRisk(s({
            shared_device_users: 5,           // 75
            referred: true,
            shared_device_with_referrer: true, // 60
            shared_ip_with_referrer: true,     // 15
            shared_ip_users_max: 9,            // 25
            shared_prefix_users_max: 20,       // 10
            is_physical: false,                // 40
            is_rooted: true,                   // 15
            email_disposable: true,            // 30
            email_plus_addressed: true,
            email_base_shared_users: 3,        // 35
            minutes_signup_to_entry: 1,
            minutes_signup_to_first_log: 2,    // 15
            logged_days: 6,
            distinct_amounts: 1,               // 15
            max_abs_amount: 0.2,               // 10
            referees_total: 4,
            referees_flagged: 4,               // 30
        }), THRESHOLDS);
        expect(worst.score).toBe(100);
        expect(worst.level).toBe('excluded');
        expect(worst.reasons.reduce((n, r) => n + r.weight, 0)).toBeGreaterThan(100);
    });

    it('every reason carries a code and a positive weight', () => {
        const r = scoreRisk(s({ shared_device_users: 2, is_rooted: true }), THRESHOLDS);
        expect(r.reasons.map((x) => x.code)).toEqual(['shared_device', 'rooted']);
        for (const reason of r.reasons) {
            expect(typeof reason.code).toBe('string');
            expect(reason.weight).toBeGreaterThan(0);
        }
    });
});

describe('isDisposableEmailDomain', () => {
    it('matches an exact domain, case- and whitespace-insensitively', () => {
        expect(isDisposableEmailDomain('mailinator.com')).toBe(true);
        expect(isDisposableEmailDomain('  YOPmail.COM ')).toBe(true);
        expect(isDisposableEmailDomain('temp-mail.org')).toBe(true);
        expect(isDisposableEmailDomain('maildrop.cc')).toBe(true);
    });

    it('matches subdomains of a known throwaway', () => {
        expect(isDisposableEmailDomain('mail.mailinator.com')).toBe(true);
        expect(isDisposableEmailDomain('a.b.guerrillamail.com')).toBe(true);
    });

    it('does not match real providers or lookalikes', () => {
        expect(isDisposableEmailDomain('gmail.com')).toBe(false);
        expect(isDisposableEmailDomain('outlook.com')).toBe(false);
        expect(isDisposableEmailDomain('stashai.co.uk')).toBe(false);
        expect(isDisposableEmailDomain('notmailinator.com')).toBe(false);
        expect(isDisposableEmailDomain('mailinator.com.co')).toBe(false);
        expect(isDisposableEmailDomain('')).toBe(false);
    });
});

describe('emailBase', () => {
    it('strips a +tag and lowercases', () => {
        expect(emailBase('Sam+bts2026@Outlook.com')).toEqual({ base: 'sam@outlook.com', plusAddressed: true });
        expect(emailBase('sam@outlook.com')).toEqual({ base: 'sam@outlook.com', plusAddressed: false });
    });

    it('removes dots for gmail and googlemail only', () => {
        expect(emailBase('S.a.m+1@gmail.com').base).toBe('sam@gmail.com');
        expect(emailBase('s.a.m@googlemail.com').base).toBe('sam@googlemail.com');
        expect(emailBase('s.a.m@outlook.com').base).toBe('s.a.m@outlook.com');
    });

    it('collapses a farm of gmail aliases onto one base', () => {
        const bases = ['a.b+1@gmail.com', 'ab+99@gmail.com', 'A.B@GMAIL.COM'].map((e) => emailBase(e).base);
        expect(new Set(bases).size).toBe(1);
    });

    it('survives junk input', () => {
        expect(emailBase('')).toEqual({ base: '', plusAddressed: false });
        expect(emailBase('nope')).toEqual({ base: 'nope', plusAddressed: false });
        expect(emailBase('@gmail.com')).toEqual({ base: '@gmail.com', plusAddressed: false });
    });
});

// ── mapSignals: the JSON→RiskSignals seam (review finding M12) ───────────────
describe('mapSignals', () => {
    const NUMERIC_KEYS: (keyof RiskSignals)[] = [
        'shared_device_users', 'shared_ip_users_max', 'shared_prefix_users_max',
        'email_base_shared_users', 'logged_days', 'distinct_amounts',
        'referees_total', 'referees_flagged',
    ];
    const NULLABLE_NUMERIC_KEYS: (keyof RiskSignals)[] = [
        'minutes_signup_to_entry', 'minutes_signup_to_first_log', 'max_abs_amount',
    ];
    const BOOL_KEYS: (keyof RiskSignals)[] = [
        'shared_device_with_referrer', 'shared_ip_with_referrer', 'email_plus_addressed', 'referred',
    ];

    it('maps every numeric key from the identically named JSON key (a swap would fail here)', () => {
        for (const key of [...NUMERIC_KEYS, ...NULLABLE_NUMERIC_KEYS]) {
            const marker = 7 + NUMERIC_KEYS.indexOf(key) + NULLABLE_NUMERIC_KEYS.indexOf(key) * 100;
            const out = mapSignals({ [key]: marker });
            expect(out[key]).toBe(marker);
            for (const other of [...NUMERIC_KEYS, ...NULLABLE_NUMERIC_KEYS]) {
                if (other !== key) expect(out[other]).not.toBe(marker);
            }
        }
    });

    it('maps every boolean key by name', () => {
        for (const key of BOOL_KEYS) {
            const out = mapSignals({ [key]: true });
            expect(out[key]).toBe(true);
            for (const other of BOOL_KEYS) if (other !== key) expect(out[other]).toBe(false);
        }
    });

    it('defaults safely on a missing or null payload', () => {
        for (const raw of [null, undefined, {}]) {
            const out = mapSignals(raw as Record<string, unknown> | null | undefined);
            for (const key of NUMERIC_KEYS) expect(out[key]).toBe(0);
            for (const key of NULLABLE_NUMERIC_KEYS) expect(out[key]).toBeNull();
            for (const key of BOOL_KEYS) expect(out[key]).toBe(false);
            expect(out.is_physical).toBeNull();
            expect(out.is_rooted).toBeNull();
            expect(out.email_disposable).toBe(false);
            expect(scoreRisk(out, THRESHOLDS).score).toBe(0);
        }
    });

    it('keeps tri-state device flags and ignores garbage types', () => {
        expect(mapSignals({ is_physical: false, is_rooted: true }).is_physical).toBe(false);
        expect(mapSignals({ is_physical: false, is_rooted: true }).is_rooted).toBe(true);
        expect(mapSignals({ is_physical: 'no', shared_device_users: '3', referred: 1 })).toMatchObject({
            is_physical: null, shared_device_users: 0, referred: false,
        });
        expect(mapSignals({ logged_days: Number.NaN }).logged_days).toBe(0);
    });

    it('derives email_disposable from the domain the SQL hands back', () => {
        expect(mapSignals({ email_domain: 'mailinator.com' }).email_disposable).toBe(true);
        expect(mapSignals({ email_domain: 'mail.yopmail.com' }).email_disposable).toBe(true);
        expect(mapSignals({ email_domain: 'gmail.com' }).email_disposable).toBe(false);
        expect(mapSignals({ email_domain: null }).email_disposable).toBe(false);
    });
});

describe('RISK_DEFAULT_THRESHOLDS', () => {
    it('are the exact values the migration seeds (review 40 / exclude 70)', () => {
        expect(RISK_DEFAULT_THRESHOLDS).toEqual({ review: 40, exclude: 70 });
        expect(THRESHOLDS).toEqual(RISK_DEFAULT_THRESHOLDS);
    });

    it('referral_ring fires at exactly 3 referees with half flagged', () => {
        const at3 = scoreRisk(mapSignals({ referees_total: 3, referees_flagged: 2 }), RISK_DEFAULT_THRESHOLDS);
        expect(at3.reasons.map((r) => r.code)).toContain('referral_ring');
        const at3low = scoreRisk(mapSignals({ referees_total: 3, referees_flagged: 1 }), RISK_DEFAULT_THRESHOLDS);
        expect(at3low.reasons.map((r) => r.code)).not.toContain('referral_ring');
    });
});
