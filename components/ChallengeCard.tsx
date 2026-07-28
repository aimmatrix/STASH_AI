// components/ChallengeCard.tsx
//
// One challenge in the hub list. Shows the template, the rule, where the group
// is in the run, and nothing about anybody's money — the rule's cap amount is
// the creator's own published number for the challenge, not a disclosure of
// what anyone spent.

import { ChevronRight } from 'lucide-react-native';
import React from 'react';
import { StyleSheet, View } from 'react-native';
import { Pressable } from './Pressable';
import { Text } from './Text';
import { useTranslation } from '../context/LanguageContext';
import { formatMoneyAnyCurrency } from '../constants/Currencies';
import {
    dayIndex,
    daysLeft,
    isOver,
    templateDef,
    totalDays,
    type ChallengeRecord,
} from '../lib/challenges';
import { fillTemplate } from '../lib/runway';

const COLORS = {
    surface: '#111827',
    border: 'rgba(16,185,129,0.22)',
    borderDim: 'rgba(148,163,184,0.18)',
    text: '#F9FAFB',
    textMuted: '#9CA3AF',
    emerald: '#10B981',
};

interface Props {
    challenge: ChallengeRecord;
    memberCount?: number;
    onPress: () => void;
}

export function ChallengeCard({ challenge, memberCount, onPress }: Props) {
    const { t } = useTranslation();
    const def = templateDef(challenge.template);
    const over = isOver(challenge) || challenge.status !== 'active';
    const index = dayIndex(challenge);
    const total = totalDays(challenge);
    const left = daysLeft(challenge);

    const rule = ruleLine();

    function ruleLine(): string {
        switch (challenge.template) {
            case 'daily_cap':
                return fillTemplate(t('challenge_cap_rule'), {
                    amount: formatMoneyAnyCurrency(challenge.cap_amount ?? 0, challenge.currency),
                });
            case 'category_freeze':
                return fillTemplate(t('challenge_freeze_rule'), {
                    category: challenge.category ?? '',
                });
            case 'make_it_last':
                return t('challenge_runway_rule');
            case 'no_spend':
            default:
                return t('challenge_no_spend_rule');
        }
    }

    const status = over
        ? t('challenges_past_label')
        : index === 0
            ? fillTemplate(t('challenge_starts_soon'), { date: challenge.start_date })
            : left === 1
                ? t('challenge_last_day')
                : fillTemplate(t('challenge_day_of'), { day: String(index), total: String(total) });

    return (
        <Pressable
            onPress={onPress}
            accessibilityRole="button"
            accessibilityLabel={challenge.name}
            style={[styles.card, over && styles.cardOver]}
        >
            <Text style={styles.emoji}>{def.emoji}</Text>
            <View style={styles.body}>
                <Text style={styles.name} numberOfLines={1}>{challenge.name}</Text>
                <Text style={styles.rule} numberOfLines={1}>{rule}</Text>
                <View style={styles.metaRow}>
                    <Text style={[styles.status, over && styles.statusOver]}>{status}</Text>
                    {memberCount != null ? (
                        <Text style={styles.meta}>
                            {fillTemplate(t('challenge_join_members'), { count: String(memberCount) })}
                        </Text>
                    ) : null}
                </View>
            </View>
            <ChevronRight size={18} color={COLORS.textMuted} />
        </Pressable>
    );
}

const styles = StyleSheet.create({
    card: {
        flexDirection: 'row',
        alignItems: 'center',
        gap: 12,
        backgroundColor: COLORS.surface,
        borderRadius: 16,
        borderWidth: 1,
        borderColor: COLORS.border,
        padding: 14,
    },
    cardOver: {
        borderColor: COLORS.borderDim,
        opacity: 0.82,
    },
    emoji: {
        fontSize: 24,
    },
    body: {
        flex: 1,
        gap: 3,
    },
    name: {
        color: COLORS.text,
        fontSize: 15,
        fontFamily: 'Inter_700Bold',
    },
    rule: {
        color: COLORS.textMuted,
        fontSize: 12,
        fontFamily: 'Inter_400Regular',
    },
    metaRow: {
        flexDirection: 'row',
        alignItems: 'center',
        gap: 8,
        marginTop: 2,
    },
    status: {
        color: COLORS.emerald,
        fontSize: 11,
        fontFamily: 'Inter_600SemiBold',
    },
    statusOver: {
        color: COLORS.textMuted,
    },
    meta: {
        color: COLORS.textMuted,
        fontSize: 11,
        fontFamily: 'Inter_400Regular',
    },
});

export default ChallengeCard;
