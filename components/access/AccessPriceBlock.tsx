// components/access/AccessPriceBlock.tsx
//
// The price of keeping Pro, drawn once for the ending-soon banner and the
// membership screen (so the number looks the same wherever the person meets it).
//
//   £3.99  first month
//   Then £6.99  a month
//
// BOTH prices at the same size, weight and colour. A first-month price that is
// bigger than the price that follows it is the pattern the stores' subscription
// rules and users both read as a trap, so the block never ranks them. A plain
// subscription (no introductory price) shows the one price.
//
// The store's own string is the truth: the hero amount is drawn with PlanAmount
// (big pounds, small pence) only when PlanAmount would print exactly the store's
// text; any other shape (a whole-pound price the store writes "£7.00", another
// language's order, a symbol after the digits) is shown as the store wrote it.
//
// The whole block is ONE accessible element whose label is the full terms
// sentence ("£3.99 for your first month, then £6.99 a month. Renews monthly until
// you cancel."), so a screen reader hears the same words a person reads.

import React from 'react';
import { StyleSheet, View, type StyleProp, type TextStyle } from 'react-native';
import { moneyFont, text as ink } from '../../constants/designTokens';
import { accessTermsCopy, type AccessOfferTerms } from '../../lib/access/accessOffer';
import { fillTokens, getActiveTranslationLanguage, translateUiString as t } from '../../lib/i18n/translationStore';
import { Text } from '../Text';
import { PlanAmount, PLAN_AMOUNT_PRESETS, splitMoney } from '../onboarding/plan/ui/PlanAmount';
import { useIsRtl } from '../onboarding/plan/ui/useIsRtl';

/** Bidi isolates and direction marks formatMoney wraps an amount in (U+2066-2069, U+200E/F, U+061C). */
const BIDI_MARKS = /[⁦-⁩‎‏؜]/g;
const plain = (s: string) => s.replace(BIDI_MARKS, '').replace(/\s+/g, ' ').trim();

/**
 * The currency symbol a store price string starts with ("£" in "£3.99"), or null
 * when it does not start with one (digits first, a trailing symbol, an empty string).
 */
export function leadingSymbol(priceString: string): string | null {
    const m = /^[^\d\s.,\-+]+/.exec(plain(priceString));
    return m ? m[0] : null;
}

/**
 * True when PlanAmount would print exactly the store's text for this amount, so
 * drawing it (big pounds, small pence) shows the store's price and nothing else.
 */
export function canDrawStorePrice(priceString: string, amount: number | null | undefined, language?: string): boolean {
    if (typeof amount !== 'number' || !Number.isFinite(amount) || amount <= 0) return false;
    const symbol = leadingSymbol(priceString);
    if (!symbol) return false;
    return plain(splitMoney(amount, symbol, language).label) === plain(priceString);
}

function StorePrice({ priceString, amount, unit }: { priceString: string; amount: number | null | undefined; unit: string }) {
    const language = getActiveTranslationLanguage();
    const symbol = leadingSymbol(priceString);
    if (symbol && canDrawStorePrice(priceString, amount, language)) {
        return <PlanAmount amount={amount} symbol={symbol} language={language} size="medium" unit={unit} />;
    }
    const preset = PLAN_AMOUNT_PRESETS.medium;
    return (
        <View style={styles.fallbackRow}>
            <Text
                style={[styles.fallbackFigure, { fontSize: preset.whole.fontSize, lineHeight: preset.whole.lineHeight }]}
                translate={false}
                maxFontSizeMultiplier={1.6}
            >
                {priceString}
            </Text>
            <Text style={styles.fallbackUnit} translate={false} maxFontSizeMultiplier={1.6}>{t(unit)}</Text>
        </View>
    );
}

export function AccessPriceBlock({ terms, testID }: { terms: AccessOfferTerms; testID?: string }) {
    const isRtl = useIsRtl();
    const copy = accessTermsCopy(terms);
    const spoken = fillTokens(t(copy.template), copy.vars);
    const intro = terms.kind === 'intro';
    return (
        <View accessible accessibilityLabel={spoken} style={styles.block} testID={testID}>
            <StorePrice
                priceString={terms.firstPriceString}
                amount={terms.firstAmount}
                unit={intro ? 'first month' : 'a month'}
            />
            {intro ? (
                <View style={[styles.thenRow, isRtl && styles.thenRowRtl]}>
                    <Text style={styles.then} translate={false} maxFontSizeMultiplier={1.6}>{t('Then')}</Text>
                    <StorePrice priceString={terms.renewalPriceString} amount={terms.renewalAmount} unit="a month" />
                </View>
            ) : null}
        </View>
    );
}

/**
 * The same terms in ONE line, for Home's ending-soon strip: "£3.99 first month, then £6.99 a month".
 * Both prices in the same weight (never ranked), the store's own strings, and the full terms sentence
 * for a screen reader.
 */
export function AccessPriceLine({ terms, style, testID }: { terms: AccessOfferTerms; style?: StyleProp<TextStyle>; testID?: string }) {
    const copy = accessTermsCopy(terms);
    const spoken = fillTokens(t(copy.template), copy.vars);
    const template = t(terms.kind === 'intro' ? '{first} first month, then {renewal} a month' : '{renewal} a month');
    const prices: Record<string, string> = { '{first}': terms.firstPriceString, '{renewal}': terms.renewalPriceString };
    return (
        <Text style={[styles.line, style]} translate={false} accessible accessibilityLabel={spoken} maxFontSizeMultiplier={1.6} testID={testID}>
            {template.split(/(\{first\}|\{renewal\})/).map((part, i) => (prices[part] !== undefined
                ? <Text key={i} style={styles.linePrice} translate={false}>{prices[part]}</Text>
                : part))}
        </Text>
    );
}

const styles = StyleSheet.create({
    line: { fontSize: 14, lineHeight: 20, fontWeight: '400', color: ink.secondary },
    linePrice: { fontFamily: moneyFont, fontWeight: '700', color: ink.bright },
    block: { gap: 6 },
    thenRow: { flexDirection: 'row', flexWrap: 'wrap', alignItems: 'baseline', columnGap: 8 },
    thenRowRtl: { flexDirection: 'row-reverse' },
    then: { fontSize: 14, lineHeight: 20, fontWeight: '400', color: ink.secondary },
    fallbackRow: { flexDirection: 'row', flexWrap: 'wrap', alignItems: 'baseline', columnGap: 6 },
    fallbackFigure: { fontFamily: moneyFont, color: ink.bright },
    fallbackUnit: { fontSize: 14, lineHeight: 20, fontWeight: '400', color: ink.secondary },
});
