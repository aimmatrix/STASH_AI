import { LinearGradient } from 'expo-linear-gradient';
import BottomSheet from '@gorhom/bottom-sheet';
import { ArrowRight, ChevronLeft, Info, Plus } from 'lucide-react-native';
import React, { useEffect, useRef, useState } from 'react';
import { Keyboard, KeyboardAvoidingView, Platform, ScrollView, StyleSheet, View } from 'react-native';
import { Pressable } from './Pressable';
import { TextInput } from './TextInput';
import { Text } from './Text';
import { SimulatorForecast } from './animations/SimulatorForecast';
import { KeyboardDoneBar } from './KeyboardDoneBar';
import Animated, { FadeIn, FadeInDown, FadeOut } from 'react-native-reanimated';
import { useAuth } from '../context/AuthContext';
import { useCurrency } from '../context/CurrencyContext';
import { useProStatus } from '../context/ProStatusContext';
import { ProGate } from './ProGate';
import { simulatePurchase, type SimulationResult as SimulatorResult } from '../lib/simulator';
import { deriveSimulationStatus, extractHypotheticalAmount, type SimulationStatus } from '../lib/simulationProjection';
import { formatMoneyAnyCurrency } from '../constants/Currencies';
import { useRouter } from 'expo-router';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { GoalBottomSheet } from './GoalBottomSheet';

const SIMULATION_INPUT_ACCESSORY_ID = 'simulationInput';

type SimulationViewResult = Omit<SimulatorResult, 'impact_summary'> & {
    affordability_status: SimulationStatus;
    impact_summary: string[];
};

export function SimulationScreen() {
    const { user } = useAuth();
    const { currencyCode, currencySymbol } = useCurrency();
    const { viewerIsPro } = useProStatus();
    const router = useRouter();
    const insets = useSafeAreaInsets();
    const goalSheetRef = useRef<BottomSheet>(null);
    // Opened as a pushed screen from the Chat hub (tab header hidden), so render
    // our own back affordance. Fall back to the Chat hub for deep-link entry.
    const handleBack = () => {
        if (router.canGoBack()) router.back();
        else router.replace('/chat' as never);
    };
    const [query, setQuery] = useState('');
    const [inputError, setInputError] = useState<string | null>(null);
    const [isSimulating, setIsSimulating] = useState(false);
    const [loadingText, setLoadingText] = useState('Checking obligations...');
    const [result, setResult] = useState<SimulationViewResult | null>(null);

    const animationTexts = [
        'Checking obligations...',
        'Calculating pot impacts...',
        'Peering into the future...',
        'Synthesizing insights...',
    ];

    // Cycle loading text
    useEffect(() => {
        let interval: ReturnType<typeof setInterval>;
        if (isSimulating) {
            let i = 0;
            interval = setInterval(() => {
                i = (i + 1) % animationTexts.length;
                setLoadingText(animationTexts[i]);
            }, 2000);
        }
        return () => clearInterval(interval);
        // eslint-disable-next-line react-hooks/exhaustive-deps
    }, [isSimulating]);

    const handleSimulate = async () => {
        if (!viewerIsPro) return;
        if (!query.trim() || !user) return;

        const amount = extractHypotheticalAmount(query, currencySymbol, currencyCode);
        if (amount === null) {
            Keyboard.dismiss();
            setInputError('Add the purchase price so I can verify the forecast — for example, “spend 5000 on a car”.');
            return;
        }

        Keyboard.dismiss();
        setInputError(null);
        setIsSimulating(true);
        setResult(null);

        try {
            const raw = await simulatePurchase(user.id, query);

            const affordability_status = deriveSimulationStatus(raw.is_affordable, raw.ai_whisper);

            setResult({
                is_affordable: raw.is_affordable,
                affordability_status,
                impact_summary: [raw.impact_summary],
                ai_whisper: raw.ai_whisper,
                projection: raw.projection,
                currency_code: raw.currency_code,
            });
        } catch {
            setResult({
                is_affordable: false,
                affordability_status: 'no',
                impact_summary: ['Unable to run simulation at this time.'],
                ai_whisper: 'Something went sideways. Your wallet is safe for now.',
                projection: null,
                currency_code: currencyCode,
            });
        } finally {
            setIsSimulating(false);
        }
    };

    const handleCreateSinkingFund = () => {
        goalSheetRef.current?.expand();
    };

    const resetSimulation = () => {
        setResult(null);
        setQuery('');
        setInputError(null);
    };

    const getStatusColor = (status: SimulationStatus) => {
        switch (status) {
            case 'yes': return '#10B981'; // Emerald
            case 'yes_but': return '#F59E0B'; // Amber
            case 'no': return '#EF4444'; // Crimson
            default: return '#10B981';
        }
    };

    const getStatusTitle = (status: SimulationStatus) => {
        switch (status) {
            case 'yes': return 'This fits.';
            case 'yes_but': return 'Possible, with a trade-off.';
            case 'no': return 'This creates a shortfall.';
            default: return 'Analysis Complete';
        }
    };

    return (
        <KeyboardAvoidingView
            style={styles.container}
            behavior={Platform.OS === 'ios' ? 'padding' : 'height'}
            keyboardVerticalOffset={Platform.OS === 'ios' ? 0 : 0}
        >
            <ScrollView
                contentContainerStyle={styles.scrollContent}
                keyboardShouldPersistTaps="handled"
            >
                {/* Back button — this screen is pushed from the Chat hub */}
                <Pressable
                    onPress={handleBack}
                    hitSlop={12}
                    accessibilityRole="button"
                    accessibilityLabel="Go back"
                    style={[styles.backBtn, { marginTop: insets.top }]}
                >
                    <ChevronLeft size={26} color="#FFFFFF" />
                </Pressable>

                {/* Header */}
                <View style={styles.header}>
                    <Text style={styles.title}>Time Travel Simulator 🔮</Text>
                    <Text style={styles.subtitle}>Try any purchase — even money you do not have yet — and see the future impact.</Text>
                    <View style={styles.sandboxNote}>
                        <Info size={14} color="#22D3EE" />
                        <Text style={styles.sandboxNoteText}>Forecast only. This never moves or spends real money.</Text>
                    </View>
                </View>

                {/* Whole feature is Pro-only */}
                {!viewerIsPro && <ProGate featureKey="simulator" />}

                {/* Loading State — B5 coin hops the timeline into the cyan portal */}
                {viewerIsPro && isSimulating && (
                    <Animated.View
                        entering={FadeIn}
                        exiting={FadeOut}
                        style={styles.loadingContainer}
                    >
                        <SimulatorForecast />
                        <Text style={styles.simLoadingTitle}>Simulating your future…</Text>
                        <Text style={styles.loadingText}>{loadingText}</Text>
                    </Animated.View>
                )}

                {/* Results Card */}
                {viewerIsPro && result && !isSimulating && (
                    <Animated.View entering={FadeInDown.springify()} style={styles.resultsContainer}>
                        {/* Status Header */}
                        <View style={[
                            styles.resultHeader,
                            { borderLeftColor: getStatusColor(result.affordability_status) }
                        ]}>
                            <Text style={[
                                styles.resultTitle,
                                { color: getStatusColor(result.affordability_status) }
                            ]}>
                                {getStatusTitle(result.affordability_status)}
                            </Text>
                        </View>

                        {result.projection && (
                            <View style={styles.projectionContainer}>
                                <View
                                    style={styles.projectionRow}
                                    accessible
                                    accessibilityLabel={`Purchase ${formatMoneyAnyCurrency(result.projection.purchase_amount, result.currency_code)}`}
                                >
                                    <Text style={styles.projectionLabel} numberOfLines={1}>Purchase</Text>
                                    <Text style={styles.projectionValue} numberOfLines={1}>
                                        {formatMoneyAnyCurrency(result.projection.purchase_amount, result.currency_code)}
                                    </Text>
                                </View>
                                <View style={[
                                    styles.projectionRow,
                                    result.projection.obligation_shortfall <= 0 && styles.projectionRowLast,
                                ]} accessible accessibilityLabel={`Cash after if bought today ${formatMoneyAnyCurrency(result.projection.wallet_after_purchase, result.currency_code)}`}>
                                    <Text style={styles.projectionLabel} numberOfLines={1}>Cash after if bought today</Text>
                                    <Text style={[
                                        styles.projectionValue,
                                        result.projection.wallet_after_purchase < 0 && styles.projectionValueNegative,
                                    ]} numberOfLines={1}>
                                        {formatMoneyAnyCurrency(result.projection.wallet_after_purchase, result.currency_code)}
                                    </Text>
                                </View>
                                {result.projection.unfunded_amount > 0 && (
                                    <View style={styles.projectionRow} accessible accessibilityLabel={`Money not available yet ${formatMoneyAnyCurrency(result.projection.unfunded_amount, result.currency_code)}`}>
                                        <Text style={styles.projectionLabel} numberOfLines={1}>Money not available yet</Text>
                                        <Text style={[styles.projectionValue, styles.projectionValueNegative]} numberOfLines={1}>
                                            {formatMoneyAnyCurrency(result.projection.unfunded_amount, result.currency_code)}
                                        </Text>
                                    </View>
                                )}
                                {result.projection.obligation_shortfall > 0 && (
                                    <View style={[styles.projectionRow, styles.projectionRowLast]} accessible accessibilityLabel={`Shortfall after bills ${formatMoneyAnyCurrency(result.projection.obligation_shortfall, result.currency_code)}`}>
                                        <Text style={styles.projectionLabel} numberOfLines={1}>Shortfall after bills</Text>
                                        <Text style={[styles.projectionValue, styles.projectionValueNegative]} numberOfLines={1}>
                                            {formatMoneyAnyCurrency(result.projection.obligation_shortfall, result.currency_code)}
                                        </Text>
                                    </View>
                                )}
                            </View>
                        )}

                        {/* Impact Summary */}
                        <View style={styles.summaryContainer}>
                            <Text style={styles.sectionTitle}>Expected Impact:</Text>
                            {result.impact_summary.map((point, index) => (
                                <View key={index} style={styles.bulletRow}>
                                    <View style={styles.bulletPoint} />
                                    <Text style={styles.bulletText}>{point}</Text>
                                </View>
                            ))}
                        </View>

                        {/* Stash AI Advice Callout */}
                        <View style={styles.glowWrapper}>
                            <LinearGradient
                                colors={['rgba(16, 185, 129, 0.15)', 'transparent']}
                                style={styles.aiCalloutBackground}
                            />
                            <View style={styles.aiCalloutContent}>
                                <View style={styles.aiHeader}>
                                    <Info size={16} color="#10B981" />
                                    <Text style={styles.aiHeaderTitle}>Stash AI Advice</Text>
                                </View>
                                <Text style={styles.aiAdviceText}>{result.ai_whisper}</Text>
                            </View>
                        </View>

                        {/* Action Buttons */}
                        <View style={styles.actionsContainer}>
                            {result.projection && (
                                <Pressable
                                    style={styles.primaryActionBtn}
                                    onPress={handleCreateSinkingFund}
                                    accessibilityRole="button"
                                    accessibilityLabel="Create a savings goal for this purchase"
                                >
                                    <Plus size={18} color="#000000" />
                                    <Text style={styles.primaryActionText}>Create a Sinking Fund for this</Text>
                                </Pressable>
                            )}

                            <Pressable
                                style={styles.secondaryActionBtn}
                                onPress={resetSimulation}
                            >
                                <Text style={styles.secondaryActionText}>Ask another question</Text>
                            </Pressable>
                        </View>
                    </Animated.View>
                )}

            </ScrollView>

            {/* Input Area anchored to bottom */}
            {viewerIsPro && !result && (
                <View style={[
                    styles.inputContainer,
                    isSimulating && styles.inputContainerDisabled
                ]}>
                    {inputError && (
                        <Text style={styles.inputError} accessibilityRole="alert">{inputError}</Text>
                    )}
                    <View style={styles.inputRow}>
                        <TextInput
                            style={styles.textInput}
                            placeholder="What are you planning to buy? (e.g. £1,200 MacBook in Oct)"
                            placeholderTextColor="#666666"
                            value={query}
                            onChangeText={(text) => {
                                setQuery(text);
                                if (inputError) setInputError(null);
                            }}
                            multiline
                            maxLength={150}
                            editable={!isSimulating}
                            onSubmitEditing={handleSimulate}
                            inputAccessoryViewID={SIMULATION_INPUT_ACCESSORY_ID}
                        />
                        <Pressable
                            style={[
                                styles.sendButton,
                                (!query.trim() || isSimulating) && styles.sendButtonDisabled
                            ]}
                            onPress={handleSimulate}
                            disabled={!query.trim() || isSimulating}
                            accessibilityRole="button"
                            accessibilityLabel="Run simulation"
                        >
                            <ArrowRight size={20} color={query.trim() && !isSimulating ? "#000000" : "#666666"} />
                        </Pressable>
                    </View>
                </View>
            )}
            <KeyboardDoneBar nativeID={SIMULATION_INPUT_ACCESSORY_ID} />
            <GoalBottomSheet
                ref={goalSheetRef}
                onGoalAdded={() => {}}
                currencySymbol={currencySymbol}
                initialName="Planned purchase fund"
                initialTargetAmount={result?.projection ? String(result.projection.purchase_amount) : ''}
                initialTargetDate={null}
            />
        </KeyboardAvoidingView>
    );
}

const styles = StyleSheet.create({
    container: {
        flex: 1,
        backgroundColor: '#111827',
    },
    scrollContent: {
        padding: 20,
        paddingBottom: 170, // space for fixed input + validation message
        flexGrow: 1,
    },
    backBtn: {
        width: 40,
        height: 40,
        borderRadius: 20,
        alignItems: 'center',
        justifyContent: 'center',
        marginLeft: -8,
        marginBottom: 4,
    },
    header: {
        marginTop: 8,
        marginBottom: 32,
    },
    title: {
        fontSize: 32,
        fontWeight: '700',
        color: '#FFFFFF',
        fontFamily: 'Inter_700Bold',
        marginBottom: 8,
    },
    subtitle: {
        fontSize: 16,
        color: '#888888',
        fontFamily: 'Inter_400Regular',
    },
    sandboxNote: {
        flexDirection: 'row',
        alignItems: 'center',
        alignSelf: 'flex-start',
        gap: 7,
        marginTop: 14,
        paddingHorizontal: 11,
        paddingVertical: 8,
        borderRadius: 10,
        borderWidth: 1,
        borderColor: 'rgba(34, 211, 238, 0.28)',
        backgroundColor: 'rgba(34, 211, 238, 0.08)',
    },
    sandboxNoteText: {
        color: '#BAE6FD',
        fontSize: 12,
        fontFamily: 'Inter_500Medium',
    },
    // Loading State
    loadingContainer: {
        flex: 1,
        marginTop: 56,
        alignItems: 'center',
        gap: 12,
    },
    simLoadingTitle: {
        color: '#FFFFFF',
        fontSize: 20,
        fontWeight: '700',
        fontFamily: 'Inter_700Bold',
        letterSpacing: -0.2,
        marginTop: 8,
    },
    skeletonHeader: {
        height: 32,
        width: '40%',
        backgroundColor: '#1A1A1A',
        borderRadius: 8,
        marginBottom: 16,
    },
    skeletonLineItem: {
        height: 16,
        width: '100%',
        backgroundColor: '#1A1A1A',
        borderRadius: 4,
    },
    loadingTextContainer: {
        flexDirection: 'row',
        alignItems: 'center',
        marginTop: 32,
        gap: 12,
    },
    loadingText: {
        color: '#10B981',
        fontSize: 14,
        fontFamily: 'Inter_600SemiBold',
        fontWeight: '600',
    },
    // Results
    resultsContainer: {
        flex: 1,
        marginTop: 16,
    },
    resultHeader: {
        borderLeftWidth: 4,
        paddingLeft: 16,
        marginBottom: 24,
    },
    resultTitle: {
        fontSize: 24,
        fontWeight: '700',
        fontFamily: 'Inter_700Bold',
    },
    projectionContainer: {
        marginBottom: 20,
        borderRadius: 14,
        paddingHorizontal: 16,
        backgroundColor: '#172033',
        borderWidth: 1,
        borderColor: 'rgba(34, 211, 238, 0.25)',
    },
    projectionRow: {
        minHeight: 48,
        flexDirection: 'row',
        alignItems: 'center',
        justifyContent: 'space-between',
        borderBottomWidth: StyleSheet.hairlineWidth,
        borderBottomColor: '#334155',
    },
    projectionRowLast: {
        borderBottomWidth: 0,
    },
    projectionLabel: {
        flex: 1,
        flexShrink: 1,
        marginRight: 12,
        color: '#94A3B8',
        fontSize: 13,
        fontFamily: 'Inter_500Medium',
    },
    projectionValue: {
        flexShrink: 1,
        textAlign: 'right',
        color: '#F8FAFC',
        fontSize: 15,
        fontWeight: '700',
        fontFamily: 'Inter_700Bold',
    },
    projectionValueNegative: {
        color: '#F87171',
    },
    summaryContainer: {
        marginBottom: 24,
        backgroundColor: '#1F2937',
        padding: 20,
        borderRadius: 16,
        borderWidth: 1,
        borderColor: '#222222',
    },
    sectionTitle: {
        fontSize: 16,
        fontWeight: '600',
        color: '#FFFFFF',
        fontFamily: 'Inter_600SemiBold',
        marginBottom: 16,
    },
    bulletRow: {
        flexDirection: 'row',
        alignItems: 'flex-start',
        marginBottom: 12,
        gap: 12,
    },
    bulletPoint: {
        width: 6,
        height: 6,
        borderRadius: 3,
        backgroundColor: '#10B981',
        marginTop: 6,
    },
    bulletText: {
        flex: 1,
        fontSize: 14,
        color: '#E2E8F0',
        lineHeight: 20,
        fontFamily: 'Inter_400Regular',
    },
    // AI Callout
    glowWrapper: {
        borderRadius: 16,
        overflow: 'hidden',
        borderWidth: 1,
        borderColor: 'rgba(16, 185, 129, 0.3)',
        backgroundColor: '#0A1A14', // very dark green
        marginBottom: 32,

        // Glow effect
        shadowColor: "#10B981",
        shadowOffset: { width: 0, height: 0 },
        shadowOpacity: 0.2,
        shadowRadius: 10,
        elevation: 5,
    },
    aiCalloutBackground: {
        ...StyleSheet.absoluteFillObject,
    },
    aiCalloutContent: {
        padding: 20,
    },
    aiHeader: {
        flexDirection: 'row',
        alignItems: 'center',
        gap: 8,
        marginBottom: 12,
    },
    aiHeaderTitle: {
        color: '#10B981',
        fontSize: 12,
        fontWeight: '700',
        textTransform: 'uppercase',
        letterSpacing: 1,
        fontFamily: 'Inter_700Bold',
    },
    aiAdviceText: {
        fontSize: 15,
        color: '#FFFFFF',
        lineHeight: 22,
        fontFamily: 'Inter_400Regular',
    },
    // Actions
    actionsContainer: {
        gap: 12,
        marginBottom: 20,
    },
    primaryActionBtn: {
        backgroundColor: '#10B981',
        flexDirection: 'row',
        alignItems: 'center',
        justifyContent: 'center',
        padding: 18,
        borderRadius: 12,
        gap: 8,
    },
    primaryActionText: {
        color: '#000000',
        fontSize: 16,
        fontWeight: '600',
        fontFamily: 'Inter_600SemiBold',
    },
    secondaryActionBtn: {
        backgroundColor: 'transparent',
        alignItems: 'center',
        justifyContent: 'center',
        padding: 18,
        borderRadius: 12,
        borderWidth: 1,
        borderColor: '#333333',
    },
    secondaryActionText: {
        color: '#FFFFFF',
        fontSize: 16,
        fontWeight: '600',
        fontFamily: 'Inter_600SemiBold',
    },
    // Input Area
    inputContainer: {
        position: 'absolute',
        bottom: 0,
        left: 0,
        right: 0,
        backgroundColor: '#1F2937',
        borderTopWidth: 1,
        borderTopColor: '#222222',
        padding: 16,
        paddingBottom: Platform.OS === 'ios' ? 34 : 16,
    },
    inputRow: {
        flexDirection: 'row',
        alignItems: 'center',
        gap: 12,
    },
    inputError: {
        color: '#FCA5A5',
        fontSize: 12,
        lineHeight: 17,
        fontFamily: 'Inter_500Medium',
        marginBottom: 10,
    },
    inputContainerDisabled: {
        opacity: 0.5,
    },
    textInput: {
        flex: 1,
        backgroundColor: '#111827',
        borderRadius: 20,
        paddingHorizontal: 16,
        paddingTop: 14,
        paddingBottom: 14,
        color: '#FFFFFF',
        fontSize: 15,
        borderWidth: 1,
        borderColor: '#333333',
        maxHeight: 100,
        fontFamily: 'Inter_400Regular',
    },
    sendButton: {
        width: 44,
        height: 44,
        borderRadius: 22,
        backgroundColor: '#10B981',
        alignItems: 'center',
        justifyContent: 'center',
    },
    sendButtonDisabled: {
        backgroundColor: '#222222',
    }
});
