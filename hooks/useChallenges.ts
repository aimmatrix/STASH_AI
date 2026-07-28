// hooks/useChallenges.ts
//
// Binds the pure challenge maths (lib/challenges.ts) to the user's data. Two
// hooks: one for the hub list, one for a single challenge screen.
//
// Deliberately plain hooks rather than a root provider: a root provider that
// outlives sign-out leaks the previous account's data (the recurring
// "root provider survives sign-out" gotcha), and challenge surfaces are few
// enough that a per-screen fetch keyed on userId is simpler and safer. Same
// call as hooks/useRunway.ts made.

import { useCallback, useEffect, useMemo, useState } from 'react';
import { Analytics } from '../lib/analytics';
import {
    challengeDays,
    completionRate,
    dayIndex as dayIndexOf,
    daysLeft as daysLeftOf,
    groupStreak as groupStreakOf,
    indexResults,
    isOver as isOverOf,
    standings as standingsOf,
    toChallengeDate,
    totalDays as totalDaysOf,
    type ChallengeDayResult,
    type ChallengeMemberRecord,
    type ChallengeRecord,
    type ChallengeStanding,
} from '../lib/challenges';
import {
    challengesAvailable,
    closeChallenge,
    countActiveCreated,
    fetchChallenge,
    fetchDayResults,
    fetchMemberProfiles,
    fetchMembers,
    fetchMyChallenges,
    leaveChallenge,
    selfReportDay,
    type MemberProfile,
} from '../lib/challengeStore';

// Availability lives in its own module so the Friends tab can ask the question
// without importing lib/analytics through this file. Re-exported here because
// this is where a reader looks for it.
export { useChallengesAvailable } from './useChallengesAvailable';

// ─── Hub ─────────────────────────────────────────────────────────────────────

export interface ChallengesListValue {
    active: ChallengeRecord[];
    past: ChallengeRecord[];
    /** Active challenges this user CREATED — the free-tier counter. */
    activeCreatedCount: number;
    /**
     * False when the challenges migration has not been applied. An empty
     * `active`/`past` says nothing about this on its own — a new user's list is
     * empty too — so the hub gates its create/join affordances on this flag.
     * `null` while still resolving.
     */
    available: boolean | null;
    loading: boolean;
    refresh: () => Promise<void>;
}

export function useChallenges(userId: string | undefined): ChallengesListValue {
    const [rows, setRows] = useState<ChallengeRecord[]>([]);
    const [activeCreatedCount, setActiveCreatedCount] = useState(0);
    const [available, setAvailable] = useState<boolean | null>(null);
    const [loading, setLoading] = useState(true);

    const load = useCallback(async () => {
        if (!userId) {
            setRows([]);
            setActiveCreatedCount(0);
            setLoading(false);
            return;
        }
        const [list, created] = await Promise.all([
            fetchMyChallenges(userId),
            countActiveCreated(userId),
        ]);
        setRows(list);
        setActiveCreatedCount(created);
        // Resolved after the reads: they populate the availability cache, so
        // this is normally answered without another round-trip.
        setAvailable(await challengesAvailable());
        setLoading(false);
    }, [userId]);

    useEffect(() => {
        setLoading(true);
        void load();
    }, [load]);

    const { active, past } = useMemo(() => {
        const a: ChallengeRecord[] = [];
        const p: ChallengeRecord[] = [];
        for (const row of rows) {
            // "Active" means the group is still living it. A row whose end date
            // has passed but whose status is still 'active' belongs in Finished:
            // the evaluator closes it on its next run, and until then showing it
            // as live would be a lie the roster can see through.
            if (row.status === 'active' && !isOverOf(row)) a.push(row);
            else p.push(row);
        }
        return { active: a, past: p };
    }, [rows]);

    return { active, past, activeCreatedCount, available, loading, refresh: load };
}

// ─── One challenge ───────────────────────────────────────────────────────────

export interface ChallengeDetailValue {
    challenge: ChallengeRecord | null;
    members: ChallengeMemberRecord[];
    profiles: Map<string, MemberProfile>;
    /** Every day in the window, 'YYYY-MM-DD', oldest first. */
    days: string[];
    /** user_id → day → result. Amount-free by construction. */
    results: Map<string, Map<string, ChallengeDayResult>>;
    standings: ChallengeStanding[];
    groupStreak: number;
    dayIndex: number;
    daysLeft: number;
    totalDays: number;
    isOver: boolean;
    completionRate: number;
    /** This user's result for today, if it has been recorded yet. */
    myToday: ChallengeDayResult | null;
    /** True when this user has no result for today and could self-report it. */
    canSelfReportToday: boolean;
    loading: boolean;
    refresh: () => Promise<void>;
    selfReport: (passed: boolean) => Promise<boolean>;
    leave: () => Promise<boolean>;
    close: () => Promise<boolean>;
}

export function useChallenge(
    challengeId: string | undefined,
    userId: string | undefined,
): ChallengeDetailValue {
    const [challenge, setChallenge] = useState<ChallengeRecord | null>(null);
    const [members, setMembers] = useState<ChallengeMemberRecord[]>([]);
    const [dayRows, setDayRows] = useState<ChallengeDayResult[]>([]);
    const [profiles, setProfiles] = useState<Map<string, MemberProfile>>(new Map());
    const [loading, setLoading] = useState(true);

    const load = useCallback(async () => {
        if (!challengeId) {
            setChallenge(null);
            setMembers([]);
            setDayRows([]);
            setLoading(false);
            return;
        }
        const [row, memberRows, results] = await Promise.all([
            fetchChallenge(challengeId),
            fetchMembers(challengeId),
            fetchDayResults(challengeId),
        ]);
        setChallenge(row);
        setMembers(memberRows);
        setDayRows(results);
        setProfiles(await fetchMemberProfiles(memberRows.map(m => m.user_id)));
        setLoading(false);
    }, [challengeId]);

    useEffect(() => {
        setLoading(true);
        void load();
    }, [load]);

    const todayIso = toChallengeDate(new Date());

    const days = useMemo(() => (challenge ? challengeDays(challenge) : []), [challenge]);
    const results = useMemo(() => indexResults(dayRows), [dayRows]);

    const activeMemberIds = useMemo(
        () => members.filter(m => m.status !== 'left').map(m => m.user_id),
        [members],
    );

    const standings = useMemo(
        () => (challenge ? standingsOf(challenge, members, results) : []),
        [challenge, members, results],
    );

    const myToday = useMemo(() => {
        if (!userId) return null;
        return results.get(userId)?.get(todayIso) ?? null;
    }, [results, userId, todayIso]);

    const selfReport = useCallback(
        async (passed: boolean): Promise<boolean> => {
            if (!challengeId || !challenge) return false;
            const result = await selfReportDay(challengeId, todayIso, passed);
            if (!result.ok) return false;
            Analytics.challengeDayResult({
                passed,
                self_reported: true,
                template: challenge.template,
            });
            await load();
            return true;
        },
        [challengeId, challenge, todayIso, load],
    );

    const leave = useCallback(async (): Promise<boolean> => {
        if (!challengeId || !userId || !challenge) return false;
        const result = await leaveChallenge(challengeId, userId);
        if (!result.ok) return false;
        Analytics.challengeLeft({
            day_index: dayIndexOf(challenge),
            template: challenge.template,
        });
        return true;
    }, [challengeId, userId, challenge]);

    const close = useCallback(async (): Promise<boolean> => {
        if (!challengeId || !challenge) return false;
        const result = await closeChallenge(challengeId, 'completed');
        if (!result.ok) return false;
        Analytics.challengeCompleted({
            members: activeMemberIds.length,
            completion_rate: completionRate(standings),
            template: challenge.template,
        });
        await load();
        return true;
    }, [challengeId, challenge, activeMemberIds.length, standings, load]);

    const dayIndex = challenge ? dayIndexOf(challenge) : 0;

    return {
        challenge,
        members,
        profiles,
        days,
        results,
        standings,
        groupStreak: challenge ? groupStreakOf(days, activeMemberIds, results, todayIso) : 0,
        dayIndex,
        daysLeft: challenge ? daysLeftOf(challenge) : 0,
        totalDays: challenge ? totalDaysOf(challenge) : 0,
        isOver: challenge ? isOverOf(challenge) : false,
        completionRate: completionRate(standings),
        myToday,
        // Only offer the self-report once the day is actually under way and
        // nothing has been recorded — re-asking someone who already answered,
        // or asking about a day that has not started, both read as nagging.
        canSelfReportToday: Boolean(
            challenge && dayIndex > 0 && !myToday && days.includes(todayIso),
        ),
        loading,
        refresh: load,
        selfReport,
        leave,
        close,
    };
}
