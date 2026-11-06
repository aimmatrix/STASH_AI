// components/reminders/CatchUpScheduleChoice.tsx
//
// The catch-up pilot's one schedule choice: Every day / Once a week / Off, and
// for weekly the day of the week. Selected values are visible (a chip per
// choice) and the caller shows the resulting "Every Wednesday at 8:30 pm" line
// before anything is confirmed. Reuses the plan Chip; no new form.

import React from 'react';
import { StyleSheet, View } from 'react-native';
import { text as textToken } from '../../constants/designTokens';
import type { IsoWeekday, ReminderChoice } from '../../lib/catchUpReminder';
import { Chip } from '../onboarding/plan/ui/Chip';
import { Text } from '../Text';
import { weekdayName } from './reminderScheduleLabel';

const WEEKDAYS: IsoWeekday[] = [1, 2, 3, 4, 5, 6, 7];

export function CatchUpScheduleChoice({ choice, weekday, onChoice, onWeekday, allowOff = true }: {
    choice: ReminderChoice;
    weekday: IsoWeekday;
    onChoice: (choice: ReminderChoice) => void;
    onWeekday: (weekday: IsoWeekday) => void;
    /** The settings screen has its own on/off switch; the sheet offers Off here. */
    allowOff?: boolean;
}) {
    return (
        <View style={styles.wrap}>
            <View style={styles.row} accessibilityRole="radiogroup">
                <Chip label="Every day" selected={choice === 'daily'} onPress={() => onChoice('daily')} hideCheck />
                <Chip label="Once a week" selected={choice === 'weekly'} onPress={() => onChoice('weekly')} hideCheck />
                {allowOff ? <Chip label="Off" selected={choice === 'off'} onPress={() => onChoice('off')} hideCheck /> : null}
            </View>
            {choice === 'weekly' ? (
                <View style={styles.days}>
                    <Text style={styles.label}>Day of the week</Text>
                    <View style={styles.row}>
                        {WEEKDAYS.map(day => (
                            <Chip key={day} label={weekdayName(day, 'short')} accessibilityLabel={weekdayName(day, 'long')}
                                selected={weekday === day} onPress={() => onWeekday(day)} rawLabel hideCheck />
                        ))}
                    </View>
                </View>
            ) : null}
        </View>
    );
}

const styles = StyleSheet.create({
    wrap: { gap: 12 },
    row: { flexDirection: 'row', flexWrap: 'wrap', gap: 8, justifyContent: 'center' },
    days: { gap: 8 },
    label: { fontSize: 13, color: textToken.secondary, textAlign: 'center' },
});

export default CatchUpScheduleChoice;
