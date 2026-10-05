// components/ReachedGoalRow.tsx
//
// One reached goal on the Goals tab's Reached list. The rows stack into one
// grouped card (first/last round the corners), quieter than an active goal
// card on purpose: nothing here needs doing, so nothing glows and there is no
// button. The tick on the emoji says "done"; the chevron says "tap for more".
//
//   [🎧✓]  AirPods                     ›
//          £179 saved · 14 Aug

import { Check, ChevronRight } from 'lucide-react-native';
import { memo } from 'react';
import { StyleSheet, View } from 'react-native';
import { Pressable } from './Pressable';
import { Text } from './Text';
import { C } from './chat/chatTokens';
import { formatMoney, type CurrencyCode } from '../constants/Currencies';
import type { Goal } from '../hooks/useGoals';
import { goalDayForSave, parseGoalDay } from '../lib/goalEvents';
import { translateUiString } from '../lib/i18n/translationStore';
import { shortDayMonth } from '../lib/planCopy';

interface ReachedGoalRowProps {
    goal: Goal;
    currencyCode: string;
    first: boolean;
    last: boolean;
    onPress: (goal: Goal) => void;
}

export const ReachedGoalRow = memo(function ReachedGoalRow({ goal, currencyCode, first, last, onPress }: ReachedGoalRowProps) {
    const money = formatMoney(goal.current_amount, (goal.currency_code ?? currencyCode) as CurrencyCode);
    const dayKey = goalDayForSave(parseGoalDay(goal.completed_at));
    // A source template, filled after translating: a literal `${money} saved`
    // would never match the table (and the generic "saved" means a stored file).
    const saved = translateUiString('{amount} saved').replace('{amount}', money);
    const detail = dayKey ? `${saved} · ${shortDayMonth(dayKey)}` : saved;

    return (
        <Pressable
            style={({ pressed }) => [
                styles.row,
                first && styles.rowFirst,
                last && styles.rowLast,
                pressed && styles.rowPressed,
            ]}
            onPress={() => onPress(goal)}
            accessible={true}
            accessibilityRole="button"
            accessibilityLabel={`${goal.name}. ${detail}`}
        >
            <View style={styles.emojiTile}>
                <Text style={styles.emoji} translate={false}>{goal.emoji}</Text>
                <View style={styles.tick}>
                    <Check color="#04140D" size={11} strokeWidth={3.2} />
                </View>
            </View>
            <View style={styles.body}>
                <Text style={styles.name} numberOfLines={1} translate={false}>{goal.name}</Text>
                <Text style={styles.detail} numberOfLines={1} translate={false}>{detail}</Text>
            </View>
            <ChevronRight color={C.mutedDim} size={18} strokeWidth={2} />
        </Pressable>
    );
});

const styles = StyleSheet.create({
    row: {
        flexDirection: 'row',
        alignItems: 'center',
        gap: 12,
        minHeight: 68,
        paddingVertical: 12,
        paddingLeft: 16,
        paddingRight: 14,
        backgroundColor: C.surfaceLow,
        borderColor: C.hairline,
        borderLeftWidth: 1,
        borderRightWidth: 1,
        borderTopWidth: 1,
    },
    rowFirst: {
        borderTopLeftRadius: 20,
        borderTopRightRadius: 20,
    },
    rowLast: {
        borderBottomWidth: 1,
        borderBottomLeftRadius: 20,
        borderBottomRightRadius: 20,
    },
    rowPressed: {
        backgroundColor: C.surface1,
    },
    emojiTile: {
        width: 42,
        height: 42,
        borderRadius: 12,
        backgroundColor: 'rgba(16,185,129,0.08)',
        borderWidth: 1,
        borderColor: 'rgba(16,185,129,0.22)',
        alignItems: 'center',
        justifyContent: 'center',
    },
    emoji: {
        fontSize: 21,
        lineHeight: 26,
    },
    tick: {
        position: 'absolute',
        right: -5,
        bottom: -5,
        width: 18,
        height: 18,
        borderRadius: 9,
        backgroundColor: C.userBubble,
        borderWidth: 2,
        borderColor: C.surfaceLow,
        alignItems: 'center',
        justifyContent: 'center',
    },
    body: {
        flex: 1,
        minWidth: 0,
        gap: 3,
    },
    name: {
        fontSize: 15,
        color: C.onSurface,
        fontFamily: 'Inter_600SemiBold',
    },
    detail: {
        fontSize: 13,
        color: C.muted,
        fontFamily: 'Inter_500Medium',
    },
});
