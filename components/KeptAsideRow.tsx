// components/KeptAsideRow.tsx
//
// The one tappable row that opens the kept-aside editor (KeptAsideSheet):
// "Keep some money aside ›" at £0, "Kept aside  £80 ›" once there is an amount,
// with "£40 of £80 fits after bills" when it only partly fits. Shared by the bills
// sheet and "Why this number" so both read the same
// (docs/design/bills-reserve-buffer/BUILD-PLAN.md, step 2).

import React from 'react';
import { StyleSheet, useWindowDimensions, View, type StyleProp, type ViewStyle } from 'react-native';
import Svg, { Path } from 'react-native-svg';
import { formatMoney, type CurrencyCode } from '../constants/Currencies';
import { formatIsolatedAmount, stripIsolates } from '../lib/currencyBidi';
import { fillTokens, getActiveTranslationLanguage, translateUiString } from '../lib/i18n/translationStore';
import { isRtlLanguage } from '../constants/i18n/languages';
import { border, moneyFont, radius, surface, text } from '../constants/designTokens';
import { Pressable } from './Pressable';
import { Text } from './Text';

interface Props {
    /** The kept-aside amount (lib/keptAside.ts, major units). */
    keptAside: number;
    /** How much of it the cash after bills covers (null = unknown). */
    keptAsideCovered?: number | null;
    currencyCode: string;
    onPress: () => void;
    style?: StyleProp<ViewStyle>;
    testID: string;
    coveredTestID: string;
}

export function KeptAsideRow({ keptAside, keptAsideCovered = null, currencyCode, onPress, style, testID, coveredTestID }: Props) {
    const { fontScale } = useWindowDimensions();
    const money = (n: number) => formatIsolatedAmount('', formatMoney(n, currencyCode as CurrencyCode));
    // It shrinks to fit what the bills leave: say how much fits when that is less.
    const keptShort = keptAside > 0 && keptAsideCovered != null && keptAside - keptAsideCovered >= 0.005;
    const isRtl = isRtlLanguage(getActiveTranslationLanguage());

    return (
        <Pressable
            onPress={onPress}
            style={[styles.card, style]}
            testID={testID}
            accessibilityRole="button"
            accessibilityLabel={keptAside > 0
                ? stripIsolates(fillTokens(translateUiString('{amount} kept aside'), { '{amount}': money(keptAside) }))
                : translateUiString('Keep some money aside')}
            accessibilityHint={translateUiString('Change the amount')}
        >
            {/* At the largest text sizes the label and the amount stack. */}
            <View style={[styles.row, fontScale > 1.5 && styles.rowStacked]}>
                <View style={styles.labels}>
                    <Text style={styles.name}>{keptAside > 0 ? 'Kept aside' : 'Keep some money aside'}</Text>
                    {keptShort ? (
                        <Text translate={false} style={styles.sub} testID={coveredTestID}>
                            {fillTokens(translateUiString('{covered} of {amount} fits after bills'), {
                                '{covered}': money(keptAsideCovered ?? 0),
                                '{amount}': money(keptAside),
                            })}
                        </Text>
                    ) : null}
                </View>
                <View style={styles.right}>
                    {keptAside > 0 ? <Text translate={false} style={styles.amount}>{money(keptAside)}</Text> : null}
                    <Svg width={14} height={14} viewBox="0 0 16 16" fill="none" stroke={text.secondary} strokeWidth={2} strokeLinecap="round" strokeLinejoin="round">
                        <Path d={isRtl ? 'M10 3L5 8l5 5' : 'M6 3l5 5-5 5'} />
                    </Svg>
                </View>
            </View>
        </Pressable>
    );
}

const styles = StyleSheet.create({
    card: { borderRadius: radius.panel, backgroundColor: surface.card, borderWidth: 1, borderColor: border.hairline, overflow: 'hidden' },
    row: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', gap: 12, minHeight: 56, paddingHorizontal: 16, paddingVertical: 8 },
    rowStacked: { flexDirection: 'column', alignItems: 'flex-start', justifyContent: 'center', gap: 2 },
    labels: { flexShrink: 1, gap: 2 },
    name: { color: text.primary, fontSize: 15, lineHeight: 20, fontFamily: 'Inter_500Medium' },
    sub: { color: text.secondary, fontSize: 13, lineHeight: 18, fontFamily: 'Inter_400Regular' },
    amount: { color: text.primary, fontSize: 15, fontFamily: moneyFont, letterSpacing: -0.2 },
    right: { flexDirection: 'row', alignItems: 'center', gap: 8 },
});
