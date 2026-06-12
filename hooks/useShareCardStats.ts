// Assembles the headline stats for the share-profile cards: achievements
// unlocked/total (reusing useAchievements), goals crushed, days saving, and the
// member-since label. Only hits the network when `enabled` is true so the
// goals query is skipped until the share sheet is actually opened.

import { useEffect, useState } from 'react';
import { supabase } from '../lib/supabase';
import { useAchievements } from './useAchievements';
import { computeDaysSaving, computeGoalsCrushed, formatMemberSince } from '../lib/shareCardStats';

interface ShareCardStats {
    achievementsUnlocked: number;
    achievementsTotal: number;
    goalsCrushed: number;
    daysSaving: number;
    memberSince: string;
    loading: boolean;
}

export function useShareCardStats(params: {
    userId: string | undefined;
    createdAtIso: string | null | undefined;
    locale: string;
    enabled: boolean;
}): ShareCardStats {
    const { userId, createdAtIso, locale, enabled } = params;

    // useAchievements has no enabled flag; it no-ops to an all-locked list when
    // userId is undefined, so gate it by passing undefined while disabled.
    const { achievements, loading: achievementsLoading } = useAchievements(enabled ? userId : undefined);

    const [goalsCrushed, setGoalsCrushed] = useState(0);
    const [goalsLoading, setGoalsLoading] = useState(false);

    useEffect(() => {
        if (!enabled) return;

        let active = true;
        setGoalsLoading(true);

        // No user_id filter: the goals_select RLS policy already scopes this to
        // goals you own OR shared goals you're a member of. Filtering on user_id
        // here would drop shared goals you helped fund.
        supabase
            .from('goals')
            .select('current_amount, target_amount')
            .then(
                ({ data }) => {
                    if (!active) return;
                    setGoalsCrushed(computeGoalsCrushed(data ?? []));
                    setGoalsLoading(false);
                },
                () => {
                    // Network/RLS failure: the card shows 0 rather than spinning forever.
                    if (!active) return;
                    setGoalsLoading(false);
                },
            );

        return () => {
            active = false;
        };
    }, [enabled, userId]);

    return {
        achievementsUnlocked: achievements.filter((a) => a.unlocked).length,
        achievementsTotal: achievements.length,
        goalsCrushed,
        daysSaving: computeDaysSaving(createdAtIso, new Date()),
        memberSince: formatMemberSince(createdAtIso, locale),
        loading: achievementsLoading || goalsLoading,
    };
}
