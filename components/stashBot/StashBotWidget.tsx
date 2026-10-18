// Stash Bot on the dashboard: the money pet (app/stash.tsx), small, with one
// thing to do.
//
// The bot sits on the left, one short line in the middle and at most one button
// on the right, so the 'point' reaction points at it. Tapping the bot opens the
// Stash screen. The card only draws for someone who already has a bot (the Stash
// screen's own cache, hooks/useStashPet.ts), and it never syncs or creates one:
// opening Stash is what pays out points, and that celebration belongs there.
//
// Battery: the card wakes only when it is really seen (hooks/useInViewport.ts:
// 60% visible for 300ms). Then it unpauses the scene and plays one reaction, at
// most once per entry and not again within 20s. Off screen it sends pause. The 3D
// scene mounts on the first entry and is the only WebView the dashboard ever
// has; a dead bot, a second card or a build without react-native-webview
// (canShowStash3D() false, today's store builds) gets StashFlat with a light
// Reanimated pop, wiggle or bounce instead, so the card works over OTA.

import AsyncStorage from '@react-native-async-storage/async-storage';
import { useFocusEffect } from '@react-navigation/native';
import { useRouter, type Href } from 'expo-router';
import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { I18nManager, StyleSheet, useWindowDimensions, View } from 'react-native';
import Animated, {
    Easing,
    useAnimatedStyle,
    useReducedMotion,
    useSharedValue,
    withSequence,
    withTiming,
} from 'react-native-reanimated';
import { useAuth } from '../../context/AuthContext';
import { translateUiString } from '../../lib/i18n/translationStore';
import { cleanLook, type StashLife, type StashLook, type StashMood, type StashStage } from '../../lib/stashPet/catalog';
import { STASH_PET_DEMO } from '../../lib/stashPet/demoServer';
import { moodFromHabits, type StashHabits } from '../../lib/stashPet/habits';
import { useInViewport, type ViewportSource } from '../../hooks/useInViewport';
import { QUIET } from '../dashboard/QuietCard';
import { Pressable } from '../Pressable';
import { canShowStash3D, StashScene, type StashSceneHandle } from '../stashPet/StashScene';
import { StashFlat } from '../stashPet/StashFlat';
import { Text } from '../Text';

// ── Shared contract with lib/stashBot/nudges.ts (built in parallel) ──────────
export type StashBotReaction = 'peekIn' | 'wave' | 'point' | 'celebrate' | 'worried' | 'sleepy' | 'nudge';
export interface StashBotNudge {
    id: string;
    reaction: StashBotReaction;
    line: string;
    cta?: { label: string; route: string };
    analyticsKey: string;
}

// ── What the Stash screen last knew about the bot (read-only) ────────────────
// The same per-user cache hooks/useStashPet.ts writes. Reading it costs no
// server call, and no cache means this phone has never shown a bot.
const PET_CACHE_PREFIX = 'stash_pet_state_v1:';

export interface CachedStashPet {
    look: StashLook;
    stage: StashStage;
    life: StashLife;
    mood: StashMood;
    loggedToday: boolean;
    daysSinceLog: number;
}

export function parseCachedPet(raw: string | null): CachedStashPet | null {
    if (!raw) return null;
    try {
        const r = JSON.parse(raw) as Record<string, unknown>;
        if (!r || typeof r !== 'object') return null;
        const stage = (['baby', 'kid', 'teen', 'grown'] as const).includes(r.stage as StashStage) ? (r.stage as StashStage) : 'baby';
        const life = (['ok', 'low', 'glitch', 'critical', 'dead'] as const).includes(r.life as StashLife) ? (r.life as StashLife) : 'ok';
        // The cache holds habits already parsed (camelCase), so they are read as they are.
        const h = r.habits as Partial<StashHabits> | null | undefined;
        const habitMood = moodFromHabits(h && typeof h.weekSpent === 'number' && typeof h.weekBudget === 'number' ? (h as StashHabits) : null);
        return {
            look: cleanLook(r.look),
            stage,
            life: r.dead === true ? 'dead' : life,
            mood: life === 'glitch' || life === 'critical' ? 'worried' : habitMood,
            loggedToday: r.loggedToday === true,
            daysSinceLog: typeof r.daysSinceLog === 'number' ? r.daysSinceLog : 0,
        };
    } catch {
        return null;
    }
}

function useCachedStashPet(): CachedStashPet | null {
    const { user } = useAuth();
    const userId = user?.id ?? (STASH_PET_DEMO ? 'demo' : null);
    const [pet, setPet] = useState<CachedStashPet | null>(null);
    useEffect(() => { setPet(null); }, [userId]);
    // Re-read on focus: coming back from the Stash screen picks up what changed there.
    useFocusEffect(useCallback(() => {
        if (!userId) return;
        let alive = true;
        AsyncStorage.getItem(PET_CACHE_PREFIX + userId)
            .then((raw) => { if (alive) setPet(parseCachedPet(raw)); })
            .catch(() => {});
        return () => { alive = false; };
    }, [userId]));
    return pet;
}

// ── Local stand-in for lib/stashBot/nudges.ts until that PR lands ────────────
// Same names and shape; swap these two for the real import.
export function pickStashBotNudge(input: Pick<CachedStashPet, 'life' | 'loggedToday'>): StashBotNudge | null {
    // Lines the Stash screen already uses, so the stand-in is translated everywhere.
    const log = { label: 'Log expense', route: '/quick-expense' };
    if (input.life === 'dead') return { id: 'dead', reaction: 'sleepy', line: 'Nothing was logged for 7 days, so Stash Bot ran out of battery.', cta: { label: 'Reboot Stash Bot', route: '/stash' }, analyticsKey: 'stub_dead' };
    if (input.life === 'critical') return { id: 'critical', reaction: 'worried', line: 'Log today or Stash Bot dies tomorrow. If it dies, it’s gone for good.', cta: log, analyticsKey: 'stub_critical' };
    if (input.life === 'low' || input.life === 'glitch') return { id: 'sleepy', reaction: 'sleepy', line: 'Stash Bot is sleepy. Log today to charge it.', cta: log, analyticsKey: 'stub_low' };
    if (!input.loggedToday) return { id: 'log', reaction: 'point', line: 'Log today’s spending to earn 10 points.', cta: log, analyticsKey: 'stub_log' };
    return null;
}

function useStashBotNudge(): StashBotNudge | null {
    const pet = useCachedStashPet();
    return useMemo(() => (pet ? pickStashBotNudge(pet) : null), [pet]);
}

// ── Scene adapter ────────────────────────────────────────────────────────────
// The scene terminal adds `widget` and `react` messages and a `reactionDone`
// event. Until StashSceneHandle exposes send(), reactions fall back to the
// scene's existing one-off effects and every message is logged in dev.
export type StashBotSceneMessage =
    | { type: 'widget'; on: boolean }
    | { type: 'react'; name: StashBotReaction; id: string }
    | { type: 'pause'; on: boolean };

const FX_FALLBACK: Record<StashBotReaction, string | null> = {
    peekIn: 'surprise', wave: 'wave', point: 'wave', celebrate: 'cheer', worried: 'shake', sleepy: null, nudge: 'buzz',
};

type SendableHandle = StashSceneHandle & { send?: (msg: Record<string, unknown>) => void };

/** True once the scene accepts the widget messages directly. */
export function sceneSpeaksWidget(handle: StashSceneHandle | null): boolean {
    return typeof (handle as SendableHandle | null)?.send === 'function';
}

export function sendStashBotScene(handle: StashSceneHandle | null, msg: StashBotSceneMessage): void {
    if (__DEV__) console.log('[StashBotWidget] scene', JSON.stringify(msg));
    if (!handle) return;
    const h = handle as SendableHandle;
    if (typeof h.send === 'function') { h.send(msg); return; }
    if (msg.type === 'react') {
        const fx = FX_FALLBACK[msg.name];
        if (fx) handle.fx(fx);
    }
}

// How long each reaction takes when nothing reports it finished (flat, or a
// scene without reactionDone). A scene that reports it gets a generous backstop.
const REACTION_MS: Record<StashBotReaction, number> = {
    peekIn: 700, wave: 1100, point: 1000, celebrate: 1300, worried: 1000, sleepy: 1400, nudge: 800,
};
const SCENE_DONE_BACKSTOP_MS = 6000;

// ── One WebView on the dashboard, ever ──────────────────────────────────────
let sceneClaimed = false;
function useSceneClaim(want: boolean): boolean {
    const [mine, setMine] = useState(false);
    useEffect(() => {
        if (!want || sceneClaimed) return;
        sceneClaimed = true;
        setMine(true);
        return () => { sceneClaimed = false; setMine(false); };
    }, [want]);
    return mine;
}

// ── The flat bot's light reactions (a pop, a wiggle, a bounce) ───────────────
function useFlatReaction(reduceMotion: boolean) {
    const scale = useSharedValue(1);
    const rotate = useSharedValue(0);
    const lift = useSharedValue(0);
    const lean = useSharedValue(0);
    const style = useAnimatedStyle(() => ({
        transform: [{ translateX: lean.value }, { translateY: lift.value }, { rotate: `${rotate.value}deg` }, { scale: scale.value }],
    }));
    const play = useCallback((name: StashBotReaction) => {
        if (reduceMotion) return;
        const ease = { duration: 140, easing: Easing.out(Easing.quad) };
        // The button sits on the far side of the line, which is the left in RTL.
        const toButton = I18nManager.isRTL ? -1 : 1;
        switch (name) {
            case 'peekIn':
                scale.value = withSequence(withTiming(0.85, { duration: 90 }), withTiming(1.08, ease), withTiming(1, ease));
                break;
            case 'wave':
            case 'worried': {
                const a = name === 'wave' ? 8 : 5;
                rotate.value = withSequence(withTiming(-a, ease), withTiming(a, ease), withTiming(-a, ease), withTiming(a, ease), withTiming(0, ease));
                break;
            }
            case 'point':
                lean.value = withSequence(withTiming(8 * toButton, { duration: 220 }), withTiming(8 * toButton, { duration: 400 }), withTiming(0, { duration: 260 }));
                break;
            case 'celebrate':
            case 'nudge': {
                const hop = withSequence(withTiming(-10, ease), withTiming(0, { duration: 180, easing: Easing.bounce }));
                lift.value = name === 'celebrate' ? withSequence(hop, hop) : hop;
                break;
            }
            case 'sleepy':
                lift.value = withSequence(withTiming(4, { duration: 600 }), withTiming(0, { duration: 600 }));
                break;
        }
    }, [reduceMotion, scale, rotate, lift, lean]);
    return { style, play };
}

// ── The card ─────────────────────────────────────────────────────────────────
const BOT_SIZE = 84;
let reactionSeq = 0;

export interface StashBotWidgetProps {
    /** The dashboard ScrollView's viewport (useScrollViewport().source). */
    viewport: ViewportSource | null;
}

export function StashBotWidget({ viewport }: StashBotWidgetProps) {
    const router = useRouter();
    const pet = useCachedStashPet();
    const nudge = useStashBotNudge();
    const reduceMotion = useReducedMotion();
    const { fontScale } = useWindowDimensions();
    const stacked = fontScale >= 1.3; // large text: the button goes under the line

    const dead = pet?.life === 'dead';
    const can3D = useMemo(() => canShowStash3D(), []);
    const [woken, setWoken] = useState(false); // the 3D scene mounts on the first time the card is seen
    const [sceneFailed, setSceneFailed] = useState(false);
    const owns3D = useSceneClaim(can3D && !dead && !!pet && !sceneFailed);
    const show3D = owns3D && woken;

    const card = useRef<View>(null);
    const scene = useRef<StashSceneHandle>(null);
    const flat = useFlatReaction(reduceMotion);
    const [sceneReady, setSceneReady] = useState(false);

    // The reactions still to play this entry, and the one playing now.
    const queue = useRef<StashBotReaction[]>([]);
    const playing = useRef<{ id: string; timer: ReturnType<typeof setTimeout> } | null>(null);
    const mode = useRef({ show3D, owns3D, dead });
    mode.current = { show3D, owns3D, dead };

    const stopReactions = useCallback(() => {
        queue.current = [];
        if (playing.current) { clearTimeout(playing.current.timer); playing.current = null; }
    }, []);

    const playNext = useCallback(() => {
        const name = queue.current.shift();
        if (!name) { playing.current = null; return; }
        const id = `sbw-${++reactionSeq}`;
        const in3D = mode.current.show3D && !!scene.current;
        let wait = REACTION_MS[name];
        if (in3D) {
            sendStashBotScene(scene.current, { type: 'react', name, id });
            if (sceneSpeaksWidget(scene.current)) wait = SCENE_DONE_BACKSTOP_MS;
        } else {
            if (__DEV__) console.log('[StashBotWidget] flat', JSON.stringify({ name, id }));
            flat.play(name);
            if (reduceMotion) wait = 0;
        }
        playing.current = { id, timer: setTimeout(() => { if (playing.current?.id === id) playNext(); }, wait) };
    }, [flat, reduceMotion]);

    const onReactionDone = useCallback((id: string) => {
        if (!playing.current || playing.current.id !== id) return;
        clearTimeout(playing.current.timer);
        playNext();
    }, [playNext]);

    const nudgeRef = useRef(nudge);
    nudgeRef.current = nudge;
    // A 3D scene that is still booting plays the entry's reaction once it is ready.
    const waitingForScene = useRef(false);
    const sceneReadyRef = useRef(false);
    sceneReadyRef.current = sceneReady;
    const onEnter = useCallback(({ fresh }: { fresh: boolean }) => {
        setWoken(true);
        sendStashBotScene(scene.current, { type: 'pause', on: false });
        // A dead bot is a gravestone: nothing to act out.
        if (!fresh || mode.current.dead) return;
        stopReactions();
        const n = nudgeRef.current;
        queue.current = n ? [n.reaction] : ['peekIn', 'wave'];
        if (mode.current.owns3D && !sceneReadyRef.current) { waitingForScene.current = true; return; }
        playNext();
    }, [playNext, stopReactions]);
    const onLeave = useCallback(() => {
        waitingForScene.current = false;
        stopReactions();
        sendStashBotScene(scene.current, { type: 'pause', on: true });
    }, [stopReactions]);

    const { inView, onLayout } = useInViewport(card, viewport, { enabled: !!pet, onEnter, onLeave });

    // The scene is told it is a widget once, and starts paused unless the card is on screen.
    useEffect(() => {
        if (!show3D) return;
        sendStashBotScene(scene.current, { type: 'widget', on: true });
        if (!inView) sendStashBotScene(scene.current, { type: 'pause', on: true });
        // eslint-disable-next-line react-hooks/exhaustive-deps
    }, [show3D]);
    useEffect(() => () => stopReactions(), [stopReactions]);

    const onSceneEvent = useCallback((e: { type: string; id?: unknown }) => {
        if (e.type === 'ready') {
            setSceneReady(true);
            sceneReadyRef.current = true;
            if (waitingForScene.current) { waitingForScene.current = false; playNext(); }
        } else if (e.type === 'reactionDone' && typeof e.id === 'string') {
            onReactionDone(e.id);
        } else if (e.type === 'error') {
            // Our own flat bot takes over; StashScene's fallback is sized for the full screen.
            waitingForScene.current = false;
            setSceneFailed(true);
        }
    }, [onReactionDone, playNext]);

    const openStash = useCallback(() => router.push('/stash' as Href), [router]);
    const onCta = useCallback(() => {
        const route = nudgeRef.current?.cta?.route;
        if (route) router.push(route as Href);
    }, [router]);

    if (!pet) return null;

    const status = { stage: pet.stage, life: pet.life, mood: pet.mood };
    const line = nudge?.line ?? 'You logged today, so Stash Bot is happy.';
    const cta = nudge?.cta ?? null;
    const flatBot = <StashFlat look={pet.look} status={status} size={BOT_SIZE} />;

    return (
        <View ref={card} onLayout={onLayout} collapsable={false} style={styles.card} testID="stash-bot-widget">
            <View style={[styles.row, stacked && styles.rowStacked]}>
                <View style={styles.main}>
                    <Pressable
                        onPress={openStash}
                        style={styles.botTile}
                        accessibilityRole="button"
                        accessibilityLabel={translateUiString('Open Stash Bot')}
                        testID="stash-bot-widget-open"
                    >
                        {show3D ? (
                            // Taps and scrolls go to the card, not the WebView. In RTL the scene is
                            // mirrored so the bot still faces and points towards the button.
                            <View style={[styles.botFill, I18nManager.isRTL && styles.mirror]} pointerEvents="none" testID="stash-bot-3d">
                                <StashScene
                                    ref={scene}
                                    look={pet.look}
                                    status={status}
                                    sound={false}
                                    onEvent={onSceneEvent}
                                    style={styles.botFill}
                                />
                                {!sceneReady ? <View style={styles.cover}>{flatBot}</View> : null}
                            </View>
                        ) : (
                            <Animated.View style={flat.style} testID="stash-bot-flat">{flatBot}</Animated.View>
                        )}
                    </Pressable>
                    <Text style={styles.line} testID="stash-bot-widget-line">{line}</Text>
                </View>
                {cta ? (
                    <Pressable
                        onPress={onCta}
                        style={[styles.cta, stacked && styles.ctaStacked]}
                        accessibilityRole="button"
                        hitSlop={6}
                        testID="stash-bot-widget-cta"
                    >
                        <Text style={styles.ctaText} numberOfLines={2}>{cta.label}</Text>
                    </Pressable>
                ) : null}
            </View>
        </View>
    );
}

const styles = StyleSheet.create({
    // The dashboard stack's card (components/dashboard/QuietCard.tsx).
    card: {
        marginBottom: 20,
        borderRadius: 16,
        backgroundColor: QUIET.surface,
        padding: 12,
    },
    row: { flexDirection: 'row', alignItems: 'center', gap: 12 },
    rowStacked: { flexDirection: 'column', alignItems: 'stretch' },
    main: { flex: 1, flexDirection: 'row', alignItems: 'center', gap: 12 },
    botTile: {
        width: BOT_SIZE,
        height: BOT_SIZE,
        borderRadius: 14,
        overflow: 'hidden',
        backgroundColor: '#0b1220', // the scene's own floor, so flat and 3D look alike
        alignItems: 'center',
        justifyContent: 'center',
    },
    botFill: { width: BOT_SIZE, height: BOT_SIZE },
    mirror: { transform: [{ scaleX: -1 }] },
    cover: { ...StyleSheet.absoluteFillObject, alignItems: 'center', justifyContent: 'center', backgroundColor: '#0b1220' },
    line: {
        flex: 1,
        color: QUIET.text,
        fontSize: 15,
        lineHeight: 20,
        fontFamily: 'Inter_600SemiBold',
        textAlign: 'auto',
    },
    cta: {
        minHeight: 44,
        maxWidth: 140,
        paddingHorizontal: 14,
        borderRadius: 22,
        alignItems: 'center',
        justifyContent: 'center',
        backgroundColor: QUIET.accentWash,
    },
    ctaStacked: { maxWidth: undefined, alignSelf: 'stretch' },
    ctaText: {
        color: QUIET.accentText,
        fontSize: 14,
        lineHeight: 18,
        fontFamily: 'Inter_600SemiBold',
        textAlign: 'center',
    },
});
