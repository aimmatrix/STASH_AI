/** @jsxImportSource stash-keep-colours */ // own artwork, the same on every theme
// Stash in 3D: the shared scene (stash-pet/scene.js, bundled offline into
// lib/stashPet/sceneHtml.generated.ts) inside a WebView, driven by props.
//
// react-native-webview is native. An app build made before it was added has no
// RNCWebView, and rendering one would crash, so the WebView is only required
// when the native side is present. Otherwise a flat Stash is drawn instead
// (StashFlat), so an OTA to an older build stays safe.

import { useIsFocused } from '@react-navigation/native';
import React, { forwardRef, useCallback, useEffect, useImperativeHandle, useRef, useState } from 'react';
import { AccessibilityInfo, AppState, NativeModules, StyleSheet, TurboModuleRegistry, UIManager, View, type StyleProp, type ViewStyle } from 'react-native';
import { Text } from '../Text';
import type { StashLife, StashLook, StashMood, StashStage } from '../../lib/stashPet/catalog';
import type { StashBody } from '../../lib/stashPet/habits';
import { STASH_SCENE_HTML } from '../../lib/stashPet/sceneHtml.generated';
import { useAppTheme } from '../../lib/theme/appTheme';
import { BLACK_CARD, BLACK_PAGE, BLACK_RAISED } from '../../lib/theme/themeColors';
import { StashFlat } from './StashFlat';

// The WebView paints its own navy stage, out of reach of the JSX theme layer.
// Built on first use: the page is over 1 MB and only Black needs this copy.
let blackSceneHtml: string | null = null;
function getBlackSceneHtml(): string {
    blackSceneHtml ??= STASH_SCENE_HTML
        .replace('background:#0b1220;overflow', `background:${BLACK_PAGE};overflow`)
        .replace('#1c2c4b 0%,#111c31 48%,#0b1220 100%', `${BLACK_RAISED} 0%,${BLACK_CARD} 48%,${BLACK_PAGE} 100%`);
    return blackSceneHtml;
}

export interface StashSceneStatus { stage: StashStage; life: StashLife; mood: StashMood }

/** Short reactions for Stash Bot in a dashboard card (stash-pet/scene.js, Widget mode); each lasts 1.2–2.5 s. */
export type StashBotReaction = 'peekIn' | 'wave' | 'point' | 'celebrate' | 'worried' | 'sleepy' | 'nudge';

export type StashSceneEvent =
    | { type: 'ready' }
    | { type: 'sizeComplete'; id: string }
    | { type: 'workoutComplete'; completed: boolean }
    | { type: 'tap'; part: string }
    /** A finger went down on the stage (on: true) or lifted (false), so a scrolling host can hold still. */
    | { type: 'drag'; on: boolean }
    /** Late at night Stash goes to bed (stash-pet/scene.js Bedtime); a tap wakes it. */
    | { type: 'bedtime'; asleep: boolean; wokeAt: number | null }
    /** Bedtime hours started or ended on the scene's clock (23:00–06:00), so the host can offer "put to bed". */
    | { type: 'night'; on: boolean }
    /** Tapped too much: 1 = dizzy, 2 = cross (the host says "Stop!" with fx('shout', { text })). */
    | { type: 'annoyed'; level: 1 | 2 }
    | { type: 'faceThumbs'; led: string; thumbs: Record<string, string> }
    /** 3D pictures of things to wear (item id → PNG data URL), sent a few at a time. */
    | { type: 'itemThumbs'; thumbs: Record<string, string> }
    /** A game is waiting for a tap (open), or stopped waiting: highFive, peekaboo or throwBall. */
    | { type: 'invite'; name: string; open: boolean }
    /** The ball came back from you, n times so far this game. */
    | { type: 'rally'; n: number }
    /** A high five or a rally reached its big finish. */
    | { type: 'combo'; name: string; n: number }
    /** A sequence finished or never started; reason says why not. */
    | { type: 'sequenceDone'; name: string; id?: string; completed: boolean; reason?: string }
    /** A reaction is over (or was cut short, or had nothing to play). Always sent, once per react(). */
    | { type: 'reactionDone'; id: string; name: StashBotReaction }
    /** One still of the bot for the Home Screen widget (see-through PNG data URL), in answer to widgetArt(). */
    | { type: 'widgetArtFrame'; key: string; pose: string; png: string }
    /** The last of them, always sent: `poses` are the ones that were taken. */
    | { type: 'widgetArtDone'; key: string; poses: string[] }
    | { type: 'error'; reason: string };

export interface StashSceneHandle {
    /** One-off effect: buy, earn, cheer, wave, spin, surprise, shake, dance, gym, munch, cross, buzz, flex, bags. */
    fx: (name: string, extra?: Record<string, unknown>) => void;
    /** Now and then, while you're just looking, Stash offers a game. */
    invites: (on: boolean) => void;
    focus: (kind: 'all' | 'head' | 'body' | 'back') => void;
    requestFaceThumbs: (led: string) => void;
    /** Ask for 3D pictures of these items; they arrive as 'itemThumbs' events. */
    requestItemThumbs: (ids: string[]) => void;
    /** The Dress up tab is open: at night Stash gets up to be dressed (tired, yawning) and goes back to bed after. */
    dressing: (on: boolean) => void;
    /** Put Stash back to bed after it was woken at night; it sleeps the rest of the night. */
    tuckIn: () => void;
    /** Dashboard card: head and shoulders, see-through, about 30 fps. rtl: the card is mirrored, so the bot sits on the right. */
    widget: (on: boolean, rtl?: boolean) => void;
    /** Play one reaction (widget mode only); a 'reactionDone' event with the same id follows. */
    react: (name: StashBotReaction, id: string) => void;
    /** Take stills of the bot in every widget pose (stash-pet/scene.js, Widget art); they arrive as 'widgetArtFrame' events, then 'widgetArtDone'. */
    widgetArt: (key: string, size: number) => void;
    /** Stop drawing while the card is scrolled off screen (as well as when the screen or the app is hidden). */
    pause: (on: boolean) => void;
}

interface Props {
    look: StashLook;
    status: StashSceneStatus;
    /** How the user's spending habits show on Stash (lib/stashPet/habits.ts). */
    body?: StashBody;
    sizeReveal?: { id: string; from: number; to: number };
    /** Which slot was just changed, so the camera glides to it. */
    lastSlot?: string | null;
    lastKind?: string | null;
    sound?: boolean;
    /** When the user last woke Stash at night (ms); kept by the host so Stash stays up for the rest of that night. */
    wokeAt?: number | null;
    /** After Stash Bot dies: what its gravestone says (stash-pet/scene.js, Gravestone). */
    tomb?: { name: string; dates: string; epitaph: string } | null;
    /**
     * Keep it out of bed: the scene's clock is held at midday, so it never goes to bed at night
     * (stash-pet/scene.js Bedtime, 23:00–06:00). Sign-up uses it: someone meeting their bot at
     * half past midnight meets it awake.
     */
    awake?: boolean;
    onEvent?: (e: StashSceneEvent) => void;
    style?: StyleProp<ViewStyle>;
    accessibilityLabel?: string;
}

function hasNativeWebView(): boolean {
    try {
        if (UIManager.hasViewManagerConfig?.('RNCWebView')) return true;
        if ((NativeModules as Record<string, unknown>).RNCWebViewModule) return true;
        return !!TurboModuleRegistry.get('RNCWebViewModule');
    } catch {
        return false;
    }
}

let WebViewImpl: React.ComponentType<any> | null | undefined;
function loadWebView(): React.ComponentType<any> | null {
    if (WebViewImpl !== undefined) return WebViewImpl;
    WebViewImpl = null;
    if (!hasNativeWebView()) return null;
    try {
        // eslint-disable-next-line @typescript-eslint/no-require-imports
        WebViewImpl = require('react-native-webview').WebView ?? null;
    } catch {
        WebViewImpl = null;
    }
    return WebViewImpl ?? null;
}

const DEMO_CLOCK = __DEV__ ? process.env.EXPO_PUBLIC_STASH_PET_DEMO_CLOCK : undefined;

/** True when this build can show Stash in 3D. */
export function canShowStash3D(): boolean {
    return !!loadWebView();
}

export const StashScene = forwardRef<StashSceneHandle, Props>(function StashScene(
    { look, status, body, sizeReveal, lastSlot, lastKind, sound = true, wokeAt = null, tomb = null, awake = false, onEvent, style, accessibilityLabel },
    ref,
) {
    const WebView = loadWebView();
    const onBlack = useAppTheme() === 'black';
    const web = useRef<any>(null);
    const booted = useRef(false);
    const queue = useRef<Record<string, unknown>[]>([]);
    const [ready, setReady] = useState(false);
    const [failed, setFailed] = useState(false);
    // A failed start gets one fresh WebView before the flat Stash takes over for good.
    const [attempt, setAttempt] = useState(0);
    const [widgetOn, setWidgetOn] = useState(false);
    const focused = useIsFocused();
    const flat = useRef(false);
    flat.current = !WebView || failed;
    const onEventRef = useRef(onEvent);
    onEventRef.current = onEvent;
    // Why drawing is paused: another screen on top, the app in the background, or the card off screen.
    const hidden = useRef({ screen: !focused, app: false, card: false });
    const pausedSent = useRef<boolean | null>(null);
    // The last widget() call, so a reloaded page is put back into card mode.
    const widgetMsg = useRef<Record<string, unknown> | null>(null);
    const latest = useRef({ look, status, sound, body, wokeAt, tomb, awake });
    latest.current = { look, status, sound, body: body && sizeReveal ? { ...body, round: sizeReveal.from } : body, wokeAt, tomb, awake };

    const send = useCallback((msg: Record<string, unknown>) => {
        if (!booted.current || !web.current) { queue.current.push(msg); return; }
        web.current.injectJavaScript(`window.StashScene&&window.StashScene.handle(${JSON.stringify(msg)});true;`);
    }, []);

    // Stop drawing when nobody can see it. Any one reason pauses; drawing resumes only when none is left.
    const syncPause = useCallback(() => {
        const h = hidden.current, on = h.screen || h.app || h.card;
        if (on === pausedSent.current) return;
        pausedSent.current = on;
        send({ type: 'pause', on });
    }, [send]);

    useImperativeHandle(ref, () => ({
        fx: (name, extra) => send({ type: 'fx', name, ...(extra || {}) }),
        invites: (on) => send({ type: 'invites', on }),
        focus: (kind) => send({ type: 'focus', kind }),
        dressing: (on) => send({ type: 'dressing', on }),
        tuckIn: () => send({ type: 'bedtime', asleep: true, tuck: true }),
        requestFaceThumbs: (led) => send({ type: 'faceThumbs', led }),
        requestItemThumbs: (ids) => send({ type: 'itemThumbs', ids }),
        widget: (on, rtl) => { widgetMsg.current = { type: 'widget', on, rtl: !!rtl }; setWidgetOn(on); send(widgetMsg.current); },
        react: (name, id) => {
            if (flat.current) { setTimeout(() => onEventRef.current?.({ type: 'reactionDone', id, name }), 0); return; } // the flat Stash has nothing to play
            send({ type: 'react', name, id });
        },
        widgetArt: (key, size) => {
            if (flat.current) { setTimeout(() => onEventRef.current?.({ type: 'widgetArtDone', key, poses: [] }), 0); return; } // no 3D here: nothing to photograph
            send({ type: 'widgetArt', key, size });
        },
        pause: (on) => { hidden.current.card = on; syncPause(); },
    }), [send, syncPause]);

    useEffect(() => {
        let active = true;
        AccessibilityInfo.isReduceMotionEnabled().then(on => { if (active) send({ type: 'reducedMotion', on }); });
        const sub = AccessibilityInfo.addEventListener('reduceMotionChanged', on => send({ type: 'reducedMotion', on }));
        return () => { active = false; sub.remove(); };
    }, [send]);
    useEffect(() => {
        if (!focused || !sizeReveal || (!ready && WebView && !failed)) return;
        if (!WebView || failed) { // Text and final state still work without the 3D module.
            const timer = setTimeout(() => onEvent?.({ type: 'sizeComplete', id: sizeReveal.id }), 4200);
            return () => clearTimeout(timer);
        }
        send({ type: 'sizeReveal', ...sizeReveal });
    }, [sizeReveal?.id, ready, failed, WebView, focused, send]); // eslint-disable-line react-hooks/exhaustive-deps

    // Look and status changes after the first paint animate in the scene.
    const firstLook = useRef(true);
    useEffect(() => {
        if (firstLook.current) { firstLook.current = false; return; }
        send({ type: 'look', look, slot: lastSlot ?? undefined, kind: lastKind ?? undefined });
        // eslint-disable-next-line react-hooks/exhaustive-deps
    }, [JSON.stringify(look)]);
    const firstStatus = useRef(true);
    useEffect(() => {
        if (firstStatus.current) { firstStatus.current = false; return; }
        send({ type: 'status', status });
    }, [status.stage, status.life, status.mood, send]); // eslint-disable-line react-hooks/exhaustive-deps
    const firstBody = useRef(true);
    useEffect(() => {
        if (firstBody.current) { firstBody.current = false; return; }
        if (body) send({ type: 'body', body });
        // eslint-disable-next-line react-hooks/exhaustive-deps
    }, [JSON.stringify(body)]);
    useEffect(() => { send({ type: 'sound', on: sound }); }, [sound, send]);
    useEffect(() => { send({ type: 'tomb', tomb }); }, [tomb?.name, tomb?.dates, tomb?.epitaph, send]); // eslint-disable-line react-hooks/exhaustive-deps
    useEffect(() => { if (wokeAt !== null) send({ type: 'bedtime', wokeAt }); }, [wokeAt, send]);
    // DEV ONLY: EXPO_PUBLIC_STASH_PET_DEMO_CLOCK=05:59:45 starts Stash's clock there and runs it in
    // real time, so bedtime and the 06:00 wake-up (stash-pet/scene.js, Bedtime) can be seen on a
    // simulator without waiting for the night. A release build never reads it.
    useEffect(() => {
        const m = DEMO_CLOCK ? /^(\d{1,2}):(\d{2})(?::(\d{2}))?$/.exec(DEMO_CLOCK) : null;
        if (!m) return;
        const start = (Number(m[1]) * 3600 + Number(m[2]) * 60 + Number(m[3] ?? 0)) * 1000, t0 = Date.now();
        let last = -1;
        const tick = () => {
            const hour = Math.floor(((start + Date.now() - t0) / 3600000) % 24);
            if (hour !== last) { last = hour; send({ type: 'clock', hour }); }
        };
        tick();
        const id = setInterval(tick, 500);
        return () => clearInterval(id);
    }, [send]);

    useEffect(() => { hidden.current.screen = !focused; syncPause(); }, [focused, syncPause]);
    useEffect(() => {
        const sub = AppState.addEventListener('change', (s) => { hidden.current.app = s !== 'active'; syncPause(); });
        return () => sub.remove();
    }, [syncPause]);

    const onMessage = useCallback((e: { nativeEvent: { data: string } }) => {
        let msg: Record<string, unknown>;
        try { msg = JSON.parse(e.nativeEvent.data); } catch { return; }
        if (msg.type === 'booted') {
            booted.current = true;
            const { look: l, status: s, sound: so, body: b, wokeAt: w, tomb: tb, awake: aw } = latest.current;
            // Before init, so the first bedtime check already reads midday.
            if (aw) web.current?.injectJavaScript(`window.StashScene&&window.StashScene.handle(${JSON.stringify({ type: 'clock', hour: 13 })});true;`);
            web.current?.injectJavaScript(`window.StashScene&&window.StashScene.handle(${JSON.stringify({ type: 'init', look: l, status: s, sound: so, body: b, wokeAt: w, tomb: tb })});true;`);
            const pending = queue.current.splice(0).filter((m) => m.type !== 'look' && m.type !== 'status' && m.type !== 'body' && m.type !== 'tomb' && m.type !== 'widget' && m.type !== 'pause');
            if (widgetMsg.current) pending.unshift(widgetMsg.current);
            pending.forEach((m) => web.current?.injectJavaScript(`window.StashScene&&window.StashScene.handle(${JSON.stringify(m)});true;`));
            pausedSent.current = null;
            syncPause();
            return;
        }
        if (msg.type === 'ready') { setReady(true); onEvent?.({ type: 'ready' }); return; }
        if (msg.type === 'error') {
            if (attempt === 0) {
                booted.current = false;
                setReady(false);
                setAttempt(1);
                return;
            }
            setFailed(true);
            onEvent?.({ type: 'error', reason: String(msg.reason ?? '') });
            queue.current.filter((m) => m.type === 'react').forEach((m) => onEvent?.({ type: 'reactionDone', id: String(m.id), name: m.name as StashBotReaction }));
            return;
        }
        if (msg.type === 'widgetArtFrame' && typeof msg.png === 'string') { onEvent?.({ type: 'widgetArtFrame', key: String(msg.key ?? ''), pose: String(msg.pose ?? ''), png: msg.png }); return; }
        if (msg.type === 'widgetArtDone') { onEvent?.({ type: 'widgetArtDone', key: String(msg.key ?? ''), poses: Array.isArray(msg.poses) ? (msg.poses as unknown[]).map(String) : [] }); return; }
        if (msg.type === 'reactionDone') { onEvent?.({ type: 'reactionDone', id: String(msg.id ?? ''), name: String(msg.name ?? '') as StashBotReaction }); return; }
        if (msg.type === 'sizeComplete') { onEvent?.({ type: 'sizeComplete', id: String(msg.id) }); return; }
        if (msg.type === 'workoutComplete') { onEvent?.({ type: 'workoutComplete', completed: msg.completed === true }); return; }
        if (msg.type === 'drag') { onEvent?.({ type: 'drag', on: msg.on === true }); return; }
        if (msg.type === 'tap') { onEvent?.({ type: 'tap', part: String(msg.part ?? 'body') }); return; }
        if (msg.type === 'bedtime') { onEvent?.({ type: 'bedtime', asleep: msg.asleep === true, wokeAt: typeof msg.wokeAt === 'number' ? msg.wokeAt : null }); return; }
        if (msg.type === 'night') { onEvent?.({ type: 'night', on: msg.on === true }); return; }
        if (msg.type === 'annoyed') { onEvent?.({ type: 'annoyed', level: msg.level === 2 ? 2 : 1 }); return; }
        if (msg.type === 'invite') { onEvent?.({ type: 'invite', name: String(msg.name ?? ''), open: msg.open === true }); return; }
        if (msg.type === 'rally') { onEvent?.({ type: 'rally', n: Number(msg.n) || 0 }); return; }
        if (msg.type === 'combo') { onEvent?.({ type: 'combo', name: String(msg.name ?? ''), n: Number(msg.n) || 0 }); return; }
        if (msg.type === 'sequenceDone') { onEvent?.({ type: 'sequenceDone', name: String(msg.name ?? ''), id: msg.id == null ? undefined : String(msg.id), completed: msg.completed === true, reason: msg.reason == null ? undefined : String(msg.reason) }); return; }
        if (msg.type === 'faceThumbs' && msg.thumbs && typeof msg.thumbs === 'object') {
            onEvent?.({ type: 'faceThumbs', led: String(msg.led ?? ''), thumbs: msg.thumbs as Record<string, string> });
        }
        if (msg.type === 'itemThumbs' && msg.thumbs && typeof msg.thumbs === 'object') {
            onEvent?.({ type: 'itemThumbs', thumbs: msg.thumbs as Record<string, string> });
        }
    }, [onEvent, attempt, syncPause]);

    // iOS can kill the page's process when memory runs low, which leaves an empty WebView: load it again.
    const onTerminated = useCallback(() => {
        booted.current = false;
        setReady(false);
        web.current?.reload();
    }, []);

    if (!WebView || failed) {
        return (
            <View style={[styles.wrap, onBlack && styles.black, widgetOn ? styles.clear : styles.flat, style]} accessible accessibilityRole="image" accessibilityLabel={accessibilityLabel}>
                <StashFlat look={look} status={status} size={widgetOn ? undefined : 260} />
            </View>
        );
    }

    return (
        <View style={[styles.wrap, onBlack && styles.black, widgetOn && styles.clear, style]} accessible={false}>
            <WebView
                key={attempt}
                ref={web}
                source={{ html: onBlack ? getBlackSceneHtml() : STASH_SCENE_HTML }}
                originWhitelist={['about:*', 'data:*']}
                // The page is self-contained: nothing may navigate it anywhere else.
                onShouldStartLoadWithRequest={(req: { url: string }) => req.url.startsWith('about:') || req.url.startsWith('data:')}
                setSupportMultipleWindows={false}
                javaScriptCanOpenWindowsAutomatically={false}
                allowsLinkPreview={false}
                onMessage={onMessage}
                onContentProcessDidTerminate={onTerminated}
                onRenderProcessGone={onTerminated}
                javaScriptEnabled
                domStorageEnabled={false}
                scrollEnabled={false}
                bounces={false}
                overScrollMode="never"
                allowsInlineMediaPlayback
                mediaPlaybackRequiresUserAction={false}
                androidLayerType="hardware"
                // In a card the page is see-through; it stays hidden until its first see-through frame.
                style={[styles.web, onBlack && styles.black, widgetOn && styles.clear, widgetOn && !ready && styles.hidden]}
                containerStyle={[styles.web, onBlack && styles.black, widgetOn && styles.clear]}
                accessibilityLabel={accessibilityLabel}
                webviewDebuggingEnabled={__DEV__}
            />
            {!ready ? (
                <View style={[styles.loading, onBlack && styles.black, widgetOn && styles.clear]} pointerEvents="none">
                    <StashFlat look={look} status={status} dim />
                    {!widgetOn ? <Text style={styles.loadingText}>Waking Stash Bot up</Text> : null}
                </View>
            ) : null}
        </View>
    );
});

const styles = StyleSheet.create({
    wrap: { overflow: 'hidden', backgroundColor: '#0b1220' },
    web: { flex: 1, backgroundColor: '#0b1220' },
    loading: { ...StyleSheet.absoluteFillObject, alignItems: 'center', justifyContent: 'center', backgroundColor: '#0b1220', gap: 10 },
    loadingText: { color: '#94a3b8', fontSize: 14 },
    flat: { alignItems: 'center', justifyContent: 'center' },
    black: { backgroundColor: BLACK_PAGE },
    clear: { backgroundColor: 'transparent' },
    hidden: { opacity: 0 },
});
