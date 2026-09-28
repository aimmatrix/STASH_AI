/**
 * PromoOfferRow — the promo-end offer on the paywall, for the people who had
 * free Pro (lib/promo.ts shouldShowPromoOffer). One quiet, tappable row above
 * the plans: "Your offer: first month £3.99 / Then £6.99 a month. Offer
 * ends 15 October." Tapping opens the App Store with the code filled in, where Apple
 * shows the offer's terms before anything is charged. The plans and the main
 * button below stay exactly as they are, so the paywall keeps one primary
 * action. Renders nothing unless the offer is live and this account qualifies.
 */

import { ChevronRight } from 'lucide-react-native';
import React, { useCallback, useEffect, useRef, useState } from 'react';
import { Alert, Platform, StyleSheet, View, type StyleProp, type ViewStyle } from 'react-native';
import { Pressable } from './Pressable';
import { Text } from './Text';
import { track } from '../lib/analytics';
import { fillTokens, getActiveTranslationLanguage, translateUiString } from '../lib/i18n/translationStore';
import { promoOfferEndLabel, shouldShowPromoOffer, type PromoOffer } from '../lib/promo';
import { loadPromoOffer, loadPromoOfferEligibility, openPromoOffer } from '../lib/promoOffer';

const AMBER = '#F59E0B';

interface PromoOfferRowProps {
    /** The paywall's trigger, for analytics. */
    trigger?: string;
    /** Called once the App Store page has opened (the paywall closes itself). */
    onOpened: () => void;
    /** Called once the row decides to show (the paywall hides its benefits). */
    onShown?: () => void;
    /** Placement in the host layout (margins). */
    style?: StyleProp<ViewStyle>;
}

export function PromoOfferRow({ trigger, onOpened, onShown, style }: PromoOfferRowProps) {
    const [offer, setOffer] = useState<PromoOffer | null>(null);
    // Read through a ref: an inline callback from the host must not re-run
    // the load (and re-send promo_offer_shown) on every host render.
    const onShownRef = useRef(onShown);
    onShownRef.current = onShown;

    useEffect(() => {
        let cancelled = false;
        (async () => {
            const now = new Date();
            const live = await loadPromoOffer(now);
            if (!live || cancelled) return;
            const facts = await loadPromoOfferEligibility();
            if (cancelled) return;
            if (!shouldShowPromoOffer({ now, offer: live, platformOS: Platform.OS, ...facts })) return;
            setOffer(live);
            onShownRef.current?.();
            track('promo_offer_shown', { surface: 'paywall', trigger: trigger ?? null });
        })().catch(() => {
            // A row that fails to load is simply not there.
        });
        return () => {
            cancelled = true;
        };
    }, [trigger]);

    const handlePress = useCallback(() => {
        if (!offer) return;
        openPromoOffer(offer, 'paywall', { trigger: trigger ?? null })
            .then(onOpened)
            .catch(() => {
                Alert.alert(translateUiString("Couldn't open the App Store. Please try again."));
            });
    }, [offer, trigger, onOpened]);

    if (!offer) return null;

    const title = fillTokens(translateUiString('Your offer: first month {price}'), { '{price}': offer.priceString });
    const detail = fillTokens(translateUiString('Then {renewal} a month. Offer ends {date}.'), {
        '{renewal}': offer.renewalPriceString,
        '{date}': promoOfferEndLabel(offer.endsAt, getActiveTranslationLanguage()),
    });

    return (
        <Pressable
            onPress={handlePress}
            accessibilityRole="button"
            accessibilityLabel={`${title}. ${detail}`}
            style={[styles.row, style]}
            testID="promo-offer-row"
        >
            <View style={styles.textWrap}>
                <Text style={styles.title}>{title}</Text>
                <Text style={styles.detail}>{detail}</Text>
            </View>
            <ChevronRight size={18} color={AMBER} />
        </Pressable>
    );
}

const styles = StyleSheet.create({
    row: {
        flexDirection: 'row',
        alignItems: 'center',
        gap: 12,
        borderWidth: 1,
        borderColor: 'rgba(245, 158, 11, 0.4)',
        backgroundColor: 'rgba(245, 158, 11, 0.12)',
        borderRadius: 14,
        paddingHorizontal: 16,
        paddingVertical: 14,
        marginBottom: 16,
    },
    textWrap: {
        flex: 1,
        gap: 3,
    },
    title: {
        fontSize: 15,
        fontFamily: 'Inter_700Bold',
        color: AMBER,
    },
    detail: {
        fontSize: 12,
        lineHeight: 16,
        fontFamily: 'Inter_400Regular',
        color: AMBER,
        opacity: 0.9,
    },
});

export default PromoOfferRow;
