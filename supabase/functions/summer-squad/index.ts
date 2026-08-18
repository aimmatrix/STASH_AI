// supabase/functions/summer-squad/index.ts
//
// Squad lifecycle: create / invite / accept / decline / leave / state.
//
// Every rule is enforced HERE (service role), and the two that matter most —
// capacity and invites-require-friendship — are ALSO enforced by the
// summer_squad_member_guard trigger, so even a bug in this fn cannot
// over-fill a squad or let a stranger in. The client only ever renders.
//
//   • create: caller becomes a squad-mode participant + the squad's first
//     accepted member. Blocked while they hold season points as a solo
//     player (mode is season-long once scoring starts).
//   • invite: accepted members only; invitee must be an accepted friend
//     (friend_requests row — accepted rows ARE the friendship).
//   • accept: invited row → accepted (trigger enforces the cap); the invitee
//     becomes a squad-mode participant, stamping T&Cs acceptance.
//   • decline / leave: row deletion. Leaving is blocked once the caller has
//     scored this season; an empty squad deletes itself.
//   • state: squad + members + weekly points per member + caller's invites.

import { AuthError, authErrorResponse, requireAuthenticatedUser } from '../_shared/auth.ts';
import { londonDayKey, weekKeyFor } from '../_shared/summerLogic.ts';

const ALLOWED_ORIGINS = [
    'https://stashai.co.uk',
    'https://www.stashai.co.uk',
    // Legacy host — kept so links already shared keep resolving.
    'https://stash.astraai.co.uk',
    'http://localhost:8081',
    'http://localhost:19006',
];

function getCorsHeaders(req?: Request) {
    const origin = req?.headers.get('Origin') ?? '';
    const allowedOrigin = ALLOWED_ORIGINS.includes(origin) ? origin : ALLOWED_ORIGINS[0];
    return {
        'Access-Control-Allow-Origin': allowedOrigin,
        'Access-Control-Allow-Headers': 'authorization, x-client-info, apikey, content-type',
        'Access-Control-Allow-Methods': 'POST, OPTIONS',
    };
}

const json = (body: unknown, status = 200, req?: Request) =>
    new Response(JSON.stringify(body), {
        status,
        headers: { ...getCorsHeaders(req), 'Content-Type': 'application/json' },
    });

interface RequestBody {
    action?: 'create' | 'invite' | 'accept' | 'decline' | 'leave' | 'state';
    name?: string;
    squad_id?: string;
    invitee_id?: string;
}

// deno-lint-ignore no-explicit-any
type ServiceClient = any;

async function callerHasSeasonPoints(serviceClient: ServiceClient, userId: string): Promise<boolean> {
    const { count } = await serviceClient
        .from('summer_points_ledger')
        .select('id', { count: 'exact', head: true })
        .eq('user_id', userId);
    return (count ?? 0) > 0;
}

Deno.serve(async (req: Request) => {
    if (req.method === 'OPTIONS') return new Response('ok', { headers: getCorsHeaders(req) });
    if (req.method !== 'POST') return json({ error: 'Method not allowed' }, 405, req);

    try {
        const ctx = await requireAuthenticatedUser(req);
        const { user, serviceClient } = ctx;

        let body: RequestBody = {};
        try { body = await req.json(); } catch { /* validated below */ }
        const action = body.action ?? 'state';

        const { data: participant } = await serviceClient
            .from('summer_participants')
            .select('user_id, mode, squad_id, banned_until')
            .eq('user_id', user.id)
            .maybeSingle();
        if (participant?.banned_until && Date.parse(participant.banned_until) > Date.now()) {
            return json({ error: 'Account is paused' }, 403, req);
        }

        switch (action) {
            case 'create': {
                const name = body.name?.trim();
                if (!name || name.length > 30) return json({ error: 'Squad name must be 1–30 characters' }, 400, req);
                if (participant?.squad_id) return json({ error: 'You are already in a squad' }, 409, req);
                if (participant?.mode === 'solo' && await callerHasSeasonPoints(serviceClient, user.id)) {
                    return json({ error: 'You already have solo points this season — modes lock once scoring starts' }, 409, req);
                }

                const { data: squad, error: sqErr } = await serviceClient
                    .from('summer_squads')
                    .insert({ name, created_by: user.id })
                    .select('id, name')
                    .single();
                if (sqErr || !squad) {
                    console.error('[summer-squad] create failed:', sqErr?.message);
                    return json({ error: 'Could not create the squad' }, 500, req);
                }

                // Creator's own seed row — invited_by = self is the trigger's
                // friendship exemption.
                const { error: memErr } = await serviceClient.from('summer_squad_members').insert({
                    squad_id: squad.id,
                    user_id: user.id,
                    status: 'accepted',
                    invited_by: user.id,
                    responded_at: new Date().toISOString(),
                });
                if (memErr) {
                    await serviceClient.from('summer_squads').delete().eq('id', squad.id);
                    console.error('[summer-squad] seed member failed:', memErr.message);
                    return json({ error: 'Could not create the squad' }, 500, req);
                }

                const { error: partErr } = await serviceClient.from('summer_participants').upsert({
                    user_id: user.id,
                    mode: 'squad',
                    squad_id: squad.id,
                    tos_accepted_at: new Date().toISOString(),
                }, { onConflict: 'user_id' });
                if (partErr) {
                    // Roll the squad back: membership and the participant row must
                    // never disagree, or squad play would score on the solo board.
                    // Deleting the squad cascades the seed member row.
                    await serviceClient.from('summer_squads').delete().eq('id', squad.id);
                    console.error('[summer-squad] participant upsert failed:', partErr.message);
                    return json({ error: 'Could not create the squad — try again' }, 500, req);
                }

                return json({ ok: true, squad_id: squad.id }, 200, req);
            }

            case 'invite': {
                const squadId = body.squad_id?.trim();
                const inviteeId = body.invitee_id?.trim();
                if (!squadId || !inviteeId) return json({ error: 'Missing squad_id or invitee_id' }, 400, req);
                if (inviteeId === user.id) return json({ error: 'You are already in this squad' }, 400, req);

                const { data: me } = await serviceClient
                    .from('summer_squad_members')
                    .select('status')
                    .eq('squad_id', squadId).eq('user_id', user.id).eq('status', 'accepted')
                    .maybeSingle();
                if (!me) return json({ error: 'Only squad members can invite' }, 403, req);

                // The DB trigger re-checks this, but a friendly 403 beats a 500.
                const { data: friendship } = await serviceClient
                    .from('friend_requests')
                    .select('id')
                    .eq('status', 'accepted')
                    .or(`and(sender_id.eq.${user.id},recipient_id.eq.${inviteeId}),and(sender_id.eq.${inviteeId},recipient_id.eq.${user.id})`)
                    .maybeSingle();
                if (!friendship) return json({ error: 'You can only invite accepted friends' }, 403, req);

                const { data: inviteeSquad } = await serviceClient
                    .from('summer_squad_members')
                    .select('squad_id')
                    .eq('user_id', inviteeId).eq('status', 'accepted')
                    .maybeSingle();
                if (inviteeSquad) return json({ error: 'They are already in a squad' }, 409, req);

                const { error: invErr } = await serviceClient.from('summer_squad_members').insert({
                    squad_id: squadId,
                    user_id: inviteeId,
                    status: 'invited',
                    invited_by: user.id,
                });
                if (invErr) {
                    if (invErr.code === '23505') return json({ error: 'Already invited' }, 409, req);
                    console.error('[summer-squad] invite failed:', invErr.message);
                    return json({ error: invErr.message.includes('friendship') ? 'You can only invite accepted friends' : 'Could not send the invite' }, 400, req);
                }
                return json({ ok: true }, 200, req);
            }

            case 'accept': {
                const squadId = body.squad_id?.trim();
                if (!squadId) return json({ error: 'Missing squad_id' }, 400, req);
                if (participant?.squad_id) return json({ error: 'You are already in a squad' }, 409, req);
                if (participant?.mode === 'solo' && await callerHasSeasonPoints(serviceClient, user.id)) {
                    return json({ error: 'You already have solo points this season — modes lock once scoring starts' }, 409, req);
                }

                const { error: accErr } = await serviceClient
                    .from('summer_squad_members')
                    .update({ status: 'accepted', responded_at: new Date().toISOString() })
                    .eq('squad_id', squadId).eq('user_id', user.id).eq('status', 'invited');
                if (accErr) {
                    // check_violation from the cap trigger reads as "squad is full".
                    const full = accErr.message?.includes('full');
                    return json({ error: full ? 'That squad is already full' : 'Could not accept the invite' }, full ? 409 : 500, req);
                }
                const { data: nowMember } = await serviceClient
                    .from('summer_squad_members')
                    .select('status')
                    .eq('squad_id', squadId).eq('user_id', user.id).eq('status', 'accepted')
                    .maybeSingle();
                if (!nowMember) return json({ error: 'No open invite for this squad' }, 404, req);

                const { error: partErr } = await serviceClient.from('summer_participants').upsert({
                    user_id: user.id,
                    mode: 'squad',
                    squad_id: squadId,
                    tos_accepted_at: new Date().toISOString(),
                }, { onConflict: 'user_id' });
                if (partErr) {
                    // Revert acceptance so membership and the participant row can't
                    // disagree (squad play scoring on the solo board otherwise).
                    await serviceClient
                        .from('summer_squad_members')
                        .update({ status: 'invited', responded_at: null })
                        .eq('squad_id', squadId).eq('user_id', user.id);
                    console.error('[summer-squad] participant upsert failed:', partErr.message);
                    return json({ error: 'Could not accept the invite — try again' }, 500, req);
                }

                return json({ ok: true, squad_id: squadId }, 200, req);
            }

            case 'decline': {
                const squadId = body.squad_id?.trim();
                if (!squadId) return json({ error: 'Missing squad_id' }, 400, req);
                await serviceClient
                    .from('summer_squad_members')
                    .delete()
                    .eq('squad_id', squadId).eq('user_id', user.id).eq('status', 'invited');
                return json({ ok: true }, 200, req);
            }

            case 'leave': {
                const squadId = body.squad_id?.trim();
                if (!squadId) return json({ error: 'Missing squad_id' }, 400, req);
                if (await callerHasSeasonPoints(serviceClient, user.id)) {
                    return json({ error: 'You have scored this season — squads lock once scoring starts' }, 409, req);
                }
                await serviceClient
                    .from('summer_squad_members')
                    .delete()
                    .eq('squad_id', squadId).eq('user_id', user.id);
                await serviceClient
                    .from('summer_participants')
                    .delete()
                    .eq('user_id', user.id).eq('squad_id', squadId);

                const { count: remaining } = await serviceClient
                    .from('summer_squad_members')
                    .select('user_id', { count: 'exact', head: true })
                    .eq('squad_id', squadId).eq('status', 'accepted');
                if ((remaining ?? 0) === 0) {
                    await serviceClient.from('summer_squads').delete().eq('id', squadId);
                }
                return json({ ok: true }, 200, req);
            }

            case 'state': {
                // Caller's squad (accepted) — or their open invites if none.
                const { data: myRow } = await serviceClient
                    .from('summer_squad_members')
                    .select('squad_id, status')
                    .eq('user_id', user.id).eq('status', 'accepted')
                    .maybeSingle();

                const weekKey = weekKeyFor(londonDayKey());

                if (!myRow) {
                    const { data: invites } = await serviceClient
                        .from('summer_squad_members')
                        .select('squad_id, invited_by, created_at, summer_squads(name)')
                        .eq('user_id', user.id).eq('status', 'invited');
                    const inviterIds = (invites ?? [])
                        .map((i: { invited_by: string | null }) => i.invited_by)
                        .filter((id: string | null): id is string => !!id);
                    const { data: inviters } = inviterIds.length
                        ? await serviceClient.from('profiles').select('id, username, full_name').in('id', inviterIds)
                        : { data: [] };
                    return json({
                        squad: null,
                        invites: (invites ?? []).map((i: Record<string, unknown>) => ({
                            squad_id: i.squad_id,
                            squad_name: (i.summer_squads as { name?: string } | null)?.name ?? 'Squad',
                            invited_by: (inviters ?? []).find((p: { id: string }) => p.id === i.invited_by) ?? null,
                        })),
                    }, 200, req);
                }

                const squadId = myRow.squad_id;
                const [{ data: squad }, { data: members }, { data: weekPoints }] = await Promise.all([
                    serviceClient.from('summer_squads').select('id, name, created_by').eq('id', squadId).maybeSingle(),
                    serviceClient
                        .from('summer_squad_members')
                        .select('user_id, status, invited_by')
                        .eq('squad_id', squadId),
                    serviceClient
                        .from('summer_points_ledger')
                        .select('user_id, points')
                        .eq('squad_id', squadId).eq('week_key', weekKey),
                ]);

                const memberIds = (members ?? []).map((m: { user_id: string }) => m.user_id);
                const { data: profiles } = memberIds.length
                    ? await serviceClient.from('profiles').select('id, username, full_name').in('id', memberIds)
                    : { data: [] };
                const pointsBy: Record<string, number> = {};
                for (const row of weekPoints ?? []) {
                    pointsBy[row.user_id] = (pointsBy[row.user_id] ?? 0) + (row.points ?? 0);
                }

                return json({
                    squad: {
                        id: squad?.id,
                        name: squad?.name,
                        created_by: squad?.created_by,
                        week_key: weekKey,
                        week_points: Object.values(pointsBy).reduce((s, p) => s + p, 0),
                        members: (members ?? []).map((m: { user_id: string; status: string }) => ({
                            user_id: m.user_id,
                            status: m.status,
                            profile: (profiles ?? []).find((p: { id: string }) => p.id === m.user_id) ?? null,
                            week_points: pointsBy[m.user_id] ?? 0,
                            is_you: m.user_id === user.id,
                        })),
                    },
                    invites: [],
                }, 200, req);
            }

            default:
                return json({ error: 'Unknown action' }, 400, req);
        }
    } catch (err) {
        if (err instanceof AuthError) return authErrorResponse(err, getCorsHeaders(req));
        console.error('[summer-squad] error:', err);
        return json({ error: 'Internal server error' }, 500, req);
    }
});
