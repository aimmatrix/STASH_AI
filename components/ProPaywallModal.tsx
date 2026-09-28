import { router, usePathname } from 'expo-router';
import { getStudentStatus } from '../lib/studentVerification';
import { LinearGradient } from 'expo-linear-gradient';
import { Check, X } from 'lucide-react-native';
import React, { useEffect, useRef, useState } from 'react';
import { ActivityIndicator, Alert, Animated, Linking, Modal, Platform, ScrollView, StyleSheet, View } from 'react-native';
import { Pressable } from './Pressable';
import { Text } from './Text';
import { PACKAGE_TYPE, PurchasesPackage } from 'react-native-purchases';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { getCurrentOffering, isExpoGo, isFamilyPackage, isLifetimePackage, playStudentOption, purchasePackage, restorePurchases, studentOptionPriceString } from '../lib/subscription';
import { Analytics, type ProPlan } from '../lib/analytics';
import { scheduleTrialEndingReminder } from '../lib/notificationService';
import { LEGAL_URLS } from '../constants/Legal';
import { translateUiString } from '../lib/i18n/translationStore';
import { accent, border, surface } from '../constants/designTokens';
import { emitProWelcome } from '../lib/proWelcome';
import { eligibleTrialProducts, freeTrialDays } from '../lib/trialEligibility';

// ─── Student plan detection ──────────────────────────────────────────────────
// The student annual is an OPTIONAL extra product on the same offering, added
// in App Store Connect / RevenueCat. Mirrors the FAMILY_PRODUCT_MARKER pattern
// in lib/subscription.ts: substring-based, null-safe, and a complete no-op when
// no such product is configured.

/** Substring that marks a Student product/package id (e.g. `stash_ai_student_annual`). */
const STUDENT_PRODUCT_MARKER = 'student';

/** True when a RevenueCat package is the Student plan. Never throws. */
/**
 * Yearly-period check that also covers RevenueCat CUSTOM packages (the
 * normal way an extra product such as the student annual is added to an
 * existing offering): `packageType` is 'CUSTOM' there, so fall back to the
 * store product's ISO-8601 subscription period ("P1Y").
 */
function isAnnualPeriod(pkg: PurchasesPackage | null | undefined): boolean {
    if (!pkg) return false;
    if (pkg.packageType === PACKAGE_TYPE.ANNUAL) return true;
    const period = (pkg.product as { subscriptionPeriod?: string | null }).subscriptionPeriod ?? '';
    return /^P\d+Y$/i.test(period);
}

function isStudentPackage(pkg: PurchasesPackage | null | undefined): boolean {
    if (!pkg) return false;
    const ids = [pkg.product?.identifier, pkg.identifier];
    return ids.some(v => typeof v === 'string' && v.toLowerCase().includes(STUDENT_PRODUCT_MARKER));
}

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

// ─── Route pattern (privacy) ─────────────────────────────────────────────────
// Mirrors the privacy rule in lib/analytics.ts `screen()`: route param VALUES
// never leave the device, only shapes. A raw pathname like "/goals/3f2c…-uuid"
// or "/shopping-lists/482" would ship a real id as if it were a route name, so
// any segment that looks like a UUID or is purely numeric is replaced with the
// stable placeholder ":id" before the pathname is sent as `paywallViewed.route`.

const UUID_SEGMENT_RE = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
const NUMERIC_SEGMENT_RE = /^\d+$/;

/**
 * Turns a pathname into a privacy-safe route pattern: every path segment that
 * is a UUID or all-digits (a record id) becomes ":id"; everything else
 * (screen names, static segments) passes through unchanged. Pure and total —
 * never throws, and null/undefined/empty input yields undefined so callers can
 * omit the prop entirely rather than send an empty string.
 */
export function routePatternFrom(pathname: string | null | undefined): string | undefined {
    if (!pathname) return undefined;
    const pattern = pathname
        .split('/')
        .map(segment => (UUID_SEGMENT_RE.test(segment) || NUMERIC_SEGMENT_RE.test(segment) ? ':id' : segment))
        .join('/');
    return pattern || undefined;
}

// ─── Component ───────────────────────────────────────────────────────────────

/**
 * Long enough for this modal's dismiss animation to finish before the Pro
 * welcome celebration presents. Two RN Modals transitioning at once loses the
 * incoming presentation on iOS.
 */
const PAYWALL_DISMISS_MS = 420;

interface ProPaywallModalProps {
    visible: boolean;
    onClose: () => void;
    onSubscribe?: () => void | Promise<void>;
    /**
     * What surfaced the paywall (e.g. 'atlas_limit', 'value_moment', 'upgrade').
     * Logged on paywall_viewed + conversion events for funnel attribution.
     */
    trigger?: string;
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
    const offeringLoadRef = useRef(0);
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

    const fireViewedOnce = (
        arm: string | null,
        hasStudentPackage = false,
        defaultPackage: DefaultPackageKind = 'other',
    ) => {
        if (viewedRef.current) return;
        viewedRef.current = true;
        Analytics.paywallViewed({
            trigger,
            route: routePatternFrom(pathnameRef.current),
            arm: arm ?? undefined,
            has_student_package: hasStudentPackage,
            default_package: defaultPackage,
        });
    };

    const fetchOfferings = () => {
        if (isExpoGo) return;
        const load = ++offeringLoadRef.current;
        setTrialEligible(new Set());
        setOfferingsError(false);
        Promise.all([getCurrentOffering(), getStudentStatus().catch(() => null)]).then(([offering, student]) => {
            if (load !== offeringLoadRef.current) return;
            if (!offering) {
                setOfferingsError(true);
                fireViewedOnce(null);
                return;
            }
            armRef.current = offering.identifier;
            const mayUseStudentPricing = student?.eligible === true && student.pricingEnabled === true;
            setStudentPricing(mayUseStudentPricing);
            const pkgs = offering.availablePackages.filter(p => !isStudentPackage(p) || mayUseStudentPricing);
            setPackages(pkgs);
            void eligibleTrialProducts(pkgs).then(eligible => {
                if (load === offeringLoadRef.current) setTrialEligible(eligible);
            });
            // The Family plan is never the default — it must be chosen
            // deliberately — so the default is picked from the INDIVIDUAL
            // packages only. With no Family product configured this filter is a
            // no-op and the selection is byte-for-byte the previous behaviour.
            const individual = pkgs.filter(p => !isFamilyPackage(p));
            setFoundingEndsAt(foundingDeadlineFrom(offering.metadata));
            // The student plan is never the default either (decision
            // 2026-09-05): it is a real discount for students to pick, not a
            // 40% cut handed to every buyer, and nothing verifies eligibility.
            // Among the rest, LIFETIME first (decision 2026-09-07 — it is the
            // headline offer and the only one with a founding price), then
            // annual: RevenueCat's 2026 benchmarks put yearly renewal at
            // roughly 2x monthly, so the recurring fallback is best-value-first.
            const regular = individual.filter(p => !isStudentPackage(p) && !isLifetimePackage(p));
            const defaultPkg =
                individual.find(isLifetimePackage)
                ?? regular.find(isAnnualPeriod)
                ?? regular.find(p => p.packageType === PACKAGE_TYPE.MONTHLY)
                ?? regular[0]
                ?? individual[0]
                ?? pkgs[0]
                ?? null;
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
            fireViewedOnce(null);
        });
    };

    useEffect(() => {
        if (visible) {
            viewedRef.current = false;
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
            setIsPurchasing(false);
        }
        return () => { offeringLoadRef.current += 1; };
    // eslint-disable-next-line react-hooks/exhaustive-deps
    }, [visible]);

    // Animations
    const fadeAnim = useRef(new Animated.Value(0)).current;
    const slideAnim = useRef(new Animated.Value(40)).current;

    useEffect(() => {
        if (visible) {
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
    }, [visible]);

    // ── Family plan partition ────────────────────────────────────────────────
    // The Family plan is an OPTIONAL extra product on the same offering. It must
    // never leak into the individual monthly/annual maths (savings %, welcome
    // offer, default selection) — a £9.99 family monthly would wreck the "save
    // X% yearly" figure. When RevenueCat has no family product configured (the
    // expected state until the dashboard is set up) `familyPackages` is empty,
    // `individualPackages === packages`, and every code path below behaves
    // exactly as it did before this partition existed.
    const familyPackages = packages.filter(isFamilyPackage);
    const individualPackages = packages.filter(p => !isFamilyPackage(p));
    const familyPkg = familyPackages[0] ?? null;
    const isFamilySelected = !!selectedPkg && isFamilyPackage(selectedPkg);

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
    const isStudentSelected = !!selectedPkg && isStudentPackage(selectedPkg);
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
            // The fallback must stay partitioned like every other package read:
            // `selectedPkg` is null only when the offering hasn't resolved, and
            // an unfiltered [0] could hand the Family plan to someone who tapped
            // Subscribe on an individual card — a real charge at the wrong price.
            const pool = packages.length > 0
                ? packages
                : ((await getCurrentOffering())?.availablePackages ?? []).filter(p => !isStudentPackage(p));
            const activePkg = selectedPkg ?? pool.find(p => !isFamilyPackage(p)) ?? pool[0] ?? null;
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
                Analytics.subscriptionStarted({
                    product_id: activePkg.product.identifier,
                    price: activePkg.product.price,
                    currency: activePkg.product.currencyCode,
                    arm,
                    trigger,
                    trial_length: purchasedTrialDays,
                    plan,
                });
                // A non-consumable can never carry an introPrice, so the guard
                // below already excludes Lifetime — it is spelled out anyway so
                // a future store misconfiguration cannot schedule a
                // "your trial ends" push for a purchase that never expires.
                if (plan !== 'lifetime' && purchasedTrialDays) {
                    Analytics.freeTrialStarted({ arm, trigger, trial_length: purchasedTrialDays });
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
            } else if (result.error) {
                Alert.alert('Purchase failed', result.error);
            }
        } catch (e: any) {
            Alert.alert('Error', e.message || 'Something went wrong.');
        } finally {
            setIsPurchasing(false);
        }
    };

    const handleManageSubscription = async () => {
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
            setIsPurchasing(false);
        }
    };

    const isMonthly = !!selectedPkg && !isAnnualPeriod(selectedPkg) && !isLifetimeSelected;
    const trialDays = isLifetimeSelected ? null : freeTrialDays(selectedPkg, trialEligible);
    const ctaLabel = isLifetimeSelected
        ? translateUiString('Get Lifetime — Pay Once')
        : isFamilySelected
        ? (trialDays ? `Start ${trialDays}-Day Free Trial` : 'Get the Family Plan')
        : isStudentSelected
        ? (trialDays ? `Start ${trialDays}-Day Free Trial` : translateUiString('Get the Student Plan'))
        : isMonthly
            ? (trialDays ? `Start ${trialDays}-Day Free Trial` : 'Subscribe Monthly')
            : 'Get Annual — Best Value';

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
                    {/* ── Close button ───────────────────────────────── */}
                    <Pressable
                        style={[styles.closeBtn, { top: insets.top + 12 }]}
                        onPress={onClose}
                        hitSlop={16}
                     accessibilityRole="button" accessibilityLabel="Close paywall">
                        <View style={styles.closeBtnBg}>
                            <X color="#999" size={20} />
                        </View>
                    </Pressable>

                    <ScrollView
                        contentContainerStyle={[
                            styles.scrollContent,
                            { paddingTop: insets.top + 60, paddingBottom: insets.bottom + 150 },
                        ]}
                        showsVerticalScrollIndicator={false}
                        bounces={false}
                    >
                        {/* ── One idea: days of money left ─────────────── */}
                        <View style={styles.pill}>
                            <Text style={styles.pillText}>{translateUiString('STASH PRO')}</Text>
                        </View>
                        <Text style={styles.heading}>{translateUiString('Know how many days your money lasts.')}</Text>
                        <Text style={styles.subtitle}>{translateUiString('Every morning: what is safe to spend today, and how many days you have left.')}</Text>

                        {/* ── One visual: the runway card Pro puts on the home screen ── */}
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

                        {/* ── Three benefits, no more ─────────────────── */}
                        <View style={styles.benefits}>
                            {[
                                translateUiString('Your bank statement, scored pillar by pillar'),
                                translateUiString('Unlimited Atlas: ask anything about your money'),
                                translateUiString('Runway history and where the money went'),
                            ].map((line) => (
                                <View key={line} style={styles.benefitRow}>
                                    <View style={styles.benefitCheck}>
                                        <Check color={accent.light} size={13} strokeWidth={3} />
                                    </View>
                                    <Text style={styles.benefitText}>{line}</Text>
                                </View>
                            ))}
                        </View>

                        {/* ── Plan selector ──────────────────────────────── */}
                        {offeringsError ? (
                            <View style={styles.errorBox}>
                                <Text style={styles.errorText}>Couldn't load subscription plans. Check your connection and try again.</Text>
                                <Pressable style={styles.retryButton} onPress={fetchOfferings}>
                                    <Text style={styles.retryText}>Retry</Text>
                                </Pressable>
                            </View>
                        ) : packages.length > 0 ? (
                            <View style={styles.planRow}>
                                {individualPackages.map((p) => {
                                    const isAnnual = isAnnualPeriod(p);
                                    const studentOption = studentPricing ? playStudentOption(p) : null;
                                    const studentOptionPrice = studentOptionPriceString(studentOption);
                                    const isStudent = isStudentPackage(p) || !!studentOption;
                                    const isLifetime = isLifetimePackage(p);
                                    const isSelected = selectedPkg?.product.identifier === p.product.identifier;
                                    const pkgTrialDays = isLifetime ? null : freeTrialDays(p, trialEligible);
                                    return (
                                        <Pressable
                                            key={p.product.identifier}
                                            style={[styles.planCard, isSelected && styles.planCardSelected]}
                                            onPress={() => setSelectedPkg(p)}
                                            accessibilityRole="button"
                                            accessibilityState={{ selected: isSelected }}
                                        >
                                            {isSelected && (
                                                <View style={styles.planTick}>
                                                    <Check color={accent.onAccent} size={11} strokeWidth={3.5} />
                                                </View>
                                            )}
                                            {isLifetime ? (
                                                <View style={styles.savingsBadge}>
                                                    <Text style={styles.savingsBadgeText}>
                                                        {foundingActive ? translateUiString('Founding price') : translateUiString('Pay once')}
                                                    </Text>
                                                </View>
                                            ) : isStudent ? (
                                                <View style={styles.savingsBadge}>
                                                    <Text style={styles.savingsBadgeText}>{translateUiString('Student')}</Text>
                                                </View>
                                            ) : isAnnual && savingsPercent && savingsPercent > 0 ? (
                                                <View style={styles.savingsBadge}>
                                                    <Text style={styles.savingsBadgeText}>Save {savingsPercent}%</Text>
                                                </View>
                                            ) : null}
                                            <Text style={[styles.planLabel, isSelected && styles.planLabelSelected]}>
                                                {isLifetime ? translateUiString('Lifetime') : isAnnual ? 'Yearly' : 'Monthly'}
                                            </Text>
                                            <Text style={[styles.planPrice, isSelected && styles.planPriceSelected]}>
                                                {isLifetime
                                                    ? translateUiString('{price} once').replace('{price}', p.product.priceString)
                                                    : studentOptionPrice ?? p.product.priceString}
                                            </Text>
                                            <Text style={styles.planPeriod}>
                                                {isLifetime ? translateUiString('one-time') : isAnnual ? '/ year' : '/ month'}
                                            </Text>
                                            {isLifetime && foundingEndsLabel && (
                                                <Text style={styles.planTrial}>
                                                    {translateUiString('Founding price until {date}').replace('{date}', foundingEndsLabel)}
                                                </Text>
                                            )}
                                            {isLifetime && lifetimePaybackMonths && (
                                                <Text style={styles.planTrial}>
                                                    {translateUiString('Pays for itself in {count} months').replace('{count}', String(lifetimePaybackMonths))}
                                                </Text>
                                            )}
                                            {isStudent && isAnnualPeriod(p) && studentPerMonth && (
                                                <Text style={styles.planTrial}>
                                                    {translateUiString('≈ {price} / month').replace('{price}', studentPerMonth)}
                                                </Text>
                                            )}
                                            {!isLifetime && pkgTrialDays && (
                                                <Text style={styles.planTrial}>{pkgTrialDays}-day free trial</Text>
                                            )}
                                        </Pressable>
                                    );
                                })}
                            </View>
                        ) : (
                            <View style={styles.planRow}>
                                <View style={[styles.planCard, styles.planCardSelected, { flex: 1 }]}>
                                    <Text style={styles.planLabel}>Loading plans...</Text>
                                </View>
                            </View>
                        )}

                        {/* One line for the selected one-time plan, under the row so a
                            four-plan row never has to fit it inside a card. */}
                        {!offeringsError && isLifetimeSelected && (
                            <Text style={styles.planNote}>{translateUiString('Pay once. Yours for good.')}</Text>
                        )}

                        <Pressable accessibilityRole="button" onPress={() => {
                            onClose();
                            setTimeout(() => router.push('/student-verification'), PAYWALL_DISMISS_MS);
                        }} style={{ paddingVertical: 14 }}>
                            <Text style={{ color: '#10B981', textAlign: 'center' }}>Verify or renew your student discount</Text>
                        </Pressable>
                        {/* ── Student eligibility note (only when a student product exists) ── */}
                        {!offeringsError && studentPkg && (
                            <View style={styles.cancelRow}>
                                <Text style={styles.cancelText}>
                                    {translateUiString('Student discount requires a verified student email. Reverify each September to qualify for future discounts.')}
                                </Text>
                            </View>
                        )}

                        {/* ── Family plan (only when RevenueCat serves one) ── */}
                        {!offeringsError && familyPkg && (
                            <View style={styles.familyRow}>
                                <Pressable
                                    style={[
                                        styles.planCard,
                                        styles.familyCard,
                                        isFamilySelected && styles.planCardSelected,
                                    ]}
                                    onPress={() => setSelectedPkg(familyPkg)}
                                    accessibilityRole="button"
                                    accessibilityLabel="Select the Family plan"
                                >
                                    <Text style={[styles.planLabel, isFamilySelected && styles.planLabelSelected]}>
                                        Family
                                    </Text>
                                    <Text style={[styles.planPrice, isFamilySelected && styles.planPriceSelected]}>
                                        {familyPkg.product.priceString}
                                    </Text>
                                    <Text style={styles.planPeriod}>
                                        {familyPkg.packageType === PACKAGE_TYPE.ANNUAL ? '/ year' : '/ month'}
                                    </Text>
                                    <Text style={styles.familyBlurb}>You + 2 family members get Pro</Text>
                                </Pressable>
                            </View>
                        )}

                        {/* ── Purchase disclosure (Apple 3.1.2) ──────────── */}
                        {isLifetimeSelected && selectedPkg ? (
                            <View style={styles.disclosureBlock}>
                                <Text style={styles.disclosureTitle}>
                                    {translateUiString('Stash Pro — Lifetime (one-time purchase)')}
                                </Text>
                                <Text style={styles.disclosurePrice}>
                                    {translateUiString('{price} once').replace('{price}', selectedPkg.product.priceString)}
                                </Text>
                                <Text style={styles.disclosureBody}>
                                    {Platform.OS === 'android'
                                        ? translateUiString('Payment will be charged to your Google Play account at confirmation of purchase. This is a one-time purchase, not a subscription: it does not renew and there is nothing to cancel. Restore Purchases brings it to your other devices.')
                                        : translateUiString('Payment will be charged to your Apple ID account at confirmation of purchase. This is a one-time purchase, not a subscription: it does not renew and there is nothing to cancel. Restore Purchases brings it to your other devices.')}
                                </Text>
                            </View>
                        ) : (
                            <View style={styles.disclosureBlock}>
                                <Text style={styles.disclosureTitle}>
                                    {selectedPkg
                                        ? `${isFamilySelected ? 'Stash Pro Family' : 'Stash Pro'} — ${isMonthly ? 'Monthly' : 'Annual'} Subscription`
                                        : 'Stash Pro Subscription'}
                                </Text>
                                {selectedPkg ? (
                                    <Text style={styles.disclosurePrice}>
                                        {`${selectedPkg.product.priceString} per ${isMonthly ? 'month' : 'year'}`}
                                        {trialDays ? ` after ${trialDays}-day free trial` : ''}
                                    </Text>
                                ) : null}
                                <Text style={styles.disclosureBody}>
                                    {Platform.OS === 'android'
                                        ? translateUiString('Payment will be charged to your Google Play account at confirmation of purchase. Subscription automatically renews unless it is cancelled at least 24 hours before the end of the current period. Your account will be charged for renewal within 24 hours prior to the end of the current period. You can manage and cancel your subscription in Google Play under Payments and subscriptions after purchase.')
                                        : translateUiString('Payment will be charged to your Apple ID account at confirmation of purchase. Subscription automatically renews unless auto-renew is turned off at least 24 hours before the end of the current period. Your account will be charged for renewal within 24 hours prior to the end of the current period. You can manage and cancel your subscription by going to your App Store account settings after purchase.')}
                                </Text>
                            </View>
                        )}
                    </ScrollView>

                    {/* ── Floating CTA + Legal ──────────────────────── */}
                    <View style={[styles.bottomBar, { paddingBottom: insets.bottom + 16 }]}>
                        <Pressable
                            onPress={handleSubscribe}
                            disabled={isPurchasing}
                            style={({ pressed }) => [
                                pressed && { opacity: 0.9 },
                                isPurchasing && { opacity: 0.6 },
                            ]}
                        >
                            <LinearGradient
                                colors={[accent.light, accent.base]}
                                start={{ x: 0, y: 0 }}
                                end={{ x: 0, y: 1 }}
                                style={styles.ctaButton}
                            >
                                {isPurchasing ? (
                                    <ActivityIndicator color={accent.onAccent} />
                                ) : (
                                    <Text style={styles.ctaText}>{ctaLabel}</Text>
                                )}
                            </LinearGradient>
                        </Pressable>
                        {/* Nothing renews on the one-time plan, so "cancel anytime"
                            would be describing a subscription the buyer isn't taking. */}
                        <Text style={styles.underCta}>
                            {isLifetimeSelected
                                ? translateUiString('One payment. Nothing renews.')
                                : 'Cancel anytime · No commitment'}
                        </Text>

                        <View style={styles.legalRow}>
                            <Pressable onPress={handleManageSubscription} disabled={isPurchasing}>
                                <Text style={styles.legalLink}>Restore Purchase</Text>
                            </Pressable>
                            <Text style={styles.legalDot}>·</Text>
                            <Pressable onPress={() => Linking.openURL(LEGAL_URLS.terms)}>
                                <Text style={styles.legalLink}>Terms of Service</Text>
                            </Pressable>
                            <Text style={styles.legalDot}>·</Text>
                            <Pressable onPress={() => Linking.openURL(LEGAL_URLS.privacy)}>
                                <Text style={styles.legalLink}>Privacy Policy</Text>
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

    // Close
    closeBtn: {
        position: 'absolute',
        right: 16,
        zIndex: 20,
    },
    closeBtnBg: {
        width: 36,
        height: 36,
        borderRadius: 18,
        backgroundColor: surface.subtle,
        alignItems: 'center',
        justifyContent: 'center',
    },

    // Scroll
    scrollContent: {
        alignItems: 'stretch',
        paddingHorizontal: 24,
    },

    // Header
    pill: {
        alignSelf: 'flex-start',
        backgroundColor: accent.washStrong,
        borderWidth: 1,
        borderColor: border.accentStrong,
        borderRadius: 999,
        paddingVertical: 5,
        paddingHorizontal: 10,
        marginBottom: 14,
    },
    pillText: {
        fontSize: 11,
        fontWeight: '700',
        color: accent.light,
        fontFamily: 'Inter_700Bold',
        letterSpacing: 1.2,
    },
    heading: {
        fontSize: 30,
        lineHeight: 34,
        fontWeight: '800',
        color: '#FFFFFF',
        fontFamily: 'Inter_700Bold',
        letterSpacing: -0.4,
        textAlign: 'left',
        marginBottom: 8,
    },
    subtitle: {
        fontSize: 15,
        lineHeight: 21,
        color: '#9CA3AF',
        fontFamily: 'Inter_400Regular',
        textAlign: 'left',
        marginBottom: 18,
    },
    // Hero: the runway card
    hero: {
        backgroundColor: surface.card,
        borderWidth: 1,
        borderColor: border.hairline,
        borderRadius: 20,
        paddingTop: 16,
        paddingBottom: 14,
        paddingHorizontal: 18,
        marginBottom: 18,
    },
    heroLabel: {
        fontSize: 12,
        fontWeight: '600',
        color: '#9CA3AF',
        fontFamily: 'Inter_600SemiBold',
        letterSpacing: 0.3,
    },
    heroNumberRow: {
        flexDirection: 'row',
        alignItems: 'baseline',
        gap: 6,
        marginTop: 2,
    },
    heroNumber: {
        fontSize: 44,
        lineHeight: 50,
        fontWeight: '800',
        color: '#FFFFFF',
        fontFamily: 'Inter_700Bold',
        letterSpacing: -1,
    },
    heroNumberUnit: {
        fontSize: 18,
        fontWeight: '600',
        color: '#9CA3AF',
        fontFamily: 'Inter_600SemiBold',
    },
    heroTrack: {
        height: 6,
        borderRadius: 3,
        backgroundColor: surface.track,
        overflow: 'hidden',
        marginTop: 10,
    },
    heroFill: {
        width: '77%', // 23 of 30, the figure above it
        height: 6,
        borderRadius: 3,
        backgroundColor: accent.base,
    },
    heroHeader: {
        flexDirection: 'row',
        alignItems: 'center',
        justifyContent: 'space-between',
        gap: 8,
    },
    heroCaption: {
        fontSize: 11,
        color: '#9CA3AF',
        fontFamily: 'Inter_600SemiBold',
        fontWeight: '600',
        letterSpacing: 0.3,
    },
    // Benefits
    benefits: {
        gap: 11,
        marginBottom: 22,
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
        lineHeight: 20,
        color: '#E5E7EB',
        fontFamily: 'Inter_600SemiBold',
        fontWeight: '600',
        textAlign: 'left',
    },
    // Plan selector
    planRow: {
        flexDirection: 'row',
        alignSelf: 'stretch',
        gap: 12,
        marginBottom: 12,
    },
    planCard: {
        flex: 1,
        backgroundColor: surface.subtle,
        borderWidth: 1.5,
        borderColor: 'rgba(148,163,184,0.12)',
        borderRadius: 18,
        paddingTop: 22,
        paddingBottom: 16,
        paddingHorizontal: 12,
        alignItems: 'center',
        gap: 3,
        overflow: 'visible',
    },
    planCardSelected: {
        borderColor: accent.base,
        backgroundColor: accent.wash,
    },
    planTick: {
        position: 'absolute',
        top: 10,
        right: 10,
        width: 18,
        height: 18,
        borderRadius: 9,
        backgroundColor: accent.base,
        alignItems: 'center',
        justifyContent: 'center',
    },
    planNote: {
        fontSize: 12,
        color: accent.light,
        fontFamily: 'Inter_600SemiBold',
        fontWeight: '600',
        textAlign: 'center',
        marginTop: 2,
        marginBottom: 8,
    },
    savingsBadge: {
        position: 'absolute',
        top: -12,
        backgroundColor: accent.base,
        borderRadius: 20,
        paddingHorizontal: 10,
        paddingVertical: 3,
    },
    savingsBadgeText: {
        fontSize: 11,
        fontWeight: '800',
        color: accent.onAccent,
        fontFamily: 'Inter_700Bold',
    },
    planLabel: {
        fontSize: 13,
        fontWeight: '600',
        color: '#6B7280',
        fontFamily: 'Inter_600SemiBold',
        textTransform: 'uppercase',
        letterSpacing: 0.5,
    },
    planLabelSelected: {
        color: accent.light,
    },
    planPrice: {
        fontSize: 26,
        fontWeight: '800',
        color: '#FFFFFF',
        fontFamily: 'Inter_700Bold',
        marginTop: 4,
    },
    planPriceSelected: {
        color: '#FFFFFF',
    },
    planPeriod: {
        fontSize: 13,
        color: '#6B7280',
        fontFamily: 'Inter_400Regular',
    },
    planTrial: {
        fontSize: 11,
        color: accent.light,
        fontFamily: 'Inter_600SemiBold',
        fontWeight: '600',
        marginTop: 4,
    },

    // Family plan — same card tokens as planCard, laid out full-width on its
    // own row beneath the monthly/annual pair.
    familyRow: {
        alignSelf: 'stretch',
        marginBottom: 12,
    },
    familyCard: {
        flex: 0,
        alignSelf: 'stretch',
    },
    familyBlurb: {
        fontSize: 12,
        color: '#9CA3AF',
        fontFamily: 'Inter_400Regular',
        textAlign: 'center',
        marginTop: 6,
    },
    errorBox: {
        alignSelf: 'stretch',
        alignItems: 'center',
        gap: 12,
        backgroundColor: 'rgba(239, 68, 68, 0.08)',
        borderWidth: 1,
        borderColor: 'rgba(239, 68, 68, 0.20)',
        borderRadius: 16,
        padding: 20,
        marginBottom: 12,
    },
    errorText: {
        fontSize: 14,
        color: '#F87171',
        fontFamily: 'Inter_400Regular',
        textAlign: 'center',
        lineHeight: 20,
    },
    retryButton: {
        backgroundColor: 'rgba(239, 68, 68, 0.15)',
        borderRadius: 10,
        paddingVertical: 8,
        paddingHorizontal: 24,
    },
    retryText: {
        fontSize: 14,
        fontWeight: '600',
        color: '#F87171',
        fontFamily: 'Inter_600SemiBold',
    },
    cancelRow: {
        marginTop: 4,
        marginBottom: 8,
    },
    cancelText: {
        fontSize: 12,
        color: '#4B5563',
        fontFamily: 'Inter_400Regular',
        textAlign: 'center',
    },

    // Required by Apple 3.1.2 — must be visible on the paywall before purchase.
    disclosureBlock: {
        alignSelf: 'stretch',
        marginTop: 20,
        paddingHorizontal: 4,
    },
    disclosureTitle: {
        fontSize: 13,
        fontWeight: '700',
        color: '#E5E7EB',
        fontFamily: 'Inter_700Bold',
        textAlign: 'center',
        marginBottom: 4,
    },
    disclosurePrice: {
        fontSize: 12,
        color: '#9CA3AF',
        fontFamily: 'Inter_600SemiBold',
        fontWeight: '600',
        textAlign: 'center',
        marginBottom: 8,
    },
    disclosureBody: {
        fontSize: 11,
        color: '#6B7280',
        fontFamily: 'Inter_400Regular',
        textAlign: 'center',
        lineHeight: 16,
    },

    // Bottom CTA bar
    bottomBar: {
        position: 'absolute',
        bottom: 0,
        left: 0,
        right: 0,
        paddingHorizontal: 20,
        paddingTop: 12,
        backgroundColor: surface.screen,
        borderTopWidth: 1,
        borderTopColor: border.hairline,
    },
    ctaButton: {
        borderRadius: 16,
        height: 56,
        alignItems: 'center',
        justifyContent: 'center',
    },
    ctaText: {
        fontSize: 17,
        fontWeight: '800',
        color: accent.onAccent,
        fontFamily: 'Inter_700Bold',
        letterSpacing: 0.2,
    },
    underCta: {
        fontSize: 12,
        color: '#9CA3AF',
        fontFamily: 'Inter_400Regular',
        textAlign: 'center',
        marginTop: 10,
    },

    // Legal
    legalRow: {
        flexDirection: 'row',
        alignItems: 'center',
        justifyContent: 'center',
        marginTop: 8,
        gap: 8,
    },
    legalLink: {
        fontSize: 11,
        color: '#4B5563',
        fontFamily: 'Inter_400Regular',
    },
    legalDot: {
        fontSize: 11,
        color: '#374151',
    },
});
