// Stash Bot's life on the phone: runs the director (lib/stashBot/life) for the Stash screen.
//
// One director per signed-in account. It wakes only while the scene can be seen (screen in
// focus, app in front, scene ready) and ticks once a second; hidden, nothing runs. Coming back
// is one 'arrive' event with the time away, so he greets (or just glances) instead of replaying
// what he missed. What he learns is saved for this account only (AsyncStorage, the owner id
// inside is checked on load) and can be reset from the screen. Confirmed expenses come from
// lib/expenseLoggedEvents.ts; the screen passes its own events (try-ons, purchases, goal
// payouts, tasks on screen). Nothing here spends points or changes money.

import AsyncStorage from '@react-native-async-storage/async-storage';
import { useIsFocused } from '@react-navigation/native';
import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { AccessibilityInfo, AppState, DeviceEventEmitter } from 'react-native';
import type { StashSceneEvent, StashSceneHandle } from '../components/stashPet/StashScene';
import { useAuth } from '../context/AuthContext';
import { useNetwork } from '../context/NetworkContext';
import { LIFE_APP_EVENT, recentLifeEvents } from '../lib/stashBot/lifeEvents';
import { translateUiString } from '../lib/i18n/translationStore';
import { STASH_PET_DEMO } from '../lib/stashPet/demoServer';
import {
    Director, LIFE_LINES, parseLifeState, parseMemory, seedOf, systemClock,
    type CompanionEvent, type CompanionEventInput, type CompanionMemory, type LifeBattery, type LifeStage, type LineKey,
} from '../lib/stashBot/life';

export const LIFE_KEY = 'stash_bot_life_v1:';
const TICK_MS = 1000;
const SAVE_DELAY_MS = 1500;

/** A line he says (already translated), with the key it came from. */
export interface LifeLine { text: string; key: LineKey; at: number }

/** Distributes ids for events the screen sends. */
let seq = 0;
export const lifeEventId = (prefix: string) => `${prefix}:${Date.now()}:${++seq}`;

/**
 * The director's seed for one opening of the screen: the account's own, varied by the second it
 * opened. A seed per day replayed the same glances, pauses and first routine every time the
 * screen was reopened that day; the director still replays exactly from a given seed.
 */
export const lifeSeed = (owner: string, now: number) => (seedOf(owner) ^ Math.floor(now / 1000)) >>> 0;

export function lineText(key: LineKey, n: number): string {
    const lines = LIFE_LINES[key];
    return translateUiString(lines[Math.abs(n) % lines.length]);
}

interface Options {
    scene: React.RefObject<StashSceneHandle | null>;
    /** The bot is there and alive (not loading, not shut down). */
    enabled: boolean;
    /** The 3D scene finished loading (or there is no 3D on this build). */
    sceneReady: boolean;
    stage: LifeStage;
    battery: LifeBattery;
    /** He said something. Show it in the bubble; it is already translated. */
    onLine?: (line: LifeLine) => void;
}

export function useStashBotLife({ scene, enabled, sceneReady, stage, battery, onLine }: Options) {
    const { user } = useAuth();
    const owner = user?.id ?? (STASH_PET_DEMO ? 'demo' : null);
    const ownerRef = useRef(owner);
    ownerRef.current = owner;
    const focused = useIsFocused();
    const { isOnline } = useNetwork();
    const [director, setDirector] = useState<Director | null>(null);
    const [memory, setMemory] = useState<CompanionMemory | null>(null);
    const ref = useRef<Director | null>(null);
    const onLineRef = useRef(onLine);
    onLineRef.current = onLine;
    const saveTimer = useRef<ReturnType<typeof setTimeout> | null>(null);
    const lineN = useRef(0);
    const hiddenAt = useRef<number | null>(null);
    /** When he was last on screen (ticks while visible), saved with his memory, so a reopened screen knows the time away. */
    const seenAt = useRef<number | null>(null);
    /** This director has been on screen; until then, the scene loading is not time away. */
    const shown = useRef(false);
    // 'unknown' at launch on some platforms counts as in front; only background and inactive are away
    const [appActive, setAppActive] = useState(AppState.currentState !== 'background' && AppState.currentState !== 'inactive');

    /** What is saved for this account: his memory and state, and when he was last seen. */
    const record = useCallback((d: Director) => JSON.stringify({ ...d.snapshot(), seenAt: seenAt.current ?? undefined }), []);

    // ── one director per account ──────────────────────────────────────────────
    useEffect(() => {
        let alive = true;
        ref.current = null; setDirector(null); setMemory(null); hiddenAt.current = null; seenAt.current = null; shown.current = false;
        if (!owner) return;
        (async () => {
            let raw: { memory?: unknown; life?: unknown; seenAt?: unknown } | null = null;
            try { raw = JSON.parse((await AsyncStorage.getItem(LIFE_KEY + owner)) ?? 'null'); } catch { raw = null; }
            if (!alive) return;
            const now = systemClock.now();
            seenAt.current = typeof raw?.seenAt === 'number' && raw.seenAt > 0 && raw.seenAt <= now ? raw.seenAt : null;
            const save = () => {
                if (saveTimer.current) clearTimeout(saveTimer.current);
                saveTimer.current = setTimeout(() => {
                    const d = ref.current;
                    if (!d || d !== made) return; // another account by now: never write one account's memory under another
                    AsyncStorage.setItem(LIFE_KEY + owner, record(d)).catch(() => {});
                    setMemory(d.memorySnapshot());
                }, SAVE_DELAY_MS);
            };
            const made: Director = new Director({
                seed: lifeSeed(owner, now),
                clock: systemClock, owner, placement: 'room',
                memory: raw ? parseMemory(raw.memory, owner, now) : undefined,
                life: raw ? parseLifeState(raw.life, now) : undefined,
                send: (cmd) => {
                    if (ref.current !== made) return;
                    if (cmd.type === 'say') { say(cmd.key); return; }
                    scene.current?.lifeCommand(cmd);
                    if (cmd.type === 'do' && cmd.say) say(cmd.say);
                },
                onChange: save,
            });
            const say = (key: LineKey) => onLineRef.current?.({ key, text: lineText(key, lineN.current++), at: Date.now() });
            ref.current = made; setDirector(made); setMemory(made.memorySnapshot());
        })();
        return () => {
            alive = false;
            const d = ref.current;
            if (saveTimer.current) clearTimeout(saveTimer.current);
            // Leaving the screen: keep the last changes. Signing out or deleting the account (the owner
            // changed): write nothing, so a cleared device stays cleared.
            if (d && ownerRef.current === owner) AsyncStorage.setItem(LIFE_KEY + owner, record(d)).catch(() => {});
            ref.current = null;
        };
    }, [owner, scene, record]);

    // ── what he can see of the world ─────────────────────────────────────────
    useEffect(() => {
        const sub = AppState.addEventListener('change', (s) => setAppActive(s !== 'background' && s !== 'inactive'));
        return () => sub.remove();
    }, []);
    const visible = !!director && enabled && sceneReady && focused && appActive;

    useEffect(() => { director?.setContext({ stage, battery }); }, [director, stage, battery]);
    useEffect(() => {
        if (!director) return;
        let active = true;
        AccessibilityInfo.isReduceMotionEnabled().then((on) => { if (active) director.setContext({ reducedMotion: on }); }).catch(() => {});
        AccessibilityInfo.isScreenReaderEnabled().then((on) => { if (active) director.setContext({ screenReader: on }); }).catch(() => {});
        const a = AccessibilityInfo.addEventListener('reduceMotionChanged', (on) => director.setContext({ reducedMotion: on }));
        const b = AccessibilityInfo.addEventListener('screenReaderChanged', (on) => director.setContext({ screenReader: on }));
        return () => { active = false; a.remove(); b.remove(); };
    }, [director]);

    const ingest = useCallback((e: CompanionEventInput) => {
        const d = ref.current;
        if (!d) return;
        d.ingest({ ...e, id: e.id ?? lifeEventId(e.kind), at: e.at ?? Date.now() } as CompanionEvent);
    }, []);

    useEffect(() => {
        if (!director) return;
        director.setContext({ offline: !isOnline });
        ingest({ kind: 'offline', on: !isOnline });
    }, [director, isOnline, ingest]);

    // Confirmed outcomes from anywhere in the app (lib/stashBot/lifeEvents.ts): the last ten minutes'
    // on opening, then live. Each waits only as long as it is worth answering (inbox TTL), so coming
    // straight back from logging gets a nod and a goal reached a minute ago its celebration.
    useEffect(() => {
        if (!director || !owner) return;
        recentLifeEvents(owner, Date.now()).forEach((e) => director.ingest(e));
        const sub = DeviceEventEmitter.addListener(LIFE_APP_EVENT, (m: { owner: string; e: CompanionEvent }) => {
            if (m.owner === owner) director.ingest(m.e);
        });
        return () => sub.remove();
    }, [director, owner]);

    // ── waking and resting ────────────────────────────────────────────────────
    useEffect(() => {
        const d = director;
        if (!d) return;
        if (!visible) {
            // only a disappearance counts: the scene still loading on a freshly opened screen is not time away
            if (hiddenAt.current === null && shown.current) {
                hiddenAt.current = Date.now();
                // the app may be closed from here without this screen unmounting: keep when he was last seen
                const o = ownerRef.current;
                if (o && ref.current === d) AsyncStorage.setItem(LIFE_KEY + o, record(d)).catch(() => {});
            }
            d.setContext({ visible: false });
            scene.current?.life(false);
            return;
        }
        scene.current?.life(true);
        d.setContext({ visible: true });
        const m = d.memorySnapshot();
        const now = Date.now();
        const last = hiddenAt.current ?? seenAt.current ?? (m.visits.lastAt || null);
        const away = last !== null ? now - last : 0;
        hiddenAt.current = null; shown.current = true; seenAt.current = now;
        ingest({ kind: 'arrive', awayMs: Math.max(0, away), first: m.visits.count === 0 });
        const id = setInterval(() => { d.tick(); seenAt.current = Date.now(); }, TICK_MS);
        return () => clearInterval(id);
    }, [director, visible, ingest, scene, record]);

    /** Pass every scene event here; true when it was the life layer's. */
    const onSceneEvent = useCallback((e: StashSceneEvent): boolean => {
        const d = ref.current;
        if (!d) return false;
        if (e.type === 'did') { d.ack(e.ack); return true; }
        if (e.type === 'lifeFacts') { d.setContext({ held: e.facts.held, hat: e.facts.hat, asleep: e.facts.asleep, night: e.facts.night }); return true; }
        if (e.type === 'tap') ingest({ kind: e.part === 'pat' ? 'pat' : 'tap', part: e.part });
        if (e.type === 'bedtime') d.setContext({ asleep: e.asleep });
        return false;
    }, [ingest]);

    /** Soul dials from stashBotMind (0–100), so each bot's choices lean its own way. */
    const setSoul = useCallback((soul: { cute: number; drama: number; sass: number; moody: number }) => { ref.current?.setSoul(soul); }, []);
    const setLessChat = useCallback((on: boolean) => {
        ingest({ kind: 'preference', key: 'less_chat', value: on });
        // the switch shows what he remembers: show it now, not after the save delay
        if (ref.current) setMemory(ref.current.memorySnapshot());
    }, [ingest]);
    const reset = useCallback(() => {
        const d = ref.current;
        if (!d || !owner) return;
        d.reset();
        AsyncStorage.setItem(LIFE_KEY + owner, record(d)).catch(() => {});
        setMemory(d.memorySnapshot());
    }, [owner, record]);

    return useMemo(() => ({
        ingest,
        onSceneEvent,
        /** Bumped by every user interaction; an AI reply asked under an older version is stale. */
        contextVersion: () => ref.current?.contextVersion() ?? -1,
        memory,
        lessChat: !!memory?.prefs.some((p) => p.key === 'less_chat' && p.value),
        setLessChat,
        setSoul,
        reset,
    }), [ingest, onSceneEvent, memory, setLessChat, setSoul, reset]);
}
