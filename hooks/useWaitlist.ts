import { useCallback, useEffect, useState } from 'react';
import { useAuth } from '../context/AuthContext';
import { supabase } from '../lib/supabase';

// ---------------------------------------------------------------------------
// Types
// ---------------------------------------------------------------------------

interface UseWaitlistReturn {
    /** Whether the current user is already on the waitlist for this feature */
    isOnWaitlist: boolean;
    /** The user's position in line (1-based), or null if not on list */
    position: number | null;
    /** Total number of people on the waitlist for this feature */
    totalWaitlist: number;
    /** Join the waitlist — inserts user_id + session email, returns the assigned position */
    joinWaitlist: () => Promise<number | null>;
    /** True while checking status or joining */
    loading: boolean;
}

// ---------------------------------------------------------------------------
// Hook
// ---------------------------------------------------------------------------

/**
 * Custom hook that manages a user's waitlist status for a given feature.
 *
 * Usage:
 * ```ts
 * const { isOnWaitlist, position, totalWaitlist, joinWaitlist, loading } = useWaitlist('bank_sync');
 * ```
 *
 * On mount it checks whether the authenticated user is already on the
 * waitlist. If so, it fetches their position and the total count.
 *
 * `joinWaitlist()` inserts the user into the waitlist table, handles
 * duplicate-key gracefully (unique constraint on user_id + feature),
 * and returns the assigned position number.
 */
export function useWaitlist(feature: string): UseWaitlistReturn {
    const { user } = useAuth();

    const [isOnWaitlist, setIsOnWaitlist] = useState(false);
    const [position, setPosition] = useState<number | null>(null);
    const [totalWaitlist, setTotalWaitlist] = useState(0);
    const [loading, setLoading] = useState(true);

    // ── Fetch total people on the waitlist for this feature ───────────
    const fetchTotal = useCallback(async () => {
        // Use the SECURITY DEFINER count RPC instead of a raw COUNT: the waitlist
        // SELECT policy is own-rows-only (a broad SELECT exposed every user's email
        // + auth id), so a direct count would only see the caller's own row.
        const { data, error } = await supabase.rpc('waitlist_feature_count', { p_feature: feature });
        setTotalWaitlist(!error && typeof data === 'number' ? data : 0);
    }, [feature]);

    // ── Check if the current user is already on the list ─────────────
    const checkStatus = useCallback(async () => {
        if (!user) {
            setLoading(false);
            return;
        }

        setLoading(true);

        try {
            const { data, error } = await supabase
                .from('waitlist')
                .select('position')
                .eq('user_id', user.id)
                .eq('feature', feature)
                .maybeSingle(); // returns null instead of error when no row found

            if (error) {
                console.error('[useWaitlist] Status check failed:', error.message);
                setLoading(false);
                return;
            }

            if (data?.position) {
                setIsOnWaitlist(true);
                setPosition(data.position);
                await fetchTotal();
            } else {
                setIsOnWaitlist(false);
                setPosition(null);
            }
        } catch (err) {
            console.error('[useWaitlist] Unexpected error:', err);
        } finally {
            setLoading(false);
        }
    }, [user, feature, fetchTotal]);

    // Run status check on mount and whenever feature / user changes
    useEffect(() => {
        checkStatus();
    }, [checkStatus]);

    // ── Join the waitlist ─────────────────────────────────────────────
    const joinWaitlist = useCallback(async (): Promise<number | null> => {
        if (!user?.id || !user?.email) return null;

        setLoading(true);

        try {
            const { data, error } = await supabase
                .from('waitlist')
                .insert({
                    user_id: user.id,
                    email: user.email,
                    feature,
                })
                .select('position')
                .single();

            if (error) {
                // Unique constraint violation → already on list
                if (error.code === '23505') {
                    await checkStatus();
                    return position;
                }
                console.error('[useWaitlist] Join failed:', error.message);
                return null;
            }

            const assignedPosition = data.position as number;

            // Update local state
            setIsOnWaitlist(true);
            setPosition(assignedPosition);
            await fetchTotal();

            return assignedPosition;
        } catch (err) {
            console.error('[useWaitlist] Unexpected error:', err);
            return null;
        } finally {
            setLoading(false);
        }
    }, [user, feature, checkStatus, fetchTotal, position]);

    return {
        isOnWaitlist,
        position,
        totalWaitlist,
        joinWaitlist,
        loading,
    };
}
