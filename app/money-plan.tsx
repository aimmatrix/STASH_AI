// app/money-plan.tsx
//
// "Your money dates" — planned loans, bursaries, rent instalments and family
// support on the dates they land. Next date in an accent panel, then a
// month-grouped timeline; Add and Match are bottom sheets.
// Design: docs/design/student-money (MoneyDates, AddDate, MatchDate, Empty).

import DateTimePicker from '@react-native-community/datetimepicker';
import { ArrowDown, ArrowLeft, ArrowUp, CalendarCheck, CalendarDays, Check, ChevronRight, LifeBuoy, Plus } from 'lucide-react-native';
import React, { useCallback, useMemo, useState } from 'react';
import { ActivityIndicator, Alert, Platform, ScrollView, StyleSheet, View } from 'react-native';
import { OverlayKeyboardAvoidingView, ScreenOverlay } from '../components/ScreenOverlay';
import { Stack, useFocusEffect, useRouter, type Href } from 'expo-router';
import { SafeAreaView } from 'react-native-safe-area-context';
import { Text } from '../components/Text';
import { TextInput } from '../components/TextInput';
import { Pressable } from '../components/Pressable';
import { useAuth } from '../context/AuthContext';
import { useCurrency } from '../context/CurrencyContext';
import { formatMoneyAnyCurrency } from '../constants/Currencies';
import { accent, border, moneyFont, radius, surface, text, type } from '../constants/designTokens';
import { fillTokens, translateUiString as tr } from '../lib/i18n/translationStore';
import { parseMoneyInput } from '../lib/parseMoneyInput';
import { fetchPlannedCashflows, savePlannedCashflow } from '../lib/plannedCashflowStore';
import { originKeyAfterEdit, planDate, type PlannedCashflow } from '../lib/plannedCashflows';
import { supabase } from '../lib/supabase';
import { toRunwayDate } from '../lib/runway';

type Match = { id: string; amount: number; merchant: string; created_at: string };
type Draft = { id?: string; label: string; amount: string; due: Date | null; direction: 'income' | 'expense' };
const emptyDraft: Draft = { label: '', amount: '', due: null, direction: 'income' };

const SOURCE_LABEL: Record<PlannedCashflow['source'], string> = {
    student_finance: 'Student finance', wages: 'Wages', bursary: 'Bursary', family: 'Family support', rent: 'Rent', bill: 'Bill', other: 'Other',
};
const toIso = (d: Date) => `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
const startOfToday = () => { const n = new Date(); return new Date(n.getFullYear(), n.getMonth(), n.getDate()); };
const dayMonth = (d: Date) => ({ day: String(d.getDate()), mon: d.toLocaleDateString(undefined, { month: 'short' }).toUpperCase() });
const longDate = (d: Date) => d.toLocaleDateString(undefined, { weekday: 'short', day: 'numeric', month: 'short', year: 'numeric' });
const shortDate = (d: Date) => d.toLocaleDateString(undefined, { weekday: 'short', day: 'numeric', month: 'short' });

export default function MoneyPlanScreen() {
    const { user } = useAuth();
    const { currencyCode, currencySymbol } = useCurrency();
    const router = useRouter();
    const [rows, setRows] = useState<PlannedCashflow[]>([]);
    const [draft, setDraft] = useState<Draft | null>(null);
    const [showPicker, setShowPicker] = useState(false);
    const [busy, setBusy] = useState(false);
    const [loading, setLoading] = useState(true);
    const [error, setError] = useState<string | null>(null);
    const [matching, setMatching] = useState<PlannedCashflow | null>(null);
    const [matches, setMatches] = useState<Match[]>([]);
    const [pick, setPick] = useState<Match | null>(null);

    const load = useCallback(async () => {
        if (!user) return;
        setLoading(true);
        try { setRows(await fetchPlannedCashflows(user.id)); setError(null); }
        catch { setError(tr('Your money dates could not be loaded. Try again before relying on the forecast.')); }
        finally { setLoading(false); }
    }, [user]);
    useFocusEffect(useCallback(() => { void load(); }, [load]));

    const money = (n: number) => formatMoneyAnyCurrency(n, currencyCode);
    const signed = (r: PlannedCashflow) => r.amount == null ? null : `${r.direction === 'income' ? '+' : '−'}${money(r.amount)}`;

    const { planned, next, months, matched } = useMemo(() => {
        const mine = rows.filter(r => r.currency_code === currencyCode && planDate(r.due_date));
        const planned = mine.filter(r => r.status === 'planned').sort((a, b) => a.due_date.localeCompare(b.due_date));
        const today = startOfToday();
        const next = planned.find(r => planDate(r.due_date)! >= today) ?? null;
        const months: { key: string; title: string; rows: PlannedCashflow[] }[] = [];
        for (const r of planned) {
            const d = planDate(r.due_date)!;
            const key = `${d.getFullYear()}-${d.getMonth()}`;
            const sameYear = d.getFullYear() === today.getFullYear();
            let g = months.find(m => m.key === key);
            if (!g) { g = { key, title: d.toLocaleDateString(undefined, sameYear ? { month: 'long' } : { month: 'long', year: 'numeric' }).toUpperCase(), rows: [] }; months.push(g); }
            g.rows.push(r);
        }
        const matched = mine.filter(r => r.status === 'recorded').sort((a, b) => b.due_date.localeCompare(a.due_date));
        return { planned, next, months, matched };
    }, [rows, currencyCode]);

    const daysUntil = (r: PlannedCashflow) => Math.round((planDate(r.due_date)!.getTime() - startOfToday().getTime()) / 86400000);

    const openAdd = () => { setDraft({ ...emptyDraft }); setShowPicker(false); };
    const openEdit = (r: PlannedCashflow) => { setDraft({ id: r.id, label: r.label, amount: r.amount == null ? '' : String(r.amount), due: planDate(r.due_date), direction: r.direction }); setShowPicker(false); };

    const save = async () => {
        if (!user || busy || !draft) return;
        const amount = draft.amount.trim() ? parseMoneyInput(draft.amount, currencyCode) : null;
        if (!draft.label.trim() || !draft.due || (amount != null && (!Number.isFinite(amount) || amount <= 0)) || (draft.direction === 'expense' && amount == null)) {
            Alert.alert(tr('Check your date'), tr('Add a name, a date and a positive amount. An amount for money coming in can be left blank until you know it.')); return;
        }
        setBusy(true);
        try {
            const source: PlannedCashflow['source'] = draft.direction === 'income' ? 'student_finance' : 'rent';
            const existing = draft.id ? rows.find(r => r.id === draft.id) : undefined;
            const keepMatch = existing?.status === 'recorded' && existing.direction === draft.direction;
            await savePlannedCashflow(user.id, { ...(existing ?? {}), id: draft.id, label: draft.label.trim(), direction: draft.direction, source: existing && existing.direction === draft.direction ? existing.source : source, amount, currency_code: currencyCode, due_date: toIso(draft.due), status: keepMatch ? 'recorded' : 'planned', transaction_id: keepMatch ? existing.transaction_id : null,
                // Choosing a date confirms an onboarding estimate (it becomes an ordinary dated commitment);
                // changing only the name or the amount keeps it an estimate.
                origin_key: existing ? originKeyAfterEdit(existing, toIso(draft.due)) : undefined });
            setDraft(null); await load();
        } catch { Alert.alert(tr('Not saved'), tr('Your date was not saved. Please try again.')); }
        finally { setBusy(false); }
    };
    const remove = async () => {
        if (!user || busy || !draft?.id) return;
        const row = rows.find(r => r.id === draft.id);
        if (!row) return;
        setBusy(true);
        try { await savePlannedCashflow(user.id, { ...row, status: 'cancelled' }); setDraft(null); await load(); }
        catch { Alert.alert(tr('Not removed'), tr('Please try again.')); }
        finally { setBusy(false); }
    };
    const findMatch = async (row: PlannedCashflow) => {
        if (!user || busy) return;
        setBusy(true);
        try {
            const query = supabase.from('transactions').select('id, amount, merchant, created_at').eq('user_id', user.id).or(`currency_code.eq.${currencyCode},currency_code.is.null`)
                .order('created_at', { ascending: false }).limit(100);
            const { data, error: e } = await (row.direction === 'income' ? query.gt('amount', 0) : query.lt('amount', 0));
            if (e) throw e;
            const used = new Set(rows.filter(r => r.status === 'recorded').map(r => r.transaction_id));
            setMatches((data ?? []).filter(t => !used.has(t.id) && (row.amount == null || Math.abs(Math.abs(Number(t.amount)) - row.amount) < 0.005)));
            setDraft(null); setTimeout(() => { setPick(null); setMatching(row); }, 320);
        } catch { Alert.alert(tr('Could not load transactions'), tr('Please try again.')); }
        finally { setBusy(false); }
    };
    const confirmMatch = async () => {
        if (!matching || !user || busy || !pick) return;
        setBusy(true);
        try {
            await savePlannedCashflow(user.id, { ...matching, status: 'recorded', amount: Math.abs(Number(pick.amount)), transaction_id: pick.id });
            setMatching(null); await load();
        } catch { Alert.alert(tr('Not matched'), tr('Please try again. Your balance has not been changed.')); }
        finally { setBusy(false); }
    };

    const row = (r: PlannedCashflow, opts: { dim?: boolean; onPress?: () => void; matchedLine?: boolean }) => {
        const d = planDate(r.due_date)!;
        const { day, mon } = dayMonth(d);
        const isNext = next?.id === r.id;
        const label = signed(r);
        return <Pressable key={r.id} style={styles.row} onPress={opts.onPress} disabled={!opts.onPress} accessibilityRole={opts.onPress ? 'button' : undefined}>
            <View style={[styles.tile, isNext && styles.tileNext]}>
                <Text style={[styles.tileDay, isNext && styles.tileDayNext]} translate={false}>{day}</Text>
                <Text style={[styles.tileMon, isNext && styles.tileMonNext]} translate={false}>{mon}</Text>
            </View>
            <View style={styles.rowText}>
                <Text style={styles.rowTitle} translate={false} numberOfLines={1}>{r.label}</Text>
                {opts.matchedLine
                    ? <View style={styles.matchedLine}><Check size={13} color={accent.light} strokeWidth={2.5} /><Text style={styles.label}>Matched to a transaction</Text></View>
                    : <Text style={styles.label}>{r.amount == null ? `${tr(SOURCE_LABEL[r.source])} · ${tr('amount to confirm')}` : tr(SOURCE_LABEL[r.source])}</Text>}
            </View>
            {label
                ? <Text style={[styles.mono, r.direction === 'income' && r.status === 'planned' && styles.monoIn]} translate={false}>{label}</Text>
                : <View style={styles.tbc}><Text style={styles.tbcText}>TBC</Text></View>}
        </Pressable>;
    };

    const helpRow = (
        <View style={[styles.card, styles.listCard]}>
            <Pressable style={styles.row} onPress={() => router.push('/student-support' as Href)} accessibilityRole="button">
                <View style={[styles.rowIcon, styles.rowIconAmber]}><LifeBuoy size={18} color="#fbbf24" /></View>
                <Text style={[styles.rowTitle, { flex: 1 }]}>Help with rent or a funding gap</Text>
                <ChevronRight size={18} color={text.weekday} />
            </Pressable>
        </View>
    );

    const sheet = (visible: boolean, onClose: () => void, children: React.ReactNode) => (
        // In-tree overlay, not a native Modal — see components/ScreenOverlay.tsx (freeze class).
        <ScreenOverlay visible={visible} animationType="fade" onRequestClose={onClose}>
            <Pressable style={styles.overlay} onPress={onClose}>
                <OverlayKeyboardAvoidingView behavior={Platform.OS === 'ios' ? 'padding' : undefined} style={styles.kav}>
                    <Pressable style={styles.sheet} onPress={() => { }}>
                        <View style={styles.grabber} />
                        {children}
                    </Pressable>
                </OverlayKeyboardAvoidingView>
            </Pressable>
        </ScreenOverlay>
    );

    return <SafeAreaView style={styles.page} edges={['top', 'bottom']}>
        <Stack.Screen options={{ headerShown: false }} />
        {/* Every pushed screen renders its OWN back button. */}
        <View style={styles.header}>
            <Pressable onPress={() => router.back()} hitSlop={12} accessibilityRole="button" accessibilityLabel={tr('Back')} style={styles.iconBtn}><ArrowLeft size={20} color={text.primary} /></Pressable>
        </View>
        <ScrollView contentContainerStyle={styles.content} keyboardShouldPersistTaps="handled" showsVerticalScrollIndicator={false}>
            <View style={styles.titleBlock}>
                <Text style={styles.h1}>Your money dates</Text>
                <Text style={styles.body}>Loans, bursaries, rent instalments and family support, on the dates they actually land.</Text>
            </View>

            {error && <View style={styles.errorBox}><Text style={styles.errorText} translate={false}>{error}</Text><Pressable onPress={() => void load()} accessibilityRole="button" style={styles.quiet}><Text style={styles.link}>Try again</Text></Pressable></View>}
            {loading && rows.length === 0 && !error && <ActivityIndicator color={accent.base} style={{ marginTop: 24 }} />}

            {next && <View style={styles.panel}>
                <Text style={styles.eyebrow} translate={false}>{`${tr('NEXT')} · ${daysUntil(next) === 0 ? tr('TODAY') : daysUntil(next) === 1 ? tr('TOMORROW') : fillTokens(tr('IN {n} DAYS'), { n: String(daysUntil(next)) })}`}</Text>
                <View style={styles.panelRow}>
                    <Text style={styles.panelTitle} translate={false} numberOfLines={1}>{next.label}</Text>
                    {signed(next) ? <Text style={[styles.monoBig, next.direction === 'income' && styles.monoIn]} translate={false}>{signed(next)}</Text> : <View style={styles.tbc}><Text style={styles.tbcText}>TBC</Text></View>}
                </View>
                <Text style={styles.label} translate={false}>{`${shortDate(planDate(next.due_date)!)} · ${tr(SOURCE_LABEL[next.source])}`}</Text>
            </View>}

            {!loading && !error && planned.length === 0 && matched.length === 0 && <View style={[styles.card, styles.emptyCard]}>
                <View style={styles.emptyIcon}><CalendarCheck size={26} color={accent.light} /></View>
                <Text style={styles.emptyTitle}>No dates yet</Text>
                <Text style={[styles.label, styles.emptyBody]}>Start with the payment you're most sure of. Your loan schedule or tenancy agreement has the exact dates.</Text>
            </View>}

            {months.map(m => <View key={m.key} style={styles.section}>
                <Text style={[styles.eyebrow, styles.eyebrowMuted]} translate={false}>{m.title}</Text>
                <View style={[styles.card, styles.listCard]}>
                    {m.rows.map((r, i) => <View key={r.id} style={i > 0 && styles.rowDivider}>{row(r, { onPress: () => openEdit(r) })}</View>)}
                </View>
            </View>)}

            {matched.length > 0 && <View style={styles.section}>
                <Text style={[styles.eyebrow, styles.eyebrowMuted]}>MATCHED</Text>
                <View style={[styles.card, styles.listCard, styles.dim]}>
                    {matched.map((r, i) => <View key={r.id} style={i > 0 && styles.rowDivider}>{row(r, { matchedLine: true })}</View>)}
                </View>
            </View>}

            {helpRow}
            <Text style={styles.meta}>Dates never add money to your balance. Match one once the payment is logged or imported.</Text>
        </ScrollView>
        <View style={styles.footer}>
            <Pressable style={styles.primary} onPress={openAdd} accessibilityRole="button" disabled={!!error}>
                <Plus size={18} color={accent.onAccent} strokeWidth={2.25} />
                <Text style={styles.primaryText}>Add a date</Text>
            </Pressable>
        </View>

        {/* ── Add / edit sheet ─────────────────────────────────────── */}
        {sheet(!!draft, () => setDraft(null), draft && <>
            <View style={styles.sheetTitleBlock}>
                <Text style={styles.sheetTitle}>{draft.id ? 'Edit date' : 'Add a date'}</Text>
                <Text style={styles.label}>From your payment schedule. Add each instalment on its own, including summer.</Text>
            </View>
            <View style={styles.seg}>
                {(['income', 'expense'] as const).map(dir => {
                    const on = draft.direction === dir;
                    const Icon = dir === 'income' ? ArrowUp : ArrowDown;
                    return <Pressable key={dir} style={[styles.opt, on && styles.optOn]} accessibilityRole="button" accessibilityState={{ selected: on }} onPress={() => setDraft({ ...draft, direction: dir })}>
                        <Icon size={16} color={on ? accent.light : text.primary} />
                        <Text style={[styles.optText, on && styles.optTextOn]}>{dir === 'income' ? 'Coming in' : 'Rent or a bill'}</Text>
                    </Pressable>;
                })}
            </View>
            <View style={styles.fields}>
                <View style={styles.field}>
                    <TextInput style={styles.input} value={draft.label} onChangeText={label => setDraft({ ...draft, label })} placeholder='Name, e.g. Maintenance loan' placeholderTextColor={text.weekday} maxLength={120} accessibilityLabel={tr('Payment name')} autoFocus={!draft.id} />
                </View>
                <View style={styles.field}>
                    <Text style={styles.currency} translate={false}>{currencySymbol}</Text>
                    <TextInput style={styles.input} value={draft.amount} onChangeText={amount => setDraft({ ...draft, amount })} keyboardType="decimal-pad" placeholder='Amount' placeholderTextColor={text.weekday} accessibilityLabel={tr('Payment amount')} />
                    {draft.direction === 'income' && <Text style={styles.meta}>Optional</Text>}
                </View>
                <Pressable style={styles.field} onPress={() => setShowPicker(v => !v)} accessibilityRole="button" accessibilityLabel={tr('Payment date')}>
                    <CalendarDays size={18} color={text.muted} />
                    <Text style={[styles.input, !draft.due && styles.placeholder]} translate={!draft.due}>{draft.due ? longDate(draft.due) : 'Pick a date'}</Text>
                    <ChevronRight size={18} color={text.weekday} />
                </Pressable>
                {showPicker && <DateTimePicker value={draft.due ?? startOfToday()} mode="date" display={Platform.OS === 'ios' ? 'spinner' : 'default'} themeVariant="dark"
                    onChange={(_e: unknown, date?: Date) => { if (Platform.OS !== 'ios') setShowPicker(false); if (date) setDraft({ ...draft, due: new Date(date.getFullYear(), date.getMonth(), date.getDate()) }); }} />}
            </View>
            {draft.direction === 'income' && <Text style={styles.meta}>Leave the amount blank until you know it. It shows as TBC in your dates.</Text>}
            <Pressable style={[styles.primary, busy && styles.off]} disabled={busy} onPress={() => void save()} accessibilityRole="button"><Text style={styles.primaryText}>{busy ? 'Saving…' : 'Save date'}</Text></Pressable>
            {draft.id && <View style={styles.sheetActions}>
                <Pressable style={styles.secondary} disabled={busy} onPress={() => { const r = rows.find(x => x.id === draft.id); if (r) void findMatch(r); }} accessibilityRole="button"><Text style={styles.secondaryText}>Match a payment</Text></Pressable>
                <Pressable style={styles.quiet} disabled={busy} onPress={() => Alert.alert(tr('Remove this date?'), tr('It will no longer be reserved in your forecast.'), [{ text: tr('Keep'), style: 'cancel' }, { text: tr('Remove'), style: 'destructive', onPress: () => void remove() }])} accessibilityRole="button"><Text style={styles.quietDanger}>Remove</Text></Pressable>
            </View>}
        </>)}

        {/* ── Match sheet ──────────────────────────────────────────── */}
        {sheet(!!matching, () => setMatching(null), matching && <>
            <View style={styles.sheetTitleBlock}>
                <Text style={styles.sheetTitle} translate={false}>{matching.label}</Text>
                <Text style={styles.label}>Which transaction paid it? Matching releases the reserved money without counting it twice.</Text>
            </View>
            <ScrollView style={styles.matchList} contentContainerStyle={{ gap: 8 }} showsVerticalScrollIndicator={false}>
                {matches.length === 0 && <Text style={styles.label}>No matching transaction yet. Log or import the payment first, then come back.</Text>}
                {matches.map(t => {
                    const on = pick?.id === t.id;
                    return <Pressable key={t.id} style={[styles.matchRow, on && styles.matchRowOn]} onPress={() => setPick(t)} accessibilityRole="button" accessibilityState={{ selected: on }}>
                        <View style={styles.rowText}>
                            <Text style={styles.rowTitle} translate={false} numberOfLines={1}>{t.merchant}</Text>
                            <Text style={styles.label} translate={false}>{toRunwayDate(new Date(t.created_at))}</Text>
                        </View>
                        <Text style={styles.mono} translate={false}>{`${matching.direction === 'income' ? '+' : '−'}${money(Math.abs(Number(t.amount)))}`}</Text>
                        <View style={[styles.check, on && styles.checkOn]}>{on && <Check size={14} color={accent.onAccent} strokeWidth={3} />}</View>
                    </Pressable>;
                })}
            </ScrollView>
            <Text style={styles.meta}>{matching.amount == null ? 'Showing recent transactions in this direction.' : "Only transactions for this amount are shown. Can't see it? Log or import the payment first."}</Text>
            <Pressable style={[styles.primary, (!pick || busy) && styles.off]} disabled={!pick || busy} onPress={() => void confirmMatch()} accessibilityRole="button"><Text style={styles.primaryText}>Match this transaction</Text></Pressable>
            <Pressable style={styles.quiet} onPress={() => setMatching(null)} accessibilityRole="button"><Text style={styles.quietText}>Cancel</Text></Pressable>
        </>)}
    </SafeAreaView>;
}

const styles = StyleSheet.create({
    page: { flex: 1, backgroundColor: surface.screen },
    header: { height: 44, paddingHorizontal: 24, justifyContent: 'center' },
    iconBtn: { width: 44, height: 44, borderRadius: 22, backgroundColor: surface.subtle, alignItems: 'center', justifyContent: 'center', marginLeft: -4 },
    content: { paddingHorizontal: 24, paddingTop: 12, paddingBottom: 24, gap: 20 },
    titleBlock: { gap: 10 },
    section: { gap: 10 },
    h1: { ...type.display, color: text.primary, fontFamily: 'Inter_700Bold' },
    body: { fontSize: 16, lineHeight: 23, color: text.secondary, fontFamily: 'Inter_400Regular' },
    label: { ...type.label, color: text.secondary, fontFamily: 'Inter_400Regular' },
    meta: { fontSize: 12, lineHeight: 16, color: text.muted, fontFamily: 'Inter_400Regular' },
    link: { ...type.button, color: accent.light, fontFamily: 'Inter_600SemiBold' },
    eyebrow: { ...type.label, color: accent.light, fontFamily: 'Inter_600SemiBold', letterSpacing: 0.2 },
    eyebrowMuted: { color: text.muted },
    errorBox: { backgroundColor: 'rgba(239,68,68,0.10)', borderWidth: 1, borderColor: 'rgba(239,68,68,0.35)', borderRadius: radius.control, padding: 14, gap: 4 },
    errorText: { ...type.label, color: '#f87171', fontFamily: 'Inter_400Regular' },
    panel: { backgroundColor: surface.panel, borderWidth: 1, borderColor: border.accent, borderRadius: radius.panel, paddingHorizontal: 20, paddingVertical: 18, gap: 6 },
    panelRow: { flexDirection: 'row', alignItems: 'baseline', justifyContent: 'space-between', gap: 12 },
    panelTitle: { flex: 1, fontSize: 17, lineHeight: 24, color: text.primary, fontFamily: 'Inter_600SemiBold' },
    monoBig: { fontSize: 26, lineHeight: 30, color: text.bright, fontFamily: moneyFont },
    mono: { fontSize: 16, color: text.bright, fontFamily: moneyFont },
    monoIn: { color: accent.light },
    card: { backgroundColor: surface.card, borderWidth: 1, borderColor: border.hairline, borderRadius: radius.panel, padding: 16 },
    listCard: { paddingVertical: 2 },
    dim: { opacity: 0.72 },
    row: { flexDirection: 'row', alignItems: 'center', gap: 12, paddingVertical: 14 },
    rowDivider: { borderTopWidth: 1, borderTopColor: border.divider },
    rowText: { flex: 1, gap: 2, minWidth: 0 },
    rowTitle: { fontSize: 16, lineHeight: 21, color: text.primary, fontFamily: 'Inter_600SemiBold' },
    rowIcon: { width: 36, height: 36, borderRadius: 12, backgroundColor: surface.subtle, alignItems: 'center', justifyContent: 'center' },
    rowIconAmber: { backgroundColor: 'rgba(245,158,11,0.10)' },
    matchedLine: { flexDirection: 'row', alignItems: 'center', gap: 5 },
    tile: { width: 44, height: 44, borderRadius: 12, backgroundColor: surface.subtle, alignItems: 'center', justifyContent: 'center' },
    tileNext: { backgroundColor: accent.washStrong },
    tileDay: { fontSize: 16, lineHeight: 18, color: text.day, fontFamily: 'Inter_700Bold' },
    tileDayNext: { color: accent.light },
    tileMon: { fontSize: 10, lineHeight: 12, color: text.muted, fontFamily: 'Inter_600SemiBold', letterSpacing: 0.4 },
    tileMonNext: { color: accent.light },
    tbc: { height: 26, paddingHorizontal: 10, borderRadius: 13, borderWidth: 1, borderStyle: 'dashed', borderColor: 'rgba(148,163,184,0.35)', backgroundColor: 'rgba(148,163,184,0.10)', justifyContent: 'center' },
    tbcText: { fontSize: 12, color: text.secondary, fontFamily: 'Inter_600SemiBold', letterSpacing: 0.3 },
    emptyCard: { alignItems: 'center', gap: 14, paddingVertical: 24, paddingHorizontal: 20 },
    emptyIcon: { width: 56, height: 56, borderRadius: 18, backgroundColor: accent.washStrong, alignItems: 'center', justifyContent: 'center' },
    emptyTitle: { fontSize: 17, lineHeight: 24, color: text.primary, fontFamily: 'Inter_600SemiBold', textAlign: 'center' },
    emptyBody: { textAlign: 'center', maxWidth: 280 },
    footer: { paddingHorizontal: 24, paddingTop: 12, paddingBottom: 8 },
    primary: { height: 52, borderRadius: radius.control, backgroundColor: accent.base, flexDirection: 'row', alignItems: 'center', justifyContent: 'center', gap: 8 },
    primaryText: { ...type.button, color: accent.onAccent, fontFamily: 'Inter_600SemiBold' },
    secondary: { height: 48, borderRadius: radius.control, backgroundColor: accent.wash, borderWidth: 1, borderColor: border.accentStrong, alignItems: 'center', justifyContent: 'center' },
    secondaryText: { ...type.button, color: accent.light, fontFamily: 'Inter_600SemiBold' },
    quiet: { height: 44, alignItems: 'center', justifyContent: 'center' },
    quietText: { ...type.button, fontWeight: '500', color: text.secondary, fontFamily: 'Inter_400Regular' },
    quietDanger: { ...type.button, fontWeight: '500', color: '#f87171', fontFamily: 'Inter_400Regular' },
    off: { opacity: 0.45 },
    overlay: { flex: 1, backgroundColor: 'rgba(4,8,16,0.62)', justifyContent: 'flex-end' },
    kav: { width: '100%' },
    sheet: { backgroundColor: surface.card, borderTopLeftRadius: 24, borderTopRightRadius: 24, borderTopWidth: 1, borderColor: border.hairline, paddingHorizontal: 24, paddingTop: 10, paddingBottom: 34, gap: 16, maxHeight: '88%' },
    grabber: { width: 36, height: 4, borderRadius: 2, backgroundColor: 'rgba(148,163,184,0.25)', alignSelf: 'center' },
    sheetTitleBlock: { gap: 4 },
    sheetTitle: { fontSize: 20, lineHeight: 26, color: text.primary, fontFamily: 'Inter_700Bold', letterSpacing: -0.3 },
    sheetActions: { gap: 4, marginTop: -6 },
    seg: { flexDirection: 'row', gap: 8 },
    opt: { flex: 1, height: 48, borderRadius: radius.control, flexDirection: 'row', alignItems: 'center', justifyContent: 'center', gap: 8, backgroundColor: surface.subtle, borderWidth: 1, borderColor: border.hairline },
    optOn: { backgroundColor: accent.washStrong, borderColor: 'rgba(16,185,129,0.35)' },
    optText: { ...type.label, fontWeight: '600', color: text.primary, fontFamily: 'Inter_600SemiBold' },
    optTextOn: { color: accent.light },
    fields: { gap: 10 },
    field: { flexDirection: 'row', alignItems: 'center', gap: 10, minHeight: 52, borderRadius: radius.control, backgroundColor: surface.screen, borderWidth: 1, borderColor: border.hairline, paddingHorizontal: 16 },
    input: { flex: 1, fontSize: 16, color: text.primary, fontFamily: 'Inter_400Regular', paddingVertical: 12 },
    placeholder: { color: text.weekday },
    currency: { fontSize: 16, color: text.muted, fontFamily: moneyFont },
    matchList: { flexShrink: 1, maxHeight: 280 },
    matchRow: { flexDirection: 'row', alignItems: 'center', gap: 12, padding: 12, paddingHorizontal: 14, borderRadius: radius.panel, backgroundColor: surface.card, borderWidth: 1, borderColor: border.hairline },
    matchRowOn: { borderColor: 'rgba(16,185,129,0.35)', backgroundColor: 'rgba(16,185,129,0.06)' },
    check: { width: 24, height: 24, borderRadius: radius.checkbox, borderWidth: 1.5, borderColor: 'rgba(148,163,184,0.35)', alignItems: 'center', justifyContent: 'center' },
    checkOn: { backgroundColor: accent.base, borderColor: accent.base },
});
