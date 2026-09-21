import BottomSheet, { BottomSheetScrollView } from '@gorhom/bottom-sheet';
import { BottomSheetTextInput } from './BottomSheetTextInput';
import * as Haptics from 'expo-haptics';
import { forwardRef, useImperativeHandle, useRef, useState } from 'react';
import { ActivityIndicator, Alert, Keyboard, StyleSheet } from 'react-native';
import { Pressable } from './Pressable';
import { Text } from './Text';
import { translateUiString } from '../lib/i18n/translationStore';
import { parseMoneyInput } from '../lib/parseMoneyInput';

/**
 * Presentational. This used to call `useSubGoals(parentGoalId)` purely to reach
 * `create` — paying a `get_sub_goal_progress` round trip, a DeviceEventEmitter
 * listener and a realtime subscription for a write function it invoked at most
 * once per open. Worse, that third instance collided with the screen's own on
 * the hook's realtime topic, which kills realtime outright (see
 * hooks/useSubGoals.ts). The screen owns the hook and passes the one thing this
 * sheet actually needs.
 */
interface SubGoalBottomSheetProps {
    /** Resolves to the new sub-goal's id. Throws are handled below. */
    onCreate: (name: string, targetAmount: number | null) => Promise<string>;
    currencySymbol?: string;
}

export interface SubGoalBottomSheetRef {
    open: () => void;
    close: () => void;
}

export const SubGoalBottomSheet = forwardRef<SubGoalBottomSheetRef, SubGoalBottomSheetProps>(
    function SubGoalBottomSheet({ onCreate, currencySymbol = '£' }, ref) {
        const sheetRef = useRef<BottomSheet>(null);

        const [name, setName] = useState('');
        const [targetAmount, setTargetAmount] = useState('');
        const [loading, setLoading] = useState(false);

        useImperativeHandle(ref, () => ({
            open: () => {
                setName('');
                setTargetAmount('');
                sheetRef.current?.expand();
            },
            close: () => sheetRef.current?.close(),
        }));

        const handleSubmit = async () => {
            const trimmed = name.trim();
            if (!trimmed) {
                Alert.alert('Missing name', 'Please give this sub-goal a name.');
                return;
            }
            if (trimmed.length > 80) {
                Alert.alert('Name too long', 'Names must be 80 characters or fewer.');
                return;
            }

            let parsedTarget: number | null = null;
            if (targetAmount.trim() !== '') {
                const v = parseMoneyInput(targetAmount);
                if (isNaN(v) || v < 0) {
                    Alert.alert('Invalid target', 'Target must be a number greater than or equal to 0.');
                    return;
                }
                parsedTarget = v;
            }

            setLoading(true);
            try {
                await onCreate(trimmed, parsedTarget);
                Haptics.notificationAsync(Haptics.NotificationFeedbackType.Success).catch(() => {});
                Keyboard.dismiss();
                sheetRef.current?.close();
            } catch (err) {
                const msg = err instanceof Error ? err.message : 'sub_goal_create_failed';
                if (msg === 'pro_required') {
                    Alert.alert(
                        'Stash Pro feature',
                        'Sub-goals are part of Stash Pro. Upgrade to break goals into named buckets.',
                        [{ text: 'OK' }],
                    );
                } else if (msg === 'forbidden') {
                    Alert.alert("Can't add sub-goal", 'You need to be a member of this goal.');
                } else if (msg.startsWith('validation_failed')) {
                    Alert.alert('Check your entries', msg.replace(/^validation_failed:\s*/, ''));
                } else {
                    Alert.alert('Could not add sub-goal', msg);
                }
            } finally {
                setLoading(false);
            }
        };

        return (
            <BottomSheet
                ref={sheetRef}
                index={-1}
                snapPoints={['55%']}
                enablePanDownToClose
                backgroundStyle={styles.sheetBg}
                handleIndicatorStyle={styles.handleIndicator}
            >
                <BottomSheetScrollView contentContainerStyle={styles.content}>
                    <Text style={styles.title}>Add sub-goal</Text>
                    <Text style={styles.helper}>
                        Sub-goals are flexible buckets. Targets are optional and don't have to add up to the parent.
                    </Text>

                    <Text style={styles.label}>Name</Text>
                    <BottomSheetTextInput
                        value={name}
                        onChangeText={setName}
                        placeholder={translateUiString("e.g. Activities")}
                        placeholderTextColor="#6B7280"
                        style={styles.input}
                        maxLength={80}
                        autoCapitalize="sentences"
                    />

                    <Text style={styles.label}>Target ({currencySymbol}) — optional</Text>
                    <BottomSheetTextInput
                        value={targetAmount}
                        onChangeText={setTargetAmount}
                        placeholder={translateUiString("0.00")}
                        placeholderTextColor="#6B7280"
                        keyboardType="decimal-pad"
                        style={styles.input}
                    />

                    <Pressable
                        accessibilityRole="button"
                        onPress={handleSubmit}
                        disabled={loading}
                        style={[styles.submit, loading && { opacity: 0.6 }]}
                    >
                        {loading ? <ActivityIndicator color="#fff" /> : <Text style={styles.submitText}>Add sub-goal</Text>}
                    </Pressable>
                </BottomSheetScrollView>

            </BottomSheet>
        );
    },
);

const styles = StyleSheet.create({
    sheetBg: { backgroundColor: '#1F2937' },
    handleIndicator: { backgroundColor: '#4B5563' },
    content: { padding: 20, paddingBottom: 40 },
    title: { color: '#F9FAFB', fontSize: 20, fontWeight: '700', marginBottom: 4 },
    helper: { color: '#9CA3AF', fontSize: 13, marginBottom: 20 },
    label: { color: '#D1D5DB', fontSize: 13, marginTop: 12, marginBottom: 6 },
    input: {
        backgroundColor: '#111827',
        color: '#F9FAFB',
        borderRadius: 12,
        paddingHorizontal: 14,
        paddingVertical: 12,
        fontSize: 16,
    },
    submit: {
        marginTop: 24,
        backgroundColor: '#10B981',
        borderRadius: 12,
        paddingVertical: 14,
        alignItems: 'center',
    },
    submitText: { color: '#fff', fontSize: 16, fontWeight: '700' },
});
