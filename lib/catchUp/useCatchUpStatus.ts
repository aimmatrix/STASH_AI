// lib/catchUp/useCatchUpStatus.ts
//
// The one read/write hook the Home journey, reminders and analytics slices use.
//
//   const { today, week, recordCatchUp, undoCatchUp } = useCatchUpStatus();
//
// With the `catchUpPilot` flag off (the default) or no signed-in account, it is
// inert: `enabled` is false, nothing is read, sent or listened to, and the write
// functions answer { ok: false, reason: 'disabled' }.
//
// Effects are keyed on `user?.id`, never the auth `user` object (that is re-issued
// on every token refresh and would reload/wipe state), and the facts shown are
// only ever those of the id they were loaded for, so a different login never sees
// the previous account's check-ins even for one render.

import NetInfo from '@react-native-community/netinfo';
import { useCallback, useEffect, useMemo, useState } from 'react';
import { AppState, DeviceEventEmitter } from 'react-native';
import { useAuth } from '../../context/AuthContext';
import { isCatchUpPilotEnabled } from '../featureFlags';
import {
    recordCatchUp as recordCatchUpImpl,
    supersedeNoSpendForDate as supersedeImpl,
    syncCatchUp,
    undoCatchUp as undoCatchUpImpl,
    type RecordCatchUpInput,
    type RecordCatchUpResult,
    type UndoCatchUpResult,
} from './controller';
import { deviceTimeZone, localDayKey, msUntilNextLocalMidnight } from './days';
import { creditedDayCount, declaredNoSpendDates, todayState, weekProgress } from './derive';
import { runtimeDeps } from './runtime';
import { CATCHUP_CHANGED_EVENT, loadState } from './storage';
import { pendingOpCount } from './storeModel';
import type { CatchUpTodayState, LocalFact, WeekProgress } from './types';

export interface CatchUpStatus {
    /** false = flag off or signed out: everything below is empty and writes are refused. */
    enabled: boolean;
    /** true once this account's on-device state has been read at least once. */
    ready: boolean;
    /** Today's state (none / checked_in with kind / no_spend / queued-not-synced). */
    today: CatchUpTodayState;
    /** This Monday–Sunday week: which days are complete, and whether the weekly habit is met. */
    week: WeekProgress;
    /** Distinct credited days in the cached window (one per local day). */
    creditedDayCount: number;
    /** Still-standing no-spend dates (queued ones included), for the guide/runway slice. Known spending wins over a claim. */
    declaredNoSpendDates: string[];
    /**
     * Standing claims that known spending has overridden (spending landed from another source). The caller ends them
     * with supersedeNoSpendForDate; it is idempotent, and the day keeps its credit.
     */
    endedBySpendingDates: string[];
    /** Work waiting to reach the server ("Saved on this phone — will sync" while > 0). */
    pendingCount: number;
    recordCatchUp: (input: RecordCatchUpInput) => Promise<RecordCatchUpResult>;
    undoCatchUp: (operationId: string) => Promise<UndoCatchUpResult>;
    /** Real spending dated `spendDate` landed: end that date's no-spend claim (credit kept). */
    supersedeNoSpendForDate: (spendDate: string) => Promise<{ ok: boolean; affectedLocally: number }>;
    /** Send anything queued and re-read the server. */
    refresh: () => Promise<void>;
}

const DISABLED = { ok: false, reason: 'disabled' } as const;

export interface CatchUpStatusOptions {
    /**
     * Local day keys with known spending, from any source (Home's own expense feed: typed, Siri, another device, the
     * bank). Real spending wins over a "Nothing spent" claim on display. Omitted: facts only.
     */
    knownSpendDates?: ReadonlySet<string>;
}

export function useCatchUpStatus(opts?: CatchUpStatusOptions): CatchUpStatus {
    const knownSpendDates = opts?.knownSpendDates;
    const { user } = useAuth();
    const userId: string | null = user?.id ?? null;
    const enabled = isCatchUpPilotEnabled() && !!userId;

    const [loaded, setLoaded] = useState<{ userId: string; facts: LocalFact[]; pendingCount: number } | null>(null);
    const [todayKey, setTodayKey] = useState(() => localDayKey(new Date(), deviceTimeZone()));

    const reload = useCallback(async (id: string) => {
        const state = await loadState(id);
        setLoaded({ userId: id, facts: state.facts, pendingCount: pendingOpCount(state) });
    }, []);

    const refresh = useCallback(async () => {
        if (!userId || !isCatchUpPilotEnabled()) return;
        await syncCatchUp(userId, runtimeDeps);
        await reload(userId);
    }, [userId, reload]);

    useEffect(() => {
        if (!enabled || !userId) return undefined;
        let cancelled = false;
        const guarded = (fn: () => Promise<void>) => { if (!cancelled) void fn().catch(() => undefined); };

        guarded(async () => { await reload(userId); await refresh(); });

        const changed = DeviceEventEmitter.addListener(CATCHUP_CHANGED_EVENT, (e?: { userId?: string }) => {
            if (!e || e.userId === userId) guarded(() => reload(userId));
        });
        const net = NetInfo.addEventListener(s => {
            if (s.isConnected && s.isInternetReachable !== false) guarded(refresh);
        });
        const app = AppState.addEventListener('change', s => {
            if (s === 'active') {
                setTodayKey(localDayKey(new Date(), deviceTimeZone()));
                guarded(refresh);
            }
        });
        let timer: ReturnType<typeof setTimeout> | null = null;
        const arm = () => {
            timer = setTimeout(() => {
                setTodayKey(localDayKey(new Date(), deviceTimeZone()));
                arm();
            }, msUntilNextLocalMidnight(new Date()));
        };
        arm();

        return () => {
            cancelled = true;
            changed.remove();
            net();
            app.remove();
            if (timer) clearTimeout(timer);
        };
    }, [enabled, userId, reload, refresh]);

    // Only ever show the facts loaded for THIS account.
    const mine = enabled && loaded && loaded.userId === userId ? loaded : null;
    const facts = mine?.facts;

    const derived = useMemo(() => {
        const list = facts ?? [];
        const standing = declaredNoSpendDates(list);
        const declared = knownSpendDates ? declaredNoSpendDates(list, knownSpendDates) : standing;
        return {
            today: todayState(list, todayKey, knownSpendDates),
            week: weekProgress(list, todayKey),
            creditedDayCount: creditedDayCount(list),
            declaredNoSpendDates: declared,
            endedBySpendingDates: standing.filter((d) => !declared.includes(d)),
        };
    }, [facts, todayKey, knownSpendDates]);

    const recordCatchUp = useCallback(
        async (input: RecordCatchUpInput): Promise<RecordCatchUpResult> => {
            if (!enabled || !userId) return DISABLED;
            return recordCatchUpImpl(userId, input, runtimeDeps);
        },
        [enabled, userId],
    );
    const undoCatchUp = useCallback(
        async (operationId: string): Promise<UndoCatchUpResult> => {
            if (!enabled || !userId) return { ok: false, found: false, synced: false };
            return undoCatchUpImpl(userId, operationId, runtimeDeps);
        },
        [enabled, userId],
    );
    const supersedeNoSpendForDate = useCallback(
        async (spendDate: string) => {
            if (!enabled || !userId) return { ok: false, affectedLocally: 0 };
            return supersedeImpl(userId, spendDate, runtimeDeps);
        },
        [enabled, userId],
    );

    return {
        enabled,
        ready: !!mine,
        ...derived,
        pendingCount: mine?.pendingCount ?? 0,
        recordCatchUp,
        undoCatchUp,
        supersedeNoSpendForDate,
        refresh,
    };
}
