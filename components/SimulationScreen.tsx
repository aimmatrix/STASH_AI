import BottomSheet from '@gorhom/bottom-sheet';
import { isWhiteTheme } from '../lib/theme/applyTheme';
import { WHITE_FAINT } from '../lib/theme/themeColors';
import { ArrowUp, ChevronLeft, Info } from 'lucide-react-native';
import React, { useCallback, useEffect, useRef, useState } from 'react';
import { AccessibilityInfo, Keyboard, KeyboardAvoidingView, Platform, ScrollView, StyleSheet, TextInput as RNTextInput, View } from 'react-native';
import { Pressable } from './Pressable';
import { TextInput } from './TextInput';
import { Text } from './Text';
import { Disclosure } from './ui/Disclosure';
import { SimulatorForecast } from './animations/SimulatorForecast';
import Animated, { FadeIn, FadeInDown, FadeOut } from 'react-native-reanimated';
import { useAuth } from '../context/AuthContext';
import { useCurrency } from '../context/CurrencyContext';
import { useNetwork } from '../context/NetworkContext';
import { useProStatus } from '../context/ProStatusContext';
import { ProGate } from './ProGate';
import { SimulationNeedsBalanceError, simulatePurchase, type SimulationResult as SimulatorResult } from '../lib/simulator';
import {
    MAX_HYPOTHETICAL_AMOUNT,
    deriveSimulationStatus,
    extractHypotheticalAmount,
    type SimulationStatus,
} from '../lib/simulationProjection';
import { clearSimulatorDraft, getSimulatorDraft, setSimulatorDraft } from '../lib/simulatorDraft';
import { SIMULATOR_EXAMPLE_TEMPLATE, buildSimulatorExample, exceedsMaxSimulationAmount, hasCommaDecimal } from '../lib/simulatorExample';
import { requestBalanceCheckInOpen } from '../lib/balanceCheckInEvents';
import { formatUiMoney } from '../lib/i18n/formatting';
import { useUiLanguage } from '../lib/i18n/useUiLanguage';
import { onLanguageChange } from '../lib/languageService';
import { useRouter } from 'expo-router';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { GoalBottomSheet } from './GoalBottomSheet';
import { getActiveTranslationLanguage, translateUiString } from '../lib/i18n/translationStore';
import { accent, border, control, moneyFont, radius, surface, text, type, spacing } from '../constants/designTokens';
import { C } from './chat/chatTokens';

type SimulationViewResult = SimulatorResult & {
    affordability_status: SimulationStatus;
};

type ScreenError = { kind: 'validation' | 'needs_balance' | 'failed'; message: string };

// Large text: the header must stay one row (the back button collapsed beside a
// wrapped title at the largest size), and the pinned composer must not eat the
// screen. Body copy and the forecast rows scale freely.
const HEADER_MAX_SCALE = 1.3;
const COMPOSER_MAX_SCALE = 1.6;

/** A forecast that has not answered in this long is treated as failed. */
const REQUEST_TIMEOUT_MS = 45_000;

class ForecastTimeoutError extends Error {
    constructor() {
        super('The forecast took too long. Check your connection and try again.');
        this.name = 'ForecastTimeoutError';
    }
}

const isNeedsBalanceError = (error: unknown): boolean =>
    error instanceof SimulationNeedsBalanceError
    || (typeof error === 'object' && error !== null && (error as { code?: unknown }).code === 'needs_balance');

/** 'YYYY-MM-DD' parsed as a LOCAL calendar date (new Date('YYYY-MM-DD') is UTC). */
function parseLocalYmd(ymd: string): Date | null {
    const m = /^(\d{4})-(\d{2})-(\d{2})$/.exec(ymd);
    if (!m) return null;
    const date = new Date(Number(m[1]), Number(m[2]) - 1, Number(m[3]));
    return Number.isNaN(date.getTime()) ? null : date;
}

function localTodayYmd(now = new Date()): string {
    const pad = (n: number) => String(n).padStart(2, '0');
    return `${now.getFullYear()}-${pad(now.getMonth() + 1)}-${pad(now.getDate())}`;
}

function formatShortDate(ymd: string): string {
    const date = parseLocalYmd(ymd);
    if (!date) return ymd;
    const lang = getActiveTranslationLanguage();
    return date.toLocaleDateString(lang === 'en' ? undefined : lang, { weekday: 'short', day: 'numeric', month: 'short' });
}

const fill = (template: string, vars: Record<string, string>) =>
    Object.entries(vars).reduce((acc, [token, value]) => acc.split(`{${token}}`).join(value), template);

/** The named explanation. In the result view it also carries the generated impact prose. */
function ForecastExplainer({ impact }: { impact?: string }) {
    return (
        <Disclosure title="How the forecast works">
            <View style={styles.explainer}>
                <Text style={styles.explainerLine}>It starts from your spendable cash: your wallet plus linked current accounts.</Text>
                <Text style={styles.explainerLine}>It takes off bills due before the date you mention, or in the next 30 days.</Text>
                <Text style={styles.explainerLine}>Savings pots, goal money and credit limits are left out.</Text>
                <Text style={styles.explainerLine}>Future salary is not added. Money coming in only counts if you write it, like “if I get paid 500”.</Text>
                <Text style={styles.explainerLine}>Dates and income are read in English, like “next Friday” or “in 2 weeks”. Without a date, the forecast is for today.</Text>
                <Text style={styles.explainerLine}>This is an estimate, not a promise.</Text>
                {!!impact && <Text style={styles.explainerLine} translate={false}>{impact}</Text>}
            </View>
        </Disclosure>
    );
}

export function SimulationScreen() {
    const language = useUiLanguage();
    const { user } = useAuth();
    const { currencyCode, currencySymbol } = useCurrency();
    const { viewerIsPro } = useProStatus();
    const { isOnline } = useNetwork();
    const router = useRouter();
    const insets = useSafeAreaInsets();
    const goalSheetRef = useRef<BottomSheet>(null);
    const inputRef = useRef<RNTextInput>(null);
    // Opened as a pushed screen from the Chat hub (tab header hidden), so render
    // our own back affordance. Fall back to the Chat hub for deep-link entry.
    const handleBack = () => {
        if (router.canGoBack()) router.back();
        else router.replace('/chat' as never);
    };
    const userId = user?.id ?? null;
    const [query, setQuery] = useState(() => (userId ? getSimulatorDraft(userId) : ''));
    const [error, setError] = useState<ScreenError | null>(null);
    const [isSimulating, setIsSimulating] = useState(false);
    const [result, setResult] = useState<SimulationViewResult | null>(null);

    // Latest-request-wins: every run, Cancel, Start over, account switch and
    // unmount bumps the id, and a response applies only if its id is current.
    const requestIdRef = useRef(0);
    const inFlightRef = useRef(false);
    const timerRef = useRef<ReturnType<typeof setTimeout> | null>(null);
    const pendingFocusRef = useRef(false);
    const lastUserIdRef = useRef<string | null>(userId);

    const clearTimer = () => {
        if (timerRef.current) {
            clearTimeout(timerRef.current);
            timerRef.current = null;
        }
    };

    /** Invalidate whatever is running and make sure nothing stays "loading". */
    const abandonRequest = useCallback(() => {
        requestIdRef.current += 1;
        inFlightRef.current = false;
        if (timerRef.current) {
            clearTimeout(timerRef.current);
            timerRef.current = null;
        }
        setIsSimulating(false);
    }, []);

    // A language change invalidates a running or shown forecast: its prose,
    // dates and number format belong to the previous language.
    useEffect(() => onLanguageChange(() => {
        abandonRequest();
        setResult(null);
        setError(null);
    }), [abandonRequest]);

    useEffect(() => () => {
        requestIdRef.current += 1;
        inFlightRef.current = false;
        if (timerRef.current) clearTimeout(timerRef.current);
    }, []);

    // Account switch: show that user's draft, never the previous user's.
    useEffect(() => {
        // A momentary null during token refresh is not an account switch: keep
        // the shown result / in-flight request and remember the previous id.
        if (userId === null) return;
        const previous = lastUserIdRef.current;
        if (previous === userId) return;
        lastUserIdRef.current = userId;
        if (previous === null) {
            // First id after mounting before auth loaded: load that user's draft
            // unless something has already been typed.
            setQuery(current => current || getSimulatorDraft(userId));
            return;
        }
        abandonRequest();
        setResult(null);
        setError(null);
        setQuery(getSimulatorDraft(userId));
    }, [userId, abandonRequest]);

    const currencyExample = `${currencySymbol}120`;
    const exampleText = buildSimulatorExample(
        translateUiString(SIMULATOR_EXAMPLE_TEMPLATE),
        currencySymbol,
        currencyCode,
    );

    const runSimulation = async (rawText: string) => {
        if (!viewerIsPro || !user || !isOnline) return;
        const question = rawText.trim();
        if (!question || inFlightRef.current) return;

        const showValidation = (message: string) => {
            Keyboard.dismiss();
            setError({ kind: 'validation', message });
        };
        const missingPriceMessage = () =>
            fill(translateUiString('Add the price with your currency sign, like {example}.'), { example: currencyExample });

        // '€12,50' would be read as 1250 (commas are thousands separators), so ask first.
        if (hasCommaDecimal(question)) {
            showValidation(fill(translateUiString('Use a full stop for decimals, like {example}.'), { example: `${currencySymbol}12.50` }));
            return;
        }
        // A priced question wins even if it also holds a long number (phone or order no.).
        if (extractHypotheticalAmount(question, currencySymbol, currencyCode, language) === null) {
            if (exceedsMaxSimulationAmount(question)) {
                showValidation(fill(translateUiString('Enter an amount under {max}.'), {
                    max: formatUiMoney(MAX_HYPOTHETICAL_AMOUNT, currencyCode, language),
                }));
            } else {
                showValidation(missingPriceMessage());
            }
            return;
        }

        Keyboard.dismiss();
        const id = ++requestIdRef.current;
        inFlightRef.current = true;
        setError(null);
        setIsSimulating(true);
        setResult(null);

        try {
            const timeout = new Promise<never>((_, reject) => {
                timerRef.current = setTimeout(() => reject(new ForecastTimeoutError()), REQUEST_TIMEOUT_MS);
            });
            const raw = await Promise.race([simulatePurchase(user.id, question), timeout]);
            if (id !== requestIdRef.current) return;
            if (raw.projection == null) {
                // No numbers means no verdict: never show a shortfall we cannot back up.
                setResult(null);
                setError({
                    kind: 'validation',
                    message: fill(translateUiString('Add the price with your currency sign, like {example}.'), { example: currencyExample }),
                });
                return;
            }
            setResult({
                ...raw,
                affordability_status: raw.affordability_status ?? deriveSimulationStatus(raw.is_affordable, raw.ai_whisper),
            });
        } catch (caught) {
            if ((caught as Error)?.name === 'AbortError') return;
            if (id !== requestIdRef.current) return;
            // Keep the question editable; a missing balance, date or failed data
            // load is not a financial verdict and never looks like a shortfall.
            setResult(null);
            if (isNeedsBalanceError(caught)) {
                setError({
                    kind: 'needs_balance',
                    message: translateUiString('Add your current balance first so the forecast starts from real numbers.'),
                });
            } else if (caught instanceof ForecastTimeoutError) {
                setError({ kind: 'failed', message: translateUiString(caught.message) });
            } else {
                setError({
                    kind: 'failed',
                    message: caught instanceof Error && caught.message
                        ? translateUiString(caught.message)
                        : translateUiString('Could not load the forecast. Please try again.'),
                });
            }
        } finally {
            if (id === requestIdRef.current) {
                clearTimer();
                inFlightRef.current = false;
                setIsSimulating(false);
            }
        }
    };

    const handleSimulate = () => { void runSimulation(query); };

    const handleTryExample = () => {
        setQuery(exampleText);
        if (userId) setSimulatorDraft(userId, exampleText);
        void runSimulation(exampleText);
    };

    const handleChangeText = (value: string) => {
        setQuery(value);
        if (userId) setSimulatorDraft(userId, value);
        if (error) setError(null);
    };

    const handleCancel = () => {
        abandonRequest();
        setError(null);
    };

    const handleChangeScenario = () => {
        pendingFocusRef.current = true;
        setResult(null);
        setError(null);
    };

    const handleStartOver = () => {
        abandonRequest();
        setResult(null);
        setQuery('');
        setError(null);
        if (userId) clearSimulatorDraft(userId);
    };

    // Opens the balance check-in and clears the notice, so the send button is
    // active again when the user comes back.
    const handleAddBalance = () => {
        requestBalanceCheckInOpen('link');
        setError(null);
    };

    const handleSaveUp = () => {
        goalSheetRef.current?.expand();
    };

    // Back to the composer from a result: put the caret in the field.
    useEffect(() => {
        if (!result && !isSimulating && pendingFocusRef.current) {
            pendingFocusRef.current = false;
            inputRef.current?.focus();
        }
    }, [result, isSimulating]);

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

    useEffect(() => {
        if (!result) return;
        AccessibilityInfo.announceForAccessibility(translateUiString(getStatusTitle(result.affordability_status)));
    }, [result]);

    const canRun = !!query.trim() && !isSimulating && isOnline && error?.kind !== 'needs_balance';
    const showComposer = viewerIsPro && !result && !isSimulating;
    const showIntro = !result && !isSimulating;
    const showExampleButton = viewerIsPro && showIntro && query.trim().length === 0;

    // Ledger rows for the result card, in reading order.
    const buildLedger = (r: SimulationViewResult) => {
        const p = r.projection;
        if (!p) return [];
        const money = (n: number) => formatUiMoney(n, r.currency_code, language);
        const rows: { key: string; label: string; value: string; negative?: boolean }[] = [];
        if (p.baseline_cash !== undefined) {
            rows.push({ key: 'baseline', label: translateUiString('Spendable cash now'), value: money(p.baseline_cash) });
        }
        if (p.hypothetical_income && p.hypothetical_income > 0) {
            rows.push({ key: 'income', label: translateUiString('Money coming in you mentioned'), value: `+${money(p.hypothetical_income)}` });
        }
        rows.push({ key: 'purchase', label: translateUiString('This purchase'), value: `−${money(Math.abs(p.purchase_amount))}` });
        rows.push({
            key: 'after',
            label: translateUiString('Cash after the purchase'),
            value: money(p.wallet_after_purchase),
            negative: p.wallet_after_purchase < 0,
        });
        if (p.bills_reserved !== undefined && p.bills_through) {
            const date = formatShortDate(p.bills_through);
            if (p.bills_reserved > 0) {
                rows.push({
                    key: 'bills',
                    label: fill(translateUiString('Bills due by {date}'), { date }),
                    value: `−${money(p.bills_reserved)}`,
                });
            } else {
                rows.push({
                    key: 'bills',
                    label: fill(translateUiString('No bills due by {date}'), { date }),
                    value: money(0),
                });
            }
        }
        rows.push({
            key: 'left',
            label: translateUiString('Left after bills'),
            value: money(p.safe_to_spend_after_purchase),
            negative: p.safe_to_spend_after_purchase < 0,
        });
        return rows;
    };

    const renderResult = (r: SimulationViewResult) => {
        const p = r.projection;
        const rows = buildLedger(r);
        const scenarioDate = p?.scenario_date;
        const isToday = !scenarioDate || scenarioDate === localTodayYmd();
        const cardTitle = isToday
            ? translateUiString('Forecast for today')
            : fill(translateUiString('Forecast for {date}'), { date: formatShortDate(scenarioDate as string) });
        let consequence: string | null = null;
        if (p) {
            if (p.wallet_after_purchase < 0) {
                consequence = fill(translateUiString("You'd be {amount} short on the day you buy it."), {
                    amount: formatUiMoney(p.unfunded_amount, r.currency_code, language),
                });
            } else if (p.safe_to_spend_after_purchase < 0) {
                consequence = fill(translateUiString("You'd be {amount} short when your bills are due."), {
                    amount: formatUiMoney(p.obligation_shortfall, r.currency_code, language),
                });
            }
        }
        return (
            <Animated.View entering={FadeInDown.springify()} style={styles.resultsContainer}>
                <Text style={[styles.verdict, { color: getStatusColor(r.affordability_status) }]}>
                    {getStatusTitle(r.affordability_status)}
                </Text>

                {p && (
                    <View style={styles.projectionContainer}>
                        <Text style={styles.cardTitle} translate={false} accessibilityRole="header">{cardTitle}</Text>
                        {rows.map((row, index) => (
                            <View
                                key={row.key}
                                style={[styles.projectionRow, index === rows.length - 1 && styles.projectionRowLast]}
                                accessible
                                accessibilityLabel={`${row.label}, ${row.value}`}
                            >
                                <Text style={styles.projectionLabel} translate={false}>{row.label}</Text>
                                <Text style={[styles.projectionValue, row.negative && styles.projectionValueNegative]} translate={false}>
                                    {row.value}
                                </Text>
                            </View>
                        ))}
                    </View>
                )}

                {!!consequence && (
                    <Text style={styles.consequence} translate={false}>{consequence}</Text>
                )}
                {!!r.ai_whisper && (
                    <Text style={styles.adviceText}>{r.ai_whisper}</Text>
                )}

                <ForecastExplainer impact={r.impact_summary} />

                <View style={styles.actionsContainer}>
                    <Pressable
                        style={styles.primaryActionBtn}
                        onPress={handleChangeScenario}
                        accessibilityRole="button"
                        accessibilityLabel={translateUiString('Change this scenario')}
                    >
                        <Text style={styles.primaryActionText}>Change this scenario</Text>
                    </Pressable>
                    {!!p && (
                        <>
                            <Pressable
                                style={styles.secondaryActionBtn}
                                onPress={handleSaveUp}
                                accessibilityRole="button"
                                accessibilityLabel={translateUiString('Save up for this')}
                            >
                                <Text style={styles.secondaryActionText}>Save up for this</Text>
                            </Pressable>
                            <Text style={styles.actionNote}>Opens a savings goal form. Nothing is saved until you tap Create Goal.</Text>
                        </>
                    )}
                    <Pressable
                        style={styles.secondaryActionBtn}
                        onPress={handleStartOver}
                        accessibilityRole="button"
                        accessibilityLabel={translateUiString('Start over')}
                    >
                        <Text style={styles.secondaryActionText}>Start over</Text>
                    </Pressable>
                </View>
            </Animated.View>
        );
    };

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
                    <Text style={styles.headerTitle} numberOfLines={1} maxFontSizeMultiplier={HEADER_MAX_SCALE}>What-if simulator</Text>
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

                {/* Intro: what this is, one example, one start button. Shown to
                    everyone; non-Pro users get the gate below instead of a button. */}
                {showIntro && (
                    <View style={styles.intro}>
                        <Text style={styles.introHeading} accessibilityRole="header">Try a purchase before you make it</Text>
                        <Text style={styles.introBody}>Type something you might buy and its price. You'll see your spendable cash now, after the purchase, and after the bills due before then.</Text>
                        <View style={styles.exampleBox}>
                            <Text style={styles.exampleLabel}>EXAMPLE</Text>
                            <Text style={styles.exampleText} translate={false}>{exampleText}</Text>
                            <Text style={styles.exampleNote}>The amount is made up. Your real balance is used for the forecast.</Text>
                        </View>
                        {showExampleButton && (
                            <Pressable
                                style={[styles.primaryActionBtn, !isOnline && styles.primaryActionBtnDisabled]}
                                onPress={handleTryExample}
                                disabled={!isOnline}
                                accessibilityRole="button"
                                accessibilityState={{ disabled: !isOnline }}
                                accessibilityLabel={translateUiString('Try this example')}
                            >
                                <Text style={styles.primaryActionText}>Try this example</Text>
                            </Pressable>
                        )}
                        <ForecastExplainer />
                    </View>
                )}

                {/* Whole feature is Pro-only */}
                {!viewerIsPro && <ProGate featureKey="simulator" />}

                {/* The question you asked, as your bubble — the answer below it
                    is plain text on the surface, like Atlas. */}
                {viewerIsPro && (isSimulating || result) && !!query.trim() && (
                    <View style={styles.userRow}>
                        <View style={styles.userBubble}>
                            <Text style={styles.userText} translate={false}>{query.trim()}</Text>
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
                        <Text style={styles.loadingText} accessibilityLiveRegion="polite">Checking your balance and bills…</Text>
                        <Pressable
                            style={styles.secondaryActionBtn}
                            onPress={handleCancel}
                            accessibilityRole="button"
                            accessibilityLabel={translateUiString('Cancel')}
                        >
                            <Text style={styles.secondaryActionText}>Cancel</Text>
                        </Pressable>
                    </Animated.View>
                )}

                {/* Result */}
                {viewerIsPro && result && !isSimulating && renderResult(result)}
            </ScrollView>

            {/* Composer — the same single 52pt field as the Atlas thread. */}
            {showComposer && (
                <View style={[styles.inputContainer, { paddingBottom: Math.max(insets.bottom, 10) + 8 }]}>
                    {!isOnline && (
                        <Text style={styles.offlineLine}>The simulator needs internet. Your question is kept.</Text>
                    )}
                    {error && (
                        <View style={styles.errorBlock}>
                            <Text style={styles.inputError} accessibilityRole="alert" translate={false}>{error.message}</Text>
                            {error.kind === 'needs_balance' && (
                                <Pressable
                                    style={styles.primaryActionBtn}
                                    onPress={handleAddBalance}
                                    accessibilityRole="button"
                                    accessibilityLabel={translateUiString('Add my balance')}
                                >
                                    <Text style={styles.primaryActionText}>Add my balance</Text>
                                </Pressable>
                            )}
                            {error.kind === 'failed' && (
                                <Pressable
                                    style={styles.errorRetryBtn}
                                    onPress={handleSimulate}
                                    disabled={!isOnline}
                                    accessibilityRole="button"
                                    accessibilityLabel={translateUiString('Try again')}
                                >
                                    <Text style={styles.secondaryActionText}>Try again</Text>
                                </Pressable>
                            )}
                        </View>
                    )}
                    <View style={styles.composerField}>
                        <TextInput
                            ref={inputRef}
                            style={styles.textInput}
                            maxFontSizeMultiplier={COMPOSER_MAX_SCALE}
                            placeholder={translateUiString('What if I…')}
                            placeholderTextColor={text.muted}
                            value={query}
                            onChangeText={handleChangeText}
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
                                accessibilityState={{ disabled: !canRun }}
                                accessibilityLabel={translateUiString('Get forecast')}
                            >
                                <ArrowUp size={18} color={isWhiteTheme() && !canRun ? WHITE_FAINT : accent.onAccent} strokeWidth={2.5} />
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
        flexShrink: 0,
        alignItems: 'center',
        justifyContent: 'center',
    },
    headerCenter: {
        flexDirection: 'row',
        alignItems: 'center',
        gap: 6,
        paddingHorizontal: 8,
        flexShrink: 1,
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
        paddingVertical: 8,
        flexDirection: 'row',
        flexWrap: 'wrap',
        alignItems: 'center',
        justifyContent: 'space-between',
        columnGap: 12,
        borderBottomWidth: 1,
        borderBottomColor: border.divider,
    },
    projectionRowLast: {
        borderBottomWidth: 0,
    },
    projectionLabel: {
        ...type.label,
        flexShrink: 1,
        flexGrow: 1,
        minWidth: 0,
        flexBasis: 140,
        color: text.secondary,
        fontFamily: 'Inter_400Regular',
    },
    projectionValue: {
        fontSize: 15,
        lineHeight: 20,
        color: text.bright,
        fontFamily: moneyFont,
        textAlign: 'right',
        flexShrink: 1,
        minWidth: 0,
    },
    projectionValueNegative: {
        color: C.danger,
    },
    cardTitle: {
        ...type.label,
        paddingTop: 12,
        paddingBottom: 4,
        color: text.primary,
        fontFamily: 'Inter_600SemiBold',
    },
    consequence: {
        fontSize: 15,
        lineHeight: 22,
        color: C.danger,
        fontFamily: 'Inter_600SemiBold',
    },
    intro: {
        marginTop: 8,
        gap: 14,
    },
    introHeading: {
        fontSize: 22,
        lineHeight: 28,
        color: text.primary,
        fontFamily: 'Inter_700Bold',
    },
    introBody: {
        fontSize: 16,
        lineHeight: 23,
        color: text.secondary,
        fontFamily: 'Inter_400Regular',
    },
    exampleBox: {
        borderRadius: radius.panel,
        padding: 16,
        gap: 6,
        backgroundColor: surface.card,
        borderWidth: 1,
        borderColor: border.hairline,
    },
    exampleLabel: {
        fontSize: 11,
        lineHeight: 14,
        letterSpacing: 0.8,
        color: text.muted,
        fontFamily: 'Inter_600SemiBold',
    },
    exampleText: {
        fontSize: 16,
        lineHeight: 23,
        color: text.primary,
        fontFamily: 'Inter_400Regular',
    },
    exampleNote: {
        fontSize: 12,
        lineHeight: 17,
        color: text.weekday,
        fontFamily: 'Inter_400Regular',
    },
    explainer: {
        gap: 10,
    },
    explainerLine: {
        fontSize: 14,
        lineHeight: 20,
        color: text.secondary,
        fontFamily: 'Inter_400Regular',
    },
    actionNote: {
        fontSize: 12,
        lineHeight: 17,
        color: text.weekday,
        textAlign: 'center',
        fontFamily: 'Inter_400Regular',
        marginBottom: 8,
    },
    offlineLine: {
        ...type.label,
        color: C.amber,
        fontFamily: 'Inter_400Regular',
        paddingHorizontal: 8,
        paddingBottom: 8,
    },
    errorBlock: {
        gap: 8,
        paddingBottom: 8,
    },
    errorRetryBtn: {
        minHeight: control.height,
        alignItems: 'center',
        justifyContent: 'center',
    },
    primaryActionBtnDisabled: {
        opacity: 0.5,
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
