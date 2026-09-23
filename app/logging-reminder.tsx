import React, { useEffect, useState } from 'react';
import { Alert, Platform, ScrollView, StyleSheet, Switch, View } from 'react-native';
import DateTimePicker from '@react-native-community/datetimepicker';
import { Stack, useRouter } from 'expo-router';
import { SafeAreaView } from 'react-native-safe-area-context';
import { Text } from '../components/Text';
import { Pressable } from '../components/Pressable';
import { useAuth } from '../context/AuthContext';
import { fillTokens, translateUiString } from '../lib/i18n/translationStore';
import { DEFAULT_REMINDER, loadLoggingReminder, saveLoggingReminder } from '../lib/loggingReminder';
import { cancelDailyCheckInReminder } from '../lib/notificationService';
import { canDeliver, getNotificationPermissionState } from '../lib/notificationPermission';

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
        Promise.all([loadLoggingReminder(userId), getNotificationPermissionState()]).then(([value, state]) => {
            if (!active) return;
            // Nothing stored yet: offer 20:30, switched on when this device can
            // already deliver it (full or quiet permission).
            setEnabled(value ? value.enabled : canDeliver(state));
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
            await saveLoggingReminder(userId, { enabled, hour: time.getHours(), minute: time.getMinutes(), source: 'settings' });
            await cancelDailyCheckInReminder();
            router.back();
        } catch (error) { Alert.alert('Reminder not saved', error instanceof Error ? error.message : 'Please try again.'); }
        finally { setSaving(false); }
    };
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
        <Pressable style={styles.save} accessibilityRole="button" disabled={loading || saving || loadError || !userId} onPress={() => void save()}><Text style={styles.link}>{saving ? 'Saving…' : 'Save reminder'}</Text></Pressable>
    </SafeAreaView>;
}
const styles = StyleSheet.create({ page: { flex: 1, backgroundColor: '#0B1220' }, content: { padding: 20, gap: 20, paddingBottom: 32 }, save: { paddingHorizontal: 20, borderTopWidth: 1, borderTopColor: '#334155' }, title: { fontSize: 26, color: '#fff', fontWeight: '700' }, body: { color: '#CBD5E1', fontSize: 16, lineHeight: 24, flexShrink: 1 }, link: { color: '#34D399', fontSize: 16, paddingVertical: 12 }, row: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', gap: 16 } });
