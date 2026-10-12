// components/BalanceCheckInModal.tsx
//
// The daily balance check-in: "What's in your account now?" One big number,
// one button. Last time's balance sits greyed in the field and, as the user
// types, a chip says how far it has moved. After saving, it says how the balance moved since last time and, for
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
import { ArrowDown, ArrowUp, CalendarDays, Check, X } from 'lucide-react-native';
import { useEffect, useRef, useState } from 'react';
import { Keyboard, Platform, ScrollView, StyleSheet, View, type TextInput as RNTextInput } from 'react-native';
import { OverlayKeyboardAvoidingView, ScreenOverlay } from './ScreenOverlay';
import { Pressable } from './Pressable';
import { TextInput } from './TextInput';
import { Text } from './Text';
import { accent, border, control, danger, moneyFont, radius, surface, text, type as typeToken } from '../constants/designTokens';
import { useAuth } from '../context/AuthContext';
import { useCurrency } from '../context/CurrencyContext';
import { usePlanWeek } from '../hooks/usePlanWeek';
import { supabase } from '../lib/supabase';
import { useSingleFlight } from '../lib/singleFlight';
import { Analytics, track } from '../lib/analytics';
import { safeEmit } from '../lib/analyticsPolicy';
import { classifyExpenseError } from '../lib/expenseJourney';
import { requestQuickExpenseOpen } from '../lib/quickExpenseEvents';
import { iconForCategory } from '../lib/categoryIcon';
import { formatDayMonth } from '../lib/plan/planMath';
import { formatMoney, t, tf } from './onboarding/plan/ui/format';
import { getWalletDisplayName, useWalletDisplayName } from '../lib/walletName';
import {
    CHECK_IN_CATEGORIES,
    checkInDirection,
    checkInFitsMainAccount,
    isValidCheckInBalance,
    parseCheckInBalance,
    type CheckInCategory,
    type CheckInResult,
    type CheckInSource,
} from '../lib/balanceCheckIn';
import { labelCheckInSpend, PendingSpendsError, saveBalanceCheckIn } from '../lib/balanceCheckInSave';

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
    const { currencySymbol, currencyCode } = useCurrency();
    const walletName = getWalletDisplayName(useWalletDisplayName(userId ?? undefined));
    const inputRef = useRef<RNTextInput>(null);

    const [balanceText, setBalanceText] = useState('');
    const [tracked, setTracked] = useState<number | null>(null);
    /** The user also has bank accounts, so the sheet names the one it updates. */
    const [hasOtherAccounts, setHasOtherAccounts] = useState(false);
    const [saving, setSaving] = useState(false);
    const [error, setError] = useState<string | null>(null);
    const [result, setResult] = useState<CheckInResult | null>(null);
    const [labelling, setLabelling] = useState(false);
    // Synchronous twin of saving || labelling: a close in the same frame as a
    // tap must not slip past, and a closed-then-reopened sheet must not
    // inherit a save or a label still in flight.
    const busyRef = useRef(false);
    const openedTrackedRef = useRef(false);

    // The plan number is only read AFTER a save, and only while the sheet is
    // drawn (userId stays null otherwise), so step 2 never flashes the old
    // number and a closed or locked sheet runs no queries.
    const plan = usePlanWeek(shown && result && userId ? userId : null, result);

    const closeNow = () => {
        Keyboard.dismiss();
        setResult(null);
        onClose();
    };

    // X, the backdrop and Android Back: ignored while a save or label runs.
    const handleClose = () => {
        if (busyRef.current) return;
        closeNow();
    };

    const openQuickAdd = () => {
        if (busyRef.current) return;
        closeNow();
        requestQuickExpenseOpen({ entry: 'check_in', entryPoint: 'check_in_link' });
    };

    // Fresh form on every OPEN (`visible`), not every time it is drawn
    // (`shown`): the Face ID vault re-locks whenever the app is backgrounded,
    // and the hint sends the user to their bank app, so keying on `shown`
    // would wipe what they typed (or the saved result) on the way back.
    useEffect(() => {
        if (!visible) return;
        setBalanceText('');
        setTracked(null);
        setHasOtherAccounts(false);
        setSaving(false);
        setError(null);
        setResult(null);
        setLabelling(false);
        busyRef.current = false;
        openedTrackedRef.current = false;
        if (!userId) return;
        let alive = true;
        void (async () => {
            try {
                const [profileResponse, accountsResponse] = await Promise.all([
                    supabase
                        .from('profiles')
                        .select('manual_wallet_balance, wallet_balance')
                        .eq('id', userId)
                        .maybeSingle(),
                    supabase
                        .from('bank_accounts')
                        .select('id')
                        .eq('user_id', userId)
                        .eq('is_hidden', false)
                        .limit(1),
                ]);
                if (!alive) return;
                const row = profileResponse.data as { manual_wallet_balance: number | null; wallet_balance: number | null } | null;
                const value = Number(row?.manual_wallet_balance ?? row?.wallet_balance ?? 0);
                const accounts = Array.isArray(accountsResponse.data) ? accountsResponse.data.length : 0;
                if (row && Number.isFinite(value)) {
                    // Money kept in bank accounts with an empty main account:
                    // updating the main account would double Total. One spend
                    // is the right tool for them.
                    // Not from Accounts, though: there the user tapped the main
                    // account's own "Update balance", so that is the one to set.
                    if (source !== 'accounts' && !checkInFitsMainAccount(value, accounts)) {
                        closeNow();
                        requestQuickExpenseOpen({ entry: 'check_in', entryPoint: 'check_in_redirect' });
                        return;
                    }
                    setTracked(value);
                }
                setHasOtherAccounts(accounts > 0);
            } catch {
                /* no "Last time" line is fine */
            }
        })();
        return () => { alive = false; };
        // closeNow only reads onClose; keying on it would re-run on every render.
        // eslint-disable-next-line react-hooks/exhaustive-deps
    }, [visible, userId, source]);

    // Counted once per open, and only when the sheet is actually drawn: a
    // reminder tapped behind a Face ID lock that is never unlocked is not an open.
    useEffect(() => {
        if (!shown || openedTrackedRef.current) return;
        openedTrackedRef.current = true;
        try { Analytics.balanceCheckInOpened({ source }); } catch { /* best-effort */ }
    }, [shown, source]);

    // Focus after the overlay's entry animation, like Quick Expense.
    useEffect(() => {
        if (!shown || result) return;
        const timer = setTimeout(() => inputRef.current?.focus(), 350);
        return () => clearTimeout(timer);
    }, [shown, result]);

    const parsed = parseCheckInBalance(balanceText, currencyCode);
    const canSave = isValidCheckInBalance(parsed) && !saving && !!userId;
    // Only once something is typed: an empty field is not an error.
    const invalidTyped = balanceText.trim() !== '' && !isValidCheckInBalance(parsed);

    const guardSave = useSingleFlight();
    const handleSave = () => guardSave(async () => {
        if (!userId || !isValidCheckInBalance(parsed) || busyRef.current) return;
        busyRef.current = true;
        setSaving(true);
        setError(null);
        try {
            const saved = await saveBalanceCheckIn(userId, parsed, source, currencyCode);
            Keyboard.dismiss();
            void Haptics.notificationAsync(Haptics.NotificationFeedbackType.Success).catch(() => {});
            setResult(saved);
        } catch (err) {
            setError(err instanceof PendingSpendsError
                ? t('Some spends are still saving. Try again in a moment.')
                : t('Couldn’t save your balance. Check your connection and try again.'));
            safeEmit(() => track('balance_checkin_failed', { source, error_code: classifyExpenseError(err).error_code }));
        } finally {
            busyRef.current = false;
            setSaving(false);
        }
    });

    const guardLabel = useSingleFlight();
    const handleLabel = (category: CheckInCategory) => guardLabel(async () => {
        if (busyRef.current) return;
        if (!userId || !result?.transactionId) { closeNow(); return; }
        busyRef.current = true;
        setLabelling(true);
        setError(null);
        let done = false;
        try {
            await labelCheckInSpend(userId, result.transactionId, category);
            void Haptics.selectionAsync().catch(() => {});
            done = true;
        } catch {
            setError(t('Couldn’t save that. Try again, or tap Skip.'));
        } finally {
            busyRef.current = false;
            setLabelling(false);
        }
        if (done) closeNow();
    });

    // The live change under the number, while typing: the same "since last
    // time" the result screen gives, before the user commits to it.
    const typedDirection = tracked !== null && isValidCheckInBalance(parsed)
        ? checkInDirection(parsed - tracked)
        : null;
    const typedChange = typedDirection && tracked !== null
        ? formatMoney(Math.abs(parsed - tracked), currencySymbol)
        : '';

    // The amount field sizes to what is in it (the money font is monospaced,
    // 0.6em a character), so the symbol stays next to the number, centred.
    // Never negative: the decimal pad has no minus key, and 0 is the answer then.
    const placeholder = tracked !== null
        ? Math.max(0, tracked).toFixed(Number.isInteger(tracked) ? 0 : 2)
        : '0.00';
    const shownChars = Math.max((balanceText || placeholder).length, 1);
    const amountSize = shownChars > 9 ? 40 : 52;
    const amountWidth = shownChars * amountSize * 0.6 + 8;

    // What the RPC measured against, so "before → after" matches the change
    // shown above it even if the balance moved between opening and saving.
    const before = result && result.direction !== 'same' && isValidCheckInBalance(parsed)
        ? Math.round((result.direction === 'down' ? parsed + result.amount : parsed - result.amount) * 100) / 100
        : null;

    const planParts = plan.status === 'ready'
        ? plan.kind === 'shortfall'
            ? splitAmount('Short by {amount} until {date}.', formatMoney(plan.shortBy, plan.currencySymbol), {
                '{date}': formatDayMonth(plan.endDate),
            })
            : plan.daily !== null
                ? splitAmount('You can spend {amount} a day until {date}.', formatMoney(plan.daily, plan.currencySymbol), {
                    '{date}': formatDayMonth(plan.endDate),
                })
                : null
        : null;
    const shortfall = plan.status === 'ready' && plan.kind === 'shortfall';

    const chip = typedDirection === 'down'
        ? splitAmount('{amount} less than last time', typedChange)
        : typedDirection === 'up'
            ? splitAmount('{amount} more than last time', typedChange)
            : null;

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
                    {result ? (
                        <>
                            <View style={styles.resultHeader}>
                                <View style={styles.resultTitleRow}>
                                    <View style={styles.checkBubble}>
                                        <Check color={accent.light} size={16} strokeWidth={2.6} />
                                    </View>
                                    <Text style={styles.resultTitle}>Balance updated</Text>
                                </View>
                                <CloseButton onPress={handleClose} />
                            </View>

                            <View style={styles.resultBlock}>
                                <Text style={styles.resultLabel}>
                                    {result.direction === 'down'
                                        ? 'Spent since last time'
                                        : result.direction === 'up'
                                            ? 'Came in since last time'
                                            : 'Same as last time'}
                                </Text>
                                {result.direction !== 'same' ? (
                                    <Text
                                        style={[styles.resultMoney, result.direction === 'up' && styles.resultMoneyUp]}
                                        translate={false}
                                        testID="balance-checkin-change"
                                    >
                                        {`${result.direction === 'up' ? '+' : ''}${formatMoney(result.amount, currencySymbol)}`}
                                    </Text>
                                ) : null}
                                {before !== null ? (
                                    <Text style={styles.fromTo} translate={false} testID="balance-checkin-from-to">
                                        {/* Isolated left-to-right as a whole: writingDirection is
                                            iOS-only, and in Arabic on Android the arrow would flip. */}
                                        {`\u2066${formatMoney(before, currencySymbol)}  →  ${formatMoney(parsed, currencySymbol)}\u2069`}
                                    </Text>
                                ) : null}
                            </View>

                            {planParts ? (
                                <View style={[styles.planRow, shortfall && styles.planRowShort]}>
                                    <View style={[styles.planIcon, shortfall && styles.planIconShort]}>
                                        <CalendarDays color={shortfall ? danger.base : accent.light} size={18} />
                                    </View>
                                    <Text style={styles.planLine} translate={false} testID="balance-checkin-plan-line">
                                        {planParts.before}
                                        <Text style={[styles.planAmount, shortfall && styles.planAmountShort]} translate={false}>
                                            {planParts.amount}
                                        </Text>
                                        {planParts.after}
                                    </Text>
                                </View>
                            ) : null}

                            {result.direction === 'down' && result.transactionId ? (
                                <View style={styles.labelBlock}>
                                    <Text style={styles.question}>What was it on?</Text>
                                    {[CHECK_IN_CATEGORIES.slice(0, 3), CHECK_IN_CATEGORIES.slice(3)].map((row, index) => (
                                        <View key={index} style={styles.tileRow}>
                                            {row.map(category => {
                                                const Icon = iconForCategory(category);
                                                return (
                                                    <Pressable
                                                        key={category}
                                                        style={({ pressed }) => [
                                                            styles.tile,
                                                            index === 0 ? styles.tileTall : styles.tileWide,
                                                            pressed && styles.tilePressed,
                                                        ]}
                                                        onPress={() => { void handleLabel(category); }}
                                                        disabled={labelling}
                                                        accessibilityState={{ disabled: labelling }}
                                                        accessibilityRole="button"
                                                        accessibilityLabel={t(category)}
                                                        testID={`balance-checkin-chip-${category}`}
                                                    >
                                                        <Icon color={accent.light} size={index === 0 ? 22 : 20} strokeWidth={1.8} />
                                                        <Text style={styles.tileText} numberOfLines={1}>{category}</Text>
                                                    </Pressable>
                                                );
                                            })}
                                        </View>
                                    ))}
                                    {error ? <Text style={styles.error} translate={false}>{error}</Text> : null}
                                    <Pressable
                                        style={styles.quietLink}
                                        onPress={handleClose}
                                        disabled={labelling}
                                        accessibilityState={{ disabled: labelling }}
                                        accessibilityRole="button"
                                        accessibilityLabel={t('Skip')}
                                        testID="balance-checkin-skip"
                                    >
                                        <Text style={styles.skipText}>Skip</Text>
                                    </Pressable>
                                </View>
                            ) : (
                                <PrimaryButton
                                    label="Close"
                                    onPress={handleClose}
                                    testID="balance-checkin-finish"
                                />
                            )}
                        </>
                    ) : (
                        <>
                            <View style={styles.header}>
                                <View style={styles.headerText}>
                                    {hasOtherAccounts ? (
                                        <Text style={styles.accountName} translate={false} testID="balance-checkin-account">
                                            {walletName}
                                        </Text>
                                    ) : null}
                                    <Text style={styles.title}>What’s in your account now?</Text>
                                    {/* No minus key on the decimal pad, and the balance RPC
                                        refuses a negative balance: 0 is the honest answer
                                        for now (the daily number then says nothing is left). */}
                                    <Text style={styles.hint}>
                                        <Text>Open your bank app and type the balance you see.</Text>
                                        {' '}
                                        <Text>In your overdraft? Type 0.</Text>
                                    </Text>
                                </View>
                                <CloseButton onPress={handleClose} />
                            </View>

                            <Pressable
                                style={() => styles.amountBlock} /* focus target, not a button */
                                onPress={() => inputRef.current?.focus()}
                                accessible={false}
                            >
                                <View style={styles.amountRow}>
                                    <Text
                                        style={[styles.symbol, balanceText ? styles.symbolTyped : null]}
                                        allowFontScaling={false}
                                        translate={false}
                                    >
                                        {currencySymbol}
                                    </Text>
                                    <TextInput
                                        ref={inputRef}
                                        // The width is measured from this size, so Dynamic Type
                                        // must not grow it (52pt is already the largest text here).
                                        allowFontScaling={false}
                                        style={[styles.input, { width: amountWidth, fontSize: amountSize, lineHeight: amountSize + 10 }]}
                                        accessibilityLabel={t('Your balance')}
                                        value={balanceText}
                                        onChangeText={(value) => { setBalanceText(value); setError(null); }}
                                        keyboardType="decimal-pad"
                                        placeholder={placeholder}
                                        placeholderTextColor={text.dayMuted}
                                        returnKeyType="done"
                                        onSubmitEditing={() => { if (canSave) void handleSave(); }}
                                        testID="balance-checkin-input"
                                    />
                                </View>

                                <View style={styles.changeSlot}>
                                    {!error && invalidTyped ? (
                                        <Text style={styles.error} testID="balance-checkin-invalid">
                                            Enter your balance as a number, like 212.40
                                        </Text>
                                    ) : chip ? (
                                        <View
                                            style={[styles.chip, typedDirection === 'up' && styles.chipUp]}
                                            accessibilityLiveRegion="polite"
                                            testID="balance-checkin-live-change"
                                        >
                                            {typedDirection === 'up'
                                                ? <ArrowUp color={accent.light} size={16} strokeWidth={2.2} />
                                                : <ArrowDown color={CHIP_TEXT} size={16} strokeWidth={2.2} />}
                                            <Text
                                                style={[styles.chipText, typedDirection === 'up' && styles.chipTextUp]}
                                                translate={false}
                                            >
                                                {chip.before}
                                                <Text style={styles.chipAmount} translate={false}>{chip.amount}</Text>
                                                {chip.after}
                                            </Text>
                                        </View>
                                    ) : typedDirection === 'same' ? (
                                        <View style={styles.chip} testID="balance-checkin-live-change">
                                            <Text style={styles.chipText}>Same as last time</Text>
                                        </View>
                                    ) : tracked !== null ? (
                                        <Text style={styles.lastTime} translate={false}>
                                            {tf('Last time: {amount}', { '{amount}': formatMoney(tracked, currencySymbol) })}
                                        </Text>
                                    ) : null}
                                </View>
                            </Pressable>

                            {error ? <Text style={[styles.error, styles.saveError]} translate={false}>{error}</Text> : null}

                            <PrimaryButton
                                label={saving ? 'Saving…' : 'Save balance'}
                                accessibilityLabel={t('Save balance')}
                                onPress={() => { void handleSave(); }}
                                disabled={!canSave}
                                testID="balance-checkin-save"
                            />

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

/**
 * Translate a template, then cut it around {amount} so the amount can be
 * styled on its own. Other {tokens} are filled after translation, like tf().
 * The pieces keep the translation's order, so RTL and "Son seferden {amount}
 * az" word orders both hold.
 */
function splitAmount(template: string, amount: string, vars: Record<string, string> = {}) {
    const translated = t(template);
    const fill = (piece: string) => Object.entries(vars).reduce((out, [token, value]) => out.split(token).join(value), piece);
    const at = translated.indexOf('{amount}');
    if (at < 0) return { before: fill(translated), amount: '', after: '' };
    return {
        before: fill(translated.slice(0, at)),
        amount,
        after: fill(translated.slice(at + '{amount}'.length)),
    };
}

function CloseButton({ onPress }: { onPress: () => void }) {
    return (
        <Pressable
            onPress={onPress}
            style={styles.closeBtn}
            hitSlop={8}
            accessibilityRole="button"
            accessibilityLabel={t('Close')}
            testID="balance-checkin-close"
        >
            <X color={text.secondary} size={22} />
        </Pressable>
    );
}

function PrimaryButton({ label, accessibilityLabel, onPress, disabled = false, testID }: {
    label: string;
    accessibilityLabel?: string;
    onPress: () => void;
    disabled?: boolean;
    testID: string;
}) {
    return (
        <Pressable
            style={({ pressed }) => [
                styles.primary,
                pressed && !disabled && styles.primaryPressed,
                disabled && styles.primaryDisabled,
            ]}
            onPress={onPress}
            disabled={disabled}
            accessibilityRole="button"
            accessibilityLabel={accessibilityLabel ?? t(label)}
            accessibilityState={{ disabled }}
            testID={testID}
        >
            <Text style={styles.primaryText}>{label}</Text>
        </Pressable>
    );
}

/** The "less than last time" chip: spending is not an error, so not red. */
const CHIP_TEXT = '#c3ccd8';

const styles = StyleSheet.create({
    backdrop: {
        flex: 1,
        backgroundColor: 'rgba(2,5,10,0.72)',
    },
    sheet: {
        backgroundColor: surface.panel,
        borderTopLeftRadius: 28,
        borderTopRightRadius: 28,
        borderTopWidth: 1,
        borderColor: border.hairline,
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
        paddingHorizontal: 20,
        paddingTop: 14,
    },
    header: {
        flexDirection: 'row',
        alignItems: 'flex-start',
        gap: 12,
    },
    headerText: {
        flex: 1,
        gap: 6,
    },
    accountName: {
        ...typeToken.label,
        color: accent.light,
    },
    title: {
        fontSize: 22,
        lineHeight: 28,
        fontWeight: '600',
        letterSpacing: -0.3,
        color: text.bright,
    },
    hint: {
        ...typeToken.body,
        color: text.secondary,
    },
    closeBtn: {
        width: 44,
        height: 44,
        marginTop: -8,
        marginRight: -12,
        alignItems: 'center',
        justifyContent: 'center',
    },
    amountBlock: {
        alignItems: 'center',
        gap: 14,
        paddingTop: 30,
        paddingBottom: 26,
    },
    amountRow: {
        // The number reads left to right in every language, Arabic included.
        direction: 'ltr',
        flexDirection: 'row',
        alignItems: 'center',
        justifyContent: 'center',
        gap: 4,
        maxWidth: '100%',
    },
    symbol: {
        fontFamily: moneyFont,
        fontSize: 30,
        color: text.dayMuted,
    },
    symbolTyped: {
        color: accent.light,
    },
    input: {
        fontFamily: moneyFont,
        color: text.bright,
        paddingVertical: 0,
        paddingHorizontal: 0,
        textAlign: 'left',
        maxWidth: '88%',
    },
    changeSlot: {
        minHeight: 32,
        alignItems: 'center',
        justifyContent: 'center',
    },
    lastTime: {
        ...typeToken.label,
        fontSize: 14,
        color: text.muted,
    },
    chip: {
        flexDirection: 'row',
        alignItems: 'center',
        gap: 6,
        height: 32,
        paddingLeft: 10,
        paddingRight: 12,
        borderRadius: 16,
        backgroundColor: surface.track,
    },
    chipUp: {
        backgroundColor: accent.washStrong,
    },
    chipText: {
        ...typeToken.label,
        fontSize: 14,
        color: CHIP_TEXT,
    },
    chipTextUp: {
        color: accent.light,
    },
    chipAmount: {
        fontFamily: moneyFont,
    },
    error: {
        ...typeToken.label,
        fontSize: 14,
        color: danger.base,
        textAlign: 'center',
    },
    saveError: {
        marginBottom: 12,
    },
    primary: {
        height: control.height,
        borderRadius: radius.control,
        backgroundColor: accent.base,
        alignItems: 'center',
        justifyContent: 'center',
    },
    primaryPressed: {
        backgroundColor: accent.deep,
    },
    primaryDisabled: {
        opacity: 0.35,
    },
    primaryText: {
        ...typeToken.button,
        fontSize: 17,
        color: accent.onAccent,
    },
    quietLink: {
        alignSelf: 'center',
        minHeight: 44,
        marginTop: 6,
        paddingHorizontal: 12,
        justifyContent: 'center',
    },
    quietLinkText: {
        ...typeToken.button,
        fontSize: 15,
        fontWeight: '500',
        color: accent.light,
    },
    skipText: {
        ...typeToken.button,
        fontSize: 15,
        fontWeight: '500',
        color: text.secondary,
    },
    resultHeader: {
        flexDirection: 'row',
        alignItems: 'center',
        justifyContent: 'space-between',
        gap: 12,
    },
    resultTitleRow: {
        flex: 1,
        flexDirection: 'row',
        alignItems: 'center',
        gap: 10,
    },
    checkBubble: {
        width: 28,
        height: 28,
        borderRadius: 14,
        backgroundColor: accent.washStrong,
        alignItems: 'center',
        justifyContent: 'center',
    },
    resultTitle: {
        fontSize: 20,
        lineHeight: 26,
        fontWeight: '600',
        color: text.bright,
    },
    resultBlock: {
        alignItems: 'center',
        gap: 6,
        paddingTop: 22,
        paddingBottom: 22,
    },
    resultLabel: {
        ...typeToken.label,
        fontSize: 14,
        color: text.secondary,
    },
    resultMoney: {
        fontFamily: moneyFont,
        fontSize: 46,
        lineHeight: 54,
        color: text.bright,
    },
    resultMoneyUp: {
        color: accent.light,
    },
    fromTo: {
        fontFamily: moneyFont,
        fontSize: 13,
        color: text.muted,
        writingDirection: 'ltr',
    },
    planRow: {
        flexDirection: 'row',
        alignItems: 'center',
        gap: 12,
        paddingVertical: 14,
        paddingHorizontal: 16,
        borderRadius: 16,
        backgroundColor: accent.wash,
        marginBottom: 20,
    },
    planRowShort: {
        backgroundColor: danger.wash,
    },
    planIcon: {
        width: 36,
        height: 36,
        borderRadius: 12,
        backgroundColor: accent.washStrong,
        alignItems: 'center',
        justifyContent: 'center',
    },
    planIconShort: {
        backgroundColor: danger.wash,
    },
    planLine: {
        ...typeToken.body,
        flex: 1,
        color: text.day,
    },
    planAmount: {
        fontFamily: moneyFont,
        color: accent.light,
    },
    planAmountShort: {
        color: danger.base,
    },
    labelBlock: {
        gap: 8,
    },
    question: {
        ...typeToken.button,
        color: text.primary,
        marginBottom: 4,
    },
    tileRow: {
        flexDirection: 'row',
        gap: 8,
    },
    tile: {
        flex: 1,
        alignItems: 'center',
        justifyContent: 'center',
        borderRadius: 16,
        borderWidth: 1,
        borderColor: border.hairline,
        backgroundColor: surface.card,
        paddingHorizontal: 8,
    },
    tileTall: {
        height: 76,
        gap: 7,
    },
    tileWide: {
        height: 60,
        flexDirection: 'row',
        gap: 9,
    },
    tilePressed: {
        borderColor: border.accentStrong,
        backgroundColor: accent.wash,
    },
    tileText: {
        fontSize: 14,
        fontWeight: '500',
        color: text.primary,
    },
});

export default BalanceCheckInModal;
