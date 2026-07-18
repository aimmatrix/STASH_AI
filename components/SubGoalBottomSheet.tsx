import BottomSheet, { BottomSheetScrollView, BottomSheetTextInput } from '@gorhom/bottom-sheet';
import * as Haptics from 'expo-haptics';
import { forwardRef, useImperativeHandle, useRef, useState } from 'react';
import { ActivityIndicator, Alert, Keyboard, Platform, StyleSheet } from 'react-native';
import { Pressable } from './Pressable';
import { Text } from './Text';
import { useSubGoals } from '../hooks/useSubGoals';
import { KeyboardDoneBar } from './KeyboardDoneBar';
import { translateUiString } from '../lib/i18n/translationStore';
import { parseMoneyInput } from '../lib/parseMoneyInput';

const SUB_GOAL_INPUT_ACCESSORY_ID = 'subGoalBottomSheetInputs';

interface SubGoalBottomSheetProps {
    parentGoalId: string;
    currencySymbol?: string;
    onCreated?: (subGoalId: string) => void;
}

export interface SubGoalBottomSheetRef {
    open: () => void;
    close: () => void;
}

export const SubGoalBottomSheet = forwardRef<SubGoalBottomSheetRef, SubGoalBottomSheetProps>(
    function SubGoalBottomSheet({ parentGoalId, currencySymbol = '£', onCreated }, ref) {
        const sheetRef = useRef<BottomSheet>(null);
        const { create } = useSubGoals(parentGoalId);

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
                const newId = await create(trimmed, parsedTarget);
                Haptics.notificationAsync(Haptics.NotificationFeedbackType.Success).catch(() => {});
                Keyboard.dismiss();
                sheetRef.current?.close();
                onCreated?.(newId);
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
                        inputAccessoryViewID={Platform.OS === 'ios' ? SUB_GOAL_INPUT_ACCESSORY_ID : undefined}
                    />

                    <Text style={styles.label}>Target ({currencySymbol}) — optional</Text>
                    <BottomSheetTextInput
                        value={targetAmount}
                        onChangeText={setTargetAmount}
                        placeholder={translateUiString("0.00")}
                        placeholderTextColor="#6B7280"
                        keyboardType="decimal-pad"
                        style={styles.input}
                        inputAccessoryViewID={Platform.OS === 'ios' ? SUB_GOAL_INPUT_ACCESSORY_ID : undefined}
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

                {Platform.OS === 'ios' ? <KeyboardDoneBar nativeID={SUB_GOAL_INPUT_ACCESSORY_ID} /> : null}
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
