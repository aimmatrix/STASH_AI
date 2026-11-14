// Stash, the money pet (docs/design/stash-pet-spec-2026-10-16.md).
//
// One screen: Stash in 3D on top with only the points over it (text never sits on
// Stash, who moves all over the scene), then two tabs: Today (how Stash is doing,
// how to earn, the gym and its habits folded into rows) and Dress up (one row of
// categories over a shop of real 3D pictures from the scene). One primary button at
// the bottom, and it changes with the state: log today, buy what Stash is trying
// on, or reboot after a shut-down. Stash Bucks (the points), stage and battery all come from the
// server (hooks/useStashPet.ts); tapping an item only previews it until it is
// owned. Stash also wears the user's spending habits (lib/stashPet/habits.ts):
// eating out makes it round, saving makes it strong, going over budget makes it
// cross. The gym rewards consistent daily sessions and smaller gains from extras.
// Goals (lib/stashPet/goals.ts): one goal a day that changes every day, most of them
// needing no spending, and goals for the week. At night Stash Bot is in bed: Dress up
// gets it up (tired and yawning) and Today can put it back to bed.

import * as Haptics from 'expo-haptics';
import { useIsFocused } from '@react-navigation/native';
import { isWhiteTheme, keepColors } from '../lib/theme/applyTheme';
import { WHITE_ON_FILL } from '../lib/theme/themeColors';
import { useRouter } from 'expo-router';
import { Check, ChevronDown, ChevronLeft, ChevronRight, Coins, Dumbbell, Gamepad2, Gift, Hand, Heart, Moon, Shirt, Volume2, VolumeX, X } from 'lucide-react-native';
import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { AccessibilityInfo, ActivityIndicator, Alert, BackHandler, I18nManager, Image, ScrollView, StatusBar, StyleSheet, useWindowDimensions, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { SvgXml } from 'react-native-svg';
import AsyncStorage from '@react-native-async-storage/async-storage';
import { Pressable } from '../components/Pressable';
import { Disclosure } from '../components/ui/Disclosure';
import { Text } from '../components/Text';
import { canShowStash3D, StashScene, type StashSceneHandle, type StashSceneEvent } from '../components/stashPet/StashScene';
import { useStashBot, type BotSay } from '../hooks/useStashBot';
import { useStashPet } from '../hooks/useStashPet';
import { useBotName } from '../hooks/useBotName';
import { useStashBotRoom } from '../hooks/useStashBotRoom';
import { useWideLayout } from '../hooks/useWideLayout';
import { useAuth } from '../context/AuthContext';
import { useProStatus } from '../context/ProStatusContext';
import { readScoped, scopedKey } from '../lib/stashBot/scopedStore';
import { canUseStashBot } from '../lib/stashBot/access';
import { STASH_PET_DEMO } from '../lib/stashPet/demoServer';
import { track } from '../lib/analytics';
import { shareStashBotInvite } from '../lib/referral';
import { fillTokens, getActiveTranslationLanguage, translateUiString } from '../lib/i18n/translationStore';
import { requestQuickExpenseOpen } from '../lib/quickExpenseEvents';
import {
    ALL_ITEMS,
    batteryLevel,
    DEFAULT_LOOK,
    FACES,
    fitsStage,
    LEDS,
    nextStage,
    sameLook,
    SHELLS,
    SLOTS,
    STAGE_AT,
    STAGE_NAMES,
    shopItems,
    unownedPaidKeys,
    WEAR,
    itemKey,
    PRO_DAILY_POINTS,
    INVITE_ITEM_KEY,
    withoutProPieces,
    type StashCatalogItem,
    type StashLook,
    type StashMood,
    type StashSlot,
} from '../lib/stashPet/catalog';
import { BODY_SIZES, FITNESS_STEP, MAX_DAILY_WORKOUTS, bodyFromHabits, bodySizeTarget, budgetMood, GYM_COST, habitLines, habitReaction, moodFromHabits, WORKOUTS, type HabitLine, type StashWorkout } from '../lib/stashPet/habits';
import { stashItemIconXml } from '../lib/stashPet/icons';
import { DAILY_GOAL_LABELS, WEEKLY_GOAL_LABELS } from '../lib/stashPet/goals';
import { memoryLabel, moodName, personalityName, roman } from '../lib/stashBot/words';

// Two tabs: how Stash is doing, and dressing it up. Everything to wear, plus its colour,
// face and light, sits in one row of categories under Dress up.
// The room layout (hooks/useStashBotRoom.ts) also opens Earn, Gym, Play and About over the panel.
type Tab = 'today' | 'dress' | 'earn' | 'gym' | 'about' | 'play';
const TABS: { id: Tab; label: string }[] = [
    { id: 'today', label: 'Today' },
    { id: 'dress', label: 'Dress up' },
];
type Cat = StashSlot | 'colour' | 'face' | 'light';
const CATS: { id: Cat; label: string }[] = [
    ...SLOTS.map((s) => ({ id: s.id as Cat, label: s.name })),
    { id: 'colour', label: 'Colour' },
    { id: 'face', label: 'Face' },
    { id: 'light', label: 'Light' },
];
const isSlot = (c: Cat): c is StashSlot => SLOTS.some((s) => s.id === c);
const catFocus = (c: Cat) => (c === 'back' ? 'back' : c === 'hat' || c === 'glasses' || c === 'face' || c === 'light' ? 'head' : 'body') as 'back' | 'head' | 'body';
// Analytics keeps the old tab names (wear, colour, face, light) so the funnel stays comparable.
const catTab = (c: Cat) => (isSlot(c) ? 'wear' : c);
// 3D pictures of things to wear, drawn by the scene. Kept for the session, so a second visit is instant.
// Each keeps one source object: a new { uri } every render makes the image decode again on the UI thread.
const itemThumbs = new Map<string, { uri: string }>();
/** Space between shop tiles; the tile widths are worked out from it. */
const GRID_GAP = 12;
/** How far the room's panel rises over the scene, so its round corners show. */
const ROOM_OVERLAP = 24;

const C = {
    bg: '#0b1220', card: '#121b2c', card2: '#18233a', line: 'rgba(148,163,184,0.14)', line2: 'rgba(148,163,184,0.24)',
    text: '#e2e8f0', soft: '#cbd5e1', muted: '#94a3b8', accent: '#10b981', onAccent: '#04140e', mint: '#34d399',
    gold: '#fbbf24', goldText: '#fde68a', amber: '#fbbf24', red: '#f87171',
    card3: '#1e2a44', stage: '#131c2f', // the raised tab and chips; the floor every shop picture sits on
};
const SOUND_KEY = 'stash_pet_sound_v1';
const HIGH_FIVES_KEY = 'stash_bot_high_fives_v1'; // finished high fives: after a few it knows the routine (per account, lib/stashBot/scopedStore)
const WOKE_KEY = 'stash_pet_woke_at_v1'; // when the user last woke Stash Bot at night, so it stays up the rest of that night

const t = (s: string, vars?: Record<string, string>) => (vars ? fillTokens(translateUiString(s), vars) : translateUiString(s));
// Stash Bucks in the app's language (English keeps the UK grouping it always had; Arabic keeps
// Western digits, like the "+10" and counts beside it).
const pts = (n: number) => { const lang = getActiveTranslationLanguage(); return n.toLocaleString(lang === 'en' ? 'en-GB' : lang === 'ar' ? 'ar-u-nu-latn' : lang); };
// "Log today's spending. Earns 10 Stash Bucks.": the row and what it pays, for screen readers.
const earnsLabel = (label: string, n: number, done = false) => fillTokens(t(done ? '{label}. Done. {n} Stash Bucks earned.' : '{label}. Earns {n} Stash Bucks.'), { '{label}': label, '{n}': pts(n) });

function moodLine(s: { life: string; loggedToday: boolean; daysSinceLog: number }): { tag: string; text: string; tone: 'ok' | 'warn' | 'bad' } {
    if (s.life === 'dead') return { tag: t('Shut down'), text: t('Nothing was logged for 7 days, so Stash Bot ran out of battery.'), tone: 'bad' };
    if (s.life === 'critical') return { tag: t('Last warning'), text: t('Log today or Stash Bot dies tomorrow. If it dies, it’s gone for good.'), tone: 'bad' };
    if (s.life === 'glitch') return { tag: t('Glitching'), text: t('{n} days without a log. At 7 days Stash Bot dies for good.', { '{n}': String(s.daysSinceLog) }), tone: 'warn' };
    if (s.life === 'low') return { tag: t('Low battery'), text: t('Stash Bot is sleepy. Log today to charge it.'), tone: 'warn' };
    if (s.loggedToday) return { tag: t('Charged today'), text: t('You logged today, so Stash Bot is happy.'), tone: 'ok' };
    return { tag: t('Charged'), text: t('Log today’s spending to earn 10 Stash Bucks.'), tone: 'ok' };
}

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

// A Stash Buck: a gold coin with the Stash mark struck into it (the same coin as in the 3D scene).
const BUCK_XML = '<svg viewBox="0 0 24 24"><circle cx="12" cy="12" r="11" fill="#f5c542"/><circle cx="12" cy="12" r="9.2" fill="none" stroke="#b7791f" stroke-width="1.2"/>'
    + '<text x="12" y="13.2" text-anchor="middle" font-size="10.5" font-weight="800" font-family="Arial" fill="#8a5a07">$</text>'
    + '<path d="M6.9 13.1l2.2 1.9M17.1 13.1l-2.2 1.9M6.9 15.4L12 18.5l5.1-3.1" fill="none" stroke="#8a5a07" stroke-width="1.5" stroke-linejoin="round"/>'
    + '<circle cx="15.8" cy="7.6" r="1.15" fill="#8a5a07"/></svg>';
function CoinIcon({ size = 16 }: { size?: number }) {
    return <SvgXml width={size} height={size} xml={BUCK_XML} />;
}

export default function StashScreen() {
    const router = useRouter();
    const { viewerIsPro, proStatusLoading } = useProStatus();
    const allowed = canUseStashBot({ isPro: viewerIsPro, proStatusLoading, isDemo: STASH_PET_DEMO });
    useEffect(() => {
        if (!proStatusLoading && !allowed) router.replace('/(tabs)');
    }, [allowed, proStatusLoading, router]);
    return allowed ? <StashScreenContent /> : null;
}

// No pet sync, mind hook or WebView mounts before access is resolved.
function StashScreenContent() {
    const router = useRouter();
    const insets = useSafeAreaInsets();
    const { user } = useAuth();
    const userId = user?.id ?? (STASH_PET_DEMO ? 'demo' : null);
    // The scene is a night sky on every theme, so the clock over it stays light (White's is dark).
    const focused = useIsFocused();
    const { width, height } = useWindowDimensions();
    // An unfolded foldable or an iPad: Stash Bot gets the left half, the tabs the right half.
    const wide = useWideLayout();
    const { state, previous, loading, error, buy, saveLook, reboot, gym, acknowledgeSize, priceOf, minStageOf, refresh, goals, claimGoal, refreshGoals } = useStashPet();
    const { viewerIsPro, openPaywall } = useProStatus();
    const isPro = viewerIsPro || STASH_PET_DEMO;
    // The room: Stash Bot stays on screen and everything else opens under it. Phones only.
    const room = useStashBotRoom(state?.created) && !wide;
    // The name given at sign-up (botOnboarding); "Stash Bot" for a bot never named.
    const botName = useBotName(state?.name);
    const scene = useRef<StashSceneHandle>(null);
    const [tab, setTab] = useState<Tab>('today');
    const [cat, setCat] = useState<Cat>('hat');
    const [open, setOpen] = useState<'gym' | 'habits' | 'memories' | null>(null);
    const [, setThumbTick] = useState(0);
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
    const [night, setNight] = useState(false); // bedtime hours on the scene's clock: awake then, it can be put back to bed
    const [wokeAt, setWokeAt] = useState<number | null>(null);
    // A quick line of its own (dizzy, "Stop!") that shows in the bubble for a moment, before any AI line.
    const [quickSay, setQuickSay] = useState<{ text: string; at: number } | null>(null);
    useEffect(() => { AsyncStorage.getItem(WOKE_KEY).then((v) => { const n = Number(v); if (v && Number.isFinite(n)) setWokeAt(n); }).catch(() => {}); }, []);

    const owned = useMemo(() => new Set(state?.owned ?? []), [state?.owned]);
    // Pro pieces come off while there is no Pro (the rest of the outfit stays).
    const look = draft ?? (isPro ? state?.look ?? DEFAULT_LOOK : withoutProPieces(state?.look ?? DEFAULT_LOOK));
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
        ? 'Based on your recent spending, Stash Bot has gotten a little rounder.'
        : 'Stash Bot has slimmed down. Your progress is showing!') : null;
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

    // ── Stash Bot's mind: it reacts, in its own voice, to how it's treated ─────
    const tabRef = useRef<Tab>(tab);
    tabRef.current = tab;
    const pitchRef = useRef(1);
    const [botMood, setBotMood] = useState<'happy' | 'worried' | 'angry'>('happy');
    const onSay = useCallback((say: BotSay) => {
        scene.current?.fx('talk', { n: Math.min(14, Math.max(3, Math.round(say.text.length / 7))), pitch: pitchRef.current });
        const move = say.move;
        if (move !== 'none') setTimeout(() => scene.current?.fx(move), 1100);
        setBotMood(say.sceneMood);
        if (tabRef.current !== 'today') showToast(say.text); // on Today it is in the bubble
        AccessibilityInfo.announceForAccessibility(say.text);
    }, [showToast]);
    const bot = useStashBot(state, onSay);
    pitchRef.current = bot.soul?.pitch ?? 1;
    const recordRef = useRef(bot.record);
    recordRef.current = bot.record;
    const rec = useCallback<typeof bot.record>((kind, extra) => recordRef.current(kind, extra), []);
    // A burst of taps is one event: a few are pats, a lot in a row is poking.
    const taps = useRef<{ n: number; timer: ReturnType<typeof setTimeout> | null }>({ n: 0, timer: null });
    const countTap = useCallback(() => {
        const tp = taps.current;
        tp.n += 1;
        if (tp.timer) clearTimeout(tp.timer);
        tp.timer = setTimeout(() => { const n = tp.n; tp.n = 0; tp.timer = null; rec(n >= 6 ? 'poke' : 'pet', { n }); }, 1500);
    }, [rec]);
    useEffect(() => () => { if (taps.current.timer) clearTimeout(taps.current.timer); }, []);

    // Drop an unpaid try-on when the saved look changes underneath it.
    useEffect(() => { if (draft && state && sameLook(draft, state.look)) setDraft(null); }, [state, draft]);

    // ── what the last sync changed: points, growing up, shutting down ──────────
    useEffect(() => {
        if (!state) return;
        // What Stash Bot notices: payouts, its battery, growing up, your habits.
        state.events.forEach((e) => {
            if (e.reason === 'daily_log') { rec('log'); if (room) setTimeout(() => scene.current?.fx('catch', { id: `log-${state.today}` }), 1100); } // it catches what you logged
            else if (e.reason === 'goal_deposit') rec('goal');
            else if (e.reason === 'week_under_budget') rec('week_good');
        });
        const draining = state.life === 'low' || state.life === 'glitch' || state.life === 'critical';
        if (draining && (!opened.current || (previous && previous.life !== state.life))) rec('battery', { what: state.life, n: state.daysSinceLog });
        if (previous && previous.stage !== state.stage && state.lifetime > previous.lifetime) rec('grew', { what: STAGE_NAMES[state.stage] });
        if (!opened.current && !state.dead) {
            if (budgetMood(state.habits) === 'over') rec('over_budget');
            if ((state.habits?.mealsOut ?? 0) >= 6) rec('eating_out');
            if ((state.habits?.saves ?? 0) >= 2) rec('saving');
        }
        if (!opened.current) {
            opened.current = true;
            track('stash_opened', { stage: state.stage, battery: state.life, points: Math.min(state.balance, 1000000), first: state.created });
            if (!sizeReveal && !state.dead && budgetMood(state.habits) === 'over') setTimeout(() => scene.current?.fx('cross'), 1400); // it lets you know
        }
        const reaction = !sizeReveal && !state.dead && !state.created ? habitReaction(previous?.habits ?? null, state.habits) : null;
        if (reaction) setTimeout(() => scene.current?.fx(reaction), 2600);
        if (state.created) {
            showToast(t('Meet Stash Bot. Keep it alive by logging. If it dies, it’s gone for good.'));
            setTimeout(() => scene.current?.fx('wave'), 900);
        } else if (state.earned > 0 && !sizeReveal) {
            const reasons: Record<string, string> = {
                daily_log: t('+{n} for logging your spending'),
                goal_deposit: t('+{n} for adding to a goal'),
                week_under_budget: t('+{n} for a week under budget'),
                pro_daily: t('+{n} Pro bonus for opening the app'),
                daily_goal: t('+{n} for today’s goal'),
                weekly_goal: t('+{n} for a weekly goal'),
            };
            const top = state.events.find((e) => e.reason !== 'welcome');
            showToast(top ? fillTokens(reasons[top.reason] ?? t('+{n} Stash Bucks'), { '{n}': String(state.earned) }) : fillTokens(t('+{n} Stash Bucks'), { '{n}': String(state.earned) }));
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
            setTimeout(() => showToast(fillTokens(t('Stash Bot grew up. It’s a {stage} now.'), { '{stage}': t(STAGE_NAMES[state.stage]) })), 1600);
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

    // Share Stash Bot: a friend who signs up with the link unlocks the invite piece (the server grants it).
    const shareBot = useCallback(async () => {
        Haptics.selectionAsync().catch(() => {});
        track('stash_shared', { has_invite_item: owned.has(INVITE_ITEM_KEY) });
        if (await shareStashBotInvite()) {
            showToast(owned.has(INVITE_ITEM_KEY) ? t('Sent. Thanks for sharing Stash Bot.') : t('Sent. When your friend signs up, the Propeller cap is yours.'));
        }
    }, [owned, showToast]);

    const pick = useCallback((item: StashCatalogItem) => {
        if (!state || dead) { scene.current?.fx('shake'); return; }
        if (item.founder && !owned.has(itemKey(item))) return; // never offered, never tried on
        if (item.invite && !owned.has(itemKey(item))) { void shareBot(); return; } // locked until a friend joins
        if (item.pro && !isPro) {
            // Pro pieces are never tried on without Pro: the tap opens the upgrade instead.
            Haptics.selectionAsync().catch(() => {});
            track('stash_pro_item_tapped', { kind: item.kind, item_id: item.id });
            openPaywall('stash_bot_pro_item');
            return;
        }
        const need = minStageOf(itemKey(item));
        if (!fitsStage({ ...item, minStage: need }, stage)) {
            scene.current?.fx('shake');
            Haptics.notificationAsync(Haptics.NotificationFeedbackType.Warning).catch(() => {});
            showToast(fillTokens(t('Stash Bot can wear this once it grows to {stage}.'), { '{stage}': t(STAGE_NAMES[need]) }));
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
        if (unownedPaidKeys(next, owned, priceOf).length === 0) { queueSave(next); rec('dress', { what: item.name }); void claimGoal('dress'); }
    }, [state, dead, isPro, openPaywall, shareBot, minStageOf, stage, look, owned, priceOf, queueSave, showToast, rec, claimGoal]);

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
            const msg = r.reason === 'not_enough_points' ? t('You need more Stash Bucks for this.')
                : r.reason === 'too_young' ? t('Stash Bot is too young for this one.')
                : r.reason === 'offline' ? t('You’re offline. Try again when you’re back online.')
                : t('That didn’t work. Please try again.');
            showToast(msg);
            return;
        }
        track('stash_item_bought', { kind: pendingItem.kind, item_id: pendingItem.id, cost_points: Math.min(price, 100000), stage });
        Haptics.notificationAsync(Haptics.NotificationFeedbackType.Success).catch(() => {});
        scene.current?.fx('buy');
        showToast(fillTokens(t('{item} is yours.'), { '{item}': t(pendingItem.name) }));
        rec('gift', { what: pendingItem.name, n: price });
        const nowOwned = new Set([...owned, key]);
        if (unownedPaidKeys(look, nowOwned, priceOf).length === 0) { void saveLook(look); void claimGoal('dress'); }
    }, [pendingItem, state, busy, priceOf, buy, stage, showToast, owned, look, saveLook, rec, claimGoal]);

    const onReboot = useCallback(() => {
        if (!state || busy) return;
        const go = async () => {
            setBusy(true);
            const lost = await reboot();
            setBusy(false);
            if (lost === null) { showToast(t('That didn’t work. Please try again.')); return; }
            track('stash_rebooted', { points_lost: Math.min(lost, 1000000), reboots: Math.min(state.reboots + 1, 1000) });
            setTimeout(() => showToast(t('Meet your new Stash Bot. It’s nothing like the last one.')), 2000);
        };
        // Always ask: the old bot, its things and its memories can't come back.
        Alert.alert(
            t('Start a new Stash Bot?'),
            t('The old one can’t come back. You start from scratch: no Stash Bucks, no clothes and no memories.'),
            [{ text: t('Cancel'), style: 'cancel' }, { text: t('Start over'), style: 'destructive', onPress: () => { void go(); } }],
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
        rec('gym', { what: workout.label });
        Haptics.notificationAsync(Haptics.NotificationFeedbackType.Success).catch(() => {});
        showToast(t('Workout complete. Come back tomorrow for a consistency bonus.'));
        void refreshGoals(); // a workout can finish today's goal or a weekly one
    }, [gym, stage, habits?.mealsOut, showToast, rec, refreshGoals]);
    const onGym = useCallback((w: StashWorkout) => {
        if (!state || busy || activeWorkout.current || sizeReveal) return;
        if (gymBlock) {
            showToast(gymBlock === 'baby' ? fillTokens(t('Stash Bot needs arms for the gym. They grow at {n} Stash Bucks.'), { '{n}': pts(STAGE_AT.kid) })
                : gymBlock === 'points' ? fillTokens(t('You need {n} more Stash Bucks'), { '{n}': pts(gymCost - state.balance) })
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
        if (e.type === 'ready') scene.current?.invites(room && tabRef.current === 'today');
        else if (e.type === 'tap') {
            if (!asleep && !dead && e.part !== 'play') countTap(); // a tap while asleep wakes it: that one is remembered on its own
            if (!asleep && !dead && (e.part === 'pat' || e.part === 'head')) void claimGoal('pat');
            Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Light).catch(() => {});
            track('stash_tapped', { part: ['head', 'body', 'arm', 'antenna', 'slot', 'item', 'plant', 'leg'].includes(e.part) ? e.part : 'body' });
        } else if (e.type === 'invite') {
            if (!e.open) return;
            const fresh = Date.now() - lastInvite.current > 6000;
            lastInvite.current = Date.now();
            if (fresh) showToast(e.name === 'highFive' ? t('Tap to high five') : e.name === 'peekaboo' ? t('Tap to say boo') : t('Tap the ball to send it back'));
        } else if (e.type === 'rally') {
            Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Medium).catch(() => {});
            if (e.n >= 2) showToast(fillTokens(t('{n} in a row!'), { '{n}': String(e.n) }));
        } else if (e.type === 'combo') {
            Haptics.notificationAsync(Haptics.NotificationFeedbackType.Success).catch(() => {});
            if (e.name === 'highFive') { highFives.current += 1; if (userId) AsyncStorage.setItem(scopedKey(HIGH_FIVES_KEY, userId), String(highFives.current)).catch(() => {}); }
        } else if (e.type === 'sequenceDone') {
            if (!e.completed && (e.reason === 'battery' || e.reason === 'asleep') && ['highFive', 'throwBall', 'ballBonk', 'peekaboo'].includes(e.name)) showToast(t('Stash Bot is too tired to play.'));
        } else if (e.type === 'error') { track('stash_scene_error', { reason: e.reason || 'unknown' }); void finishWorkout(false);
        } else if (e.type === 'sizeComplete') {
            if (e.id === sizeReveal?.id) acknowledgeSize(bodySize);
        } else if (e.type === 'workoutComplete') { void finishWorkout(e.completed);
        } else if (e.type === 'faceThumbs') setFaceThumbs({ led: e.led, thumbs: e.thumbs });
        else if (e.type === 'itemThumbs') { Object.entries(e.thumbs).forEach(([id, uri]) => { if (itemThumbs.get(id)?.uri !== uri) itemThumbs.set(id, { uri }); }); setThumbTick((n) => n + 1); }
        else if (e.type === 'bedtime') {
            setAsleep(e.asleep);
            if (!e.asleep && e.wokeAt) AsyncStorage.setItem(WOKE_KEY, String(e.wokeAt)).catch(() => {});
            if (!e.asleep && e.wokeAt && Date.now() - e.wokeAt < 5000) rec('woke', { hour: new Date().getHours() }); // you woke it up
        } else if (e.type === 'night') setNight(e.on);
        else if (e.type === 'annoyed') {
            // Too many taps: dizzy first, then cross. The poke itself is remembered by countTap.
            const text = e.level === 2 ? t('Stop! That’s enough.') : t('Whoa… my head is spinning.');
            if (e.level === 2) {
                scene.current?.fx('shout', { text: t('Stop!') });
                Haptics.notificationAsync(Haptics.NotificationFeedbackType.Warning).catch(() => {});
                setBotMood('angry'); setTimeout(() => setBotMood('happy'), 6000);
            }
            setQuickSay({ text, at: Date.now() });
            if (tabRef.current !== 'today') showToast(text);
            AccessibilityInfo.announceForAccessibility(text);
        }
    }, [acknowledgeSize, bodySize, sizeReveal?.id, finishWorkout, asleep, dead, countTap, rec, claimGoal, showToast, room, userId]);
    useEffect(() => { if (!quickSay) return; const id = setTimeout(() => setQuickSay(null), 4500); return () => clearTimeout(id); }, [quickSay]);

    // At night Stash Bot gets out of bed to be dressed (tired and yawning) and goes back after.
    useEffect(() => { scene.current?.dressing(tab === 'dress'); }, [tab]);
    // Woken at night: put it back to bed. It then sleeps the rest of the night, even when you come back.
    const tuckIn = useCallback(() => {
        Haptics.selectionAsync().catch(() => {});
        setWokeAt(null);
        AsyncStorage.removeItem(WOKE_KEY).catch(() => {});
        scene.current?.tuckIn();
    }, []);

    useEffect(() => { if (tab === 'dress' && cat === 'face' && faceThumbs?.led !== look.led) scene.current?.requestFaceThumbs(look.led); }, [tab, cat, look.led, faceThumbs?.led]);
    // 3D pictures for the category on show, only the ones not drawn yet.
    useEffect(() => {
        if (tab !== 'dress' || !isSlot(cat) || !canShowStash3D()) return;
        const ids = shopItems(WEAR[cat], owned).map((i) => i.id).filter((id) => !itemThumbs.has(id));
        if (ids.length) scene.current?.requestItemThumbs(ids);
    }, [tab, cat, owned]);

    const openTab = useCallback((next: Tab) => {
        setTab(next);
        Haptics.selectionAsync().catch(() => {});
        track('stash_tab_opened', { tab: next === 'dress' ? catTab(cat) : next });
        scene.current?.focus(next === 'dress' ? catFocus(cat) : 'all');
    }, [cat]);

    // Leaving a sheet drops anything only tried on: it was never bought.
    const closeSheet = useCallback(() => {
        if (pending.length) setDraft(null);
        openTab('today');
    }, [pending.length, openTab]);
    useEffect(() => {
        if (!room || tab === 'today') return;
        const sub = BackHandler.addEventListener('hardwareBackPress', () => { closeSheet(); return true; });
        return () => sub.remove();
    }, [room, tab, closeSheet]);
    useEffect(() => { if (dead) setTab('today'); }, [dead]);

    // ── games: you start one from Play, or Stash Bot offers one ──────────────────
    const highFives = useRef(0);
    const lastInvite = useRef(0); // one prompt per game: its later turns follow within seconds
    useEffect(() => {
        highFives.current = 0;
        if (!userId) return;
        let alive = true;
        void readScoped(HIGH_FIVES_KEY, userId).then((v) => { if (alive) highFives.current = Number(v) || 0; });
        return () => { alive = false; };
    }, [userId]);
    useEffect(() => { scene.current?.invites(room && tab === 'today'); }, [room, tab]); // not while you're busy in a sheet
    const startGame = useCallback((name: 'highFive' | 'throwBall' | 'peekaboo') => {
        Haptics.selectionAsync().catch(() => {});
        lastInvite.current = 0;
        setTab('today');
        scene.current?.focus('all');
        setTimeout(() => scene.current?.fx(name, { id: `${name}-${Date.now()}`, familiar: name === 'highFive' && highFives.current >= 3 }), 260);
    }, []);

    const openCat = useCallback((next: Cat) => {
        if (next === cat) return;
        Haptics.selectionAsync().catch(() => {});
        if (catTab(next) !== catTab(cat)) track('stash_tab_opened', { tab: catTab(next) });
        setCat(next);
        scene.current?.focus(catFocus(next));
    }, [cat]);

    const toggle = useCallback((which: 'gym' | 'habits' | 'memories') => {
        Haptics.selectionAsync().catch(() => {});
        setOpen((o) => (o === which ? null : which));
    }, []);

    const toggleSound = useCallback(() => {
        setSound((s) => { AsyncStorage.setItem(SOUND_KEY, s ? 'off' : 'on').catch(() => {}); return !s; });
    }, []);

    // ── layout ─────────────────────────────────────────────────────────────────
    // Dressing up shrinks the stage a little (the camera is close on the part being dressed),
    // so the shop below gets the room.
    const sceneH = tab !== 'today'
        ? Math.max(250, Math.min(height * 0.34, width * 0.9))
        : Math.max(300, Math.min(height * 0.44, width * 1.1));
    // A moment (a cheer) wins, then how Stash Bot feels about you, then your habits.
    const status = { stage, life, mood: dead ? 'happy' as const : mood !== 'happy' ? mood : botMood !== 'happy' ? botMood : moodFromHabits(habits) };
    const battLine = state ? moodLine(state) : null;
    const topHabit = lines[0];
    const ml = asleep ? { tag: t('Asleep'), text: t('Shh… Stash Bot is asleep. Tap it to wake it up.'), tone: 'ok' as const } : battLine;
    const grow = state ? nextStage(state.lifetime) : null;
    // Wide: the left half (the fold on a foldable) holds Stash Bot, the right half the tabs.
    const stageW = Math.floor(width / 2);
    // The right half less its safe-area padding and its 1pt divider (styles.panelWide), so a row of tiles never wraps.
    const listW = wide ? width - stageW - insets.right - 1 : width;
    // Tiles fill the row edge to edge: n columns share the width less the (n - 1) gaps of styles.grid.
    const gutter = 20;
    const colW = (n: number) => Math.floor((listW - gutter * 2 - GRID_GAP * (n - 1)) / n);
    const wearW = colW(2);
    const faceW = colW(3);
    const swatchW = colW(4);
    const faceSources = useMemo(() => Object.fromEntries(Object.entries(faceThumbs?.thumbs ?? {}).map(([id, uri]) => [id, { uri }])), [faceThumbs]);
    const itemsBought = state ? state.owned.filter((k) => { const i = ALL_ITEMS.find((x) => itemKey(x) === k); return priceOf(k) > 0 && !i?.founder && !i?.invite; }).length : 0; // granted pieces stay
    const tomb = bot.tomb;
    // The bubble: a quick line of its own (dizzy, "Stop!") wins for a moment over its last line.
    const sayText = quickSay && (!bot.say || bot.say.at < quickSay.at) ? quickSay.text : bot.say?.text ?? null;
    const tombName = tomb && tomb.lifeNo > 1 ? `Stash Bot ${roman(tomb.lifeNo)}` : 'Stash Bot';
    const tombDate = (ms: number) => new Date(ms).toLocaleDateString(undefined, { day: 'numeric', month: 'short', year: 'numeric' });
    const tombScene = tomb ? { name: tombName, dates: `${tombDate(tomb.bornAt)} – ${tombDate(tomb.diedAt)}`, epitaph: tomb.epitaph } : null;

    const tileState = (item: StashCatalogItem) => {
        const key = itemKey(item);
        const price = priceOf(key);
        const on = item.kind === 'shell' ? look.colour === item.id : item.kind === 'led' ? look.led === item.id : item.kind === 'face' ? look.face === item.id : look.wear[item.kind as StashSlot] === item.id;
        const proLocked = !!item.pro && !isPro;
        const inviteLocked = !!item.invite && !owned.has(key);
        const locked = proLocked || inviteLocked || !fitsStage({ ...item, minStage: minStageOf(key) }, stage);
        const isOwned = (price === 0 && !proLocked) || owned.has(key);
        return { on, locked, proLocked, inviteLocked, isOwned, price, need: minStageOf(key) };
    };

    const renderTile = (item: StashCatalogItem) => {
        const s = tileState(item);
        const kind = item.kind === 'shell' || item.kind === 'led' ? 'swatch' : item.kind === 'face' ? 'face' : 'wear';
        const w = kind === 'wear' ? wearW : kind === 'face' ? faceW : swatchW;
        const trying = s.on && !s.isOwned;
        // One short word or the price under the picture; a tick on the picture shows what Stash has on.
        const meta = s.inviteLocked ? t('Invite a friend') : item.invite && !s.on ? t('Unlocked') : s.proLocked ? t('With Pro') : trying ? t('Trying on') : s.on && kind !== 'wear' ? t('In use') : item.pro ? t(kind === 'wear' ? 'Free with Pro' : 'Free') : s.isOwned ? (s.price === 0 ? t('Free') : t('Owned')) : pts(s.price);
        const priced = !trying && !s.isOwned && !s.proLocked && !s.inviteLocked;
        let art: React.ReactNode = null;
        if (item.kind === 'shell') art = <View style={[styles.swatch, keepColors({ backgroundColor: item.hex, borderColor: item.id === 'black' || item.id === 'graphite' ? 'rgba(226,232,240,0.35)' : item.shade })]} />;
        else if (item.kind === 'led') art = <View style={[keepColors({ ...styles.ledSwatch, backgroundColor: item.hex, shadowColor: item.hex })]} />;
        else if (item.kind === 'face') {
            const src = faceSources[item.id];
            // The pictures are drawn by the 3D scene, so they arrive once it has loaded; a spinner until then.
            art = src ? <Image source={src} style={styles.faceThumb} />
                : canShowStash3D() ? <ActivityIndicator color={C.muted} /> : null;
        } else {
            const src = itemThumbs.get(item.id);
            const xml = src ? null : stashItemIconXml(item.id); // flat icon until the 3D picture arrives, or on a build without 3D
            art = src ? <Image source={src} style={styles.itemThumb} resizeMode="contain" accessibilityIgnoresInvertColors />
                : xml ? <SvgXml xml={xml} width={64} height={51} /> : null;
        }
        const a11y = `${t(item.name)}, ${s.inviteLocked ? t('Invite a friend to unlock. Opens sharing') : s.proLocked ? t('Pro only. Opens Stash Pro') : s.locked ? fillTokens(t('unlocks at {stage}'), { '{stage}': t(STAGE_NAMES[s.need]) }) : s.on ? (trying ? t('Trying on') : t(kind === 'wear' ? 'Wearing' : 'In use')) : priced ? fillTokens(t('{n} Stash Bucks'), { '{n}': pts(s.price) }) : meta}`;
        return (
            <Pressable
                key={itemKey(item)}
                onPress={() => pick(item)}
                style={({ pressed }) => [{ width: w }, styles.tile, s.locked && !s.proLocked && !s.inviteLocked && styles.tileLocked, pressed && { transform: [{ scale: 0.97 }] }]}
                accessibilityRole="button"
                accessibilityState={{ selected: s.on, disabled: s.locked && !s.proLocked && !s.inviteLocked }}
                accessibilityLabel={a11y}
                ph-label={`stash.item.${item.kind}.${item.id}`}
            >
                <View style={[styles.art, kind === 'wear' ? { height: Math.round(wearW * 0.74) } : kind === 'face' ? styles.artFace : styles.artSwatch, s.on && styles.artOn, trying && styles.artTrying]}>
                    {art}
                    {s.on && s.isOwned ? <View style={styles.tick}><Check size={13} color={C.onAccent} strokeWidth={3.2} /></View> : null}
                    {item.invite ? <View style={[styles.proBadge, styles.inviteBadge]}><Gift size={11} color="#ffffff" strokeWidth={2.6} /></View> : null}
                    {item.pro ? <View style={[styles.proBadge, s.proLocked && styles.proBadgeLocked]}><Text style={[styles.proBadgeText, s.proLocked && { color: C.goldText }]} translate={false} maxFontSizeMultiplier={FIXED_MAX_SCALE}>PRO</Text></View> : null}
                </View>
                <View style={[styles.tileText, kind !== 'wear' && styles.tileTextCenter]}>
                    <Text style={[styles.tileName, kind !== 'wear' && styles.tileNameSmall]} numberOfLines={1}>{item.name}</Text>
                    {priced ? (
                        <View style={styles.price}>
                            <CoinIcon size={12} />
                            <Text style={[styles.tileMeta, !s.locked && { color: C.goldText }]} translate={false}>{meta}</Text>
                        </View>
                    ) : <Text style={[styles.tileMeta, (trying || item.pro || item.invite) && { color: C.goldText }]} numberOfLines={1} translate={false}>{meta}</Text>}
                </View>
            </Pressable>
        );
    };

    // Pro pieces first (Pro users wear them free; without Pro they sit under "With Pro"), then what
    // Stash can have now, then the rest grouped by the stage that unlocks them.
    const renderShop = (items: readonly StashCatalogItem[]) => {
        const pro: StashCatalogItem[] = [];
        const invite: StashCatalogItem[] = [];
        const ready: StashCatalogItem[] = [];
        const later = new Map<string, StashCatalogItem[]>();
        items.forEach((i) => {
            const s = tileState(i);
            if (i.invite) invite.push(i);
            else if (i.pro) pro.push(i);
            else if (!s.locked) ready.push(i);
            else later.set(s.need, [...(later.get(s.need) ?? []), i]);
        });
        return (
            <>
                {pro.length ? (
                    <View style={{ gap: 10 }}>
                        <Text style={[styles.label, { color: C.goldText }]} translate={false}>{isPro ? t('Pro: yours free') : t('With Pro')}</Text>
                        <View style={styles.grid}>{pro.map(renderTile)}</View>
                    </View>
                ) : null}
                {invite.length ? (
                    <View style={[{ gap: 10 }, pro.length > 0 && styles.labelGap]}>
                        <Text style={[styles.label, { color: C.goldText }]} translate={false}>{invite.every((i) => owned.has(itemKey(i))) ? t('Yours for bringing a friend') : t('Invite a friend to unlock')}</Text>
                        <View style={styles.grid}>{invite.map(renderTile)}</View>
                    </View>
                ) : null}
                {ready.length ? <View style={[styles.grid, (pro.length > 0 || invite.length > 0) && styles.labelGap]}>{ready.map(renderTile)}</View> : null}
                {[...later.entries()].map(([need, list]) => (
                    <View key={need} style={{ gap: 10 }}>
                        <Text style={[styles.label, ready.length > 0 && styles.labelGap]} translate={false}>{fillTokens(t('Unlocks at {stage}'), { '{stage}': t(STAGE_NAMES[need as keyof typeof STAGE_NAMES]) })}</Text>
                        <View style={styles.grid}>{list.map(renderTile)}</View>
                    </View>
                ))}
            </>
        );
    };

    // ── the one primary action ──────────────────────────────────────────────────
    let primary: { label: string; onPress: () => void; disabled?: boolean; tone?: 'light'; reward?: number } | null = null;
    if (state && dead) primary = { label: t('Start a new Stash Bot'), onPress: onReboot, tone: 'light' };
    else if (state && pendingItem) {
        const price = priceOf(itemKey(pendingItem));
        primary = state.balance >= price
            ? { label: fillTokens(t('Buy {item} for {n} Stash Bucks'), { '{item}': t(pendingItem.name), '{n}': pts(price) }), onPress: () => { void onBuy(); } }
            : { label: fillTokens(t('You need {n} more Stash Bucks'), { '{n}': pts(price - state.balance) }), onPress: () => scene.current?.fx('shake'), disabled: true };
    }

    // What each of today's goals asks you to do (a pat is done on Stash Bot itself).
    const openGoals = useCallback(() => router.navigate('/(tabs)/goals' as never), [router]);
    const goalAction: Record<string, (() => void) | undefined> = {
        pat: undefined, log: logToday, dress: () => openTab('dress'), gym: () => (room ? openTab('gym') : setOpen('gym')), goal: openGoals,
    };
    const todayGoal = goals?.today ?? null;
    if (!primary && state && tab === 'today') {
        // Keeping Stash Bot charged comes first; then today's goal; then dressing it up. Not every day
        // has spending in it, so logging is no longer the button every day.
        const act = todayGoal && !todayGoal.done ? goalAction[todayGoal.goal] : undefined;
        primary = life !== 'ok' || (!goals && !state.loggedToday) ? { label: t('Log today’s spending'), onPress: logToday, reward: state.loggedToday ? undefined : 10 }
            : room && night && !asleep ? { label: t('Put Stash Bot to bed'), onPress: tuckIn }
            : act && todayGoal ? { label: t(DAILY_GOAL_LABELS[todayGoal.goal].label), onPress: act, reward: todayGoal.points }
            // In the room the Dress up door already goes there: no second way to the same place.
            : room ? null
            : { label: t('Dress up Stash Bot'), onPress: () => openTab('dress') };
    }

    type EarnRow = { id: string; label: string; points: number; done: boolean; note?: string; onPress?: () => void };
    // Any day you do these, they pay (the first ways to earn, still there).
    const anyDayRows: EarnRow[] = state ? [
        { id: 'log', label: t('Log today’s spending'), points: 10, done: state.loggedToday, note: goals ? t('On any day you spend') : undefined, onPress: logToday },
        { id: 'goal', label: t('Add money to a goal'), points: 20, done: state.goalToday, onPress: openGoals },
        ...(isPro ? [{ id: 'pro', label: t('Open the app'), points: PRO_DAILY_POINTS, done: !!state.proToday, note: t('Pro bonus, every day') }] : []),
    ] : [];
    const weekRows: EarnRow[] = state && goals ? [
        ...goals.week.goals.map((g) => ({
            id: `week:${g.goal}`, label: t(WEEKLY_GOAL_LABELS[g.goal]), points: g.points, done: g.done,
            note: g.done ? t('Done this week') : fillTokens(t('{n} of {total} so far'), { '{n}': String(g.progress), '{total}': String(g.target) }),
        })),
        { id: 'week', label: t('Stay under budget this week'), points: 50, done: false, note: t('Paid on Monday') },
    ] : [];
    const earnGroups: { title: string | null; rows: EarnRow[] }[] = state && goals && todayGoal ? [
        { title: t('Today’s goal'), rows: [{ id: `today:${todayGoal.goal}`, label: t(DAILY_GOAL_LABELS[todayGoal.goal].label), points: todayGoal.points, done: todayGoal.done, note: todayGoal.done ? t('Done. A new goal tomorrow.') : t(DAILY_GOAL_LABELS[todayGoal.goal].note), onPress: goalAction[todayGoal.goal] }] },
        { title: t('This week'), rows: weekRows },
        { title: t('Any day'), rows: anyDayRows },
    ] : [{ title: null, rows: [...anyDayRows.slice(0, 2), { id: 'week', label: t('Stay under budget this week'), points: 50, done: false, note: t('Paid on Monday') }, ...anyDayRows.slice(2)] }];
    const gymNote = workingOut ? t('Workout in progress…') : gymBlock === 'limit' || gymBlock === 'done' ? t('Done for today. Come back tomorrow.') : gymBlock === 'baby' ? fillTokens(t('Stash Bot needs arms first. They grow at {n} Stash Bucks.'), { '{n}': pts(STAGE_AT.kid) }) : gymBlock === 'charge' ? t('Log today’s spending') : newWorkoutRules ? t('Daily consistency counts more than extra sessions.') : body.round > 0 ? t('Works off some of the eating out') : t('Keeps Stash Bot strong');
    const gymOff = busy || workingOut || !!sizeReveal || !!gymBlock;

    const earnList = earnGroups.map((group) => (
        <View key={group.title ?? 'earn'} style={styles.card}>
            {group.title ? <Text style={styles.cardHead} translate={false} accessibilityRole="header">{group.title}</Text> : null}
            {group.rows.map((row, i, earnRows) => {
                const inner = (
                    <>
                        <View style={[styles.check, row.done && styles.checkDone]}>{row.done ? <Check size={13} color={C.onAccent} strokeWidth={3.2} /> : null}</View>
                        <View style={{ flex: 1 }}>
                            <Text style={[styles.rowText, row.done && { color: C.muted }]} translate={false}>{row.label}</Text>
                            {row.note ? <Text style={styles.rowNote} translate={false}>{row.note}</Text> : null}
                        </View>
                        <Text style={[styles.rowPts, row.done && { color: C.muted }]} translate={false}>+{row.points}</Text>
                        {row.onPress && !row.done ? <ChevronRight size={18} color={C.muted} style={I18nManager.isRTL ? styles.chevronRtl : undefined} /> : null}
                    </>
                );
                const rowStyle = [styles.earnRow, i < earnRows.length - 1 && styles.divider];
                return row.onPress && !row.done ? (
                    <Pressable key={row.id} onPress={row.onPress} style={({ pressed }) => [rowStyle, pressed && { opacity: 0.7 }]} accessibilityRole="button" accessibilityLabel={`${earnsLabel(row.label, row.points)}${row.note ? ` ${row.note}` : ''}`}>{inner}</Pressable>
                ) : <View key={row.id} style={rowStyle} accessible accessibilityLabel={`${earnsLabel(row.label, row.points, row.done)}${row.note ? ` ${row.note}` : ''}`}>{inner}</View>;
            })}
        </View>
    ));
    const shareRow = (
        <View style={styles.card}>
            <Pressable onPress={() => { void shareBot(); }} style={({ pressed }) => [styles.earnRow, pressed && { opacity: 0.7 }]} accessibilityRole="button" accessibilityLabel={t('Share Stash Bot')} ph-label="stash.share">
                <View style={styles.rowIcon}><Gift size={14} color={C.gold} /></View>
                <View style={{ flex: 1 }}>
                    <Text style={styles.rowText} translate={false}>{t('Share Stash Bot')}</Text>
                    <Text style={styles.rowNote} translate={false}>{owned.has(INVITE_ITEM_KEY) ? t('You unlocked the Propeller cap. Thanks for bringing a friend!') : t('When a friend signs up with your link, you unlock the Propeller cap.')}</Text>
                </View>
                <ChevronRight size={18} color={C.muted} style={I18nManager.isRTL ? styles.chevronRtl : undefined} />
            </Pressable>
        </View>
    );
    const gymControls = (
        <>
        {newWorkoutRules && stage !== 'baby' ? <Text style={styles.rowNote} translate={false}>{fillTokens(t('Fitness progress: {n}/{total} · Daily streak: {days}'), { '{n}': String((habits?.gymEffort ?? 0) % FITNESS_STEP), '{total}': String(FITNESS_STEP), '{days}': String(habits?.gymStreak ?? 0) })}</Text> : null}
        <View style={styles.workouts}>
            {WORKOUTS.map((w) => (
                <Pressable
                    key={w.id}
                    onPress={() => { onGym(w); }}
                    disabled={gymOff}
                    accessibilityState={{ disabled: gymOff }}
                    style={({ pressed }) => [styles.workout, gymOff && { opacity: 0.45 }, pressed && { opacity: 0.7 }]}
                    accessibilityRole="button"
                    accessibilityLabel={`${t(w.label)}, ${t('Take Stash Bot to the gym')}`}
                    ph-label={`stash.gym.${w.id}`}
                >
                    <Text style={styles.workoutEmoji} translate={false}>{w.emoji}</Text>
                    <Text style={styles.workoutText} numberOfLines={1} translate={false}>{t(w.label)}</Text>
                </Pressable>
            ))}
        </View>
        {newWorkoutRules && stage !== 'baby' ? <Disclosure title="How workouts count"><Text style={styles.rowNote}>12 fitness points offset one body size. First daily workout: +4; consecutive-day bonus: +2; extras: +1. Progress counts for 14 days. Daily limit: 12 fitness points.</Text></Disclosure> : null}
        </>
    );

    // The name and growth line, and Stash Bot's speech bubble: under the tabs on a phone,
    // under Stash Bot on a wide screen.
    const growthLine = state ? (
        <View style={styles.growth}>
            {/* Messages take this line's place for a moment: it never scrolls, so a message
                can't land on Stash Bot or on a button. It keeps the line's height, so nothing jumps. */}
            {note ? (
                <View style={[styles.growthToast, { minHeight: growthH }]} accessibilityLiveRegion="polite">
                    <Text style={styles.growthToastText} translate={false} maxFontSizeMultiplier={FIXED_MAX_SCALE}>{note}</Text>
                </View>
            ) : (
                <View style={styles.growthInner} onLayout={(e) => setGrowthH(e.nativeEvent.layout.height)}>
                    <View style={styles.growthTop}>
                        <View style={styles.nameRow}>
                            <Text style={styles.petName} translate={false} maxFontSizeMultiplier={FIXED_MAX_SCALE} numberOfLines={1}>{botName ?? 'Stash Bot'}</Text>
                            <Text style={styles.stageName} translate={false} maxFontSizeMultiplier={FIXED_MAX_SCALE}>{t(STAGE_NAMES[stage])}</Text>
                        </View>
                        <Text style={styles.growthLabel} translate={false} maxFontSizeMultiplier={FIXED_MAX_SCALE}>{grow ? fillTokens(t('{n} Stash Bucks to {stage}'), { '{n}': pts(Math.max(0, grow.at - state.lifetime)), '{stage}': t(STAGE_NAMES[grow.stage]) }) : t('Fully grown')}</Text>
                    </View>
                    <View style={styles.track} accessibilityRole="progressbar" accessibilityValue={{ min: 0, max: 100, now: Math.round((grow?.progress ?? 1) * 100) }}>
                        <View style={[styles.trackFill, { width: `${(grow?.progress ?? 1) * 100}%` }]} />
                    </View>
                </View>
            )}
        </View>
    ) : null;
    const bubble = bot.soul ? (
        <View style={styles.bubble} accessible accessibilityLabel={`${t('Stash Bot says')}: ${sayText ?? ''}. ${bot.feelings ? moodName(bot.feelings.mood) : ''}`}>
            <Text style={[styles.bubbleText, !sayText && { color: C.muted }]} translate={false}>{sayText ?? '…'}</Text>
            <View style={styles.bubbleMeta}>
                <Text style={styles.bubbleWho} numberOfLines={1} translate={false}>{bot.thinking ? t('Thinking…') : `${personalityName(bot.soul)}${bot.feelings && bot.soul.voice !== 'forming' ? ` · ${moodName(bot.feelings.mood)}` : ''}`}</Text>
                <View style={styles.hearts}>
                    {[0, 1, 2, 3, 4].map((i) => <Heart key={i} size={13} color={C.red} fill={i < Math.round((bot.feelings?.love ?? 50) / 20) ? C.red : 'transparent'} strokeWidth={2} />)}
                </View>
            </View>
        </View>
    ) : null;

    // ── the room: says one thing, offers three doors, one button ─────────────────
    const roomSay = asleep || !sayText ? (asleep || ml?.tone === 'ok' ? ml?.text ?? '…' : '…') : sayText;
    const sheetHead = (title: string) => (
        <View style={styles.sheetHead}>
            {note ? (
                <View style={styles.sheetTitleWrap} accessibilityLiveRegion="polite"><Text style={styles.sheetNote} translate={false} maxFontSizeMultiplier={FIXED_MAX_SCALE}>{note}</Text></View>
            ) : (
                <View style={styles.sheetTitleWrap}><Text style={styles.sheetTitle} translate={false} accessibilityRole="header" numberOfLines={1} maxFontSizeMultiplier={FIXED_MAX_SCALE}>{title}</Text></View>
            )}
            <Pressable onPress={closeSheet} style={styles.sheetClose} accessibilityRole="button" accessibilityLabel={t('Close')} ph-label="stash.sheet.close">
                <X size={22} color={C.muted} />
            </Pressable>
        </View>
    );
    const doors: { id: Tab; label: string; Icon: typeof Coins }[] = [
        { id: 'earn', label: t('Earn'), Icon: Coins },
        { id: 'dress', label: t('Dress up'), Icon: Shirt },
        { id: 'gym', label: t('Gym'), Icon: Dumbbell },
        ...(canShowStash3D() ? [{ id: 'play' as Tab, label: t('Play'), Icon: Gamepad2 }] : []), // the games need the 3D bot
    ];
    const roomHome = () => (state ? (
        <ScrollView key="today" contentContainerStyle={[styles.body, !primary && { paddingBottom: Math.max(insets.bottom, 12) + 20 }]} showsVerticalScrollIndicator={false}>
            <View style={styles.roomBubble} accessible accessibilityLabel={`${t('Stash Bot says')}: ${roomSay}`}>
                <View style={styles.roomBubbleTail} />
                <Text style={styles.bubbleText} translate={false}>{roomSay}</Text>
            </View>
            {ml && ml.tone !== 'ok' ? (
                <View style={styles.statusRow} accessible accessibilityLabel={`${fillTokens(t('Battery: {state}'), { '{state}': batteryLabel(life, state.daysSinceLog) })}. ${ml.text}`}>
                    <Battery level={batteryLevel(life, state.daysSinceLog)} />
                    <Text style={[styles.statusText, { color: ml.tone === 'warn' ? C.amber : C.red }]} translate={false}>{ml.text}</Text>
                </View>
            ) : null}
            {note ? (
                <View style={[styles.growthToast, { minHeight: growthH }]} accessibilityLiveRegion="polite">
                    <Text style={styles.growthToastText} translate={false} maxFontSizeMultiplier={FIXED_MAX_SCALE}>{note}</Text>
                </View>
            ) : (
                <Pressable onPress={() => openTab('about')} onLayout={(e) => setGrowthH(e.nativeEvent.layout.height)} style={({ pressed }) => [styles.roomGrowth, pressed && { opacity: 0.7 }]} accessibilityRole="button" accessibilityLabel={`${botName ?? 'Stash Bot'}, ${t(STAGE_NAMES[stage])}`} ph-label="stash.about">
                    <View style={styles.roomGrowthBody}>
                        <View style={styles.growthTop}>
                            <View style={styles.nameRow}>
                                <Text style={styles.roomName} translate={false} maxFontSizeMultiplier={FIXED_MAX_SCALE} numberOfLines={1}>{botName ?? 'Stash Bot'}</Text>
                                <Text style={styles.stageName} translate={false} maxFontSizeMultiplier={FIXED_MAX_SCALE}>{t(STAGE_NAMES[stage])}</Text>
                            </View>
                            {grow ? <Text style={styles.growthLabel} translate={false} maxFontSizeMultiplier={FIXED_MAX_SCALE}>{fillTokens(t('{n} Stash Bucks to {stage}'), { '{n}': pts(Math.max(0, grow.at - state.lifetime)), '{stage}': t(STAGE_NAMES[grow.stage]) })}</Text> : null}
                        </View>
                        <View style={styles.track}><View style={[styles.trackFill, { width: `${(grow?.progress ?? 1) * 100}%` }]} /></View>
                    </View>
                    <ChevronRight size={18} color={C.muted} style={I18nManager.isRTL ? styles.chevronRtl : undefined} />
                </Pressable>
            )}
            <View style={styles.doors} testID="stash-room-doors">
                {doors.map(({ id, label, Icon }) => (
                    <Pressable key={id} onPress={() => openTab(id)} style={({ pressed }) => [styles.door, pressed && { opacity: 0.7 }]} accessibilityRole="button" accessibilityLabel={label} ph-label={`stash.door.${id}`}>
                        <Icon size={24} color={C.goldText} />
                        <Text style={styles.doorText} translate={false} numberOfLines={1} adjustsFontSizeToFit minimumFontScale={0.75} maxFontSizeMultiplier={FIXED_MAX_SCALE}>{label}</Text>
                    </Pressable>
                ))}
            </View>
        </ScrollView>
    ) : null);
    const roomEarn = () => (
        <>
            {sheetHead(t('Earn Stash Bucks'))}
            <ScrollView contentContainerStyle={styles.sheetBody} showsVerticalScrollIndicator={false}>{earnList}</ScrollView>
        </>
    );
    const roomDress = () => (
        <>
            {sheetHead(t('Dress up'))}
            <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={styles.roomCats} style={styles.catsBar}>
                {CATS.map((c) => (
                    <Pressable key={c.id} onPress={() => openCat(c.id)} style={styles.cat} accessibilityRole="tab" accessibilityState={{ selected: cat === c.id }} ph-label={`stash.cat.${c.id}`}>
                        <Text style={[styles.catText, cat === c.id && styles.catTextOn]} maxFontSizeMultiplier={FIXED_MAX_SCALE}>{c.label}</Text>
                        <View style={[styles.catLine, cat === c.id && styles.catLineOn]} />
                    </Pressable>
                ))}
            </ScrollView>
            <ScrollView key={cat} contentContainerStyle={styles.body} showsVerticalScrollIndicator={false}>
                {cat === 'colour' ? renderShop(SHELLS) : cat === 'face' ? renderShop(shopItems(FACES, owned)) : cat === 'light' ? renderShop(LEDS) : renderShop(shopItems(WEAR[cat], owned))}
            </ScrollView>
        </>
    );
    const roomGym = () => (
        <>
            {sheetHead(t('Gym'))}
            <ScrollView contentContainerStyle={styles.sheetBody} showsVerticalScrollIndicator={false}>
                <Text style={styles.statusText} translate={false}>{gymNote}</Text>
                {gymControls}
            </ScrollView>
        </>
    );
    const games: { id: 'highFive' | 'throwBall' | 'peekaboo'; label: string; Icon: typeof Coins }[] = [
        { id: 'highFive', label: t('High five'), Icon: Hand },
        { id: 'throwBall', label: t('Throw the ball'), Icon: Gamepad2 },
        { id: 'peekaboo', label: t('Peekaboo'), Icon: Heart },
    ];
    const roomPlay = () => (
        <>
            {sheetHead(t('Play'))}
            <ScrollView contentContainerStyle={styles.sheetBody} showsVerticalScrollIndicator={false}>
                <View style={styles.card}>
                    {games.map(({ id, label, Icon }, i) => (
                        <Pressable key={id} onPress={() => startGame(id)} style={({ pressed }) => [styles.earnRow, i < games.length - 1 && styles.divider, pressed && { opacity: 0.7 }]} accessibilityRole="button" accessibilityLabel={label} ph-label={`stash.game.${id}`}>
                            <Icon size={20} color={C.goldText} />
                            <Text style={[styles.rowText, { flex: 1 }]} translate={false}>{label}</Text>
                            <ChevronRight size={18} color={C.muted} style={I18nManager.isRTL ? styles.chevronRtl : undefined} />
                        </Pressable>
                    ))}
                </View>
            </ScrollView>
        </>
    );
    const roomAbout = () => (state ? (
        <>
            {sheetHead(botName ?? 'Stash Bot')}
            <ScrollView contentContainerStyle={styles.sheetBody} showsVerticalScrollIndicator={false}>
                {bot.soul ? (
                    <View style={styles.bubbleMeta} accessible accessibilityLabel={personalityName(bot.soul)}>
                        <Text style={styles.bubbleWho} numberOfLines={1} translate={false}>{`${personalityName(bot.soul)}${bot.feelings && bot.soul.voice !== 'forming' ? ` · ${moodName(bot.feelings.mood)}` : ''}`}</Text>
                        <View style={styles.hearts}>
                            {[0, 1, 2, 3, 4].map((i) => <Heart key={i} size={15} color={C.red} fill={i < Math.round((bot.feelings?.love ?? 50) / 20) ? C.red : 'transparent'} strokeWidth={2} />)}
                        </View>
                    </View>
                ) : null}
                {battLine ? (
                    <View style={styles.statusRow} accessible accessibilityLabel={`${fillTokens(t('Battery: {state}'), { '{state}': batteryLabel(life, state.daysSinceLog) })}. ${battLine.text}`}>
                        <Battery level={batteryLevel(life, state.daysSinceLog)} />
                        <Text style={styles.statusText} translate={false}>{battLine.text}</Text>
                    </View>
                ) : null}
                <View style={styles.aboutCard}>
                    <Text style={styles.rowNote}>What Stash Bot picked up</Text>
                    {habits && stage !== 'baby' ? <Text style={styles.rowNote} translate={false}>{fillTokens(t('Body size {n} of {total}'), { '{n}': String(bodySize + 1), '{total}': String(BODY_SIZES.length) })}</Text> : null}
                    {lines.length ? lines.map((l) => (
                        <View key={l.id} style={styles.habitRow} accessible accessibilityLabel={habitText(l)}>
                            <Text style={styles.habitEmoji} translate={false}>{l.emoji}</Text>
                            <Text style={[styles.rowText, styles.habitText, l.tone === 'bad' && { color: '#fca5a5' }, l.tone === 'good' && { color: C.mint }]} translate={false}>{habitText(l)}</Text>
                        </View>
                    )) : <Text style={styles.rowText} translate={false}>{t('Stash Bot copies how you spend. Eat out a lot and it gets round; save and it gets strong.')}</Text>}
                </View>
                {bot.soul ? (
                    <View style={styles.aboutCard}>
                        <Text style={styles.rowNote} translate={false}>{t('What Stash Bot remembers')}</Text>
                        {bot.memories.length ? bot.memories.slice(-8).reverse().map((m, i) => (
                            <Text key={`${m.at}:${i}`} style={styles.rowText} translate={false}>{memoryLabel(m)}</Text>
                        )) : <Text style={styles.rowText} translate={false}>{t('Nothing yet. It’s watching how you treat it.')}</Text>}
                    </View>
                ) : null}
                {shareRow}
                <Text style={styles.rowNote} translate={false}>{t('Logging charges Stash Bot. After 7 days without a log it dies, and it’s gone for good: its Stash Bucks, clothes and memories go with it.')}</Text>
            </ScrollView>
        </>
    ) : null);
    // Built only for the sheet on show, and only in the room.
    const roomPanel = !room ? null : tab === 'earn' ? roomEarn() : tab === 'dress' ? roomDress() : tab === 'gym' ? roomGym() : tab === 'play' ? roomPlay() : tab === 'about' ? roomAbout() : roomHome();

    return (
        <View style={[styles.screen, wide && styles.screenWide]}>
            {/* Only on a phone, where the scene is all that sits under the status bar; it goes back to the app's own on leaving.
                React Native's barStyle, not expo's style="light": the White theme turns that one dark (lib/theme/applyTheme). */}
            {focused && !wide ? <StatusBar barStyle="light-content" /> : null}
            <View style={wide ? { width: stageW } : { height: sceneH + insets.top + (room ? ROOM_OVERLAP : 0) }} testID="stash-stage">
              <View style={wide ? styles.sceneWide : StyleSheet.absoluteFill}>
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
                    tomb={tombScene}
                    onEvent={onSceneEvent}
                    style={StyleSheet.absoluteFill}
                    accessibilityLabel={fillTokens(t('Stash Bot, {stage}.'), { '{stage}': t(dead ? 'Shut down' : STAGE_NAMES[stage]) })}
                />
                <View style={[styles.hud, { top: insets.top + 4 }, wide && { left: 12 + insets.left }]} pointerEvents="box-none">
                    <Pressable onPress={() => (room && tab !== 'today' ? closeSheet() : router.back())} style={styles.iconBtn} accessibilityRole="button" accessibilityLabel={t('Back')} hitSlop={6}>
                        <ChevronLeft size={24} color={sceneInk()} />
                    </Pressable>
                    <View style={styles.hudRight} pointerEvents="box-none">
                        <Pressable onPress={toggleSound} style={styles.iconBtn} accessibilityRole="button" accessibilityLabel={sound ? t('Turn sound off') : t('Turn sound on')}>
                            {sound ? <Volume2 size={19} color={sceneInk()} /> : <VolumeX size={19} color={sceneInk()} />}
                        </Pressable>
                        <View style={styles.pill} accessible accessibilityLabel={fillTokens(t('{n} Stash Bucks to spend'), { '{n}': pts(state?.balance ?? 0) })}>
                            <CoinIcon />
                            <Text style={[styles.pillStrong, { color: sceneInk() }]} translate={false} maxFontSizeMultiplier={HUD_MAX_SCALE}>{pts(state?.balance ?? 0)}</Text>
                        </View>
                    </View>
                </View>
                {/* Nothing else sits on the scene: Stash walks, jumps and runs all over it. */}
              </View>
              {wide && state && !dead ? (
                  <View style={[styles.stageFoot, { paddingLeft: insets.left, paddingBottom: Math.max(insets.bottom, 16) }]}>
                      {tab === 'today' && bubble ? <View style={styles.stageBubble}>{bubble}</View> : null}
                      {growthLine}
                  </View>
              ) : null}
            </View>

            <View style={[styles.panel, room && styles.panelRoom, wide && [styles.panelWide, { paddingTop: insets.top, paddingRight: insets.right }]]} testID="stash-panel">
                {!state && loading ? (
                    <View style={styles.center}><ActivityIndicator color={C.mint} /></View>
                ) : !state ? (
                    <View style={styles.center}>
                        <Text style={styles.emptyTitle}>{error === 'unavailable' ? 'Stash Bot is almost here' : 'Stash Bot couldn’t load'}</Text>
                        <Text style={styles.emptyText}>{error === 'unavailable' ? 'Stash Bot is getting ready. Check back soon.' : 'Check your connection, then try again.'}</Text>
                        {error !== 'unavailable' ? (
                            <Pressable onPress={() => { void refresh(); }} style={styles.secondaryBtn} accessibilityRole="button"><Text style={styles.secondaryText}>Try again</Text></Pressable>
                        ) : null}
                    </View>
                ) : dead ? (
                    // The gravestone. Stash Bot is gone for good: say so plainly, and what goes with it.
                    <ScrollView contentContainerStyle={styles.body}>
                        <Text style={styles.deadKicker} translate={false}>{fillTokens(t('Here lies {name}'), { '{name}': tombName })}</Text>
                        {tomb ? (
                            <>
                                <Text style={styles.epitaph} translate={false}>“{tomb.epitaph}”</Text>
                                <Text style={styles.deadMeta} translate={false}>{`${personalityName(tomb.soul)} · ${tomb.days === 1 ? t('Lived 1 day') : fillTokens(t('Lived {n} days'), { '{n}': String(tomb.days) })}`}</Text>
                                <View style={styles.lastWords}>
                                    <Text style={styles.rowNote} translate={false}>{t('Its last words')}</Text>
                                    <Text style={styles.lastWordsText} translate={false}>“{tomb.lastWords}”</Text>
                                </View>
                            </>
                        ) : null}
                        <View style={styles.card}>
                            <Text style={styles.cardHead} translate={false}>{t('Gone for good')}</Text>
                            <View style={[styles.infoRow, styles.divider]}><Text style={styles.infoLabel} translate={false}>{t('Stash Bucks')}</Text><Text style={[styles.infoValue, styles.lost]} translate={false}>{state.balance > 0 ? fillTokens(t('All {n} Stash Bucks'), { '{n}': pts(state.balance) }) : t('None left')}</Text></View>
                            <View style={[styles.infoRow, styles.divider]}><Text style={styles.infoLabel} translate={false}>{t('Things to wear')}</Text><Text style={[styles.infoValue, styles.lost]} translate={false}>{itemsBought === 0 ? t('None left') : itemsBought === 1 ? t('Your 1 thing to wear') : fillTokens(t('Your {n} things to wear'), { '{n}': String(itemsBought) })}</Text></View>
                            <View style={[styles.infoRow, styles.divider]}><Text style={styles.infoLabel} translate={false}>{t('Growth')}</Text><Text style={[styles.infoValue, styles.lost]} translate={false}>{t('Back to Baby')}</Text></View>
                            <View style={styles.infoRow}><Text style={styles.infoLabel} translate={false}>{t('Its personality and memories')}</Text><Text style={[styles.infoValue, styles.lost]} translate={false}>{t('Gone')}</Text></View>
                        </View>
                        {tomb && tomb.memories.length ? (
                            <View style={styles.card}>
                                <Text style={styles.cardHead} translate={false}>{t('What it remembered')}</Text>
                                {tomb.memories.slice(-3).reverse().map((m, i, list) => (
                                    <Text key={`${m.at}:${i}`} style={[styles.memory, i < list.length - 1 && styles.divider]} translate={false}>{memoryLabel(m)}</Text>
                                ))}
                            </View>
                        ) : null}
                        <Text style={styles.rowNote} translate={false}>{t('Nothing was logged for 7 days. A Stash Bot can’t be brought back. The next one starts from scratch, with a new personality.')}</Text>
                    </ScrollView>
                ) : room ? roomPanel : (
                    <>
                        {wide ? null : growthLine}
                        <View style={styles.segment} accessibilityRole="tablist">
                            {TABS.map((tb) => (
                                <Pressable key={tb.id} onPress={() => openTab(tb.id)} style={[styles.segmentBtn, tab === tb.id && styles.segmentOn, tab === tb.id && isWhiteTheme() && SEGMENT_ON_WHITE]} accessibilityRole="tab" accessibilityState={{ selected: tab === tb.id }} ph-label={`stash.tab.${tb.id}`}>
                                    <Text style={[styles.segmentText, tab === tb.id && styles.segmentTextOn]} maxFontSizeMultiplier={FIXED_MAX_SCALE}>{tb.label}</Text>
                                </Pressable>
                            ))}
                        </View>
                        {tab === 'dress' ? (
                            <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={styles.cats} style={styles.catsBar}>
                                {CATS.map((c) => (
                                    <Pressable key={c.id} onPress={() => openCat(c.id)} style={styles.cat} accessibilityRole="tab" accessibilityState={{ selected: cat === c.id }} ph-label={`stash.cat.${c.id}`}>
                                        <Text style={[styles.catText, cat === c.id && styles.catTextOn]} maxFontSizeMultiplier={FIXED_MAX_SCALE}>{c.label}</Text>
                                        <View style={[styles.catLine, cat === c.id && styles.catLineOn]} />
                                    </Pressable>
                                ))}
                            </ScrollView>
                        ) : null}
                        {/* A fresh list per tab and category, so each one opens at the top. */}
                        <ScrollView key={tab === 'dress' ? cat : 'today'} contentContainerStyle={styles.body} showsVerticalScrollIndicator={false}>
                            {tab === 'today' ? (
                                <>
                                    {wide ? null : bubble}
                                    {ml ? (
                                        <View style={styles.statusRow} accessible accessibilityLabel={`${fillTokens(t('Battery: {state}'), { '{state}': batteryLabel(life, state.daysSinceLog) })}. ${ml.text}`}>
                                            <Battery level={batteryLevel(life, state.daysSinceLog)} />
                                            <Text style={[styles.statusText, ml.tone === 'warn' && { color: C.amber }, ml.tone === 'bad' && { color: C.red }]} translate={false}>{ml.text}</Text>
                                        </View>
                                    ) : null}
                                    {night && !asleep ? (
                                        // Woken at night (or up after being dressed): it can go back to bed.
                                        <View style={styles.card}>
                                            <Pressable onPress={tuckIn} style={({ pressed }) => [styles.earnRow, pressed && { opacity: 0.7 }]} accessibilityRole="button" accessibilityLabel={`${t('Put Stash Bot to bed')}. ${t('It’s late and Stash Bot is tired.')}`} ph-label="stash.tuck">
                                                <View style={styles.rowIcon}><Moon size={13} color={C.goldText} /></View>
                                                <View style={{ flex: 1 }}>
                                                    <Text style={styles.rowText} translate={false}>{t('Put Stash Bot to bed')}</Text>
                                                    <Text style={styles.rowNote} translate={false}>{t('It’s late and Stash Bot is tired.')}</Text>
                                                </View>
                                                <ChevronRight size={18} color={C.muted} style={I18nManager.isRTL ? styles.chevronRtl : undefined} />
                                            </Pressable>
                                        </View>
                                    ) : null}
                                    {earnList}

                                    {shareRow}

                                    <View style={styles.card}>
                                        <Pressable onPress={() => toggle('gym')} style={({ pressed }) => [styles.earnRow, styles.divider, pressed && { opacity: 0.7 }]} accessibilityRole="button" accessibilityState={{ expanded: open === 'gym' }} accessibilityLabel={`${t('Take Stash Bot to the gym')}, ${gymNote}`} ph-label="stash.gym.open">
                                            <View style={styles.rowIcon}><Dumbbell size={14} color={C.soft} /></View>
                                            <View style={{ flex: 1 }}>
                                                <Text style={styles.rowText} translate={false}>{t('Take Stash Bot to the gym')}</Text>
                                                <Text style={styles.rowNote} translate={false}>{gymNote}</Text>
                                            </View>
                                            <Text style={[styles.rowPts, { color: gymBlock ? C.muted : C.goldText }]} translate={false}>{gymCost ? `−${gymCost}` : t('Free')}</Text>
                                            <ChevronDown size={18} color={C.muted} style={open === 'gym' ? styles.chevronOpen : undefined} />
                                        </Pressable>
                                        {open === 'gym' ? (
                                            <View style={styles.expand}>
                                                    {gymControls}
                                            </View>
                                        ) : null}
                                        <Pressable onPress={() => toggle('habits')} style={({ pressed }) => [styles.earnRow, pressed && { opacity: 0.7 }]} accessibilityRole="button" accessibilityState={{ expanded: open === 'habits' }} ph-label="stash.habits.open">
                                            <View style={{ flex: 1 }}>
                                                <Text style={styles.rowNote}>What Stash Bot picked up</Text>
                                                <Text style={[styles.rowText, topHabit?.tone === 'bad' && { color: '#fca5a5' }, topHabit?.tone === 'good' && { color: C.mint }]} translate={false}>{topHabit ? habitText(topHabit) : t('Stash Bot copies how you spend. Eat out a lot and it gets round; save and it gets strong.')}</Text>
                                            </View>
                                            <ChevronDown size={18} color={C.muted} style={open === 'habits' ? styles.chevronOpen : undefined} />
                                        </Pressable>
                                        {open === 'habits' ? (
                                            <View style={styles.expand}>
                                                {habits && stage !== 'baby' ? <Text style={styles.rowNote} translate={false}>{fillTokens(t('Body size {n} of {total}'), { '{n}': String(bodySize + 1), '{total}': String(BODY_SIZES.length) })}</Text> : null}
                                                {lines.slice(1).map((l) => (
                                                    <View key={l.id} style={styles.habitRow} accessible accessibilityLabel={habitText(l)}>
                                                        <Text style={styles.habitEmoji} translate={false}>{l.emoji}</Text>
                                                        <Text style={[styles.rowText, styles.habitText, l.tone === 'bad' && { color: '#fca5a5' }, l.tone === 'good' && { color: C.mint }]} translate={false}>{habitText(l)}</Text>
                                                    </View>
                                                ))}
                                                <Text style={styles.rowNote} translate={false}>{t('Logging charges Stash Bot. After 7 days without a log it dies, and it’s gone for good: its Stash Bucks, clothes and memories go with it.')}</Text>
                                            </View>
                                        ) : null}
                                    </View>
                                    {bot.soul ? (
                                        // What it remembers about how it's been treated, newest first; the newest shows on the row.
                                        <View style={styles.card}>
                                            <Pressable onPress={() => toggle('memories')} style={({ pressed }) => [styles.earnRow, pressed && { opacity: 0.7 }]} accessibilityRole="button" accessibilityState={{ expanded: open === 'memories' }} ph-label="stash.memories.open">
                                                <View style={{ flex: 1 }}>
                                                    <Text style={styles.rowNote} translate={false}>{t('What Stash Bot remembers')}</Text>
                                                    <Text style={styles.rowText} translate={false}>{bot.memories.length ? memoryLabel(bot.memories[bot.memories.length - 1]) : t('Nothing yet. It’s watching how you treat it.')}</Text>
                                                </View>
                                                <ChevronDown size={18} color={C.muted} style={open === 'memories' ? styles.chevronOpen : undefined} />
                                            </Pressable>
                                            {open === 'memories' ? (
                                                <View style={styles.expand}>
                                                    {bot.memories.slice(0, -1).slice(-7).reverse().map((m, i) => (
                                                        <Text key={`${m.at}:${i}`} style={styles.rowText} translate={false}>{memoryLabel(m)}</Text>
                                                    ))}
                                                    <Text style={styles.rowNote} translate={false}>{bot.soul.voice === 'forming'
                                                        ? t('Every Stash Bot is different. This one is still working out who it is, from how you treat it and how you handle money.')
                                                        : fillTokens(t('Every Stash Bot is different. Yours became this from how you treat it: {voice}.'), { '{voice}': personalityName(bot.soul) })}</Text>
                                                </View>
                                            ) : null}
                                        </View>
                                    ) : null}
                                </>
                            ) : cat === 'colour' ? renderShop(SHELLS)
                                : cat === 'face' ? renderShop(shopItems(FACES, owned))
                                : cat === 'light' ? renderShop(LEDS)
                                : renderShop(shopItems(WEAR[cat], owned))}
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
                            accessibilityLabel={room && primary.reward ? earnsLabel(primary.label, primary.reward) : undefined}
                            accessibilityState={{ disabled: !!primary.disabled || busy }}
                            ph-label="stash.primary"
                        >
                            {busy ? <ActivityIndicator color={C.onAccent} /> : (
                                <View style={styles.primaryRow}>
                                    <Text style={[styles.primaryText, styles.primaryLabel, primary.disabled && { color: C.muted }]} translate={false} maxFontSizeMultiplier={FIXED_MAX_SCALE}>{primary.label}</Text>
                                    {room && primary.reward ? <View style={styles.primaryChip}><Text style={styles.primaryChipText} translate={false} maxFontSizeMultiplier={FIXED_MAX_SCALE}>+{primary.reward}</Text></View> : null}
                                </View>
                            )}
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

// The 3D scene keeps its own night sky, so what sits on it stays light.
const sceneInk = () => (isWhiteTheme() ? WHITE_ON_FILL : C.text);

// The selected tab needs to lift off its grey track on White.
const SEGMENT_ON_WHITE = keepColors({ backgroundColor: '#FFFFFE', borderWidth: 1, borderColor: '#E8E8EA' });

const styles = StyleSheet.create({
    screen: { flex: 1, backgroundColor: C.bg },
    screenWide: { flexDirection: 'row' },
    sceneWide: { flex: 1 },
    stageFoot: { gap: 12, paddingTop: 8 },
    stageBubble: { paddingHorizontal: 20 },
    panelWide: { borderLeftWidth: 1, borderLeftColor: C.line },
    hud: { position: 'absolute', left: 12, right: 12, flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center' },
    hudRight: { flexDirection: 'row', alignItems: 'center', gap: 8 },
    iconBtn: { width: 44, height: 44, borderRadius: 22, alignItems: 'center', justifyContent: 'center', backgroundColor: 'rgba(11,18,32,0.6)', borderWidth: 1, borderColor: C.line },
    pill: { flexDirection: 'row', alignItems: 'center', gap: 7, minHeight: 36, paddingHorizontal: 14, borderRadius: 18, backgroundColor: 'rgba(11,18,32,0.6)', borderWidth: 1, borderColor: C.line },
    pillStrong: { color: C.text, fontSize: 15, fontWeight: '700' },
    batt: { flexDirection: 'row', alignItems: 'center' },
    battBody: { width: 22, height: 11, borderRadius: 3, borderWidth: 1.5, borderColor: C.muted, padding: 1.5 },
    battFill: { height: '100%', borderRadius: 1.5 },
    battNub: { width: 2, height: 5, borderRadius: 1, backgroundColor: C.muted, marginLeft: 1 },
    toastWrap: { position: 'absolute', left: 16, right: 16, alignItems: 'center' },
    toast: { maxWidth: 320, paddingHorizontal: 16, paddingVertical: 12, borderRadius: 16, backgroundColor: 'rgba(11,18,32,0.9)', borderWidth: 1, borderColor: C.line2 },
    toastText: { color: C.text, fontSize: 15, lineHeight: 21, textAlign: 'center', fontWeight: '600' },
    panel: { flex: 1, backgroundColor: C.bg },
    panelRoom: { marginTop: -ROOM_OVERLAP, borderTopLeftRadius: 28, borderTopRightRadius: 28, overflow: 'hidden' },
    roomBubble: { backgroundColor: C.card2, borderRadius: 18, paddingHorizontal: 16, paddingVertical: 12, minHeight: 50, justifyContent: 'center' },
    roomBubbleTail: { position: 'absolute', top: -6, alignSelf: 'center', width: 14, height: 14, backgroundColor: C.card2, transform: [{ rotate: '45deg' }] },
    roomGrowth: { minHeight: 52, flexDirection: 'row', alignItems: 'center', gap: 10 },
    roomGrowthBody: { flex: 1, gap: 7 },
    roomName: { color: C.text, fontSize: 15, fontWeight: '700' },
    doors: { flexDirection: 'row', gap: 10 },
    door: { flex: 1, minHeight: 74, paddingVertical: 10, paddingHorizontal: 4, borderRadius: 16, borderWidth: 1, borderColor: C.line, backgroundColor: C.card, alignItems: 'center', justifyContent: 'center', gap: 6 },
    doorText: { color: C.text, fontSize: 14, fontWeight: '600' },
    sheetHead: { minHeight: 56, flexDirection: 'row', alignItems: 'center', paddingStart: 20, paddingEnd: 12, paddingTop: 8, gap: 8 },
    sheetTitleWrap: { flex: 1 },
    sheetTitle: { color: C.text, fontSize: 20, fontWeight: '700' },
    sheetNote: { color: C.goldText, fontSize: 15, lineHeight: 20, fontWeight: '600' },
    sheetClose: { width: 44, height: 44, alignItems: 'center', justifyContent: 'center' },
    sheetBody: { paddingHorizontal: 20, paddingTop: 6, paddingBottom: 40, gap: 12 },
    roomCats: { paddingHorizontal: 20, gap: 22 },
    aboutCard: { backgroundColor: C.card, borderRadius: 18, padding: 16, gap: 10 },
    center: { flex: 1, alignItems: 'center', justifyContent: 'center', paddingHorizontal: 24, gap: 8 },
    emptyTitle: { color: C.text, fontSize: 18, fontWeight: '700', textAlign: 'center' },
    emptyText: { color: C.muted, fontSize: 15, lineHeight: 21, textAlign: 'center' },
    secondaryBtn: { marginTop: 8, height: 44, paddingHorizontal: 20, borderRadius: 22, borderWidth: 1, borderColor: C.line2, alignItems: 'center', justifyContent: 'center' },
    secondaryText: { color: C.text, fontSize: 15, fontWeight: '600' },
    growth: { paddingHorizontal: 20, paddingTop: 10 },
    growthInner: { gap: 9 },
    growthTop: { flexDirection: 'row', flexWrap: 'wrap', justifyContent: 'space-between', alignItems: 'baseline', columnGap: 12, rowGap: 2 },
    nameRow: { flexDirection: 'row', alignItems: 'baseline', gap: 8 },
    petName: { color: C.text, fontSize: 22, fontWeight: '700' },
    stageName: { color: C.muted, fontSize: 15 },
    growthLabel: { color: C.muted, fontSize: 14 },
    growthToast: { justifyContent: 'center' },
    growthToastText: { color: C.text, fontSize: 15, lineHeight: 20, textAlign: 'center', fontWeight: '600' },
    track: { height: 6, borderRadius: 3, backgroundColor: 'rgba(148,163,184,0.14)', overflow: 'hidden' },
    trackFill: { height: 6, borderRadius: 3, backgroundColor: C.accent },
    segment: { flexDirection: 'row', marginHorizontal: 20, marginTop: 14, padding: 4, gap: 4, borderRadius: 14, backgroundColor: C.card },
    segmentBtn: { flex: 1, minHeight: 40, borderRadius: 10, alignItems: 'center', justifyContent: 'center' },
    segmentOn: { backgroundColor: C.card3 },
    segmentText: { color: C.muted, fontSize: 15, fontWeight: '500' },
    segmentTextOn: { color: C.text, fontWeight: '600' },
    catsBar: { flexGrow: 0, flexShrink: 0 },
    cats: { paddingHorizontal: 20, paddingTop: 12, gap: 22 },
    cat: { minHeight: 44, justifyContent: 'flex-end' },
    catText: { color: C.muted, fontSize: 15, fontWeight: '500', paddingBottom: 8 },
    catTextOn: { color: C.text, fontWeight: '600' },
    catLine: { height: 2, borderRadius: 1, backgroundColor: 'transparent' },
    catLineOn: { backgroundColor: C.mint },
    // Room under the content for the floating button, so the list never jumps when it appears.
    body: { paddingHorizontal: 20, paddingTop: 14, paddingBottom: 110, gap: 12 },
    label: { color: C.muted, fontSize: 14 },
    labelGap: { marginTop: 10 },
    statusRow: { flexDirection: 'row', alignItems: 'center', gap: 10 },
    statusText: { flex: 1, color: C.soft, fontSize: 16, lineHeight: 22 },
    card: { backgroundColor: C.card, borderRadius: 18, overflow: 'hidden' },
    divider: { borderBottomWidth: 1, borderBottomColor: 'rgba(148,163,184,0.09)' },
    earnRow: { minHeight: 56, paddingHorizontal: 16, paddingVertical: 10, flexDirection: 'row', alignItems: 'center', gap: 12 },
    check: { width: 22, height: 22, borderRadius: 11, borderWidth: 2, borderColor: '#64748b', alignItems: 'center', justifyContent: 'center' },
    checkDone: { borderColor: C.accent, backgroundColor: C.accent },
    rowIcon: { width: 22, height: 22, borderRadius: 11, backgroundColor: C.card3, alignItems: 'center', justifyContent: 'center' },
    rowText: { color: C.text, fontSize: 15 },
    rowNote: { color: C.muted, fontSize: 13, lineHeight: 18, marginTop: 1 },
    rowPts: { color: C.mint, fontSize: 14, fontWeight: '700' },
    chevronOpen: { transform: [{ rotate: '180deg' }] },
    chevronRtl: { transform: [{ scaleX: -1 }] }, // points the way the row reads (components/shopping/OfferRow.tsx)
    expand: { paddingHorizontal: 16, paddingBottom: 14, gap: 10, borderBottomWidth: 1, borderBottomColor: 'rgba(148,163,184,0.09)' },
    habitRow: { flexDirection: 'row', alignItems: 'center', gap: 10 },
    habitEmoji: { fontSize: 18, width: 24, textAlign: 'center' },
    habitText: { flex: 1, lineHeight: 21 },
    workouts: { flexDirection: 'row', flexWrap: 'wrap', gap: 8 },
    workout: { minHeight: 64, flexGrow: 1, flexBasis: '30%', borderRadius: 14, backgroundColor: C.card3, alignItems: 'center', justifyContent: 'center', gap: 2, paddingHorizontal: 6, paddingVertical: 8 },
    workoutEmoji: { fontSize: 20 },
    workoutText: { color: C.text, fontSize: 13, fontWeight: '600' },
    grid: { flexDirection: 'row', flexWrap: 'wrap', columnGap: GRID_GAP, rowGap: 16 },
    tile: { gap: 8 },
    tileLocked: { opacity: 0.45 },
    art: { borderRadius: 20, borderWidth: 2, borderColor: 'transparent', backgroundColor: C.stage, alignItems: 'center', justifyContent: 'center', overflow: 'hidden' },
    artFace: { height: 76, borderRadius: 18 },
    artSwatch: { height: 64, borderRadius: 18 },
    artOn: { borderColor: C.accent },
    artTrying: { borderColor: C.gold, backgroundColor: '#1f1c17' },
    tick: { position: 'absolute', top: 8, right: 8, width: 22, height: 22, borderRadius: 11, backgroundColor: C.accent, alignItems: 'center', justifyContent: 'center' },
    proBadge: { position: 'absolute', top: 8, left: 8, paddingHorizontal: 6, paddingVertical: 2, borderRadius: 6, backgroundColor: C.gold },
    inviteBadge: { backgroundColor: '#8b5cf6', paddingHorizontal: 5, paddingVertical: 3 },
    proBadgeLocked: { backgroundColor: C.card3, borderWidth: 1, borderColor: C.gold },
    proBadgeText: { color: '#422006', fontSize: 10, fontWeight: '800', letterSpacing: 0.6 },
    itemThumb: { width: '100%', height: '100%' },
    tileText: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', gap: 6, paddingHorizontal: 4 },
    tileTextCenter: { flexDirection: 'column', alignItems: 'center', gap: 0 },
    tileName: { color: C.text, fontSize: 15, fontWeight: '600', flexShrink: 1 },
    tileNameSmall: { fontSize: 13, fontWeight: '500' },
    tileMeta: { color: C.muted, fontSize: 13 },
    price: { flexDirection: 'row', alignItems: 'center', gap: 4 },
    swatch: { width: 36, height: 36, borderRadius: 18, borderWidth: 3 },
    ledSwatch: { width: 26, height: 26, borderRadius: 13, shadowOpacity: 0.9, shadowRadius: 8, shadowOffset: { width: 0, height: 0 } },
    faceThumb: { width: 72, height: 49, borderRadius: 12 },
    deadKicker: { color: C.muted, fontSize: 14, fontWeight: '600', marginTop: 6, textTransform: 'uppercase', letterSpacing: 1.2 },
    epitaph: { color: C.text, fontSize: 24, lineHeight: 31, fontWeight: '700', fontStyle: 'italic' },
    deadMeta: { color: C.muted, fontSize: 14 },
    lastWords: { paddingVertical: 12, paddingHorizontal: 16, borderRadius: 18, backgroundColor: C.card, gap: 4 },
    lastWordsText: { color: C.soft, fontSize: 16, lineHeight: 22, fontStyle: 'italic' },
    cardHead: { color: C.muted, fontSize: 13, fontWeight: '600', paddingHorizontal: 16, paddingTop: 12, paddingBottom: 2 },
    lost: { color: '#fca5a5' },
    memory: { color: C.soft, fontSize: 15, lineHeight: 21, paddingHorizontal: 16, paddingVertical: 10 },
    bubble: { backgroundColor: C.card2, borderRadius: 18, borderTopLeftRadius: 6, paddingHorizontal: 16, paddingVertical: 12, gap: 8, borderWidth: 1, borderColor: C.line },
    bubbleText: { color: C.text, fontSize: 17, lineHeight: 23, fontWeight: '600' },
    bubbleMeta: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', gap: 10 },
    bubbleWho: { color: C.muted, fontSize: 13, flexShrink: 1 },
    hearts: { flexDirection: 'row', gap: 2 },
    infoRow: { minHeight: 50, paddingHorizontal: 16, flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', gap: 12 },
    infoLabel: { color: C.muted, fontSize: 15 },
    infoValue: { color: C.text, fontSize: 15, fontWeight: '700', flexShrink: 1, textAlign: 'right' },
    actions: { paddingHorizontal: 20, paddingTop: 12, backgroundColor: C.bg, borderTopWidth: 1, borderTopColor: C.line },
    actionsFloat: { position: 'absolute', left: 0, right: 0, bottom: 0 },
    primary: { minHeight: 54, paddingVertical: 8, borderRadius: 27, backgroundColor: C.accent, alignItems: 'center', justifyContent: 'center', paddingHorizontal: 16 },
    primaryLight: { backgroundColor: '#e2e8f0' },
    primaryDisabled: { backgroundColor: C.card2 },
    primaryText: { color: C.onAccent, fontSize: 16, fontWeight: '700', textAlign: 'center' },
    primaryRow: { flexDirection: 'row', alignItems: 'center', justifyContent: 'center', gap: 10 },
    primaryLabel: { flexShrink: 1 },
    primaryChip: { paddingHorizontal: 9, paddingVertical: 3, borderRadius: 10, backgroundColor: 'rgba(4,20,14,0.14)' },
    primaryChipText: { color: C.onAccent, fontSize: 14, fontWeight: '700' },
});
