// components/onboarding/BankLinkStep.tsx
//
// The onboarding "Link your bank?" invitation, between the Pro offer and the
// reminder step. The account is real, the plan is saved, and the offer step
// has just settled Pro (the permission TrueLayer linking needs on the server).
//
// It finishes at once, without rendering, unless EVERYTHING holds (the pure
// rules live in lib/banking/onboardingBankInvite.ts): bank linking is switched
// on, a real account, a plan just saved, Pro now, online, a country TrueLayer
// covers, and no bank linked yet. Every provider is OFF in production today,
// so today nobody sees this step. The reads share one short deadline; slow
// means skip, never a spinner wall. The step is an extra, never a gate.
//
// The consent itself is TrueLayer's own page (connectTrueLayer): there is no
// credential form here. One link attempt at a time, results that arrive after
// the step is gone (or for a different account) are dropped, and the link and
// its first sync are shown as two separate facts: Continue never waits for sync.

import React, { useCallback, useEffect, useRef, useState } from 'react';
import { AccessibilityInfo, ActivityIndicator, findNodeHandle, Platform, ScrollView, StyleSheet, View } from 'react-native';
import * as Localization from 'expo-localization';
import { accent, surface } from '../../constants/designTokens';
import { useAuth } from '../../context/AuthContext';
import { useCurrency } from '../../context/CurrencyContext';
import { useNetwork } from '../../context/NetworkContext';
import { Analytics, type OnboardingBankInviteReason } from '../../lib/analytics';
import {
    connectTrueLayer,
    syncBankConnections,
    type ConnectTrueLayerOptions,
    type ConnectTrueLayerResult,
    type SyncResult,
} from '../../lib/banking/trueLayer';
import {
    TRUELAYER_INVITE_COUNTRIES,
    BankLinkTimeoutError,
    classifyBankLinkError,
    decideBankInvite,
    resolveInviteCountry,
    withDeadline,
    type BankLinkFailure,
} from '../../lib/banking/onboardingBankInvite';
import { isBankLinkingEnabled } from '../../lib/featureFlags';
import { isolateName } from '../../lib/currencyBidi';
import { fillTokens, getActiveTranslationLanguage, translateUiString } from '../../lib/i18n/translationStore';
import { getSubscriptionStatus } from '../../lib/subscription';
import { supabase } from '../../lib/supabase';
import { Text } from '../Text';
import { PlanButton, PlanFooter } from './plan/ui/PlanFooter';
import { planStyles as p } from './plan/ui/planStyles';

/** The eligibility reads share this one deadline; slower is treated as "not now". */
export const LOAD_DEADLINE_MS = 5000;
/** Edge call that fetches the bank page's address. Past this, the link is called slow. */
export const PRE_BROWSER_DEADLINE_MS = 20_000;
/** Edge call that stores the link after the bank page hands back. */
export const POST_BROWSER_DEADLINE_MS = 45_000;
/** While linking, "Skip for now" is hidden, but never for longer than this. */
export const SKIP_REAPPEAR_MS = 20_000;
/** The first sync runs in the background; past this it is reported as "will follow". */
export const SYNC_DEADLINE_MS = 45_000;

export type BankLinkOutcome = 'linked' | 'skipped' | 'not_shown' | 'failed_continue';

/**
 * Developer-harness seams (app/dev-bank-invite-preview.tsx). Production never
 * passes `deps`: every field defaults to the real thing. Each override is
 * either absent (the real source is read) or a value that stands in for it.
 */
export interface BankLinkStepDeps {
    eligibility?: {
        providerAvailable?: boolean;
        isRealAccount?: boolean;
        online?: boolean;
        deviceRegion?: string | null;
        currency?: string | null;
        isPro?: boolean;
        hasConnection?: boolean;
    };
    connect?: (opts: ConnectTrueLayerOptions) => Promise<ConnectTrueLayerResult>;
    sync?: (connectionId: string) => Promise<SyncResult>;
    /** Shortened deadlines so the timeout paths can be driven in seconds. */
    deadlines?: Partial<{ loadMs: number; preBrowserMs: number; postBrowserMs: number; skipReappearMs: number; syncMs: number }>;
    /** Lets a harness press the step's three buttons in code (including same-frame double taps). */
    handle?: { current: BankLinkStepHandle | null };
}

export interface BankLinkStepHandle {
    tapLink(): void;
    tapContinue(): void;
    tapSkip(): void;
    snapshot(): { phase: string; busy: boolean; finished: boolean };
}

export interface BankLinkStepProps {
    /** savePlan's answer: false = the account was already onboarded. */
    planSaved: boolean;
    onFinish(outcome: BankLinkOutcome): void;
    deps?: BankLinkStepDeps;
}

type Phase = 'checking' | 'invite' | 'linking' | 'linked' | 'failed' | 'timeout';
type SyncState = 'running' | 'done' | 'failed';

type Action = Parameters<typeof Analytics.onboardingBankInvite>[0];

function track(props: Action) {
    try { Analytics.onboardingBankInvite(props); } catch { /* analytics never blocks sign-up */ }
}

/** The failures that end the step with only Continue; the rest offer a way back. */
const CONTINUE_ONLY: ReadonlySet<BankLinkFailure> = new Set(['pro_required', 'offline', 'unavailable', 'timeout']);

const FAILURE_LINE: Record<BankLinkFailure, string> = {
    cancelled: 'No problem. You can link any time from Accounts.',
    denied: "Your bank didn't share access. Nothing was linked.",
    expired: 'That link expired. Try again.',
    pro_required: "We couldn't confirm Pro for this account yet. You can link later from Accounts.",
    timeout: 'This is taking longer than usual. If it finishes, your bank will appear in Accounts.',
    offline: "You're offline. You can link later from Accounts.",
    unavailable: "Bank linking isn't working right now. You can try later from Accounts.",
};

/** Where the person's bank is, in their language when the runtime can say it. */
function countryName(code: string): string {
    const label = TRUELAYER_INVITE_COUNTRIES.find((c) => c.code === code)?.label ?? code;
    try {
        const DisplayNames = (Intl as unknown as {
            DisplayNames?: new (l: string[], o: { type: 'region' }) => { of(c: string): string | undefined };
        }).DisplayNames;
        if (DisplayNames) {
            const name = new DisplayNames([getActiveTranslationLanguage()], { type: 'region' }).of(code);
            if (name) return name;
        }
    } catch { /* fall back to the list's label */ }
    // Hermes can lack Intl.DisplayNames: the list's full English name, translated
    // through the same table as the rest of the app ("United Kingdom", never "UK").
    return translateUiString(label);
}

function deviceRegion(): string | null {
    try { return Localization.getLocales()[0]?.regionCode ?? null; } catch { return null; }
}

function announce(message: string) {
    try { AccessibilityInfo?.announceForAccessibility?.(message); } catch { /* best effort */ }
}

/** Phases where the screen's meaning changed enough to move the screen reader to the title. */
const FOCUS_PHASES: ReadonlySet<string> = new Set(['linked', 'failed', 'timeout']);
/** iOS: lets the focus move finish before the sentence, so one does not cut off the other. */
const ANNOUNCE_AFTER_FOCUS_MS = 400;

export function BankLinkStep({ planSaved, onFinish, deps }: BankLinkStepProps) {
    const { user } = useAuth();
    const { isOnline } = useNetwork();
    const { currencyCode, loading: currencyLoading } = useCurrency();
    const elig = deps?.eligibility;
    const has = (key: keyof NonNullable<BankLinkStepDeps['eligibility']>) => !!elig && key in elig;
    const realUserId = user && user.is_anonymous !== true ? user.id : undefined;
    const userId = elig?.isRealAccount === true ? (realUserId ?? 'dev-preview') : elig?.isRealAccount === false ? undefined : realUserId;
    const providerOn = elig?.providerAvailable ?? isBankLinkingEnabled();
    const connect = deps?.connect ?? connectTrueLayer;
    const syncFn = deps?.sync ?? syncBankConnections;
    const loadMs = deps?.deadlines?.loadMs ?? LOAD_DEADLINE_MS;
    const preBrowserMs = deps?.deadlines?.preBrowserMs ?? PRE_BROWSER_DEADLINE_MS;
    const postBrowserMs = deps?.deadlines?.postBrowserMs ?? POST_BROWSER_DEADLINE_MS;
    const skipReappearMs = deps?.deadlines?.skipReappearMs ?? SKIP_REAPPEAR_MS;
    const syncMs = deps?.deadlines?.syncMs ?? SYNC_DEADLINE_MS;
    // The wallet currency may still be loading. When the device region alone
    // cannot name a TrueLayer country, wait for it (once, briefly) before
    // deciding "no region".
    const regionNow = has('deviceRegion') ? (elig?.deviceRegion ?? null) : deviceRegion();
    const awaitingCurrency = !has('currency') && currencyLoading && resolveInviteCountry({ deviceRegion: regionNow, currency: null }) === null;

    const [phase, setPhase] = useState<Phase>('checking');
    const [country, setCountry] = useState<string | null>(null);
    const [failure, setFailure] = useState<BankLinkFailure | null>(null);
    const [bank, setBank] = useState<string | null>(null);
    const [sync, setSync] = useState<SyncState>('running');
    const [showSkip, setShowSkip] = useState(true);
    // The spinner only appears when there are reads to wait for; a step that is
    // not going to show renders nothing at all.
    const [reading, setReading] = useState(false);

    // Latest values for callbacks that outlive a render.
    const userIdRef = useRef(userId);
    userIdRef.current = userId;
    const onlineRef = useRef(has('online') ? elig?.online === true : isOnline);
    onlineRef.current = has('online') ? elig?.online === true : isOnline;
    const currencyRef = useRef<string | null>(null);
    currencyRef.current = has('currency') ? (elig?.currency ?? null) : currencyLoading ? null : currencyCode;
    const onFinishRef = useRef(onFinish);
    onFinishRef.current = onFinish;
    const phaseRef = useRef<Phase>(phase);
    phaseRef.current = phase;

    const mounted = useRef(true);
    const finished = useRef(false);
    // State lags a same-frame double tap; the ref does not.
    const linking = useRef(false);
    // Bumped when an attempt is abandoned (timeout, new attempt) so a late result is dropped.
    const attempt = useRef(0);
    // Cancels a link that has not opened the bank page yet (timeout, Skip, unmount).
    const abortRef = useRef<AbortController | null>(null);
    const timers = useRef<{ stage?: ReturnType<typeof setTimeout>; skip?: ReturnType<typeof setTimeout> }>({});
    const headerRef = useRef<React.ElementRef<typeof Text>>(null);

    const clearTimers = useCallback(() => {
        clearTimeout(timers.current.stage);
        clearTimeout(timers.current.skip);
        timers.current = {};
    }, []);

    useEffect(() => {
        mounted.current = true;
        return () => {
            mounted.current = false;
            clearTimeout(timers.current.stage);
            clearTimeout(timers.current.skip);
            // Leaving the step before the bank page opened: nobody is waiting for it.
            abortRef.current?.abort();
        };
    }, []);

    const finish = useCallback((outcome: BankLinkOutcome) => {
        if (finished.current) return;
        finished.current = true;
        clearTimers();
        abortRef.current?.abort();
        onFinishRef.current(outcome);
    }, [clearTimers]);

    const hide = useCallback((reason: OnboardingBankInviteReason) => {
        // The production path (provider off) is silent: nothing to learn from every sign-up.
        if (reason !== 'provider_off') track({ action: 'not_shown', reason });
        finish('not_shown');
    }, [finish]);

    // Eligibility: cheap answers first, then the two reads under one deadline.
    useEffect(() => {
        if (finished.current) return;
        const base = {
            providerAvailable: providerOn,
            isRealAccount: !!userId,
            planSaved,
            online: onlineRef.current,
            country: resolveInviteCountry({ deviceRegion: regionNow, currency: currencyRef.current }),
        };
        const early = decideBankInvite({ ...base, isPro: null, hasConnection: null });
        if (!early.show && early.reason === 'region' && awaitingCurrency) {
            // Not "no region" yet: the wallet currency is still loading. Decide again
            // once it lands (this effect re-runs), or give up at the shared deadline.
            const giveUp = setTimeout(() => hide('region'), loadMs);
            return () => clearTimeout(giveUp);
        }
        if (!early.show && early.reason !== 'unknown') { hide(early.reason); return; }
        let alive = true;
        setReading(true);
        (async () => {
            const [isPro, hasConnection] = await withDeadline(
                Promise.all([
                    elig?.isPro !== undefined
                        ? Promise.resolve(elig.isPro)
                        : getSubscriptionStatus().then((s) => s?.isPro === true),
                    elig?.hasConnection !== undefined
                        ? Promise.resolve(elig.hasConnection)
                        : (async () => {
                            const { data, error } = await supabase
                                .from('bank_connections')
                                .select('id')
                                .eq('user_id', userId as string)
                                .neq('status', 'revoked')
                                .limit(1);
                            if (error) throw error;
                            return Array.isArray(data) && data.length > 0;
                        })(),
                ]),
                loadMs,
            );
            if (!alive || finished.current) return;
            const decision = decideBankInvite({ ...base, online: onlineRef.current, isPro, hasConnection });
            if (!decision.show) { hide(decision.reason); return; }
            setCountry(decision.country);
            setPhase('invite');
            track({ action: 'viewed' });
        })().catch((err) => {
            if (alive) hide(err instanceof BankLinkTimeoutError ? 'timeout' : 'error');
        });
        return () => { alive = false; };
        // Read once per mount of this step; a later flip of connectivity is not
        // re-decided. The one exception is `awaitingCurrency` flipping off.
        // eslint-disable-next-line react-hooks/exhaustive-deps
    }, [userId, planSaved, providerOn, awaitingCurrency]);

    const startSync = useCallback((connectionId: string, id: number, uid: string | undefined) => {
        setSync('running');
        const live = () => mounted.current && !finished.current && attempt.current === id && userIdRef.current === uid;
        withDeadline(syncFn(connectionId), syncMs)
            .then((res) => { if (live()) setSync(res && res.failed > 0 ? 'failed' : 'done'); })
            .catch(() => { if (live()) setSync('failed'); });
    }, [syncFn, syncMs]);

    const startLink = useCallback(() => {
        if (linking.current || finished.current || !country) return;
        linking.current = true;
        const id = ++attempt.current;
        const uid = userIdRef.current;
        const live = () => mounted.current && !finished.current && attempt.current === id && userIdRef.current === uid;
        const controller = new AbortController();
        abortRef.current = controller;
        let browserOpen = false;
        track({ action: 'link_tapped' });
        setFailure(null);
        setPhase('linking');
        setShowSkip(false);
        clearTimers();
        timers.current.skip = setTimeout(() => { if (live()) setShowSkip(true); }, skipReappearMs);

        // A bank page the user is on is theirs to take as long as they like;
        // only the two edge calls around it are held to a deadline.
        const slow = () => {
            if (!live()) return;
            attempt.current += 1; // a result that lands later is dropped
            clearTimers();
            // Before the bank page opens, stop the link from opening it late.
            if (!browserOpen) controller.abort();
            setFailure('timeout');
            setPhase('timeout');
            setShowSkip(true);
            track({ action: 'failed', reason: 'timeout' });
        };
        timers.current.stage = setTimeout(slow, preBrowserMs);

        connect({
            country,
            signal: controller.signal,
            onBrowserOpen: () => { browserOpen = true; clearTimeout(timers.current.stage); },
            onBrowserReturn: () => {
                clearTimeout(timers.current.stage);
                if (live()) timers.current.stage = setTimeout(slow, postBrowserMs);
            },
        })
            .then((result) => {
                if (!live()) return;
                clearTimers();
                setBank(result.institutionName);
                setPhase('linked');
                setShowSkip(true);
                track({ action: 'linked' });
                startSync(result.connectionId, id, uid);
            })
            .catch((err) => {
                if (!live()) return;
                clearTimers();
                const kind = classifyBankLinkError(err);
                setFailure(kind);
                setShowSkip(true);
                track({ action: 'failed', reason: kind });
                // Backing out is a choice, not a fault: back to the invitation, calmly.
                setPhase(kind === 'cancelled' ? 'invite' : kind === 'timeout' ? 'timeout' : 'failed');
            })
            .finally(() => { linking.current = false; });
    }, [country, clearTimers, startSync, connect, preBrowserMs, postBrowserMs, skipReappearMs]);

    const skip = useCallback(() => {
        if (finished.current) return;
        track({ action: 'skipped' });
        finish('skipped');
    }, [finish]);

    const proceed = useCallback(() => {
        finish(phase === 'linked' ? 'linked' : 'failed_continue');
    }, [finish, phase]);

    // Developer harness: press the buttons in code. Mirrors which buttons exist.
    const actionsRef = useRef({ startLink, skip, proceed });
    actionsRef.current = { startLink, skip, proceed };
    const handle = deps?.handle;
    useEffect(() => {
        if (!handle) return;
        handle.current = {
            tapLink: () => {
                const ph = phaseRef.current;
                if (ph === 'invite' || ph === 'failed') actionsRef.current.startLink();
            },
            tapContinue: () => {
                const ph = phaseRef.current;
                if (ph === 'linked' || ph === 'timeout' || ph === 'failed') actionsRef.current.proceed();
            },
            tapSkip: () => actionsRef.current.skip(),
            snapshot: () => ({ phase: phaseRef.current, busy: linking.current, finished: finished.current }),
        };
        return () => { handle.current = null; };
    }, [handle]);

    // Screen readers hear each change of state once. iOS ignores
    // accessibilityLiveRegion and Android is the only platform that honours it,
    // so each platform gets exactly one mechanism: iOS announces here, Android
    // uses live regions on the elements below.
    const isIOS = Platform.OS === 'ios';
    const liveRegion = Platform.OS === 'android' ? 'polite' : undefined;
    const stateMessage = phase === 'linked'
        ? `${fillTokens(translateUiString('Linked to {bank}'), { '{bank}': bank ?? '' })}. ${translateUiString(syncLine('running'))}`
        : failure ? translateUiString(FAILURE_LINE[failure]) : phase === 'linking' ? translateUiString('Opening your bank…') : '';
    const syncMessage = phase === 'linked' && sync !== 'running' ? translateUiString(syncLine(sync)) : '';
    useEffect(() => {
        if (!isIOS || !stateMessage) return;
        if (!FOCUS_PHASES.has(phase)) { announce(stateMessage); return; }
        const t = setTimeout(() => announce(stateMessage), ANNOUNCE_AFTER_FOCUS_MS);
        return () => clearTimeout(t);
        // phase is implied by stateMessage changing; it only picks the delay.
        // eslint-disable-next-line react-hooks/exhaustive-deps
    }, [stateMessage, isIOS]);
    useEffect(() => { if (isIOS && syncMessage) announce(syncMessage); }, [syncMessage, isIOS]);

    // Linked, failed and timed out replace most of the screen: put the reader's
    // focus on the title so they start at the top of the new state.
    useEffect(() => {
        if (!FOCUS_PHASES.has(phase)) return;
        try {
            const handleId = findNodeHandle(headerRef.current);
            if (handleId != null) AccessibilityInfo?.setAccessibilityFocus?.(handleId);
        } catch { /* best effort */ }
    }, [phase]);

    if (phase === 'checking') {
        if (!providerOn || !reading) return null;
        return (
            <View style={[p.screen, styles.loading]}>
                <ActivityIndicator color={accent.light} />
            </View>
        );
    }

    const retry = phase === 'failed' && failure !== null && !CONTINUE_ONLY.has(failure);
    const inviteBody = phase === 'invite' || phase === 'linking';

    return (
        <View style={p.screen}>
            <ScrollView style={p.scroll} contentContainerStyle={p.scrollContent} showsVerticalScrollIndicator={false}>
                {phase === 'linked' ? (
                    <View style={p.stack10}>
                        <Text ref={headerRef} style={p.h1} translate={false} accessibilityRole="header">
                            {fillTokens(translateUiString('Linked to {bank}'), { '{bank}': isolateName(bank ?? '') })}
                        </Text>
                        <Text style={p.body16} accessibilityLiveRegion={liveRegion}>{syncLine(sync)}</Text>
                    </View>
                ) : (
                    <View style={p.stack10}>
                        <Text ref={headerRef} style={p.h1} accessibilityRole="header">Link your bank?</Text>
                        {failure ? (
                            <Text style={p.body16} accessibilityLiveRegion={liveRegion}>{FAILURE_LINE[failure]}</Text>
                        ) : null}
                    </View>
                )}

                {inviteBody ? (
                    <View style={p.stack14}>
                        <Text style={p.bodyStrong}>See your balances and spending without typing them in.</Text>
                        <Text style={p.body16}>You sign in on your bank's own page through TrueLayer. Stash never sees your password.</Text>
                        <Text style={p.body16}>This link only reads your accounts. It can't move money.</Text>
                        <Text style={p.body16}>Access lasts 90 days. Remove it any time in Accounts.</Text>
                        {country ? (
                            <Text style={p.label} translate={false}>
                                {fillTokens(translateUiString('For banks in {country}'), { '{country}': isolateName(countryName(country)) })}
                            </Text>
                        ) : null}
                    </View>
                ) : null}
            </ScrollView>

            <View accessibilityLiveRegion={phase === 'linking' ? liveRegion : undefined}>
                <PlanFooter>
                    {phase === 'linked' || phase === 'timeout' || (phase === 'failed' && !retry) ? (
                        <PlanButton ph-label="onboarding.bank-continue" title="Continue" onPress={proceed} />
                    ) : (
                        <>
                            <PlanButton
                                ph-label="onboarding.bank-link"
                                title={phase === 'linking' ? 'Opening your bank…' : retry ? 'Try again' : 'Link a bank'}
                                onPress={startLink}
                                disabled={phase === 'linking'}
                            />
                            {showSkip ? (
                                <PlanButton ph-label="onboarding.bank-skip" title="Skip for now" variant="quiet" onPress={skip} />
                            ) : null}
                        </>
                    )}
                </PlanFooter>
            </View>
        </View>
    );
}

function syncLine(state: SyncState): string {
    if (state === 'running') return 'Bringing in your transactions…';
    if (state === 'done') return 'Your recent transactions are in.';
    return "Transactions haven't come in yet. Stash will try again, or you can sync from Accounts.";
}

const styles = StyleSheet.create({
    loading: { alignItems: 'center', justifyContent: 'center', backgroundColor: surface.screen },
});

export default BankLinkStep;
