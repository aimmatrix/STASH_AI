import BottomSheet from '@gorhom/bottom-sheet';
import { ArrowUp, ChevronLeft, Info } from 'lucide-react-native';
import React, { useEffect, useRef, useState } from 'react';
import { Keyboard, KeyboardAvoidingView, Platform, ScrollView, StyleSheet, View } from 'react-native';
import { Pressable } from './Pressable';
import { TextInput } from './TextInput';
import { Text } from './Text';
import { SimulatorForecast } from './animations/SimulatorForecast';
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
import { translateUiString } from '../lib/i18n/translationStore';
import { accent, border, control, moneyFont, radius, surface, text, type, spacing } from '../constants/designTokens';
import { C } from './chat/chatTokens';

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
        } catch (error) {
            // Keep the question editable; a missing date or failed data load is
            // not a financial verdict and should never look like a shortfall.
            setResult(null);
            setInputError(error instanceof Error ? error.message : 'Could not load the forecast. Please try again.');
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

    // The verdict is the one coloured line on the screen.
    const getStatusColor = (status: SimulationStatus) => {
        switch (status) {
            case 'yes': return accent.base;
            case 'yes_but': return C.amber;
            case 'no': return C.danger;
            default: return accent.base;
        }
    };

    const getStatusTitle = (status: SimulationStatus) => {
        switch (status) {
            case 'yes': return 'Cash remains after bills.';
            case 'yes_but': return 'Possible, with a trade-off.';
            case 'no': return 'This creates a shortfall.';
            default: return 'Analysis Complete';
        }
    };

    const canRun = !!query.trim() && !isSimulating;

    return (
        <KeyboardAvoidingView
            style={styles.container}
            behavior={Platform.OS === 'ios' ? 'padding' : 'height'}
            keyboardVerticalOffset={0}
        >
            {/* Header — same shell as the Atlas thread: no bar, plain title,
                the persona's colour in one 6pt dot. */}
            <View style={[styles.header, { paddingTop: insets.top + 8 }]}>
                <View style={styles.headerSide}>
                    <Pressable
                        onPress={handleBack}
                        hitSlop={8}
                        accessibilityRole="button"
                        accessibilityLabel={translateUiString('Go back')}
                        style={styles.headerButton}
                    >
                        <ChevronLeft size={22} color={text.primary} />
                    </Pressable>
                </View>
                <View style={styles.headerCenter}>
                    <View style={styles.personaDot} />
                    <Text style={styles.headerTitle}>Simulator</Text>
                </View>
                <View style={styles.headerSide} />
            </View>

            <ScrollView
                style={styles.scroll}
                contentContainerStyle={styles.scrollContent}
                keyboardShouldPersistTaps="handled"
            >
                <View style={styles.sandboxNote}>
                    <Info size={14} color={text.weekday} />
                    <Text style={styles.sandboxNoteText}>Forecast only. This never moves or spends real money.</Text>
                </View>

                {/* Whole feature is Pro-only */}
                {!viewerIsPro && <ProGate featureKey="simulator" />}

                {/* The question you asked, as your bubble — the answer below it
                    is plain text on the surface, like Atlas. */}
                {viewerIsPro && (isSimulating || result) && !!query.trim() && (
                    <View style={styles.userRow}>
                        <View style={styles.userBubble}>
                            <Text style={styles.userText}>{query.trim()}</Text>
                        </View>
                    </View>
                )}

                {/* Loading State — B5 coin hops the timeline into the cyan portal */}
                {viewerIsPro && isSimulating && (
                    <Animated.View
                        entering={FadeIn}
                        exiting={FadeOut}
                        style={styles.loadingContainer}
                    >
                        <SimulatorForecast />
                        <Text style={styles.loadingText}>{loadingText}</Text>
                    </Animated.View>
                )}

                {/* Result */}
                {viewerIsPro && result && !isSimulating && (
                    <Animated.View entering={FadeInDown.springify()} style={styles.resultsContainer}>
                        <Text style={[styles.verdict, { color: getStatusColor(result.affordability_status) }]}>
                            {getStatusTitle(result.affordability_status)}
                        </Text>

                        {result.projection && (
                            <View style={styles.projectionContainer}>
                                <Text style={styles.projectionLabel}>Forecast {result.projection.scenario_label ?? 'today'}</Text>
                                {!!result.projection.hypothetical_income && <View style={styles.projectionRow}>
                                    <Text style={styles.projectionLabel}>Hypothetical income</Text>
                                    <Text style={styles.projectionValue}>{formatMoneyAnyCurrency(result.projection.hypothetical_income, result.currency_code)}</Text>
                                </View>}
                                <View
                                    style={styles.projectionRow}
                                    accessible
                                    accessibilityLabel={`Purchase ${formatMoneyAnyCurrency(result.projection.purchase_amount, result.currency_code)}`}
                                >
                                    <Text style={styles.projectionLabel} numberOfLines={1}>Planned spending</Text>
                                    <Text style={styles.projectionValue} numberOfLines={1}>
                                        {formatMoneyAnyCurrency(result.projection.purchase_amount, result.currency_code)}
                                    </Text>
                                </View>
                                <View style={[
                                    styles.projectionRow,
                                    result.projection.obligation_shortfall <= 0 && result.projection.unfunded_amount <= 0 && styles.projectionRowLast,
                                ]} accessible accessibilityLabel={`Cash after this scenario ${formatMoneyAnyCurrency(result.projection.wallet_after_purchase, result.currency_code)}`}>
                                    <Text style={styles.projectionLabel} numberOfLines={1}>Cash after this scenario</Text>
                                    <Text style={[
                                        styles.projectionValue,
                                        result.projection.wallet_after_purchase < 0 && styles.projectionValueNegative,
                                    ]} numberOfLines={1}>
                                        {formatMoneyAnyCurrency(result.projection.wallet_after_purchase, result.currency_code)}
                                    </Text>
                                </View>
                                {result.projection.unfunded_amount > 0 && (
                                    <View style={[
                                        styles.projectionRow,
                                        result.projection.obligation_shortfall <= 0 && styles.projectionRowLast,
                                    ]} accessible accessibilityLabel={`Money not available yet ${formatMoneyAnyCurrency(result.projection.unfunded_amount, result.currency_code)}`}>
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

                        {/* Impact + advice: two plain paragraphs. No heading, no
                            bullets, no glowing callout. */}
                        {result.impact_summary.map((point, index) => (
                            <Text key={index} style={styles.replyText}>{point}</Text>
                        ))}
                        {!!result.ai_whisper && (
                            <Text style={styles.adviceText}>{result.ai_whisper}</Text>
                        )}

                        <View style={styles.actionsContainer}>
                            {result.projection && (
                                <Pressable
                                    style={styles.primaryActionBtn}
                                    onPress={handleCreateSinkingFund}
                                    accessibilityRole="button"
                                    accessibilityLabel={translateUiString('Create a savings goal for this purchase')}
                                >
                                    <Text style={styles.primaryActionText}>Create a Sinking Fund for this</Text>
                                </Pressable>
                            )}
                            <Pressable
                                style={styles.secondaryActionBtn}
                                onPress={resetSimulation}
                                accessibilityRole="button"
                                accessibilityLabel={translateUiString('Ask another question')}
                            >
                                <Text style={styles.secondaryActionText}>Ask another question</Text>
                            </Pressable>
                        </View>
                    </Animated.View>
                )}
            </ScrollView>

            {/* Composer — the same single 52pt field as the Atlas thread. */}
            {viewerIsPro && !result && !isSimulating && (
                <View style={[styles.inputContainer, { paddingBottom: Math.max(insets.bottom, 10) + 8 }]}>
                    {inputError && (
                        <Text style={styles.inputError} accessibilityRole="alert">{inputError}</Text>
                    )}
                    <View style={[styles.composerField, isSimulating && styles.composerFieldDisabled]}>
                        <TextInput
                            style={styles.textInput}
                            placeholder={translateUiString('What if I…')}
                            placeholderTextColor={text.muted}
                            value={query}
                            onChangeText={(t) => {
                                setQuery(t);
                                if (inputError) setInputError(null);
                            }}
                            multiline
                            maxLength={150}
                            editable={!isSimulating}
                            onSubmitEditing={handleSimulate}
                            accessibilityLabel={translateUiString('Describe a purchase to simulate')}
                        />
                        <View style={styles.composerAction}>
                            <Pressable
                                style={[styles.sendButton, !canRun && styles.sendButtonDisabled]}
                                onPress={handleSimulate}
                                disabled={!canRun}
                                accessibilityRole="button"
                                accessibilityLabel={translateUiString('Run simulation')}
                            >
                                <ArrowUp size={18} color={accent.onAccent} strokeWidth={2.5} />
                            </Pressable>
                        </View>
                    </View>
                </View>
            )}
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
        backgroundColor: surface.screen,
    },
    header: {
        flexDirection: 'row',
        alignItems: 'center',
        paddingHorizontal: 12,
        paddingBottom: 12,
        minHeight: 52,
    },
    headerSide: {
        flex: 1,
        flexDirection: 'row',
        alignItems: 'center',
        minWidth: 0,
    },
    headerButton: {
        width: 36,
        height: 36,
        alignItems: 'center',
        justifyContent: 'center',
    },
    headerCenter: {
        flexDirection: 'row',
        alignItems: 'center',
        gap: 6,
        paddingHorizontal: 8,
    },
    personaDot: {
        width: 6,
        height: 6,
        borderRadius: 3,
        backgroundColor: C.simAccent,
    },
    headerTitle: {
        fontSize: 17,
        lineHeight: 22,
        fontWeight: '700',
        letterSpacing: -0.2,
        color: text.primary,
        fontFamily: 'Inter_700Bold',
    },
    scroll: {
        flex: 1,
    },
    scrollContent: {
        paddingHorizontal: 16,
        paddingBottom: 24,
        flexGrow: 1,
    },
    sandboxNote: {
        flexDirection: 'row',
        alignItems: 'center',
        justifyContent: 'center',
        gap: 7,
        paddingVertical: 4,
        marginBottom: 8,
    },
    sandboxNoteText: {
        fontSize: 12,
        lineHeight: 16,
        color: text.weekday,
        fontFamily: 'Inter_400Regular',
    },
    userRow: {
        alignItems: 'flex-end',
        marginTop: 14,
    },
    userBubble: {
        maxWidth: '82%',
        paddingVertical: 10,
        paddingHorizontal: 14,
        borderRadius: 18,
        borderBottomRightRadius: 5,
        backgroundColor: accent.base,
    },
    userText: {
        color: accent.onAccent,
        fontSize: 16,
        lineHeight: 24,
        fontFamily: 'Inter_400Regular',
    },
    loadingContainer: {
        marginTop: 32,
        alignItems: 'center',
        gap: 12,
    },
    loadingText: {
        ...type.label,
        color: text.secondary,
        fontFamily: 'Inter_400Regular',
    },
    resultsContainer: {
        marginTop: 14,
        gap: 14,
    },
    verdict: {
        fontSize: 16,
        lineHeight: 23,
        fontFamily: 'Inter_600SemiBold',
    },
    projectionContainer: {
        borderRadius: radius.panel,
        paddingHorizontal: 16,
        paddingVertical: 4,
        backgroundColor: surface.card,
        borderWidth: 1,
        borderColor: border.hairline,
    },
    projectionRow: {
        minHeight: 48,
        flexDirection: 'row',
        alignItems: 'center',
        justifyContent: 'space-between',
        gap: 12,
        borderBottomWidth: 1,
        borderBottomColor: border.divider,
    },
    projectionRowLast: {
        borderBottomWidth: 0,
    },
    projectionLabel: {
        ...type.label,
        flexShrink: 1,
        color: text.secondary,
        fontFamily: 'Inter_400Regular',
    },
    projectionValue: {
        fontSize: 15,
        lineHeight: 20,
        color: text.bright,
        fontFamily: moneyFont,
        textAlign: 'right',
    },
    projectionValueNegative: {
        color: C.danger,
    },
    replyText: {
        fontSize: 16,
        lineHeight: 23,
        color: text.primary,
        fontFamily: 'Inter_400Regular',
        maxWidth: '86%',
    },
    adviceText: {
        ...type.body,
        color: text.secondary,
        fontFamily: 'Inter_400Regular',
        maxWidth: '86%',
    },
    actionsContainer: {
        marginTop: spacing.formToAction - 14,
        gap: 4,
    },
    primaryActionBtn: {
        minHeight: control.height,
        borderRadius: radius.control,
        backgroundColor: accent.base,
        alignItems: 'center',
        justifyContent: 'center',
        paddingHorizontal: 16,
    },
    primaryActionText: {
        ...type.button,
        color: accent.onAccent,
        fontFamily: 'Inter_600SemiBold',
    },
    secondaryActionBtn: {
        minHeight: control.height,
        alignItems: 'center',
        justifyContent: 'center',
    },
    secondaryActionText: {
        ...type.button,
        color: accent.light,
        fontFamily: 'Inter_600SemiBold',
    },
    inputContainer: {
        paddingHorizontal: 16,
        paddingTop: 8,
        backgroundColor: surface.screen,
    },
    inputError: {
        ...type.label,
        color: C.danger,
        fontFamily: 'Inter_400Regular',
        paddingHorizontal: 8,
        paddingBottom: 8,
    },
    composerField: {
        flexDirection: 'row',
        alignItems: 'flex-end',
        minHeight: control.height,
        borderRadius: control.height / 2,
        backgroundColor: surface.card,
        borderWidth: 1,
        borderColor: border.hairline,
        paddingLeft: 12,
        paddingRight: 4,
    },
    composerFieldDisabled: {
        opacity: 0.5,
    },
    textInput: {
        flex: 1,
        minHeight: control.height - 2,
        backgroundColor: 'transparent',
        paddingHorizontal: 8,
        paddingVertical: Platform.OS === 'ios' ? 14 : 12,
        maxHeight: 100,
        color: text.primary,
        fontSize: 16,
        lineHeight: 22,
        fontFamily: 'Inter_400Regular',
    },
    composerAction: {
        width: 44,
        height: control.height - 2,
        alignItems: 'center',
        justifyContent: 'center',
        flexShrink: 0,
    },
    sendButton: {
        width: 36,
        height: 36,
        borderRadius: 18,
        backgroundColor: accent.base,
        alignItems: 'center',
        justifyContent: 'center',
    },
    sendButtonDisabled: {
        backgroundColor: surface.track,
        opacity: 0.5,
    },
});
