// DEPRECATED: Atlas Planner functionality has been merged into chat.tsx
// This tab is hidden from the tab bar via _layout.tsx (href: null)
import { useRouter } from 'expo-router';
import { Lightbulb, Plus, Target } from 'lucide-react-native';
import { useEffect, useRef, useState } from 'react';
import {
    ActivityIndicator,
    Pressable,
    ScrollView,
    StyleSheet,
    Text,
    View,
} from 'react-native';
import BottomSheet from '@gorhom/bottom-sheet';
import { GestureHandlerRootView } from 'react-native-gesture-handler';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { GoalBottomSheet } from '../../components/GoalBottomSheet';
import { PotBottomSheet } from '../../components/PotBottomSheet';
import { ProPaywallModal } from '../../components/ProPaywallModal';
import { useAuth } from '../../context/AuthContext';
import { useCurrency } from '../../context/CurrencyContext';
import { getFinancialAdvice } from '../../lib/gemini_v2';
import { canCreateGoal, canCreatePot } from '../../lib/subscription';
import { supabase } from '../../lib/supabase';

export default function AtlasPlannerScreen() {
    const insets = useSafeAreaInsets();
    const router = useRouter();
    const { user } = useAuth();
    const { currencySymbol } = useCurrency();

    const potSheetRef = useRef<BottomSheet>(null);
    const goalSheetRef = useRef<BottomSheet>(null);

    const [suggestion, setSuggestion] = useState<string | null>(null);
    const [suggestionLoading, setSuggestionLoading] = useState(false);
    const [paywallVisible, setPaywallVisible] = useState(false);

    useEffect(() => {
        loadSuggestion();
    }, []);

    const loadSuggestion = async () => {
        if (!user) return;
        setSuggestionLoading(true);
        try {
            const { data: profile } = await supabase
                .from('profiles')
                .select('monthly_income, currency_symbol')
                .eq('id', user.id)
                .single();

            const income = profile?.monthly_income ?? 0;
            const sym = profile?.currency_symbol ?? currencySymbol ?? '$';

            const prompt = `In one sentence, give a practical saving recommendation for someone earning ${sym}${income}/month. Be specific and actionable.`;
            const advice = await getFinancialAdvice([], '', prompt);
            setSuggestion(advice);
        } catch {
            setSuggestion('Consider setting aside 10% of your income each month into a savings pot.');
        } finally {
            setSuggestionLoading(false);
        }
    };

    const handleCreatePot = async () => {
        if (!user) return;
        const allowed = await canCreatePot(user.id);
        if (!allowed) {
            setPaywallVisible(true);
            return;
        }
        potSheetRef.current?.expand();
    };

    const handleCreateGoal = async () => {
        if (!user) return;
        const allowed = await canCreateGoal(user.id);
        if (!allowed) {
            setPaywallVisible(true);
            return;
        }
        goalSheetRef.current?.expand();
    };

    return (
        <GestureHandlerRootView style={{ flex: 1 }}>
            <View style={[styles.container, { paddingTop: insets.top + 16 }]}>
                <ScrollView contentContainerStyle={styles.content} showsVerticalScrollIndicator={false}>
                    {/* Header */}
                    <View style={styles.header}>
                        <Text style={styles.title}>Atlas Planner</Text>
                        <Text style={styles.subtitle}>Let Atlas help you save smarter</Text>
                    </View>

                    {/* Create a Pot */}
                    <Pressable style={styles.actionCard} onPress={handleCreatePot}>
                        <View style={styles.actionIconBox}>
                            <Text style={{ fontSize: 28 }}>🏦</Text>
                        </View>
                        <View style={styles.actionText}>
                            <Text style={styles.actionTitle}>Create a Pot</Text>
                            <Text style={styles.actionDesc}>Lock away money for a specific purpose</Text>
                        </View>
                        <View style={styles.plusBtn}>
                            <Plus size={20} color="#10B981" />
                        </View>
                    </Pressable>

                    {/* Create a Goal */}
                    <Pressable style={styles.actionCard} onPress={handleCreateGoal}>
                        <View style={styles.actionIconBox}>
                            <Target size={28} color="#3B82F6" />
                        </View>
                        <View style={styles.actionText}>
                            <Text style={styles.actionTitle}>Create a Goal</Text>
                            <Text style={styles.actionDesc}>Set a target amount and track progress</Text>
                        </View>
                        <View style={styles.plusBtn}>
                            <Plus size={20} color="#10B981" />
                        </View>
                    </Pressable>

                    {/* Atlas Suggestion */}
                    <View style={styles.suggestionCard}>
                        <View style={styles.suggestionHeader}>
                            <Lightbulb size={18} color="#FBBF24" />
                            <Text style={styles.suggestionLabel}>Atlas Suggestion</Text>
                        </View>
                        {suggestionLoading ? (
                            <ActivityIndicator color="#FBBF24" style={{ marginTop: 8 }} />
                        ) : (
                            <Text style={styles.suggestionText}>{suggestion}</Text>
                        )}
                        <Pressable style={styles.refreshSuggestion} onPress={loadSuggestion}>
                            <Text style={styles.refreshSuggestionText}>Get new suggestion</Text>
                        </Pressable>
                    </View>
                </ScrollView>
            </View>

            <PotBottomSheet
                ref={potSheetRef}
                onPotAdded={() => {}}
                currencySymbol={currencySymbol}
            />

            <GoalBottomSheet
                ref={goalSheetRef}
                onGoalAdded={() => {}}
                currencySymbol={currencySymbol}
            />

            <ProPaywallModal
                visible={paywallVisible}
                onClose={() => setPaywallVisible(false)}
            />
        </GestureHandlerRootView>
    );
}

const styles = StyleSheet.create({
    container: {
        flex: 1,
        backgroundColor: '#111827',
    },
    content: {
        paddingHorizontal: 20,
        paddingBottom: 40,
        gap: 16,
    },
    header: {
        marginBottom: 8,
    },
    title: {
        fontSize: 28,
        fontWeight: '800',
        color: '#FFFFFF',
        fontFamily: 'Inter_700Bold',
    },
    subtitle: {
        fontSize: 14,
        color: '#9CA3AF',
        fontFamily: 'Inter_400Regular',
        marginTop: 4,
    },
    actionCard: {
        flexDirection: 'row',
        alignItems: 'center',
        backgroundColor: '#1F2937',
        borderRadius: 16,
        padding: 16,
        gap: 14,
        borderWidth: 1,
        borderColor: '#374151',
    },
    actionIconBox: {
        width: 52,
        height: 52,
        borderRadius: 14,
        backgroundColor: 'rgba(16,185,129,0.08)',
        alignItems: 'center',
        justifyContent: 'center',
    },
    actionText: {
        flex: 1,
    },
    actionTitle: {
        fontSize: 16,
        fontWeight: '700',
        color: '#FFFFFF',
        fontFamily: 'Inter_700Bold',
    },
    actionDesc: {
        fontSize: 13,
        color: '#9CA3AF',
        fontFamily: 'Inter_400Regular',
        marginTop: 2,
    },
    plusBtn: {
        width: 36,
        height: 36,
        borderRadius: 18,
        backgroundColor: 'rgba(16,185,129,0.12)',
        alignItems: 'center',
        justifyContent: 'center',
        borderWidth: 1,
        borderColor: 'rgba(16,185,129,0.25)',
    },
    suggestionCard: {
        backgroundColor: '#1F2937',
        borderRadius: 16,
        padding: 16,
        borderWidth: 1,
        borderColor: 'rgba(251,191,36,0.2)',
    },
    suggestionHeader: {
        flexDirection: 'row',
        alignItems: 'center',
        gap: 8,
        marginBottom: 10,
    },
    suggestionLabel: {
        fontSize: 13,
        fontWeight: '700',
        color: '#FBBF24',
        textTransform: 'uppercase',
        letterSpacing: 0.8,
        fontFamily: 'Inter_700Bold',
    },
    suggestionText: {
        fontSize: 15,
        color: '#E5E7EB',
        lineHeight: 22,
        fontFamily: 'Inter_400Regular',
    },
    refreshSuggestion: {
        marginTop: 12,
        alignSelf: 'flex-start',
    },
    refreshSuggestionText: {
        fontSize: 13,
        color: '#FBBF24',
        fontFamily: 'Inter_600SemiBold',
        fontWeight: '600',
    },
});
