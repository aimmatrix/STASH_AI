// components/catchUp/CatchUpFreshnessLine.tsx
//
// "Balance checked Mon · Spending logged to Sat": one quiet line under Home's money
// summary. Two separate facts, never merged, never implying the records are
// complete (lib/catchUpFreshness.ts has the rules). Tapping it opens the catch-up
// sheet. It sends no notification and asks for nothing.
//
// Flag off: renders nothing and creates no hooks.

import React, { useEffect, useMemo, useState } from 'react';
import { StyleSheet } from 'react-native';
import { text } from '../../constants/designTokens';
import { useCatchUpHomeSnapshot } from '../../hooks/useCatchUpHome';
import { useAuth } from '../../context/AuthContext';
import { fetchLastCheckInAt } from '../../lib/balanceCheckIn';
import { freshnessDays, FRESHNESS_COPY, spendDayKeys, type FreshnessRow } from '../../lib/catchUpFreshness';
import { isCatchUpPilotEnabled } from '../../lib/featureFlags';
import { fillTokens, getActiveTranslationLanguage, translateUiString } from '../../lib/i18n/translationStore';
import { reviewDayLabel } from '../../lib/scanBalanceMatch';
import { Pressable } from '../Pressable';
import { Text } from '../Text';

export function CatchUpFreshnessLine({ rows, refreshToken, onPress }: {
    /** Home's recent feed (newest first): the transactions the spending date comes from. */
    rows: readonly FreshnessRow[];
    /** Changes when Home's data reloads (a balance check-in, a save): re-reads the balance date. */
    refreshToken?: unknown;
    onPress: () => void;
}) {
    if (!isCatchUpPilotEnabled()) return null;
    return <Line rows={rows} refreshToken={refreshToken} onPress={onPress} />;
}

function Line({ rows, refreshToken, onPress }: { rows: readonly FreshnessRow[]; refreshToken?: unknown; onPress: () => void }) {
    const { user } = useAuth();
    const userId = user?.id ?? null;
    const home = useCatchUpHomeSnapshot();
    const [balance, setBalance] = useState<{ userId: string; at: string | null } | null>(null);
    useEffect(() => {
        if (!userId) return undefined;
        let alive = true;
        void fetchLastCheckInAt(userId)
            .then((at) => { if (alive) setBalance({ userId, at }); })
            .catch(() => { if (alive) setBalance({ userId, at: null }); });
        return () => { alive = false; };
    }, [userId, refreshToken]);

    const todayKey = home?.todayKey ?? '';
    const noSpendDays = home?.status.declaredNoSpendDates;
    const days = useMemo(() => {
        const spend = spendDayKeys(rows);
        // A declaration is only a "nothing spent" fact for a day with no known spending.
        const known = new Set(spend);
        return freshnessDays({
            balanceAt: balance && balance.userId === userId ? balance.at : null,
            spendDays: spend,
            noSpendDays: (noSpendDays ?? []).filter((day) => !known.has(day)),
            todayKey,
        });
    }, [rows, balance, userId, noSpendDays, todayKey]);

    if (!home || !home.status.enabled || !home.status.ready) return null;
    if (!days.balanceDay && !days.spendDay) return null;

    const lang = getActiveTranslationLanguage();
    const words = { today: translateUiString('Today'), yesterday: translateUiString('Yesterday') };
    const parts: string[] = [];
    if (days.balanceDay) {
        parts.push(fillTokens(translateUiString(FRESHNESS_COPY.balance), { '{day}': reviewDayLabel(days.balanceDay, todayKey, lang, words) }));
    }
    if (days.spendDay) {
        parts.push(fillTokens(translateUiString(FRESHNESS_COPY.spend), { '{day}': reviewDayLabel(days.spendDay, todayKey, lang, words) }));
    }
    const line = parts.join(' · ');
    return (
        <Pressable
            onPress={onPress}
            style={styles.line}
            testID="catchup-freshness-line"
            accessibilityRole="button"
            accessibilityLabel={line}
            accessibilityHint={translateUiString(FRESHNESS_COPY.open)}
        >
            <Text translate={false} style={styles.text}>{line}</Text>
        </Pressable>
    );
}

const styles = StyleSheet.create({
    // 44pt tall: a quiet line is still a tap target.
    line: { minHeight: 44, alignItems: 'center', justifyContent: 'center', paddingHorizontal: 16 },
    text: { color: text.muted, fontSize: 12, lineHeight: 17, textAlign: 'center', fontFamily: 'Inter_400Regular' },
});
