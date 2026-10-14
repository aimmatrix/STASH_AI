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
import { AccessibilityInfo, ActivityIndicator, ScrollView, StyleSheet, View } from 'react-native';
import * as Localization from 'expo-localization';
import { accent, surface } from '../../constants/designTokens';
import { useAuth } from '../../context/AuthContext';
import { useCurrency } from '../../context/CurrencyContext';
import { useNetwork } from '../../context/NetworkContext';
import { Analytics, type OnboardingBankInviteReason } from '../../lib/analytics';
import { connectTrueLayer, syncBankConnections } from '../../lib/banking/trueLayer';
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

export interface BankLinkStepProps {
    /** savePlan's answer: false = the account was already onboarded. */
    planSaved: boolean;
    onFinish(outcome: BankLinkOutcome): void;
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
    return translateUiString(label);
}

function deviceRegion(): string | null {
    try { return Localization.getLocales()[0]?.regionCode ?? null; } catch { return null; }
}

function announce(message: string) {
    try { AccessibilityInfo?.announceForAccessibility?.(message); } catch { /* best effort */ }
}

export function BankLinkStep({ planSaved, onFinish }: BankLinkStepProps) {
    const { user } = useAuth();
    const { isOnline } = useNetwork();
    const { currencyCode, loading: currencyLoading } = useCurrency();
    const userId = user && user.is_anonymous !== true ? user.id : undefined;
    const providerOn = isBankLinkingEnabled();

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
    const onlineRef = useRef(isOnline);
    onlineRef.current = isOnline;
    const currencyRef = useRef<string | null>(currencyLoading ? null : currencyCode);
    currencyRef.current = currencyLoading ? null : currencyCode;
    const onFinishRef = useRef(onFinish);
    onFinishRef.current = onFinish;

    const mounted = useRef(true);
    const finished = useRef(false);
    // State lags a same-frame double tap; the ref does not.
    const linking = useRef(false);
    // Bumped when an attempt is abandoned (timeout, new attempt) so a late result is dropped.
    const attempt = useRef(0);
    const timers = useRef<{ stage?: ReturnType<typeof setTimeout>; skip?: ReturnType<typeof setTimeout> }>({});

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
        };
    }, []);

    const finish = useCallback((outcome: BankLinkOutcome) => {
        if (finished.current) return;
        finished.current = true;
        clearTimers();
        onFinishRef.current(outcome);
    }, [clearTimers]);

    const hide = useCallback((reason: OnboardingBankInviteReason) => {
        // The production path (provider off) is silent: nothing to learn from every sign-up.
        if (reason !== 'provider_off') track({ action: 'not_shown', reason });
        finish('not_shown');
    }, [finish]);

    // Eligibility: cheap answers first, then the two reads under one deadline.
    useEffect(() => {
        const base = {
            providerAvailable: providerOn,
            isRealAccount: !!userId,
            planSaved,
            online: onlineRef.current,
            country: resolveInviteCountry({ deviceRegion: deviceRegion(), currency: currencyRef.current }),
        };
        const early = decideBankInvite({ ...base, isPro: null, hasConnection: null });
        if (!early.show && early.reason !== 'unknown') { hide(early.reason); return; }
        let alive = true;
        setReading(true);
        (async () => {
            const [isPro, hasConnection] = await withDeadline(
                Promise.all([
                    getSubscriptionStatus().then((s) => s?.isPro === true),
                    (async () => {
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
                LOAD_DEADLINE_MS,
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
        // Read once per mount of this step; a later flip of connectivity is not re-decided.
        // eslint-disable-next-line react-hooks/exhaustive-deps
    }, [userId, planSaved, providerOn]);

    const startSync = useCallback((connectionId: string, id: number, uid: string | undefined) => {
        setSync('running');
        const live = () => mounted.current && !finished.current && attempt.current === id && userIdRef.current === uid;
        withDeadline(syncBankConnections(connectionId), SYNC_DEADLINE_MS)
            .then((res) => { if (live()) setSync(res && res.failed > 0 ? 'failed' : 'done'); })
            .catch(() => { if (live()) setSync('failed'); });
    }, []);

    const startLink = useCallback(() => {
        if (linking.current || finished.current || !country) return;
        linking.current = true;
        const id = ++attempt.current;
        const uid = userIdRef.current;
        const live = () => mounted.current && !finished.current && attempt.current === id && userIdRef.current === uid;
        track({ action: 'link_tapped' });
        setFailure(null);
        setPhase('linking');
        setShowSkip(false);
        clearTimers();
        timers.current.skip = setTimeout(() => { if (live()) setShowSkip(true); }, SKIP_REAPPEAR_MS);

        // A bank page the user is on is theirs to take as long as they like;
        // only the two edge calls around it are held to a deadline.
        const slow = () => {
            if (!live()) return;
            attempt.current += 1; // a result that lands later is dropped
            clearTimers();
            setFailure('timeout');
            setPhase('timeout');
            setShowSkip(true);
            track({ action: 'failed', reason: 'timeout' });
        };
        timers.current.stage = setTimeout(slow, PRE_BROWSER_DEADLINE_MS);

        connectTrueLayer({
            country,
            onBrowserOpen: () => { clearTimeout(timers.current.stage); },
            onBrowserReturn: () => {
                clearTimeout(timers.current.stage);
                if (live()) timers.current.stage = setTimeout(slow, POST_BROWSER_DEADLINE_MS);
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
    }, [country, clearTimers, startSync]);

    const skip = useCallback(() => {
        if (finished.current) return;
        track({ action: 'skipped' });
        finish('skipped');
    }, [finish]);

    const proceed = useCallback(() => {
        finish(phase === 'linked' ? 'linked' : 'failed_continue');
    }, [finish, phase]);

    // Screen readers hear each change of state, not just see it.
    const message = phase === 'linked'
        ? `${fillTokens(translateUiString('Linked to {bank}'), { '{bank}': bank ?? '' })}. ${translateUiString(syncLine(sync))}`
        : failure ? translateUiString(FAILURE_LINE[failure]) : phase === 'linking' ? translateUiString('Opening your bank…') : '';
    useEffect(() => { if (message) announce(message); }, [message]);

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
                        <Text style={p.h1} translate={false} accessibilityRole="header">
                            {fillTokens(translateUiString('Linked to {bank}'), { '{bank}': isolateName(bank ?? '') })}
                        </Text>
                        <Text style={p.body16} accessibilityLiveRegion="polite">{syncLine(sync)}</Text>
                    </View>
                ) : (
                    <View style={p.stack10}>
                        <Text style={p.h1} accessibilityRole="header">Link your bank?</Text>
                        {failure ? (
                            <Text style={p.body16} accessibilityLiveRegion="polite">{FAILURE_LINE[failure]}</Text>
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
