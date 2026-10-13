// components/sharedGoalPlan/SharedPlanSummary.tsx
//
// The group plan, compactly, under a shared goal's progress card: what's left,
// how many members have chosen a contribution and what that adds up to,
// whether it reaches the date, and the viewer's own part. Every sentence comes
// from lib/sharedGoalPlan/view.ts (deterministic). No filled button here: the
// screen's ONE primary action lives in its footer. This card only offers the
// "View group plan" row and, when useful, one quiet link.

import { ChevronRight, Users } from 'lucide-react-native';
import { StyleSheet, View } from 'react-native';
import { Pressable } from '../Pressable';
import { Text } from '../Text';
import { translateUiString } from '../../lib/i18n/translationStore';
import type { SharedPlanActionId, SharedPlanView } from '../../lib/sharedGoalPlan/view';

export interface SharedPlanSummaryProps {
    view: SharedPlanView;
    loading: boolean;
    isOwner: boolean;
    hasOwnCommitment: boolean;
    onOpenPlan: () => void;
    onAction: (id: SharedPlanActionId) => void;
    /** Owner only: review the target/date (opens the existing goal edit). */
    onReviewDate?: () => void;
}

export function SharedPlanSummary({ view, loading, isOwner, hasOwnCommitment, onOpenPlan, onAction, onReviewDate }: SharedPlanSummaryProps) {
    if (loading) {
        return (
            <View style={styles.wrap} accessibilityLabel={translateUiString('Loading the group plan')}>
                <View style={styles.skeletonLine} />
                <View style={[styles.skeletonLine, { width: '60%' }]} />
            </View>
        );
    }

    return (
        <View style={styles.wrap} testID="shared-plan-summary">
            <View style={styles.eyebrowRow}>
                <Users color="#A5B4FC" size={14} strokeWidth={2} />
                <Text style={styles.eyebrow}>Group plan</Text>
            </View>

            {view.headline ? <Text style={styles.headline} accessibilityRole="header">{view.headline}</Text> : null}
            {view.commitments ? <Text style={styles.detail}>{view.commitments}</Text> : null}
            {view.outcome ? <Text style={styles.outcome}>{view.outcome}</Text> : null}
            {view.mine ? <Text style={styles.mine}>{view.mine}</Text> : null}
            {view.conditionalNote ? <Text style={styles.note}>{view.conditionalNote}</Text> : null}
            {view.notice ? <Text style={styles.notice} accessibilityLiveRegion="polite">{view.notice}</Text> : null}

            {/* Target or date needs another look: the owner may review it; a
                member can only change their own part. Nobody is singled out. */}
            {view.needsRevision ? (
                isOwner && onReviewDate ? (
                    <Pressable style={styles.link} onPress={onReviewDate} accessibilityRole="button" hitSlop={8} ph-label="goal.shared_plan.review_date">
                        <Text style={styles.linkText}>Review the date</Text>
                        <ChevronRight color="#6B7280" size={14} />
                    </Pressable>
                ) : hasOwnCommitment ? (
                    <Pressable style={styles.link} onPress={() => onAction('choose_contribution')} accessibilityRole="button" hitSlop={8} ph-label="goal.shared_plan.change_mine">
                        <Text style={styles.linkText}>Change my contribution</Text>
                        <ChevronRight color="#6B7280" size={14} />
                    </Pressable>
                ) : null
            ) : null}

            {view.secondary ? (
                <Pressable style={styles.link} onPress={() => onAction(view.secondary!.id)} accessibilityRole="button" hitSlop={8} ph-label={`goal.shared_plan.${view.secondary.id}`}>
                    <Text style={styles.linkText}>{view.secondary.label}</Text>
                    <ChevronRight color="#6B7280" size={14} />
                </Pressable>
            ) : null}

            {view.headline ? (
                <Pressable
                    style={({ pressed }) => [styles.openRow, pressed && styles.openRowPressed]}
                    onPress={onOpenPlan}
                    accessibilityRole="button"
                    accessibilityLabel={translateUiString('View group plan. Each member’s chosen contribution and timing.')}
                    ph-label="goal.shared_plan.open"
                >
                    <Text style={styles.openText}>View group plan</Text>
                    <ChevronRight color="#A5B4FC" size={16} />
                </Pressable>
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
        gap: 6,
    },
    eyebrowRow: { flexDirection: 'row', alignItems: 'center', gap: 6 },
    eyebrow: { color: '#A5B4FC', fontSize: 12, fontFamily: 'Inter_600SemiBold', letterSpacing: 0.3 },
    headline: { color: '#FFFFFF', fontSize: 16, lineHeight: 22, fontFamily: 'Inter_600SemiBold' },
    detail: { color: '#D1D5DB', fontSize: 13, lineHeight: 19, fontFamily: 'Inter_400Regular' },
    outcome: { color: '#FFFFFF', fontSize: 14, lineHeight: 20, fontFamily: 'Inter_500Medium' },
    mine: { color: '#34D399', fontSize: 14, lineHeight: 20, fontFamily: 'Inter_500Medium' },
    note: { color: '#9CA3AF', fontSize: 12, lineHeight: 17, fontFamily: 'Inter_400Regular' },
    notice: { color: '#FCD34D', fontSize: 13, lineHeight: 19, fontFamily: 'Inter_400Regular' },
    link: { minHeight: 44, flexDirection: 'row', alignItems: 'center', gap: 2, alignSelf: 'flex-start' },
    linkText: { color: '#D1D5DB', fontSize: 14, fontFamily: 'Inter_500Medium' },
    openRow: {
        marginTop: 2,
        minHeight: 48,
        flexDirection: 'row',
        alignItems: 'center',
        justifyContent: 'space-between',
        borderTopWidth: 1,
        borderTopColor: '#374151',
        paddingTop: 8,
    },
    openRowPressed: { opacity: 0.7 },
    openText: { color: '#A5B4FC', fontSize: 14, fontFamily: 'Inter_600SemiBold' },
    skeletonLine: { height: 14, borderRadius: 7, backgroundColor: '#374151', width: '85%' },
});
