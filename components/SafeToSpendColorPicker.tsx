import { Check } from 'lucide-react-native';
import { StyleSheet, View } from 'react-native';
import { Pressable } from './Pressable';
import { translateUiString } from '../lib/i18n/translationStore';
import {
    DEFAULT_SAFE_TO_SPEND_COLOR,
    PLAIN_SAFE_TO_SPEND_COLOR,
    SAFE_TO_SPEND_COLOR_SWATCHES,
    effectiveSafeToSpendColor,
} from '../lib/safeToSpendColor';
import { useAppTheme } from '../lib/theme/appTheme';
import { translateColor } from '../lib/theme/themeColors';

interface SafeToSpendColorPickerProps {
    /** null = the default emerald. */
    value: string | null;
    onChange: (hex: string | null) => void;
}

// Swatch row for the daily safe-to-spend hero colour. Same shape as
// components/CardColorPicker.tsx; the first swatch is the emerald default.
export function SafeToSpendColorPicker({ value, onChange }: SafeToSpendColorPickerProps) {
    const theme = useAppTheme();
    const onWhite = theme === 'white';
    // A swatch shows the colour the number will be, which on White is its darker
    // readable version. As ink, so emerald stays green instead of becoming a
    // black button fill.
    const swatchColor = (hex: string) => translateColor(theme, 'ink', hex);
    const shown = effectiveSafeToSpendColor(value, theme);
    const emeraldActive = shown === null || shown === DEFAULT_SAFE_TO_SPEND_COLOR;
    return (
        <View style={styles.row}>
            <Pressable
                onPress={() => onChange(onWhite ? DEFAULT_SAFE_TO_SPEND_COLOR : null)}
                style={[styles.swatch, { backgroundColor: swatchColor(DEFAULT_SAFE_TO_SPEND_COLOR) }, emeraldActive && styles.swatchActive]}
                accessibilityRole="button"
                accessibilityState={{ selected: emeraldActive }}
                accessibilityLabel={translateUiString(onWhite ? 'Emerald' : 'Emerald (default)')}
                accessibilityHint={translateUiString('Sets the colour of your safe-to-spend figure')}
            >
                {emeraldActive ? <Check size={14} color="#0B1220" strokeWidth={3} /> : null}
            </Pressable>
            {/* Stash keeps the swatches it always had; plain is for White and Black. */}
            {SAFE_TO_SPEND_COLOR_SWATCHES.filter((s) => theme !== 'stash' || s.hex !== PLAIN_SAFE_TO_SPEND_COLOR).map((s) => {
                const active = shown === s.hex;
                const plainOnWhite = onWhite && s.hex === PLAIN_SAFE_TO_SPEND_COLOR;
                return (
                    <Pressable
                        key={s.hex}
                        onPress={() => onChange(s.hex)}
                        style={[styles.swatch, { backgroundColor: swatchColor(s.hex) }, active && styles.swatchActive]}
                        accessibilityRole="button"
                        accessibilityState={{ selected: active }}
                        accessibilityLabel={translateUiString(plainOnWhite ? 'Black' : s.label)}
                        accessibilityHint={translateUiString('Sets the colour of your safe-to-spend figure')}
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
