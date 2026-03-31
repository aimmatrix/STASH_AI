import DateTimePicker from '@react-native-community/datetimepicker';
import * as Haptics from 'expo-haptics';
import { useRouter } from 'expo-router';
import { ChevronLeft } from 'lucide-react-native';
import { useEffect, useState } from 'react';
import {
    ActivityIndicator,
    Alert,
    KeyboardAvoidingView,
    Platform,
    Pressable,
    ScrollView,
    StyleSheet,
    Text,
    TextInput,
    View
} from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { KeyboardDoneBar } from '../../../components/KeyboardDoneBar';
import { ProPaywallModal } from '../../../components/ProPaywallModal';
import { useAuth } from '../../../context/AuthContext';
import { useCurrency } from '../../../context/CurrencyContext';
import { canCreateGoal } from '../../../lib/subscription';
import { supabase } from '../../../lib/supabase';

const INPUT_ACCESSORY_ID = 'newGoalInputs';

// Popular emoji options for goals
const EMOJI_OPTIONS = ['🎯', '✈️', '🏠', '🚗', '💰', '🎓', '💍', '🏖️', '🛍️', '📱', '💪', '🎸'];

// Minimum selectable date: tomorrow
function getMinDate(): Date {
    const d = new Date();
    d.setDate(d.getDate() + 1);
    d.setHours(0, 0, 0, 0);
    return d;
}

export default function NewGoalScreen() {
    const router = useRouter();
    const { user } = useAuth();
    const { currencySymbol } = useCurrency();
    const [goalName, setGoalName] = useState('');
    const [targetAmount, setTargetAmount] = useState('');
    const [selectedEmoji, setSelectedEmoji] = useState('🎯');
    const [loading, setLoading] = useState(false);
    const [paywallVisible, setPaywallVisible] = useState(false);
    const [targetDate, setTargetDate] = useState<string>('');
    const [showDatePicker, setShowDatePicker] = useState(false);

    const handleCreate = async () => {
        // Validation
        if (!goalName.trim()) {
            Alert.alert('Error', 'Please enter a goal name');
            return;
        }

        const amount = parseFloat(targetAmount);
        if (isNaN(amount) || amount <= 0) {
            Alert.alert('Error', 'Please enter a valid target amount');
            return;
        }

        if (!user) {
            Alert.alert('Error', 'You must be logged in to create a goal');
            return;
        }

        setLoading(true);

        try {
            // Check free-tier goal limit
            const allowed = await canCreateGoal(user.id);
            if (!allowed) {
                setLoading(false);
                setPaywallVisible(true);
                return;
            }

            const { error } = await supabase.from('goals').insert({
                user_id: user.id,
                name: goalName.trim(),
                emoji: selectedEmoji,
                target_amount: amount,
                current_amount: 0,
                created_at: new Date().toISOString(),
                ...(targetDate ? { target_date: targetDate } : {}),
            });

            if (error) {
                console.error('Error creating goal:', error);
                Alert.alert('Error', error.message);
                setLoading(false);
                return;
            }

            // Success haptic
            await Haptics.notificationAsync(Haptics.NotificationFeedbackType.Success);

            // Navigate back to goals list
            router.back();
        } catch (err) {
            console.error('Error creating goal:', err);
            Alert.alert('Error', 'An unexpected error occurred');
            setLoading(false);
        }
    };

    return (
        <SafeAreaView style={styles.container} edges={['top']}>
            <KeyboardAvoidingView
                style={styles.keyboardView}
                behavior={Platform.OS === 'ios' ? 'padding' : 'height'}
            >
                {/* Header */}
                <View style={styles.header}>
                    <Pressable style={styles.backButton} onPress={() => router.back()}>
                        <ChevronLeft color="#FFFFFF" size={28} />
                    </Pressable>
                    <Text style={styles.headerTitle}>New Goal</Text>
                    <View style={styles.headerSpacer} />
                </View>

                <ScrollView
                    style={{ flex: 1 }}
                    contentContainerStyle={styles.scrollContent}
                    keyboardShouldPersistTaps="handled"
                >
                    {/* Emoji Picker */}
                    <View style={styles.section}>
                        <Text style={styles.label}>Choose an Emoji</Text>
                        <View style={styles.emojiGrid}>
                            {EMOJI_OPTIONS.map((emoji) => (
                                <Pressable
                                    key={emoji}
                                    style={[
                                        styles.emojiButton,
                                        selectedEmoji === emoji && styles.emojiButtonSelected,
                                    ]}
                                    onPress={() => setSelectedEmoji(emoji)}
                                >
                                    <Text style={styles.emoji}>{emoji}</Text>
                                </Pressable>
                            ))}
                        </View>
                    </View>

                    {/* Goal Name Input */}
                    <View style={styles.section}>
                        <Text style={styles.label}>Goal Name</Text>
                        <TextInput
                            style={styles.input}
                            placeholder="e.g., Emergency Fund, Spain Trip"
                            placeholderTextColor="#666666"
                            value={goalName}
                            onChangeText={setGoalName}
                            maxLength={50}
                            inputAccessoryViewID={INPUT_ACCESSORY_ID}
                        />
                    </View>

                    {/* Target Amount Input */}
                    <View style={styles.section}>
                        <Text style={styles.label}>Target Amount</Text>
                        <View style={styles.inputWithPrefix}>
                            <Text style={styles.prefix}>{currencySymbol}</Text>
                            <TextInput
                                style={[styles.input, styles.inputWithPrefixField]}
                                placeholder="0.00"
                                placeholderTextColor="#666666"
                                value={targetAmount}
                                onChangeText={setTargetAmount}
                                keyboardType="decimal-pad"
                                inputAccessoryViewID={INPUT_ACCESSORY_ID}
                            />
                        </View>
                    </View>

                    {/* Target Date Input (Optional) */}
                    <View style={styles.section}>
                        <Text style={styles.label}>Target Date (Optional)</Text>
                        <Text style={styles.labelHint}>When do you want to achieve this goal?</Text>
                        <Pressable
                            style={styles.dateButton}
                            onPress={() => setShowDatePicker(!showDatePicker)}
                        >
                            <Text style={targetDate ? styles.dateText : styles.datePlaceholder}>
                                {targetDate
                                    ? new Date(targetDate).toLocaleDateString('en-US', {
                                        year: 'numeric',
                                        month: 'long',
                                        day: 'numeric',
                                    })
                                    : 'No deadline set'}
                            </Text>
                            {targetDate ? (
                                <Pressable onPress={(e) => { e.stopPropagation(); setTargetDate(''); }}>
                                    <Text style={styles.clearDate}>✕</Text>
                                </Pressable>
                            ) : null}
                        </Pressable>
                        {showDatePicker && (
                            <View style={styles.datePickerContainer}>
                                <DateTimePicker
                                    value={targetDate ? new Date(targetDate) : getMinDate()}
                                    mode="date"
                                    display={Platform.OS === 'ios' ? 'spinner' : 'default'}
                                    minimumDate={getMinDate()}
                                    themeVariant="dark"
                                    onChange={(_event: any, date?: Date) => {
                                        if (Platform.OS === 'android') setShowDatePicker(false);
                                        if (date) setTargetDate(date.toISOString());
                                    }}
                                    style={styles.datePicker}
                                />
                                {Platform.OS === 'ios' && (
                                    <Pressable
                                        style={styles.datePickerDone}
                                        onPress={() => setShowDatePicker(false)}
                                    >
                                        <Text style={styles.datePickerDoneText}>Done</Text>
                                    </Pressable>
                                )}
                            </View>
                        )}
                    </View>

                    {/* Preview */}
                    <View style={styles.preview}>
                        <Text style={styles.previewLabel}>Preview</Text>
                        <View style={styles.previewCard}>
                            <Text style={styles.previewEmoji}>{selectedEmoji}</Text>
                            <Text style={styles.previewName}>
                                {goalName || 'Your Goal'}
                            </Text>
                            <Text style={styles.previewAmount}>
                                {currencySymbol}0 / {currencySymbol}{targetAmount || '0'}
                            </Text>
                            {targetDate ? (
                                <Text style={styles.previewDate}>
                                    🗓️ Target: {new Date(targetDate).toLocaleDateString('en-US', { month: 'short', year: 'numeric' })}
                                </Text>
                            ) : null}
                        </View>
                    </View>
                </ScrollView>

                {/* Create Button */}
                <View style={styles.footer}>
                    <Pressable
                        style={[styles.createButton, loading && styles.buttonDisabled]}
                        onPress={handleCreate}
                        disabled={loading}
                    >
                        {loading ? (
                            <ActivityIndicator color="#000000" />
                        ) : (
                            <Text style={styles.createButtonText}>Create Goal</Text>
                        )}
                    </Pressable>
                </View>
            </KeyboardAvoidingView>
            <KeyboardDoneBar nativeID={INPUT_ACCESSORY_ID} />
            <ProPaywallModal
                visible={paywallVisible}
                onClose={() => setPaywallVisible(false)}
            />
        </SafeAreaView >
    );
}

const styles = StyleSheet.create({
    container: {
        flex: 1,
        backgroundColor: '#111827',
    },
    keyboardView: {
        flex: 1,
    },
    header: {
        flexDirection: 'row',
        alignItems: 'center',
        paddingHorizontal: 16,
        paddingVertical: 12,
        borderBottomWidth: 1,
        borderBottomColor: '#1A1A1A',
    },
    backButton: {
        width: 44,
        height: 44,
        alignItems: 'center',
        justifyContent: 'center',
    },
    headerTitle: {
        flex: 1,
        fontSize: 18,
        fontFamily: 'Inter-SemiBold',
        color: '#FFFFFF',
        textAlign: 'center',
    },
    headerSpacer: {
        width: 44,
    },
    scrollContent: {
        padding: 20,
    },
    section: {
        marginBottom: 24,
    },
    label: {
        fontSize: 14,
        fontFamily: 'Inter-Medium',
        color: '#888888',
        marginBottom: 8,
    },
    input: {
        backgroundColor: '#1F2937',
        borderRadius: 12,
        paddingHorizontal: 16,
        paddingVertical: 14,
        fontSize: 16,
        fontFamily: 'Inter-Regular',
        color: '#FFFFFF',
        borderWidth: 1,
        borderColor: '#1A1A1A',
    },
    inputWithPrefix: {
        flexDirection: 'row',
        alignItems: 'center',
        backgroundColor: '#1F2937',
        borderRadius: 12,
        borderWidth: 1,
        borderColor: '#1A1A1A',
    },
    prefix: {
        fontSize: 16,
        fontFamily: 'Inter-Medium',
        color: '#10B981',
        paddingLeft: 16,
    },
    inputWithPrefixField: {
        flex: 1,
        borderWidth: 0,
        backgroundColor: 'transparent',
    },
    emojiSection: {
        marginBottom: 24,
    },
    emojiGrid: {
        flexDirection: 'row',
        flexWrap: 'wrap',
        gap: 12,
    },
    emojiButton: {
        width: 52,
        height: 52,
        borderRadius: 12,
        backgroundColor: '#1F2937',
        alignItems: 'center',
        justifyContent: 'center',
        borderWidth: 2,
        borderColor: 'transparent',
    },
    emojiButtonSelected: {
        borderColor: '#10B981',
        backgroundColor: '#10B98120',
    },
    emoji: {
        fontSize: 24,
    },
    preview: {
        marginBottom: 24,
    },
    previewLabel: {
        fontSize: 14,
        fontFamily: 'Inter-Medium',
        color: '#888888',
        marginBottom: 12,
    },
    previewCard: {
        backgroundColor: '#1F2937',
        borderRadius: 16,
        padding: 20,
        alignItems: 'center',
        borderWidth: 1,
        borderColor: '#1A1A1A',
    },
    previewEmoji: {
        fontSize: 48,
        marginBottom: 12,
    },
    previewName: {
        fontSize: 18,
        fontFamily: 'Inter-SemiBold',
        color: '#FFFFFF',
        marginBottom: 8,
    },
    previewAmount: {
        fontSize: 14,
        fontFamily: 'Inter-Regular',
        color: '#888888',
    },
    footer: {
        padding: 20,
        paddingBottom: 32,
        borderTopWidth: 1,
        borderTopColor: '#1A1A1A',
    },
    createButton: {
        backgroundColor: '#10B981',
        borderRadius: 12,
        paddingVertical: 16,
        alignItems: 'center',
    },
    buttonDisabled: {
        opacity: 0.6,
    },
    createButtonText: {
        fontSize: 16,
        fontFamily: 'Inter-SemiBold',
        color: '#000000',
    },
    labelHint: {
        fontSize: 12,
        color: '#555555',
        marginBottom: 8,
        fontFamily: 'Inter_400Regular',
    },
    dateButton: {
        flexDirection: 'row',
        alignItems: 'center',
        justifyContent: 'space-between',
        backgroundColor: '#1F2937',
        borderRadius: 12,
        paddingHorizontal: 16,
        paddingVertical: 14,
        borderWidth: 1,
        borderColor: '#1A1A1A',
    },
    dateText: {
        fontSize: 16,
        color: '#FFFFFF',
        fontFamily: 'Inter_400Regular',
    },
    datePlaceholder: {
        fontSize: 16,
        color: '#666666',
        fontFamily: 'Inter_400Regular',
    },
    clearDate: {
        fontSize: 16,
        color: '#EF4444',
        paddingLeft: 12,
    },
    datePickerContainer: {
        marginTop: 12,
        backgroundColor: '#1F2937',
        borderRadius: 16,
        overflow: 'hidden',
        borderWidth: 1,
        borderColor: '#2D3748',
    },
    datePicker: {
        height: 200,
    },
    datePickerDone: {
        padding: 14,
        alignItems: 'center',
        borderTopWidth: 1,
        borderTopColor: '#2D3748',
    },
    datePickerDoneText: {
        color: '#10B981',
        fontSize: 16,
        fontWeight: '600',
        fontFamily: 'Inter_600SemiBold',
    },
    previewDate: {
        fontSize: 13,
        color: '#10B981',
        marginTop: 6,
        fontFamily: 'Inter_400Regular',
    },
});
