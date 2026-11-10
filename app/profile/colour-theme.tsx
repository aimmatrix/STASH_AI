// Colour theme: pushed from Profile › Preferences. A tap applies the theme to the
// whole app straight away, so the preview here and the screen around it are both
// the real result and there is nothing to save. Design: the "Stash colour themes"
// canvas, Theme picker board.
import * as Haptics from 'expo-haptics';
import { Redirect, Stack } from 'expo-router';
import { ArrowLeft } from 'lucide-react-native';
import { ScrollView, StyleSheet, View, useWindowDimensions } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { Pressable } from '../../components/Pressable';
import { SafeToSpendColorPicker } from '../../components/SafeToSpendColorPicker';
import { Text } from '../../components/Text';
import { Analytics } from '../../lib/analytics';
import { translateUiString } from '../../lib/i18n/translationStore';
import { HOME_ROUTE, safeGoBack } from '../../lib/navigation';
import {
    PLAIN_SAFE_TO_SPEND_COLOR,
    effectiveSafeToSpendColor,
    getSafeToSpendColorSync,
    setSafeToSpendColor,
    useSafeToSpendColor,
} from '../../lib/safeToSpendColor';
import { THEMES, setAppTheme, themesAvailable, useAppTheme } from '../../lib/theme/appTheme';
import { keepColors } from '../../lib/theme/applyTheme';
import {
    BLACK_FILL_GREEN,
    BLACK_LINE_STRONG,
    BLACK_PAGE,
    WHITE_INK,
    translateColor,
    type ThemeId,
} from '../../lib/theme/themeColors';
import { refreshWidgetSnapshot } from '../../lib/widgetSnapshot';

const C = {
    screen: '#111827',
    card: '#1F2937',
    divider: '#374151',
    text: '#F9FAFB',
    label: '#9CA3AF',
    accent: '#10B981',
} as const;

// Each chip shows a theme other than the one applied, so its colours are exact.
const SWATCHES: Record<ThemeId, { page: object; mark: object }> = {
    stash: {
        page: keepColors({ backgroundColor: '#111827', borderColor: '#374151' }),
        mark: keepColors({ backgroundColor: '#10B981' }),
    },
    white: {
        page: keepColors({ backgroundColor: '#FFFFFF', borderColor: '#D4D4D4' }),
        mark: keepColors({ backgroundColor: WHITE_INK }),
    },
    black: {
        page: keepColors({ backgroundColor: BLACK_PAGE, borderColor: BLACK_LINE_STRONG }),
        mark: keepColors({ backgroundColor: BLACK_FILL_GREEN }),
    },
};

/** A small picture of the dashboard. Bars, not figures: nothing here is real money. */
function ThemePreview({ number }: { number: string }) {
    return (
        <View style={styles.preview} accessible={false}>
            <View style={[styles.previewRing, { borderColor: number }]}>
                <View style={[styles.previewNumber, { backgroundColor: number }]} />
                <View style={styles.previewCaption} />
            </View>
            <View style={styles.previewPill} />
            <View style={styles.previewCard} />
            <View style={styles.previewDock} />
        </View>
    );
}

// A chip's fixed parts: padding, border, swatch and the gap after it.
const CHIP_CHROME = 10 * 2 + 2 * 2 + 28 + 8;
/** A generous width for one glyph of the 14pt semibold name. */
const NAME_GLYPH = 9;

/**
 * Three chips in a row fit a short name on a 390pt phone. A small phone, large
 * text or a longer translated name gets one full-width row per theme instead,
 * so a name is never cut off.
 */
export function themeChipsStacked(windowWidth: number, fontScale: number, names: readonly string[]): boolean {
    const room = (windowWidth - 40 - 20) / 3 - CHIP_CHROME;
    const longest = Math.max(...names.map((n) => n.length));
    return longest * NAME_GLYPH * fontScale > room;
}

export default function ColourThemeScreen() {
    // Old binaries never show the Profile row, but a deep link can still land here.
    if (!themesAvailable()) return <Redirect href={HOME_ROUTE} />;
    return <ColourThemePicker />;
}

function ColourThemePicker() {
    const theme = useAppTheme();
    const stored = useSafeToSpendColor();
    const { width, fontScale } = useWindowDimensions();
    const stacked = themeChipsStacked(width, fontScale, THEMES.map((t) => translateUiString(t.label)));
    // As ink: the number's real colour, not the pale line a border would become.
    const number = translateColor(theme, 'ink', effectiveSafeToSpendColor(stored, theme) ?? C.accent);

    const pick = (next: ThemeId) => {
        if (next === theme) return;
        try { Haptics.selectionAsync().catch(() => {}); } catch {}
        Analytics.colourThemeChanged({ theme: next });
        // Stash has no plain swatch, so a plain figure picked on White or Black
        // goes back to the emerald default rather than stay white with no tick.
        if (next === 'stash' && getSafeToSpendColorSync() === PLAIN_SAFE_TO_SPEND_COLOR) {
            void setSafeToSpendColor(null).then(() => refreshWidgetSnapshot());
        }
        void setAppTheme(next);
    };

    return (
        <SafeAreaView style={styles.screen} edges={['top']}>
            <Stack.Screen options={{ headerShown: false }} />
            <View style={styles.header}>
                <Pressable
                    onPress={() => safeGoBack(HOME_ROUTE)}
                    style={styles.back}
                    accessibilityRole="button"
                    accessibilityLabel={translateUiString('Back')}
                >
                    <ArrowLeft size={24} color={C.text} />
                </Pressable>
                <Text style={styles.title} accessibilityRole="header">Colour theme</Text>
            </View>
            <ScrollView contentContainerStyle={styles.content}>
                <ThemePreview number={number} />
                <View style={[styles.chips, stacked && styles.chipsStacked]} accessibilityRole="radiogroup">
                    {THEMES.map((t) => {
                        const selected = t.id === theme;
                        return (
                            <Pressable
                                key={t.id}
                                onPress={() => pick(t.id)}
                                style={[styles.chip, !stacked && styles.chipInRow, selected && styles.chipSelected]}
                                accessibilityRole="radio"
                                accessibilityState={{ selected, checked: selected }}
                                accessibilityLabel={translateUiString(t.label)}
                                testID={`colour-theme.${t.id}`}
                            >
                                <View style={[styles.swatch, SWATCHES[t.id].page]}>
                                    <View style={[styles.swatchMark, SWATCHES[t.id].mark]} />
                                </View>
                                {/* In a row of three the name shrinks a little rather than lose letters; stacked it can wrap. */}
                                <Text
                                    style={[styles.chipLabel, selected && styles.chipLabelSelected]}
                                    numberOfLines={stacked ? undefined : 1}
                                    adjustsFontSizeToFit={!stacked}
                                    minimumFontScale={0.8}
                                >
                                    {t.label}
                                </Text>
                            </Pressable>
                        );
                    })}
                </View>
                <Text style={styles.section}>Safe-to-spend colour</Text>
                <SafeToSpendColorPicker
                    value={stored}
                    onChange={(hex) => {
                        try { Haptics.selectionAsync().catch(() => {}); } catch {}
                        void setSafeToSpendColor(hex).then(() => refreshWidgetSnapshot());
                    }}
                />
            </ScrollView>
        </SafeAreaView>
    );
}

const styles = StyleSheet.create({
    screen: { flex: 1, backgroundColor: C.screen },
    header: { flexDirection: 'row', alignItems: 'center', gap: 4, paddingHorizontal: 8, height: 52 },
    back: { width: 44, height: 44, alignItems: 'center', justifyContent: 'center' },
    title: { color: C.text, fontSize: 20, lineHeight: 26, fontFamily: 'Inter_700Bold' },
    content: { paddingHorizontal: 20, paddingTop: 12, paddingBottom: 40, gap: 18 },
    preview: {
        alignSelf: 'center',
        width: 200,
        height: 340,
        borderRadius: 26,
        borderWidth: 1,
        borderColor: C.divider,
        backgroundColor: C.screen,
        alignItems: 'center',
        padding: 14,
        gap: 12,
        overflow: 'hidden',
    },
    previewRing: {
        marginTop: 10,
        width: 112,
        height: 112,
        borderRadius: 56,
        borderWidth: 5,
        alignItems: 'center',
        justifyContent: 'center',
        gap: 8,
    },
    previewNumber: { width: 58, height: 12, borderRadius: 6 },
    previewCaption: { width: 32, height: 6, borderRadius: 3, backgroundColor: C.divider },
    previewPill: { width: 90, height: 18, borderRadius: 9, backgroundColor: C.card },
    previewCard: { alignSelf: 'stretch', height: 72, borderRadius: 14, backgroundColor: C.card },
    previewDock: { alignSelf: 'stretch', height: 34, borderRadius: 17, backgroundColor: C.card, marginTop: 'auto' },
    chips: { flexDirection: 'row', gap: 10 },
    chipsStacked: { flexDirection: 'column' },
    chip: {
        minHeight: 64,
        flexDirection: 'row',
        alignItems: 'center',
        gap: 8,
        paddingHorizontal: 10,
        paddingVertical: 8,
        borderRadius: 14,
        borderWidth: 2,
        borderColor: C.divider,
    },
    chipInRow: { flex: 1 },
    chipSelected: { borderColor: C.accent, backgroundColor: 'rgba(16,185,129,0.12)' },
    swatch: {
        width: 28,
        height: 28,
        borderRadius: 8,
        borderWidth: 1,
        alignItems: 'center',
        justifyContent: 'center',
    },
    swatchMark: { width: 14, height: 14, borderRadius: 4 },
    chipLabel: { flex: 1, minWidth: 0, color: C.text, fontSize: 14, lineHeight: 18, fontFamily: 'Inter_600SemiBold' },
    chipLabelSelected: { fontFamily: 'Inter_700Bold' },
    section: { color: C.label, fontSize: 13, lineHeight: 18, fontFamily: 'Inter_500Medium', marginBottom: -8 },
});
