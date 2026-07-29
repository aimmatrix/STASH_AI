// components/WishlistRealityCheck.tsx
//
// The part of the feature that is allowed to say no.
//
// Shown on the create screen (live, as the user types a price and a date) and
// again on the item itself. One component for both so the answer cannot change
// between "before you tap Create" and "after" — a wishlist that promises a
// watch on the create screen and retracts it on the next screen would be worse
// than one that never promised.
//
// COPY RULE: the gap is never hidden, softened into a percentage, or replaced
// with encouragement. When the target is out of reach the headline figure is
// the REAL one ("by 28 September you can realistically reach £3,000, not
// £4,000") and the shortfall is stated in money. The optimism, where it is
// warranted, goes into "here's when you could actually have it" — which is
// useful — rather than into hedging the number.

import { CalendarClock, CircleAlert, CircleCheck, CircleHelp } from 'lucide-react-native';
import { StyleSheet, View } from 'react-native';
import { Text } from './Text';
import { useTranslation } from '../context/LanguageContext';
import { formatMoney, type CurrencyCode } from '../constants/Currencies';
import type { TargetProjection } from '../lib/wishlistProjection';

interface Props {
    projection: TargetProjection;
    itemName: string;
    currencyCode: CurrencyCode;
    /** Hides the supporting per-day rows — the create screen's live preview is
     *  tighter than the item's own panel. */
    compact?: boolean;
}

function formatDay(daysFromNow: number): string {
    const d = new Date();
    d.setDate(d.getDate() + daysFromNow);
    return d.toLocaleDateString(undefined, { day: 'numeric', month: 'long', year: 'numeric' });
}

export function WishlistRealityCheck({ projection, itemName, currencyCode, compact }: Props) {
    const { t } = useTranslation();
    const money = (v: number) => formatMoney(v, currencyCode);
    const name = itemName.trim() || t('wishlist_this_item');

    // ── We genuinely don't know ──────────────────────────────────────────────
    // Deliberately NOT rendered as a failure: an empty income field is not
    // evidence the user can't afford something, and showing a £0 projection as
    // if it were a verdict would be the app asserting something it never
    // computed.
    if (projection.basis === 'unknown_capacity') {
        return (
            <View style={[styles.card, styles.cardNeutral]}>
                <View style={styles.headRow}>
                    <CircleHelp color="#9CA3AF" size={18} />
                    <Text style={[styles.title, styles.titleNeutral]}>{t('wishlist_unknown_title')}</Text>
                </View>
                <Text style={styles.body}>
                    {t('wishlist_unknown_body').replace('{name}', name)}
                </Text>
                {projection.perDayNeeded != null && (
                    <Text style={styles.meta}>
                        {t('wishlist_perday_needed').replace('{amount}', money(projection.perDayNeeded))}
                    </Text>
                )}
            </View>
        );
    }

    // ── Reachable ────────────────────────────────────────────────────────────
    if (projection.reachable) {
        return (
            <View style={[styles.card, styles.cardGood]}>
                <View style={styles.headRow}>
                    <CircleCheck color="#10B981" size={18} />
                    <Text style={[styles.title, styles.titleGood]}>{t('wishlist_reachable_title')}</Text>
                </View>
                {projection.perDayNeeded != null && projection.daysUntil != null ? (
                    <Text style={styles.body}>
                        {t('wishlist_reachable_body')
                            .replace('{perDay}', money(projection.perDayNeeded))
                            .replace('{name}', name)
                            .replace('{date}', formatDay(projection.daysUntil))}
                    </Text>
                ) : (
                    <Text style={styles.body}>
                        {projection.daysUntilAffordable != null
                            ? t('wishlist_reachable_undated')
                                .replace('{name}', name)
                                .replace('{date}', formatDay(projection.daysUntilAffordable))
                            : t('wishlist_reachable_body_plain').replace('{name}', name)}
                    </Text>
                )}
            </View>
        );
    }

    // ── Nothing spare ────────────────────────────────────────────────────────
    if (projection.basis === 'no_capacity') {
        return (
            <View style={[styles.card, styles.cardBad]}>
                <View style={styles.headRow}>
                    <CircleAlert color="#F59E0B" size={18} />
                    <Text style={[styles.title, styles.titleBad]}>{t('wishlist_nocapacity_title')}</Text>
                </View>
                <Text style={styles.body}>
                    {t('wishlist_nocapacity_body').replace('{name}', name)}
                </Text>
            </View>
        );
    }

    // ── The gap, stated plainly ──────────────────────────────────────────────
    return (
        <View style={[styles.card, styles.cardBad]}>
            <View style={styles.headRow}>
                <CircleAlert color="#F59E0B" size={18} />
                <Text style={[styles.title, styles.titleBad]}>{t('wishlist_gap_title')}</Text>
            </View>

            <Text style={styles.body}>
                {projection.daysUntil != null
                    ? t('wishlist_gap_body')
                        .replace('{date}', formatDay(projection.daysUntil))
                        .replace('{projected}', money(projection.projectedAmount))
                        .replace('{target}', money(projection.targetAmount))
                    : t('wishlist_gap_body_undated')
                        .replace('{projected}', money(projection.projectedAmount))
                        .replace('{target}', money(projection.targetAmount))}
            </Text>

            <Text style={styles.shortfall}>
                {t('wishlist_gap_short').replace('{shortfall}', money(projection.shortfall))}
            </Text>

            {/* The constructive half — when it IS actually reachable. */}
            <View style={styles.whenRow}>
                <CalendarClock color="#9CA3AF" size={14} />
                <Text style={styles.meta}>
                    {projection.daysUntilAffordable != null
                        ? t('wishlist_gap_when').replace('{date}', formatDay(projection.daysUntilAffordable))
                        : t('wishlist_gap_when_never')}
                </Text>
            </View>

            {!compact && projection.perDayNeeded != null && (
                <View style={styles.rateBlock}>
                    <Text style={styles.meta}>
                        {t('wishlist_perday_needed').replace('{amount}', money(projection.perDayNeeded))}
                    </Text>
                    <Text style={styles.meta}>
                        {t('wishlist_perday_actual').replace('{amount}', money(projection.perDayAllocated))}
                    </Text>
                </View>
            )}
        </View>
    );
}

const styles = StyleSheet.create({
    card: {
        borderRadius: 14,
        padding: 16,
        borderWidth: 1,
        gap: 8,
    },
    cardGood: { backgroundColor: '#10B98115', borderColor: '#10B98140' },
    cardBad: { backgroundColor: '#F59E0B12', borderColor: '#F59E0B40' },
    cardNeutral: { backgroundColor: '#1F2937', borderColor: '#374151' },
    headRow: { flexDirection: 'row', alignItems: 'center', gap: 8 },
    title: { fontSize: 15, fontFamily: 'Inter-SemiBold' },
    titleGood: { color: '#10B981' },
    titleBad: { color: '#FBBF24' },
    titleNeutral: { color: '#D1D5DB' },
    body: {
        fontSize: 14,
        lineHeight: 20,
        color: '#E5E7EB',
        fontFamily: 'Inter_400Regular',
    },
    shortfall: {
        fontSize: 14,
        color: '#FBBF24',
        fontFamily: 'Inter-SemiBold',
    },
    whenRow: { flexDirection: 'row', alignItems: 'center', gap: 6 },
    rateBlock: {
        marginTop: 4,
        paddingTop: 8,
        borderTopWidth: 1,
        borderTopColor: '#FFFFFF12',
        gap: 2,
    },
    meta: {
        fontSize: 12,
        color: '#9CA3AF',
        fontFamily: 'Inter_400Regular',
        flexShrink: 1,
    },
});
