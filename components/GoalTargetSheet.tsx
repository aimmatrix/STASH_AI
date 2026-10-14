// components/GoalTargetSheet.tsx
//
// "Edit target" for an existing goal (Goal detail › Edit target). Design:
// canvas "Goal target editing", 2026-10-14.
//
//   Edit target                                Cancel
//   ⌚ New watch
//   Target amount
//   [ £ 650                                  GBP ]   <- prefilled, keyboard up
//   Was £500
//   Saved so far        £100 · unchanged
//   Still to save       £550
//   ▓▓░░░░░░░░ 15% complete
//   (amber line only when the goal becomes reached / reopens)
//   [ Save changes ]                                 <- the one primary action
//
// Only the target changes (lib/goals.ts updateGoalTarget): the saved balance
// and history never move. The rules live in lib/goalTarget.ts. A failed save
// keeps the draft and the button becomes "Try again"; Cancel with an edit asks
// before discarding it. Goals have no offline queue, so offline the button is
// disabled with one line saying why, and the draft stays.
//
// In-tree ScreenOverlay, never a transparent <Modal> (freeze class documented
// in components/ScreenOverlay.tsx). Header and footer are pinned outside the
// ScrollView so Save stays reachable with the keyboard up and the largest text.

import * as Haptics from 'expo-haptics';
import { useEffect, useMemo, useRef, useState } from 'react';
import { AccessibilityInfo, ActivityIndicator, Alert, Keyboard, Platform, ScrollView, StyleSheet, View } from 'react-native';
import { OverlayKeyboardAvoidingView, ScreenOverlay, useScreenOverlaySafeInsets } from './ScreenOverlay';
import { Pressable } from './Pressable';
import { Text } from './Text';
import { TextInput } from './TextInput';
import { SUPPORTED_CURRENCIES, formatMoney, type CurrencyCode } from '../constants/Currencies';
import { accent, border, control, moneyFont, radius, surface, text, type as typeToken } from '../constants/designTokens';
import { useNetwork } from '../context/NetworkContext';
import { updateGoalTarget, type UpdateGoalTargetResult } from '../lib/goals';
import {
    GOAL_TARGET_ERROR_COPY,
    MAX_GOAL_TARGET,
    initialGoalTargetText,
    isGoalTargetDirty,
    parseGoalTarget,
    previewGoalTarget,
} from '../lib/goalTarget';
import { fillTokens, translateUiString } from '../lib/i18n/translationStore';

export interface GoalTargetSheetGoal {
    id: string;
    name: string;
    emoji: string;
    target_amount: number;
    current_amount: number;
    /** The goal's own currency: the target is stored in it. */
    currency: string;
    /** Days a reached goal lingers before it is tidied away; null = forever. */
    retentionDays?: number | null;
}

interface GoalTargetSheetProps {
    /** The goal to edit; null keeps the sheet closed. */
    goal: GoalTargetSheetGoal | null;
    onClose: () => void;
    /** After the database confirmed the new target. */
    onSaved: (result: Extract<UpdateGoalTargetResult, { ok: true }>) => void;
}

const FOOTER_AIR = 12;

export function GoalTargetSheet({ goal, onClose, onSaved }: GoalTargetSheetProps) {
    const insets = useScreenOverlaySafeInsets();
    const { isOnline } = useNetwork();
    const [draft, setDraft] = useState('');
    const [saving, setSaving] = useState(false);
    const savingRef = useRef(false);
    const [failure, setFailure] = useState<'failed' | 'not_allowed' | null>(null);
    const [attempted, setAttempted] = useState(false);
    const [keyboardVisible, setKeyboardVisible] = useState(false);

    // Every open starts from the saved target, not the last goal's draft.
    useEffect(() => {
        if (!goal) return;
        setDraft(initialGoalTargetText(goal.target_amount));
        setFailure(null);
        setAttempted(false);
        // Re-seed per goal only; a background refetch must not wipe what is typed.
        // eslint-disable-next-line react-hooks/exhaustive-deps
    }, [goal?.id]);

    useEffect(() => {
        const showEvent = Platform.OS === 'ios' ? 'keyboardWillShow' : 'keyboardDidShow';
        const hideEvent = Platform.OS === 'ios' ? 'keyboardWillHide' : 'keyboardDidHide';
        const show = Keyboard.addListener(showEvent, () => setKeyboardVisible(true));
        const hide = Keyboard.addListener(hideEvent, () => setKeyboardVisible(false));
        return () => { show.remove(); hide.remove(); };
    }, []);

    const currency = goal?.currency ?? 'GBP';
    const fmt = (n: number) => formatMoney(n, currency as CurrencyCode);
    const parsed = useMemo(() => parseGoalTarget(draft, currency), [draft, currency]);
    const preview = useMemo(
        () => (goal && parsed.ok ? previewGoalTarget(goal.current_amount, goal.target_amount, parsed.value, currency) : null),
        [goal, parsed, currency],
    );

    if (!goal) return null;

    const symbol = SUPPORTED_CURRENCIES[currency as CurrencyCode]?.symbol ?? currency;
    const dirty = isGoalTargetDirty(draft, goal.target_amount, currency);
    // A typed mistake shows as soon as there is something to judge; a blank
    // field only after Save was tried (an empty field mid-retype is not an error).
    const showError = !parsed.ok && (attempted || draft.trim() !== '');
    const errorLine = !parsed.ok && showError
        ? fillTokens(translateUiString(GOAL_TARGET_ERROR_COPY[parsed.error]), { '{max}': fmt(MAX_GOAL_TARGET) })
        : null;

    const close = () => {
        if (savingRef.current) return;
        Keyboard.dismiss();
        onClose();
    };

    const requestClose = () => {
        if (savingRef.current) return;
        if (!dirty) { close(); return; }
        Alert.alert(
            translateUiString('Discard your new target?'),
            translateUiString('The goal keeps its current target.'),
            [
                { text: translateUiString('Keep editing'), style: 'cancel' },
                { text: translateUiString('Discard'), style: 'destructive', onPress: close },
            ],
        );
    };

    const save = async () => {
        if (savingRef.current || !isOnline) return;
        setAttempted(true);
        if (!parsed.ok) return;
        if (!dirty) { close(); return; }
        savingRef.current = true;
        setSaving(true);
        setFailure(null);
        const res = await updateGoalTarget(goal.id, parsed.value);
        savingRef.current = false;
        setSaving(false);
        if (!res.ok) {
            setFailure(res.reason);
            Haptics.notificationAsync(Haptics.NotificationFeedbackType.Error).catch(() => {});
            return;
        }
        Haptics.notificationAsync(Haptics.NotificationFeedbackType.Success).catch(() => {});
        AccessibilityInfo.announceForAccessibility(
            fillTokens(translateUiString('Target changed to {amount}'), { '{amount}': fmt(res.targetAmount) }),
        );
        Keyboard.dismiss();
        onSaved(res);
        onClose();
    };

    const statusLine = !preview?.statusChange
        ? null
        : preview.statusChange === 'reopens'
            ? fillTokens(translateUiString('This reopens the goal. {amount} still to save.'), { '{amount}': fmt(preview.remaining) })
            : goal.retentionDays == null
                ? fillTokens(translateUiString('This marks the goal as reached. Your {amount} stays saved.'), { '{amount}': fmt(goal.current_amount) })
                : fillTokens(
                    translateUiString('This marks the goal as reached. Your {amount} stays saved. Reached goals are tidied away after {days} days.'),
                    { '{amount}': fmt(goal.current_amount), '{days}': String(goal.retentionDays) },
                );

    const failureLine = failure === 'not_allowed'
        ? translateUiString('Only the goal’s owner can change its target.')
        : failure === 'failed' && parsed.ok
            ? fillTokens(translateUiString('Couldn’t save the new target. Nothing changed. Your {amount} is still here.'), { '{amount}': fmt(parsed.value) })
            : null;

    const disabled = saving || !isOnline;
    const restingBottom = Math.max(insets.bottom, Platform.OS === 'ios' ? 34 : 20);

    return (
        <ScreenOverlay visible animationType="slide" onRequestClose={requestClose} testID="goal-target-overlay">
            <Pressable
                style={() => styles.backdrop} /* no press-dim: this is a modal backdrop/scrim */
                onPress={requestClose}
                accessibilityRole="button"
                accessibilityLabel={translateUiString('Close')}
                testID="goal-target-backdrop"
            />
            <OverlayKeyboardAvoidingView behavior={Platform.OS === 'ios' ? 'padding' : 'height'} style={styles.sheet}>
                <View style={styles.handle} />
                <View style={styles.header}>
                    <Text style={styles.title} accessibilityRole="header">Edit target</Text>
                    <Pressable
                        onPress={requestClose}
                        style={styles.cancelBtn}
                        hitSlop={8}
                        disabled={saving}
                        accessibilityRole="button"
                        testID="goal-target-cancel"
                    >
                        <Text style={styles.cancelText}>Cancel</Text>
                    </Pressable>
                </View>

                <ScrollView style={styles.scroll} contentContainerStyle={styles.content} keyboardShouldPersistTaps="handled">
                    <Text style={styles.goalName} numberOfLines={2} translate={false}>
                        {goal.emoji} {goal.name}
                    </Text>

                    <Text style={styles.fieldLabel} nativeID="goal-target-label">Target amount</Text>
                    <View style={[styles.inputRow, errorLine ? styles.inputRowError : null]}>
                        <Text style={styles.symbol} allowFontScaling={false} translate={false}>{symbol}</Text>
                        <TextInput
                            style={styles.input}
                            value={draft}
                            onChangeText={(v) => { setDraft(v); setFailure(null); }}
                            keyboardType="decimal-pad"
                            autoFocus
                            selectTextOnFocus
                            placeholder="0"
                            placeholderTextColor={text.muted}
                            accessibilityLabel={fillTokens(translateUiString('Target amount in {currency}'), { '{currency}': currency })}
                            accessibilityLabelledBy="goal-target-label"
                            maxLength={14}
                            editable={!saving}
                            returnKeyType="done"
                            onSubmitEditing={() => { void save(); }}
                            testID="goal-target-input"
                        />
                        <View style={styles.codeBadge}>
                            <Text style={styles.codeBadgeText} translate={false}>{currency}</Text>
                        </View>
                    </View>
                    {errorLine ? (
                        <Text style={styles.error} accessibilityLiveRegion="polite" testID="goal-target-error">{errorLine}</Text>
                    ) : (
                        <Text style={styles.was} translate={false}>
                            {fillTokens(translateUiString('Was {amount}'), { '{amount}': fmt(goal.target_amount) })}
                        </Text>
                    )}

                    {preview ? (
                        <View style={styles.previewCard} accessible testID="goal-target-preview">
                            <View style={styles.previewRow}>
                                <Text style={styles.previewLabel}>Saved so far</Text>
                                <Text style={styles.previewValue} translate={false}>
                                    {fillTokens(translateUiString('{amount} · unchanged'), { '{amount}': fmt(preview.saved) })}
                                </Text>
                            </View>
                            <View style={styles.previewRow}>
                                <Text style={styles.previewLabel}>Still to save</Text>
                                <Text style={[styles.previewValue, styles.previewStrong]} translate={false}>{fmt(preview.remaining)}</Text>
                            </View>
                            <View style={styles.track}>
                                <View style={[styles.fill, { width: `${preview.percent}%` }]} />
                            </View>
                            <Text style={styles.percent} translate={false}>
                                {fillTokens(translateUiString('{percent}% complete'), { '{percent}': String(preview.percent) })}
                            </Text>
                        </View>
                    ) : null}

                    {statusLine ? (
                        <Text style={styles.notice} accessibilityLiveRegion="polite" translate={false} testID="goal-target-status">
                            {statusLine}
                        </Text>
                    ) : null}
                </ScrollView>

                <View style={[styles.footer, { paddingBottom: keyboardVisible ? FOOTER_AIR : restingBottom }]}>
                    {failureLine ? (
                        <Text style={styles.failure} accessibilityRole="alert" translate={false} testID="goal-target-failure">{failureLine}</Text>
                    ) : !isOnline ? (
                        <Text style={styles.offline} accessibilityLiveRegion="polite" testID="goal-target-offline">
                            You’re offline. Connect to the internet to save.
                        </Text>
                    ) : null}
                    <Pressable
                        style={({ pressed }) => [styles.primary, pressed && styles.primaryPressed, disabled && styles.primaryDisabled]}
                        onPress={() => { void save(); }}
                        disabled={disabled}
                        accessibilityRole="button"
                        accessibilityState={{ disabled, busy: saving }}
                        testID="goal-target-save"
                    >
                        {saving
                            ? <ActivityIndicator color={accent.onAccent} />
                            : <Text style={styles.primaryText}>{failure === 'failed' ? 'Try again' : 'Save changes'}</Text>}
                    </Pressable>
                </View>
            </OverlayKeyboardAvoidingView>
        </ScreenOverlay>
    );
}

const AMBER = '#F59E0B';

const styles = StyleSheet.create({
    backdrop: { flex: 1, backgroundColor: 'rgba(2,5,10,0.72)' },
    // No paddingBottom: KeyboardAvoidingView 'padding' supplies the keyboard height; the footer
    // carries the home-indicator inset instead.
    sheet: {
        backgroundColor: surface.panel,
        borderTopLeftRadius: 28,
        borderTopRightRadius: 28,
        borderTopWidth: 1,
        borderColor: border.hairline,
        maxHeight: '92%',
    },
    handle: {
        width: 36, height: 5, borderRadius: 3, backgroundColor: 'rgba(148,163,184,0.28)', alignSelf: 'center', marginTop: 10,
    },
    header: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', gap: 12, paddingHorizontal: 20, paddingTop: 10 },
    title: { flex: 1, fontSize: 22, lineHeight: 28, fontWeight: '600', letterSpacing: -0.3, color: text.bright },
    // Quiet: grey text, never a second button (docs/design/PRINCIPLES.md rule 2). 44pt target.
    cancelBtn: { minHeight: 44, minWidth: 44, marginRight: -8, paddingHorizontal: 8, alignItems: 'center', justifyContent: 'center' },
    cancelText: { ...typeToken.button, fontWeight: '500', color: text.secondary },
    // flexShrink, never flex:1 on the content container (that kills scrolling).
    scroll: { flexShrink: 1 },
    content: { paddingHorizontal: 20, paddingTop: 6, paddingBottom: 12, gap: 10 },
    goalName: { ...typeToken.body, color: text.secondary },
    fieldLabel: { ...typeToken.label, fontSize: 14, fontWeight: '600', color: text.primary, marginTop: 4 },
    inputRow: {
        // The amount reads left to right in every language, Arabic included.
        direction: 'ltr',
        flexDirection: 'row', alignItems: 'center', gap: 8,
        minHeight: 60, paddingHorizontal: 14, borderRadius: radius.control,
        borderWidth: 2, borderColor: accent.base, backgroundColor: surface.card,
    },
    inputRowError: { borderColor: '#ef4444' },
    symbol: { fontFamily: moneyFont, fontSize: 26, color: text.secondary },
    input: {
        flex: 1, minWidth: 0, fontFamily: moneyFont, fontSize: 28, fontWeight: '600', color: text.bright,
        paddingVertical: 10, includeFontPadding: false,
    },
    codeBadge: { borderWidth: 1, borderColor: 'rgba(148,163,184,0.25)', borderRadius: 6, paddingHorizontal: 6, paddingVertical: 1 },
    codeBadgeText: { ...typeToken.label, fontSize: 12, color: text.secondary },
    was: { ...typeToken.label, color: text.muted },
    error: { ...typeToken.label, fontSize: 14, color: '#f87171' },
    previewCard: {
        borderRadius: radius.control, borderWidth: 1, borderColor: border.hairline, backgroundColor: surface.card,
        padding: 14, gap: 10,
    },
    previewRow: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center', flexWrap: 'wrap', gap: 8 },
    previewLabel: { ...typeToken.body, color: text.secondary },
    previewValue: { ...typeToken.body, color: text.primary },
    previewStrong: { fontWeight: '600', color: text.bright },
    track: { height: 8, borderRadius: 4, backgroundColor: surface.track, overflow: 'hidden' },
    fill: { height: 8, borderRadius: 4, backgroundColor: accent.base },
    percent: { ...typeToken.label, color: text.muted },
    notice: {
        ...typeToken.body, color: '#f6c873',
        borderRadius: radius.control, borderWidth: 1, borderColor: 'rgba(245,158,11,0.35)',
        backgroundColor: 'rgba(245,158,11,0.10)', paddingHorizontal: 14, paddingVertical: 12,
    },
    footer: { paddingHorizontal: 20, paddingTop: 8, gap: 8 },
    failure: { ...typeToken.body, color: '#fca5a5' },
    offline: { ...typeToken.body, color: AMBER },
    // minHeight + padding, not a fixed height: large text grows the button instead of slicing it.
    primary: {
        minHeight: control.height, borderRadius: radius.control, backgroundColor: accent.base,
        paddingVertical: 12, paddingHorizontal: 16,
        alignItems: 'center', justifyContent: 'center',
    },
    primaryPressed: { backgroundColor: accent.deep },
    primaryDisabled: { opacity: 0.4 },
    primaryText: { ...typeToken.button, fontSize: 17, color: accent.onAccent, textAlign: 'center' },
});
