import AsyncStorage from '@react-native-async-storage/async-storage';
import { supabase } from './supabase';

// Stash Points client layer (2026-07-22). DORMANT-SAFE: the backing tables/RPCs
// ship in migration 20260722100000_points_rewards_system.sql which is staged
// but not yet applied. Until it is live, every call here degrades silently
// (availability probe fails -> feature hidden), same pattern as the hourly pay
// check-in. Never throw from this module on a UI path.
//
// All awarding/validation is SERVER-side (SECURITY DEFINER RPCs + triggers,
// daily caps, idempotent dedupe keys). This file only reads state and calls
// the three client RPCs; it contains no award logic on purpose.

export type PointsSummary = {
    balance: number;
    lifetimeEarned: number;
    currentStreak: number;
};

export type PointEvent = {
    id: string;
    eventType:
        | 'daily_checkin'
        | 'streak_bonus'
        | 'transaction_logged'
        | 'goal_contribution'
        | 'money_form_good'
        | 'referral'
        | 'first_statement_import'
        | 'decay'
        | 'redemption';
    points: number;
    createdAt: string;
};

export type PointRedemption = {
    id: string;
    rewardType: 'pro_week' | 'amazon_5';
    pointsSpent: number;
    status: 'pending' | 'fulfilled' | 'rejected';
    createdAt: string;
};

export const REWARD_COSTS = {
    pro_week: 1000,
    amazon_5: 2500,
} as const;

// Session-level availability latch. null = unknown (not probed yet).
let pointsAvailable: boolean | null = null;

/** True once the points migration is live; false (and cached) otherwise. */
export async function isPointsAvailable(): Promise<boolean> {
    if (pointsAvailable !== null) return pointsAvailable;
    try {
        const { error } = await supabase
            .from('user_points')
            .select('user_id')
            .limit(1);
        pointsAvailable = !error;
    } catch {
        pointsAvailable = false;
    }
    return pointsAvailable;
}

export async function fetchPointsSummary(userId: string): Promise<PointsSummary | null> {
    try {
        const { data, error } = await supabase
            .from('user_points')
            .select('balance, lifetime_earned, current_streak')
            .eq('user_id', userId)
            .maybeSingle();
        if (error) return null;
        return {
            balance: data?.balance ?? 0,
            lifetimeEarned: data?.lifetime_earned ?? 0,
            currentStreak: data?.current_streak ?? 0,
        };
    } catch {
        return null;
    }
}

export async function fetchPointEvents(userId: string, limit = 50): Promise<PointEvent[]> {
    try {
        const { data, error } = await supabase
            .from('point_events')
            .select('id, event_type, points, created_at')
            .eq('user_id', userId)
            .order('created_at', { ascending: false })
            .limit(limit);
        if (error || !data) return [];
        return data.map((row) => ({
            id: row.id,
            eventType: row.event_type,
            points: row.points,
            createdAt: row.created_at,
        }));
    } catch {
        return [];
    }
}

export async function fetchRedemptions(userId: string): Promise<PointRedemption[]> {
    try {
        const { data, error } = await supabase
            .from('point_redemptions')
            .select('id, reward_type, points_spent, status, created_at')
            .eq('user_id', userId)
            .order('created_at', { ascending: false })
            .limit(20);
        if (error || !data) return [];
        return data.map((row) => ({
            id: row.id,
            rewardType: row.reward_type,
            pointsSpent: row.points_spent,
            status: row.status,
            createdAt: row.created_at,
        }));
    } catch {
        return [];
    }
}

const checkinKey = (userId: string) => `@stashai:points_checkin:${userId}`;
let checkinInFlight = false;

/**
 * Daily check-in ping (+5, streak bonus server-side). Call from the same
 * places that call touchLastActive. Throttled to once per UTC day locally;
 * the server RPC is idempotent per day regardless, so the throttle is purely
 * a round-trip saver. Best-effort: never throws, never awaited on UI paths.
 */
export async function maybeDailyCheckin(userId: string | null | undefined): Promise<void> {
    if (!userId || checkinInFlight) return;
    checkinInFlight = true;
    try {
        const today = new Date().toISOString().slice(0, 10);
        const key = checkinKey(userId);
        const last = await AsyncStorage.getItem(key).catch(() => null);
        if (last === today) return;
        if (!(await isPointsAvailable())) return;
        const { error } = await supabase.rpc('points_daily_checkin');
        if (!error) {
            await AsyncStorage.setItem(key, today).catch(() => {});
        }
    } catch {
        // Points must never disrupt the app.
    } finally {
        checkinInFlight = false;
    }
}

/** Claim the one-time first-statement-import award (server re-validates). */
export async function claimFirstImportPoints(): Promise<void> {
    try {
        if (!(await isPointsAvailable())) return;
        await supabase.rpc('points_first_statement_import');
    } catch {
        // best-effort
    }
}

export type RedeemResult =
    | { ok: true; status: 'granted' | 'pending_fulfilment'; balance: number }
    | {
          ok: false;
          status:
              | 'insufficient_points'
              | 'already_pro'
              | 'cooldown'
              | 'invalid_reward'
              | 'unavailable'
              | 'error';
      };

/** Redeem a reward. All balance checks/deductions are atomic server-side. */
export async function redeemPoints(reward: keyof typeof REWARD_COSTS): Promise<RedeemResult> {
    try {
        if (!(await isPointsAvailable())) return { ok: false, status: 'unavailable' };
        const { data, error } = await supabase.rpc('points_redeem', { p_reward: reward });
        if (error || !data) return { ok: false, status: 'error' };
        if (data.ok === true && (data.status === 'granted' || data.status === 'pending_fulfilment')) {
            return { ok: true, status: data.status, balance: data.balance ?? 0 };
        }
        const status = data.status;
        if (
            status === 'insufficient_points' ||
            status === 'already_pro' ||
            status === 'cooldown' ||
            status === 'invalid_reward'
        ) {
            return { ok: false, status };
        }
        return { ok: false, status: 'error' };
    } catch {
        return { ok: false, status: 'error' };
    }
}
