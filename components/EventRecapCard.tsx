/**
 * EventRecapCard — "How was it? 🎉"
 *
 * The day has passed. This is the one surface that closes the loop on an event:
 * wrap it up (archive), and if there's money left in it, point that money at the
 * goal it should go to next — the highest-priority underfunded goal, resolved by
 * the same `pickSpareMoneyGoal` that routes spare money everywhere else.
 *
 * It deliberately does NOT move money itself. Withdrawing runs through the
 * goal_withdrawals ledger and the wallet RPC on the goal detail screen; doing it
 * again here would mean a second, non-atomic copy of the money path. The card
 * names the destination and routes to the existing withdraw sheet instead.
 */
import { useRouter } from 'expo-router';
import * as Haptics from 'expo-haptics';
import { PartyPopper } from 'lucide-react-native';
import { useCallback, useMemo, useState } from 'react';
import { ActivityIndicator, Alert, StyleSheet, View } from 'react-native';
import { formatMoney, type CurrencyCode } from '../constants/Currencies';
import { useTranslation } from '../context/LanguageContext';
import type { Goal } from '../hooks/useGoals';
import { Analytics } from '../lib/analytics';
import { computeEventPace } from '../lib/goalDeadlines';
import { isEventGoal } from '../lib/goalEvents';
import { pickSpareMoneyGoal } from '../lib/goalPriority';
import { emitGoalsChanged } from '../lib/goals';
import { supabase } from '../lib/supabase';
import { emitDashboardInvalidate } from '../lib/offlineEvents';
import { Pressable } from './Pressable';
import { Text } from './Text';

interface Props {
    goals: Goal[];
    currencyCode: string;
    viewerUserId?: string | null;
    /** Called after a successful archive so the list drops the card. */
    onArchived?: () => void;
}

export function EventRecapCard({ goals, currencyCode, viewerUserId, onArchived }: Props) {
    const router = useRouter();
    const { t } = useTranslation();
    const [archiving, setArchiving] = useState(false);

    // A goal whose day has gone — the same test that makes an event recap-able.
    const hasDatePassed = useCallback((g: Goal) => !!g.target_date && computeEventPace({
        target_amount: g.target_amount,
        current_amount: g.current_amount,
        target_date: g.target_date,
        currency_code: g.currency_code ?? currencyCode,
    }).passed, [currencyCode]);

    // The oldest passed event first — if two are waiting, the one that finished
    // longest ago is the one cluttering the list.
    // DELIBERATELY still keyed on `kind`, not on the date.
    //
    // Every other date surface (countdown pill, per-week gap, calendar dot, AI
    // context) now keys off target_date, because showing date maths is additive
    // and a goal with a date has earned it. This one prompts the user to ARCHIVE
    // something. Widening it to any passed target_date would, on first launch,
    // ask a user to "wrap up" a long-standing savings goal whose deadline
    // happened to slip — a destructive-sounding nudge about a goal they never
    // framed as a one-day thing. Rows created through the date toggle carry
    // kind='event', so new dated goals still get the recap.
    const event = useMemo(() => {
        const passed = goals
            .filter((g) => isEventGoal(g) && !g.archived_at && !!g.target_date)
            .filter((g) => hasDatePassed(g));
        return passed.sort((a, b) => String(a.target_date).localeCompare(String(b.target_date)))[0] ?? null;
    }, [goals, hasDatePassed]);

    // Where the leftover should go: the highest-priority underfunded goal that
    // isn't this event, and isn't another finished (past-dated) goal. Upcoming
    // dated goals ARE valid destinations: every dated goal carries kind='event',
    // so filtering on kind would rule out exactly the goals with a date to aim at.
    const destination = useMemo(() => {
        if (!event) return null;
        const candidates = goals.filter((g) => g.id !== event.id && !hasDatePassed(g));
        return pickSpareMoneyGoal(candidates);
    }, [goals, event, hasDatePassed]);

    if (!event) return null;

    // Only the owner can archive — a member of a shared event has no UPDATE
    // right on the row (goals_owner_update is auth.uid() = user_id), so showing
    // them the button would only ever produce a failure.
    const isOwner = !viewerUserId || event.user_id === viewerUserId;
    const eventCurrency = (event.currency_code ?? currencyCode) as CurrencyCode;
    const leftover = Math.max(0, event.current_amount);
    const fundedPct = event.target_amount > 0
        ? (event.current_amount / event.target_amount) * 100
        : 0;

    const handleArchive = async () => {
        if (archiving) return;
        setArchiving(true);
        const { error } = await supabase
            .from('goals')
            .update({ archived_at: new Date().toISOString() })
            .eq('id', event.id)
            .eq('user_id', event.user_id);

        if (error) {
            console.error('[EventRecapCard] archive failed', error);
            Alert.alert(t('event_archive_failed'));
            setArchiving(false);
            return;
        }

        Analytics.eventCompleted({ funded_pct: fundedPct, had_leftover: leftover > 0 });
        await Haptics.notificationAsync(Haptics.NotificationFeedbackType.Success).catch(() => {});
        emitGoalsChanged({ reason: 'updated', goalId: event.id });
        // An archived target holds nothing, so today's figure moves.
        emitDashboardInvalidate('goal-archived');
        onArchived?.();
        setArchiving(false);
    };

    return (
        <View style={styles.card}>
            <View style={styles.headerRow}>
                <View style={styles.iconTile}>
                    <PartyPopper color="#C4B5FD" size={17} strokeWidth={2} />
                </View>
                <View style={styles.headerText}>
                    <Text style={styles.title}>{t('event_recap_title')}</Text>
                    <Text style={styles.eventName} numberOfLines={1} translate={false}>
                        {event.emoji} {event.name}
                    </Text>
                </View>
            </View>

            <Text style={styles.body}>{t('event_recap_body')}</Text>

            {/* Leftover routing — Prompt 3's priority order decides the target. */}
            {leftover > 0 && destination && (
                <Pressable
                    style={({ pressed }) => [styles.leftoverRow, pressed && styles.pressed]}
                    onPress={() => router.push({
                        pathname: '/(tabs)/goals/[id]',
                        params: { id: event.id, withdraw: '1' },
                    })}
                    accessibilityRole="button"
                    accessibilityLabel={`${t('event_recap_move_to')} ${destination.name}`}
                >
                    <Text style={styles.leftoverLabel} translate={false}>
                        {t('event_recap_leftover')} {formatMoney(leftover, eventCurrency)}
                    </Text>
                    <Text style={styles.leftoverAction} numberOfLines={1} translate={false}>
                        {t('event_recap_move_to')} {destination.emoji} {destination.name} →
                    </Text>
                </Pressable>
            )}

            {isOwner && (
                <Pressable
                    style={({ pressed }) => [styles.wrapButton, pressed && styles.pressed]}
                    onPress={handleArchive}
                    disabled={archiving}
                    accessibilityRole="button"
                    accessibilityLabel={t('event_recap_wrap')}
                >
                    {archiving
                        ? <ActivityIndicator size="small" color="#EDE9FE" />
                        : <Text style={styles.wrapButtonText}>{t('event_recap_wrap')}</Text>}
                </Pressable>
            )}
        </View>
    );
}

const styles = StyleSheet.create({
    card: {
        backgroundColor: 'rgba(139,92,246,0.1)',
        borderWidth: 1,
        borderColor: 'rgba(139,92,246,0.32)',
        borderRadius: 18,
        padding: 16,
        marginBottom: 14,
    },
    headerRow: {
        flexDirection: 'row',
        alignItems: 'center',
        gap: 11,
    },
    iconTile: {
        width: 34,
        height: 34,
        borderRadius: 11,
        alignItems: 'center',
        justifyContent: 'center',
        backgroundColor: 'rgba(139,92,246,0.18)',
    },
    headerText: {
        flex: 1,
        minWidth: 0,
    },
    title: {
        fontSize: 15.5,
        color: '#EDE9FE',
        fontFamily: 'Inter_800ExtraBold',
    },
    eventName: {
        fontSize: 13,
        color: '#B9A9EC',
        marginTop: 2,
        fontFamily: 'Inter_600SemiBold',
    },
    body: {
        fontSize: 13.5,
        lineHeight: 20,
        color: '#AFA3D0',
        marginTop: 11,
    },
    leftoverRow: {
        marginTop: 12,
        padding: 12,
        borderRadius: 13,
        backgroundColor: 'rgba(255,255,255,0.05)',
        borderWidth: 1,
        borderColor: 'rgba(255,255,255,0.08)',
    },
    leftoverLabel: {
        fontSize: 13,
        color: '#C6D2DC',
        fontFamily: 'Inter_600SemiBold',
    },
    leftoverAction: {
        fontSize: 14,
        color: '#C4B5FD',
        marginTop: 4,
        fontFamily: 'Inter_700Bold',
    },
    wrapButton: {
        marginTop: 12,
        height: 44,
        borderRadius: 13,
        alignItems: 'center',
        justifyContent: 'center',
        backgroundColor: 'rgba(139,92,246,0.28)',
        borderWidth: 1,
        borderColor: 'rgba(139,92,246,0.5)',
    },
    wrapButtonText: {
        fontSize: 14.5,
        color: '#EDE9FE',
        fontFamily: 'Inter_700Bold',
    },
    pressed: {
        opacity: 0.82,
    },
});
