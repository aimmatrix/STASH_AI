// components/ExpenseLoggedToast.tsx
//
// The confirmation after a Quick Expense save: "£3.20 logged" and one Undo (a plan that is now
// short adds "Short by £X until …"; the new number itself is the ring's, by the week). Launch review
// 2026-09-27 (5.2): the sheet closes on Save, so the reward and the way back
// have to live somewhere that outlasts it.
//
// Mounted once in app/_layout.tsx next to RoundupToast. Inert until
// EXPENSE_LOGGED_EVENT fires. Where it sits and when it hides are deliberate:
//  - At the TOP, under the status bar. At the bottom it covered Home's
//    "Add expense", so the next log's tap could land on Undo and delete the
//    one just saved.
//  - A tap on the card (not Undo, not the comeback line) dismisses it: a quiet layer
//    behind the content, never a Pressable wrapped around the other two. Undo is claimed
//    synchronously and stays spent, so a double tap can't reverse the balance twice.
//  - Hidden while the Face ID vault is locked, and gone the moment the app
//    leaves the foreground, so neither the lock screen nor the app-switcher
//    snapshot shows an amount, and Undo can't run behind the lock.
// After a free expense of an expired member's weekly allowance (DECISIONS D26) the title also says how many are left
// ("£3.20 logged · 4 free expenses left this week"; the last one: "…that was this week's last free expense"). Undo of
// such an expense reads the access state again, because the server gives the slot back for a delete within 10 minutes.
// Undo goes through lib/transactionEdit's deleteTransaction (reverses the
// wallet or manual-card balance, then deletes the row), the path the voice
// logger's Undo uses. It first dismisses any impulse flag the row raised.
//
// Over today (2026-10-01): when the spend just logged takes today past its number,
// the second line becomes "£15 over today. Tap for your comeback plan." and a tap on
// THAT line opens the comeback sheet (Undo and the dismiss tap are unchanged). While a
// comeback is already RUNNING it never offers a second one: the line is "£15 over today.
// Tap to see your comeback." and it opens the tracker, where today reads 'over'. The
// post-log state is read once, fresh, through the shared guarded loader
// (lib/planSheetState.ts) — the same engine result the hero will show a moment later —
// and the line is simply left out if that read fails or lands after the toast is gone:
// a number is never guessed.

import { useCallback, useEffect, useRef, useState } from 'react';
import { AccessibilityInfo, Alert, Animated, AppState, DeviceEventEmitter, StyleSheet, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { Check, ChevronRight } from 'lucide-react-native';
import { Pressable } from './Pressable';
import { Text } from './Text';
import { useVaultUnlocked } from './BiometricVault';
import { accent, border, surface, text } from '../constants/designTokens';
import { usePlanWeek } from '../hooks/usePlanWeek';
import { Analytics } from '../lib/analytics';
import { catchUpEnabled, recordExpenseSavedCheckIn, undoExpenseSavedCheckIn } from '../lib/catchUp';
import { noteBusySurface } from '../lib/analyticsBus';
import { requestComebackSheet } from '../lib/comebackSheetEvents';
import { EXPENSE_LOGGED_EVENT, type ExpenseLoggedEvent } from '../lib/expenseLoggedEvents';
import { comebackOverState } from '../lib/heroPlanLine';
import { clearSolonFlagNotification } from '../lib/notificationService';
import { emitDashboardInvalidate } from '../lib/offlineEvents';
import { formatDayMonth } from '../lib/plan/planMath';
import { formatPlanMoney, planTf } from '../lib/planCopy';
import { allowanceToastTitle } from '../lib/access/accessAllowance';
import { useAccess } from '../context/accessValue';
import { loggedExpenseMayTakeTodayOver } from '../lib/homeAllowanceMemo';
import { loadPlanSheetSnapshot } from '../lib/planSheetState';
import { supabase } from '../lib/supabase';
import { cancelPendingExpenseAskForReview, undoExpenseLoggedForReview } from '../lib/reviewMoments';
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
    const access = useAccess();
    const [logged, setLogged] = useState<(ExpenseLoggedEvent & { key: number }) | null>(null);
    const [undoing, setUndoing] = useState(false);
    const opacity = useRef(new Animated.Value(0)).current;
    const timer = useRef<ReturnType<typeof setTimeout> | null>(null);
    const seq = useRef(0);
    // Claimed synchronously on the first Undo tap, reset only by a new event.
    const undoClaimed = useRef(false);
    // The plan number after this spend. Keyed on the event, so each log re-reads.
    const plan = usePlanWeek(logged?.userId ?? null, logged?.key);
    // "£15 over today. Tap for your comeback plan." (or, while a comeback is running, "…Tap to
    // see your comeback." → the tracker) — set only when the fresh post-log state says today is
    // over, and cleared with every new event.
    const [over, setOver] = useState<{ line: string; view: 'offer' | 'tracker' } | null>(null);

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
            // Logging habit pilot (flag off = no-op): the durable save earns today's check-in credit, keyed by the
            // transaction id. Fire-and-forget: a failed check-in write never touches the saved expense.
            void recordExpenseSavedCheckIn(event.userId, event.id).catch(() => {});
            setLogged({ ...event, key: seq.current });
            setUndoing(false);
            opacity.setValue(0);
            Animated.timing(opacity, { toValue: 1, duration: 200, useNativeDriver: true }).start();
            if (timer.current) clearTimeout(timer.current);
            timer.current = setTimeout(() => hide(), LOGGED_TOAST_MS);
            try {
                const amount = formatMoney(event.amount, event.currencySymbol);
                AccessibilityInfo.announceForAccessibility(
                    event.allowanceRemaining === undefined
                        ? (catchUpEnabled() ? t('Expense saved') : tf('{amount} logged', { '{amount}': amount }))
                        : allowanceToastTitle(amount, event.allowanceRemaining),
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

    // Is today over now? One fresh read per logged expense, keyed on the event so a late
    // answer for an earlier log can never land on a newer toast. A failed read or a day
    // that is not over leaves the line out.
    const loggedKey = logged?.key ?? 0;
    const loggedUserId = logged?.userId ?? null;
    const loggedAmount = logged?.amount ?? 0;
    const loggedSymbol = logged?.currencySymbol ?? '';
    useEffect(() => {
        setOver(null);
        if (!loggedKey || !loggedUserId) return;
        // The snapshot is ~10 queries and is only ever used when this spend takes today over its
        // number. When Home's own figures prove it cannot, skip it (lib/homeAllowanceMemo: any
        // doubt reads as "may", so the over-today case is unchanged).
        if (!loggedExpenseMayTakeTodayOver({ userId: loggedUserId, amount: loggedAmount, currencySymbol: loggedSymbol })) return;
        let alive = true;
        loadPlanSheetSnapshot(loggedUserId)
            .then((snap) => {
                if (!alive) return;
                const offer = snap.state.comebackOffer;
                // The rule the hero's line and the comeback sheet share: over today and worth
                // a comeback, no plan on today, plans not the problem, none started today.
                // 'running' = a comeback is already under way: no second offer, show the tracker.
                const state = comebackOverState(snap);
                if (!offer || !state) return;
                const amount = formatPlanMoney(offer.over, snap.currencyCode);
                setOver(state === 'running'
                    ? { view: 'tracker', line: planTf('{amount} over today. Tap to see your comeback.', { '{amount}': amount }) }
                    : { view: 'offer', line: planTf('{amount} over today. Tap for your comeback plan.', { '{amount}': amount }) });
            })
            .catch(() => { /* no line rather than a guess */ });
        return () => { alive = false; };
    }, [loggedKey, loggedUserId, loggedAmount, loggedSymbol]);

    const openComeback = () => {
        requestComebackSheet({ source: 'toast', view: over?.view ?? 'offer' });
        hide(true);
    };

    const undo = async () => {
        if (!logged || undoClaimed.current) return;
        undoClaimed.current = true;
        setUndoing(true);
        if (timer.current) clearTimeout(timer.current);
        const { userId, id, entry, journeyId } = logged;
        // A pending review ask must not land mid-Undo; the count only drops once the delete succeeds.
        cancelPendingExpenseAskForReview(userId);
        await dismissSolonFlags(userId, id);
        const { error } = await deleteTransaction({ userId, id, analytics: { surface: 'toast_undo', journeyId } })
            .catch((e: unknown) => ({ error: e }));
        hide();
        if (error) {
            Alert.alert(t(UNDO_FAILED));
            return;
        }
        undoExpenseLoggedForReview(userId);
        // The credit the save earned goes with it (flag off = no-op; never affects the undo).
        void undoExpenseSavedCheckIn(userId, id).catch(() => {});
        try { Analytics.transactionLogUndone({ entry }, { journey_id: journeyId }); } catch { /* best-effort */ }
        emitDashboardInvalidate('quick-expense-undo');
        // Taking back a free expense of the week (D26) within the server's refund window gives the slot back: read the
        // count again, past any read already under way (it began before the delete), so the free count returns on screen.
        if (logged.allowanceRemaining !== undefined) void access.refreshAfterChange();
    };

    // While the toast or its Undo is on screen, the optional feedback card waits.
    useEffect(() => {
        try {
            noteBusySurface('expense_toast', (!!logged && unlocked) || undoing);
        } catch {
            // analytics bus only; never reaches the toast
        }
        return () => {
            try {
                noteBusySurface('expense_toast', false);
            } catch {
                // as above
            }
        };
    }, [logged, unlocked, undoing]);

    if (!logged || !unlocked) return null;

    const amountText = formatMoney(logged.amount, logged.currencySymbol);
    // One line (owner, 25 Oct): the ring on Home already shows the new number, by the week. Only a plan that is
    // now short says so here, because that changes what the person should do.
    const planLine = plan.status === 'ready' && plan.kind === 'shortfall'
        ? tf('Short by {amount} until {date}.', {
            '{amount}': formatMoney(plan.shortBy, plan.currencySymbol),
            '{date}': formatDayMonth(plan.endDate),
        })
        : '';

    // No Pressable sits inside another: a Pressable inside a Pressable makes the OUTER one race
    // the inner for the touch (the comeback line would sometimes just dismiss the toast). The
    // dismiss target is a quiet layer BEHIND the content; the words and the icon let touches
    // fall through to it (pointerEvents), and the comeback line and Undo are siblings above it,
    // so a tap on either is theirs alone.
    return (
        <Animated.View
            style={[styles.wrap, { top: insets.top + 8, opacity }]}
            pointerEvents="box-none"
            testID="expense-logged-toast"
        >
            <View style={styles.toast}>
                <Pressable
                    style={StyleSheet.absoluteFill}
                    onPress={() => hide()}
                    accessible={false}
                    testID="expense-logged-card"
                />
                <View style={styles.icon} pointerEvents="none">
                    <Check size={16} color={accent.light} strokeWidth={2.6} />
                </View>
                <View style={styles.body} pointerEvents="box-none">
                    <View pointerEvents="none">
                        {/* A free expense of the week (D26) says how many are left; the longer line may take two. */}
                        <Text style={styles.title} translate={false} numberOfLines={logged.allowanceRemaining === undefined ? 1 : 2} testID="expense-logged-title">
                            {logged.allowanceRemaining === undefined
                                // Catch-up pilot: factual, no figure to misread as an allowance (the ring on Home carries the number).
                                ? (catchUpEnabled() ? t('Expense saved') : tf('{amount} logged', { '{amount}': amountText }))
                                : allowanceToastTitle(amountText, logged.allowanceRemaining)}
                        </Text>
                    </View>
                    {over ? (
                        // Its own tap target (ends in a chevron): opens the comeback sheet.
                        <Pressable
                            onPress={openComeback}
                            style={styles.overRow}
                            hitSlop={6}
                            accessibilityRole="button"
                            testID="expense-logged-comeback-line"
                        >
                            <Text style={styles.overLine} translate={false} numberOfLines={2}>{over.line}</Text>
                            <ChevronRight size={14} color={accent.light} />
                        </Pressable>
                    ) : planLine ? (
                        <View pointerEvents="none">
                            <Text style={styles.line} translate={false} numberOfLines={2} testID="expense-logged-plan-line">
                                {planLine}
                            </Text>
                        </View>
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
            </View>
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
    overRow: { flexDirection: 'row', alignItems: 'center', gap: 4 },
    overLine: { flexShrink: 1, color: accent.light, fontSize: 13, lineHeight: 18 },
    undo: { minHeight: 44, minWidth: 64, paddingHorizontal: 12, alignItems: 'center', justifyContent: 'center' },
    undoText: { color: accent.light, fontSize: 15, fontWeight: '600' },
});
