// components/ChallengeDayStrip.tsx
//
// One member's row of the challenge roster: their name, their per-day ✅/❌
// strip, and their standing. This is the only component in the app that renders
// one user's results to another user, so it is where the privacy rule is most
// load-bearing — and it has no access to an amount even if it wanted one. The
// data it receives comes from `challenge_day_results`, a view that does not
// expose challenge_days.spent.
//
// Three states per day, and the third one matters:
//   ✅ passed  ❌ missed  ·  no result recorded (neutral dash, NOT a fail)
//
// A day with no row is "we don't know" — someone with no linked bank who hasn't
// self-reported yet. Rendering that as ❌ would let the UI accuse people of
// things the data does not say.

import React, { useMemo } from 'react';
import { StyleSheet, View } from 'react-native';
import { Text } from './Text';
import { useTranslation } from '../context/LanguageContext';
import {
    memberStreak,
    type ChallengeDayResult,
    type ChallengeStanding,
    type ChallengeTemplate,
} from '../lib/challenges';
import { fillTemplate } from '../lib/runway';

const COLORS = {
    surface: '#1F2937',
    border: 'rgba(148,163,184,0.18)',
    text: '#F9FAFB',
    textMuted: '#9CA3AF',
    emerald: '#10B981',
    emeraldSoft: 'rgba(16,185,129,0.16)',
    missed: 'rgba(148,163,184,0.22)',
    missedText: '#94A3B8',
    unknown: 'rgba(148,163,184,0.10)',
    selfDot: '#F59E0B',
};

interface Props {
    displayName: string;
    isYou: boolean;
    template: ChallengeTemplate;
    /** Every day in the challenge window, oldest first. */
    days: string[];
    /** This member's results, keyed by day. */
    byDay: Map<string, ChallengeDayResult> | undefined;
    standing: ChallengeStanding | undefined;
    todayIso: string;
    /** Podium position, 1-based. Only passed once the challenge is over. */
    rank?: number;
}

export function ChallengeDayStrip({
    displayName,
    isYou,
    template,
    days,
    byDay,
    standing,
    todayIso,
    rank,
}: Props) {
    const { t } = useTranslation();

    const streak = useMemo(() => memberStreak(days, byDay, todayIso), [days, byDay, todayIso]);

    // Long challenges would overflow the row, so show the most recent 14 days.
    // Trimming from the FRONT keeps "how are they doing now" visible, which is
    // what anyone actually looks at.
    const visibleDays = days.length > 14 ? days.slice(days.length - 14) : days;

    const label = isYou ? t('challenge_you') : displayName;

    const result = useMemo(() => {
        if (!standing) return null;
        if (template === 'make_it_last' && standing.pctRemaining != null) {
            return fillTemplate(t('challenge_result_pct'), {
                pct: String(Math.round(standing.pctRemaining)),
            });
        }
        return fillTemplate(t('challenge_result_days'), {
            passed: String(standing.passedDays),
            total: String(days.length),
        });
    }, [standing, template, days.length, t]);

    return (
        <View style={styles.row}>
            <View style={styles.headRow}>
                <View style={styles.nameWrap}>
                    {rank ? <Text style={styles.rank}>{medal(rank)}</Text> : null}
                    <Text style={[styles.name, isYou && styles.nameYou]} numberOfLines={1}>
                        {label}
                    </Text>
                </View>
                <Text style={styles.result}>{result}</Text>
            </View>

            <View style={styles.strip}>
                {visibleDays.map(day => {
                    const cell = byDay?.get(day);
                    const isFuture = day > todayIso;
                    if (!cell) {
                        return (
                            <View
                                key={day}
                                style={[styles.cell, styles.cellUnknown, isFuture && styles.cellFuture]}
                            >
                                <Text style={styles.cellUnknownText}>–</Text>
                            </View>
                        );
                    }
                    return (
                        <View
                            key={day}
                            style={[styles.cell, cell.passed ? styles.cellPass : styles.cellMiss]}
                        >
                            <Text style={cell.passed ? styles.cellPassText : styles.cellMissText}>
                                {cell.passed ? '✓' : '✕'}
                            </Text>
                            {/* Subtle dot for a self-reported day. Deliberately
                                not a warning colour or an icon — we are noting
                                where the number came from, not casting doubt. */}
                            {cell.self_reported ? <View style={styles.selfDot} /> : null}
                        </View>
                    );
                })}
            </View>

            {streak > 1 ? (
                <Text style={styles.streak}>
                    {fillTemplate(t('challenge_group_streak'), { days: String(streak) })}
                </Text>
            ) : null}
        </View>
    );
}

function medal(rank: number): string {
    if (rank === 1) return '🥇';
    if (rank === 2) return '🥈';
    if (rank === 3) return '🥉';
    return `${rank}.`;
}

const styles = StyleSheet.create({
    row: {
        backgroundColor: COLORS.surface,
        borderRadius: 14,
        borderWidth: 1,
        borderColor: COLORS.border,
        padding: 12,
        gap: 8,
    },
    headRow: {
        flexDirection: 'row',
        alignItems: 'center',
        justifyContent: 'space-between',
        gap: 8,
    },
    nameWrap: {
        flexDirection: 'row',
        alignItems: 'center',
        gap: 6,
        flexShrink: 1,
    },
    rank: {
        fontSize: 15,
    },
    name: {
        color: COLORS.text,
        fontSize: 15,
        fontFamily: 'Inter_600SemiBold',
        flexShrink: 1,
    },
    nameYou: {
        color: COLORS.emerald,
    },
    result: {
        color: COLORS.textMuted,
        fontSize: 12,
        fontFamily: 'Inter_500Medium',
    },
    strip: {
        flexDirection: 'row',
        gap: 4,
        flexWrap: 'wrap',
    },
    cell: {
        width: 22,
        height: 22,
        borderRadius: 6,
        alignItems: 'center',
        justifyContent: 'center',
    },
    cellPass: {
        backgroundColor: COLORS.emeraldSoft,
    },
    cellMiss: {
        backgroundColor: COLORS.missed,
    },
    cellUnknown: {
        backgroundColor: COLORS.unknown,
    },
    cellFuture: {
        opacity: 0.45,
    },
    cellPassText: {
        color: COLORS.emerald,
        fontSize: 12,
        fontFamily: 'Inter_700Bold',
    },
    cellMissText: {
        color: COLORS.missedText,
        fontSize: 12,
        fontFamily: 'Inter_700Bold',
    },
    cellUnknownText: {
        color: COLORS.missedText,
        fontSize: 11,
        fontFamily: 'Inter_500Medium',
    },
    selfDot: {
        position: 'absolute',
        top: 2,
        right: 2,
        width: 4,
        height: 4,
        borderRadius: 2,
        backgroundColor: COLORS.selfDot,
    },
    streak: {
        color: COLORS.emerald,
        fontSize: 11,
        fontFamily: 'Inter_500Medium',
    },
});

export default ChallengeDayStrip;
