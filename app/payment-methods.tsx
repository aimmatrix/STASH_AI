// app/payment-methods.tsx — "How people pay you" manager (pushed route).
import { Stack } from 'expo-router';
import { ArrowLeft, Banknote, Link2, Plus } from 'lucide-react-native';
import { useCallback, useEffect, useState } from 'react';
import {
    ActivityIndicator,
    Alert,
    RefreshControl,
    StyleSheet,
    View,
} from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { KeyboardSafeScroll } from '../components/KeyboardSafeScroll';
import { Pressable } from '../components/Pressable';
import { Text } from '../components/Text';
import { DeleteButton } from '../components/ui/ActionButtons';
import { TextInput } from '../components/TextInput';
import { safeGoBack } from '../lib/navigation';
import { supabase } from '../lib/supabase';
import { countryByValue, COUNTRIES, CURRENCY_LIST } from '../constants/Currencies';
import { bankFieldsForCountry, validateBankFields, type SettleRail, type BankFieldKey } from '../lib/settleRails';
import { listPaymentHandles, upsertPaymentHandle, deletePaymentHandle, setPreferredPaymentHandle, type PaymentHandle } from '../lib/paymentHandles';
import { translateUiString, fillTokens } from '../lib/i18n/translationStore';

const C = { bg: '#111827', surface: '#1F2937', border: '#374151', text: '#F9FAFB', muted: '#9CA3AF', emerald: '#10B981', rose: '#EF4444' };
const LINK_KINDS: { kind: Exclude<SettleRail, 'bank'>; label: string; hint: string }[] = [
    { kind: 'paypal', label: 'PayPal.Me', hint: 'paypal.me/yourname → just "yourname"' },
    { kind: 'monzo', label: 'Monzo.me', hint: 'monzo.me/yourname → just "yourname"' },
    { kind: 'revolut', label: 'Revolut', hint: 'revolut.me/yourname → just "yourname"' },
    { kind: 'wise', label: 'Wise', hint: 'wise.com/pay/me/yourtag → "yourtag"' },
    { kind: 'cashapp', label: 'Cash App', hint: 'your $cashtag, e.g. "alexc"' },
];
type Draft =
    | { kind: Exclude<SettleRail, 'bank'>; label: string; handle: string; currencyCode: string }
    | { kind: 'bank'; label: string; bankCountry: string; bankFields: Partial<Record<BankFieldKey, string>>; currencyCode: string };

export default function PaymentMethodsScreen() {
    const [handles, setHandles] = useState<PaymentHandle[]>([]);
    const [loading, setLoading] = useState(true);
    const [defaultCountry, setDefaultCountry] = useState('GB');
    const [draft, setDraft] = useState<Draft | null>(null);
    const [saving, setSaving] = useState(false);
    const [settingDefaultId, setSettingDefaultId] = useState<string | null>(null);

    const load = useCallback(async () => {
        setLoading(true);
        try { setHandles(await listPaymentHandles()); } finally { setLoading(false); }
    }, []);

    // Pull-to-refresh reloads silently (no full-screen spinner swap mid-pull).
    const [refreshing, setRefreshing] = useState(false);
    const handleRefresh = useCallback(async () => {
        setRefreshing(true);
        try { setHandles(await listPaymentHandles()); } finally { setRefreshing(false); }
    }, []);

    useEffect(() => {
        void load();
        supabase.auth.getUser().then(async ({ data: { user } }) => {
            if (!user) return;
            const { data } = await supabase.from('profiles').select('region').eq('id', user.id).maybeSingle();
            const iso = countryByValue(data?.region ?? '')?.code;
            if (iso) setDefaultCountry(iso);
        });
    }, [load]);

    const startLink = (kind: Exclude<SettleRail, 'bank'>) => setDraft({ kind, label: '', handle: '', currencyCode: '' });
    const startBank = () => setDraft({ kind: 'bank', label: '', bankCountry: defaultCountry, bankFields: {}, currencyCode: '' });

    const save = useCallback(async () => {
        if (!draft) return;
        if (draft.kind === 'bank') {
            const errs = validateBankFields(draft.bankCountry, draft.bankFields);
            const firstErr = Object.values(errs)[0];
            if (firstErr) { Alert.alert('Check the details', firstErr); return; }
        } else if (!draft.handle.trim()) { Alert.alert('Missing handle', 'Enter your username for this app.'); return; }
        setSaving(true);
        try {
            await upsertPaymentHandle(draft.kind === 'bank'
                ? { kind: 'bank', label: draft.label.trim() || (countryByValue(draft.bankCountry)?.value ?? 'Bank account'),
                    handle: null, bankCountry: draft.bankCountry, bankFields: draft.bankFields, currencyCode: draft.currencyCode || null }
                : { kind: draft.kind, label: draft.label.trim() || LINK_KINDS.find((k) => k.kind === draft.kind)!.label,
                    handle: draft.handle.trim(), bankCountry: null, bankFields: null, currencyCode: draft.currencyCode || null });
            setDraft(null); await load();
        } catch (err) { Alert.alert('Could not save', err instanceof Error ? err.message : 'Try again.'); }
        finally { setSaving(false); }
    }, [draft, load]);

    const makePreferred = useCallback(async (h: PaymentHandle) => {
        setSettingDefaultId(h.id);
        try { await setPreferredPaymentHandle(h.id); await load(); }
        catch (err) { Alert.alert('Could not update', err instanceof Error ? err.message : 'Try again.'); }
        finally { setSettingDefaultId(null); }
    }, [load]);

    const remove = (h: PaymentHandle) => {
        Alert.alert('Remove this method?', `Friends will no longer see "${h.label ?? h.kind}".`, [
            { text: 'Cancel', style: 'cancel' },
            { text: 'Remove', style: 'destructive', onPress: async () => {
                try { await deletePaymentHandle(h.id); await load(); }
                catch (err) { Alert.alert('Could not remove', err instanceof Error ? err.message : 'Try again.'); } } },
        ]);
    };

    return (
        <SafeAreaView style={styles.container} edges={['top']}>
            <Stack.Screen options={{ headerShown: false }} />
            <View style={styles.header}>
                <Pressable onPress={() => safeGoBack('/(tabs)/profile')}
                    hitSlop={12} accessibilityRole="button" accessibilityLabel="Back">
                    <ArrowLeft size={24} color={C.text} />
                </Pressable>
                <Text style={styles.headerTitle}>How people pay you</Text>
                <View style={{ width: 24 }} />
            </View>
            <KeyboardSafeScroll
                contentContainerStyle={styles.body}
                refreshControl={
                    <RefreshControl refreshing={refreshing} onRefresh={handleRefresh} tintColor={C.emerald} colors={[C.emerald]} />
                }
            >
                <Text style={styles.intro}>Save the ways your friends can pay you back. We never move money — these just pre-fill the right app when someone settles a split bill.</Text>
                <Text style={styles.subIntro}>Your preferred one shows first when a friend settles up.</Text>
                {loading ? <ActivityIndicator color={C.emerald} style={{ marginTop: 24 }} /> : (handles.length === 0 ? (
                    <Text style={styles.emptyState}>Add a link or bank details so friends can pay you in one tap.</Text>
                ) : handles.map((h) => (
                    <View key={h.id} style={styles.savedRow}>
                        {h.kind === 'bank' ? <Banknote size={18} color={C.emerald} /> : <Link2 size={18} color={C.emerald} />}
                        <View style={{ flex: 1 }}>
                            <View style={styles.savedLabelRow}>
                                <Text style={styles.savedLabel} translate={false}>{h.label ?? h.kind}</Text>
                                {h.is_default && (
                                    <View style={styles.preferredPill}>
                                        <Text style={styles.preferredPillText}>Preferred</Text>
                                    </View>
                                )}
                            </View>
                            <Text style={styles.savedSub} translate={false}>
                                {h.kind === 'bank' ? `${countryByValue(h.bank_country ?? '')?.value ?? h.bank_country} bank transfer` : `${h.kind} · ${h.handle}`}
                                {h.currency_code ? ` · ${h.currency_code}` : ''}
                            </Text>
                            {!h.is_default && (
                                <Pressable
                                    onPress={() => makePreferred(h)}
                                    disabled={settingDefaultId === h.id}
                                    hitSlop={8}
                                    accessibilityRole="button"
                                    accessibilityLabel={translateUiString('Make {label} preferred').replace('{label}', h.label ?? h.kind)}
                                >
                                    {settingDefaultId === h.id ? (
                                        <ActivityIndicator color={C.emerald} size="small" style={styles.makePreferredSpinner} />
                                    ) : (
                                        <Text style={styles.makePreferredText}>Make preferred</Text>
                                    )}
                                </Pressable>
                            )}
                        </View>
                        <DeleteButton
                            onPress={() => remove(h)}
                            variant="bare"
                            iconSize={18}
                            accessibilityLabel={`Remove ${h.label ?? h.kind}`}
                        />
                    </View>
                )))}
                {!draft && (
                    <View style={styles.addBlock}>
                        <Text style={styles.addTitle}>Add a method</Text>
                        <View style={styles.kindGrid}>
                            {LINK_KINDS.map((k) => (
                                <Pressable key={k.kind} onPress={() => startLink(k.kind)} style={styles.kindChip} accessibilityRole="button" accessibilityLabel={`Add ${k.label}`}>
                                    <Link2 size={14} color={C.emerald} /><Text style={styles.kindChipText}>{k.label}</Text>
                                </Pressable>
                            ))}
                            <Pressable onPress={startBank} style={styles.kindChip} accessibilityRole="button" accessibilityLabel="Add bank transfer">
                                <Banknote size={14} color={C.emerald} /><Text style={styles.kindChipText}>Bank transfer</Text>
                            </Pressable>
                        </View>
                    </View>
                )}
                {draft && (
                    <View style={styles.form}>
                        <Text style={styles.formTitle}>{draft.kind === 'bank' ? 'Bank transfer' : LINK_KINDS.find((k) => k.kind === draft.kind)!.label}</Text>
                        <Text style={styles.label}>Label (optional)</Text>
                        <TextInput value={draft.label} onChangeText={(t) => setDraft({ ...draft, label: t })} placeholder="e.g. UK current account" placeholderTextColor="#6B7280" style={styles.input} />
                        {draft.kind !== 'bank' ? (
                            <>
                                <Text style={styles.label} translate={false}>{fillTokens(translateUiString('Your {service} username'), { '{service}': LINK_KINDS.find((k) => k.kind === draft.kind)!.label })}</Text>
                                <TextInput value={draft.handle} onChangeText={(t) => setDraft({ ...draft, handle: t })} placeholder={LINK_KINDS.find((k) => k.kind === draft.kind)!.hint} placeholderTextColor="#6B7280" autoCapitalize="none" autoCorrect={false} style={styles.input} />
                            </>
                        ) : (
                            <>
                                <Text style={styles.label}>Country</Text>
                                <View style={styles.countryRow}>
                                    {/* CA has no bank-field template yet (falls back to IBAN, which rejects
                                        valid Canadian accounts), so hide it from the bank form for now —
                                        Canadian users can still settle via the link rails (PayPal/Wise/etc.).
                                        Follow-up: add a proper CA template (institution/transit/account). */}
                                    {COUNTRIES.filter((c) => c.code !== 'CA').map((c) => (
                                        <Pressable key={c.code} onPress={() => setDraft({ ...draft, bankCountry: c.code, bankFields: {}, currencyCode: draft.currencyCode || c.currency.code })}
                                            style={[styles.countryChip, draft.bankCountry === c.code && styles.countryChipActive]}
                                            accessibilityRole="button" accessibilityState={{ selected: draft.bankCountry === c.code }}>
                                            <Text style={[styles.countryChipText, draft.bankCountry === c.code && styles.countryChipTextActive]}>{c.label}</Text>
                                        </Pressable>
                                    ))}
                                </View>
                                {bankFieldsForCountry(draft.bankCountry).map((spec) => (
                                    <View key={spec.key}>
                                        <Text style={styles.label}>{spec.label}</Text>
                                        <TextInput value={draft.bankFields[spec.key] ?? ''} onChangeText={(t) => setDraft({ ...draft, bankFields: { ...draft.bankFields, [spec.key]: t } })}
                                            placeholder={spec.placeholder} placeholderTextColor="#6B7280" keyboardType={spec.keyboardType}
                                            autoCapitalize={spec.key === 'iban' || spec.key === 'bic' ? 'characters' : 'words'} autoCorrect={false} style={styles.input} />
                                    </View>
                                ))}
                            </>
                        )}
                        <Text style={styles.label}>Currency (optional)</Text>
                        <View style={styles.currencyRow}>
                            {CURRENCY_LIST.map((cur) => (
                                <Pressable key={cur.code}
                                    onPress={() => setDraft({ ...draft, currencyCode: draft.currencyCode === cur.code ? '' : cur.code })}
                                    style={[styles.currencyChip, draft.currencyCode === cur.code && styles.currencyChipActive]}
                                    accessibilityRole="button" accessibilityState={{ selected: draft.currencyCode === cur.code }}>
                                    <Text style={[styles.currencyChipText, draft.currencyCode === cur.code && styles.currencyChipTextActive]}>{cur.code}</Text>
                                </Pressable>
                            ))}
                        </View>
                        <View style={styles.formActions}>
                            <Pressable onPress={() => setDraft(null)} style={styles.cancelBtn} accessibilityRole="button" accessibilityLabel="Cancel"><Text style={styles.cancelText}>Cancel</Text></Pressable>
                            <Pressable onPress={save} disabled={saving} style={[styles.saveBtn, saving && { opacity: 0.6 }]} accessibilityRole="button" accessibilityLabel="Save method">
                                {saving ? <ActivityIndicator color="#051310" /> : <><Plus size={16} color="#051310" /><Text style={styles.saveText}>Save method</Text></>}
                            </Pressable>
                        </View>
                    </View>
                )}
            </KeyboardSafeScroll>
        </SafeAreaView>
    );
}

const styles = StyleSheet.create({
    container: { flex: 1, backgroundColor: C.bg },
    header: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', paddingHorizontal: 16, paddingVertical: 12, gap: 12, borderBottomWidth: StyleSheet.hairlineWidth, borderBottomColor: C.border },
    headerTitle: { color: C.text, fontSize: 17, fontWeight: '600', flex: 1 },
    body: { padding: 16, gap: 12, paddingBottom: 48 },
    intro: { color: C.muted, fontSize: 13, lineHeight: 19 },
    subIntro: { color: C.muted, fontSize: 12, lineHeight: 17, marginTop: -4 },
    emptyState: { color: C.muted, fontSize: 13, lineHeight: 19, marginTop: 24, textAlign: 'center' },
    savedRow: { flexDirection: 'row', alignItems: 'center', gap: 12, backgroundColor: C.surface, borderRadius: 12, padding: 14, borderWidth: 1, borderColor: C.border },
    savedLabelRow: { flexDirection: 'row', alignItems: 'center', gap: 8 },
    savedLabel: { color: C.text, fontSize: 15, fontWeight: '600' },
    savedSub: { color: C.muted, fontSize: 12, marginTop: 2 },
    preferredPill: { backgroundColor: 'rgba(16,185,129,0.15)', borderRadius: 999, paddingHorizontal: 8, paddingVertical: 2 },
    preferredPillText: { color: C.emerald, fontSize: 10, fontWeight: '800', letterSpacing: 0.3 },
    makePreferredText: { color: C.emerald, fontSize: 12, fontWeight: '600', marginTop: 6 },
    makePreferredSpinner: { alignSelf: 'flex-start', marginTop: 6 },
    addBlock: { marginTop: 8, gap: 10 },
    addTitle: { color: C.muted, fontSize: 12, textTransform: 'uppercase', letterSpacing: 0.5 },
    kindGrid: { flexDirection: 'row', flexWrap: 'wrap', gap: 8 },
    kindChip: { flexDirection: 'row', alignItems: 'center', gap: 6, paddingHorizontal: 12, paddingVertical: 10, borderRadius: 999, borderWidth: 1, borderColor: C.border, backgroundColor: C.surface },
    kindChipText: { color: C.text, fontSize: 13, fontWeight: '500' },
    form: { backgroundColor: C.surface, borderRadius: 14, padding: 16, borderWidth: 1, borderColor: C.border, gap: 8, marginTop: 8 },
    formTitle: { color: C.text, fontSize: 16, fontWeight: '700', marginBottom: 4 },
    label: { color: C.text, fontSize: 13, fontWeight: '700', marginTop: 6 },
    input: { backgroundColor: C.bg, borderRadius: 12, borderWidth: 1, borderColor: C.border, paddingHorizontal: 14, paddingVertical: 13, fontSize: 15, color: C.text },
    countryRow: { flexDirection: 'row', flexWrap: 'wrap', gap: 6 },
    countryChip: { paddingHorizontal: 10, paddingVertical: 8, borderRadius: 999, borderWidth: 1, borderColor: C.border, backgroundColor: C.bg },
    countryChipActive: { borderColor: C.emerald, backgroundColor: 'rgba(16,185,129,0.12)' },
    countryChipText: { color: C.muted, fontSize: 12 },
    countryChipTextActive: { color: C.emerald, fontWeight: '700' },
    currencyRow: { flexDirection: 'row', flexWrap: 'wrap', gap: 6 },
    currencyChip: { paddingHorizontal: 10, paddingVertical: 8, borderRadius: 999, borderWidth: 1, borderColor: C.border, backgroundColor: C.bg },
    currencyChipActive: { borderColor: C.emerald, backgroundColor: 'rgba(16,185,129,0.12)' },
    currencyChipText: { color: C.muted, fontSize: 12 },
    currencyChipTextActive: { color: C.emerald, fontWeight: '700' },
    formActions: { flexDirection: 'row', gap: 8, marginTop: 12 },
    cancelBtn: { flex: 1, alignItems: 'center', justifyContent: 'center', paddingVertical: 13, borderRadius: 12, borderWidth: 1, borderColor: C.border },
    cancelText: { color: C.text, fontSize: 14, fontWeight: '600' },
    saveBtn: { flex: 2, flexDirection: 'row', alignItems: 'center', justifyContent: 'center', gap: 6, paddingVertical: 13, borderRadius: 12, backgroundColor: C.emerald },
    saveText: { color: '#051310', fontSize: 14, fontWeight: '800' },
});
