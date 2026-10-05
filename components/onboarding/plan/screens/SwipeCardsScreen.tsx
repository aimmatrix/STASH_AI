// components/onboarding/plan/screens/SwipeCardsScreen.tsx
//
// Step 3 of 3 in the swipe variant: five yes/no cards (lib/plan/swipeCards.ts).
//
// One thing to do: answer the card. Swipe right for yes, left for no, or tap
// the ✕ / ✓ under it (SwipeDeck). A quiet Undo takes the last answer back.
// There is no primary button because every answer moves on by itself; after
// the fifth the flow goes to "Anything else?".
//
// The hint line ("Students pay about £529 a month") is only shown in pounds:
// the typical amounts are UK student averages and mean nothing in another
// currency.

import React from 'react';
import { ScrollView, StyleSheet, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { text as textToken } from '../../../../constants/designTokens';
import { defaultPence, type SwipeCard } from '../../../../lib/plan/swipeCards';
import { formatDayMonth, formatWeekdayDayMonth } from '../../../../lib/plan/planMath';
import { Pressable } from '../../../Pressable';
import { Text } from '../../../Text';
import { StepHeader } from '../ui/StepHeader';
import { SwipeDeck } from '../ui/SwipeDeck';
import { formatMoney, t, tf } from '../ui/format';
import { planStyles as p } from '../ui/planStyles';

export interface SwipeCardsScreenProps {
    card: SwipeCard;
    /** 0-based position of this card. */
    index: number;
    total: number;
    currencySymbol: string;
    /** Typical amounts are only shown in pounds. */
    showHint: boolean;
    languageCode: string;
    /** The plan's end date, YYYY-MM-DD. */
    endDate: string;
    /** Days in the plan (at least 1). */
    days: number;
    canUndo: boolean;
    /** A YES on this card is followed by a question (when is it next due?), so the card waits for it. */
    holdOnYes: boolean;
    onAnswer: (yes: boolean) => void;
    onUndo: () => void;
    onBack: () => void;
}

/** "Due by Friday 30 October?" for a payment, "Will you spend on this by …?" for everyday spending. */
export function swipeQuestion(card: SwipeCard, endDate: string, languageCode: string): string {
    const when = formatWeekdayDayMonth(endDate, languageCode);
    return tf(card.kind === 'payment' ? 'Due by {date}?' : 'Will you spend on this by {date}?', { '{date}': when });
}

/** What students typically pay or spend, for the period the student chose. */
export function swipeHint(card: SwipeCard, days: number, endDate: string, symbol: string, languageCode: string): string {
    const end = formatDayMonth(endDate, languageCode);
    // A payment's hint is the typical monthly amount only: how many fall due
    // in the period depends on the date the student gives next.
    if (card.kind === 'payment') {
        return tf('Students pay about {amount} a month', { '{amount}': formatMoney(card.pence / 100, symbol) });
    }
    return tf('Students spend about {amount} by {date}', {
        '{amount}': formatMoney(defaultPence(card, days) / 100, symbol),
        '{date}': end,
    });
}

export function SwipeCardsScreen({
    card,
    index,
    total,
    currencySymbol,
    showHint,
    languageCode,
    endDate,
    days,
    canUndo,
    holdOnYes,
    onAnswer,
    onUndo,
    onBack,
}: SwipeCardsScreenProps) {
    const insets = useSafeAreaInsets();

    return (
        <View style={p.screen}>
            <View style={{ height: Math.max(insets.top, 20) }} />
            <StepHeader ph-label="onboarding.swipe-back" onBack={onBack} step={3} />

            <ScrollView
                style={p.scroll}
                contentContainerStyle={[p.scrollContent, styles.content]}
                showsVerticalScrollIndicator={false}
            >
                <View style={p.stack10}>
                    <Text style={p.bodyStrong}>Swipe right for yes, left for no.</Text>
                    <Text style={p.label} translate={false}>
                        {tf('{current} of {total}', { '{current}': String(index + 1), '{total}': String(total) })}
                    </Text>
                </View>

                <SwipeDeck cardKey={card.id} onAnswer={onAnswer} holdOnYes={holdOnYes}>
                    <View style={styles.face}>
                        <Text style={styles.emoji} translate={false}>{card.emoji}</Text>
                        <Text style={styles.title} translate={false}>{t(card.title)}</Text>
                        <Text style={p.body16} translate={false}>{t(card.line)}</Text>
                        <Text style={[p.bodyStrong, styles.question]} translate={false}>
                            {swipeQuestion(card, endDate, languageCode)}
                        </Text>
                        {showHint ? (
                            <Text style={p.label} translate={false}>
                                {swipeHint(card, days, endDate, currencySymbol, languageCode)}
                            </Text>
                        ) : null}
                    </View>
                </SwipeDeck>

                {/* The slot is always there, so the card does not jump when the first answer appears. */}
                <View style={styles.undoSlot}>
                    {canUndo ? (
                        <Pressable
                            ph-label="onboarding.swipe-undo"
                            onPress={onUndo}
                            hitSlop={10}
                            style={styles.undo}
                            accessibilityRole="button"
                            accessibilityLabel="Undo"
                        >
                            <Text style={p.labelAccent}>Undo</Text>
                        </Pressable>
                    ) : null}
                </View>
            </ScrollView>
        </View>
    );
}

const styles = StyleSheet.create({
    // flexGrow, never flex: 1 — flex on a ScrollView's content container stops it scrolling.
    content: { flexGrow: 1, gap: 20 },
    face: { gap: 8, alignItems: 'flex-start' },
    emoji: { fontSize: 56, lineHeight: 68 },
    title: { fontSize: 24, lineHeight: 30, fontWeight: '700', color: textToken.primary },
    question: { marginTop: 8 },
    undoSlot: { height: 44, alignItems: 'center', justifyContent: 'center' },
    undo: { paddingHorizontal: 16, paddingVertical: 8 },
});

export default SwipeCardsScreen;
