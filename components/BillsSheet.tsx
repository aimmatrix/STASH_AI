// components/BillsSheet.tsx
//
// What "£700 for bills ›" under the safe-to-spend ring opens
// (docs/design/bills-reserve-buffer/BUILD-PLAN.md): the bills the figure already
// counts, and nothing else. The reserved total, the period it covers, each bill
// with its day, and the plain fact that the money is only counted, never moved.
// No Save here: changing a bill happens on the bills screen, and the one row that
// changes something ("Kept aside ›", step 2) opens its own editor (KeptAsideSheet).
//
// The same frame as SafeToSpendWhySheet (ScreenOverlay, scrim sibling, scroll
// when tall), so the two read as one family. The numbers come from the same
// breakdown the hero shows: the list adds up to its 'bills' row.

import React from 'react';
import { ScrollView, StyleSheet, useWindowDimensions, View } from 'react-native';
import { router } from 'expo-router';
import Svg, { Path } from 'react-native-svg';
import { formatMoney, type CurrencyCode } from '../constants/Currencies';
import { formatIsolatedAmount, isolateName, stripIsolates } from '../lib/currencyBidi';
import { fillTokens, getActiveTranslationLanguage, translateUiString } from '../lib/i18n/translationStore';
import { formatDayMonth } from '../lib/plan/planMath';
import { isRtlLanguage } from '../constants/i18n/languages';
import type { SafeToSpendBreakdown } from '../lib/safeToSpendBreakdown';
import { accent, border, moneyFont, radius, surface, text } from '../constants/designTokens';
import { Pressable } from './Pressable';
import { ScreenOverlay } from './ScreenOverlay';
import { Text } from './Text';

interface Props {
    visible: boolean;
    onClose: () => void;
    /** The hero's breakdown: its 'bills' row is the total, `bills` the list, `days` the period. */
    breakdown: SafeToSpendBreakdown | null;
    currencyCode: string;
    /** Opens "Why this number". On Focused Home the bills line takes the weekly pill's
     *  slot, and that pill was the way into the explainer, so it stays one tap away here.
     *  Omit to hide the link. */
    onExplainAllowance?: () => void;
    /** The kept-aside amount (lib/keptAside.ts) and how much of it the cash after bills
     *  covers (null = unknown). */
    keptAside?: number;
    keptAsideCovered?: number | null;
    /** Opens the kept-aside editor. Omit to hide the row. */
    onChangeKeptAside?: () => void;
}

export function BillsSheet({
    visible, onClose, breakdown, currencyCode, onExplainAllowance, keptAside = 0, keptAsideCovered = null, onChangeKeptAside,
}: Props) {
    const cc = currencyCode as CurrencyCode;
    // At the largest text sizes a name and its amount can't share a line: each row stacks.
    const { fontScale } = useWindowDimensions();
    const rowStyle = [styles.row, fontScale > 1.5 && styles.rowStacked];
    const money = (n: number) => formatIsolatedAmount('', formatMoney(n, cc));
    const lang = getActiveTranslationLanguage();

    const total = Math.abs(breakdown?.rows.find(r => r.key === 'bills')?.amount ?? 0);
    const bills = breakdown?.bills ?? [];
    const days = breakdown?.days ?? 0;
    const period = days <= 1
        ? translateUiString('Bills due today')
        : fillTokens(translateUiString('Bills due in the next {days} days'), { '{days}': String(days) });

    // It shrinks to fit what the bills leave: say how much fits when that is less.
    const keptShort = keptAside > 0 && keptAsideCovered != null && keptAside - keptAsideCovered >= 0.005;
    const isRtl = isRtlLanguage(lang);

    const reviewBills = () => {
        onClose();
        router.push('/billing' as never);
    };

    return (
        <ScreenOverlay visible={visible && total > 0} onRequestClose={onClose} animationType="fade" style={styles.dim} testID="bills-sheet">
            {/* The scrim closes the sheet. A sibling, not a parent: a ScrollView inside a
                Pressable would not scroll, and at the largest text sizes this one has to. */}
            <Pressable style={styles.backdrop} onPress={onClose} testID="bills-sheet-backdrop" accessibilityLabel={translateUiString('Close')} />
            <View style={styles.sheet}>
                <View style={styles.handle} />
                <ScrollView style={styles.scroll} showsVerticalScrollIndicator={false} bounces={false}>
                    <View style={styles.header}>
                        <Text style={styles.title} accessibilityRole="header">Reserved for bills</Text>
                        <Pressable
                            onPress={onClose}
                            style={styles.closeX}
                            testID="bills-sheet-x"
                            accessibilityRole="button"
                            accessibilityLabel={translateUiString('Close')}
                            hitSlop={8}
                        >
                            <View style={styles.closeXDisc}>
                                <Svg width={14} height={14} viewBox="0 0 14 14" fill="none" stroke={text.secondary} strokeWidth={2} strokeLinecap="round">
                                    <Path d="M2 2l10 10M12 2L2 12" />
                                </Svg>
                            </View>
                        </Pressable>
                    </View>

                    <Text translate={false} style={styles.total} adjustsFontSizeToFit numberOfLines={1} testID="bills-sheet-total">
                        {money(total)}
                    </Text>
                    <Text translate={false} style={styles.period} testID="bills-sheet-period">{period}</Text>

                    {bills.length > 0 ? (
                        <View style={styles.card} testID="bills-sheet-list">
                            {bills.map((bill, i) => (
                                <View key={`${bill.due}-${i}`}>
                                    {i === 0 ? null : <View style={styles.divider} />}
                                    <View style={rowStyle}>
                                        <View style={styles.labels}>
                                            <Text translate={false} style={styles.name} numberOfLines={2}>
                                                {bill.name ? isolateName(bill.name) : translateUiString('A bill')}
                                            </Text>
                                            <Text translate={false} style={styles.due}>{formatDayMonth(bill.due, lang)}</Text>
                                        </View>
                                        <Text translate={false} style={styles.amount}>{money(bill.amount)}</Text>
                                    </View>
                                </View>
                            ))}
                        </View>
                    ) : null}

                    <Text style={styles.note}>Counted in your plan. The money stays in your account.</Text>

                    {onChangeKeptAside ? (
                        <Pressable
                            onPress={() => { onClose(); onChangeKeptAside(); }}
                            style={[styles.card, styles.keptCard]}
                            testID="bills-sheet-kept-aside"
                            accessibilityRole="button"
                            accessibilityLabel={keptAside > 0
                                ? stripIsolates(fillTokens(translateUiString('{amount} kept aside'), { '{amount}': money(keptAside) }))
                                : translateUiString('Keep some money aside')}
                            accessibilityHint={translateUiString('Change the amount')}
                        >
                            <View style={rowStyle}>
                                <View style={styles.labels}>
                                    <Text style={styles.name}>{keptAside > 0 ? 'Kept aside' : 'Keep some money aside'}</Text>
                                    {keptShort ? (
                                        <Text translate={false} style={styles.due} testID="bills-sheet-kept-covered">
                                            {fillTokens(translateUiString('{covered} of {amount} fits after bills'), {
                                                '{covered}': money(keptAsideCovered ?? 0),
                                                '{amount}': money(keptAside),
                                            })}
                                        </Text>
                                    ) : null}
                                </View>
                                <View style={styles.keptRight}>
                                    {keptAside > 0 ? <Text translate={false} style={styles.amount}>{money(keptAside)}</Text> : null}
                                    <Svg width={14} height={14} viewBox="0 0 16 16" fill="none" stroke={text.secondary} strokeWidth={2} strokeLinecap="round" strokeLinejoin="round">
                                        <Path d={isRtl ? 'M10 3L5 8l5 5' : 'M6 3l5 5-5 5'} />
                                    </Svg>
                                </View>
                            </View>
                        </Pressable>
                    ) : null}

                    <Pressable
                        onPress={reviewBills}
                        style={styles.reviewLink}
                        testID="bills-sheet-review"
                        accessibilityRole="button"
                        accessibilityLabel={translateUiString('Review bills')}
                    >
                        <Text style={styles.reviewText}>Review bills</Text>
                        <Svg width={14} height={14} viewBox="0 0 16 16" fill="none" stroke={accent.light} strokeWidth={2} strokeLinecap="round" strokeLinejoin="round">
                            <Path d="M6 3l5 5-5 5" />
                        </Svg>
                    </Pressable>

                    {onExplainAllowance ? (
                        <Pressable
                            onPress={() => { onClose(); onExplainAllowance(); }}
                            style={styles.reviewLink}
                            testID="bills-sheet-why"
                            accessibilityRole="button"
                            accessibilityLabel={translateUiString('Why this number')}
                        >
                            <Text style={styles.whyText}>Why this number</Text>
                        </Pressable>
                    ) : null}

                    <Pressable onPress={onClose} style={styles.closeBtn} testID="bills-sheet-close" accessibilityRole="button">
                        <Text style={styles.closeText}>Close</Text>
                    </Pressable>
                </ScrollView>
            </View>
        </ScreenOverlay>
    );
}

const styles = StyleSheet.create({
    dim: { backgroundColor: 'rgba(0,0,0,0.7)', justifyContent: 'flex-end' },
    backdrop: { flex: 1 },
    sheet: {
        backgroundColor: surface.panel,
        borderTopLeftRadius: 28,
        borderTopRightRadius: 28,
        borderWidth: 1,
        borderBottomWidth: 0,
        borderColor: border.accent,
        paddingHorizontal: 16,
        paddingBottom: 28,
        maxHeight: '100%',
        overflow: 'hidden',
    },
    handle: { width: 36, height: 5, borderRadius: 3, backgroundColor: 'rgba(148,163,184,0.28)', alignSelf: 'center', marginTop: 10 },
    // flexGrow 0: the scroller is exactly as tall as its content up to the sheet's maxHeight.
    scroll: { flexGrow: 0 },
    header: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', minHeight: 56, paddingLeft: 4 },
    title: { flexShrink: 1, color: text.primary, fontSize: 17, lineHeight: 22, fontFamily: 'Inter_600SemiBold', letterSpacing: -0.2 },
    closeX: { width: 44, height: 44, marginRight: -8, alignItems: 'center', justifyContent: 'center' },
    closeXDisc: { width: 32, height: 32, borderRadius: 16, backgroundColor: surface.subtle, alignItems: 'center', justifyContent: 'center' },
    total: { color: text.bright, fontSize: 44, lineHeight: 52, fontFamily: moneyFont, letterSpacing: -1.5, textAlign: 'center', paddingTop: 2 },
    period: { color: text.secondary, fontSize: 14, lineHeight: 20, fontFamily: 'Inter_400Regular', textAlign: 'center', marginTop: 4, marginBottom: 20 },
    card: { borderRadius: radius.panel, backgroundColor: surface.card, borderWidth: 1, borderColor: border.hairline, overflow: 'hidden' },
    divider: { height: StyleSheet.hairlineWidth, backgroundColor: border.divider, marginHorizontal: 16 },
    row: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', gap: 12, minHeight: 56, paddingHorizontal: 16, paddingVertical: 8 },
    rowStacked: { flexDirection: 'column', alignItems: 'flex-start', justifyContent: 'center', gap: 2 },
    labels: { flexShrink: 1, gap: 2 },
    name: { color: text.primary, fontSize: 15, lineHeight: 20, fontFamily: 'Inter_500Medium' },
    due: { color: text.secondary, fontSize: 13, lineHeight: 18, fontFamily: 'Inter_400Regular' },
    amount: { color: text.primary, fontSize: 15, fontFamily: moneyFont, letterSpacing: -0.2 },
    keptCard: { marginTop: 16 },
    keptRight: { flexDirection: 'row', alignItems: 'center', gap: 8 },
    note: { color: text.secondary, fontSize: 13, lineHeight: 18, fontFamily: 'Inter_400Regular', textAlign: 'center', marginTop: 16 },
    reviewLink: { marginTop: 8, minHeight: 44, flexDirection: 'row', alignItems: 'center', justifyContent: 'center', gap: 6 },
    whyText: { color: text.secondary, fontSize: 15, lineHeight: 20, fontFamily: 'Inter_500Medium' },
    reviewText: { color: accent.light, fontSize: 15, lineHeight: 20, fontFamily: 'Inter_600SemiBold' },
    closeBtn: {
        marginTop: 8, minHeight: 52, borderRadius: radius.control, alignItems: 'center', justifyContent: 'center',
        backgroundColor: surface.subtle, borderWidth: 1, borderColor: 'rgba(148,163,184,0.16)',
    },
    closeText: { color: text.primary, fontSize: 17, lineHeight: 22, fontFamily: 'Inter_600SemiBold' },
});
