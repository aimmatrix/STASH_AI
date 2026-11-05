import React, { useEffect, useState } from 'react';
import { Image, ScrollView, StyleSheet, useWindowDimensions, View } from 'react-native';
import { accent, border, surface, text } from '../constants/designTokens';
import { useAuth } from '../context/AuthContext';
import { fillTokens, translateUiString } from '../lib/i18n/translationStore';
import { catchUpPilotOn } from '../lib/catchUpPilotFlag';
import { DEFAULT_REMINDER, loadLoggingReminder, reminderWords } from '../lib/loggingReminder';
import { Pressable } from './Pressable';
import { ScreenOverlay, useScreenOverlaySafeInsets } from './ScreenOverlay';
import { Text } from './Text';

type ReminderTime = { hour: number; minute: number };

interface Props {
    visible: boolean;
    /** Gets the time the sheet showed, so the reminder is set for exactly that. */
    onEnable: (time: ReminderTime) => void;
    onDismiss: () => void;
}

/** Scrim over the screen; tapping it dismisses. */
const SCRIM = 'rgba(3,7,14,0.72)';
/** From this text scale the sheet is taller than a phone screen, so its content scrolls. */
export const LARGE_TEXT_SCALE = 1.5;

/** Body copy on the sheet and the preview's message line. */
const SOFT_TEXT = '#aab6c7';
const PREVIEW_BG = 'rgba(148,163,184,0.09)';
const PREVIEW_BORDER = 'rgba(148,163,184,0.12)';

/** The reminder's time as the phone shows times (12h or 24h follows the locale). */
export function formatReminderTime(hour: number, minute: number): string {
    return new Date(2000, 0, 1, hour, minute).toLocaleTimeString([], { hour: 'numeric', minute: '2-digit' });
}

/**
 * The sheet's content. Scrolling (large text) uses flexShrink on the ScrollView so it is
 * bounded by the sheet, never flex:1 on its content container (that kills scrolling).
 */
function Body({ scrolls, style, children }: { scrolls: boolean; style: React.ComponentProps<typeof View>['style']; children: React.ReactNode }) {
    if (!scrolls) return <View style={style}>{children}</View>;
    return (
        <ScrollView
            testID="notif-prompt-scroll"
            style={styles.scroll}
            contentContainerStyle={style}
            bounces={false}
            showsVerticalScrollIndicator
        >
            {children}
        </ScrollView>
    );
}

/**
 * Contextual pre-prompt shown BEFORE the OS notification permission dialog.
 *
 * A bottom sheet: a preview of the one evening reminder (its words come from
 * the reminder itself, so it cannot drift from what fires), then one button
 * that names the time. Only "Remind me at …" calls
 * `requestPermissionsInteractively()` (in the caller); iOS refusals are
 * permanent, so we never fire the OS prompt blind. The callers also store the
 * reminder once permission is granted (enableReminderFromPrompt), so the button
 * keeps its promise.
 */
export function NotificationPrePrompt({ visible, onEnable, onDismiss }: Props) {
    const { user } = useAuth();
    const userId = user?.id;
    const insets = useScreenOverlaySafeInsets();
    const largeText = useWindowDimensions().fontScale >= LARGE_TEXT_SCALE;
    const [time, setTime] = useState<ReminderTime>({ ...DEFAULT_REMINDER });
    // The user id whose stored time has been read (null while it is loading).
    const [readFor, setReadFor] = useState<string | null>(null);
    // No account means nothing to read. A read that fails still resolves, to the default.
    const ready = !userId || readFor === userId;

    // Keyed on the id, never the user object: it is re-issued on token refresh.
    useEffect(() => {
        if (!visible) { setReadFor(null); return; }
        if (!userId) return;
        let active = true;
        setReadFor(null);
        loadLoggingReminder(userId)
            .then(stored => (stored ? { hour: stored.hour, minute: stored.minute } : { ...DEFAULT_REMINDER }))
            .catch(() => ({ ...DEFAULT_REMINDER }))
            .then(value => { if (active) setTime(value); })
            .finally(() => { if (active) setReadFor(userId); });
        return () => { active = false; };
    }, [visible, userId]);

    const timeLabel = formatReminderTime(time.hour, time.minute);
    const words = reminderWords();
    const enableLabel = fillTokens(translateUiString('Remind me at {0}'), { '{0}': timeLabel });

    return (
        // In-tree overlay, not a native Modal — see components/ScreenOverlay.tsx (dashboard freeze class).
        <ScreenOverlay visible={visible} animationType="slide" onRequestClose={onDismiss}>
            <View style={[styles.backdrop, { paddingTop: insets.top }]}>
                <Pressable
                    ph-label="notif-prompt.dismiss"
                    style={StyleSheet.absoluteFill}
                    onPress={onDismiss}
                    // Not a screen-reader stop: "Not now" below does the same, and
                    // accessibility-escape reaches onDismiss through ScreenOverlay.
                    accessible={false}
                />

                <View style={styles.sheet}>
                    {/* At large text the content and both buttons scroll together inside the bounded sheet;
                        below that the layout is a plain View, unchanged. */}
                    <Body
                        scrolls={largeText}
                        style={[styles.sheetContent, { paddingBottom: 34 + insets.bottom }]}
                    >
                        <View style={styles.preview}>
                            <Image
                                source={require('../assets/images/icon.png')}
                                style={styles.appIcon}
                                accessibilityIgnoresInvertColors
                            />
                            <View style={styles.previewText}>
                                <View style={styles.previewTop}>
                                    <Text style={styles.previewApp} translate={false}>STASH</Text>
                                    <Text style={styles.previewTime} translate={false}>{timeLabel}</Text>
                                </View>
                                <Text style={styles.previewTitle} translate={false}>{words.title}</Text>
                                <Text style={styles.previewBody} translate={false}>{words.body}</Text>
                            </View>
                        </View>

                        <View style={styles.copy}>
                            <Text style={styles.heading}>One nudge each evening</Text>
                            {catchUpPilotOn() ? (
                                // Catch-up pilot: the reminder asks about spending, so the line says that (flag off: the text below).
                                <Text style={styles.body} translate={false}>
                                    {translateUiString('Helps you add what you spent. We’ll also tell you before a bill or subscription charges.')}
                                </Text>
                            ) : (
                                <Text style={styles.body}>
                                    Keeps your safe-to-spend right. We’ll also tell you before a bill or subscription charges.
                                </Text>
                            )}
                        </View>

                        <View style={styles.actions}>
                            <Pressable
                                ph-label="notif-prompt.enable"
                                style={[styles.primaryBtn, !ready && styles.primaryBtnWaiting]}
                                onPress={() => onEnable(time)}
                                disabled={!ready}
                                accessibilityRole="button"
                                accessibilityLabel={enableLabel}
                                accessibilityState={{ disabled: !ready }}
                            >
                                <Text style={styles.primaryBtnText} translate={false}>{enableLabel}</Text>
                            </Pressable>

                            <Pressable
                                ph-label="notif-prompt.skip"
                                style={styles.secondaryBtn}
                                onPress={onDismiss}
                                accessibilityRole="button"
                            >
                                <Text style={styles.secondaryBtnText}>Not now</Text>
                            </Pressable>
                        </View>
                    </Body>
                </View>
            </View>
        </ScreenOverlay>
    );
}

const styles = StyleSheet.create({
    backdrop: {
        flex: 1,
        backgroundColor: SCRIM,
        justifyContent: 'flex-end',
    },
    sheet: {
        backgroundColor: surface.card,
        borderTopWidth: 1,
        borderTopColor: border.hairline,
        borderTopLeftRadius: 28,
        borderTopRightRadius: 28,
        maxHeight: '100%',
    },
    // flexShrink lets the ScrollView give way to the sheet's maxHeight (RN's default is 0, which let the content overflow off-screen).
    scroll: {
        flexGrow: 0,
        flexShrink: 1,
    },
    sheetContent: {
        paddingHorizontal: 24,
        paddingTop: 20,
        gap: 24,
    },
    preview: {
        flexDirection: 'row',
        gap: 12,
        padding: 14,
        borderRadius: 20,
        backgroundColor: PREVIEW_BG,
        borderWidth: 1,
        borderColor: PREVIEW_BORDER,
    },
    appIcon: {
        width: 38,
        height: 38,
        borderRadius: 9,
        backgroundColor: accent.base,
    },
    previewText: {
        flex: 1,
        gap: 2,
    },
    previewTop: {
        flexDirection: 'row',
        alignItems: 'center',
        justifyContent: 'space-between',
    },
    previewApp: {
        fontSize: 12,
        fontWeight: '600',
        letterSpacing: 0.5,
        color: text.secondary,
    },
    previewTime: {
        fontSize: 12,
        color: text.secondary,
    },
    previewTitle: {
        fontSize: 15,
        fontWeight: '600',
        color: text.primary,
    },
    previewBody: {
        fontSize: 14,
        color: SOFT_TEXT,
    },
    copy: {
        gap: 8,
    },
    heading: {
        fontSize: 24,
        lineHeight: 30,
        fontWeight: '700',
        fontFamily: 'Inter_700Bold',
        color: text.bright,
    },
    body: {
        fontSize: 15,
        lineHeight: 22,
        color: SOFT_TEXT,
    },
    actions: {
        gap: 4,
    },
    primaryBtn: {
        minHeight: 54,
        paddingVertical: 12,
        paddingHorizontal: 16,
        borderRadius: 16,
        backgroundColor: accent.base,
        alignItems: 'center',
        justifyContent: 'center',
    },
    // Only while the stored time loads (an AsyncStorage read): the label must be final before it can be tapped.
    primaryBtnWaiting: {
        opacity: 0.6,
    },
    primaryBtnText: {
        color: accent.onAccent,
        fontSize: 16,
        fontWeight: '700',
        textAlign: 'center',
    },
    secondaryBtn: {
        minHeight: 44,
        paddingVertical: 8,
        alignItems: 'center',
        justifyContent: 'center',
    },
    secondaryBtnText: {
        color: text.secondary,
        fontSize: 15,
        fontWeight: '500',
        textAlign: 'center',
    },
});
