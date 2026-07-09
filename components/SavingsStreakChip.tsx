import React from 'react';
import { StyleSheet, View } from 'react-native';
import { Flame } from 'lucide-react-native';
import { Text } from './Text';

type Props = {
  /** Consecutive days the user contributed to any savings pot. */
  streakDays: number;
  /** Optional compact mode for dashboard headers. */
  compact?: boolean;
  testID?: string;
};

/**
 * Compact chip showing a savings contribution streak.
 * Presentational only — callers own streak calculation.
 */
export function SavingsStreakChip({ streakDays, compact = false, testID }: Props) {
  if (streakDays <= 0) return null;

  const label =
    streakDays === 1 ? '1-day streak' : `${streakDays}-day streak`;

  return (
    <View
      style={[styles.chip, compact && styles.chipCompact]}
      accessibilityRole="text"
      accessibilityLabel={`Savings ${label}`}
      testID={testID ?? 'savings-streak-chip'}
    >
      <Flame size={compact ? 12 : 14} color="#F59E0B" fill="#F59E0B" />
      <Text style={[styles.label, compact && styles.labelCompact]}>{label}</Text>
    </View>
  );
}

const styles = StyleSheet.create({
  chip: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
    alignSelf: 'flex-start',
    paddingHorizontal: 10,
    paddingVertical: 6,
    borderRadius: 999,
    backgroundColor: 'rgba(245, 158, 11, 0.12)',
    borderWidth: 1,
    borderColor: 'rgba(245, 158, 11, 0.35)',
  },
  chipCompact: {
    paddingHorizontal: 8,
    paddingVertical: 4,
    gap: 4,
  },
  label: {
    color: '#FBBF24',
    fontSize: 13,
    fontWeight: '600',
  },
  labelCompact: {
    fontSize: 11,
  },
});
