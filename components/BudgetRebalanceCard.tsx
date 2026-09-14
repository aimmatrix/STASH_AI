// components/BudgetRebalanceCard.tsx
//
// Money Personality — Phase 3 surface. When the user's spending has drifted from
// their budget (or they have none, or it no longer leaves room for bills +
// goals), this card proposes a rebalanced budget grounded in how they actually
// spend — and "Review & apply" opens the budget editor PRE-FILLED with the
// proposal. Nothing is written until they approve. Renders nothing for free
// users or when no rebalance is warranted.

import React, { useEffect, useState } from 'react';
import { StyleSheet, View } from 'react-native';
import { Scale, X } from 'lucide-react-native';
import { Pressable } from './Pressable';
import { Text } from './Text';
import { useAuth } from '../context/AuthContext';
import { useProStatus } from '../context/ProStatusContext';
import { supabase } from '../lib/supabase';
import { useCurrency } from '../context/CurrencyContext';
import { convertMajorDebt } from '../lib/splitBillConversion';
import { Analytics } from '../lib/analytics';
import { fetchFinancialPersonality, fetchPersonalityDrift } from '../lib/financialPersonality';
import {
    buildRestructureProposal,
    computeMonthlyGoalContribution,
    type GoalLite,
    type RestructureProposal,
} from '../lib/budgetRestructure';
import {
    APPLY_SNOOZE_MS,
    DISMISS_SNOOZE_MS,
    getRebalanceSnoozeUntil,
    isRebalanceSnoozed,
    snoozeRebalance,
} from '../lib/budgetRebalanceSnooze';

interface Props {
    currentBudgets: Record<string, number>;
    monthlyIncome: number;
    goals: GoalLite[];
    currencySymbol: string;
    onApply: (proposedLimits: Record<string, number>, rationale: string) => void;
}

export const BudgetRebalanceCard = React.memo(function BudgetRebalanceCard({ currentBudgets, monthlyIncome, goals, currencySymbol, onApply }: Props) {
    const { user } = useAuth();
    const { currencyCode } = useCurrency();
    const { viewerIsPro } = useProStatus();
    const [proposal, setProposal] = useState<RestructureProposal | null>(null);
    const [dismissed, setDismissed] = useState(false);

    // Stable signal that changes whenever the budget itself changes (e.g. right
    // after the user applies a rebalance) so the effect re-evaluates and the
    // card clears itself once the budget fits.
    const budgetKey = JSON.stringify(Object.entries(currentBudgets ?? {}).sort(([a], [b]) => a.localeCompare(b)));
    const goalKey = JSON.stringify(goals);

    useEffect(() => {
        let active = true;
        setProposal(null);
        if (!viewerIsPro || !user) return () => { active = false; };
        (async () => {
            try {
                // Respect a persisted snooze FIRST. Once the user dismisses or
                // reviews & applies a proposal, the card stays gone until the
                // cooldown passes — even across dashboard re-mounts and app
                // relaunches. This is what stops it re-appearing "after every
                // purchase" / right after the user already accepted it. If their
                // spending keeps drifting, a fresh proposal surfaces AFTER the
                // cooldown (a calm, spaced cadence, not a per-visit interrupt).
                const snoozeUntil = await getRebalanceSnoozeUntil(user.id);
                if (!active) return;
                if (isRebalanceSnoozed(snoozeUntil, Date.now())) { setProposal(null); return; }

                const bundle = await fetchFinancialPersonality();
                const baselines = (bundle?.baselines ?? []).map((b) => ({ category: b.category, mean_monthly: b.mean_monthly }));
                if (baselines.length === 0) return;

                let monthlyBillsNeed = 0;
                try {
                    const { data, error } = await supabase.rpc('calculate_monthly_obligation_need', { p_user_id: user.id });
                    if (error || !data) return; // Never advertise bill coverage when obligations could not load.
                    const obligations = (data as { obligations?: { monthly_needed?: number; currency_code?: string }[] }).obligations;
                    // Mixed-currency totals are not additive; convert each bill.
                    if (!Array.isArray(obligations)) return;
                    const needs = await Promise.all(obligations.map(async row => {
                        const amount = Math.max(0, Number(row.monthly_needed) || 0);
                        const from = row.currency_code?.toUpperCase() || currencyCode;
                        if (amount === 0 || from === currencyCode) return amount;
                        const converted = await convertMajorDebt(amount, from, currencyCode);
                        if (!converted) throw new Error('Obligation conversion unavailable');
                        return converted.converted;
                    }));
                    monthlyBillsNeed = needs.reduce((sum, amount) => sum + amount, 0);
                } catch { return; }

                const now = new Date().toISOString();
                const goalNeeds = await Promise.all((goals ?? []).filter(goal => !goal.is_shared).map(async goal => {
                    const amount = computeMonthlyGoalContribution(goal, now);
                    const from = goal.currency_code?.toUpperCase() || currencyCode;
                    if (amount === 0 || from === currencyCode) return amount;
                    const converted = await convertMajorDebt(amount, from, currencyCode);
                    if (!converted) throw new Error('Goal conversion unavailable');
                    return converted.converted;
                }));
                const monthlyGoalsNeed = goalNeeds.reduce((sum, amount) => sum + amount, 0);

                // Has the engine flagged a habit shift this month? Colours the reason.
                const drift = await fetchPersonalityDrift();
                const driftDetected = (drift ?? []).some(
                    (d) => d.direction === 'up' && (d.severity === 'high' || d.severity === 'watch'),
                );

                const p = buildRestructureProposal({
                    baselines,
                    currentBudgets: currentBudgets ?? {},
                    monthlyIncome,
                    monthlyBillsNeed,
                    monthlyGoalsNeed,
                    currencySymbol,
                    now,
                    driftDetected,
                });
                if (!active) return;
                if (!p.warranted) { setProposal(null); return; } // budget now fits → hide the card
                setProposal(p);
                Analytics.budgetRebalanceShown({
                    change_count: p.proposals.length,
                    bills_covered: p.billsCovered,
                    goals_covered: p.goalsCovered,
                });
            } catch { /* never crash the dashboard */ }
        })();
        return () => { active = false; };
    // currentBudgets/goals identities change per render; depend on stable primitives.
    // budgetKey re-runs this when the budget changes (e.g. after applying).
    // eslint-disable-next-line react-hooks/exhaustive-deps
    }, [viewerIsPro, user?.id, monthlyIncome, budgetKey, goalKey, currencyCode]);

    if (!viewerIsPro || dismissed || !proposal) return null;

    const m = (n: number) => `${currencySymbol}${Math.round(n).toLocaleString('en-US')}`;
    const topChanges = proposal.proposals.filter((p) => p.delta !== 0).slice(0, 3);

    const handleApply = () => {
        Analytics.budgetRebalanceReviewed({ change_count: proposal.proposals.length });
        // They acted on it — snooze for a long rest so it doesn't immediately
        // re-nag from a residual rounding delta after the budget is saved.
        if (user) void snoozeRebalance(user.id, APPLY_SNOOZE_MS);
        setDismissed(true);
        onApply(proposal.proposedLimits, proposal.reason);
    };
    const handleDismiss = () => {
        Analytics.budgetRebalanceDismissed({ change_count: proposal.proposals.length });
        // Persist the dismiss so it doesn't return on the next dashboard mount.
        if (user) void snoozeRebalance(user.id, DISMISS_SNOOZE_MS);
        setDismissed(true);
    };

    return (
        <View style={styles.card}>
            <View style={styles.header}>
                <View style={styles.iconBadge}>
                    <Scale size={20} color="#10B981" />
                </View>
                <Text style={styles.title}>Rebalance your budget</Text>
                <Pressable onPress={handleDismiss} style={styles.close} hitSlop={10} accessibilityRole="button" accessibilityLabel="Dismiss">
                    <X size={16} color="#6B7280" />
                </Pressable>
            </View>

            <Text style={styles.reason}>{proposal.reason}</Text>

            {topChanges.length > 0 && (
                <View style={styles.changes}>
                    {topChanges.map((c) => (
                        <View key={c.category} style={styles.changeRow}>
                            <Text style={styles.changeCat}>{c.category}</Text>
                            <Text style={[styles.changeDelta, { color: c.delta > 0 ? '#10B981' : '#F59E0B' }]}>
                                {c.delta > 0 ? '+' : '−'}{m(Math.abs(c.delta))}/mo
                            </Text>
                        </View>
                    ))}
                </View>
            )}

            <Text style={styles.protects}>
                Keeps {m(proposal.proposedSavings)}/mo for savings & goals{proposal.billsCovered ? ', and covers your bills' : ''}.
            </Text>

            <Pressable
                onPress={handleApply}
                style={({ pressed }) => [styles.cta, pressed && { opacity: 0.9 }]}
                accessibilityRole="button"
                accessibilityLabel="Review and apply the rebalanced budget"
            >
                <Text style={styles.ctaText}>Review &amp; apply</Text>
            </Pressable>
        </View>
    );
});

const styles = StyleSheet.create({
    card: {
        backgroundColor: '#0A0A0A',
        borderRadius: 16,
        borderWidth: 1,
        borderColor: '#1A1A1A',
        padding: 16,
        marginBottom: 16,
        // Subtle emerald glow, matching the AI Whisper / habit-shift banners.
        shadowColor: '#10B981',
        shadowOpacity: 0.15,
        shadowRadius: 12,
        shadowOffset: { width: 0, height: 2 },
    },
    header: { flexDirection: 'row', alignItems: 'center', gap: 10 },
    iconBadge: {
        width: 36,
        height: 36,
        borderRadius: 11,
        alignItems: 'center',
        justifyContent: 'center',
        backgroundColor: 'rgba(16,185,129,0.12)',
    },
    title: {
        flex: 1,
        fontSize: 15,
        fontFamily: 'Inter_700Bold',
        fontWeight: '700',
        color: '#FFFFFF',
    },
    close: { padding: 4 },
    reason: {
        fontSize: 13,
        lineHeight: 19,
        color: '#9CA3AF',
        fontFamily: 'Inter_400Regular',
        marginTop: 10,
    },
    changes: {
        marginTop: 12,
        gap: 6,
    },
    changeRow: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center' },
    changeCat: { fontSize: 13, color: '#E5E7EB', fontFamily: 'Inter_500Medium' },
    changeDelta: { fontSize: 13, fontFamily: 'Inter_600SemiBold', fontWeight: '600' },
    protects: {
        fontSize: 12,
        lineHeight: 17,
        color: '#6B7280',
        fontFamily: 'Inter_400Regular',
        marginTop: 12,
    },
    cta: {
        marginTop: 14,
        backgroundColor: '#10B981',
        borderRadius: 12,
        paddingVertical: 12,
        alignItems: 'center',
    },
    ctaText: {
        color: '#FFFFFF',
        fontSize: 14,
        fontFamily: 'Inter_600SemiBold',
        fontWeight: '700',
    },
});
