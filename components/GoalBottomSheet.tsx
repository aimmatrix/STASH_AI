import BottomSheet, { BottomSheetScrollView, BottomSheetTextInput } from '@gorhom/bottom-sheet';
import * as Haptics from 'expo-haptics';
import { forwardRef, useEffect, useState } from 'react';
import {
    Alert,
    ActivityIndicator,
    Keyboard,
    Pressable,
    ScrollView,
    StyleSheet,
    Text,
    View,
} from 'react-native';
import { useAuth } from '../context/AuthContext';
import { supabase } from '../lib/supabase';
import { KeyboardDoneBar } from './KeyboardDoneBar';

interface GoalBottomSheetProps {
    onGoalAdded: () => void;
    currencySymbol?: string;
    initialName?: string;
    initialTargetAmount?: string;
}

const GOAL_INPUT_ACCESSORY_ID = 'goalBottomSheetInputs';

const GOAL_EMOJIS = ['🎯', '🏠', '🚗', '✈️', '💍', '📱', '🎓', '💪', '🌴', '💰', '🛡️', '🎁'];

export const GoalBottomSheet = forwardRef<BottomSheet, GoalBottomSheetProps>(
    function GoalBottomSheet({ onGoalAdded, currencySymbol = '£', initialName, initialTargetAmount }, ref) {
        const { user } = useAuth();
        const [name, setName] = useState(initialName || '');
        const [targetAmount, setTargetAmount] = useState(initialTargetAmount || '');
        const [selectedEmoji, setSelectedEmoji] = useState('🎯');
        const [loading, setLoading] = useState(false);

        useEffect(() => {
            if (initialName) setName(initialName);
            if (initialTargetAmount) setTargetAmount(initialTargetAmount);
        }, [initialName, initialTargetAmount]);

        const handleSubmit = async () => {
            const target = parseFloat(targetAmount);
            if (isNaN(target) || target <= 0) {
                Alert.alert('Invalid Amount', 'Please enter a target amount greater than 0.');
                return;
            }
            if (!name.trim()) {
                Alert.alert('Missing Name', 'Please enter a name for this goal.');
                return;
            }
            if (!user) return;

            setLoading(true);
            try {
                const { error } = await supabase.from('goals').insert({
                    user_id: user.id,
                    name: name.trim(),
                    emoji: selectedEmoji,
                    target_amount: target,
                    current_amount: 0,
                    is_top_goal: false,
                    created_at: new Date().toISOString(),
                });

                if (error) {
                    Alert.alert('Error', error.message || 'Failed to create goal.');
                    return;
                }

                await Haptics.notificationAsync(Haptics.NotificationFeedbackType.Success);
                setName('');
                setTargetAmount('');
                setSelectedEmoji('🎯');
                onGoalAdded();

                if (ref && typeof ref !== 'function' && ref.current) {
                    ref.current.close();
                }
            } catch {
                Alert.alert('Error', 'Something went wrong. Please try again.');
            } finally {
                setLoading(false);
            }
        };

        return (
            <BottomSheet
                ref={ref}
                index={-1}
                snapPoints={['85%']}
                enablePanDownToClose
                backgroundStyle={styles.bottomSheetBackground}
                handleIndicatorStyle={styles.handleIndicator}
                keyboardBehavior="interactive"
                keyboardBlurBehavior="restore"
                android_keyboardInputMode="adjustResize"
            >
                <BottomSheetScrollView style={styles.scrollContent} contentContainerStyle={styles.content}>
                    {/* Header */}
                    <View style={styles.header}>
                        <Text style={styles.title}>Create Savings Goal</Text>
                        <Pressable
                            onPress={() => {
                                Keyboard.dismiss();
                                if (ref && typeof ref !== 'function' && ref.current) ref.current.close();
                            }}
                            style={styles.doneButton}
                        >
                            <Text style={styles.doneButtonText}>Cancel</Text>
                        </Pressable>
                    </View>

                    {/* Emoji Picker */}
                    <View style={styles.inputGroup}>
                        <Text style={styles.label}>Pick an Icon</Text>
                        <ScrollView
                            horizontal
                            showsHorizontalScrollIndicator={false}
                            contentContainerStyle={styles.emojiRow}
                        >
                            {GOAL_EMOJIS.map((emoji) => (
                                <Pressable
                                    key={emoji}
                                    style={[
                                        styles.emojiChip,
                                        selectedEmoji === emoji && styles.emojiChipSelected,
                                    ]}
                                    onPress={() => setSelectedEmoji(emoji)}
                                >
                                    <Text style={styles.emojiText}>{emoji}</Text>
                                </Pressable>
                            ))}
                        </ScrollView>
                    </View>

                    {/* Goal Name */}
                    <View style={styles.inputGroup}>
                        <Text style={styles.label}>Goal Name</Text>
                        <BottomSheetTextInput
                            style={styles.input}
                            placeholder="e.g., Holiday Fund, New Laptop"
                            placeholderTextColor="#666666"
                            value={name}
                            onChangeText={setName}
                            returnKeyType="next"
                            inputAccessoryViewID={GOAL_INPUT_ACCESSORY_ID}
                        />
                    </View>

                    {/* Target Amount */}
                    <View style={styles.inputGroup}>
                        <Text style={styles.label}>Target Amount</Text>
                        <View style={styles.inputWithPrefix}>
                            <Text style={styles.prefix}>{currencySymbol}</Text>
                            <BottomSheetTextInput
                                style={[styles.input, styles.inputWithPrefixField]}
                                placeholder="0.00"
                                placeholderTextColor="#666666"
                                value={targetAmount}
                                onChangeText={setTargetAmount}
                                keyboardType="decimal-pad"
                                returnKeyType="done"
                                onSubmitEditing={() => Keyboard.dismiss()}
                                inputAccessoryViewID={GOAL_INPUT_ACCESSORY_ID}
                            />
                        </View>
                    </View>

                    {/* Create Button */}
                    <Pressable
                        style={[styles.button, loading && styles.buttonDisabled]}
                        onPress={handleSubmit}
                        disabled={loading}
                    >
                        {loading ? (
                            <ActivityIndicator color="#000000" />
                        ) : (
                            <Text style={styles.buttonText}>
                                {selectedEmoji} Create Goal
                            </Text>
                        )}
                    </Pressable>
                </BottomSheetScrollView>
                <KeyboardDoneBar nativeID={GOAL_INPUT_ACCESSORY_ID} />
            </BottomSheet>
        );
    }
);

GoalBottomSheet.displayName = 'GoalBottomSheet';

const styles = StyleSheet.create({
    bottomSheetBackground: {
        backgroundColor: '#1F2937',
    },
    handleIndicator: {
        backgroundColor: '#666666',
    },
    scrollContent: {
        flex: 1,
    },
    content: {
        padding: 20,
        gap: 24,
        paddingBottom: 40,
    },
    header: {
        flexDirection: 'row',
        justifyContent: 'space-between',
        alignItems: 'center',
    },
    title: {
        fontSize: 22,
        fontWeight: '700',
        color: '#FFFFFF',
        fontFamily: 'Inter_700Bold',
    },
    doneButton: {
        paddingHorizontal: 12,
        paddingVertical: 6,
    },
    doneButtonText: {
        fontSize: 16,
        color: '#9CA3AF',
        fontWeight: '600',
        fontFamily: 'Inter_600SemiBold',
    },
    inputGroup: {
        gap: 8,
    },
    label: {
        fontSize: 14,
        color: '#FFFFFF',
        fontWeight: '600',
        marginLeft: 4,
        fontFamily: 'Inter_600SemiBold',
    },
    emojiRow: {
        gap: 8,
        paddingVertical: 4,
    },
    emojiChip: {
        width: 48,
        height: 48,
        borderRadius: 12,
        backgroundColor: '#111827',
        alignItems: 'center',
        justifyContent: 'center',
        borderWidth: 2,
        borderColor: 'transparent',
    },
    emojiChipSelected: {
        borderColor: '#10B981',
        backgroundColor: 'rgba(16, 185, 129, 0.1)',
    },
    emojiText: {
        fontSize: 22,
    },
    input: {
        backgroundColor: '#111827',
        borderRadius: 12,
        paddingHorizontal: 16,
        paddingVertical: 16,
        fontSize: 16,
        color: '#FFFFFF',
        borderWidth: 1,
        borderColor: '#222222',
    },
    inputWithPrefix: {
        flexDirection: 'row',
        alignItems: 'center',
        backgroundColor: '#111827',
        borderRadius: 12,
        borderWidth: 1,
        borderColor: '#222222',
    },
    prefix: {
        fontSize: 16,
        color: '#10B981',
        fontWeight: '600',
        paddingLeft: 16,
        fontFamily: 'Inter_600SemiBold',
    },
    inputWithPrefixField: {
        flex: 1,
        borderWidth: 0,
        backgroundColor: 'transparent',
    },
    button: {
        backgroundColor: '#10B981',
        borderRadius: 12,
        paddingVertical: 16,
        alignItems: 'center',
        marginTop: 8,
    },
    buttonDisabled: {
        opacity: 0.7,
    },
    buttonText: {
        color: '#000000',
        fontSize: 16,
        fontWeight: '700',
        fontFamily: 'Inter_700Bold',
    },
});
