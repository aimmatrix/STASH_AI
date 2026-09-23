import React, { useEffect, useState } from 'react';
import { Alert, Platform, ScrollView, StyleSheet, Switch, View } from 'react-native';
import DateTimePicker from '@react-native-community/datetimepicker';
import { Stack, useRouter } from 'expo-router';
import { SafeAreaView } from 'react-native-safe-area-context';
import { Text } from '../components/Text';
import { Pressable } from '../components/Pressable';
import { accent, control, radius } from '../constants/designTokens';
import { useAuth } from '../context/AuthContext';
import { fillTokens, translateUiString } from '../lib/i18n/translationStore';
import { DEFAULT_REMINDER, loadLoggingReminder, saveLoggingReminder } from '../lib/loggingReminder';
import { cancelDailyCheckInReminder } from '../lib/notificationService';
import { getNotificationPermissionState, requestFullPermission } from '../lib/notificationPermission';

export default function LoggingReminderScreen() {
    const { user } = useAuth();
    const userId = user?.id;
    const router = useRouter();
    const [enabled, setEnabled] = useState(false);
    const [time, setTime] = useState(() => { const d = new Date(); d.setHours(DEFAULT_REMINDER.hour, DEFAULT_REMINDER.minute, 0, 0); return d; });
    const [picker, setPicker] = useState(Platform.OS === 'ios');
    const [loading, setLoading] = useState(true);
    const [saving, setSaving] = useState(false);
    const [loadError, setLoadError] = useState(false);
    const [reload, setReload] = useState(0);
    // Keyed on the id: AuthContext re-issues the user object on every token
    // refresh, which would reload and wipe an unsaved change.
    useEffect(() => {
        let active = true;
        if (!userId) { setLoading(false); return; }
        setLoading(true);
        setLoadError(false);
        loadLoggingReminder(userId).then(value => {
            if (!active) return;
            // The switch shows what is actually scheduled. Nothing stored means
            // no daily reminder (an existing account may only have the one-off
            // check-in, D4), so it starts off with 20:30 preselected. Departs
            // from BUILD_SPEC §6 W4.4 (on when the device can deliver), which
            // showed a daily reminder that did not exist.
            setEnabled(value?.enabled ?? false);
            const hour = value?.hour ?? DEFAULT_REMINDER.hour;
            const minute = value?.minute ?? DEFAULT_REMINDER.minute;
            setTime(old => { const d = new Date(old); d.setHours(hour, minute, 0, 0); return d; });
        }).catch(() => { if (active) setLoadError(true); }).finally(() => { if (active) setLoading(false); });
        return () => { active = false; };
    }, [userId, reload]);
    const save = async () => {
        if (!userId || saving || loading || loadError) return;
        setSaving(true);
        try {
            // Quiet (iOS provisional) reminders arrive silently in Notification
            // Centre only. Saving one here is the moment to offer the lock
            // screen: iOS allows this one full ask from quiet, after which the
            // state is full or denied and this never asks again.
            // saveLoggingReminder keeps prompting only from 'none'.
            if (enabled && (await getNotificationPermissionState()) === 'quiet') await requestFullPermission();
            await saveLoggingReminder(userId, { enabled, hour: time.getHours(), minute: time.getMinutes(), source: 'settings' });
            await cancelDailyCheckInReminder();
            router.back();
        } catch (error) { Alert.alert('Reminder not saved', error instanceof Error ? error.message : 'Please try again.'); }
        finally { setSaving(false); }
    };
    const saveDisabled = loading || saving || loadError || !userId;
    return <SafeAreaView style={styles.page}><Stack.Screen options={{ headerShown: false }} /><ScrollView contentContainerStyle={styles.content}>
        <Pressable accessibilityRole="button" onPress={() => router.back()}><Text style={styles.link}>Back</Text></Pressable>
        <Text style={styles.title}>Your daily check-in</Text>
        {loadError && <Pressable accessibilityRole="button" onPress={() => setReload(value => value + 1)}><Text style={styles.link}>Could not load your reminder · Try again</Text></Pressable>}
        <Text style={styles.body}>Pick a time that suits you. Logging what you spent takes a few seconds.</Text>
        <View style={styles.row}><Text style={styles.body}>Remind me every day</Text><Switch accessibilityLabel={translateUiString('Daily logging reminder')} value={enabled} disabled={loading || saving || loadError || !userId} onValueChange={setEnabled} /></View>
        {enabled && <><Pressable accessibilityRole="button" onPress={() => setPicker(true)}><Text style={styles.link} translate={false}>{fillTokens(translateUiString('{time} · Change time'), { '{time}': time.toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' }) })}</Text></Pressable>
            {picker && <DateTimePicker value={time} mode="time" display={Platform.OS === 'ios' ? 'spinner' : 'default'} themeVariant="dark" onChange={(event, value) => { if (Platform.OS !== 'ios') setPicker(false); if (event.type !== 'dismissed' && value) setTime(value); }} />}</>}
        <Text style={styles.body}>This reminder uses this device’s local time and repeats even after you log an expense. You can turn it off here whenever you like.</Text>
        </ScrollView>
        <View style={styles.footer}>
            <Pressable style={[styles.save, saveDisabled && styles.saveOff]} accessibilityRole="button" accessibilityLabel={saving ? 'Saving…' : 'Save reminder'} accessibilityState={{ disabled: saveDisabled }} disabled={saveDisabled} onPress={() => void save()}><Text style={styles.saveLabel}>{saving ? 'Saving…' : 'Save reminder'}</Text></Pressable>
        </View>
    </SafeAreaView>;
}
const styles = StyleSheet.create({ page: { flex: 1, backgroundColor: '#0B1220' }, content: { padding: 20, gap: 20, paddingBottom: 32 }, footer: { paddingHorizontal: 20, paddingVertical: 12, borderTopWidth: 1, borderTopColor: '#334155' }, save: { height: control.height, borderRadius: radius.control, backgroundColor: accent.base, alignItems: 'center', justifyContent: 'center' }, saveOff: { opacity: 0.45 }, saveLabel: { color: accent.onAccent, fontSize: 16, fontWeight: '600' }, title: { fontSize: 26, color: '#fff', fontWeight: '700' }, body: { color: '#CBD5E1', fontSize: 16, lineHeight: 24, flexShrink: 1 }, link: { color: '#34D399', fontSize: 16, paddingVertical: 12 }, row: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', gap: 16 } });
