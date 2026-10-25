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
import { DEFAULT_REMINDER } from '../../lib/loggingReminder';
import { formatReminderTime } from '../NotificationPrePrompt';
import { PlanButton } from '../onboarding/plan/ui/PlanFooter';
import { PlanSheet } from '../onboarding/plan/ui/PlanSheet';
import { Pressable } from '../Pressable';
import { Text } from '../Text';

const INLINE_PICKER = Platform.OS === 'ios';

export function ReminderChoiceSheet({ visible, busy, onClose, onSet, initialTime }: {
    visible: boolean;
    busy: boolean;
    onClose: () => void;
    onSet: (time: { hour: number; minute: number }) => void;
    /** The time the sheet opens at: the person's existing daily check-in when they tap Change. Omitted: 20:30. */
    initialTime?: { hour: number; minute: number } | null;
}) {
    const startHour = initialTime?.hour ?? DEFAULT_REMINDER.hour;
    const startMinute = initialTime?.minute ?? DEFAULT_REMINDER.minute;
    const [time, setTime] = useState(() => new Date(2000, 0, 1, startHour, startMinute));
    const [picking, setPicking] = useState(false);
    // Each opening starts from the time on offer (a time picked and cancelled earlier is not kept).
    useEffect(() => {
        if (!visible) return;
        setPicking(false);
        setTime(new Date(2000, 0, 1, startHour, startMinute));
    }, [visible, startHour, startMinute]);
    const label = formatReminderTime(time.getHours(), time.getMinutes());
    return (
        <PlanSheet visible={visible} onClose={() => { if (!busy) onClose(); }} title="Daily reminder">
            <Text style={styles.body}>We&apos;ll remind you to check your money at this time every day. You can change or turn it off in Profile.</Text>
            <View style={styles.timeRow} accessible accessibilityLabel={fillTokens(translateUiString('Reminder time {time}'), { '{time}': label })}>
                <Text style={styles.time} translate={false}>{label}</Text>
            </View>
            {picking && INLINE_PICKER ? (
                <DateTimePicker value={time} mode="time" display="spinner" themeVariant="dark"
                    onChange={(event, value) => { if (event.type !== 'dismissed' && value) setTime(value); }} />
            ) : null}
            {picking && !INLINE_PICKER ? (
                <DateTimePicker value={time} mode="time" display="default" themeVariant="dark"
                    onChange={(event, value) => { setPicking(false); if (event.type !== 'dismissed' && value) setTime(value); }} />
            ) : null}
            {!picking || !INLINE_PICKER ? (
                <Pressable onPress={() => setPicking(true)} style={styles.change} accessibilityRole="button" accessibilityLabel="Change time" testID="reminder-change-time">
                    <Text style={styles.changeText}>Change time</Text>
                </Pressable>
            ) : null}
            <View style={styles.actions}>
                <PlanButton title={busy ? 'Setting your reminder…' : 'Set reminder'} disabled={busy}
                    onPress={() => onSet({ hour: time.getHours(), minute: time.getMinutes() })} />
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
    actions: { gap: 8, paddingBottom: 8 },
});

export default ReminderChoiceSheet;
