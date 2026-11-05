import React, { useEffect, useState } from 'react';
import { StyleSheet, View } from 'react-native';
import Animated, {
  Easing,
  FadeInDown,
  interpolate,
  useAnimatedStyle,
  useSharedValue,
  withRepeat,
  withTiming,
} from 'react-native-reanimated';
import { Pressable } from './Pressable';
import { Text } from './Text';
import { fillTokens, translateUiString } from '../lib/i18n/translationStore';
import { useTranslation } from '../context/LanguageContext';
import type { AffordabilityResult } from '../lib/affordability';
import { WEEK_LENGTH_DAYS as DAYS_PER_WEEK } from '../lib/weeklySafeToSpend';
import type { ShoppingCardOffer, ShoppingCardState } from '../lib/shoppingCardState';
import { ShoppingResults } from './shopping/ShoppingResults';

// Verdict accent colors — mirrored from SimulationCard emerald/crimson palette
const VERDICT_COLOR: Record<string, string> = {
  green: '#2FD98F',
  amber: '#F59E0B',
  red:   '#EF4444',
};

// Fill a translateUiString template with live JS values.
// Pattern matches how app/assistant/[id].tsx's fillTemplate works.
function fill(key: string, vars: Record<string, string>): string {
  return Object.entries(vars).reduce(
    (acc, [k, v]) => acc.split(k).join(v),
    translateUiString(key),
  );
}

// Format a number to at most 2 decimal places, trimming trailing zeros
function fmt(n: number): string {
  return n % 1 === 0 ? String(n) : n.toFixed(2).replace(/\.?0+$/, '');
}

interface AffordabilityCardProps {
  result: AffordabilityResult;
  currencySymbol: string;
  itemLabel?: string | null;
  /**
   * Budget product recommendations (docs/plans/budget-product-recommendations-2026-11-05.md).
   * Absent / unsupported_market / disabled render no product section at all.
   */
  shopping?: ShoppingCardState;
  /** The whole offer row is the tap target. */
  onOfferPress: (offer: ShoppingCardOffer) => void;
  /** Adds a quiet "Refine search" (the single primary action when nothing was confirmed). */
  onRefineSearch?: () => void;
  /** The "Try again" action of the search-failed state. */
  onRetrySearch?: () => void;
  onSavePlanPress?: (r: AffordabilityResult) => void;
  onRemindPress?: () => void;
  onAddPlannedExpense?: () => void;
}

export const AffordabilityCard = ({
  result,
  currencySymbol,
  itemLabel,
  shopping,
  onOfferPress,
  onRefineSearch,
  onRetrySearch,
  onSavePlanPress,
  onRemindPress,
  onAddPlannedExpense,
}: AffordabilityCardProps) => {
  const [collapsed, setCollapsed] = useState(false);
  // tm() picks the __nosalary wording for users whose money doesn't arrive as pay.
  const { tm } = useTranslation();
  const { verdict } = result;
  const accentColor = VERDICT_COLOR[verdict] ?? '#10B981';
  const sym = currencySymbol;

  // Breathing accent glow on the card outline.
  const glow = useSharedValue(0);
  useEffect(() => {
    glow.value = withRepeat(
      withTiming(1, { duration: 1900, easing: Easing.inOut(Easing.ease) }),
      -1,
      true,
    );
  }, [glow]);
  const glowStyle = useAnimatedStyle(() => ({ opacity: interpolate(glow.value, [0, 1], [0.18, 0.6]) }));

  // ─── Verdict label ───────────────────────────────────────────────
  const verdictLabel = verdict === 'green'
    ? translateUiString('Green')
    : verdict === 'amber'
      ? translateUiString('Amber')
      : translateUiString('Red');

  // ─── Headline sentence ────────────────────────────────────────────
  let headline: string;
  if (verdict === 'green') {
    headline = fillTokens(
      tm('afford_yes_headline'),
      { '{symbol}': sym, '{newWeekly}': fmt(result.newDailySafeToSpend * DAYS_PER_WEEK) },
    );
  } else if (verdict === 'amber') {
    headline = fill(
      "Doable, but it tightens things. Your weekly safe-to-spend drops from {symbol}{current} to {symbol}{newWeekly} for the next {days} days.",
      {
        '{symbol}': sym,
        '{current}': fmt(result.currentDailySafeToSpend * DAYS_PER_WEEK),
        '{newWeekly}': fmt(result.newDailySafeToSpend * DAYS_PER_WEEK),
        '{days}': String(result.daysUntilPayday),
      },
    );
  } else {
    headline = fillTokens(
      tm('afford_no_headline'),
      { '{symbol}': sym, '{shortfall}': fmt(result.shortfall ?? 0) },
    );
  }

  if (collapsed) {
    return (
      <Pressable style={[styles.card, { borderColor: accentColor }]} onPress={() => setCollapsed(false)}>
        <View style={styles.pillRow}>
          <View style={[styles.verdictPill, { backgroundColor: accentColor }]}>
            <Text style={styles.pillText}>{verdictLabel}</Text>
          </View>
        </View>
        <Text style={styles.headlineText} numberOfLines={2}>{headline}</Text>
      </Pressable>
    );
  }

  return (
    <Animated.View entering={FadeInDown.duration(380)} style={[styles.card, !!shopping && styles.cardWide, { borderColor: accentColor }]}>
      {/* Header: verdict pill */}
      <View style={styles.pillRow}>
        <View style={[styles.verdictPill, { backgroundColor: accentColor }]}>
          <Text style={styles.pillText}>{verdictLabel}</Text>
        </View>
        {itemLabel ? (
          <Text style={styles.itemLabel}>{itemLabel}</Text>
        ) : null}
      </View>

      {/* Headline */}
      <Text style={styles.headlineText}>{headline}</Text>

      {/* ── AMBER: advisory action buttons ───────────────────────── */}
      {verdict === 'amber' && (
        <View style={styles.amberActions}>
          <Pressable
            style={[styles.actionBtn, { backgroundColor: accentColor }]}
            onPress={() => {
              onAddPlannedExpense?.();
              setCollapsed(true);
            }}
          >
            <Text style={styles.actionBtnText}>{translateUiString('Go ahead')}</Text>
          </Pressable>
          <Pressable
            style={[styles.actionBtn, styles.actionBtnSecondary]}
            onPress={() => setCollapsed(true)}
          >
            <Text style={styles.actionBtnSecondaryText}>{translateUiString('Maybe later')}</Text>
          </Pressable>
        </View>
      )}

      {/* AMBER: remind me link */}
      {verdict === 'amber' && onRemindPress && (
        <Pressable onPress={onRemindPress} style={styles.remindRow}>
          <Text style={styles.remindLink}>{translateUiString('Remind me')}</Text>
        </Pressable>
      )}

      {/* ── RED: options list ─────────────────────────────────────── */}
      {verdict === 'red' && (
        <View style={styles.redOptions}>
          {/* Option 1: wait until payday */}
          {result.waitUntilPayday ? (
            <View style={styles.redOptionRow}>
              <View style={styles.redOptionBullet} />
              <Text style={styles.redOptionText}>
                {fillTokens(
                  tm('afford_wait_option'),
                  {
                    '{days}': String(result.waitUntilPayday.days),
                    '{symbol}': sym,
                    '{availableAfter}': fmt(result.waitUntilPayday.availableAfter),
                  },
                )}
              </Text>
            </View>
          ) : null}

          {/* Option 2: save plan */}
          {result.savePlan ? (
            <View style={styles.redOptionRow}>
              <View style={styles.redOptionBullet} />
              <View style={styles.savePlanInner}>
                <Text style={styles.redOptionText}>
                  {fill(
                    "Save {symbol}{weeklyAmount}/week — ready in {weeks} weeks.",
                    {
                      '{symbol}': sym,
                      '{weeklyAmount}': fmt(result.savePlan.weeklyAmount),
                      '{weeks}': String(result.savePlan.weeks),
                    },
                  )}
                </Text>
                {onSavePlanPress && (
                  <Pressable
                    style={styles.savePlanBtn}
                    onPress={() => onSavePlanPress(result)}
                  >
                    <Text style={styles.savePlanBtnText}>
                      {translateUiString('Start a Save Plan')}
                    </Text>
                  </Pressable>
                )}
              </View>
            </View>
          ) : null}
        </View>
      )}

      {/* ── Product offers ───────────────────────────────────────── */}
      <ShoppingResults
        shopping={shopping}
        onOfferPress={onOfferPress}
        onRefineSearch={onRefineSearch}
        onRetrySearch={onRetrySearch}
      />

      {/* Breathing accent outline */}
      <Animated.View
        pointerEvents="none"
        style={[StyleSheet.absoluteFill, styles.glowBorder, { borderColor: accentColor }, glowStyle]}
      />
    </Animated.View>
  );
};

// ─── Styles ──────────────────────────────────────────────────────────────────
// Mirrors SimulationCard tokens: dark bg #1A1A1A, borderRadius 12, padding 16,
// marginVertical 8, width 85%, alignSelf flex-start, text colors #E5E7EB / #FFF

const styles = StyleSheet.create({
  card: {
    backgroundColor: '#161E2B',
    borderRadius: 12,
    borderWidth: 1,
    padding: 16,
    marginVertical: 8,
    width: '85%',
    alignSelf: 'flex-start',
  },
  // Offers need the full chat column: at 85% their prices and "leaves" lines start to wrap.
  cardWide: { width: '100%' },
  pillRow: {
    flexDirection: 'row',
    alignItems: 'center',
    marginBottom: 10,
    gap: 8,
    flexWrap: 'wrap',
  },
  verdictPill: {
    paddingHorizontal: 10,
    paddingVertical: 3,
    borderRadius: 20,
  },
  pillText: {
    color: '#FFF',
    fontSize: 11,
    fontWeight: '700',
    letterSpacing: 0.5,
    textTransform: 'uppercase',
  },
  itemLabel: {
    color: '#9CA3AF',
    fontSize: 13,
    flexShrink: 1,
  },
  headlineText: {
    color: '#C7CFDB',
    fontSize: 14,
    lineHeight: 22,
    marginBottom: 12,
  },
  // AMBER
  amberActions: {
    flexDirection: 'row',
    gap: 8,
    marginBottom: 8,
  },
  actionBtn: {
    flex: 1,
    paddingVertical: 10,
    borderRadius: 8,
    alignItems: 'center',
  },
  actionBtnText: {
    color: '#FFF',
    fontWeight: '600',
    fontSize: 14,
  },
  actionBtnSecondary: {
    backgroundColor: '#2D2D2D',
  },
  actionBtnSecondaryText: {
    color: '#9CA3AF',
    fontWeight: '600',
    fontSize: 14,
  },
  remindRow: {
    marginTop: 4,
    alignItems: 'center',
  },
  remindLink: {
    color: '#6B7280',
    fontSize: 12,
    textDecorationLine: 'underline',
  },
  // RED
  redOptions: {
    gap: 10,
    marginBottom: 4,
  },
  redOptionRow: {
    flexDirection: 'row',
    gap: 8,
    alignItems: 'flex-start',
  },
  redOptionBullet: {
    width: 6,
    height: 6,
    borderRadius: 3,
    backgroundColor: '#EF4444',
    marginTop: 8,
  },
  redOptionText: {
    color: '#E5E7EB',
    fontSize: 13,
    lineHeight: 20,
    flex: 1,
  },
  savePlanInner: {
    flex: 1,
    gap: 6,
  },
  savePlanBtn: {
    backgroundColor: '#10B981',
    paddingVertical: 8,
    paddingHorizontal: 12,
    borderRadius: 8,
    alignSelf: 'flex-start',
  },
  savePlanBtnText: {
    color: '#FFF',
    fontWeight: '600',
    fontSize: 13,
  },
  glowBorder: {
    borderRadius: 12,
    borderWidth: 1.5,
  },
});
