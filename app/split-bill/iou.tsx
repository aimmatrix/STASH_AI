// app/split-bill/iou.tsx
//
// IOU quick-add — the 15-second path for "Dan owes me £20".
//
// Deliberately NOT a new data model. An IOU is the degenerate split bill (one
// counterparty, one amount), so this screen is a thin form over the SAME
// createSplitBill edge path (via lib/splitBill.createIouBill). The result shows
// up in the same list, opens the same detail screen, settles through the same
// sheet and appears in the same payment history as any other bill — including
// partial payments, for free.

import { Stack, useRouter } from 'expo-router';
import { ArrowLeft, Check, HandCoins } from 'lucide-react-native';
import { useMemo, useRef, useState } from 'react';
import { ActivityIndicator, Keyboard, StyleSheet, View } from 'react-native';
import { SafeAreaView, useSafeAreaInsets } from 'react-native-safe-area-context';
import { KeyboardSafeScroll } from '../../components/KeyboardSafeScroll';
import { Pressable } from '../../components/Pressable';
import { Text } from '../../components/Text';
import { TextInput } from '../../components/TextInput';
import { FriendPicker } from '../../components/FriendPicker';
import { useCurrency } from '../../context/CurrencyContext';
import { useFriends } from '../../hooks/useFriends';
import { useEdgeFunctionError } from '../../hooks/useEdgeFunctionError';
import { createIouBill, formatSplitAmountIsolated, type SplitBillDirection } from '../../lib/splitBill';
import { parseMoneyInput } from '../../lib/parseMoneyInput';
import { invokeAuthedFunction } from '../../lib/functionAuth';
import { safeGoBack } from '../../lib/navigation';
import { confirmAction } from '../../lib/webConfirm';
import { resolveDisplayName } from '../../lib/userDisplay';
import { track } from '../../lib/analytics';
import { translateUiString, fillTokens } from '../../lib/i18n/translationStore';
import { trackFriendsUsed } from '../../lib/friendsTracking';

const C = {
    bg: '#111827', surface: '#1F2937', border: '#374151',
    text: '#F9FAFB', muted: '#9CA3AF', emerald: '#10B981',
};

export default function IouQuickAddScreen() {
    const router = useRouter();
    const insets = useSafeAreaInsets();
    const { currencyCode } = useCurrency();
    const handleEdgeError = useEdgeFunctionError();
    const { data: friendData } = useFriends();
    const amountRef = useRef<TextInput>(null);

    const [direction, setDirection] = useState<SplitBillDirection>('owed_to_me');
    const [name, setName] = useState('');
    const [friendUserId, setFriendUserId] = useState<string | null>(null);
    const [amountText, setAmountText] = useState('');
    const [note, setNote] = useState('');
    const [submitting, setSubmitting] = useState(false);

    // parseMoneyInput, never parseFloat — a comma-decimal keyboard would
    // otherwise turn "12,50" into 12 (cents dropped) or 1250 (100x).
    const amount = useMemo(() => parseMoneyInput(amountText, currencyCode), [amountText, currencyCode]);
    const amountValid = Number.isFinite(amount) && amount > 0;
    const canSubmit = amountValid && name.trim().length > 0 && !submitting;

    const pickFriend = (userId: string) => {
        if (friendUserId === userId) {
            setFriendUserId(null);
            setName('');
            return;
        }
        const f = friendData.friends.find((x) => x.user_id === userId);
        setFriendUserId(userId);
        // Prefer nickname → full_name → username, same resolution the picker
        // itself renders, so the row the user tapped matches the name saved.
        setName(resolveDisplayName(f, f?.username ?? '').trim());
    };

    const submitIou = async () => {
        setSubmitting(true);
        try {
            const result = await createIouBill({
                friendName: name.trim(),
                // Only meaningful when the name still matches the picked friend
                // — a hand-edited name means the row is a plain contact again.
                friendUserId,
                amount,
                currency: currencyCode,
                direction,
                note: note.trim() || undefined,
            });
            track('iou_created', { direction, has_friend: !!friendUserId });
            trackFriendsUsed('split_bill_iou', friendUserId ? 1 : 0);
            // Same best-effort push + email create.tsx fires: without it a friend
            // logged as owing you never learns the IOU exists. Only the
            // owed_to_me shape needs it from here — a linked i_owe_them IOU is
            // mirrored into the friend's own account by splitbill-create, which
            // notifies them itself, and with no friend picked the payee is
            // off-app, so there is nobody to notify either way.
            if (friendUserId && direction === 'owed_to_me') {
                void invokeAuthedFunction('notify-split-bill-invite', {
                    body: { bill_id: result.billId },
                }).catch(() => {});
            }
            router.replace(`/split-bill/${result.billId}`);
        } catch (err) {
            handleEdgeError(err, { title: translateUiString('Could not save this IOU') });
        } finally {
            setSubmitting(false);
        }
    };

    const handleSave = () => {
        if (!canSubmit) return;
        Keyboard.dismiss();
        // A linked "I owe them" IOU is written into the FRIEND's account, and
        // from there only they can remove it — so this one shape asks first.
        // Every other shape stays a single tap.
        if (direction === 'i_owe_them' && friendUserId) {
            confirmAction(
                translateUiString('Record this IOU?'),
                fillTokens(
                    translateUiString(
                        '{name} will see this in their Stash account and can confirm when you pay. Only they can remove it.',
                    ),
                    { '{name}': name.trim() },
                ),
                [
                    { text: translateUiString('Cancel'), style: 'cancel' },
                    { text: translateUiString('Record IOU'), onPress: () => { void submitIou(); } },
                ],
            );
            return;
        }
        void submitIou();
    };

    const previewLine = amountValid
        ? fillTokens(
            translateUiString(
                direction === 'owed_to_me' ? '{who} will owe you {amount}' : "You'll owe {who} {amount}",
            ),
            {
                '{who}': name.trim() || translateUiString('They'),
                '{amount}': formatSplitAmountIsolated(amount, currencyCode),
            },
        )
        : null;

    return (
        <SafeAreaView style={styles.container} edges={['top']}>
            <Stack.Screen options={{ headerShown: false }} />
            <View style={styles.header}>
                {/* Every pushed screen needs its OWN back button. */}
                <Pressable
                    onPress={() => safeGoBack('/split-bill')}
                    hitSlop={12}
                    accessibilityRole="button"
                    accessibilityLabel={translateUiString('Back')}
                >
                    <ArrowLeft size={24} color={C.text} />
                </Pressable>
                <Text style={styles.headerTitle}>{translateUiString('Quick IOU')}</Text>
                <View style={{ width: 24 }} />
            </View>

            <KeyboardSafeScroll
                contentContainerStyle={styles.body}
                keyboardShouldPersistTaps="always"
            >
                <View style={styles.directionRow}>
                    <Pressable
                        style={[styles.directionBtn, direction === 'owed_to_me' && styles.directionBtnActive]}
                        onPress={() => setDirection('owed_to_me')}
                        accessibilityRole="button"
                        accessibilityLabel={translateUiString('They owe me')}
                    >
                        <Text style={[styles.directionBtnText, direction === 'owed_to_me' && styles.directionBtnTextActive]}>
                            {translateUiString('They owe me')}
                        </Text>
                    </Pressable>
                    <Pressable
                        style={[styles.directionBtn, direction === 'i_owe_them' && styles.directionBtnActive]}
                        onPress={() => setDirection('i_owe_them')}
                        accessibilityRole="button"
                        accessibilityLabel={translateUiString('I owe them')}
                    >
                        <Text style={[styles.directionBtnText, direction === 'i_owe_them' && styles.directionBtnTextActive]}>
                            {translateUiString('I owe them')}
                        </Text>
                    </Pressable>
                </View>

                <Text style={styles.label}>{translateUiString('Who?')}</Text>
                <TextInput
                    style={styles.input}
                    value={name}
                    onChangeText={(v) => { setName(v); setFriendUserId(null); }}
                    placeholder={translateUiString('Name')}
                    placeholderTextColor={C.muted}
                    autoCapitalize="words"
                    autoCorrect={false}
                    maxLength={60}
                    returnKeyType="next"
                    blurOnSubmit={false}
                    onSubmitEditing={() => amountRef.current?.focus()}
                />

                <FriendPicker
                    collapsible
                    defaultExpanded={false}
                    collapseOnSelect
                    selectedUserIds={friendUserId ? [friendUserId] : []}
                    onToggle={pickFriend}
                    label={translateUiString('Or pick a friend')}
                    emptyHint={translateUiString('No friends yet — just type a name above.')}
                />

                <Text style={styles.label}>{translateUiString('How much?')}</Text>
                <View style={styles.amountRow}>
                    <Text style={styles.currencyChip} translate={false}>{currencyCode}</Text>
                    <TextInput
                        ref={amountRef}
                        style={[styles.input, styles.amountInput]}
                        value={amountText}
                        onChangeText={setAmountText}
                        placeholder="0.00"
                        placeholderTextColor={C.muted}
                        keyboardType="decimal-pad"
                        inputMode="decimal"
                        returnKeyType="done"
                        blurOnSubmit
                        onSubmitEditing={() => Keyboard.dismiss()}
                        accessibilityLabel={translateUiString('How much?')}
                    />
                </View>

                <Text style={styles.label}>{translateUiString('What for? (optional)')}</Text>
                <TextInput
                    style={styles.input}
                    value={note}
                    onChangeText={setNote}
                    placeholder={translateUiString('Lunch, taxi, concert ticket…')}
                    placeholderTextColor={C.muted}
                    maxLength={80}
                    returnKeyType="done"
                    blurOnSubmit
                    onSubmitEditing={() => Keyboard.dismiss()}
                />

                {previewLine && (
                    <View style={styles.previewCard}>
                        <HandCoins size={16} color={C.emerald} />
                        {/* translate={false}: already localised + bidi-isolated. */}
                        <Text style={styles.previewText} translate={false}>{previewLine}</Text>
                    </View>
                )}
            </KeyboardSafeScroll>

            <View style={[styles.footer, { paddingBottom: Math.max(insets.bottom, 12) }]}>
                <Pressable
                    onPress={handleSave}
                    disabled={!canSubmit}
                    unstable_pressDelay={0}
                    style={[styles.cta, !canSubmit && styles.ctaDisabled]}
                    accessibilityRole="button"
                    accessibilityLabel={translateUiString('Save IOU')}
                >
                    {submitting
                        ? <ActivityIndicator color="#051310" />
                        : (
                            <>
                                <Check size={16} color="#051310" strokeWidth={2.5} />
                                <Text style={styles.ctaText}>{translateUiString('Save IOU')}</Text>
                            </>
                        )}
                </Pressable>
                <Text style={styles.ctaSub}>
                    {translateUiString('Saved as a one-person split bill, so you can settle it in parts and see the payment history.')}
                </Text>
            </View>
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
    body: { padding: 16, paddingBottom: 24, gap: 4 },
    label: { color: C.muted, fontSize: 12, marginTop: 16, marginBottom: 6 },
    input: {
        backgroundColor: C.surface, color: C.text, borderRadius: 10,
        paddingHorizontal: 12, paddingVertical: 12, fontSize: 16,
        borderWidth: 1, borderColor: C.border,
    },
    amountRow: { flexDirection: 'row', alignItems: 'center', gap: 8 },
    currencyChip: {
        color: C.muted, fontSize: 13, fontWeight: '700',
        paddingHorizontal: 12, paddingVertical: 13,
        backgroundColor: C.surface, borderRadius: 10, borderWidth: 1, borderColor: C.border,
    },
    amountInput: { flex: 1, fontSize: 20, fontWeight: '700' },
    directionRow: { flexDirection: 'row', gap: 8, marginTop: 4 },
    directionBtn: {
        flex: 1, alignItems: 'center', paddingVertical: 12, borderRadius: 12,
        backgroundColor: C.surface, borderWidth: 1.5, borderColor: C.border,
    },
    directionBtnActive: { borderColor: C.emerald, backgroundColor: 'rgba(16,185,129,0.10)' },
    directionBtnText: { color: C.text, fontSize: 14, fontWeight: '600' },
    directionBtnTextActive: { color: C.emerald },
    previewCard: {
        flexDirection: 'row', alignItems: 'center', gap: 10, marginTop: 20,
        backgroundColor: 'rgba(16,185,129,0.08)', borderRadius: 12, padding: 14,
        borderWidth: 1, borderColor: 'rgba(16,185,129,0.22)',
    },
    previewText: { color: C.text, fontSize: 14, fontWeight: '600', flex: 1 },
    footer: {
        paddingHorizontal: 16,
        paddingTop: 12,
        borderTopWidth: StyleSheet.hairlineWidth,
        borderTopColor: C.border,
        backgroundColor: C.bg,
    },
    cta: {
        flexDirection: 'row', alignItems: 'center', justifyContent: 'center', gap: 8,
        backgroundColor: C.emerald, paddingVertical: 15, borderRadius: 14,
    },
    ctaDisabled: { opacity: 0.5 },
    ctaText: { color: '#051310', fontSize: 15, fontWeight: '700' },
    ctaSub: { color: C.muted, fontSize: 11, textAlign: 'center', marginTop: 8, lineHeight: 16 },
});
