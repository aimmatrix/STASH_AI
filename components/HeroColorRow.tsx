import * as Haptics from 'expo-haptics';
import { StyleSheet, View } from 'react-native';
import { Text } from './Text';
import { SafeToSpendColorPicker } from './SafeToSpendColorPicker';
import { translateUiString } from '../lib/i18n/translationStore';
import { setSafeToSpendColor, useSafeToSpendColor } from '../lib/safeToSpendColor';
import { refreshWidgetSnapshot } from '../lib/widgetSnapshot';

// Shown directly under the safe-to-spend ring while the dashboard is in edit
// mode (the Customize button on the hero). The swatches sit next to the thing
// they colour and the ring recolours as you tap — nothing to explain.
export function HeroColorRow() {
    const value = useSafeToSpendColor();
    return (
        <View style={styles.wrap}>
            <Text style={styles.label}>{translateUiString('Safe-to-spend colour')}</Text>
            <SafeToSpendColorPicker
                value={value}
                onChange={(hex) => {
                    try { Haptics.selectionAsync().catch(() => {}); } catch {}
                    // The home-screen widget mirrors the hero colour.
                    void setSafeToSpendColor(hex).then(() => refreshWidgetSnapshot());
                }}
            />
        </View>
    );
}

const styles = StyleSheet.create({
    wrap: {
        alignSelf: 'stretch',
        marginTop: 14,
        paddingVertical: 12,
        borderRadius: 16,
        backgroundColor: '#1F2937',
        gap: 10,
    },
    label: {
        paddingHorizontal: 16,
        fontSize: 12,
        color: '#9CA3AF',
        fontFamily: 'Inter_700Bold',
        letterSpacing: 0.4,
        textTransform: 'uppercase',
    },
});
