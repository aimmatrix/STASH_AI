// components/FirstRunTutorial.tsx
//
// The first-run hero — a brief (~3.2s) cinematic welcome from the coach that
// replaced the passive 5-slide DashboardTutorial. It reuses the branded
// FirstHello mark (the constellation that assembles the Stash logo) as the
// backdrop, types in a one-line coach greeting, then hands off to the live
// dashboard where the persistent FirstWinsCard carries guidance.
//
// Contract: the ANIMATION plays once per cold start (2026-07-24 — it used to
// play once per account, ever). Everything the hero triggers on the way out
// still happens only on the genuine first run:
//
//   • writes the AsyncStorage seen-key `stash_dashboard_tutorial_v2_{userId}`
//   • marks the legacy 9-slide feature tour seen so it does NOT pile on top of
//     the new first-run (the deck stays reachable via Profile → "Reset feature
//     tips")
//   • fires the firstRunHero analytics pair
//   • fires `onDone`, which is what starts the dashboard coach-mark walkthrough
//
// That split is the whole point: replaying the greeting is a nice open, but
// replaying the coach marks or double-counting the funnel event is not.

import AsyncStorage from '@react-native-async-storage/async-storage';
import { useCallback, useEffect, useRef, useState } from 'react';
import { Modal, StyleSheet, View } from 'react-native';
import Animated, { FadeIn } from 'react-native-reanimated';
import { Text } from './Text';
import { Pressable } from './Pressable';
import { FirstHello } from './animations/FirstHello';
import { markTourSeen } from '../lib/featureTour';
import { Analytics } from '../lib/analytics';
import { registerBlockingOverlay } from '../lib/blockingOverlayWatchdog';
import { translateUiString } from '../lib/i18n/translationStore';

const TUTORIAL_KEY = 'stash_dashboard_tutorial_v2';
const HERO_DURATION = 3200;

/**
 * Which account has already seen the hero in THIS JS runtime.
 *
 * Module scope survives navigation, tab remounts and backgrounding, but not a
 * process restart — so this is exactly "once per cold start". Keyed by user id
 * rather than a plain boolean so that signing out and into a different account
 * mid-launch still gives that account its genuine first run.
 */
let shownThisLaunchFor: string | null = null;

/**
 * Test seam: simulate a cold start. Re-requiring the module under
 * `jest.resetModules()` would drag the whole React Native + Reanimated tree
 * through a second, unmocked initialisation, so the gate is cleared explicitly
 * instead. Not called anywhere in app code.
 */
export function __resetFirstRunLaunchGateForTests() {
    shownThisLaunchFor = null;
}

interface Props {
    userId: string;
    /** First name for the greeting; falls back to a generic hello when absent. */
    name?: string;
    /** Fires once the GENUINE first run completes — this is what starts the coach-mark walkthrough. */
    onDone?: () => void;
    /**
     * Fires whenever the hero appears or leaves, with whether this showing is
     * the account's genuine first run.
     *
     * The dashboard needs both facts. `visible` keeps its modal-sequencing
     * state honest now that the greeting replays every launch, and
     * `isFirstRun: false` tells it the first-run chain already completed in an
     * earlier launch — without that signal a returning user is treated as
     * permanently mid-first-run and every secondary prompt stays deferred
     * forever.
     */
    onVisibilityChange?: (visible: boolean, isFirstRun: boolean) => void;
}

export function FirstRunTutorial({ userId, name, onDone, onVisibilityChange }: Props) {
    const [visible, setVisible] = useState(false);
    const doneRef = useRef(false);
    /** True only when this launch's showing is also the account's very first. */
    const firstEverRef = useRef(false);
    // Held in a ref so a new inline callback from the parent can't restart the
    // storage read and re-open the hero.
    const visibilityRef = useRef(onVisibilityChange);
    visibilityRef.current = onVisibilityChange;

    useEffect(() => {
        if (shownThisLaunchFor === userId) return;
        // Claimed synchronously: two mounts in the same frame (a tab remount
        // while the storage read is still in flight) must not both open it.
        shownThisLaunchFor = userId;

        let cancelled = false;
        const show = (isFirstRun: boolean) => {
            if (cancelled) return;
            firstEverRef.current = isFirstRun;
            setVisible(true);
            if (isFirstRun) Analytics.firstRunHeroShown();
            visibilityRef.current?.(true, isFirstRun);
        };

        AsyncStorage.getItem(`${TUTORIAL_KEY}_${userId}`)
            .then((seen) => show(!seen))
            // Storage unreadable — still play the greeting, but treat it as a
            // replay so we never re-fire the first-run side effects on a read we
            // couldn't trust. Reporting it as a replay also unblocks the
            // dashboard's secondary prompts rather than wedging them.
            .catch(() => show(false));
        return () => { cancelled = true; };
    }, [userId]);

    const finish = useCallback(async () => {
        if (doneRef.current) return;
        doneRef.current = true;
        setVisible(false);
        visibilityRef.current?.(false, firstEverRef.current);

        // Replays are decoration only: no seen-key write, no tour suppression,
        // no funnel event, and crucially no onDone — that is what launches the
        // coach-mark walkthrough, which must stay a once-per-account thing.
        if (!firstEverRef.current) return;

        try {
            await AsyncStorage.setItem(`${TUTORIAL_KEY}_${userId}`, '1');
        } catch { /* best-effort: worst case the first-run chain replays next launch */ }
        // Suppress the legacy 9-slide welcome/what's-new tour for new users — the
        // persistent First Wins checklist carries guidance now. Deck stays
        // reachable via Profile → "Reset feature tips".
        try { await markTourSeen(userId, 'acted'); } catch { /* best-effort */ }
        Analytics.firstRunHeroCompleted();
        onDone?.();
    }, [userId, onDone]);

    // Auto-resolve at the natural end. If the user backgrounds/unmounts first,
    // neither the seen-key nor onDone fires, so the genuine first run is retried
    // on the next launch — safe.
    //
    // Keyed on `visible` ALONE, with finish read through a ref. Depending on
    // `finish` directly made this timer only as reliable as the parent's
    // memoisation of `onDone`: a fresh callback identity per render re-ran this
    // effect, clearing and reissuing the timer, so while the parent re-rendered
    // faster than HERO_DURATION the hero could never time out. That is a
    // full-screen opaque modal whose only other exit is knowing to tap it — the
    // exact shape of a screen that reads as frozen. The hero must not depend on
    // a caller getting useCallback right to be escapable.
    const finishRef = useRef(finish);
    finishRef.current = finish;
    useEffect(() => {
        if (!visible) return;
        const timer = setTimeout(() => { void finishRef.current(); }, HERO_DURATION);
        return () => clearTimeout(timer);
    }, [visible]);

    // Backstop for everything above: while this opaque full-screen modal is up
    // it owns the whole screen, so register it with the watchdog. If the timer
    // is ever defeated again and the user doesn't realise the screen is
    // tappable, it self-dismisses and reports which surface did it rather than
    // becoming another "the app froze on login" ticket.
    useEffect(() => {
        if (!visible) return;
        const handle = registerBlockingOverlay('first_run_hero', () => {
            void finishRef.current();
        });
        return () => handle.release();
    }, [visible]);

    if (!visible) return null;

    const greeting = name
        ? translateUiString('Hi {name}.').replace('{name}', name)
        : translateUiString('Hi there.');

    return (
        <Modal visible statusBarTranslucent animationType="fade" onRequestClose={() => { void finish(); }}>
            {/* Tap anywhere to skip ahead — impatient users aren't trapped. */}
            <Pressable
                style={styles.screen}
                onPress={() => { void finish(); }}
                accessibilityRole="button"
                accessibilityLabel={translateUiString('Continue to your dashboard')}
            >
                <View style={styles.art} pointerEvents="none">
                    <FirstHello />
                </View>
                <Animated.View
                    entering={FadeIn.delay(1500).duration(500)}
                    style={styles.textWrap}
                    pointerEvents="none"
                >
                    <Text style={styles.title}>{greeting}</Text>
                    <Text style={styles.subtitle}>
                        {translateUiString("I read your money so you don't have to.")}
                    </Text>
                </Animated.View>
            </Pressable>
        </Modal>
    );
}

const styles = StyleSheet.create({
    screen: {
        flex: 1,
        backgroundColor: '#111827',
        alignItems: 'center',
        justifyContent: 'center',
    },
    art: {
        width: '100%',
        alignItems: 'center',
        marginBottom: 8,
    },
    textWrap: {
        paddingHorizontal: 36,
        alignItems: 'center',
    },
    title: {
        fontSize: 24,
        lineHeight: 30,
        fontFamily: 'Inter_700Bold',
        color: '#FFFFFF',
        textAlign: 'center',
        letterSpacing: -0.25,
    },
    subtitle: {
        marginTop: 8,
        fontSize: 15,
        lineHeight: 21,
        color: '#9CA3AF',
        fontFamily: 'Inter_400Regular',
        textAlign: 'center',
    },
});
