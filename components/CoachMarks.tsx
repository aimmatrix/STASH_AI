// components/CoachMarks.tsx
//
// A guided coach-mark walkthrough — the "show me how" tutorial. It runs AFTER
// the first-run hero: a transparent full-screen modal dims the dashboard and
// spotlights the REAL on-screen elements one at a time (Safe-to-Spend ring →
// your coach → the + button), with a coach bubble + Next/Skip. Teaching by
// pointing at the actual UI beats a slideshow of decontextualised text.
//
// Targets are measured live via measureInWindow on refs the dashboard passes in
// (the elements render behind this transparent modal, so their window
// coordinates line up with the overlay). Shows once per user; self-manages the
// seen-state in AsyncStorage.

import AsyncStorage from '@react-native-async-storage/async-storage';
import * as Haptics from 'expo-haptics';
import { useCallback, useEffect, useRef, useState } from 'react';
import { Modal, StyleSheet, useWindowDimensions, View, type View as RNView } from 'react-native';
import { Text } from './Text';
import { Pressable } from './Pressable';
import { Analytics } from '../lib/analytics';
import { registerBlockingOverlay, type BlockingOverlayHandle } from '../lib/blockingOverlayWatchdog';
import { translateUiString } from '../lib/i18n/translationStore';

// Exported so the opt-in "Show me around" replay can clear it — CoachMarks
// bows out immediately when the per-user flag is set, so a deliberate replay
// has to reset it first. Suffixed with the user id at every use site.
export const COACH_WALKTHROUGH_SEEN_KEY = 'stash_coach_walkthrough_v1';
const SEEN_KEY = COACH_WALKTHROUGH_SEEN_KEY;
const SPOT_PAD = 10; // breathing room around the highlighted element
const DIM = 'rgba(7,12,20,0.82)';
const EMERALD = '#10B981';

export interface CoachStep {
    /** Element to spotlight. Omit for a centered card with no spotlight (e.g. the finale). */
    targetRef?: React.RefObject<RNView | null>;
    title: string;
    body: string;
    /** Spotlight corner radius (large for the circular ring, small for cards). */
    radius?: number;
    /** When set, the step renders tappable example-question chips instead of Skip/Next
        — the "try your coach" finale. The chip string is the English text to send. */
    chips?: string[];
    onChipPress?: (chip: string, index: number) => void;
}

interface Rect { x: number; y: number; w: number; h: number; }

interface Props {
    userId: string;
    steps: CoachStep[];
    /** Parent flips this true when it's an appropriate moment to run (e.g. after the hero). */
    active: boolean;
    /** Fires when the walkthrough closes (finished, skipped, or already-seen). */
    onClose?: () => void;
}

export function CoachMarks({ userId, steps, active, onClose }: Props) {
    const { width: screenW, height: screenH } = useWindowDimensions();
    const [running, setRunning] = useState(false);
    const [stepIdx, setStepIdx] = useState(0);
    const [rect, setRect] = useState<Rect | null>(null);
    const startedRef = useRef(false);

    // When the parent says it's time, check the seen-state once and either run
    // or bow out silently.
    useEffect(() => {
        if (!active || startedRef.current) return;
        startedRef.current = true;
        (async () => {
            let seen = false;
            try { seen = (await AsyncStorage.getItem(`${SEEN_KEY}_${userId}`)) === '1'; } catch { seen = false; }
            if (seen || steps.length === 0) { onClose?.(); return; }
            setStepIdx(0);
            setRunning(true);
            Analytics.coachWalkthroughShown();
        })();
    }, [active, userId, steps.length, onClose]);

    // `steps` read via a ref (kept in sync every render, below) rather than
    // closed over directly, so `measure`'s identity is keyed ONLY on stepIdx.
    // A parent that hands down a fresh `steps` array reference on every
    // render (even with identical content) would otherwise change `measure`
    // every time too — and the effect below, which depends on `measure`,
    // would cancel and restart its 70ms settle timer forever, so the
    // walkthrough could never advance past its first measure while a render
    // storm was in progress (dashboard-freeze fix 1b).
    const stepsRef = useRef(steps);
    stepsRef.current = steps;

    // Measure the active step's target (slight delay lets layout settle after a
    // step change / modal mount). w===0 → target not laid out; fall back to a
    // centered tooltip with no spotlight rather than mispainting a hole.
    const measure = useCallback(() => {
        const node = stepsRef.current[stepIdx]?.targetRef?.current;
        if (node && typeof node.measureInWindow === 'function') {
            node.measureInWindow((x, y, w, h) => {
                setRect(w > 0 && h > 0 ? { x, y, w, h } : null);
            });
        } else {
            setRect(null);
        }
    }, [stepIdx]);

    useEffect(() => {
        if (!running) return;
        setRect(null);
        const t = setTimeout(measure, 70);
        return () => clearTimeout(t);
    }, [running, stepIdx, measure]);

    const finish = useCallback((reason: 'completed' | 'skipped') => {
        setRunning(false);
        AsyncStorage.setItem(`${SEEN_KEY}_${userId}`, '1').catch(() => {});
        if (reason === 'completed') Analytics.coachWalkthroughCompleted();
        else Analytics.coachWalkthroughSkipped({ at_step: stepIdx });
        onClose?.();
    }, [userId, stepIdx, onClose]);

    // Latest `finish`, so the watchdog's dismiss callback never captures a stale
    // one (finish is keyed on stepIdx) and registration doesn't churn per step.
    const finishRef = useRef(finish);
    finishRef.current = finish;

    // While this overlay is up it is a full-screen touch blocker: the dim panels
    // below swallow every scroll drag and the tab bar is covered, so a user who
    // doesn't spot the small "Skip" link has no way out. Register with the
    // watchdog so that state can never persist — see lib/blockingOverlayWatchdog.ts
    // for the incident this backstops.
    const watchdogRef = useRef<BlockingOverlayHandle | null>(null);
    useEffect(() => {
        if (!running) return;
        const handle = registerBlockingOverlay('coach_walkthrough', () => {
            finishRef.current('skipped');
        });
        watchdogRef.current = handle;
        return () => {
            handle.release();
            watchdogRef.current = null;
        };
    }, [running]);

    const next = useCallback(() => {
        Haptics.selectionAsync();
        watchdogRef.current?.noteProgress();
        if (stepIdx >= steps.length - 1) { finish('completed'); return; }
        setStepIdx((i) => i + 1);
    }, [stepIdx, steps.length, finish]);

    if (!running) return null;

    const step = steps[stepIdx];
    const isLast = stepIdx === steps.length - 1;
    const radius = step.radius ?? 16;

    // Spotlight geometry (clamped to the screen).
    const sx = rect ? Math.max(0, rect.x - SPOT_PAD) : 0;
    const sy = rect ? Math.max(0, rect.y - SPOT_PAD) : 0;
    const sw = rect ? rect.w + SPOT_PAD * 2 : 0;
    const sh = rect ? rect.h + SPOT_PAD * 2 : 0;

    // Place the tooltip on whichever side of the hole has more room.
    const spaceBelow = rect ? screenH - (sy + sh) : screenH;
    const tooltipBelow = rect ? spaceBelow > 260 || spaceBelow >= rect.y : true;
    const tooltipTop = !rect
        ? screenH / 2 - 90
        : tooltipBelow
            ? Math.min(sy + sh + 16, screenH - 230)
            : Math.max(24, sy - 200);

    return (
        <Modal visible transparent statusBarTranslucent animationType="fade" onRequestClose={() => finish('skipped')}>
            {/* onTouchStart fires for ANY touch on the overlay, including the
                scroll drags a trapped user makes (which no onPress would ever
                see). Control presses bubble through here too, but each one calls
                noteProgress(), which clears the accumulated dead input — so only
                touches that never resolve into a real interaction count toward
                the watchdog's "user is fighting this" verdict. */}
            <View style={StyleSheet.absoluteFill} onTouchStart={() => watchdogRef.current?.noteDeadTouch()}>
                {rect ? (
                    <>
                        {/* Four dim panels around the spotlight hole (the hole stays
                            clear, so the real element shows through this transparent modal). */}
                        <View style={[styles.dim, { left: 0, top: 0, width: screenW, height: sy }]} />
                        <View style={[styles.dim, { left: 0, top: sy + sh, width: screenW, height: screenH - (sy + sh) }]} />
                        <View style={[styles.dim, { left: 0, top: sy, width: sx, height: sh }]} />
                        <View style={[styles.dim, { left: sx + sw, top: sy, width: screenW - (sx + sw), height: sh }]} />
                        {/* Emerald highlight ring around the element */}
                        <View
                            pointerEvents="none"
                            style={{
                                position: 'absolute',
                                left: sx,
                                top: sy,
                                width: sw,
                                height: sh,
                                borderRadius: radius,
                                borderWidth: 2,
                                borderColor: EMERALD,
                            }}
                        />
                    </>
                ) : (
                    <View style={[StyleSheet.absoluteFill, { backgroundColor: DIM }]} />
                )}

                {/* Coach tooltip */}
                <View style={[styles.tooltip, { top: tooltipTop, width: screenW - 40 }]}>
                    <View style={styles.dots}>
                        {steps.map((_, i) => (
                            <View key={i} style={[styles.dot, i === stepIdx && styles.dotActive]} />
                        ))}
                    </View>
                    <Text style={styles.title}>{step.title}</Text>
                    <Text style={styles.body}>{step.body}</Text>
                    {step.chips ? (
                        <View style={styles.chips}>
                            {step.chips.map((chip, i) => (
                                <Pressable
                                    key={i}
                                    style={styles.chip}
                                    onPress={() => { step.onChipPress?.(chip, i); finish('completed'); }}
                                    accessibilityRole="button"
                                    accessibilityLabel={translateUiString(chip)}
                                >
                                    <Text style={styles.chipText}>{translateUiString(chip)}</Text>
                                </Pressable>
                            ))}
                            <Pressable
                                onPress={() => finish('skipped')}
                                hitSlop={8}
                                style={styles.maybeLater}
                                accessibilityRole="button"
                                accessibilityLabel={translateUiString('Maybe later')}
                            >
                                <Text style={styles.skip}>{translateUiString('Maybe later')}</Text>
                            </Pressable>
                        </View>
                    ) : (
                        <View style={styles.actions}>
                            <Pressable onPress={() => finish('skipped')} hitSlop={8} accessibilityRole="button" accessibilityLabel={translateUiString('Skip')}>
                                <Text style={styles.skip}>{translateUiString('Skip')}</Text>
                            </Pressable>
                            <Pressable
                                onPress={next}
                                style={styles.nextBtn}
                                accessibilityRole="button"
                                accessibilityLabel={isLast ? translateUiString('Got it') : translateUiString('Next')}
                            >
                                <Text style={styles.nextText}>{isLast ? translateUiString('Got it') : translateUiString('Next')}</Text>
                            </Pressable>
                        </View>
                    )}
                </View>
            </View>
        </Modal>
    );
}

const styles = StyleSheet.create({
    dim: {
        position: 'absolute',
        backgroundColor: DIM,
    },
    tooltip: {
        position: 'absolute',
        left: 20,
        backgroundColor: '#111827',
        borderRadius: 16,
        borderWidth: 1,
        borderColor: 'rgba(16,185,129,0.25)',
        padding: 18,
    },
    dots: {
        flexDirection: 'row',
        gap: 6,
        marginBottom: 12,
    },
    dot: {
        width: 6,
        height: 6,
        borderRadius: 3,
        backgroundColor: 'rgba(255,255,255,0.25)',
    },
    dotActive: {
        backgroundColor: EMERALD,
        width: 18,
    },
    title: {
        color: '#F9FAFB',
        fontSize: 18,
        fontFamily: 'Inter_700Bold',
        marginBottom: 6,
    },
    body: {
        color: '#9CA3AF',
        fontSize: 14,
        lineHeight: 20,
        fontFamily: 'Inter_400Regular',
    },
    actions: {
        flexDirection: 'row',
        alignItems: 'center',
        justifyContent: 'space-between',
        marginTop: 18,
    },
    skip: {
        color: '#6B7280',
        fontSize: 14,
        fontFamily: 'Inter_600SemiBold',
    },
    nextBtn: {
        backgroundColor: EMERALD,
        borderRadius: 12,
        paddingVertical: 10,
        paddingHorizontal: 22,
    },
    chips: {
        marginTop: 16,
        gap: 10,
    },
    chip: {
        backgroundColor: EMERALD,
        borderRadius: 12,
        paddingVertical: 12,
        paddingHorizontal: 16,
    },
    chipText: {
        color: '#0B1220',
        fontSize: 14,
        fontFamily: 'Inter_700Bold',
    },
    maybeLater: {
        alignSelf: 'center',
        marginTop: 6,
        paddingVertical: 4,
    },
    nextText: {
        color: '#0B1220',
        fontSize: 15,
        fontFamily: 'Inter_700Bold',
    },
});
