// Stash Bot's mind on the phone: who this bot is, how it feels, what it remembers,
// and when it is worth asking the AI for words.
//
// Things that happen (a log, a gift, ten pokes in a row, a 2am wake-up) are recorded
// here as events. Feelings move at once on the phone (the same rules as the server,
// supabase/functions/_shared/stashBotMind.ts), small things wait in a queue, and only
// something worth a reaction asks the stash-bot-mind edge function for a line. Calls
// are spaced out and capped per day; the last line is cached, so opening the screen
// again soon shows it without a call. When the server can't be reached, or isn't live
// yet, the bot still has its soul and answers with its own translated lines.
//
// When Stash Bot dies this hook keeps its gravestone: the AI's epitaph and last
// words once, or the phone's own words for its voice.

import AsyncStorage from '@react-native-async-storage/async-storage';
import { useFocusEffect } from '@react-navigation/native';
import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
    addMemories,
    applyEvents,
    autoMemories,
    fallbackKey,
    isLoud,
    newFeelings,
    seedFromString,
    soulFor,
    type BotEvent,
    type BotFeelings,
    type BotMemory,
    type BotMove,
    type BotSoul,
} from '../supabase/functions/_shared/stashBotMind';
import { useAuth } from '../context/AuthContext';
import { askBot, askEulogy, fetchBotSoul, type BotGrave } from '../lib/stashBot/api';
import { epitaphFor, fallbackText, lastWordsFallback, moveFor, queueEvent } from '../lib/stashBot/words';
import { getActiveTranslationLanguage } from '../lib/i18n/translationStore';
import { STASH_PET_DEMO } from '../lib/stashPet/demoServer';
import type { StashPetState } from '../lib/stashPet/api';

const KEY = 'stash_bot_mind_v1:';
const MIN_GAP_MS = 10_000; // between two calls
const DAILY_CALLS = 40;
const THINK_DELAY_MS = 1_200; // let a burst of things settle into one call

// What this phone last knew of each bot, in memory (lib/screenSeeds.ts). The screen
// shows it while the server answers: the speech bubble used to wait for that answer
// and then land on top of the list, pushing everything down. Display only; nothing
// here is treated as loaded until the server has answered (see `saved` below).
const mindSeeds = new Map<string, Saved>();

export async function primeStashBotMind(userId: string): Promise<void> {
    if (mindSeeds.has(userId)) return;
    try {
        const raw = await AsyncStorage.getItem(KEY + userId);
        if (raw && !mindSeeds.has(userId)) mindSeeds.set(userId, JSON.parse(raw) as Saved);
    } catch { /* it only means the bubble arrives with the server's answer */ }
}

export interface BotSay { text: string; move: BotMove; sceneMood: 'happy' | 'worried' | 'angry'; at: number }

export interface BotTomb {
    lifeNo: number;
    soul: BotSoul;
    bornAt: number;
    diedAt: number;
    days: number;
    epitaph: string;
    lastWords: string;
    memories: BotMemory[];
    /** True once the AI wrote it (or it was kept from before). */
    written: boolean;
}

interface Saved {
    seed: number;
    lifeNo: number;
    bornAt: number;
    feelings: BotFeelings;
    memories: BotMemory[];
    say: BotSay | null;
    pending: BotEvent[];
    /** Sent but not yet heard by the server (offline); goes with the next call. */
    unsent: BotEvent[];
    lastSeenAt: number;
    lastCallAt: number;
    calls: { day: string; n: number };
    tomb: { lifeNo: number; epitaph: string; lastWords: string } | null;
}

const today = () => new Date().toISOString().slice(0, 10);

function freshSaved(seed: number, lifeNo: number, now: number): Saved {
    return {
        seed, lifeNo, bornAt: now, feelings: newFeelings(now), memories: [], say: null, pending: [], unsent: [],
        lastSeenAt: now, lastCallAt: 0, calls: { day: today(), n: 0 }, tomb: null,
    };
}

export function useStashBot(pet: StashPetState | null, onSay?: (say: BotSay) => void) {
    const { user } = useAuth();
    const userId = user?.id ?? (STASH_PET_DEMO ? 'demo' : null);
    const [saved, setSaved] = useState<Saved | null>(null);
    const [seen, setSeen] = useState<Saved | null>(() => (userId ? mindSeeds.get(userId) ?? null : null));
    const [thinking, setThinking] = useState(false);
    const [serverGrave, setServerGrave] = useState<BotGrave | null>(null);
    const ref = useRef<Saved | null>(null);
    const timer = useRef<ReturnType<typeof setTimeout> | null>(null);
    const early = useRef<BotEvent[]>([]);
    const inFlight = useRef(false);
    const proDenied = useRef(false);
    const opened = useRef(false);
    const onSayRef = useRef(onSay);
    onSayRef.current = onSay;
    const owner = useRef(userId);
    owner.current = userId;

    const commit = useCallback((next: Saved) => {
        ref.current = next;
        setSaved(next);
        if (userId) {
            mindSeeds.set(userId, next);
            AsyncStorage.setItem(KEY + userId, JSON.stringify(next)).catch(() => {});
        }
    }, [userId]);

    // ── which bot is this? ───────────────────────────────────────────────────
    const reboots = pet?.reboots ?? 0;
    const dead = pet?.dead === true;
    const ready = !!pet;
    // A new life is a different bot: never show the last one's words. Only a change between
    // two loaded pets is a reboot; the pet arriving after a first paint without it is not.
    const seenLife = useRef<number | null>(ready ? reboots : null);
    useEffect(() => {
        if (!ready) return;
        const before = seenLife.current;
        seenLife.current = reboots;
        if (before === null || before === reboots) return;
        if (userId) mindSeeds.delete(userId);
        setSeen(null);
    }, [ready, reboots, userId]);
    useEffect(() => {
        let alive = true;
        proDenied.current = false;
        ref.current = null; setSaved(null); setServerGrave(null); opened.current = false; early.current = [];
        if (!userId || !ready) return;
        (async () => {
            const now = Date.now();
            let local: Saved | null = null;
            try { const raw = await AsyncStorage.getItem(KEY + userId); if (raw) local = JSON.parse(raw) as Saved; } catch { local = null; }
            // Only this life's: after a reboot the phone still holds the last bot's words.
            if (alive && local && local.lifeNo === reboots + 1) setSeen((s) => s ?? local);
            const server = await fetchBotSoul();
            if (!alive || owner.current !== userId) return;
            if (server.ok) {
                setServerGrave(server.value.grave);
                const life = server.value.life;
                if (life) {
                    const same = local && local.seed === life.seed && local.lifeNo === life.lifeNo;
                    const base = same ? local! : freshSaved(life.seed, life.lifeNo, life.bornAt);
                    commit({
                        ...base,
                        bornAt: life.bornAt,
                        feelings: life.feelings ?? base.feelings,
                        memories: life.memories.length ? life.memories : base.memories,
                        say: base.say ?? (life.lastLine ? { text: life.lastLine, move: 'none', sceneMood: 'happy', at: life.lastLineAt ?? now } : null),
                    });
                    return;
                }
                // Dead: keep what this phone knew about the bot for its gravestone.
                if (local) commit(local);
                return;
            }
            // No server mind yet: a bot of this phone's own, a new one for every life.
            const lifeNo = reboots + 1;
            if (local && local.lifeNo === lifeNo) { commit(local); return; }
            commit(freshSaved(seedFromString(`${userId}:${lifeNo}`), lifeNo, now));
        })();
        return () => { alive = false; };
    }, [userId, ready, reboots, dead, commit]);

    // Born with no personality; it settles into one from how it's treated (stashBotMind soulFor).
    const soul = useMemo(() => (saved ? soulFor(saved.seed, saved.feelings) : null), [saved?.seed, saved?.feelings.voice]); // eslint-disable-line react-hooks/exhaustive-deps

    // ── thinking ─────────────────────────────────────────────────────────────
    const think = useCallback(async () => {
        const s = ref.current;
        if (!s || inFlight.current || proDenied.current || !soul) return;
        if (dead) return;
        const now = Date.now();
        const wait = s.lastCallAt + MIN_GAP_MS - now;
        if (wait > 0) { if (timer.current) clearTimeout(timer.current); timer.current = setTimeout(() => { void think(); }, wait); return; }
        const events = [...s.unsent, ...s.pending].slice(-30);
        if (!events.length) return;
        const calls = s.calls.day === today() ? s.calls : { day: today(), n: 0 };
        inFlight.current = true; setThinking(true);
        const startedFor = userId;
        commit({ ...s, pending: [], unsent: [], lastCallAt: now, calls: { ...calls, n: calls.n + 1 } });
        const r = calls.n < DAILY_CALLS
            ? await askBot(events, getActiveTranslationLanguage(), new Date().getHours())
            : ({ ok: false as const, error: 'rate_limited' as const });
        inFlight.current = false; setThinking(false);
        if (owner.current !== startedFor) return;
        const cur = ref.current;
        if (!cur) return;
        if (!r.ok && r.error === 'pro_required') {
            proDenied.current = true;
            if (timer.current) clearTimeout(timer.current);
            commit({ ...cur, pending: [], unsent: [], say: null });
            return;
        }
        let say: BotSay;
        if (r.ok) {
            const key = r.value.fallbackKey;
            say = {
                text: r.value.line ?? fallbackText(key ?? 'idle', cur.seed, now),
                move: r.value.line ? r.value.move : moveFor(key ?? 'idle', r.value.feelings),
                sceneMood: r.value.sceneMood,
                at: now,
            };
            commit({ ...cur, feelings: r.value.feelings, memories: r.value.memories.length ? addMemories(cur.memories, r.value.memories, now) : cur.memories, say });
        } else {
            // The phone answers by itself; feelings already moved when things happened.
            const key = fallbackKey(events, cur.feelings);
            const angry = cur.feelings.mood === 'sulking' || cur.feelings.mood === 'cold';
            const worried = cur.feelings.mood === 'scared' || cur.feelings.mood === 'hurt';
            say = { text: fallbackText(key, cur.seed, now), move: moveFor(key, cur.feelings), sceneMood: angry ? 'angry' : worried ? 'worried' : 'happy', at: now };
            // Offline: the server hears about it next time. Not live yet: nobody to tell.
            const unsent = r.error === 'offline' || r.error === 'unknown' ? [...cur.unsent, ...events].slice(-30) : cur.unsent;
            commit({ ...cur, say, unsent });
        }
        onSayRef.current?.(say);
        // Something loud happened while it was thinking: answer that too, after a breath.
        if (ref.current?.pending.some(isLoud)) { if (timer.current) clearTimeout(timer.current); timer.current = setTimeout(() => { void think(); }, MIN_GAP_MS); }
    }, [soul, dead, userId, commit]);

    /** Something happened to Stash Bot. */
    const record = useCallback((kind: BotEvent['kind'], extra: Omit<BotEvent, 'kind' | 'at'> = {}) => {
        const s = ref.current;
        const now = Date.now();
        const e: BotEvent = { kind, at: now, ...extra };
        if (dead || proDenied.current) return;
        // The bot is still loading: hold on to it (a payout arrives with the first sync).
        if (!s || !soul) { early.current = [...early.current, e].slice(-10); return; }
        const feelings = applyEvents(s.feelings, soul, [e], now);
        const memories = addMemories(s.memories, autoMemories([e], feelings), now);
        commit({ ...s, feelings, memories, pending: queueEvent(s.pending, e), lastSeenAt: now });
        if (isLoud(e)) {
            if (timer.current) clearTimeout(timer.current);
            timer.current = setTimeout(() => { void think(); }, THINK_DELAY_MS);
        }
    }, [soul, dead, commit, think]);

    // Opening the screen: say hello (or sulk) when it has been a while, else show the cached line.
    useFocusEffect(useCallback(() => {
        const s = ref.current;
        if (!s || dead) return;
        const now = Date.now();
        const hours = Math.floor((now - s.lastSeenAt) / 3600000);
        if (!opened.current) {
            opened.current = true;
            if (!s.say && !s.memories.length) record('born');
            else if (hours >= 3 || !s.say) record('open', { n: Math.max(3, hours) });
            else commit({ ...s, lastSeenAt: now });
        }
        return () => { const cur = ref.current; if (cur) commit({ ...cur, lastSeenAt: Date.now() }); };
    }, [saved !== null, dead, record, commit])); // eslint-disable-line react-hooks/exhaustive-deps

    // Things that happened while the bot was loading.
    useEffect(() => {
        if (!saved || !soul || !early.current.length) return;
        const held = early.current; early.current = [];
        held.forEach((e) => { const { kind, at: _at, ...extra } = e; record(kind, extra); });
    }, [saved !== null, soul, record]); // eslint-disable-line react-hooks/exhaustive-deps

    useEffect(() => () => { if (timer.current) clearTimeout(timer.current); }, []);

    // ── the gravestone ───────────────────────────────────────────────────────
    const [eulogy, setEulogy] = useState<{ lifeNo: number; epitaph: string; lastWords: string } | null>(null);
    const graveLife = serverGrave?.lifeNo ?? saved?.lifeNo ?? reboots + 1;
    useEffect(() => {
        if (!dead || !userId) { setEulogy(null); return; }
        let alive = true;
        const kept = serverGrave?.epitaph && serverGrave.lastWords ? { lifeNo: graveLife, epitaph: serverGrave.epitaph, lastWords: serverGrave.lastWords }
            : ref.current?.tomb?.lifeNo === graveLife ? ref.current.tomb : null;
        if (kept) { setEulogy(kept); return; }
        askEulogy(getActiveTranslationLanguage()).then((w) => {
            if (!alive || !w) return;
            const tomb = { lifeNo: graveLife, epitaph: w.epitaph, lastWords: w.lastWords };
            setEulogy(tomb);
            if (ref.current) commit({ ...ref.current, tomb });
        });
        return () => { alive = false; };
    }, [dead, userId, graveLife, serverGrave?.epitaph]); // eslint-disable-line react-hooks/exhaustive-deps

    const tomb: BotTomb | null = useMemo(() => {
        if (!dead) return null;
        const seed = serverGrave?.seed ?? saved?.seed ?? seedFromString(`${userId}:${graveLife}`);
        const gSoul = soulFor(seed, serverGrave?.feelings ?? saved?.feelings);
        const bornAt = serverGrave?.bornAt ?? saved?.bornAt ?? Date.now();
        const diedAt = serverGrave?.diedAt ?? Date.now();
        return {
            lifeNo: graveLife,
            soul: gSoul,
            bornAt,
            diedAt,
            days: serverGrave?.stats.days ?? Math.max(1, Math.round((diedAt - bornAt) / 86400000)),
            epitaph: eulogy?.epitaph ?? epitaphFor(gSoul.voice),
            lastWords: eulogy?.lastWords ?? lastWordsFallback(),
            memories: serverGrave?.memories.length ? serverGrave.memories : saved?.memories ?? [],
            written: !!eulogy,
        };
    }, [dead, serverGrave, saved?.seed, saved?.bornAt, saved?.memories, saved?.feelings, userId, graveLife, eulogy]);

    const shown = saved ?? seen;
    const shownSoul = useMemo(() => soul ?? (seen ? soulFor(seen.seed, seen.feelings) : null), [soul, seen]);

    return {
        soul: shownSoul,
        lifeNo: saved?.lifeNo ?? reboots + 1,
        feelings: shown?.feelings ?? null,
        memories: shown?.memories ?? [],
        say: shown?.say ?? null,
        thinking,
        tomb,
        record,
    };
}
