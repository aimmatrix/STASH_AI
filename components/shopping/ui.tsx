import React from 'react';
import { StyleSheet, View } from 'react-native';
import { Text } from '../Text';
import { Pressable } from '../Pressable';
import { TextInput } from '../TextInput';
import { translateUiString } from '../../lib/i18n/translationStore';
import { accent, border, danger, mark, surface, text as textTok } from '../../constants/designTokens';
// Same ramp as the Atlas chat and calendar screens, so the dashboard card sits
// with its siblings instead of reading as a lighter, mintier sub-app.
export const SC = { bg: surface.screen, card: surface.card, border: border.hairline, ink: textTok.primary, muted: textTok.secondary,
    mint: accent.light, mintDeep: accent.base, onMint: accent.onAccent, amber: mark.subscription, red: danger.base };
export function ShoppingButton({ label, onPress, secondary = false, disabled = false }: { label: string; onPress: () => void; secondary?: boolean; disabled?: boolean }) {
    return <Pressable accessibilityRole="button" accessibilityLabel={translateUiString(label)} disabled={disabled} onPress={onPress}
        style={[ss.button, secondary && ss.secondary, disabled && { opacity: 0.45 }]}>
        <Text style={[ss.buttonText, secondary && { color: SC.ink }]}>{label}</Text>
    </Pressable>;
}
/** `suffix` is dynamic data (a currency code, a count) kept outside the translatable label. */
export function ShoppingField({ label, suffix, value, onChangeText, numeric = false, placeholder, multiline = false, disabled = false }: {
    label: string; suffix?: string; value: string; onChangeText: (value: string) => void; numeric?: boolean; placeholder?: string; multiline?: boolean; disabled?: boolean;
}) {
    const spoken = suffix ? `${translateUiString(label)} (${suffix})` : translateUiString(label);
    return <View style={ss.field}><Text style={ss.label}>{label}{suffix ? ` (${suffix})` : ''}</Text><TextInput accessibilityLabel={spoken} value={value} editable={!disabled}
        onChangeText={onChangeText} placeholder={placeholder && translateUiString(placeholder)} placeholderTextColor={SC.muted} keyboardType={numeric ? 'decimal-pad' : 'default'}
        multiline={multiline} maxLength={multiline ? 4000 : 100} style={[ss.input, multiline && { minHeight: 96, textAlignVertical: 'top' }]} /></View>;
}
export const ss = StyleSheet.create({
    screen: { flex: 1, backgroundColor: SC.bg }, content: { padding: 20, paddingBottom: 70, gap: 20, width: '100%', maxWidth: 720, alignSelf: 'center' },
    title: { color: SC.ink, fontSize: 30, fontWeight: '700' }, heading: { color: SC.ink, fontSize: 20, fontWeight: '700' },
    body: { color: SC.muted, fontSize: 14, lineHeight: 21 }, eyebrow: { color: SC.mint, fontSize: 12, fontWeight: '700', letterSpacing: 1.5 },
    card: { backgroundColor: SC.card, borderColor: SC.border, borderWidth: 1, borderRadius: 12, padding: 18, gap: 12 },
    row: { flexDirection: 'row', alignItems: 'center', gap: 12 }, between: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center', gap: 12 },
    button: { paddingHorizontal: 18, paddingVertical: 14, minHeight: 48, borderRadius: 12, backgroundColor: SC.mintDeep, alignItems: 'center' },
    secondary: { backgroundColor: SC.card, borderWidth: 1, borderColor: SC.border }, buttonText: { fontWeight: '700', fontSize: 14, color: SC.onMint },
    field: { gap: 8, flexGrow: 1 }, label: { color: SC.muted, fontSize: 13, fontWeight: '600' },
    input: { color: SC.ink, backgroundColor: SC.bg, borderColor: SC.border, borderWidth: 1, borderRadius: 12, padding: 13, fontSize: 16, minHeight: 48 },
    error: { color: SC.red, fontSize: 14, lineHeight: 21 }, chip: { borderRadius: 20, borderWidth: 1, borderColor: SC.border, paddingHorizontal: 14, paddingVertical: 11 },
});
