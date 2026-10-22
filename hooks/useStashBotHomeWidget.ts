// Keeps the Stash Bot home screen widget in step with the dashboard (lib/widgetBot.ts).
//
// Mounted once, on the dashboard: it is where the Pro status, budgets and goals already
// are, and every return to it is a fresh look at the bot's caches. Stash Bot is Pro only
// (lib/stashBot/access.ts), so the widget follows the same gate: a viewer who can use the
// bot gets it written, anyone else has it cleared once their status is known. Never
// while the status is still loading, so a slow RevenueCat read doesn't blank the tile.

import { useFocusEffect } from '@react-navigation/native';
import { useCallback, useMemo } from 'react';
import { Platform } from 'react-native';
import { useAuth } from '../context/AuthContext';
import { useProStatus } from '../context/ProStatusContext';
import { canUseStashBot } from '../lib/stashBot/access';
import { STASH_PET_DEMO } from '../lib/stashPet/demoServer';
import { clearWidgetBot, writeWidgetBot } from '../lib/widgetBot';

interface Sources {
    budgets?: readonly { category: string; spent: number; limit: number }[];
    goals?: readonly { id: string; name: string; current_amount?: unknown; target_amount?: unknown; completed_at?: string | null }[];
}

export function useStashBotHomeWidget({ budgets, goals }: Sources): void {
    const { user } = useAuth();
    const { viewerIsPro, proStatusLoading } = useProStatus();
    const userId = user?.id ?? null;
    const allowed = canUseStashBot({ isPro: viewerIsPro, proStatusLoading, isDemo: STASH_PET_DEMO });

    // As useStashBotNudge passes them to the card.
    const openGoals = useMemo(() => (goals ?? [])
        .filter((g) => !g.completed_at)
        .map((g) => ({ id: g.id, name: g.name, current: Number(g.current_amount) || 0, target: Number(g.target_amount) || 0 })), [goals]);

    useFocusEffect(useCallback(() => {
        if (Platform.OS !== 'ios' || !userId) return;
        if (allowed) void writeWidgetBot({ userId, budgets, goals: openGoals });
        else if (!proStatusLoading) clearWidgetBot();
    }, [userId, allowed, proStatusLoading, budgets, openGoals]));
}
