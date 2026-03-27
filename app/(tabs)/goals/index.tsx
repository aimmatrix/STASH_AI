import { BottomSheetModalProvider } from '@gorhom/bottom-sheet';
import { useFocusEffect } from '@react-navigation/native';
import { useRouter } from 'expo-router';
import { Plus, Star, Trash2 } from 'lucide-react-native';
import { useCallback, useRef, useState } from 'react';
import {
    ActivityIndicator,
    Alert,
    Pressable,
    RefreshControl,
    ScrollView,
    StyleSheet,
    Text,
    View,
} from 'react-native';
import { GestureHandlerRootView } from 'react-native-gesture-handler';
import { AddSavingsBottomSheet, AddSavingsBottomSheetRef } from '../../../components/AddSavingsBottomSheet';
import { GoalProgressCard } from '../../../components/GoalProgressCard';
import { Goal, useGoals } from '../../../hooks/useGoals';
import { getManualWalletBalance } from '../../../lib/wallet';
import { useAuth } from '../../../context/AuthContext';

export default function GoalsScreen() {
    const { goals, loading, refreshing, currencySymbol, currencyCode, refetch, addSavings, deleteGoal, setTopGoal } = useGoals();
    const { user } = useAuth();
    const addSavingsRef = useRef<AddSavingsBottomSheetRef>(null);
    const router = useRouter();
    const [walletBalance, setWalletBalance] = useState<number | undefined>(undefined);

    // Refresh data when screen comes into focus
    useFocusEffect(
        useCallback(() => {
            refetch();
            if (user?.id) {
                getManualWalletBalance(user.id).then(setWalletBalance);
            }
        }, [refetch, user?.id])
    );

    const handleGoalPress = (goal: Goal) => {
        addSavingsRef.current?.open(goal);
    };

    const handleSavingsAdded = async (goalId: string, amount: number): Promise<boolean> => {
        return await addSavings(goalId, amount);
    };

    const handleCreateGoal = () => {
        router.push('/goals/new');
    };

    const handleDeleteGoal = (goal: Goal) => {
        Alert.alert(
            'Delete Goal',
            `Are you sure you want to delete "${goal.name}"? This cannot be undone.`,
            [
                { text: 'Cancel', style: 'cancel' },
                {
                    text: 'Delete',
                    style: 'destructive',
                    onPress: async () => {
                        await deleteGoal(goal.id);
                    },
                },
            ]
        );
    };

    const handleSetTopGoal = async (goal: Goal) => {
        await setTopGoal(goal.id);
    };

    if (loading) {
        return (
            <View style={styles.loadingContainer}>
                <ActivityIndicator size="large" color="#10B981" />
            </View>
        );
    }

    return (
        <GestureHandlerRootView style={{ flex: 1 }}>
            <BottomSheetModalProvider>
                <View style={styles.container}>
                    <ScrollView
                        style={styles.scrollView}
                        contentContainerStyle={styles.content}
                        refreshControl={
                            <RefreshControl
                                refreshing={refreshing}
                                onRefresh={refetch}
                                tintColor="#10B981"
                                colors={['#10B981']}
                            />
                        }
                    >
                        {/* Header */}
                        <View style={styles.header}>
                            <Text style={styles.title}>Your Goals</Text>
                            <Text style={styles.subtitle}>Tap a goal to add savings</Text>
                        </View>

                        {/* Goals List */}
                        {goals.length === 0 ? (
                            <View style={styles.emptyState}>
                                <Text style={styles.emptyEmoji}>🎯</Text>
                                <Text style={styles.emptyTitle}>No Goals Yet</Text>
                                <Text style={styles.emptySubtitle}>
                                    Create your first savings goal to get started
                                </Text>
                                <Pressable
                                    style={styles.createButton}
                                    onPress={handleCreateGoal}
                                    accessible={true}
                                    accessibilityRole="button"
                                    accessibilityLabel="Create your first goal"
                                >
                                    <Text style={styles.createButtonText}>Create Goal</Text>
                                </Pressable>
                            </View>
                        ) : (
                            <View style={styles.goalsList}>
                                {goals.map((goal) => (
                                    <View key={goal.id} style={styles.goalItem}>
                                        <GoalProgressCard
                                            goal={goal}
                                            currencySymbol={currencySymbol}
                                            currencyCode={currencyCode}
                                            onPress={() => handleGoalPress(goal)}
                                            accessibilityLabel={`${goal.name}. Tap to add savings`}
                                        />
                                        <View style={styles.goalActions}>
                                            <Pressable
                                                style={[styles.actionBtn, goal.is_top_goal && styles.actionBtnActive]}
                                                onPress={() => handleSetTopGoal(goal)}
                                                accessible={true}
                                                accessibilityRole="button"
                                                accessibilityLabel={goal.is_top_goal ? `${goal.name} is your top goal` : `Set ${goal.name} as top goal`}
                                            >
                                                <Star
                                                    color={goal.is_top_goal ? '#000' : '#10B981'}
                                                    size={16}
                                                    fill={goal.is_top_goal ? '#000' : 'transparent'}
                                                />
                                                <Text style={[styles.actionBtnText, goal.is_top_goal && styles.actionBtnTextActive]}>
                                                    {goal.is_top_goal ? 'Top Goal' : 'Set as Top'}
                                                </Text>
                                            </Pressable>
                                            <Pressable
                                                style={styles.deleteBtn}
                                                onPress={() => handleDeleteGoal(goal)}
                                                accessible={true}
                                                accessibilityRole="button"
                                                accessibilityLabel={`Delete ${goal.name}`}
                                            >
                                                <Trash2 color="#EF4444" size={16} />
                                                <Text style={styles.deleteBtnText}>Delete</Text>
                                            </Pressable>
                                        </View>
                                    </View>
                                ))}
                            </View>
                        )}
                    </ScrollView>

                    {/* FAB to add new goal */}
                    <Pressable
                        style={styles.fab}
                        onPress={handleCreateGoal}
                        accessible={true}
                        accessibilityRole="button"
                        accessibilityLabel="Create new goal"
                    >
                        <Plus color="#000000" size={28} strokeWidth={2.5} />
                    </Pressable>

                    {/* Add Savings Bottom Sheet */}
                    <AddSavingsBottomSheet
                        ref={addSavingsRef}
                        currencySymbol={currencySymbol}
                        currencyCode={currencyCode}
                        onSavingsAdded={handleSavingsAdded}
                        walletBalance={walletBalance}
                    />
                </View>
            </BottomSheetModalProvider>
        </GestureHandlerRootView>
    );
}

const styles = StyleSheet.create({
    container: {
        flex: 1,
        backgroundColor: '#111827',
    },
    scrollView: {
        flex: 1,
    },
    loadingContainer: {
        flex: 1,
        backgroundColor: '#111827',
        alignItems: 'center',
        justifyContent: 'center',
    },
    content: {
        padding: 20,
        paddingBottom: 100,
    },
    header: {
        marginBottom: 24,
    },
    title: {
        fontSize: 28,
        fontWeight: '700',
        color: '#FFFFFF',
        fontFamily: 'Inter_700Bold',
    },
    subtitle: {
        fontSize: 16,
        color: '#666666',
        marginTop: 4,
        fontFamily: 'Inter_400Regular',
    },
    goalsList: {
        gap: 16,
    },
    emptyState: {
        alignItems: 'center',
        justifyContent: 'center',
        paddingVertical: 60,
    },
    emptyEmoji: {
        fontSize: 64,
        marginBottom: 16,
    },
    emptyTitle: {
        fontSize: 20,
        fontWeight: '600',
        color: '#FFFFFF',
        marginBottom: 8,
        fontFamily: 'Inter_600SemiBold',
    },
    emptySubtitle: {
        fontSize: 16,
        color: '#666666',
        textAlign: 'center',
        fontFamily: 'Inter_400Regular',
        marginBottom: 24,
    },
    createButton: {
        backgroundColor: '#10B981',
        borderRadius: 12,
        paddingVertical: 14,
        paddingHorizontal: 32,
    },
    createButtonText: {
        color: '#000000',
        fontSize: 16,
        fontWeight: '600',
        fontFamily: 'Inter_600SemiBold',
    },
    fab: {
        position: 'absolute',
        bottom: 30,
        right: 20,
        width: 60,
        height: 60,
        borderRadius: 30,
        backgroundColor: '#10B981',
        alignItems: 'center',
        justifyContent: 'center',
        elevation: 8,
        shadowColor: '#10B981',
        shadowOffset: { width: 0, height: 4 },
        shadowOpacity: 0.3,
        shadowRadius: 8,
    },
    goalItem: {
        gap: 8,
    },
    goalActions: {
        flexDirection: 'row',
        gap: 8,
    },
    actionBtn: {
        flex: 1,
        flexDirection: 'row',
        alignItems: 'center',
        justifyContent: 'center',
        gap: 6,
        paddingVertical: 10,
        paddingHorizontal: 12,
        borderRadius: 8,
        borderWidth: 1,
        borderColor: '#10B981',
        backgroundColor: 'transparent',
    },
    actionBtnActive: {
        backgroundColor: '#10B981',
        borderColor: '#10B981',
    },
    actionBtnText: {
        fontSize: 13,
        fontWeight: '500',
        color: '#10B981',
        fontFamily: 'Inter_500Medium',
    },
    actionBtnTextActive: {
        color: '#000000',
    },
    deleteBtn: {
        flexDirection: 'row',
        alignItems: 'center',
        justifyContent: 'center',
        gap: 6,
        paddingVertical: 10,
        paddingHorizontal: 16,
        borderRadius: 8,
        borderWidth: 1,
        borderColor: '#EF4444',
        backgroundColor: 'transparent',
    },
    deleteBtnText: {
        fontSize: 13,
        fontWeight: '500',
        color: '#EF4444',
        fontFamily: 'Inter_500Medium',
    },
});
