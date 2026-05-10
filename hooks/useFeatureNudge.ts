/**
 * useFeatureNudge — the React-side entry point for the feature-discovery
 * infra described in
 * docs/superpowers/specs/2026-05-03-feature-discovery-design.md.
 *
 * Read happens once on mount via the user from AuthContext. Optimistic
 * local state — `dismiss()` and `markActed()` flip the UI synchronously
 * while the DB write runs in the background. That way the tip never
 * "lingers" after the user closes it even on a slow connection, but the
 * persistence promise in `markNudgeSeen` still fulfils.
 *
 * Contract
 *   - `shouldShow` — true once the mount-time check has completed AND the
 *     nudge is unseen for this user AND `opts.enabled !== false`.
 *   - `dismiss()` — hide + persist `reason: 'dismissed'`.
 *   - `markActed()` — hide + persist `reason: 'acted'`. Use this when the
 *     user engages with the CTA so later analytics can separate action
 *     from passive dismissal.
 *
 * `visible` is exposed as an alias for `shouldShow` to avoid churn for
 * existing callers that were already using the field name — keeps this
 * refactor additive at the hook surface.
 */

import { useCallback, useEffect, useState } from 'react';
import { useAuth } from '../context/AuthContext';
import { hasSeenNudge, markNudgeSeen, NudgeKey } from '../lib/featureNudges';

type Options = {
    enabled?: boolean;
    /**
     * Free-form label of where this nudge is rendered. The main agent uses
     * this as a PostHog property when it wires analytics. This hook itself
     * does not emit events — analytics is a main-agent concern per the
     * nudge-infrastructure task boundary.
     */
    surface?: string;
};

export type UseFeatureNudgeResult = {
    shouldShow: boolean;
    /** Alias of shouldShow, kept for callers already using this name. */
    visible: boolean;
    dismiss: () => void;
    markActed: () => void;
};

export function useFeatureNudge(key: NudgeKey, opts: Options = {}): UseFeatureNudgeResult {
    const { user } = useAuth();
    const userId = user?.id ?? '';
    const enabled = opts.enabled !== false;

    const [hidden, setHidden] = useState<boolean>(false);
    const [seen, setSeen] = useState<boolean>(true); // default to hidden until check resolves
    const [checked, setChecked] = useState<boolean>(false);

    useEffect(() => {
        if (!userId || !enabled) {
            setChecked(true);
            return;
        }
        let cancelled = false;
        (async () => {
            const alreadySeen = await hasSeenNudge(userId, key);
            if (cancelled) return;
            setSeen(alreadySeen);
            setChecked(true);
        })();
        return () => {
            cancelled = true;
        };
    }, [userId, enabled, key]);

    const dismiss = useCallback(() => {
        setHidden(true);
        if (userId) {
            markNudgeSeen(userId, key, 'dismissed').catch(() => {});
        }
    }, [userId, key]);

    const markActed = useCallback(() => {
        setHidden(true);
        if (userId) {
            markNudgeSeen(userId, key, 'acted').catch(() => {});
        }
    }, [userId, key]);

    const shouldShow = checked && enabled && !seen && !hidden;

    return { shouldShow, visible: shouldShow, dismiss, markActed };
}
