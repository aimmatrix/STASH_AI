/**
 * __tests__/family.test.ts
 *
 * Coverage for lib/family.ts (Family Chores client data layer):
 *  - fetchFamilyLinks: myRole derivation per link, counterpart resolution
 *    (nickname→username→full_name priority, resolved locally in lib/family.ts
 *    — it does NOT import lib/userDisplay, so this tests the actual local
 *    resolveName behavior), snake→camel mapping, status='active' filter
 *    (the query itself filters server-side via .eq('status','active') — no
 *    client-side 'removed' filtering to assert separately).
 *  - fetchFamilyChores: full snake→camel mapping, empty linkIds short-circuit
 *    (verified: supabase.from is never called).
 *  - RPC wrappers: approveChore, joinFamily, declineChore, sendMoney — exact
 *    rpc name + params (including p_source_* null defaults and fx passthrough),
 *    success passthrough, and error normalization to {error:'rpc_failed', message}.
 *  - notifyChore: fire-and-forget — calls functions.invoke('notify-chore', ...)
 *    with {chore_id, event}; a rejected invoke must not throw/unhandled-reject.
 */

jest.mock('../lib/supabase', () => ({
    supabase: {
        auth: { getUser: jest.fn() },
        from: jest.fn(),
        rpc: jest.fn(),
        functions: { invoke: jest.fn() },
    },
}));

import { supabase } from '../lib/supabase';
import {
    fetchFamilyLinks,
    fetchFamilyChores,
    approveChore,
    joinFamily,
    declineChore,
    sendMoney,
    countActionable,
    notifyChore,
    notifyFamilyJoined,
} from '../lib/family';

const getUserMock = supabase.auth.getUser as jest.Mock;
const fromMock = supabase.from as jest.Mock;
const rpcMock = supabase.rpc as jest.Mock;
const invokeMock = supabase.functions.invoke as jest.Mock;

beforeEach(() => {
    getUserMock.mockReset();
    fromMock.mockReset();
    rpcMock.mockReset();
    invokeMock.mockReset();
});

// ── fetchFamilyLinks ────────────────────────────────────────────────────────

describe('fetchFamilyLinks', () => {
    function mockLinksQuery(data: unknown[] | null, error: { message: string } | null = null) {
        // .from('family_links').select().eq().order()
        return {
            select: jest.fn(() => ({
                eq: jest.fn(() => ({
                    order: jest.fn(async () => ({ data, error })),
                })),
            })),
        };
    }

    function mockProfilesQuery(data: unknown[] | null) {
        // .from('profiles').select().in()
        return {
            select: jest.fn(() => ({
                in: jest.fn(async () => ({ data, error: null })),
            })),
        };
    }

    it('returns [] with no supabase calls when there is no signed-in user', async () => {
        getUserMock.mockResolvedValueOnce({ data: { user: null } });

        const result = await fetchFamilyLinks();

        expect(result).toEqual([]);
        expect(fromMock).not.toHaveBeenCalled();
    });

    it('derives myRole per link, resolves counterpart via nickname>username>full_name, and maps snake→camel', async () => {
        getUserMock.mockResolvedValueOnce({ data: { user: { id: 'user-1' } } });

        const rows = [
            {
                id: 'link-parent-role',
                parent_id: 'user-1',
                member_id: 'user-2',
                status: 'active',
                created_at: '2026-08-01T10:00:00.000Z',
            },
            {
                id: 'link-member-role',
                parent_id: 'user-3',
                member_id: 'user-1',
                status: 'active',
                created_at: '2026-08-02T10:00:00.000Z',
            },
        ];

        const profiles = [
            // user-2: nickname wins over username/full_name.
            { id: 'user-2', nickname: 'Buddy', username: 'user2handle', full_name: 'User Two', avatar_url: 'https://a/2.png' },
            // user-3: no nickname, username wins over full_name.
            { id: 'user-3', nickname: null, username: 'user3handle', full_name: 'User Three', avatar_url: null },
        ];

        fromMock.mockImplementation((table: string) => {
            if (table === 'family_links') return mockLinksQuery(rows);
            if (table === 'profiles') return mockProfilesQuery(profiles);
            throw new Error(`unexpected table ${table}`);
        });

        const result = await fetchFamilyLinks();

        expect(result).toEqual([
            {
                id: 'link-parent-role',
                parentId: 'user-1',
                memberId: 'user-2',
                status: 'active',
                createdAt: '2026-08-01T10:00:00.000Z',
                monitoringRequestedAt: null,
                monitoringConsentedAt: null,
                myRole: 'parent',
                counterpart: { id: 'user-2', name: 'Buddy', avatarUrl: 'https://a/2.png' },
            },
            {
                id: 'link-member-role',
                parentId: 'user-3',
                memberId: 'user-1',
                status: 'active',
                createdAt: '2026-08-02T10:00:00.000Z',
                monitoringRequestedAt: null,
                monitoringConsentedAt: null,
                myRole: 'member',
                counterpart: { id: 'user-3', name: 'user3handle', avatarUrl: null },
            },
        ]);
    });

    it('falls back through the full name priority chain and to null when no name field is set', async () => {
        getUserMock.mockResolvedValueOnce({ data: { user: { id: 'user-1' } } });

        const rows = [
            { id: 'link-1', parent_id: 'user-1', member_id: 'user-2', status: 'active', created_at: '2026-08-01T00:00:00.000Z' },
        ];
        // full_name only (nickname and username blank/whitespace) → falls through to full_name.
        const profiles = [
            { id: 'user-2', nickname: '   ', username: '', full_name: 'Full Name Only', avatar_url: null },
        ];

        fromMock.mockImplementation((table: string) => {
            if (table === 'family_links') return mockLinksQuery(rows);
            if (table === 'profiles') return mockProfilesQuery(profiles);
            throw new Error(`unexpected table ${table}`);
        });

        const result = await fetchFamilyLinks();
        expect(result[0].counterpart.name).toBe('Full Name Only');
    });

    it('resolves counterpart.name to null when the profile row is missing entirely', async () => {
        getUserMock.mockResolvedValueOnce({ data: { user: { id: 'user-1' } } });

        const rows = [
            { id: 'link-1', parent_id: 'user-1', member_id: 'user-2', status: 'active', created_at: '2026-08-01T00:00:00.000Z' },
        ];

        fromMock.mockImplementation((table: string) => {
            if (table === 'family_links') return mockLinksQuery(rows);
            if (table === 'profiles') return mockProfilesQuery([]); // no matching profile row
            throw new Error(`unexpected table ${table}`);
        });

        const result = await fetchFamilyLinks();
        expect(result[0].counterpart).toEqual({ id: 'user-2', name: null, avatarUrl: null });
    });

    it('filters server-side by status=active — the query is built with .eq("status","active")', async () => {
        getUserMock.mockResolvedValueOnce({ data: { user: { id: 'user-1' } } });

        const eqSpy = jest.fn(() => ({ order: jest.fn(async () => ({ data: [], error: null })) }));
        fromMock.mockImplementation((table: string) => {
            if (table === 'family_links') return { select: jest.fn(() => ({ eq: eqSpy })) };
            throw new Error(`unexpected table ${table}`);
        });

        await fetchFamilyLinks();

        expect(eqSpy).toHaveBeenCalledWith('status', 'active');
    });

    it('THROWS (never returns []) and skips the profiles lookup when the links query errors', async () => {
        // [] must mean "no links" and nothing else: swallowing the error here is
        // what let a flaky refresh flip a real family to the invite empty state.
        getUserMock.mockResolvedValueOnce({ data: { user: { id: 'user-1' } } });
        fromMock.mockImplementation((table: string) => {
            if (table === 'family_links') return mockLinksQuery(null, { message: 'boom' });
            throw new Error(`unexpected table ${table}`);
        });

        await expect(fetchFamilyLinks()).rejects.toEqual({ message: 'boom' });

        // Only the family_links table should have been touched.
        expect(fromMock).toHaveBeenCalledTimes(1);
    });

    it('returns [] when the links query resolves with an empty array', async () => {
        getUserMock.mockResolvedValueOnce({ data: { user: { id: 'user-1' } } });
        fromMock.mockImplementation((table: string) => {
            if (table === 'family_links') return mockLinksQuery([]);
            throw new Error(`unexpected table ${table}`);
        });

        const result = await fetchFamilyLinks();
        expect(result).toEqual([]);
        expect(fromMock).toHaveBeenCalledTimes(1);
    });
});

// ── fetchFamilyChores ───────────────────────────────────────────────────────

describe('fetchFamilyChores', () => {
    it('returns [] without calling supabase when linkIds is empty', async () => {
        const result = await fetchFamilyChores([]);

        expect(result).toEqual([]);
        expect(fromMock).not.toHaveBeenCalled();
    });

    it('maps a full chore row from snake_case to camelCase', async () => {
        const row = {
            id: 'chore-1',
            link_id: 'link-1',
            created_by: 'user-1',
            assignee_id: 'user-2',
            kind: 'chore',
            title: 'Clean room',
            note: 'before dinner',
            reward_amount: 5,
            reward_currency: 'GBP',
            destination: 'wallet',
            goal_id: null,
            status: 'open',
            proof_path: null,
            proof_submitted_at: null,
            decline_reason: null,
            decided_at: null,
            created_at: '2026-08-01T00:00:00.000Z',
        };

        const inSpy = jest.fn(() => ({ order: jest.fn(async () => ({ data: [row], error: null })) }));
        fromMock.mockImplementation((table: string) => {
            if (table === 'family_chores') return { select: jest.fn(() => ({ in: inSpy })) };
            throw new Error(`unexpected table ${table}`);
        });

        const result = await fetchFamilyChores(['link-1']);

        expect(result).toEqual([{
            id: 'chore-1',
            linkId: 'link-1',
            createdBy: 'user-1',
            assigneeId: 'user-2',
            kind: 'chore',
            title: 'Clean room',
            note: 'before dinner',
            rewardAmount: 5,
            rewardCurrency: 'GBP',
            destination: 'wallet',
            goalId: null,
            status: 'open',
            proofPath: null,
            proofSubmittedAt: null,
            declineReason: null,
            decidedAt: null,
            createdAt: '2026-08-01T00:00:00.000Z',
        }]);
        expect(inSpy).toHaveBeenCalledWith('link_id', ['link-1']);
    });

    it('passes multiple linkIds through to the .in() filter', async () => {
        const inSpy = jest.fn(() => ({ order: jest.fn(async () => ({ data: [], error: null })) }));
        fromMock.mockImplementation((table: string) => {
            if (table === 'family_chores') return { select: jest.fn(() => ({ in: inSpy })) };
            throw new Error(`unexpected table ${table}`);
        });

        await fetchFamilyChores(['link-1', 'link-2']);

        expect(inSpy).toHaveBeenCalledWith('link_id', ['link-1', 'link-2']);
    });

    it('THROWS (never returns []) when the query errors', async () => {
        fromMock.mockImplementation((table: string) => {
            if (table === 'family_chores') {
                return { select: jest.fn(() => ({ in: jest.fn(() => ({ order: jest.fn(async () => ({ data: null, error: { message: 'boom' } })) })) })) };
            }
            throw new Error(`unexpected table ${table}`);
        });

        await expect(fetchFamilyChores(['link-1'])).rejects.toEqual({ message: 'boom' });
    });

    it('still returns [] when the query succeeds with a null payload', async () => {
        fromMock.mockImplementation((table: string) => {
            if (table === 'family_chores') {
                return { select: jest.fn(() => ({ in: jest.fn(() => ({ order: jest.fn(async () => ({ data: null, error: null })) })) })) };
            }
            throw new Error(`unexpected table ${table}`);
        });

        await expect(fetchFamilyChores(['link-1'])).resolves.toEqual([]);
    });
});

// ── RPC wrappers ─────────────────────────────────────────────────────────

describe('RPC wrappers', () => {
    describe('approveChore', () => {
        it('calls approve_family_chore with fx passthrough', async () => {
            rpcMock.mockResolvedValueOnce({ data: { success: true }, error: null });

            const result = await approveChore('chore-1', { sourceAmount: 12.5, sourceCurrency: 'USD', exchangeRate: 1.27 });

            expect(rpcMock).toHaveBeenCalledWith('approve_family_chore', {
                p_chore_id: 'chore-1',
                p_source_amount: 12.5,
                p_source_currency: 'USD',
                p_exchange_rate: 1.27,
            });
            expect(result).toEqual({ success: true });
        });

        it('defaults p_source_* to null when no fx arg is given', async () => {
            rpcMock.mockResolvedValueOnce({ data: { success: true }, error: null });

            await approveChore('chore-1');

            expect(rpcMock).toHaveBeenCalledWith('approve_family_chore', {
                p_chore_id: 'chore-1',
                p_source_amount: null,
                p_source_currency: null,
                p_exchange_rate: null,
            });
        });

        it('defaults p_source_* to null when fx is given but its fields are undefined', async () => {
            rpcMock.mockResolvedValueOnce({ data: { success: true }, error: null });

            await approveChore('chore-1', {});

            expect(rpcMock).toHaveBeenCalledWith('approve_family_chore', {
                p_chore_id: 'chore-1',
                p_source_amount: null,
                p_source_currency: null,
                p_exchange_rate: null,
            });
        });

        it('normalizes a supabase error to {error:"rpc_failed", message}', async () => {
            rpcMock.mockResolvedValueOnce({ data: null, error: { message: 'not authorized' } });

            const result = await approveChore('chore-1');

            expect(result).toEqual({ error: 'rpc_failed', message: 'not authorized' });
        });
    });

    describe('joinFamily', () => {
        it('calls join_family with p_code and passes through success payload', async () => {
            rpcMock.mockResolvedValueOnce({ data: { success: true, link_id: 'link-9' }, error: null });

            const result = await joinFamily('ABC123');

            expect(rpcMock).toHaveBeenCalledWith('join_family', { p_code: 'ABC123' });
            expect(result).toEqual({ success: true, link_id: 'link-9' });
        });

        it('normalizes a supabase error', async () => {
            rpcMock.mockResolvedValueOnce({ data: null, error: { message: 'invalid code' } });

            const result = await joinFamily('BAD');

            expect(result).toEqual({ error: 'rpc_failed', message: 'invalid code' });
        });

        it('passes through a server-side error payload as-is (not renormalized)', async () => {
            rpcMock.mockResolvedValueOnce({ data: { error: 'code_expired' }, error: null });

            const result = await joinFamily('EXPIRED');

            expect(result).toEqual({ error: 'code_expired' });
        });
    });

    describe('declineChore', () => {
        it('calls decline_family_chore with p_chore_id and p_reason', async () => {
            rpcMock.mockResolvedValueOnce({ data: { success: true }, error: null });

            const result = await declineChore('chore-1', 'not done properly');

            expect(rpcMock).toHaveBeenCalledWith('decline_family_chore', {
                p_chore_id: 'chore-1',
                p_reason: 'not done properly',
            });
            expect(result).toEqual({ success: true });
        });

        it('normalizes a supabase error', async () => {
            rpcMock.mockResolvedValueOnce({ data: null, error: { message: 'already decided' } });

            const result = await declineChore('chore-1', 'reason');

            expect(result).toEqual({ error: 'rpc_failed', message: 'already decided' });
        });
    });

    describe('sendMoney', () => {
        it('calls send_family_money with full args including fx passthrough', async () => {
            rpcMock.mockResolvedValueOnce({ data: { success: true, chore_id: 'chore-42' }, error: null });

            const result = await sendMoney({
                linkId: 'link-1',
                amount: 20,
                currency: 'GBP',
                destination: 'goal',
                goalId: 'goal-1',
                note: 'pocket money',
                fx: { sourceAmount: 25, sourceCurrency: 'USD', exchangeRate: 0.8 },
            });

            expect(rpcMock).toHaveBeenCalledWith('send_family_money', {
                p_link_id: 'link-1',
                p_amount: 20,
                p_currency: 'GBP',
                p_destination: 'goal',
                p_goal_id: 'goal-1',
                p_note: 'pocket money',
                p_source_amount: 25,
                p_source_currency: 'USD',
                p_exchange_rate: 0.8,
            });
            expect(result).toEqual({ success: true, chore_id: 'chore-42' });
        });

        it('defaults optional fields (goalId, note, fx) to null when omitted', async () => {
            rpcMock.mockResolvedValueOnce({ data: { success: true }, error: null });

            await sendMoney({
                linkId: 'link-1',
                amount: 10,
                currency: 'GBP',
                destination: 'wallet',
            });

            expect(rpcMock).toHaveBeenCalledWith('send_family_money', {
                p_link_id: 'link-1',
                p_amount: 10,
                p_currency: 'GBP',
                p_destination: 'wallet',
                p_goal_id: null,
                p_note: null,
                p_source_amount: null,
                p_source_currency: null,
                p_exchange_rate: null,
            });
        });

        it('normalizes a supabase error', async () => {
            rpcMock.mockResolvedValueOnce({ data: null, error: { message: 'insufficient balance' } });

            const result = await sendMoney({ linkId: 'link-1', amount: 10, currency: 'GBP', destination: 'wallet' });

            expect(result).toEqual({ error: 'rpc_failed', message: 'insufficient balance' });
        });
    });
});

// ── notifyChore ─────────────────────────────────────────────────────────

describe('notifyChore', () => {
    it('calls functions.invoke("notify-chore", {body:{chore_id, event}})', () => {
        invokeMock.mockResolvedValueOnce({ data: null, error: null });

        notifyChore('chore-1', 'approved');

        expect(invokeMock).toHaveBeenCalledWith('notify-chore', {
            body: { chore_id: 'chore-1', event: 'approved' },
        });
    });

    it('is fire-and-forget: returns void synchronously without awaiting the invoke call', () => {
        let resolveInvoke: (v: unknown) => void = () => undefined;
        invokeMock.mockReturnValueOnce(new Promise((resolve) => { resolveInvoke = resolve; }));

        const returnValue = notifyChore('chore-2', 'created');

        expect(returnValue).toBeUndefined();
        resolveInvoke({ data: null, error: null }); // avoid an unresolved-promise leak between tests
    });

    it('does not throw or produce an unhandled rejection when invoke rejects', async () => {
        invokeMock.mockReturnValueOnce(Promise.reject(new Error('network down')));

        expect(() => notifyChore('chore-3', 'declined')).not.toThrow();

        // Flush microtasks so the internal .catch() has a chance to run before
        // the test ends (a real unhandled rejection would otherwise surface
        // as a global "unhandledRejection" and fail the run).
        await new Promise((resolve) => setImmediate(resolve));
    });

    it('accepts the cancelled event', () => {
        invokeMock.mockResolvedValueOnce({ data: null, error: null });

        notifyChore('chore-4', 'cancelled');

        expect(invokeMock).toHaveBeenCalledWith('notify-chore', {
            body: { chore_id: 'chore-4', event: 'cancelled' },
        });
    });
});

// ── countActionable ─────────────────────────────────────────────────────

describe('countActionable', () => {
    const ME = 'user-me';
    const THEM = 'user-them';
    const chore = (assigneeId: string, kind: string, status: string) =>
        ({ assigneeId, kind, status }) as Parameters<typeof countActionable>[0][number];

    it('counts my open chores when I am the member (assignee)', () => {
        expect(countActionable([chore(ME, 'chore', 'open')], ME)).toBe(1);
        // Waiting on the parent, not me:
        expect(countActionable([chore(ME, 'chore', 'submitted')], ME)).toBe(0);
        expect(countActionable([chore(ME, 'request', 'open')], ME)).toBe(0);
    });

    it('counts proof to review and requests to decide when I am the parent', () => {
        expect(countActionable([
            chore(THEM, 'chore', 'submitted'),
            chore(THEM, 'request', 'open'),
        ], ME)).toBe(2);
        // Waiting on the member, not me:
        expect(countActionable([chore(THEM, 'chore', 'open')], ME)).toBe(0);
    });

    it('ignores decided rows entirely', () => {
        expect(countActionable([
            chore(ME, 'chore', 'approved'),
            chore(THEM, 'chore', 'declined'),
            chore(THEM, 'request', 'cancelled'),
        ], ME)).toBe(0);
    });
});

// ── notifyFamilyJoined ──────────────────────────────────────────────────

describe('notifyFamilyJoined', () => {
    it('calls functions.invoke("notify-chore", {body:{link_id, event:"joined"}})', () => {
        invokeMock.mockResolvedValueOnce({ data: null, error: null });

        notifyFamilyJoined('link-1');

        expect(invokeMock).toHaveBeenCalledWith('notify-chore', {
            body: { link_id: 'link-1', event: 'joined' },
        });
    });

    it('does not throw or produce an unhandled rejection when invoke rejects', async () => {
        invokeMock.mockReturnValueOnce(Promise.reject(new Error('network down')));

        expect(() => notifyFamilyJoined('link-2')).not.toThrow();

        await new Promise((resolve) => setImmediate(resolve));
    });
});
