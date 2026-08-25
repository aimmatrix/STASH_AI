// components/DebtSummaryCard.tsx
//
// Dashboard tile for debts. Tapping the card opens DebtsAllModal, a
// full-screen list of every debt where the user can change strategy or
// log a payment. Debt rows live in `pots` with goal_type='debt_payoff'.
//
// The tile leads with PROGRESS, not just the balance: how much has been paid
// off, what's gone in this month, and the month the debts clear. A number that
// only ever shows what you still owe gives a user paying diligently no signal
// that anything is working.
//
// Where each figure comes from (all real, none estimated except the date):
//   • Total owed / minimums / avg APR — live `pots` rows.
//   • Paid off + this month           — `transactions` rows with
//     category='Debt Payment', the ones lib/debtPayments.ts writes. Debt pots
//     have no original-balance column and cleared debts are deleted, so the
//     payment log is the only record of progress that exists.
//   • Debt-free by                    — lib/debtProjection.ts, a local port of
//     the `calculate-debt-payoff` simulation at zero extra payment, so the tile
//     and the (Pro) payoff plan inside DebtsAllModal name the same month.
//     It renders nothing when the debts don't amortise under minimums alone.

import { ArrowDown, ChevronRight } from 'lucide-react-native';
import { LinearGradient } from 'expo-linear-gradient';
import React, { useMemo, useState } from 'react';
import { StyleSheet, View } from 'react-native';
import { Pressable } from './Pressable';
import { Text } from './Text';
import type { DebtSummary } from '../hooks/useDashboardData';
import { formatMoney, currencyMinorUnitFactor, type CurrencyCode } from '../constants/Currencies';
import { formatIsolatedAmount } from '../lib/currencyBidi';
import { DebtsAllModal } from './DebtsAllModal';
import { defaultStrategyFor } from './DebtPayoffPlan';
import { projectDebtFree } from '../lib/debtProjection';

/**
 * Share of the original total that must be cleared before the tile switches to
 * its "final stretch" treatment (green wash, gradient bar, badge). Chosen to
 * fire only when the end is genuinely in sight — a tile that celebrates at 50%
 * is a tile users stop reading.
 */
const FINAL_STRETCH_THRESHOLD = 0.85;

/** Debt name chips shown before collapsing the rest into "+N more". */
const MAX_CHIPS = 3;

interface DebtSummaryCardProps {
    debtSummary: DebtSummary;
    currencyCode: string;
    onUpdate: () => void; // refetch dashboard after a payment / strategy change
    /**
     * Called when a debt is paid off in full. The dashboard owns the
     * celebration overlay so it survives this card unmounting after the
     * paid-off debt is auto-deleted (debts.length becomes 0).
     */
    onDebtPaidOff?: (debtName: string) => void;
}

/**
 * A money figure that sits INLINE with words ("£1,240 paid off") has to ride
 * inside a bidi isolate, or an Arabic-script symbol (AED, OMR) reorders the
 * token — and, via bidi rule W2, the digits inside it. The symbol is already
 * part of the Intl output, so pass an empty symbol and let currencyBidi supply
 * only the LRI…PDI wrapper. Never hand-build symbol + number.
 */
function money(amount: number, currencyCode: string): string {
    return formatIsolatedAmount('', formatMoney(amount, currencyCode as CurrencyCode));
}

export const DebtSummaryCard = React.memo(function DebtSummaryCard({
    debtSummary,
    currencyCode,
    onUpdate,
    onDebtPaidOff,
}: DebtSummaryCardProps) {
    const { totalDebt, totalMinimums, debts, weightedAvgApr, totalPaidOff, paidThisMonth } =
        debtSummary;
    // Cached dashboard snapshots written before this field existed have no
    // `overdraftCost` at all, so read it defensively rather than destructuring.
    const overdraftCost = debtSummary.overdraftCost ?? null;
    // Minor units come off `bank_accounts` (the rest of DebtSummary is major),
    // so convert with the currency's own factor — OMR is 3-decimal, not 2.
    const overdraftMonthlyMajor =
        overdraftCost && overdraftCost.totalMonthlyCostMinor > 0
            ? overdraftCost.totalMonthlyCostMinor /
              currencyMinorUnitFactor(overdraftCost.currency)
            : null;
    // Overdrawn, but we can't say what it costs: no rate on file. Informational
    // only — the entry point for setting a rate lives on the account itself.
    const showOverdraftRateMissing =
        overdraftMonthlyMajor == null && !!overdraftCost && overdraftCost.hasUnknownRate;
    const [modalOpen, setModalOpen] = useState(false);

    // The starting total is what's still owed plus everything already paid —
    // the only reconstruction available, since cleared debts are deleted.
    const originalTotal = totalDebt + totalPaidOff;
    const progress = originalTotal > 0 ? Math.min(1, Math.max(0, totalPaidOff / originalTotal)) : 0;
    const isFinalStretch = totalDebt > 0 && progress >= FINAL_STRETCH_THRESHOLD;

    const { debtFreeLabel } = useMemo(
        () =>
            projectDebtFree(
                debts.map(d => ({
                    id: d.id,
                    balance: d.balance,
                    interestRate: d.interestRate,
                    minimumPayment: d.minimumPayment,
                })),
                defaultStrategyFor(debts),
            ),
        [debts],
    );

    if (debts.length === 0) {
        // No tracked debt pots — but an overdraft is money owed too. A user
        // who lives in their overdraft without ever adding a "debt" still
        // deserves to see what it costs, so render a compact overdraft-only
        // tile instead of nothing. (The dashboard's render gate mirrors this
        // condition.)
        const overdrawnMajor =
            overdraftCost && overdraftCost.totalOverdrawnMinor > 0
                ? overdraftCost.totalOverdrawnMinor /
                  currencyMinorUnitFactor(overdraftCost.currency)
                : null;
        if (overdrawnMajor != null) {
            return (
                <View
                    style={styles.card}
                    accessible
                    accessibilityRole="summary"
                    accessibilityLabel={[
                        `Overdraft. ${formatMoney(overdrawnMajor, currencyCode as CurrencyCode)} overdrawn.`,
                        overdraftMonthlyMajor != null
                            ? `Costing about ${formatMoney(overdraftMonthlyMajor, currencyCode as CurrencyCode)} a month.`
                            : '',
                    ].filter(Boolean).join(' ')}
                >
                    <Text style={styles.headerTitle}>Overdraft</Text>
                    <View style={styles.overdraftRow}>
                        <Text style={styles.eyebrow}>Overdrawn</Text>
                        <Text style={[styles.statValue, styles.statValueMuted]} translate={false}>
                            {money(overdrawnMajor, currencyCode)}
                        </Text>
                    </View>
                    {overdraftMonthlyMajor != null ? (
                        <View style={styles.overdraftRow}>
                            <Text style={styles.eyebrow}>Overdraft cost</Text>
                            <View style={styles.overdraftValue}>
                                <Text style={[styles.statValue, styles.statValueMuted]} translate={false}>
                                    {`≈ ${money(overdraftMonthlyMajor, currencyCode)}`}
                                </Text>
                                <Text style={styles.overdraftPerMonth}>/mo</Text>
                            </View>
                        </View>
                    ) : showOverdraftRateMissing ? (
                        <View style={styles.overdraftRow}>
                            <Text style={styles.eyebrow}>Overdraft cost</Text>
                            <Text style={styles.overdraftUnknown}>Overdraft rate not set</Text>
                        </View>
                    ) : null}
                </View>
            );
        }
        // Tile is rendered conditionally on the dashboard — but if it ever
        // renders with no debts, fall back to a quiet empty state.
        return (
            <View style={styles.card}>
                <Text style={styles.headerTitle}>Debts</Text>
                <Text style={styles.empty}>No debts tracked yet.</Text>
            </View>
        );
    }

    const visibleChips = debts.slice(0, MAX_CHIPS);
    const hiddenChipCount = debts.length - visibleChips.length;

    const a11yParts = [
        `Debts. Total owed ${formatMoney(totalDebt, currencyCode as CurrencyCode)}.`,
        totalPaidOff > 0
            ? `${formatMoney(totalPaidOff, currencyCode as CurrencyCode)} paid off so far.`
            : '',
        debtFreeLabel ? `Debt-free by ${debtFreeLabel}.` : '',
        overdraftMonthlyMajor != null
            ? `Overdraft cost about ${formatMoney(overdraftMonthlyMajor, currencyCode as CurrencyCode)} a month.`
            : showOverdraftRateMissing
                ? 'Overdraft rate not set.'
                : '',
        'Tap to view your payoff plan.',
    ].filter(Boolean);

    return (
        <>
            <Pressable
                onPress={() => setModalOpen(true)}
                style={({ pressed }) => [
                    styles.card,
                    isFinalStretch && styles.cardFinalStretch,
                    pressed && styles.cardPressed,
                ]}
                accessibilityRole="button"
                accessibilityLabel={a11yParts.join(' ')}
            >
                {isFinalStretch && (
                    <LinearGradient
                        colors={['#0F2523', '#0F1619', '#0F1116']}
                        locations={[0, 0.45, 0.78]}
                        start={{ x: 0.5, y: 0 }}
                        end={{ x: 0.5, y: 1 }}
                        style={styles.finalStretchWash}
                        pointerEvents="none"
                    />
                )}

                {/* ── Headline: what's owed, and the momentum against it ── */}
                <View style={styles.header}>
                    <View style={styles.headerLeft}>
                        <Text style={styles.eyebrow}>Total owed</Text>
                        <Text style={styles.headerAmount}>
                            {formatMoney(totalDebt, currencyCode as CurrencyCode)}
                        </Text>
                    </View>

                    {isFinalStretch ? (
                        <View style={styles.pill}>
                            <Text style={styles.pillFinalStretch}>FINAL STRETCH</Text>
                        </View>
                    ) : paidThisMonth > 0 ? (
                        <View style={styles.pill}>
                            <ArrowDown color="#34D399" size={11} strokeWidth={3} />
                            <Text style={styles.pillAmount}>
                                {formatMoney(paidThisMonth, currencyCode as CurrencyCode)}
                            </Text>
                            <Text style={styles.pillCaption}>THIS MO</Text>
                        </View>
                    ) : null}
                </View>

                {/* ── Progress: only once there is progress to show ──
                    At 0% the bar is an empty grey rail that reads as failure,
                    so a user who has never logged a payment simply doesn't
                    get one. The debt-free date still stands on its own. */}
                {(totalPaidOff > 0 || debtFreeLabel) && (
                    <View style={styles.progressBlock}>
                        {totalPaidOff > 0 && (
                            <View style={styles.progressTrack}>
                                {isFinalStretch ? (
                                    <LinearGradient
                                        colors={['#10B981', '#34D399']}
                                        start={{ x: 0, y: 0.5 }}
                                        end={{ x: 1, y: 0.5 }}
                                        style={[
                                            styles.progressFillShape,
                                            styles.progressFillGlow,
                                            { width: `${progress * 100}%` },
                                        ]}
                                    />
                                ) : (
                                    <View
                                        style={[styles.progressFill, { width: `${progress * 100}%` }]}
                                    />
                                )}
                            </View>
                        )}

                        <View style={styles.progressCaption}>
                            {totalPaidOff > 0 && (
                                <>
                                    <Text style={styles.captionAmount}>
                                        {money(totalPaidOff, currencyCode)}
                                    </Text>
                                    <Text style={styles.captionMuted}>paid off</Text>
                                </>
                            )}
                            {totalPaidOff > 0 && debtFreeLabel && <View style={styles.captionDot} />}
                            {debtFreeLabel && (
                                <>
                                    <Text style={styles.captionMuted}>debt-free by</Text>
                                    <Text
                                        style={[
                                            styles.captionStrong,
                                            isFinalStretch && styles.captionStrongFinal,
                                        ]}
                                        translate={false}
                                    >
                                        {debtFreeLabel}
                                    </Text>
                                </>
                            )}
                        </View>
                    </View>
                )}

                {/* ── Stats row ── */}
                <View style={styles.statsRow}>
                    <View style={styles.stat}>
                        <Text style={styles.eyebrow}>Monthly minimums</Text>
                        <Text style={styles.statValue}>
                            {formatMoney(totalMinimums, currencyCode as CurrencyCode)}
                        </Text>
                    </View>
                    {weightedAvgApr != null && (
                        <>
                            <View style={styles.statDivider} />
                            <View style={styles.stat}>
                                <Text style={styles.eyebrow}>Avg APR</Text>
                                <Text style={[styles.statValue, styles.statValueMuted]}>
                                    {`${weightedAvgApr.toFixed(1)}%`}
                                </Text>
                            </View>
                        </>
                    )}
                </View>

                {/* ── Overdraft cost ──
                    An overdraft is money owed too, and its monthly price is
                    invisible on a statement. One quiet factual row: what it
                    costs, or that we don't know the rate. No CTA, no colour,
                    no judgement — the number is the message. */}
                {overdraftMonthlyMajor != null ? (
                    <View style={styles.overdraftRow}>
                        <Text style={styles.eyebrow}>Overdraft cost</Text>
                        <View style={styles.overdraftValue}>
                            <Text
                                style={[styles.statValue, styles.statValueMuted]}
                                translate={false}
                            >
                                {`≈ ${money(overdraftMonthlyMajor, currencyCode)}`}
                            </Text>
                            <Text style={styles.overdraftPerMonth}>/mo</Text>
                        </View>
                    </View>
                ) : showOverdraftRateMissing ? (
                    <View style={styles.overdraftRow}>
                        <Text style={styles.eyebrow}>Overdraft cost</Text>
                        <Text style={styles.overdraftUnknown}>Overdraft rate not set</Text>
                    </View>
                ) : null}

                {/* ── Debt name chips ── */}
                <View style={styles.chipRow}>
                    {visibleChips.map(debt => (
                        <View key={debt.id} style={styles.chip}>
                            <View style={styles.chipDot} />
                            <Text style={styles.chipLabel} numberOfLines={1} translate={false}>
                                {debt.name}
                            </Text>
                        </View>
                    ))}
                    {hiddenChipCount > 0 && (
                        <View style={styles.chip}>
                            <Text style={styles.chipLabel} translate={false}>
                                {`+${hiddenChipCount} more`}
                            </Text>
                        </View>
                    )}
                </View>

                <View style={styles.divider} />

                <View style={styles.footer}>
                    <Text style={styles.footerCount}>
                        {debts.length === 1 ? '1 debt tracked' : `${debts.length} debts tracked`}
                    </Text>
                    <View style={styles.viewAllRow}>
                        <Text style={styles.viewAllText}>View plan</Text>
                        <ChevronRight color="#10B981" size={16} strokeWidth={2.4} />
                    </View>
                </View>
            </Pressable>

            <DebtsAllModal
                visible={modalOpen}
                summary={debtSummary}
                currencyCode={currencyCode}
                onClose={() => setModalOpen(false)}
                onUpdate={onUpdate}
                onDebtPaidOff={onDebtPaidOff}
            />
        </>
    );
});

const styles = StyleSheet.create({
    card: {
        backgroundColor: '#0F1116',
        borderRadius: 16,
        padding: 16,
        borderWidth: 1,
        borderColor: '#1F2937',
        marginBottom: 16,
        gap: 16,
    },
    cardFinalStretch: {
        shadowColor: '#10B981',
        shadowOpacity: 0.18,
        shadowRadius: 22,
        shadowOffset: { width: 0, height: 0 },
        elevation: 6,
    },
    /**
     * Absolutely positioned rather than wrapping the card in a gradient with
     * `overflow: 'hidden'` — RN 0.81 Fabric clips a rounded, bordered box
     * inconsistently on iOS, and an absolute layer inside the border box needs
     * no clipping at all. Radius is 15 (16 minus the 1px border) so its corners
     * sit flush inside the stroke.
     */
    finalStretchWash: {
        ...StyleSheet.absoluteFillObject,
        borderRadius: 15,
    },
    cardPressed: { opacity: 0.85 },
    headerTitle: {
        color: '#FFFFFF',
        fontSize: 16,
        fontWeight: '700',
        fontFamily: 'Inter_700Bold',
    },
    empty: {
        color: '#666666',
        fontSize: 13,
        marginTop: 8,
    },

    eyebrow: {
        color: '#666666',
        fontSize: 11,
        fontFamily: 'Inter_700Bold',
        textTransform: 'uppercase',
        letterSpacing: 0.8,
    },

    header: {
        flexDirection: 'row',
        justifyContent: 'space-between',
        alignItems: 'flex-start',
        gap: 12,
    },
    headerLeft: {
        flexShrink: 1,
        gap: 8,
    },
    headerAmount: {
        color: '#EF4444',
        fontSize: 28,
        lineHeight: 30,
        fontFamily: 'JetBrainsMono_700Bold',
        letterSpacing: -0.5,
    },

    pill: {
        flexDirection: 'row',
        alignItems: 'center',
        gap: 5,
        backgroundColor: '#04130C',
        borderWidth: 1,
        borderColor: 'rgba(16,185,129,0.25)',
        borderRadius: 20,
        paddingVertical: 4,
        paddingHorizontal: 9,
        marginTop: 2,
    },
    pillAmount: {
        color: '#34D399',
        fontSize: 11,
        fontFamily: 'JetBrainsMono_700Bold',
    },
    pillCaption: {
        color: 'rgba(52,211,153,0.65)',
        fontSize: 10,
        fontFamily: 'Inter_600SemiBold',
        letterSpacing: 0.4,
    },
    pillFinalStretch: {
        color: '#10B981',
        fontSize: 11,
        fontFamily: 'Inter_800ExtraBold',
        letterSpacing: 1,
    },

    progressBlock: { gap: 9 },
    progressTrack: {
        height: 8,
        borderRadius: 4,
        backgroundColor: '#374151',
        flexDirection: 'row',
    },
    progressFillShape: {
        borderRadius: 4,
        height: 8,
    },
    progressFill: {
        backgroundColor: '#10B981',
        borderRadius: 4,
        height: 8,
    },
    progressFillGlow: {
        shadowColor: '#10B981',
        shadowOpacity: 0.55,
        shadowRadius: 6,
        shadowOffset: { width: 0, height: 0 },
    },
    progressCaption: {
        flexDirection: 'row',
        alignItems: 'center',
        flexWrap: 'wrap',
        gap: 7,
    },
    captionAmount: {
        color: '#34D399',
        fontSize: 12,
        fontFamily: 'JetBrainsMono_700Bold',
    },
    captionMuted: {
        color: '#9CA3AF',
        fontSize: 12,
        fontWeight: '500',
    },
    captionStrong: {
        color: '#F9FAFB',
        fontSize: 12,
        fontWeight: '700',
        fontFamily: 'Inter_700Bold',
    },
    captionStrongFinal: { color: '#34D399' },
    captionDot: {
        width: 3,
        height: 3,
        borderRadius: 999,
        backgroundColor: '#374151',
    },

    statsRow: {
        flexDirection: 'row',
        alignItems: 'stretch',
        gap: 14,
    },
    stat: { flex: 1, gap: 6 },
    statDivider: {
        width: 1,
        backgroundColor: '#1F2937',
    },
    statValue: {
        color: '#F9FAFB',
        fontSize: 15,
        fontFamily: 'JetBrainsMono_700Bold',
    },
    statValueMuted: { color: '#9CA3AF' },

    // Overdraft cost — a quiet baseline row, deliberately lower-contrast than
    // the stats above it. This is context, not an alarm.
    overdraftRow: {
        flexDirection: 'row',
        alignItems: 'center',
        justifyContent: 'space-between',
        gap: 12,
    },
    overdraftValue: {
        flexDirection: 'row',
        alignItems: 'baseline',
        gap: 3,
    },
    overdraftPerMonth: {
        color: '#666666',
        fontSize: 11,
        fontFamily: 'Inter_700Bold',
        letterSpacing: 0.4,
    },
    overdraftUnknown: {
        color: '#6B7280',
        fontSize: 12,
        fontFamily: 'Inter_500Medium',
    },

    chipRow: {
        flexDirection: 'row',
        flexWrap: 'wrap',
        gap: 6,
    },
    chip: {
        flexDirection: 'row',
        alignItems: 'center',
        gap: 6,
        backgroundColor: '#111827',
        borderWidth: 1,
        borderColor: '#1F2937',
        borderRadius: 20,
        paddingVertical: 6,
        paddingHorizontal: 10,
        maxWidth: '100%',
    },
    chipDot: {
        width: 5,
        height: 5,
        borderRadius: 999,
        backgroundColor: '#374151',
    },
    chipLabel: {
        color: '#9CA3AF',
        fontSize: 11,
        fontFamily: 'Inter_600SemiBold',
        flexShrink: 1,
    },

    divider: {
        height: 1,
        backgroundColor: '#1F2937',
        marginHorizontal: -16,
    },

    footer: {
        flexDirection: 'row',
        alignItems: 'center',
        justifyContent: 'space-between',
        marginTop: -2,
    },
    footerCount: {
        color: '#888888',
        fontSize: 12,
        fontWeight: '500',
    },
    viewAllRow: {
        flexDirection: 'row',
        alignItems: 'center',
        gap: 4,
    },
    viewAllText: {
        color: '#10B981',
        fontSize: 12,
        fontWeight: '700',
        fontFamily: 'Inter_700Bold',
    },
});
