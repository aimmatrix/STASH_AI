/**
 * __tests__/analyticsTrackPipeline.test.ts
 *
 * track() is the one door every app event goes through (final_design.md §B.5):
 *   1. the test tap sees the builder's raw props;
 *   2. a canonical name is validated strictly (unknown keys / bad values
 *      dropped, missing required keys recorded);
 *   3. a name that is neither canonical nor a frozen legacy name is still sent,
 *      sanitised, with policy_edits and an 'unknown_event' violation;
 *   4. the legacy sanitiser runs on everything;
 *   5. policy_edits only when > 0, the feature stamp last;
 *   6. the in-process bus hears the final props;
 *   7. posthog.capture, with `{ timestamp }` as the 3rd argument when given.
 * It never throws: not when capture throws, not when the props' getters throw.
 */

jest.mock('../lib/posthog', () => ({
    posthog: { capture: jest.fn(), identify: jest.fn(), reset: jest.fn(), screen: jest.fn() },
}));

import { __setAnalyticsTestTap, emit, track } from '../lib/analytics';
import { __resetAnalyticsBusForTests, subscribeAnalyticsEvents } from '../lib/analyticsBus';
import { validateCanonical } from '../lib/analyticsCatalogue';
import { featureProps } from '../lib/analyticsFeatures';
import { getPolicyViolations, resetPolicyViolations } from '../lib/analyticsPolicy';

const { posthog } = require('../lib/posthog') as { posthog: { capture: jest.Mock; screen: jest.Mock } };

const JOURNEY_ID = '3f2b8c1e-9d4a-4b7e-8a1c-0123456789ab';

function validReset() {
    return { cause: 'user_sign_out' };
}

function lastCapture(): unknown[] {
    return posthog.capture.mock.calls[posthog.capture.mock.calls.length - 1];
}

function rules(): string[] {
    return getPolicyViolations().map((v) => `${v.event}.${v.key}:${v.rule}`);
}

beforeEach(() => {
    posthog.capture.mockReset();
    resetPolicyViolations();
    __resetAnalyticsBusForTests();
    __setAnalyticsTestTap(null);
});

afterEach(() => {
    __setAnalyticsTestTap(null);
});

describe('canonical events', () => {
    it('a valid canonical event passes untouched, with no policy_edits', () => {
        track('identity_reset', validReset());
        const [event, props] = lastCapture() as [string, Record<string, unknown>];
        expect(event).toBe('identity_reset');
        expect(props).toEqual({ cause: 'user_sign_out', ...featureProps('identity_reset') });
        expect(props).not.toHaveProperty('policy_edits');
        const { feature: _f, feature_area: _a, ...own } = props;
        expect(validateCanonical(event, own).edits).toBe(0);
        expect(rules()).toEqual([]);
    });

    it('drops an unknown key, counts it in policy_edits and records a canonical violation', () => {
        track('identity_reset', { cause: 'account_switch', merchant_label: 'Tesco' });
        const [, props] = lastCapture() as [string, Record<string, unknown>];
        expect(props).toMatchObject({ cause: 'account_switch', policy_edits: 1 });
        expect(props).not.toHaveProperty('merchant_label');
        expect(rules()).toEqual(['identity_reset.merchant_label:canonical_unknown_key']);
        // This test leaves a canonical violation on purpose; clear it for the jest gate.
        resetPolicyViolations();
    });

    it('drops bad values', () => {
        track('account_deletion_result', { outcome: 'maybe', error_status: 99 });
        const [, props] = lastCapture() as [string, Record<string, unknown>];
        expect(props).toEqual({ policy_edits: 2, ...featureProps('account_deletion_result') });
        expect(rules().sort()).toEqual([
            'account_deletion_result.error_status:canonical_bad_value',
            'account_deletion_result.outcome:canonical_bad_value',
        ]);
        resetPolicyViolations();
    });

    it('records a missing required key', () => {
        track('account_deletion_result', { error_code: 'server' });
        const [, props] = lastCapture() as [string, Record<string, unknown>];
        expect(props).toEqual({ error_code: 'server', policy_edits: 1, ...featureProps('account_deletion_result') });
        expect(rules()).toEqual(['account_deletion_result.outcome:canonical_missing_required']);
        resetPolicyViolations();
    });

    it('emit() is track() for a typed canonical name', () => {
        emit('identity_reset', { cause: 'account_deleted' });
        expect(lastCapture()[0]).toBe('identity_reset');
        expect((lastCapture()[1] as Record<string, unknown>).cause).toBe('account_deleted');
        expect(lastCapture()).toHaveLength(2);
    });

    it('a uuid journey_id survives both the validator and the sanitiser', () => {
        track('offline_queue_discarded', { reason: 'sign_out', pending_band: '1', parked_band: '0', read_ok: true });
        track('log_sheet_opened', { entry: 'home', journey_id: JOURNEY_ID });
        expect((lastCapture()[1] as Record<string, unknown>).journey_id).toBe(JOURNEY_ID);
        expect(rules()).toEqual([]);
    });
});

describe('legacy and unknown events', () => {
    it('a legacy event is sanitised: forbidden keys dropped, PII redacted, counted', () => {
        track('pot_created', { merchant: 'Tesco', note: 'x', label: 'me@example.com', count: 2 });
        const [event, props] = lastCapture() as [string, Record<string, unknown>];
        expect(event).toBe('pot_created');
        expect(props).toEqual({ label: '[redacted]', count: 2, policy_edits: 3, feature: 'pots', feature_area: 'save' });
        expect(rules().sort()).toEqual([
            'pot_created.label:redacted_content',
            'pot_created.merchant:forbidden_key',
            'pot_created.note:forbidden_key',
        ]);
    });

    it('a clean legacy event carries no policy_edits', () => {
        track('pot_created', { foo: 'bar' });
        expect(lastCapture()).toEqual(['pot_created', { foo: 'bar', feature: 'pots', feature_area: 'save' }]);
    });

    it('an unknown event name is still sent, sanitised, with policy_edits 1 and an unknown_event violation', () => {
        track('totally_new_event', { ok: true });
        const [event, props] = lastCapture() as [string, Record<string, unknown>];
        expect(event).toBe('totally_new_event');
        expect(props).toMatchObject({ ok: true, policy_edits: 1 });
        expect(rules()).toEqual(['totally_new_event.:unknown_event']);
    });

    it('stamps featureProps LAST: a caller can never override the registry', () => {
        track('pot_created', { feature: 'hacked', feature_area: 'nope' });
        const [, props] = lastCapture() as [string, Record<string, unknown>];
        expect(props.feature).toBe('pots');
        expect(props.feature_area).toBe('save');
        const keys = Object.keys(props);
        expect(keys.slice(-2)).toEqual(['feature', 'feature_area']);
        expect(props.policy_edits).toBe(2);
    });

    it('drops reserved context names a caller tries to set', () => {
        track('pot_created', { local_hour: 3, app_environment: 'production', $set: { a: 1 } });
        const [, props] = lastCapture() as [string, Record<string, unknown>];
        expect(props).toEqual({ policy_edits: 3, feature: 'pots', feature_area: 'save' });
    });
});

describe('delivery', () => {
    it('forwards { timestamp } as the third capture argument, and only then', () => {
        const at = new Date('2026-10-24T12:00:00Z');
        track('pot_created', {}, { timestamp: at });
        expect(lastCapture()).toEqual(['pot_created', { feature: 'pots', feature_area: 'save' }, { timestamp: at }]);
        track('pot_created', {});
        expect(lastCapture()).toHaveLength(2);
    });

    it('tells the bus (subscribers get the final props)', () => {
        const heard: [string, Readonly<Record<string, unknown>>][] = [];
        subscribeAnalyticsEvents((event, props) => heard.push([event, props]));
        track('pot_created', { merchant: 'Tesco', count: 1 });
        expect(heard).toEqual([['pot_created', { count: 1, policy_edits: 1, feature: 'pots', feature_area: 'save' }]]);
    });

    it('the test tap sees the raw builder props, before any policy', () => {
        const tapped: [string, Record<string, unknown> | undefined][] = [];
        __setAnalyticsTestTap((event, raw) => tapped.push([event, raw]));
        const raw = { merchant: 'Tesco', count: 1 };
        track('pot_created', raw);
        expect(tapped).toEqual([['pot_created', raw]]);
        expect(tapped[0][1]).toBe(raw);
        expect(lastCapture()[1]).not.toHaveProperty('merchant');
    });

    it('a throwing test tap changes nothing', () => {
        __setAnalyticsTestTap(() => { throw new Error('tap'); });
        track('pot_created', { count: 1 });
        expect(lastCapture()).toEqual(['pot_created', { count: 1, feature: 'pots', feature_area: 'save' }]);
    });
});

describe('never throws', () => {
    it('when posthog.capture throws', () => {
        posthog.capture.mockImplementation(() => { throw new Error('native module gone'); });
        expect(() => track('pot_created', { count: 1 })).not.toThrow();
        expect(() => track('identity_reset', validReset(), { timestamp: new Date() })).not.toThrow();
    });

    it('when the props object has throwing getters (fails closed: nothing of it is sent)', () => {
        const hostile = {};
        Object.defineProperty(hostile, 'count', { enumerable: true, get() { throw new Error('getter'); } });
        expect(() => track('pot_created', hostile)).not.toThrow();
        const [, props] = lastCapture() as [string, Record<string, unknown>];
        expect(props).not.toHaveProperty('count');
        expect(props.policy_edits).toBeGreaterThanOrEqual(1);
    });

    it('when a canonical props object has throwing getters', () => {
        const hostile = {};
        Object.defineProperty(hostile, 'cause', { enumerable: true, get() { throw new Error('getter'); } });
        expect(() => track('identity_reset', hostile)).not.toThrow();
        resetPolicyViolations();
    });

    it('when a bus subscriber throws', () => {
        subscribeAnalyticsEvents(() => { throw new Error('listener'); });
        expect(() => track('pot_created', { count: 1 })).not.toThrow();
        expect(posthog.capture).toHaveBeenCalledTimes(1);
    });

    it('when props is not even an object', () => {
        expect(() => track('pot_created', 'oops' as never)).not.toThrow();
        expect(() => track('pot_created', null as never)).not.toThrow();
    });
});
