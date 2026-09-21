// app/split-bill/index.tsx
//
// The Split Bills HUB — where the dashboard's Split Bills card lands.
//
// One screen answers the four questions the card raises: how exposed am I,
// who owes me, what's in flight, and how do I start another one. The three
// entry points (scan a receipt · split manually · log an IOU) are buttons in
// the body rather than 22px glyphs in the header bar, because starting a
// split IS the job of this screen.
//
// MONEY MATH: the headline pair comes from computeExposure and the per-friend
// rows from computeNetByPerson — both in hooks/useSplitBills, both reading the
// LOCKED local-currency columns. FX into the viewer's currency happens exactly
// once, here, off one rate fetch shared by both.

import { Stack, useFocusEffect, useRouter } from 'expo-router';
import {
    ArrowLeft,
    ArrowRight,
    CheckCircle2,
    ChevronRight,
    Clock,
    HandCoins,
    Receipt,
    ScanLine,
    Users,
} from 'lucide-react-native';
import { useCallback, useEffect, useMemo, useState } from 'react';
import { ActivityIndicator, Alert, FlatList, RefreshControl, StyleSheet, View } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { Pressable } from '../../components/Pressable';
import { Text } from '../../components/Text';
import { TextInput } from '../../components/TextInput';
import PayMeCard from '../../components/PayMeCard';
import { useAuth } from '../../context/AuthContext';
import { useCurrency } from '../../context/CurrencyContext';
import { useProStatus } from '../../context/ProStatusContext';
import { useProUpsellSheet } from '../../components/ProUpsellSheet';
import {
    collectDebtCurrencies,
    computeExposure,
    computeNetByPerson,
    exposureRatesUsable,
    listProofsToCheck,
    netMinorInUserCurrency,
    personDisplayLabel,
    sumExposureInUserCurrency,
    useSplitBills,
    type PersonDebt,
} from '../../hooks/useSplitBills';
import { fillTokens, translateUiString } from '../../lib/i18n/translationStore';
import { safeGoBack } from '../../lib/navigation';
import { formatIsolatedAmount } from '../../lib/currencyBidi';
import { formatSplitAmount, formatSplitAmountIsolated, SplitBill } from '../../lib/splitBill';
import { fetchRatesBillToUser } from '../../lib/splitBillConversion';

const C = {
    bg: '#111827', surface: '#1F2937', border: '#374151',
    text: '#F9FAFB', muted: '#9CA3AF', emerald: '#10B981', amber: '#F59E0B', red: '#EF4444',
};

/** How many friends the hub shows before deferring to the full debts screen. */
const PEOPLE_PREVIEW = 3;

/** A counterparty plus their net in the viewer's currency (`null` = rate missing). */
interface PersonRow {
    person: PersonDebt;
    net: number | null;
}

export default function SplitBillsHubScreen() {
    const router = useRouter();
    const { user } = useAuth();
    const { currencyCode } = useCurrency();
    const { viewerIsPro, proStatusLoading } = useProStatus();
    const { bills, participantsByBill, namesByUserId, loading, refreshing, refresh } = useSplitBills();
    const [rates, setRates] = useState<Record<string, number>>({});
    const [ratesLoading, setRatesLoading] = useState(false);
    const [joinCode, setJoinCode] = useState('');
    const proSheet = useProUpsellSheet();

    const viewerId = user?.id;

    // ── the three ways in ────────────────────────────────────────────────────

    // Creating and settling a split bill is FREE. Only the AI receipt-scan is Pro.
    const handleCreatePress = () => router.push('/split-bill/create');

    // An IOU is just a one-person split bill — same table, same settle sheet,
    // same payment history. This is only a shorter road to it.
    const handleIouPress = () => router.push('/split-bill/iou' as any);

    // viewerIsPro reads `false` while entitlement is still loading — only a
    // resolved false may show the Pro marker or open the paywall.
    const scanLockedForViewer = !viewerIsPro && !proStatusLoading;

    const handleScanPress = () => {
        // While entitlement is loading, do nothing — the next tap (or this
        // one, once resolved) goes through.
        if (proStatusLoading) return;
        if (!viewerIsPro) {
            // "Split it by hand" falls back to the same manual flow as the
            // "Split manually" tile below.
            proSheet.open('splitReceipt', { onFallback: handleCreatePress });
            return;
        }
        router.push('/split-bill/scan' as any);
    };

    // ── money ────────────────────────────────────────────────────────────────

    const exposure = useMemo(
        () => computeExposure(bills, participantsByBill, viewerId),
        [bills, participantsByBill, viewerId],
    );
    const [friendsExpanded, setFriendsExpanded] = useState(true);
    const [friendSearch, setFriendSearch] = useState('');
    const people = useMemo(
        () => computeNetByPerson(bills, participantsByBill, viewerId, namesByUserId),
        [bills, participantsByBill, viewerId, namesByUserId],
    );

    const userCur = (currencyCode || 'GBP').toUpperCase();

    // One rate fetch covers the totals AND the per-friend rows. The two sets
    // are equal by construction; the union just guarantees neither view can
    // render with a rate the other one fetched.
    const activeCurrencies = useMemo(
        () => [...new Set([...exposure.activeCurrencies, ...collectDebtCurrencies(people)])],
        [exposure.activeCurrencies, people],
    );
    const needsFx = activeCurrencies.some((c) => c !== userCur);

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
            .then((r) => { if (!cancelled) setRates(r); })
            .catch(() => { if (!cancelled) setRates({}); })
            .finally(() => { if (!cancelled) setRatesLoading(false); });
        return () => { cancelled = true; };
    }, [activeCurrencies, currencyCode, needsFx]);

    const fxUsable = !needsFx || exposureRatesUsable(activeCurrencies, userCur, rates);
    const { youOweMinor, owesYouMinor } = useMemo(
        () => sumExposureInUserCurrency(exposure.contributions, userCur, rates),
        [exposure.contributions, userCur, rates],
    );

    const hasExposure = exposure.activeCount > 0;
    const fxPending = hasExposure && !fxUsable && ratesLoading;

    // Biggest exposure first — the debt you're most likely to act on. Rows we
    // can't convert yet sink to the bottom rather than sorting as zero.
    const personRows: PersonRow[] = useMemo(() => {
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

    // A bill settled on the detail screen must not linger here.
    useFocusEffect(useCallback(() => { refresh(); }, [refresh]));

    const handleJoin = () => {
        const code = joinCode.trim().toUpperCase();
        if (code.length < 4) {
            Alert.alert(
                translateUiString('Enter a code'),
                translateUiString('Paste the invite code your friend sent.'),
            );
            return;
        }
        router.push(`/join-split/${code}` as any);
    };

    // ── rows ─────────────────────────────────────────────────────────────────

    const renderBill = ({ item: bill }: { item: SplitBill }) => {
        const parts = participantsByBill[bill.id] ?? [];
        const paidCount = parts.filter((p) => p.status === 'paid').length;
        const isCreator = viewerId === bill.creator_id;
        const myRow = parts.find((p) => p.user_id === viewerId);
        // Payments on this bill waiting for my Confirm. One of them goes
        // straight to that person's screen, which is what "tap to check" says,
        // stacked on the bill so Back and "See the whole bill" land there.
        const toCheck = listProofsToCheck([bill], participantsByBill, viewerId);
        const only = toCheck.length === 1 ? toCheck[0] : null;

        return (
            <Pressable
                style={styles.billCard}
                onPress={() => {
                    router.push(`/split-bill/${bill.id}`);
                    if (only) router.push(`/split-bill/person/${only.participantId}?bill=${bill.id}` as never);
                }}
                accessibilityRole="button"
            >
                <View style={styles.billHeader}>
                    <Receipt size={18} color={C.emerald} />
                    {/* translate={false}: a user-entered title must never be run
                        through the UI-string table. */}
                    <Text style={styles.billTitle} numberOfLines={1} translate={false}>{bill.title}</Text>
                    {bill.status === 'completed' ? (
                        <CheckCircle2 size={16} color={C.emerald} />
                    ) : (
                        <Clock size={16} color={C.amber} />
                    )}
                </View>
                <Text style={styles.billTotal} translate={false}>
                    {formatSplitAmount(bill.total_amount, bill.currency)}
                </Text>
                <View style={styles.billMeta}>
                    <View style={styles.metaRow}>
                        <Users size={12} color={C.muted} />
                        <Text style={styles.metaText} translate={false}>
                            {fillTokens(translateUiString('{paid} of {total} paid'), {
                                '{paid}': String(paidCount),
                                '{total}': String(parts.length),
                            })}
                        </Text>
                    </View>
                    {!isCreator && myRow && (
                        <Text style={styles.youOwe} translate={false}>
                            {fillTokens(translateUiString('You owe {amount} · {status}'), {
                                '{amount}': formatSplitAmountIsolated(myRow.amount_owed, bill.currency),
                                '{status}': translateUiString(myRow.status),
                            })}
                        </Text>
                    )}
                </View>
                {toCheck.length > 0 && (
                    // translate={false}: already localised, and it carries a name.
                    <Text style={styles.toCheck} numberOfLines={1} translate={false}>
                        {only
                            ? fillTokens(translateUiString('{name} says they paid — tap to check'), {
                                '{name}': only.name,
                            })
                            : fillTokens(translateUiString('{n} payments to check'), {
                                '{n}': String(toCheck.length),
                            })}
                    </Text>
                )}
            </Pressable>
        );
    };

    const renderPerson = (row: PersonRow, isLast: boolean) => {
        const { person, net } = row;
        const label = personDisplayLabel(person);
        const owesYou = net !== null && net > 0;
        // The sign goes INSIDE the bidi isolate via formatIsolatedAmount, not
        // concatenated in front of it: an un-isolated '+' next to RTL text
        // reorders to the far side of the figure in Arabic. See lib/currencyBidi.
        const sign = net === null || net === 0 ? '' : owesYou ? '+' : '−';
        const amountText = net === null
            ? '—'
            : formatIsolatedAmount(sign, formatSplitAmount(Math.abs(net) / 100, currencyCode));
        const summary = net === null
            ? translateUiString('Rates unavailable — open a bill for amounts')
            : net === 0
              ? translateUiString('All square')
              : person.legs.length === 1
                ? // One bill behind the figure — name it instead of counting to 1.
                  legLabel(person)
                : fillTokens(translateUiString('{n} bills'), { '{n}': String(person.legs.length) });

        return (
            <View key={person.key}>
                <Pressable
                    style={styles.personRow}
                    onPress={() => router.push('/split-bill/debts' as any)}
                    accessibilityRole="button"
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
                        <Text style={styles.personName} numberOfLines={1} translate={false}>{label}</Text>
                        <Text style={styles.personSub} numberOfLines={1} translate={false}>{summary}</Text>
                    </View>
                    <Text
                        style={[
                            styles.personAmount,
                            { color: net === null || net === 0 ? C.muted : owesYou ? C.emerald : C.red },
                        ]}
                        numberOfLines={1}
                        translate={false}
                    >
                        {amountText}
                    </Text>
                </Pressable>
                {!isLast && <View style={styles.divider} />}
            </View>
        );
    };

    // ── screen ───────────────────────────────────────────────────────────────

    const visiblePeople = personRows.slice(0, PEOPLE_PREVIEW);
    const searchedPeople = friendSearch.trim() ? personRows.filter(row => row.person.displayName.toLowerCase().includes(friendSearch.trim().toLowerCase())) : visiblePeople;

    const header = (
        <View style={styles.headerBlock}>
            {/* The two figures the dashboard card promised, restated. Hidden
                with nothing outstanding — two zeroes is a dead row. */}
            {hasExposure && (
                <View style={styles.totals}>
                    <View style={styles.totalsHalf}>
                        <Text style={styles.totalsLabel}>You owe</Text>
                        {fxPending ? (
                            <ActivityIndicator color={C.red} />
                        ) : (
                            <Text
                                style={[styles.totalsAmount, { color: fxUsable && youOweMinor > 0 ? C.red : C.muted }]}
                                numberOfLines={1}
                                translate={false}
                            >
                                {fxUsable ? formatSplitAmountIsolated(youOweMinor / 100, currencyCode) : '—'}
                            </Text>
                        )}
                    </View>
                    <View style={styles.totalsDivider} />
                    <View style={styles.totalsHalf}>
                        <Text style={styles.totalsLabel}>Owed to you</Text>
                        {fxPending ? (
                            <ActivityIndicator color={C.emerald} />
                        ) : (
                            <Text
                                style={[styles.totalsAmount, { color: fxUsable && owesYouMinor > 0 ? C.emerald : C.muted }]}
                                numberOfLines={1}
                                translate={false}
                            >
                                {fxUsable ? formatSplitAmountIsolated(owesYouMinor / 100, currencyCode) : '—'}
                            </Text>
                        )}
                    </View>
                </View>
            )}

            {/* Both ways to start a split, equal weight, above the fold. */}
            <View style={styles.actions}>
                <Pressable
                    style={[styles.actionTile, styles.actionTilePrimary]}
                    onPress={handleScanPress}
                    accessibilityRole="button"
                    accessibilityLabel={translateUiString(
                        scanLockedForViewer
                            ? 'Scan a receipt to split it (Stash Pro)'
                            : 'Scan a receipt to split it',
                    )}
                >
                    <View style={styles.actionTileTop}>
                        <ScanLine size={22} color={C.emerald} strokeWidth={1.8} />
                        {scanLockedForViewer && <Text style={styles.proPill}>PRO</Text>}
                    </View>
                    <Text style={styles.actionTitle}>Scan a receipt</Text>
                    <Text style={styles.actionSub}>Snap it, we read the items</Text>
                </Pressable>

                <Pressable
                    style={styles.actionTile}
                    onPress={handleCreatePress}
                    accessibilityRole="button"
                    accessibilityLabel={translateUiString('Split a bill manually')}
                >
                    <View style={styles.actionTileTop}>
                        <Users size={22} color={C.emerald} strokeWidth={1.8} />
                    </View>
                    <Text style={styles.actionTitle}>Split manually</Text>
                    <Text style={styles.actionSub}>Type a total, pick who's in</Text>
                </Pressable>
            </View>

            {/* Who owes you — the people cut, netted per friend. */}
            {personRows.length > 0 && (
                <View style={styles.section}>
                    <View style={styles.sectionHead}>
                        <Pressable onPress={() => setFriendsExpanded(v => !v)} accessibilityRole="button" accessibilityLabel="Friends balances" accessibilityState={{ expanded: friendsExpanded }} style={{ minHeight: 44, justifyContent: 'center' }}>
                            <Text style={styles.sectionLabel}>
                                Who owes you
                                <Text style={styles.sectionLabel} translate={false}>{friendsExpanded ? ' ⌃' : ' ⌄'}</Text>
                            </Text>
                        </Pressable>
                        <Pressable
                            onPress={() => router.push('/split-bill/debts' as any)}
                            hitSlop={10}
                            accessibilityRole="button"
                            accessibilityLabel={translateUiString("See every friend's balance")}
                        >
                            <Text style={styles.sectionLink}>See all</Text>
                        </Pressable>
                    </View>
                    {friendsExpanded && <>
                    <TextInput value={friendSearch} onChangeText={setFriendSearch} placeholder="Search friends" accessibilityLabel="Search friends"
                        autoCapitalize="none" autoCorrect={false} style={{ color: C.text, backgroundColor: C.surface, padding: 12, borderRadius: 10 }} />
                    <View style={styles.peopleCard}>
                        {searchedPeople.map((row, i) =>
                            renderPerson(row, i === searchedPeople.length - 1),
                        )}
                        {searchedPeople.length === 0 && <Text style={{ color: C.muted, padding: 14 }}>No friends match that search.</Text>}
                    </View>
                    </>}
                </View>
            )}

            {/* No count beside the label: `activeCount` means "bills with money
                outstanding", which reads as a contradiction above a longer list
                of bills. Each card carries its own clock/check status instead. */}
            {bills.length > 0 && (
                <View style={styles.sectionHead}>
                    <Text style={styles.sectionLabel}>Bills you're splitting</Text>
                </View>
            )}
        </View>
    );

    const footer = (
        <View style={styles.footerBlock}>
            {/* The third way in, kept at the bottom: money owed with no bill
                behind it. */}
            <Pressable
                style={styles.iouButton}
                onPress={handleIouPress}
                accessibilityRole="button"
                accessibilityLabel={translateUiString('Log an IOU — one friend, one amount')}
            >
                <HandCoins size={20} color={C.emerald} strokeWidth={1.8} />
                <View style={styles.iouText}>
                    <Text style={styles.iouTitle}>Log an IOU</Text>
                    <Text style={styles.iouSub}>One friend, one amount — no bill needed</Text>
                </View>
                <ChevronRight size={16} color={C.emerald} />
            </Pressable>

            <PayMeCard variant="row" />

            <View style={styles.joinRow}>
                <Text style={styles.joinLabel}>Have an invite code?</Text>
                <TextInput
                    style={styles.joinInput}
                    value={joinCode}
                    onChangeText={(v) => setJoinCode(v.toUpperCase())}
                    placeholder={translateUiString('e.g. 8X57U7')}
                    placeholderTextColor={C.muted}
                    autoCapitalize="characters"
                    autoCorrect={false}
                    maxLength={10}
                    returnKeyType="go"
                    onSubmitEditing={handleJoin}
                />
                <Pressable
                    style={[styles.joinBtn, joinCode.trim().length < 4 && { opacity: 0.5 }]}
                    onPress={handleJoin}
                    disabled={joinCode.trim().length < 4}
                    accessibilityRole="button"
                    accessibilityLabel={translateUiString('Join split bill with this code')}
                >
                    <Text style={styles.joinBtnText}>Join</Text>
                    <ArrowRight size={14} color={C.bg} />
                </Pressable>
            </View>
        </View>
    );

    return (
        <SafeAreaView style={styles.container} edges={['top']}>
            <Stack.Screen options={{ headerShown: false }} />
            <View style={styles.header}>
                <Pressable
                    onPress={() => safeGoBack('/(tabs)')}
                    hitSlop={12}
                    unstable_pressDelay={0}
                    style={{ minWidth: 44, minHeight: 44, justifyContent: 'center' }}
                    accessibilityRole="button"
                    accessibilityLabel={translateUiString('Back')}
                >
                    <ArrowLeft size={24} color={C.text} />
                </Pressable>
                <Text style={styles.headerTitle}>Split Bills</Text>
            </View>

            {loading ? (
                <View style={styles.center}><ActivityIndicator color={C.emerald} size="large" /></View>
            ) : (
                <FlatList
                    data={bills}
                    keyExtractor={(b) => b.id}
                    renderItem={renderBill}
                    contentContainerStyle={styles.list}
                    keyboardShouldPersistTaps="handled"
                    refreshControl={
                        <RefreshControl refreshing={refreshing} onRefresh={refresh} tintColor={C.emerald} />
                    }
                    ListHeaderComponent={header}
                    ListFooterComponent={footer}
                    ListEmptyComponent={
                        <View style={styles.emptyState}>
                            <Receipt size={44} color={C.border} strokeWidth={1.5} />
                            <Text style={styles.emptyTitle}>Nothing split yet</Text>
                            <Text style={styles.emptyBody}>
                                Split a dinner, the rent, or a trip across friends. Everyone sees their share and marks it paid.
                            </Text>
                        </View>
                    }
                />
            )}
            {proSheet.element}
        </SafeAreaView>
    );
}

/** The one bill behind a single-leg person row, safe to show verbatim. */
function legLabel(person: PersonDebt): string {
    const leg = person.legs[0];
    if (!leg) return '';
    return leg.titleIsFallback ? translateUiString(leg.billTitle) : leg.billTitle;
}

const styles = StyleSheet.create({
    container: { flex: 1, backgroundColor: C.bg },
    header: {
        flexDirection: 'row', alignItems: 'center', gap: 12,
        paddingHorizontal: 16, paddingVertical: 12,
        borderBottomWidth: StyleSheet.hairlineWidth, borderBottomColor: C.border,
    },
    headerTitle: { color: C.text, fontSize: 17, fontWeight: '600' },
    center: { flex: 1, alignItems: 'center', justifyContent: 'center' },
    list: { padding: 16, paddingBottom: 32 },

    headerBlock: { gap: 20, marginBottom: 12 },
    footerBlock: { gap: 20, marginTop: 8 },

    totals: {
        flexDirection: 'row',
        backgroundColor: C.surface, borderRadius: 14,
        borderWidth: StyleSheet.hairlineWidth, borderColor: C.border,
        overflow: 'hidden',
    },
    totalsHalf: { flex: 1, gap: 4, paddingHorizontal: 16, paddingVertical: 14 },
    totalsDivider: { width: StyleSheet.hairlineWidth, backgroundColor: C.border },
    totalsLabel: { color: C.muted, fontSize: 12 },
    totalsAmount: { fontSize: 20, fontWeight: '700' },

    actions: { flexDirection: 'row', gap: 12 },
    actionTile: {
        flex: 1, gap: 8, padding: 14, borderRadius: 14, minHeight: 116,
        backgroundColor: C.surface,
        borderWidth: StyleSheet.hairlineWidth, borderColor: C.border,
    },
    actionTilePrimary: {
        backgroundColor: 'rgba(16, 185, 129, 0.07)',
        borderWidth: 1, borderColor: 'rgba(16, 185, 129, 0.22)',
    },
    actionTileTop: {
        flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between',
        marginBottom: 'auto',
    },
    proPill: {
        color: C.emerald, fontSize: 10, fontWeight: '800', letterSpacing: 0.5,
        backgroundColor: 'rgba(16,185,129,0.15)',
        paddingHorizontal: 6, paddingVertical: 2, borderRadius: 6, overflow: 'hidden',
    },
    actionTitle: { color: C.text, fontSize: 15, fontWeight: '600' },
    actionSub: { color: C.muted, fontSize: 12, lineHeight: 16 },

    section: { gap: 8 },
    sectionHead: { flexDirection: 'row', alignItems: 'baseline', justifyContent: 'space-between' },
    sectionLabel: { color: C.muted, fontSize: 13, fontWeight: '600' },
    sectionLink: { color: C.emerald, fontSize: 13, fontWeight: '600' },

    peopleCard: {
        backgroundColor: C.surface, borderRadius: 14, overflow: 'hidden',
        borderWidth: StyleSheet.hairlineWidth, borderColor: C.border,
    },
    personRow: { flexDirection: 'row', alignItems: 'center', gap: 12, paddingHorizontal: 14, paddingVertical: 12 },
    divider: { height: StyleSheet.hairlineWidth, backgroundColor: C.border },
    avatar: {
        width: 34, height: 34, borderRadius: 17,
        backgroundColor: 'rgba(16,185,129,0.15)', alignItems: 'center', justifyContent: 'center',
    },
    avatarText: { color: C.emerald, fontSize: 14, fontWeight: '700' },
    personText: { flex: 1 },
    personName: { color: C.text, fontSize: 15, fontWeight: '600' },
    personSub: { color: C.muted, fontSize: 12, marginTop: 2 },
    personAmount: { fontSize: 16, fontWeight: '700', maxWidth: '38%' },

    billCard: {
        backgroundColor: C.surface, borderRadius: 14, padding: 14, marginBottom: 10,
        borderWidth: StyleSheet.hairlineWidth, borderColor: C.border,
    },
    billHeader: { flexDirection: 'row', alignItems: 'center', gap: 8, marginBottom: 6 },
    billTitle: { color: C.text, fontSize: 15, fontWeight: '600', flex: 1 },
    billTotal: { color: C.text, fontSize: 22, fontWeight: '700' },
    billMeta: { marginTop: 8, gap: 4 },
    metaRow: { flexDirection: 'row', alignItems: 'center', gap: 6 },
    metaText: { color: C.muted, fontSize: 12 },
    youOwe: { color: C.amber, fontSize: 12, fontWeight: '500' },
    toCheck: { color: C.emerald, fontSize: 13, fontWeight: '600', marginTop: 10 },

    iouButton: {
        flexDirection: 'row', alignItems: 'center', gap: 12,
        padding: 14, borderRadius: 12,
        borderWidth: 1.5, borderColor: C.emerald, backgroundColor: 'transparent',
    },
    iouText: { flex: 1 },
    iouTitle: { color: C.emerald, fontSize: 15, fontWeight: '600' },
    iouSub: { color: C.muted, fontSize: 12, marginTop: 2 },

    joinRow: { flexDirection: 'row', alignItems: 'center', gap: 8 },
    joinLabel: { color: C.muted, fontSize: 12 },
    joinInput: {
        flex: 1,
        backgroundColor: C.surface,
        color: C.text,
        borderRadius: 10,
        paddingHorizontal: 12,
        paddingVertical: 10,
        fontSize: 16,
        letterSpacing: 3,
        fontWeight: '700',
        borderWidth: 1,
        borderColor: C.border,
    },
    joinBtn: {
        flexDirection: 'row', alignItems: 'center', gap: 6,
        backgroundColor: C.emerald,
        paddingHorizontal: 14, paddingVertical: 11, borderRadius: 10,
    },
    joinBtnText: { color: C.bg, fontSize: 14, fontWeight: '700' },

    emptyState: { alignItems: 'center', paddingVertical: 40, gap: 10, paddingHorizontal: 24 },
    emptyTitle: { color: C.text, fontSize: 17, fontWeight: '600' },
    emptyBody: { color: C.muted, fontSize: 14, textAlign: 'center', lineHeight: 20 },
});
