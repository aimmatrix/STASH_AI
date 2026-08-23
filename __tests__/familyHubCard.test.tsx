// __tests__/familyHubCard.test.tsx
// Render states for the merged Family card (chores + monitoring in one card).
// The states that matter: nothing at all when the family tables can't be read
// (the dead-end-teaser failure mode this card is written to avoid), the invite
// teaser with no links, and the linked card with a monitoring row per consented
// member.
/* eslint-disable import/first */

import React from 'react';
import { render, waitFor } from '@testing-library/react-native';

jest.mock('expo-router', () => ({ router: { push: jest.fn() }, useFocusEffect: jest.fn() }));
jest.mock('../lib/notificationService', () => ({ setAppBadgeCount: jest.fn() }));
jest.mock('../components/Pressable', () => ({
    Pressable: jest.requireActual('react-native').Pressable,
}));
jest.mock('../lib/supabase', () => ({ supabase: { auth: {}, from: jest.fn(), rpc: jest.fn() } }));

import { FamilyHubCard } from '../components/FamilyHubCard';
import { supabase } from '../lib/supabase';

const UID = 'parent-1';

/** Thenable query builder — every chained method returns itself. */
function builder(result: unknown) {
    const b: Record<string, unknown> = {};
    for (const m of ['select', 'eq', 'neq', 'or', 'in', 'limit', 'order']) {
        b[m] = () => b;
    }
    b.then = (resolve: (v: unknown) => unknown) => Promise.resolve(result).then(resolve);
    return b;
}

interface TableResults {
    family_links: unknown;
    family_chores?: unknown;
    profiles?: unknown;
    family_spending_limits?: unknown;
}

function mockSupabase(tables: TableResults, rpcResult: unknown = { data: null, error: null }) {
    (supabase as unknown as { auth: unknown }).auth = {
        getSession: async () => ({ data: { session: { user: { id: UID } } } }),
    };
    (supabase.from as jest.Mock).mockImplementation((table: keyof TableResults) =>
        builder(tables[table] ?? { data: [], error: null, count: 0 }),
    );
    (supabase.rpc as jest.Mock).mockResolvedValue(rpcResult);
}

beforeEach(() => {
    jest.clearAllMocks();
});

it('renders nothing when the links read fails', async () => {
    mockSupabase({ family_links: { data: null, error: { message: 'PGRST205' } } });
    const { queryByTestId } = render(<FamilyHubCard />);
    await waitFor(() => expect(supabase.from).toHaveBeenCalled());
    expect(queryByTestId('family-hub-card')).toBeNull();
});

it('renders the invite teaser when the user has no links', async () => {
    mockSupabase({
        family_links: { data: [], error: null },
        family_chores: { count: 0, error: null },
    });
    const { findByTestId, queryByText } = render(<FamilyHubCard />);
    await findByTestId('family-hub-card');
    expect(queryByText('Invite a parent or a kid to get started')).toBeTruthy();
    expect(queryByText('Chores & money')).toBeNull();
});

it('renders one card with a chores row and a monitoring row per consented member', async () => {
    mockSupabase(
        {
            family_links: {
                data: [{
                    id: 'link-1',
                    parent_id: UID,
                    member_id: 'kid-1',
                    monitoring_consented_at: '2026-08-01T00:00:00Z',
                }],
                error: null,
            },
            family_chores: { count: 2, error: null },
            profiles: { data: [{ id: 'kid-1', nickname: 'Sam' }], error: null },
        },
        { data: { currency_code: 'GBP', week: { total: 48.2, categories: { food: 30, transport: 18.2 } } }, error: null },
    );

    const { findByTestId, queryByText, queryAllByTestId } = render(<FamilyHubCard />);
    await findByTestId('family-hub-card');
    await waitFor(() => expect(queryAllByTestId('family-hub-card-monitor-row').length).toBe(1));

    expect(queryByText('Chores & money')).toBeTruthy();
    expect(queryByText('1 family member linked')).toBeTruthy();
    expect(queryByText('2 waiting')).toBeTruthy();
    expect(queryByText('Sam')).toBeTruthy();
    // The teaser monitoring row is replaced by the real one.
    expect(queryByText('See spending summaries and set limits')).toBeNull();
});

it('shows the monitoring entry point for a parent whose member has not consented', async () => {
    mockSupabase({
        family_links: {
            data: [{ id: 'link-1', parent_id: UID, member_id: 'kid-1', monitoring_consented_at: null }],
            error: null,
        },
        family_chores: { count: 0, error: null },
    });
    const { findByTestId, queryByText } = render(<FamilyHubCard />);
    await findByTestId('family-hub-card');
    expect(queryByText('See spending summaries and set limits')).toBeTruthy();
    expect(queryByText('2 waiting')).toBeNull();
});

it("renders the kid's own limits row when they are monitored with limits set", async () => {
    mockSupabase(
        {
            family_links: {
                data: [{ id: 'link-1', parent_id: 'mum-1', member_id: UID, monitoring_consented_at: '2026-08-01T00:00:00Z' }],
                error: null,
            },
            family_chores: { count: 0, error: null },
            profiles: { data: [{ id: 'mum-1', nickname: 'Mum' }], error: null },
            family_spending_limits: {
                data: [{
                    id: 'lim-1', link_id: 'link-1', category: null, period: 'weekly',
                    limit_amount: 30, currency_code: 'GBP', created_by: 'mum-1',
                    created_at: '2026-08-01T00:00:00Z',
                }],
                error: null,
            },
        },
        // The member-read summary: £17.60 spent this week → £12.40 left.
        { data: { currency_code: 'GBP', week: { total: 17.6, categories: { food: 17.6 } }, month: { total: 17.6, categories: { food: 17.6 } } }, error: null },
    );

    const { findByTestId, queryByText } = render(<FamilyHubCard />);
    await findByTestId('family-hub-card-member-row');
    expect(queryByText('Your limits')).toBeTruthy();
    expect(queryByText(/12\.40 left this week/)).toBeTruthy();
    expect(queryByText(/Shared with Mum/)).toBeTruthy();
});

it('is silent on the member side — no monitoring row when the viewer is not the parent', async () => {
    mockSupabase({
        family_links: {
            data: [{ id: 'link-1', parent_id: 'someone-else', member_id: UID, monitoring_consented_at: '2026-08-01T00:00:00Z' }],
            error: null,
        },
        family_chores: { count: 1, error: null },
    });
    const { findByTestId, queryByText, queryByTestId } = render(<FamilyHubCard />);
    await findByTestId('family-hub-card');
    expect(queryByText('Chores & money')).toBeTruthy();
    expect(queryByTestId('family-hub-card-monitor')).toBeNull();
    expect(queryByTestId('family-hub-card-monitor-row')).toBeNull();
});

// ── Incoming friend→family requests ──────────────────────────────────────────
// A request usually lands on someone with NO family yet, so the two states that
// matter are "request instead of the generic teaser" and "an outgoing request of
// my own is not a to-do".

it('renders the incoming request instead of the invite teaser when there are no links', async () => {
    mockSupabase({
        family_links: {
            data: [{
                id: 'link-1',
                parent_id: 'friend-1',
                member_id: UID,
                monitoring_consented_at: null,
                status: 'pending',
                requested_by: 'friend-1',
            }],
            error: null,
        },
        family_chores: { count: 0, error: null },
        profiles: { data: [{ id: 'friend-1', nickname: 'Sam' }], error: null },
    });
    const { findByTestId, queryByText } = render(<FamilyHubCard />);
    await findByTestId('family-hub-card-request');
    expect(queryByText(/Sam/)).toBeTruthy();
    expect(queryByText('Tap to accept or decline')).toBeTruthy();
    expect(queryByText('Invite a parent or a kid to get started')).toBeNull();
});

it('does not turn my own outgoing request into a to-do row', async () => {
    mockSupabase({
        family_links: {
            data: [{
                id: 'link-1',
                parent_id: UID,
                member_id: 'friend-1',
                monitoring_consented_at: null,
                status: 'pending',
                requested_by: UID,
            }],
            error: null,
        },
        family_chores: { count: 0, error: null },
    });
    const { findByTestId, queryByTestId, queryByText } = render(<FamilyHubCard />);
    await findByTestId('family-hub-card');
    expect(queryByTestId('family-hub-card-request')).toBeNull();
    // Pending links are not family yet — the teaser, not "1 family member linked".
    expect(queryByText('Invite a parent or a kid to get started')).toBeTruthy();
});

it('puts the request above the chores row for someone who already has family', async () => {
    mockSupabase({
        family_links: {
            data: [
                { id: 'link-1', parent_id: UID, member_id: 'kid-1', monitoring_consented_at: null },
                {
                    id: 'link-2',
                    parent_id: 'friend-1',
                    member_id: UID,
                    monitoring_consented_at: null,
                    status: 'pending',
                    requested_by: 'friend-1',
                },
            ],
            error: null,
        },
        family_chores: { count: 0, error: null },
        profiles: { data: [{ id: 'friend-1', nickname: 'Sam' }], error: null },
    });
    const { findByTestId, queryByText } = render(<FamilyHubCard />);
    await findByTestId('family-hub-card-request');
    expect(queryByText('1 family member linked')).toBeTruthy();
});
