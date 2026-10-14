import {
    INITIAL_AUTO_ASK_STATE as S0,
    MAX_REQUEUE_ATTEMPTS,
    arm,
    begin,
    canFire,
    createContextDeadline,
    keepAsDraft,
    retryNow,
    settle,
    statusFor,
    type AutoAskEnv,
    type AutoAskState,
    type SendOutcome,
} from '../lib/atlasAutoAsk';

const READY: AutoAskEnv = { contextReady: true, online: true, busy: false };
const A = (key: string, text = 'q ' + key, extra: object = {}) => ({ key, text, source: 'starter' as const, ...extra });
const armed = (key: string, text?: string): AutoAskState => arm(S0, A(key, text), 1).state;
const flight = (key: string): AutoAskState => begin(armed(key)).state;
const sEnv = (o: Partial<AutoAskEnv & { contextError: boolean; contextSlow: boolean }> = {}) =>
    ({ ...READY, contextError: false, contextSlow: false, ...o });

describe('arm', () => {
    it('queues with attempts 0 and armedAt', () => {
        const r = arm(S0, A('a'), 42);
        expect(r.accepted).toBe(true);
        expect(r.state.queued).toMatchObject({ key: 'a', attempts: 0, armedAt: 42 });
    });
    it('newest unsent arm replaces an unsent one and reports it', () => {
        const r = arm(armed('a'), A('b'), 2);
        expect(r.accepted).toBe(true);
        expect(r.replaced?.key).toBe('a');
        expect(r.state.queued?.key).toBe('b');
    });
    it('never replaces an in-flight ask', () => {
        const st = flight('a');
        const r = arm(st, A('b'), 2);
        expect(r.accepted).toBe(false);
        expect(r.reason).toBe('in_flight');
        expect(r.state).toBe(st);
    });
    it('rejects empty/whitespace text and duplicate keys', () => {
        expect(arm(S0, A('a', '   '), 1)).toMatchObject({ accepted: false, reason: 'empty' });
        expect(arm(armed('a'), A('a'), 2)).toMatchObject({ accepted: false, reason: 'duplicate_key' });
    });
    it('carries text and intentId byte-for-byte', () => {
        const texts = ['Kan ik €1.234,56 uitgeven? 🙂', 'هل يمكنني إنفاق ٥٠ £ اليوم؟', '  keeps spaces  ', 'á é'];
        for (const t of texts) {
            const s = arm(S0, A('k', t, { intentId: 'atlas.spend_today' }), 1).state;
            const { ask } = begin(s);
            expect(ask?.text).toBe(t);
            expect(ask?.intentId).toBe('atlas.spend_today');
        }
    });
});

describe('canFire / begin', () => {
    it('needs queued + context + online + not busy', () => {
        const s = armed('a');
        expect(canFire(s, READY)).toBe(true);
        expect(canFire(s, { ...READY, contextReady: false })).toBe(false);
        expect(canFire(s, { ...READY, online: false })).toBe(false);
        expect(canFire(s, { ...READY, busy: true })).toBe(false);
        expect(canFire(S0, READY)).toBe(false);
    });
    it('begin keeps the ask held and blocks a second fire', () => {
        const { state, ask } = begin(armed('a'));
        expect(ask?.key).toBe('a');
        expect(state.queued?.key).toBe('a');
        expect(state.inFlightKey).toBe('a');
        expect(canFire(state, READY)).toBe(false);
        expect(begin(state).ask).toBeNull();
    });
    it('begin on empty is a no-op', () => {
        expect(begin(S0)).toEqual({ state: S0, ask: null });
    });
});

describe('settle', () => {
    it.each(['started', 'refused_quota', 'handled_locally', 'empty', 'failed'] as SendOutcome[])('%s drops', (o) => {
        expect(settle(flight('a'), 'a', o)).toEqual({ queued: null, inFlightKey: null });
    });
    it.each(['no_context', 'offline'] as SendOutcome[])('%s re-queues and counts toward the cap', (o) => {
        const s = settle(flight('a'), 'a', o);
        expect(s.inFlightKey).toBeNull();
        expect(s.queued).toMatchObject({ key: 'a', attempts: 1 });
        expect(canFire(s, READY)).toBe(true);
    });
    it.each(['no_context', 'offline'] as SendOutcome[])('repeated %s from a fired ask cannot loop forever', (o) => {
        let s = armed('a');
        let fires = 0;
        while (canFire(s, READY)) {
            fires++;
            s = settle(begin(s).state, 'a', o);
            if (fires > MAX_REQUEUE_ATTEMPTS + 1) break;
        }
        expect(fires).toBe(MAX_REQUEUE_ATTEMPTS);
        expect(statusFor(s, { ...READY, contextError: false, contextSlow: false })).toBe('stuck');
        expect(canFire(retryNow(s), READY)).toBe(true);
    });
    it('busy re-queues and counts; becomes stuck after MAX', () => {
        let s = armed('a');
        for (let i = 0; i < MAX_REQUEUE_ATTEMPTS; i++) {
            expect(canFire(s, READY)).toBe(true);
            s = settle(begin(s).state, 'a', 'busy');
        }
        expect(s.queued?.attempts).toBe(MAX_REQUEUE_ATTEMPTS);
        expect(canFire(s, READY)).toBe(false);
        expect(statusFor(s, sEnv())).toBe('stuck');
        const r = retryNow(s);
        expect(canFire(r, READY)).toBe(true);
        expect(keepAsDraft(s).draft).toBe('q a');
    });
    it('R2: stale key never touches a newer queued ask', () => {
        let s = flight('old');
        s = settle(s, 'old', 'busy'); // back to queued
        s = arm(s, A('new'), 5).state; // newer arm replaces
        expect(settle(s, 'old', 'started')).toBe(s);
        const inflightNew = begin(s).state;
        expect(settle(inflightNew, 'old', 'started')).toBe(inflightNew);
        expect(inflightNew.queued?.key).toBe('new');
    });
    it('settle with nothing in flight is a no-op', () => {
        const s = armed('a');
        expect(settle(s, 'a', 'started')).toBe(s);
        expect(settle(S0, 'a', 'started')).toBe(S0);
    });
    it('double settle of the same key is harmless', () => {
        const once = settle(flight('a'), 'a', 'started');
        expect(settle(once, 'a', 'started')).toBe(once);
    });
});

describe('keepAsDraft / retryNow', () => {
    it('returns the text and clears the queue', () => {
        expect(keepAsDraft(armed('a', 'hello €5'))).toEqual({ state: S0 && { queued: null, inFlightKey: null }, draft: 'hello €5' });
    });
    it('refuses while in flight (avoids a duplicate)', () => {
        const s = flight('a');
        const r = keepAsDraft(s);
        expect(r.draft).toBeNull();
        expect(r.state).toBe(s);
    });
    it('nothing queued -> null draft', () => {
        expect(keepAsDraft(S0).draft).toBeNull();
    });
});

describe('statusFor', () => {
    const q = armed('a');
    it('idle / sending / offline / context states', () => {
        expect(statusFor(S0, sEnv())).toBe('idle');
        expect(statusFor(begin(q).state, sEnv())).toBe('sending');
        expect(statusFor(q, sEnv({ online: false }))).toBe('offline');
        expect(statusFor(q, sEnv({ contextReady: false }))).toBe('waiting_context');
        expect(statusFor(q, sEnv({ contextReady: false, contextError: true }))).toBe('context_error');
        expect(statusFor(q, sEnv({ contextReady: false, contextSlow: true }))).toBe('context_error');
        expect(statusFor(q, sEnv())).toBe('sending');
    });
    it('a late context success clears the error and the ask can fire', () => {
        expect(statusFor(q, sEnv({ contextReady: true, contextError: true, contextSlow: true }))).toBe('sending');
        expect(canFire(q, READY)).toBe(true);
    });
});

describe('createContextDeadline', () => {
    function fakeTimers() {
        const pending = new Map<number, () => void>();
        let id = 0;
        return {
            timers: {
                setTimeout: (fn: () => void) => { pending.set(++id, fn); return id; },
                clearTimeout: (h: unknown) => { pending.delete(h as number); },
            },
            fireAll: () => { [...pending.values()].forEach((f) => f()); },
            size: () => pending.size,
        };
    }
    it('fires once on expiry', () => {
        const f = fakeTimers(); const spy = jest.fn();
        createContextDeadline(15000, spy, f.timers);
        f.fireAll(); f.fireAll();
        expect(spy).toHaveBeenCalledTimes(1);
    });
    it('cancel prevents expiry and is idempotent', () => {
        const f = fakeTimers(); const spy = jest.fn();
        const cancel = createContextDeadline(15000, spy, f.timers);
        cancel(); cancel();
        f.fireAll();
        expect(spy).not.toHaveBeenCalled();
        expect(f.size()).toBe(0);
    });
    it('works with real jest fake timers by default', () => {
        jest.useFakeTimers();
        try {
            const spy = jest.fn();
            createContextDeadline(15000, spy);
            jest.advanceTimersByTime(14999); expect(spy).not.toHaveBeenCalled();
            jest.advanceTimersByTime(2); expect(spy).toHaveBeenCalledTimes(1);
        } finally { jest.useRealTimers(); }
    });
});

// ---------------------------------------------------------------------------
// Deterministic stress test: seeded PRNG, 60 cycles x 40 ops = 2400 ops.
// ---------------------------------------------------------------------------
function mulberry32(seed: number) {
    return () => {
        seed |= 0; seed = (seed + 0x6D2B79F5) | 0;
        let t = Math.imul(seed ^ (seed >>> 15), 1 | seed);
        t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
        return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
    };
}
const OUTCOMES: SendOutcome[] = ['started', 'busy', 'offline', 'no_context', 'empty', 'refused_quota', 'handled_locally', 'failed'];
const TEXTS = ['Kan ik €12,50 uitgeven?', 'ما هو رصيدي؟', 'What can I spend today?', 'Give me one money win 💸'];

describe('stress (seeded)', () => {
    for (const seed of [1, 7, 20261014]) {
        it(`seed ${seed}: no lost ask, no duplicate send, never two in flight, never stuck`, () => {
            const rnd = mulberry32(seed);
            let state: AutoAskState = S0;
            let env: AutoAskEnv = { contextReady: true, online: true, busy: false };
            let seq = 0;
            const armedKeys = new Set<string>();
            const dispo = new Map<string, string>();   // key -> disposition
            const started = new Map<string, number>(); // key -> 'started' count
            const texts = new Map<string, string>();
            let inFlight: { key: string; text: string } | null = null;
            const setDispo = (k: string, d: string) => {
                expect(dispo.has(k)).toBe(false); // a key is resolved exactly once
                dispo.set(k, d);
            };
            const check = () => {
                // I1: never two in flight, flight key matches queued
                if (state.inFlightKey !== null) expect(state.queued?.key).toBe(state.inFlightKey);
                expect(inFlight === null).toBe(state.inFlightKey === null);
                // never stuck when env is ready: either can fire, in flight, nothing queued, or explicit 'stuck'
                const st = statusFor(state, { ...env, contextError: false, contextSlow: false });
                if (state.queued && state.inFlightKey === null && env.contextReady && env.online && !env.busy) {
                    expect(canFire(state, env) || st === 'stuck').toBe(true);
                }
                // every queued ask has a visible status
                if (state.queued) expect(['waiting_context', 'context_error', 'offline', 'sending', 'stuck']).toContain(st);
            };
            const doArm = () => {
                const key = `starter:${++seq}`;
                const text = TEXTS[Math.floor(rnd() * TEXTS.length)] + ` #${seq}`;
                const r = arm(state, { key, text, source: 'starter', intentId: `i${seq}` }, seq);
                if (r.accepted) {
                    armedKeys.add(key); texts.set(key, text);
                    if (r.replaced) setDispo(r.replaced.key, 'replaced');
                    state = r.state;
                } // rejected arms are the caller's responsibility, not in the ledger
            };
            const doBegin = () => {
                if (!canFire(state, env)) return;
                const b = begin(state);
                expect(b.ask).not.toBeNull();
                state = b.state;
                inFlight = { key: b.ask!.key, text: b.ask!.text };
                expect(b.ask!.text).toBe(texts.get(b.ask!.key)); // byte-for-byte
            };
            const doSettle = (outcome: SendOutcome, key?: string) => {
                const k = key ?? inFlight?.key ?? 'none';
                const before = state;
                state = settle(state, k, outcome);
                if (inFlight && k === inFlight.key) {
                    const terminal = !['busy', 'offline', 'no_context'].includes(outcome);
                    inFlight = null;
                    if (outcome === 'started') started.set(k, (started.get(k) ?? 0) + 1);
                    if (terminal) setDispo(k, outcome);
                } else {
                    expect(state).toBe(before); // stale settle is a no-op
                }
            };

            for (let cycle = 0; cycle < 60; cycle++) {
                for (let i = 0; i < 40; i++) {
                    const r = rnd();
                    if (r < 0.2) doArm();
                    else if (r < 0.25) { doArm(); doArm(); } // rapid double-arm
                    else if (r < 0.45) doBegin();
                    else if (r < 0.65) doSettle(OUTCOMES[Math.floor(rnd() * OUTCOMES.length)]);
                    else if (r < 0.7) doSettle('started', `starter:${Math.floor(rnd() * (seq + 2))}`); // random/stale key
                    else if (r < 0.78) env = { ...env, contextReady: !env.contextReady };
                    else if (r < 0.86) env = { ...env, online: !env.online };
                    else if (r < 0.92) env = { ...env, busy: !env.busy };
                    else if (r < 0.96) {
                        const d = keepAsDraft(state);
                        if (d.draft !== null) { setDispo(state.queued!.key, 'draft'); expect(d.draft).toBe(texts.get(state.queued!.key)); }
                        else if (state.inFlightKey !== null) expect(state).toBe(d.state);
                        state = d.state;
                    } else if (state.queued && state.queued.attempts >= MAX_REQUEUE_ATTEMPTS) state = retryNow(state);
                    check();
                }
            }
            // Drain: environment becomes healthy; everything must resolve.
            env = { contextReady: true, online: true, busy: false };
            for (let guard = 0; guard < 200 && (state.queued || state.inFlightKey); guard++) {
                if (state.inFlightKey) doSettle('started');
                else {
                    if (state.queued!.attempts >= MAX_REQUEUE_ATTEMPTS) state = retryNow(state);
                    doBegin();
                    check();
                }
            }
            expect(state).toEqual({ queued: null, inFlightKey: null });
            // Ledger: every armed key has exactly one disposition; no duplicate sends.
            for (const k of armedKeys) {
                expect(dispo.has(k)).toBe(true);
                expect(started.get(k) ?? 0).toBeLessThanOrEqual(1);
                if (dispo.get(k) === 'started') expect(started.get(k)).toBe(1);
                else expect(started.get(k) ?? 0).toBe(0);
            }
            expect(armedKeys.size).toBeGreaterThan(50);
        });
    }
});
