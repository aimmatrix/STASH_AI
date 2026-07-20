/**
 * components/friends/RemoveFriendDialog.tsx
 *
 * Centred destructive confirm for "Remove friend". The rest of the app uses
 * confirmAction() (a native Alert shim) for yes/no destructive prompts, but the
 * design specifies a styled dialog with a danger icon and body copy, so this
 * follows the components/ExitSurveyModal.tsx pattern instead: RN <Modal>, a
 * dismissing backdrop Pressable, and an inner card that swallows taps.
 *
 * Decline and cancel-request intentionally do NOT use this — the design only
 * confirms the irreversible action, matching today's behaviour.
 */

import { StyleSheet, Modal, View } from 'react-native';
import { Trash2 } from 'lucide-react-native';
import { Pressable } from '../Pressable';
import { Text } from '../Text';
import { FriendsButton } from './FriendsButton';
import { F, RADIUS } from './friendsTokens';

export function RemoveFriendDialog({
    visible,
    title,
    body,
    cancelLabel,
    confirmLabel,
    busy,
    onCancel,
    onConfirm,
}: {
    visible: boolean;
    /** Pre-translated and interpolated, e.g. "Remove Jordan?". */
    title: string;
    body: string;
    cancelLabel: string;
    confirmLabel: string;
    busy: boolean;
    onCancel: () => void;
    onConfirm: () => void;
}) {
    return (
        <Modal
            visible={visible}
            transparent
            animationType="fade"
            onRequestClose={onCancel}
            statusBarTranslucent
        >
            <Pressable
                style={styles.backdrop}
                onPress={busy ? undefined : onCancel}
                accessibilityRole="button"
                accessibilityLabel={cancelLabel}
            >
                {/* Inner Pressable with no onPress swallows taps so pressing the
                    card itself doesn't dismiss the dialog. */}
                <Pressable style={styles.card}>
                    <View style={styles.icon}>
                        <Trash2 size={24} color={F.danger} strokeWidth={1.9} />
                    </View>

                    <Text style={styles.title} translate={false}>
                        {title}
                    </Text>
                    <Text style={styles.body}>{body}</Text>

                    <View style={styles.actions}>
                        <FriendsButton
                            label={cancelLabel}
                            onPress={onCancel}
                            variant="outline"
                            height={50}
                            fullWidth
                            disabled={busy}
                        />
                        <FriendsButton
                            label={confirmLabel}
                            onPress={onConfirm}
                            variant="danger"
                            height={50}
                            fullWidth
                            busy={busy}
                            testID="remove-friend-confirm"
                        />
                    </View>
                </Pressable>
            </Pressable>
        </Modal>
    );
}

const styles = StyleSheet.create({
    backdrop: {
        flex: 1,
        backgroundColor: F.scrimStrong,
        alignItems: 'center',
        justifyContent: 'center',
        padding: 28,
    },
    card: {
        width: '100%',
        maxWidth: 420,
        backgroundColor: F.surfaceRaised,
        borderRadius: RADIUS.dialog,
        padding: 24,
    },
    icon: {
        width: 52,
        height: 52,
        borderRadius: RADIUS.card,
        backgroundColor: F.dangerSoft,
        alignItems: 'center',
        justifyContent: 'center',
        marginBottom: 16,
    },
    title: {
        color: F.textPrimary,
        fontFamily: 'Inter_700Bold',
        fontSize: 19,
        marginBottom: 8,
    },
    body: {
        color: F.textSecondary,
        fontFamily: 'Inter_400Regular',
        fontSize: 14.5,
        lineHeight: 22,
        marginBottom: 22,
    },
    actions: { flexDirection: 'row', gap: 10 },
});
