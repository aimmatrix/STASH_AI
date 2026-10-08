// components/goalCoach/GoalCoachSection.tsx
//
// The coaching block on a goal's detail screen: one short factual line, at
// most one explanation, an optional Atlas note, ONE filled action, and quiet
// text links. Every number comes from lib/goalCoach (deterministic). The Atlas
// note never carries a number (validated in lib/goalCoach/noteContract).

import { ChevronRight, Sparkles } from 'lucide-react-native';
import { StyleSheet, View } from 'react-native';
import { Pressable } from '../Pressable';
import { Text } from '../Text';
import { Disclosure } from '../ui/Disclosure';
import { formatMoneyAnyCurrency } from '../../constants/Currencies';
import { translateUiString } from '../../lib/i18n/translationStore';
import type { Capacity } from '../../lib/goalCoach/capacity';
import { coachAction, type CoachAction, type CoachActionId, type CoachView } from '../../lib/goalCoach/coach';
import { capacityExplanation } from '../../lib/goalCoach/explain';
import type { PlanAvailability } from '../../hooks/useGoalCoach';

const PLAN_ACTIONS = new Set<CoachActionId>(['review_plan', 'set_amount', 'adjust_plan', 'review_goal', 'snooze']);

export interface GoalCoachSectionProps {
    view: CoachView | null;
    note: string | null;
    capacity: Capacity;
    currency: string;
    availability: PlanAvailability;
    busy?: boolean;
    onAction: (id: CoachActionId) => void;
}

export function GoalCoachSection({ view, note, capacity, currency, availability, busy, onAction }: GoalCoachSectionProps) {
    if (!view) {
        return (
            <View style={styles.wrap} accessibilityLabel={translateUiString('Loading your plan')}>
                <View style={styles.skeletonLine} />
                <View style={[styles.skeletonLine, { width: '60%' }]} />
            </View>
        );
    }

    // Plans need the backend feature. Without it, keep progress and the
    // manual action usable and say why planning is off — never pretend a
    // commitment was saved.
    const plansOff = availability === 'unavailable' || availability === 'error';
    let primary: CoachAction | null = view.primary;
    let secondary = view.secondary;
    if (plansOff) {
        if (primary && PLAN_ACTIONS.has(primary.id)) primary = coachAction('add_savings');
        secondary = secondary.filter((a) => !PLAN_ACTIONS.has(a.id));
    }

    const showWhy = view.state === 'no_plan_ready' || view.state === 'no_plan_no_room'
        || view.state === 'no_plan_unknown' || view.state === 'plan_tight';
    const explanation = showWhy ? capacityExplanation(capacity, currency, formatMoneyAnyCurrency) : null;

    return (
        <View style={styles.wrap}>
            <View style={styles.eyebrowRow}>
                <Sparkles color="#A5B4FC" size={14} strokeWidth={2} />
                <Text style={styles.eyebrow}>Atlas</Text>
            </View>
            <Text style={styles.headline} accessibilityRole="header">{view.headline}</Text>
            {view.detail ? <Text style={styles.detail}>{view.detail}</Text> : null}
            {note ? <Text style={styles.note}>{note}</Text> : null}
            {plansOff ? (
                <Text style={styles.detail}>
                    {availability === 'unavailable'
                        ? translateUiString('Saving plans aren’t switched on yet. Your progress is still tracked.')
                        : translateUiString('Couldn’t load your plan. Pull down to try again.')}
                </Text>
            ) : null}

            {explanation ? (
                <Disclosure title={translateUiString('Why this amount?')}>
                    <Text style={styles.why}>{explanation}</Text>
                </Disclosure>
            ) : null}

            {primary ? (
                <Pressable
                    ph-label={`goal.coach.${primary.id}`}
                    style={({ pressed }) => [styles.primary, (pressed || busy) && styles.primaryPressed]}
                    onPress={() => onAction(primary!.id)}
                    disabled={busy}
                    accessibilityRole="button"
                    accessibilityState={{ disabled: !!busy }}
                >
                    <Text style={styles.primaryText}>{primary.label}</Text>
                </Pressable>
            ) : null}

            {secondary.length > 0 ? (
                <View style={styles.links}>
                    {secondary.map((a) => (
                        <Pressable
                            key={a.id}
                            ph-label={`goal.coach.${a.id}`}
                            style={styles.link}
                            onPress={() => onAction(a.id)}
                            disabled={busy}
                            hitSlop={8}
                            accessibilityRole="button"
                        >
                            <Text style={styles.linkText}>{a.label}</Text>
                            <ChevronRight color="#6B7280" size={14} />
                        </Pressable>
                    ))}
                </View>
            ) : null}
        </View>
    );
}

const styles = StyleSheet.create({
    wrap: {
        backgroundColor: '#1F2937',
        borderRadius: 16,
        borderWidth: 1,
        borderColor: '#374151',
        padding: 16,
        marginTop: 12,
        gap: 8,
    },
    eyebrowRow: { flexDirection: 'row', alignItems: 'center', gap: 6 },
    eyebrow: { color: '#A5B4FC', fontSize: 12, fontFamily: 'Inter_600SemiBold', letterSpacing: 0.3 },
    headline: { color: '#FFFFFF', fontSize: 16, lineHeight: 22, fontFamily: 'Inter_600SemiBold' },
    detail: { color: '#9CA3AF', fontSize: 13, lineHeight: 19, fontFamily: 'Inter_400Regular' },
    note: { color: '#C7D2FE', fontSize: 13, lineHeight: 19, fontFamily: 'Inter_500Medium' },
    why: { color: '#9CA3AF', fontSize: 13, lineHeight: 20, fontFamily: 'Inter_400Regular' },
    primary: {
        marginTop: 4,
        minHeight: 48,
        borderRadius: 12,
        backgroundColor: '#10B981',
        alignItems: 'center',
        justifyContent: 'center',
        paddingHorizontal: 16,
    },
    primaryPressed: { opacity: 0.7 },
    primaryText: { color: '#04140e', fontSize: 15, fontFamily: 'Inter_700Bold' },
    links: { flexDirection: 'row', flexWrap: 'wrap', columnGap: 16, rowGap: 4 },
    link: { minHeight: 44, flexDirection: 'row', alignItems: 'center', gap: 2 },
    linkText: { color: '#D1D5DB', fontSize: 14, fontFamily: 'Inter_500Medium' },
    skeletonLine: { height: 14, borderRadius: 7, backgroundColor: '#374151', width: '85%' },
});
