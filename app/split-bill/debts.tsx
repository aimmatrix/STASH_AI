// app/split-bill/debts.tsx
//
// People-first view of split-bill exposure: one row per friend, netted.
//
// The bills list (/split-bill) answers "what did we split?"; this answers the
// question people actually ask — "who owes me, and how much?". Rows net every
// bill and IOU with that person into a single figure, and expand in place to
// show the underlying bills, each tapping through to the bill detail.
//
// MONEY MATH: every figure comes from computeNetByPerson (hooks/useSplitBills),
// which reads the LOCKED local-currency columns. FX into the viewer's currency
// happens exactly once, here, with live rates — never re-derived per bill.

import { Stack, useFocusEffect, useRouter } from 'expo-router';
import {
    ArrowLeft,
    ChevronDown,
    ChevronRight,
    HandCoins,
    Receipt,
} from 'lucide-react-native';
import { useCallback, useEffect, useMemo, useState } from 'react';
import { ActivityIndicator, FlatList, RefreshControl, StyleSheet, View } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { Pressable } from '../../components/Pressable';
import { Text } from '../../components/Text';
import { useAuth } from '../../context/AuthContext';
import { useCurrency } from '../../context/CurrencyContext';
import {
    collectDebtCurrencies,
    computeNetByPerson,
    legTitleLabel,
    netMinorInUserCurrency,
    personDisplayLabel,
    useSplitBills,
    type DebtLeg,
    type PersonDebt,
} from '../../hooks/useSplitBills';
import { fillTokens, translateUiString } from '../../lib/i18n/translationStore';
import { safeGoBack } from '../../lib/navigation';
import { formatSplitAmount, formatSplitAmountIsolated } from '../../lib/splitBill';
import { fetchRatesBillToUser } from '../../lib/splitBillConversion';

const C = {
    bg: '#111827', surface: '#1F2937', border: '#374151',
    text: '#F9FAFB', muted: '#9CA3AF', emerald: '#10B981', red: '#EF4444',
};

/** A person plus their net in the viewer's currency (`null` = rate missing). */
interface PersonRow {
    person: PersonDebt;
    net: number | null;
}

export default function SplitDebtsScreen() {
    const router = useRouter();
    const { user } = useAuth();
    const { currencyCode } = useCurrency();
    const { bills, participantsByBill, namesByUserId, loading, refreshing, refresh } = useSplitBills();
    const [rates, setRates] = useState<Record<string, number>>({});
    const [ratesLoading, setRatesLoading] = useState(false);
    const [expandedKey, setExpandedKey] = useState<string | null>(null);

    const people = useMemo(
        () => computeNetByPerson(bills, participantsByBill, user?.id, namesByUserId),
        [bills, participantsByBill, user?.id, namesByUserId],
    );

    const currencies = useMemo(() => collectDebtCurrencies(people), [people]);
    const userCur = (currencyCode || 'GBP').toUpperCase();
    const needsFx = currencies.some((c) => c !== userCur);

    useEffect(() => {
        if (currencies.length === 0 || !needsFx) {
            setRates({});
            setRatesLoading(false);
            return;
        }
        let cancelled = false;
        setRatesLoading(true);
        // Rates are best-effort. `fetchRate` already swallows network failure
        // (resolving with the rates it did get), so this catch is for the paths
        // that still reject — a null currency code slipping past the types into
        // `.trim()`. Falling back to no rates makes netMinorInUserCurrency
        // return null and the row degrade to no amount shown, which is the same
        // outcome as a partial fetch. Mirrors hooks/useFriendBalances.ts.
        fetchRatesBillToUser(currencies, currencyCode)
            .then((r) => { if (!cancelled) setRates(r); })
            .catch(() => { if (!cancelled) setRates({}); })
            .finally(() => { if (!cancelled) setRatesLoading(false); });
        return () => { cancelled = true; };
    }, [currencies, currencyCode, needsFx]);

    // A bill settled on the detail screen must not linger here.
    useFocusEffect(useCallback(() => { refresh(); }, [refresh]));

    // Biggest exposure first — the debt you're most likely to act on. Rows we
    // can't convert yet sink to the bottom rather than sorting as zero.
    const rows: PersonRow[] = useMemo(() => {
        const mapped = people.map((person) => ({
            person,
            net: netMinorInUserCurrency(person, currencyCode, rates),
        }));
        return mapped.sort((a, b) => {
            if (a.net === null && b.net === null) return 0;
            if (a.net === null) return 1;
            if (b.net === null) return -1;
            return Math.abs(b.net) - Math.abs(a.net);
        });
    }, [people, currencyCode, rates]);

    const openBills = () => router.push('/split-bill' as any);
    const openIou = () => router.push('/split-bill/iou' as any);

    // The title is the user's own words when they typed one, and a translated
    // stand-in when they didn't — legTitleLabel picks, so neither gets the
    // other's treatment. Both Texts stay `translate={false}`: auto-translation
    // must never touch a user-entered title that happens to match a UI key.
    const renderLeg = (leg: DebtLeg) => {
        const title = legTitleLabel(leg);
        return (
            <Pressable
                key={`${leg.billId}-${leg.sign}-${leg.minor}`}
                style={styles.legRow}
                onPress={() => router.push(`/split-bill/${leg.billId}` as any)}
                accessibilityRole="button"
                accessibilityLabel={fillTokens(
                    translateUiString('Open {title}'),
                    { '{title}': title },
                )}
            >
                <Receipt size={14} color={C.muted} />
                <Text style={styles.legTitle} numberOfLines={1} translate={false}>{title}</Text>
                <Text
                    style={[styles.legAmount, { color: leg.sign > 0 ? C.emerald : C.red }]}
                    numberOfLines={1}
                    translate={false}
                >
                    {formatSplitAmount(leg.minor / 100, leg.currency)}
                </Text>
                <ChevronRight size={14} color={C.border} />
            </Pressable>
        );
    };

    const renderPerson = ({ item }: { item: PersonRow }) => {
        const { person, net } = item;
        const label = personDisplayLabel(person);
        const expanded = expandedKey === person.key;
        const owesYou = net !== null && net > 0;
        const amountText = net === null
            ? '—'
            : formatSplitAmountIsolated(Math.abs(net) / 100, currencyCode);
        const summary = net === null
            ? translateUiString('Rates unavailable — open a bill for amounts')
            : net === 0
              ? translateUiString('All square')
              : fillTokens(
                  translateUiString(owesYou ? 'Owes you across {count}' : 'You owe across {count}'),
                  {
                      '{count}': person.legs.length === 1
                          ? translateUiString('1 bill')
                          : fillTokens(translateUiString('{n} bills'), { '{n}': String(person.legs.length) }),
                  },
              );

        return (
            <View style={styles.card}>
                <Pressable
                    style={styles.personRow}
                    onPress={() => setExpandedKey(expanded ? null : person.key)}
                    accessibilityRole="button"
                    accessibilityState={{ expanded }}
                    accessibilityLabel={fillTokens(
                        translateUiString('{who}: {amount}. Tap for the bills behind it'),
                        { '{who}': label, '{amount}': amountText },
                    )}
                >
                    <View style={styles.avatar}>
                        <Text style={styles.avatarText} translate={false}>
                            {label.slice(0, 1).toUpperCase()}
                        </Text>
                    </View>
                    <View style={styles.personText}>
                        <Text style={styles.personName} numberOfLines={1} translate={false}>
                            {label}
                        </Text>
                        <Text style={styles.personSub} numberOfLines={1} translate={false}>{summary}</Text>
                    </View>
                    <Text
                        style={[
                            styles.personAmount,
                            { color: net === null ? C.muted : owesYou ? C.emerald : net === 0 ? C.muted : C.red },
                        ]}
                        numberOfLines={1}
                        translate={false}
                    >
                        {amountText}
                    </Text>
                    {expanded
                        ? <ChevronDown size={16} color={C.muted} />
                        : <ChevronRight size={16} color={C.muted} />}
                </Pressable>
                {expanded && (
                    <View style={styles.legs}>
                        {person.legs.map((leg) => renderLeg(leg))}
                    </View>
                )}
            </View>
        );
    };

    return (
        <SafeAreaView style={styles.container} edges={['top']}>
            <Stack.Screen options={{ headerShown: false }} />
            {/* Every pushed screen needs its OWN back button. */}
            <View style={styles.header}>
                <Pressable
                    onPress={() => safeGoBack('/split-bill')}
                    hitSlop={12}
                    accessibilityRole="button"
                    accessibilityLabel={translateUiString('Back')}
                >
                    <ArrowLeft size={24} color={C.text} />
                </Pressable>
                <Text style={styles.headerTitle}>{translateUiString('Who owes who')}</Text>
                <Pressable
                    onPress={openBills}
                    hitSlop={12}
                    accessibilityRole="button"
                    accessibilityLabel={translateUiString('All bills')}
                >
                    <Text style={styles.headerLink}>{translateUiString('All bills')}</Text>
                </Pressable>
            </View>

            {loading && people.length === 0 ? (
                <View style={styles.center}><ActivityIndicator color={C.emerald} size="large" /></View>
            ) : (
                <FlatList
                    data={rows}
                    keyExtractor={(r) => r.person.key}
                    renderItem={renderPerson}
                    contentContainerStyle={styles.list}
                    refreshControl={
                        <RefreshControl refreshing={refreshing} onRefresh={refresh} tintColor={C.emerald} />
                    }
                    ListHeaderComponent={
                        needsFx && ratesLoading ? (
                            <Text style={styles.fxNote}>{translateUiString('Converting to your currency…')}</Text>
                        ) : null
                    }
                    ListFooterComponent={
                        rows.length > 0 ? (
                            <Pressable
                                onPress={openIou}
                                style={styles.footerCta}
                                accessibilityRole="button"
                                accessibilityLabel={translateUiString('Log an IOU')}
                            >
                                <HandCoins size={16} color={C.emerald} />
                                <Text style={styles.footerCtaText}>{translateUiString('Log an IOU')}</Text>
                            </Pressable>
                        ) : null
                    }
                    ListEmptyComponent={
                        <View style={styles.emptyState}>
                            <HandCoins size={48} color={C.muted} />
                            <Text style={styles.emptyTitle}>{translateUiString('No debts tracked yet')}</Text>
                            <Text style={styles.emptyBody}>
                                {translateUiString('Log what a friend owes you — or what you owe them — and it nets up here.')}
                            </Text>
                            <Pressable
                                onPress={openIou}
                                style={styles.emptyBtn}
                                accessibilityRole="button"
                                accessibilityLabel={translateUiString('Log an IOU')}
                            >
                                <HandCoins size={15} color={C.bg} />
                                <Text style={styles.emptyBtnText}>{translateUiString('Log an IOU')}</Text>
                            </Pressable>
                            <Pressable
                                onPress={openBills}
                                style={[styles.emptyBtn, styles.emptyBtnOutline]}
                                accessibilityRole="button"
                                accessibilityLabel={translateUiString('All bills')}
                            >
                                <Receipt size={15} color={C.emerald} />
                                <Text style={[styles.emptyBtnText, { color: C.emerald }]}>
                                    {translateUiString('All bills')}
                                </Text>
                            </Pressable>
                        </View>
                    }
                />
            )}
        </SafeAreaView>
    );
}

const styles = StyleSheet.create({
    container: { flex: 1, backgroundColor: C.bg },
    header: {
        flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between',
        paddingHorizontal: 16, paddingVertical: 12,
        borderBottomWidth: StyleSheet.hairlineWidth, borderBottomColor: C.border,
    },
    headerTitle: { color: C.text, fontSize: 17, fontWeight: '600' },
    headerLink: { color: C.emerald, fontSize: 14, fontWeight: '600' },
    center: { flex: 1, alignItems: 'center', justifyContent: 'center' },
    list: { padding: 16, paddingBottom: 32 },
    fxNote: { color: C.muted, fontSize: 12, marginBottom: 12 },
    card: {
        backgroundColor: C.surface, borderRadius: 14, marginBottom: 12,
        borderWidth: StyleSheet.hairlineWidth, borderColor: C.border, overflow: 'hidden',
    },
    personRow: { flexDirection: 'row', alignItems: 'center', gap: 12, padding: 14 },
    avatar: {
        width: 34, height: 34, borderRadius: 17,
        backgroundColor: 'rgba(16,185,129,0.15)', alignItems: 'center', justifyContent: 'center',
    },
    avatarText: { color: C.emerald, fontSize: 14, fontWeight: '700' },
    personText: { flex: 1 },
    personName: { color: C.text, fontSize: 15, fontWeight: '600' },
    personSub: { color: C.muted, fontSize: 12, marginTop: 2 },
    personAmount: { fontSize: 16, fontWeight: '700', maxWidth: '38%' },
    legs: {
        borderTopWidth: StyleSheet.hairlineWidth, borderTopColor: C.border,
        paddingHorizontal: 14, paddingVertical: 4,
    },
    legRow: { flexDirection: 'row', alignItems: 'center', gap: 10, paddingVertical: 11 },
    legTitle: { color: C.text, fontSize: 13, flex: 1 },
    legAmount: { fontSize: 13, fontWeight: '600' },
    footerCta: {
        flexDirection: 'row', alignItems: 'center', justifyContent: 'center', gap: 8,
        paddingVertical: 13, borderRadius: 12,
        borderWidth: 1.5, borderColor: C.emerald, marginTop: 4,
    },
    footerCtaText: { color: C.emerald, fontSize: 14, fontWeight: '600' },
    emptyState: { alignItems: 'center', paddingVertical: 64, gap: 12, paddingHorizontal: 32 },
    emptyTitle: { color: C.text, fontSize: 17, fontWeight: '600' },
    emptyBody: { color: C.muted, fontSize: 14, textAlign: 'center', lineHeight: 20 },
    emptyBtn: {
        flexDirection: 'row', alignItems: 'center', gap: 8,
        backgroundColor: C.emerald, paddingHorizontal: 20, paddingVertical: 12, borderRadius: 12, marginTop: 8,
    },
    emptyBtnText: { color: C.bg, fontSize: 14, fontWeight: '600' },
    emptyBtnOutline: { backgroundColor: 'transparent', borderWidth: 1.5, borderColor: C.emerald },
});
