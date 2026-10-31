// components/BudgetRebalanceCard.tsx
//
// Money Personality — Phase 3 surface. When the user's spending has drifted from
// their budget (or they have none, or it no longer leaves room for bills +
// goals), this row offers a rebalanced budget grounded in how they actually
// spend. It is one quiet dashboard row ("Rebalance your budget · 3 changes"):
// tapping it opens the budget editor PRE-FILLED with the proposal and its
// reasons, and nothing is written until they approve. Renders nothing for free
// users or when no rebalance is warranted.

import React, { useCallback, useEffect, useRef, useState } from 'react';
import { StyleSheet, View, type StyleProp, type ViewStyle } from 'react-native';
import { useFocusEffect } from '@react-navigation/native';
import { ChevronRight, Scale } from 'lucide-react-native';
import { QuietRow } from './dashboard/QuietCard';
import { Pressable } from './Pressable';
import { Text } from './Text';
import { fillTokens, translateUiString } from '../lib/i18n/translationStore';
import { useAuth } from '../context/AuthContext';
import { useProStatus } from '../context/ProStatusContext';
import { supabase } from '../lib/supabase';
import { budgetCommitmentsFromInputs, commitmentChargesByCategory, forecastHistoryStart, loadBudgetBuildInputs, personalGoalsMonthlyNeed, residualSpendingForecasts } from '../lib/budgetInputs';
import { getExchangeRate } from '../lib/exchangeRates';
import { useCurrency } from '../context/CurrencyContext';
import { convertMajorDebt } from '../lib/splitBillConversion';
import { Analytics } from '../lib/analytics';
import { fetchFinancialPersonality, fetchPersonalityDrift } from '../lib/financialPersonality';
import {
    buildRestructureProposal,
    fillReasonPart,
    type GoalLite,
    type RestructureProposal,
} from '../lib/budgetRestructure';
import {
    APPLY_SNOOZE_MS,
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
    /** Lets a group of cards own the spacing between them. */
    style?: StyleProp<ViewStyle>;
    /** Home "focused" look: 16px card, chevron (the whole card opens the review). False = today's row. */
    focused?: boolean;
}

/** The complete months the learned baselines average (personality-engine's
 *  computeBaselines). History from their start is read to match each bill to its
 *  past payments: its category, and what to take back out of the baselines.
 *  With a forecast among the baselines, history from the forecasts' own start
 *  (36 months) is read instead: a yearly bill can be in a seasonal forecast
 *  with no payment in these three months (re-review S2). */
const BASELINE_MONTHS = 3;

/** Changes the editor will show: it fills whole amounts, so a pennies-only
 *  delta is not a change anyone can see. */
function visibleChangeCount(p: RestructureProposal): number {
    return p.proposals.filter((c) => Math.round(c.proposed) !== Math.round(c.current)).length;
}

export const BudgetRebalanceCard = React.memo(function BudgetRebalanceCard({ currentBudgets, monthlyIncome, goals, currencySymbol, onApply, style, focused = false }: Props) {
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
                // Respect a persisted snooze FIRST. Once the user opens a
                // proposal to review it, the row stays gone until the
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

                // Every bill the plan must leave room for, read the way Build from
                // spending reads it (lib/budgetInputs): subscriptions (a foreign one
                // converted), the user's own bills in the home currency, standalone
                // recurring payments and planned expenses, each counted once. No
                // proposal when a bill is unreadable or cannot be converted: never
                // advertise bill coverage the plan cannot check.
                const now = new Date();
                let committedMonthly: Record<string, number>;
                let commitmentChargesMonthly: Record<string, number>;
                let variableForecasts: ReturnType<typeof residualSpendingForecasts>;
                let variableForecastsComplete: boolean;
                let monthlyGoalsNeed: number;
                // A forecast learns from up to 36 months: its bills are matched over the same months.
                const forecastFrom = baselines.some((b) => b.forecast) ? forecastHistoryStart(now) : null;
                try {
                    const inputs = await loadBudgetBuildInputs(supabase, user.id, {
                        now,
                        homeCurrency: currencyCode,
                        getRate: getExchangeRate,
                        historyFrom: forecastFrom ?? new Date(Date.UTC(now.getUTCFullYear(), now.getUTCMonth() - BASELINE_MONTHS, 1)),
                        // A proposal never checks the money now: skip the balance reads.
                        cash: false,
                        // The learned baselines count linked rows not reviewed yet, so the
                        // bill payments taken back out of them must include those too.
                        includeUnreviewed: true,
                    });
                    const bills = budgetCommitmentsFromInputs(inputs);
                    // Unlike a failed read, a bill that cannot be checked is a settled
                    // fact: a proposal on screen was built without it, so it goes.
                    if (bills.unresolved.length > 0) { if (active) setProposal(null); return; }
                    committedMonthly = bills.committedMonthly;
                    // The bills' own past payments in the baselines: taken out, so each
                    // bill is added once, a new one included (as Build plans them).
                    commitmentChargesMonthly = commitmentChargesByCategory(inputs.transactions, bills.chargeIds, now.toISOString(), BASELINE_MONTHS);
                    // And what each category is forecast to cost besides them, from the
                    // months its forecast learned from: its own forecast includes the
                    // bills' trend and season, so it cannot lose their average.
                    variableForecasts = residualSpendingForecasts(inputs.transactions, bills.chargeIds, now.toISOString());
                    // A history read only in part may hold bill payments in the months it missed.
                    variableForecastsComplete = forecastFrom != null && Date.parse(inputs.historyStart) <= forecastFrom.getTime();
                    // Personal dated goals, the same rule as Build (shared goals have no confirmed share).
                    monthlyGoalsNeed = await personalGoalsMonthlyNeed(goals ?? [], currencyCode, now.toISOString(), convertMajorDebt);
                } catch { return; }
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
                    monthlyGoalsNeed,
                    committedMonthly,
                    commitmentChargesMonthly,
                    variableForecasts,
                    variableForecastsComplete,
                    currencySymbol,
                    currencyCode,
                    now: now.toISOString(),
                    driftDetected,
                });
                if (!active) return;
                if (!p.warranted) { setProposal(null); return; } // budget now fits → hide the card
                // The row stays up while a refresh runs, so a tap to review it
                // meanwhile wins over this result. Un-hide only with a fresh proposal.
                if (localSnooze.current) return;
                // One impression per appearance: a refresh that updates a card
                // already on screen is not a new "shown".
                const appearing = !visibleRef.current;
                setDismissed(false);
                setProposal(p);
                if (appearing) Analytics.budgetRebalanceShown({
                    change_count: visibleChangeCount(p),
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

    const changeCount = visibleChangeCount(proposal);
    // With no budget yet every category is new, so "N changes" would say nothing.
    const title = translateUiString(proposal.noBudget ? 'Your budget is ready' : 'Rebalance your budget');
    const value = proposal.noBudget || changeCount === 0
        ? null
        : changeCount === 1
            ? translateUiString('1 change')
            : fillTokens(translateUiString('{count} changes'), { '{count}': String(changeCount) });

    // Opening the review counts as acting on it: snooze for a long rest so it
    // doesn't re-nag from a residual rounding delta after the budget is saved.
    const handleApply = () => {
        Analytics.budgetRebalanceReviewed({ change_count: changeCount });
        if (user) {
            localSnooze.current = { userId: user.id, until: Date.now() + APPLY_SNOOZE_MS };
            void snoozeRebalance(user.id, APPLY_SNOOZE_MS);
        }
        setDismissed(true);
        // Each sentence is translated before its amount goes in: a filled-in
        // string never matches a translation.
        const rationale = proposal.reasonParts
            .map((part) => fillReasonPart(part, translateUiString(part.text), translateUiString))
            .join(' ');
        onApply(proposal.proposedLimits, rationale);
    };

    if (focused) {
        return (
            <Pressable
                ph-label="home.budget-rebalance-open"
                onPress={handleApply}
                style={[focusedStyles.card, style]}
                accessibilityRole="button"
                // Everything the card shows, so VoiceOver hears the change count
                // and the over-income warning too, not the title alone.
                accessibilityLabel={[title, value, proposal.overIncome ? translateUiString('Your costs are more than your income.') : null]
                    .filter(Boolean).join('. ')}
                testID="budget-rebalance-row"
            >
                <View style={focusedStyles.titleRow}>
                    <Scale size={18} color="#9CA3AF" />
                    <Text style={focusedStyles.title}>{title}</Text>
                    <ChevronRight size={18} color="#9CA3AF" strokeWidth={2} />
                </View>
                {value ? <Text style={focusedStyles.detail}>{value}</Text> : null}
                {proposal.overIncome ? (
                    <Text style={focusedStyles.detail}>{translateUiString('Your costs are more than your income.')}</Text>
                ) : null}
            </Pressable>
        );
    }

    return (
        <QuietRow
            icon={Scale}
            title={title}
            value={value}
            // A second line only for a problem: a plan whose essentials cost
            // more than comes in must not look like a routine tidy-up.
            detail={proposal.overIncome ? translateUiString('Your costs are more than your income.') : null}
            onPress={handleApply}
            style={style}
            testID="budget-rebalance-row"
        />
    );
});

// Focused Home look (focused prop only).
const focusedStyles = StyleSheet.create({
    card: {
        padding: 16,
        borderRadius: 16,
        backgroundColor: '#1F2937',
    },
    titleRow: {
        flexDirection: 'row',
        alignItems: 'center',
        gap: 8,
    },
    title: {
        flex: 1,
        color: '#FFFFFF',
        fontSize: 15,
        lineHeight: 21,
        fontFamily: 'Inter_600SemiBold',
    },
    detail: {
        color: '#9CA3AF',
        fontSize: 13,
        lineHeight: 19,
        fontFamily: 'Inter_400Regular',
        marginTop: 6,
    },
});
