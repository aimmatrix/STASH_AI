import { useCallback, useEffect, useMemo, useState } from 'react';
import { invokeAuthedFunction } from '../lib/functionAuth';
import { supabase } from '../lib/supabase';

export type GoalPayoutRequestRow = {
    id: string;
    goal_id: string;
    initiator_id: string;
    status: 'pending' | 'approved' | 'declined' | 'cancelled';
    total_amount: number;
    currency: string;
    decliner_id: string | null;
    created_at: string;
    resolved_at: string | null;
};

export type GoalPayoutResponseRow = {
    id: string;
    payout_request_id: string;
    member_id: string;
    response: 'pending' | 'accepted' | 'declined';
    responded_at: string | null;
};

type RpcJson = Record<string, unknown>;

function num(v: unknown): number {
    const n = typeof v === 'number' ? v : typeof v === 'string' ? parseFloat(v) : NaN;
    return Number.isFinite(n) ? n : 0;
}

function asRpcJson(val: unknown): RpcJson | null {
    return val !== null && typeof val === 'object' && !Array.isArray(val) ? (val as RpcJson) : null;
}

/**
 * Shared-goal payout consent + initiation helpers (spec §4).
 *
 * Returns pending request rows for the goal, the viewer's response row,
 * available refund share (caller-only, source-currency pool), and RPC wrappers.
 */
export function useSharedGoalPayouts(goalId: string | null | undefined) {
    const [viewerId, setViewerId] = useState<string | null>(null);
    const [pendingRequest, setPendingRequest] = useState<GoalPayoutRequestRow | null>(null);
    const [myResponse, setMyResponse] = useState<GoalPayoutResponseRow | null>(null);
    const [myShareSourceAmount, setMyShareSourceAmount] = useState<number>(0);
    const [myShareCurrency, setMyShareCurrency] = useState<string>('GBP');
    const [mixedSourceCurrencies, setMixedSourceCurrencies] = useState(false);
    const [loading, setLoading] = useState(false);

    const fetchAll = useCallback(async () => {
        if (!goalId) {
            setPendingRequest(null);
            setMyResponse(null);
            setViewerId(null);
            return;
        }

        setLoading(true);
        try {
            const { data: { user } } = await supabase.auth.getUser();
            if (!user) {
                setViewerId(null);
                setPendingRequest(null);
                setMyResponse(null);
                return;
            }
            setViewerId(user.id);

            const { data: reqRow, error: reqErr } = await supabase
                .from('goal_payout_requests')
                .select(
                    'id, goal_id, initiator_id, status, total_amount, currency, decliner_id, created_at, resolved_at',
                )
                .eq('goal_id', goalId)
                .eq('status', 'pending')
                .maybeSingle();

            if (reqErr) {
                console.error('[payout-write-failed] fetch goal_payout_requests', reqErr);
                setPendingRequest(null);
                setMyResponse(null);
                return;
            }

            if (!reqRow) {
                setPendingRequest(null);
                setMyResponse(null);
                setMyShareSourceAmount(0);
                setMixedSourceCurrencies(false);
                return;
            }

            const mappedReq: GoalPayoutRequestRow = {
                id: reqRow.id,
                goal_id: reqRow.goal_id,
                initiator_id: reqRow.initiator_id,
                status: reqRow.status as GoalPayoutRequestRow['status'],
                total_amount: num(reqRow.total_amount),
                currency: String(reqRow.currency || 'GBP'),
                decliner_id: reqRow.decliner_id,
                created_at: reqRow.created_at,
                resolved_at: reqRow.resolved_at,
            };
            setPendingRequest(mappedReq);

            const { data: respRow, error: respErr } = await supabase
                .from('goal_payout_responses')
                .select('id, payout_request_id, member_id, response, responded_at')
                .eq('payout_request_id', mappedReq.id)
                .eq('member_id', user.id)
                .maybeSingle();

            if (respErr) {
                console.error('[payout-write-failed] fetch goal_payout_responses', respErr);
                setMyResponse(null);
                return;
            }

            if (!respRow) {
                setMyResponse(null);
            } else {
                setMyResponse({
                    id: respRow.id,
                    payout_request_id: respRow.payout_request_id,
                    member_id: respRow.member_id,
                    response: respRow.response as GoalPayoutResponseRow['response'],
                    responded_at: respRow.responded_at,
                });
            }

            const { data: contribRows, error: cErr } = await supabase
                .from('goal_contributions')
                .select('amount, withdrawn_amount, exchange_rate, source_currency')
                .eq('goal_id', goalId)
                .eq('contributor_id', user.id);

            if (cErr) {
                console.error('[payout-write-failed] fetch contributions for share', cErr);
                setMyShareSourceAmount(0);
                setMixedSourceCurrencies(false);
                return;
            }

            const rows = contribRows ?? [];
            let sumSrc = 0;
            const curs = new Set<string>();
            for (const r of rows) {
                const amt = num(r.amount);
                const w = num(r.withdrawn_amount);
                const rate = num(r.exchange_rate);
                const rem = amt - w;
                if (rem <= 0 || rate <= 0) continue;
                sumSrc += rem / rate;
                curs.add(String(r.source_currency || 'GBP'));
            }

            setMixedSourceCurrencies(curs.size > 1);
            setMyShareCurrency(curs.size === 1 ? [...curs][0] : 'GBP');
            setMyShareSourceAmount(Math.round(sumSrc * 100) / 100);
        } finally {
            setLoading(false);
        }
    }, [goalId]);

    useEffect(() => {
        fetchAll();
    }, [fetchAll]);

    useEffect(() => {
        if (!goalId || !viewerId || !pendingRequest?.id) return;

        const channel = supabase
            .channel(`goal-payout-${goalId}-${viewerId}`)
            .on(
                'postgres_changes',
                {
                    event: '*',
                    schema: 'public',
                    table: 'goal_payout_requests',
                    filter: `goal_id=eq.${goalId}`,
                },
                () => fetchAll(),
            )
            .on(
                'postgres_changes',
                {
                    event: '*',
                    schema: 'public',
                    table: 'goal_payout_responses',
                    filter: `payout_request_id=eq.${pendingRequest.id}`,
                },
                () => fetchAll(),
            )
            .subscribe();

        return () => {
            supabase.removeChannel(channel);
        };
    }, [goalId, viewerId, pendingRequest?.id, fetchAll]);

    const initiate = useCallback(async (): Promise<{ ok: boolean; message?: string }> => {
        if (!goalId) return { ok: false, message: 'Missing goal' };

        const { data: raw, error } = await supabase.rpc('initiate_goal_payout', { p_goal_id: goalId });
        const data = asRpcJson(raw);

        if (error || !data?.success) {
            console.error('[payout-write-failed] initiate_goal_payout', error || data);
            return {
                ok: false,
                message: typeof data?.message === 'string'
                    ? data.message
                    : typeof error?.message === 'string'
                        ? error.message
                        : 'Could not start payout.',
            };
        }

        const requestId = typeof data.request_id === 'string' ? data.request_id : null;
        await fetchAll();

        if (requestId) {
            invokeAuthedFunction('notify-goal-payout', {
                body: { event: 'initiated', request_id: requestId },
            }).catch(() => {});
        }

        return { ok: true };
    }, [goalId, fetchAll]);

    const respond = useCallback(
        async (
            accept: boolean,
        ): Promise<{ ok: boolean; resolution?: string; message?: string }> => {
            if (!pendingRequest?.id) return { ok: false, message: 'No pending payout.' };

            const { data: raw, error } = await supabase.rpc('respond_to_goal_payout', {
                p_request_id: pendingRequest.id,
                p_accept: accept,
            });
            const data = asRpcJson(raw);

            if (error || !data?.success) {
                console.error('[payout-write-failed] respond_to_goal_payout', error || data);
                return {
                    ok: false,
                    message: typeof data?.message === 'string'
                        ? data.message
                        : typeof error?.message === 'string'
                            ? error.message
                            : 'Could not submit response.',
                };
            }

            const resolution = typeof data.resolution === 'string' ? data.resolution : undefined;
            const remaining =
                typeof data.remaining_responders === 'number' ? data.remaining_responders : undefined;

            const { data: { user } } = await supabase.auth.getUser();
            if (user) {
                invokeAuthedFunction('notify-goal-payout', {
                    body: {
                        event: 'responded',
                        request_id: pendingRequest.id,
                        responder_id: user.id,
                        response: accept ? 'accepted' : 'declined',
                        resolution: (resolution === 'completed'
                            ? 'completed'
                            : resolution === 'declined'
                                ? 'declined'
                                : 'pending') as 'pending' | 'declined' | 'completed',
                        remaining_responders: remaining,
                    },
                }).catch(() => {});
            }

            await fetchAll();
            return { ok: true, resolution };
        },
        [pendingRequest?.id, fetchAll],
    );

    const cancel = useCallback(async (): Promise<{ ok: boolean; message?: string }> => {
        if (!pendingRequest?.id) return { ok: false, message: 'No pending payout.' };

        const { data: raw, error } = await supabase.rpc('cancel_goal_payout', {
            p_request_id: pendingRequest.id,
        });
        const data = asRpcJson(raw);

        if (error || !data?.success) {
            console.error('[payout-write-failed] cancel_goal_payout', error || data);
            return {
                ok: false,
                message: typeof error?.message === 'string' ? error.message : 'Could not cancel.',
            };
        }

        invokeAuthedFunction('notify-goal-payout', {
            body: { event: 'cancelled', request_id: pendingRequest.id },
        }).catch(() => {});

        await fetchAll();
        return { ok: true };
    }, [pendingRequest?.id, fetchAll]);

    const viewerNeedsConsent = useMemo(() => {
        if (!viewerId || !pendingRequest) return false;
        if (pendingRequest.initiator_id === viewerId) return false;
        return myResponse?.response === 'pending';
    }, [viewerId, pendingRequest, myResponse?.response]);

    return {
        pendingRequest,
        myResponse,
        loading,
        viewerId,
        viewerNeedsConsent,
        myShareSourceAmount,
        myShareCurrency,
        mixedSourceCurrencies,
        refetch: fetchAll,
        initiate,
        respond,
        cancel,
    };
}
