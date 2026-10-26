/**
 * __tests__/accessAllowancePolicy.test.ts
 *
 * The free weekly allowance of manual expenses after the free Pro ends (DECISIONS D26,
 * ALLOWANCE-SPEC-2026-10-25.md), as the app's pure policy sees it:
 *   - access_state's `expired_allowance` is parsed defensively: absent or malformed is null, which is today's strict
 *     behaviour (an older server, a half-deployed one), never a promise the app cannot keep;
 *   - the week is Monday 00:00 to Monday 00:00 Europe/London, across the 25 Oct and 28 Mar clock changes;
 *   - the Quick Expense door ('manualExpense') is the core-write door unless an expired member has free expenses left;
 *   - copy only promises the allowance when the operator's switch is on AND the server is enforcing;
 *   - the refusal hint 'allowance_used' is what tells "used up this week" from "locked".
 */
import {
    allowanceAt,
    allowancePromise,
    capabilitiesFor,
    consumeAllowance,
    expiredAllowanceView,
    manualExpenseDoor,
    nextLondonWeekStart,
    parseAccessState,
    parseExpiredAllowance,
    resolveAccessPhase,
    type AccessPhase,
    type ExpiredAllowance,
} from '../lib/access/accessPolicy';
import { fixtureState } from '../lib/access/devFixture';
import { isAccessRequiredError, isAllowanceUsedError } from '../lib/access/admissionWrites';

const iso = (s: string) => Date.parse(s);
const RAW = {
    enabled: true, per_week: 5, applies: true, used_this_week: 2, remaining: 3,
    week_start: '2026-10-19', resets_at: '2026-10-26T00:00:00Z',
};
const allowance = (over: Partial<ExpiredAllowance> = {}): ExpiredAllowance => ({
    enabled: true, perWeek: 5, applies: true, usedThisWeek: 2, remaining: 3, resetsAt: iso('2026-10-26T00:00:00Z'), ...over,
});

describe('parseExpiredAllowance', () => {
    test('the server shape becomes the client shape, with the reset in ms', () => {
        expect(parseExpiredAllowance(RAW)).toEqual({
            enabled: true, perWeek: 5, applies: true, usedThisWeek: 2, remaining: 3, resetsAt: iso('2026-10-26T00:00:00Z'),
        });
    });

    test('an old server (no key) and every non-object are null, so the app keeps today\'s strict behaviour', () => {
        for (const raw of [undefined, null, 5, 'x', [], true]) expect(parseExpiredAllowance(raw)).toBeNull();
    });

    test('a weekly number outside the config\'s 1 to 20, or not a whole number, cannot be promised', () => {
        for (const per_week of [0, 21, -3, 2.5, '5', null, undefined, NaN]) {
            expect({ per_week, parsed: parseExpiredAllowance({ ...RAW, per_week }) }).toEqual({ per_week, parsed: null });
        }
        expect(parseExpiredAllowance({ ...RAW, per_week: 1, remaining: 1 })?.perWeek).toBe(1);
        expect(parseExpiredAllowance({ ...RAW, per_week: 20, remaining: 20 })?.perWeek).toBe(20);
    });

    test('without a reset time the weekday cannot be told, so the whole answer is not used', () => {
        expect(parseExpiredAllowance({ ...RAW, resets_at: undefined })).toBeNull();
        expect(parseExpiredAllowance({ ...RAW, resets_at: 'not a date' })).toBeNull();
    });

    test('only an explicit true switches anything on', () => {
        expect(parseExpiredAllowance({ ...RAW, enabled: 'true' })?.enabled).toBe(false);
        expect(parseExpiredAllowance({ ...RAW, enabled: 1 })?.enabled).toBe(false);
        expect(parseExpiredAllowance({ ...RAW, applies: 'yes' })).toMatchObject({ applies: false, remaining: 0 });
    });

    test('the server says remaining is 0 unless it applies; the app never trusts more than that, or more than the week holds', () => {
        expect(parseExpiredAllowance({ ...RAW, applies: false, remaining: 3 })).toMatchObject({ applies: false, remaining: 0 });
        expect(parseExpiredAllowance({ ...RAW, remaining: 9 })?.remaining).toBe(5);
        expect(parseExpiredAllowance({ ...RAW, remaining: -1, used_this_week: 4 })).toMatchObject({ remaining: 1, usedThisWeek: 4 });
        expect(parseExpiredAllowance({ ...RAW, remaining: undefined, used_this_week: 5 })?.remaining).toBe(0);
    });

    test('parseAccessState carries it, and a state without the key still parses (null)', () => {
        const base = {
            server_now: '2026-10-24T09:00:00Z', member: true, eligibility: 'member', enforcement_enabled: true,
            grant: { id: 'g', started_at: '2026-10-10T09:00:00Z', ends_at: '2026-10-24T08:00:00Z' },
        };
        expect(parseAccessState({ ...base, expired_allowance: RAW })?.expiredAllowance).toMatchObject({ perWeek: 5, remaining: 3 });
        expect(parseAccessState(base)?.expiredAllowance).toBeNull();
        expect(parseAccessState({ ...base, expired_allowance: { enabled: true } })?.expiredAllowance).toBeNull();
    });
});

describe('the allowance week: Monday 00:00 Europe/London', () => {
    test('the next week start from the middle of a week is the following Monday midnight', () => {
        // Wed 21 Oct 2026 (BST): Monday 26 Oct 00:00 is GMT, since the clocks went back on Sunday 25 Oct.
        expect(nextLondonWeekStart(iso('2026-10-21T15:30:00Z'))).toBe(iso('2026-10-26T00:00:00Z'));
        // Wed 4 Nov (GMT): Monday 9 Nov.
        expect(nextLondonWeekStart(iso('2026-11-04T12:00:00Z'))).toBe(iso('2026-11-09T00:00:00Z'));
    });

    test('Sunday 23:59 is still this week and Monday 00:00 is the next (strictly after)', () => {
        expect(nextLondonWeekStart(iso('2026-10-25T23:59:00Z'))).toBe(iso('2026-10-26T00:00:00Z'));
        expect(nextLondonWeekStart(iso('2026-10-26T00:00:00Z'))).toBe(iso('2026-11-02T00:00:00Z'));
    });

    test('across the autumn clock change the week is 7 days and an hour long (25 Oct 2026)', () => {
        // Monday 19 Oct 00:00 BST is Sunday 18 Oct 23:00 UTC; the next Monday midnight is 26 Oct 00:00 GMT = 00:00 UTC.
        const next = nextLondonWeekStart(iso('2026-10-18T23:00:00Z'));
        expect(next).toBe(iso('2026-10-26T00:00:00Z'));
        expect(next - iso('2026-10-18T23:00:00Z')).toBe(7 * 86_400_000 + 3_600_000);
    });

    test('across the spring clock change the week is 7 days less an hour (28 Mar 2027)', () => {
        // Monday 22 Mar 2027 00:00 GMT; Monday 29 Mar 00:00 BST is Sunday 28 Mar 23:00 UTC.
        const next = nextLondonWeekStart(iso('2027-03-22T00:00:00Z'));
        expect(next).toBe(iso('2027-03-28T23:00:00Z'));
        expect(next - iso('2027-03-22T00:00:00Z')).toBe(7 * 86_400_000 - 3_600_000);
        // And from the Saturday before: the same Monday midnight.
        expect(nextLondonWeekStart(iso('2027-03-27T12:00:00Z'))).toBe(iso('2027-03-28T23:00:00Z'));
    });

    test('allowanceAt keeps this week\'s count until the reset instant, then starts the new week with none used', () => {
        const a = allowance({ usedThisWeek: 5, remaining: 0 });
        expect(allowanceAt(a, iso('2026-10-25T23:59:59Z'))).toBe(a);
        expect(allowanceAt(a, iso('2026-10-26T00:00:00Z'))).toEqual({
            ...a, usedThisWeek: 0, remaining: 5, resetsAt: iso('2026-11-02T00:00:00Z'),
        });
    });

    test('a count read offline days ago rolls over as many weeks as have passed', () => {
        const a = allowance({ usedThisWeek: 5, remaining: 0 });
        expect(allowanceAt(a, iso('2026-11-10T09:00:00Z'))).toMatchObject({ remaining: 5, resetsAt: iso('2026-11-16T00:00:00Z') });
    });

    test('a rollover never gives a slot to a member the allowance does not apply to', () => {
        const a = allowance({ applies: false, remaining: 0 });
        expect(allowanceAt(a, iso('2026-10-27T09:00:00Z'))).toMatchObject({ applies: false, remaining: 0 });
    });

    test('consumeAllowance takes one off (never below 0), in the right week', () => {
        expect(consumeAllowance(allowance(), iso('2026-10-24T09:00:00Z'))).toMatchObject({ usedThisWeek: 3, remaining: 2 });
        expect(consumeAllowance(allowance({ usedThisWeek: 5, remaining: 0 }), iso('2026-10-24T09:00:00Z'))).toMatchObject({ usedThisWeek: 6, remaining: 0 });
        // After the reset the use belongs to the new week.
        expect(consumeAllowance(allowance({ usedThisWeek: 5, remaining: 0 }), iso('2026-10-26T08:00:00Z')))
            .toMatchObject({ usedThisWeek: 1, remaining: 4, resetsAt: iso('2026-11-02T00:00:00Z') });
    });
});

describe('what the copy may promise, and who the allowance is for', () => {
    test('allowancePromise: the operator\'s switch on AND the server enforcing; nothing otherwise', () => {
        expect(allowancePromise(allowance(), true)).toBe(5);
        expect(allowancePromise(allowance({ enabled: false }), true)).toBeNull();
        expect(allowancePromise(allowance(), false)).toBeNull();
        expect(allowancePromise(allowance(), undefined)).toBeNull();
        expect(allowancePromise(null, true)).toBeNull();
        expect(allowancePromise(undefined, true)).toBeNull();
        // Promised for an active member too (the start notice says what comes after), whatever `applies` says.
        expect(allowancePromise(allowance({ applies: false, remaining: 0 }), true)).toBe(5);
    });

    test('expiredAllowanceView: only an expired, enforced member the allowance applies to', () => {
        expect(expiredAllowanceView('expired', true, allowance())).toEqual({ perWeek: 5, remaining: 3, resetsAt: iso('2026-10-26T00:00:00Z') });
        expect(expiredAllowanceView('expired', true, allowance({ remaining: 0 }))).toMatchObject({ remaining: 0 });
        for (const phase of ['active', 'ending_soon', 'not_started', 'eligible', 'subscribed', 'not_in_pilot', 'loading', 'unknown'] as AccessPhase[]) {
            expect({ phase, view: expiredAllowanceView(phase, true, allowance()) }).toEqual({ phase, view: null });
        }
        expect(expiredAllowanceView('expired', true, allowance({ enabled: false }))).toBeNull();
        expect(expiredAllowanceView('expired', true, allowance({ applies: false, remaining: 0 }))).toBeNull();
        expect(expiredAllowanceView('expired', false, allowance())).toBeNull();
        expect(expiredAllowanceView('expired', undefined, allowance())).toBeNull();
        expect(expiredAllowanceView('expired', true, null)).toBeNull();
    });
});

describe('manualExpenseDoor: the Quick Expense "Expense" save and nothing else', () => {
    test('an expired member with free expenses left may add one; with none left it is the plain subscribe door', () => {
        expect(manualExpenseDoor('expired', true, allowance())).toBe('allow');
        expect(manualExpenseDoor('expired', true, allowance({ remaining: 1 }))).toBe('allow');
        expect(manualExpenseDoor('expired', true, allowance({ remaining: 0 }))).toBe('subscribe');
    });

    test('switch off, an older server, or an allowance that does not apply is exactly today\'s door', () => {
        expect(manualExpenseDoor('expired', true, allowance({ enabled: false }))).toBe('subscribe');
        expect(manualExpenseDoor('expired', true, null)).toBe('subscribe');
        expect(manualExpenseDoor('expired', true, undefined)).toBe('subscribe');
        expect(manualExpenseDoor('expired', true, allowance({ applies: false, remaining: 0 }))).toBe('subscribe');
    });

    test('every other phase has the core-write door, allowance or not', () => {
        for (const phase of ['eligible', 'not_started', 'active', 'ending_soon', 'subscribed', 'not_in_pilot', 'loading', 'unknown'] as AccessPhase[]) {
            expect({ phase, door: manualExpenseDoor(phase, true, allowance()) }).toEqual({ phase, door: capabilitiesFor(phase, true).coreWrite });
        }
    });

    test('with enforcement off nothing is refused at all (D12), allowance or not', () => {
        expect(manualExpenseDoor('expired', false, null)).toBe('allow');
        expect(manualExpenseDoor('expired', false, allowance({ remaining: 0 }))).toBe('allow');
    });

    test('capabilities themselves are untouched: scans, voice, AI and new plans stay Pro for an expired member', () => {
        expect(capabilitiesFor('expired', true)).toEqual({ coreWrite: 'subscribe', premium: 'subscribe', preserved: 'allow' });
    });
});

describe('the refusal hint', () => {
    const refusal = { code: 'PT402', message: 'access_required', details: null, hint: 'allowance_used' };

    test('PT402 access_required with the hint allowance_used is "used up this week"', () => {
        expect(isAccessRequiredError(refusal)).toBe(true);
        expect(isAllowanceUsedError(refusal)).toBe(true);
    });

    test('the plain refusal (today\'s hint), another code, and no error are not', () => {
        expect(isAllowanceUsedError({ ...refusal, hint: 'Subscribe to Stash Pro to add new records.' })).toBe(false);
        expect(isAllowanceUsedError({ code: 'PT402', message: 'access_required' })).toBe(false);
        expect(isAllowanceUsedError({ code: '23505', message: 'duplicate', hint: 'allowance_used' })).toBe(false);
        expect(isAllowanceUsedError({ message: 'Network request failed' })).toBe(false);
        expect(isAllowanceUsedError(null)).toBe(false);
        expect(isAllowanceUsedError(undefined)).toBe(false);
        expect(isAllowanceUsedError('allowance_used')).toBe(false);
    });
});

describe('the dev fixtures for visual review', () => {
    const NOW = iso('2026-10-24T09:00:00Z');

    test('"expired_allowance" is an expired member with 3 of 5 left, back at the next London Monday midnight', () => {
        const st = fixtureState('expired_allowance', NOW);
        expect(resolveAccessPhase({ state: st, now: NOW, storePro: false, loading: false })).toBe('expired');
        expect(st.expiredAllowance).toEqual({ enabled: true, perWeek: 5, applies: true, usedThisWeek: 2, remaining: 3, resetsAt: iso('2026-10-26T00:00:00Z') });
    });

    test('"expired_allowance_used" has none left; plain "expired" has no allowance at all', () => {
        expect(fixtureState('expired_allowance_used', NOW).expiredAllowance).toMatchObject({ remaining: 0, usedThisWeek: 5 });
        expect(fixtureState('expired', NOW).expiredAllowance).toBeNull();
        expect(fixtureState('active', NOW).expiredAllowance).toBeNull();
    });
});
