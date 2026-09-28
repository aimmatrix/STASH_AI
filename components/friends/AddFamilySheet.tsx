/**
 * components/friends/AddFamilySheet.tsx
 *
 * "Add as family" — turn a friend into a family link without an invite code.
 * Opened imperatively from the friend action sheet, same ref convention as
 * ShareGoalSheet.
 *
 * Three inputs, two of them conditional:
 *   1. Relationship chips — who this person is to the viewer. A label only;
 *      parent_id/member_id on the link stay the money-role truth.
 *   2. "Who looks after the money?" — only for symmetric relationships
 *      (sibling / partner / other), where the label doesn't decide the role.
 *      Parent/guardian/grandparent put THEM on the parent side; child puts
 *      the viewer there.
 *   3. ONE monitoring switch whose meaning follows the derived role:
 *        they're the parent → my own consent ("they can set limits for me")
 *        I'm the parent    → a request ("ask to set limits for them")
 *      Consent can only ever be given by the member — the server enforces
 *      the same rule, this UI just never offers the wrong switch.
 *
 * Send → request_family_link RPC → fire the link_requested push → toast via
 * onResult. Error codes map to flow-specific toasts; `rpc_failed` reads as
 * "needs an app update" because the RPC not existing yet (pre-migration
 * backend) is the overwhelmingly likely cause.
 */

import { forwardRef, useCallback, useImperativeHandle, useMemo, useRef, useState } from 'react';
import { ActivityIndicator, StyleSheet, Switch, View } from 'react-native';
import BottomSheet, {
    BottomSheetBackdrop,
    type BottomSheetBackdropProps,
    BottomSheetScrollView,
} from '@gorhom/bottom-sheet';
import * as Haptics from 'expo-haptics';
import { Pressable } from '../Pressable';
import { Text } from '../Text';
import type { FriendRow as FriendRowData } from '../../hooks/useFriends';
import {
    counterpartIsParent,
    FAMILY_RELATIONSHIPS,
    type FamilyRelationship,
    notifyFamilyLinkEvent,
    requestFamilyLink,
    SYMMETRIC_RELATIONSHIPS,
} from '../../lib/family';
import { FriendAvatar } from './FriendAvatar';
import { F } from './friendsTokens';
import type { friendsAddFamilyCopy } from './friendsCopy';
import { trackFriendsUsed } from '../../lib/friendsTracking';

export interface AddFamilySheetRef {
    open: (friend: FriendRowData) => void;
    close: () => void;
}

type AddFamilyCopy = ReturnType<typeof friendsAddFamilyCopy>;

function friendName(f: FriendRowData): string {
    return f.nickname?.trim() || f.full_name || `@${f.username}`;
}

export const AddFamilySheet = forwardRef<
    AddFamilySheetRef,
    {
        copy: AddFamilyCopy;
        /** Toast relay — success and failure both end in a toast. */
        onResult: (message: string) => void;
        /** Fired after a successful request, for refetching pending state. */
        onSent?: () => void;
    }
>(function AddFamilySheet({ copy, onResult, onSent }, ref) {
    const sheetRef = useRef<BottomSheet>(null);
    const [friend, setFriend] = useState<FriendRowData | null>(null);
    const [relationship, setRelationship] = useState<FamilyRelationship | null>(null);
    const [theyManage, setTheyManage] = useState(false);
    const [monitoring, setMonitoring] = useState(false);
    const [sending, setSending] = useState(false);

    useImperativeHandle(ref, () => ({
        open: (next: FriendRowData) => {
            setFriend(next);
            setRelationship(null);
            setTheyManage(false);
            setMonitoring(false);
            setSending(false);
            sheetRef.current?.expand();
        },
        close: () => sheetRef.current?.close(),
    }));

    const snapPoints = useMemo(() => ['74%'], []);

    const renderBackdrop = useCallback(
        (props: BottomSheetBackdropProps) => (
            <BottomSheetBackdrop
                {...props}
                appearsOnIndex={0}
                disappearsOnIndex={-1}
                opacity={0.6}
                pressBehavior="close"
            />
        ),
        [],
    );

    // The derived money role. For symmetric labels the segmented control
    // decides; otherwise the label does. Pinned by __tests__/familyRequests.
    const theyAreParent = relationship !== null && counterpartIsParent(relationship, theyManage);
    const showMoneyRole = relationship !== null && SYMMETRIC_RELATIONSHIPS.has(relationship);

    const selectRelationship = useCallback((r: FamilyRelationship) => {
        void Haptics.selectionAsync().catch(() => { });
        setRelationship(r);
        // Re-derive the switch default rather than carrying a stale answer
        // across a role flip — "they can set limits for me" ON must never
        // silently become "ask to set limits for them" ON.
        setMonitoring(false);
    }, []);

    const handleSend = useCallback(async () => {
        const target = friend;
        if (!target || relationship === null || sending) return;
        setSending(true);
        const res = await requestFamilyLink({
            counterpartId: target.user_id,
            myRole: theyAreParent ? 'member' : 'parent',
            relationship,
            requestMonitoring: !theyAreParent && monitoring,
            consentMonitoring: theyAreParent && monitoring,
        });
        setSending(false);

        if (res.error || !res.link_id) {
            void Haptics.notificationAsync(Haptics.NotificationFeedbackType.Warning).catch(() => { });
            const msg = res.error === 'already_linked'
                ? copy.alreadyLinked
                : res.error === 'already_pending'
                    ? copy.alreadyPending
                    : res.error === 'not_friends'
                        ? copy.notFriends
                        : res.error === 'member_limit'
                            ? copy.memberLimit
                            : res.error === 'rpc_failed'
                                ? copy.needsUpdate
                                : copy.failed;
            sheetRef.current?.close();
            onResult(msg);
            return;
        }

        void Haptics.notificationAsync(Haptics.NotificationFeedbackType.Success).catch(() => { });
        notifyFamilyLinkEvent(res.link_id, 'link_requested');
        trackFriendsUsed('family_add', 1);
        sheetRef.current?.close();
        onResult(copy.sent(friendName(target)));
        onSent?.();
    }, [friend, relationship, sending, theyAreParent, monitoring, copy, onResult, onSent]);

    const canSend = friend !== null && relationship !== null && !sending;

    return (
        <BottomSheet
            ref={sheetRef}
            index={-1}
            snapPoints={snapPoints}
            enablePanDownToClose
            backdropComponent={renderBackdrop}
            handleIndicatorStyle={styles.handle}
            backgroundStyle={styles.background}
        >
            <BottomSheetScrollView
                contentContainerStyle={styles.body}
                keyboardShouldPersistTaps="handled"
            >
                {friend ? (
                    <View style={styles.header}>
                        <FriendAvatar
                            username={friend.username}
                            avatarUrl={friend.avatar_url}
                            size={46}
                        />
                        <View style={styles.headerText}>
                            <Text style={styles.headerName} numberOfLines={1} translate={false}>
                                {copy.title(friendName(friend))}
                            </Text>
                            <Text style={styles.headerSub} numberOfLines={2} translate={false}>
                                {copy.subtitle}
                            </Text>
                        </View>
                    </View>
                ) : null}

                <Text style={styles.fieldLabel} translate={false}>{copy.relationshipLabel}</Text>
                <View style={styles.chipWrap}>
                    {FAMILY_RELATIONSHIPS.map((r) => {
                        const selected = relationship === r;
                        return (
                            <Pressable
                                key={r}
                                onPress={() => selectRelationship(r)}
                                style={[styles.chip, selected && styles.chipSelected]}
                                accessibilityRole="button"
                                accessibilityState={{ selected }}
                                accessibilityLabel={copy.relationships[r]}
                                testID={`add-family-relationship-${r}`}
                            >
                                <Text
                                    style={[styles.chipText, selected && styles.chipTextSelected]}
                                    translate={false}
                                >
                                    {copy.relationships[r]}
                                </Text>
                            </Pressable>
                        );
                    })}
                </View>

                {showMoneyRole ? (
                    <>
                        <Text style={styles.fieldLabel} translate={false}>{copy.moneyRoleLabel}</Text>
                        <View style={styles.segmentWrap}>
                            {([{ them: false, label: copy.moneyRoleMe }, { them: true, label: copy.moneyRoleThem }] as const).map(
                                (opt) => {
                                    const selected = theyManage === opt.them;
                                    return (
                                        <Pressable
                                            key={String(opt.them)}
                                            onPress={() => {
                                                void Haptics.selectionAsync().catch(() => { });
                                                setTheyManage(opt.them);
                                                setMonitoring(false);
                                            }}
                                            style={[styles.segment, selected && styles.segmentSelected]}
                                            accessibilityRole="button"
                                            accessibilityState={{ selected }}
                                            testID={`add-family-money-role-${opt.them ? 'them' : 'me'}`}
                                        >
                                            <Text
                                                style={[styles.segmentText, selected && styles.segmentTextSelected]}
                                                translate={false}
                                            >
                                                {opt.label}
                                            </Text>
                                        </Pressable>
                                    );
                                },
                            )}
                        </View>
                    </>
                ) : null}

                {relationship !== null ? (
                    <View style={styles.switchRow}>
                        <View style={styles.switchText}>
                            <Text style={styles.switchLabel} translate={false}>
                                {theyAreParent ? copy.consentSwitch : copy.requestSwitch}
                            </Text>
                            <Text style={styles.switchHint} translate={false}>
                                {theyAreParent ? copy.consentHint : copy.requestHint}
                            </Text>
                        </View>
                        <Switch
                            value={monitoring}
                            onValueChange={(v) => {
                                void Haptics.selectionAsync().catch(() => { });
                                setMonitoring(v);
                            }}
                            trackColor={{ false: '#333333', true: F.accent }}
                            thumbColor={monitoring ? '#FFFFFF' : '#666666'}
                            accessibilityRole="switch"
                            accessibilityLabel={theyAreParent ? copy.consentSwitch : copy.requestSwitch}
                            testID="add-family-monitoring-switch"
                        />
                    </View>
                ) : null}

                <Pressable
                    onPress={handleSend}
                    disabled={!canSend}
                    style={[styles.sendBtn, !canSend && styles.sendBtnDisabled]}
                    accessibilityRole="button"
                    accessibilityLabel={copy.send}
                    testID="add-family-send"
                >
                    {sending ? (
                        <ActivityIndicator size="small" color={F.onAccent} />
                    ) : (
                        <Text style={styles.sendBtnText} translate={false}>{copy.send}</Text>
                    )}
                </Pressable>
            </BottomSheetScrollView>
        </BottomSheet>
    );
});

const styles = StyleSheet.create({
    handle: { backgroundColor: '#374151' },
    background: { backgroundColor: F.surface },
    body: {
        paddingHorizontal: 20,
        paddingBottom: 32,
        gap: 12,
    },
    header: {
        flexDirection: 'row',
        alignItems: 'center',
        gap: 12,
        marginBottom: 6,
    },
    headerText: { flex: 1, gap: 2 },
    headerName: {
        color: F.textPrimary,
        fontFamily: 'Inter_700Bold',
        fontSize: 16,
    },
    headerSub: {
        color: F.textSecondary,
        fontFamily: 'Inter_400Regular',
        fontSize: 12.5,
        lineHeight: 17,
    },
    fieldLabel: {
        color: F.textTertiary,
        fontFamily: 'Inter_700Bold',
        fontSize: 12,
        letterSpacing: 1.2,
        textTransform: 'uppercase',
        marginTop: 6,
    },
    chipWrap: {
        flexDirection: 'row',
        flexWrap: 'wrap',
        gap: 8,
    },
    chip: {
        paddingHorizontal: 14,
        paddingVertical: 9,
        borderRadius: 999,
        borderWidth: 1,
        borderColor: F.borderSubtle,
        backgroundColor: F.bg,
    },
    chipSelected: {
        borderColor: F.accent,
        backgroundColor: F.accentSoft,
    },
    chipText: {
        color: F.textSecondary,
        fontFamily: 'Inter_600SemiBold',
        fontSize: 13.5,
    },
    chipTextSelected: {
        color: F.accent,
    },
    segmentWrap: {
        flexDirection: 'row',
        gap: 8,
    },
    segment: {
        flex: 1,
        alignItems: 'center',
        paddingVertical: 10,
        borderRadius: 12,
        borderWidth: 1,
        borderColor: F.borderSubtle,
        backgroundColor: F.bg,
    },
    segmentSelected: {
        borderColor: F.accent,
        backgroundColor: F.accentSoft,
    },
    segmentText: {
        color: F.textSecondary,
        fontFamily: 'Inter_600SemiBold',
        fontSize: 13.5,
    },
    segmentTextSelected: {
        color: F.accent,
    },
    switchRow: {
        flexDirection: 'row',
        alignItems: 'center',
        gap: 12,
        marginTop: 6,
        padding: 14,
        borderRadius: 14,
        borderWidth: 1,
        borderColor: F.borderSubtle,
        backgroundColor: F.bg,
    },
    switchText: { flex: 1, gap: 3 },
    switchLabel: {
        color: F.textPrimary,
        fontFamily: 'Inter_600SemiBold',
        fontSize: 13.5,
        lineHeight: 18,
    },
    switchHint: {
        color: F.textTertiary,
        fontFamily: 'Inter_400Regular',
        fontSize: 12,
        lineHeight: 16,
    },
    sendBtn: {
        marginTop: 10,
        height: 50,
        borderRadius: 14,
        backgroundColor: F.accent,
        alignItems: 'center',
        justifyContent: 'center',
    },
    sendBtnDisabled: {
        opacity: 0.4,
    },
    sendBtnText: {
        color: F.onAccent,
        fontFamily: 'Inter_700Bold',
        fontSize: 15,
    },
});
