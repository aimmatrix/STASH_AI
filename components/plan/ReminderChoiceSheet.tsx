// components/plan/ReminderChoiceSheet.tsx
//
// The vNext first-use reminder (brief S8): the time is visible before anything
// is asked, a "Change time" control sits right under it, and ONE action sets
// it. The OS permission request happens only after that tap
// (lib/plan/firstUseReminder.ts). Daily only — the cadence the scheduler
// supports; Cancel creates nothing.
//
// Built on PlanSheet (ScreenOverlay), never a transparent Modal: it must be a
// direct child of the screen root, outside its scroll view.

import DateTimePicker from '@react-native-community/datetimepicker';
import React, { useEffect, useState } from 'react';
import { Platform, StyleSheet, View } from 'react-native';
import { accent, moneyFont, text as textToken } from '../../constants/designTokens';
import { fillTokens, translateUiString } from '../../lib/i18n/translationStore';
import { DEFAULT_WEEKLY_WEEKDAY, type IsoWeekday, type ReminderChoice } from '../../lib/catchUpReminder';
import { catchUpPilotOn } from '../../lib/catchUpPilotFlag';
import { DEFAULT_REMINDER } from '../../lib/loggingReminder';
import { formatReminderTime } from '../NotificationPrePrompt';
import { CatchUpScheduleChoice } from '../reminders/CatchUpScheduleChoice';
import { reminderScheduleLabel } from '../reminders/reminderScheduleLabel';
import { stagePilotReminderSchedule } from '../../lib/plan/pilotReminderStage';
import { PlanButton } from '../onboarding/plan/ui/PlanFooter';
import { PlanSheet } from '../onboarding/plan/ui/PlanSheet';
import { Pressable } from '../Pressable';
import { Text } from '../Text';

const INLINE_PICKER = Platform.OS === 'ios';

/** What the person picked in the catch-up pilot. Only passed when `catchUpPilot` is on. */
export interface ReminderScheduleChoice {
    cadence: ReminderChoice;
    weekday: IsoWeekday;
}

export function ReminderChoiceSheet({ visible, busy, onClose, onSet, initialTime, initialSchedule }: {
    visible: boolean;
    busy: boolean;
    onClose: () => void;
    /**
     * `schedule` is passed ONLY in the catch-up pilot (daily / weekly / off + day).
     * With the flag off the call is exactly `onSet(time)`, as before.
     */
    onSet: (time: { hour: number; minute: number }, schedule?: ReminderScheduleChoice) => void;
    /** The time the sheet opens at: the person's existing daily check-in when they tap Change. Omitted: 20:30. */
    initialTime?: { hour: number; minute: number } | null;
    /** Catch-up pilot: the person's stored cadence/day. Omitted: daily. */
    initialSchedule?: { cadence: ReminderChoice; weekday?: IsoWeekday } | null;
}) {
    const pilot = catchUpPilotOn();
    const [choice, setChoice] = useState<ReminderChoice>(initialSchedule?.cadence ?? 'daily');
    const [weekday, setWeekday] = useState<IsoWeekday>(initialSchedule?.weekday ?? DEFAULT_WEEKLY_WEEKDAY);
    const startHour = initialTime?.hour ?? DEFAULT_REMINDER.hour;
    const startMinute = initialTime?.minute ?? DEFAULT_REMINDER.minute;
    const [time, setTime] = useState(() => new Date(2000, 0, 1, startHour, startMinute));
    const [picking, setPicking] = useState(false);
    // Each opening starts from the time on offer (a time picked and cancelled earlier is not kept).
    useEffect(() => {
        if (!visible) return;
        setPicking(false);
        setTime(new Date(2000, 0, 1, startHour, startMinute));
        setChoice(initialSchedule?.cadence ?? 'daily');
        setWeekday(initialSchedule?.weekday ?? DEFAULT_WEEKLY_WEEKDAY);
    }, [visible, startHour, startMinute, initialSchedule?.cadence, initialSchedule?.weekday]);
    const label = formatReminderTime(time.getHours(), time.getMinutes());
    const off = pilot && choice === 'off';
    return (
        <PlanSheet visible={visible} onClose={() => { if (!busy) onClose(); }} title={pilot ? 'Catch-up reminder' : 'Daily reminder'}>
            {pilot ? (
                <>
                    <Text style={styles.body}>We’ll remind you to add your spending. If you’ve already caught up, we’ll skip it.</Text>
                    <CatchUpScheduleChoice choice={choice} weekday={weekday} onChoice={setChoice} onWeekday={setWeekday} />
                </>
            ) : (
                <Text style={styles.body}>We&apos;ll remind you to check your money at this time every day. You can change or turn it off in Profile.</Text>
            )}
            {off ? null : (
                <View style={styles.timeRow} accessible accessibilityLabel={fillTokens(translateUiString('Reminder time {time}'), { '{time}': label })}>
                    <Text style={styles.time} translate={false}>{label}</Text>
                </View>
            )}
            {pilot && !off ? (
                <Text style={styles.summary} translate={false} testID="reminder-schedule-summary">
                    {reminderScheduleLabel({ cadence: choice === 'weekly' ? 'weekly' : 'daily', weekday, hour: time.getHours(), minute: time.getMinutes() })}
                </Text>
            ) : null}
            {picking && INLINE_PICKER && !off ? (
                <DateTimePicker value={time} mode="time" display="spinner" themeVariant="dark"
                    onChange={(event, value) => { if (event.type !== 'dismissed' && value) setTime(value); }} />
            ) : null}
            {picking && !INLINE_PICKER && !off ? (
                <DateTimePicker value={time} mode="time" display="default" themeVariant="dark"
                    onChange={(event, value) => { setPicking(false); if (event.type !== 'dismissed' && value) setTime(value); }} />
            ) : null}
            {off ? null : !picking || !INLINE_PICKER ? (
                <Pressable onPress={() => setPicking(true)} style={styles.change} accessibilityRole="button" accessibilityLabel="Change time" testID="reminder-change-time">
                    <Text style={styles.changeText}>Change time</Text>
                </Pressable>
            ) : null}
            <View style={styles.actions}>
                <PlanButton title={busy ? 'Setting your reminder…' : off ? 'Turn reminders off' : 'Set reminder'} disabled={busy}
                    onPress={() => {
                        const picked = { hour: time.getHours(), minute: time.getMinutes() };
                        if (pilot) {
                            // Home's handler passes only the time on; this carries the pick across.
                            stagePilotReminderSchedule({ cadence: choice, weekday });
                            onSet(picked, { cadence: choice, weekday });
                        } else onSet(picked);
                    }} />
                <PlanButton title="Cancel" variant="quiet" disabled={busy} onPress={onClose} />
            </View>
        </PlanSheet>
    );
}

const styles = StyleSheet.create({
    body: { fontSize: 15, lineHeight: 22, color: textToken.secondary },
    timeRow: { alignItems: 'center', paddingVertical: 8 },
    time: { fontFamily: moneyFont, fontSize: 40, lineHeight: 48, color: textToken.bright },
    change: { alignSelf: 'center', minHeight: 44, justifyContent: 'center', paddingHorizontal: 12 },
    changeText: { color: accent.light, fontSize: 15, fontWeight: '600' },
    summary: { fontSize: 15, lineHeight: 22, color: textToken.secondary, textAlign: 'center' },
    actions: { gap: 8, paddingBottom: 8 },
});

export default ReminderChoiceSheet;
