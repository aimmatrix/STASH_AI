// lib/banking/bankInviteSimulator.ts
//
// DEVELOPER-ONLY. A simulated TrueLayer connector + sync for the onboarding
// bank-link step, used by app/dev-bank-invite-preview.tsx (and its tests) to
// drive every outcome on a simulator without a real bank, a real Pro account
// or any network call. The production app never imports this: BankLinkStep
// takes its real connector unless a harness passes `deps`.
//
// Nothing here touches Supabase, the edge functions or the browser.

import { BankConnectError, type ConnectTrueLayerOptions, type ConnectTrueLayerResult, type SyncResult } from './trueLayer';
import type { BankLinkStepDeps, BankLinkStepHandle, BankLinkOutcome } from '../../components/onboarding/BankLinkStep';

export type BankInviteScenarioId =
    | 'success_fast_sync'
    | 'success_slow_sync'
    | 'success_sync_fail'
    | 'cancel'
    | 'access_denied'
    | 'expired_state'
    | 'pro_required'
    | 'provider_outage'
    | 'pre_browser_timeout'
    | 'post_browser_timeout'
    | 'network_drop'
    | 'offline'
    | 'existing_connection'
    | 'ineligible_region'
    | 'flag_off';

export const BANK_INVITE_SCENARIOS: readonly { id: BankInviteScenarioId; label: string; expect: string }[] = [
    { id: 'success_fast_sync', label: 'Success, fast sync', expect: 'Linked, then "transactions are in". onFinish: linked' },
    { id: 'success_slow_sync', label: 'Success, slow sync', expect: 'Linked with a running sync line; Continue works at once' },
    { id: 'success_sync_fail', label: 'Success, sync fails', expect: 'Linked; sync line says Stash will try again' },
    { id: 'cancel', label: 'Cancel on bank page', expect: 'Back to the invitation with a calm line' },
    { id: 'access_denied', label: 'Access denied', expect: 'Failed with Try again + Skip' },
    { id: 'expired_state', label: 'Expired state', expect: '"That link expired" with Try again' },
    { id: 'pro_required', label: 'Pro required (402)', expect: 'Only Continue; no paywall' },
    { id: 'provider_outage', label: 'Provider outage (5xx)', expect: 'Only Continue' },
    { id: 'pre_browser_timeout', label: 'Timeout before bank page', expect: 'Timeout state; browser is NEVER opened afterwards' },
    { id: 'post_browser_timeout', label: 'Timeout after bank page', expect: 'Timeout state with Continue' },
    { id: 'network_drop', label: 'Network drops mid-link', expect: '"You\'re offline" with Continue' },
    { id: 'offline', label: 'Offline at start', expect: 'Step is not shown; onFinish: not_shown' },
    { id: 'existing_connection', label: 'Bank already linked', expect: 'Step is not shown; onFinish: not_shown' },
    { id: 'ineligible_region', label: 'Region not covered', expect: 'Step is not shown; onFinish: not_shown' },
    { id: 'flag_off', label: 'Bank linking flag off', expect: 'Step is not shown (production today)' },
];

export interface SimCounters {
    connectCalls: number;
    browserOpens: number;
    syncCalls: number;
}

export function newCounters(): SimCounters {
    return { connectCalls: 0, browserOpens: 0, syncCalls: 0 };
}

export const BASE_ELIGIBILITY = {
    providerAvailable: true,
    isRealAccount: true,
    online: true,
    deviceRegion: 'GB',
    currency: 'GBP',
    isPro: true,
    hasConnection: false,
} as const;

const LINKED: ConnectTrueLayerResult = { connectionId: 'sim-connection', institutionName: 'Simulated Bank', accountCount: 2 };

/** Resolves after `ms`, or rejects as cancelled when `signal` aborts first. */
function wait(ms: number, signal?: AbortSignal): Promise<void> {
    return new Promise((resolve, reject) => {
        if (signal?.aborted) { reject(new BankConnectError('Cancelled', 'cancelled')); return; }
        const t = setTimeout(() => { signal?.removeEventListener('abort', onAbort); resolve(); }, ms);
        const onAbort = () => { clearTimeout(t); reject(new BankConnectError('Cancelled', 'cancelled')); };
        signal?.addEventListener('abort', onAbort, { once: true });
    });
}

type Outcome =
    | 'success' | 'cancel' | 'denied' | 'expired' | 'pro_required' | 'outage' | 'network_drop'
    | 'pre_timeout' | 'post_timeout';

/**
 * A connector that behaves like connectTrueLayer for one outcome: same
 * callbacks in the same order, a cancellable pre-browser stage, delays of `ms`
 * per stage. `duplicateCallbacks` fires the browser callbacks (and the result)
 * twice, as a doubled redirect would.
 */
export function makeSimulatedConnect(
    outcome: Outcome,
    ms: number,
    counters: SimCounters,
    options: { duplicateCallbacks?: boolean; lateAuthUrlMs?: number } = {},
) {
    return async (opts: ConnectTrueLayerOptions): Promise<ConnectTrueLayerResult> => {
        counters.connectCalls += 1;
        const signal = opts.signal;
        // Stage 1: the edge call that fetches the bank page's address.
        if (outcome === 'pro_required') {
            await wait(ms, signal);
            throw new BankConnectError('Pro required', 'pro_required');
        }
        if (outcome === 'outage') {
            await wait(ms, signal);
            throw new BankConnectError('Edge fn truelayer-auth-url failed (status 503)', 'unknown');
        }
        if (outcome === 'network_drop') {
            await wait(ms, signal);
            throw new Error('Network request failed');
        }
        if (outcome === 'pre_timeout') {
            // The address arrives only after the caller's deadline: a real flow
            // would open the bank page now unless the cancel is honoured.
            await wait(options.lateAuthUrlMs ?? ms * 3, signal);
        } else {
            await wait(ms, signal);
        }
        if (signal?.aborted) throw new BankConnectError('Cancelled', 'cancelled');
        counters.browserOpens += 1;
        opts.onBrowserOpen?.();
        if (options.duplicateCallbacks) opts.onBrowserOpen?.();
        // Stage 2: the person is on the bank's page.
        await wait(ms);
        if (outcome === 'cancel') throw new BankConnectError('Bank link cancelled before completion.', 'cancelled');
        if (outcome === 'denied') throw new BankConnectError('TrueLayer returned an error: access_denied', 'invalid_callback', 'access_denied');
        if (outcome === 'expired') throw new BankConnectError('Callback state mismatch — your link request expired or was tampered with. Try again.', 'invalid_callback');
        // Stage 3: the bank handed back; the edge call stores the link.
        opts.onBrowserReturn?.();
        if (options.duplicateCallbacks) opts.onBrowserReturn?.();
        if (outcome === 'post_timeout') {
            await wait(ms * 6);
            return LINKED;
        }
        await wait(Math.max(10, Math.round(ms / 2)));
        return LINKED;
    };
}

export function makeSimulatedSync(mode: 'fast' | 'slow' | 'fail', ms: number, counters: SimCounters) {
    return async (_connectionId: string): Promise<SyncResult> => {
        counters.syncCalls += 1;
        await wait(mode === 'slow' ? ms * 4 : ms);
        if (mode === 'fail') throw new Error('Simulated sync failure');
        return { synced: 1, failed: 0, errors: [], totals: { accounts: 2, transactions: 34 } };
    };
}

/** Everything BankLinkStep needs to play one scenario, plus the counters it feeds. */
export function buildScenarioDeps(
    id: BankInviteScenarioId,
    options: { ms?: number; counters?: SimCounters } = {},
): { deps: BankLinkStepDeps; counters: SimCounters } {
    const ms = options.ms ?? 1500;
    const counters = options.counters ?? newCounters();
    const eligibility: NonNullable<BankLinkStepDeps['eligibility']> = { ...BASE_ELIGIBILITY };
    // Timeout scenarios finish in seconds, not a minute.
    const deadlines: NonNullable<BankLinkStepDeps['deadlines']> = {
        preBrowserMs: ms * 2, postBrowserMs: ms * 2, skipReappearMs: ms * 2, syncMs: 45_000, loadMs: 3000,
    };
    let outcome: Outcome = 'success';
    let sync: 'fast' | 'slow' | 'fail' = 'fast';
    switch (id) {
        case 'success_slow_sync': sync = 'slow'; break;
        case 'success_sync_fail': sync = 'fail'; break;
        case 'cancel': outcome = 'cancel'; break;
        case 'access_denied': outcome = 'denied'; break;
        case 'expired_state': outcome = 'expired'; break;
        case 'pro_required': outcome = 'pro_required'; break;
        case 'provider_outage': outcome = 'outage'; break;
        case 'pre_browser_timeout': outcome = 'pre_timeout'; break;
        case 'post_browser_timeout': outcome = 'post_timeout'; break;
        case 'network_drop': outcome = 'network_drop'; break;
        case 'offline': eligibility.online = false; break;
        case 'existing_connection': eligibility.hasConnection = true; break;
        case 'ineligible_region': eligibility.deviceRegion = 'US'; eligibility.currency = 'USD'; break;
        case 'flag_off': eligibility.providerAvailable = false; break;
        default: break;
    }
    return {
        counters,
        deps: {
            eligibility,
            deadlines,
            connect: makeSimulatedConnect(outcome, ms, counters, { lateAuthUrlMs: ms * 4 }),
            sync: makeSimulatedSync(sync, ms, counters),
        },
    };
}

// ---------------------------------------------------------------------------
// The 25-cycle stress run
// ---------------------------------------------------------------------------

export type StressKind =
    | 'success' | 'double_tap' | 'dup_callback' | 'cancel' | 'denied' | 'expired'
    | 'pro_required' | 'outage' | 'sync_fail' | 'skip_while_pending';

const STRESS_KINDS: readonly StressKind[] = [
    'success', 'cancel', 'denied', 'double_tap', 'dup_callback', 'expired',
    'sync_fail', 'pro_required', 'outage', 'skip_while_pending',
];

export interface StressTotals {
    cycles: number;
    connectCalls: number;
    expectedConnectCalls: number;
    linkedResults: number;
    expectedLinked: number;
    finishCalls: number;
    expectedFinishCalls: number;
    stuckBusy: boolean;
    failures: string[];
    pass: boolean;
}

export interface StressMount {
    handle: () => BankLinkStepHandle | null;
    unmount: () => void;
}

export interface StressDriver {
    /** Mount a fresh BankLinkStep with these deps; onFinish must be called per the step's contract. */
    mount(deps: BankLinkStepDeps, onFinish: (outcome: BankLinkOutcome) => void): Promise<StressMount>;
    onProgress?(done: number, total: number): void;
}

const sleep = (ms: number) => new Promise<void>((r) => setTimeout(r, ms));

async function until(cond: () => boolean, what: string, timeoutMs = 4000): Promise<void> {
    const started = Date.now();
    while (!cond()) {
        if (Date.now() - started > timeoutMs) throw new Error(`timed out waiting for ${what}`);
        await sleep(8);
    }
}

/**
 * Drives `cycles` mixed link attempts through a real BankLinkStep (mounted by
 * the driver) with the simulated connector. Every cycle has an exact expected
 * number of connect calls, linked results and onFinish calls; the totals must
 * match and no cycle may end with the step still busy.
 */
export async function runBankInviteStress(driver: StressDriver, cycles = 25, ms = 25): Promise<StressTotals> {
    const totals: StressTotals = {
        cycles, connectCalls: 0, expectedConnectCalls: 0, linkedResults: 0, expectedLinked: 0,
        finishCalls: 0, expectedFinishCalls: 0, stuckBusy: false, failures: [], pass: false,
    };
    for (let i = 0; i < cycles; i++) {
        const kind = STRESS_KINDS[i % STRESS_KINDS.length];
        const counters = newCounters();
        const outcomeFor: Record<StressKind, Outcome> = {
            success: 'success', double_tap: 'success', dup_callback: 'success', cancel: 'cancel', denied: 'denied',
            expired: 'expired', pro_required: 'pro_required', outage: 'outage', sync_fail: 'success',
            skip_while_pending: 'success',
        };
        const deps: BankLinkStepDeps = {
            eligibility: { ...BASE_ELIGIBILITY },
            deadlines: { preBrowserMs: 5000, postBrowserMs: 5000, skipReappearMs: ms * 2, syncMs: 5000, loadMs: 2000 },
            // A pending link must still be pending when the person skips.
            connect: makeSimulatedConnect(outcomeFor[kind], kind === 'skip_while_pending' ? ms * 8 : ms, counters, { duplicateCallbacks: kind === 'dup_callback' }),
            sync: makeSimulatedSync(kind === 'sync_fail' ? 'fail' : 'fast', ms, counters),
        };
        const finishes: BankLinkOutcome[] = [];
        let reachedLinked = 0;
        let expectLinks = 1;
        let expectLinked = 0;
        let expectFinishes: BankLinkOutcome[] = [];
        let mount: StressMount | null = null;
        try {
            mount = await driver.mount(deps, (o) => finishes.push(o));
            const h = () => mount!.handle();
            const phase = () => h()?.snapshot().phase;
            await until(() => phase() === 'invite', 'the invitation');
            if (kind === 'double_tap') {
                h()!.tapLink(); h()!.tapLink(); h()!.tapLink();
            } else {
                h()!.tapLink();
            }
            if (kind === 'success' || kind === 'double_tap' || kind === 'dup_callback' || kind === 'sync_fail') {
                await until(() => phase() === 'linked', 'linked');
                reachedLinked = 1; expectLinked = 1;
                if (kind === 'sync_fail') await sleep(ms * 3);
                h()!.tapContinue(); h()!.tapContinue();
                expectFinishes = ['linked'];
            } else if (kind === 'cancel') {
                await until(() => phase() === 'invite' && !h()!.snapshot().busy, 'back to the invitation');
                h()!.tapSkip(); h()!.tapSkip();
                expectFinishes = ['skipped'];
            } else if (kind === 'denied' || kind === 'expired') {
                await until(() => phase() === 'failed' && !h()!.snapshot().busy, 'the retry state');
                if (kind === 'denied') {
                    // Retry once (denied again), then the person skips.
                    expectLinks = 2;
                    h()!.tapLink();
                    await until(() => counters.connectCalls === 2, 'the retry');
                    await until(() => phase() === 'failed' && !h()!.snapshot().busy, 'the second failure');
                }
                h()!.tapSkip();
                expectFinishes = ['skipped'];
            } else if (kind === 'pro_required' || kind === 'outage') {
                await until(() => phase() === 'failed' && !h()!.snapshot().busy, 'the failure state');
                h()!.tapContinue(); h()!.tapContinue();
                expectFinishes = ['failed_continue'];
            } else if (kind === 'skip_while_pending') {
                // Skip while the link is pending is only offered after the skip timer; drive it directly.
                await sleep(ms * 3);
                h()!.tapSkip();
                expectFinishes = ['skipped'];
                expectLinks = 1;
            }
            await sleep(ms * 6); // let any late result land: it must be dropped
            const snap = h()?.snapshot();
            if (snap && snap.busy && !snap.finished) { totals.stuckBusy = true; totals.failures.push(`cycle ${i + 1} (${kind}) ended busy`); }
        } catch (e) {
            totals.failures.push(`cycle ${i + 1} (${kind}): ${e instanceof Error ? e.message : String(e)}`);
            totals.stuckBusy = true;
        } finally {
            mount?.unmount();
        }
        totals.connectCalls += counters.connectCalls;
        totals.expectedConnectCalls += expectLinks;
        totals.linkedResults += reachedLinked;
        totals.expectedLinked += expectLinked;
        totals.finishCalls += finishes.length;
        totals.expectedFinishCalls += 1;
        if (JSON.stringify(finishes) !== JSON.stringify(expectFinishes)) {
            totals.failures.push(`cycle ${i + 1} (${kind}): onFinish ${JSON.stringify(finishes)} expected ${JSON.stringify(expectFinishes)}`);
        }
        driver.onProgress?.(i + 1, cycles);
    }
    totals.pass = totals.failures.length === 0
        && !totals.stuckBusy
        && totals.connectCalls === totals.expectedConnectCalls
        && totals.linkedResults === totals.expectedLinked
        && totals.finishCalls === totals.expectedFinishCalls;
    return totals;
}
