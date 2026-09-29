/**
 * Promo-end offer screen — "We don't want to see you go".
 *
 * Opened from the dashboard offer card (components/PromoBanner.tsx) for
 * accounts that had free Pro, 1–15 Oct 2026. One idea (keep Pro), one price
 * (the first month, with the normal price struck through), three things they
 * keep, one button. The button opens the App Store with the offer code filled
 * in; Apple's sheet shows the terms again before anything is charged.
 *
 * Re-checks the offer and eligibility itself, so a stale card, a deep link or
 * a payer can never reach a discount they cannot use: when the offer is off
 * the screen closes and the ordinary paywall opens instead; when it does not
 * apply to this account, the screen just closes.
 * Design: docs/deploy/promo-end-offer-2026-09-28.md (canvas board "Offer screen").
 */

import { useLocalSearchParams } from 'expo-router';
import { Check, X } from 'lucide-react-native';
import React, { useCallback, useEffect, useRef, useState } from 'react';
import { ActivityIndicator, Alert, Platform, ScrollView, StyleSheet, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { Pressable } from '../components/Pressable';
import { Text } from '../components/Text';
import { accent, moneyFont, surface, text as ink } from '../constants/designTokens';
import { useProStatus } from '../context/ProStatusContext';
import { track } from '../lib/analytics';
import { fillTokens, getActiveTranslationLanguage, translateUiString } from '../lib/i18n/translationStore';
import { dismissModal } from '../lib/navigation';
import { promoOfferEndLabel, shouldShowPromoOffer, type PromoOffer } from '../lib/promo';
import { loadPromoOffer, loadPromoOfferEligibility, openPromoOffer } from '../lib/promoOffer';

const AMBER = '#F59E0B';

type ScreenState = { kind: 'loading' } | { kind: 'ready'; offer: PromoOffer };

export default function PromoOfferScreen() {
    const insets = useSafeAreaInsets();
    const { openPaywall } = useProStatus();
    const params = useLocalSearchParams<{ source?: string }>();
    const source = typeof params.source === 'string' ? params.source : 'unknown';
    const [state, setState] = useState<ScreenState>({ kind: 'loading' });
    const [opening, setOpening] = useState(false);
    // The fallback must not re-run if the context hands out a new function.
    const openPaywallRef = useRef(openPaywall);
    openPaywallRef.current = openPaywall;

    useEffect(() => {
        let cancelled = false;
        (async () => {
            const now = new Date();
            const offer = await loadPromoOffer(now);
            const facts = offer ? await loadPromoOfferEligibility() : null;
            if (cancelled) return;
            if (offer && facts && shouldShowPromoOffer({ now, offer, platformOS: Platform.OS, ...facts })) {
                setState({ kind: 'ready', offer });
                track('promo_offer_shown', { surface: 'screen', source });
                return;
            }
            dismissModal();
            // Offer switched off or expired: the plain paywall is the honest
            // fallback. An account it does not apply to (a subscriber, a comp,
            // a running grant) just goes back where it came from.
            if (!offer) openPaywallRef.current('promo_offer_unavailable');
        })().catch(() => {
            if (!cancelled) dismissModal();
        });
        return () => {
            cancelled = true;
        };
    }, [source]);

    const handleKeepPro = useCallback(() => {
        if (state.kind !== 'ready' || opening) return;
        setOpening(true);
        openPromoOffer(state.offer, 'screen', { source })
            .then(() => dismissModal())
            .catch(() => {
                Alert.alert(translateUiString("Couldn't open the App Store. Please try again."));
            })
            .finally(() => setOpening(false));
    }, [state, opening, source]);

    const handleNotNow = useCallback(() => {
        track('promo_offer_dismissed', { surface: 'screen', source });
        dismissModal();
    }, [source]);

    if (state.kind === 'loading') {
        return (
            <View style={[styles.root, styles.center]}>
                <ActivityIndicator color={ink.secondary} />
            </View>
        );
    }

    const { offer } = state;
    const date = promoOfferEndLabel(offer.endsAt, getActiveTranslationLanguage());
    const keepLines = [
        translateUiString('Unlimited Atlas chats'),
        translateUiString('Screenshot your bank app to log spending'),
        translateUiString('Solon calls and your cashflow forecast'),
    ];
    const ctaLabel = fillTokens(translateUiString('Keep Pro for {price}'), { '{price}': offer.priceString });

    return (
        <View style={styles.root}>
            <ScrollView
                contentContainerStyle={[styles.scroll, { paddingTop: insets.top + 12, paddingBottom: insets.bottom + 24 }]}
                showsVerticalScrollIndicator={false}
            >
                <View style={styles.topRow}>
                    <Pressable
                        ph-label="promo-offer.close"
                        onPress={handleNotNow}
                        hitSlop={12}
                        accessibilityRole="button"
                        accessibilityLabel={translateUiString('Close')}
                        style={styles.close}
                        testID="promo-offer-close"
                    >
                        <X size={16} color={ink.secondary} strokeWidth={2.4} />
                    </Pressable>
                </View>

                <View style={styles.pill}>
                    <Text style={styles.pillText}>
                        {fillTokens(translateUiString('Your offer · ends {date}'), { '{date}': date })}
                    </Text>
                </View>
                <Text style={styles.heading} accessibilityRole="header">
                    {translateUiString("We don't want to see you go")}
                </Text>
                <Text style={styles.subtitle}>
                    {translateUiString('Your free Pro has ended, and everything you set up is still here.')}
                </Text>

                <View style={styles.priceCard}>
                    <Text style={styles.priceLabel}>{translateUiString('First month')}</Text>
                    <View style={styles.priceRow}>
                        <Text style={styles.price} numberOfLines={1} adjustsFontSizeToFit minimumFontScale={0.5}>
                            {offer.priceString}
                        </Text>
                        <Text style={styles.priceWas}>{offer.renewalPriceString}</Text>
                    </View>
                    <Text style={styles.priceTerms}>
                        {fillTokens(translateUiString('Then {renewal} a month. Cancel any time.'), {
                            '{renewal}': offer.renewalPriceString,
                        })}
                    </Text>
                </View>

                <Text style={styles.eyebrow}>{translateUiString('What you keep')}</Text>
                <View style={styles.keepList}>
                    {keepLines.map(line => (
                        <View key={line} style={styles.keepRow}>
                            <View style={styles.keepCheck}>
                                <Check size={14} color={accent.base} strokeWidth={3} />
                            </View>
                            <Text style={styles.keepText}>{line}</Text>
                        </View>
                    ))}
                </View>

                <View style={styles.spacer} />

                <Pressable
                    ph-label="promo-offer.keep"
                    onPress={handleKeepPro}
                    disabled={opening}
                    accessibilityRole="button"
                    accessibilityLabel={ctaLabel}
                    style={[styles.cta, opening && styles.ctaBusy]}
                    testID="promo-offer-keep-pro"
                >
                    {opening ? <ActivityIndicator color={accent.onAccent} /> : <Text style={styles.ctaText}>{ctaLabel}</Text>}
                </Pressable>
                <Text style={styles.fine}>
                    {fillTokens(
                        translateUiString('Opens the App Store with your offer filled in. Renews at {renewal} a month until you cancel.'),
                        { '{renewal}': offer.renewalPriceString },
                    )}
                </Text>
                {!opening ? (
                    <Pressable
                        ph-label="promo-offer.not-now"
                        onPress={handleNotNow}
                        accessibilityRole="button"
                        accessibilityLabel={translateUiString('Not now')}
                        style={styles.notNow}
                        testID="promo-offer-not-now"
                    >
                        <Text style={styles.notNowText}>{translateUiString('Not now')}</Text>
                    </Pressable>
                ) : null}
            </ScrollView>
        </View>
    );
}

const styles = StyleSheet.create({
    root: {
        flex: 1,
        backgroundColor: surface.screen,
    },
    center: {
        alignItems: 'center',
        justifyContent: 'center',
    },
    scroll: {
        flexGrow: 1,
        paddingHorizontal: 24,
    },
    topRow: {
        flexDirection: 'row',
        justifyContent: 'flex-end',
    },
    close: {
        width: 36,
        height: 36,
        borderRadius: 18,
        backgroundColor: surface.card,
        alignItems: 'center',
        justifyContent: 'center',
    },
    pill: {
        alignSelf: 'flex-start',
        marginTop: 12,
        paddingHorizontal: 10,
        paddingVertical: 6,
        borderRadius: 999,
        backgroundColor: 'rgba(245, 158, 11, 0.14)',
    },
    pillText: {
        fontSize: 12,
        fontFamily: 'Inter_700Bold',
        letterSpacing: 0.4,
        textTransform: 'uppercase',
        color: AMBER,
    },
    heading: {
        marginTop: 14,
        fontSize: 32,
        lineHeight: 38,
        letterSpacing: -0.6,
        fontFamily: 'Inter_700Bold',
        color: ink.primary,
    },
    subtitle: {
        marginTop: 14,
        fontSize: 15,
        lineHeight: 22,
        fontFamily: 'Inter_400Regular',
        color: ink.secondary,
    },
    priceCard: {
        marginTop: 28,
        padding: 22,
        borderRadius: 20,
        borderWidth: 1,
        borderColor: 'rgba(245, 158, 11, 0.35)',
        backgroundColor: surface.card,
        gap: 10,
    },
    priceLabel: {
        fontSize: 13,
        fontFamily: 'Inter_500Medium',
        color: ink.secondary,
    },
    priceRow: {
        flexDirection: 'row',
        alignItems: 'baseline',
        flexWrap: 'wrap',
        gap: 12,
    },
    price: {
        fontSize: 48,
        lineHeight: 54,
        fontFamily: moneyFont,
        color: AMBER,
    },
    priceWas: {
        fontSize: 18,
        fontFamily: moneyFont,
        color: '#66748c',
        textDecorationLine: 'line-through',
    },
    priceTerms: {
        fontSize: 14,
        lineHeight: 20,
        fontFamily: 'Inter_400Regular',
        color: '#c9ced6',
    },
    eyebrow: {
        marginTop: 28,
        fontSize: 13,
        letterSpacing: 0.4,
        textTransform: 'uppercase',
        fontFamily: 'Inter_700Bold',
        color: ink.secondary,
    },
    keepList: {
        marginTop: 14,
        gap: 14,
    },
    keepRow: {
        flexDirection: 'row',
        alignItems: 'center',
        gap: 12,
    },
    keepCheck: {
        width: 26,
        height: 26,
        borderRadius: 13,
        backgroundColor: 'rgba(16, 185, 129, 0.16)',
        alignItems: 'center',
        justifyContent: 'center',
    },
    keepText: {
        flex: 1,
        fontSize: 15,
        lineHeight: 21,
        fontFamily: 'Inter_400Regular',
        color: ink.primary,
    },
    spacer: {
        flexGrow: 1,
        minHeight: 28,
    },
    cta: {
        minHeight: 56,
        borderRadius: 16,
        backgroundColor: accent.base,
        alignItems: 'center',
        justifyContent: 'center',
        paddingHorizontal: 20,
    },
    ctaBusy: {
        opacity: 0.8,
    },
    ctaText: {
        fontSize: 17,
        fontFamily: 'Inter_700Bold',
        color: accent.onAccent,
    },
    fine: {
        marginTop: 10,
        fontSize: 12,
        lineHeight: 17,
        textAlign: 'center',
        fontFamily: 'Inter_400Regular',
        color: ink.muted,
    },
    notNow: {
        marginTop: 6,
        minHeight: 44,
        alignItems: 'center',
        justifyContent: 'center',
    },
    notNowText: {
        fontSize: 15,
        fontFamily: 'Inter_500Medium',
        color: ink.secondary,
    },
});
