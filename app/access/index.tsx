/**
 * S08 — Your free Pro and your membership (BUILD-BRIEF §8, ACCEPTANCE B01–B14, A20).
 *
 * One screen, three states of the same task:
 *   active                status and the end date; no price until the last 3
 *                         days (D16) unless the person asks for it
 *   ending soon           status + the real terms if you want to keep Pro
 *   expired               "No payment was taken. Your records are still here."
 *                         and subscribing is the one dominant action
 *   subscribed            you're covered; manage billing in your store
 * Restore, billing, records, CSV export and account settings are always here
 * and never ask for payment. Terms come from the store and are re-read right
 * before checkout; if they changed, the new terms are shown and nothing is
 * bought until the person taps again.
 */
import { router, useLocalSearchParams, type Href } from 'expo-router';
import React, { useCallback, useEffect, useRef, useState } from 'react';
import { AccessibilityInfo, ActivityIndicator, Platform, ScrollView, StyleSheet, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { AccessActions } from '../../components/access/AccessActions';
import { AccessCloseButton } from '../../components/access/AccessCloseButton';
import { accessScreenStyles as base } from '../../components/access/accessStyles';
import { Pressable } from '../../components/Pressable';
import { Text } from '../../components/Text';
import { accent, surface, text as ink } from '../../constants/designTokens';
import { useAccess } from '../../context/accessValue';
import { useAuth } from '../../context/AuthContext';
import { useProStatus } from '../../context/ProStatusContext';
import { loadAccessOffer, useAccessOffer } from '../../hooks/useAccessOffer';
import { accessTermsCopy, termsChanged, type AccessOfferTerms } from '../../lib/access/accessOffer';
import { emitAccessEvent } from '../../lib/access/accessEvents';
import { formatAccessEnd, isAccessRecapOpen } from '../../lib/access/accessPolicy';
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

export default function AccessScreen() {
    const insets = useSafeAreaInsets();
    const params = useLocalSearchParams<{ source?: string }>();
    const source = typeof params.source === 'string' ? params.source : 'unknown';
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

    // Wrong screen for this state: hand off once, never loop.
    useEffect(() => {
        if (handedOff.current) return;
        if (access.phase === 'not_started' || access.phase === 'eligible') {
            handedOff.current = true;
            router.replace(`/access/start?source=${encodeURIComponent(source)}` as Href);
        } else if (access.phase === 'not_in_pilot') {
            handedOff.current = true;
            dismissModal();
            openPaywall(source as never);
        }
    }, [access.phase, source, openPaywall]);

    const { grant: accessGrant, phase: accessPhase, serverNow } = access;
    useEffect(() => {
        if (!user?.id || !accessGrant || (accessPhase !== 'expired' && accessPhase !== 'ending_soon')) return;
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
        const res = await purchasePackage(fresh.pkg);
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
                    <Pressable ph-label="access.retry" onPress={() => void access.refresh()} accessibilityRole="button"
                        accessibilityLabel={t('Try again')} style={base.quiet}>
                        <Text style={base.quietText}>{t("Couldn't check your access. Try again")}</Text>
                    </Pressable>
                ) : null}
            </View>
        );
    }

    const terms = shownTerms ? accessTermsCopy(shownTerms) : null;
    const ctaLabel = shownTerms
        ? shownTerms.kind === 'intro'
            ? fillTokens(t('Subscribe — {first} for the first month'), { '{first}': shownTerms.firstPriceString })
            : fillTokens(t('Subscribe for {price}/month'), { '{price}': shownTerms.renewalPriceString })
        : t('Subscribe');
    const store = Platform.OS === 'android' ? 'Google Play' : 'Apple';
    const busy = buy.kind === 'checking' || buy.kind === 'buying';

    const actions = (
        <>
            {!subscribed && buy.kind !== 'done' && !showPrice ? null : !subscribed && buy.kind !== 'done' ? (
                <Pressable ph-label="access.subscribe" onPress={handleSubscribe} disabled={busy || !shownTerms}
                    accessibilityRole="button" accessibilityState={{ busy, disabled: busy || !shownTerms }}
                    accessibilityLabel={ctaLabel}
                    style={[expired ? base.cta : styles.ctaSecondary, (busy || !shownTerms) && base.ctaBusy]} testID="access-subscribe">
                    {busy
                        ? <ActivityIndicator color={expired ? accent.onAccent : accent.light} accessibilityLabel={t('Opening your store')} />
                        : <Text style={expired ? base.ctaText : styles.ctaSecondaryText}>{ctaLabel}</Text>}
                </Pressable>
            ) : (
                <Pressable ph-label="access.manage" onPress={() => router.push('/customer-center' as Href)} accessibilityRole="button"
                    accessibilityLabel={t('Manage billing')} style={base.cta} testID="access-manage-primary">
                    <Text style={base.ctaText}>{t('Manage billing')}</Text>
                </Pressable>
            )}
        </>
    );

    return (
        <View style={base.root} testID={`access-${access.phase}`}>
            <ScrollView contentContainerStyle={[base.scroll, { paddingTop: Platform.OS === 'ios' ? 16 : insets.top + 12, paddingBottom: 24 }]}
                showsVerticalScrollIndicator={false}>
                <AccessCloseButton onPress={close} />

                {subscribed || buy.kind === 'done' ? (
                    <>
                        <Text style={base.heading} accessibilityRole="header" maxFontSizeMultiplier={1.6}>{t('You have Stash Pro')}</Text>
                        <Text style={base.subtitle}>{t('Your membership is billed and managed by your store. Everything you set up carries on.')}</Text>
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
                        <Text style={styles.endValue}>{endLabel}</Text>
                        <Text style={base.subtitle}>{t('Nothing is charged when it ends. Subscribe only if you want to keep Pro.')}</Text>
                    </>
                )}

                {recap && (expired || access.phase === 'ending_soon') ? (
                    <View style={styles.card} testID="access-week-summary">
                        <Text style={base.afterLabel}>{t('So far')}</Text>
                        {recap.lines.slice(0, 4).map(line => (
                            <Text key={line.key} style={styles.cardLine}>{fillTokens(t(line.template), line.vars)}</Text>
                        ))}
                    </View>
                ) : null}

                {/* Only while the server actually requires a membership (not in a soft pilot or a pause). */}
                {expired && buy.kind !== 'done' && access.state?.enforcementEnabled ? (
                    <View style={styles.card}>
                        <Text style={base.afterLabel}>{t('Needs a membership')}</Text>
                        <Text style={styles.cardLine}>{t('Logging and scanning new spending, Atlas and Solon, and new plans, bills and goals.')}</Text>
                        <Text style={base.afterLabel}>{t('Always free')}</Text>
                        <Text style={styles.cardLine}>{t('Seeing your records, exporting them, and managing or deleting your account.')}</Text>
                    </View>
                ) : null}

                {!subscribed && buy.kind !== 'done' && !showPrice ? (
                    <View style={base.after} testID="access-terms-later">
                        <Text style={base.afterLabel}>{t('Keep Pro when it ends')}</Text>
                        <Text style={base.afterText}>{t("You'll see what it costs 3 days before your free Pro ends. Nothing is charged unless you choose.")}</Text>
                        <Pressable ph-label="access.price-now" onPress={() => setPriceAsked(true)} accessibilityRole="button"
                            accessibilityLabel={t('See the price now')} style={base.inlineLink} testID="access-price-now">
                            <Text style={base.inlineLinkText}>{t('See the price now')}</Text>
                        </Pressable>
                    </View>
                ) : null}

                {!subscribed && buy.kind !== 'done' && showPrice ? (
                    <View style={base.after} testID="access-terms">
                        <Text style={base.afterLabel}>{expired ? t('Stash Pro membership') : t('Keep Pro when it ends')}</Text>
                        {offer.status === 'loading' && !terms ? (
                            <ActivityIndicator color={ink.secondary} style={base.afterSpinner} accessibilityLabel={t('Loading the price')} />
                        ) : terms ? (
                            <Text style={base.afterText}>{fillTokens(t(terms.template), terms.vars)}</Text>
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
                            <Text style={base.afterNote}>{t("Subscribing now starts your paid month today. Your remaining free days aren't added on.")}</Text>
                        ) : null}
                        <Text style={base.afterNote}>{fillTokens(t('Billed by {store}. Cancel any time in your store settings.'), { '{store}': store })}</Text>
                    </View>
                ) : null}

                {buy.kind === 'changed' || buy.kind === 'failed' ? (
                    <View style={base.notice} accessibilityRole="alert" accessibilityLiveRegion="polite" testID="access-buy-notice">
                        <Text style={base.noticeText}>{buy.message}</Text>
                    </View>
                ) : buy.kind === 'confirming' ? (
                    <View style={styles.pending} accessibilityRole="alert" accessibilityLiveRegion="polite" testID="access-buy-confirming">
                        <Text style={base.noticeText}>{t('Your store accepted the purchase. Stash is confirming your membership; this can take a minute. If it does not appear, tap Restore purchases.')}</Text>
                    </View>
                ) : buy.kind === 'pending' ? (
                    <View style={styles.pending} accessibilityRole="alert" accessibilityLiveRegion="polite" testID="access-buy-pending">
                        <Text style={base.noticeText}>{t('Your purchase is waiting for approval from your store. Your access stays as it is until the store confirms it.')}</Text>
                    </View>
                ) : null}
                {note ? (
                    <Text style={styles.note} accessibilityLiveRegion="polite">{note}</Text>
                ) : null}

                <View style={styles.links}>
                    {grant && isAccessRecapOpen(grant, access.serverNow()) && !expired ? (
                        <LinkRow label={t('See my recap')} onPress={() => router.push('/access/recap' as Href)} testID="access-link-recap" />
                    ) : null}
                    <LinkRow label={t('View my records')} onPress={() => router.replace('/(tabs)' as Href)} testID="access-link-records" />
                    <LinkRow label={busyLink === 'export' ? t('Preparing your export…') : t('Export my transactions (CSV)')}
                        onPress={handleExport} disabled={busyLink !== null} testID="access-link-export" />
                    <LinkRow label={busyLink === 'restore' ? t('Restoring…') : t('Restore purchases')}
                        onPress={handleRestore} disabled={busyLink !== null} testID="access-link-restore" />
                    {!subscribed ? (
                        <LinkRow label={t('Manage billing')} onPress={() => router.push('/customer-center' as Href)} testID="access-link-billing" />
                    ) : null}
                    <LinkRow label={t('Account settings')} onPress={() => router.push('/(tabs)/profile' as Href)} testID="access-link-account" />
                </View>
                <AccessActions placement="inline">{actions}</AccessActions>
            </ScrollView>
            <AccessActions placement="footer">{actions}</AccessActions>
        </View>
    );
}

function LinkRow({ label, onPress, disabled, testID }: { label: string; onPress: () => void; disabled?: boolean; testID: string }) {
    return (
        <Pressable ph-label={`access.${testID}`} onPress={onPress} disabled={disabled} accessibilityRole="button"
            accessibilityLabel={label} accessibilityState={{ disabled: !!disabled }} style={styles.linkRow} testID={testID}>
            <Text style={styles.linkText}>{label}</Text>
            <Text style={styles.chevron} importantForAccessibility="no" accessibilityElementsHidden>›</Text>
        </Pressable>
    );
}

const styles = StyleSheet.create({
    endValue: { marginTop: 6, fontSize: 22, fontFamily: 'Inter_700Bold', color: ink.bright },
    card: { marginTop: 18, padding: 16, borderRadius: 16, backgroundColor: surface.card, gap: 8 },
    cardLine: { fontSize: 15, fontFamily: 'Inter_400Regular', color: ink.primary },
    pending: { marginTop: 18, padding: 14, borderRadius: 14, borderWidth: 1, borderColor: 'rgba(245,158,11,0.35)', backgroundColor: 'rgba(245,158,11,0.10)' },
    note: { marginTop: 14, fontSize: 14, fontFamily: 'Inter_500Medium', color: ink.secondary },
    ctaSecondary: { minHeight: 52, borderRadius: 16, borderWidth: 1, borderColor: 'rgba(16,185,129,0.35)', backgroundColor: accent.wash, alignItems: 'center', justifyContent: 'center', paddingHorizontal: 20 },
    ctaSecondaryText: { fontSize: 16, fontFamily: 'Inter_700Bold', color: accent.light, textAlign: 'center' },
    links: { marginTop: 18, borderTopWidth: StyleSheet.hairlineWidth, borderTopColor: 'rgba(148,163,184,0.18)' },
    linkRow: { minHeight: 48, flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', borderBottomWidth: StyleSheet.hairlineWidth, borderBottomColor: 'rgba(148,163,184,0.12)' },
    linkText: { flex: 1, fontSize: 15, fontFamily: 'Inter_500Medium', color: ink.primary },
    chevron: { fontSize: 20, color: ink.muted, marginLeft: 8 },
});
