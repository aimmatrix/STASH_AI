/**
 * hooks/useMerchantNudge.ts
 *
 * Fetches the user's last 90 days of expense transactions, runs the merchant
 * savings analysis, filters by opt-out / cooldown / daily cap, and exposes the
 * top candidate (if any) along with dismiss / opt-out actions.
 */

import { useCallback, useEffect, useRef, useState } from 'react';
import { supabase } from '../lib/supabase';
import { findMerchantNudges } from '../lib/merchantInsights';
import type { MerchantNudgeCandidate } from '../lib/merchantInsights';
import {
    canShowNudgeToday,
    dismissCategory,
    isCategoryOptedOut,
    isInCooldown,
    markNudgeShown,
} from '../lib/merchantNudgeState';

export function useMerchantNudge(userId: string | null | undefined): {
    candidate: MerchantNudgeCandidate | null;
    loading: boolean;
    dismiss: () => void;
    optOut: () => void;
} {
    const [candidate, setCandidate] = useState<MerchantNudgeCandidate | null>(null);
    const [loading, setLoading] = useState(false);
    // Keep a stable ref to the current candidate for use inside dismiss/optOut callbacks.
    const candidateRef = useRef<MerchantNudgeCandidate | null>(null);
    candidateRef.current = candidate;

    useEffect(() => {
        if (!userId) {
            setCandidate(null);
            return;
        }
        const uid = userId;

        let cancelled = false;

        const run = async () => {
            setLoading(true);
            try {
                // Global daily frequency cap — bail early to avoid unnecessary DB hit.
                const allowed = await canShowNudgeToday(uid);
                if (!allowed) {
                    if (!cancelled) setCandidate(null);
                    return;
                }

                // Fetch last 90 days of expense transactions.
                const now = new Date();
                const windowStart = new Date(now.getTime() - 90 * 24 * 60 * 60 * 1000);

                const { data, error } = await supabase
                    .from('transactions')
                    .select('merchant,category,amount,type,created_at')
                    .eq('user_id', uid)
                    .eq('type', 'expense')
                    .gte('created_at', windowStart.toISOString())
                    .limit(1000);

                if (error || !data || cancelled) {
                    if (!cancelled) setCandidate(null);
                    return;
                }

                // Map to MerchantTxn shape.
                const txns = data.map((row: {
                    merchant: string | null;
                    category: string | null;
                    amount: number | string | null;
                    created_at: string;
                }) => ({
                    merchant: row.merchant ?? '',
                    category: row.category ?? 'Other',
                    amount: Math.abs(Number(row.amount)),
                    date: row.created_at,
                }));

                // Compute candidates.
                const allCandidates = findMerchantNudges(txns);

                // Filter out opted-out and cooldown categories.
                const eligibleChecks = await Promise.all(
                    allCandidates.map(async (c) => {
                        const optedOut = await isCategoryOptedOut(uid, c.category);
                        const inCooldown = await isInCooldown(uid, c.category);
                        return { c, ok: !optedOut && !inCooldown };
                    }),
                );
                const eligible = eligibleChecks.filter((e) => e.ok).map((e) => e.c);

                if (cancelled) return;

                const top = eligible[0] ?? null;
                setCandidate(top);

                // Mark shown if we have a candidate to display.
                if (top) {
                    await markNudgeShown(uid);
                }
            } catch {
                if (!cancelled) setCandidate(null);
            } finally {
                if (!cancelled) setLoading(false);
            }
        };

        run();
        return () => { cancelled = true; };
    }, [userId]);

    const dismiss = useCallback(() => {
        const c = candidateRef.current;
        if (!c || !userId) return;
        dismissCategory(userId, c.category).catch(() => {});
        setCandidate(null);
    }, [userId]);

    const optOut = useCallback(() => {
        const c = candidateRef.current;
        if (!c || !userId) return;
        // Import optOutCategory inline to avoid circular dep risk
        import('../lib/merchantNudgeState').then(({ optOutCategory }) => {
            optOutCategory(userId, c.category).catch(() => {});
        }).catch(() => {});
        setCandidate(null);
    }, [userId]);

    return { candidate, loading, dismiss, optOut };
}
