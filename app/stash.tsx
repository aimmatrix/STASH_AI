// Stash, the money pet (docs/design/stash-pet-spec-2026-10-16.md).
//
// One screen: Stash in 3D on top with only the points over it (text never sits on
// Stash, who moves all over the scene), then Today (how Stash is doing, how to
// earn) and the dress-up shop (Wear, Colour, Face, Light). One primary button at
// the bottom, and it changes with the state: log today, buy what Stash is trying
// on, or reboot after a shut-down. Points, stage and battery all come from the
// server (hooks/useStashPet.ts); tapping an item only previews it until it is
// owned. Stash also wears the user's spending habits (lib/stashPet/habits.ts):
// eating out makes it round, saving makes it strong, going over budget makes it
// cross. The gym rewards consistent daily sessions and smaller gains from extras.

import * as Haptics from 'expo-haptics';
import { useRouter } from 'expo-router';
import { ChevronLeft, ChevronRight, Lock, Volume2, VolumeX } from 'lucide-react-native';
import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { AccessibilityInfo, ActivityIndicator, Alert, Image, ScrollView, StyleSheet, useWindowDimensions, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { SvgXml } from 'react-native-svg';
import AsyncStorage from '@react-native-async-storage/async-storage';
import { Pressable } from '../components/Pressable';
import { Disclosure } from '../components/ui/Disclosure';
import { Text } from '../components/Text';
import { canShowStash3D, StashScene, type StashSceneHandle, type StashSceneEvent } from '../components/stashPet/StashScene';
import { useStashPet } from '../hooks/useStashPet';
import { track } from '../lib/analytics';
import { fillTokens, translateUiString } from '../lib/i18n/translationStore';
import { requestQuickExpenseOpen } from '../lib/quickExpenseEvents';
import {
    batteryLevel,
    DEFAULT_LOOK,
    FACES,
    fitsStage,
    LEDS,
    nextStage,
    sameLook,
    SHELLS,
    SLOTS,
    STAGE_NAMES,
    shopItems,
    unownedPaidKeys,
    WEAR,
    itemKey,
    type StashCatalogItem,
    type StashLook,
    type StashMood,
    type StashSlot,
} from '../lib/stashPet/catalog';
import { BODY_SIZES, FITNESS_STEP, MAX_DAILY_WORKOUTS, bodyFromHabits, bodySizeTarget, budgetMood, GYM_COST, habitLines, habitReaction, moodFromHabits, WORKOUTS, type HabitLine, type StashWorkout } from '../lib/stashPet/habits';
import { stashItemIconXml } from '../lib/stashPet/icons';

type Tab = 'today' | 'wear' | 'colour' | 'face' | 'light';
const TABS: { id: Tab; label: string }[] = [
    { id: 'today', label: 'Today' },
    { id: 'wear', label: 'Wear' },
    { id: 'colour', label: 'Colour' },
    { id: 'face', label: 'Face' },
    { id: 'light', label: 'Light' },
];

const C = {
    bg: '#0b1220', card: '#121b2c', card2: '#18233a', line: 'rgba(148,163,184,0.14)', line2: 'rgba(148,163,184,0.24)',
    text: '#e2e8f0', soft: '#cbd5e1', muted: '#94a3b8', accent: '#10b981', onAccent: '#04140e', mint: '#34d399',
    gold: '#fbbf24', amber: '#fbbf24', red: '#f87171',
};
const SOUND_KEY = 'stash_pet_sound_v1';
const WOKE_KEY = 'stash_pet_woke_at_v1'; // when the user last woke Stash at night, so it stays up the rest of that night

const t = (s: string, vars?: Record<string, string>) => (vars ? fillTokens(translateUiString(s), vars) : translateUiString(s));
const pts = (n: number) => n.toLocaleString('en-GB');

function moodLine(s: { life: string; loggedToday: boolean; daysSinceLog: number }): { tag: string; text: string; tone: 'ok' | 'warn' | 'bad' } {
    if (s.life === 'dead') return { tag: t('Shut down'), text: t('Nothing was logged for 7 days, so Stash ran out of battery.'), tone: 'bad' };
    if (s.life === 'critical') return { tag: t('Last warning'), text: t('Log today or Stash shuts down tomorrow.'), tone: 'bad' };
    if (s.life === 'glitch') return { tag: t('Glitching'), text: t('{n} days without a log. Stash needs charging.', { '{n}': String(s.daysSinceLog) }), tone: 'warn' };
    if (s.life === 'low') return { tag: t('Low battery'), text: t('Stash is sleepy. Log today to charge it.'), tone: 'warn' };
    if (s.loggedToday) return { tag: t('Charged today'), text: t('You logged today, so Stash is happy.'), tone: 'ok' };
    return { tag: t('Charged'), text: t('Log today’s spending to earn 10 points.'), tone: 'ok' };
}

// The short tag over the caption, for each thing Stash picked up from your spending.
const HABIT_TAGS: Record<string, string> = { over: 'Over budget', close: 'Nearly at budget', meals: 'Eating out', coffee: 'Coffee runs', shopping: 'Lots of shopping', subs: 'Lots of subscriptions', out: 'Nights out', saves: 'Saving up', under: 'Under budget' };
// Text on top of the scene (only the back, points and sound row, above Stash's head)
// stops growing here, so large text sizes never push it down over Stash.
const HUD_MAX_SCALE = 1.3;
// Text that doesn't scroll (growth line, tabs, toast, button) stays readable at large
// sizes without filling the panel, so the tabs and the list below stay reachable.
const FIXED_MAX_SCALE = 1.5;
const habitText = (l: HabitLine) => fillTokens(t(l.text), { '{n}': String(l.count) });

function batteryLabel(life: string, days: number): string {
    if (life === 'dead') return t('Empty');
    if (life === 'ok') return days === 0 ? t('Charged today') : t('Charged');
    return `${Math.round(batteryLevel(life as never, days) * 100)}%`;
}

function Battery({ level }: { level: number }) {
    const fill = level <= 0.1 ? C.red : level <= 0.35 ? C.amber : C.mint;
    return (
        <View style={styles.batt} accessibilityElementsHidden importantForAccessibility="no">
            <View style={styles.battBody}><View style={[styles.battFill, { width: `${Math.max(0, Math.min(1, level)) * 100}%`, backgroundColor: fill }]} /></View>
            <View style={styles.battNub} />
        </View>
    );
}

function CoinIcon({ size = 16 }: { size?: number }) {
    return <SvgXml width={size} height={size} xml={'<svg viewBox="0 0 24 24"><circle cx="12" cy="12" r="10" fill="#fbbf24"/><circle cx="12" cy="12" r="5.5" fill="none" stroke="#b45309" stroke-width="2"/></svg>'} />;
}

export default function StashScreen() {
    const router = useRouter();
    const insets = useSafeAreaInsets();
    const { width, height } = useWindowDimensions();
    const { state, previous, loading, error, buy, saveLook, reboot, gym, acknowledgeSize, priceOf, minStageOf, refresh } = useStashPet();
    const scene = useRef<StashSceneHandle>(null);
    const [tab, setTab] = useState<Tab>('today');
    const [slot, setSlot] = useState<StashSlot>('hat');
    const [draft, setDraft] = useState<StashLook | null>(null);
    const [lastChange, setLastChange] = useState<{ slot: string | null; kind: string | null }>({ slot: null, kind: null });
    const [mood, setMood] = useState<StashMood>('happy');
    const [toast, setToast] = useState<string | null>(null);
    const [busy, setBusy] = useState(false);
    const [sound, setSound] = useState(true);
    const [faceThumbs, setFaceThumbs] = useState<{ led: string; thumbs: Record<string, string> } | null>(null);
    const [growthH, setGrowthH] = useState(0); // the growth line's height, held while a message takes its place
    const [actionsH, setActionsH] = useState(0); // the button bar, so the toast sits just above it
    const toastTimer = useRef<ReturnType<typeof setTimeout> | null>(null);
    const saveTimer = useRef<ReturnType<typeof setTimeout> | null>(null);
    const opened = useRef(false);
    const activeWorkout = useRef<StashWorkout | null>(null);
    const workoutFallback = useRef<ReturnType<typeof setTimeout> | null>(null);
    const [workingOut, setWorkingOut] = useState(false);
    // Late at night Stash is in bed (the scene keeps the hours); the caption says how to wake it.
    const [asleep, setAsleep] = useState(false);
    const [wokeAt, setWokeAt] = useState<number | null>(null);
    useEffect(() => { AsyncStorage.getItem(WOKE_KEY).then((v) => { const n = Number(v); if (v && Number.isFinite(n)) setWokeAt(n); }).catch(() => {}); }, []);

    const owned = useMemo(() => new Set(state?.owned ?? []), [state?.owned]);
    const look = draft ?? state?.look ?? DEFAULT_LOOK;
    const stage = state?.stage ?? 'baby';
    const life = state?.life ?? 'ok';
    const dead = life === 'dead';
    // what the last 14 days of spending look like on Stash
    const habits = state?.habits ?? null;
    const bodySize = state?.bodySize?.stage ?? (bodySizeTarget(habits) > 0 ? 1 : 0);
    const seenSize = state?.bodySize?.seenStage ?? bodySize;
    const sizeReveal = !dead && stage !== 'baby' && seenSize !== bodySize
        ? { id: `${state?.bodySize?.changedOn}:${seenSize}:${bodySize}`, from: BODY_SIZES[seenSize].round, to: BODY_SIZES[bodySize].round } : undefined;
    const sizeMessage = sizeReveal ? t(bodySize > seenSize
        ? 'Based on your recent spending, Stash has gotten a little rounder.'
        : 'Stash has slimmed down. Your progress is showing!') : null;
    useEffect(() => { if (sizeMessage) AccessibilityInfo.announceForAccessibility(sizeMessage); }, [sizeMessage]);
    const note = sizeMessage ?? toast; // a size change or a result message, shown in the growth line
    useEffect(() => () => { if (workoutFallback.current) clearTimeout(workoutFallback.current); }, []);
    const body = useMemo(() => bodyFromHabits(habits, bodySize), [habits, bodySize]);
    const lines = useMemo(() => habitLines(habits, bodySize), [habits, bodySize]);

    useEffect(() => { AsyncStorage.getItem(SOUND_KEY).then((v) => { if (v === 'off') setSound(false); }).catch(() => {}); }, []);

    const showToast = useCallback((msg: string) => {
        setToast(msg);
        if (toastTimer.current) clearTimeout(toastTimer.current);
        toastTimer.current = setTimeout(() => setToast(null), 2800);
    }, []);
    useEffect(() => () => { [toastTimer, saveTimer].forEach((r) => { if (r.current) clearTimeout(r.current); }); }, []);

    // Drop an unpaid try-on when the saved look changes underneath it.
    useEffect(() => { if (draft && state && sameLook(draft, state.look)) setDraft(null); }, [state, draft]);

    // ── what the last sync changed: points, growing up, shutting down ──────────
    useEffect(() => {
        if (!state) return;
        if (!opened.current) {
            opened.current = true;
            track('stash_opened', { stage: state.stage, battery: state.life, points: Math.min(state.balance, 1000000), first: state.created });
            if (!sizeReveal && !state.dead && budgetMood(state.habits) === 'over') setTimeout(() => scene.current?.fx('cross'), 1400); // it lets you know
        }
        const reaction = !sizeReveal && !state.dead && !state.created ? habitReaction(previous?.habits ?? null, state.habits) : null;
        if (reaction) setTimeout(() => scene.current?.fx(reaction), 2600);
        if (state.created) {
            showToast(t('Meet Stash. Here are 100 points to start.'));
            setTimeout(() => scene.current?.fx('wave'), 900);
        } else if (state.earned > 0 && !sizeReveal) {
            const reasons: Record<string, string> = {
                daily_log: t('+{n} for logging your spending'),
                goal_deposit: t('+{n} for adding to a goal'),
                week_under_budget: t('+{n} for a week under budget'),
            };
            const top = state.events.find((e) => e.reason !== 'welcome');
            showToast(top ? fillTokens(reasons[top.reason] ?? t('+{n} points'), { '{n}': String(state.earned) }) : fillTokens(t('+{n} points'), { '{n}': String(state.earned) }));
            setTimeout(() => scene.current?.fx('earn', { points: state.earned }), 700);
            if (state.earned >= 20) setTimeout(() => scene.current?.fx('dance'), 2000); // a bigger payout gets a dance
            // Hitting a goal or a good week is worth a proper cheer.
            if (state.events.some((e) => e.reason === 'goal_deposit' || e.reason === 'week_under_budget')) {
                setTimeout(() => setMood('cheer'), 1200);
                setTimeout(() => setMood('happy'), 5200);
            }
            Haptics.notificationAsync(Haptics.NotificationFeedbackType.Success).catch(() => {});
            state.events.forEach((e) => track('stash_points_earned', { reason: e.reason, points: Math.min(e.points, 10000) }));
        }
        if (previous && previous.stage !== state.stage && STAGE_NAMES[state.stage] && !state.dead && state.lifetime > previous.lifetime) {
            setTimeout(() => showToast(fillTokens(t('Stash grew up. It’s a {stage} now.'), { '{stage}': t(STAGE_NAMES[state.stage]) })), 1600);
        }
        if (previous && previous.life !== state.life) {
            track('stash_battery_state', { battery: state.life, days: Math.min(7, state.daysSinceLog) });
            if (state.life === 'dead') track('stash_shut_down', { reboots: Math.min(state.reboots, 1000) });
        }
    }, [state]); // eslint-disable-line react-hooks/exhaustive-deps

    // ── picking things ─────────────────────────────────────────────────────────
    const pending = useMemo(() => (state ? unownedPaidKeys(look, owned, priceOf) : []), [look, owned, priceOf, state]);
    const pendingItem = useMemo(() => {
        const key = pending[0];
        if (!key) return null;
        const [kind, id] = key.split(':');
        const all = [...SHELLS, ...LEDS, ...FACES, ...SLOTS.flatMap((s) => WEAR[s.id])];
        return all.find((i) => i.kind === kind && i.id === id) ?? null;
    }, [pending]);

    const queueSave = useCallback((next: StashLook) => {
        if (saveTimer.current) clearTimeout(saveTimer.current);
        saveTimer.current = setTimeout(() => { void saveLook(next); }, 450);
    }, [saveLook]);

    const pick = useCallback((item: StashCatalogItem) => {
        if (!state || dead) { scene.current?.fx('shake'); return; }
        if (item.founder && !owned.has(itemKey(item))) return; // never offered, never tried on
        const need = minStageOf(itemKey(item));
        if (!fitsStage({ ...item, minStage: need }, stage)) {
            scene.current?.fx('shake');
            Haptics.notificationAsync(Haptics.NotificationFeedbackType.Warning).catch(() => {});
            showToast(fillTokens(t('Stash can wear this once it grows to {stage}.'), { '{stage}': t(STAGE_NAMES[need]) }));
            return;
        }
        Haptics.selectionAsync().catch(() => {});
        const next: StashLook = { ...look, wear: { ...look.wear } };
        if (item.kind === 'shell') next.colour = item.id;
        else if (item.kind === 'led') next.led = item.id;
        else if (item.kind === 'face') next.face = item.id;
        else next.wear[item.kind as StashSlot] = look.wear[item.kind as StashSlot] === item.id ? null : item.id;
        setLastChange({ slot: SLOTS.some((s) => s.id === item.kind) ? item.kind : null, kind: item.kind });
        setDraft(next);
        if (unownedPaidKeys(next, owned, priceOf).length === 0) queueSave(next);
    }, [state, dead, minStageOf, stage, look, owned, priceOf, queueSave, showToast]);

    const onBuy = useCallback(async () => {
        if (!pendingItem || !state || busy) return;
        const key = itemKey(pendingItem);
        const price = priceOf(key);
        if (state.balance < price) { scene.current?.fx('shake'); return; }
        setBusy(true);
        const r = await buy(key);
        setBusy(false);
        if (!r.ok) {
            scene.current?.fx('shake');
            const msg = r.reason === 'not_enough_points' ? t('You need more points for this.')
                : r.reason === 'too_young' ? t('Stash is too young for this one.')
                : r.reason === 'offline' ? t('You’re offline. Try again when you’re back online.')
                : t('That didn’t work. Please try again.');
            showToast(msg);
            return;
        }
        track('stash_item_bought', { kind: pendingItem.kind, item_id: pendingItem.id, cost_points: Math.min(price, 100000), stage });
        Haptics.notificationAsync(Haptics.NotificationFeedbackType.Success).catch(() => {});
        scene.current?.fx('buy');
        showToast(fillTokens(t('{item} is yours.'), { '{item}': t(pendingItem.name) }));
        const nowOwned = new Set([...owned, key]);
        if (unownedPaidKeys(look, nowOwned, priceOf).length === 0) void saveLook(look);
    }, [pendingItem, state, busy, priceOf, buy, stage, showToast, owned, look, saveLook]);

    const onReboot = useCallback(() => {
        if (!state || busy) return;
        const go = async () => {
            setBusy(true);
            const lost = await reboot();
            setBusy(false);
            if (lost === null) { showToast(t('That didn’t work. Please try again.')); return; }
            track('stash_rebooted', { points_lost: Math.min(lost, 1000000), reboots: Math.min(state.reboots + 1, 1000) });
            setTimeout(() => showToast(t('Stash is back as a Baby. Everything it wore is still here.')), 2000);
        };
        if (state.balance === 0) { void go(); return; }
        Alert.alert(
            t('Reboot Stash?'),
            fillTokens(t('This uses all {n} of your points. Stash goes back to Baby and keeps its things.'), { '{n}': pts(state.balance) }),
            [{ text: t('Cancel'), style: 'cancel' }, { text: t('Reboot'), style: 'destructive', onPress: () => { void go(); } }],
        );
    }, [state, busy, reboot, showToast]);

    const newWorkoutRules = habits?.gymEffort !== undefined;
    const sessionsToday = habits?.gymSessionsToday ?? (habits?.gymToday ? 1 : 0);
    const gymCost = sessionsToday > 0 ? 0 : GYM_COST;
    const gymBlock = !state ? 'none' : dead ? 'dead' : stage === 'baby' ? 'baby' : life !== 'ok' ? 'charge'
        : newWorkoutRules && sessionsToday >= MAX_DAILY_WORKOUTS ? 'limit'
        : !newWorkoutRules && habits?.gymToday ? 'done' : state.balance < gymCost ? 'points' : null;
    const finishWorkout = useCallback(async (completed: boolean) => {
        const workout = activeWorkout.current;
        if (!workout) return;
        activeWorkout.current = null;
        if (!completed) { setWorkingOut(false); return; }
        setBusy(true);
        const r = await gym();
        setBusy(false); setWorkingOut(false);
        if (!r.ok) {
            showToast(r.reason === 'offline' ? t('You’re offline. Try again when you’re back online.')
                : r.reason === 'daily_limit' || r.reason === 'already_today' ? t('Done for today. Come back tomorrow.')
                : r.reason === 'rest' ? t('Take a short breather, then try again.') : t('That didn’t work. Please try again.'));
            return;
        }
        track('stash_gym', { stage, workout: workout.track, meals_out: Math.min(habits?.mealsOut ?? 0, 200) });
        Haptics.notificationAsync(Haptics.NotificationFeedbackType.Success).catch(() => {});
        showToast(t('Workout complete. Come back tomorrow for a consistency bonus.'));
    }, [gym, stage, habits?.mealsOut, showToast]);
    const onGym = useCallback((w: StashWorkout) => {
        if (!state || busy || activeWorkout.current || sizeReveal) return;
        if (gymBlock) {
            showToast(gymBlock === 'baby' ? t('Stash needs arms for the gym. They grow at 300 points.')
                : gymBlock === 'points' ? fillTokens(t('You need {n} more points'), { '{n}': pts(gymCost - state.balance) })
                : t('Done for today. Come back tomorrow.'));
            return;
        }
        activeWorkout.current = w; setWorkingOut(true);
        scene.current?.focus('all'); scene.current?.fx('gym', { workout: w.id });
        if (!canShowStash3D()) workoutFallback.current = setTimeout(() => { void finishWorkout(true); }, 10000);
    }, [state, busy, sizeReveal, gymBlock, gymCost, showToast, finishWorkout]);

    const logToday = useCallback(() => {
        router.navigate('/(tabs)' as never);
        setTimeout(() => requestQuickExpenseOpen({ entry: 'home', entryPoint: 'stash_pet' }), 350);
    }, [router]);

    const onSceneEvent = useCallback((e: StashSceneEvent) => {
        if (e.type === 'tap') {
            Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Light).catch(() => {});
            track('stash_tapped', { part: ['head', 'body', 'arm', 'antenna', 'slot', 'item', 'plant', 'leg'].includes(e.part) ? e.part : 'body' });
        } else if (e.type === 'error') { void finishWorkout(false);
        } else if (e.type === 'sizeComplete') {
            if (e.id === sizeReveal?.id) acknowledgeSize(bodySize);
        } else if (e.type === 'workoutComplete') { void finishWorkout(e.completed);
        } else if (e.type === 'faceThumbs') setFaceThumbs({ led: e.led, thumbs: e.thumbs });
        else if (e.type === 'bedtime') {
            setAsleep(e.asleep);
            if (!e.asleep && e.wokeAt) AsyncStorage.setItem(WOKE_KEY, String(e.wokeAt)).catch(() => {});
        }
    }, [acknowledgeSize, bodySize, sizeReveal?.id, finishWorkout]);

    useEffect(() => { if (tab === 'face' && faceThumbs?.led !== look.led) scene.current?.requestFaceThumbs(look.led); }, [tab, look.led, faceThumbs?.led]);

    const openTab = useCallback((next: Tab) => {
        setTab(next);
        Haptics.selectionAsync().catch(() => {});
        track('stash_tab_opened', { tab: next });
        scene.current?.focus(next === 'face' || next === 'light' ? 'head' : next === 'wear' ? (slot === 'back' ? 'back' : slot === 'hat' || slot === 'glasses' ? 'head' : 'body') : 'all');
    }, [slot]);

    const toggleSound = useCallback(() => {
        setSound((s) => { AsyncStorage.setItem(SOUND_KEY, s ? 'off' : 'on').catch(() => {}); return !s; });
    }, []);

    // ── layout ─────────────────────────────────────────────────────────────────
    const sceneH = Math.max(300, Math.min(height * 0.46, width * 1.15));
    const status = { stage, life, mood: dead ? 'happy' as const : mood !== 'happy' ? mood : moodFromHabits(habits) };
    const battLine = state ? moodLine(state) : null;
    const topHabit = lines[0];
    const ml = asleep ? { tag: t('Asleep'), text: t('Shh… Stash is asleep. Tap it to wake it up.'), tone: 'ok' as const }
        : battLine && battLine.tone === 'ok' && topHabit
        ? { tag: HABIT_TAGS[topHabit.id] ? t(HABIT_TAGS[topHabit.id]) : '', text: habitText(topHabit), tone: topHabit.tone === 'bad' ? 'bad' as const : topHabit.tone === 'warn' ? 'warn' as const : 'ok' as const }
        : battLine;
    const grow = state ? nextStage(state.lifetime) : null;
    const tileW = Math.floor((width - 32 - 16) / 3);
    const itemsBought = state ? state.owned.filter((k) => priceOf(k) > 0).length : 0;

    const tileState = (item: StashCatalogItem) => {
        const key = itemKey(item);
        const price = priceOf(key);
        const on = item.kind === 'shell' ? look.colour === item.id : item.kind === 'led' ? look.led === item.id : item.kind === 'face' ? look.face === item.id : look.wear[item.kind as StashSlot] === item.id;
        const locked = !fitsStage({ ...item, minStage: minStageOf(key) }, stage);
        const isOwned = price === 0 || owned.has(key);
        return { on, locked, isOwned, price, need: minStageOf(key) };
    };

    const renderTile = (item: StashCatalogItem) => {
        const s = tileState(item);
        const statusText = s.locked ? t(STAGE_NAMES[s.need]) : s.on ? (s.isOwned ? t(item.kind === 'shell' || item.kind === 'led' || item.kind === 'face' ? 'In use' : 'Wearing') : t('Trying on')) : s.isOwned ? (s.price === 0 ? t('Free') : t('Owned')) : `${pts(s.price)} ${t('pts')}`;
        let art: React.ReactNode = null;
        if (item.kind === 'shell') art = <View style={[styles.swatch, { backgroundColor: item.hex, borderColor: item.id === 'black' || item.id === 'graphite' ? 'rgba(226,232,240,0.35)' : item.shade }]} />;
        else if (item.kind === 'led') art = <View style={[styles.ledSwatch, { backgroundColor: item.hex, shadowColor: item.hex }]} />;
        else if (item.kind === 'face') {
            const uri = faceThumbs?.thumbs[item.id];
            art = uri ? <Image source={{ uri }} style={styles.faceThumb} /> : <View style={[styles.faceThumb, { backgroundColor: '#0b1220' }]} />;
        } else {
            const xml = stashItemIconXml(item.id);
            art = xml ? <SvgXml xml={xml} width={44} height={35} /> : null;
        }
        const a11y = `${t(item.name)}, ${s.locked ? fillTokens(t('unlocks at {stage}'), { '{stage}': t(STAGE_NAMES[s.need]) }) : statusText}`;
        return (
            <Pressable
                key={itemKey(item)}
                onPress={() => pick(item)}
                style={({ pressed }) => [styles.tile, { width: tileW }, s.on && styles.tileOn, s.on && !s.isOwned && styles.tileTrying, s.locked && styles.tileLocked, pressed && { transform: [{ scale: 0.97 }] }]}
                accessibilityRole="button"
                accessibilityState={{ selected: s.on, disabled: s.locked }}
                accessibilityLabel={a11y}
                ph-label={`stash.item.${item.kind}.${item.id}`}
            >
                {!s.isOwned && !s.locked ? <View style={styles.goldDot} /> : null}
                {s.locked ? <Lock size={13} color={C.muted} style={styles.lockIcon} /> : null}
                <View style={styles.tileArt}>{art}</View>
                <Text style={styles.tileName} numberOfLines={1}>{item.name}</Text>
                <Text style={[styles.tileStatus, s.on && s.isOwned && { color: C.mint }, s.on && !s.isOwned && { color: C.gold }]} numberOfLines={1} translate={false}>{statusText}</Text>
            </Pressable>
        );
    };

    // ── the one primary action ──────────────────────────────────────────────────
    let primary: { label: string; onPress: () => void; disabled?: boolean; tone?: 'light' } | null = null;
    if (state && dead) primary = { label: state.balance > 0 ? fillTokens(t('Give up {n} points to reboot'), { '{n}': pts(state.balance) }) : t('Reboot Stash'), onPress: onReboot, tone: 'light' };
    else if (state && pendingItem) {
        const price = priceOf(itemKey(pendingItem));
        primary = state.balance >= price
            ? { label: fillTokens(t('Buy {item} for {n} points'), { '{item}': t(pendingItem.name), '{n}': pts(price) }), onPress: () => { void onBuy(); } }
            : { label: fillTokens(t('You need {n} more points'), { '{n}': pts(price - state.balance) }), onPress: () => scene.current?.fx('shake'), disabled: true };
    } else if (state && tab === 'today') {
        primary = state.loggedToday && life === 'ok'
            ? { label: t('Dress up Stash'), onPress: () => openTab('wear') }
            : { label: t('Log today’s spending'), onPress: logToday };
    }

    const earnRows = state ? [
        { id: 'log', label: t('Log today’s spending'), points: 10, done: state.loggedToday, onPress: logToday },
        { id: 'goal', label: t('Add money to a goal'), points: 20, done: state.goalToday, onPress: () => router.navigate('/(tabs)/goals' as never) },
        { id: 'week', label: t('Stay under budget this week'), points: 50, done: false, note: t('Paid on Monday'), onPress: undefined },
    ] : [];

    return (
        <View style={styles.screen}>
            <View style={{ height: sceneH + insets.top }}>
                <StashScene
                    ref={scene}
                    body={body}
                    sizeReveal={sizeReveal}
                    look={look}
                    status={status}
                    lastSlot={lastChange.slot}
                    lastKind={lastChange.kind}
                    sound={sound}
                    wokeAt={wokeAt}
                    onEvent={onSceneEvent}
                    style={StyleSheet.absoluteFill}
                    accessibilityLabel={fillTokens(t('Stash, your pet. {stage}.'), { '{stage}': t(dead ? 'Shut down' : STAGE_NAMES[stage]) })}
                />
                <View style={[styles.hud, { top: insets.top + 4 }]} pointerEvents="box-none">
                    <Pressable onPress={() => router.back()} style={styles.iconBtn} accessibilityRole="button" accessibilityLabel={t('Back')} hitSlop={6}>
                        <ChevronLeft size={24} color={C.text} />
                    </Pressable>
                    <View style={styles.hudRight} pointerEvents="box-none">
                        <View style={styles.pill} accessible accessibilityLabel={fillTokens(t('{n} points to spend'), { '{n}': pts(state?.balance ?? 0) })}>
                            <CoinIcon />
                            <Text style={styles.pillStrong} translate={false} maxFontSizeMultiplier={HUD_MAX_SCALE}>{pts(state?.balance ?? 0)}</Text>
                        </View>
                        <Pressable onPress={toggleSound} style={styles.iconBtn} accessibilityRole="button" accessibilityLabel={sound ? t('Turn sound off') : t('Turn sound on')}>
                            {sound ? <Volume2 size={19} color={C.soft} /> : <VolumeX size={19} color={C.soft} />}
                        </Pressable>
                    </View>
                </View>
                {/* Nothing else sits on the scene: Stash walks, jumps and runs all over it. */}
            </View>

            <View style={styles.panel}>
                {!state && loading ? (
                    <View style={styles.center}><ActivityIndicator color={C.mint} /></View>
                ) : !state ? (
                    <View style={styles.center}>
                        <Text style={styles.emptyTitle}>{error === 'unavailable' ? 'Stash is almost here' : 'Stash couldn’t load'}</Text>
                        <Text style={styles.emptyText}>{error === 'unavailable' ? 'Your pet is getting ready. Check back soon.' : 'Check your connection, then try again.'}</Text>
                        {error !== 'unavailable' ? (
                            <Pressable onPress={() => { void refresh(); }} style={styles.secondaryBtn} accessibilityRole="button"><Text style={styles.secondaryText}>Try again</Text></Pressable>
                        ) : null}
                    </View>
                ) : dead ? (
                    <ScrollView contentContainerStyle={styles.body}>
                        <Text style={styles.deadTitle}>Stash shut down</Text>
                        <Text style={styles.deadText}>Nothing was logged for 7 days. A little plant is growing in the screen now.</Text>
                        <View style={styles.card}>
                            <View style={[styles.infoRow, styles.divider]}><Text style={styles.infoLabel}>Reboot costs</Text><Text style={[styles.infoValue, { color: '#fca5a5' }]} translate={false}>{state.balance > 0 ? fillTokens(t('All {n} points'), { '{n}': pts(state.balance) }) : t('Nothing')}</Text></View>
                            <View style={[styles.infoRow, styles.divider]}><Text style={styles.infoLabel}>Stash goes back to</Text><Text style={[styles.infoValue, { color: '#fca5a5' }]}>Baby</Text></View>
                            <View style={styles.infoRow}><Text style={styles.infoLabel}>You keep</Text><Text style={styles.infoValue} translate={false}>{itemsBought === 1 ? t('Your 1 thing to wear') : fillTokens(t('Your {n} things to wear'), { '{n}': String(itemsBought) })}</Text></View>
                        </View>
                    </ScrollView>
                ) : (
                    <>
                        <View style={styles.growth}>
                            {/* Messages take the growth line's place for a moment: it never scrolls, so a message
                                can't land on Stash or on a button. It keeps the line's height, so nothing jumps. */}
                            {note ? (
                                <View style={[styles.growthToast, { minHeight: growthH }]} accessibilityLiveRegion="polite">
                                    <Text style={styles.growthToastText} translate={false} maxFontSizeMultiplier={FIXED_MAX_SCALE}>{note}</Text>
                                </View>
                            ) : (
                                <View style={styles.growthInner} onLayout={(e) => setGrowthH(e.nativeEvent.layout.height)}>
                                    <View style={styles.growthTop}>
                                        <Text style={styles.growthLabel} translate={false} maxFontSizeMultiplier={FIXED_MAX_SCALE}>{grow ? fillTokens(t('{stage} · grows up at {n} points'), { '{stage}': t(STAGE_NAMES[stage]), '{n}': pts(grow.at) }) : t('Fully grown')}</Text>
                                        <Text style={styles.growthEarned} translate={false} maxFontSizeMultiplier={FIXED_MAX_SCALE}>{fillTokens(t('{n} earned'), { '{n}': pts(state.lifetime) })}</Text>
                                    </View>
                                    <View style={styles.track} accessibilityRole="progressbar" accessibilityValue={{ min: 0, max: 100, now: Math.round((grow?.progress ?? 1) * 100) }}>
                                        <View style={[styles.trackFill, { width: `${(grow?.progress ?? 1) * 100}%` }]} />
                                    </View>
                                </View>
                            )}
                        </View>
                        <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={styles.tabs} style={styles.tabsBar}>
                            {TABS.map((tb) => (
                                <Pressable key={tb.id} onPress={() => openTab(tb.id)} style={[styles.tab, tab === tb.id && styles.tabOn]} accessibilityRole="tab" accessibilityState={{ selected: tab === tb.id }} ph-label={`stash.tab.${tb.id}`}>
                                    <Text style={[styles.tabText, tab === tb.id && styles.tabTextOn]} maxFontSizeMultiplier={FIXED_MAX_SCALE}>{tb.label}</Text>
                                </Pressable>
                            ))}
                        </ScrollView>
                        <ScrollView contentContainerStyle={styles.body} showsVerticalScrollIndicator={false}>
                            {tab === 'today' ? (
                                <>
                                    {ml ? (
                                        <View style={styles.caption}>
                                            <Text style={[styles.capTag, ml.tone === 'warn' && { color: C.amber }, ml.tone === 'bad' && { color: C.red }]} translate={false}>{ml.tag}</Text>
                                            <Text style={styles.capText} translate={false}>{ml.text}</Text>
                                        </View>
                                    ) : null}
                                    <View style={styles.labelRow}>
                                        <Text style={styles.label}>Earn points today</Text>
                                        <View style={styles.battRow} accessible accessibilityLabel={fillTokens(t('Battery: {state}'), { '{state}': batteryLabel(life, state.daysSinceLog) })}>
                                            <Battery level={batteryLevel(life, state.daysSinceLog)} />
                                            <Text style={styles.label} translate={false}>{batteryLabel(life, state.daysSinceLog)}</Text>
                                        </View>
                                    </View>
                                    <View style={styles.card}>
                                        {earnRows.map((row, i) => {
                                            const inner = (
                                                <>
                                                    <View style={[styles.check, row.done && styles.checkDone]}>{row.done ? <Text style={styles.checkMark} translate={false}>✓</Text> : null}</View>
                                                    <View style={{ flex: 1 }}>
                                                        <Text style={[styles.rowText, row.done && { color: C.muted }]} translate={false}>{row.label}</Text>
                                                        {row.note ? <Text style={styles.rowNote} translate={false}>{row.note}</Text> : null}
                                                    </View>
                                                    <Text style={[styles.rowPts, row.done && { color: C.muted }]} translate={false}>+{row.points}</Text>
                                                    {row.onPress && !row.done ? <ChevronRight size={18} color={C.muted} /> : null}
                                                </>
                                            );
                                            const rowStyle = [styles.earnRow, i < earnRows.length - 1 && styles.divider];
                                            return row.onPress && !row.done ? (
                                                <Pressable key={row.id} onPress={row.onPress} style={({ pressed }) => [rowStyle, pressed && { opacity: 0.7 }]} accessibilityRole="button" accessibilityLabel={`${row.label}, +${row.points}`}>{inner}</Pressable>
                                            ) : <View key={row.id} style={rowStyle} accessible accessibilityLabel={`${row.label}, +${row.points}${row.done ? `, ${t('done')}` : ''}`}>{inner}</View>;
                                        })}
                                    </View>
                                    <Text style={styles.note}>Logging charges Stash. After 7 days without a log, Stash shuts down.</Text>
                                    <Text style={[styles.label, styles.labelGap]}>What Stash picked up</Text>
                                    {habits && stage !== 'baby' ? (
                                        <View style={{ gap: 4 }}>
                                            <Text style={styles.rowText} translate={false}>{fillTokens(t('Body size {n} of 4'), { '{n}': String(bodySize + 1) })}</Text>
                                            <Text style={styles.note}>Stash grows gradually, at most one size stage a day.</Text>
                                        </View>
                                    ) : null}
                                    {lines.length ? (
                                        <View style={styles.card}>
                                            {lines.map((l, i) => (
                                                <View key={l.id} style={[styles.habitRow, i < lines.length - 1 && styles.divider]} accessible accessibilityLabel={habitText(l)}>
                                                    <Text style={styles.habitEmoji} translate={false}>{l.emoji}</Text>
                                                    <Text style={[styles.rowText, styles.habitText, l.tone === 'bad' && { color: '#fca5a5' }, l.tone === 'good' && { color: C.mint }]} translate={false}>{habitText(l)}</Text>
                                                </View>
                                            ))}
                                        </View>
                                    ) : (
                                        <Text style={styles.note}>Stash copies how you spend. Eat out a lot and it gets round; save and it gets strong.</Text>
                                    )}
                                    <View style={[styles.card, styles.gymCard]}>
                                        <View style={styles.gymHead}>
                                            <Text style={styles.habitEmoji} translate={false}>🏋️</Text>
                                            <View style={{ flex: 1 }}>
                                                <Text style={[styles.rowText, gymBlock && gymBlock !== 'done' && { color: C.muted }]} translate={false}>{t('Take Stash to the gym')}</Text>
                                                <Text style={styles.rowNote} translate={false}>{workingOut ? t('Workout in progress…') : gymBlock === 'limit' || gymBlock === 'done' ? t('Done for today. Come back tomorrow.') : gymBlock === 'baby' ? t('Stash needs arms first. They grow at 300 points.') : gymBlock === 'charge' ? t('Log today’s spending') : newWorkoutRules ? t('Daily consistency counts more than extra sessions.') : body.round > 0 ? t('Works off some of the eating out') : t('Keeps Stash strong')}</Text>
                                            </View>
                                            <Text style={[styles.rowPts, { color: gymBlock ? C.muted : C.gold }]} translate={false}>{gymCost ? `−${gymCost}` : t('Free')}</Text>
                                        </View>
                                        {newWorkoutRules && stage !== 'baby' ? <View style={{ gap: 4 }}>
                                            <Text style={styles.rowNote} translate={false}>{fillTokens(t('Fitness progress: {n}/12 · Daily streak: {days}'), { '{n}': String((habits?.gymEffort ?? 0) % FITNESS_STEP), '{days}': String(habits?.gymStreak ?? 0) })}</Text>
                                            <Disclosure title="How workouts count"><Text style={styles.rowNote}>12 fitness points offset one body size. First daily workout: +4; consecutive-day bonus: +2; extras: +1. Progress counts for 14 days. Daily limit: 12 fitness points.</Text></Disclosure>
                                            <Text style={styles.rowNote}>25 points for the first daily session. Extras are free. Up to 9 sessions a day.</Text>
                                        </View> : null}
                                        <View style={styles.workouts}>
                                            {WORKOUTS.map((w) => (
                                                <Pressable
                                                    key={w.id}
                                                    onPress={() => { onGym(w); }}
                                                    disabled={busy || workingOut || !!sizeReveal || !!gymBlock}
                                                    accessibilityState={{ disabled: busy || workingOut || !!sizeReveal || !!gymBlock }}
                                                    style={({ pressed }) => [styles.workout, (!!gymBlock || busy || workingOut || !!sizeReveal) && { opacity: 0.45 }, pressed && { opacity: 0.7 }]}
                                                    accessibilityRole="button"
                                                    accessibilityLabel={`${t(w.label)}, ${t('Take Stash to the gym')}`}
                                                    ph-label={`stash.gym.${w.id}`}
                                                >
                                                    <Text style={styles.workoutEmoji} translate={false}>{w.emoji}</Text>
                                                    <Text style={styles.workoutText} numberOfLines={1} translate={false}>{t(w.label)}</Text>
                                                </Pressable>
                                            ))}
                                        </View>
                                    </View>
                                </>
                            ) : tab === 'wear' ? (
                                <>
                                    <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={styles.chips} style={styles.chipsBar}>
                                        {SLOTS.map((s) => (
                                            <Pressable key={s.id} onPress={() => { setSlot(s.id); Haptics.selectionAsync().catch(() => {}); scene.current?.focus(s.id === 'back' ? 'back' : s.id === 'hat' || s.id === 'glasses' ? 'head' : 'body'); }} style={[styles.chip, slot === s.id && styles.chipOn]} accessibilityRole="button" accessibilityState={{ selected: slot === s.id }}>
                                                <Text style={[styles.chipText, slot === s.id && { color: C.mint }]}>{s.name}</Text>
                                                {look.wear[s.id] ? <View style={styles.chipDot} /> : null}
                                            </Pressable>
                                        ))}
                                    </ScrollView>
                                    <View style={styles.grid}>{shopItems(WEAR[slot], owned).map(renderTile)}</View>
                                    {stage === 'baby' && slot !== 'hat' && slot !== 'glasses' ? <Text style={styles.note}>A Baby only wears hats and glasses. Stash grows arms at 300 points.</Text> : null}
                                </>
                            ) : tab === 'colour' ? (
                                <View style={styles.grid}>{SHELLS.map(renderTile)}</View>
                            ) : tab === 'face' ? (
                                <>
                                    <View style={styles.grid}>{shopItems(FACES, owned).map(renderTile)}</View>
                                    <Text style={styles.note}>Moods and battery warnings take over the face when they need to.</Text>
                                </>
                            ) : (
                                <>
                                    <View style={styles.grid}>{LEDS.map(renderTile)}</View>
                                    <Text style={styles.note}>Amber and red are kept for warnings.</Text>
                                </>
                            )}
                        </ScrollView>
                    </>
                )}
                {primary ? (
                    <View style={[styles.actions, styles.actionsFloat, { paddingBottom: Math.max(insets.bottom, 12) }]} onLayout={(e) => setActionsH(e.nativeEvent.layout.height)}>
                        <Pressable
                            onPress={primary.onPress}
                            disabled={busy}
                            style={({ pressed }) => [styles.primary, primary.tone === 'light' && styles.primaryLight, primary.disabled && styles.primaryDisabled, pressed && !primary.disabled && { transform: [{ scale: 0.985 }] }]}
                            accessibilityRole="button"
                            accessibilityState={{ disabled: !!primary.disabled || busy }}
                            ph-label="stash.primary"
                        >
                            {busy ? <ActivityIndicator color={C.onAccent} /> : <Text style={[styles.primaryText, primary.disabled && { color: C.muted }]} translate={false} maxFontSizeMultiplier={FIXED_MAX_SCALE}>{primary.label}</Text>}
                        </Pressable>
                    </View>
                ) : null}
                {/* Only where there is no growth line (Stash shut down, nothing loaded): just above the button. */}
                {note && !(state && !dead) ? (
                    <View style={[styles.toastWrap, { bottom: (primary ? actionsH : Math.max(insets.bottom, 12)) + 10 }]} pointerEvents="none">
                        <View style={styles.toast} accessibilityLiveRegion="polite"><Text style={styles.toastText} translate={false} maxFontSizeMultiplier={FIXED_MAX_SCALE}>{note}</Text></View>
                    </View>
                ) : null}
            </View>
        </View>
    );
}

const styles = StyleSheet.create({
    screen: { flex: 1, backgroundColor: C.bg },
    hud: { position: 'absolute', left: 8, right: 8, flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center' },
    hudRight: { flexDirection: 'row', alignItems: 'center', gap: 6 },
    iconBtn: { width: 44, height: 44, borderRadius: 22, alignItems: 'center', justifyContent: 'center', backgroundColor: 'rgba(11,18,32,0.55)', borderWidth: 1, borderColor: C.line },
    pill: { flexDirection: 'row', alignItems: 'center', gap: 6, minHeight: 30, paddingHorizontal: 11, borderRadius: 15, backgroundColor: 'rgba(11,18,32,0.62)', borderWidth: 1, borderColor: C.line },
    pillStrong: { color: C.text, fontSize: 14, fontWeight: '700' },
    batt: { flexDirection: 'row', alignItems: 'center' },
    battBody: { width: 22, height: 11, borderRadius: 3, borderWidth: 1.5, borderColor: C.muted, padding: 1.5 },
    battFill: { height: '100%', borderRadius: 1.5 },
    battNub: { width: 2, height: 5, borderRadius: 1, backgroundColor: C.muted, marginLeft: 1 },
    caption: { marginBottom: 6 },
    capTag: { color: C.mint, fontSize: 12, fontWeight: '700', letterSpacing: 0.5, textTransform: 'uppercase', marginBottom: 2 },
    capText: { color: C.text, fontSize: 15, lineHeight: 21 },
    labelRow: { flexDirection: 'row', flexWrap: 'wrap', alignItems: 'center', justifyContent: 'space-between', columnGap: 12, rowGap: 4 },
    battRow: { flexDirection: 'row', alignItems: 'center', gap: 6 },
    toastWrap: { position: 'absolute', left: 16, right: 16, alignItems: 'center' },
    toast: { maxWidth: 320, paddingHorizontal: 16, paddingVertical: 12, borderRadius: 16, backgroundColor: 'rgba(11,18,32,0.9)', borderWidth: 1, borderColor: C.line2 },
    toastText: { color: C.text, fontSize: 15, lineHeight: 21, textAlign: 'center', fontWeight: '600' },
    panel: { flex: 1, backgroundColor: C.bg, borderTopWidth: 1, borderTopColor: C.line },
    center: { flex: 1, alignItems: 'center', justifyContent: 'center', paddingHorizontal: 24, gap: 8 },
    emptyTitle: { color: C.text, fontSize: 18, fontWeight: '700', textAlign: 'center' },
    emptyText: { color: C.muted, fontSize: 15, lineHeight: 21, textAlign: 'center' },
    secondaryBtn: { marginTop: 8, height: 44, paddingHorizontal: 20, borderRadius: 22, borderWidth: 1, borderColor: C.line2, alignItems: 'center', justifyContent: 'center' },
    secondaryText: { color: C.text, fontSize: 15, fontWeight: '600' },
    growth: { paddingHorizontal: 16, paddingTop: 12, gap: 7 },
    growthTop: { flexDirection: 'row', justifyContent: 'space-between', gap: 8 },
    growthLabel: { color: C.text, fontSize: 13, fontWeight: '600', flexShrink: 1 },
    growthInner: { gap: 7 },
    growthToast: { justifyContent: 'center' },
    growthToastText: { color: C.text, fontSize: 13, lineHeight: 15, textAlign: 'center', fontWeight: '600' },
    growthEarned: { color: C.muted, fontSize: 13 },
    track: { height: 8, borderRadius: 4, backgroundColor: 'rgba(148,163,184,0.12)', overflow: 'hidden' },
    trackFill: { height: 8, borderRadius: 4, backgroundColor: C.accent },
    tabsBar: { flexGrow: 0, flexShrink: 0 },
    tabs: { paddingHorizontal: 12, paddingTop: 10, paddingBottom: 6, gap: 4 },
    tab: { height: 38, paddingHorizontal: 14, borderRadius: 19, justifyContent: 'center' },
    tabOn: { backgroundColor: C.card2 },
    tabText: { color: C.muted, fontSize: 15, fontWeight: '500' },
    tabTextOn: { color: C.text },
    // Room under the content for the floating button, so the list never jumps when it appears.
    body: { paddingHorizontal: 16, paddingTop: 6, paddingBottom: 110, gap: 10 },
    label: { color: C.muted, fontSize: 13 },
    card: { backgroundColor: C.card, borderRadius: 20, borderWidth: 1, borderColor: 'rgba(148,163,184,0.10)', overflow: 'hidden' },
    divider: { borderBottomWidth: 1, borderBottomColor: 'rgba(148,163,184,0.09)' },
    earnRow: { minHeight: 56, paddingHorizontal: 16, paddingVertical: 10, flexDirection: 'row', alignItems: 'center', gap: 12 },
    check: { width: 22, height: 22, borderRadius: 11, borderWidth: 2, borderColor: '#64748b', alignItems: 'center', justifyContent: 'center' },
    checkDone: { borderColor: C.mint, backgroundColor: 'rgba(52,211,153,0.15)' },
    checkMark: { color: C.mint, fontSize: 13, fontWeight: '800' },
    rowText: { color: C.text, fontSize: 15 },
    rowNote: { color: C.muted, fontSize: 12, marginTop: 2 },
    rowPts: { color: C.mint, fontSize: 14, fontWeight: '700' },
    note: { color: C.muted, fontSize: 13, lineHeight: 18 },
    labelGap: { marginTop: 8 },
    habitRow: { minHeight: 52, paddingHorizontal: 16, paddingVertical: 10, flexDirection: 'row', alignItems: 'center', gap: 12 },
    habitEmoji: { fontSize: 20, width: 26, textAlign: 'center' },
    habitText: { flex: 1, lineHeight: 21 },
    gymCard: { paddingHorizontal: 12, paddingVertical: 10, gap: 10 },
    gymHead: { flexDirection: 'row', alignItems: 'center', gap: 12, paddingHorizontal: 4 },
    workouts: { flexDirection: 'row', flexWrap: 'wrap', gap: 8 },
    workout: { minHeight: 64, flexGrow: 1, flexBasis: '30%', borderRadius: 14, borderWidth: 1, borderColor: C.line2, backgroundColor: C.card2, alignItems: 'center', justifyContent: 'center', gap: 2, paddingHorizontal: 6, paddingVertical: 8 },
    workoutEmoji: { fontSize: 20 },
    workoutText: { color: C.text, fontSize: 13, fontWeight: '600' },
    chipsBar: { flexGrow: 0, marginHorizontal: -16 },
    chips: { paddingHorizontal: 16, gap: 6 },
    chip: { height: 36, paddingHorizontal: 13, borderRadius: 18, borderWidth: 1, borderColor: C.line2, flexDirection: 'row', alignItems: 'center', gap: 6 },
    chipOn: { borderColor: C.accent, backgroundColor: 'rgba(16,185,129,0.14)' },
    chipText: { color: C.soft, fontSize: 14 },
    chipDot: { width: 6, height: 6, borderRadius: 3, backgroundColor: C.mint },
    grid: { flexDirection: 'row', flexWrap: 'wrap', gap: 8 },
    tile: { minHeight: 96, paddingHorizontal: 6, paddingVertical: 10, borderRadius: 16, borderWidth: 1.5, borderColor: C.line, backgroundColor: C.card, alignItems: 'center', justifyContent: 'center', gap: 3 },
    tileOn: { borderColor: C.accent, backgroundColor: 'rgba(16,185,129,0.10)' },
    tileTrying: { borderColor: C.gold, backgroundColor: 'rgba(251,191,36,0.08)' },
    tileLocked: { opacity: 0.55 },
    tileArt: { height: 46, alignItems: 'center', justifyContent: 'center' },
    tileName: { color: C.text, fontSize: 13, fontWeight: '500' },
    tileStatus: { color: C.muted, fontSize: 12 },
    goldDot: { position: 'absolute', top: 8, right: 8, width: 7, height: 7, borderRadius: 4, backgroundColor: C.gold },
    lockIcon: { position: 'absolute', top: 7, right: 7 },
    swatch: { width: 36, height: 36, borderRadius: 18, borderWidth: 3 },
    ledSwatch: { width: 26, height: 26, borderRadius: 13, shadowOpacity: 0.9, shadowRadius: 8, shadowOffset: { width: 0, height: 0 } },
    faceThumb: { width: 66, height: 45, borderRadius: 14 },
    deadTitle: { color: C.text, fontSize: 24, fontWeight: '700', marginTop: 8 },
    deadText: { color: C.soft, fontSize: 15, lineHeight: 21, marginBottom: 6 },
    infoRow: { minHeight: 50, paddingHorizontal: 16, flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', gap: 12 },
    infoLabel: { color: C.muted, fontSize: 15 },
    infoValue: { color: C.text, fontSize: 15, fontWeight: '700', flexShrink: 1, textAlign: 'right' },
    actions: { paddingHorizontal: 16, paddingTop: 10, backgroundColor: 'rgba(11,18,32,0.94)', borderTopWidth: 1, borderTopColor: C.line },
    actionsFloat: { position: 'absolute', left: 0, right: 0, bottom: 0 },
    primary: { minHeight: 54, paddingVertical: 8, borderRadius: 27, backgroundColor: C.accent, alignItems: 'center', justifyContent: 'center', paddingHorizontal: 16 },
    primaryLight: { backgroundColor: '#e2e8f0' },
    primaryDisabled: { backgroundColor: C.card2 },
    primaryText: { color: C.onAccent, fontSize: 16, fontWeight: '700', textAlign: 'center' },
});
