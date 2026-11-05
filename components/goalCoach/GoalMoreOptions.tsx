// components/goalCoach/GoalMoreOptions.tsx
//
// "More goal options" on a personal goal: everything that is not the next saving
// step, folded away so the coach keeps the screen's one filled action. Nothing
// was removed: priority, auto-archive, edit target, sub-goals, journal, make
// shared, withdraw and delete are all in here. Collapsed by default, with a one
// line summary of the settings whose value matters (priority changes how much of
// the daily spending number is held back). components/ui/Disclosure announces
// the expanded state and keeps collapsed children out of accessibility order.
//
// Auto-archive only shows here while the goal is still being saved towards: once
// it is reached, the reached banner states it and carries its own Change link,
// so the two never appear together.

import { ArrowDownToLine, ChevronRight, NotebookPen, Pencil, Users } from 'lucide-react-native';
import type { ReactNode } from 'react';
import { StyleSheet, View } from 'react-native';
import { Pressable } from '../Pressable';
import { Text } from '../Text';
import { DeleteButton } from '../ui/ActionButtons';
import { Disclosure } from '../ui/Disclosure';
import { GoalPrioritySelector } from '../GoalPrioritySelector';
import { RetentionInlineRow } from '../RetentionPicker';
import { fillTokens, translateUiString } from '../../lib/i18n/translationStore';
import { moreOptionsSummary } from '../../lib/goalDetailModel';
import type { GoalPriority } from '../../lib/goalPriority';
import type { RetentionDays } from '../../lib/goals';

export interface GoalMoreOptionsProps {
    goalName: string;
    priority: GoalPriority;
    /** The priority's translated name ("High"), for the summary line. */
    priorityLabel: string;
    onPriorityChange: (priority: GoalPriority) => void;
    retentionDays: RetentionDays | undefined;
    /** The goal has been reached: the banner owns the auto-archive setting. */
    completed: boolean;
    onRetentionPress: () => void;
    onEditTarget: () => void;
    /** The sub-goals list (with its own add button). */
    subGoals: ReactNode;
    onOpenJournal: () => void;
    onMakeShared: () => void;
    canWithdraw: boolean;
    onWithdraw: () => void;
    onDelete: () => void;
}

function OptionRow({ icon, label, hint, onPress, disabled, phLabel, accessibilityLabel, testID }: {
    icon: ReactNode;
    label: string;
    hint?: string;
    onPress: () => void;
    disabled?: boolean;
    phLabel?: string;
    accessibilityLabel?: string;
    testID?: string;
}) {
    return (
        <Pressable
            ph-label={phLabel}
            style={[styles.row, disabled && styles.rowDisabled]}
            onPress={onPress}
            disabled={disabled}
            accessibilityRole="button"
            accessibilityLabel={accessibilityLabel ?? label}
            accessibilityState={{ disabled: !!disabled }}
            testID={testID}
        >
            <View style={styles.rowIcon}>{icon}</View>
            <View style={styles.rowCopy}>
                <Text style={styles.rowTitle}>{label}</Text>
                {hint ? <Text style={styles.rowHint}>{hint}</Text> : null}
            </View>
            <ChevronRight color="#6B7280" size={18} />
        </Pressable>
    );
}

export function GoalMoreOptions(props: GoalMoreOptionsProps) {
    const t = translateUiString;
    return (
        <Disclosure
            title={t('More goal options')}
            summary={moreOptionsSummary({
                priorityLabel: props.priorityLabel,
                retentionDays: props.retentionDays,
                completed: props.completed,
            })}
        >
            <View style={styles.stack}>
                {/* Priority: changes how much spending room is held back for this goal. */}
                <View style={styles.card}>
                    <GoalPrioritySelector value={props.priority} onChange={props.onPriorityChange} />
                </View>

                {props.completed ? null : (
                    <RetentionInlineRow
                        currentValue={props.retentionDays === undefined ? 30 : props.retentionDays}
                        onPress={props.onRetentionPress}
                        ownerOnly
                    />
                )}

                <OptionRow
                    phLabel="goal.edit-target"
                    testID="goal-edit-target"
                    icon={<Pencil color="#10B981" size={18} />}
                    label={t('Edit target')}
                    accessibilityLabel={fillTokens(t('Edit target for {name}'), { '{name}': props.goalName })}
                    onPress={props.onEditTarget}
                />

                {props.subGoals}

                <OptionRow
                    icon={<NotebookPen color="#10B981" size={18} />}
                    label={t('Goal journal')}
                    hint={t('Save notes, tickets, bookings and documents for this goal.')}
                    accessibilityLabel={t('Open goal journal')}
                    onPress={props.onOpenJournal}
                />

                <OptionRow
                    icon={<Users color="#8DA0AE" size={18} strokeWidth={1.9} />}
                    label={t('Make shared')}
                    accessibilityLabel={`${t('Convert')} ${props.goalName} ${t('to a shared goal')}`}
                    onPress={props.onMakeShared}
                />

                <OptionRow
                    phLabel="goal.withdraw"
                    icon={<ArrowDownToLine color="#10B981" size={18} />}
                    label={t('Withdraw')}
                    accessibilityLabel={t('Withdraw from this goal')}
                    onPress={props.onWithdraw}
                    disabled={!props.canWithdraw}
                />

                <View style={styles.danger}>
                    <DeleteButton
                        onPress={props.onDelete}
                        label="Delete goal"
                        accessibilityLabel={`${t('Delete')} ${props.goalName}`}
                    />
                </View>
            </View>
        </Disclosure>
    );
}

const styles = StyleSheet.create({
    stack: { gap: 10 },
    card: {
        backgroundColor: '#1F2937',
        borderRadius: 16,
        padding: 16,
        borderWidth: 1,
        borderColor: '#374151',
    },
    row: {
        flexDirection: 'row',
        alignItems: 'center',
        gap: 12,
        minHeight: 56,
        backgroundColor: '#1F2937',
        borderRadius: 16,
        paddingHorizontal: 16,
        paddingVertical: 12,
        borderWidth: 1,
        borderColor: '#374151',
    },
    rowDisabled: { opacity: 0.45 },
    rowIcon: { backgroundColor: '#10B98115', padding: 8, borderRadius: 10 },
    rowCopy: { flex: 1 },
    rowTitle: { fontSize: 15, color: '#FFFFFF', fontFamily: 'Inter_600SemiBold' },
    rowHint: { fontSize: 12, color: '#9CA3AF', fontFamily: 'Inter_400Regular', marginTop: 2 },
    danger: { marginTop: 6, alignItems: 'center' },
});
