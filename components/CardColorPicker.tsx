/** @jsxImportSource stash-keep-colours */ // swatches show real card colours
import { Check } from 'lucide-react-native';
import { isWhiteTheme } from '../lib/theme/applyTheme';
import { WHITE_INK } from '../lib/theme/themeColors';
import { StyleSheet, View } from 'react-native';
import { Pressable } from './Pressable';
import { Text } from './Text';
import { CARD_COLOR_SWATCHES } from './BankCardArt';

interface CardColorPickerProps {
    value: string | null;
    onChange: (hex: string | null) => void;
}

export function CardColorPicker({ value, onChange }: CardColorPickerProps) {
    return (
        <View style={styles.wrap}>
            <Text style={styles.label}>Card color</Text>
            <View style={styles.row}>
                <Pressable
                    onPress={() => onChange(null)}
                    style={[styles.swatch, styles.swatchDefault, value === null && styles.swatchActive]}
                    accessibilityRole="button"
                    accessibilityLabel="Default color"
                >
                    {value === null ? <Check size={14} color="#F9FAFB" /> : <Text style={styles.autoLabel}>Auto</Text>}
                </Pressable>
                {CARD_COLOR_SWATCHES.map(s => {
                    const active = value === s.hex;
                    return (
                        <Pressable
                            key={s.hex}
                            onPress={() => onChange(s.hex)}
                            style={[styles.swatch, { backgroundColor: s.hex }, active && styles.swatchActive, active && isWhiteTheme() && { borderColor: WHITE_INK }]}
                            accessibilityRole="button"
                            accessibilityLabel={s.label}
                        >
                            {active ? <Check size={14} color="#FFFFFF" /> : null}
                        </Pressable>
                    );
                })}
            </View>
        </View>
    );
}

const styles = StyleSheet.create({
    wrap: { gap: 8 },
    label: { color: '#F9FAFB', fontSize: 13, fontWeight: '700' },
    row: { flexDirection: 'row', flexWrap: 'wrap', gap: 10 },
    swatch: {
        width: 36,
        height: 36,
        borderRadius: 18,
        alignItems: 'center',
        justifyContent: 'center',
        borderWidth: 1.5,
        borderColor: 'rgba(255,255,255,0.12)',
    },
    swatchDefault: {
        backgroundColor: '#1F2937',
        borderColor: '#374151',
    },
    swatchActive: {
        borderColor: '#F9FAFB',
        borderWidth: 2.5,
    },
    autoLabel: {
        color: '#9CA3AF',
        fontSize: 10,
        fontWeight: '700',
    },
});
