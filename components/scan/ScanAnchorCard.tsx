// components/scan/ScanAnchorCard.tsx
//
// The screenshot scanner's first-use explanation (lib/plan/firstUseScan.ts):
// before anything is saved, what each reviewed row will do to the balance the
// plan started from. Rows before that day are already in it; rows after it
// will come off; rows ON that day are asked about once, never guessed. The
// save stays off until that one question is answered (app/scan-expenses.tsx).

import React from 'react';
import { StyleSheet, View } from 'react-native';
import { fillTokens, translateUiString } from '../../lib/i18n/translationStore';
import { Pressable } from '../Pressable';
import { Text } from '../Text';

const C = {
    text: '#F8FAFC',
    soft: '#CBD5E1',
    border: 'rgba(148,163,184,0.16)',
    emerald: '#10B981',
    emeraldLight: '#34D399',
};

export function ScanAnchorCard({ dayLabel, before, sameDay, after, sameDayIncluded, onSameDay, disabled = false }: {
    /** The anchor day, already formatted ("Thu 23 Oct"). */
    dayLabel: string;
    before: number;
    sameDay: number;
    after: number;
    sameDayIncluded: boolean | null;
    onSameDay: (included: boolean) => void;
    disabled?: boolean;
}) {
    return (
        <View style={styles.card} testID="scan-anchor-card">
            <Text style={styles.title} accessibilityRole="header">Already in your balance?</Text>
            {before > 0 ? (
                <Text style={styles.body} translate={false}>
                    {fillTokens(translateUiString(before === 1
                        ? '1 from before {date} is already in your balance, so it won’t change it.'
                        : '{count} from before {date} are already in your balance, so they won’t change it.'), {
                        '{count}': String(before), '{date}': dayLabel,
                    })}
                </Text>
            ) : null}
            {sameDay > 0 ? (
                <>
                    <Text style={styles.body} translate={false}>
                        {fillTokens(translateUiString(sameDay === 1
                            ? '1 is from {date}, the day you entered your balance. Was it already in it?'
                            : '{count} are from {date}, the day you entered your balance. Were they already in it?'), {
                            '{count}': String(sameDay), '{date}': dayLabel,
                        })}
                    </Text>
                    <View style={styles.choices} accessibilityRole="radiogroup">
                        {([true, false] as const).map((included) => (
                            <Pressable
                                key={String(included)}
                                style={[styles.choice, sameDayIncluded === included && styles.choiceOn]}
                                onPress={() => onSameDay(included)}
                                disabled={disabled}
                                accessibilityRole="radio"
                                accessibilityState={{ checked: sameDayIncluded === included, disabled }}
                                accessibilityLabel={translateUiString(included ? 'Already included' : 'Spent after')}
                                testID={included ? 'scan-anchor-included' : 'scan-anchor-after'}
                            >
                                <Text style={[styles.choiceText, sameDayIncluded === included && styles.choiceTextOn]}>
                                    {included ? 'Already included' : 'Spent after'}
                                </Text>
                            </Pressable>
                        ))}
                    </View>
                </>
            ) : null}
            {after > 0 ? (
                <Text style={styles.body} translate={false}>
                    {fillTokens(translateUiString(after === 1
                        ? '1 is newer, so it will come off your balance.'
                        : '{count} are newer, so they will come off your balance.'), { '{count}': String(after) })}
                </Text>
            ) : null}
        </View>
    );
}

const styles = StyleSheet.create({
    card: {
        marginHorizontal: 20, marginBottom: 12, padding: 16, gap: 10, borderRadius: 16,
        borderWidth: 1, borderColor: 'rgba(16,185,129,0.25)', backgroundColor: 'rgba(16,185,129,0.06)',
    },
    title: { fontSize: 16, lineHeight: 22, color: C.text, fontFamily: 'Inter_600SemiBold' },
    body: { fontSize: 14, lineHeight: 20, color: C.soft, fontFamily: 'Inter_400Regular' },
    choices: { flexDirection: 'row', flexWrap: 'wrap', gap: 8 },
    choice: {
        flexGrow: 1, minHeight: 44, paddingHorizontal: 14, borderRadius: 12, borderWidth: 1,
        borderColor: C.border, alignItems: 'center', justifyContent: 'center',
    },
    choiceOn: { borderColor: C.emerald, backgroundColor: 'rgba(16,185,129,0.14)' },
    choiceText: { fontSize: 14, color: C.soft, fontFamily: 'Inter_500Medium' },
    choiceTextOn: { color: C.emeraldLight },
});

export default ScanAnchorCard;
