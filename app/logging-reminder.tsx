import React, { useEffect, useState } from 'react';
import { Alert, AppState, Linking, Platform, ScrollView, StyleSheet, Switch, View } from 'react-native';
import DateTimePicker from '@react-native-community/datetimepicker';
import { Stack, useRouter } from 'expo-router';
import { SafeAreaView } from 'react-native-safe-area-context';
import { Text } from '../components/Text';
import { Pressable } from '../components/Pressable';
import { accent, control, radius } from '../constants/designTokens';
import { useAuth } from '../context/AuthContext';
import { fillTokens, translateUiString } from '../lib/i18n/translationStore';
import { CatchUpScheduleChoice } from '../components/reminders/CatchUpScheduleChoice';
import { reminderScheduleLabel } from '../components/reminders/reminderScheduleLabel';
import { DEFAULT_WEEKLY_WEEKDAY, type IsoWeekday, type ReminderChoice } from '../lib/catchUpReminder';
import { catchUpPilotOn } from '../lib/catchUpPilotFlag';
import { DEFAULT_REMINDER, loadLoggingReminder, saveLoggingReminder } from '../lib/loggingReminder';
import { cancelDailyCheckInReminder } from '../lib/notificationService';
import { canDeliver, getNotificationPermissionState, type NotificationPermissionState } from '../lib/notificationPermission';

// iOS shows the time as an inline spinner; Android opens a dialog from a link.
const INLINE_PICKER = Platform.OS === 'ios';

export default function LoggingReminderScreen() {
    const { user } = useAuth();
    const userId = user?.id;
    const router = useRouter();
    const [enabled, setEnabled] = useState(false);
    const [time, setTime] = useState(() => { const d = new Date(); d.setHours(DEFAULT_REMINDER.hour, DEFAULT_REMINDER.minute, 0, 0); return d; });
    const [dialogOpen, setDialogOpen] = useState(false);
    const [permission, setPermission] = useState<NotificationPermissionState | null>(null);
    const [loading, setLoading] = useState(true);
    const [saving, setSaving] = useState(false);
    const [loadError, setLoadError] = useState(false);
    const [reload, setReload] = useState(0);
    // Catch-up pilot: the cadence and day. With the flag off this screen is unchanged.
    const pilot = catchUpPilotOn();
    const [cadence, setCadence] = useState<ReminderChoice>('daily');
    const [weekday, setWeekday] = useState<IsoWeekday>(DEFAULT_WEEKLY_WEEKDAY);
    // Keyed on the id: AuthContext re-issues the user object on every token
    // refresh, which would reload and wipe an unsaved change.
    useEffect(() => {
        let active = true;
        if (!userId) { setLoading(false); return; }
        setLoading(true);
        setLoadError(false);
        Promise.all([loadLoggingReminder(userId), getNotificationPermissionState()]).then(([value, state]) => {
            if (!active) return;
            setPermission(state);
            // Nothing stored: 20:30, on when the device can deliver (BUILD_SPEC
            // §6 W4.4). An existing account already gets the one-off 8:30pm
            // check-in (D4), so Save keeps it reminded, now every day.
            setEnabled(value ? value.enabled : canDeliver(state));
            const hour = value?.hour ?? DEFAULT_REMINDER.hour;
            const minute = value?.minute ?? DEFAULT_REMINDER.minute;
            setTime(old => { const d = new Date(old); d.setHours(hour, minute, 0, 0); return d; });
            setCadence(value?.cadence ?? 'daily');
            setWeekday(value?.weekday ?? DEFAULT_WEEKLY_WEEKDAY);
        }).catch(() => { if (active) setLoadError(true); }).finally(() => { if (active) setLoading(false); });
        return () => { active = false; };
    }, [userId, reload]);
    // Back from Settings (or from the OS prompt): show what the device allows now.
    useEffect(() => {
        const sub = AppState.addEventListener('change', next => {
            if (next === 'active') void getNotificationPermissionState().then(setPermission);
        });
        return () => sub.remove();
    }, []);
    const save = async () => {
        if (!userId || saving || loading || loadError) return;
        setSaving(true);
        try {
            // Save only saves. Quiet (iOS provisional) permission already
            // delivers, and saveLoggingReminder asks only a never-asked device.
            await saveLoggingReminder(userId, {
                enabled, hour: time.getHours(), minute: time.getMinutes(), source: 'settings',
                ...(pilot ? { cadence: cadence === 'weekly' ? 'weekly' as const : 'daily' as const, weekday, purposeNotice: 'seen' as const } : {}),
            });
            await cancelDailyCheckInReminder();
            router.back();
        } catch (error) {
            Alert.alert('Reminder not saved', error instanceof Error ? error.message : 'Please try again.');
            // A declined prompt leaves the device denied: offer Settings.
            void getNotificationPermissionState().then(setPermission);
        } finally { setSaving(false); }
    };
    const denied = permission === 'denied';
    const saveDisabled = loading || saving || loadError || !userId;
    const timeLabel = time.toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' });
    return <SafeAreaView style={styles.page}><Stack.Screen options={{ headerShown: false }} /><ScrollView contentContainerStyle={styles.content}>
        <Pressable accessibilityRole="button" onPress={() => router.back()}><Text style={styles.link}>Back</Text></Pressable>
        <Text style={styles.title}>{pilot ? 'Your catch-up reminder' : 'Your daily check-in'}</Text>
        {loadError && <Pressable accessibilityRole="button" onPress={() => setReload(value => value + 1)}><Text style={styles.link}>Could not load your reminder · Try again</Text></Pressable>}
        {denied
            // Nothing here can deliver until Settings allows it, so the screen
            // offers only that.
            ? <Text style={styles.body}>Notifications are off for Stash</Text>
            : <>
                <Text style={styles.body}>{pilot ? 'Pick how often and when.' : 'Pick a time that suits you. Logging what you spent takes a few seconds.'}</Text>
                <View style={styles.row}><Text style={styles.body}>{pilot ? 'Remind me to catch up' : 'Remind me every day'}</Text><Switch accessibilityLabel={translateUiString(pilot ? 'Remind me to catch up' : 'Daily logging reminder')} value={enabled} disabled={saveDisabled} onValueChange={setEnabled} /></View>
                {pilot && enabled && <CatchUpScheduleChoice choice={cadence} weekday={weekday} onChoice={setCadence} onWeekday={setWeekday} allowOff={false} />}
                {enabled && (INLINE_PICKER
                    ? <DateTimePicker value={time} mode="time" display="spinner" themeVariant="dark" onChange={(event, value) => { if (event.type !== 'dismissed' && value) setTime(value); }} />
                    : <>
                        <Pressable accessibilityRole="button" onPress={() => setDialogOpen(true)}><Text style={styles.link} translate={false}>{fillTokens(translateUiString('{time} · Change time'), { '{time}': timeLabel })}</Text></Pressable>
                        {dialogOpen && <DateTimePicker value={time} mode="time" display="default" themeVariant="dark" onChange={(event, value) => { setDialogOpen(false); if (event.type !== 'dismissed' && value) setTime(value); }} />}
                    </>)}
                {pilot && enabled && <Text style={styles.body} translate={false}>{reminderScheduleLabel({ cadence: cadence === 'weekly' ? 'weekly' : 'daily', weekday, hour: time.getHours(), minute: time.getMinutes() })}</Text>}
                <Text style={styles.body}>{pilot
                    ? 'This reminder uses this device’s local time and skips a time you’ve already caught up. You can turn it off here whenever you like.'
                    : 'This reminder uses this device’s local time and repeats even after you log an expense. You can turn it off here whenever you like.'}</Text>
            </>}
        </ScrollView>
        <View style={styles.footer}>
            {denied
                ? <Pressable style={styles.save} accessibilityRole="button" accessibilityLabel={translateUiString('Open Settings')} onPress={() => { void Linking.openSettings().catch(() => {}); }}><Text style={styles.saveLabel}>Open Settings</Text></Pressable>
                : <Pressable style={[styles.save, saveDisabled && styles.saveOff]} accessibilityRole="button" accessibilityLabel={translateUiString(saving ? 'Saving…' : 'Save reminder')} accessibilityState={{ disabled: saveDisabled }} disabled={saveDisabled} onPress={() => void save()}><Text style={styles.saveLabel}>{saving ? 'Saving…' : 'Save reminder'}</Text></Pressable>}
        </View>
    </SafeAreaView>;
}
const styles = StyleSheet.create({ page: { flex: 1, backgroundColor: '#0B1220' }, content: { padding: 20, gap: 20, paddingBottom: 32 }, footer: { paddingHorizontal: 20, paddingVertical: 12, borderTopWidth: 1, borderTopColor: '#334155' }, save: { height: control.height, borderRadius: radius.control, backgroundColor: accent.base, alignItems: 'center', justifyContent: 'center' }, saveOff: { opacity: 0.45 }, saveLabel: { color: accent.onAccent, fontSize: 16, fontWeight: '600' }, title: { fontSize: 26, color: '#fff', fontWeight: '700' }, body: { color: '#CBD5E1', fontSize: 16, lineHeight: 24, flexShrink: 1 }, link: { color: '#34D399', fontSize: 16, paddingVertical: 12 }, row: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', gap: 16 } });
