import React from 'react';
import { I18nManager, StyleSheet, View } from 'react-native';
import { ChevronRight } from 'lucide-react-native';
import { Pressable } from '../Pressable';
import { Text } from '../Text';
import { fillTokens, translateUiString } from '../../lib/i18n/translationStore';
import type { ShoppingCardOffer } from '../../lib/shoppingCardState';
import {
    conditionText,
    deliveryText,
    feesText,
    formatMinor,
    impactLine,
    limitText,
    offerA11yLabel,
    offerLinkText,
    statusLineText,
    totalNotConfirmedText,
    totalText,
} from './offerText';

const IMPACT_COLOR = { safe: '#2FD98F', tight: '#F59E0B', save_first: '#F87171' } as const;

interface OfferRowProps {
    offer: ShoppingCardOffer;
    /** The one lead match: a touch more presence than the alternatives. */
    lead?: boolean;
    /** Request price cap in minor units; the limit badge needs this AND a complete total. */
    limitMinor?: number | null;
    /** The money behind the impact line has moved: leave it out. */
    hideImpact?: boolean;
    /** Show the "Buy at {merchant}" link. Only for checked shop-search offers, not legacy AI picks. */
    showLink?: boolean;
    onPress: (offer: ShoppingCardOffer) => void;
}

/**
 * One product offer. The whole row is the tap target (ends in a chevron) and opens the retailer's
 * product page. The quiet "Buy at {merchant}" link names the shop that tap goes to.
 * Nothing is truncated: title, delivery and cost qualifiers wrap for large text and translations.
 *
 * A row whose total is not fully confirmed (delivery or a fee missing) is a real, full-strength
 * result: it says what is missing beside the price and makes NO claim that depends on the missing
 * cost (no total, no limit badge, no leaves-you-X or save-first line).
 */
export const OfferRow = ({ offer, lead, limitMinor, hideImpact, showLink, onPress }: OfferRowProps) => {
    // Every money claim waits for a complete total; a known delivery price alone is not enough.
    const complete = offer.totalComplete && offer.deliveryMinor !== null;
    const impact = complete && !hideImpact ? impactLine(offer) : null;
    const showLimit = complete && !!limitMinor;
    const linkText = showLink ? offerLinkText(offer, impact) : null;
    const condition = conditionText(offer);
    const extras = [deliveryText(offer), feesText(offer), totalText(offer), totalNotConfirmedText(offer)].filter((s): s is string => !!s);

    return (
        <Pressable
            style={[styles.row, lead && styles.rowLead]}
            onPress={() => onPress(offer)}
            accessibilityRole="link"
            accessibilityLabel={offerA11yLabel(offer, impact, linkText)}
            accessibilityHint={fillTokens(translateUiString('Opens the product at {merchant}'), { '{merchant}': offer.merchant })}
        >
            <View style={styles.body}>
                <Text style={[styles.title, lead && styles.titleLead]} translate={false}>{offer.title}</Text>
                <Text style={styles.merchant} translate={false}>
                    {condition ? `${offer.merchant} · ${condition}` : offer.merchant}
                </Text>
                <View style={styles.priceLine}>
                    <Text style={styles.price}>{formatMinor(offer.itemPriceMinor, offer.currency)}</Text>
                    <Text style={styles.extras}>{extras.join(' · ')}</Text>
                </View>
                {impact ? (
                    <Text style={[styles.impact, { color: IMPACT_COLOR[impact.kind] }]}>{impact.text}</Text>
                ) : null}
                {showLimit ? (
                    <View style={styles.limitChip}>
                        <Text style={styles.limitChipText}>{limitText(limitMinor as number, offer.currency)}</Text>
                    </View>
                ) : null}
                <Text style={styles.fresh} translate={false}>{statusLineText(offer)}</Text>
                {linkText ? <Text style={styles.link} translate={false}>{linkText}</Text> : null}
            </View>
            <ChevronRight
                color="#8B95A5"
                size={18}
                strokeWidth={2.2}
                style={I18nManager.isRTL ? styles.chevronRtl : undefined}
            />
        </Pressable>
    );
};

const styles = StyleSheet.create({
    row: {
        flexDirection: 'row',
        alignItems: 'center',
        gap: 8,
        backgroundColor: '#1A2230',
        borderRadius: 10,
        borderWidth: 1,
        borderColor: '#1A2230',
        padding: 12,
        marginBottom: 8,
    },
    rowLead: { borderColor: '#3A4658' },
    body: { flex: 1, gap: 3 },
    title: { color: '#FFF', fontSize: 13, lineHeight: 19, fontWeight: '600' },
    titleLead: { fontSize: 14, lineHeight: 20 },
    merchant: { color: '#8B95A5', fontSize: 12, lineHeight: 18 },
    priceLine: { flexDirection: 'row', flexWrap: 'wrap', alignItems: 'baseline', columnGap: 8 },
    price: { color: '#FFF', fontSize: 16, lineHeight: 22, fontWeight: '700', fontVariant: ['tabular-nums'] },
    extras: { color: '#C7CFDB', fontSize: 12, lineHeight: 18, flexShrink: 1 },
    impact: { fontSize: 12, lineHeight: 18, fontWeight: '600' },
    limitChip: {
        alignSelf: 'flex-start',
        backgroundColor: '#243044',
        borderRadius: 10,
        paddingHorizontal: 8,
        paddingVertical: 3,
        marginTop: 2,
    },
    limitChipText: { color: '#C7CFDB', fontSize: 11, lineHeight: 16, fontWeight: '600' },
    fresh: { color: '#8B95A5', fontSize: 11, lineHeight: 16 },
    link: { color: '#C7CFDB', fontSize: 13, lineHeight: 19, textDecorationLine: 'underline', marginTop: 4 },
    chevronRtl: { transform: [{ scaleX: -1 }] },
});
