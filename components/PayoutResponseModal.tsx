import { useCallback, useState } from 'react';
import { ActivityIndicator, Modal, StyleSheet, View } from 'react-native';
import { Pressable } from './Pressable';
import { Text } from './Text';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

const ACCENT = '#10B981';
const SURFACE = '#1F2937';
const BORDER_SUB = '#374151';

interface PayoutResponseModalProps {
    visible: boolean;
    variant: 'accept' | 'decline';
    goalName: string;
    formattedShare: string;
    onClose: () => void;
    onConfirmAccept: () => Promise<void>;
    onConfirmDecline: () => Promise<void>;
    submitting: boolean;
}

/**
 * Full-sheet payout consent confirmation — matches goals accent (#10B981) + surface (#1F2937).
 */
export function PayoutResponseModal({
    visible,
    variant,
    goalName,
    formattedShare,
    onClose,
    onConfirmAccept,
    onConfirmDecline,
    submitting,
}: PayoutResponseModalProps) {
    const [running, setRunning] = useState(false);
    const insets = useSafeAreaInsets();

    const confirmHandler = useCallback(async () => {
        if (running) return;
        setRunning(true);
        try {
            if (variant === 'accept') await onConfirmAccept();
            else await onConfirmDecline();
        } finally {
            setRunning(false);
        }
    }, [running, variant, onConfirmAccept, onConfirmDecline]);

    const busy = running || submitting;

    return (
        <Modal visible={visible} transparent animationType="slide">
            <Pressable style={() => styles.backdrop} /* no press-dim: this is a modal backdrop/scrim, dimming it on tap looks wrong */ onPress={() => !busy && onClose()}>
                <Pressable
                    style={[styles.sheet, { paddingBottom: 24 + insets.bottom }]}
                    onPress={(e) => e.stopPropagation()}
                >
                    <View style={styles.sheetHandle} />
                    <Text style={styles.sheetTitle}>
                        {variant === 'accept' ? 'Approve payout?' : 'Decline payout?'}
                    </Text>
                    <Text style={styles.sheetGoal}>{goalName}</Text>
                    <Text style={styles.sheetShare}>Your share: {formattedShare}</Text>

                    {variant === 'decline' ? (
                        <Text style={styles.warning}>
                            Declining cancels the whole payout for everyone — one decline stops the group payout.
                        </Text>
                    ) : (
                        <Text style={styles.info}>
                            Approving confirms you're okay returning your tracked contributions once everyone agrees.
                        </Text>
                    )}

                    <View style={styles.modalActions}>
                        <Pressable
                            accessibilityRole="button"
                            style={[styles.modalSecondaryBtn, busy && styles.btnDisabled]}
                            onPress={() => !busy && onClose()}
                            disabled={busy}
                        >
                            <Text style={styles.modalSecondaryLabel}>Go back</Text>
                        </Pressable>

                        <Pressable
                            accessibilityRole="button"
                            style={[
                                variant === 'accept' ? styles.modalConfirmAccent : styles.modalConfirmDanger,
                                busy && styles.btnDisabled,
                            ]}
                            onPress={() => void confirmHandler()}
                            disabled={busy}
                        >
                            {busy ? (
                                <ActivityIndicator color="#ffffff" />
                            ) : (
                                <Text style={styles.modalConfirmLabel}>
                                    {variant === 'accept' ? 'Confirm approve' : 'Confirm decline'}
                                </Text>
                            )}
                        </Pressable>
                    </View>
                </Pressable>
            </Pressable>
        </Modal>
    );
}

const styles = StyleSheet.create({
    backdrop: {
        flex: 1,
        backgroundColor: 'rgba(0,0,0,0.55)',
        justifyContent: 'flex-end',
    },
    sheet: {
        backgroundColor: SURFACE,
        borderTopLeftRadius: 20,
        borderTopRightRadius: 20,
        paddingHorizontal: 20,
        paddingTop: 12,
        borderTopWidth: 1,
        borderColor: BORDER_SUB,
    },
    sheetHandle: {
        alignSelf: 'center',
        width: 40,
        height: 4,
        borderRadius: 2,
        backgroundColor: '#4B5563',
        marginBottom: 12,
    },
    sheetTitle: {
        color: '#F9FAFB',
        fontSize: 20,
        fontWeight: '800',
    },
    sheetGoal: {
        color: '#D1D5DB',
        marginTop: 8,
        fontSize: 15,
    },
    sheetShare: {
        color: ACCENT,
        marginTop: 14,
        fontSize: 18,
        fontWeight: '700',
    },
    warning: {
        marginTop: 14,
        color: '#FCA5A5',
        fontSize: 14,
        lineHeight: 20,
    },
    info: {
        marginTop: 14,
        color: '#E5E7EB',
        fontSize: 14,
        lineHeight: 20,
    },
    modalActions: {
        flexDirection: 'row',
        gap: 12,
        marginTop: 24,
    },
    modalSecondaryBtn: {
        flex: 1,
        paddingVertical: 14,
        borderRadius: 12,
        borderWidth: 1,
        borderColor: BORDER_SUB,
        alignItems: 'center',
        justifyContent: 'center',
    },
    modalSecondaryLabel: {
        color: '#E5E7EB',
        fontWeight: '600',
        fontSize: 15,
    },
    modalConfirmAccent: {
        flex: 1,
        paddingVertical: 14,
        borderRadius: 12,
        alignItems: 'center',
        justifyContent: 'center',
        backgroundColor: ACCENT,
    },
    modalConfirmDanger: {
        flex: 1,
        paddingVertical: 14,
        borderRadius: 12,
        alignItems: 'center',
        justifyContent: 'center',
        backgroundColor: '#DC2626',
    },
    modalConfirmLabel: {
        color: '#ffffff',
        fontWeight: '700',
        fontSize: 15,
    },
    btnDisabled: {
        opacity: 0.45,
    },
});
