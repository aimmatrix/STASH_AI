import { useEffect } from 'react';
import { Pressable, StyleSheet, Text, View } from 'react-native';
import {
    useAnimatedStyle,
    useSharedValue,
    withTiming,
} from 'react-native-reanimated';
import { formatMoney, type CurrencyCode } from '../constants/Currencies';
import { Goal } from '../hooks/useGoals';
import { SavingGoalProgress } from './SavingGoalProgress';

interface GoalProgressCardProps {
    goal: Goal;
    onPress?: () => void;
    compact?: boolean;
    currencySymbol?: string;
    currencyCode: string;
    accessibilityLabel?: string;
}

export function GoalProgressCard({ goal, onPress, compact = false, currencySymbol = '$', currencyCode, accessibilityLabel }: GoalProgressCardProps) {
    const progressWidth = useSharedValue(0);

    // Animate progress bar when percentage changes
    useEffect(() => {
        progressWidth.value = withTiming(goal.percentage, { duration: 500 });
    }, [goal.percentage, progressWidth]);

    const animatedStyle = useAnimatedStyle(() => ({
        width: `${progressWidth.value}%`,
    }));

    const remaining = goal.target_amount - goal.current_amount;
    const remainingText = remaining > 0 ? `${formatMoney(remaining, currencyCode as CurrencyCode)} to go` : 'Goal reached! 🎉';

    // Calculate weeks remaining for deadline
    let deadlineText = '';
    if (goal.target_date) {
        const weeksLeft = Math.ceil(
            (new Date(goal.target_date).getTime() - Date.now()) / (1000 * 60 * 60 * 24 * 7)
        );
        if (weeksLeft > 0) {
            deadlineText = `🗓️ ${weeksLeft} week${weeksLeft !== 1 ? 's' : ''} left`;
        } else {
            deadlineText = '⏰ Deadline passed';
        }
    }

    return (
        <Pressable
            style={[styles.container, compact && styles.containerCompact]}
            onPress={onPress}
            accessible={true}
            accessibilityRole="button"
            accessibilityLabel={accessibilityLabel}
        >
            <View style={styles.header}>
                <View style={styles.titleRow}>
                    <Text style={styles.emoji}>{goal.emoji}</Text>
                    <Text style={[styles.name, compact && styles.nameCompact]} numberOfLines={1}>
                        {goal.name}
                    </Text>
                </View>
                <Text style={styles.percentage}>{goal.percentage.toFixed(0)}%</Text>
            </View>

            {/* Progress Visualization */}
            <View style={styles.progressContainer}>
                <SavingGoalProgress
                    currentAmount={goal.current_amount}
                    targetAmount={goal.target_amount}
                    currencySymbol={currencySymbol}
                />
            </View>

            {!compact && (
                <View style={styles.footer}>
                    <Text style={styles.amounts}>
                        {formatMoney(goal.current_amount, currencyCode as CurrencyCode)} / {formatMoney(goal.target_amount, currencyCode as CurrencyCode)}
                    </Text>
                    <Text style={styles.remaining}>{remainingText}</Text>
                </View>
            )}

            {!compact && deadlineText ? (
                <Text style={styles.deadlineText}>{deadlineText}</Text>
            ) : null}
        </Pressable>
    );
}

const styles = StyleSheet.create({
    container: {
        backgroundColor: '#1F2937',
        borderRadius: 16,
        padding: 20,
        gap: 16,
    },
    containerCompact: {
        padding: 16,
        gap: 12,
    },
    header: {
        flexDirection: 'row',
        justifyContent: 'space-between',
        alignItems: 'center',
    },
    titleRow: {
        flexDirection: 'row',
        alignItems: 'center',
        gap: 10,
        flex: 1,
    },
    emoji: {
        fontSize: 24,
    },
    name: {
        fontSize: 18,
        fontWeight: '600',
        color: '#FFFFFF',
        flex: 1,
        fontFamily: 'Inter_600SemiBold',
    },
    nameCompact: {
        fontSize: 16,
    },
    percentage: {
        fontSize: 18,
        fontWeight: '700',
        color: '#10B981',
        fontFamily: 'Inter_700Bold',
    },
    progressContainer: {
        alignItems: 'center',
        paddingVertical: 8,
    },
    footer: {
        flexDirection: 'row',
        justifyContent: 'space-between',
        alignItems: 'center',
    },
    amounts: {
        fontSize: 14,
        color: '#FFFFFF',
        fontFamily: 'Inter_400Regular',
    },
    remaining: {
        fontSize: 14,
        color: '#666666',
        fontFamily: 'Inter_400Regular',
    },
    deadlineText: {
        fontSize: 12,
        color: '#10B981',
        fontFamily: 'Inter_400Regular',
        marginTop: -4,
    },
});
