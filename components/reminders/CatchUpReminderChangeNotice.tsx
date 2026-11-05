// components/reminders/CatchUpReminderChangeNotice.tsx
//
// Catch-up pilot, shown ONCE to a person whose existing reminder was migrated:
// "Your reminder now asks about spending. It used to ask for your balance. Now it
// reminds you to add what you spent: Every day at 8:30 pm." One primary action
// (Keep it) and an easy off. It renders nothing unless the pilot is on, the
// reminder is enabled and the migration left `purposeNotice: 'pending'`, so it is
// inert for everyone else. A quiet card, not a modal: mount it where Home shows
// quiet cards (docs/implementation/catch-up/REMINDERS.md). Self-loading, so the
// mount is one line: <CatchUpReminderChangeNotice />.
//
// Keyed on the user ID, never the auth `user` object.

import React, { useCallback, useEffect, useState } from 'react';
import { StyleSheet, View } from 'react-native';
import { border, radius, surface, text as textToken } from '../../constants/designTokens';
import { useAuth } from '../../context/AuthContext';
import { fillTokens, translateUiString } from '../../lib/i18n/translationStore';
import { catchUpPilotOn } from '../../lib/catchUpPilotFlag';
import { trackCatchUpReminderTurnedOff } from '../../lib/catchUpTelemetry';
import { acknowledgeCatchUpPurposeNotice, loadLoggingReminder, turnOffCatchUpReminder } from '../../lib/loggingReminder';
import { PlanButton } from '../onboarding/plan/ui/PlanFooter';
import { Text } from '../Text';
import { reminderScheduleLabel } from './reminderScheduleLabel';

export function CatchUpReminderChangeNotice() {
    const { user } = useAuth();
    const userId = user?.id;
    const [schedule, setSchedule] = useState<string | null>(null);
    const [cadence, setCadence] = useState<'daily' | 'weekly'>('daily');
    const [busy, setBusy] = useState(false);

    useEffect(() => {
        let active = true;
        setSchedule(null);
        if (!userId || !catchUpPilotOn()) return undefined;
        loadLoggingReminder(userId).then(value => {
            if (!active || !value?.enabled || value.purposeNotice !== 'pending') return;
            setCadence(value.cadence ?? 'daily');
            setSchedule(reminderScheduleLabel({ cadence: value.cadence ?? 'daily', weekday: value.weekday, hour: value.hour, minute: value.minute }));
        }).catch(() => { /* no notice is the safe failure */ });
        return () => { active = false; };
    }, [userId]);

    const keep = useCallback(() => {
        if (!userId) return;
        setSchedule(null);
        void acknowledgeCatchUpPurposeNotice(userId);
        // Keeping the reminder sends no event (EVENTS.md has none for the notice).
    }, [userId]);

    const turnOff = useCallback(() => {
        if (!userId || busy) return;
        setBusy(true);
        turnOffCatchUpReminder(userId)
            .then(() => {
                setSchedule(null);
                // Turn-off is a schedule change with source `migration`; reported only once the save succeeded.
                trackCatchUpReminderTurnedOff(cadence);
            })
            // A failed off keeps the card, so the person can try again.
            .catch(() => { /* stays visible */ })
            .finally(() => setBusy(false));
    }, [userId, busy, cadence]);

    if (!schedule) return null;
    return (
        <View style={styles.card} accessibilityViewIsModal={false} testID="catch-up-reminder-notice">
            <Text style={styles.title}>Your reminder now asks about spending</Text>
            <Text style={styles.body} translate={false}>
                {fillTokens(translateUiString('It used to ask for your balance. Now it reminds you to add what you spent: {schedule}.'), { '{schedule}': schedule })}
            </Text>
            <PlanButton title="Keep it" onPress={keep} disabled={busy} />
            <PlanButton title="Turn it off" variant="quiet" onPress={turnOff} disabled={busy} />
        </View>
    );
}

const styles = StyleSheet.create({
    card: { gap: 8, marginTop: 12, padding: 16, borderRadius: radius.panel, backgroundColor: surface.card, borderWidth: 1, borderColor: border.hairline },
    title: { fontSize: 17, fontWeight: '600', color: textToken.bright },
    body: { fontSize: 15, lineHeight: 22, color: textToken.secondary },
});

export default CatchUpReminderChangeNotice;
