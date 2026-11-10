// components/ExpenseEntry.tsx
//
// The one expense form, rendered by QuickExpenseModal (root-mounted overlay),
// which keeps the draft and save logic; this file is presentation only. (The
// dashboard's own TransactionBottomSheet was deleted on 2026-09-28: Home opens
// Quick Expense now.)
//
// Shape (design: "Add Expense Redesign", option A, 2026-09-19; input tiles +
// split row from "Log Expense Cleanup", option A, 2026-09-24):
//   input tiles (scan app / scan receipt / speak) → big amount → what it was
//   (optional) → [recents] → Category / When / Pay from / Split rows → [extras]
//   → Save. One primary action, at the bottom. Category, day and account
//   choices open inline under their row and close on pick, so the draft above
//   never moves out of view and no nested overlay is needed.
//
// Launch review 2026-09-27 (5.2): the amount is the only thing Save needs.
// The name is optional (the parent files an unnamed spend under its
// category), and "When" catches up yesterday's spending by hand.
import { type ReactNode, type Ref, useEffect, useState } from 'react';
import { ActivityIndicator, Keyboard, StyleSheet, Switch, View, type LayoutChangeEvent, type TextInput as RNTextInput } from 'react-native';
import Animated, { Easing, Extrapolation, FadeInDown, interpolate, useAnimatedStyle, useReducedMotion, useSharedValue, withDelay, withSpring, withTiming } from 'react-native-reanimated';
import { CalendarDays, Check, ChevronRight, Lock, Mic, Receipt, Smartphone, Users, Wallet, WifiOff } from 'lucide-react-native';
import { Pressable } from './Pressable';
import { CHROME_FONT_SCALE } from './fontScaleCap';
import { Text } from './Text';
import { TextInput } from './TextInput';
import { CATEGORIES } from '../constants/Categories';
import { accent, border, surface, text } from '../constants/designTokens';
import { accountDisplayLabel, type BankAccountOption } from '../lib/accountOptions';
import { translateUiString } from '../lib/i18n/translationStore';
import { SPRING } from '../lib/motion';
import { ReceiptScanBeam } from './animations/ReceiptScanBeam';
import { ExpenseDictation } from '../modules/expense-dictation';

export type ExpenseEntryProps = {
    currencySymbol: string;
    amount: string;
    onAmountChange: (value: string) => void;
    merchant: string;
    onMerchantChange: (value: string) => void;
    /** The name field lost focus: the dashboard sheet splits "3.5k bolt" typed there into amount and name. */
    onMerchantEndEditing?: () => void;
    category: string;
    onCategoryChange: (name: string) => void;
    /** Linked / manual accounts. The "Pay from" row only shows when there is a choice. */
    accounts: BankAccountOption[];
    walletLabel: string;
    selectedAccountId: string | null;
    onAccountChange: (id: string | null) => void;
    isOnline: boolean;
    loading: boolean;
    canSave: boolean;
    onSave: () => void;
    /** True once the save went through: the button becomes a tick and the parent closes after SAVED_HOLD_MS. */
    saved?: boolean;
    /** Receipt scan state: 'reading' swaps the amount block for the beam; 'done' shows the receipt chip. */
    receiptStatus?: ReceiptStatus;
    /** Bumps per finished receipt read so the filled fields replay their landing. */
    receiptRunId?: number;
    /** Quick Expense saves from the keyboard's return key; the dashboard sheet just puts the keyboard away. */
    saveOnNameSubmit?: boolean;
    /**
     * Screenshot scanning is locked (free account, no free scan left). The scan
     * cards go, and one quiet "Screenshot it with Pro" link under Save calls
     * onScanBankApp instead, which the parent points at the paywall.
     */
    scanLocked?: boolean;
    /** Scan access isn't known yet (see entryScanRow): the cards stay, inert. */
    scanPending?: boolean;
    onScanBankApp: () => void;
    /** Receipt scanning has no backend mode yet; the card renders only once a handler exists. */
    onScanReceipt?: () => void;
    onSpeakExpense?: () => void;
    /**
     * The free weekly allowance after the free Pro ends (DECISIONS D26): one quiet line above the amount, e.g. "3 of 5 free
     * expenses left this week". Already translated. Absent when the allowance is off, so the form is exactly as before.
     */
    allowanceLine?: string | null;
    /** The week's free expenses as dots (the ones left in green); `left` 0 draws the line as a soft notice instead. */
    allowanceDots?: { left: number; total: number } | null;
    /**
     * Scanning and speaking need Stash Pro for this person (an expired member on the allowance): the three cards go,
     * and one quiet "Scan or speak it with Pro" link under Save calls onLockedCardPress (the parent opens the
     * membership screen). The "Screenshot it with Pro" link is not needed then.
     */
    cardsLocked?: boolean;
    onLockedCardPress?: (card: LockedCard) => void;
    /** Which day the spend happened. The "When" row only shows with a handler. */
    day?: ExpenseDay;
    onDayChange?: (day: ExpenseDay) => void;
    /** Split-with-others switch, the last choice row. Hidden offline or without a handler. */
    splitWithOthers?: boolean;
    onSplitWithOthersChange?: (value: boolean) => void;
    /** Rendered under the name field (Quick Expense's recent-merchant chips). */
    recents?: ReactNode;
    /** Rendered between the choice rows and Save (the split-with-others toggle). */
    children?: ReactNode;
    amountRef?: Ref<RNTextInput>;
    /**
     * What was typed before the form was closed or interrupted is back (lib/expenseDraft.ts): one quiet line above
     * the amount says so, with "Clear" (onClearDraft) for a fresh start. Absent or false: the form is exactly as before.
     */
    draftRestored?: boolean;
    onClearDraft?: () => void;
};

export type LockedCard = 'scan_bank' | 'scan_receipt' | 'speak';
export type ExpensePicker = 'category' | 'day' | 'account';
export type ExpenseDay = 'today' | 'yesterday';
const DAY_OPTIONS: readonly { id: ExpenseDay; label: string }[] = [
    { id: 'today', label: 'Today' },
    { id: 'yesterday', label: 'Yesterday' },
];
export type ReceiptStatus = 'idle' | 'reading' | 'done';
/** How long the tick stays before the parent closes the sheet: press → morph → tick lands. */
export const SAVED_HOLD_MS = 650;

/**
 * What an entry sheet's scan row does. Both entry sheets stay mounted all
 * session while the scanner spends (or the server refunds) the free scan, so
 * each open re-reads the cached allowance, which the scanner's own re-read
 * writes as soon as it knows. `cachedFreeLeft` is that read (null: none yet,
 * or the sheet's live re-read has landed and useScanAccess is current again).
 *   - Pro, or a free scan left: the cards.
 *   - None known while Pro status is still loading: the cards, inert, so no
 *     tap made before access is known can reach the lock card.
 *   - None left: no cards, the Pro link.
 */
export function entryScanRow(
    access: { loading: boolean; isPro: boolean; freeLeft: number | null },
    cachedFreeLeft: number | null,
): { scanLocked: boolean; scanPending: boolean } {
    if (access.isPro) return { scanLocked: false, scanPending: false };
    const freeLeft = cachedFreeLeft ?? access.freeLeft;
    if ((freeLeft ?? 0) > 0) return { scanLocked: false, scanPending: false };
    if (access.loading) return { scanLocked: false, scanPending: true };
    return { scanLocked: true, scanPending: false };
}

/**
 * Is the free-scan count known (the cache or this copy of useScanAccess)? The
 * lock link opens a sheet that says "You've used your free scans" only when it
 * is: unknown (offline, no cache) is neutral, never "used".
 */
export function entryScanCountKnown(
    access: { freeLeft: number | null },
    cachedFreeLeft: number | null,
): boolean {
    return (cachedFreeLeft ?? access.freeLeft) !== null;
}

const WALLET_ID = null;
/** English source key (constants/i18n/scanAccessStrings.ts). */
const SCAN_WITH_PRO = 'Tired of typing? Screenshot it with Pro';

export function ExpenseEntry({
    currencySymbol, amount, onAmountChange, merchant, onMerchantChange, onMerchantEndEditing, category, onCategoryChange,
    accounts, walletLabel, selectedAccountId, onAccountChange, isOnline, loading, canSave, onSave,
    onScanBankApp, onScanReceipt, onSpeakExpense, splitWithOthers = false, onSplitWithOthersChange, recents, children, amountRef, saveOnNameSubmit = false,
    day = 'today', onDayChange,
    saved = false, receiptStatus = 'idle', receiptRunId = 0, scanLocked = false,
    scanPending = false, allowanceLine = null, allowanceDots = null, cardsLocked = false, onLockedCardPress,
    draftRestored = false, onClearDraft,
}: ExpenseEntryProps) {
    const reduceMotion = useReducedMotion();
    // After a receipt read, the filled fields land in a stagger. Keyed on the
    // run so it replays per read and never on ordinary re-renders.
    const land = (delay: number) => (receiptRunId > 0 && !reduceMotion ? FadeInDown.duration(280).delay(delay) : undefined);
    const runKey = `run-${receiptRunId}`;
    const [open, setOpen] = useState<ExpensePicker | null>(null);
    const toggle = (which: ExpensePicker) => {
        Keyboard.dismiss();
        setOpen(open === which ? null : which);
    };
    const selectedCategory = CATEGORIES.find((cat) => cat.name === category) ?? { name: category, emoji: '📦', color: '#64748B' };
    const selectedAccount = accounts.find((account) => account.id === selectedAccountId);
    const accountLabel = selectedAccount ? accountDisplayLabel(selectedAccount) : walletLabel;
    const saveDisabled = loading || !canSave;
    const showSplit = isOnline && !!onSplitWithOthersChange;
    const showDay = !!onDayChange;
    const hasAccounts = accounts.length > 0;
    const dayLabel = translateUiString(day === 'yesterday' ? 'Yesterday' : 'Today');
    const canSpeak = !!ExpenseDictation && !!onSpeakExpense;

    return (
        <View style={styles.form}>
            {!isOnline && (
                <View style={styles.offline} accessibilityRole="text">
                    <WifiOff size={18} color={OFFLINE} />
                    <Text style={styles.offlineText}>You're offline. This saves when you're back online.</Text>
                </View>
            )}

            {/* Input tiles — the fast paths, one row, one look. They never
                appear or vanish with the draft, so the layout never jumps.
                Offline the scans stay visible but inert, with one line saying
                why; speaking works on-device. Locked (no free scan left) the
                scans go entirely and the Pro link under Save takes their
                place. While scan access is unknown they stay, inert. */}
            {/* Locked for this person (an expired member on the free allowance): no row of three locked cards, one
                quiet "Scan or speak it with Pro" link under Save instead (owner, 25 Oct: calmer). */}
            {receiptStatus !== 'reading' && !cardsLocked && (!scanLocked || canSpeak) && <View>
                <View style={styles.scanRow}>
                    {!scanLocked && <>
                        <ScanCard ph-label="expense.scan-bank-app" icon={<Smartphone size={18} color={accent.light} />} label="Scan transactions" onPress={onScanBankApp} disabled={!isOnline || scanPending} />
                        {onScanReceipt ? (
                            <ScanCard ph-label="expense.scan-receipt" icon={<Receipt size={18} color={accent.light} />} label="Scan receipt" onPress={onScanReceipt} disabled={!isOnline || scanPending} />
                        ) : null}
                    </>}
                    {canSpeak ? (
                        <ScanCard ph-label="expense.speak" icon={<Mic size={18} color={accent.light} />} label="Speak it" onPress={onSpeakExpense!} disabled={loading} />
                    ) : null}
                </View>
                {!scanLocked && !isOnline && <Text style={styles.scanHint}>Scanning needs internet.</Text>}
            </View>}

            {receiptStatus === 'reading' ? (
                <View style={styles.reading} accessibilityRole="progressbar" accessibilityLabel={translateUiString('Reading your receipt')}>
                    <ReceiptScanBeam />
                </View>
            ) : (
            <>
            {/* The week's free expenses (D26): one quiet line with a dot per free expense (the ones left in green), right
                where the amount is typed. Once they are used, the same words in a soft box: Save still keeps the draft. */}
            {allowanceLine ? (allowanceDots && allowanceDots.left <= 0 ? (
                <View style={styles.allowanceUsed}>
                    <Text style={styles.allowanceUsedText} translate={false} testID="expense-allowance-line" accessibilityLiveRegion="polite">
                        {allowanceLine}
                    </Text>
                </View>
            ) : (
                <View style={styles.allowanceRow}>
                    {allowanceDots ? (
                        <View style={styles.allowanceDots} accessibilityElementsHidden importantForAccessibility="no-hide-descendants" testID="expense-allowance-dots">
                            {Array.from({ length: Math.min(20, Math.max(0, allowanceDots.total)) }, (_, i) => (
                                <View key={i} style={[styles.allowanceDot, i >= allowanceDots.total - allowanceDots.left && styles.allowanceDotLeft]} />
                            ))}
                        </View>
                    ) : null}
                    <Text style={styles.allowanceLine} translate={false} testID="expense-allowance-line" accessibilityLiveRegion="polite">
                        {allowanceLine}
                    </Text>
                </View>
            )) : null}
            {draftRestored && !saved ? (
                <View style={styles.draftRow} testID="expense-draft-line">
                    <Text style={styles.draftText} accessibilityLiveRegion="polite">Your unsaved expense is back</Text>
                    {onClearDraft ? (
                        <Pressable ph-label="expense.draft-clear" onPress={onClearDraft} style={styles.draftClear} hitSlop={6} accessibilityRole="button" accessibilityLabel="Clear" testID="expense-draft-clear">
                            <Text style={styles.draftClearText}>Clear</Text>
                        </Pressable>
                    ) : null}
                </View>
            ) : null}
            <Animated.View key={`${runKey}-amount`} entering={land(0)} style={styles.amountRow}>
                {/* Already display-size (56pt): grows only to CHROME_FONT_SCALE so a long amount stays inside its 300pt. */}
                <Text style={styles.currency} translate={false} maxFontSizeMultiplier={CHROME_FONT_SCALE}>{currencySymbol}</Text>
                <TextInput
                    ref={amountRef}
                    maxFontSizeMultiplier={CHROME_FONT_SCALE}
                    style={styles.amount}
                    value={amount}
                    onChangeText={onAmountChange}
                    placeholder="0"
                    placeholderTextColor={text.muted}
                    keyboardType="decimal-pad"
                    accessibilityLabel={translateUiString('Expense amount')}
                    returnKeyType="done"
                    onSubmitEditing={() => Keyboard.dismiss()}
                    maxLength={12}
                />
            </Animated.View>
            </>
            )}

            {receiptStatus !== 'reading' && (
            <Animated.View key={`${runKey}-name`} entering={land(120)}>
                <TextInput
                    style={styles.name}
                    value={merchant}
                    onChangeText={onMerchantChange}
                    placeholder={translateUiString('What was it? (optional)')}
                    placeholderTextColor={text.muted}
                    accessibilityLabel={translateUiString('Expense name')}
                    returnKeyType="done"
                    onSubmitEditing={() => (saveOnNameSubmit && canSave ? onSave() : Keyboard.dismiss())}
                    onEndEditing={onMerchantEndEditing}
                    maxLength={60}
                />
                {receiptStatus === 'done' && (
                    <View style={styles.receiptChip}>
                        <Receipt size={15} color={accent.light} />
                        <Text style={styles.receiptChipText}>From your receipt</Text>
                        <Check size={14} color={accent.light} />
                    </View>
                )}
                {recents}
            </Animated.View>
            )}

            {/* Choice rows. The value is always visible; tapping opens the
                options inline under the row and picking one closes them.
                While a receipt is being read, only the beam shows: nothing to
                pick or save until the fields land. */}
            {receiptStatus !== 'reading' && (<>
            <Animated.View key={`${runKey}-rows`} entering={land(240)} style={styles.rows}>
                <ChoiceRow
                    ph-label="expense.category-row"
                    icon={<Text style={styles.emoji} translate={false}>{selectedCategory.emoji}</Text>}
                    tint={selectedCategory.color}
                    label="Category"
                    value={translateUiString(selectedCategory.name)}
                    expanded={open === 'category'}
                    onPress={() => toggle('category')}
                    accessibilityLabel={translateUiString('Change category')}
                    divider={open === 'category' || showDay || hasAccounts || showSplit}
                />
                {open === 'category' && (
                    <View style={[styles.options, (showDay || hasAccounts || showSplit) && styles.optionsDivider]}>
                        {CATEGORIES.map((cat) => {
                            const selected = cat.name === selectedCategory.name;
                            return (
                                <Pressable
                                    ph-label="expense.category-option"
                                    key={cat.name}
                                    onPress={() => { onCategoryChange(cat.name); setOpen(null); }}
                                    style={[styles.tile, selected && styles.tileSelected]}
                                    accessibilityRole="button"
                                    accessibilityState={{ selected }}
                                >
                                    <View style={[styles.tileIcon, { backgroundColor: cat.color + '29' }]}>
                                        <Text style={styles.emojiSmall} translate={false}>{cat.emoji}</Text>
                                    </View>
                                    <Text style={styles.tileLabel} numberOfLines={1}>{cat.name}</Text>
                                    {selected && <Check size={14} color={accent.light} />}
                                </Pressable>
                            );
                        })}
                    </View>
                )}
                {showDay && (
                    <ChoiceRow
                        ph-label="expense.day-row"
                        icon={<CalendarDays size={18} color={DAY_TINT} />}
                        tint={DAY_TINT}
                        label="When"
                        value={dayLabel}
                        expanded={open === 'day'}
                        onPress={() => toggle('day')}
                        accessibilityLabel={translateUiString('Change day')}
                        divider={open === 'day' || hasAccounts || showSplit}
                    />
                )}
                {showDay && open === 'day' && (
                    <View style={[styles.list, (hasAccounts || showSplit) && styles.optionsDivider]}>
                        {DAY_OPTIONS.map((option) => {
                            const selected = option.id === day;
                            return (
                                <Pressable
                                    ph-label="expense.day-option"
                                    key={option.id}
                                    onPress={() => { onDayChange?.(option.id); setOpen(null); }}
                                    style={styles.listRow}
                                    accessibilityRole="button"
                                    accessibilityState={{ selected }}
                                    testID={`expense-day-${option.id}`}
                                >
                                    <Text style={[styles.listLabel, selected && styles.listLabelSelected]} numberOfLines={1}>{option.label}</Text>
                                    {selected && <Check size={18} color={accent.light} />}
                                </Pressable>
                            );
                        })}
                    </View>
                )}
                {hasAccounts && (
                    <ChoiceRow
                        ph-label="expense.account-row"
                        icon={<Wallet size={18} color={accent.light} />}
                        tint={accent.base}
                        label="Pay from"
                        value={accountLabel}
                        expanded={open === 'account'}
                        onPress={() => toggle('account')}
                        accessibilityLabel={translateUiString('Change account')}
                        divider={open === 'account' || showSplit}
                    />
                )}
                {open === 'account' && (
                    <View style={[styles.list, showSplit && styles.optionsDivider]}>
                        {[{ id: WALLET_ID, label: walletLabel }, ...accounts.map((account) => ({ id: account.id, label: accountDisplayLabel(account) }))].map((option) => {
                            const selected = option.id === selectedAccountId;
                            return (
                                <Pressable
                                    ph-label="expense.account-option"
                                    key={option.id ?? 'wallet'}
                                    onPress={() => { onAccountChange(option.id); setOpen(null); }}
                                    style={styles.listRow}
                                    accessibilityRole="button"
                                    accessibilityState={{ selected }}
                                >
                                    <Text style={[styles.listLabel, selected && styles.listLabelSelected]} numberOfLines={1} translate={false}>{option.label}</Text>
                                    {selected && <Check size={18} color={accent.light} />}
                                </Pressable>
                            );
                        })}
                    </View>
                )}
                {showSplit && (
                    <Pressable
                        ph-label="expense.split-toggle"
                        onPress={() => onSplitWithOthersChange?.(!splitWithOthers)}
                        style={styles.row}
                        accessibilityRole="switch"
                        accessibilityLabel={translateUiString('Split this with others')}
                        accessibilityState={{ checked: splitWithOthers }}
                    >
                        <View style={[styles.rowIcon, { backgroundColor: SPLIT_TINT + '29' }]}>
                            <Users size={17} color={SPLIT_TINT} />
                        </View>
                        <Text style={styles.rowLabel}>Split this with others</Text>
                        {/* Drawn by the native switch; the row owns the tap and the a11y node. */}
                        <View pointerEvents="none" accessibilityElementsHidden importantForAccessibility="no-hide-descendants">
                            <Switch
                                value={splitWithOthers}
                                trackColor={{ false: 'rgba(148,163,184,0.24)', true: accent.base }}
                                thumbColor="#ffffff"
                                ios_backgroundColor="rgba(148,163,184,0.24)"
                            />
                        </View>
                    </Pressable>
                )}
            </Animated.View>
            {showSplit && splitWithOthers && (
                <Text style={styles.splitHint}>After you save, we open the split with this amount filled in.</Text>
            )}

            {children}

            <SaveButton
                ph-label="expense.save"
                saved={saved}
                loading={loading}
                disabled={saveDisabled}
                onPress={onSave}
                label={isOnline ? 'Save expense' : 'Save offline'}
                accessibilityLabel={translateUiString(isOnline ? 'Save expense' : 'Save expense offline')}
            />
            {/* The one secondary action, quiet, and gone while Save is busy. */}
            {scanLocked && !cardsLocked && !loading && !saved && (
                <Pressable
                    ph-label="expense.scan-pro-link"
                    onPress={onScanBankApp}
                    style={styles.proLink}
                    accessibilityRole="button"
                    accessibilityLabel={translateUiString(SCAN_WITH_PRO)}
                >
                    <Text style={styles.proLinkText}>{SCAN_WITH_PRO}</Text>
                </Pressable>
            )}
            {cardsLocked && !loading && !saved && (
                <Pressable
                    ph-label="expense.locked-pro-link"
                    onPress={() => onLockedCardPress?.('scan_bank')}
                    style={[styles.proLink, styles.lockedLink]}
                    accessibilityRole="button"
                    accessibilityLabel={translateUiString('Scan or speak it with Pro')}
                    testID="expense-locked-link"
                >
                    <Lock size={14} color={text.secondary} strokeWidth={2.2} />
                    <Text style={styles.lockedLinkText}>Scan or speak it with Pro</Text>
                </Pressable>
            )}
            </>)}
        </View>
    );
}

/**
 * The one primary button. On `saved` it presses, narrows into a 56 pt disc
 * with SPRING.snappy while the label fades, the tick springs in and a ring
 * ripples out — the "expense logged" beat from the design. Reduced motion
 * jumps to the tick.
 */
function SaveButton({ saved, loading, disabled, onPress, label, accessibilityLabel }: {
    saved: boolean; loading: boolean; disabled: boolean; onPress: () => void; label: string; accessibilityLabel: string;
}) {
    const reduceMotion = useReducedMotion();
    const [size, setSize] = useState({ width: 0, height: 0 });
    const progress = useSharedValue(0);
    const ripple = useSharedValue(0);
    useEffect(() => {
        if (!saved) {
            progress.value = 0;
            ripple.value = 0;
            return;
        }
        if (reduceMotion) {
            progress.value = 1;
            return;
        }
        progress.value = withSpring(1, SPRING.snappy);
        ripple.value = withDelay(220, withTiming(1, { duration: 600, easing: Easing.out(Easing.quad) }));
    }, [saved, reduceMotion, progress, ripple]);
    // Clamped: SPRING.snappy overshoots ~4%, which would squash the disc into an oval.
    const shell = useAnimatedStyle(() => ({
        width: size.width > 0 ? interpolate(progress.value, [0, 1], [size.width, 56], Extrapolation.CLAMP) : undefined,
        height: size.height > 0 ? interpolate(progress.value, [0, 1], [size.height, 56], Extrapolation.CLAMP) : undefined,
        borderRadius: interpolate(progress.value, [0, 1], [16, 28], Extrapolation.CLAMP),
    }));
    const labelStyle = useAnimatedStyle(() => ({
        opacity: interpolate(progress.value, [0, 0.35], [1, 0], Extrapolation.CLAMP),
    }));
    const tick = useAnimatedStyle(() => ({
        opacity: interpolate(progress.value, [0.4, 1], [0, 1], Extrapolation.CLAMP),
        transform: [{ scale: interpolate(progress.value, [0.4, 1], [0.4, 1], Extrapolation.CLAMP) }],
    }));
    const rippleStyle = useAnimatedStyle(() => ({
        // Invisible at rest (the disabled button is translucent, so it would show through).
        opacity: interpolate(ripple.value, [0, 0.02, 1], [0, 0.45, 0], Extrapolation.CLAMP),
        transform: [{ scale: interpolate(ripple.value, [0, 1], [1, 2.6]) }],
    }));
    const inert = disabled || saved;
    return (
        <View style={styles.saveWrap} onLayout={(e: LayoutChangeEvent) => setSize({ width: e.nativeEvent.layout.width, height: e.nativeEvent.layout.height })}>
            <Animated.View pointerEvents="none" style={[styles.ripple, rippleStyle]} />
            <Animated.View style={[styles.save, shell, disabled && !saved && styles.saveDisabled]}>
                <Pressable
                    style={({ pressed }) => [styles.saveHit, pressed && !inert && styles.saveHitPressed]}
                    onPress={onPress}
                    disabled={inert}
                    accessibilityRole="button"
                    accessibilityState={{ disabled: inert, busy: loading && !saved }}
                    accessibilityLabel={saved ? translateUiString('Saved') : accessibilityLabel}
                >
                    {loading && !saved ? (
                        <ActivityIndicator color={accent.onAccent} />
                    ) : (
                        <Animated.View style={labelStyle}>
                            <Text style={styles.saveText}>{label}</Text>
                        </Animated.View>
                    )}
                    <Animated.View style={[styles.saveTick, tick]} pointerEvents="none">
                        <Check size={28} color={accent.onAccent} strokeWidth={2.6} />
                    </Animated.View>
                </Pressable>
            </Animated.View>
        </View>
    );
}

function ScanCard({ icon, label, onPress, disabled }: { icon: ReactNode; label: string; onPress: () => void; disabled: boolean }) {
    return (
        <Pressable
            onPress={onPress}
            disabled={disabled}
            style={[styles.scanCard, disabled && styles.disabled]}
            accessibilityRole="button"
            accessibilityState={{ disabled }}
        >
            <View style={styles.scanIcon}>{icon}</View>
            {/* Three tiles share one row (about 100pt of text width each): past CHROME_FONT_SCALE the
                longest word ("transactions") no longer fits and iOS breaks it mid-word. */}
            <Text style={styles.scanLabel} numberOfLines={2} maxFontSizeMultiplier={CHROME_FONT_SCALE}>{label}</Text>
        </Pressable>
    );
}

function ChoiceRow({ icon, tint, label, value, expanded, onPress, accessibilityLabel, divider }: {
    icon: ReactNode; tint: string; label: string; value: string; expanded: boolean;
    onPress: () => void; accessibilityLabel: string; divider: boolean;
}) {
    return (
        <Pressable
            onPress={onPress}
            style={[styles.row, divider && styles.rowDivider]}
            accessibilityRole="button"
            accessibilityLabel={accessibilityLabel}
            accessibilityValue={{ text: value }}
            accessibilityState={{ expanded }}
        >
            <View style={[styles.rowIcon, { backgroundColor: tint + '29' }]}>{icon}</View>
            <Text style={styles.rowLabel}>{label}</Text>
            <Text style={styles.rowValue} numberOfLines={1} translate={false}>{value}</Text>
            <View style={expanded ? styles.chevronOpen : undefined}>
                <ChevronRight size={18} color={text.muted} />
            </View>
        </Pressable>
    );
}

const OFFLINE = '#fbbf24';
const SPLIT_TINT = '#a5b4fc';
const DAY_TINT = '#7dd3fc';

const styles = StyleSheet.create({
    form: { gap: 16 },
    offline: {
        flexDirection: 'row', alignItems: 'center', gap: 10, minHeight: 44, paddingHorizontal: 14,
        borderRadius: 12, backgroundColor: 'rgba(245,158,11,0.12)',
    },
    offlineText: { flex: 1, color: OFFLINE, fontSize: 14, fontWeight: '500' },
    scanRow: { flexDirection: 'row', gap: 10 },
    scanCard: {
        flex: 1, alignItems: 'center', justifyContent: 'center', gap: 8, minHeight: 84, paddingHorizontal: 6, paddingVertical: 12,
        borderRadius: 14, borderWidth: 1, borderColor: border.hairline, backgroundColor: surface.card,
    },
    scanIcon: { width: 36, height: 36, borderRadius: 18, backgroundColor: accent.washStrong, alignItems: 'center', justifyContent: 'center' },
    scanLabel: { color: text.primary, fontSize: 13, lineHeight: 17, fontWeight: '500', textAlign: 'center' },
    allowanceRow: { flexDirection: 'row', flexWrap: 'wrap', alignItems: 'center', justifyContent: 'center', columnGap: 8, rowGap: 4, marginBottom: -4 },
    allowanceDots: { flexDirection: 'row', columnGap: 4 },
    allowanceDot: { width: 7, height: 7, borderRadius: 3.5, backgroundColor: 'rgba(148,163,184,0.28)' },
    allowanceDotLeft: { backgroundColor: accent.base },
    allowanceLine: { color: text.secondary, fontSize: 13, lineHeight: 18, textAlign: 'center' },
    allowanceUsed: {
        alignSelf: 'stretch', paddingVertical: 10, paddingHorizontal: 14, borderRadius: 12,
        backgroundColor: surface.subtle, borderWidth: 1, borderColor: border.hairline,
    },
    allowanceUsedText: { color: text.primary, fontSize: 14, lineHeight: 20, textAlign: 'center' },
    lockedLink: { flexDirection: 'row', alignItems: 'center', columnGap: 8 },
    lockedLinkText: { color: text.secondary, fontSize: 14, fontWeight: '500', textAlign: 'center' },
    scanHint: { color: text.muted, fontSize: 13, textAlign: 'center', paddingTop: 8 },
    draftRow: { flexDirection: 'row', flexWrap: 'wrap', alignItems: 'center', justifyContent: 'center', columnGap: 4, marginBottom: -8 },
    draftText: { color: text.secondary, fontSize: 13, lineHeight: 18, textAlign: 'center' },
    draftClear: { minHeight: 44, paddingHorizontal: 8, justifyContent: 'center' },
    draftClearText: { color: accent.light, fontSize: 13, fontWeight: '600' },
    proLink: { alignSelf: 'center', minHeight: 44, paddingHorizontal: 12, justifyContent: 'center' },
    proLinkText: { color: accent.light, fontSize: 14, fontWeight: '600', textAlign: 'center' },
    disabled: { opacity: 0.4 },
    amountRow: { flexDirection: 'row', alignItems: 'baseline', justifyContent: 'center', gap: 4, paddingTop: 4 },
    currency: { fontSize: 30, fontWeight: '500', color: text.muted },
    amount: {
        minWidth: 72, maxWidth: 300, fontSize: 56, fontWeight: '600', letterSpacing: -1.5, color: text.primary,
        textAlign: 'center', padding: 0, includeFontPadding: false,
    },
    name: {
        height: 52, fontSize: 18, letterSpacing: 0, color: text.primary, textAlign: 'center', paddingHorizontal: 8,
        borderBottomWidth: 1, borderBottomColor: border.hairline,
    },
    rows: { borderRadius: 16, borderWidth: 1, borderColor: border.hairline, backgroundColor: surface.card, overflow: 'hidden' },
    row: { flexDirection: 'row', alignItems: 'center', gap: 12, minHeight: 58, paddingLeft: 12, paddingRight: 10 },
    rowDivider: { borderBottomWidth: 1, borderBottomColor: border.divider },
    rowIcon: { width: 34, height: 34, borderRadius: 17, alignItems: 'center', justifyContent: 'center' },
    rowLabel: { flex: 1, fontSize: 16, color: text.secondary },
    splitHint: { color: text.secondary, fontSize: 13, lineHeight: 18, marginTop: -8 },
    rowValue: { flexShrink: 1, fontSize: 16, fontWeight: '500', color: text.primary },
    chevronOpen: { transform: [{ rotate: '90deg' }] },
    emoji: { fontSize: 17 },
    emojiSmall: { fontSize: 13 },
    options: { flexDirection: 'row', flexWrap: 'wrap', gap: 10, padding: 12 },
    optionsDivider: { borderBottomWidth: 1, borderBottomColor: border.divider },
    tile: {
        width: '48%', flexGrow: 1, flexDirection: 'row', alignItems: 'center', gap: 10, minHeight: 52, paddingHorizontal: 10,
        borderRadius: 14, borderWidth: 1, borderColor: border.hairline, backgroundColor: surface.panel,
    },
    tileSelected: { borderColor: accent.base, backgroundColor: accent.wash },
    tileIcon: { width: 26, height: 26, borderRadius: 13, alignItems: 'center', justifyContent: 'center' },
    tileLabel: { flex: 1, fontSize: 14, fontWeight: '500', color: text.primary },
    list: { paddingVertical: 4 },
    listRow: { flexDirection: 'row', alignItems: 'center', gap: 12, minHeight: 50, paddingLeft: 58, paddingRight: 16 },
    listLabel: { flex: 1, fontSize: 16, color: text.secondary },
    listLabelSelected: { color: text.primary, fontWeight: '500' },
    saveWrap: { minHeight: 56, alignSelf: 'stretch', alignItems: 'center', justifyContent: 'center' },
    ripple: { position: 'absolute', width: 56, height: 56, borderRadius: 28, backgroundColor: accent.base },
    save: { alignSelf: 'stretch', minHeight: 56, borderRadius: 16, backgroundColor: accent.base, overflow: 'hidden' },
    saveHit: { flex: 1, minHeight: 56, alignItems: 'center', justifyContent: 'center', paddingHorizontal: 16 },
    saveHitPressed: { backgroundColor: 'rgba(4,20,14,0.14)' },
    saveDisabled: { opacity: 0.4 },
    saveText: { color: accent.onAccent, fontSize: 17, fontWeight: '600', textAlign: 'center' },
    saveTick: { position: 'absolute', alignItems: 'center', justifyContent: 'center' },
    reading: { alignItems: 'center', paddingVertical: 4 },
    receiptChip: {
        alignSelf: 'center', marginTop: 10, flexDirection: 'row', alignItems: 'center', gap: 8, height: 34, paddingHorizontal: 12,
        borderRadius: 17, borderWidth: 1, borderColor: border.hairline, backgroundColor: surface.card,
    },
    receiptChipText: { fontSize: 13, color: text.secondary },
});
