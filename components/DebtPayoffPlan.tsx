// components/DebtPayoffPlan.tsx
//
// The payoff plan section inside DebtsAllModal — the first place in the app
// that actually renders what `calculate-debt-payoff` simulates. Before this,
// users picked snowball/avalanche when adding a debt and never saw a plan;
// the edge function had no caller at all.
//
// Contract with the server (supabase/functions/calculate-debt-payoff):
//   - `payoff_schedule` is ALREADY in payoff order (rows are pushed as each
//     debt clears), so the #1/#2 ranks are just the array index.
//   - Debts that never clear are ABSENT from payoff_schedule and named in
//     `unresolved_debts`; `debt_free_date` is null in that case. We say so
//     plainly instead of printing a fictional 50-years-out month.
//   - `interest_saved_vs_minimum_only` / `months_saved_vs_minimum_only` are
//     null when the minimum-only baseline never finished, so the delta would
//     be meaningless. They are also legitimately ZERO whenever the request
//     carries no extra monthly payment (the plan and the baseline are then the
//     same simulation) — a "saves £0 and 0 months" line is noise, so the row
//     only renders when there is a real saving to report.
//
// Pro gating: the function 402s for free accounts. The body that fetches only
// mounts inside <ProGate featureKey="debtPlanner">, so a free viewer never
// triggers a request. `proStatusLoading` is checked FIRST — viewerIsPro reads
// false while entitlement is still being read, and rendering the gold lock
// card at a real Pro member is the exact failure that check exists to prevent.

import { Flame, Snowflake, TrendingDown } from 'lucide-react-native';
import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { ActivityIndicator, StyleSheet, View, type StyleProp, type ViewStyle } from 'react-native';
import { Pressable } from './Pressable';
import { Text } from './Text';
import { ProGate } from './ProGate';
import { useProStatus } from '../context/ProStatusContext';
import { invokeAuthedFunction } from '../lib/functionAuth';
import { isProRequiredError } from '../lib/functionsErrorInfo';
import { formatMoney, type CurrencyCode } from '../constants/Currencies';
import { formatIsolatedAmount } from '../lib/currencyBidi';
import { translateUiString } from '../lib/i18n/translationStore';
import type { DebtRow } from '../hooks/useDashboardData';

export type PayoffStrategy = 'avalanche' | 'snowball';

/** One cleared debt, in the order it clears. */
interface PayoffScheduleRow {
    pot_id: string;
    name: string;
    original_balance: number;
    interest_rate: number;
    /** Already a display string from the server, e.g. "March 2027". */
    payoff_date: string;
    months_to_payoff: number;
    total_interest_paid: number;
}

interface PayoffPlanResponse {
    success?: boolean;
    strategy?: string;
    payoff_schedule?: PayoffScheduleRow[];
    total_interest_paid?: number;
    debt_free_date?: string | null;
    total_months_to_debt_free?: number;
    interest_saved_vs_minimum_only?: number | null;
    months_saved_vs_minimum_only?: number | null;
    all_debts_cleared?: boolean;
    unresolved_debts?: string[];
}

interface DebtPayoffPlanProps {
    /** Only fetch while the host modal is actually on screen. */
    active: boolean;
    /** The user's debts, used for the default strategy and the empty state. */
    debts: DebtRow[];
    currencyCode: string;
}

/**
 * supabase-js `functions.invoke` has no timeout of its own — a stalled request
 * would wedge the section in its loading state forever with no way back.
 */
const REQUEST_TIMEOUT_MS = 20000;

function withTimeout<T>(promise: PromiseLike<T>, ms: number): Promise<T> {
    // Clear the timer once the race settles — otherwise every call leaves a
    // 20s timeout pending (and a rejection to swallow) after a fast response.
    let timer: ReturnType<typeof setTimeout> | undefined;
    return Promise.race([
        Promise.resolve(promise),
        new Promise<never>((_, reject) => {
            timer = setTimeout(() => reject(new Error('DEBT_PLAN_TIMEOUT')), ms);
        }),
    ]).finally(() => {
        if (timer) clearTimeout(timer);
    });
}

/** Fill a translated template with live values (repo-wide `fill` pattern). */
function fill(key: string, vars: Record<string, string>): string {
    return Object.entries(vars).reduce(
        (acc, [k, v]) => acc.split(k).join(v),
        translateUiString(key),
    );
}

/**
 * A money figure that sits INLINE with words ("saves £340 and 6 months") has to
 * ride inside a bidi isolate, or an Arabic-script symbol (AED, OMR) reorders
 * the token — and, via bidi rule W2, the digits inside it. The symbol is
 * already part of the Intl output, so we pass an empty symbol and let
 * currencyBidi supply only the LRI…PDI wrapper. Never hand-build symbol+number.
 */
function money(amount: number, currencyCode: string): string {
    return formatIsolatedAmount('', formatMoney(amount, currencyCode as CurrencyCode));
}

/** Join names for a sentence: "A", "A and B", "A, B and C". */
function joinNames(names: string[]): string {
    if (names.length <= 1) return names[0] ?? '';
    const and = translateUiString('and');
    return `${names.slice(0, -1).join(', ')} ${and} ${names[names.length - 1]}`;
}

/**
 * Pots each carry their own strategy from creation, but a plan needs ONE.
 * Default to whatever the user picked most often; ties fall to 'avalanche',
 * the app's own default in DebtBottomSheet. This is view-level state only —
 * flipping the toggle re-simulates and never writes back to `pots`.
 */
export function defaultStrategyFor(debts: DebtRow[]): PayoffStrategy {
    let snowball = 0;
    let avalanche = 0;
    for (const d of debts) {
        if (d.strategy === 'snowball') snowball++;
        else avalanche++;
    }
    return snowball > avalanche ? 'snowball' : 'avalanche';
}

// ── Public wrapper: entitlement first, then the gate, then the body ─────────

export function DebtPayoffPlan({ active, debts, currencyCode }: DebtPayoffPlanProps) {
    const { proStatusLoading } = useProStatus();

    // No debts → the plan has nothing to say. DebtsAllModal already renders its
    // own "no debts tracked" line, so a second empty card would just be noise.
    if (debts.length === 0) return null;

    // Entitlement not read yet. viewerIsPro is `false` in this window as an
    // initial value, not a verdict, so we must NOT hand it to ProGate yet.
    if (proStatusLoading) {
        return (
            <View style={styles.section}>
                <SectionHeader />
                <View style={styles.stateBox}>
                    <ActivityIndicator color="#10B981" />
                </View>
            </View>
        );
    }

    return (
        <ProGate featureKey="debtPlanner">
            <PlanBody active={active} debts={debts} currencyCode={currencyCode} />
        </ProGate>
    );
}

// ── Body: only ever mounted for a confirmed Pro viewer ──────────────────────

function PlanBody({ active, debts, currencyCode }: DebtPayoffPlanProps) {
    const { openPaywall, refreshProStatus } = useProStatus();

    const [strategy, setStrategy] = useState<PayoffStrategy>(() => defaultStrategyFor(debts));
    const [plan, setPlan] = useState<PayoffPlanResponse | null>(null);
    const [loading, setLoading] = useState(false);
    const [error, setError] = useState<string | null>(null);
    const [proRequired, setProRequired] = useState(false);

    // Monotonic request id: a fast strategy flip must not let the earlier,
    // slower simulation land on top of the newer one.
    const reqIdRef = useRef(0);

    // Re-simulate when the debts themselves change (a payment, an edit, a
    // delete), not just when the strategy flips. Balances drive the whole plan.
    const debtsSignature = useMemo(
        () =>
            debts
                .map(d => `${d.id}:${d.balance}:${d.interestRate}:${d.minimumPayment}`)
                .join('|'),
        [debts],
    );

    const fetchPlan = useCallback(async () => {
        const id = ++reqIdRef.current;
        setLoading(true);
        setError(null);
        setProRequired(false);
        try {
            const { data, error: fnError } = await withTimeout(
                invokeAuthedFunction<PayoffPlanResponse>('calculate-debt-payoff', {
                    body: { strategy },
                }),
                REQUEST_TIMEOUT_MS,
            );
            if (id !== reqIdRef.current) return;

            if (fnError) {
                // Reaching a 402 here means entitlement drifted between the gate
                // and the server (e.g. the store receipt still says Pro but the
                // subscription lapsed). Say so honestly and offer the paywall
                // rather than showing a generic failure.
                if (await isProRequiredError(fnError)) {
                    if (id !== reqIdRef.current) return;
                    setProRequired(true);
                    setPlan(null);
                    refreshProStatus();
                    return;
                }
                throw fnError;
            }
            setPlan(data ?? null);
        } catch (err) {
            if (id !== reqIdRef.current) return;
            console.warn('[DebtPayoffPlan] simulation failed:', err);
            setPlan(null);
            setError(translateUiString("We couldn't build your payoff plan just now."));
        } finally {
            if (id === reqIdRef.current) setLoading(false);
        }
    }, [strategy, refreshProStatus]);

    useEffect(() => {
        if (!active) return;
        void fetchPlan();
        // debtsSignature is a deliberate dependency: it re-runs the simulation
        // after a payment changes a balance.
        // eslint-disable-next-line react-hooks/exhaustive-deps
    }, [active, fetchPlan, debtsSignature]);

    const schedule = plan?.payoff_schedule ?? [];
    const unresolved = plan?.unresolved_debts ?? [];
    const debtFreeDate = plan?.debt_free_date ?? null;

    // Only report a saving that actually exists. Both fields are null when the
    // baseline never finished, and legitimately 0 when no extra payment was
    // sent — neither is worth a line of screen.
    const savedInterest = plan?.interest_saved_vs_minimum_only ?? null;
    const savedMonths = plan?.months_saved_vs_minimum_only ?? null;
    const hasSavedInterest = savedInterest != null && savedInterest > 0;
    const hasSavedMonths = savedMonths != null && savedMonths > 0;

    let savingsLine: string | null = null;
    if (hasSavedInterest && hasSavedMonths) {
        savingsLine = fill('Saves {interest} and {months} months vs minimums only', {
            '{interest}': money(savedInterest!, currencyCode),
            '{months}': String(savedMonths),
        });
    } else if (hasSavedInterest) {
        savingsLine = fill('Saves {interest} in interest vs minimums only', {
            '{interest}': money(savedInterest!, currencyCode),
        });
    } else if (hasSavedMonths) {
        savingsLine = fill('Saves {months} months vs minimums only', {
            '{months}': String(savedMonths),
        });
    }

    const totalMonths = plan?.total_months_to_debt_free ?? 0;
    const totalInterest = plan?.total_interest_paid ?? 0;
    const subStat =
        debtFreeDate != null
            ? fill(
                  totalMonths === 1
                      ? '{months} month · {interest} in interest'
                      : '{months} months · {interest} in interest',
                  {
                      '{months}': String(totalMonths),
                      '{interest}': money(totalInterest, currencyCode),
                  },
              )
            : null;

    const unresolvedLine =
        unresolved.length > 0
            ? fill(
                  unresolved.length === 1
                      ? "The minimum on {debts} doesn't cover its interest, so the balance never goes down. Raise that payment to get a payoff date."
                      : "The minimums on {debts} don't cover their interest, so those balances never go down. Raise those payments to get a payoff date.",
                  { '{debts}': joinNames(unresolved) },
              )
            : null;

    return (
        <View style={styles.section}>
            <SectionHeader />

            <View style={styles.strategyRow}>
                <StrategyChip
                    label="Avalanche"
                    detail="Highest APR first"
                    icon={<Flame size={13} color={strategy === 'avalanche' ? '#FFFFFF' : '#888888'} />}
                    active={strategy === 'avalanche'}
                    activeStyle={styles.strategyChipAvalanche}
                    onPress={() => setStrategy('avalanche')}
                />
                <StrategyChip
                    label="Snowball"
                    detail="Smallest balance first"
                    icon={<Snowflake size={13} color={strategy === 'snowball' ? '#FFFFFF' : '#888888'} />}
                    active={strategy === 'snowball'}
                    activeStyle={styles.strategyChipSnowball}
                    onPress={() => setStrategy('snowball')}
                />
            </View>

            {loading ? (
                <View style={styles.stateBox}>
                    <ActivityIndicator color="#10B981" />
                    <Text style={styles.stateText}>Working out your payoff plan…</Text>
                </View>
            ) : proRequired ? (
                <View style={styles.stateBox}>
                    <Text style={styles.stateText}>
                        We couldn&apos;t confirm your Stash Pro subscription.
                    </Text>
                    <Pressable
                        onPress={() => openPaywall('debtPlanner')}
                        style={styles.retryBtn}
                        accessibilityRole="button"
                    >
                        <Text style={styles.retryBtnText}>Unlock with Pro</Text>
                    </Pressable>
                </View>
            ) : error ? (
                <View style={styles.stateBox}>
                    <Text style={styles.stateText} translate={false}>
                        {error}
                    </Text>
                    <Pressable
                        onPress={() => void fetchPlan()}
                        style={styles.retryBtn}
                        accessibilityRole="button"
                    >
                        <Text style={styles.retryBtnText}>Try again</Text>
                    </Pressable>
                </View>
            ) : schedule.length === 0 && unresolved.length === 0 ? (
                // Server sees no active debt pots (everything already at zero)
                // even though the dashboard still has rows in hand.
                <View style={styles.stateBox}>
                    <Text style={styles.stateText}>
                        Nothing left to plan — none of your debts have a balance to pay off.
                    </Text>
                </View>
            ) : (
                <>
                    <View style={styles.headline}>
                        {debtFreeDate != null ? (
                            <>
                                <Text style={styles.headlineEyebrow}>Debt-free by</Text>
                                <Text style={styles.headlineValue} translate={false}>
                                    {debtFreeDate}
                                </Text>
                                {subStat != null && (
                                    <Text style={styles.headlineSub} translate={false}>
                                        {subStat}
                                    </Text>
                                )}
                            </>
                        ) : (
                            <>
                                <Text style={styles.headlineEyebrow}>Debt-free by</Text>
                                <Text style={styles.headlineValueMuted}>No payoff date yet</Text>
                            </>
                        )}
                        {savingsLine != null && (
                            <Text style={styles.savings} translate={false}>
                                {savingsLine}
                            </Text>
                        )}
                    </View>

                    {unresolvedLine != null && (
                        <View style={styles.warnBox}>
                            <Text style={styles.warnText} translate={false}>
                                {unresolvedLine}
                            </Text>
                        </View>
                    )}

                    {schedule.length > 0 && (
                        <>
                            <Text style={styles.listHeading}>Payoff order</Text>
                            {schedule.map((row, idx) => (
                                <View key={row.pot_id} style={styles.planRow}>
                                    <View style={styles.rankBadge}>
                                        <Text style={styles.rankText} translate={false}>
                                            #{idx + 1}
                                        </Text>
                                    </View>
                                    <View style={styles.planRowMain}>
                                        <Text style={styles.planName} numberOfLines={1} translate={false}>
                                            {row.name}
                                        </Text>
                                        <Text style={styles.planMeta} translate={false}>
                                            {money(row.original_balance, currencyCode)}
                                            {'  ·  '}
                                            {row.interest_rate.toFixed(2)}% APR
                                        </Text>
                                    </View>
                                    <View style={styles.planRowRight}>
                                        <Text style={styles.planDate} translate={false}>
                                            {row.payoff_date}
                                        </Text>
                                        <Text style={styles.planInterest} translate={false}>
                                            {fill('{interest} interest', {
                                                '{interest}': money(row.total_interest_paid, currencyCode),
                                            })}
                                        </Text>
                                    </View>
                                </View>
                            ))}
                        </>
                    )}
                </>
            )}
        </View>
    );
}

// ── Pieces ─────────────────────────────────────────────────────────────────

function SectionHeader() {
    return (
        <View style={styles.sectionHeader}>
            <TrendingDown size={15} color="#10B981" />
            <Text style={styles.sectionTitle}>Your payoff plan</Text>
        </View>
    );
}

function StrategyChip({
    label,
    detail,
    icon,
    active,
    activeStyle,
    onPress,
}: {
    label: string;
    detail: string;
    icon: React.ReactNode;
    active: boolean;
    activeStyle: StyleProp<ViewStyle>;
    onPress: () => void;
}) {
    return (
        <Pressable
            onPress={onPress}
            style={[styles.strategyChip, active && activeStyle]}
            accessibilityRole="button"
            accessibilityState={{ selected: active }}
            accessibilityLabel={`${translateUiString(label)}: ${translateUiString(detail)}`}
        >
            {icon}
            <View style={styles.strategyChipLabels}>
                <Text style={[styles.strategyChipLabel, active && styles.strategyChipTextActive]}>
                    {label}
                </Text>
                <Text style={[styles.strategyChipDetail, active && styles.strategyChipDetailActive]}>
                    {detail}
                </Text>
            </View>
        </Pressable>
    );
}

const styles = StyleSheet.create({
    section: {
        backgroundColor: '#111827',
        borderRadius: 16,
        borderWidth: 1,
        borderColor: '#1F2937',
        padding: 16,
        gap: 12,
        marginTop: 4,
    },
    sectionHeader: { flexDirection: 'row', alignItems: 'center', gap: 7 },
    sectionTitle: {
        color: '#FFFFFF',
        fontSize: 15,
        fontWeight: '700',
        fontFamily: 'Inter_700Bold',
    },

    strategyRow: { flexDirection: 'row', gap: 8 },
    strategyChip: {
        flex: 1,
        flexDirection: 'row',
        alignItems: 'center',
        gap: 8,
        paddingVertical: 9,
        paddingHorizontal: 11,
        borderRadius: 10,
        backgroundColor: '#1F2937',
        borderWidth: 1,
        borderColor: '#374151',
    },
    strategyChipAvalanche: { backgroundColor: '#EF4444', borderColor: '#EF4444' },
    strategyChipSnowball: { backgroundColor: '#3B82F6', borderColor: '#3B82F6' },
    strategyChipLabels: { flex: 1 },
    strategyChipLabel: {
        color: '#9CA3AF',
        fontSize: 12,
        fontWeight: '700',
        fontFamily: 'Inter_600SemiBold',
    },
    strategyChipDetail: { color: '#6B7280', fontSize: 10, marginTop: 1 },
    strategyChipTextActive: { color: '#FFFFFF' },
    strategyChipDetailActive: { color: 'rgba(255,255,255,0.78)' },

    stateBox: {
        alignItems: 'center',
        justifyContent: 'center',
        gap: 10,
        paddingVertical: 26,
    },
    stateText: {
        color: '#9CA3AF',
        fontSize: 13,
        textAlign: 'center',
        lineHeight: 18,
        maxWidth: 260,
    },
    retryBtn: {
        paddingHorizontal: 16,
        paddingVertical: 8,
        borderRadius: 999,
        backgroundColor: '#1F2937',
        borderWidth: 1,
        borderColor: '#374151',
    },
    retryBtnText: {
        color: '#10B981',
        fontSize: 12,
        fontWeight: '700',
        fontFamily: 'Inter_600SemiBold',
    },

    headline: {
        alignItems: 'center',
        paddingVertical: 10,
        gap: 2,
    },
    headlineEyebrow: {
        color: '#666666',
        fontSize: 11,
        fontWeight: '600',
        textTransform: 'uppercase',
        letterSpacing: 0.8,
    },
    headlineValue: {
        color: '#10B981',
        fontSize: 26,
        fontWeight: '800',
        fontFamily: 'Inter_700Bold',
        textAlign: 'center',
    },
    headlineValueMuted: {
        color: '#9CA3AF',
        fontSize: 20,
        fontWeight: '700',
        fontFamily: 'Inter_700Bold',
        textAlign: 'center',
    },
    headlineSub: { color: '#888888', fontSize: 12, marginTop: 2, textAlign: 'center' },
    savings: {
        color: '#34D399',
        fontSize: 12,
        fontWeight: '700',
        fontFamily: 'Inter_600SemiBold',
        marginTop: 6,
        textAlign: 'center',
    },

    warnBox: {
        backgroundColor: 'rgba(245,158,11,0.10)',
        borderWidth: 1,
        borderColor: 'rgba(245,158,11,0.28)',
        borderRadius: 12,
        padding: 12,
    },
    warnText: { color: '#FCD34D', fontSize: 12, lineHeight: 17 },

    listHeading: {
        color: '#666666',
        fontSize: 11,
        fontWeight: '600',
        textTransform: 'uppercase',
        letterSpacing: 0.8,
        marginTop: 2,
    },
    planRow: {
        flexDirection: 'row',
        alignItems: 'center',
        backgroundColor: '#0F1116',
        borderRadius: 12,
        borderWidth: 1,
        borderColor: '#1F2937',
        padding: 10,
    },
    rankBadge: {
        width: 26,
        height: 26,
        borderRadius: 13,
        backgroundColor: '#1F2937',
        alignItems: 'center',
        justifyContent: 'center',
        marginRight: 10,
    },
    rankText: { color: '#FFFFFF', fontSize: 11, fontWeight: '700' },
    planRowMain: { flex: 1, marginRight: 8 },
    planName: {
        color: '#FFFFFF',
        fontSize: 14,
        fontWeight: '600',
        fontFamily: 'Inter_600SemiBold',
    },
    planMeta: { color: '#888888', fontSize: 11, marginTop: 2 },
    planRowRight: { alignItems: 'flex-end' },
    planDate: {
        color: '#FFFFFF',
        fontSize: 12,
        fontWeight: '700',
        fontFamily: 'Inter_600SemiBold',
    },
    planInterest: { color: '#888888', fontSize: 11, marginTop: 2 },
});
