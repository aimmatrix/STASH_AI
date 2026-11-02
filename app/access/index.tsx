/**
 * S08 — Your free Pro and your membership (BUILD-BRIEF §8, ACCEPTANCE B01–B14,
 * A20; design benchmark 25 Oct 2026, "Expiry screen").
 *
 * One screen, three states of the same task:
 *   active                status and the end date; no price until the last 3
 *                         days (D16) unless the person asks for it
 *   ending soon           status + the real terms if you want to keep Pro; the
 *                         footer "Keep Pro" is the full green PlanButton, this
 *                         screen's one primary action (Home's banner keeps its
 *                         amber outline: there the person's money task leads)
 *   expired               state first ("Your free Pro has ended", "No payment was
 *                         taken. Your records are still here."), what the person
 *                         built, what stays free and what needs Pro, then one
 *                         green button. With the free weekly allowance on (D26) the
 *                         free list gains "Add up to 5 expenses a week", the Pro
 *                         row reads "Unlimited expenses, and scans", and a refused
 *                         save (?reason=allowance_used) puts "You've used this
 *                         week's 5 free expenses. They come back on Monday." first
 *   subscribed            you're covered. A store subscription says so and offers
 *                         the quiet "Manage billing" row (no filled button, no
 *                         second "Manage billing"); a gift or creator window says
 *                         "You have Stash Pro until {date}." and never claims that
 *                         a store bills it
 * Restore, billing, records, CSV export and account settings are always here
 * and never ask for payment.
 *
 * Compliance comes first on the purchase path: the terms sentence (both prices at
 * equal weight, renewal, how to cancel) sits directly above the button, the
 * button is neutral ("Keep Pro" / "Subscribe"), and working Terms of Use and
 * Privacy Policy links sit under it. Terms come from the store and are re-read
 * right before checkout; if they changed, the new terms are shown and nothing is
 * bought until the person taps again.
 */
import { router, useLocalSearchParams, type Href } from 'expo-router';
import { Camera, ChevronLeft, ChevronRight, Check, Download, Eye, Lock, Plus, Settings, Sparkles, Target } from 'lucide-react-native';
import React, { useCallback, useEffect, useRef, useState } from 'react';
import { AccessibilityInfo, ActivityIndicator, Platform, ScrollView, StyleSheet, useWindowDimensions, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { AccessActions } from '../../components/access/AccessActions';
import { AccessCloseButton } from '../../components/access/AccessCloseButton';
import { AccessLegalLinks } from '../../components/access/AccessLegalLinks';
import { AccessPriceBlock } from '../../components/access/AccessPriceBlock';
import { accessScreenStyles as base, AMBER_BORDER, AMBER_WASH, flowCardStyle } from '../../components/access/accessStyles';
import { Pressable } from '../../components/Pressable';
import { Text } from '../../components/Text';
import { AMBER_TEXT } from '../../components/onboarding/plan/ui/Alert';
import { PlanButton } from '../../components/onboarding/plan/ui/PlanFooter';
import { useIsRtl } from '../../components/onboarding/plan/ui/useIsRtl';
import { Disclosure } from '../../components/ui/Disclosure';
import { accent, border, moneyFont, text as ink } from '../../constants/designTokens';
import { useAccess } from '../../context/accessValue';
import { useAuth } from '../../context/AuthContext';
import { useProStatus } from '../../context/ProStatusContext';
import { loadAccessOffer, useAccessOffer } from '../../hooks/useAccessOffer';
import { accessTermsCopy, termsChanged, type AccessOfferTerms } from '../../lib/access/accessOffer';
import { allowanceFreeRow, allowanceProRow, allowanceUsedNotice } from '../../lib/access/accessAllowance';
import { emitAccessEvent } from '../../lib/access/accessEvents';
import { emitPurchaseOutcome, emitPurchaseStarted, emitRestoreStarted, type PurchaseContext } from '../../lib/purchaseFunnel';
import { PAYWALL_PENDING_WAIT_MS } from '../../lib/access/accessGateRegistry';
import { allowancePromise, formatAccessDay, formatAccessEnd, isAccessRecapOpen, isFirstWeekRecapOpen } from '../../lib/access/accessPolicy';
import { buildAccessRecap, loadAccessRecapFacts, type AccessRecap } from '../../lib/access/accessRecap';
import { exportTransactionsCsv } from '../../lib/access/exportRecords';
import { devFixturePhase } from '../../lib/access/devFixture';
import { fillTokens, getActiveTranslationLanguage, translateUiString as t } from '../../lib/i18n/translationStore';
import { dismissModal, safeGoBack } from '../../lib/navigation';
import { ensureStashProSync, purchasePackage, restorePurchases } from '../../lib/subscription';
import { notifySubscriptionsChanged } from '../../lib/subscriptionEvents';

type Buy =
    | { kind: 'idle' }
    | { kind: 'checking' }
    | { kind: 'buying' }
    | { kind: 'changed'; message: string }
    | { kind: 'pending' }
    | { kind: 'confirming' }
    | { kind: 'failed'; message: string }
    | { kind: 'done' };

const locale = () => {
    const lang = getActiveTranslationLanguage();
    return lang === 'en' ? 'en-GB' : lang;
};

/** Stat tiles stack in a column once the system text size passes this. */
const STACK_FONT_SCALE = 1.3;

export default function AccessScreen() {
    const insets = useSafeAreaInsets();
    const { fontScale } = useWindowDimensions();
    const params = useLocalSearchParams<{ source?: string; reason?: string }>();
    const source = typeof params.source === 'string' ? params.source : 'unknown';
    // Opened because this week's free expenses are gone (a refused save, D26): the first thing said is when they come back.
    const allowanceUsedReason = params.reason === 'allowance_used';
    const access = useAccess();
    const { user } = useAuth();
    const { refreshProStatus, openPaywall } = useProStatus();
    // Before the last 3 days the price stays out of the way (D16); someone who
    // wants to subscribe early can still ask for it.
    const [priceAsked, setPriceAsked] = useState(false);
    const offer = useAccessOffer(access.state?.experiment ?? null, access.phase !== 'subscribed' && (access.phase !== 'active' || priceAsked));
    const [shownTerms, setShownTerms] = useState<AccessOfferTerms | null>(null);
    const [buy, setBuy] = useState<Buy>({ kind: 'idle' });
    const [note, setNote] = useState<string | null>(null);
    const [recap, setRecap] = useState<AccessRecap | null>(null);
    const [busyLink, setBusyLink] = useState<'restore' | 'export' | null>(null);
    const handedOff = useRef(false);

    useEffect(() => {
        if (offer.status === 'ready') setShownTerms(offer.terms);
    }, [offer]);

    // While the free-Pro answer is still pending the phase reads 'not_in_pilot' (legacy rules), but the
    // account may be about to turn out eligible: wait for it (the spinner below), asking once, for at
    // most PAYWALL_PENDING_WAIT_MS, before this screen hands a Pro door to the priced paywall (F15).
    const legacyPending = access.phase === 'not_in_pilot' && access.startPending;
    const [pendingWaitOver, setPendingWaitOver] = useState(false);
    useEffect(() => {
        if (!legacyPending) return;
        void access.refresh();
        const timer = setTimeout(() => setPendingWaitOver(true), PAYWALL_PENDING_WAIT_MS);
        return () => clearTimeout(timer);
        // eslint-disable-next-line react-hooks/exhaustive-deps
    }, [legacyPending]);

    // Wrong screen for this state: hand off once, never loop.
    useEffect(() => {
        if (handedOff.current) return;
        if (access.phase === 'not_started' || access.phase === 'eligible') {
            handedOff.current = true;
            router.replace(`/access/start?source=${encodeURIComponent(source)}` as Href);
        } else if (access.phase === 'not_in_pilot' && (!legacyPending || pendingWaitOver)) {
            handedOff.current = true;
            dismissModal();
            openPaywall(source as never);
        }
    }, [access.phase, legacyPending, pendingWaitOver, source, openPaywall]);

    const { grant: accessGrant, phase: accessPhase, serverNow } = access;
    useEffect(() => {
        // Only the expired screen shows "What you built"; in the last 3 days the person's numbers are the recap's.
        if (!user?.id || !accessGrant || accessPhase !== 'expired') return;
        let cancelled = false;
        void loadAccessRecapFacts(user.id, accessGrant, serverNow()).then(f => {
            if (!cancelled) setRecap(buildAccessRecap(f));
        });
        return () => { cancelled = true; };
    }, [user?.id, accessGrant, accessPhase, serverNow]);

    const expired = access.phase === 'expired';
    const subscribed = access.phase === 'subscribed';
    const showPrice = expired || access.phase === 'ending_soon' || priceAsked;
    const grant = access.grant;
    const endLabel = grant ? formatAccessEnd(grant.endsAt, locale()) : '';

    useEffect(() => {
        if (expired) {
            emitAccessEvent('access_gate_shown', { kind: 'expiry_screen', phase: access.phase, door: 'subscribe', trigger: source });
        }
    }, [expired, access.phase, source]);

    const handleSubscribe = useCallback(async () => {
        if (buy.kind === 'checking' || buy.kind === 'buying') return;
        setNote(null);
        setBuy({ kind: 'checking' });
        // Re-read the store right before charging (B04, terms revalidation).
        const fresh = await loadAccessOffer(access.state?.experiment ?? null);
        if (fresh.status !== 'ready') {
            setBuy({ kind: 'failed', message: t("We couldn't load the price from your store. Nothing was charged. Please try again.") });
            emitAccessEvent('access_subscribe_result', { result: 'unavailable', arm: access.state?.experiment?.arm ?? 'none' });
            return;
        }
        if (devFixturePhase()) {
            setBuy({ kind: 'failed', message: 'Development fixture: no store purchase is made in this mode.' });
            return;
        }
        if (termsChanged(shownTerms, fresh.terms)) {
            setShownTerms(fresh.terms);
            setBuy({ kind: 'changed', message: t('The price for your account has changed. Check the new terms, then tap Subscribe again.') });
            emitAccessEvent('access_subscribe_result', { result: 'terms_changed', arm: access.state?.experiment?.arm ?? 'none', terms_kind: fresh.terms.kind });
            return;
        }
        setBuy({ kind: 'buying' });
        // The shared purchase funnel (lib/purchaseFunnel.ts), beside this screen's own access_subscribe_result.
        const funnel: PurchaseContext = {
            surface: 'access',
            trigger: 'access',
            offering: fresh.pkg?.presentedOfferingContext?.offeringIdentifier ?? null,
            arm: access.state?.experiment?.arm ?? 'none',
            plan: 'monthly',
            product_id: fresh.terms.productId,
            has_trial: false,
            paid_intro: fresh.terms.kind === 'intro',
        };
        emitPurchaseStarted(funnel);
        const res = await purchasePackage(fresh.pkg);
        emitPurchaseOutcome(funnel, res);
        const arm = access.state?.experiment?.arm ?? 'none';
        if (res.success && res.isPro) {
            setBuy({ kind: 'done' });
            emitAccessEvent('access_subscribe_result', { result: 'purchased', arm, terms_kind: fresh.terms.kind, phase: access.phase });
            AccessibilityInfo.announceForAccessibility(t("You're subscribed to Stash Pro."));
            void ensureStashProSync().finally(() => {
                notifySubscriptionsChanged();
                refreshProStatus();
                void access.refresh();
            });
            return;
        }
        if (res.userCancelled) {
            setBuy({ kind: 'idle' });
            emitAccessEvent('access_subscribe_result', { result: 'cancelled', arm, terms_kind: fresh.terms.kind });
            return;
        }
        if (res.errorCode === 'store_pending') {
            setBuy({ kind: 'pending' });
            emitAccessEvent('access_subscribe_result', { result: 'pending', arm, terms_kind: fresh.terms.kind });
            return;
        }
        if (res.success) {
            // The store took the purchase but Pro has not arrived yet (entitlement
            // lag, or a product not attached to the entitlement). Never say
            // "nothing was charged": re-verify, and point at Restore if it lingers.
            setBuy({ kind: 'confirming' });
            emitAccessEvent('access_subscribe_result', { result: 'unconfirmed', arm, terms_kind: fresh.terms.kind });
            const status = await ensureStashProSync().catch(() => null);
            notifySubscriptionsChanged();
            refreshProStatus();
            void access.refresh();
            if (status?.isPro) {
                setBuy({ kind: 'done' });
                AccessibilityInfo.announceForAccessibility(t("You're subscribed to Stash Pro."));
            }
            return;
        }
        const message = res.errorCode === 'store_already_owned'
            ? t('Your store says you already have this subscription. Tap Restore purchases to bring it back here.')
            : res.errorCode === 'network'
                ? t("You're offline. Nothing was charged. Try again when you're connected.")
                : t("The purchase didn't go through. Nothing was charged. Please try again.");
        setBuy({ kind: 'failed', message });
        emitAccessEvent('access_subscribe_result', { result: 'failed', arm, terms_kind: fresh.terms.kind, error_code: res.errorCode ?? 'unknown' });
    }, [buy.kind, access, shownTerms, refreshProStatus]);

    const handleRestore = useCallback(async () => {
        setBusyLink('restore');
        setNote(null);
        emitRestoreStarted('access');
        const res = await restorePurchases();
        setBusyLink(null);
        if (res.success && res.isPro) {
            await ensureStashProSync().catch(() => null);
            notifySubscriptionsChanged();
            refreshProStatus();
            void access.refresh();
            setNote(t('Your subscription is restored.'));
        } else if (res.success) {
            setNote(t('No subscription was found for your store account. Nothing has changed.'));
        } else {
            setNote(t("Couldn't reach your store to restore. Please try again."));
        }
    }, [access, refreshProStatus]);

    const handleExport = useCallback(async () => {
        if (!user?.id) return;
        setBusyLink('export');
        const outcome = await exportTransactionsCsv(user.id);
        setBusyLink(null);
        emitAccessEvent('access_export_result', { outcome, phase: access.phase });
        if (outcome === 'empty') setNote(t('There are no transactions to export yet.'));
        else if (outcome === 'error' || outcome === 'unavailable') setNote(t("The export couldn't be created. Please try again."));
    }, [user?.id, access.phase]);

    const close = useCallback(() => safeGoBack('/(tabs)'), []);

    if (access.phase === 'loading' || access.phase === 'unknown' || access.phase === 'not_started' || access.phase === 'eligible' || access.phase === 'not_in_pilot') {
        return (
            <View style={[base.root, base.center]} testID="access-loading">
                <ActivityIndicator color={ink.secondary} accessibilityLabel={t('Checking your access')} />
                {access.phase === 'unknown' ? (
                    <View style={local.retry}>
                        <PlanButton title="Couldn't check your access. Try again" onPress={() => void access.refresh()} variant="quiet"
                            accessibilityLabel={t('Try again')} />
                    </View>
                ) : null}
            </View>
        );
    }

    const terms = shownTerms ? accessTermsCopy(shownTerms) : null;
    const store = Platform.OS === 'android' ? 'Google Play' : 'Apple';
    const busy = buy.kind === 'checking' || buy.kind === 'buying';
    const purchasing = !subscribed && buy.kind !== 'done';
    const storeSubscribed = access.storeSubscribed;
    // A purchase made here is a store purchase even before the provider has re-read the subscription.
    const storeBilled = storeSubscribed || buy.kind === 'done';
    const proUntilLabel = !storeBilled && typeof access.proUntil === 'number' ? formatAccessDay(access.proUntil, locale()) : null;
    const recapOpen = !!grant && (isAccessRecapOpen(grant, access.serverNow()) || isFirstWeekRecapOpen(grant, access.serverNow())) && !expired;
    // The lists only while the server really requires a membership (not in a soft pilot or a pause).
    const showLists = expired && buy.kind !== 'done' && !!access.state?.enforcementEnabled;
    const stacked = fontScale > STACK_FONT_SCALE;
    // The free weekly allowance (D26): named only when the server says its switch is on and it is enforcing.
    const perWeek = allowancePromise(access.expiredAllowance, access.state?.enforcementEnabled);
    const resetsAt = access.expiredAllowance?.resetsAt ?? null;

    // The terms sentence sits directly above the button: both prices in one run of
    // text (equal weight), the renewal, and how to cancel.
    const termsLine = purchasing && showPrice && terms ? (
        <Text style={local.termsLine} translate={false} testID="access-terms-line">
            {`${fillTokens(t(terms.template), terms.vars)} ${fillTokens(t('Billed by {store}. Cancel any time in your store settings.'), { '{store}': store })}`}
        </Text>
    ) : null;

    // Nothing to press (the free days before the price, or covered by something else): no empty footer strip.
    // A subscriber has no filled button at all: "Manage billing" is the quiet row below (F10).
    const hasActions = purchasing && showPrice;
    // This screen's one primary action is the green PlanButton whenever the person is being asked to pay: expired,
    // and in the last 3 days (F16). Only an early buyer (the price asked for during the free days) keeps the
    // quieter outlined one: nothing is ending yet. Home's banner button is amber and outlined on purpose (see there).
    const keepIsPrimary = expired || access.phase === 'ending_soon';
    const actions = (
        <>
            {purchasing && showPrice ? (
                <>
                    {termsLine}
                    <PlanButton
                        title={expired ? 'Subscribe' : 'Keep Pro'}
                        onPress={() => void handleSubscribe()}
                        variant={keepIsPrimary ? 'primary' : 'secondary'}
                        disabled={busy || !shownTerms}
                        icon={busy ? <ActivityIndicator color={keepIsPrimary ? ink.bright : accent.light} accessibilityLabel={t('Opening your store')} /> : undefined}
                    />
                    <AccessLegalLinks />
                </>
            ) : null}
        </>
    );

    return (
        <View style={base.root} testID={`access-${access.phase}`}>
            <ScrollView contentContainerStyle={[base.scroll, { paddingTop: Platform.OS === 'ios' ? 16 : insets.top + 12, paddingBottom: 24 }]}
                showsVerticalScrollIndicator={false}>
                <AccessCloseButton onPress={close} />

                {allowanceUsedReason && expired && perWeek !== null && resetsAt !== null && buy.kind !== 'done' ? (
                    <View style={local.reason} accessibilityRole="alert" accessibilityLiveRegion="polite" testID="access-allowance-used">
                        <Text style={local.reasonText} translate={false}>{allowanceUsedNotice(perWeek, resetsAt)}</Text>
                    </View>
                ) : null}

                {subscribed || buy.kind === 'done' ? (
                    <>
                        <Text style={base.heading} accessibilityRole="header" maxFontSizeMultiplier={1.6}>{t('You have Stash Pro')}</Text>
                        {storeBilled ? (
                            <Text style={base.subtitle}>{t('Your membership is billed and managed by your store. Everything you set up carries on.')}</Text>
                        ) : proUntilLabel ? (
                            // A gift or a creator window: no store bills it, so the screen must not say one does.
                            <Text style={base.subtitle} translate={false} testID="access-pro-until">
                                {fillTokens(t('You have Stash Pro until {date}.'), { '{date}': proUntilLabel })}
                            </Text>
                        ) : null}
                    </>
                ) : expired ? (
                    <>
                        <Text style={base.heading} accessibilityRole="header" maxFontSizeMultiplier={1.6}>{t('Your free Pro has ended')}</Text>
                        <Text style={base.subtitle}>{t('No payment was taken. Your records are still here.')}</Text>
                    </>
                ) : (
                    <>
                        <Text style={base.eyebrow}>{t('Your free Pro')}</Text>
                        <Text style={base.heading} accessibilityRole="header" maxFontSizeMultiplier={1.6}>{t('Stash Pro until')}</Text>
                        <Text style={local.endValue} translate={false}>{endLabel}</Text>
                        <Text style={base.subtitle}>{t('Nothing is charged when it ends. Subscribe only if you want to keep Pro.')}</Text>
                    </>
                )}

                {/* What Pro includes, while it is theirs (moved here from the start notice, which stays calm). The
                    person's own numbers are the recap's; this screen is about the membership. */}
                {access.phase === 'active' || access.phase === 'ending_soon' ? (
                    <View style={[base.card, local.lists]} testID="access-included">
                        <IncludedRow icon={Camera} label={t('Screenshot your bank app to log spending')} />
                        <IncludedRow icon={Sparkles} label={t('Ask Stash AI about your money, by chat or call, and get a weekly recap')} />
                        <IncludedRow icon={Target} label={t('Plans, bills and goals, and your records to export any time')} />
                    </View>
                ) : null}

                {recap && expired ? (
                    recap.stats.length > 0 ? (
                        <View testID="access-week-summary">
                            <Text style={[base.afterLabel, local.sectionLabel]}>{t('What you built')}</Text>
                            <View style={[local.tiles, stacked && local.tilesStacked]}>
                                {recap.stats.map(stat => (
                                    <View key={stat.key} style={[local.tile, stacked && local.tileStacked]} testID={`access-stat-${stat.key}`}
                                        accessible accessibilityLabel={`${stat.count} ${t(stat.label)}`}>
                                        <Text style={local.tileNumber} translate={false} maxFontSizeMultiplier={1.6}>{String(stat.count)}</Text>
                                        <Text style={local.tileLabel}>{t(stat.label)}</Text>
                                    </View>
                                ))}
                            </View>
                        </View>
                    ) : (
                        <View style={base.card} testID="access-week-summary">
                            <Text style={base.afterLabel}>{t('So far')}</Text>
                            {recap.lines.slice(0, 4).map(line => (
                                <Text key={line.key} style={local.cardLine}>{fillTokens(t(line.template), line.vars)}</Text>
                            ))}
                        </View>
                    )
                ) : null}

                {showLists ? (
                    <View style={[base.card, local.lists]} testID="access-lists">
                        <Text style={base.afterLabel}>{t('Always free')}</Text>
                        <FreeRow icon={Eye} label={t('See your records')} />
                        {perWeek !== null ? <FreeRow icon={Plus} label={allowanceFreeRow(perWeek)} testID="access-row-allowance" /> : null}
                        <FreeRow icon={Download} label={t('Export them')} />
                        <FreeRow icon={Settings} label={t('Account and billing')} />
                        <Text style={[base.afterLabel, local.listGap]}>{t('Needs Stash Pro')}</Text>
                        <ProRow icon={Plus} label={perWeek !== null ? allowanceProRow() : t('Add expenses and scans')} />
                        <ProRow icon={Sparkles} label={t('Atlas and Solon')} />
                        <ProRow icon={Target} label={t('New plans, bills and goals')} />
                    </View>
                ) : null}

                {purchasing && !showPrice ? (
                    <View style={base.after} testID="access-terms-later">
                        <Text style={base.afterLabel}>{t('Keep Pro when it ends')}</Text>
                        <Text style={base.afterText}>{t("You'll see what it costs 3 days before your free Pro ends. Nothing is charged unless you choose.")}</Text>
                        <Pressable ph-label="access.price-now" onPress={() => setPriceAsked(true)} accessibilityRole="button"
                            accessibilityLabel={t('See the price now')} style={base.inlineLink} testID="access-price-now">
                            <Text style={base.inlineLinkText}>{t('See the price now')}</Text>
                        </Pressable>
                    </View>
                ) : null}

                {purchasing && showPrice ? (
                    <View style={base.after} testID="access-terms">
                        <Text style={base.afterLabel}>{expired ? t('Stash Pro membership') : t('Keep Pro when it ends')}</Text>
                        {offer.status === 'loading' && !shownTerms ? (
                            <ActivityIndicator color={ink.secondary} style={base.afterSpinner} accessibilityLabel={t('Loading the price')} />
                        ) : shownTerms ? (
                            <AccessPriceBlock terms={shownTerms} testID="access-price-block" />
                        ) : (
                            <>
                                <Text style={base.afterText}>{t("The price couldn't load from your store. Nothing is charged until you see it and choose.")}</Text>
                                <Pressable ph-label="access.retry-terms" onPress={() => void offer.reload()} accessibilityRole="button"
                                    accessibilityLabel={t('Try loading the price again')} style={base.inlineLink}>
                                    <Text style={base.inlineLinkText}>{t('Try again')}</Text>
                                </Pressable>
                            </>
                        )}
                        {!expired ? (
                            <Text style={base.afterNote}>{t("If you subscribe now, your paid month starts today.")}</Text>
                        ) : null}
                    </View>
                ) : null}

                {buy.kind === 'changed' || buy.kind === 'failed' ? (
                    <View style={base.notice} accessibilityRole="alert" accessibilityLiveRegion="polite" testID="access-buy-notice">
                        <Text style={base.noticeText}>{buy.message}</Text>
                    </View>
                ) : buy.kind === 'confirming' ? (
                    <View style={local.pending} accessibilityRole="alert" accessibilityLiveRegion="polite" testID="access-buy-confirming">
                        <Text style={base.noticeText}>{t('Your store accepted the purchase. Stash is confirming your membership; this can take a minute. If it does not appear, tap Restore purchases.')}</Text>
                    </View>
                ) : buy.kind === 'pending' ? (
                    <View style={local.pending} accessibilityRole="alert" accessibilityLiveRegion="polite" testID="access-buy-pending">
                        <Text style={base.noticeText}>{t('Your purchase is waiting for approval from your store. Your access stays as it is until the store confirms it.')}</Text>
                    </View>
                ) : null}
                {note ? (
                    <Text style={local.note} accessibilityLiveRegion="polite">{note}</Text>
                ) : null}

                <View style={local.links}>
                    {recapOpen ? (
                        <LinkRow label={t('See my recap')} onPress={() => router.push('/access/recap' as Href)} testID="access-link-recap" />
                    ) : null}
                    {expired && !subscribed ? (
                        <LinkRow label={busyLink === 'restore' ? t('Restoring…') : t('Restore purchases')}
                            onPress={handleRestore} disabled={busyLink !== null} testID="access-link-restore" />
                    ) : null}
                    {storeSubscribed ? (
                        <LinkRow label={t('Manage billing')} onPress={() => router.push('/customer-center' as Href)} testID="access-link-billing" />
                    ) : null}
                    <LinkRow label={t('View my records')} onPress={() => router.replace('/(tabs)' as Href)} testID="access-link-records" />
                    <LinkRow label={busyLink === 'export' ? t('Preparing your export…') : t('Export my transactions (CSV)')}
                        onPress={handleExport} disabled={busyLink !== null} testID="access-link-export" />
                    {!expired && !subscribed ? (
                        <LinkRow label={busyLink === 'restore' ? t('Restoring…') : t('Restore purchases')}
                            onPress={handleRestore} disabled={busyLink !== null} testID="access-link-restore" />
                    ) : null}
                    <LinkRow label={t('Account settings')} onPress={() => router.push('/(tabs)/profile' as Href)} testID="access-link-account" />
                </View>

                {(access.phase === 'active' || access.phase === 'ending_soon') ? (
                    <View style={local.details}>
                        <Disclosure title={t('Details')}>
                            <Text style={local.detailsText}>{t('Fair use applies: up to 2,500 AI requests and 100 statement scans a month.')}</Text>
                        </Disclosure>
                    </View>
                ) : null}
                {hasActions ? <AccessActions placement="inline">{actions}</AccessActions> : null}
            </ScrollView>
            {hasActions ? <AccessActions placement="footer">{actions}</AccessActions> : null}
        </View>
    );
}

// The rows mirror in right-to-left languages the way AccessTimeline does (F18): the icon leads on the
// right, the mark or chevron ends on the left, and a chevron points the way a row opens.
function FreeRow({ icon: Icon, label, testID }: { icon: React.ComponentType<{ size?: number; color?: string; strokeWidth?: number }>; label: string; testID?: string }) {
    const isRtl = useIsRtl();
    return (
        <View style={[local.listRow, isRtl && local.rowRtl]} testID={testID}>
            <Icon size={16} color={ink.secondary} strokeWidth={2.2} />
            <Text style={[local.listText, isRtl && local.textRtl]} translate={false}>{label}</Text>
            <Check size={16} color={accent.light} strokeWidth={2.6} />
        </View>
    );
}

/** A thing Pro includes, while the person has it: the icon in green, no mark (nothing is locked or merely free). */
function IncludedRow({ icon: Icon, label }: { icon: React.ComponentType<{ size?: number; color?: string; strokeWidth?: number }>; label: string }) {
    const isRtl = useIsRtl();
    return (
        <View style={[local.listRow, isRtl && local.rowRtl]}>
            <Icon size={16} color={accent.light} strokeWidth={2.2} />
            <Text style={[local.listText, isRtl && local.textRtl]} translate={false}>{label}</Text>
        </View>
    );
}

function ProRow({ icon: Icon, label }: { icon: React.ComponentType<{ size?: number; color?: string; strokeWidth?: number }>; label: string }) {
    const isRtl = useIsRtl();
    return (
        <View style={[local.listRow, isRtl && local.rowRtl]}>
            <Icon size={16} color={ink.secondary} strokeWidth={2.2} />
            <Text style={[local.listText, isRtl && local.textRtl]} translate={false}>{label}</Text>
            <Lock size={16} color={AMBER_TEXT} strokeWidth={2.4} />
        </View>
    );
}

function LinkRow({ label, onPress, disabled, testID }: { label: string; onPress: () => void; disabled?: boolean; testID: string }) {
    const isRtl = useIsRtl();
    return (
        <Pressable ph-label={`access.${testID}`} onPress={onPress} disabled={disabled} accessibilityRole="button"
            accessibilityLabel={label} accessibilityState={{ disabled: !!disabled }} style={[local.linkRow, isRtl && local.rowRtl]} testID={testID}>
            <Text style={[local.linkText, isRtl && local.textRtl]} translate={false}>{label}</Text>
            {isRtl
                ? <ChevronLeft size={16} color={ink.muted} strokeWidth={2.4} testID={`${testID}-chevron-left`} />
                : <ChevronRight size={16} color={ink.muted} strokeWidth={2.4} testID={`${testID}-chevron-right`} />}
        </Pressable>
    );
}

const local = StyleSheet.create({
    retry: { marginTop: 12, alignSelf: 'stretch', paddingHorizontal: 24 },
    endValue: { marginTop: 6, fontSize: 22, lineHeight: 28, fontWeight: '700', color: ink.bright },
    sectionLabel: { marginTop: 24 },
    tiles: { marginTop: 10, flexDirection: 'row', columnGap: 10 },
    tilesStacked: { flexDirection: 'column', rowGap: 10 },
    tile: { ...flowCardStyle, flex: 1, borderRadius: 16, padding: 14, minWidth: 0 },
    tileStacked: { flex: 0, alignSelf: 'stretch' },
    tileNumber: { fontFamily: moneyFont, fontSize: 28, lineHeight: 34, color: ink.bright },
    tileLabel: { marginTop: 2, fontSize: 13, lineHeight: 18, fontWeight: '400', color: ink.secondary },
    cardLine: { fontSize: 15, lineHeight: 22, fontWeight: '400', color: ink.primary },
    rowRtl: { flexDirection: 'row-reverse' },
    textRtl: { textAlign: 'right' },
    lists: { gap: 4 },
    listGap: { marginTop: 14 },
    listRow: { minHeight: 36, flexDirection: 'row', alignItems: 'center', columnGap: 12 },
    listText: { flex: 1, fontSize: 15, lineHeight: 22, fontWeight: '400', color: ink.primary },
    reason: { marginTop: 4, marginBottom: 8, padding: 14, borderRadius: 14, borderWidth: 1, borderColor: AMBER_BORDER, backgroundColor: AMBER_WASH },
    reasonText: { fontSize: 15, lineHeight: 22, fontWeight: '500', color: ink.primary },
    pending: { marginTop: 18, padding: 14, borderRadius: 14, borderWidth: 1, borderColor: 'rgba(245,158,11,0.35)', backgroundColor: 'rgba(245,158,11,0.10)' },
    note: { marginTop: 14, fontSize: 14, lineHeight: 20, fontWeight: '500', color: ink.secondary },
    links: { marginTop: 18, borderTopWidth: StyleSheet.hairlineWidth, borderTopColor: border.hairline },
    linkRow: { minHeight: 48, flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', columnGap: 8, borderBottomWidth: StyleSheet.hairlineWidth, borderBottomColor: border.divider },
    linkText: { flex: 1, fontSize: 15, lineHeight: 22, fontWeight: '400', color: ink.secondary },
    details: { marginTop: 18 },
    detailsText: { fontSize: 13, lineHeight: 19, fontWeight: '400', color: ink.secondary },
    termsLine: { fontSize: 13, lineHeight: 18, fontWeight: '400', color: ink.secondary, textAlign: 'center' },
});
