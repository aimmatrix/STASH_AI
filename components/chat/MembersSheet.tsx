// Bottom sheet listing every member of a group goal — tapped from the header
// avatar stack. Marks the creator (crown) and the caller ("You"), shows Pro
// badges, and uses real profile photos when available (initials otherwise).
import { Image, Modal, Pressable, ScrollView, StyleSheet, View } from 'react-native';
import { Crown, X } from 'lucide-react-native';
import { Text } from '../Text';
import { ProBadge } from '../ProBadge';
import { C } from './chatTokens';
import { avatarColor, avatarInitial } from '../../lib/avatarColor';

export interface MemberRow {
    id: string;
    name: string;
    avatarUrl?: string | null;
    isCreator: boolean;
    isPro?: boolean | null;
    isYou: boolean;
}

export function MembersSheet({
    visible,
    onClose,
    members,
}: {
    visible: boolean;
    onClose: () => void;
    members: MemberRow[];
}) {
    return (
        <Modal visible={visible} transparent animationType="slide" onRequestClose={onClose}>
            <Pressable style={styles.backdrop} onPress={onClose} testID="members-sheet-backdrop">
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
                                        <ProBadge isPro={m.isPro} size="sm" />
                                    </View>
                                    {m.isCreator ? <Text style={styles.creatorLabel}>Creator</Text> : null}
                                </View>
                                {m.isCreator ? <Crown size={16} color={C.amber} fill={C.amber} /> : null}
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
});
