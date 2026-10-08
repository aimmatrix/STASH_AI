// components/SolonCharacterPicker.tsx
//
// "Who's talking?" — the Solon character picker, in two pieces:
//
//   • SolonCharacterStrip — a horizontal row of five cards (emoji avatar,
//     name, tagline). Pure presentation: the parent owns the value. Used
//     inline inside the Roast Me heat sheet (compact) and inside the sheet
//     below (full).
//   • SolonCharacterPickerSheet — the bottom sheet the chat header chip and
//     the Profile row open: title, subtitle, a VERTICAL LIST of character
//     rows, a spoken sample of the selected character, and Done. Mounts that
//     pass `style` + `onStyleChange` (the Solon chat) also get their own
//     section at the top of the scroll content: a "Solon's style" heading and
//     a three-segment control (Gentle | Balanced | Roast me), one line under it
//     describing the SELECTED style (nothing for a legacy stored 'direct'), then
//     a divider before "Who's talking?"; without them it is hidden. Mounts that
//     pass `swearing` + `onSwearingChange` get a "Let Solon swear" switch in
//     that same section, whatever style is picked, with or without the style
//     control above it (lib/solonSwearing.ts): turning it on asks "Are you 18
//     or over?" first, and it only shows on a native build at or above
//     SOLON_SWEARING_MIN_NATIVE_VERSION.
//
// Built on components/ScreenOverlay, NOT `<Modal transparent>`: a transparent
// RN Modal torn down across backgrounding can be orphaned as an invisible
// native window that eats every tap (the dashboard-freeze class documented in
// ScreenOverlay.tsx). Render the sheet as a direct child of the screen root.
//
// Visuals follow the app's shared design tokens (constants/designTokens.ts):
// a `surface.card` sheet on a 0.55 scrim, `radius.panel` top corners, and the
// emerald `accent` ramp throughout — no bespoke colours. There is deliberately
// no TextInput anywhere in this file, and no ancestor here toggles a shadow*
// style (an ancestor shadow toggle over a TextInput drops the iOS keyboard).
//
// Every visible string comes from lib/solonCharacter.ts and is rendered
// through components/Text, which source-keys it into the active language.

import { Check } from 'lucide-react-native';
import React, { useCallback, useEffect, useRef } from 'react';
import { Alert, ScrollView, StyleSheet, Switch, View } from 'react-native';
import { accent, border, control, radius, surface, text } from '../constants/designTokens';
import { Analytics } from '../lib/analytics';
import {
    COACH_INTENSITY_LABEL,
    COACH_INTENSITY_META,
    COACH_INTENSITY_ORDER,
    COACH_STYLE_ROW_TITLE,
    type CoachIntensity,
    type CoachIntensityChoice,
} from '../lib/coachIntensity';
import {
    SOLON_CHARACTER_META,
    SOLON_CHARACTER_ORDER,
    SOLON_CHARACTER_PICKER_A11Y_DISMISS,
    SOLON_CHARACTER_DEFAULT_BADGE,
    SOLON_CHARACTER_PICKER_DONE,
    SOLON_CHARACTER_PICKER_SUBTITLE,
    SOLON_CHARACTER_PICKER_TITLE,
    type SolonCharacter,
    type SolonCharacterSource,
} from '../lib/solonCharacter';
import {
    readNativeAppVersion,
    SOLON_SWEAR_CONFIRM_BODY,
    SOLON_SWEAR_CONFIRM_NO,
    SOLON_SWEAR_CONFIRM_TITLE,
    SOLON_SWEAR_CONFIRM_YES,
    SOLON_SWEAR_ROW_LINE,
    SOLON_SWEAR_ROW_TITLE,
    solonSwearingAvailable,
} from '../lib/solonSwearing';
import { Pressable } from './Pressable';
import { ScreenOverlay, useScreenOverlaySafeInsets } from './ScreenOverlay';
import { Text } from './Text';
import { translateUiString } from '../lib/i18n/translationStore';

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
// Card + gap, mirroring styles.card / styles.cardCompact and stripContent.gap.
// Used to scroll the selected card into view on open; keep in sync with them.
const CARD_W = 118;
const CARD_W_COMPACT = 96;
const CARD_GAP = 10;
const STRIP_PAD_H = 20;

export function SolonCharacterStrip({
    value,
    onChange,
    compact = false,
}: SolonCharacterStripProps): React.JSX.Element {
    const scrollRef = useRef<ScrollView | null>(null);

    // Open scrolled to the character you already have. With six of them the
    // selected card is often off-screen at rest, so the strip looked like
    // nothing was chosen — which defeats the "Your default" badge entirely.
    useEffect(() => {
        const index = SOLON_CHARACTER_ORDER.indexOf(value);
        if (index <= 0) return;
        const step = (compact ? CARD_W_COMPACT : CARD_W) + CARD_GAP;
        // Land it a little in from the edge so the neighbouring card peeks and
        // the row still advertises that it scrolls.
        const x = Math.max(0, index * step - step / 2);
        const id = setTimeout(() => scrollRef.current?.scrollTo({ x, animated: false }), 0);
        return () => clearTimeout(id);
    }, [value, compact]);

    return (
        <ScrollView
            ref={scrollRef}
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
                        {!compact && selected ? (
                            <View style={styles.defaultBadge}>
                                <Text style={styles.defaultBadgeText}>{SOLON_CHARACTER_DEFAULT_BADGE}</Text>
                            </View>
                        ) : null}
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
    /**
     * Which entry point opened the sheet. Carried on the `opened` event so a
     * character nobody picks can be told apart from one nobody is shown.
     */
    source: SolonCharacterSource;
    onSelect: (next: SolonCharacter) => void;
    onDismiss: () => void;
    /**
     * Solon's style (profiles.coach_intensity). Pass BOTH `style` and
     * `onStyleChange` to show the Style control; omit them and it is hidden,
     * so other mounts keep working unchanged. `style` is the STORED value: a
     * legacy 'direct' ticks no segment, and any tap writes the tapped one.
     */
    style?: CoachIntensity;
    onStyleChange?: (level: CoachIntensityChoice) => void;
    /**
     * "Let Solon swear" (profiles.solon_swearing_confirmed_at). Pass BOTH
     * `swearing` and `onSwearingChange` to show the switch (it does not need
     * `style`). `swearing` is what Solon will actually do, so it must already
     * account for the style (hooks/useSolonSwearingSwitch.ts). `onSwearingChange(true)`
     * is called only after the user answered "Yes, I'm 18+".
     */
    swearing?: boolean;
    swearingSaving?: boolean;
    onSwearingChange?: (on: boolean) => void;
}

/** The off track every other Switch in the app uses (no designTokens match). */
const SWITCH_OFF_TRACK = '#374151';

/** Read once: the installed binary cannot change while the app runs. */
export const SWEARING_AVAILABLE = solonSwearingAvailable(readNativeAppVersion());

/** Turning it on asks first; turning it off never does. */
export function confirmSwearingThen(next: boolean, apply: (on: boolean) => void): void {
    if (!next) {
        apply(false);
        return;
    }
    Alert.alert(
        translateUiString(SOLON_SWEAR_CONFIRM_TITLE),
        translateUiString(SOLON_SWEAR_CONFIRM_BODY),
        [
            { text: translateUiString(SOLON_SWEAR_CONFIRM_NO), style: 'cancel' },
            { text: translateUiString(SOLON_SWEAR_CONFIRM_YES), onPress: () => apply(true) },
        ],
        { cancelable: true },
    );
}

/**
 * The "Let Solon swear" switch itself, shared by the sheet below and the Profile
 * row so the 18+ question is asked the same way everywhere. Turning it on asks
 * first (confirmSwearingThen); `onChange(true)` only follows "Yes, I'm 18+".
 */
export function SolonSwearSwitch({
    value,
    saving = false,
    onChange,
    testID = 'solon-swear-switch',
}: {
    value: boolean;
    saving?: boolean;
    onChange: (on: boolean) => void;
    testID?: string;
}): React.JSX.Element {
    return (
        <Switch
            value={value}
            disabled={saving}
            onValueChange={(next) => confirmSwearingThen(next, onChange)}
            accessibilityLabel={translateUiString(SOLON_SWEAR_ROW_TITLE)}
            accessibilityHint={translateUiString(SOLON_SWEAR_ROW_LINE)}
            trackColor={{ false: SWITCH_OFF_TRACK, true: accent.base }}
            ios_backgroundColor={SWITCH_OFF_TRACK}
            testID={testID}
        />
    );
}

export function SolonCharacterPickerSheet({
    visible,
    value,
    source,
    onSelect,
    onDismiss,
    style: styleLevel,
    onStyleChange,
    swearing,
    swearingSaving = false,
    onSwearingChange,
}: SolonCharacterPickerSheetProps): React.JSX.Element {
    const insets = useScreenOverlaySafeInsets();
    const sample = SOLON_CHARACTER_META[value].sample;

    // Exposure, fired here rather than at each mount point so a fourth screen
    // cannot ship without it. The sheet stays mounted behind `visible`, so
    // this is gated on the false→true edge: `wasVisible` keeps a re-render
    // that flips nothing (or a changed `source`) from counting as a re-open,
    // and `value` is read through a ref so picking inside the open sheet does
    // not re-fire it either.
    const valueRef = useRef(value);
    valueRef.current = value;
    const wasVisible = useRef(false);
    useEffect(() => {
        if (visible && !wasVisible.current) {
            try {
                Analytics.solonCharacterPickerOpened({ source, current: valueRef.current });
            } catch { /* best-effort */ }
        }
        wasVisible.current = visible;
    }, [visible, source]);

    const handleChange = useCallback(
        (next: SolonCharacter) => { onSelect(next); },
        [onSelect],
    );

    const showStyle = styleLevel !== undefined && !!onStyleChange;
    // Always shown (not only under Roast me): a switch you must first find a
    // different control to reveal is a switch nobody finds. Flipping it on
    // selects Roast me itself (hooks/useSolonSwearingSwitch.ts).
    const showSwear = SWEARING_AVAILABLE && swearing !== undefined && !!onSwearingChange;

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
                    <View style={styles.handleWrap}>
                        <View style={styles.handle} />
                    </View>

                    {/* Everything above Done scrolls. Six rows already overflow
                        a short phone; at an accessibility text size the title
                        and subtitle alone fill the sheet, so anything left
                        outside this ScrollView becomes unreachable. Done stays
                        pinned so the way out is always on screen. */}
                    <ScrollView
                        style={styles.scrollArea}
                        contentContainerStyle={styles.scrollContent}
                        showsVerticalScrollIndicator={false}
                        bounces={false}
                    >
                    {showStyle || showSwear ? (
                        <>
                        <View style={styles.styleBlock}>
                            {styleLevel !== undefined && onStyleChange ? (
                            <>
                            <Text style={styles.styleHeading} accessibilityRole="header">
                                {COACH_STYLE_ROW_TITLE}
                            </Text>
                            <View
                                style={styles.segments}
                                accessibilityRole="radiogroup"
                                accessibilityLabel={translateUiString(COACH_STYLE_ROW_TITLE)}
                            >
                                {COACH_INTENSITY_ORDER.map((level) => {
                                    const selected = level === styleLevel;
                                    return (
                                        <Pressable
                                            key={level}
                                            onPress={() => onStyleChange(level)}
                                            accessibilityRole="radio"
                                            accessibilityState={{ selected }}
                                            accessibilityLabel={translateUiString(COACH_INTENSITY_LABEL[level])}
                                            testID={`solon-style-segment-${level}`}
                                            style={[
                                                styles.segment,
                                                selected ? styles.segmentSelected : styles.segmentMuted,
                                            ]}
                                        >
                                            <Text
                                                style={[styles.segmentText, selected ? styles.segmentTextSelected : null]}
                                            >
                                                {COACH_INTENSITY_LABEL[level]}
                                                {level === 'roast' ? (
                                                    <Text translate={false}>{` ${COACH_INTENSITY_META.roast.emoji}`}</Text>
                                                ) : null}
                                            </Text>
                                        </Pressable>
                                    );
                                })}
                            </View>
                            {/* What the picked style means, in words: the label alone ("Roast me") does not say Solon will insult
                                you, and in ar / tr it reads "criticise me". Nothing for a legacy stored 'direct' (no segment ticked). */}
                            {styleLevel !== 'direct' ? (
                                <Text style={styles.styleDescription} testID="solon-style-description">
                                    {COACH_INTENSITY_META[styleLevel].line}
                                </Text>
                            ) : null}
                            </>
                            ) : null}
                            {showSwear && swearing !== undefined && onSwearingChange ? (
                                <View style={styles.swearRow} testID="solon-swear-row">
                                    <View style={styles.swearText}>
                                        <Text style={styles.swearTitle}>{SOLON_SWEAR_ROW_TITLE}</Text>
                                        <Text style={styles.styleDescription}>{SOLON_SWEAR_ROW_LINE}</Text>
                                    </View>
                                    <SolonSwearSwitch
                                        value={swearing}
                                        saving={swearingSaving}
                                        onChange={onSwearingChange}
                                    />
                                </View>
                            ) : null}
                        </View>
                        <View style={styles.styleDivider} testID="solon-style-divider" />
                        </>
                    ) : null}

                    <View style={styles.titleBlock}>
                        <Text style={styles.title}>{SOLON_CHARACTER_PICKER_TITLE}</Text>
                        <Text style={styles.subtitle}>{SOLON_CHARACTER_PICKER_SUBTITLE}</Text>
                    </View>

                    <View style={styles.rowsList}>
                        {SOLON_CHARACTER_ORDER.map((id, index) => {
                            const meta = SOLON_CHARACTER_META[id];
                            const selected = id === value;
                            const isLast = index === SOLON_CHARACTER_ORDER.length - 1;
                            return (
                                <Pressable
                                    key={id}
                                    onPress={() => handleChange(id)}
                                    accessibilityRole="radio"
                                    accessibilityState={{ selected }}
                                    accessibilityLabel={translateUiString(meta.name)}
                                    testID={`solon-character-card-${id}`}
                                    style={[styles.row, isLast ? null : styles.rowDivider]}
                                >
                                    <View style={[styles.avatar, selected ? styles.avatarSelected : null]}>
                                        <Text style={styles.avatarEmoji} translate={false}>
                                            {meta.emoji}
                                        </Text>
                                    </View>
                                    <View style={styles.rowBody}>
                                        <Text style={styles.rowName} numberOfLines={1}>
                                            {meta.name}
                                        </Text>
                                        <Text style={styles.rowTagline} numberOfLines={2}>
                                            {meta.tagline}
                                        </Text>
                                    </View>
                                    <View
                                        style={[
                                            styles.indicator,
                                            selected ? styles.indicatorSelected : styles.indicatorMuted,
                                        ]}
                                    >
                                        {selected ? (
                                            <Check size={14} color={accent.onAccent} strokeWidth={3} />
                                        ) : null}
                                    </View>
                                </Pressable>
                            );
                        })}
                    </View>

                    {/* The sample is the point of the sheet: you hear the voice
                        before you commit to it. Keyed by value so a pick
                        visibly swaps the quote. */}
                    <View style={styles.quote}>
                        <Text style={styles.quoteText}>{sample}</Text>
                    </View>
                    </ScrollView>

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

/**
 * The mockup's grab-handle / unselected-indicator wash: a 0.25-alpha slate that
 * sits between `border.hairline` (0.10) and solid, with no designTokens match.
 * Declared once so the handle and the row indicators cannot drift apart.
 */
const SLATE_25 = 'rgba(148,163,184,0.25)';

const styles = StyleSheet.create({
    overlay: {
        justifyContent: 'flex-end',
    },
    backdrop: {
        ...StyleSheet.absoluteFillObject,
        backgroundColor: 'rgba(0,0,0,0.55)',
    },
    wrap: {
        flex: 1,
        justifyContent: 'flex-end',
    },
    sheet: {
        backgroundColor: surface.card,
        borderTopLeftRadius: radius.panel,
        borderTopRightRadius: radius.panel,
        paddingTop: 12,
        paddingHorizontal: 20,
        paddingBottom: 34,
        gap: 18,
        overflow: 'hidden',
        // Leaves a strip of backdrop so it still reads as a sheet you can tap
        // out of, while being tall enough that all six rows fit without
        // scrolling on a full-size phone. Shorter screens scroll.
        maxHeight: '93%',
    },
    scrollArea: {
        flexGrow: 0,
        flexShrink: 1,
    },
    scrollContent: {
        gap: 18,
    },
    handleWrap: {
        alignItems: 'center',
    },
    handle: {
        width: 36,
        height: 4,
        borderRadius: 2,
        backgroundColor: SLATE_25,
    },
    styleBlock: {
        gap: 10,
    },
    // A small section heading, quieter than the sheet title below it.
    styleHeading: {
        fontSize: 15,
        lineHeight: 20,
        color: text.primary,
        fontFamily: 'Inter_700Bold',
    },
    // One line under the segments: the selected style's description (COACH_INTENSITY_META[style].line).
    styleDescription: {
        fontSize: 13,
        lineHeight: 19,
        color: text.secondary,
        fontFamily: 'Inter_400Regular',
    },
    // Closes the style section before "Who's talking?". Sits in scrollContent's
    // 18pt gap, so it has 18pt of space above and below.
    // "Let Solon swear": the title and its one line on the left, the switch on the right.
    swearRow: {
        flexDirection: 'row',
        alignItems: 'center',
        gap: 12,
        paddingTop: 2,
    },
    swearText: {
        flex: 1,
        gap: 2,
    },
    swearTitle: {
        fontSize: 15,
        lineHeight: 20,
        color: text.primary,
        fontFamily: 'Inter_600SemiBold',
    },
    styleDivider: {
        height: 1,
        backgroundColor: border.divider,
    },
    segments: {
        flexDirection: 'row',
        gap: 8,
    },
    segment: {
        flex: 1,
        minHeight: 44,
        paddingVertical: 8,
        paddingHorizontal: 6,
        borderRadius: radius.control,
        borderWidth: 1,
        alignItems: 'center',
        justifyContent: 'center',
    },
    segmentSelected: {
        borderColor: accent.base,
        backgroundColor: accent.washStrong,
    },
    segmentMuted: {
        borderColor: border.hairline,
        backgroundColor: surface.subtle,
    },
    segmentText: {
        fontSize: 13,
        lineHeight: 18,
        textAlign: 'center',
        color: text.secondary,
        fontFamily: 'Inter_600SemiBold',
    },
    segmentTextSelected: {
        color: text.primary,
    },
    titleBlock: {
        gap: 4,
    },
    title: {
        fontSize: 20,
        lineHeight: 26,
        letterSpacing: -0.3,
        color: text.primary,
        fontFamily: 'Inter_800ExtraBold',
    },
    subtitle: {
        fontSize: 13,
        lineHeight: 19,
        color: text.secondary,
        fontFamily: 'Inter_400Regular',
    },
    rowsList: {
        flexDirection: 'column',
    },
    row: {
        minHeight: 60,
        flexDirection: 'row',
        alignItems: 'center',
        gap: 14,
        paddingVertical: 8,
    },
    rowDivider: {
        borderBottomWidth: 1,
        borderBottomColor: border.divider,
    },
    avatar: {
        width: 44,
        height: 44,
        borderRadius: 22,
        alignItems: 'center',
        justifyContent: 'center',
        backgroundColor: surface.subtle,
    },
    avatarSelected: {
        backgroundColor: accent.washStrong,
    },
    avatarEmoji: {
        fontSize: 22,
    },
    rowBody: {
        flex: 1,
        gap: 1,
    },
    rowName: {
        fontSize: 15,
        lineHeight: 20,
        color: text.primary,
        fontFamily: 'Inter_600SemiBold',
    },
    rowTagline: {
        fontSize: 13,
        lineHeight: 18,
        color: text.secondary,
        fontFamily: 'Inter_400Regular',
    },
    indicator: {
        width: 22,
        height: 22,
        borderRadius: 11,
        alignItems: 'center',
        justifyContent: 'center',
    },
    indicatorMuted: {
        borderWidth: 1.5,
        // Same non-token slate wash as `handle` above.
        borderColor: SLATE_25,
    },
    indicatorSelected: {
        backgroundColor: accent.base,
    },
    quote: {
        borderRadius: radius.control,
        backgroundColor: surface.subtle,
        paddingVertical: 12,
        paddingHorizontal: 14,
    },
    quoteText: {
        fontSize: 14,
        lineHeight: 21,
        fontStyle: 'italic',
        // Brighter than text.secondary (per the mockup's quote copy), short of
        // full text.primary — text.day is the app's existing "brighter grey".
        color: text.day,
        fontFamily: 'Inter_400Regular',
    },
    doneBtn: {
        height: control.height,
        borderRadius: radius.control,
        alignItems: 'center',
        justifyContent: 'center',
        backgroundColor: accent.base,
    },
    doneText: {
        fontSize: 16,
        lineHeight: 22,
        color: accent.onAccent,
        fontFamily: 'Inter_700Bold',
    },

    // ── Strip ──
    stripContent: {
        flexGrow: 1,
        paddingHorizontal: STRIP_PAD_H,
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
        borderColor: accent.base,
        backgroundColor: accent.washStrong,
    },
    cardMuted: {
        borderColor: border.hairline,
        backgroundColor: surface.subtle,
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
        color: text.weekday,
        fontFamily: 'Inter_700Bold',
    },
    nameSelected: {
        color: text.primary,
    },
    tagline: {
        marginTop: 4,
        fontSize: 11,
        lineHeight: 15,
        textAlign: 'center',
        color: text.secondary,
        fontFamily: 'Inter_400Regular',
    },
    defaultBadge: {
        marginTop: 6,
        paddingHorizontal: 8,
        paddingVertical: 3,
        borderRadius: 999,
        backgroundColor: accent.washStrong,
    },
    defaultBadgeText: {
        fontSize: 10.5,
        letterSpacing: 0.3,
        color: accent.light,
        fontFamily: 'Inter_600SemiBold',
    },
});

export default SolonCharacterPickerSheet;
