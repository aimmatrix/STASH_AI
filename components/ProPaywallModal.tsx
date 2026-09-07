import { LinearGradient } from 'expo-linear-gradient';
import { Crown, X } from 'lucide-react-native';
import React, { useEffect, useRef, useState } from 'react';
import { ActivityIndicator, Alert, Animated, Linking, Modal, ScrollView, StyleSheet, View } from 'react-native';
import { Pressable } from './Pressable';
import { Text } from './Text';
import { PACKAGE_TYPE, PurchasesPackage } from 'react-native-purchases';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { getCurrentOffering, hasEverSubscribed, isExpoGo, isFamilyPackage, isLifetimePackage, purchasePackage, restorePurchases } from '../lib/subscription';
import { Analytics, type ProPlan } from '../lib/analytics';
import { scheduleTrialEndingReminder } from '../lib/notificationService';
import { LEGAL_URLS } from '../constants/Legal';
import { getProFeatures } from '../lib/proFeatures';
import { translateUiString } from '../lib/i18n/translationStore';
import { CompareCard } from './CompareCard';
import { emitProWelcome } from '../lib/proWelcome';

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
    if (isStudentPackage(pkg)) return 'student_annual';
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
    // First-purchase ("welcome") offer gating: only show new-customer framing to
    // users who have never subscribed. null = unknown (don't show yet).
    const [firstTimeBuyer, setFirstTimeBuyer] = useState<boolean | null>(null);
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

    const fireViewedOnce = (
        arm: string | null,
        hasStudentPackage = false,
        defaultPackage: DefaultPackageKind = 'other',
    ) => {
        if (viewedRef.current) return;
        viewedRef.current = true;
        Analytics.paywallViewed({
            trigger,
            arm: arm ?? undefined,
            has_student_package: hasStudentPackage,
            default_package: defaultPackage,
        });
    };

    const fetchOfferings = () => {
        if (isExpoGo) return;
        setOfferingsError(false);
        getCurrentOffering().then((offering) => {
            if (!offering) {
                setOfferingsError(true);
                fireViewedOnce(null);
                return;
            }
            armRef.current = offering.identifier;
            const pkgs = offering.availablePackages;
            setPackages(pkgs);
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
            setOfferingsError(true);
            fireViewedOnce(null);
        });
    };

    useEffect(() => {
        if (visible) {
            viewedRef.current = false;
            setFoundingEndsAt(null);
            // Resolve new-customer status for the welcome offer (best-effort).
            setFirstTimeBuyer(null);
            if (isExpoGo) {
                setFirstTimeBuyer(true); // let the offer render in the simulator for QA
            } else {
                hasEverSubscribed().then((ever) => setFirstTimeBuyer(!ever)).catch(() => setFirstTimeBuyer(false));
            }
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
    // eslint-disable-next-line react-hooks/exhaustive-deps
    }, [visible]);

    // Animations
    const fadeAnim = useRef(new Animated.Value(0)).current;
    const slideAnim = useRef(new Animated.Value(40)).current;
    const crownGlow = useRef(new Animated.Value(0.6)).current;

    useEffect(() => {
        if (visible) {
            fadeAnim.setValue(0);
            slideAnim.setValue(40);

            Animated.parallel([
                Animated.timing(fadeAnim, { toValue: 1, duration: 350, useNativeDriver: true }),
                Animated.spring(slideAnim, { toValue: 0, useNativeDriver: true, tension: 50, friction: 9 }),
            ]).start();

            Animated.loop(
                Animated.sequence([
                    Animated.timing(crownGlow, { toValue: 1, duration: 1200, useNativeDriver: true }),
                    Animated.timing(crownGlow, { toValue: 0.6, duration: 1200, useNativeDriver: true }),
                ]),
            ).start();
        }

        return () => {
            fadeAnim.stopAnimation();
            slideAnim.stopAnimation();
            crownGlow.stopAnimation();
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
    const studentPkg = individualPackages.find(isStudentPackage) ?? null;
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

    // First-purchase ("welcome") offer. Surfaces the strongest *real* deal a
    // brand-new customer can get, data-driven so it auto-upgrades if a true
    // App Store introductory PRICE discount is configured later:
    //   1. a paid introductory price (introPrice.price > 0) → "% off first payment"
    //   2. otherwise the annual saving vs monthly → "save % with yearly"
    // Shown only to never-subscribed users (firstTimeBuyer === true).
    const firstPurchaseOffer = (() => {
        for (const p of regularIndividual) {
            const ip = p.product.introPrice;
            if (ip && ip.price > 0 && p.product.price > 0) {
                const pct = Math.round((1 - ip.price / p.product.price) * 100);
                if (pct > 0) return { kind: 'discount' as const, pct, pkg: p };
            }
        }
        const annual = regularIndividual.find(p => p.packageType === PACKAGE_TYPE.ANNUAL)
            // A student annual qualifies only when it is the ONLY annual on offer.
            ?? individualPackages.find(p => p.packageType === PACKAGE_TYPE.ANNUAL);
        if (annual && savingsPercent && savingsPercent > 0) {
            return { kind: 'annual' as const, pct: savingsPercent, pkg: annual };
        }
        return null;
    })();
    const showWelcomeOffer = firstTimeBuyer === true && !!firstPurchaseOffer;

    const handleSubscribe = async () => {
        setIsPurchasing(true);
        try {
            if (isExpoGo) {
                Alert.alert(
                    'Expo Go / Simulator',
                    'In-app purchases require the production build. Download Stash AI from the App Store to subscribe.',
                );
                return;
            }
            // The fallback must stay partitioned like every other package read:
            // `selectedPkg` is null only when the offering hasn't resolved, and
            // an unfiltered [0] could hand the Family plan to someone who tapped
            // Subscribe on an individual card — a real charge at the wrong price.
            const pool = packages.length > 0
                ? packages
                : ((await getCurrentOffering())?.availablePackages ?? []);
            const activePkg = selectedPkg ?? pool.find(p => !isFamilyPackage(p)) ?? pool[0] ?? null;
            if (!activePkg) {
                Alert.alert(
                    'Not Available Yet',
                    'Subscriptions are being set up and will be available soon. Please try again later.',
                );
                return;
            }
            const result = await purchasePackage(activePkg);
            if (result.userCancelled) return;
            if (result.success && result.isPro) {
                const arm = armRef.current ?? undefined;
                const plan = planFor(activePkg);
                Analytics.subscriptionStarted({
                    product_id: activePkg.product.identifier,
                    price: activePkg.product.price,
                    currency: activePkg.product.currencyCode,
                    arm,
                    trigger,
                    trial_length: trialDays ?? undefined,
                    plan,
                });
                // A non-consumable can never carry an introPrice, so the guard
                // below already excludes Lifetime — it is spelled out anyway so
                // a future store misconfiguration cannot schedule a
                // "your trial ends" push for a purchase that never expires.
                if (plan !== 'lifetime' && activePkg.product.introPrice?.periodNumberOfUnits) {
                    Analytics.freeTrialStarted({ arm, trigger, trial_length: trialDays ?? undefined });
                    // Day-2 loss-framed nurture push (growth plan #9). Compute the
                    // trial length so "2 days left" stays accurate for any trial.
                    void scheduleTrialEndingReminder({ trialDays });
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
        try {
            const result = await restorePurchases();
            if (result.isPro) {
                Alert.alert('Restored!', 'Your Pro subscription has been restored.');
                await onSubscribe?.();
                onClose();
            } else {
                Alert.alert('No subscription found', 'No active subscription was found for this account.');
            }
        } catch (e: any) {
            Alert.alert('Error', e.message || 'Something went wrong.');
        } finally {
            setIsPurchasing(false);
        }
    };

    const isMonthly = !!selectedPkg && !isAnnualPeriod(selectedPkg) && !isLifetimeSelected;
    // Convert periodNumberOfUnits to days based on periodUnit
    // periodUnit: 'DAY' | 'WEEK' | 'MONTH' | 'YEAR'
    const introPrice = selectedPkg?.product.introPrice;
    const trialDays = (() => {
        if (!introPrice?.periodNumberOfUnits) return null;
        const unit = (introPrice.periodUnit ?? '').toUpperCase();
        const n = introPrice.periodNumberOfUnits;
        if (unit === 'WEEK') return n * 7;
        if (unit === 'MONTH') return n * 30;
        if (unit === 'YEAR') return n * 365;
        return n; // DAY or unknown — use as-is
    })();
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
                            { paddingTop: insets.top + 56, paddingBottom: insets.bottom + 100 },
                        ]}
                        showsVerticalScrollIndicator={false}
                        bounces={false}
                    >
                        {/* ── Crown + Header ────────────────────────────── */}
                        <Animated.View style={[styles.crownContainer, { opacity: crownGlow }]}>
                            <View style={styles.crownGlowRing}>
                                <Crown color="#FBBF24" size={48} fill="#FBBF24" />
                            </View>
                        </Animated.View>

                        <Text style={styles.heading}>{variant === 'warm' ? 'Want this every day?' : 'Unlock Stash Pro'}</Text>
                        <Text style={styles.subtitle}>{variant === 'warm' ? 'Keep your personal AI money team in your pocket.' : 'Your personal AI financial team.'}</Text>

                        {/* ── First-purchase welcome offer (new customers only) ── */}
                        {showWelcomeOffer && firstPurchaseOffer && (
                            <Pressable
                                style={styles.welcomeOffer}
                                onPress={() => setSelectedPkg(firstPurchaseOffer.pkg)}
                                accessibilityRole="button"
                                accessibilityLabel="Apply welcome offer"
                            >
                                <Text style={styles.welcomeOfferBadge}>✦ WELCOME OFFER</Text>
                                <Text style={styles.welcomeOfferText}>
                                    {firstPurchaseOffer.kind === 'discount'
                                        ? `${firstPurchaseOffer.pct}% off your first payment — new customers only.`
                                        : `Save ${firstPurchaseOffer.pct}% on your first year. Start free, cancel anytime.`}
                                </Text>
                            </Pressable>
                        )}

                        {/* ── Feature list ───────────────────────────────── */}
                        <View style={styles.featureList}>
                            {getProFeatures().map((feature) => (
                                <View key={feature.key} style={styles.featureRow}>
                                    <View style={styles.checkCircle}>
                                        <Crown color="#FBBF24" size={15} fill="#FBBF24" />
                                    </View>
                                    <View style={styles.featureTextWrap}>
                                        <Text style={styles.featureText}>{feature.title}</Text>
                                        <Text style={styles.featureBlurb}>{feature.blurb}</Text>
                                    </View>
                                </View>
                            ))}
                        </View>

                        {/* ── Compare card (Feature G: positioning) ──────── */}
                        {/* CompareCard renders the value as a per-month price, so it
                            must be handed the monthly package whenever one exists —
                            a one-time Lifetime price there would read as "£39.99 a
                            month" next to the competitor column. */}
                        <CompareCard stashPrice={monthlyPkg?.product.priceString ?? selectedPkg?.product.priceString ?? null} compact />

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
                                    const isStudent = isStudentPackage(p);
                                    const isLifetime = isLifetimePackage(p);
                                    const isSelected = selectedPkg?.product.identifier === p.product.identifier;
                                    const pkgIntro = p.product.introPrice;
                                    const pkgTrialDays = (() => {
                                        if (!pkgIntro?.periodNumberOfUnits) return null;
                                        const unit = (pkgIntro.periodUnit ?? '').toUpperCase();
                                        const n = pkgIntro.periodNumberOfUnits;
                                        if (unit === 'WEEK') return n * 7;
                                        if (unit === 'MONTH') return n * 30;
                                        if (unit === 'YEAR') return n * 365;
                                        return n;
                                    })();
                                    return (
                                        <Pressable
                                            key={p.product.identifier}
                                            style={[styles.planCard, isSelected && styles.planCardSelected]}
                                            onPress={() => setSelectedPkg(p)}
                                        >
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
                                                    : p.product.priceString}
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
                                            {isStudent && studentPerMonth && (
                                                <Text style={styles.planTrial}>
                                                    {translateUiString('≈ {price} / month').replace('{price}', studentPerMonth)}
                                                </Text>
                                            )}
                                            {!isAnnual && !isLifetime && pkgTrialDays && (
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

                        {/* ── Student eligibility note (only when a student product exists) ── */}
                        {!offeringsError && studentPkg && (
                            <View style={styles.cancelRow}>
                                <Text style={styles.cancelText}>
                                    {translateUiString('Student plan: for anyone currently in education. We trust you — no ID check.')}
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

                        {/* Nothing renews on the one-time plan, so "cancel anytime"
                            would be describing a subscription the buyer isn't taking. */}
                        {!isLifetimeSelected && (
                            <View style={styles.cancelRow}>
                                <Text style={styles.cancelText}>Cancel anytime · No commitment</Text>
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
                                    {translateUiString('Payment will be charged to your Apple ID account at confirmation of purchase. This is a one-time purchase, not a subscription: it does not renew and there is nothing to cancel. Restore Purchases brings it to your other devices.')}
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
                                    Payment will be charged to your Apple ID account at confirmation of purchase. Subscription automatically renews unless auto-renew is turned off at least 24 hours before the end of the current period. Your account will be charged for renewal within 24 hours prior to the end of the current period. You can manage and cancel your subscription by going to your App Store account settings after purchase.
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
                                colors={['#10B981', '#059669']}
                                start={{ x: 0, y: 0 }}
                                end={{ x: 1, y: 1 }}
                                style={styles.ctaButton}
                            >
                                {isPurchasing ? (
                                    <ActivityIndicator color="#fff" />
                                ) : (
                                    <Text style={styles.ctaText}>{ctaLabel}</Text>
                                )}
                            </LinearGradient>
                        </Pressable>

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
        backgroundColor: '#111827',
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
        backgroundColor: 'rgba(255, 255, 255, 0.08)',
        alignItems: 'center',
        justifyContent: 'center',
    },

    // Scroll
    scrollContent: {
        alignItems: 'center',
        paddingHorizontal: 28,
    },

    // Crown
    crownContainer: {
        marginBottom: 24,
    },
    crownGlowRing: {
        width: 96,
        height: 96,
        borderRadius: 48,
        backgroundColor: 'rgba(251, 191, 36, 0.08)',
        borderWidth: 1,
        borderColor: 'rgba(251, 191, 36, 0.20)',
        alignItems: 'center',
        justifyContent: 'center',
    },

    // Header
    heading: {
        fontSize: 32,
        fontWeight: '800',
        color: '#FFFFFF',
        fontFamily: 'Inter_700Bold',
        textAlign: 'center',
        marginBottom: 8,
    },
    subtitle: {
        fontSize: 16,
        color: '#9CA3AF',
        fontFamily: 'Inter_400Regular',
        textAlign: 'center',
        marginBottom: 40,
    },

    // First-purchase welcome offer
    welcomeOffer: {
        alignSelf: 'stretch',
        backgroundColor: 'rgba(16,185,129,0.10)',
        borderWidth: 1,
        borderColor: 'rgba(16,185,129,0.40)',
        borderRadius: 16,
        paddingVertical: 14,
        paddingHorizontal: 16,
        marginTop: -24,
        marginBottom: 32,
        gap: 6,
    },
    welcomeOfferBadge: {
        fontSize: 11,
        fontWeight: '800',
        color: '#10B981',
        fontFamily: 'Inter_700Bold',
        letterSpacing: 1,
    },
    welcomeOfferText: {
        fontSize: 14,
        color: '#E5E7EB',
        fontFamily: 'Inter_600SemiBold',
        fontWeight: '600',
        lineHeight: 20,
    },

    // Features
    featureList: {
        alignSelf: 'stretch',
        gap: 18,
        marginBottom: 32,
    },
    featureRow: {
        flexDirection: 'row',
        alignItems: 'flex-start',
        gap: 14,
    },
    checkCircle: {
        width: 28,
        height: 28,
        borderRadius: 14,
        backgroundColor: 'rgba(251, 191, 36, 0.12)',
        borderWidth: 1,
        borderColor: 'rgba(251, 191, 36, 0.30)',
        alignItems: 'center',
        justifyContent: 'center',
    },
    checkMark: {
        fontSize: 14,
        color: '#10B981',
        fontWeight: '700',
    },
    featureTextWrap: {
        flex: 1,
        gap: 2,
    },
    featureText: {
        fontSize: 16,
        color: '#E5E7EB',
        fontFamily: 'Inter_600SemiBold',
        fontWeight: '600',
    },
    featureBlurb: {
        fontSize: 13,
        color: '#9CA3AF',
        fontFamily: 'Inter_400Regular',
        lineHeight: 18,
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
        backgroundColor: 'rgba(255,255,255,0.04)',
        borderWidth: 1.5,
        borderColor: 'rgba(255,255,255,0.08)',
        borderRadius: 18,
        paddingVertical: 18,
        paddingHorizontal: 14,
        alignItems: 'center',
        gap: 4,
        overflow: 'visible',
    },
    planCardSelected: {
        borderColor: '#10B981',
        backgroundColor: 'rgba(16,185,129,0.08)',
    },
    savingsBadge: {
        position: 'absolute',
        top: -12,
        backgroundColor: '#10B981',
        borderRadius: 20,
        paddingHorizontal: 10,
        paddingVertical: 3,
    },
    savingsBadgeText: {
        fontSize: 11,
        fontWeight: '700',
        color: '#000',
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
        color: '#10B981',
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
        color: '#10B981',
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
        backgroundColor: '#111827',
        borderTopWidth: 1,
        borderTopColor: 'rgba(255, 255, 255, 0.06)',
    },
    ctaButton: {
        borderRadius: 16,
        paddingVertical: 18,
        alignItems: 'center',
        justifyContent: 'center',
    },
    ctaText: {
        fontSize: 18,
        fontWeight: '800',
        color: '#FFFFFF',
        fontFamily: 'Inter_700Bold',
        letterSpacing: 0.3,
    },

    // Legal
    legalRow: {
        flexDirection: 'row',
        alignItems: 'center',
        justifyContent: 'center',
        marginTop: 14,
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
