// hooks/useGoalCoachNote.ts
//
// The optional one-line Atlas note under the goal coach. Fetched only when it
// adds value (lib/goalCoach/noteContract.noteWorthFetching), at most once per
// material change (cached per account + goal + facts + plan revision), never
// on list cards, and never required: any failure (offline, timeout, quota,
// rejected reply) leaves the deterministic coach copy on its own.

import { useEffect, useState } from 'react';
import { invokeAuthedFunction } from '../lib/functionAuth';
import { Analytics } from '../lib/analytics';
import type { CoachView } from '../lib/goalCoach/coach';
import {
    buildCoachNoteRequest,
    coachNoteKey,
    noteWorthFetching,
    validateCoachNote,
} from '../lib/goalCoach/noteContract';
import { getCachedCoachNote, setCachedCoachNote } from '../lib/goalCoach/store';
import type { GoalPlan } from '../lib/goalCoach/types';

const NOTE_TIMEOUT_MS = 8000;

export function useGoalCoachNote(
    userId: string | null | undefined,
    goalId: string | null | undefined,
    view: CoachView | null,
    plan: GoalPlan | null,
    isShared: boolean,
): string | null {
    const [note, setNote] = useState<string | null>(null);

    const req = view && noteWorthFetching(view, plan, isShared) ? buildCoachNoteRequest(view, plan, isShared) : null;
    const key = req ? coachNoteKey(req, plan?.revision ?? null) : null;

    useEffect(() => {
        setNote(null);
        if (!userId || !goalId || !req || !key) return;
        let cancelled = false;
        const controller = new AbortController();
        const timer = setTimeout(() => controller.abort(), NOTE_TIMEOUT_MS);
        (async () => {
            const cached = await getCachedCoachNote(userId, goalId);
            if (cancelled) return;
            if (cached && cached.factsKey === key) {
                const ok = validateCoachNote({ intent: req.allowed_intents[0], note: cached.note }, req.allowed_intents);
                if (ok) setNote(ok.note);
                return;
            }
            try {
                const { data, error } = await invokeAuthedFunction('gemini-proxy', {
                    body: { action: 'goal_coach_note', payload: req },
                    signal: controller.signal,
                });
                if (cancelled) return;
                if (error) {
                    Analytics.goalCoachFallback({ cause: 'request_failed' });
                    return;
                }
                const raw = typeof data?.result === 'string' ? data.result : null;
                let parsed: unknown = null;
                try { parsed = raw ? JSON.parse(raw) : null; } catch { parsed = null; }
                if ((parsed as { fallback?: boolean } | null)?.fallback) {
                    Analytics.goalCoachFallback({ cause: 'server_fallback' });
                    return;
                }
                const ok = validateCoachNote(parsed, req.allowed_intents);
                if (!ok) {
                    Analytics.goalCoachFallback({ cause: 'rejected_on_device' });
                    return;
                }
                setNote(ok.note);
                await setCachedCoachNote(userId, goalId, { factsKey: key, note: ok.note, at: new Date().toISOString() });
            } catch {
                if (!cancelled) Analytics.goalCoachFallback({ cause: controller.signal.aborted ? 'timeout' : 'network' });
            } finally {
                clearTimeout(timer);
            }
        })();
        return () => {
            cancelled = true;
            clearTimeout(timer);
            controller.abort();
        };
        // `req` is fully described by `key`.
        // eslint-disable-next-line react-hooks/exhaustive-deps
    }, [userId, goalId, key]);

    return note;
}
