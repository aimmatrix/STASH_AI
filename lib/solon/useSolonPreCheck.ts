import { useEffect, useMemo, useState } from 'react';
import { useAuth } from '../../context/AuthContext';
import { evaluatePreSpendRules, type PreSpendResult, type SolonSeverity } from './impulseRules';
import { loadSolonSpendContext } from './loadSpendContext';

const DEFAULT_RESULT: PreSpendResult = {
    shouldFlag: false,
    reason: '',
    severity: 'caution',
};

/**
 * Pre-spend impulse check for QuickExpenseModal / TransactionBottomSheet callers.
 * Fetches live safe-to-spend context; re-runs when `amount` or `category` change.
 */
export function useSolonPreCheck(amount: number, category: string): PreSpendResult & {
    loading: boolean;
} {
    const { user } = useAuth();
    const [ctx, setCtx] = useState<Awaited<ReturnType<typeof loadSolonSpendContext>> | null>(null);
    const [loading, setLoading] = useState(false);

    useEffect(() => {
        if (!user) {
            setCtx(null);
            return;
        }
        let cancelled = false;
        setLoading(true);
        void loadSolonSpendContext(user.id).then((c) => {
            if (!cancelled) {
                setCtx(c);
                setLoading(false);
            }
        });
        return () => {
            cancelled = true;
        };
    }, [user?.id]);

    return useMemo(() => {
        if (!user || !ctx || amount <= 0) {
            return { ...DEFAULT_RESULT, loading };
        }
        const evaluated = evaluatePreSpendRules(amount, category, {
            safeToSpendToday: ctx.safeToSpendToday,
            recentOutflows: ctx.recentOutflows,
            // An active runway is the tighter constraint — see PreSpendInput.
            runwaySafeToSpendToday: ctx.runway ? ctx.runway.todaySafeToSpend : null,
            // …and a near HIGH event is a claim on the money that today's
            // safe-to-spend knows nothing about.
            nearestHighEvent: ctx.nearestHighEvent,
        });
        return { ...evaluated, loading };
    }, [amount, category, ctx, loading, user]);
}

export type { SolonSeverity, PreSpendResult };
