import React, { useEffect, useState } from 'react';
import { ActivityIndicator, StyleSheet, View } from 'react-native';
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
import { formatIsolatedAmount } from '../lib/currencyBidi';
import { useTranslation } from '../context/LanguageContext';
import type { AffordabilityResult } from '../lib/affordability';
import { WEEK_LENGTH_DAYS as DAYS_PER_WEEK } from '../lib/weeklySafeToSpend';
import type { ProductPick } from '../lib/productSuggestions';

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

// Animate a number from 0 → target once on mount (ease-out cubic), driven on the
// JS thread via requestAnimationFrame. Used for the product prices.
function useCountUp(target: number, duration = 650): number {
  const [val, setVal] = useState(0);
  useEffect(() => {
    let raf = 0;
    let start: number | null = null;
    const tick = (ts: number) => {
      if (start === null) start = ts;
      const t = Math.min(1, (ts - start) / duration);
      setVal(target * (1 - Math.pow(1 - t, 3)));
      if (t < 1) raf = requestAnimationFrame(tick);
      else setVal(target);
    };
    raf = requestAnimationFrame(tick);
    return () => cancelAnimationFrame(raf);
  }, [target, duration]);
  return val;
}

interface AffordabilityCardProps {
  result: AffordabilityResult;
  currencySymbol: string;
  itemLabel?: string | null;
  products?: ProductPick[];
  sponsored?: ProductPick[];
  disclosure?: string;
  /** Product discovery is still in flight — show the section with a spinner. */
  productsLoading?: boolean;
  /** Product discovery ran and came back with nothing (error or empty result). */
  productsFailed?: boolean;
  onProductPress: (p: ProductPick) => void;
  onSavePlanPress?: (r: AffordabilityResult) => void;
  onRemindPress?: () => void;
  onAddPlannedExpense?: () => void;
}

export const AffordabilityCard = ({
  result,
  currencySymbol,
  itemLabel,
  products,
  sponsored,
  disclosure,
  productsLoading,
  productsFailed,
  onProductPress,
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

  const allProducts = [...(products ?? []), ...(sponsored ?? [])];
  const hasProducts = allProducts.length > 0;
  // The section renders whenever discovery is happening or has happened — the
  // original bug was that it only rendered on success, so every failure mode
  // (quota 429, network, over-tight price filter) looked identical to "we
  // never tried": a bare card with no explanation.
  const showProducts = hasProducts || !!productsLoading || !!productsFailed;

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
    <Animated.View entering={FadeInDown.duration(380)} style={[styles.card, { borderColor: accentColor }]}>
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

      {/* ── Product cards ─────────────────────────────────────────── */}
      {showProducts ? (
        <View style={styles.productsSection}>
          <View style={styles.divider} />
          {/* Not "Cheaper options" any more — a 'stretch' pick is deliberately
              above the pool, so the old header would have been a lie. */}
          <Text style={styles.productsSectionHeader}>
            {translateUiString('Options we found')}
          </Text>

          {/* In flight — a quiet spinner, not a blank gap */}
          {productsLoading ? (
            <View style={styles.productsStatusRow}>
              <ActivityIndicator size="small" color="#5A6475" />
              <Text style={styles.productsStatusText}>
                {translateUiString('Finding real options…')}
              </Text>
            </View>
          ) : null}

          {/* Settled with nothing to show — say so once, calmly */}
          {!productsLoading && productsFailed && !hasProducts ? (
            <Text style={styles.productsStatusText}>
              {translateUiString("Couldn't fetch suggestions right now.")}
            </Text>
          ) : null}

          {/* Organic affiliate picks */}
          {(products ?? []).map((p, idx) => (
            <ProductCard
              key={`aff-${idx}`}
              product={p}
              sym={sym}
              index={idx}
              onPress={() => onProductPress(p)}
            />
          ))}

          {/* Sponsored picks */}
          {(sponsored ?? []).length > 0 && (
            <>
              {(sponsored ?? []).map((p, idx) => (
                <ProductCard
                  key={`sp-${idx}`}
                  product={{ ...p, sponsored: true }}
                  sym={sym}
                  index={(products?.length ?? 0) + idx}
                  onPress={() => onProductPress(p)}
                />
              ))}
            </>
          )}

          {/* Disclosure — only meaningful next to actual links */}
          {hasProducts && disclosure ? (
            <Text style={styles.disclosure}>{disclosure}</Text>
          ) : null}
        </View>
      ) : null}

      {/* Breathing accent outline */}
      <Animated.View
        pointerEvents="none"
        style={[StyleSheet.absoluteFill, styles.glowBorder, { borderColor: accentColor }, glowStyle]}
      />
    </Animated.View>
  );
};

// ─── Product card sub-component ──────────────────────────────────────────────

interface ProductCardProps {
  product: ProductPick;
  sym: string;
  onPress: () => void;
  index?: number;
}

const ProductCard = ({ product, sym, onPress, index = 0 }: ProductCardProps) => {
  const numeric = Number(product.estPrice);
  const isNum = String(product.estPrice ?? '').trim() !== '' && Number.isFinite(numeric);
  const shown = useCountUp(isNum ? numeric : 0);
  // Bidi-safe money: the "~" rides INSIDE the isolate with the symbol so an
  // Arabic-script symbol (AED "د.إ", OMR "ر.ع.") can't flip the token or, via
  // bidi rule W2, reverse the digits themselves. Never hand-build sym + number.
  const priceText = formatIsolatedAmount(
    `~${sym}`,
    isNum ? Math.round(shown).toLocaleString() : String(product.estPrice ?? ''),
  );
  // 'stretch' is the honest label for a real product above the pool — it is
  // shown rather than dropped, which is the whole point of keeping it.
  const isStretch = product.tier === 'stretch';
  const tierLabel = isStretch
    ? translateUiString('Stretch')
    : translateUiString('Fits your budget');
  return (
    <Animated.View entering={FadeInDown.delay(120 + index * 70).duration(320)}>
      <Pressable style={styles.productCard} onPress={onPress}>
        <View style={styles.productCardTop}>
          <Text style={styles.productName} numberOfLines={1}>{product.name}</Text>
          <Text style={styles.productPrice}>{priceText}</Text>
        </View>
        <Text style={styles.productRetailer}>{product.retailer}</Text>
        <Text style={styles.productWhy} numberOfLines={1}>{product.whyItFits}</Text>
        <View style={styles.productChipRow}>
          <View style={[
            styles.fitChip,
            { backgroundColor: isStretch ? '#F59E0B' : '#2FD98F' },
          ]}>
            <Text style={styles.fitChipText}>{tierLabel}</Text>
          </View>
          {product.sponsored && (
            <View style={styles.sponsoredChip}>
              <Text style={styles.sponsoredChipText}>{translateUiString('Sponsored')}</Text>
            </View>
          )}
        </View>
      </Pressable>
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
  // Products
  productsSection: {
    marginTop: 4,
  },
  divider: {
    height: 1,
    backgroundColor: '#232d3d',
    marginVertical: 12,
  },
  productsSectionHeader: {
    color: '#5A6475',
    fontSize: 11,
    fontWeight: '700',
    letterSpacing: 0.8,
    textTransform: 'uppercase',
    marginBottom: 10,
  },
  productsStatusRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
    marginBottom: 8,
  },
  productsStatusText: {
    color: '#5A6475',
    fontSize: 12,
    lineHeight: 18,
    flexShrink: 1,
    marginBottom: 4,
  },
  productCard: {
    backgroundColor: '#1A2230',
    borderRadius: 8,
    padding: 10,
    marginBottom: 8,
  },
  productCardTop: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'flex-start',
    marginBottom: 2,
  },
  productName: {
    color: '#FFF',
    fontSize: 13,
    fontWeight: '600',
    flex: 1,
    marginRight: 8,
  },
  productPrice: {
    color: '#3DDC97',
    fontSize: 13,
    fontWeight: '700',
    fontFamily: 'monospace',
    letterSpacing: 0.2,
  },
  productRetailer: {
    color: '#5A6475',
    fontSize: 11,
    marginBottom: 2,
  },
  productWhy: {
    color: '#8B95A5',
    fontSize: 12,
    lineHeight: 18,
    marginBottom: 6,
  },
  productChipRow: {
    flexDirection: 'row',
    gap: 6,
    flexWrap: 'wrap',
  },
  fitChip: {
    paddingHorizontal: 6,
    paddingVertical: 2,
    borderRadius: 10,
  },
  fitChipText: {
    color: '#FFF',
    fontSize: 10,
    fontWeight: '600',
    // No textTransform: the chip now carries a translated phrase, and
    // 'capitalize' would title-case every word of it in de/fr/es/it/nl/tr.
  },
  sponsoredChip: {
    backgroundColor: '#374151',
    paddingHorizontal: 6,
    paddingVertical: 2,
    borderRadius: 10,
  },
  sponsoredChipText: {
    color: '#9CA3AF',
    fontSize: 10,
    fontWeight: '600',
  },
  disclosure: {
    color: '#5A6475',
    fontSize: 10,
    lineHeight: 15,
    marginTop: 4,
  },
  glowBorder: {
    borderRadius: 12,
    borderWidth: 1.5,
  },
});
