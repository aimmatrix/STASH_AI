// components/FirstRunTutorial.tsx
//
// The first-run hero — a brief (~3.2s) cinematic welcome from the coach that
// replaced the passive 5-slide DashboardTutorial. It reuses the branded
// FirstHello mark (the constellation that assembles the Stash logo) as the
// backdrop, types in a one-line coach greeting, then hands off to the live
// dashboard where the persistent FirstWinsCard carries guidance.
//
// Contract (mirrors the old DashboardTutorial so the dashboard wiring is a
// drop-in swap): shows only on the first dashboard visit (AsyncStorage
// `stash_dashboard_tutorial_v2_{userId}`), writes that seen-key, then fires
// onDone exactly once. It also marks the legacy 9-slide feature tour as seen so
// it does NOT pile on top of the new first-run (the deck stays reachable via
// Profile → "Reset feature tips").
//
// This is an in-tree overlay, NOT a React Native Modal. New accounts
// `replace('/(tabs)')` then immediately `push` Atlas; a native Modal presented
// during that handoff freezes the dashboard on iOS (invisible window eating
// taps). A View overlay unmounts with the screen and cannot zombie.

import AsyncStorage from '@react-native-async-storage/async-storage';
import { useIsFocused } from '@react-navigation/native';
import { useCallback, useEffect, useRef, useState } from 'react';
import { AppState, InteractionManager, StyleSheet, View } from 'react-native';
import Animated, { FadeIn } from 'react-native-reanimated';
import { Text } from './Text';
import { Pressable } from './Pressable';
import { FirstHello } from './animations/FirstHello';
import { markTourSeen } from '../lib/featureTour';
import { Analytics } from '../lib/analytics';
import { translateUiString } from '../lib/i18n/translationStore';

const TUTORIAL_KEY = 'stash_dashboard_tutorial_v2';
const HERO_DURATION = 3200;

interface Props {
    userId: string;
    /** First name for the greeting; falls back to a generic hello when absent. */
    name?: string;
    /** Fires once after the hero resolves — lets the dashboard continue (kept for parity with the old tutorial). */
    onDone?: () => void;
}

export function FirstRunTutorial({ userId, name, onDone }: Props) {
    const isFocused = useIsFocused();
    const [visible, setVisible] = useState(false);
    const doneRef = useRef(false);

    useEffect(() => {
        if (!isFocused) {
            // Onboarding lands on tabs then pushes Atlas. Drop the overlay if
            // this screen lost focus before the user actually saw it — do NOT
            // finish(), or a 200ms dashboard flash would burn the first-run.
            setVisible(false);
            return;
        }
        let cancelled = false;
        const task = InteractionManager.runAfterInteractions(() => {
            if (cancelled) return;
            AsyncStorage.getItem(`${TUTORIAL_KEY}_${userId}`)
                .then((seen) => {
                    if (cancelled || seen) return;
                    setVisible(true);
                    Analytics.firstRunHeroShown();
                })
                .catch(() => { /* if storage is unreadable, skip the hero rather than risk a loop */ });
        });
        return () => {
            cancelled = true;
            task.cancel();
        };
    }, [userId, isFocused]);

    const finish = useCallback(async () => {
        if (doneRef.current) return;
        doneRef.current = true;
        try {
            await AsyncStorage.setItem(`${TUTORIAL_KEY}_${userId}`, '1');
        } catch { /* best-effort: worst case the hero replays next launch */ }
        // Suppress the legacy 9-slide welcome/what's-new tour for new users — the
        // persistent First Wins checklist carries guidance now. Deck stays
        // reachable via Profile → "Reset feature tips".
        try { await markTourSeen(userId, 'acted'); } catch { /* best-effort */ }
        Analytics.firstRunHeroCompleted();
        setVisible(false);
        onDone?.();
    }, [userId, onDone]);

    useEffect(() => {
        if (!visible) return;
        const timer = setTimeout(() => { void finish(); }, HERO_DURATION);
        // Only `background` — presenting UI, Control Center, and Face ID all
        // fire `inactive` and must not dismiss/complete the hero.
        const sub = AppState.addEventListener('change', (state) => {
            if (state === 'background') void finish();
        });
        return () => {
            clearTimeout(timer);
            sub.remove();
        };
    }, [visible, finish]);

    if (!visible || !isFocused) return null;

    const greeting = name
        ? translateUiString('Hi {name}.').replace('{name}', name)
        : translateUiString('Hi there.');

    return (
        <View style={styles.overlay} testID="first-run-hero">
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
        </View>
    );
}

const styles = StyleSheet.create({
    overlay: {
        ...StyleSheet.absoluteFillObject,
        zIndex: 50,
        elevation: 50,
    },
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
