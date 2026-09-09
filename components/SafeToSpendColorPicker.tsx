import { Check } from 'lucide-react-native';
import { StyleSheet, View } from 'react-native';
import { Pressable } from './Pressable';
import { translateUiString } from '../lib/i18n/translationStore';
import {
    DEFAULT_SAFE_TO_SPEND_COLOR,
    SAFE_TO_SPEND_COLOR_SWATCHES,
} from '../lib/safeToSpendColor';

interface SafeToSpendColorPickerProps {
    /** null = the default emerald. */
    value: string | null;
    onChange: (hex: string | null) => void;
}

// Swatch row for the daily safe-to-spend hero colour. Same shape as
// components/CardColorPicker.tsx; the first swatch is the emerald default.
export function SafeToSpendColorPicker({ value, onChange }: SafeToSpendColorPickerProps) {
    return (
        <View style={styles.row}>
            <Pressable
                onPress={() => onChange(null)}
                style={[styles.swatch, { backgroundColor: DEFAULT_SAFE_TO_SPEND_COLOR }, value === null && styles.swatchActive]}
                accessibilityRole="button"
                accessibilityState={{ selected: value === null }}
                accessibilityLabel={translateUiString('Emerald (default)')}
                accessibilityHint={translateUiString('Sets the colour of your daily safe-to-spend figure')}
            >
                {value === null ? <Check size={14} color="#0B1220" strokeWidth={3} /> : null}
            </Pressable>
            {SAFE_TO_SPEND_COLOR_SWATCHES.map((s) => {
                const active = value === s.hex;
                return (
                    <Pressable
                        key={s.hex}
                        onPress={() => onChange(s.hex)}
                        style={[styles.swatch, { backgroundColor: s.hex }, active && styles.swatchActive]}
                        accessibilityRole="button"
                        accessibilityState={{ selected: active }}
                        accessibilityLabel={translateUiString(s.label)}
                        accessibilityHint={translateUiString('Sets the colour of your daily safe-to-spend figure')}
                    >
                        {active ? <Check size={14} color="#0B1220" strokeWidth={3} /> : null}
                    </Pressable>
                );
            })}
        </View>
    );
}

const styles = StyleSheet.create({
    // 8 swatches must fit one line inside the hero card on a 375pt phone.
    row: { flexDirection: 'row', justifyContent: 'space-between', paddingHorizontal: 16, paddingBottom: 6 },
    swatch: {
        width: 32,
        height: 32,
        borderRadius: 16,
        alignItems: 'center',
        justifyContent: 'center',
        borderWidth: 1.5,
        borderColor: 'rgba(255,255,255,0.12)',
    },
    swatchActive: {
        borderColor: '#F9FAFB',
        borderWidth: 2.5,
    },
});
