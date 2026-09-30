import { useRouter, type Href } from 'expo-router';
import { X } from 'lucide-react-native';
import { useCallback, useRef } from 'react';
import { Modal, Platform, StyleSheet, View } from 'react-native';
import { Pressable } from './Pressable';
import { Text } from './Text';
import { SafeAreaView } from 'react-native-safe-area-context';
import type { DebtSummary } from '../hooks/useDashboardData';
import { DebtsList } from './DebtsList';

/**
 * How long the modal's slide-out takes to finish before a route can be pushed.
 * A push while a native Modal is still on screen is lost on iOS, and the
 * modal's own dismissal is not observable on Android, so wait it out, the same
 * way ProPaywallModal does before it opens the student-verification route.
 */
const MODAL_DISMISS_MS = 420;

interface DebtsAllModalProps {
    visible: boolean;
    summary: DebtSummary | null;
    currencyCode: string;
    onClose: () => void;
    /** Refetch dashboard data after a payment or strategy change. */
    onUpdate: () => void;
    /**
     * If provided, the celebration is hoisted to the dashboard and we just
     * notify upward. This avoids the celebration unmounting alongside us
     * when the paid-off debt is auto-deleted and DebtSummaryCard hides.
     */
    onDebtPaidOff?: (debtName: string) => void;
}

/**
 * Full-screen list of every debt the user is tracking. Reached by tapping
 * the DebtSummaryCard tile on the dashboard. A thin shell around DebtsList,
 * which is also mounted directly by the pushed /debts screen.
 */
export function DebtsAllModal({
    visible,
    summary,
    currencyCode,
    onClose,
    onUpdate,
    onDebtPaidOff,
}: DebtsAllModalProps) {
    const router = useRouter();
    const navigatingRef = useRef(false);

    // The overdraft line leaves this modal for an account screen: close first,
    // then navigate once the modal has gone. Guarded so a second tap during the
    // slide-out can't push the route twice.
    const handleOpenOverdraft = useCallback(
        (href: string) => {
            if (navigatingRef.current) return;
            navigatingRef.current = true;
            onClose();
            setTimeout(() => {
                navigatingRef.current = false;
                router.push(href as Href);
            }, MODAL_DISMISS_MS);
        },
        [onClose, router],
    );

    // Close ourselves first so the celebration shows on top of the dashboard
    // cleanly, then escalate to the parent which owns the celebration. The
    // onUpdate() is delayed so the dashboard doesn't re-render and unmount us
    // mid-transition.
    const handleDebtPaidOff = useCallback(
        (debtName: string) => {
            onClose();
            setTimeout(() => {
                onDebtPaidOff?.(debtName);
                onUpdate();
            }, 250);
        },
        [onClose, onUpdate, onDebtPaidOff],
    );

    return (
        <Modal
            visible={visible}
            animationType="slide"
            presentationStyle={Platform.OS === 'web' ? undefined : 'fullScreen'}
            onRequestClose={onClose}
            statusBarTranslucent
        >
            <SafeAreaView style={styles.container} edges={['top', 'bottom']}>
                <View style={styles.headerRow}>
                    <Pressable
                        onPress={onClose}
                        hitSlop={12}
                        style={styles.closeBtn}
                        accessibilityRole="button"
                        accessibilityLabel="Close debts list"
                    >
                        <X color="#F9FAFB" size={24} />
                    </Pressable>
                    <Text style={styles.headerTitle}>Your debts</Text>
                    <View style={{ width: 24 }} />
                </View>

                <DebtsList
                    active={visible}
                    summary={summary}
                    currencyCode={currencyCode}
                    onUpdate={onUpdate}
                    onDebtPaidOff={onDebtPaidOff ? handleDebtPaidOff : undefined}
                    onOpenOverdraft={handleOpenOverdraft}
                />
            </SafeAreaView>
        </Modal>
    );
}

const styles = StyleSheet.create({
    container: { flex: 1, backgroundColor: '#0F1116' },
    headerRow: {
        flexDirection: 'row',
        alignItems: 'center',
        justifyContent: 'space-between',
        paddingHorizontal: 16,
        paddingVertical: 12,
        borderBottomWidth: StyleSheet.hairlineWidth,
        borderBottomColor: '#1F2937',
    },
    headerTitle: {
        color: '#FFFFFF',
        fontSize: 17,
        fontWeight: '700',
        fontFamily: 'Inter_700Bold',
    },
    closeBtn: { width: 24, height: 24, alignItems: 'center', justifyContent: 'center' },
});
