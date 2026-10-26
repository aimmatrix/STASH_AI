/**
 * Seven-day access pilot, client policy (lib/access/accessPolicy.ts).
 * Scenario ids refer to docs/development/stash-experience-2026-10-23/ACCEPTANCE.md.
 */
import {
    ACCESS_GRANT_MS,
    ACCESS_RETRY_DELAYS_MS,
    accessDaysLeft,
    accessRemainingShare,
    capabilitiesFor,
    eligibilityMessage,
    estimateServerNow,
    formatAccessDateLong,
    formatAccessDay,
    formatAccessEnd,
    formatAccessTime,
    formatAccessWeekday,
    hoursLeft,
    isAccessRecapOpen,
    isFirstWeekRecapOpen,
    isLastDay,
    isPendingAccessState,
    parseAccessState,
    previewEnd,
    grantDays,
    refusalAction,
    resolveAccessPhase,
    type AccessServerState,
} from '../lib/access/accessPolicy';

// F04: start 2026-10-23 12:00 UTC, end 14 days later 2026-11-06 12:00 UTC; Europe/London leaves BST on 25 Oct.
const START = Date.parse('2026-10-23T12:00:00Z');
const END = Date.parse('2026-11-06T12:00:00Z');

const raw = (over: Record<string, unknown> = {}) => ({
    server_now: '2026-10-24T09:00:00Z',
    policy_version: 'fourteen_day_v1',
    member: true,
    eligibility: 'member',
    starts_enabled: true,
    enforcement_enabled: true,
    grant_hours: 336,
    grant: { id: 'g1', started_at: '2026-10-23T12:00:00Z', ends_at: '2026-11-06T12:00:00Z' },
    experiment: null,
    entitled: true,
    independent_entitlement: false,
    core_enforced: false,
    ...over,
});
const state = (over: Record<string, unknown> = {}) => parseAccessState(raw(over)) as AccessServerState;

describe('parseAccessState', () => {
    test('reads the server payload', () => {
        const s = state({ experiment: { key: 'uk', arm: 'B', offer_config_version: 'v1', products: { ios: 'p' } } });
        expect(s.grant).toEqual({ id: 'g1', startedAt: START, endsAt: END });
        expect(s.experiment).toEqual({ key: 'uk', arm: 'B', offerConfigVersion: 'v1', products: { ios: 'p', android: undefined } });
        expect(END - START).toBe(ACCESS_GRANT_MS);
        expect(s.grantHours).toBe(336);
    });

    test('D15 the policy length comes from the server; anything outside whole days 3–30 falls back to 14', () => {
        expect(state({ grant_hours: 168 }).grantHours).toBe(168);
        for (const bad of [0, 48, 100, 744, '336', null]) expect(state({ grant_hours: bad }).grantHours).toBe(336);
        expect(grantDays(null, 168)).toBe(7);
        expect(grantDays(null)).toBe(14);
        expect(grantDays({ id: 'g', startedAt: START, endsAt: END }, 168)).toBe(14);
    });

    test('malformed answers are unknown (null), never an expired verdict', () => {
        expect(parseAccessState(null)).toBeNull();
        expect(parseAccessState({})).toBeNull();
        expect(parseAccessState(raw({ eligibility: 'whatever' }))).toBeNull();
        expect(parseAccessState(raw({ server_now: 'nope' }))).toBeNull();
        expect(parseAccessState(raw({ grant: { id: 'g', started_at: '2026-10-30T12:00:00Z', ends_at: '2026-10-23T12:00:00Z' } }))).toBeNull();
    });
});

describe('resolveAccessPhase', () => {
    const at = (iso: string) => Date.parse(iso);

    test('A11 loading and unknown are distinct from expired', () => {
        expect(resolveAccessPhase({ state: null, now: END + 1, storePro: false, loading: true })).toBe('loading');
        expect(resolveAccessPhase({ state: null, now: END + 1, storePro: false, loading: false })).toBe('unknown');
        expect(capabilitiesFor('unknown')).toEqual({ coreWrite: 'allow', premium: 'wait', preserved: 'allow' });
    });

    test('A08 legacy and ineligible accounts stay on legacy rules', () => {
        for (const e of ['not_new', 'has_access', 'internal', 'enrollment_closed', 'anonymous']) {
            const s = state({ member: false, eligibility: e, grant: null });
            expect(resolveAccessPhase({ state: s, now: END, storePro: false, loading: false })).toBe('not_in_pilot');
        }
        expect(capabilitiesFor('not_in_pilot').coreWrite).toBe('allow');
    });

    test('eligible → not started → active → ending soon → expired, on the stored instant (A06)', () => {
        expect(resolveAccessPhase({ state: state({ member: false, eligibility: 'eligible', grant: null }), now: START, storePro: false, loading: false })).toBe('eligible');
        expect(resolveAccessPhase({ state: state({ grant: null }), now: START, storePro: false, loading: false })).toBe('not_started');
        const s = state();
        expect(resolveAccessPhase({ state: s, now: at('2026-10-24T09:00:00Z'), storePro: false, loading: false })).toBe('active');
        // D16: the price window is the last 3 days.
        expect(resolveAccessPhase({ state: s, now: END - 72 * 3_600_000 - 1, storePro: false, loading: false })).toBe('active');
        expect(resolveAccessPhase({ state: s, now: END - 72 * 3_600_000, storePro: false, loading: false })).toBe('ending_soon');
        expect(resolveAccessPhase({ state: s, now: END - 1, storePro: false, loading: false })).toBe('ending_soon');
        expect(resolveAccessPhase({ state: s, now: END, storePro: false, loading: false })).toBe('expired');
        expect(capabilitiesFor('not_started')).toMatchObject({ coreWrite: 'start', premium: 'start' });
        expect(capabilitiesFor('expired')).toMatchObject({ coreWrite: 'subscribe', premium: 'subscribe', preserved: 'allow' });
    });

    test('A14/N07 a store purchase or another valid source wins over the grant clock', () => {
        const s = state();
        expect(resolveAccessPhase({ state: s, now: END + 1, storePro: true, loading: false })).toBe('subscribed');
        expect(resolveAccessPhase({ state: state({ independent_entitlement: true }), now: END + 1, storePro: false, loading: false })).toBe('subscribed');
    });
});

describe('time', () => {
    test('A07 a moved device clock cannot extend or end access: server time + monotonic elapsed', () => {
        const s = state({ server_now: '2026-10-30T11:00:00Z' });
        // fetched at monotonic 1000; 30 minutes later on the monotonic clock
        expect(estimateServerNow(s, 1000, 1000 + 30 * 60_000)).toBe(Date.parse('2026-10-30T11:30:00Z'));
        // a monotonic clock never runs backwards; a negative delta is clamped
        expect(estimateServerNow(s, 5000, 1000)).toBe(Date.parse('2026-10-30T11:00:00Z'));
    });

    test('F04 the end renders in local time across the DST change (12:00 GMT, not "start time")', () => {
        const label = formatAccessEnd(END, 'en-GB', 'Europe/London');
        expect(label).toMatch(/Friday/);
        expect(label).toMatch(/6 November/);
        expect(label).toMatch(/12:00/);
        // The same instant started at 13:00 BST: the local clock time moved, the duration did not.
        expect(new Intl.DateTimeFormat('en-GB', { hour: '2-digit', minute: '2-digit', timeZone: 'Europe/London' }).format(new Date(START))).toBe('13:00');
        // A07 time-zone change: same instant, local label follows the zone.
        expect(formatAccessEnd(END, 'en-GB', 'America/New_York')).toMatch(/07:00/);
    });

    test('previewEnd is the policy\'s elapsed hours from the server clock (336 by default)', () => {
        expect(previewEnd(START)).toBe(END);
        expect(previewEnd(START, 168)).toBe(START + 168 * 3_600_000);
    });

    test('N01/D22 recap opens 72 h before the end (with the price) regardless of weekday and closes a week after', () => {
        const g = { id: 'g', startedAt: START, endsAt: END };
        expect(isAccessRecapOpen(g, END - 72 * 3_600_000 - 1)).toBe(false);
        expect(isAccessRecapOpen(g, END - 72 * 3_600_000)).toBe(true);
        expect(isAccessRecapOpen(g, END - 24 * 3_600_000)).toBe(true);
        expect(isAccessRecapOpen(g, END + 6 * 86_400_000)).toBe(true);
        expect(isAccessRecapOpen(g, END + 7 * 86_400_000)).toBe(false);
        expect(isAccessRecapOpen(null, END)).toBe(false);
        // A Tuesday start gets its recap on Monday, not the following Sunday.
        const tue = Date.parse('2026-10-27T10:00:00Z');
        expect(isAccessRecapOpen({ id: 't', startedAt: tue, endsAt: tue + ACCESS_GRANT_MS }, tue + ACCESS_GRANT_MS - 3_600_000)).toBe(true);
    });

    test('hoursLeft floors and never goes negative', () => {
        const g = { id: 'g', startedAt: START, endsAt: END };
        expect(hoursLeft(g, END - 90 * 60_000)).toBe(1);
        expect(hoursLeft(g, END + 1)).toBe(0);
    });
});

describe('eligibility messages', () => {
    test('refusals that the person can act on are explained; plain eligibility is not', () => {
        expect(eligibilityMessage('eligible')).toBeNull();
        expect(eligibilityMessage('member')).toBeNull();
        expect(eligibilityMessage('verification_required')).toMatch(/Confirm your email/);
        expect(eligibilityMessage('storefront_unknown')).toMatch(/try again/);
        expect(eligibilityMessage('enrollment_closed')).toMatch(/Nothing has changed/);
    });
});

describe('B08 a server refusal never asks a payer to pay again', () => {
    test('the store says Pro: reconcile on the server and resend, no paywall', () => {
        expect(refusalAction('subscribed')).toBe('reconcile');
    });
    test('everyone else gets the one way forward', () => {
        expect(refusalAction('not_started')).toBe('start');
        expect(refusalAction('eligible')).toBe('start');
        for (const p of ['active', 'ending_soon', 'expired', 'unknown', 'loading', 'not_in_pilot'] as const) expect(refusalAction(p)).toBe('subscribe');
    });
});

describe('A23/E12 the app follows the server switches (pause and rollback need no app update)', () => {
    const after = Date.parse('2026-10-31T09:00:00Z');

    test('starts paused: a member who has not started is released to legacy rules', () => {
        const s = state({ grant: null, entitled: false, starts_enabled: false });
        expect(resolveAccessPhase({ state: s, now: after, storePro: false, loading: false })).toBe('not_in_pilot');
        expect(resolveAccessPhase({ state: state({ grant: null, entitled: false }), now: after, storePro: false, loading: false })).toBe('not_started');
    });

    test('enforcement off: an ended or unstarted week blocks nothing; on: it routes to subscribe / start', () => {
        for (const p of ['expired', 'not_started'] as const) {
            expect(capabilitiesFor(p, false)).toEqual({ coreWrite: 'allow', premium: 'allow', preserved: 'allow' });
        }
        expect(capabilitiesFor('expired', true)).toMatchObject({ coreWrite: 'subscribe', premium: 'subscribe' });
        expect(capabilitiesFor('not_started', true)).toMatchObject({ coreWrite: 'start', premium: 'start' });
        // The switch never loosens the unknown state (no server answer to trust).
        expect(capabilitiesFor('unknown', false)).toMatchObject({ premium: 'wait' });
    });
});



describe('P2 an answer that is not decided yet is pending, not "no"', () => {
    test('storefront_unknown, profile_pending and verification_required are pending; verdicts are not', () => {
        for (const e of ['storefront_unknown', 'profile_pending', 'verification_required']) {
            expect(isPendingAccessState(state({ member: false, eligibility: e, grant: null }))).toBe(true);
        }
        for (const e of ['not_new', 'has_access', 'internal', 'enrollment_closed', 'already_used', 'unsupported_storefront', 'eligible']) {
            expect(isPendingAccessState(state({ member: false, eligibility: e, grant: null }))).toBe(false);
        }
        // A member is never pending, whatever the eligibility word says.
        expect(isPendingAccessState(state())).toBe(false);
        expect(isPendingAccessState(null)).toBe(false);
    });

    test('the retries are 3 s, 10 s, 30 s and then stop', () => {
        expect(ACCESS_RETRY_DELAYS_MS).toEqual([3000, 10000, 30000]);
    });
});

describe('P-G15 starts paused releases an eligible account too', () => {
    test('eligible with starts on is offered; with starts paused it is legacy (nothing to open)', () => {
        const eligible = (starts: boolean) => resolveAccessPhase({
            state: state({ member: false, eligibility: 'eligible', grant: null, starts_enabled: starts }), now: START, storePro: false, loading: false,
        });
        expect(eligible(true)).toBe('eligible');
        expect(eligible(false)).toBe('not_in_pilot');
    });
});

describe('P4/P5/P7 the free days as the screens say them', () => {
    const g = { id: 'g', startedAt: START, endsAt: END };

    test('days left are calendar days; the last day is 0', () => {
        expect(accessDaysLeft(g, Date.parse('2026-10-24T09:00:00Z'))).toBe(13);
        expect(accessDaysLeft(g, Date.parse('2026-11-06T01:00:00Z'))).toBe(0);
        expect(accessDaysLeft(g, END + 1)).toBe(0);
        expect(accessDaysLeft(null, START)).toBe(0);
    });

    test('the last day is the final 24 hours and not after the end', () => {
        expect(isLastDay(g, END - 24 * 3_600_000 - 1)).toBe(false);
        expect(isLastDay(g, END - 24 * 3_600_000)).toBe(true);
        expect(isLastDay(g, END - 1)).toBe(true);
        expect(isLastDay(g, END)).toBe(false);
        expect(isLastDay(null, END)).toBe(false);
    });

    test('the ring shows the share of the days still ahead, clamped', () => {
        expect(accessRemainingShare(g, START)).toBe(1);
        expect(accessRemainingShare(g, START + ACCESS_GRANT_MS / 2)).toBeCloseTo(0.5);
        expect(accessRemainingShare(g, END + 1)).toBe(0);
        expect(accessRemainingShare(g, START - 5)).toBe(1);
        expect(accessRemainingShare(null, START)).toBe(0);
    });

    test('the first-week recap is day 7 until the final recap takes over, and a short grant has none', () => {
        expect(isFirstWeekRecapOpen(g, START + 7 * 86_400_000 - 1)).toBe(false);
        expect(isFirstWeekRecapOpen(g, START + 7 * 86_400_000)).toBe(true);
        expect(isFirstWeekRecapOpen(g, END - 72 * 3_600_000 - 1)).toBe(true);
        expect(isFirstWeekRecapOpen(g, END - 72 * 3_600_000)).toBe(false);
        const week = { id: 'w', startedAt: START, endsAt: START + 7 * 86_400_000 };
        expect(isFirstWeekRecapOpen(week, START + 6 * 86_400_000)).toBe(false);
        expect(isFirstWeekRecapOpen(null, START)).toBe(false);
    });

    test('dates and times render in the viewer\'s zone: Friday 6 November, "Fri 6 Nov", 12:00, the weekday alone', () => {
        expect(formatAccessDateLong(END, 'en-GB', 'Europe/London')).toBe('Friday 6 November');
        expect(formatAccessDay(END, 'en-GB', 'Europe/London')).toBe('Fri 6 Nov');
        expect(formatAccessTime(END, 'en-GB', 'Europe/London')).toBe('12:00');
        expect(formatAccessTime(END, 'en-GB', 'America/New_York')).toBe('07:00');
        expect(formatAccessWeekday(END, 'en-GB', 'Europe/London')).toBe('Friday');
        expect(formatAccessWeekday(END, 'de', 'Europe/London')).toBe('Freitag');
    });
});
