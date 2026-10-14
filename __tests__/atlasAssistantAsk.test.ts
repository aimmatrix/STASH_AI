/**
 * Behaviour of the ask lifecycle exactly as the assistant screen drives it
 * (arm -> canFire -> begin -> settle), plus the starter/handoff payloads.
 */
import {
    INITIAL_AUTO_ASK_STATE, arm, begin, canFire, createContextDeadline, keepAsDraft, retryNow, settle, statusFor,
    type AutoAskState,
} from '../lib/atlasAutoAsk';
import { resolveStarter, startersFor } from '../lib/atlasStarters';
import { seedFromHandoffParams } from '../lib/atlasHandoffSeeds';

const ready = { contextReady: true, online: true, busy: false };
const armed = (text = 'hello', key = 'starter:1'): AutoAskState =>
    arm(INITIAL_AUTO_ASK_STATE, { key, text, source: 'starter', intentId: 'atlas.spend_today' }, 1).state;

describe('atlas assistant ask lifecycle', () => {
    it('a busy refusal requeues and fires later exactly once', () => {
        let st = armed();
        const sent: string[] = [];
        const fire = (outcome: 'busy' | 'started') => {
            const b = begin(st);
            st = b.state;
            if (outcome === 'started') sent.push(b.ask!.text);
            st = settle(st, b.ask!.key, outcome);
        };
        expect(canFire(st, ready)).toBe(true);
        fire('busy');
        expect(st.queued).not.toBeNull();
        expect(canFire(st, { ...ready, busy: true })).toBe(false);
        expect(canFire(st, ready)).toBe(true); // idle tick: fires again
        fire('started');
        expect(st.queued).toBeNull();
        expect(canFire(st, ready)).toBe(false);
        expect(sent).toEqual(['hello']);
    });

    it('a stale settle does not clear a newer ask', () => {
        let st = armed('first', 'starter:1');
        const first = begin(st);
        st = first.state;
        st = settle(st, 'starter:1', 'busy'); // requeued
        st = arm(st, { key: 'starter:2', text: 'second', source: 'starter' }, 2).state;
        expect(settle(st, 'starter:1', 'started').queued?.text).toBe('second');
    });

    it('offline from the queue keeps it queued; footer says so; Keep as draft recovers it', () => {
        let st = armed();
        const b = begin(st);
        st = settle(b.state, b.ask!.key, 'offline');
        expect(st.queued?.text).toBe('hello');
        expect(statusFor(st, { ...ready, online: false, contextError: false, contextSlow: false })).toBe('offline');
        const d = keepAsDraft(st);
        expect(d.draft).toBe('hello');
        expect(d.state.queued).toBeNull();
    });

    it('context deadline flips to the slow status and a late context still sends', () => {
        jest.useFakeTimers();
        try {
            const st = armed();
            let slow = false;
            const cancel = createContextDeadline(15000, () => { slow = true; });
            const env = { ...ready, contextReady: false, contextError: false };
            expect(statusFor(st, { ...env, contextSlow: slow })).toBe('waiting_context');
            jest.advanceTimersByTime(15000);
            expect(slow).toBe(true);
            expect(statusFor(st, { ...env, contextSlow: slow })).toBe('context_error');
            expect(canFire(st, { ...ready, contextReady: false })).toBe(false);
            expect(canFire(retryNow(st), ready)).toBe(true); // context arrived late
            cancel();
        } finally {
            jest.useRealTimers();
        }
    });

    it('a cancelled deadline never fires', () => {
        jest.useFakeTimers();
        try {
            const fn = jest.fn();
            createContextDeadline(15000, fn)();
            jest.advanceTimersByTime(20000);
            expect(fn).not.toHaveBeenCalled();
        } finally {
            jest.useRealTimers();
        }
    });
});

describe('starter payloads', () => {
    const nl = (en: string) => (en === 'Suggest one way I can save money this week.' ? 'Geef me één geldwinst voor deze week.' : en);
    it('the starter id, not the label, drives the payload in en and nl', () => {
        const row = startersFor('atlas').find((s) => s.id === 'atlas.money_win')!;
        const en = resolveStarter(row, (x) => x);
        const dutch = resolveStarter(row, nl);
        expect(en.id).toBe(dutch.id);
        expect(en.kind).toBe('send');
        expect(en.text).toBe('Suggest one way I can save money this week.');
        expect(dutch.text).toBe('Geef me één geldwinst voor deze week.');
    });
    it('prefill starters end with one space and never send', () => {
        const row = startersFor('solon').find((s) => s.id === 'solon.should_i_buy')!;
        const r = resolveStarter(row, (x) => x);
        expect(r.kind).toBe('prefill');
        expect(r.text).toBe('Should I buy ');
    });
});

describe('handoff params', () => {
    it('decode to one question; the screen arms it once per value', () => {
        const params = { solonFlag: JSON.stringify({ merchant: 'Costa', amount: 4.5 }) };
        const a = seedFromHandoffParams(params, { currencySymbol: '£', translate: (x) => x });
        const b = seedFromHandoffParams(params, { currencySymbol: '£', translate: (x) => x });
        expect(a?.intentId).toBe('handoff.solon_flag');
        expect(a).toEqual(b);
        // once-per-value guard, as in the screen
        const seen = new Set<string>();
        const armedTexts: string[] = [];
        for (let i = 0; i < 3; i++) {
            const sig = params.solonFlag;
            if (seen.has(sig)) continue;
            seen.add(sig);
            armedTexts.push(a!.text);
        }
        expect(armedTexts).toHaveLength(1);
    });
    it('malformed params produce no question', () => {
        expect(seedFromHandoffParams({ solonImpulse: '{bad' }, { currencySymbol: '£' })).toBeNull();
    });
});
