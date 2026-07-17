// Bottom sheet listing every member of a group goal — tapped from the header
// avatar stack. Marks the creator (crown) and the caller ("You"), shows Pro
// badges, and uses real profile photos when available (initials otherwise).
import { Image, Modal, ScrollView, StyleSheet, View } from 'react-native';
import { Pressable } from '../Pressable';
import { Crown, UserPlus, X } from 'lucide-react-native';
import { Text } from '../Text';
import { ProBadge } from '../ProBadge';
import { VerifiedBadge } from '../VerifiedBadge';
import { C } from './chatTokens';
import { avatarColor, avatarInitial } from '../../lib/avatarColor';

/** Caller's friend relationship to a member, used to decide the row action.
 *  'self'/'loading'/'friends' show nothing; 'none' shows Add; 'pending' shows a label. */
export type MemberFriendStatus = 'self' | 'loading' | 'none' | 'pending' | 'friends';

export interface MemberRow {
    id: string;
    name: string;
    avatarUrl?: string | null;
    isCreator: boolean;
    isPro?: boolean | null;
    isVerified?: boolean | null;
    isYou: boolean;
    /** @username — needed to send a friend request from here. */
    username?: string | null;
    /** Caller's relationship to this member (drives the Add button). */
    friendStatus?: MemberFriendStatus;
}

export function MembersSheet({
    visible,
    onClose,
    members,
    onAddFriend,
}: {
    visible: boolean;
    onClose: () => void;
    members: MemberRow[];
    /** Send a friend request to a non-friend member. */
    onAddFriend?: (userId: string, username: string) => void;
}) {
    return (
        <Modal visible={visible} transparent animationType="slide" onRequestClose={onClose}>
            <Pressable style={() => styles.backdrop} /* no press-dim: this is a modal backdrop/scrim, dimming it on tap looks wrong */ onPress={onClose} testID="members-sheet-backdrop">
                {/* Inner press is swallowed so taps on the sheet don't dismiss it. */}
                <Pressable style={styles.sheet} onPress={() => {}} testID="members-sheet">
                    <View style={styles.handle} />
                    <View style={styles.headerRow}>
                        <Text style={styles.title}>
                            Members{members.length ? ` · ${members.length}` : ''}
                        </Text>
                        <Pressable onPress={onClose} hitSlop={10} accessibilityRole="button" accessibilityLabel="Close">
                            <X size={22} color={C.muted} />
                        </Pressable>
                    </View>

                    <ScrollView style={{ maxHeight: 440 }} contentContainerStyle={{ paddingBottom: 8 }}>
                        {members.map((m) => (
                            <View key={m.id} style={styles.row} testID="member-row">
                                {m.avatarUrl ? (
                                    <Image
                                        source={{ uri: m.avatarUrl }}
                                        style={styles.avatar}
                                        accessibilityIgnoresInvertColors
                                    />
                                ) : (
                                    <View style={[styles.avatar, styles.avatarFallback, { backgroundColor: avatarColor(m.id) }]}>
                                        <Text style={styles.avatarInit}>{avatarInitial(m.name)}</Text>
                                    </View>
                                )}
                                <View style={styles.nameCol}>
                                    <View style={styles.nameRow}>
                                        <Text style={styles.name} numberOfLines={1}>
                                            {m.name}
                                            {m.isYou ? ' (You)' : ''}
                                        </Text>
                                        <VerifiedBadge isVerified={m.isVerified} size="sm" />
                                        <ProBadge isPro={m.isPro} size="sm" />
                                    </View>
                                    {m.isCreator ? <Text style={styles.creatorLabel}>Creator</Text> : null}
                                </View>
                                {m.isCreator ? <Crown size={16} color={C.amber} fill={C.amber} /> : null}
                                {!m.isYou && m.friendStatus === 'none' && m.username ? (
                                    <Pressable
                                        onPress={() => onAddFriend?.(m.id, m.username as string)}
                                        hitSlop={6}
                                        accessibilityRole="button"
                                        accessibilityLabel={`Add ${m.name} as a friend`}
                                    >
                                        {/* green fill on inner View — a Pressable's own bg doesn't paint on iOS Fabric */}
                                        <View style={styles.addBtn}>
                                            <UserPlus size={13} color="#04130C" strokeWidth={2.5} />
                                            <Text style={styles.addBtnText}>Add</Text>
                                        </View>
                                    </Pressable>
                                ) : !m.isYou && m.friendStatus === 'pending' ? (
                                    <Text style={styles.pendingLabel}>Pending</Text>
                                ) : null}
                            </View>
                        ))}
                    </ScrollView>
                </Pressable>
            </Pressable>
        </Modal>
    );
}

const styles = StyleSheet.create({
    backdrop: {
        flex: 1,
        backgroundColor: 'rgba(0,0,0,0.5)',
        justifyContent: 'flex-end',
    },
    sheet: {
        backgroundColor: C.surface1,
        borderTopLeftRadius: 20,
        borderTopRightRadius: 20,
        paddingHorizontal: 16,
        paddingTop: 8,
        paddingBottom: 28,
    },
    handle: {
        alignSelf: 'center',
        width: 40,
        height: 4,
        borderRadius: 2,
        backgroundColor: C.surfaceHighest,
        marginBottom: 12,
    },
    headerRow: {
        flexDirection: 'row',
        alignItems: 'center',
        justifyContent: 'space-between',
        marginBottom: 8,
    },
    title: { color: C.onSurface, fontSize: 17, fontWeight: '700' },
    row: {
        flexDirection: 'row',
        alignItems: 'center',
        gap: 12,
        paddingVertical: 10,
    },
    avatar: { width: 40, height: 40, borderRadius: 20, backgroundColor: C.surfaceHigh },
    avatarFallback: { alignItems: 'center', justifyContent: 'center' },
    avatarInit: { color: '#fff', fontSize: 15, fontWeight: '700' },
    nameCol: { flex: 1 },
    nameRow: { flexDirection: 'row', alignItems: 'center', gap: 6 },
    name: { color: C.onSurface, fontSize: 15, fontWeight: '600', flexShrink: 1 },
    creatorLabel: { color: C.amber, fontSize: 12, fontWeight: '600', marginTop: 1 },
    addBtn: {
        flexDirection: 'row',
        alignItems: 'center',
        gap: 4,
        backgroundColor: '#10B981',
        borderRadius: 999,
        paddingHorizontal: 10,
        paddingVertical: 5,
    },
    addBtnText: { color: '#04130C', fontSize: 12, fontWeight: '700' },
    pendingLabel: { color: C.muted, fontSize: 12, fontWeight: '600' },
});
