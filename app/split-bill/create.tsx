// app/split-bill/create.tsx
//
// Create a split bill: title, total, currency, payee bank account, participants
// (manual amounts or even-split). On create, share the invite link.

import { Stack, useLocalSearchParams, useRouter } from 'expo-router';
import { ArrowLeft, Building2, Plus, Trash2, Users } from 'lucide-react-native';
import { useEffect, useMemo, useState } from 'react';
import {
    ActivityIndicator,
    Alert,
    Keyboard,
    KeyboardAvoidingView,
    Platform,
    Pressable,
    ScrollView,
    Share,
    StyleSheet,
    Switch,
    Text,
    TextInput,
    View,
} from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { useEdgeFunctionError } from '../../hooks/useEdgeFunctionError';
import { buildShareMessage } from '../../lib/inviteLinks';
import { createSplitBill } from '../../lib/splitBill';
import { supabase } from '../../lib/supabase';

const C = {
    bg: '#111827', surface: '#1F2937', surfaceAlt: '#0B1220', border: '#374151',
    text: '#F9FAFB', muted: '#9CA3AF', emerald: '#10B981', rose: '#EF4444',
};

const getMissingCreateRequirements = (
    title: string,
    totalNum: number,
    namedParticipantCount: number,
) => {
    const missing: string[] = [];
    if (title.trim() === '') missing.push('add a bill name');
    if (totalNum <= 0) missing.push('set a total');
    if (namedParticipantCount === 0) missing.push('add at least one name');
    return missing;
};

const getCreateButtonLabel = (missing: string[]) => {
    if (missing.length === 0) return 'Create & share';
    if (missing.includes('add a bill name')) return 'Add a bill name';
    if (missing.includes('set a total')) return 'Set a total';
    return 'Add at least one name';
};

interface ParticipantDraft {
    contactName: string;
    amount: string;
}

interface BankAccountOption {
    id: string;
    label: string;
}

export default function CreateSplitBillScreen() {
    const router = useRouter();
    const handleEdgeError = useEdgeFunctionError();
    // Pre-fill from query params so callers (e.g. "Split this" buttons in
    // the activity feed or post-expense flow) can hand the user a started
    // form instead of a blank one.
    const { merchant: merchantParam, amount: amountParam } = useLocalSearchParams<{
        merchant?: string;
        amount?: string;
    }>();
    const [title, setTitle] = useState(
        typeof merchantParam === 'string' ? merchantParam : '',
    );
    const [total, setTotal] = useState(
        typeof amountParam === 'string' ? amountParam : '',
    );
    const [currency, setCurrency] = useState('GBP');
    const [evenSplit, setEvenSplit] = useState(true);
    const [participants, setParticipants] = useState<ParticipantDraft[]>([
        { contactName: '', amount: '' },
        { contactName: '', amount: '' },
    ]);
    const [accounts, setAccounts] = useState<BankAccountOption[]>([]);
    const [payeeId, setPayeeId] = useState<string | null>(null);
    const [submitting, setSubmitting] = useState(false);

    useEffect(() => {
        (async () => {
            const { data: { user } } = await supabase.auth.getUser();
            if (!user) return;
            const { data } = await supabase
                .from('bank_accounts')
                .select('id, account_name, currency')
                .eq('user_id', user.id)
                .order('created_at', { ascending: true });
            const opts = (data ?? []).map((a: any) => ({
                id: a.id,
                label: `${a.account_name ?? 'Account'} (${a.currency})`,
            }));
            setAccounts(opts);
            if (opts.length > 0) setPayeeId(opts[0].id);
        })();
    }, []);

    const totalNum = parseFloat(total) || 0;

    const computedParticipants = useMemo(() => {
        if (!evenSplit) return participants;
        if (totalNum <= 0 || participants.length === 0) return participants;
        const each = totalNum / participants.length;
        return participants.map((p) => ({ ...p, amount: each.toFixed(2) }));
    }, [evenSplit, totalNum, participants]);

    const namedParticipantCount = computedParticipants.filter((p) => p.contactName.trim()).length;
    const missingCreateRequirements = getMissingCreateRequirements(title, totalNum, namedParticipantCount);
    const isCreateBlocked = missingCreateRequirements.length > 0;
    const createButtonLabel = getCreateButtonLabel(missingCreateRequirements);
    const createHelperText = isCreateBlocked
        ? `${missingCreateRequirements.join(', ')} to create a split bill.`
        : null;

    const updateParticipant = (i: number, patch: Partial<ParticipantDraft>) => {
        setParticipants((prev) => prev.map((p, idx) => idx === i ? { ...p, ...patch } : p));
    };

    const addParticipant = () => {
        setParticipants((prev) => [...prev, { contactName: '', amount: '' }]);
    };

    const removeParticipant = (i: number) => {
        if (participants.length <= 1) return;
        setParticipants((prev) => prev.filter((_, idx) => idx !== i));
    };

    const handleCreate = async () => {
        try {
            if (!title.trim()) {
                console.warn('[split-bill] bailout:', 'missing_title');
                Keyboard.dismiss();
                Alert.alert('Missing title', 'Give the bill a name.');
                return;
            }
            if (totalNum <= 0) {
                console.warn('[split-bill] bailout:', 'invalid_total');
                Keyboard.dismiss();
                Alert.alert('Invalid total', 'Total must be greater than 0.');
                return;
            }

            const cleanParts = computedParticipants
                .filter((p) => p.contactName.trim())
                .map((p) => ({
                    contactName: p.contactName.trim(),
                    amountOwed: parseFloat(p.amount) || 0,
                }));

            if (cleanParts.length === 0) {
                console.warn('[split-bill] bailout:', 'no_participants');
                Keyboard.dismiss();
                Alert.alert('No participants', 'Add at least one person.');
                return;
            }
            if (cleanParts.some((p) => p.amountOwed <= 0)) {
                console.warn('[split-bill] bailout:', 'invalid_participant_amount');
                Keyboard.dismiss();
                Alert.alert('Invalid amount', 'Each participant must owe more than 0.');
                return;
            }

            const sum = cleanParts.reduce((s, p) => s + p.amountOwed, 0);
            if (Math.abs(sum - totalNum) > 0.01) {
                console.warn('[split-bill] bailout:', 'participant_total_mismatch');
                Keyboard.dismiss();
                Alert.alert(
                    'Amounts don\'t match',
                    `Participants total ${sum.toFixed(2)} but the bill is ${totalNum.toFixed(2)}.`,
                );
                return;
            }

            setSubmitting(true);
            const result = await createSplitBill({
                title: title.trim(),
                totalAmount: totalNum,
                currency: currency.toUpperCase(),
                payeeBankAccountId: payeeId,
                participants: cleanParts,
            });

            try {
                await Share.share({
                    message: buildShareMessage({
                        kind: 'split',
                        code: result.inviteCode,
                        title: title.trim(),
                    }),
                });
            } catch (shareErr) {
                console.error('[split-bill] share failed:', shareErr);
            }

            router.replace(`/split-bill/${result.billId}`);
        } catch (err) {
            console.error('[split-bill] create failed:', err);
            Keyboard.dismiss();
            handleEdgeError(err, { title: 'Could not create bill' });
        } finally {
            setSubmitting(false);
        }
    };

    return (
        <SafeAreaView style={styles.container} edges={['top']}>
            <Stack.Screen options={{ headerShown: false }} />
            <View style={styles.header}>
                <Pressable onPress={() => router.back()} hitSlop={12}>
                    <ArrowLeft size={24} color={C.text} />
                </Pressable>
                <Text style={styles.headerTitle}>New split bill</Text>
                <View style={{ width: 24 }} />
            </View>

            <KeyboardAvoidingView
                style={{ flex: 1 }}
                behavior={Platform.OS === 'ios' ? 'padding' : 'height'}
            >
                <ScrollView contentContainerStyle={styles.body} keyboardShouldPersistTaps="handled">
                    <Text style={styles.label}>Bill name</Text>
                    <TextInput
                        style={styles.input}
                        value={title}
                        onChangeText={setTitle}
                        placeholder="Dinner at Padella"
                        placeholderTextColor="#6B7280"
                        maxLength={80}
                    />

                    <View style={styles.row}>
                        <View style={{ flex: 2 }}>
                            <Text style={styles.label}>Total</Text>
                            <TextInput
                                style={styles.input}
                                value={total}
                                onChangeText={setTotal}
                                placeholder="0.00"
                                placeholderTextColor="#6B7280"
                                keyboardType="decimal-pad"
                            />
                        </View>
                        <View style={{ flex: 1 }}>
                            <Text style={styles.label}>Currency</Text>
                            <TextInput
                                style={styles.input}
                                value={currency}
                                onChangeText={(v) => setCurrency(v.toUpperCase().slice(0, 3))}
                                placeholder="GBP"
                                placeholderTextColor="#6B7280"
                                autoCapitalize="characters"
                                maxLength={3}
                            />
                        </View>
                    </View>

                    <View style={styles.evenRow}>
                        <Text style={styles.label}>Split evenly</Text>
                        <Switch
                            value={evenSplit}
                            onValueChange={setEvenSplit}
                            trackColor={{ true: C.emerald, false: C.border }}
                            thumbColor={C.text}
                        />
                    </View>

                    <View style={styles.sectionHeader}>
                        <Users size={16} color={C.emerald} />
                        <Text style={styles.sectionTitle}>Participants</Text>
                    </View>
                    {computedParticipants.map((p, i) => (
                        <View key={i} style={styles.participantRow}>
                            <TextInput
                                style={[styles.input, { flex: 2 }]}
                                value={p.contactName}
                                onChangeText={(v) => updateParticipant(i, { contactName: v })}
                                placeholder="Name"
                                placeholderTextColor="#6B7280"
                            />
                            <TextInput
                                style={[styles.input, { flex: 1 }]}
                                value={p.amount}
                                onChangeText={(v) => updateParticipant(i, { amount: v })}
                                placeholder="0.00"
                                placeholderTextColor="#6B7280"
                                keyboardType="decimal-pad"
                                editable={!evenSplit}
                            />
                            <Pressable onPress={() => removeParticipant(i)} hitSlop={8}>
                                <Trash2 size={18} color={C.muted} />
                            </Pressable>
                        </View>
                    ))}
                    <Pressable style={styles.addBtn} onPress={addParticipant}>
                        <Plus size={16} color={C.emerald} />
                        <Text style={styles.addBtnText}>Add participant</Text>
                    </Pressable>

                    {accounts.length > 0 && (
                        <>
                            <View style={styles.sectionHeader}>
                                <Building2 size={16} color={C.emerald} />
                                <Text style={styles.sectionTitle}>Receive payments to</Text>
                            </View>
                            {accounts.map((a) => (
                                <Pressable
                                    key={a.id}
                                    style={[styles.accountRow, payeeId === a.id && styles.accountRowSelected]}
                                    onPress={() => setPayeeId(a.id)}
                                >
                                    <Text style={styles.accountText}>{a.label}</Text>
                                </Pressable>
                            ))}
                            <Pressable
                                style={[styles.accountRow, payeeId === null && styles.accountRowSelected]}
                                onPress={() => setPayeeId(null)}
                            >
                                <Text style={styles.accountText}>Cash only — no bank payments</Text>
                            </Pressable>
                        </>
                    )}

                    <Pressable
                        style={[styles.submitBtn, (submitting || isCreateBlocked) && { opacity: 0.6 }]}
                        onPress={handleCreate}
                        disabled={submitting || isCreateBlocked}
                    >
                        {submitting ? (
                            <ActivityIndicator color={C.bg} />
                        ) : (
                            <Text style={styles.submitBtnText}>{createButtonLabel}</Text>
                        )}
                    </Pressable>
                    {createHelperText && <Text style={styles.submitHelper}>{createHelperText}</Text>}
                </ScrollView>
            </KeyboardAvoidingView>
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
    body: { padding: 16, gap: 12, paddingBottom: 64 },
    label: { color: C.text, fontSize: 13, fontWeight: '500', marginTop: 8 },
    input: {
        backgroundColor: C.surface, color: C.text, borderRadius: 10,
        paddingHorizontal: 12, paddingVertical: 12, fontSize: 15,
        borderWidth: 1, borderColor: C.border, marginTop: 4,
    },
    row: { flexDirection: 'row', gap: 12 },
    evenRow: {
        flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center',
        marginTop: 8, paddingHorizontal: 4,
    },
    sectionHeader: { flexDirection: 'row', alignItems: 'center', gap: 6, marginTop: 16 },
    sectionTitle: { color: C.text, fontSize: 14, fontWeight: '600' },
    participantRow: { flexDirection: 'row', alignItems: 'center', gap: 8 },
    addBtn: {
        flexDirection: 'row', alignItems: 'center', gap: 6, alignSelf: 'flex-start',
        paddingVertical: 8,
    },
    addBtnText: { color: C.emerald, fontSize: 13, fontWeight: '500' },
    accountRow: {
        backgroundColor: C.surface, borderRadius: 10, padding: 12,
        borderWidth: 1, borderColor: C.border,
    },
    accountRowSelected: { borderColor: C.emerald, backgroundColor: '#10B98115' },
    accountText: { color: C.text, fontSize: 14 },
    submitBtn: {
        backgroundColor: C.emerald, padding: 16, borderRadius: 12, alignItems: 'center',
        marginTop: 24,
    },
    submitBtnText: { color: C.bg, fontSize: 15, fontWeight: '700' },
    submitHelper: { color: C.muted, fontSize: 12, lineHeight: 18, textAlign: 'center', marginTop: -4 },
});
