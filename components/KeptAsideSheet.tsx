// components/KeptAsideSheet.tsx
//
// The kept-aside editor (docs/design/bills-reserve-buffer/BUILD-PLAN.md, step 2;
// canvas frame 3). One amount the user keeps in their account until payday. It
// opens from the "Kept aside" row of the bills sheet, never from a dashboard button.
//
// One field, one before/after line for this week, one primary action. The design's
// slider and three-row table are left out (docs/design/PRINCIPLES.md rule 5): the
// typed amount and "this week £105 → £91" are what the decision needs.
//
// Same frame as GoalTargetSheet (ScreenOverlay, keyboard-avoiding sheet, quiet
// Cancel in the header, offline disables Save and keeps the draft).

import * as Haptics from 'expo-haptics';
import { useEffect, useMemo, useRef, useState } from 'react';
import { AccessibilityInfo, ActivityIndicator, Keyboard, Platform, ScrollView, StyleSheet, View } from 'react-native';
import { OverlayKeyboardAvoidingView, ScreenOverlay, useScreenOverlaySafeInsets } from './ScreenOverlay';
import { Pressable } from './Pressable';
import { Text } from './Text';
import { TextInput } from './TextInput';
import { SUPPORTED_CURRENCIES, formatMoney, type CurrencyCode } from '../constants/Currencies';
import { accent, border, control, moneyFont, radius, surface, text, type as typeToken } from '../constants/designTokens';
import { useNetwork } from '../context/NetworkContext';
import { formatIsolatedAmount } from '../lib/currencyBidi';
import { KEPT_ASIDE_ERROR_COPY, parseKeptAside } from '../lib/keptAside';
import { fillTokens, translateUiString } from '../lib/i18n/translationStore';

interface Props {
    visible: boolean;
    onClose: () => void;
    /** The amount kept aside now (major units, home currency). */
    current: number;
    currencyCode: string;
    /** This week's money left with a given kept-aside amount (the hero's own engine
     *  run, useDashboardData.previewKeptAside). null = no preview, the line hides. */
    preview: (amount: number) => { weekLeft: number; covered: number | null } | null;
    /** Writes the amount (lib/keptAsideSave.ts). Rejects when it did not save. */
    onSave: (amount: number) => Promise<void>;
}

const FOOTER_AIR = 12;

export function KeptAsideSheet({ visible, onClose, current, currencyCode, preview, onSave }: Props) {
    const insets = useScreenOverlaySafeInsets();
    const { isOnline } = useNetwork();
    // Seeded once: Home mounts the sheet only while it is open, so every open starts
    // from the saved amount, and a refresh behind it never overwrites the draft.
    const [draft, setDraft] = useState(() => (current > 0 ? String(current) : ''));
    const [attempted, setAttempted] = useState(false);
    const [failed, setFailed] = useState(false);
    const [saving, setSaving] = useState(false);
    const savingRef = useRef(false);
    const [keyboardVisible, setKeyboardVisible] = useState(false);

    useEffect(() => {
        const showEvent = Platform.OS === 'ios' ? 'keyboardWillShow' : 'keyboardDidShow';
        const hideEvent = Platform.OS === 'ios' ? 'keyboardWillHide' : 'keyboardDidHide';
        const show = Keyboard.addListener(showEvent, () => setKeyboardVisible(true));
        const hide = Keyboard.addListener(hideEvent, () => setKeyboardVisible(false));
        return () => { show.remove(); hide.remove(); };
    }, []);

    const cc = currencyCode as CurrencyCode;
    const money = (n: number) => formatIsolatedAmount('', formatMoney(n, cc));
    const parsed = useMemo(() => parseKeptAside(draft, currencyCode), [draft, currencyCode]);
    const changed = parsed.ok && Math.abs(parsed.value - current) >= 0.005;
    // Before and after come from the same engine run, so the only difference is the amount.
    const weekLine = useMemo(() => {
        if (!changed || !parsed.ok) return null;
        const before = preview(current);
        const after = preview(parsed.value);
        if (!before || !after) return null;
        const fmt = (n: number) => formatIsolatedAmount('', formatMoney(Math.max(0, n), cc));
        const week = fillTokens(translateUiString('Left this week: {before} → {after}'), {
            '{before}': fmt(before.weekLeft),
            '{after}': fmt(after.weekLeft),
        });
        // It shrinks to fit what the bills leave: say so before saving, not after.
        const fits = after.covered == null || parsed.value - after.covered < 0.005;
        return fits ? week : `${week}\n${fillTokens(translateUiString('Only {amount} fits after your bills.'), { '{amount}': fmt(after.covered ?? 0) })}`;
    }, [changed, parsed, current, preview, cc]);

    if (!visible) return null;

    const symbol = SUPPORTED_CURRENCIES[cc]?.symbol ?? currencyCode;
    const errorLine = !parsed.ok && (attempted || draft.trim() !== '')
        ? translateUiString(KEPT_ASIDE_ERROR_COPY[parsed.error])
        : null;

    const close = () => {
        if (savingRef.current) return;
        Keyboard.dismiss();
        onClose();
    };

    const save = async () => {
        if (savingRef.current || !isOnline) return;
        setAttempted(true);
        if (!parsed.ok) return;
        if (!changed) { close(); return; }
        savingRef.current = true;
        setSaving(true);
        setFailed(false);
        try {
            await onSave(parsed.value);
        } catch (err) {
            console.error('[kept-aside] save failed', err);
            savingRef.current = false;
            setSaving(false);
            setFailed(true);
            Haptics.notificationAsync(Haptics.NotificationFeedbackType.Error).catch(() => {});
            return;
        }
        savingRef.current = false;
        setSaving(false);
        Haptics.notificationAsync(Haptics.NotificationFeedbackType.Success).catch(() => {});
        AccessibilityInfo.announceForAccessibility(parsed.value > 0
            ? fillTokens(translateUiString('{amount} kept aside'), { '{amount}': formatMoney(parsed.value, cc) })
            : translateUiString('Nothing kept aside'));
        Keyboard.dismiss();
        onClose();
    };

    const disabled = saving || !isOnline;
    const restingBottom = Math.max(insets.bottom, Platform.OS === 'ios' ? 34 : 20);

    return (
        <ScreenOverlay visible animationType="slide" onRequestClose={close} testID="kept-aside-overlay">
            <Pressable
                style={() => styles.backdrop} /* no press-dim: this is a modal scrim */
                onPress={close}
                accessibilityRole="button"
                accessibilityLabel={translateUiString('Close')}
                testID="kept-aside-backdrop"
            />
            <OverlayKeyboardAvoidingView behavior={Platform.OS === 'ios' ? 'padding' : 'height'} style={styles.sheet}>
                <View style={styles.handle} />
                <View style={styles.header}>
                    <Text style={styles.title} accessibilityRole="header">Kept aside</Text>
                    <Pressable
                        onPress={close}
                        style={styles.cancelBtn}
                        hitSlop={8}
                        disabled={saving}
                        accessibilityRole="button"
                        testID="kept-aside-cancel"
                    >
                        <Text style={styles.cancelText}>Cancel</Text>
                    </Pressable>
                </View>

                <ScrollView style={styles.scroll} contentContainerStyle={styles.content} keyboardShouldPersistTaps="handled">
                    <Text style={styles.body}>Money you keep in your account until payday. Your bills stay the same.</Text>

                    <View style={[styles.inputRow, errorLine ? styles.inputRowError : null]}>
                        <Text style={styles.symbol} allowFontScaling={false} translate={false}>{symbol}</Text>
                        <TextInput
                            style={styles.input}
                            value={draft}
                            onChangeText={(v) => { setDraft(v); setFailed(false); }}
                            keyboardType="decimal-pad"
                            autoFocus
                            selectTextOnFocus
                            placeholder="0"
                            placeholderTextColor={text.muted}
                            accessibilityLabel={fillTokens(translateUiString('Amount kept aside in {currency}'), { '{currency}': currencyCode })}
                            maxLength={14}
                            editable={!saving}
                            returnKeyType="done"
                            onSubmitEditing={() => { void save(); }}
                            testID="kept-aside-input"
                        />
                    </View>
                    {errorLine ? (
                        <Text style={styles.error} accessibilityLiveRegion="polite" testID="kept-aside-error">{errorLine}</Text>
                    ) : weekLine ? (
                        <Text style={styles.preview} translate={false} accessibilityLiveRegion="polite" testID="kept-aside-preview">{weekLine}</Text>
                    ) : null}
                </ScrollView>

                <View style={[styles.footer, { paddingBottom: keyboardVisible ? FOOTER_AIR : restingBottom }]}>
                    {failed && parsed.ok ? (
                        <Text style={styles.failure} accessibilityRole="alert" translate={false} testID="kept-aside-failure">
                            {fillTokens(translateUiString('Couldn’t save. Nothing changed. Your {amount} is still here.'), { '{amount}': money(parsed.value) })}
                        </Text>
                    ) : !isOnline ? (
                        <Text style={styles.offline} accessibilityLiveRegion="polite" testID="kept-aside-offline">
                            You’re offline. Connect to the internet to save.
                        </Text>
                    ) : null}
                    <Pressable
                        style={({ pressed }) => [styles.primary, pressed && styles.primaryPressed, disabled && styles.primaryDisabled]}
                        onPress={() => { void save(); }}
                        disabled={disabled}
                        accessibilityRole="button"
                        accessibilityState={{ disabled, busy: saving }}
                        testID="kept-aside-save"
                    >
                        {saving
                            ? <ActivityIndicator color={accent.onAccent} />
                            : <Text style={styles.primaryText}>{failed ? 'Try again' : 'Save amount'}</Text>}
                    </Pressable>
                </View>
            </OverlayKeyboardAvoidingView>
        </ScreenOverlay>
    );
}

const AMBER = '#F59E0B';

const styles = StyleSheet.create({
    backdrop: { flex: 1, backgroundColor: 'rgba(2,5,10,0.72)' },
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
    body: { ...typeToken.body, color: text.secondary },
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
    error: { ...typeToken.label, fontSize: 14, color: '#f87171' },
    preview: { ...typeToken.body, color: text.primary },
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
