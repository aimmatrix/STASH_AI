// components/HomeWidgetNudge.tsx
//
// "Put today's number on your Home Screen" — the dashboard's pointer to the
// iOS widget extension (targets/widget/index.swift, fed by lib/widgetSnapshot.ts).
// A widget is the cheapest daily re-engagement we have: the safe-to-spend
// figure shows up without opening the app, and tapping it deep-links back in.
// iOS gives an app no way to add a widget for the user, and this repo has no
// JS bridge to WidgetCenter.getCurrentConfigurations (which could tell us one
// exists — a cheap follow-up that would let the nudge self-suppress), so this
// is a one-line nudge that opens a three-step how-to sheet.
//
// Self-gating:
//   · iOS 17+ only — the widget extension's deploymentTarget; on iOS 16 the
//     gallery has nothing to find, so the nudge would be a dead end.
//   · one-time dismissal (X) persisted in AsyncStorage. Opening the sheet
//     does NOT dismiss it: the user still has to go and add the widget, so the
//     pointer stays until they say they're done with it.
//   · renders nothing until the dismissal flag has been read — a card that
//     flashes in and disappears reads as a bug.
//
// Shares the surface/border language of the runway card directly above it
// (components/RunwayWidget.tsx) so the two read as one stack.

import AsyncStorage from '@react-native-async-storage/async-storage';
import * as Haptics from 'expo-haptics';
import { ChevronRight, LayoutGrid, X } from 'lucide-react-native';
import React, { useCallback, useEffect, useState } from 'react';
import { Modal, Platform, ScrollView, StyleSheet, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import Svg, { Circle } from 'react-native-svg';
import { Pressable } from './Pressable';
import { Text } from './Text';
import { track } from '../lib/analytics';
import { translateUiString } from '../lib/i18n/translationStore';

export const HOME_WIDGET_NUDGE_DISMISSED_KEY = '@stashai:home_widget_nudge_dismissed';

const COLORS = {
    surface: '#111827',
    surfaceAlt: '#1F2937',
    border: 'rgba(16,185,129,0.22)',
    text: '#F9FAFB',
    textMuted: '#9CA3AF',
    textDim: '#6B7280',
    emerald: '#10B981',
    emeraldSoft: 'rgba(16,185,129,0.15)',
    backdrop: 'rgba(0,0,0,0.6)',
};

/** iOS 17 is the widget extension's floor (targets/widget/expo-target.config.js). */
export function homeWidgetNudgeSupported(
    platform: string = Platform.OS,
    version: string | number | undefined = Platform.Version,
): boolean {
    if (platform !== 'ios') return false;
    const major = parseInt(String(version ?? ''), 10);
    return Number.isFinite(major) && major >= 17;
}

// ─── Mock widget tile ────────────────────────────────────────────────────────
// A faithful miniature of the small widget ("Direction A — the ring is the
// widget"): dark tile, emerald ring draining clockwise from twelve, the
// number inside. Static illustration — no live data on purpose, so the sheet
// never contradicts the hero above it.
const TILE = 92;
const TILE_RING = 64;
const TILE_STROKE = 6;
const TILE_R = (TILE_RING - TILE_STROKE) / 2;
const TILE_C = 2 * Math.PI * TILE_R;
const TILE_FILL = 0.68;

function WidgetTile() {
    return (
        <View style={styles.tile} accessible={false} importantForAccessibility="no-hide-descendants">
            <View style={styles.tileRing}>
                <Svg width={TILE_RING} height={TILE_RING} viewBox={`0 0 ${TILE_RING} ${TILE_RING}`} style={styles.tileSvg}>
                    <Circle cx={TILE_RING / 2} cy={TILE_RING / 2} r={TILE_R} stroke={COLORS.surfaceAlt} strokeWidth={TILE_STROKE} fill="none" />
                    <Circle
                        cx={TILE_RING / 2}
                        cy={TILE_RING / 2}
                        r={TILE_R}
                        stroke={COLORS.emerald}
                        strokeWidth={TILE_STROKE}
                        strokeLinecap="round"
                        fill="none"
                        strokeDasharray={`${TILE_C}`}
                        strokeDashoffset={TILE_C * (1 - TILE_FILL)}
                    />
                </Svg>
                <View style={styles.tileCenter}>
                    <Text translate={false} style={styles.tileNumber}>38</Text>
                    <Text translate={false} style={styles.tileCaption}>SAFE</Text>
                </View>
            </View>
        </View>
    );
}

// ─── How-to sheet ────────────────────────────────────────────────────────────
const STEPS = [
    'Touch and hold an empty spot on your Home Screen until the apps wiggle.',
    'Tap the + (or Edit → Add Widget), then search for Stash.',
    "Choose what it shows: today's safe to spend, your score, your streak or the next bill.",
] as const;

function HowToSheet({ visible, onClose }: { visible: boolean; onClose: () => void }) {
    const insets = useSafeAreaInsets();
    return (
        <Modal visible={visible} transparent animationType="fade" onRequestClose={onClose}>
            <View style={styles.backdropWrap}>
                {/* Not an a11y element: a screen-sized "Close" would take
                    VoiceOver focus ahead of the content; the header X closes. */}
                <Pressable style={styles.backdrop} onPress={onClose} accessible={false} />
                <View style={[styles.sheet, { paddingBottom: Math.max(insets.bottom, 16) + 8 }]} testID="home-widget-sheet">
                    <View style={styles.sheetHeader}>
                        <Text style={styles.sheetTitle}>Add a Home Screen widget</Text>
                        <Pressable
                            onPress={onClose}
                            hitSlop={10}
                            style={styles.sheetClose}
                            accessibilityRole="button"
                            accessibilityLabel={translateUiString('Close')}
                        >
                            <X size={18} color={COLORS.textMuted} />
                        </Pressable>
                    </View>

                    {/* Scrolls so large Dynamic Type never pushes the title
                        and X off the top of the screen. */}
                    <ScrollView bounces={false} showsVerticalScrollIndicator={false}>
                    <View style={styles.sheetIntro}>
                        <WidgetTile />
                        <Text style={styles.sheetIntroText}>
                            Add the Stash widget and see today's number without opening the app.
                        </Text>
                    </View>

                    <View style={styles.steps}>
                        {STEPS.map((step, i) => (
                            <View key={step} style={styles.step}>
                                <View style={styles.stepBadge}>
                                    <Text translate={false} style={styles.stepBadgeText}>{String(i + 1)}</Text>
                                </View>
                                <Text style={styles.stepText}>{step}</Text>
                            </View>
                        ))}
                    </View>

                    <Text style={styles.footnote}>It works on your Lock Screen too.</Text>

                    <Pressable style={styles.cta} onPress={onClose} accessibilityRole="button" testID="home-widget-sheet-done">
                        <Text style={styles.ctaText}>Got it</Text>
                    </Pressable>
                    </ScrollView>
                </View>
            </View>
        </Modal>
    );
}

// ─── Nudge card ──────────────────────────────────────────────────────────────
interface Props {
    /** Test seam only — production callers leave this to the platform check. */
    supported?: boolean;
}

export default function HomeWidgetNudge({ supported = homeWidgetNudgeSupported() }: Props) {
    // null = flag not read yet → render nothing (no flash).
    const [dismissed, setDismissed] = useState<boolean | null>(null);
    const [sheetOpen, setSheetOpen] = useState(false);

    useEffect(() => {
        if (!supported) return;
        let cancelled = false;
        AsyncStorage.getItem(HOME_WIDGET_NUDGE_DISMISSED_KEY)
            .then((v) => { if (!cancelled) setDismissed(v === '1'); })
            .catch(() => { if (!cancelled) setDismissed(false); });
        return () => { cancelled = true; };
    }, [supported]);

    const open = useCallback(() => {
        void Haptics.selectionAsync().catch(() => { });
        try { track('home_widget_nudge_opened'); } catch { /* best-effort */ }
        setSheetOpen(true);
    }, []);

    const dismiss = useCallback(() => {
        void Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Light).catch(() => { });
        setDismissed(true);
        AsyncStorage.setItem(HOME_WIDGET_NUDGE_DISMISSED_KEY, '1').catch(() => { });
        try { track('home_widget_nudge_dismissed'); } catch { /* best-effort */ }
    }, []);

    if (!supported || dismissed !== false) return null;

    return (
        <>
            <View style={styles.card} testID="home-widget-nudge">
                <Pressable
                    style={styles.row}
                    onPress={open}
                    accessibilityRole="button"
                    accessibilityLabel={translateUiString('Put today\'s number on your Home Screen')}
                    testID="home-widget-nudge-open"
                >
                    <View style={styles.iconWrap}>
                        <LayoutGrid size={18} color={COLORS.emerald} strokeWidth={2} />
                    </View>
                    <View style={styles.textWrap}>
                        <Text style={styles.title} numberOfLines={2}>Put today's number on your Home Screen</Text>
                        {/* "it" = the title's "today's number" right above; the
                            sheet, which has no such antecedent, spells it out. */}
                        <Text style={styles.body} numberOfLines={2}>
                            Add the Stash widget and see it without opening the app.
                        </Text>
                    </View>
                    <ChevronRight size={18} color={COLORS.textDim} />
                </Pressable>
                <Pressable
                    onPress={dismiss}
                    hitSlop={10}
                    style={styles.dismiss}
                    accessibilityRole="button"
                    accessibilityLabel={translateUiString('Dismiss widget tip')}
                    testID="home-widget-nudge-dismiss"
                >
                    <X size={14} color={COLORS.textDim} />
                </Pressable>
            </View>
            <HowToSheet visible={sheetOpen} onClose={() => setSheetOpen(false)} />
        </>
    );
}

const styles = StyleSheet.create({
    card: {
        marginHorizontal: 20,
        marginBottom: 20,
        borderRadius: 16,
        backgroundColor: COLORS.surface,
        borderWidth: 1,
        borderColor: COLORS.border,
        position: 'relative',
    },
    row: {
        flexDirection: 'row',
        alignItems: 'center',
        gap: 12,
        padding: 14,
        paddingRight: 36,
    },
    iconWrap: {
        width: 36,
        height: 36,
        borderRadius: 18,
        backgroundColor: COLORS.emeraldSoft,
        alignItems: 'center',
        justifyContent: 'center',
    },
    textWrap: {
        flex: 1,
    },
    title: {
        color: COLORS.text,
        fontSize: 14,
        fontFamily: 'Inter_700Bold',
    },
    body: {
        color: COLORS.textMuted,
        fontSize: 12,
        lineHeight: 17,
        fontFamily: 'Inter_400Regular',
        marginTop: 2,
    },
    dismiss: {
        position: 'absolute',
        top: 8,
        right: 8,
        width: 24,
        height: 24,
        alignItems: 'center',
        justifyContent: 'center',
    },
    // Sheet
    backdropWrap: {
        flex: 1,
        justifyContent: 'flex-end',
    },
    backdrop: {
        ...StyleSheet.absoluteFillObject,
        backgroundColor: COLORS.backdrop,
    },
    sheet: {
        backgroundColor: COLORS.surface,
        borderTopLeftRadius: 24,
        borderTopRightRadius: 24,
        paddingHorizontal: 20,
        paddingTop: 18,
        maxHeight: '88%',
        borderTopWidth: 1,
        borderColor: COLORS.border,
    },
    sheetHeader: {
        flexDirection: 'row',
        alignItems: 'center',
        justifyContent: 'space-between',
    },
    sheetTitle: {
        color: COLORS.text,
        fontSize: 18,
        fontFamily: 'Inter_700Bold',
        flexShrink: 1,
    },
    sheetClose: {
        width: 32,
        height: 32,
        borderRadius: 16,
        backgroundColor: COLORS.surfaceAlt,
        alignItems: 'center',
        justifyContent: 'center',
    },
    sheetIntro: {
        flexDirection: 'row',
        alignItems: 'center',
        gap: 16,
        marginTop: 16,
    },
    sheetIntroText: {
        flex: 1,
        color: COLORS.textMuted,
        fontSize: 14,
        lineHeight: 20,
        fontFamily: 'Inter_400Regular',
    },
    tile: {
        width: TILE,
        height: TILE,
        borderRadius: 20,
        backgroundColor: '#0B1220',
        borderWidth: 1,
        borderColor: COLORS.surfaceAlt,
        alignItems: 'center',
        justifyContent: 'center',
    },
    tileRing: {
        width: TILE_RING,
        height: TILE_RING,
        alignItems: 'center',
        justifyContent: 'center',
    },
    tileSvg: {
        position: 'absolute',
        transform: [{ rotate: '-90deg' }],
    },
    tileCenter: {
        alignItems: 'center',
    },
    tileNumber: {
        color: COLORS.text,
        fontSize: 17,
        fontFamily: 'Inter_700Bold',
        lineHeight: 20,
    },
    tileCaption: {
        color: COLORS.textDim,
        fontSize: 7,
        letterSpacing: 1,
        fontFamily: 'Inter_600SemiBold',
    },
    steps: {
        marginTop: 18,
        gap: 12,
    },
    step: {
        flexDirection: 'row',
        alignItems: 'flex-start',
        gap: 12,
    },
    stepBadge: {
        width: 24,
        height: 24,
        borderRadius: 12,
        backgroundColor: COLORS.emeraldSoft,
        alignItems: 'center',
        justifyContent: 'center',
        marginTop: 1,
    },
    stepBadgeText: {
        color: COLORS.emerald,
        fontSize: 12,
        fontFamily: 'Inter_700Bold',
    },
    stepText: {
        flex: 1,
        color: COLORS.text,
        fontSize: 14,
        lineHeight: 20,
        fontFamily: 'Inter_400Regular',
    },
    footnote: {
        color: COLORS.textDim,
        fontSize: 12,
        fontFamily: 'Inter_400Regular',
        marginTop: 14,
    },
    cta: {
        marginTop: 18,
        paddingVertical: 14,
        borderRadius: 14,
        alignItems: 'center',
        backgroundColor: COLORS.emerald,
    },
    ctaText: {
        color: '#000000',
        fontSize: 15,
        fontFamily: 'Inter_700Bold',
    },
});
