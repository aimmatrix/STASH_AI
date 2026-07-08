// components/FirstWinsCard.tsx
//
// The persistent "First Wins" checklist — a non-blocking getting-started card
// pinned under the dashboard's Safe-to-Spend hero. It replaced the passive
// 5-slide tutorial: instead of a one-shot slideshow users skip, guidance LIVES
// on the dashboard across sessions until the three wins are done, and each row
// deep-links straight into the action.
//
// Three wins: account created (pre-done, endowed progress), get your first money
// read (taps into Atlas; ticks only once a real message has been sent — see
// lib/firstWins detectFirstReadDone), log your first expense (opens the same
// add-transaction sheet as the + button; ticks from the dashboard's tx count).
//
// Returning/active users who already have all three never see the card (it
// retires silently). State + retirement live in lib/firstWins.ts.

import { router } from 'expo-router';
import * as Haptics from 'expo-haptics';
import { useFocusEffect } from '@react-navigation/native';
import { Check, ChevronDown, ChevronRight, ChevronUp, MessageCircle, Phone, Plus } from 'lucide-react-native';
import React, { useCallback, useEffect, useRef, useState } from 'react';
import { StyleSheet, View } from 'react-native';
import { Text } from './Text';
import { Pressable } from './Pressable';
import { Analytics } from '../lib/analytics';
import { translateUiString } from '../lib/i18n/translationStore';
import {
    detectFirstReadDone,
    hasRetiredFirstWins,
    markFirstWinsRetired,
} from '../lib/firstWins';
import { canUseSolonCall } from '../lib/subscription';

const COLORS = {
    bg: '#0B1220',
    surface: '#111827',
    border: 'rgba(16,185,129,0.22)',
    text: '#F9FAFB',
    textMuted: '#9CA3AF',
    textDim: '#6B7280',
    emerald: '#10B981',
    emeraldLite: '#34D8A4',
};

// Reuse the exact AI-Whisper starter so the first read hits the same cached,
// localized prompt and lands the user on a personalised opening answer.
const READ_STARTER =
    'Give me a quick read on my money — what stands out right now, and the one thing I should do about it?';

interface Props {
    userId: string;
    /** From the dashboard's transactions — has the user logged anything yet? */
    hasLoggedExpense: boolean;
    /** Opens the same add-transaction sheet as the dashboard + button. */
    onLogExpense: () => void;
    /**
     * Optional: start a Solon voice call. When provided, an EXTRA "Talk to Solon"
     * nudge row renders below the three wins. It is intentionally NON-COUNTING —
     * it never affects the 3-win progress or retirement math — it just surfaces
     * the differentiator (Solon voice, ~1% discovery) to the activation cohort.
     */
    onCallSolon?: () => void;
}

export const FirstWinsCard = React.memo(function FirstWinsCard({ userId, hasLoggedExpense, onLogExpense, onCallSolon }: Props) {
    const [ready, setReady] = useState(false);
    const [show, setShow] = useState(false);
    const [readDone, setReadDone] = useState(false);
    const [expenseDone, setExpenseDone] = useState(hasLoggedExpense);
    const [collapsed, setCollapsed] = useState(false);
    const [completing, setCompleting] = useState(false);
    const [solonAllowed, setSolonAllowed] = useState(false);

    const shownFiredRef = useRef(false);
    const completedFiredRef = useRef(false);
    const prevReadRef = useRef(false);
    const prevExpenseRef = useRef(hasLoggedExpense);

    const progress = 1 + (readDone ? 1 : 0) + (expenseDone ? 1 : 0);

    // Initial resolve (once): hide if retired; retire silently if the user
    // already has everything (returning/active users see nothing jarring).
    useEffect(() => {
        let cancelled = false;
        (async () => {
            if (!userId) { setReady(true); return; }
            const retired = await hasRetiredFirstWins(userId);
            if (cancelled) return;
            if (retired) { setReady(true); return; }
            const rd = await detectFirstReadDone(userId);
            if (cancelled) return;
            const initialProgress = 1 + (rd ? 1 : 0) + (hasLoggedExpense ? 1 : 0);
            if (initialProgress >= 3) {
                await markFirstWinsRetired(userId);
                if (!cancelled) setReady(true);
                return;
            }
            prevReadRef.current = rd;
            prevExpenseRef.current = hasLoggedExpense;
            setReadDone(rd);
            setExpenseDone(hasLoggedExpense);
            setShow(true);
            setReady(true);
        })();
        return () => { cancelled = true; };
        // userId only — initial resolve runs once per mount.
        // eslint-disable-next-line react-hooks/exhaustive-deps
    }, [userId]);

    // Re-check the first-read flag whenever the dashboard regains focus (e.g.
    // returning from the Atlas chat) so the read row ticks after a real send.
    useFocusEffect(
        useCallback(() => {
            if (!show) return;
            let cancelled = false;
            detectFirstReadDone(userId).then((rd) => {
                if (!cancelled && rd) setReadDone(true);
            });
            return () => { cancelled = true; };
        }, [show, userId]),
    );

    // Expense win is prop-driven (the dashboard recomputes its tx count).
    useEffect(() => {
        if (hasLoggedExpense) setExpenseDone(true);
    }, [hasLoggedExpense]);

    useEffect(() => {
        if (!onCallSolon) {
            setSolonAllowed(false);
            return;
        }
        let cancelled = false;
        canUseSolonCall()
            .then((access) => {
                if (!cancelled) setSolonAllowed(access.allowed);
            })
            .catch(() => {
                if (!cancelled) setSolonAllowed(false);
            });
        return () => { cancelled = true; };
    }, [onCallSolon]);

    // Fire card_shown once, plus the pre-done account row.
    useEffect(() => {
        if (show && !shownFiredRef.current) {
            shownFiredRef.current = true;
            Analytics.firstWinsCardShown({ initial_progress: progress });
            Analytics.firstWinsRowCompleted({ row: 'account' });
        }
    }, [show, progress]);

    // Per-row completion analytics on transition to done.
    useEffect(() => {
        if (!show) return;
        if (readDone && !prevReadRef.current) {
            prevReadRef.current = true;
            Analytics.firstWinsRowCompleted({ row: 'read' });
        }
        if (expenseDone && !prevExpenseRef.current) {
            prevExpenseRef.current = true;
            Analytics.firstWinsRowCompleted({ row: 'expense' });
        }
    }, [show, readDone, expenseDone]);

    // All three done → celebrate briefly, retire, then collapse the card away.
    useEffect(() => {
        if (!show || progress < 3 || completedFiredRef.current) return;
        completedFiredRef.current = true;
        Analytics.firstWinsCompleted();
        void Haptics.notificationAsync(Haptics.NotificationFeedbackType.Success).catch(() => {});
        void markFirstWinsRetired(userId);
        setCompleting(true);
        const t = setTimeout(() => setShow(false), 2400);
        return () => clearTimeout(t);
    }, [show, progress, userId]);

    const onReadPress = useCallback(() => {
        if (readDone) return;
        Haptics.selectionAsync();
        Analytics.firstWinsRowTapped({ row: 'read' });
        router.push(`/assistant/atlas?ask=${encodeURIComponent(translateUiString(READ_STARTER))}` as never);
    }, [readDone]);

    const onExpensePress = useCallback(() => {
        if (expenseDone) return;
        Haptics.selectionAsync();
        Analytics.firstWinsRowTapped({ row: 'expense' });
        onLogExpense();
    }, [expenseDone, onLogExpense]);

    if (!ready || !show) return null;

    return (
        <View style={styles.card}>
            <View style={styles.header}>
                <Text style={styles.title}>
                    {completing ? translateUiString('All three wins done. You’re rolling.') : translateUiString('First wins')}
                </Text>
                {completing ? null : (
                    <View style={styles.headerRight}>
                        <View style={styles.pill}>
                            <Text style={styles.pillText}>{`${progress}/3`}</Text>
                        </View>
                        <Pressable
                            onPress={() => setCollapsed((c) => !c)}
                            hitSlop={8}
                            accessibilityRole="button"
                            accessibilityLabel={collapsed ? translateUiString('Expand first wins') : translateUiString('Collapse first wins')}
                            style={styles.collapseBtn}
                        >
                            {collapsed ? <ChevronDown size={18} color={COLORS.textMuted} /> : <ChevronUp size={18} color={COLORS.textMuted} />}
                        </Pressable>
                    </View>
                )}
            </View>

            {completing || collapsed ? null : (
                <View style={styles.rows}>
                    <WinRow
                        done
                        icon={<Check size={14} color={COLORS.bg} strokeWidth={3} />}
                        label={translateUiString('Account created')}
                    />
                    <WinRow
                        done={readDone}
                        active={!readDone}
                        icon={readDone
                            ? <Check size={14} color={COLORS.bg} strokeWidth={3} />
                            : <MessageCircle size={14} color={COLORS.emerald} strokeWidth={2.5} />}
                        label={translateUiString('Get your first money read')}
                        onPress={onReadPress}
                    />
                    <WinRow
                        done={expenseDone}
                        icon={expenseDone
                            ? <Check size={14} color={COLORS.bg} strokeWidth={3} />
                            : <Plus size={14} color={COLORS.textMuted} strokeWidth={2.5} />}
                        label={translateUiString('Log your first expense')}
                        onPress={onExpensePress}
                    />
                    {/* NON-COUNTING extra nudge — surfaces the Solon voice call to
                        the activation cohort without touching the 3-win math. */}
                    {onCallSolon && solonAllowed ? (
                        <WinRow
                            done={false}
                            icon={<Phone size={14} color={COLORS.emerald} strokeWidth={2.5} />}
                            label={translateUiString('Talk to Solon before a big buy')}
                            onPress={onCallSolon}
                        />
                    ) : null}
                </View>
            )}
        </View>
    );
});

function WinRow({
    done,
    active,
    icon,
    label,
    onPress,
}: {
    done: boolean;
    active?: boolean;
    icon: React.ReactNode;
    label: string;
    onPress?: () => void;
}) {
    const content = (
        <View style={[styles.row, done && styles.rowDone]}>
            <View
                style={[
                    styles.check,
                    done && styles.checkDone,
                    active && styles.checkActive,
                ]}
            >
                {icon}
            </View>
            <Text style={[styles.rowLabel, active && styles.rowLabelActive]} numberOfLines={1}>
                {label}
            </Text>
            {!done && onPress ? <ChevronRight size={18} color={COLORS.textMuted} /> : null}
        </View>
    );
    if (done || !onPress) return content;
    return (
        <Pressable onPress={onPress} accessibilityRole="button" accessibilityLabel={label}>
            {content}
        </Pressable>
    );
}

const styles = StyleSheet.create({
    card: {
        marginHorizontal: 20,
        marginBottom: 20,
        padding: 14,
        borderRadius: 16,
        backgroundColor: COLORS.surface,
        borderWidth: 1,
        borderColor: COLORS.border,
    },
    header: {
        flexDirection: 'row',
        alignItems: 'center',
        justifyContent: 'space-between',
    },
    title: {
        color: COLORS.text,
        fontSize: 15,
        fontFamily: 'Inter_700Bold',
        flexShrink: 1,
    },
    headerRight: {
        flexDirection: 'row',
        alignItems: 'center',
        gap: 8,
    },
    pill: {
        backgroundColor: COLORS.emerald,
        borderRadius: 10,
        paddingHorizontal: 9,
        paddingVertical: 3,
    },
    pillText: {
        color: COLORS.bg,
        fontSize: 11,
        fontFamily: 'Inter_700Bold',
    },
    collapseBtn: {
        padding: 2,
    },
    rows: {
        marginTop: 12,
        gap: 2,
    },
    row: {
        flexDirection: 'row',
        alignItems: 'center',
        gap: 10,
        paddingVertical: 9,
        paddingHorizontal: 4,
    },
    rowDone: {
        opacity: 0.55,
    },
    check: {
        width: 22,
        height: 22,
        borderRadius: 11,
        alignItems: 'center',
        justifyContent: 'center',
        borderWidth: 1.5,
        borderColor: COLORS.textMuted,
    },
    checkActive: {
        borderColor: COLORS.emerald,
    },
    checkDone: {
        backgroundColor: COLORS.emerald,
        borderColor: COLORS.emerald,
    },
    rowLabel: {
        flex: 1,
        color: COLORS.text,
        fontSize: 14,
        fontFamily: 'Inter_400Regular',
    },
    rowLabelActive: {
        fontFamily: 'Inter_600SemiBold',
    },
});
