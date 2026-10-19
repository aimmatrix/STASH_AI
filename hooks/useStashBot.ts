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
import { getActiveTranslationLanguage, translateUiString } from '../lib/i18n/translationStore';
import { STASH_PET_DEMO } from '../lib/stashPet/demoServer';
import type { StashPetState } from '../lib/stashPet/api';
import { checkDecision, citeFacts, GUILT_FALLBACK_KEYS, LIFE_LINES, type Fact } from '../lib/stashBot/life';

const KEY = 'stash_bot_mind_v1:';
const MIN_GAP_MS = 10_000; // between two calls
const DAILY_CALLS = 40;
const THINK_DELAY_MS = 1_200; // let a burst of things settle into one call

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

export interface StashBotOptions {
    /** The life layer's context version (hooks/useStashBotLife.ts): a reply asked under an older one is not acted out. */
    contextVersion?: () => number;
    /** No guilt, loneliness or shame in what it says (lib/stashBot/life/policy.ts). */
    calm?: boolean;
}

/** A warm hello in place of the mind's lines that guilt you for being away (calm policy). */
const warmHello = (seed: number, now: number) => translateUiString(LIFE_LINES.welcome_back[(seed + Math.floor(now / 60000)) % LIFE_LINES.welcome_back.length]);

export function useStashBot(pet: StashPetState | null, onSay?: (say: BotSay) => void, options: StashBotOptions = {}) {
    const optionsRef = useRef(options);
    optionsRef.current = options;
    const petRef = useRef(pet);
    petRef.current = pet;
    const { user } = useAuth();
    const userId = user?.id ?? (STASH_PET_DEMO ? 'demo' : null);
    const [saved, setSaved] = useState<Saved | null>(null);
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
        if (userId) AsyncStorage.setItem(KEY + userId, JSON.stringify(next)).catch(() => {});
    }, [userId]);

    // ── which bot is this? ───────────────────────────────────────────────────
    const reboots = pet?.reboots ?? 0;
    const dead = pet?.dead === true;
    const ready = !!pet;
    useEffect(() => {
        let alive = true;
        proDenied.current = false;
        ref.current = null; setSaved(null); setServerGrave(null); opened.current = false; early.current = [];
        if (!userId || !ready) return;
        (async () => {
            const now = Date.now();
            let local: Saved | null = null;
            try { const raw = await AsyncStorage.getItem(KEY + userId); if (raw) local = JSON.parse(raw) as Saved; } catch { local = null; }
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
        const askedAt = optionsRef.current.contextVersion?.();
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
        const calm = optionsRef.current.calm === true;
        const phoneLine = (key: string) => (calm && GUILT_FALLBACK_KEYS.has(key) ? warmHello(cur.seed, now) : fallbackText(key, cur.seed, now));
        // The AI's line is checked like any decision: numbers it uses must be the app's own, and
        // with the calm policy nothing that guilts or shames. Otherwise the phone's own line.
        const p = petRef.current;
        const facts: Fact[] = p ? [{ id: 'points', value: p.balance }, { id: 'days_since_log', value: p.daysSinceLog }, { id: 'life_no', value: cur.lifeNo }] : [];
        const usable = (line: string | null) => {
            if (!line) return false;
            const v = checkDecision({ contextVersion: 0, expressionId: 'happy', utterance: line, factRefs: citeFacts(line, facts), expiresAt: Date.now() + 60_000 }, { version: 0, at: Date.now() }, facts, { calm });
            return v.ok;
        };
        if (r.ok) {
            const key = r.value.fallbackKey;
            const line = usable(r.value.line) ? r.value.line : null;
            say = {
                text: line ?? phoneLine(key ?? 'idle'),
                move: line ? r.value.move : moveFor(key ?? 'idle', r.value.feelings),
                sceneMood: r.value.sceneMood,
                at: now,
            };
            commit({ ...cur, feelings: r.value.feelings, memories: r.value.memories.length ? addMemories(cur.memories, r.value.memories, now) : cur.memories, say });
        } else {
            // The phone answers by itself; feelings already moved when things happened.
            const key = fallbackKey(events, cur.feelings);
            const angry = cur.feelings.mood === 'sulking' || cur.feelings.mood === 'cold';
            const worried = cur.feelings.mood === 'scared' || cur.feelings.mood === 'hurt';
            say = { text: phoneLine(key), move: moveFor(key, cur.feelings), sceneMood: angry ? 'angry' : worried ? 'worried' : 'happy', at: now };
            // Offline: the server hears about it next time. Not live yet: nobody to tell.
            const unsent = r.error === 'offline' || r.error === 'unknown' ? [...cur.unsent, ...events].slice(-30) : cur.unsent;
            commit({ ...cur, say, unsent });
        }
        // The user did something while it was thinking: the line stays in its bubble history, but it is
        // not acted out or announced over what the user is doing now.
        const stale = askedAt !== undefined && optionsRef.current.contextVersion?.() !== askedAt;
        if (!stale) onSayRef.current?.(say);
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

    return {
        soul,
        lifeNo: saved?.lifeNo ?? reboots + 1,
        feelings: saved?.feelings ?? null,
        memories: saved?.memories ?? [],
        say: saved?.say ?? null,
        thinking,
        tomb,
        record,
    };
}
