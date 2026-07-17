// components/SplitBillCard.tsx
//
// Half-width dashboard grid card matching Budget/Net Worth/In Pots/Goals etc.
// Shows the signed-in user's split-bill exposure (You owe vs Owes you) and
// taps through to the full list at /split-bill where the user can create new
// bills or open one to mark as paid.

import React, { useEffect, useMemo, useState } from 'react';
import { ActivityIndicator, StyleSheet, View } from 'react-native';
import { Pressable } from './Pressable';
import { Text } from './Text';
import { useRouter } from 'expo-router';
import { ChevronRight, Receipt } from 'lucide-react-native';
import { formatMoney, type CurrencyCode } from '../constants/Currencies';
import { useSplitBills } from '../hooks/useSplitBills';
import {
    convertMinorAcrossCurrencies,
    fetchRatesBillToUser,
} from '../lib/splitBillConversion';

interface Props {
    userId: string | undefined;
    currencyCode: string;
}

function toMinor(n: number): number {
    return Math.round(Number(n || 0) * 100);
}

/**
 * The participant row carries its own locked currency snapshot. These accessors
 * prefer the locked values over the bill currency, so a Nigerian user joining a
 * £10 bill sees the ₦-equivalent that was frozen at accept time.
 */
function partOwedMinor(p: { amount_owed: number; amount_owed_local?: number | null }): number {
    const local = Number(p.amount_owed_local);
    if (Number.isFinite(local) && local > 0) return Math.round(local * 100);
    return toMinor(p.amount_owed);
}
function partPaidMinor(p: { amount_paid: number; amount_paid_local?: number | null }): number {
    const localPaid = Number(p.amount_paid_local);
    if (Number.isFinite(localPaid) && localPaid > 0) return Math.round(localPaid * 100);
    return toMinor(p.amount_paid);
}
function partCurrency(
    p: { currency_code?: string | null },
    bill: { currency: string },
): string {
    return ((p.currency_code || bill.currency || 'GBP').trim().toUpperCase()) || 'GBP';
}

function SplitBillCardBase({ userId, currencyCode }: Props) {
    const router = useRouter();
    const { bills, participantsByBill, loading } = useSplitBills();
    const [rates, setRates] = useState<Record<string, number>>({});
    const [ratesLoading, setRatesLoading] = useState(false);

    /**
     * Each contribution row carries SEPARATE source currencies for "I owe"
     * and "is owed to me", because a participant's owe-side now lives in
     * their own locked currency (post 20260522 migration) while the
     * creator's owed-side still aggregates in the bill currency.
     */
    const breakdown = useMemo(() => {
        const contributions: {
            oweMinor: number;
            oweCurrency: string;
            owedMinor: number;
            owedCurrency: string;
        }[] = [];
        let active = 0;
        if (!userId)
            return {
                contributions,
                activeCount: 0,
                activeCurrencies: [] as string[],
            };
        for (const bill of bills) {
            if (bill.status === 'cancelled') continue;
            const parts = participantsByBill[bill.id] ?? [];
            const isCreator = bill.creator_id === userId;
            const myPart = parts.find((p) => p.user_id === userId) ?? null;
            const creatorOwes = bill.direction === 'i_owe_them';
            const billCur = (bill.currency || 'GBP').toUpperCase();
            let billOwe = 0;
            let billOwed = 0;
            let oweCurrency = billCur;
            const owedCurrency = billCur;
            if (isCreator) {
                if (creatorOwes) {
                    for (const p of parts) {
                        if (!p.is_self) continue;
                        if (p.status !== 'paid' && p.status !== 'declined') {
                            // Creator is also a participant on i_owe_them bills,
                            // and that row carries its own locked snapshot.
                            billOwe += Math.max(0, partOwedMinor(p) - partPaidMinor(p));
                            oweCurrency = partCurrency(p, bill);
                        }
                    }
                } else {
                    for (const p of parts) {
                        if (p.is_self || p.user_id === userId) continue;
                        if (p.status !== 'paid' && p.status !== 'declined') {
                            // Other participants — sum at bill-currency level
                            // so a single owedCurrency dimension works.
                            billOwed += Math.max(0, toMinor(p.amount_owed) - toMinor(p.amount_paid));
                        }
                    }
                }
            } else if (myPart) {
                if (myPart.status !== 'paid' && myPart.status !== 'declined') {
                    const pendingMinor = Math.max(0, partOwedMinor(myPart) - partPaidMinor(myPart));
                    if (creatorOwes) {
                        billOwed = pendingMinor;
                    } else {
                        billOwe = pendingMinor;
                        oweCurrency = partCurrency(myPart, bill);
                    }
                }
            }
            if (billOwe > 0 || billOwed > 0) {
                active += 1;
                contributions.push({
                    oweMinor: billOwe,
                    oweCurrency,
                    owedMinor: billOwed,
                    owedCurrency,
                });
            }
        }
        const activeCurrencies = [
            ...new Set([
                ...contributions.filter((c) => c.oweMinor > 0).map((c) => c.oweCurrency),
                ...contributions.filter((c) => c.owedMinor > 0).map((c) => c.owedCurrency),
            ]),
        ];
        return { contributions, activeCount: active, activeCurrencies };
    }, [bills, participantsByBill, userId]);

    // Split-bill invites I haven't responded to yet (status='pending', I'm not
    // the creator, bill still open). Drives the dashboard nudge: a count badge +
    // highlighted border so the user remembers to join or decline.
    const pendingInviteCount = useMemo(() => {
        if (!userId) return 0;
        let n = 0;
        for (const bill of bills) {
            if (bill.status !== 'open' || bill.creator_id === userId) continue;
            const myPart = (participantsByBill[bill.id] ?? []).find((p) => p.user_id === userId);
            if (myPart && myPart.status === 'pending') n += 1;
        }
        return n;
    }, [bills, participantsByBill, userId]);

    const userCurUpper = currencyCode.toUpperCase();
    const needsFx = breakdown.activeCurrencies.some((c) => c !== userCurUpper);

    useEffect(() => {
        if (breakdown.activeCurrencies.length === 0 || !needsFx) {
            setRates({});
            setRatesLoading(false);
            return;
        }
        let cancelled = false;
        setRatesLoading(true);
        fetchRatesBillToUser(breakdown.activeCurrencies, currencyCode)
            .then((r) => {
                if (!cancelled) setRates(r);
            })
            .finally(() => {
                if (!cancelled) setRatesLoading(false);
            });
        return () => {
            cancelled = true;
        };
    }, [breakdown.activeCurrencies, currencyCode, needsFx]);

    const fxTotalsUsable =
        !needsFx ||
        breakdown.activeCurrencies.every((c) => c === userCurUpper || rates[c] !== undefined);

    const { youOweMinor, owesYouMinor } = useMemo(() => {
        let owe = 0;
        let owed = 0;
        for (const row of breakdown.contributions) {
            if (row.oweMinor > 0) {
                const r = row.oweCurrency === userCurUpper ? 1 : rates[row.oweCurrency];
                if (r !== undefined) owe += convertMinorAcrossCurrencies(row.oweMinor, r);
            }
            if (row.owedMinor > 0) {
                const r = row.owedCurrency === userCurUpper ? 1 : rates[row.owedCurrency];
                if (r !== undefined) owed += convertMinorAcrossCurrencies(row.owedMinor, r);
            }
        }
        return { youOweMinor: owe, owesYouMinor: owed };
    }, [breakdown.contributions, rates, userCurUpper]);

    const activeCount = breakdown.activeCount;

    const fmt = (m: number) => formatMoney(m / 100, currencyCode as CurrencyCode);
    const hasActive = activeCount > 0;
    const fxPending = hasActive && needsFx && !fxTotalsUsable && ratesLoading;
    const fxFailed = hasActive && needsFx && !fxTotalsUsable && !ratesLoading;
    const showAmounts = hasActive && (fxTotalsUsable || !needsFx);

    return (
        <Pressable
            style={[styles.card, pendingInviteCount > 0 && styles.cardHighlight]}
            onPress={() => router.push('/split-bill')}
            accessibilityRole="button"
            accessibilityLabel={
                showAmounts && !fxPending
                    ? `Split bills: you owe ${fmt(youOweMinor)}, others owe you ${fmt(owesYouMinor)}. Tap to view`
                    : hasActive && fxPending
                      ? 'Split bills loading exchange rates. Tap to view'
                      : hasActive && fxFailed
                        ? `Split bills: ${activeCount} active bills in mixed currencies — tap for details`
                      : 'Split bills: no active bills. Tap to create one'
            }
        >
            <View style={styles.header}>
                <Receipt color="#10B981" size={24} strokeWidth={1.5} />
                <Text style={styles.title}>Split Bills</Text>
                <View style={styles.headerRight}>
                    {pendingInviteCount > 0 ? (
                        <View
                            style={styles.inviteBadge}
                            accessible
                            accessibilityLabel={`${pendingInviteCount} split-bill invite${pendingInviteCount === 1 ? '' : 's'} to respond to`}
                        >
                            <Text style={styles.inviteBadgeText}>{pendingInviteCount}</Text>
                        </View>
                    ) : null}
                    <ChevronRight size={12} color="#4B5563" />
                </View>
            </View>

            {pendingInviteCount > 0 ? (
                <Text style={styles.invitePrompt} numberOfLines={1}>
                    {pendingInviteCount === 1 ? 'Invite to join — tap' : `${pendingInviteCount} invites — tap`}
                </Text>
            ) : null}

            {hasActive ? (
                <>
                    <View style={styles.rowLine}>
                        <Text style={styles.lineLabel}>You owe</Text>
                        {fxPending ? (
                            <ActivityIndicator color="#EF4444" />
                        ) : fxFailed ? (
                            <Text style={[styles.lineAmount, { color: '#6B7280' }]}>—</Text>
                        ) : (
                            <Text
                                style={[
                                    styles.lineAmount,
                                    { color: youOweMinor > 0 ? '#EF4444' : '#6B7280' },
                                ]}
                                numberOfLines={1}
                            >
                                {fmt(youOweMinor)}
                            </Text>
                        )}
                    </View>
                    <View style={styles.rowLine}>
                        <Text style={styles.lineLabel}>Owed to you</Text>
                        {fxPending ? (
                            <ActivityIndicator color="#10B981" />
                        ) : fxFailed ? (
                            <Text style={[styles.lineAmount, { color: '#6B7280' }]}>—</Text>
                        ) : (
                            <Text
                                style={[
                                    styles.lineAmount,
                                    { color: owesYouMinor > 0 ? '#10B981' : '#6B7280' },
                                ]}
                                numberOfLines={1}
                            >
                                {fmt(owesYouMinor)}
                            </Text>
                        )}
                    </View>
                    <Text style={styles.footer}>
                        {activeCount} active
                        {needsFx && fxTotalsUsable ? ` · ≈ ${currencyCode}` : ''}
                        {fxPending ? ' · rates…' : ''}
                        {fxFailed ? ' · open bill for amounts' : ''}
                        {' · tap to view'}
                    </Text>
                </>
            ) : (
                <>
                    <Text style={styles.amountIdle}>--</Text>
                    <Text style={styles.idleLabel}>
                        {loading ? 'Loading…' : 'No active bills'}
                    </Text>
                    <Text style={styles.tapHint}>Tap to create</Text>
                </>
            )}
        </Pressable>
    );
}

// Memoized: props are primitive strings (userId, currencyCode), so the card
// reconciles only when those change rather than on every dashboard re-render.
export const SplitBillCard = React.memo(SplitBillCardBase);

const styles = StyleSheet.create({
    card: {
        backgroundColor: '#1F2937',
        borderRadius: 16,
        padding: 20,
        width: '47%',
        minHeight: 150,
        borderWidth: 1,
        borderColor: 'transparent',
    },
    cardHighlight: {
        borderColor: '#10B981',
        backgroundColor: '#16241E',
        shadowColor: '#10B981',
        shadowOpacity: 0.35,
        shadowRadius: 10,
        shadowOffset: { width: 0, height: 0 },
        elevation: 4,
    },
    header: {
        flexDirection: 'row',
        alignItems: 'center',
        gap: 8,
        marginBottom: 16,
    },
    headerRight: {
        marginLeft: 'auto',
        flexDirection: 'row',
        alignItems: 'center',
        gap: 6,
    },
    inviteBadge: {
        minWidth: 18,
        height: 18,
        borderRadius: 9,
        backgroundColor: '#10B981',
        alignItems: 'center',
        justifyContent: 'center',
        paddingHorizontal: 5,
    },
    inviteBadgeText: {
        color: '#04130C',
        fontSize: 11,
        fontWeight: '800',
        fontFamily: 'Inter_700Bold',
    },
    invitePrompt: {
        color: '#10B981',
        fontSize: 11,
        fontWeight: '700',
        fontFamily: 'Inter_600SemiBold',
        marginTop: -8,
        marginBottom: 10,
    },
    title: {
        fontSize: 14,
        color: '#FFFFFF',
        fontWeight: '600',
        fontFamily: 'Inter_600SemiBold',
    },
    rowLine: {
        flexDirection: 'row',
        justifyContent: 'space-between',
        alignItems: 'center',
        marginBottom: 6,
    },
    lineLabel: {
        fontSize: 12,
        color: '#9CA3AF',
        fontFamily: 'Inter_500Medium',
    },
    lineAmount: {
        fontSize: 15,
        fontWeight: '700',
        fontFamily: 'Inter_700Bold',
        maxWidth: '60%',
    },
    footer: {
        fontSize: 10,
        color: '#374151',
        fontFamily: 'Inter_400Regular',
        marginTop: 6,
    },
    amountIdle: {
        fontSize: 28,
        fontWeight: '700',
        color: '#FFFFFF',
        marginBottom: 4,
        fontFamily: 'Inter_700Bold',
    },
    idleLabel: {
        fontSize: 12,
        color: '#666666',
        fontFamily: 'Inter_400Regular',
    },
    tapHint: {
        fontSize: 10,
        color: '#374151',
        fontFamily: 'Inter_400Regular',
        marginTop: 4,
    },
});
