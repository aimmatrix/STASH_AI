// hooks/useGoalInvites.ts
//
// Pending goal invites for the signed-in user (incoming + outgoing) plus
// the mutation helpers used by the Goals screens.

import { useCallback, useEffect, useState } from 'react';
import { useAuth } from '../context/AuthContext';
import { supabase } from '../lib/supabase';
import { invokeAuthedFunction } from '../lib/functionAuth';

export interface IncomingGoalInvite {
    invite_id: string;
    goal_id: string;
    goal_name: string;
    goal_target: number | null;
    goal_currency: string;
    sender_id: string;
    sender_username: string | null;
    sender_full_name: string | null;
    created_at: string;
}

export interface OutgoingGoalInvite {
    invite_id: string;
    goal_id: string;
    goal_name: string;
    recipient_id: string;
    recipient_username: string | null;
    recipient_full_name: string | null;
    created_at: string;
}

export interface GoalInvitesOverview {
    incoming: IncomingGoalInvite[];
    outgoing: OutgoingGoalInvite[];
}

const EMPTY: GoalInvitesOverview = { incoming: [], outgoing: [] };

export function useGoalInvites() {
    const { user } = useAuth();
    const [data, setData] = useState<GoalInvitesOverview>(EMPTY);
    const [loading, setLoading] = useState(true);

    const refresh = useCallback(async () => {
        if (!user?.id) {
            setData(EMPTY);
            setLoading(false);
            return;
        }
        setLoading(true);
        try {
            const { data: res, error } = await supabase.rpc('list_goal_invites');
            if (error || !res || (res as { error?: string }).error) {
                setData(EMPTY);
            } else {
                setData({
                    incoming: ((res as { incoming?: IncomingGoalInvite[] }).incoming) ?? [],
                    outgoing: ((res as { outgoing?: OutgoingGoalInvite[] }).outgoing) ?? [],
                });
            }
        } finally {
            setLoading(false);
        }
    }, [user?.id]);

    useEffect(() => { void refresh(); }, [refresh]);

    return { data, loading, refresh };
}

export type SendGoalInviteCode =
    | 'unauthenticated' | 'invalid_target' | 'goal_not_found' | 'not_a_member'
    | 'not_friends' | 'already_member' | 'already_pending' | 'network_error';

export interface SendGoalInviteResult {
    ok: boolean;
    code?: SendGoalInviteCode;
    invite_id?: string;
    result?: 'sent' | 'reopened';
}

export async function sendGoalInvite(goalId: string, recipientUserId: string): Promise<SendGoalInviteResult> {
    try {
        const { data, error } = await supabase.rpc('send_goal_invite', {
            p_goal_id: goalId,
            p_recipient_id: recipientUserId,
        });
        if (error || !data) return { ok: false, code: 'network_error' };
        const result = data as SendGoalInviteResult;
        if (result.ok && result.invite_id) {
            // Fire-and-forget push notification. We don't block on it because
            // the invite already exists server-side; push is best-effort.
            void invokeAuthedFunction('notify-goal-invite', {
                body: { invite_id: result.invite_id },
            }).catch(() => {});
        }
        return result;
    } catch {
        return { ok: false, code: 'network_error' };
    }
}

export async function respondToGoalInvite(
    inviteId: string,
    accept: boolean,
): Promise<{ ok: boolean; code?: string; goal_id?: string; message?: string }> {
    try {
        const { data, error } = await supabase.rpc('respond_to_goal_invite', {
            p_invite_id: inviteId,
            p_accept: accept,
        });
        if (error || !data) return { ok: false, code: 'network_error' };
        return data as { ok: boolean; code?: string; goal_id?: string; message?: string };
    } catch {
        return { ok: false, code: 'network_error' };
    }
}

export async function cancelGoalInvite(inviteId: string): Promise<{ ok: boolean; code?: string }> {
    try {
        const { data, error } = await supabase.rpc('cancel_goal_invite', { p_invite_id: inviteId });
        if (error || !data) return { ok: false, code: 'network_error' };
        return data as { ok: boolean; code?: string };
    } catch {
        return { ok: false, code: 'network_error' };
    }
}
