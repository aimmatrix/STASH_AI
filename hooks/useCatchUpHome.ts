// hooks/useCatchUpHome.ts
//
// Everything Home's catch-up row, the sheet and the freshness line read, in one
// place: the foundation's status (lib/catchUp), the days credited so far, the
// scanner's unsaved review (the draft), and this visit's session.
//
// Only mount it behind `isCatchUpPilotEnabled()` (the host components do): with the
// flag off nothing here is created, so Home is exactly as it was.
//
// Effects are keyed on `user?.id`, never the auth `user` object (re-issued on every
// token refresh). Facts and drafts shown are only the loaded account's.

import { useCallback, useEffect, useState, useSyncExternalStore } from 'react';
import { DeviceEventEmitter } from 'react-native';
import { useAuth } from '../context/AuthContext';
import { creditedDays, getCatchUpSnapshot, localDayKey, deviceTimeZone } from '../lib/catchUp';
import { CATCHUP_CHANGED_EVENT } from '../lib/catchUp/storage';
import { runtimeDeps } from '../lib/catchUp/runtime';
import { useCatchUpStatus, type CatchUpStatus } from '../lib/catchUp/useCatchUpStatus';
import { CATCHUP_DRAFT_CHANGED_EVENT, draftUnsavedCount, readCatchUpDraft } from '../lib/catchUpDraft';
import { daysSinceLastCredit } from '../lib/catchUpJourney';
import { useKnownSpendDates } from '../lib/catchUpKnownSpend';
import { getCatchUpSession, getCatchUpSessionRaw, subscribeCatchUpSession, type CatchUpSession } from '../lib/catchUpSession';

export interface CatchUpHome {
    userId: string | null;
    status: CatchUpStatus;
    /** Whole days since the last credited day; null with none. */
    daysSinceLastCredit: number | null;
    /** Expenses waiting in the scanner's saved review. */
    draftCount: number;
    /** This visit's session (open sheet, awaited way in, result), for this account only. */
    session: CatchUpSession | null;
    todayKey: string;
}

export function useCatchUpHome(): CatchUpHome {
    const { user } = useAuth();
    const userId = user?.id ?? null;
    const status = useCatchUpStatus({ knownSpendDates: useKnownSpendDates(userId) });

    const [credited, setCredited] = useState<{ userId: string; days: string[] } | null>(null);
    const loadCredited = useCallback(async (id: string) => {
        try {
            const snap = await getCatchUpSnapshot(id, runtimeDeps);
            setCredited({ userId: id, days: creditedDays(snap.facts) });
        } catch {
            // no days known: first-use wording, which is harmless
        }
    }, []);
    useEffect(() => {
        if (!status.enabled || !userId) return undefined;
        void loadCredited(userId);
        const sub = DeviceEventEmitter.addListener(CATCHUP_CHANGED_EVENT, (e?: { userId?: string }) => {
            if (!e || e.userId === userId) void loadCredited(userId);
        });
        return () => sub.remove();
    }, [status.enabled, userId, loadCredited]);

    const [draft, setDraft] = useState<{ userId: string; count: number } | null>(null);
    useEffect(() => {
        if (!status.enabled || !userId) return undefined;
        let alive = true;
        const read = () => {
            void readCatchUpDraft(userId).then((d) => { if (alive) setDraft({ userId, count: draftUnsavedCount(d) }); });
        };
        read();
        const sub = DeviceEventEmitter.addListener(CATCHUP_DRAFT_CHANGED_EVENT, (e?: { userId?: string }) => {
            if (!e || e.userId === userId) read();
        });
        return () => {
            alive = false;
            sub.remove();
        };
    }, [status.enabled, userId]);

    const raw = useSyncExternalStore(subscribeCatchUpSession, getCatchUpSessionRaw, getCatchUpSessionRaw);
    const session = raw && userId && raw.userId === userId ? getCatchUpSession(userId) : null;

    const todayKey = localDayKey(new Date(), deviceTimeZone());
    const days = credited && credited.userId === userId ? credited.days : [];
    return {
        userId,
        status,
        daysSinceLastCredit: daysSinceLastCredit(days, todayKey),
        draftCount: draft && draft.userId === userId ? draft.count : 0,
        session,
        todayKey,
    };
}

// ─── One reader, many consumers ─────────────────────────────────────────────────
//
// Home draws the row, the freshness line and the sheet in three places. Each reading
// the foundation itself would load, sync and listen three times, so ONE controller
// (components/catchUp/CatchUpHomeController.tsx) runs useCatchUpHome() and publishes
// its result here; the three read it. Nothing is published while the flag is off.

let published: CatchUpHome | null = null;
const homeListeners = new Set<() => void>();

export function publishCatchUpHome(next: CatchUpHome | null): void {
    published = next;
    for (const listener of Array.from(homeListeners)) listener();
}

function subscribeHome(listener: () => void): () => void {
    homeListeners.add(listener);
    return () => {
        homeListeners.delete(listener);
    };
}

/** The published state, or null (flag off, signed out, or the controller is not mounted). */
export function useCatchUpHomeSnapshot(): CatchUpHome | null {
    return useSyncExternalStore(subscribeHome, () => published, () => published);
}
