// components/BalanceCheckInModal.tsx
//
// The daily balance check-in: "What's in your account now?" One field, one
// button. After saving, it says how the balance moved since last time and, for
// a plan student, the new "£X a day" number. If the balance went down, the user
// can say what it was on (optional chips); that turns the drop into real
// spending (lib/balanceCheckIn.ts).
//
// Root-mounted next to QuickExpenseModal in app/_layout.tsx (inside the vault
// gate) and opened through lib/balanceCheckInEvents.ts, because its entry
// points include a cold-start reminder tap. So it presents through
// ScreenOverlay, never a transparent native Modal (the orphaned-window freeze
// class documented in components/ScreenOverlay.tsx and QuickExpenseModal.tsx).
//
// Copy is plain English through t()/tf(); tf() output renders with
// translate={false}. Strings live in constants/i18n/balanceCheckInStrings.ts.

import * as Haptics from 'expo-haptics';
import { X } from 'lucide-react-native';
import { useEffect, useRef, useState } from 'react';
import { Keyboard, Platform, ScrollView, StyleSheet, View, type TextInput as RNTextInput } from 'react-native';
import { OverlayKeyboardAvoidingView, ScreenOverlay } from './ScreenOverlay';
import { Pressable } from './Pressable';
import { TextInput } from './TextInput';
import { Text } from './Text';
import { accent, border, control, danger, moneyFont, radius, surface, text, type as typeToken } from '../constants/designTokens';
import { CATEGORY_EMOJIS } from '../constants/Categories';
import { useAuth } from '../context/AuthContext';
import { useCurrency } from '../context/CurrencyContext';
import { usePlanWeek } from '../hooks/usePlanWeek';
import { supabase } from '../lib/supabase';
import { useSingleFlight } from '../lib/singleFlight';
import { Analytics } from '../lib/analytics';
import { requestQuickExpenseOpen } from '../lib/quickExpenseEvents';
import { formatDayMonth } from '../lib/plan/planMath';
import { formatMoney, t, tf } from './onboarding/plan/ui/format';
import {
    CHECK_IN_CATEGORIES,
    isValidCheckInBalance,
    parseCheckInBalance,
    type CheckInCategory,
    type CheckInResult,
    type CheckInSource,
} from '../lib/balanceCheckIn';
import { labelCheckInSpend, saveBalanceCheckIn } from '../lib/balanceCheckInSave';

export interface BalanceCheckInModalProps {
    visible: boolean;
    /** Where it was opened from, for analytics. */
    source: CheckInSource;
    onClose: () => void;
    /** True while the Face ID vault is locked: stay mounted, draw nothing. */
    suspended?: boolean;
}

export function BalanceCheckInModal({ visible, source, onClose, suspended = false }: BalanceCheckInModalProps) {
    const shown = visible && !suspended;
    const { user } = useAuth();
    const userId = user?.id ?? null;
    const { currencySymbol } = useCurrency();
    const inputRef = useRef<RNTextInput>(null);

    const [balanceText, setBalanceText] = useState('');
    const [tracked, setTracked] = useState<number | null>(null);
    const [saving, setSaving] = useState(false);
    const [error, setError] = useState<string | null>(null);
    const [result, setResult] = useState<CheckInResult | null>(null);
    const [labelling, setLabelling] = useState(false);

    // The plan number is only read AFTER a save (userId stays null until then),
    // so step 2 never flashes the old number and closed sheets cost no query.
    const plan = usePlanWeek(result && userId ? userId : null, result);

    // Fresh form on every OPEN (`visible`), not every time it is drawn
    // (`shown`): the Face ID vault re-locks whenever the app is backgrounded,
    // and the hint sends the user to their bank app, so keying on `shown`
    // would wipe what they typed (or the saved result) on the way back.
    // Remember what we tracked for the "Last time" line.
    useEffect(() => {
        if (!visible) return;
        setBalanceText('');
        setTracked(null);
        setSaving(false);
        setError(null);
        setResult(null);
        setLabelling(false);
        try { Analytics.balanceCheckInOpened({ source }); } catch { /* best-effort */ }
        if (!userId) return;
        let alive = true;
        void (async () => {
            try {
                const { data } = await supabase
                    .from('profiles')
                    .select('manual_wallet_balance, wallet_balance')
                    .eq('id', userId)
                    .maybeSingle();
                const row = data as { manual_wallet_balance: number | null; wallet_balance: number | null } | null;
                const value = Number(row?.manual_wallet_balance ?? row?.wallet_balance);
                if (alive && row && Number.isFinite(value)) setTracked(value);
            } catch {
                /* no "Last time" line is fine */
            }
        })();
        return () => { alive = false; };
    }, [visible, userId, source]);

    // Focus after the overlay's entry animation, like Quick Expense.
    useEffect(() => {
        if (!shown || result) return;
        const timer = setTimeout(() => inputRef.current?.focus(), 350);
        return () => clearTimeout(timer);
    }, [shown, result]);

    const handleClose = () => {
        Keyboard.dismiss();
        onClose();
    };

    const parsed = parseCheckInBalance(balanceText);
    const canSave = isValidCheckInBalance(parsed) && !saving && !!userId;
    // Only once something is typed: an empty field is not an error.
    const invalidTyped = balanceText.trim() !== '' && !isValidCheckInBalance(parsed);

    const guardSave = useSingleFlight();
    const handleSave = () => guardSave(async () => {
        if (!userId || !isValidCheckInBalance(parsed)) return;
        setSaving(true);
        setError(null);
        try {
            const saved = await saveBalanceCheckIn(userId, parsed, source);
            Keyboard.dismiss();
            void Haptics.notificationAsync(Haptics.NotificationFeedbackType.Success).catch(() => {});
            setResult(saved);
        } catch {
            setError(t('Couldn’t save your balance. Check your connection and try again.'));
        } finally {
            setSaving(false);
        }
    });

    const guardLabel = useSingleFlight();
    const handleLabel = (category: CheckInCategory) => guardLabel(async () => {
        if (!userId || !result?.transactionId) { handleClose(); return; }
        setLabelling(true);
        setError(null);
        try {
            await labelCheckInSpend(userId, result.transactionId, category);
            void Haptics.selectionAsync().catch(() => {});
            handleClose();
        } catch {
            setError(t('Couldn’t save that. Try again, or tap Skip.'));
        } finally {
            setLabelling(false);
        }
    });

    const openQuickAdd = () => {
        handleClose();
        requestQuickExpenseOpen();
    };

    const planLine = plan.status === 'ready'
        ? plan.kind === 'shortfall'
            ? tf('Short by {amount} until {date}.', {
                '{amount}': formatMoney(plan.shortBy, plan.currencySymbol),
                '{date}': formatDayMonth(plan.endDate),
            })
            : plan.daily !== null
                ? tf('You can spend {amount} a day until {date}.', {
                    '{amount}': formatMoney(plan.daily, plan.currencySymbol),
                    '{date}': formatDayMonth(plan.endDate),
                })
                : ''
        : '';

    return (
        <ScreenOverlay
            visible={shown}
            animationType="slide"
            onRequestClose={handleClose}
            testID="balance-checkin-overlay"
        >
            <Pressable style={() => styles.backdrop} /* no press-dim: this is a modal backdrop/scrim */ onPress={handleClose} testID="balance-checkin-backdrop" />

            <OverlayKeyboardAvoidingView
                behavior={Platform.OS === 'ios' ? 'padding' : 'height'}
                style={styles.sheet}
            >
                <View style={styles.handle} />
                <ScrollView
                    contentContainerStyle={styles.content}
                    keyboardShouldPersistTaps="handled"
                    showsVerticalScrollIndicator={false}
                >
                    <View style={styles.header}>
                        <Text style={styles.title}>
                            {result ? 'Balance updated' : 'What’s in your account now?'}
                        </Text>
                        <Pressable
                            onPress={handleClose}
                            style={styles.closeBtn}
                            hitSlop={8}
                            accessibilityRole="button"
                            accessibilityLabel={t('Close')}
                            testID="balance-checkin-close"
                        >
                            <X color="#9CA3AF" size={20} />
                        </Pressable>
                    </View>

                    {result ? (
                        <>
                            <View style={styles.resultBlock}>
                                <Text style={styles.resultLabel}>
                                    {result.direction === 'down'
                                        ? 'Spent since last time'
                                        : result.direction === 'up'
                                            ? 'Came in since last time'
                                            : 'Same as last time'}
                                </Text>
                                {result.direction !== 'same' ? (
                                    <Text style={styles.resultMoney} translate={false} testID="balance-checkin-change">
                                        {formatMoney(result.amount, currencySymbol)}
                                    </Text>
                                ) : null}
                                {planLine ? (
                                    <Text style={styles.planLine} translate={false} testID="balance-checkin-plan-line">
                                        {planLine}
                                    </Text>
                                ) : null}
                            </View>

                            {result.direction === 'down' && result.transactionId ? (
                                <>
                                    <Text style={styles.question}>What was it on?</Text>
                                    <View style={styles.chips}>
                                        {CHECK_IN_CATEGORIES.map(category => (
                                            <Pressable
                                                key={category}
                                                style={styles.chip}
                                                onPress={() => { void handleLabel(category); }}
                                                disabled={labelling}
                                                accessibilityRole="button"
                                                accessibilityLabel={t(category)}
                                                testID={`balance-checkin-chip-${category}`}
                                            >
                                                <Text style={styles.chipEmoji} translate={false}>{CATEGORY_EMOJIS[category]}</Text>
                                                <Text style={styles.chipText}>{category}</Text>
                                            </Pressable>
                                        ))}
                                    </View>
                                    {error ? <Text style={styles.error} translate={false}>{error}</Text> : null}
                                    <Pressable
                                        style={styles.quietLink}
                                        onPress={handleClose}
                                        disabled={labelling}
                                        accessibilityRole="button"
                                        accessibilityLabel={t('Skip')}
                                        testID="balance-checkin-skip"
                                    >
                                        <Text style={styles.quietLinkText}>Skip</Text>
                                    </Pressable>
                                </>
                            ) : (
                                <Pressable
                                    style={styles.primary}
                                    onPress={handleClose}
                                    accessibilityRole="button"
                                    accessibilityLabel={t('Close')}
                                    testID="balance-checkin-finish"
                                >
                                    <Text style={styles.primaryText}>Close</Text>
                                </Pressable>
                            )}
                        </>
                    ) : (
                        <>
                            <Text style={styles.hint}>Open your bank app and type the balance you see.</Text>

                            <View style={styles.inputRow}>
                                <Text style={styles.prefix} translate={false}>{currencySymbol}</Text>
                                <TextInput
                                    ref={inputRef}
                                    style={styles.input}
                                    accessibilityLabel={t('Your balance')}
                                    value={balanceText}
                                    onChangeText={(value) => { setBalanceText(value); setError(null); }}
                                    keyboardType="decimal-pad"
                                    placeholder="0.00"
                                    placeholderTextColor="#475569"
                                    returnKeyType="done"
                                    onSubmitEditing={() => { if (canSave) void handleSave(); }}
                                    testID="balance-checkin-input"
                                />
                            </View>

                            {tracked !== null ? (
                                <Text style={styles.lastTime} translate={false}>
                                    {tf('Last time: {amount}', { '{amount}': formatMoney(tracked, currencySymbol) })}
                                </Text>
                            ) : null}

                            {error ? <Text style={styles.error} translate={false}>{error}</Text> : null}
                            {!error && invalidTyped ? (
                                <Text style={styles.error} testID="balance-checkin-invalid">
                                    Enter your balance as a number, like 212.40
                                </Text>
                            ) : null}

                            <Pressable
                                style={[styles.primary, !canSave && styles.primaryDisabled]}
                                onPress={() => { void handleSave(); }}
                                disabled={!canSave}
                                accessibilityRole="button"
                                accessibilityLabel={t('Save balance')}
                                testID="balance-checkin-save"
                            >
                                <Text style={styles.primaryText}>{saving ? 'Saving…' : 'Save balance'}</Text>
                            </Pressable>

                            {saving ? null : (
                                <Pressable
                                    style={styles.quietLink}
                                    onPress={openQuickAdd}
                                    accessibilityRole="button"
                                    accessibilityLabel={t('Log one spend instead')}
                                    testID="balance-checkin-quick-add"
                                >
                                    <Text style={styles.quietLinkText}>Log one spend instead</Text>
                                </Pressable>
                            )}
                        </>
                    )}
                </ScrollView>
            </OverlayKeyboardAvoidingView>
        </ScreenOverlay>
    );
}

const styles = StyleSheet.create({
    backdrop: {
        flex: 1,
        backgroundColor: 'rgba(0,0,0,0.6)',
    },
    sheet: {
        backgroundColor: surface.screen,
        borderTopLeftRadius: 24,
        borderTopRightRadius: 24,
        paddingBottom: Platform.OS === 'ios' ? 34 : 20,
        maxHeight: '92%',
    },
    handle: {
        width: 36,
        height: 5,
        borderRadius: 3,
        backgroundColor: 'rgba(148,163,184,0.28)',
        alignSelf: 'center',
        marginTop: 10,
    },
    content: {
        padding: 20,
        paddingTop: 0,
        gap: 16,
    },
    header: {
        flexDirection: 'row',
        alignItems: 'center',
        justifyContent: 'space-between',
        minHeight: 56,
        gap: 12,
    },
    title: {
        flex: 1,
        fontSize: 20,
        fontWeight: '600',
        color: text.primary,
    },
    closeBtn: {
        width: 44,
        height: 44,
        marginRight: -12,
        alignItems: 'center',
        justifyContent: 'center',
    },
    hint: {
        ...typeToken.body,
        color: text.secondary,
        marginTop: -8,
    },
    inputRow: {
        flexDirection: 'row',
        alignItems: 'center',
        height: 64,
        borderRadius: radius.control,
        borderWidth: 1,
        borderColor: border.accentStrong,
        backgroundColor: surface.card,
        paddingHorizontal: 16,
        gap: 8,
    },
    prefix: {
        fontFamily: moneyFont,
        fontSize: 26,
        color: accent.light,
    },
    input: {
        flex: 1,
        fontFamily: moneyFont,
        fontSize: 28,
        color: text.bright,
        paddingVertical: 0,
    },
    lastTime: {
        ...typeToken.label,
        color: text.muted,
        marginTop: -6,
    },
    error: {
        ...typeToken.label,
        color: danger.base,
    },
    primary: {
        height: control.height,
        borderRadius: radius.control,
        backgroundColor: accent.base,
        alignItems: 'center',
        justifyContent: 'center',
    },
    primaryDisabled: {
        opacity: 0.4,
    },
    primaryText: {
        ...typeToken.button,
        color: accent.onAccent,
    },
    quietLink: {
        alignSelf: 'center',
        minHeight: 44,
        paddingHorizontal: 12,
        justifyContent: 'center',
    },
    quietLinkText: {
        ...typeToken.label,
        color: accent.light,
    },
    resultBlock: {
        gap: 6,
        padding: 18,
        borderRadius: radius.panel,
        borderWidth: 1,
        borderColor: border.accent,
        backgroundColor: surface.panel,
    },
    resultLabel: {
        ...typeToken.label,
        color: text.secondary,
    },
    resultMoney: {
        fontFamily: moneyFont,
        fontSize: 36,
        lineHeight: 42,
        color: text.bright,
    },
    planLine: {
        ...typeToken.body,
        color: accent.light,
    },
    question: {
        ...typeToken.button,
        color: text.primary,
    },
    chips: {
        flexDirection: 'row',
        flexWrap: 'wrap',
        gap: 8,
    },
    chip: {
        flexDirection: 'row',
        alignItems: 'center',
        gap: 6,
        height: 44,
        paddingHorizontal: 14,
        borderRadius: 22,
        borderWidth: 1,
        borderColor: border.hairline,
        backgroundColor: surface.card,
    },
    chipEmoji: {
        fontSize: 16,
    },
    chipText: {
        fontSize: 15,
        fontWeight: '500',
        color: text.primary,
    },
});

export default BalanceCheckInModal;
