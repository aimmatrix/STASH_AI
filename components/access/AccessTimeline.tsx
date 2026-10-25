// components/access/AccessTimeline.tsx
//
// The free Pro in three dated rows, inside the start notice's date card:
//
//   Today          every Pro feature is on
//   Tue 3 Nov      we remind you and show the price      (left out for a grant of 3 days or less)
//   Fri 6 Nov      Pro ends. Nothing is charged. Your records stay.
//
// Start, price and end on one timeline with absolute dates, so "no card, nothing
// charged" is something the person can see, not a promise to read. The dots are
// neutral (today), amber (the price appears: amber means ending soon) and
// hollow (the end); green stays for the button and the success check.
// Mirrors in right-to-left through useIsRtl; the dates are already localised.

import React from 'react';
import { StyleSheet, View } from 'react-native';
import { border, mark, text as ink } from '../../constants/designTokens';
import { Text } from '../Text';
import { useIsRtl } from '../onboarding/plan/ui/useIsRtl';

export type AccessTimelineTone = 'today' | 'price' | 'end';

export interface AccessTimelineRow {
    key: string;
    /** The date, already formatted for display ("Today" is translated by the caller). */
    date: string;
    /** What happens then, already translated. */
    text: string;
    tone: AccessTimelineTone;
}

export function AccessTimeline({ rows, testID }: { rows: readonly AccessTimelineRow[]; testID?: string }) {
    const isRtl = useIsRtl();
    return (
        <View style={styles.list} testID={testID}>
            {rows.map((row, index) => (
                <View key={row.key} style={[styles.row, isRtl && styles.rowRtl]} testID={`access-timeline-${row.key}`}>
                    <View style={styles.rail}>
                        <View style={[styles.dot, DOT[row.tone]]} />
                        {index < rows.length - 1 ? <View style={styles.line} /> : null}
                    </View>
                    <View style={[styles.copy, index === rows.length - 1 && styles.copyLast]}>
                        <Text style={[styles.date, isRtl && styles.copyRtl]} translate={false} maxFontSizeMultiplier={1.6}>{row.date}</Text>
                        <Text style={[styles.text, isRtl && styles.copyRtl]} translate={false} maxFontSizeMultiplier={1.6}>{row.text}</Text>
                    </View>
                </View>
            ))}
        </View>
    );
}

const DOT_SIZE = 12;

const styles = StyleSheet.create({
    list: { marginTop: 20 },
    row: { flexDirection: 'row', alignItems: 'stretch', columnGap: 14 },
    rowRtl: { flexDirection: 'row-reverse' },
    rail: { width: DOT_SIZE, alignItems: 'center' },
    dot: { width: DOT_SIZE, height: DOT_SIZE, borderRadius: DOT_SIZE / 2, marginTop: 4 },
    line: { flexGrow: 1, width: 2, marginVertical: 4, borderRadius: 1, backgroundColor: border.divider },
    copy: { flex: 1, paddingBottom: 16 },
    copyLast: { paddingBottom: 0 },
    copyRtl: { textAlign: 'right' },
    date: { fontSize: 15, lineHeight: 22, fontWeight: '600', color: ink.primary },
    text: { marginTop: 2, fontSize: 14, lineHeight: 20, fontWeight: '400', color: ink.secondary },
});

const DOT = StyleSheet.create({
    today: { backgroundColor: ink.bright },
    price: { backgroundColor: mark.subscription },
    end: { borderWidth: 2, borderColor: ink.muted, backgroundColor: 'transparent' },
});
