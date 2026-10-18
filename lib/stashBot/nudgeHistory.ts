// Stash Bot's nudge caps, kept on this phone only (no migration, no server).
//
// Remembers which nudges were shown and tapped in the last two days, per user, so
// pickStashBotNudge (lib/stashBot/nudges.ts) can hold to its caps: the same nudge at
// most once every 6 hours, at most 4 a day, and nothing tapped today again. Losing
// this (a reinstall, a cleared cache) only means a nudge may show again. Never throws.

import AsyncStorage from '@react-native-async-storage/async-storage';
import { EMPTY_NUDGE_HISTORY, type NudgeHistory, type NudgeHistoryEntry } from './nudges';

export const NUDGE_HISTORY_KEY = 'stash_bot_nudges_v1:';
/** Two days covers "today" and the 6-hour gap across any clock change. */
const KEEP_MS = 2 * 86_400_000;
const MAX_ENTRIES = 40;

const cleanEntries = (raw: unknown): NudgeHistoryEntry[] =>
    Array.isArray(raw)
        ? raw.filter((e): e is NudgeHistoryEntry => !!e && typeof e === 'object' && typeof (e as NudgeHistoryEntry).id === 'string' && Number.isFinite((e as NudgeHistoryEntry).at))
        : [];

/** Drop old and malformed entries; keep the newest few. */
export function pruneNudgeHistory(raw: unknown, nowMs: number): NudgeHistory {
    const r = raw && typeof raw === 'object' ? (raw as Record<string, unknown>) : {};
    const keep = (list: NudgeHistoryEntry[]) => list.filter((e) => nowMs - e.at < KEEP_MS && e.at <= nowMs + 60_000).slice(-MAX_ENTRIES);
    return { shown: keep(cleanEntries(r.shown)), tapped: keep(cleanEntries(r.tapped)) };
}

export function withNudgeShown(h: NudgeHistory, id: string, nowMs: number): NudgeHistory {
    return pruneNudgeHistory({ ...h, shown: [...h.shown, { id, at: nowMs }] }, nowMs);
}

export function withNudgeTapped(h: NudgeHistory, id: string, nowMs: number): NudgeHistory {
    return pruneNudgeHistory({ ...h, tapped: [...h.tapped, { id, at: nowMs }] }, nowMs);
}

export async function loadNudgeHistory(userId: string, nowMs: number): Promise<NudgeHistory> {
    try {
        const raw = await AsyncStorage.getItem(NUDGE_HISTORY_KEY + userId);
        return raw ? pruneNudgeHistory(JSON.parse(raw), nowMs) : EMPTY_NUDGE_HISTORY;
    } catch {
        return EMPTY_NUDGE_HISTORY;
    }
}

export async function saveNudgeHistory(userId: string, h: NudgeHistory): Promise<void> {
    try {
        await AsyncStorage.setItem(NUDGE_HISTORY_KEY + userId, JSON.stringify(h));
    } catch { /* the caps are a courtesy, not a record */ }
}

// One write at a time, so a show and a tap a moment apart can't overwrite each other.
let queue: Promise<unknown> = Promise.resolve();

/** Read, add, write: the next read sees this nudge. */
export function recordNudge(userId: string, kind: 'shown' | 'tapped', id: string, nowMs: number): Promise<NudgeHistory> {
    const run = queue.then(async () => {
        const h = await loadNudgeHistory(userId, nowMs);
        const next = kind === 'shown' ? withNudgeShown(h, id, nowMs) : withNudgeTapped(h, id, nowMs);
        await saveNudgeHistory(userId, next);
        return next;
    });
    queue = run.catch(() => {});
    return run;
}
