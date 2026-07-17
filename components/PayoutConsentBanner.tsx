import { Check, X } from 'lucide-react-native';
import { useCallback, useState } from 'react';
import { StyleSheet, View } from 'react-native';
import { Pressable } from './Pressable';
import { Text } from './Text';
import { PayoutResponseModal } from './PayoutResponseModal';

const ACCENT = '#10B981';
const SURFACE = '#1F2937';
const BORDER_SUB = '#374151';

export interface PayoutConsentBannerProps {
    goalName: string;
    formattedShare: string;
    disabled?: boolean;
    loading?: boolean;
    onAccept: () => void | Promise<void>;
    onDecline: () => void | Promise<void>;
}

/**
 * Non-creator payout consent banner — shows **only** the viewer's formatted share (spec Q5c privacy).
 */
export function PayoutConsentBanner({
    goalName,
    formattedShare,
    disabled,
    loading,
    onAccept,
    onDecline,
}: PayoutConsentBannerProps) {
    const [modalVisible, setModalVisible] = useState<'accept' | 'decline' | null>(null);

    const closeModal = useCallback(() => setModalVisible(null), []);

    const runAccept = useCallback(async () => {
        await Promise.resolve(onAccept());
        closeModal();
    }, [onAccept, closeModal]);

    const runDecline = useCallback(async () => {
        await Promise.resolve(onDecline());
        closeModal();
    }, [onDecline, closeModal]);

    const busy = Boolean(disabled || loading);

    return (
        <>
            <View style={styles.banner} accessibilityRole="summary">
                <Text style={styles.bannerTitle}>Action needed · payout consent</Text>
                <Text style={styles.bannerSub}>{goalName}</Text>
                <Text style={styles.share}>Returning to you: {formattedShare}</Text>
                <View style={styles.row}>
                    <Pressable
                        accessibilityRole="button"
                        accessibilityLabel="Approve payout"
                        style={[styles.btnPrimary, busy && styles.btnDisabled]}
                        onPress={() => !busy && setModalVisible('accept')}
                        disabled={busy}
                    >
                        <Check color="#ffffff" size={18} />
                        <Text style={styles.btnPrimaryLabel}>Approve</Text>
                    </Pressable>
                    <Pressable
                        accessibilityRole="button"
                        accessibilityLabel="Decline payout"
                        style={[styles.btnGhost, busy && styles.btnDisabled]}
                        onPress={() => !busy && setModalVisible('decline')}
                        disabled={busy}
                    >
                        <X color="#ffffff" size={18} />
                        <Text style={styles.btnGhostLabel}>Decline</Text>
                    </Pressable>
                </View>
            </View>

            <PayoutResponseModal
                visible={modalVisible !== null}
                variant={modalVisible ?? 'accept'}
                goalName={goalName}
                formattedShare={formattedShare}
                onClose={closeModal}
                onConfirmAccept={runAccept}
                onConfirmDecline={runDecline}
                submitting={busy}
            />
        </>
    );
}

const styles = StyleSheet.create({
    banner: {
        backgroundColor: SURFACE,
        borderRadius: 16,
        padding: 16,
        marginBottom: 12,
        borderWidth: 1,
        borderColor: BORDER_SUB,
    },
    bannerTitle: {
        color: '#F9FAFB',
        fontSize: 15,
        fontWeight: '700',
    },
    bannerSub: {
        color: '#D1D5DB',
        fontSize: 13,
        marginTop: 4,
    },
    share: {
        color: ACCENT,
        fontSize: 16,
        fontWeight: '700',
        marginTop: 10,
    },
    row: {
        flexDirection: 'row',
        gap: 10,
        marginTop: 14,
    },
    btnPrimary: {
        flex: 1,
        flexDirection: 'row',
        alignItems: 'center',
        justifyContent: 'center',
        gap: 8,
        backgroundColor: ACCENT,
        borderRadius: 12,
        paddingVertical: 12,
    },
    btnGhost: {
        flex: 1,
        flexDirection: 'row',
        alignItems: 'center',
        justifyContent: 'center',
        gap: 8,
        borderRadius: 12,
        paddingVertical: 12,
        borderWidth: 1,
        borderColor: BORDER_SUB,
        backgroundColor: '#111827',
    },
    btnPrimaryLabel: {
        color: '#ffffff',
        fontWeight: '700',
        fontSize: 15,
    },
    btnGhostLabel: {
        color: '#F9FAFB',
        fontWeight: '600',
        fontSize: 15,
    },
    btnDisabled: {
        opacity: 0.45,
    },
});
