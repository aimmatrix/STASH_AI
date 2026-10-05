// app/split-bill/create.tsx
//
// Create a split bill: title, total, currency, payee bank account, participants
// (manual amounts or even-split). On create, share the invite link.

import { Stack, useLocalSearchParams, useRouter } from 'expo-router';
import { ArrowLeft, Building2, Plus, Users } from 'lucide-react-native';
import { useEffect, useMemo, useState } from 'react';
import { ActivityIndicator, Alert, Keyboard, Platform, Share, StyleSheet, Switch, View } from 'react-native';
import { KeyboardSafeScroll } from '../../components/KeyboardSafeScroll';
import { Pressable } from '../../components/Pressable';
import { TextInput } from '../../components/TextInput';
import { Text } from '../../components/Text';
import { DeleteButton } from '../../components/ui/ActionButtons';
import { SafeAreaView } from 'react-native-safe-area-context';
import * as Clipboard from 'expo-clipboard';
import { Analytics } from '../../lib/analytics';
import { useEdgeFunctionError } from '../../hooks/useEdgeFunctionError';
import { buildShareMessage } from '../../lib/inviteLinks';
import { createSplitBill, type SplitBillDirection } from '../../lib/splitBill';
import { parseMoneyInput } from '../../lib/parseMoneyInput';
import { safeGoBack } from '../../lib/navigation';
import { supabase } from '../../lib/supabase';
import { FriendPicker } from '../../components/FriendPicker';
import { invokeAuthedFunction } from '../../lib/functionAuth';
import { useFriends } from '../../hooks/useFriends';
import { resolveDisplayName } from '../../lib/userDisplay';
import { fillTokens, translateUiString } from '../../lib/i18n/translationStore';
import { trackFriendsUsed } from '../../lib/friendsTracking';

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
    /** Marks the signed-in user's own row. Always present, always at index 0. */
    isSelf?: boolean;
    /** True when this amount was auto-filled (remaining balance). Cleared
     *  when the user types directly into the field. */
    autoFilled?: boolean;
    /** Set when this row came from the FriendPicker. We pre-link the row to
     *  the friend's profile so the notify-split-bill-invite edge function can
     *  push a notification to them after the bill is created. */
    friendUserId?: string;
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
    // `friendId`/`friendName` come from the Friends tab's "Split a bill" action,
    // which starts from a person rather than a receipt — they seed the second
    // participant row so the user doesn't re-pick someone they just chose.
    const {
        merchant: merchantParam,
        amount: amountParam,
        friendId: friendIdParam,
        friendName: friendNameParam,
    } = useLocalSearchParams<{
        merchant?: string;
        amount?: string;
        friendId?: string;
        friendName?: string;
    }>();
    const [title, setTitle] = useState(
        typeof merchantParam === 'string' ? merchantParam : '',
    );
    const [total, setTotal] = useState(
        typeof amountParam === 'string' ? amountParam : '',
    );
    const [currency, setCurrency] = useState('GBP');
    const [direction, setDirection] = useState<SplitBillDirection>('owed_to_me');
    const [payeeName, setPayeeName] = useState('');
    const [evenSplit, setEvenSplit] = useState(true);
    const [participants, setParticipants] = useState<ParticipantDraft[]>([
        { contactName: 'You', amount: '', isSelf: true },
        typeof friendNameParam === 'string' && friendNameParam.trim()
            ? {
                contactName: friendNameParam.trim(),
                amount: '',
                // Linking the row to the friend's profile is what lets the
                // notify-split-bill-invite edge function push to them.
                friendUserId: typeof friendIdParam === 'string' ? friendIdParam : undefined,
            }
            : { contactName: '', amount: '' },
    ]);

    // Direction toggles only affect the payee name; the locked "You" row at
    // index 0 stays so the user never has to re-type their share.
    useEffect(() => {
        setParticipants((prev) => {
            const hasSelf = prev.some((p) => p.isSelf);
            if (hasSelf) return prev;
            return [{ contactName: 'You', amount: '', isSelf: true }, ...prev];
        });
        if (direction === 'owed_to_me') {
            setPayeeName('');
        }
    }, [direction]);
    const [accounts, setAccounts] = useState<BankAccountOption[]>([]);
    const [payeeId, setPayeeId] = useState<string | null>(null);
    const [submitting, setSubmitting] = useState(false);
    const { data: friendsData } = useFriends();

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

    const totalNum = parseMoneyInput(total, currency) || 0;

    const computedParticipants = useMemo(() => {
        if (!evenSplit) return participants;
        if (totalNum <= 0 || participants.length === 0) return participants;
        // Distribute to the cent so the rows sum to the bill EXACTLY. A naive
        // each=total/n with toFixed(2) leaves a ±penny residue (e.g. £100/3 →
        // 33.33×3 = 99.99) that the create handler then rejects with "Amounts
        // don't match", blocking the feature's own output. Give the leftover
        // pennies to the first rows (organizer-first), matching computeSplit.
        const n = participants.length;
        const totalCents = Math.round(totalNum * 100);
        const baseCents = Math.floor(totalCents / n);
        const remainder = totalCents - baseCents * n; // 0..n-1 leftover pennies
        return participants.map((p, i) => ({
            ...p,
            amount: ((baseCents + (i < remainder ? 1 : 0)) / 100).toFixed(2),
        }));
    }, [evenSplit, totalNum, participants]);

    const namedParticipantCount = computedParticipants.filter((p) => p.contactName.trim()).length;
    const missingCreateRequirements = getMissingCreateRequirements(title, totalNum, namedParticipantCount);
    const isCreateBlocked = missingCreateRequirements.length > 0;
    const createButtonLabel = getCreateButtonLabel(missingCreateRequirements);
    const createHelperText = isCreateBlocked
        ? `${missingCreateRequirements.join(', ')} to create a split bill.`
        : null;

    const updateParticipant = (i: number, patch: Partial<ParticipantDraft>) => {
        setParticipants((prev) => {
            // Apply the patch. When the user types into an amount field, mark
            // that row as manually entered so subsequent autofill passes
            // don't overwrite it.
            const userTyped = patch.amount !== undefined;
            let next = prev.map((p, idx) =>
                idx === i
                    ? { ...p, ...patch, autoFilled: userTyped ? false : p.autoFilled }
                    : p,
            );

            if (evenSplit || totalNum <= 0 || !userTyped) return next;

            // Clear any existing autofill *after* the edited row so we
            // recompute fresh — we never touch rows before the edited row,
            // because the user expects values they entered to stay put.
            next = next.map((p, idx) =>
                idx > i && p.autoFilled
                    ? { ...p, amount: '', autoFilled: false }
                    : p,
            );

            const sumManual = next.reduce(
                (s, p) => s + (parseMoneyInput(p.amount, currency) || 0),
                0,
            );
            const remaining = totalNum - sumManual;
            if (remaining <= 0) return next;

            // Drop the remaining into the next blank row strictly *after* the
            // edited one. Backwards autofill would overwrite the locked "You"
            // row when the user enters a debtor amount first.
            const targetIdx = next.findIndex(
                (p, idx) => idx > i && !p.amount.trim(),
            );
            if (targetIdx === -1) return next;
            next[targetIdx] = { ...next[targetIdx], amount: remaining.toFixed(2), autoFilled: true };
            return next;
        });
    };

    const addParticipant = () => {
        setParticipants((prev) => {
            const next: ParticipantDraft[] = [...prev, { contactName: '', amount: '' }];
            // Adding a row must never touch the values that are already on
            // screen — the user just wants more space. We only fill the new
            // (last) row with whatever's left after the existing rows. If
            // the existing rows already cover the total, the new row stays
            // blank so the user can decide how to redistribute.
            if (!evenSplit && totalNum > 0) {
                const sumExisting = prev.reduce(
                    (s, p) => s + (parseMoneyInput(p.amount, currency) || 0),
                    0,
                );
                const remaining = totalNum - sumExisting;
                if (remaining > 0) {
                    next[next.length - 1] = { ...next[next.length - 1], amount: remaining.toFixed(2), autoFilled: true };
                }
            }
            return next;
        });
    };

    const removeParticipant = (i: number) => {
        if (participants.length <= 1) return;
        if (participants[i]?.isSelf) return;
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

            if (direction === 'i_owe_them' && !payeeName.trim()) {
                console.warn('[split-bill] bailout:', 'missing_payee');
                Keyboard.dismiss();
                Alert.alert('Missing payee', 'Tell us who paid (the person you owe).');
                return;
            }

            const cleanParts = computedParticipants
                .filter((p) => p.contactName.trim())
                .map((p) => ({
                    contactName: p.contactName.trim(),
                    amountOwed: parseMoneyInput(p.amount, currency) || 0,
                    isSelf: p.isSelf === true,
                    userId: p.friendUserId ?? null,
                }));

            if (cleanParts.length === 0) {
                console.warn('[split-bill] bailout:', 'no_participants');
                Keyboard.dismiss();
                Alert.alert('No participants', 'Add at least one person.');
                return;
            }
            if (cleanParts.filter((p) => p.isSelf).length !== 1) {
                console.warn('[split-bill] bailout:', 'self_row_missing');
                Keyboard.dismiss();
                Alert.alert('Your share missing', 'Keep the "You" row so we know your share.');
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
            if (__DEV__) console.log('[split-bill] create:start', { title: title.trim(), totalNum, participantCount: cleanParts.length });
            const result = await createSplitBill({
                title: title.trim(),
                totalAmount: totalNum,
                currency: currency.toUpperCase(),
                payeeBankAccountId: direction === 'i_owe_them' ? null : payeeId,
                participants: cleanParts,
                direction,
                payeeContactName: direction === 'i_owe_them' ? payeeName.trim() : undefined,
            });
            if (__DEV__) console.log('[split-bill] create:success', { billId: result.billId, inviteCode: result.inviteCode });
            Analytics.splitBillCreated({ participant_count: cleanParts.length, even_split: evenSplit, direction });

            // Fire push notifications to friend-participants (best-effort).
            // Only fires if at least one friend was added via the picker.
            if (cleanParts.some((p) => p.userId)) {
                void invokeAuthedFunction('notify-split-bill-invite', {
                    body: { bill_id: result.billId },
                }).catch(() => {});
            }

            const shareMessage = buildShareMessage({
                kind: 'split',
                code: result.inviteCode,
                title: title.trim(),
            });

            // React-Native-Web's Share is unreliable — on most desktop browsers
            // it either throws or returns a promise that never resolves. We
            // don't await Share at all on web; instead we copy the invite link
            // to clipboard and let the user paste it. On native, we still
            // race the share sheet against a 10s timeout so a wedged native
            // share sheet can't strand us on this screen indefinitely.
            if (Platform.OS === 'web') {
                try {
                    await Clipboard.setStringAsync(shareMessage);
                    Alert.alert('Bill created', 'Invite link copied to clipboard — paste it to your group chat.');
                } catch (clipErr) {
                    console.error('[split-bill] clipboard fallback failed:', clipErr);
                }
            } else {
                const shareRace = Promise.race([
                    Share.share({ message: shareMessage }),
                    new Promise<{ action: 'dismissedAction' }>((resolve) =>
                        setTimeout(() => resolve({ action: 'dismissedAction' }), 10_000),
                    ),
                ]);
                try { await shareRace; } catch (shareErr) {
                    console.error('[split-bill] share failed:', shareErr);
                }
            }

            trackFriendsUsed('split_bill_create', participants.filter((p) => !!p.friendUserId).length);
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
                <Pressable
                    onPress={() => safeGoBack('/split-bill')}
                    hitSlop={12}
                    accessibilityRole="button"
                    accessibilityLabel="Back"
                >
                    <ArrowLeft size={24} color={C.text} />
                </Pressable>
                <Text style={styles.headerTitle}>New split bill</Text>
                <View style={{ width: 24 }} />
            </View>

            <KeyboardSafeScroll contentContainerStyle={styles.body}>
                    <Text style={styles.label}>Who owes who?</Text>
                    <View style={styles.directionRow}>
                        <Pressable
                            style={[styles.directionBtn, direction === 'owed_to_me' && styles.directionBtnActive]}
                            onPress={() => setDirection('owed_to_me')}
                            accessibilityRole="button"
                            accessibilityLabel="They owe me"
                        >
                            <Text style={[styles.directionBtnText, direction === 'owed_to_me' && styles.directionBtnTextActive]}>They owe me</Text>
                            <Text style={[styles.directionBtnSub, direction === 'owed_to_me' && styles.directionBtnSubActive]}>I paid up-front</Text>
                        </Pressable>
                        <Pressable
                            style={[styles.directionBtn, direction === 'i_owe_them' && styles.directionBtnActive]}
                            onPress={() => setDirection('i_owe_them')}
                            accessibilityRole="button"
                            accessibilityLabel="I owe them"
                        >
                            <Text style={[styles.directionBtnText, direction === 'i_owe_them' && styles.directionBtnTextActive]}>I owe them</Text>
                            <Text style={[styles.directionBtnSub, direction === 'i_owe_them' && styles.directionBtnSubActive]}>They aren't on the app</Text>
                        </Pressable>
                    </View>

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
                        <Text style={styles.sectionTitle}>
                            {direction === 'i_owe_them' ? 'Who owes them' : 'Participants'}
                        </Text>
                    </View>
                    <Text style={styles.sectionHint}>
                        {direction !== 'i_owe_them'
                            ? 'Your row is locked as "You" — add the people who owe you their share.'
                            : payeeName.trim()
                              ? fillTokens(translateUiString('Your row is locked as "You" — add other friends who also owe {name}.'), { '{name}': payeeName.trim() })
                              : 'Your row is locked as "You" — add other friends who also owe this person.'}
                    </Text>

                    {/* Add friends with one tap. Toggled friends become participant rows
                        (linked to their user_id so they get a push notification on create). */}
                    <FriendPicker
                        collapsible
                        label="Add friends"
                        selectedUserIds={participants.map((p) => p.friendUserId).filter((id): id is string => !!id)}
                        onToggle={(uid) => {
                            setParticipants((prev) => {
                                const existingIdx = prev.findIndex((p) => p.friendUserId === uid);
                                if (existingIdx >= 0) {
                                    // Toggle off — remove the row.
                                    return prev.filter((_, i) => i !== existingIdx);
                                }
                                // Toggle on — auto-populate contact_name from the friend's
                                // best display name (nickname → full_name → username).
                                // user_id remains the authoritative link for the notify
                                // edge fn, so a future nickname change won't orphan the row.
                                const friend = friendsData.friends.find((f) => f.user_id === uid);
                                const resolved = friend ? resolveDisplayName(friend, '').trim() : '';
                                const label = resolved
                                    ? resolved
                                    : friend?.username
                                        ? `@${friend.username}`
                                        : 'Friend';
                                // Prefer reusing an empty manual row so the user doesn't
                                // have to clean up a stray blank field after tapping a
                                // friend. An "empty" row is one that isn't the locked
                                // "You" row, isn't already linked to a friend, and has
                                // no typed name.
                                const emptyIdx = prev.findIndex(
                                    (p) => !p.isSelf && !p.friendUserId && p.contactName.trim() === '',
                                );
                                if (emptyIdx >= 0) {
                                    return prev.map((p, i) =>
                                        i === emptyIdx
                                            ? { ...p, contactName: label, friendUserId: uid }
                                            : p,
                                    );
                                }
                                return [...prev, {
                                    contactName: label,
                                    amount: '',
                                    friendUserId: uid,
                                }];
                            });
                        }}
                        emptyHint="No friends yet — type names manually below, or tap Friends on your Dashboard to add some first."
                    />
                    {computedParticipants.map((p, i) => (
                        <View key={i} style={styles.participantRow}>
                            <TextInput
                                style={[styles.input, { flex: 2 }, p.isSelf && styles.lockedInput]}
                                // The locked self row stores 'You'; show it in the user's language.
                                value={p.isSelf ? translateUiString(p.contactName) : p.contactName}
                                onChangeText={(v) => updateParticipant(i, { contactName: v })}
                                placeholder="Name"
                                placeholderTextColor="#6B7280"
                                editable={!p.isSelf}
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
                            <DeleteButton
                                onPress={() => removeParticipant(i)}
                                disabled={p.isSelf}
                                variant="bare"
                                iconSize={18}
                                color={p.isSelf ? C.border : C.muted}
                                accessibilityLabel="Remove participant"
                            />
                        </View>
                    ))}
                    <Pressable style={styles.addBtn} onPress={addParticipant}>
                        <Plus size={16} color={C.emerald} />
                        <Text style={styles.addBtnText}>
                            {direction === 'i_owe_them' ? 'Add another debtor' : 'Add participant'}
                        </Text>
                    </Pressable>

                    {accounts.length > 0 && direction === 'owed_to_me' && (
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
            </KeyboardSafeScroll>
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
    directionRow: { flexDirection: 'row', gap: 8, marginTop: 4 },
    directionBtn: {
        flex: 1,
        backgroundColor: C.surface,
        borderRadius: 12,
        padding: 12,
        borderWidth: 1,
        borderColor: C.border,
        gap: 2,
    },
    directionBtnActive: {
        backgroundColor: '#10B98115',
        borderColor: C.emerald,
    },
    directionBtnText: { color: C.text, fontSize: 14, fontWeight: '600' },
    directionBtnTextActive: { color: C.emerald },
    directionBtnSub: { color: C.muted, fontSize: 11 },
    directionBtnSubActive: { color: '#6EE7B7' },
    sectionHint: { color: C.muted, fontSize: 12, lineHeight: 16, marginTop: 4, marginBottom: 4 },
    lockedInput: { opacity: 0.7, backgroundColor: C.surfaceAlt },
});
