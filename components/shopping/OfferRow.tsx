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
    freshnessText,
    impactLine,
    limitText,
    offerA11yLabel,
    totalText,
} from './offerText';

const IMPACT_COLOR = { safe: '#2FD98F', tight: '#F59E0B', save_first: '#F87171' } as const;

interface OfferRowProps {
    offer: ShoppingCardOffer;
    /** The one lead match: a touch more presence than the alternatives. */
    lead?: boolean;
    /** Delivery-not-confirmed rows: quieter, and no limit badge or impact claim. */
    muted?: boolean;
    /** Request price cap in minor units; the limit badge needs this AND a complete total. */
    limitMinor?: number | null;
    onPress: (offer: ShoppingCardOffer) => void;
}

/**
 * One product offer. The whole row is the tap target (ends in a chevron) and opens the offer.
 * Nothing is truncated: title, delivery and cost qualifiers wrap for large text and translations.
 */
export const OfferRow = ({ offer, lead, muted, limitMinor, onPress }: OfferRowProps) => {
    const impact = muted ? null : impactLine(offer);
    const showLimit = !muted && !!limitMinor && offer.totalComplete;
    const condition = conditionText(offer);
    const extras = [deliveryText(offer), feesText(offer), totalText(offer)].filter((s): s is string => !!s);

    return (
        <Pressable
            style={[styles.row, lead && styles.rowLead, muted && styles.rowMuted]}
            onPress={() => onPress(offer)}
            accessibilityRole="link"
            accessibilityLabel={offerA11yLabel(offer, impact)}
            accessibilityHint={fillTokens(translateUiString('Opens the product at {merchant}'), { '{merchant}': offer.merchant })}
        >
            <View style={styles.body}>
                <Text style={[styles.title, lead && styles.titleLead]}>{offer.title}</Text>
                <Text style={styles.merchant}>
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
                <Text style={styles.fresh}>{freshnessText(offer)}</Text>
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
    rowMuted: { backgroundColor: '#141B27', borderColor: '#141B27' },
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
    fresh: { color: '#5A6475', fontSize: 11, lineHeight: 16 },
    chevronRtl: { transform: [{ scaleX: -1 }] },
});
