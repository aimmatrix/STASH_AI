/**
 * PromoBanner — the dashboard banner for the "all Pro features free" promo,
 * which ends 2026-10-01 00:00 UTC (lib/promo.ts). The grant itself is
 * server-side (every profile gets a Pro window — lib/subscription.ts /
 * lib/serverGrant.ts); this component only announces it and, as the end
 * approaches, converts it. Three phases, decided by lib/promo.ts:
 *
 *   quiet     — more than 7 days left: the original announcement (green).
 *   countdown — 7 days or fewer: "Your free Pro ends in N days", the user's
 *               own numbers for what switches off, and a one-tap Keep Pro
 *               that opens the paywall (amber).
 *   expired   — up to 14 days after the end, accounts that had the promo:
 *               "Your free Pro has ended", data-is-still-here reassurance,
 *               same Keep Pro (amber).
 *
 * When the promo-end offer is live (lib/promo.ts parsePromoOffer — switched on
 * from RevenueCat metadata), the expired phase becomes an offer card instead:
 * the first-month price in a badge, "We don't want to see you go", the terms
 * and a chevron; tapping it opens the offer screen (app/promo-offer.tsx). It
 * never shows during the countdown (redeeming then would start the paid month
 * on top of free days).
 * Without a live offer nothing changes.
 *
 * Hidden for real RevenueCat subscribers in every phase — they are not losing
 * anything. Each phase has its own one-time dismissal so someone who waved
 * away the announcement still sees the countdown, and someone who waved away
 * the early countdown still sees the final day and the expiry.
 *
 * Mirrors the mint-accent banner language used by the map-mode banner in
 * app/assistant/[id].tsx (styles.mapModeBanner) and uses the shared Pressable
 * (components/Pressable.tsx) — NOT react-native's, per the repo-wide iOS
 * Fabric workaround.
 */

import { router } from 'expo-router';
import { ChevronRight, Crown, Sparkles, X } from 'lucide-react-native';
import React, { useCallback, useEffect, useRef, useState } from 'react';
import { Platform, StyleSheet, View } from 'react-native';
import AsyncStorage from '@react-native-async-storage/async-storage';
import { Pressable } from '../components/Pressable';
import { Text } from '../components/Text';
import { moneyFont } from '../constants/designTokens';
import { useProStatus } from '../context/ProStatusContext';
import { track } from '../lib/analytics';
import { noteBusySurface } from '../lib/analyticsBus';
import { getActiveTranslationLanguage, translateUiString } from '../lib/i18n/translationStore';
import { getSubscriptionStatus } from '../lib/subscription';
import { subscribeToSubscriptionChanges } from '../lib/subscriptionEvents';
import {
    promoCountdownTitle,
    promoDaysLeft,
    promoLossLines,
    promoOfferEndLabel,
    promoPhase,
    shouldShowPromoExpiryBanner,
    shouldShowPromoOffer,
    type PromoOffer,
    type PromoPhase,
} from '../lib/promo';
import { loadPromoExpiryData, type PromoExpiryData } from '../lib/promoExpiryData';
import { loadPromoOffer } from '../lib/promoOffer';

const DISMISS_KEYS = {
    quiet: '@stashai:promo_aug2026_banner_dismissed',
    countdown: '@stashai:promo_expiry_countdown_dismissed',
    final: '@stashai:promo_expiry_final_dismissed',
    expired: '@stashai:promo_expiry_expired_dismissed',
    // The promo-end offer has its own: closing "Your free Pro has ended"
    // before the offer went live must not hide the offer.
    expiredOffer: '@stashai:promo_offer_expired_dismissed',
} as const;

type DismissKey = keyof typeof DISMISS_KEYS;

/** The countdown's last day gets its own dismissal so an early dismiss can't hide it. */
function dismissKeyFor(phase: PromoPhase, now: Date): DismissKey | null {
    if (phase === 'quiet') return 'quiet';
    if (phase === 'countdown') return promoDaysLeft(now) <= 1 ? 'final' : 'countdown';
    if (phase === 'expired') return 'expired';
    return null;
}

function fillTemplate(template: string, vars: Record<string, string>): string {
    return Object.entries(vars).reduce(
        (acc, [token, value]) => acc.split(token).join(value),
        translateUiString(template),
    );
}

const GREEN = '#10B981';
const AMBER = '#F59E0B';

interface Shown {
    phase: Exclude<PromoPhase, 'over'>;
    dismissKey: DismissKey;
    daysLeft: number;
    title: string;
    lines: string[];
    introPriceString: string | null;
    offer: PromoOffer | null;
}

export const PromoBanner = React.memo(function PromoBanner() {
    const { openPaywall } = useProStatus();
    const [shown, setShown] = useState<Shown | null>(null);
    // Bumped when a purchase or restore lands (e.g. back from redeeming the
    // offer in the App Store), so a new subscriber's banner goes away.
    const [recheck, setRecheck] = useState(0);
    // The same event also fires when someone edits a tracked bill, so the
    // "shown" event is counted once per mount and phase, not per re-check.
    const trackedShown = useRef<string | null>(null);
    // Closed while a re-check was already in flight: that run must not bring it back.
    const dismissedThisMount = useRef(new Set<DismissKey>());

    useEffect(() => subscribeToSubscriptionChanges(() => setRecheck(n => n + 1)), []);

    // The countdown, expired and offer cards are a Pro conversion moment: while one
    // is up, the optional feedback prompt (components/FeedbackPromptCard.tsx) stays
    // away instead of talking over it. Only a flag; nothing here changes the banner.
    const shownPhase = shown ? shown.phase : null;
    useEffect(() => {
        noteBusySurface('promo_banner', shownPhase != null && shownPhase !== 'quiet');
    }, [shownPhase]);
    useEffect(() => () => noteBusySurface('promo_banner', false), []);

    useEffect(() => {
        let cancelled = false;

        (async () => {
            try {
                const now = new Date();
                const phase = promoPhase(now);
                const baseKey = dismissKeyFor(phase, now);
                if (phase === 'over' || !baseKey) return;

                const baseDismissed = (await AsyncStorage.getItem(DISMISS_KEYS[baseKey])) === '1';
                if (cancelled) return;
                // The offer only runs after the end (lib/promo.ts). Read it before
                // honouring a dismissal, which belongs to the plain banner.
                const liveOffer = phase === 'expired' ? await loadPromoOffer(now) : null;
                if (cancelled) return;
                if (baseDismissed && !liveOffer) {
                    setShown(null);
                    return;
                }

                const status = await getSubscriptionStatus();
                if (cancelled) return;

                // The quiet phase needs nothing personal; the conversion phases
                // fetch the user's own numbers and the intro price.
                let data: PromoExpiryData | null = null;
                if (phase !== 'quiet') {
                    data = await loadPromoExpiryData();
                    if (cancelled) return;
                }

                const visible = shouldShowPromoExpiryBanner({
                    now,
                    customerInfo: status.customerInfo,
                    accountCreatedAt: data?.accountCreatedAt ?? null,
                    openEndedPro: data?.openEndedPro ?? false,
                    grantedProUntil: data?.grantedProUntil ?? null,
                });
                if (!visible) {
                    setShown(null);
                    return;
                }

                const offer = liveOffer && shouldShowPromoOffer({
                    now,
                    offer: liveOffer,
                    platformOS: Platform.OS,
                    customerInfo: status.customerInfo,
                    accountCreatedAt: data?.accountCreatedAt ?? null,
                    openEndedPro: data?.openEndedPro ?? false,
                    grantedProUntil: data?.grantedProUntil ?? null,
                })
                    ? liveOffer
                    : null;
                const dismissKey: DismissKey = offer ? 'expiredOffer' : baseKey;
                const dismissed = offer
                    ? (await AsyncStorage.getItem(DISMISS_KEYS.expiredOffer)) === '1'
                    : baseDismissed;
                if (cancelled) return;
                if (dismissed) {
                    setShown(null);
                    return;
                }
                const offerVars = offer
                    ? {
                          '{price}': offer.priceString,
                          '{renewal}': offer.renewalPriceString,
                          '{date}': promoOfferEndLabel(offer.endsAt, getActiveTranslationLanguage()),
                      }
                    : null;

                let title: string;
                let lines: string[] = [];
                if (phase === 'quiet') {
                    title = translateUiString('All Pro features are free 🎉');
                    lines = [
                        translateUiString(
                            'Everything is unlocked for everyone until 30 September — unlimited Atlas, Solon calls, cashflow and more.',
                        ),
                    ];
                } else if (phase === 'countdown') {
                    const t = promoCountdownTitle(now);
                    title = fillTemplate(t.template, t.vars);
                    const personal = promoLossLines(data?.signals ?? { atlasChatsThisMonth: 0, importedTransactions: 0 });
                    lines = personal.length
                        ? personal.map(l => fillTemplate(l.template, l.vars))
                        : [translateUiString('Keep unlimited Atlas, screenshot scan, Solon calls and the cashflow forecast.')];
                } else if (offerVars) {
                    title = translateUiString("We don't want to see you go");
                    lines = [fillTemplate('Then {renewal} a month. Offer ends {date}.', offerVars)];
                } else {
                    title = translateUiString('Your free Pro has ended');
                    lines = [
                        translateUiString(
                            'Your data is all still here. Atlas is back to 5 messages a day and the forecast is locked until you keep Pro.',
                        ),
                    ];
                }

                if (dismissedThisMount.current.has(dismissKey)) return;
                setShown({
                    phase,
                    dismissKey,
                    daysLeft: promoDaysLeft(now),
                    title,
                    lines,
                    introPriceString: data?.introPriceString ?? null,
                    offer,
                });
                const shownKey = `${phase}:${offer ? 'offer' : 'plain'}`;
                if (phase !== 'quiet' && trackedShown.current !== shownKey) {
                    trackedShown.current = shownKey;
                    track('promo_expiry_banner_shown', {
                        phase,
                        has_intro_price: !!data?.introPriceString,
                        has_offer: !!offer,
                    });
                }
            } catch {
                // Any failure (AsyncStorage, RevenueCat, Supabase) — stay hidden.
                // This is a banner, never worth surfacing an error state for.
            }
        })();

        return () => {
            cancelled = true;
        };
    }, [recheck]);

    const handleDismiss = useCallback(() => {
        if (!shown) return;
        dismissedThisMount.current.add(shown.dismissKey);
        AsyncStorage.setItem(DISMISS_KEYS[shown.dismissKey], '1').catch(() => {});
        setShown(null);
    }, [shown]);

    const handleKeepPro = useCallback(() => {
        if (!shown) return;
        track('promo_expiry_keep_pro_tapped', {
            phase: shown.phase,
            has_intro_price: !!shown.introPriceString,
            has_offer: !!shown.offer,
        });
        if (shown.offer) {
            router.push({ pathname: '/promo-offer', params: { source: 'banner' } });
            return;
        }
        openPaywall('promo_expiry');
    }, [shown, openPaywall]);

    if (!shown) return null;

    if (shown.offer) {
        const detail = shown.lines[0] ?? '';
        return (
            <View style={styles.offerWrap} testID="promo-banner">
                <Pressable
                    ph-label="promo-banner.keep"
                    onPress={handleKeepPro}
                    accessibilityRole="button"
                    accessibilityLabel={`${shown.title}. ${detail}`}
                    style={styles.offerCard}
                    testID="promo-banner-keep-pro"
                >
                    <View style={styles.offerBadge}>
                        <Text style={styles.offerBadgePrice} numberOfLines={1} adjustsFontSizeToFit minimumFontScale={0.55}>
                            {shown.offer.priceString}
                        </Text>
                        <Text style={styles.offerBadgeLabel} numberOfLines={1} adjustsFontSizeToFit minimumFontScale={0.7}>
                            {translateUiString('First month')}
                        </Text>
                    </View>
                    <View style={styles.offerText}>
                        <Text style={styles.offerTitle}>{shown.title}</Text>
                        <Text style={styles.offerDetail}>{detail}</Text>
                    </View>
                    <ChevronRight size={18} color={AMBER} />
                </Pressable>
                <Pressable
                    ph-label="promo-banner.dismiss"
                    onPress={handleDismiss}
                    hitSlop={10}
                    style={styles.offerDismiss}
                    accessibilityRole="button"
                    accessibilityLabel={translateUiString('Dismiss Pro reminder')}
                    testID="promo-banner-dismiss"
                >
                    <X size={14} color="#66748c" />
                </Pressable>
            </View>
        );
    }

    const converting = shown.phase !== 'quiet';
    const accent = converting ? AMBER : GREEN;
    const tone = converting ? styles.amber : styles.green;
    const ctaLabel = shown.introPriceString
        ? fillTemplate('Keep Pro from {price}', { '{price}': shown.introPriceString })
        : translateUiString('Keep Pro');

    return (
        <View style={[styles.banner, tone]} testID="promo-banner" accessibilityRole="summary">
            {converting ? <Crown size={18} color={accent} /> : <Sparkles size={18} color={accent} />}
            <View style={styles.textWrap}>
                <View style={styles.titleRow}>
                    <Text style={[styles.title, { color: accent }]}>{shown.title}</Text>
                    {shown.phase === 'quiet' ? (
                        <View style={[styles.chip, styles.chipGreen]}>
                            <Text style={[styles.chipText, { color: accent }]}>
                                {fillTemplate('{days} days left', { '{days}': String(shown.daysLeft) })}
                            </Text>
                        </View>
                    ) : null}
                </View>
                {shown.lines.map(line => (
                    <Text key={line} style={[styles.body, { color: accent }]}>
                        {line}
                    </Text>
                ))}
                {converting ? (
                    <View style={styles.ctaRow}>
                        <Pressable
                            ph-label="promo-banner.keep"
                            onPress={handleKeepPro}
                            accessibilityRole="button"
                            accessibilityLabel={ctaLabel}
                            style={[styles.cta, { backgroundColor: accent }]}
                            testID="promo-banner-keep-pro"
                        >
                            <Text style={styles.ctaText}>{ctaLabel}</Text>
                        </Pressable>
                        {shown.introPriceString ? (
                            <Text style={[styles.offer, { color: accent }]}>
                                {fillTemplate('Intro offer: {price} to start', { '{price}': shown.introPriceString })}
                            </Text>
                        ) : null}
                    </View>
                ) : null}
            </View>
            <Pressable
                ph-label="promo-banner.dismiss"
                onPress={handleDismiss}
                hitSlop={10}
                accessibilityRole="button"
                accessibilityLabel={translateUiString(converting ? 'Dismiss Pro reminder' : 'Dismiss promo banner')}
                testID="promo-banner-dismiss"
            >
                <X size={16} color={accent} />
            </Pressable>
        </View>
    );
});

const styles = StyleSheet.create({
    banner: {
        flexDirection: 'row',
        alignItems: 'flex-start',
        gap: 10,
        borderWidth: 1,
        borderRadius: 14,
        paddingHorizontal: 14,
        paddingVertical: 12,
        marginBottom: 12,
    },
    green: {
        backgroundColor: 'rgba(16, 185, 129, 0.12)',
        borderColor: 'rgba(16, 185, 129, 0.25)',
    },
    amber: {
        backgroundColor: 'rgba(245, 158, 11, 0.12)',
        borderColor: 'rgba(245, 158, 11, 0.3)',
    },
    textWrap: {
        flex: 1,
        gap: 4,
    },
    titleRow: {
        flexDirection: 'row',
        alignItems: 'center',
        flexWrap: 'wrap',
        gap: 8,
    },
    title: {
        fontSize: 14,
        fontFamily: 'Inter_700Bold',
    },
    body: {
        fontSize: 12,
        opacity: 0.85,
        lineHeight: 16,
        fontFamily: 'Inter_400Regular',
    },
    chip: {
        borderRadius: 8,
        paddingHorizontal: 6,
        paddingVertical: 2,
    },
    chipGreen: {
        backgroundColor: 'rgba(16, 185, 129, 0.2)',
    },
    chipText: {
        fontSize: 10,
        fontFamily: 'Inter_700Bold',
    },
    ctaRow: {
        flexDirection: 'row',
        alignItems: 'center',
        flexWrap: 'wrap',
        gap: 10,
        marginTop: 6,
    },
    cta: {
        borderRadius: 10,
        paddingHorizontal: 14,
        paddingVertical: 8,
    },
    ctaText: {
        fontSize: 13,
        color: '#0B0F14',
        fontFamily: 'Inter_700Bold',
    },
    offer: {
        fontSize: 11,
        fontFamily: 'Inter_400Regular',
        opacity: 0.9,
    },
    offerWrap: {
        marginBottom: 12,
    },
    offerCard: {
        flexDirection: 'row',
        alignItems: 'center',
        gap: 14,
        borderWidth: 1,
        borderColor: 'rgba(245, 158, 11, 0.35)',
        backgroundColor: '#121b2c',
        borderRadius: 16,
        padding: 14,
    },
    offerBadge: {
        width: 64,
        height: 64,
        paddingHorizontal: 5,
        borderRadius: 14,
        backgroundColor: 'rgba(245, 158, 11, 0.14)',
        alignItems: 'center',
        justifyContent: 'center',
        gap: 2,
    },
    offerBadgePrice: {
        fontSize: 17,
        fontFamily: moneyFont,
        color: AMBER,
    },
    offerBadgeLabel: {
        fontSize: 10,
        fontFamily: 'Inter_500Medium',
        color: AMBER,
        textAlign: 'center',
    },
    offerText: {
        flex: 1,
        gap: 4,
        paddingRight: 10,
    },
    offerTitle: {
        fontSize: 15,
        lineHeight: 20,
        fontFamily: 'Inter_700Bold',
        color: '#f2f0ea',
    },
    offerDetail: {
        fontSize: 12,
        lineHeight: 16,
        fontFamily: 'Inter_400Regular',
        color: '#8493a8',
    },
    offerDismiss: {
        position: 'absolute',
        top: 6,
        right: 6,
        width: 28,
        height: 28,
        alignItems: 'center',
        justifyContent: 'center',
    },
});

export default PromoBanner;
