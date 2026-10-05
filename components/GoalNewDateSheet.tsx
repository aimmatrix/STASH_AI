// components/GoalNewDateSheet.tsx
//
// "New date" for a goal whose date has passed (Goals tab › Date passed).
//
//   Pick a new date                                   X
//   🎪 Glastonbury
//   [ calendar ]
//   [ Save date ]                    <- the one primary action
//
// Only the date changes (lib/goals.ts rescheduleGoal): the money, priority and
// history stay. Once saved the goal is current again, so it moves back to the
// Active tab on its own.
//
// iOS gets an in-tree sheet (ScreenOverlay, never a transparent <Modal>: see the
// freeze class documented in components/ScreenOverlay.tsx). Android's picker is
// already its own dialog, so there the date is saved as soon as it is set.

import DateTimePicker, { DateTimePickerAndroid } from '@react-native-community/datetimepicker';
import * as Haptics from 'expo-haptics';
import { X } from 'lucide-react-native';
import { useEffect, useState } from 'react';
import { ActivityIndicator, Alert, Platform, StyleSheet, View } from 'react-native';
import { ScreenOverlay, useScreenOverlaySafeInsets } from './ScreenOverlay';
import { Pressable } from './Pressable';
import { Text } from './Text';
import { accent, border, control, radius, surface, text, type as typeToken } from '../constants/designTokens';
import type { Goal } from '../hooks/useGoals';
import { goalDayForSave } from '../lib/goalEvents';
import { rescheduleGoal } from '../lib/goals';
import { translateUiString } from '../lib/i18n/translationStore';

interface GoalNewDateSheetProps {
    /** The goal to move; null keeps the sheet closed. */
    goal: Goal | null;
    onClose: () => void;
}

/** Tomorrow at local midnight: the earliest a new date can be. */
function tomorrow(): Date {
    const now = new Date();
    return new Date(now.getFullYear(), now.getMonth(), now.getDate() + 1);
}

/** Where the picker starts: a month out, a sensible "try again" horizon. */
function suggestedDate(): Date {
    const now = new Date();
    return new Date(now.getFullYear(), now.getMonth() + 1, now.getDate());
}

export function GoalNewDateSheet({ goal, onClose }: GoalNewDateSheetProps) {
    const insets = useScreenOverlaySafeInsets();
    const [date, setDate] = useState<Date>(suggestedDate);
    const [saving, setSaving] = useState(false);

    // Every open starts from the suggestion, not the last goal's pick. On
    // Android the system dialog IS the sheet: opened imperatively, so a
    // re-render while saving can never present it a second time.
    useEffect(() => {
        if (!goal) return;
        setDate(suggestedDate());
        if (Platform.OS !== 'android') return;
        DateTimePickerAndroid.open({
            value: suggestedDate(),
            mode: 'date',
            minimumDate: tomorrow(),
            onChange: (event, picked) => {
                if (event.type !== 'set' || !picked) {
                    onClose();
                    return;
                }
                void save(picked);
            },
        });
        // Opened once per goal; `save`/`onClose` read the current goal by closure.
        // eslint-disable-next-line react-hooks/exhaustive-deps
    }, [goal?.id]);

    const save = async (picked: Date) => {
        if (!goal || saving) return;
        const dayKey = goalDayForSave(picked);
        if (!dayKey) return;
        setSaving(true);
        const ok = await rescheduleGoal(goal.id, dayKey);
        setSaving(false);
        if (!ok) {
            Alert.alert(translateUiString("Couldn't save the new date. Try again."));
            if (Platform.OS === 'android') onClose();
            return;
        }
        Haptics.notificationAsync(Haptics.NotificationFeedbackType.Success).catch(() => {});
        onClose();
    };

    if (!goal) return null;

    if (Platform.OS === 'android') return null;

    return (
        <ScreenOverlay visible animationType="slide" onRequestClose={onClose} testID="goal-new-date-overlay">
            <Pressable
                style={() => styles.backdrop} /* no press-dim: this is a modal backdrop/scrim */
                onPress={onClose}
                accessibilityRole="button"
                accessibilityLabel={translateUiString('Close')}
            />
            <View style={[styles.sheet, { paddingBottom: Math.max(insets.bottom, 16) }]}>
                <View style={styles.handle} />
                <View style={styles.header}>
                    <Text style={styles.title}>Pick a new date</Text>
                    <Pressable
                        onPress={onClose}
                        style={styles.closeBtn}
                        hitSlop={8}
                        accessibilityRole="button"
                        accessibilityLabel={translateUiString('Close')}
                    >
                        <X color={text.secondary} size={22} />
                    </Pressable>
                </View>
                <Text style={styles.goalName} numberOfLines={1} translate={false}>
                    {goal.emoji} {goal.name}
                </Text>
                <DateTimePicker
                    value={date}
                    mode="date"
                    display="inline"
                    minimumDate={tomorrow()}
                    themeVariant="dark"
                    accentColor={accent.base}
                    onChange={(_event: unknown, picked?: Date) => {
                        if (picked) setDate(picked);
                    }}
                    style={styles.picker}
                />
                <Pressable
                    style={({ pressed }) => [styles.primary, pressed && styles.primaryPressed, saving && styles.primaryDisabled]}
                    onPress={() => save(date)}
                    disabled={saving}
                    accessibilityRole="button"
                    accessibilityState={{ disabled: saving, busy: saving }}
                >
                    {saving
                        ? <ActivityIndicator color={accent.onAccent} />
                        : <Text style={styles.primaryText}>Save new date</Text>}
                </Pressable>
            </View>
        </ScreenOverlay>
    );
}

const styles = StyleSheet.create({
    backdrop: { flex: 1, backgroundColor: 'rgba(2,5,10,0.72)' },
    sheet: {
        backgroundColor: surface.panel,
        borderTopLeftRadius: 28,
        borderTopRightRadius: 28,
        borderTopWidth: 1,
        borderColor: border.hairline,
        paddingHorizontal: 20,
    },
    handle: {
        width: 36, height: 5, borderRadius: 3, backgroundColor: 'rgba(148,163,184,0.28)', alignSelf: 'center', marginTop: 10,
    },
    header: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', gap: 12, paddingTop: 10 },
    title: { flex: 1, fontSize: 22, lineHeight: 28, fontWeight: '600', letterSpacing: -0.3, color: text.bright },
    // A 44pt tap target (hitSlop adds more around it), however large the text is.
    closeBtn: { width: 44, height: 44, marginRight: -12, alignItems: 'center', justifyContent: 'center' },
    goalName: { ...typeToken.body, color: text.secondary },
    picker: { alignSelf: 'stretch', marginVertical: 8 },
    primary: {
        minHeight: control.height, borderRadius: radius.control, backgroundColor: accent.base,
        paddingVertical: 12, paddingHorizontal: 16,
        alignItems: 'center', justifyContent: 'center',
    },
    primaryPressed: { backgroundColor: accent.deep },
    primaryDisabled: { opacity: 0.6 },
    primaryText: { ...typeToken.button, fontSize: 17, color: accent.onAccent, textAlign: 'center' },
});
