import { useUiLanguage } from '../lib/i18n/useUiLanguage';
// components/SplitBillCard.tsx
//
// Half-width dashboard grid card matching Budget/Net Worth/In Pots/Goals etc.
// Shows the signed-in user's split-bill exposure (You owe vs Owes you) plus the
// single most significant counterparty ("Sara owes you £12"), and taps through
// to /split-bill — the hub, which shows bills in flight, who owes you, and the
// three entry points (scan a receipt, split manually, log an IOU).
//
// This card ALWAYS renders. With nothing tracked it shows an inviting empty
// state (log an IOU) rather than a "--" placeholder that reads as a dead tile.

import React, { useEffect, useMemo, useState } from 'react';
import { ActivityIndicator, StyleSheet, View } from 'react-native';
import { Pressable } from './Pressable';
import { isFeatureInNav } from '../lib/featureGates';
import { Text } from './Text';
import { useRouter } from 'expo-router';
import { ChevronRight, HandCoins, Receipt } from 'lucide-react-native';
import { formatMoney, type CurrencyCode } from '../constants/Currencies';
import {
    collectDebtCurrencies,
    computeExposure,
    computeNetByPerson,
    countPendingInvites,
    exposureRatesUsable,
    listProofsToCheck,
    netMinorInUserCurrency,
    personDisplayLabel,
    sumExposureInUserCurrency,
    useSplitBills,
} from '../hooks/useSplitBills';
import { fetchRatesBillToUser } from '../lib/splitBillConversion';
import { formatSplitAmountIsolated } from '../lib/splitBill';
import { fillTokens, translateUiString } from '../lib/i18n/translationStore';

interface Props {
    userId: string | undefined;
    currencyCode: string;
    /** Focused Home: empty tile reads "No one owes anything", no hint, no IOU chip. False = today's card. */
    focused?: boolean;
}

function SplitBillCardBase({ userId, currencyCode, focused = false }: Props) {
    const memoLanguage = useUiLanguage();
    const router = useRouter();
    const { bills, participantsByBill, namesByUserId, loading } = useSplitBills();
    const [rates, setRates] = useState<Record<string, number>>({});
    const [ratesLoading, setRatesLoading] = useState(false);

    // The exposure pair lives in the hook so this card and the Split Bills hub
    // read the SAME money math — see computeExposure.
    const breakdown = useMemo(
        () => computeExposure(bills, participantsByBill, userId),
        [bills, participantsByBill, userId],
    );

    // Split-bill invites I haven't responded to yet. Drives the dashboard
    // nudge: a count badge + highlighted border so the user remembers to join
    // or decline.
    const pendingInviteCount = useMemo(
        () => countPendingInvites(bills, participantsByBill, userId),
        [bills, participantsByBill, userId],
    );

    // Someone says they paid one of MY bills and it's waiting on my Confirm.
    // The push for it only shows when notifications are on, so the card has
    // to say it too — this is where the user actually looks every day.
    const proofsToCheck = useMemo(
        () => listProofsToCheck(bills, participantsByBill, userId),
        [bills, participantsByBill, userId],
    );
    const needsAttention = pendingInviteCount > 0 || proofsToCheck.length > 0;
    const proofLine = proofsToCheck.length === 0
        ? null
        : proofsToCheck.length === 1
          ? fillTokens(translateUiString('{name} says they paid — tap to check'), {
                '{name}': proofsToCheck[0].name,
            })
          : fillTokens(translateUiString('{n} payments to check — tap'), {
                '{n}': String(proofsToCheck.length),
            });

    // Same exposure, rolled up per counterparty instead of per bill, so the
    // tile can name the person who matters most ("Sara owes you £12"). Reads
    // the SAME locked columns as `breakdown` above — see computeNetByPerson.
    const people = useMemo(
        () => computeNetByPerson(bills, participantsByBill, userId, namesByUserId),
        [bills, participantsByBill, userId, namesByUserId],
    );

    const userCurUpper = currencyCode.toUpperCase();

    // One rate fetch covers both the totals and the per-person line. The two
    // sets are equal by construction; the union just guarantees neither view
    // can render with a rate the other one fetched.
    const activeCurrencies = useMemo(
        () => [...new Set([...breakdown.activeCurrencies, ...collectDebtCurrencies(people)])],
        [breakdown.activeCurrencies, people],
    );
    const needsFx = activeCurrencies.some((c) => c !== userCurUpper);

    useEffect(() => {
        if (activeCurrencies.length === 0 || !needsFx) {
            setRates({});
            setRatesLoading(false);
            return;
        }
        let cancelled = false;
        setRatesLoading(true);
        // Best-effort, same contract as app/split-bill/debts.tsx: a rejected
        // fetch degrades to no rates, so the totals read as unusable via
        // exposureRatesUsable rather than rendering a half-converted number.
        fetchRatesBillToUser(activeCurrencies, currencyCode)
            .then((r) => {
                if (!cancelled) setRates(r);
            })
            .catch(() => {
                if (!cancelled) setRates({});
            })
            .finally(() => {
                if (!cancelled) setRatesLoading(false);
            });
        return () => {
            cancelled = true;
        };
    }, [activeCurrencies, currencyCode, needsFx]);

    const fxTotalsUsable = !needsFx || exposureRatesUsable(activeCurrencies, userCurUpper, rates);

    const { youOweMinor, owesYouMinor } = useMemo(
        () => sumExposureInUserCurrency(breakdown.contributions, userCurUpper, rates),
        [breakdown.contributions, rates, userCurUpper],
    );

    const activeCount = breakdown.activeCount;

    const fmt = (m: number) => formatMoney(m / 100, currencyCode as CurrencyCode);
    const hasActive = activeCount > 0;
    const fxPending = hasActive && needsFx && !fxTotalsUsable && ratesLoading;
    const fxFailed = hasActive && needsFx && !fxTotalsUsable && !ratesLoading;
    const showAmounts = hasActive && (fxTotalsUsable || !needsFx);

    // The single most significant counterparty — the one line that turns two
    // abstract totals into something actionable. Skipped while rates are
    // missing, because a partially-converted net would be a wrong number.
    const topPersonLine = useMemo(() => {
        if (!showAmounts) return null;
        let best: { name: string; net: number } | null = null;
        for (const person of people) {
            const net = netMinorInUserCurrency(person, currencyCode, rates);
            if (net === null || net === 0) continue;
            if (!best || Math.abs(net) > Math.abs(best.net)) {
                // personDisplayLabel, not displayName: an unnamed counterparty's
                // stand-in is English-only until it goes through here.
                best = { name: personDisplayLabel(person), net };
            }
        }
        if (!best) return null;
        // Bidi: the amount sits inside a translated sentence, so it needs the
        // LTR-isolated formatter — plain formatMoney reorders AED/OMR figures
        // in RTL locales (Unicode W2).
        return fillTokens(
            translateUiString(best.net > 0 ? '{who} owes you {amount}' : 'You owe {who} {amount}', memoLanguage),
            {
                '{who}': best.name,
                '{amount}': formatSplitAmountIsolated(Math.abs(best.net) / 100, currencyCode),
            },
        );
    }, [people, rates, currencyCode, showAmounts, memoLanguage]);

    // Out of nav (lib/featureGates) ⇒ only show when there is live exposure —
    // never hide money a user can see nowhere else (mirrors the pots rule).
    if (!isFeatureInNav('splitBill') && bills.length === 0) return null;

    return (
        <Pressable
            style={[styles.card, needsAttention && styles.cardHighlight]}
            // The hub: bills in flight, who owes you, and the three ways in
            // (scan / split manually / IOU). Per-friend netting is one tap
            // further in, from the "Who owes you" section's See all. One
            // payment to check goes straight to it: that's what "tap" promises.
            // It opens on top of its bill, so Back and "See the whole bill"
            // (which pops) land on the bill rather than back here.
            onPress={() => {
                // Only when it's the one thing waiting: with an invite too, the
                // hub is where both are.
                const only = proofsToCheck.length === 1 && pendingInviteCount === 0 ? proofsToCheck[0] : null;
                if (!only) {
                    router.push('/split-bill' as any);
                    return;
                }
                router.push(`/split-bill/${only.billId}` as any);
                router.push(`/split-bill/person/${only.participantId}?bill=${only.billId}` as any);
            }}
            accessibilityRole="button"
            // Token templates rather than interpolated literals: a template
            // literal can never match the source-keyed table, so the label
            // shipped in English to every non-English screen-reader user.
            // A payment waiting on the user leads, as it does visually.
            accessibilityLabel={[
                proofLine,
                showAmounts && !fxPending
                    ? fillTokens(
                          translateUiString(
                              'Split bills: you owe {owe}, others owe you {owed}. Tap to open split bills',
                          ),
                          { '{owe}': fmt(youOweMinor), '{owed}': fmt(owesYouMinor) },
                      )
                    : hasActive && fxPending
                      ? translateUiString('Split bills loading exchange rates. Tap to view')
                      : hasActive && fxFailed
                        ? fillTokens(
                              translateUiString(
                                  'Split bills: {n} active bills in mixed currencies — tap for details',
                              ),
                              { '{n}': String(activeCount) },
                          )
                        : focused && !loading
                          ? translateUiString('Split bills: no one owes anything')
                          : translateUiString('Split bills: nothing being split yet. Tap to start one'),
            ].filter(Boolean).join('. ')}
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

            {proofLine ? (
                // translate={false}: already localised, and it carries a name.
                // Two lines: the card is half-width, and the tap hint is the point.
                <Text style={styles.invitePrompt} numberOfLines={2} translate={false}>
                    {proofLine}
                </Text>
            ) : null}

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
                    {topPersonLine ? (
                        // translate={false}: already localised, and it carries a
                        // person's name that must never be run through the table.
                        <Text style={styles.topPerson} numberOfLines={1} translate={false}>
                            {topPersonLine}
                        </Text>
                    ) : null}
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
                    {/* Empty state, never a dead tile: the card always renders,
                        and with nothing tracked it offers the 15-second path
                        (log an IOU) rather than a "--" placeholder. */}
                    {focused && !loading ? (
                        // Focused Home: the whole tile is the tap target, so no hint and no IOU chip.
                        <Text style={styles.emptyTitle}>No one owes anything</Text>
                    ) : (
                        <>
                            <Text style={styles.emptyTitle}>
                                {loading ? 'Loading…' : 'No debts tracked yet'}
                            </Text>
                            <Text style={styles.emptyBody} numberOfLines={2}>
                                Track who owes who between you and your friends.
                            </Text>
                            <Pressable
                                style={styles.emptyCta}
                                onPress={() => router.push('/split-bill/iou' as any)}
                                accessibilityRole="button"
                                accessibilityLabel="Log an IOU"
                            >
                                <HandCoins size={13} color="#10B981" />
                                <Text style={styles.emptyCtaText}>Log an IOU</Text>
                            </Pressable>
                        </>
                    )}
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
    topPerson: {
        fontSize: 11,
        color: '#D1D5DB',
        fontFamily: 'Inter_500Medium',
        marginTop: 2,
    },
    footer: {
        fontSize: 10,
        color: '#374151',
        fontFamily: 'Inter_400Regular',
        marginTop: 6,
    },
    emptyTitle: {
        fontSize: 15,
        fontWeight: '700',
        color: '#FFFFFF',
        fontFamily: 'Inter_700Bold',
        marginBottom: 4,
    },
    emptyBody: {
        fontSize: 11,
        color: '#9CA3AF',
        fontFamily: 'Inter_400Regular',
        lineHeight: 15,
    },
    emptyCta: {
        flexDirection: 'row',
        alignItems: 'center',
        gap: 6,
        alignSelf: 'flex-start',
        marginTop: 10,
        paddingHorizontal: 10,
        paddingVertical: 7,
        borderRadius: 10,
        borderWidth: 1,
        borderColor: 'rgba(16,185,129,0.35)',
        backgroundColor: 'rgba(16,185,129,0.10)',
    },
    emptyCtaText: {
        fontSize: 12,
        fontWeight: '700',
        color: '#10B981',
        fontFamily: 'Inter_600SemiBold',
    },
});
