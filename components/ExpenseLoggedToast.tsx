// components/ExpenseLoggedToast.tsx
//
// The confirmation after a Quick Expense save: "£3.20 logged", the plan's new
// "£X a day until …" when the account has a plan, and one Undo. Launch review
// 2026-09-27 (5.2): the sheet closes on Save, so the reward and the way back
// have to live somewhere that outlasts it.
//
// Mounted once in app/_layout.tsx next to RoundupToast. Inert until
// EXPENSE_LOGGED_EVENT fires. Where it sits and when it hides are deliberate:
//  - At the TOP, under the status bar. At the bottom it covered Home's
//    "Add expense", so the next log's tap could land on Undo and delete the
//    one just saved.
//  - A tap on the card (not Undo) dismisses it. Undo is claimed synchronously
//    and stays spent, so a double tap can't reverse the balance twice.
//  - Hidden while the Face ID vault is locked, and gone the moment the app
//    leaves the foreground, so neither the lock screen nor the app-switcher
//    snapshot shows an amount, and Undo can't run behind the lock.
// Undo goes through lib/transactionEdit's deleteTransaction (reverses the
// wallet or manual-card balance, then deletes the row), the path the voice
// logger's Undo uses. It first dismisses any impulse flag the row raised.

import { useCallback, useEffect, useRef, useState } from 'react';
import { AccessibilityInfo, Alert, Animated, AppState, DeviceEventEmitter, StyleSheet, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { Check } from 'lucide-react-native';
import { Pressable } from './Pressable';
import { Text } from './Text';
import { useVaultUnlocked } from './BiometricVault';
import { accent, border, surface, text } from '../constants/designTokens';
import { usePlanWeek } from '../hooks/usePlanWeek';
import { Analytics } from '../lib/analytics';
import { EXPENSE_LOGGED_EVENT, type ExpenseLoggedEvent } from '../lib/expenseLoggedEvents';
import { clearSolonFlagNotification } from '../lib/notificationService';
import { emitDashboardInvalidate } from '../lib/offlineEvents';
import { formatDayMonth } from '../lib/plan/planMath';
import { supabase } from '../lib/supabase';
import { deleteTransaction } from '../lib/transactionEdit';
import { formatMoney, t, tf } from './onboarding/plan/ui/format';

/** How long the toast stays. Long enough to reach Undo, short enough to be out of the way. */
export const LOGGED_TOAST_MS = 6000;

const UNDO_FAILED = 'Could not undo that. Open Activity to remove it.';

/** Best-effort: an impulse flag on a spend that no longer exists would linger on Home. */
async function dismissSolonFlags(userId: string, transactionId: string): Promise<void> {
    try {
        await supabase
            .from('solon_flags')
            .update({ status: 'dismissed', dismissed_at: new Date().toISOString() })
            .eq('user_id', userId)
            .eq('transaction_id', transactionId)
            .eq('status', 'active');
    } catch { /* the flag card still lets them dismiss it */ }
    await clearSolonFlagNotification(transactionId).catch(() => {});
}

export function ExpenseLoggedToast() {
    const insets = useSafeAreaInsets();
    const unlocked = useVaultUnlocked();
    const [logged, setLogged] = useState<(ExpenseLoggedEvent & { key: number }) | null>(null);
    const [undoing, setUndoing] = useState(false);
    const opacity = useRef(new Animated.Value(0)).current;
    const timer = useRef<ReturnType<typeof setTimeout> | null>(null);
    const seq = useRef(0);
    // Claimed synchronously on the first Undo tap, reset only by a new event.
    const undoClaimed = useRef(false);
    // The plan number after this spend. Keyed on the event, so each log re-reads.
    const plan = usePlanWeek(logged?.userId ?? null, logged?.key);

    const hide = useCallback((immediately = false) => {
        if (timer.current) clearTimeout(timer.current);
        timer.current = null;
        if (immediately) {
            opacity.setValue(0);
            setLogged(null);
            return;
        }
        Animated.timing(opacity, { toValue: 0, duration: 220, useNativeDriver: true }).start(({ finished }) => {
            if (finished) setLogged(null);
        });
    }, [opacity]);

    useEffect(() => {
        const sub = DeviceEventEmitter.addListener(EXPENSE_LOGGED_EVENT, (event: ExpenseLoggedEvent) => {
            seq.current += 1;
            undoClaimed.current = false;
            setLogged({ ...event, key: seq.current });
            setUndoing(false);
            opacity.setValue(0);
            Animated.timing(opacity, { toValue: 1, duration: 200, useNativeDriver: true }).start();
            if (timer.current) clearTimeout(timer.current);
            timer.current = setTimeout(() => hide(), LOGGED_TOAST_MS);
            try {
                AccessibilityInfo.announceForAccessibility(
                    tf('{amount} logged', { '{amount}': formatMoney(event.amount, event.currencySymbol) }),
                );
            } catch { /* best-effort */ }
        });
        // Leaving the foreground ends it at once: no amount in the app-switcher
        // snapshot, and nothing waiting above the Face ID lock on return.
        const appState = AppState.addEventListener('change', (status) => {
            if (status !== 'active') hide(true);
        });
        return () => {
            sub.remove();
            appState.remove();
            if (timer.current) clearTimeout(timer.current);
        };
    }, [opacity, hide]);

    const undo = async () => {
        if (!logged || undoClaimed.current) return;
        undoClaimed.current = true;
        setUndoing(true);
        if (timer.current) clearTimeout(timer.current);
        const { userId, id, entry } = logged;
        await dismissSolonFlags(userId, id);
        const { error } = await deleteTransaction({ userId, id })
            .catch((e: unknown) => ({ error: e }));
        hide();
        if (error) {
            Alert.alert(t(UNDO_FAILED));
            return;
        }
        try { Analytics.transactionLogUndone({ entry }); } catch { /* best-effort */ }
        emitDashboardInvalidate('quick-expense-undo');
    };

    if (!logged || !unlocked) return null;

    const amountText = formatMoney(logged.amount, logged.currencySymbol);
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
        <Animated.View
            style={[styles.wrap, { top: insets.top + 8, opacity }]}
            pointerEvents="box-none"
            testID="expense-logged-toast"
        >
            <Pressable
                style={styles.toast}
                onPress={() => hide()}
                accessibilityRole="summary"
                testID="expense-logged-card"
            >
                <View style={styles.icon}>
                    <Check size={16} color={accent.light} strokeWidth={2.6} />
                </View>
                <View style={styles.body}>
                    <Text style={styles.title} translate={false} numberOfLines={1}>
                        {tf('{amount} logged', { '{amount}': amountText })}
                    </Text>
                    {planLine ? (
                        <Text style={styles.line} translate={false} numberOfLines={2} testID="expense-logged-plan-line">
                            {planLine}
                        </Text>
                    ) : null}
                </View>
                <Pressable
                    onPress={() => void undo()}
                    disabled={undoing}
                    style={styles.undo}
                    hitSlop={8}
                    accessibilityRole="button"
                    accessibilityLabel={t('Undo')}
                    testID="expense-logged-undo"
                >
                    <Text style={styles.undoText}>Undo</Text>
                </Pressable>
            </Pressable>
        </Animated.View>
    );
}

const styles = StyleSheet.create({
    wrap: {
        position: 'absolute',
        left: 16,
        right: 16,
        zIndex: 9999,
        elevation: 12,
    },
    toast: {
        flexDirection: 'row',
        alignItems: 'center',
        gap: 12,
        minHeight: 56,
        paddingLeft: 14,
        paddingRight: 6,
        paddingVertical: 10,
        borderRadius: 16,
        borderWidth: 1,
        borderColor: border.hairline,
        backgroundColor: surface.card,
        shadowColor: '#000000',
        shadowOpacity: 0.35,
        shadowRadius: 14,
        shadowOffset: { width: 0, height: 6 },
    },
    icon: {
        width: 28,
        height: 28,
        borderRadius: 14,
        alignItems: 'center',
        justifyContent: 'center',
        backgroundColor: accent.wash,
    },
    body: { flex: 1, gap: 2 },
    title: { color: text.primary, fontSize: 15, fontWeight: '600' },
    line: { color: text.secondary, fontSize: 13, lineHeight: 18 },
    undo: { minHeight: 44, minWidth: 64, paddingHorizontal: 12, alignItems: 'center', justifyContent: 'center' },
    undoText: { color: accent.light, fontSize: 15, fontWeight: '600' },
});
