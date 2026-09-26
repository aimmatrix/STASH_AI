// components/BudgetRebalanceCard.tsx
//
// Money Personality — Phase 3 surface. When the user's spending has drifted from
// their budget (or they have none, or it no longer leaves room for bills +
// goals), this card proposes a rebalanced budget grounded in how they actually
// spend — and "Review & apply" opens the budget editor PRE-FILLED with the
// proposal. Nothing is written until they approve. Renders nothing for free
// users or when no rebalance is warranted.

import React, { useCallback, useEffect, useRef, useState } from 'react';
import { useFocusEffect } from '@react-navigation/native';
import { StyleSheet, View } from 'react-native';
import { Scale, X } from 'lucide-react-native';
import { Pressable } from './Pressable';
import { Text } from './Text';
import { useAuth } from '../context/AuthContext';
import { useProStatus } from '../context/ProStatusContext';
import { supabase } from '../lib/supabase';
import { loadCommittedMonthly } from '../lib/budgetCommitments';
import { useCurrency } from '../context/CurrencyContext';
import { formatMoneyAnyCurrency } from '../constants/Currencies';
import { convertMajorDebt } from '../lib/splitBillConversion';
import { Analytics } from '../lib/analytics';
import { fetchFinancialPersonality, fetchPersonalityDrift } from '../lib/financialPersonality';
import {
    buildRestructureProposal,
    computeMonthlyGoalContribution,
    obligationBudgetCategory,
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
    const localSnooze = useRef<{ userId: string; until: number } | null>(null);

    // Stable signal that changes whenever the budget itself changes (e.g. right
    // after the user applies a rebalance) so the effect re-evaluates and the
    // card clears itself once the budget fits.
    const budgetKey = JSON.stringify(Object.entries(currentBudgets ?? {}).sort(([a], [b]) => a.localeCompare(b)));
    const goalKey = JSON.stringify(goals);
    // Everything a proposal is computed from. When it changes, the proposal on
    // screen no longer describes this budget and is hidden at once.
    const inputsKey = JSON.stringify([user?.id ?? null, viewerIsPro, monthlyIncome, budgetKey, goalKey, currencyCode, currencySymbol]);
    const lastInputsKey = useRef<string | null>(null);
    // Whether the card is on screen right now (synced after each commit).
    const visibleRef = useRef(false);

    // The dashboard stays mounted across tabs. Refresh on returning to it so
    // newly learned forecasts become visible without interrupting each purchase.
    // Only a first load or new inputs hide the card; a focus refresh keeps the
    // last settled proposal on screen until the new one lands.
    useFocusEffect(useCallback(() => {
        let active = true;
        if (lastInputsKey.current !== inputsKey) {
            lastInputsKey.current = inputsKey;
            setProposal(null);
        }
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
                const localUntil = localSnooze.current?.userId === user.id ? localSnooze.current.until : 0;
                if (isRebalanceSnoozed(Math.max(snoozeUntil, localUntil), Date.now())) { setProposal(null); return; }
                localSnooze.current = null;

                // From here a read that fails returns without touching the card: a
                // proposal already on screen was built from data that did load, so it
                // stays until a refresh settles. A first load simply stays hidden.
                const bundle = await fetchFinancialPersonality();
                // null = error OR not entitled server-side; viewerIsPro gates the card.
                if (!active || !bundle) return;
                const baselines = bundle.baselines;
                if (baselines.length === 0) { setProposal(null); return; } // nothing left to propose from

                let monthlyBillsNeed = 0;
                const monthlyObligationFloors: Partial<Record<'Housing' | 'Bills', number>> = {};
                try {
                    const { data, error } = await supabase.rpc('calculate_monthly_obligation_need', { p_user_id: user.id });
                    if (error || !data) return; // Never advertise bill coverage when obligations could not load.
                    const obligations = (data as { obligations?: { name?: string; monthly_needed?: number; currency_code?: string }[] }).obligations;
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
                    needs.forEach((amount, index) => {
                        const category = obligationBudgetCategory(obligations[index].name);
                        monthlyObligationFloors[category] = (monthlyObligationFloors[category] ?? 0) + amount;
                    });
                    monthlyBillsNeed = monthlyObligationFloors.Bills ?? 0;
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

                // Subscriptions already signed up for are a floor, never a cut.
                // Like obligations above: no proposal when they can't load.
                let committedMonthly: Record<string, number>;
                try { committedMonthly = await loadCommittedMonthly(user.id, currencyCode); } catch { return; }
                if (!active) return;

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
                    monthlyObligationFloors,
                    monthlyGoalsNeed,
                    committedMonthly,
                    currencySymbol,
                    currencyCode,
                    now,
                    driftDetected,
                });
                if (!active) return;
                if (!p.warranted) { setProposal(null); return; } // budget now fits → hide the card
                // The card stays up while a refresh runs, so a dismiss or apply tapped
                // meanwhile wins over this result. Un-dismiss only with a fresh proposal.
                if (localSnooze.current) return;
                // One impression per appearance: a refresh that updates a card
                // already on screen is not a new "shown".
                const appearing = !visibleRef.current;
                setDismissed(false);
                setProposal(p);
                if (appearing) Analytics.budgetRebalanceShown({
                    change_count: p.proposals.length,
                    bills_covered: p.billsCovered,
                    goals_covered: p.goalsCovered,
                });
            } catch { /* never crash the dashboard */ }
        })();
        return () => { active = false; };
    // currentBudgets/goals identities change per render; inputsKey carries their
    // stable primitives, so budgetKey re-runs this after applying a rebalance.
    // eslint-disable-next-line react-hooks/exhaustive-deps
    }, [inputsKey]));

    const visible = viewerIsPro && !dismissed && !!proposal;
    useEffect(() => { visibleRef.current = visible; }, [visible]);

    if (!visible) return null;

    const m = (n: number) => formatMoneyAnyCurrency(n, currencyCode);
    const topChanges = proposal.proposals.filter((p) => p.delta !== 0).slice(0, 3);

    const handleApply = () => {
        Analytics.budgetRebalanceReviewed({ change_count: proposal.proposals.length });
        // They acted on it — snooze for a long rest so it doesn't immediately
        // re-nag from a residual rounding delta after the budget is saved.
        if (user) {
            localSnooze.current = { userId: user.id, until: Date.now() + APPLY_SNOOZE_MS };
            void snoozeRebalance(user.id, APPLY_SNOOZE_MS);
        }
        setDismissed(true);
        onApply(proposal.proposedLimits, proposal.reason);
    };
    const handleDismiss = () => {
        Analytics.budgetRebalanceDismissed({ change_count: proposal.proposals.length });
        // Persist the dismiss so it doesn't return on the next dashboard mount.
        if (user) {
            localSnooze.current = { userId: user.id, until: Date.now() + DISMISS_SNOOZE_MS };
            void snoozeRebalance(user.id, DISMISS_SNOOZE_MS);
        }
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
    changeRow: { flexDirection: 'row', flexWrap: 'wrap', gap: 4, justifyContent: 'space-between', alignItems: 'center' },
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
