// components/SolonCharacterPicker.tsx
//
// "Who's talking?" — the Solon character picker, in two pieces:
//
//   • SolonCharacterStrip — a horizontal row of five cards (emoji avatar,
//     name, tagline). Pure presentation: the parent owns the value. Used
//     inline inside the Roast Me heat sheet (compact) and inside the sheet
//     below (full).
//   • SolonCharacterPickerSheet — the bottom sheet the chat header chip and
//     the Profile row open: title, subtitle, the strip, a spoken sample of the
//     selected character, and Done.
//
// Built on components/ScreenOverlay, NOT `<Modal transparent>`: a transparent
// RN Modal torn down across backgrounding can be orphaned as an invisible
// native window that eats every tap (the dashboard-freeze class documented in
// ScreenOverlay.tsx). Render the sheet as a direct child of the screen root.
//
// The visual idiom is lifted from components/RoastHeatSheet.tsx — same dark
// card (#0a0a0a on a 0.7 scrim, 20pt radius, 20pt padding) and the same
// Inter weights — so the two sheets read as one surface. There is deliberately
// no TextInput anywhere in this file, and no ancestor here toggles a shadow*
// style (an ancestor shadow toggle over a TextInput drops the iOS keyboard).
//
// Every visible string comes from lib/solonCharacter.ts and is rendered
// through components/Text, which source-keys it into the active language.

import React, { useCallback } from 'react';
import { ScrollView, StyleSheet, View } from 'react-native';
import {
    SOLON_CHARACTER_META,
    SOLON_CHARACTER_ORDER,
    SOLON_CHARACTER_PICKER_A11Y_DISMISS,
    SOLON_CHARACTER_PICKER_DONE,
    SOLON_CHARACTER_PICKER_SUBTITLE,
    SOLON_CHARACTER_PICKER_TITLE,
    type SolonCharacter,
} from '../lib/solonCharacter';
import { Pressable } from './Pressable';
import { ScreenOverlay, useScreenOverlaySafeInsets } from './ScreenOverlay';
import { Text } from './Text';
import { translateUiString } from '../lib/i18n/translationStore';

const ACCENT = '#F97316';
const CARD_RADIUS = 20;
const CARD_PAD = 20;

export interface SolonCharacterStripProps {
    value: SolonCharacter;
    onChange: (next: SolonCharacter) => void;
    /** Tighter card + no tagline — for the roast sheet, which is height-bound. */
    compact?: boolean;
}

/**
 * The five character cards, side by side. Horizontal scroller rather than a
 * wrapped grid: five cards never fit a 375pt phone at a readable size, and a
 * row that runs off the edge advertises that there are more.
 */
export function SolonCharacterStrip({
    value,
    onChange,
    compact = false,
}: SolonCharacterStripProps): React.JSX.Element {
    return (
        <ScrollView
            horizontal
            showsHorizontalScrollIndicator={false}
            // flexGrow, never flex — `flex: 1` on a contentContainer silently
            // kills scrolling on RN (tsc/jest stay green while it does).
            contentContainerStyle={styles.stripContent}
            accessibilityRole="radiogroup"
        >
            {SOLON_CHARACTER_ORDER.map((id) => {
                const meta = SOLON_CHARACTER_META[id];
                const selected = id === value;
                return (
                    <Pressable
                        key={id}
                        onPress={() => onChange(id)}
                        accessibilityRole="radio"
                        accessibilityState={{ selected }}
                        accessibilityLabel={translateUiString(meta.name)}
                        testID={`solon-character-card-${id}`}
                        style={[
                            styles.card,
                            compact ? styles.cardCompact : null,
                            selected ? styles.cardSelected : styles.cardMuted,
                        ]}
                    >
                        <Text
                            style={[styles.emoji, compact ? styles.emojiCompact : null]}
                            translate={false}
                        >
                            {meta.emoji}
                        </Text>
                        <Text
                            style={[styles.name, selected ? styles.nameSelected : null]}
                            numberOfLines={compact ? 2 : 1}
                        >
                            {meta.name}
                        </Text>
                        {compact ? null : (
                            <Text style={styles.tagline} numberOfLines={3}>
                                {meta.tagline}
                            </Text>
                        )}
                    </Pressable>
                );
            })}
        </ScrollView>
    );
}

export interface SolonCharacterPickerSheetProps {
    visible: boolean;
    value: SolonCharacter;
    onSelect: (next: SolonCharacter) => void;
    onDismiss: () => void;
}

export function SolonCharacterPickerSheet({
    visible,
    value,
    onSelect,
    onDismiss,
}: SolonCharacterPickerSheetProps): React.JSX.Element {
    const insets = useScreenOverlaySafeInsets();
    const sample = SOLON_CHARACTER_META[value].sample;

    const handleChange = useCallback(
        (next: SolonCharacter) => { onSelect(next); },
        [onSelect],
    );

    return (
        <ScreenOverlay
            visible={visible}
            onRequestClose={onDismiss}
            animationType="fade"
            style={styles.overlay}
            testID="solon-character-picker-sheet"
        >
            <Pressable
                style={styles.backdrop}
                onPress={onDismiss}
                accessibilityRole="button"
                accessibilityLabel={translateUiString(SOLON_CHARACTER_PICKER_A11Y_DISMISS)}
            />
            <View
                style={[styles.wrap, { paddingBottom: insets.bottom + 22 }]}
                pointerEvents="box-none"
            >
                <View style={styles.sheet}>
                    <Text style={styles.title}>{SOLON_CHARACTER_PICKER_TITLE}</Text>
                    <Text style={styles.subtitle}>{SOLON_CHARACTER_PICKER_SUBTITLE}</Text>

                    <View style={styles.stripWrap}>
                        <SolonCharacterStrip value={value} onChange={handleChange} />
                    </View>

                    {/* The sample is the point of the sheet: you hear the voice
                        before you commit to it. Keyed by value so a pick
                        visibly swaps the quote. */}
                    <View style={styles.quote}>
                        <Text style={styles.quoteText}>{sample}</Text>
                    </View>

                    <Pressable
                        onPress={onDismiss}
                        accessibilityRole="button"
                        accessibilityLabel={translateUiString(SOLON_CHARACTER_PICKER_DONE)}
                        testID="solon-character-picker-done"
                        style={styles.doneBtn}
                    >
                        <Text style={styles.doneText}>{SOLON_CHARACTER_PICKER_DONE}</Text>
                    </Pressable>
                </View>
            </View>
        </ScreenOverlay>
    );
}

const styles = StyleSheet.create({
    overlay: {
        justifyContent: 'flex-end',
    },
    backdrop: {
        ...StyleSheet.absoluteFillObject,
        backgroundColor: 'rgba(0,0,0,0.7)',
    },
    wrap: {
        flex: 1,
        justifyContent: 'flex-end',
        paddingHorizontal: 20,
    },
    sheet: {
        backgroundColor: '#0a0a0a',
        borderRadius: CARD_RADIUS,
        borderWidth: 1,
        borderColor: 'rgba(249,115,22,0.28)',
        paddingTop: CARD_PAD,
        paddingBottom: 18,
        overflow: 'hidden',
    },
    title: {
        paddingHorizontal: CARD_PAD,
        fontSize: 20,
        lineHeight: 26,
        color: '#F9FAFB',
        fontFamily: 'Inter_800ExtraBold',
    },
    subtitle: {
        paddingHorizontal: CARD_PAD,
        marginTop: 6,
        fontSize: 13,
        lineHeight: 19,
        color: '#9CA3AF',
        fontFamily: 'Inter_400Regular',
    },
    stripWrap: {
        marginTop: 16,
    },
    quote: {
        marginTop: 16,
        marginHorizontal: CARD_PAD,
        paddingVertical: 12,
        paddingHorizontal: 14,
        borderRadius: 14,
        borderLeftWidth: 3,
        borderLeftColor: ACCENT,
        backgroundColor: 'rgba(255,255,255,0.045)',
    },
    quoteText: {
        fontSize: 14,
        lineHeight: 21,
        color: '#E5E7EB',
        fontFamily: 'Inter_500Medium',
        fontStyle: 'italic',
    },
    doneBtn: {
        marginTop: 18,
        marginHorizontal: CARD_PAD,
        height: 52,
        borderRadius: 14,
        alignItems: 'center',
        justifyContent: 'center',
        backgroundColor: ACCENT,
    },
    doneText: {
        color: '#0B1220',
        fontSize: 16,
        letterSpacing: -0.1,
        fontFamily: 'Inter_700Bold',
    },

    // ── Strip ──
    stripContent: {
        flexGrow: 1,
        paddingHorizontal: CARD_PAD,
        gap: 10,
    },
    card: {
        width: 118,
        paddingVertical: 14,
        paddingHorizontal: 12,
        borderRadius: 16,
        borderWidth: 1,
        alignItems: 'center',
    },
    cardCompact: {
        width: 96,
        paddingVertical: 10,
        paddingHorizontal: 8,
    },
    cardSelected: {
        borderColor: ACCENT,
        backgroundColor: 'rgba(249,115,22,0.12)',
    },
    cardMuted: {
        borderColor: 'rgba(255,255,255,0.08)',
        backgroundColor: 'rgba(255,255,255,0.035)',
    },
    emoji: {
        fontSize: 34,
        lineHeight: 42,
    },
    emojiCompact: {
        fontSize: 26,
        lineHeight: 32,
    },
    name: {
        marginTop: 4,
        fontSize: 13,
        lineHeight: 18,
        textAlign: 'center',
        color: '#9CA3AF',
        fontFamily: 'Inter_700Bold',
    },
    nameSelected: {
        color: '#F9FAFB',
    },
    tagline: {
        marginTop: 4,
        fontSize: 11,
        lineHeight: 15,
        textAlign: 'center',
        color: '#6B7280',
        fontFamily: 'Inter_400Regular',
    },
});

export default SolonCharacterPickerSheet;
