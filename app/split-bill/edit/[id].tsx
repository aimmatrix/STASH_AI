// app/split-bill/edit/[id].tsx
//
// Edit an existing split bill: title, currency, total, and the participants
// (add, rename, change amount, remove). Mutations run through RLS — the
// creator policies live in 20260518010000_split_bill_participants_creator_mutations.sql.
//
// Constraints:
//   * Only the creator can land here (the [id] detail screen hides the
//     Pencil for non-creators). The screen re-checks on mount as a belt-
//     and-braces guard.
//   * If any participant has status='paid' we lock all amount edits — you
//     can still rename people or remove unpaid rows, but the total can't
//     shrink below the already-paid sum.

import { Stack, useLocalSearchParams, useRouter } from 'expo-router';
import { ArrowLeft, Link2, Plus, Users } from 'lucide-react-native';
import { useEffect, useMemo, useState } from 'react';
import { ActivityIndicator, Alert, Keyboard, StyleSheet, Switch, View } from 'react-native';
import { KeyboardSafeScroll } from '../../../components/KeyboardSafeScroll';
import { Pressable } from '../../../components/Pressable';
import { TextInput } from '../../../components/TextInput';
import { Text } from '../../../components/Text';
import { DeleteButton } from '../../../components/ui/ActionButtons';
import { SafeAreaView } from 'react-native-safe-area-context';
import { safeGoBack } from '../../../lib/navigation';
import { supabase } from '../../../lib/supabase';
import { SplitBillParticipant } from '../../../lib/splitBill';
import { parseMoneyInput } from '../../../lib/parseMoneyInput';
import { computeParticipantLocalAmounts } from '../../../lib/splitBillConversion';
import { FriendPicker } from '../../../components/FriendPicker';
import { useFriends } from '../../../hooks/useFriends';
import { resolveDisplayName } from '../../../lib/userDisplay';
import { invokeAuthedFunction } from '../../../lib/functionAuth';
import { trackFriendsUsed } from '../../../lib/friendsTracking';

const C = {
    bg: '#111827', surface: '#1F2937', surfaceAlt: '#0B1220', border: '#374151',
    text: '#F9FAFB', muted: '#9CA3AF', emerald: '#10B981', rose: '#EF4444', amber: '#F59E0B',
};

interface ParticipantDraft {
    /** id when row already exists; undefined for newly added rows. */
    id?: string;
    contactName: string;
    amount: string;
    /** Mirror of the server status so we can lock rows that have paid. */
    status: SplitBillParticipant['status'];
    /** Marks the signed-in user's own row. Locks the name. */
    isSelf?: boolean;
    /** True when this amount was filled by the auto-balance helper, not the user. */
    autoFilled?: boolean;
    /** Stable input key — id when present, otherwise a counter. */
    key: string;
    /** FX rate bill.currency → this participant's currency_code, locked at accept time (1 for pending/same-currency rows). */
    fxRateLocked: number;
    /** Linked account. Set from the FriendPicker for new rows, or loaded from
     *  the server row's user_id — linked people get the push + email and see
     *  the bill without typing the invite code. */
    friendUserId?: string | null;
}

export default function EditSplitBillScreen() {
    const router = useRouter();
    const { id } = useLocalSearchParams<{ id: string }>();

    const [loading, setLoading] = useState(true);
    const [saving, setSaving] = useState(false);
    const [notFound, setNotFound] = useState(false);
    const [title, setTitle] = useState('');
    const [total, setTotal] = useState('');
    const [currency, setCurrency] = useState('GBP');
    const [direction, setDirection] = useState<'owed_to_me' | 'i_owe_them'>('owed_to_me');
    const [payeeName, setPayeeName] = useState('');
    const [evenSplit, setEvenSplit] = useState(false);
    /** Everyone-picks bills: amounts are written by the server as people claim,
     *  so this screen only edits names/links and never amount_owed. */
    const [isSelfClaim, setIsSelfClaim] = useState(false);
    const { data: friendsData } = useFriends();
    const [participants, setParticipants] = useState<ParticipantDraft[]>([]);
    /** ids of rows that existed on load — used to compute deletes on save. */
    const [originalIds, setOriginalIds] = useState<string[]>([]);
    const [counter, setCounter] = useState(0);

    useEffect(() => {
        (async () => {
            if (!id) { setNotFound(true); setLoading(false); return; }
            const { data: { user } } = await supabase.auth.getUser();
            if (!user) { setNotFound(true); setLoading(false); return; }
            const { data: bill } = await supabase
                .from('split_bills')
                .select('id, creator_id, title, total_amount, currency, status, direction, payee_contact_name, claim_mode')
                .eq('id', id)
                .maybeSingle();
            if (!bill || bill.creator_id !== user.id) {
                setNotFound(true); setLoading(false); return;
            }
            const { data: parts } = await supabase
                .from('split_bill_participants')
                .select('id, contact_name, amount_owed, status, is_self, fx_rate_locked, user_id')
                .eq('split_bill_id', id)
                .order('created_at', { ascending: true });
            setTitle(bill.title);
            setTotal(String(bill.total_amount));
            setCurrency(bill.currency);
            setDirection((bill.direction as 'owed_to_me' | 'i_owe_them') ?? 'owed_to_me');
            setPayeeName(bill.payee_contact_name ?? '');
            setIsSelfClaim((bill as { claim_mode?: string }).claim_mode === 'self');
            const partRows = (parts ?? []).map((p: any) => ({
                id: p.id as string,
                contactName: p.contact_name as string,
                amount: String(p.amount_owed),
                status: p.status as SplitBillParticipant['status'],
                isSelf: p.is_self === true,
                key: p.id as string,
                fxRateLocked: Number.isFinite(Number(p.fx_rate_locked)) && Number(p.fx_rate_locked) > 0
                    ? Number(p.fx_rate_locked)
                    : 1,
                friendUserId: (p.user_id as string | null) ?? null,
            }));
            setParticipants(partRows);
            setOriginalIds(partRows.map((p) => p.id!));
            setLoading(false);
        })();
    }, [id]);

    const totalNum = parseMoneyInput(total, currency) || 0;
    const hasPaid = participants.some((p) => p.status === 'paid');
    const paidSum = useMemo(() => participants
        .filter((p) => p.status === 'paid')
        .reduce((s, p) => s + (parseMoneyInput(p.amount, currency) || 0), 0),
        [participants, currency]);

    const computed = useMemo(() => {
        if (!evenSplit) return participants;
        if (totalNum <= 0 || participants.length === 0) return participants;
        // Even-split applies only to unpaid rows; paid rows keep what they paid.
        const unpaid = participants.filter((p) => p.status !== 'paid');
        const remainder = Math.max(0, totalNum - paidSum);
        if (unpaid.length === 0) return participants;
        const each = remainder / unpaid.length;
        return participants.map((p) =>
            p.status === 'paid' ? p : { ...p, amount: each.toFixed(2) },
        );
    }, [evenSplit, totalNum, participants, paidSum]);

    const updateParticipant = (key: string, patch: Partial<ParticipantDraft>) => {
        setParticipants((prev) => {
            const userTyped = patch.amount !== undefined;
            const editedIdx = prev.findIndex((p) => p.key === key);
            let next = prev.map((p) =>
                p.key === key
                    ? { ...p, ...patch, autoFilled: userTyped ? false : p.autoFilled }
                    : p,
            );
            if (evenSplit || totalNum <= 0 || !userTyped || editedIdx === -1) return next;

            // Only touch autofilled rows AFTER the edited one. Values in rows
            // above stay put — the user expects what they typed to stick.
            next = next.map((p, idx) =>
                idx > editedIdx && p.autoFilled && p.status !== 'paid'
                    ? { ...p, amount: '', autoFilled: false }
                    : p,
            );

            const sumManual = next.reduce(
                (s, p) => s + (parseMoneyInput(p.amount, currency) || 0),
                0,
            );
            const remaining = totalNum - sumManual;
            if (remaining <= 0) return next;

            const targetIdx = next.findIndex(
                (p, idx) => idx > editedIdx && p.status !== 'paid' && !p.amount.trim(),
            );
            if (targetIdx === -1) return next;
            next[targetIdx] = { ...next[targetIdx], amount: remaining.toFixed(2), autoFilled: true };
            return next;
        });
    };

    const addParticipant = () => {
        setCounter((c) => c + 1);
        setParticipants((prev) => [...prev, {
            contactName: '',
            amount: '',
            status: 'pending',
            key: `new-${counter}`,
            fxRateLocked: 1,
        }]);
    };

    /** FriendPicker toggle: on → add a row pre-linked to the friend (reusing an
     *  empty manual row if there is one); off → remove that NEW row. Rows that
     *  already exist on the server are never unlinked from here — the trash
     *  icon removes them. */
    const toggleFriend = (uid: string) => {
        setParticipants((prev) => {
            const existingIdx = prev.findIndex((p) => p.friendUserId === uid);
            if (existingIdx >= 0) {
                if (prev[existingIdx].id) return prev;
                return prev.filter((_, i) => i !== existingIdx);
            }
            const friend = friendsData.friends.find((f) => f.user_id === uid);
            const resolved = friend ? resolveDisplayName(friend, '').trim() : '';
            const label = resolved || (friend?.username ? `@${friend.username}` : 'Friend');
            const emptyIdx = prev.findIndex(
                (p) => !p.id && !p.isSelf && !p.friendUserId && p.contactName.trim() === '',
            );
            if (emptyIdx >= 0) {
                return prev.map((p, i) => (i === emptyIdx ? { ...p, contactName: label, friendUserId: uid } : p));
            }
            setCounter((c) => c + 1);
            return [...prev, {
                contactName: label,
                amount: '',
                status: 'pending',
                key: `new-${counter}-${uid.slice(0, 8)}`,
                fxRateLocked: 1,
                friendUserId: uid,
            }];
        });
    };

    const removeParticipant = (key: string) => {
        const row = participants.find((p) => p.key === key);
        if (row?.status === 'paid') {
            Alert.alert('Can\'t remove', 'This person has already been marked paid — delete the bill if you need to start over.');
            return;
        }
        if (row?.isSelf) {
            Alert.alert('Can\'t remove', 'Your own row is locked. Change the amount instead.');
            return;
        }
        if (participants.length <= 1) return;
        setParticipants((prev) => prev.filter((p) => p.key !== key));
    };

    const handleSave = async () => {
        if (!id) return;
        if (!title.trim()) { Alert.alert('Missing title', 'Give the bill a name.'); return; }
        if (totalNum <= 0) { Alert.alert('Invalid total', 'Total must be greater than 0.'); return; }
        if (totalNum < paidSum - 0.01) {
            Alert.alert('Total too low', `Already-paid participants total ${paidSum.toFixed(2)}. Total can't be lower than that.`);
            return;
        }
        const clean = computed
            .map((p) => ({ ...p, contactName: p.contactName.trim(), amountNum: parseMoneyInput(p.amount, currency) || 0 }))
            .filter((p) => p.contactName || p.id); // keep server rows even if name temporarily empty
        if (clean.length === 0) { Alert.alert('No participants', 'Add at least one person.'); return; }
        if (clean.some((p) => !p.contactName)) { Alert.alert('Missing name', 'Every participant needs a name.'); return; }
        if (!isSelfClaim) {
            if (clean.some((p) => p.amountNum <= 0)) { Alert.alert('Invalid amount', 'Each participant must owe more than 0.'); return; }
            const sum = clean.reduce((s, p) => s + p.amountNum, 0);
            if (Math.abs(sum - totalNum) > 0.01) {
                Alert.alert('Amounts don\'t match', `Participants total ${sum.toFixed(2)} but the bill is ${totalNum.toFixed(2)}.`);
                return;
            }
        }

        if (direction === 'i_owe_them' && !payeeName.trim()) {
            Alert.alert('Missing payee', 'Tell us who paid (the person you owe).');
            return;
        }
        if (direction === 'i_owe_them' && clean.filter((p) => p.isSelf).length !== 1) {
            Alert.alert('Your share missing', 'Keep one "You" row so we know what you personally owe.');
            return;
        }

        setSaving(true);
        Keyboard.dismiss();

        // Hard 20s ceiling on the save chain so a stuck request can't strand
        // the user on the spinning "Save changes" button forever.
        const SAVE_TIMEOUT_MS = 20_000;
        const timeout = new Promise<never>((_, reject) =>
            setTimeout(() => reject(new Error('Save timed out — check your connection and try again.')), SAVE_TIMEOUT_MS),
        );

        const work = (async () => {
            const { error: billErr } = await supabase
                .from('split_bills')
                .update({
                    title: title.trim(),
                    total_amount: totalNum,
                    currency: currency.toUpperCase(),
                    payee_contact_name: direction === 'i_owe_them' ? payeeName.trim() : null,
                })
                .eq('id', id);
            if (billErr) throw billErr;

            const keptIds = new Set(clean.filter((p) => p.id).map((p) => p.id!));
            const toDelete = originalIds.filter((oid) => !keptIds.has(oid));

            if (toDelete.length > 0) {
                const { error: delErr } = await supabase
                    .from('split_bill_participants')
                    .delete()
                    .in('id', toDelete);
                if (delErr) throw delErr;
            }

            const billCurrency = currency.trim().toUpperCase();
            // New rows linked to a friend account — they get the push + email
            // after the save lands, and only they (not everyone already on
            // the bill again).
            const newLinkedIds: string[] = [];

            for (const p of clean) {
                const isSelfFinal = direction === 'i_owe_them' && p.isSelf === true;
                if (p.id) {
                    if (p.status === 'paid') continue;
                    if (isSelfClaim) {
                        // Everyone-picks: amount_owed belongs to the server
                        // (self-claim / finalize). Only the name is ours.
                        const { error: nameErr } = await supabase
                            .from('split_bill_participants')
                            .update({ contact_name: p.contactName })
                            .eq('id', p.id);
                        if (nameErr) throw nameErr;
                        continue;
                    }
                    // Keep amount_owed_local consistent with whatever FX rate is
                    // already locked for this participant (1 for pending/same-
                    // currency rows; their own accept-time rate otherwise) — see
                    // lib/splitBillConversion.ts and migration 20260522000000.
                    const { amountOwedLocal } = computeParticipantLocalAmounts(p.amountNum, p.fxRateLocked);
                    const { error: upErr } = await supabase
                        .from('split_bill_participants')
                        .update({
                            contact_name: p.contactName,
                            amount_owed: p.amountNum,
                            amount_owed_local: amountOwedLocal,
                            is_self: isSelfFinal,
                        })
                        .eq('id', p.id);
                    if (upErr) throw upErr;
                } else {
                    // New rows have no locked FX yet — seed at the bill currency,
                    // rate 1, exactly like splitbill-create. splitbill-respond
                    // re-locks these to the participant's own currency on accept.
                    const owed = isSelfClaim ? 0 : p.amountNum;
                    const { amountOwedLocal, fxRateLocked } = computeParticipantLocalAmounts(owed, 1, billCurrency);
                    const { data: insRow, error: insErr } = await supabase
                        .from('split_bill_participants')
                        .insert({
                            split_bill_id: id,
                            contact_name: p.contactName,
                            amount_owed: owed,
                            amount_owed_local: amountOwedLocal,
                            currency_code: billCurrency,
                            fx_rate_locked: fxRateLocked,
                            status: 'pending',
                            is_self: isSelfFinal,
                            // Same pre-link splitbill-create does for picker
                            // friends: the row is theirs the moment they open
                            // the app — no invite code needed.
                            user_id: p.friendUserId ?? null,
                        })
                        .select('id')
                        .single();
                    if (insErr) throw insErr;
                    if (p.friendUserId && insRow?.id) newLinkedIds.push(insRow.id);
                }
            }

            // Only the friends this edit added: the rest were counted at create.
            trackFriendsUsed('split_bill_edit', newLinkedIds.length);
            if (newLinkedIds.length > 0) {
                // Fire-and-forget, scoped to the people just added — the edge
                // function re-pushes everyone it is given, so never send it the
                // whole bill from here.
                void invokeAuthedFunction('notify-split-bill-invite', {
                    body: { bill_id: id, participant_ids: newLinkedIds },
                }).catch((e) => console.warn('[split-bill] notify after edit failed:', e));
            }
        })();

        try {
            await Promise.race([work, timeout]);
            router.replace(`/split-bill/${id}`);
        } catch (e: any) {
            console.error('[split-bill] edit failed:', e);
            Alert.alert('Could not save', e?.message ?? 'Try again in a moment.');
        } finally {
            setSaving(false);
        }
    };

    if (loading) {
        return (
            <SafeAreaView style={styles.container} edges={['top']}>
                <Stack.Screen options={{ headerShown: false }} />
                <View style={styles.center}><ActivityIndicator color={C.emerald} size="large" /></View>
            </SafeAreaView>
        );
    }
    if (notFound) {
        return (
            <SafeAreaView style={styles.container} edges={['top']}>
                <Stack.Screen options={{ headerShown: false }} />
                <View style={styles.center}>
                    <Text style={styles.notFound}>This bill can't be edited.</Text>
                    <Pressable onPress={() => router.replace('/split-bill')} style={styles.notFoundBtn}>
                        <Text style={styles.notFoundBtnText}>Back to bills</Text>
                    </Pressable>
                </View>
            </SafeAreaView>
        );
    }

    return (
        <SafeAreaView style={styles.container} edges={['top']}>
            <Stack.Screen options={{ headerShown: false }} />
            <View style={styles.header}>
                <Pressable
                    onPress={() => safeGoBack(id ? `/split-bill/${id}` : '/split-bill')}
                    hitSlop={12}
                    accessibilityRole="button"
                    accessibilityLabel="Back"
                >
                    <ArrowLeft size={24} color={C.text} />
                </Pressable>
                <Text style={styles.headerTitle}>Edit bill</Text>
                <View style={{ width: 24 }} />
            </View>

            <KeyboardSafeScroll contentContainerStyle={styles.body}>
                    {hasPaid && (
                        <View style={styles.notice}>
                            <Text style={styles.noticeText}>
                                Someone's already paid. You can rename anyone, add new participants, and remove unpaid rows — but paid rows are locked and the total can't go below {paidSum.toFixed(2)}.
                            </Text>
                        </View>
                    )}

                    {direction === 'i_owe_them' && (
                        <>
                            <Text style={styles.label}>Paid by</Text>
                            <TextInput
                                style={styles.input}
                                value={payeeName}
                                onChangeText={setPayeeName}
                                placeholder="Who fronted the cost? e.g. Ammad"
                                placeholderTextColor="#6B7280"
                                maxLength={60}
                            />
                        </>
                    )}

                    <Text style={styles.label}>{direction === 'i_owe_them' ? 'What was it for?' : 'Bill name'}</Text>
                    <TextInput
                        style={styles.input}
                        value={title}
                        onChangeText={setTitle}
                        placeholder={direction === 'i_owe_them' ? 'Flat iron dinner' : 'Dinner at Padella'}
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

                    {!isSelfClaim && (
                    <View style={styles.evenRow}>
                        <Text style={styles.label}>Re-split evenly among unpaid</Text>
                        <Switch
                            value={evenSplit}
                            onValueChange={setEvenSplit}
                            trackColor={{ true: C.emerald, false: C.border }}
                            thumbColor={C.text}
                        />
                    </View>
                    )}

                    <View style={styles.sectionHeader}>
                        <Users size={16} color={C.emerald} />
                        <Text style={styles.sectionTitle}>
                            {direction === 'i_owe_them' ? 'Who owes them' : 'Participants'}
                        </Text>
                    </View>
                    {isSelfClaim && (
                        <Text style={styles.hint}>
                            Everyone taps what they had, so amounts fill in on their own here.
                        </Text>
                    )}

                    {/* Friends first — a linked friend gets the push + email and
                        sees the bill without typing the code. */}
                    <FriendPicker
                        collapsible
                        defaultExpanded={false}
                        label="Add friends"
                        selectedUserIds={participants.map((p) => p.friendUserId).filter((u): u is string => !!u)}
                        disabledUserIds={participants.filter((p) => p.id && p.friendUserId).map((p) => p.friendUserId as string)}
                        disabledTag="Already added"
                        onToggle={toggleFriend}
                        emptyHint="No friends yet — type names below, or tap Friends on your Dashboard to add friends so they can join with one tap."
                    />
                    {computed.map((p) => {
                        const nameLocked = p.status === 'paid' || p.isSelf === true;
                        const removeDisabled = p.status === 'paid' || p.isSelf === true;
                        return (
                            <View key={p.key} style={styles.partRow}>
                                <View style={{ flex: 2 }}>
                                    <TextInput
                                        style={[styles.input, nameLocked && styles.locked]}
                                        value={p.contactName}
                                        onChangeText={(v) => updateParticipant(p.key, { contactName: v })}
                                        placeholder="Name"
                                        placeholderTextColor="#6B7280"
                                        editable={!nameLocked}
                                    />
                                    {p.friendUserId && !p.isSelf ? (
                                        <View style={styles.linkedTag}>
                                            <Link2 size={11} color={C.emerald} />
                                            <Text style={styles.linkedTagText}>Friend — gets a notification</Text>
                                        </View>
                                    ) : null}
                                </View>
                                {!isSelfClaim && (
                                    <TextInput
                                        style={[styles.input, { flex: 1 }, (p.status === 'paid' || evenSplit) && styles.locked]}
                                        value={p.amount}
                                        onChangeText={(v) => updateParticipant(p.key, { amount: v })}
                                        placeholder="0.00"
                                        placeholderTextColor="#6B7280"
                                        keyboardType="decimal-pad"
                                        editable={p.status !== 'paid' && !evenSplit}
                                    />
                                )}
                                <DeleteButton
                                    onPress={() => removeParticipant(p.key)}
                                    disabled={removeDisabled}
                                    variant="bare"
                                    iconSize={18}
                                    color={removeDisabled ? C.border : C.muted}
                                    accessibilityLabel="Remove participant"
                                />
                            </View>
                        );
                    })}
                    <Pressable style={styles.addBtn} onPress={addParticipant}>
                        <Plus size={16} color={C.emerald} />
                        <Text style={styles.addBtnText}>
                            {direction === 'i_owe_them' ? 'Add another debtor' : 'Add participant'}
                        </Text>
                    </Pressable>

                    <Pressable
                        style={[styles.submitBtn, saving && { opacity: 0.6 }]}
                        onPress={handleSave}
                        disabled={saving}
                    >
                        {saving ? <ActivityIndicator color={C.bg} /> : <Text style={styles.submitBtnText}>Save changes</Text>}
                    </Pressable>
            </KeyboardSafeScroll>
        </SafeAreaView>
    );
}

const styles = StyleSheet.create({
    container: { flex: 1, backgroundColor: C.bg },
    center: { flex: 1, alignItems: 'center', justifyContent: 'center', gap: 12 },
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
    locked: { opacity: 0.55, backgroundColor: C.surfaceAlt },
    row: { flexDirection: 'row', gap: 12 },
    evenRow: {
        flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center',
        marginTop: 8, paddingHorizontal: 4,
    },
    sectionHeader: { flexDirection: 'row', alignItems: 'center', gap: 6, marginTop: 16 },
    sectionTitle: { color: C.text, fontSize: 14, fontWeight: '600' },
    partRow: { flexDirection: 'row', alignItems: 'center', gap: 8 },
    addBtn: { flexDirection: 'row', alignItems: 'center', gap: 6, alignSelf: 'flex-start', paddingVertical: 8 },
    addBtnText: { color: C.emerald, fontSize: 13, fontWeight: '500' },
    hint: { color: C.muted, fontSize: 12, marginTop: 6 },
    linkedTag: { flexDirection: 'row', alignItems: 'center', gap: 4, marginTop: 4 },
    linkedTagText: { color: C.emerald, fontSize: 11, fontWeight: '500' },
    submitBtn: {
        backgroundColor: C.emerald, padding: 16, borderRadius: 12, alignItems: 'center',
        marginTop: 24,
    },
    submitBtnText: { color: C.bg, fontSize: 15, fontWeight: '700' },
    notice: {
        backgroundColor: 'rgba(245, 158, 11, 0.10)',
        borderColor: 'rgba(245, 158, 11, 0.35)',
        borderWidth: 1, borderRadius: 12, padding: 12, marginBottom: 4,
    },
    noticeText: { color: '#FDE68A', fontSize: 13, lineHeight: 18 },
    notFound: { color: C.text, fontSize: 16, fontWeight: '500' },
    notFoundBtn: { backgroundColor: C.emerald, paddingHorizontal: 20, paddingVertical: 12, borderRadius: 10 },
    notFoundBtnText: { color: C.bg, fontWeight: '700', fontSize: 14 },
});
