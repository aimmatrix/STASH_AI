// components/onboarding/OfferStep.tsx
//
// The onboarding Pro offer (canvas "Stash onboarding, Pro offer", board 7),
// between saving the plan and the reminder step. One plan, one button, a
// quiet "Not now". What it offers is decided in lib/onboardingOffer.ts: the
// £3.99 student monthly while student pricing is switched on, otherwise the
// regular monthly. Both come with the store's free trial when the viewer is
// eligible; without one the screen sells the plan straight, never a trial it
// cannot give.
//
// The step finishes at once, without rendering, when there is nothing to do:
// no real account, an account that was already onboarded (planSaved false,
// same rule as ReminderStep), a viewer who is already Pro (a creator gift or
// referral), or no catalogue (offline, Expo Go). It is never a dead end.

import { Check } from 'lucide-react-native';
import React, { useCallback, useEffect, useRef, useState } from 'react';
import { ActivityIndicator, Alert, Linking, Platform, ScrollView, StyleSheet, View } from 'react-native';
import { LEGAL_URLS } from '../../constants/Legal';
import { accent, surface } from '../../constants/designTokens';
import { useAuth } from '../../context/AuthContext';
import { useProStatus } from '../../context/ProStatusContext';
import { Analytics, type ClientPurchaseContext, type OnboardingOfferReason } from '../../lib/analytics';
import { formatIsolatedAmount, isolateName } from '../../lib/currencyBidi';
import { fillTokens, translateUiString } from '../../lib/i18n/translationStore';
import { firstChargePrice } from '../../lib/introOffer';
import { scheduleTrialEndingReminder } from '../../lib/notificationService';
import {
    loadOnboardingOffer,
    needsStudentCheck,
    type LoadedOnboardingOffer,
    type OnboardingOffer,
} from '../../lib/onboardingOffer';
import { getStudentStatus, type StudentStatus } from '../../lib/studentVerification';
import { getSubscriptionStatus, purchasePackage } from '../../lib/subscription';
import { GENERIC_PAYWALL_BENEFITS } from '../../lib/paywallReasons';
import { trialEndLabel } from '../../lib/trialDates';
import { Pressable } from '../Pressable';
import { Text } from '../Text';
import { StudentCheckSheet } from './StudentCheckSheet';
import { PlanButton, PlanFooter } from './plan/ui/PlanFooter';
import { tf } from './plan/ui/format';
import { planStyles as p } from './plan/ui/planStyles';

/**
 * The status and catalogue reads share one deadline; slower than this is
 * treated as unavailable, because sign-up must not sit on a spinner.
 */
const LOAD_DEADLINE_MS = 6000;
const DAY_MS = 86_400_000;

// The same three lines as the generic paywall (lib/paywallReasons.ts), so the
// offer and the paywall never describe Pro differently.
const BENEFITS = GENERIC_PAYWALL_BENEFITS;

export interface OfferResult {
    /** Free days the purchase started, or null when it was a paid start. */
    trialDays: number | null;
    /** When the trial (or first period) ends, from the store. */
    endsAt: string | null;
}

export interface OfferStepProps {
    /** savePlan's answer: false = the account was already onboarded. */
    planSaved: boolean;
    /** null = nothing bought (Not now, skipped, or nothing to offer). */
    onFinish(result: OfferResult | null): void;
}

type Action = Parameters<typeof Analytics.onboardingOffer>[0];

function track(props: Action) {
    try { Analytics.onboardingOffer(props); } catch { /* analytics never blocks sign-up */ }
}

/**
 * RevenueCat's view of the purchase the store started, for the client
 * subscription_started / free_trial_started (lowercase sandbox/production, the
 * server's vocabulary). Each field is omitted when RevenueCat did not say.
 * Analytics-only work on the purchase-success path: it never throws ({} then),
 * so it can never turn a completed purchase into an error.
 */
function purchaseContext(result: { isTrial?: boolean; periodType?: string; store?: string; isSandbox?: boolean }): ClientPurchaseContext {
    try {
        const period = result.periodType;
        return {
            is_trial: result.isTrial === true,
            period_type: period === 'TRIAL' || period === 'INTRO' || period === 'NORMAL' ? period : undefined,
            store: typeof result.store === 'string' ? result.store : undefined,
            environment: typeof result.isSandbox === 'boolean' ? (result.isSandbox ? 'sandbox' : 'production') : undefined,
        };
    } catch {
        return {};
    }
}

function withDeadline<T>(promise: Promise<T>, ms: number): Promise<T | null> {
    return Promise.race([promise, new Promise<null>((resolve) => setTimeout(() => resolve(null), ms))]);
}

/**
 * The trial the store actually started, in whole days. The store's answer
 * wins over the eligibility read, which can time out and say "no trial" for a
 * viewer who then gets one.
 */
function startedTrialDays(isTrial: boolean | undefined, endsAt: string | null | undefined): number | null {
    if (!isTrial) return null;
    const end = endsAt ? Date.parse(endsAt) : NaN;
    if (Number.isFinite(end) && end > Date.now()) return Math.ceil((end - Date.now()) / DAY_MS);
    return null;
}

export function OfferStep({ planSaved, onFinish }: OfferStepProps) {
    const { user } = useAuth();
    const { refreshProStatus } = useProStatus();
    const userId = user && user.is_anonymous !== true ? user.id : undefined;
    const [loaded, setLoaded] = useState<LoadedOnboardingOffer | null>(null);
    const [status, setStatus] = useState<StudentStatus | null>(null);
    // "Not a student?" (or student pricing going away) moves the viewer to the
    // regular plan for good.
    const [regularOnly, setRegularOnly] = useState(false);
    const [sheetOpen, setSheetOpen] = useState(false);
    const [busy, setBusy] = useState(false);
    // State lags a same-frame double tap; the ref does not.
    const buying = useRef(false);

    const onFinishRef = useRef(onFinish);
    onFinishRef.current = onFinish;
    const finished = useRef(false);
    const finish = useCallback((result: OfferResult | null) => {
        if (finished.current) return;
        finished.current = true;
        onFinishRef.current(result);
    }, []);

    useEffect(() => {
        const skip = (reason: OnboardingOfferReason) => { track({ action: 'skipped', reason }); finish(null); };
        if (!userId) { skip('no_account'); return; }
        if (!planSaved) { skip('already_onboarded'); return; }
        let alive = true;
        (async () => {
            const both = await withDeadline(
                Promise.all([getSubscriptionStatus().catch(() => null), loadOnboardingOffer()]),
                LOAD_DEADLINE_MS,
            );
            if (!alive) return;
            if (!both) { skip('timeout'); return; }
            const [sub, offer] = both;
            if (sub?.isPro) { skip('already_pro'); return; }
            const shown = offer?.student ?? offer?.regular;
            if (!offer || !shown) { skip('unavailable'); return; }
            setLoaded(offer);
            setStatus(offer.status);
            track({ action: 'viewed', kind: shown.kind, trial_days: shown.trialDays });
        })().catch(() => { if (alive) skip('error'); });
        return () => { alive = false; };
    }, [userId, planSaved, finish]);

    const offer: OnboardingOffer | null = loaded
        ? (!regularOnly && loaded.student) || loaded.regular || null
        : null;

    // Moved off a student plan with no regular plan to fall back to: nothing
    // is left to sell, so move on rather than spin.
    useEffect(() => {
        if (loaded && !offer) finish(null);
    }, [loaded, offer, finish]);

    const buy = useCallback(async (target: OnboardingOffer) => {
        if (buying.current) return;
        buying.current = true;
        setBusy(true);
        const result = await purchasePackage(target.pkg);
        if (result.success && result.isPro) {
            const trialDays = startedTrialDays(result.isTrial, result.trialEndsAt);
            try {
                const paidIntro = result.isPaidIntro === true;
                // What RevenueCat says the store started (client view; billing truth is the webhook).
                const purchase = purchaseContext(result);
                Analytics.subscriptionStarted({
                    product_id: target.pkg.product.identifier,
                    // The first charge: the intro price when the store started this on the paid first month.
                    price: firstChargePrice(target.pkg, paidIntro),
                    paid_intro: paidIntro,
                    currency: target.pkg.product.currencyCode,
                    arm: loaded?.arm ?? undefined,
                    trigger: 'onboarding_offer',
                    trial_length: trialDays ?? undefined,
                    plan: target.kind === 'student' ? 'student_monthly' : 'monthly',
                    ...purchase,
                });
                if (trialDays) Analytics.freeTrialStarted({ arm: loaded?.arm ?? undefined, trigger: 'onboarding_offer', trial_length: trialDays, ...purchase });
            } catch { /* best-effort */ }
            track({ action: 'purchased', kind: target.kind, trial_days: trialDays });
            // A no-op without notification permission; the reminder step
            // schedules it again once the viewer allows notifications.
            if (trialDays) void scheduleTrialEndingReminder({ trialDays }).catch(() => {});
            refreshProStatus();
            setSheetOpen(false);
            finish({ trialDays, endsAt: result.trialEndsAt ?? null });
            return;
        }
        buying.current = false;
        setBusy(false);
        if (result.userCancelled) {
            track({ action: 'cancelled', kind: target.kind });
            return;
        }
        // Bought but not entitled yet (Ask to Buy, a pending payment): not a
        // failure to report. Pro arrives through the webhook; carry on.
        if (result.success) {
            track({ action: 'failed', kind: target.kind, reason: 'pending' });
            finish(null);
            return;
        }
        // The closed store error code, never the store's message.
        track({ action: 'failed', kind: target.kind, error_code: result.errorCode ?? 'unknown' });
        // Student pricing went away (or the verification lapsed) after the
        // screen loaded: offer the regular plan instead of a store error.
        if (target.kind === 'student') {
            const fresh = await getStudentStatus().catch(() => null);
            if (!fresh?.eligible || !fresh.pricingEnabled) {
                setStatus(fresh);
                setRegularOnly(true);
                return;
            }
        }
        Alert.alert(translateUiString('Purchase failed'), result.error ?? translateUiString('Please try again.'));
    }, [finish, refreshProStatus, loaded?.arm]);

    const start = useCallback(() => {
        if (!offer || buying.current) return;
        track({ action: 'start_tapped', kind: offer.kind, trial_days: offer.trialDays });
        if (needsStudentCheck(offer, status)) { setSheetOpen(true); return; }
        void buy(offer);
    }, [offer, status, buy]);

    const notNow = useCallback(() => {
        if (buying.current) return;
        track({ action: 'not_now', kind: offer?.kind });
        finish(null);
    }, [offer?.kind, finish]);

    const onVerified = useCallback((next: StudentStatus) => {
        setStatus(next);
        // The code is spent: never leave its screen up to be re-submitted.
        setSheetOpen(false);
        track({ action: 'verified', kind: 'student' });
        // Student pricing switched off meanwhile: the regular plan it is.
        if (!next.pricingEnabled || !loaded?.student) { setRegularOnly(true); return; }
        void buy(loaded.student);
    }, [loaded, buy]);

    if (!offer) {
        return (
            <View style={[p.screen, styles.loading]}>
                <ActivityIndicator color={accent.light} />
            </View>
        );
    }

    // Store price strings are amounts: keep them one left-to-right run in Arabic.
    const price = formatIsolatedAmount('', offer.price);
    const days = offer.trialDays;
    const trial = days !== null && days > 0;
    // Paid first month on the regular monthly plan: say what is charged today
    // and what renews, as the paywall does (lib/introOffer.ts).
    const intro = !trial && offer.kind === 'regular' ? offer.paidIntro ?? null : null;
    const startLabel = trial
        ? (days === 7 ? translateUiString('Start my free week') : tf('Start {days}-day free trial', { '{days}': String(days) }))
        : intro
            ? fillTokens(translateUiString('Start for {price}'), { '{price}': isolateName(intro.introPriceString) })
            : tf('Subscribe for {price} a month', { '{price}': price });
    const cancelLine = Platform.OS === 'android' ? 'Cancel any time in Google Play.' : 'Cancel any time in App Store settings.';
    const priceLine = intro
        ? fillTokens(translateUiString('{first} for the first month, then {price} a month.'), {
            '{first}': isolateName(intro.introPriceString),
            '{price}': isolateName(intro.regularPriceString),
        })
        : !trial
        ? tf('{price} per month', { '{price}': price })
        : offer.kind === 'student'
            ? tf('Then {price} a month. That’s the student price.', { '{price}': price })
            : tf('Then {price} a month', { '{price}': price });

    return (
        <View style={p.screen}>
            <ScrollView style={p.scroll} contentContainerStyle={p.scrollContent} showsVerticalScrollIndicator={false}>
                <View style={[p.panel, styles.saved]}>
                    <View style={styles.savedIcon}>
                        <Check size={16} color={accent.light} strokeWidth={3} />
                    </View>
                    <Text style={p.bodyStrong}>Your plan is saved</Text>
                </View>

                <View style={p.stack10}>
                    <Text style={p.h1} translate={false}>
                        {trial ? tf('Try Pro free for {days} days.', { '{days}': String(days) }) : translateUiString('Get Stash Pro.')}
                    </Text>
                    <Text style={p.body16} translate={false}>{priceLine}</Text>
                </View>

                <View style={p.stack14}>
                    {BENEFITS.map((line) => (
                        <View key={line} style={styles.benefit}>
                            <View style={styles.benefitCheck}>
                                <Check size={13} color={accent.light} strokeWidth={3} />
                            </View>
                            <Text style={[p.bodyStrong, styles.benefitText]}>{line}</Text>
                        </View>
                    ))}
                </View>

                {trial ? (
                    <View style={[p.card, p.list]}>
                        <View style={[p.row, p.rowFirst]}>
                            <Text style={[p.labelAccent, styles.when]}>Today</Text>
                            <Text style={[p.bodyStrong, p.rowFill]}>Everything in Pro, free</Text>
                        </View>
                        <View style={p.row}>
                            <Text style={[p.labelPrimary, styles.when]} translate={false}>{trialEndLabel(days)}</Text>
                            <View style={p.rowFill}>
                                <Text style={p.bodyStrong} translate={false}>{tf('{price} a month starts', { '{price}': price })}</Text>
                                <Text style={p.label}>Cancel before then and you pay nothing</Text>
                            </View>
                        </View>
                    </View>
                ) : null}
            </ScrollView>
            <PlanFooter>
                <PlanButton ph-label="onboarding.offer-start" title={startLabel} rawTitle onPress={start} disabled={busy} />
                {intro ? <Text style={[p.meta, p.center]} translate={false}>{priceLine}</Text> : null}
                <Text style={[p.meta, p.center]}>{cancelLine}</Text>
                <View style={styles.legal}>
                    <Pressable ph-label="onboarding.offer-terms" onPress={() => void Linking.openURL(LEGAL_URLS.terms)} hitSlop={8} accessibilityRole="link">
                        <Text style={p.meta}>Terms</Text>
                    </Pressable>
                    <Text style={p.meta} translate={false}>·</Text>
                    <Pressable ph-label="onboarding.offer-privacy" onPress={() => void Linking.openURL(LEGAL_URLS.privacy)} hitSlop={8} accessibilityRole="link">
                        <Text style={p.meta}>Privacy</Text>
                    </Pressable>
                </View>
                {busy ? null : <PlanButton ph-label="onboarding.offer-skip" title="Not now" variant="quiet" onPress={notNow} />}
            </PlanFooter>

            {loaded?.student ? (
                <StudentCheckSheet
                    visible={sheetOpen}
                    onClose={() => setSheetOpen(false)}
                    onVerified={onVerified}
                    onNotStudent={() => {
                        track({ action: 'switched_to_regular', kind: 'regular' });
                        setRegularOnly(true);
                        setSheetOpen(false);
                    }}
                    onCodeSent={() => track({ action: 'code_sent', kind: 'student' })}
                    confirmLabel={startLabel}
                    regularPrice={loaded.regular ? formatIsolatedAmount('', loaded.regular.price) : null}
                    purchasing={busy}
                />
            ) : null}
        </View>
    );
}

const styles = StyleSheet.create({
    loading: { alignItems: 'center', justifyContent: 'center', backgroundColor: surface.screen },
    saved: { flexDirection: 'row', alignItems: 'center', gap: 12, paddingVertical: 14, paddingHorizontal: 16 },
    savedIcon: {
        width: 32, height: 32, borderRadius: 16,
        backgroundColor: accent.washStrong,
        alignItems: 'center', justifyContent: 'center',
    },
    benefit: { flexDirection: 'row', alignItems: 'flex-start', gap: 12 },
    benefitCheck: {
        width: 22, height: 22, borderRadius: 11,
        backgroundColor: accent.washStrong,
        alignItems: 'center', justifyContent: 'center',
    },
    benefitText: { flex: 1, fontWeight: '500' },
    when: { minWidth: 64, maxWidth: 120 },
    legal: { flexDirection: 'row', justifyContent: 'center', alignItems: 'center', gap: 8 },
});

export default OfferStep;
