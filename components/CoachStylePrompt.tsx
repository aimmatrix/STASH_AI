/**
 * components/CoachStylePrompt.tsx
 *
 * "How should Solon talk to you?" — the one picker for Solon's style
 * (Gentle / Balanced / Roast me, stored as profiles.coach_intensity).
 *
 *   mode="prompt"  the one-time dashboard card: a quiet "Not now" link and a
 *                  close X. Everyone sees it once (seen-key v2, see
 *                  lib/coachIntensity.ts).
 *   mode="picker"  opened from Profile → Solon's style: close X only.
 *
 * Three card rows, each a radio (emoji, name, one line). One tap on a row
 * saves that style and the parent closes the card; the tapped row shows a
 * spinner while it saves and every row is disabled meanwhile. The parent owns
 * the write (hooks/useCoachIntensity) — this is presentation only.
 *
 * `value` is the STORED style. A legacy stored 'direct' (old builds) is none of
 * the three rows, so nothing is ticked; every tap then writes its own choice.
 *
 * In-tree ScreenOverlay, not a native Modal — see components/ScreenOverlay.tsx
 * (dashboard freeze class). No TextInput here, and nothing toggles a shadow*
 * style on an ancestor (that blurs an iOS TextInput). The copy scrolls at
 * large text sizes, with the close link pinned; the scroll content uses
 * flexGrow, never `flex: 1`, which silently kills scrolling on RN.
 * Every string is an English source key rendered through components/Text /
 * translateUiString; translations live in constants/i18n/supplementalStrings.ts,
 * pinned by coachIntensityI18n.test. Emoji are data: translate={false}.
 */
import { Check, X } from 'lucide-react-native';
import { ActivityIndicator, ScrollView, StyleSheet, View } from 'react-native';
import { accent, border, radius, surface, text } from '../constants/designTokens';
import {
    COACH_INTENSITY_META,
    COACH_INTENSITY_ORDER,
    COACH_PROMPT_BODY,
    COACH_PROMPT_DISMISS_A11Y,
    COACH_PROMPT_FOOTNOTE,
    COACH_PROMPT_NOT_NOW,
    COACH_PROMPT_TITLE,
    type CoachIntensity,
    type CoachIntensityChoice,
} from '../lib/coachIntensity';
import { translateUiString } from '../lib/i18n/translationStore';
import { Pressable } from './Pressable';
import { ScreenOverlay } from './ScreenOverlay';
import { Text } from './Text';

interface Props {
    visible: boolean;
    /** The style stored right now; its row shows the check (none for legacy 'direct'). */
    value: CoachIntensity;
    /** Which style is being written right now (rows lock while this is set). */
    saving: CoachIntensityChoice | null;
    onChoose: (level: CoachIntensityChoice) => void;
    onDismiss: () => void;
    mode: 'prompt' | 'picker';
}

/** Unselected radio ring: the picker sheet's 0.25-alpha slate, no designTokens match. */
const SLATE_25 = 'rgba(148,163,184,0.25)';

export function CoachStylePrompt({ visible, value, saving, onChoose, onDismiss, mode }: Props) {
    const locked = saving !== null;
    return (
        <ScreenOverlay
            visible={visible}
            animationType="fade"
            onRequestClose={onDismiss}
            testID="coach-style-prompt"
        >
            <View style={styles.backdrop}>
                <View style={styles.card}>
                    <Pressable
                        style={styles.close}
                        onPress={onDismiss}
                        accessibilityRole="button"
                        accessibilityLabel={translateUiString(COACH_PROMPT_DISMISS_A11Y)}
                        testID="coach-style-close"
                        hitSlop={10}
                    >
                        <X size={18} color={text.muted} />
                    </Pressable>

                    <ScrollView
                        style={styles.scrollArea}
                        contentContainerStyle={styles.scrollContent}
                        showsVerticalScrollIndicator={false}
                        bounces={false}
                    >
                        <View style={styles.titleBlock}>
                            <Text style={styles.title}>{COACH_PROMPT_TITLE}</Text>
                            <Text style={styles.body}>{COACH_PROMPT_BODY}</Text>
                        </View>

                        <View style={styles.rows} accessibilityRole="radiogroup">
                            {COACH_INTENSITY_ORDER.map((level) => {
                                const meta = COACH_INTENSITY_META[level];
                                const selected = level === value;
                                const busy = saving === level;
                                return (
                                    <Pressable
                                        key={level}
                                        style={({ pressed }) => [
                                            styles.row,
                                            selected ? styles.rowSelected : null,
                                            pressed ? styles.rowPressed : null,
                                        ]}
                                        onPress={() => onChoose(level)}
                                        disabled={locked}
                                        accessibilityRole="radio"
                                        accessibilityLabel={`${translateUiString(meta.name)}. ${translateUiString(meta.line)}`}
                                        accessibilityState={{ selected, disabled: locked, busy }}
                                        testID={`coach-style-row-${level}`}
                                    >
                                        <View style={[styles.avatar, selected ? styles.avatarSelected : null]}>
                                            <Text style={styles.avatarEmoji} translate={false}>
                                                {meta.emoji}
                                            </Text>
                                        </View>
                                        <View style={styles.rowBody}>
                                            <Text style={styles.rowName}>{meta.name}</Text>
                                            <Text style={styles.rowLine}>{meta.line}</Text>
                                        </View>
                                        <View
                                            style={[
                                                styles.indicator,
                                                selected ? styles.indicatorSelected : styles.indicatorMuted,
                                            ]}
                                        >
                                            {busy ? (
                                                <ActivityIndicator size="small" color={selected ? accent.onAccent : accent.light} />
                                            ) : selected ? (
                                                <Check size={14} color={accent.onAccent} strokeWidth={3} />
                                            ) : null}
                                        </View>
                                    </Pressable>
                                );
                            })}
                        </View>

                        <Text style={styles.footnote}>{COACH_PROMPT_FOOTNOTE}</Text>
                    </ScrollView>

                    {mode === 'prompt' ? (
                        <Pressable
                            style={styles.notNow}
                            onPress={onDismiss}
                            disabled={locked}
                            accessibilityRole="button"
                            accessibilityLabel={translateUiString(COACH_PROMPT_NOT_NOW)}
                            accessibilityState={{ disabled: locked }}
                            testID="coach-style-not-now"
                        >
                            <Text style={styles.notNowText}>{COACH_PROMPT_NOT_NOW}</Text>
                        </Pressable>
                    ) : null}
                </View>
            </View>
        </ScreenOverlay>
    );
}

const styles = StyleSheet.create({
    backdrop: {
        flex: 1,
        backgroundColor: 'rgba(0,0,0,0.6)',
        justifyContent: 'center',
        alignItems: 'center',
        padding: 24,
    },
    card: {
        width: '100%',
        maxWidth: 400,
        // Leaves the backdrop padding as a margin so the card can shrink and
        // scroll on a short phone or at accessibility text sizes.
        maxHeight: '100%',
        backgroundColor: surface.card,
        borderRadius: radius.panel,
        borderWidth: 1,
        borderColor: border.hairline,
        paddingTop: 22,
        paddingHorizontal: 20,
        paddingBottom: 12,
        overflow: 'hidden',
    },
    close: {
        position: 'absolute',
        top: 10,
        right: 10,
        zIndex: 1,
        padding: 6,
    },
    scrollArea: {
        flexGrow: 0,
        flexShrink: 1,
    },
    scrollContent: {
        gap: 16,
        paddingBottom: 4,
    },
    titleBlock: {
        gap: 6,
        // Clear of the close X in the corner.
        paddingRight: 28,
    },
    title: {
        fontSize: 20,
        lineHeight: 26,
        letterSpacing: -0.3,
        color: text.primary,
        fontFamily: 'Inter_800ExtraBold',
    },
    body: {
        fontSize: 14,
        lineHeight: 20,
        color: text.secondary,
        fontFamily: 'Inter_400Regular',
    },
    rows: {
        gap: 8,
    },
    row: {
        minHeight: 64,
        flexDirection: 'row',
        alignItems: 'center',
        gap: 12,
        paddingVertical: 10,
        paddingHorizontal: 12,
        borderRadius: radius.control,
        borderWidth: 1,
        borderColor: border.hairline,
        backgroundColor: surface.subtle,
    },
    rowSelected: {
        borderColor: accent.base,
        backgroundColor: accent.washStrong,
    },
    rowPressed: {
        borderColor: accent.base,
    },
    avatar: {
        width: 40,
        height: 40,
        borderRadius: 20,
        alignItems: 'center',
        justifyContent: 'center',
        backgroundColor: surface.subtle,
    },
    avatarSelected: {
        backgroundColor: accent.washStrong,
    },
    avatarEmoji: {
        fontSize: 20,
    },
    rowBody: {
        flex: 1,
        gap: 1,
    },
    rowName: {
        fontSize: 15,
        lineHeight: 20,
        color: text.primary,
        fontFamily: 'Inter_700Bold',
    },
    rowLine: {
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
        borderColor: SLATE_25,
    },
    indicatorSelected: {
        backgroundColor: accent.base,
    },
    footnote: {
        fontSize: 12,
        lineHeight: 17,
        color: text.muted,
        fontFamily: 'Inter_400Regular',
    },
    notNow: {
        paddingVertical: 12,
        alignItems: 'center',
    },
    notNowText: {
        fontSize: 14,
        color: text.secondary,
        fontFamily: 'Inter_600SemiBold',
    },
});
