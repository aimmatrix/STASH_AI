import React from 'react';
import { I18nManager, StyleSheet, View } from 'react-native';
import { ChevronRight } from 'lucide-react-native';
import { Pressable } from '../Pressable';
import { Text } from '../Text';
import { fillTokens, translateUiString } from '../../lib/i18n/translationStore';
import type { ShoppingCardOffer } from '../../lib/shoppingCardState';
import { accent, mark, moneyFont, radius, surface, text as textTok } from '../../constants/designTokens';
import {
    conditionText,
    formatMinor,
    impactLine,
    offerA11yLabel,
    offerCanBuy,
    offerLinkText,
    rowCostParts,
    rowNoteText,
    rowPriceMinor,
} from './offerText';

const IMPACT_COLOR = { safe: accent.light, tight: mark.subscription, save_first: '#F87171' } as const;

interface OfferRowProps {
    offer: ShoppingCardOffer;
    /** The one lead match: it carries the card's only filled button. */
    lead?: boolean;
    /** The money behind the impact line has moved: leave it out. */
    hideImpact?: boolean;
    /** Show the "Buy at {merchant}" button. Only for checked shop-search offers, not legacy AI picks. */
    showLink?: boolean;
    onPress: (offer: ShoppingCardOffer) => void;
}

/**
 * One product offer. The whole row is one tap target that opens the retailer's product page:
 * the lead says where that goes on its button, every other row ends in a chevron.
 * Nothing is truncated: title, delivery and cost qualifiers wrap for large text and translations.
 *
 * The price is what the shopper pays in all once every part is confirmed. A row whose total is
 * not fully confirmed is still a real, full-strength result: it shows the item price, says what is
 * missing, and makes NO claim that depends on the missing cost (no leaves-you-X or save-first line).
 */
export const OfferRow = ({ offer, lead, hideImpact, showLink, onPress }: OfferRowProps) => {
    // Every money claim waits for a complete total; a known delivery price alone is not enough.
    const complete = offer.totalComplete && offer.deliveryMinor !== null;
    const impact = complete && !hideImpact ? impactLine(offer) : null;
    const linkText = showLink ? offerLinkText(offer, impact) : null;
    const condition = conditionText(offer);
    const detail = [offer.merchant, condition, ...rowCostParts(offer)].filter((s): s is string => !!s).join(' · ');
    const note = rowNoteText(offer);
    const button = lead && linkText ? linkText : null;
    const canBuy = offerCanBuy(impact);

    return (
        <Pressable
            style={[styles.row, lead && styles.rowLead]}
            onPress={() => onPress(offer)}
            accessibilityRole="link"
            accessibilityLabel={offerA11yLabel(offer, impact, linkText)}
            accessibilityHint={fillTokens(translateUiString('Opens the product at {merchant}'), { '{merchant}': offer.merchant })}
        >
            <View style={styles.body}>
                <View style={styles.line}>
                    <Text style={[styles.title, lead && styles.titleLead]} translate={false}>{offer.title}</Text>
                    <Text style={[styles.price, lead && styles.priceLead]}>{formatMinor(rowPriceMinor(offer), offer.currency)}</Text>
                </View>
                <View style={styles.line}>
                    <Text style={styles.detail} translate={false}>{detail}</Text>
                    {impact && !lead ? (
                        <Text style={[styles.impactShort, I18nManager.isRTL && styles.impactShortRtl, { color: IMPACT_COLOR[impact.kind] }]}>{impact.short}</Text>
                    ) : null}
                </View>
                {impact && lead ? (
                    <Text style={[styles.impact, { color: IMPACT_COLOR[impact.kind] }]}>{impact.text}</Text>
                ) : null}
                {note ? <Text style={styles.note} translate={false}>{note}</Text> : null}
                {button ? (
                    <View style={[styles.button, !canBuy && styles.buttonQuiet]}>
                        <Text style={[styles.buttonText, !canBuy && styles.buttonTextQuiet]} translate={false}>{button}</Text>
                    </View>
                ) : null}
            </View>
            {button ? null : (
                <ChevronRight
                    color={textTok.secondary}
                    size={18}
                    strokeWidth={2.2}
                    style={I18nManager.isRTL ? styles.chevronRtl : undefined}
                />
            )}
        </Pressable>
    );
};

const styles = StyleSheet.create({
    row: {
        flexDirection: 'row',
        alignItems: 'center',
        gap: 6,
        minHeight: 72,
        backgroundColor: surface.subtle,
        borderRadius: radius.control,
        paddingVertical: 12,
        paddingStart: 12,
        paddingEnd: 8,
    },
    rowLead: { paddingEnd: 12 },
    body: { flex: 1, gap: 2 },
    line: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'baseline', gap: 12 },
    title: { flex: 1, color: textTok.primary, fontSize: 14, lineHeight: 20, fontWeight: '600' },
    titleLead: { fontSize: 15 },
    price: { color: textTok.primary, fontSize: 14, lineHeight: 20, fontFamily: moneyFont, fontVariant: ['tabular-nums'] },
    priceLead: { fontSize: 15 },
    detail: { flex: 1, color: textTok.secondary, fontSize: 13, lineHeight: 18 },
    impactShort: { flexShrink: 1, fontSize: 12, lineHeight: 18, fontWeight: '600', textAlign: 'right' },
    // The line ends at the price side; in RTL that side is the left (same flip as the chevron).
    impactShortRtl: { textAlign: 'left' },
    impact: { fontSize: 13, lineHeight: 18, fontWeight: '600', marginTop: 2 },
    note: { color: textTok.secondary, fontSize: 12, lineHeight: 16, marginTop: 2 },
    button: {
        minHeight: 44,
        marginTop: 10,
        borderRadius: radius.control,
        backgroundColor: accent.base,
        alignItems: 'center',
        justifyContent: 'center',
        paddingHorizontal: 14,
    },
    buttonQuiet: { backgroundColor: 'transparent', borderWidth: 1, borderColor: 'rgba(148,163,184,0.22)' },
    buttonText: { color: accent.onAccent, fontSize: 15, fontWeight: '700' },
    buttonTextQuiet: { color: textTok.primary, fontWeight: '600' },
    chevronRtl: { transform: [{ scaleX: -1 }] },
});
