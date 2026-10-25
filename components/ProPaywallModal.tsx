import { router, usePathname } from 'expo-router';
import { getStudentStatus } from '../lib/studentVerification';
import { Check, ChevronRight, WifiOff, X } from 'lucide-react-native';
import React, { useEffect, useRef, useState } from 'react';
import { ActivityIndicator, Alert, Animated, Linking, Modal, Platform, ScrollView, StyleSheet, View } from 'react-native';
import { Pressable } from './Pressable';
import { PromoOfferRow } from './PromoOfferRow';
import { ScreenOverlay } from './ScreenOverlay';
import { Text } from './Text';
import { PACKAGE_TYPE, PurchasesPackage, type SubscriptionOption } from 'react-native-purchases';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { getCurrentOffering, isExpoGo, isLifetimePackage, FREE_LIMITS, playStudentOption, purchasePackage, restorePurchases } from '../lib/subscription';
import { Analytics, type ClientPurchaseContext, type ProPlan } from '../lib/analytics';
import { normalizeScreenPath } from '../lib/screenTimer';
import { paywallTriggerOrUnspecified, type PaywallTrigger } from '../lib/paywallTrigger';
import { openAccessFor, paywallAnswerPending, paywallRedirectsToAccess, settlePaywallRedirect } from '../lib/access/accessGateRegistry';
import { scheduleTrialEndingReminder } from '../lib/notificationService';
import { LEGAL_URLS } from '../constants/Legal';
import { fillTokens, translateUiString } from '../lib/i18n/translationStore';
import { isolateName } from '../lib/currencyBidi';
import { firstChargePrice, paidFirstMonthIntro } from '../lib/introOffer';
import { accent, border, control, radius, surface, text } from '../constants/designTokens';
import { emitProWelcome } from '../lib/proWelcome';
import { eligibleTrialProducts, freeTrialDays } from '../lib/trialEligibility';
import { isAnnualPeriod, isStudentPackage, pickDefaultPackage } from '../lib/proOffer';
import { getPaywallReason, type PaywallReasonContext } from '../lib/paywallReasons';

/** Which plan the paywall preselected — analytics only. */
type DefaultPackageKind = 'student' | 'annual' | 'monthly' | 'lifetime' | 'other';

/** Which plan a package belongs to, for `subscription_started.plan`. */
function planFor(pkg: PurchasesPackage | null | undefined): ProPlan | undefined {
    if (!pkg) return undefined;
    if (isLifetimePackage(pkg)) return 'lifetime';
    if (isStudentPackage(pkg)) return isAnnualPeriod(pkg) ? 'student_annual' : 'student_monthly';
    return isAnnualPeriod(pkg) ? 'annual' : 'monthly';
}

/**
 * Plan row order: the plan the paywall leads with first (Lifetime when it
 * exists, then Yearly), then Monthly, student plans last. The offering's own
 * order puts Monthly first, above the plan that is preselected.
 */
function planRank(pkg: PurchasesPackage): number {
    if (isLifetimePackage(pkg)) return 0;
    return (isStudentPackage(pkg) ? 3 : 0) + (isAnnualPeriod(pkg) ? 1 : 2);
}

/**
 * The Play student offer is one discounted period that then reverts to the
 * base plan (lib/subscription.ts), so its first price must never be shown as
 * the price that renews. Returns both prices when they differ; null when the
 * option carries no paid discount (none, a free phase only, or equal prices).
 */
function discountedFirstPeriod(option: SubscriptionOption | null): { first: string; renewal: string } | null {
    const intro = option?.introPhase;
    const full = option?.fullPricePhase;
    if (!intro || !full || !(intro.price.amountMicros > 0)) return null;
    if (intro.price.amountMicros === full.price.amountMicros) return null;
    return { first: intro.price.formatted, renewal: full.price.formatted };
}

/**
 * The paid first month on the monthly plan ("£3.99 for the first month, then
 * £6.99 a month"), read from the store product for a confirmed-eligible user.
 * Same shape as discountedFirstPeriod so the plan row, button and terms line
 * treat both alike. Prices are bidi-isolated for right-to-left languages.
 */
function paidIntroDiscount(pkg: PurchasesPackage, eligible: Set<string>): { first: string; renewal: string } | null {
    const intro = paidFirstMonthIntro(pkg, eligible);
    return intro ? { first: isolateName(intro.introPriceString), renewal: isolateName(intro.regularPriceString) } : null;
}

/**
 * The founding-price deadline, read from the RevenueCat offering metadata key
 * `founding_ends_at` (ISO string). Prices and dates live in App Store Connect /
 * RevenueCat, never in this bundle — an app update must never be the thing that
 * decides what someone pays. Absent, malformed or past → null.
 */
function foundingDeadlineFrom(metadata: unknown): Date | null {
    const raw = (metadata as { founding_ends_at?: unknown } | null | undefined)?.founding_ends_at;
    if (typeof raw !== 'string' || !raw.trim()) return null;
    const when = new Date(raw);
    return Number.isNaN(when.getTime()) ? null : when;
}

// ─── Purchase context (analytics) ────────────────────────────────────────────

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

// ─── Component ───────────────────────────────────────────────────────────────

/**
 * Long enough for this modal's dismiss animation to finish before the Pro
 * welcome celebration presents. Two RN Modals transitioning at once loses the
 * incoming presentation on iOS.
 */
const PAYWALL_DISMISS_MS = 420;

/**
 * What the paywall shows while the free-Pro answer is still pending (F15): a small centred sheet with a
 * spinner, never a price. In-tree (ScreenOverlay), not a transparent Modal: it opens by itself from anywhere,
 * including over the launch screen, which is what orphans a native window (see components/ScreenOverlay.tsx).
 * Android Back (or the screen reader's escape) cancels the wait and closes the paywall.
 */
function AccessHoldSheet({ onCancel }: { onCancel: () => void }) {
    const label = translateUiString('Checking your free Pro…');
    return (
        <ScreenOverlay visible animationType="fade" onRequestClose={onCancel} style={holdStyles.scrim} testID="paywall-access-hold">
            <View style={holdStyles.center}>
                <View style={holdStyles.card} accessible accessibilityLiveRegion="polite" accessibilityLabel={label}>
                    <ActivityIndicator color={accent.light} />
                    <Text style={holdStyles.label} maxFontSizeMultiplier={1.6}>{label}</Text>
                </View>
            </View>
        </ScreenOverlay>
    );
}

interface ProPaywallModalProps {
    visible: boolean;
    onClose: () => void;
    onSubscribe?: () => void | Promise<void>;
    /**
     * What surfaced the paywall (e.g. 'atlas_limit', 'value_moment', 'upgrade').
     * Logged on paywall_viewed + conversion events for funnel attribution.
     * REQUIRED: 12 of 26 paywall views in the 30 days to 10 Oct 2026 carried no
     * trigger, so nobody could say which prompt converted. A caller with no better
     * name passes the screen or door it sits behind (see lib/paywallTrigger.ts).
     */
    trigger: PaywallTrigger;
    /**
     * Copy variant. 'warm' = the post-value-moment "Want this every day?"
     * framing fired right after a great Atlas answer or the free Solon call
     * (growth plan #8); 'default' = the standard upsell.
     */
    variant?: 'default' | 'warm';
}

export function ProPaywallModal({ visible, onClose, onSubscribe, trigger, variant = 'default' }: ProPaywallModalProps) {
    const insets = useSafeAreaInsets();
    const [isPurchasing, setIsPurchasing] = useState(false);
    const [packages, setPackages] = useState<PurchasesPackage[]>([]);
    const [selectedPkg, setSelectedPkg] = useState<PurchasesPackage | null>(null);
    const [offeringsError, setOfferingsError] = useState(false);
    const [trialEligible, setTrialEligible] = useState<Set<string>>(new Set());
    // Verified student AND pricing switched on server-side. Gates the Play
    // student offer, which unlike the iOS student product is not a package and
    // so is never removed by the offering filter.
    const [studentPricing, setStudentPricing] = useState(false);
    // Verified student email, whether or not pricing is switched on: a
    // verified student is never sent to verify again.
    const [studentEligible, setStudentEligible] = useState(false);
    // Prices and trial eligibility are still on their way. The button waits:
    // a tap before then would buy a plan the screen never priced.
    const [offeringsLoading, setOfferingsLoading] = useState(false);
    // The promo-end offer row is showing, so it stands in for the benefits.
    const [promoShown, setPromoShown] = useState(false);
    // Bumped on every open so the offer row starts fresh, even on an iOS
    // reopen that lands before the previous dismiss finished.
    const [openCount, setOpenCount] = useState(0);
    // The fixed bottom bar grows with its text (long languages, large type),
    // so the scroll content is padded by its measured height.
    const [bottomBarHeight, setBottomBarHeight] = useState(0);
    const offeringLoadRef = useRef(0);
    // Single-flight: isPurchasing is React state and does not change until the
    // next render, so two presses in one frame would both start a purchase.
    const busyRef = useRef(false);
    // Founding-price deadline for the Lifetime product, from the offering's
    // `founding_ends_at` metadata. null = no founding window configured.
    const [foundingEndsAt, setFoundingEndsAt] = useState<Date | null>(null);
    // The RevenueCat offering identifier actually served to this user (the A/B
    // arm, e.g. 'default' vs 'default_redesign'). Captured so paywall_viewed and
    // the conversion events carry it — making the RC paywall experiment
    // evaluable in PostHog, not just inside RevenueCat (growth plan #9).
    const armRef = useRef<string | null>(null);
    // Fire paywall_viewed exactly once per open (after the offering resolves, so
    // the arm is attached). Reset whenever the modal reopens.
    const viewedRef = useRef(false);
    // This modal is mounted once at the root (ProStatusContext) as well as
    // inline in some screens, so the pathname under it changes over the app's
    // lifetime. fireViewedOnce can fire from an async offering-load callback
    // that started on an earlier render, so the CURRENT pathname is read
    // through a ref rather than closed over, to avoid shipping a stale route.
    const pathname = usePathname();
    const pathnameRef = useRef(pathname);
    useEffect(() => {
        pathnameRef.current = pathname;
    }, [pathname]);

    // The scan gate's words depend on the live allowance. Read from the cache
    // only for that one trigger, and required lazily so every other paywall
    // (and every suite that renders it) never loads the Supabase client. The
    // account id is read from the session, not useAuth: this modal is also
    // rendered where no AuthProvider exists.
    const [scanCtx, setScanCtx] = useState<PaywallReasonContext['scan']>(null);
    useEffect(() => {
        if (!visible || trigger !== 'scanReceipts') {
            setScanCtx(null);
            return;
        }
        let cancelled = false;
        void (async () => {
            try {
                // eslint-disable-next-line @typescript-eslint/no-require-imports
                const { supabase } = require('../lib/supabase') as typeof import('../lib/supabase');
                // eslint-disable-next-line @typescript-eslint/no-require-imports
                const { readCachedScanAllowance } = require('../lib/scanAllowance') as typeof import('../lib/scanAllowance');
                const { data } = await supabase.auth.getSession();
                const user = data?.session?.user;
                const uid = user && !user.is_anonymous ? user.id : null;
                const cached = uid ? await readCachedScanAllowance(uid) : null;
                if (!cancelled) setScanCtx(cached ? { remaining: cached.remaining, cap: cached.cap } : null);
            } catch {
                if (!cancelled) setScanCtx(null);
            }
        })();
        return () => { cancelled = true; };
    }, [visible, trigger]);
    const reason = getPaywallReason(trigger, {
        scan: scanCtx,
        limits: { pots: FREE_LIMITS?.pots, goals: FREE_LIMITS?.goals },
    });
    const reasonHeadline = reason.headline
        ? fillTokens(translateUiString(reason.headline), { '{count}': String(reason.count ?? '') })
        : null;
    const reasonBenefits = reason.benefits.map(b => translateUiString(b));

    // Always a string on the wire: a caller that got past the type (a cast, JS)
    // shows up as 'unspecified' in PostHog instead of a silent null.
    const eventTrigger = paywallTriggerOrUnspecified(trigger);

    // ── The pilot's door ─────────────────────────────────────────────────────
    // A pilot member is shown the cohort's own start / subscribe screen (one monthly membership, E04), never
    // this multi-plan paywall, including where a screen mounts its own copy of it.
    const redirectToAccess = visible && paywallRedirectsToAccess();
    useEffect(() => {
        if (!redirectToAccess) return;
        openAccessFor(eventTrigger);
        onClose();
        // eslint-disable-next-line react-hooks/exhaustive-deps
    }, [redirectToAccess]);

    // While the free-Pro answer is still pending (the first read is running, or a "not decided yet"
    // answer is being asked again) this paywall waits, at most four seconds, rather than showing a
    // price to someone who is about to be offered 14 days free: it then opens the start / membership
    // screen if the account is in the pilot, and this paywall if it is not (F15). While it waits it shows
    // a small "Checking your free Pro…" sheet, not a blank.
    const [accessHold, setAccessHold] = useState<'idle' | 'waiting' | 'released'>('idle');
    const settlingRef = useRef(false);
    // Which wait may still act. Closing, a new opening, cancelling and unmounting each bump it, so a late answer
    // from an earlier wait never pushes the start screen over whatever the person is looking at now (R3).
    const settleGenRef = useRef(0);
    useEffect(() => {
        if (!visible) { settleGenRef.current += 1; settlingRef.current = false; setAccessHold('idle'); return; }
        if (settlingRef.current || accessHold === 'released') return;
        if (!paywallAnswerPending()) { setAccessHold('released'); return; }
        settlingRef.current = true;
        setAccessHold('waiting');
        const gen = ++settleGenRef.current;
        void settlePaywallRedirect().then(redirect => {
            if (gen !== settleGenRef.current) return; // closed, cancelled, reopened or unmounted while waiting
            settlingRef.current = false;
            if (redirect) { openAccessFor(eventTrigger); onClose(); } else setAccessHold('released');
        });
        // eslint-disable-next-line react-hooks/exhaustive-deps
    }, [visible, accessHold]);
    useEffect(() => () => { settleGenRef.current += 1; }, []);
    const cancelHold = () => {
        settleGenRef.current += 1;
        settlingRef.current = false;
        onClose();
    };
    const holdForAccess = visible && !redirectToAccess && (accessHold === 'waiting' || (accessHold === 'idle' && paywallAnswerPending()));
    // Only a paywall that is really on screen loads prices, counts as viewed and fades in (R5): not one that is
    // waiting on the free-Pro answer, and not one that hands the person to the pilot's own screens.
    const presenting = visible && !redirectToAccess && !holdForAccess;

    const fireViewedOnce = (
        arm: string | null,
        hasStudentPackage = false,
        defaultPackage: DefaultPackageKind = 'other',
    ) => {
        if (viewedRef.current) return;
        viewedRef.current = true;
        Analytics.paywallViewed({
            trigger: eventTrigger,
            // The route under the paywall as a pattern (the screen() normaliser):
            // ids, handles and invite codes never leave the device.
            route_pattern: pathnameRef.current ? normalizeScreenPath(pathnameRef.current) : undefined,
            arm: arm ?? undefined,
            offering: arm,
            offering_status: isExpoGo ? 'expo_go' : arm ? 'loaded' : 'unavailable',
            has_student_package: hasStudentPackage,
            default_package: defaultPackage,
        });
    };

    const fetchOfferings = () => {
        if (isExpoGo) return;
        const load = ++offeringLoadRef.current;
        setTrialEligible(new Set());
        setOfferingsError(false);
        setOfferingsLoading(true);
        Promise.all([getCurrentOffering(), getStudentStatus().catch(() => null)]).then(([offering, student]) => {
            if (load !== offeringLoadRef.current) return;
            if (!offering) {
                setOfferingsError(true);
                setOfferingsLoading(false);
                fireViewedOnce(null);
                return;
            }
            armRef.current = offering.identifier;
            const mayUseStudentPricing = student?.eligible === true && student.pricingEnabled === true;
            setStudentPricing(mayUseStudentPricing);
            setStudentEligible(student?.eligible === true);
            const pkgs = offering.availablePackages.filter(p => !isStudentPackage(p) || mayUseStudentPricing);
            setPackages(pkgs);
            // eligibleTrialProducts never rejects (a timeout resolves to "no
            // trial"), so the button always comes back.
            void eligibleTrialProducts(pkgs).then(eligible => {
                if (load !== offeringLoadRef.current) return;
                setTrialEligible(eligible);
                setOfferingsLoading(false);
            });
            const individual = pkgs;
            setFoundingEndsAt(foundingDeadlineFrom(offering.metadata));
            // The student plan is never the default either (decision
            // 2026-09-05): it is a real discount for students to pick, not a
            // 40% cut handed to every buyer, and nothing verifies eligibility.
            // Among the rest, LIFETIME first (decision 2026-09-07 — it is the
            // headline offer and the only one with a founding price), then
            // annual: RevenueCat's 2026 benchmarks put yearly renewal at
            // roughly 2x monthly, so the recurring fallback is best-value-first.
            const defaultPkg = pickDefaultPackage(individual);
            setSelectedPkg(defaultPkg);
            const defaultKind: DefaultPackageKind = !defaultPkg
                ? 'other'
                : isLifetimePackage(defaultPkg)
                    ? 'lifetime'
                    : isStudentPackage(defaultPkg)
                        ? 'student'
                        : isAnnualPeriod(defaultPkg)
                            ? 'annual'
                            : defaultPkg.packageType === PACKAGE_TYPE.MONTHLY
                                ? 'monthly'
                                : 'other';
            fireViewedOnce(offering.identifier, individual.some(isStudentPackage), defaultKind);
        }).catch(() => {
            if (load !== offeringLoadRef.current) return;
            setOfferingsError(true);
            setOfferingsLoading(false);
            fireViewedOnce(null);
        });
    };

    useEffect(() => {
        if (presenting) {
            viewedRef.current = false;
            setPromoShown(false);
            setOpenCount(c => c + 1);
            setFoundingEndsAt(null);
            setPackages([]);
            setSelectedPkg(null);
            // Centralised paywall_viewed: fired with { trigger, arm } once the
            // offering loads (see fetchOfferings). In Expo Go / the simulator
            // there are no offerings, so fire immediately with no arm so the
            // view still registers.
            if (isExpoGo) {
                fireViewedOnce(null);
            } else {
                fetchOfferings();
            }
        } else {
            // Defensive: never carry a stuck "purchasing" spinner into the next
            // open if the modal was dismissed mid-purchase.
            busyRef.current = false;
            setIsPurchasing(false);
        }
        return () => { offeringLoadRef.current += 1; };
    // eslint-disable-next-line react-hooks/exhaustive-deps
    }, [presenting]);

    // Animations
    const fadeAnim = useRef(new Animated.Value(0)).current;
    const slideAnim = useRef(new Animated.Value(40)).current;

    useEffect(() => {
        if (presenting) {
            fadeAnim.setValue(0);
            slideAnim.setValue(40);

            Animated.parallel([
                Animated.timing(fadeAnim, { toValue: 1, duration: 350, useNativeDriver: true }),
                Animated.spring(slideAnim, { toValue: 0, useNativeDriver: true, tension: 50, friction: 9 }),
            ]).start();
        }

        return () => {
            fadeAnim.stopAnimation();
            slideAnim.stopAnimation();
        };
    // eslint-disable-next-line react-hooks/exhaustive-deps
    }, [presenting]);

    // The Family plan was removed 2026-09-28 (owner decision: the lineup is
    // monthly, yearly and the student plans), so every package is individual.
    const individualPackages = packages;

    // ── Student plan partition ───────────────────────────────────────────────
    // The student annual IS an individual package (it renders in the same row
    // and purchases identically), but it must never enter the regular
    // monthly-vs-annual maths — a £29.99 student year against a £6.99 month
    // would fake a "save 64%" badge on the wrong card. With no student product
    // configured `regularIndividual === individualPackages` and every path
    // below behaves exactly as it did before.
    // ── Lifetime plan partition ──────────────────────────────────────────────
    // The Lifetime product is a one-time non-consumable that lives on the same
    // offering. Like the student annual it renders as an individual card, and
    // like the student annual it must stay OUT of the monthly-vs-annual maths:
    // a one-off £39.99 against a £6.99 month would fake a savings badge on a
    // product that has no billing period at all. With no lifetime product
    // configured every path below is byte-for-byte the previous behaviour.
    const regularIndividual = individualPackages.filter(p => !isStudentPackage(p) && !isLifetimePackage(p));
    const lifetimePkg = individualPackages.find(isLifetimePackage) ?? null;
    const isLifetimeSelected = !!selectedPkg && isLifetimePackage(selectedPkg);
    const monthlyPkg = regularIndividual.find(p => p.packageType === PACKAGE_TYPE.MONTHLY) ?? null;
    /** Is the founding price still live? Read at render time, never cached. */
    const foundingActive = !!foundingEndsAt && foundingEndsAt.getTime() > Date.now();
    /** "3 Oct 2026" in the device locale. Null when there is no live deadline. */
    const foundingEndsLabel = (() => {
        if (!foundingActive || !foundingEndsAt) return null;
        try {
            return foundingEndsAt.toLocaleDateString(undefined, { day: 'numeric', month: 'short', year: 'numeric' });
        } catch {
            return null;
        }
    })();
    /** Whole months of the monthly plan the one-time price is worth. */
    const lifetimePaybackMonths = (() => {
        const lifetimePrice = lifetimePkg?.product?.price ?? 0;
        const monthlyPrice = monthlyPkg?.product?.price ?? 0;
        if (!(lifetimePrice > 0) || !(monthlyPrice > 0)) return null;
        return Math.ceil(lifetimePrice / monthlyPrice);
    })();
    const studentPkg = individualPackages.find(p => isStudentPackage(p) && isAnnualPeriod(p)) ?? individualPackages.find(isStudentPackage) ?? null;
    /** "≈ £2.50" — the student annual broken down per month. */
    const studentPerMonth = (() => {
        const product = studentPkg?.product;
        if (!product || !(product.price > 0)) return null;
        // Currency symbol = the non-numeric prefix of the store's own
        // priceString ("£29.99" → "£"). No prefix (e.g. "29,99 €") → skip the
        // sub-line rather than render a wrong-looking amount.
        const priceString = product.priceString ?? '';
        const symbol = priceString.match(/^[^\d]+/)?.[0] ?? '';
        if (!symbol) return null;
        const amount = (product.price / 12).toFixed(2);
        // Mirror the store's decimal separator ("2,50" in comma locales).
        return symbol + (/\d,\d\d(?!\d)/.test(priceString) ? amount.replace('.', ',') : amount);
    })();

    // Compute yearly savings % vs monthly
    const savingsPercent = (() => {
        const monthly = regularIndividual.find(p => p.packageType === PACKAGE_TYPE.MONTHLY);
        const annual = regularIndividual.find(p => p.packageType === PACKAGE_TYPE.ANNUAL);
        if (!monthly || !annual) return null;
        const monthlyAnnualised = monthly.product.price * 12;
        const annualPrice = annual.product.price;
        if (monthlyAnnualised <= 0) return null;
        return Math.round((1 - annualPrice / monthlyAnnualised) * 100);
    })();

    const handleSubscribe = async () => {
        if (busyRef.current) return;
        busyRef.current = true;
        setIsPurchasing(true);
        try {
            if (isExpoGo) {
                Alert.alert(
                    'Expo Go / Simulator',
                    Platform.OS === 'android'
                        ? 'In-app purchases require the production build. Download Stash AI from Google Play to subscribe.'
                        : 'In-app purchases require the production build. Download Stash AI from the App Store to subscribe.',
                );
                return;
            }
            // `selectedPkg` is null only when the offering hasn't resolved.
            const pool = packages.length > 0
                ? packages
                : ((await getCurrentOffering())?.availablePackages ?? []).filter(p => !isStudentPackage(p));
            const activePkg = selectedPkg ?? pool[0] ?? null;
            if (!activePkg) {
                Alert.alert(
                    'Not Available Yet',
                    'Subscriptions are being set up and will be available soon. Please try again later.',
                );
                return;
            }
            if (isStudentPackage(activePkg) && !(await getStudentStatus()).eligible) {
                Alert.alert('Student verification required', 'Verify your student email to use this discount.');
                fetchOfferings();
                return;
            }
            // On Play the discount is an offer on the annual base plan, so the
            // option has to be named explicitly or the buyer is charged full price.
            const activeStudentOption = studentPricing ? playStudentOption(activePkg) : null;
            const result = await purchasePackage(activePkg, activeStudentOption);
            if (result.userCancelled) return;
            if (result.success && result.isPro) {
                const arm = armRef.current ?? undefined;
                const plan = planFor(activePkg);
                const trialEnd = result.trialEndsAt ? Date.parse(result.trialEndsAt) : NaN;
                const purchasedTrialDays = result.isTrial && Number.isFinite(trialEnd) && trialEnd > Date.now()
                    ? Math.ceil((trialEnd - Date.now()) / 86400000) : undefined;
                const paidIntro = result.isPaidIntro === true;
                // What RevenueCat says the store started (client view; billing truth is the webhook).
                const purchase = purchaseContext(result);
                Analytics.subscriptionStarted({
                    product_id: activePkg.product.identifier,
                    // The first charge, not the regular price: £3.99 when the store started this on the paid first month.
                    price: firstChargePrice(activePkg, paidIntro),
                    currency: activePkg.product.currencyCode,
                    arm,
                    trigger: eventTrigger,
                    trial_length: purchasedTrialDays,
                    plan,
                    paid_intro: paidIntro,
                    ...purchase,
                });
                // A non-consumable can never carry an introPrice, so the guard
                // below already excludes Lifetime — it is spelled out anyway so
                // a future store misconfiguration cannot schedule a
                // "your trial ends" push for a purchase that never expires.
                if (plan !== 'lifetime' && purchasedTrialDays) {
                    Analytics.freeTrialStarted({ arm, trigger: eventTrigger, trial_length: purchasedTrialDays, ...purchase });
                    // Day-2 loss-framed nurture push (growth plan #9). Compute the
                    // trial length so "2 days left" stays accurate for any trial.
                    void scheduleTrialEndingReminder({ trialDays: purchasedTrialDays });
                }
                await onSubscribe?.();
                onClose();
                // The full-screen celebration replaces the old "Welcome to Stash
                // Pro! 🎉" alert. Deferred past this modal's dismiss animation:
                // presenting a second RN Modal while the paywall is still
                // animating out drops the presentation on iOS.
                setTimeout(() => {
                    void emitProWelcome({ trigger: 'purchase', arm: arm ?? null, plan });
                }, PAYWALL_DISMISS_MS);
            } else if (result.errorCode === 'store_pending') {
                // Android deferred payment / iOS Ask to Buy: the store has not
                // approved it yet. Neither a failure nor a success; Pro unlocks
                // when the store confirms (customer-info listener).
                Alert.alert(
                    'Purchase pending',
                    'Your purchase is waiting for approval. Pro unlocks once the store confirms it.',
                );
            } else if (result.error) {
                Alert.alert('Purchase failed', result.error);
            }
        } catch (e: any) {
            Alert.alert('Error', e.message || 'Something went wrong.');
        } finally {
            busyRef.current = false;
            setIsPurchasing(false);
        }
    };

    const handleManageSubscription = async () => {
        if (busyRef.current) return;
        busyRef.current = true;
        setIsPurchasing(true);
        // Reported once per tap: a throw from onSubscribe after the restore
        // answered must not add an 'error' on top of its real result.
        let reported = false;
        try {
            const result = await restorePurchases();
            reported = true;
            try {
                Analytics.purchasesRestored({
                    surface: 'paywall',
                    result: !result.success ? 'error' : result.isPro ? 'restored' : 'nothing_to_restore',
                });
            } catch { /* best-effort */ }
            if (result.isPro) {
                Alert.alert('Restored!', 'Your Pro subscription has been restored.');
                await onSubscribe?.();
                onClose();
            } else {
                Alert.alert('No subscription found', 'No active subscription was found for this account.');
            }
        } catch (e: any) {
            if (!reported) {
                try {
                    Analytics.purchasesRestored({ surface: 'paywall', result: 'error' });
                } catch { /* best-effort */ }
            }
            Alert.alert('Error', e.message || 'Something went wrong.');
        } finally {
            busyRef.current = false;
            setIsPurchasing(false);
        }
    };

    const isMonthly = !!selectedPkg && !isAnnualPeriod(selectedPkg) && !isLifetimeSelected;
    // The Play student offer: a discounted first period, then the base plan.
    // handlePurchase buys it instead of the default option, so the trial on
    // screen is read from it too.
    const selectedStudentOption = selectedPkg && studentPricing ? playStudentOption(selectedPkg) : null;
    const trialDays = isLifetimeSelected ? null : freeTrialDays(selectedPkg, trialEligible, selectedStudentOption);
    const isAndroid = Platform.OS === 'android';
    // Paid first month on the plain monthly plan, read from the store product
    // and only for a confirmed-eligible user. Never Student or Lifetime, never
    // yearly, and never when a Play student offer is what the button buys.
    const selectedPaidIntro = selectedPkg && isMonthly && !selectedStudentOption && !isStudentPackage(selectedPkg)
        ? paidIntroDiscount(selectedPkg, trialEligible) : null;
    const selectedDiscount = discountedFirstPeriod(selectedStudentOption) ?? selectedPaidIntro;
    // The price that renews. The disclosure and the deal line quote it, never
    // a one-off first-period discount.
    const selectedPrice = selectedPkg ? selectedDiscount?.renewal ?? selectedPkg.product.priceString : null;
    const days = trialDays ? String(trialDays) : '';
    // Prices or trial eligibility still loading: the button waits.
    const ctaWaiting = offeringsLoading && !offeringsError;

    // One button, and it says what happens: the trial when there is one, the
    // price when there isn't, "Try again" when the prices never arrived.
    const ctaLabel = offeringsError
        ? translateUiString('Try again')
        : isLifetimeSelected
            ? translateUiString('Get Lifetime — Pay Once')
            : !selectedPrice
                ? translateUiString('Get Stash Pro')
                : trialDays
                    ? fillTokens(translateUiString('Start {days}-day free trial'), { '{days}': days })
                    : selectedPaidIntro
                        ? fillTokens(translateUiString('Start for {price}'), { '{price}': selectedPaidIntro.first })
                    : selectedDiscount
                        ? translateUiString('Get the Student Plan')
                        : fillTokens(
                            translateUiString(isMonthly ? 'Subscribe for {price} a month' : 'Subscribe for {price} a year'),
                            { '{price}': selectedPrice },
                        );

    // The deal in one line under the button, then how to cancel. Nothing
    // renews on the one-time plan, so it gets no cancel line.
    const termsLine = offeringsError || !selectedPrice
        ? null
        : isLifetimeSelected
            ? translateUiString('One payment. Nothing renews.')
            : selectedDiscount
                ? fillTokens(
                    translateUiString(isMonthly
                        ? '{first} for the first month, then {price} a month.'
                        : '{first} for the first year, then {price} a year.'),
                    { '{first}': selectedDiscount.first, '{price}': selectedDiscount.renewal },
                )
            : trialDays
                ? fillTokens(
                    translateUiString(isMonthly ? 'Free for {days} days, then {price} a month.' : 'Free for {days} days, then {price} a year.'),
                    { '{days}': days, '{price}': selectedPrice },
                )
                : translateUiString(isMonthly ? 'Renews every month until you cancel.' : 'Renews every year until you cancel.');
    const cancelLine = !termsLine || isLifetimeSelected
        ? null
        : trialDays
            ? translateUiString(isAndroid ? 'Cancel any time in Google Play.' : 'Cancel any time in App Store settings.')
            : translateUiString(isAndroid
                ? 'Cancel in Google Play at least 24 hours before it renews.'
                : 'Cancel in App Store settings at least 24 hours before it renews.');

    const openStudentVerification = () => {
        onClose();
        setTimeout(() => router.push('/student-verification'), PAYWALL_DISMISS_MS);
    };

    if (redirectToAccess) return null;
    if (holdForAccess) return <AccessHoldSheet onCancel={cancelHold} />;

    return (
        <Modal
            visible={visible}
            transparent
            animationType="none"
            onRequestClose={onClose}
            statusBarTranslucent
        >
            <Animated.View style={[styles.root, { opacity: fadeAnim }]}>
                <Animated.View style={[styles.content, { transform: [{ translateY: slideAnim }] }]}>
                    {/* ── What this is, and the way out ───────────────── */}
                    <View style={[styles.header, { paddingTop: insets.top + 8 }]}>
                        <View style={styles.pill}>
                            <Text style={styles.pillText}>{translateUiString('STASH PRO')}</Text>
                        </View>
                        <Pressable
                            ph-label="paywall.close"
                            style={styles.closeBtn}
                            onPress={onClose}
                            hitSlop={12}
                            accessibilityRole="button"
                            accessibilityLabel={translateUiString('Close')}
                        >
                            <View style={styles.closeBtnBg}>
                                <X color={text.secondary} size={16} strokeWidth={2.4} />
                            </View>
                        </Pressable>
                    </View>

                    <ScrollView
                        contentContainerStyle={[
                            styles.scrollContent,
                            { paddingBottom: (bottomBarHeight || insets.bottom + 190) + 16 },
                        ]}
                        showsVerticalScrollIndicator={false}
                        bounces={false}
                    >
                        {/* ── One idea, one picture of it ─────────────────── */}
                        {reasonHeadline ? (
                            <Text style={styles.heading} accessibilityRole="header">{reasonHeadline}</Text>
                        ) : (
                            <Text style={styles.heading}>{translateUiString('Know how many days your money lasts.')}</Text>
                        )}

                        {!reasonHeadline && (
                        <View style={styles.hero}>
                            <View style={styles.heroHeader}>
                                <Text style={styles.heroLabel}>{translateUiString('Days of money left')}</Text>
                                <Text style={styles.heroCaption}>{translateUiString('Example')}</Text>
                            </View>
                            <View style={styles.heroNumberRow}>
                                <Text style={styles.heroNumber}>23</Text>
                                <Text style={styles.heroNumberUnit}>{translateUiString('of {total} days').replace('{total}', '30')}</Text>
                            </View>
                            <View style={styles.heroTrack}>
                                <View style={styles.heroFill} />
                            </View>
                        </View>
                        )}

                        {/* ── Promo-end offer (only for accounts that had free Pro).
                            They already know what Pro does, so it takes the
                            benefits' place instead of stacking under them. ── */}
                        <PromoOfferRow
                            key={openCount}
                            trigger={trigger}
                            onOpened={onClose}
                            onShown={() => setPromoShown(true)}
                            style={styles.promoRow}
                        />
                        {!promoShown && (
                            <View style={styles.benefits}>
                                {reasonBenefits.map((line) => (
                                    <View key={line} style={styles.benefitRow}>
                                        <View style={styles.benefitCheck}>
                                            <Check color={accent.light} size={13} strokeWidth={3} />
                                        </View>
                                        <Text style={styles.benefitText}>{line}</Text>
                                    </View>
                                ))}
                            </View>
                        )}

                        {/* ── Plans: one row each, the price written out ──── */}
                        {offeringsError ? (
                            <View style={styles.errorBox}>
                                <WifiOff color={text.secondary} size={22} strokeWidth={2} />
                                <Text style={styles.errorTitle}>{translateUiString("Couldn't load prices.")}</Text>
                                <Text style={styles.errorBody}>{translateUiString('Check your connection, then tap Try again.')}</Text>
                            </View>
                        ) : packages.length > 0 ? (
                            <View style={styles.plans}>
                                {[...individualPackages].sort((a, b) => planRank(a) - planRank(b)).map((p) => {
                                    const isAnnual = isAnnualPeriod(p);
                                    const studentOption = studentPricing ? playStudentOption(p) : null;
                                    const isStudent = isStudentPackage(p) || !!studentOption;
                                    const discount = discountedFirstPeriod(studentOption)
                                        ?? (!isStudent && !isAnnual && !isLifetimePackage(p) ? paidIntroDiscount(p, trialEligible) : null);
                                    const isLifetime = isLifetimePackage(p);
                                    const isSelected = selectedPkg?.product.identifier === p.product.identifier;
                                    const badge = isLifetime
                                        ? translateUiString(foundingActive ? 'Founding price' : 'Pay once')
                                        : isStudent
                                            ? translateUiString('Student')
                                            : isAnnual && savingsPercent && savingsPercent > 0
                                                ? fillTokens(translateUiString('Save {percent}%'), { '{percent}': String(savingsPercent) })
                                                : null;
                                    const perMonth = isStudent ? studentPerMonth : p.product.pricePerMonthString;
                                    const detail = discount
                                        ? fillTokens(translateUiString(isAnnual ? 'Then {price} a year' : 'Then {price} a month'), { '{price}': discount.renewal })
                                        : isLifetime
                                        ? foundingEndsLabel
                                            ? translateUiString('Founding price until {date}').replace('{date}', foundingEndsLabel)
                                            : lifetimePaybackMonths
                                                ? translateUiString('Pays for itself in {count} months').replace('{count}', String(lifetimePaybackMonths))
                                                : null
                                        : isAnnual && perMonth
                                            ? fillTokens(translateUiString('{price} a month'), { '{price}': perMonth })
                                            : null;
                                    return (
                                        <Pressable
                                            ph-label="paywall.plan-option"
                                            key={p.product.identifier}
                                            style={[styles.planRow, isSelected && styles.planRowSelected]}
                                            onPress={() => setSelectedPkg(p)}
                                            accessibilityRole="button"
                                            accessibilityState={{ selected: isSelected }}
                                        >
                                            <View style={[styles.radio, isSelected && styles.radioSelected]}>
                                                {isSelected && <Check color={accent.onAccent} size={12} strokeWidth={3.6} />}
                                            </View>
                                            <View style={styles.planMain}>
                                                <View style={styles.planLabelRow}>
                                                    <Text style={styles.planLabel}>
                                                        {translateUiString(isLifetime ? 'Lifetime' : isAnnual ? 'Yearly' : 'Monthly')}
                                                    </Text>
                                                    {badge && (
                                                        <View style={styles.badge}>
                                                            <Text style={styles.badgeText}>{badge}</Text>
                                                        </View>
                                                    )}
                                                </View>
                                                {detail && <Text style={styles.planDetail}>{detail}</Text>}
                                            </View>
                                            <View style={styles.planPriceCol}>
                                                <Text style={styles.planPrice}>
                                                    {isLifetime
                                                        ? translateUiString('{price} once').replace('{price}', p.product.priceString)
                                                        : discount?.first ?? p.product.priceString}
                                                </Text>
                                                <Text style={styles.planPeriod}>
                                                    {translateUiString(isLifetime
                                                        ? 'one-time'
                                                        : discount
                                                            ? (isAnnual ? 'first year' : 'first month')
                                                            : isAnnual ? 'a year' : 'a month')}
                                                </Text>
                                            </View>
                                        </Pressable>
                                    );
                                })}
                            </View>
                        ) : (
                            <View style={styles.plans}>
                                <View style={[styles.planRow, styles.planRowLoading]}>
                                    <ActivityIndicator color={accent.light} />
                                </View>
                            </View>
                        )}

                        {/* A verified student is never sent to verify again. */}
                        {!offeringsError && !studentEligible && (
                            <Pressable
                                ph-label="paywall.student"
                                style={styles.studentLink}
                                onPress={openStudentVerification}
                                accessibilityRole="button"
                            >
                                <Text style={styles.studentLinkText}>{translateUiString('Student? Get the student price')}</Text>
                                <ChevronRight color={accent.light} size={15} strokeWidth={2.6} />
                            </Pressable>
                        )}
                        {!offeringsError && studentPkg && (
                            <Text style={styles.studentNote}>
                                {translateUiString('Student discount requires a verified student email. Reverify each September to qualify for future discounts.')}
                            </Text>
                        )}

                        {/* ── Purchase disclosure (Apple 3.1.2), below the fold ── */}
                        {isLifetimeSelected && selectedPkg ? (
                            <View style={styles.disclosureBlock}>
                                <Text style={styles.disclosureTitle}>
                                    {translateUiString('Stash Pro — Lifetime (one-time purchase)')}
                                </Text>
                                <Text style={styles.disclosurePrice}>
                                    {translateUiString('{price} once').replace('{price}', selectedPkg.product.priceString)}
                                </Text>
                                <Text style={styles.disclosureBody}>
                                    {isAndroid
                                        ? translateUiString('Payment will be charged to your Google Play account at confirmation of purchase. This is a one-time purchase, not a subscription: it does not renew and there is nothing to cancel. Restore Purchases brings it to your other devices.')
                                        : translateUiString('Payment will be charged to your Apple ID account at confirmation of purchase. This is a one-time purchase, not a subscription: it does not renew and there is nothing to cancel. Restore Purchases brings it to your other devices.')}
                                </Text>
                            </View>
                        ) : (
                            <View style={styles.disclosureBlock}>
                                <Text style={styles.disclosureTitle}>
                                    {translateUiString(!selectedPkg
                                        ? 'Stash Pro Subscription'
                                        : isMonthly ? 'Stash Pro — Monthly Subscription' : 'Stash Pro — Annual Subscription')}
                                </Text>
                                {selectedPrice ? (
                                    <Text style={styles.disclosurePrice}>
                                        {selectedPaidIntro
                                            ? fillTokens(
                                                translateUiString('{intro} for the first month, then {price} per month'),
                                                { '{intro}': selectedPaidIntro.first, '{price}': selectedPaidIntro.renewal },
                                            )
                                            : trialDays
                                            ? fillTokens(
                                                translateUiString(isMonthly
                                                    ? '{price} per month after {days}-day free trial'
                                                    : '{price} per year after {days}-day free trial'),
                                                { '{price}': selectedPrice, '{days}': days },
                                            )
                                            : fillTokens(translateUiString(isMonthly ? '{price} per month' : '{price} per year'), { '{price}': selectedPrice })}
                                    </Text>
                                ) : null}
                                <Text style={styles.disclosureBody}>
                                    {isAndroid
                                        ? translateUiString('Payment will be charged to your Google Play account at confirmation of purchase. Subscription automatically renews unless it is cancelled at least 24 hours before the end of the current period. Your account will be charged for renewal within 24 hours prior to the end of the current period. You can manage and cancel your subscription in Google Play under Payments and subscriptions after purchase.')
                                        : translateUiString('Payment will be charged to your Apple ID account at confirmation of purchase. Subscription automatically renews unless auto-renew is turned off at least 24 hours before the end of the current period. Your account will be charged for renewal within 24 hours prior to the end of the current period. You can manage and cancel your subscription by going to your App Store account settings after purchase.')}
                                </Text>
                            </View>
                        )}
                    </ScrollView>

                    {/* ── The one action, what it costs, the legal links ── */}
                    <View
                        style={[styles.bottomBar, { paddingBottom: insets.bottom + 12 }]}
                        onLayout={(e) => setBottomBarHeight(e.nativeEvent.layout.height)}
                    >
                        <Pressable
                            ph-label="paywall.purchase"
                            onPress={offeringsError ? fetchOfferings : handleSubscribe}
                            disabled={isPurchasing || ctaWaiting}
                            style={({ pressed }) => [
                                styles.ctaButton,
                                pressed && { opacity: 0.9 },
                                isPurchasing && { opacity: 0.6 },
                            ]}
                            accessibilityRole="button"
                            accessibilityState={{ disabled: isPurchasing || ctaWaiting, busy: isPurchasing || ctaWaiting }}
                        >
                            {isPurchasing || ctaWaiting ? (
                                <ActivityIndicator color={accent.onAccent} />
                            ) : (
                                <Text style={styles.ctaText}>{ctaLabel}</Text>
                            )}
                        </Pressable>
                        {termsLine && (
                            <View style={styles.terms}>
                                <Text style={styles.termsLine}>{termsLine}</Text>
                                {cancelLine && <Text style={styles.cancelLine}>{cancelLine}</Text>}
                            </View>
                        )}

                        <View style={styles.legalRow}>
                            <Pressable ph-label="paywall.restore" onPress={handleManageSubscription} disabled={isPurchasing} hitSlop={8} accessibilityRole="button">
                                <Text style={styles.legalLink}>{translateUiString('Restore purchase')}</Text>
                            </Pressable>
                            <Text style={styles.legalDot}>·</Text>
                            <Pressable ph-label="paywall.terms" onPress={() => Linking.openURL(LEGAL_URLS.terms).catch(() => {})} hitSlop={8} accessibilityRole="link">
                                <Text style={styles.legalLink}>{translateUiString('Terms')}</Text>
                            </Pressable>
                            <Text style={styles.legalDot}>·</Text>
                            <Pressable ph-label="paywall.privacy" onPress={() => Linking.openURL(LEGAL_URLS.privacy).catch(() => {})} hitSlop={8} accessibilityRole="link">
                                <Text style={styles.legalLink}>{translateUiString('Privacy')}</Text>
                            </Pressable>
                        </View>
                    </View>
                </Animated.View>
            </Animated.View>
        </Modal>
    );
}

// ─── Styles ──────────────────────────────────────────────────────────────────

const styles = StyleSheet.create({
    root: {
        flex: 1,
        backgroundColor: surface.screen,
    },
    content: {
        flex: 1,
    },

    // Header: what this is (left), the way out (right)
    header: {
        flexDirection: 'row',
        alignItems: 'center',
        justifyContent: 'space-between',
        paddingHorizontal: 24,
    },
    pill: {
        paddingHorizontal: 10,
        paddingVertical: 5,
        backgroundColor: accent.washStrong,
        borderRadius: 999,
    },
    pillText: {
        fontSize: 11,
        fontWeight: '700',
        color: accent.light,
        fontFamily: 'Inter_700Bold',
        letterSpacing: 1.2,
    },
    closeBtn: {
        width: 44,
        height: 44,
        marginRight: -6,
        alignItems: 'center',
        justifyContent: 'center',
    },
    closeBtnBg: {
        width: 32,
        height: 32,
        borderRadius: 16,
        backgroundColor: surface.track,
        alignItems: 'center',
        justifyContent: 'center',
    },

    // Scroll
    scrollContent: {
        alignItems: 'stretch',
        paddingHorizontal: 24,
        paddingTop: 12,
    },
    heading: {
        fontSize: 28,
        lineHeight: 34,
        fontWeight: '700',
        color: text.primary,
        fontFamily: 'Inter_700Bold',
        letterSpacing: -0.4,
    },

    // Hero: the runway card Pro puts on the home screen
    hero: {
        marginTop: 18,
        paddingTop: 16,
        paddingBottom: 18,
        paddingHorizontal: 18,
        backgroundColor: surface.card,
        borderRadius: radius.panel,
        borderWidth: 1,
        borderColor: border.hairline,
        gap: 8,
    },
    heroHeader: {
        flexDirection: 'row',
        justifyContent: 'space-between',
        alignItems: 'center',
    },
    heroLabel: {
        fontSize: 13,
        fontWeight: '600',
        color: text.secondary,
        fontFamily: 'Inter_600SemiBold',
    },
    heroCaption: {
        fontSize: 11,
        fontWeight: '600',
        color: text.muted,
        fontFamily: 'Inter_600SemiBold',
    },
    heroNumberRow: {
        flexDirection: 'row',
        alignItems: 'baseline',
        gap: 8,
    },
    heroNumber: {
        fontSize: 44,
        lineHeight: 50,
        fontWeight: '700',
        color: text.primary,
        fontFamily: 'Inter_700Bold',
        letterSpacing: -1,
    },
    heroNumberUnit: {
        fontSize: 17,
        fontWeight: '600',
        color: text.secondary,
        fontFamily: 'Inter_600SemiBold',
    },
    heroTrack: {
        height: 6,
        borderRadius: 3,
        backgroundColor: surface.track,
        overflow: 'hidden',
    },
    heroFill: {
        width: '77%',
        height: 6,
        borderRadius: 3,
        backgroundColor: accent.base,
    },

    promoRow: {
        marginTop: 20,
        marginBottom: 0,
    },

    // Benefits
    benefits: {
        marginTop: 20,
        gap: 12,
    },
    benefitRow: {
        flexDirection: 'row',
        alignItems: 'center',
        gap: 12,
    },
    benefitCheck: {
        width: 22,
        height: 22,
        borderRadius: 11,
        backgroundColor: accent.washStrong,
        alignItems: 'center',
        justifyContent: 'center',
    },
    benefitText: {
        flex: 1,
        fontSize: 15,
        fontWeight: '500',
        color: text.day,
        fontFamily: 'Inter_500Medium',
    },

    // Plans
    plans: {
        marginTop: 24,
        gap: 10,
    },
    planRow: {
        minHeight: 64,
        flexDirection: 'row',
        alignItems: 'center',
        gap: 14,
        paddingHorizontal: 16,
        paddingVertical: 10,
        borderRadius: radius.control,
        borderWidth: 1.5,
        borderColor: surface.track,
        backgroundColor: surface.subtle,
    },
    planRowSelected: {
        borderColor: accent.base,
        backgroundColor: accent.wash,
    },
    planRowLoading: {
        justifyContent: 'center',
    },
    radio: {
        width: 22,
        height: 22,
        borderRadius: 11,
        borderWidth: 2,
        borderColor: text.muted,
        alignItems: 'center',
        justifyContent: 'center',
    },
    radioSelected: {
        borderColor: accent.base,
        backgroundColor: accent.base,
    },
    planMain: {
        flex: 1,
        gap: 3,
    },
    planLabelRow: {
        flexDirection: 'row',
        alignItems: 'center',
        flexWrap: 'wrap',
        gap: 8,
    },
    planLabel: {
        fontSize: 16,
        fontWeight: '600',
        color: text.primary,
        fontFamily: 'Inter_600SemiBold',
    },
    badge: {
        paddingHorizontal: 8,
        paddingVertical: 2,
        borderRadius: 999,
        backgroundColor: accent.base,
    },
    badgeText: {
        fontSize: 11,
        fontWeight: '700',
        color: accent.onAccent,
        fontFamily: 'Inter_700Bold',
    },
    planDetail: {
        fontSize: 13,
        color: text.secondary,
        fontFamily: 'Inter_400Regular',
    },
    planPriceCol: {
        alignItems: 'flex-end',
        gap: 2,
    },
    planPrice: {
        fontSize: 17,
        fontWeight: '700',
        color: text.primary,
        fontFamily: 'Inter_700Bold',
    },
    planPeriod: {
        fontSize: 12,
        color: text.secondary,
        fontFamily: 'Inter_400Regular',
    },

    // Prices didn't load
    errorBox: {
        marginTop: 24,
        minHeight: 138,
        paddingHorizontal: 24,
        paddingVertical: 20,
        borderRadius: radius.control,
        borderWidth: 1,
        borderColor: surface.track,
        backgroundColor: surface.subtle,
        alignItems: 'center',
        justifyContent: 'center',
        gap: 6,
    },
    errorTitle: {
        marginTop: 4,
        fontSize: 15,
        fontWeight: '600',
        color: text.primary,
        fontFamily: 'Inter_600SemiBold',
        textAlign: 'center',
    },
    errorBody: {
        fontSize: 13,
        color: text.secondary,
        fontFamily: 'Inter_400Regular',
        textAlign: 'center',
    },

    // Student
    studentLink: {
        marginTop: 4,
        minHeight: 44,
        flexDirection: 'row',
        alignItems: 'center',
        justifyContent: 'center',
        gap: 4,
    },
    studentLinkText: {
        fontSize: 14,
        fontWeight: '600',
        color: accent.light,
        fontFamily: 'Inter_600SemiBold',
    },

    studentNote: {
        fontSize: 12,
        lineHeight: 17,
        color: text.muted,
        fontFamily: 'Inter_400Regular',
        textAlign: 'center',
    },

    // Disclosure (below the fold)
    disclosureBlock: {
        alignSelf: 'stretch',
        marginTop: 20,
        paddingHorizontal: 4,
    },
    disclosureTitle: {
        fontSize: 13,
        fontWeight: '700',
        color: text.day,
        fontFamily: 'Inter_700Bold',
        textAlign: 'center',
        marginBottom: 4,
    },
    disclosurePrice: {
        fontSize: 12,
        color: text.secondary,
        fontFamily: 'Inter_600SemiBold',
        fontWeight: '600',
        textAlign: 'center',
        marginBottom: 8,
    },
    disclosureBody: {
        fontSize: 11,
        color: text.muted,
        fontFamily: 'Inter_400Regular',
        textAlign: 'center',
        lineHeight: 16,
    },

    // Bottom bar
    bottomBar: {
        position: 'absolute',
        bottom: 0,
        left: 0,
        right: 0,
        paddingHorizontal: 24,
        paddingTop: 12,
        backgroundColor: surface.screen,
        borderTopWidth: 1,
        borderTopColor: border.hairline,
    },
    ctaButton: {
        minHeight: control.height,
        paddingVertical: 12,
        paddingHorizontal: 16,
        borderRadius: radius.control,
        backgroundColor: accent.base,
        alignItems: 'center',
        justifyContent: 'center',
    },
    ctaText: {
        textAlign: 'center',
        fontSize: 17,
        fontWeight: '700',
        color: accent.onAccent,
        fontFamily: 'Inter_700Bold',
        letterSpacing: 0.2,
    },
    terms: {
        marginTop: 10,
        gap: 3,
    },
    termsLine: {
        fontSize: 14,
        fontWeight: '600',
        color: text.day,
        fontFamily: 'Inter_600SemiBold',
        textAlign: 'center',
    },
    cancelLine: {
        fontSize: 12,
        lineHeight: 17,
        color: text.secondary,
        fontFamily: 'Inter_400Regular',
        textAlign: 'center',
    },

    // Legal
    legalRow: {
        flexDirection: 'row',
        alignItems: 'center',
        justifyContent: 'center',
        marginTop: 10,
        gap: 8,
    },
    legalLink: {
        fontSize: 12,
        color: text.muted,
        fontFamily: 'Inter_400Regular',
    },
    legalDot: {
        fontSize: 12,
        color: text.weekday,
    },
});

/** The "Checking your free Pro…" sheet shown while the paywall waits on the pilot answer. */
const holdStyles = StyleSheet.create({
    scrim: { backgroundColor: 'rgba(3,7,14,0.6)' },
    center: { flex: 1, alignItems: 'center', justifyContent: 'center', paddingHorizontal: 32 },
    card: {
        flexDirection: 'row',
        alignItems: 'center',
        gap: 12,
        paddingVertical: 16,
        paddingHorizontal: 20,
        backgroundColor: surface.card,
        borderRadius: radius.panel,
        borderWidth: 1,
        borderColor: border.hairline,
    },
    label: {
        flexShrink: 1,
        fontSize: 15,
        lineHeight: 21,
        fontWeight: '600',
        color: text.primary,
        fontFamily: 'Inter_600SemiBold',
    },
});
