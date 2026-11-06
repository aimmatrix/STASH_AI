// components/moneyStretch/MoneyStretchRow.tsx
//
// The quiet Home row for Money Stretch: one line ending in a chevron, neutral, never a
// filled button (docs/design/interaction-principles.md: the Pro banner and the scan actions
// keep Home's attention). Four variants, all built from the same facts as the sheet:
//
//   budget    "{left} left in {category} for this week"   opens that category's budget
//   over      "{category} is {overBy} over this week"     opens that category's budget
//   plan      "Plan to your next money date"              opens the offer in preview mode
//   shortfall "{gap} short for bills before {date}"       opens the shortfall sheet
//
// The words carry the signal; the row's only colour is the chevron's. The whole line is one
// button with the spoken amounts in its label.

import { ChevronRight } from 'lucide-react-native';
import { I18nManager, StyleSheet, View } from 'react-native';
import { Pressable } from '../Pressable';
import { Text } from '../Text';
import { formatMoney, type CurrencyCode } from '../../constants/Currencies';
import { border, radius, surface, text, type as typeToken } from '../../constants/designTokens';
import { formatIsolatedAmount } from '../../lib/currencyBidi';
import { fillTokens, getActiveTranslationLanguage, translateUiString } from '../../lib/i18n/translationStore';
import { formatOfferDate } from '../../lib/moneyStretch/dates';
import type { MoneyStretchRowModel } from '../../hooks/useMoneyStretchOffer';

interface Props {
    row: MoneyStretchRowModel;
    currencyCode: string;
    onPress: () => void;
}

/** The row's sentence, with amounts shown (bidi-isolated) or spoken (plain). Exported for tests. */
export function moneyStretchRowText(row: MoneyStretchRowModel, currencyCode: string, mode: 'shown' | 'spoken'): string {
    const cc = currencyCode as CurrencyCode;
    const money = (n: number) => (mode === 'shown' ? formatIsolatedAmount('', formatMoney(n, cc)) : formatMoney(n, cc));
    const say = (source: string, vars: Record<string, string>) => fillTokens(translateUiString(source), vars);
    const category = row.category ? translateUiString(row.category) : '';
    switch (row.kind) {
        case 'budget':
            return say('{left} left in {category} for this week', { '{left}': money(row.amount ?? 0), '{category}': category });
        case 'over':
            return say('{category} is {overBy} over this week', { '{overBy}': money(row.amount ?? 0), '{category}': category });
        case 'shortfall':
            return say('{gap} short for bills before {date}', {
                '{gap}': money(row.amount ?? 0),
                '{date}': formatOfferDate(row.moneyArrives ?? '', getActiveTranslationLanguage()),
            });
        case 'plan':
        default:
            return translateUiString('Plan to your next money date');
    }
}

export function MoneyStretchRow({ row, currencyCode, onPress }: Props) {
    const shown = moneyStretchRowText(row, currencyCode, 'shown');
    const spoken = moneyStretchRowText(row, currencyCode, 'spoken');
    return (
        <Pressable
            style={({ pressed }) => [styles.row, pressed && styles.rowPressed]}
            onPress={onPress}
            accessibilityRole="button"
            accessibilityLabel={spoken}
            testID="money-stretch-row"
        >
            <Text style={styles.text} translate={false} numberOfLines={2}>{shown}</Text>
            <View style={I18nManager.isRTL ? styles.flip : undefined}>
                <ChevronRight size={16} color="#6B7280" strokeWidth={2} />
            </View>
        </Pressable>
    );
}

export default MoneyStretchRow;

const styles = StyleSheet.create({
    // Neutral: a hairline-bordered strip, not a filled button. minHeight (not a fixed height) so
    // large text wraps instead of clipping, and the whole strip is the 44pt+ target.
    row: {
        flexDirection: 'row',
        alignItems: 'center',
        justifyContent: 'space-between',
        gap: 10,
        minHeight: 44,
        marginHorizontal: 16,
        marginTop: 8,
        paddingHorizontal: 14,
        paddingVertical: 10,
        borderRadius: radius.control,
        backgroundColor: surface.subtle,
        borderWidth: 1,
        borderColor: border.hairline,
    },
    rowPressed: { opacity: 0.7 },
    text: { ...typeToken.body, flexShrink: 1, color: text.primary },
    flip: { transform: [{ scaleX: -1 }] },
});
