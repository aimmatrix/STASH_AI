import React, { useCallback, useState } from 'react';
import { ActivityIndicator, Alert, ScrollView, StyleSheet, View } from 'react-native';
import { Stack, useFocusEffect, useRouter, type Href } from 'expo-router';
import { SafeAreaView } from 'react-native-safe-area-context';
import { Text } from '../components/Text';
import { TextInput } from '../components/TextInput';
import { Pressable } from '../components/Pressable';
import { useAuth } from '../context/AuthContext';
import { useCurrency } from '../context/CurrencyContext';
import { formatMoneyAnyCurrency } from '../constants/Currencies';
import { fetchPlannedCashflows, savePlannedCashflow } from '../lib/plannedCashflowStore';
import { planDate, type PlannedCashflow } from '../lib/plannedCashflows';
import { supabase } from '../lib/supabase';
import { toRunwayDate } from '../lib/runway';

type Match = { id: string; amount: number; merchant: string; created_at: string };
const empty = { label: '', amount: '', due_date: '', direction: 'income' as 'income' | 'expense', source: 'student_finance' as PlannedCashflow['source'] };

export default function MoneyPlanScreen() {
    const { user } = useAuth();
    const { currencyCode } = useCurrency();
    const router = useRouter();
    const [rows, setRows] = useState<PlannedCashflow[]>([]);
    const [draft, setDraft] = useState(empty);
    const [editing, setEditing] = useState<string | undefined>();
    const [busy, setBusy] = useState(false);
    const [loading, setLoading] = useState(true);
    const [error, setError] = useState<string | null>(null);
    const [matching, setMatching] = useState<PlannedCashflow | null>(null);
    const [matches, setMatches] = useState<Match[]>([]);
    const load = useCallback(async () => {
        if (!user) return;
        setLoading(true);
        try { setRows(await fetchPlannedCashflows(user.id)); setError(null); }
        catch { setError('Your money plan could not be loaded. Try again before relying on the forecast.'); }
        finally { setLoading(false); }
    }, [user]);
    useFocusEffect(useCallback(() => { void load(); }, [load]));
    const money = (n: number) => formatMoneyAnyCurrency(n, currencyCode);
    const save = async () => {
        if (!user || busy) return;
        const amount = draft.amount.trim() ? Number(draft.amount) : null;
        if (!draft.label.trim() || !planDate(draft.due_date) || (amount != null && (!Number.isFinite(amount) || amount <= 0)) || (draft.direction === 'expense' && amount == null)) {
            Alert.alert('Check your payment', 'Add a name, a valid date in YYYY-MM-DD format and a positive amount. An income amount can be left blank until you know it.'); return;
        }
        setBusy(true);
        try {
            await savePlannedCashflow(user.id, { ...draft, id: editing, amount, currency_code: currencyCode, status: 'planned' });
            setDraft(empty); setEditing(undefined); await load();
        } catch { Alert.alert('Not saved', 'Your payment was not saved. Please try again.'); }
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
            setMatching(row);
        } catch { Alert.alert('Could not load transactions', 'Please try again.'); }
        finally { setBusy(false); }
    };
    const match = async (txn: Match) => {
        if (!matching || !user || busy) return;
        setBusy(true);
        try {
            await savePlannedCashflow(user.id, { ...matching, status: 'recorded', amount: Math.abs(Number(txn.amount)), transaction_id: txn.id });
            setMatching(null); await load();
        } catch { Alert.alert('Not matched', 'Please try again. Your balance has not been changed.'); }
        finally { setBusy(false); }
    };
    return <SafeAreaView style={styles.page}>
        <Stack.Screen options={{ headerShown: false }} />
        <ScrollView contentContainerStyle={styles.content} keyboardShouldPersistTaps="handled">
            <Pressable onPress={() => router.back()} accessibilityRole="button"><Text style={styles.link}>Back</Text></Pressable>
            <Text style={styles.title}>Your money dates</Text>
            <Text style={styles.body}>Plan loan payments, bursaries, family support and rent instalments using your own payment schedule. Add each instalment separately, including summer.</Text>
            <Text style={styles.body}>Your regular wages stay in your income settings. Plans never add money to your balance. Match a payment after you log or import it.</Text>
            <Pressable onPress={() => router.push('/student-support' as Href)} accessibilityRole="button"><Text style={styles.link}>Help with rent or a funding gap</Text></Pressable>
            {error && <View><Text style={styles.error}>{error}</Text><Pressable onPress={() => void load()} accessibilityRole="button"><Text style={styles.link}>Try again</Text></Pressable></View>}
            {loading && <ActivityIndicator color="#10b981" />}
            {rows.filter(r => r.currency_code === currencyCode).map(row => <View style={styles.card} key={row.id}>
                <Text style={styles.heading}>{row.label}</Text>
                <Text style={styles.body}>{row.due_date} · {row.amount == null ? 'Amount to confirm' : `${row.direction === 'income' ? '+' : '−'}${money(row.amount)}`} · {row.status === 'recorded' ? 'Matched to a transaction' : row.status}</Text>
                {row.status === 'planned' && <View style={styles.actions}>
                    <Pressable disabled={busy} onPress={() => { setEditing(row.id); setDraft({ label: row.label, amount: row.amount == null ? '' : String(row.amount), due_date: row.due_date, direction: row.direction, source: row.source }); }} accessibilityRole="button"><Text style={styles.link}>Edit</Text></Pressable>
                    <Pressable disabled={busy} onPress={() => void findMatch(row)} accessibilityRole="button"><Text style={styles.link}>Match payment</Text></Pressable>
                    <Pressable disabled={busy} onPress={async () => {
                        if (!user) return;
                        setBusy(true);
                        try { await savePlannedCashflow(user.id, { ...row, status: 'cancelled' }); await load(); }
                        catch { Alert.alert('Not removed', 'Try again.'); }
                        finally { setBusy(false); }
                    }} accessibilityRole="button"><Text style={styles.link}>Remove</Text></Pressable>
                </View>}
            </View>)}
            {matching && <View style={styles.card}>
                <Text style={styles.heading}>Match {matching.label}</Text>
                <Text style={styles.body}>Choose its existing transaction. This releases the reservation without recording the payment twice.</Text>
                {matches.length === 0 && <Text style={styles.body}>No matching transaction yet. Log or import the payment first, then return here.</Text>}
                {matches.map(t => <Pressable key={t.id} disabled={busy} onPress={() => void match(t)} accessibilityRole="button" style={styles.match}>
                    <Text style={styles.link}>{t.merchant} · {money(Math.abs(Number(t.amount)))} · {toRunwayDate(new Date(t.created_at))}</Text>
                </Pressable>)}
                <Pressable onPress={() => setMatching(null)} accessibilityRole="button"><Text style={styles.link}>Close matches</Text></Pressable>
            </View>}
            <View style={styles.card}>
                <Text style={styles.heading}>{editing ? 'Edit payment' : 'Add a payment'}</Text>
                <View style={styles.actions}>{(['income', 'expense'] as const).map(direction => <Pressable key={direction} accessibilityRole="button" accessibilityState={{ selected: draft.direction === direction }} onPress={() => setDraft({ ...draft, direction, source: direction === 'income' ? 'student_finance' : 'rent' })}>
                    <Text style={draft.direction === direction ? styles.link : styles.body}>{direction === 'income' ? 'Money coming in' : 'Rent or a bill'}</Text>
                </Pressable>)}</View>
                <Text style={styles.body}>Name</Text><TextInput accessibilityLabel="Payment name" style={styles.input} value={draft.label} onChangeText={label => setDraft({ ...draft, label })} placeholder="e.g. January maintenance payment" placeholderTextColor="#94a3b8" maxLength={120} />
                <Text style={styles.body}>Amount ({currencyCode}){draft.direction === 'income' ? ' — optional' : ''}</Text><TextInput accessibilityLabel="Payment amount" style={styles.input} value={draft.amount} onChangeText={amount => setDraft({ ...draft, amount })} keyboardType="decimal-pad" />
                <Text style={styles.body}>Date from your payment schedule (YYYY-MM-DD)</Text><TextInput accessibilityLabel="Payment date YYYY-MM-DD" style={styles.input} value={draft.due_date} onChangeText={due_date => setDraft({ ...draft, due_date })} placeholder="2027-01-11" placeholderTextColor="#94a3b8" autoCapitalize="none" maxLength={10} />
                <Pressable disabled={busy || loading || !!error} style={styles.button} onPress={() => void save()} accessibilityRole="button"><Text style={styles.buttonText}>{busy ? 'Saving…' : 'Save payment'}</Text></Pressable>
                {editing && <Pressable onPress={() => { setEditing(undefined); setDraft(empty); }} accessibilityRole="button"><Text style={styles.link}>Cancel edit</Text></Pressable>}
            </View>
        </ScrollView>
    </SafeAreaView>;
}
const styles = StyleSheet.create({
    page: { flex: 1, backgroundColor: '#0b1120' }, content: { padding: 20, gap: 18, paddingBottom: 48 },
    title: { color: '#f8fafc', fontSize: 28, fontWeight: '700' }, heading: { color: '#f8fafc', fontSize: 18, fontWeight: '600' },
    body: { color: '#cbd5e1', fontSize: 15, lineHeight: 22 }, link: { color: '#34d399', fontSize: 16, paddingVertical: 10 },
    error: { color: '#fbbf24' }, card: { padding: 16, borderRadius: 16, backgroundColor: '#111827', gap: 12 },
    actions: { flexDirection: 'row', flexWrap: 'wrap', gap: 18 }, input: { borderColor: '#475569', borderWidth: 1, borderRadius: 8, color: '#f8fafc', padding: 12, minHeight: 48 },
    button: { backgroundColor: '#10b981', borderRadius: 10, padding: 14 }, buttonText: { color: '#052e25', fontWeight: '700', textAlign: 'center' }, match: { borderBottomWidth: 1, borderBottomColor: '#334155' },
});
