import React from 'react';
import { StyleSheet, View, type StyleProp, type ViewStyle } from 'react-native';
import { Text } from '../Text';
import { Pressable } from '../Pressable';
import { TextInput } from '../TextInput';
import { translateUiString } from '../../lib/i18n/translationStore';
import { accent, border, danger, mark, surface, text as textTok } from '../../constants/designTokens';
// Same ramp as the Atlas chat and calendar screens, so the dashboard card sits
// with its siblings instead of reading as a lighter, mintier sub-app.
export const SC = { bg: surface.screen, card: surface.card, border: border.hairline, ink: textTok.primary, muted: textTok.secondary,
    mint: accent.light, mintDeep: accent.base, onMint: accent.onAccent, amber: mark.subscription, red: danger.base, redWash: danger.wash,
    // danger.base under white text is 3.8:1; one step deeper clears 4.5:1 for the button label.
    redFill: '#dc2626', onRed: danger.on, subtle: surface.subtle };
export function ShoppingButton({ label, onPress, secondary = false, danger: destructive = false, disabled = false, style }: {
    label: string; onPress: () => void; secondary?: boolean; danger?: boolean; disabled?: boolean; style?: StyleProp<ViewStyle>;
}) {
    return <Pressable accessibilityRole="button" accessibilityLabel={translateUiString(label)} disabled={disabled} onPress={onPress}
        style={({ pressed }) => [ss.button, secondary && ss.secondary, destructive && ss.danger, style, disabled && { opacity: 0.45 }, pressed && !disabled && { opacity: 0.8 }]}>
        <Text style={[ss.buttonText, secondary && { color: SC.ink }, destructive && { color: SC.onRed }]}>{label}</Text>
    </Pressable>;
}
/** `suffix` is dynamic data (a currency code, a count) kept outside the translatable label. */
export function ShoppingField({ label, suffix, hint, value, onChangeText, numeric = false, placeholder, disabled = false, large = false, autoFocus = false, maxLength = 100 }: {
    label: string; suffix?: string; hint?: string; value: string; onChangeText: (value: string) => void; numeric?: boolean; placeholder?: string; disabled?: boolean; large?: boolean; autoFocus?: boolean; maxLength?: number;
}) {
    const spoken = suffix ? `${translateUiString(label)} (${suffix})` : translateUiString(label);
    return <View style={ss.field}><Text style={ss.label}>{label}{suffix ? ` (${suffix})` : ''}</Text><TextInput accessibilityLabel={spoken} value={value} editable={!disabled} autoFocus={autoFocus}
        onChangeText={onChangeText} placeholder={placeholder && translateUiString(placeholder)} placeholderTextColor={SC.muted} keyboardType={numeric ? 'decimal-pad' : 'default'}
        maxLength={maxLength} style={[ss.input, large && ss.inputLarge]} />
        {!!hint && <Text style={ss.hint}>{hint}</Text>}</View>;
}
export const ss = StyleSheet.create({
    screen: { flex: 1, backgroundColor: SC.bg }, content: { padding: 20, paddingBottom: 32, gap: 20, width: '100%', maxWidth: 720, alignSelf: 'center' },
    title: { color: SC.ink, fontSize: 30, fontWeight: '700' }, heading: { color: SC.ink, fontSize: 20, fontWeight: '700' },
    body: { color: SC.muted, fontSize: 14, lineHeight: 21 }, hint: { color: SC.muted, fontSize: 13, lineHeight: 19 },
    eyebrow: { color: SC.mint, fontSize: 12, fontWeight: '700', letterSpacing: 1.5 },
    card: { backgroundColor: SC.card, borderColor: SC.border, borderWidth: 1, borderRadius: 12, padding: 18, gap: 12 },
    row: { flexDirection: 'row', alignItems: 'center', gap: 12 }, between: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center', gap: 12 },
    button: { paddingHorizontal: 18, paddingVertical: 14, minHeight: 52, borderRadius: 14, backgroundColor: SC.mintDeep, alignItems: 'center', justifyContent: 'center' },
    secondary: { backgroundColor: SC.card, borderWidth: 1, borderColor: SC.border }, danger: { backgroundColor: SC.redFill }, buttonText: { fontWeight: '700', fontSize: 16, color: SC.onMint },
    field: { gap: 8 }, label: { color: SC.muted, fontSize: 13, fontWeight: '600' },
    input: { color: SC.ink, backgroundColor: SC.card, borderColor: SC.border, borderWidth: 1, borderRadius: 12, padding: 13, fontSize: 16, minHeight: 50 },
    inputLarge: { fontSize: 24, fontWeight: '700', minHeight: 58 },
    error: { color: SC.red, fontSize: 14, lineHeight: 21 }, chip: { borderRadius: 20, borderWidth: 1, borderColor: SC.border, paddingHorizontal: 14, paddingVertical: 11 },
    // Item rows: the whole row opens the editor; the checkbox is its own target.
    itemRow: { flexDirection: 'row', alignItems: 'center', gap: 12, backgroundColor: SC.card, borderColor: SC.border, borderWidth: 1, borderRadius: 12, paddingLeft: 12 },
    check: { width: 30, height: 30, borderRadius: 15, borderWidth: 2, borderColor: SC.muted, alignItems: 'center', justifyContent: 'center' },
    checkOn: { backgroundColor: SC.mintDeep, borderColor: SC.mintDeep },
    checkHit: { minWidth: 44, minHeight: 56, alignItems: 'center', justifyContent: 'center' },
    itemBody: { flex: 1, flexDirection: 'row', alignItems: 'center', gap: 10, paddingVertical: 12, paddingRight: 10 },
    itemName: { color: SC.ink, fontSize: 16, fontWeight: '600' }, itemDone: { color: SC.muted, textDecorationLine: 'line-through' },
    itemCost: { color: SC.ink, fontSize: 15, fontWeight: '600' },
    addRow: { flexDirection: 'row', alignItems: 'center', gap: 10 },
    addButton: { width: 50, height: 50, borderRadius: 12, backgroundColor: SC.mintDeep, alignItems: 'center', justifyContent: 'center' },
    footer: { padding: 20, paddingTop: 12, gap: 10, borderTopWidth: 1, borderColor: SC.border, backgroundColor: SC.bg, width: '100%', maxWidth: 720, alignSelf: 'center' },
    step: { width: 50, height: 50, borderRadius: 12, borderWidth: 1, borderColor: SC.border, backgroundColor: SC.card, alignItems: 'center', justifyContent: 'center' },
    stepInput: { flex: 1, textAlign: 'center', fontSize: 20, fontWeight: '700' },
    link: { color: SC.muted, fontSize: 14, textDecorationLine: 'underline', textAlign: 'center', padding: 12 },
});
