/**
 * __tests__/splitBillsSharedStore.test.tsx
 *
 * Regression coverage for the shared split-bill store (hooks/useSplitBills.tsx).
 *
 * `useSplitBills` used to be a plain per-screen hook, so every consumer owned a
 * private copy. Expo Router tabs never unmount, so the dashboard tile was always
 * live — and once the Friends tab began deriving per-friend balances from the
 * same pipeline, two copies existed permanently. That cost two identical reads
 * of every split_bills + split_bill_participants row, and it BROKE realtime
 * outright:
 *
 *   supabase-js dedupes `channel()` by topic, so the second consumer received
 *   the SAME RealtimeChannel object, appended its own bindings to it, and its
 *   `subscribe()` was a no-op (the channel was no longer `closed`). The server
 *   then ACKed the join with fewer bindings than the client held, which
 *   realtime-js treats as a fatal "mismatch between server and client bindings"
 *   and errors the channel. Nothing passed a status callback, so it failed
 *   silently: two mounted consumers meant NO realtime, not two subscriptions.
 *   Worse, whichever consumer unmounted first called `removeChannel` on the
 *   shared object and tore realtime down for the one still mounted.
 *
 * The store is now mounted once by `SplitBillsProvider` (app/_layout.tsx) and
 * these tests pin the properties that fix depends on.
 */

type AuthHandler = (event: string, session: { user: { id: string } } | null) => void;

const mockAuthHandlers: AuthHandler[] = [];
/** Rows returned per table, keyed by the table name passed to .from(). */
const mockTableData: Record<string, unknown> = {};
/** Which user id supabase.auth.getUser() currently reports. */
const mockUser: { current: string | null } = { current: 'user-a' };
/**
 * How long a table read takes. Zero (the default) resolves in the same
 * microtask chain, which React batches into a single render — fine for the
 * row-level assertions, useless for watching a spinner, because the raise and
 * the lower would collapse into one render and neither state is ever observed.
 */
const mockFetchDelayMs: { current: number } = { current: 0 };
/** Every channel handed out, so the test can count and drive them. */
const mockChannels: { topic: string; handlers: (() => void)[]; removed: boolean }[] = [];

/**
 * The real code ends its chains at different depths (.select().order() for
 * bills, .select().in() for participants), so this builder is awaitable at ANY
 * depth: every method returns the builder and `then` resolves the rows.
 */
function mockMakeBuilder(table: string) {
    const builder: Record<string, unknown> = {};
    const passthrough = () => builder;
    for (const method of ['select', 'eq', 'in', 'order', 'limit']) {
        builder[method] = passthrough;
    }
    builder.then = (resolve: (v: { data: unknown; error: null }) => unknown) =>
        new Promise<{ data: unknown; error: null }>((r) => {
            const row = { data: mockTableData[table] ?? [], error: null } as { data: unknown; error: null };
            if (mockFetchDelayMs.current > 0) setTimeout(() => r(row), mockFetchDelayMs.current);
            else r(row);
        }).then(resolve);
    return builder;
}

jest.mock('../lib/supabase', () => ({
    supabase: {
        auth: {
            getUser: jest.fn(async () => ({
                data: { user: mockUser.current ? { id: mockUser.current } : null },
            })),
            onAuthStateChange: jest.fn((handler: AuthHandler) => {
                mockAuthHandlers.push(handler);
                return { data: { subscription: { unsubscribe: jest.fn() } } };
            }),
        },
        from: jest.fn((table: string) => mockMakeBuilder(table)),
        // Mirrors RealtimeClient.channel(): it DEDUPES BY TOPIC and hands the
        // second caller the first caller's channel object. Reproducing that
        // here is the whole point — a mock that returns a fresh channel per
        // call would quietly pass the very bugs these tests exist to catch.
        channel: jest.fn((topic: string) => {
            const existing = mockChannels.find((c) => c.topic === topic && !c.removed);
            const entry = existing ?? { topic, handlers: [] as (() => void)[], removed: false };
            if (!existing) mockChannels.push(entry);
            const ch: Record<string, unknown> = {};
            ch.on = (_evt: string, _filter: unknown, cb: () => void) => { entry.handlers.push(cb); return ch; };
            ch.subscribe = () => ch;
            ch.__entry = entry;
            return ch;
        }),
        // RealtimeClient._remove() filters by TOPIC, so removing one caller's
        // handle removes it for every caller sharing that topic.
        removeChannel: jest.fn((ch: { __entry?: { removed: boolean } }) => {
            if (ch?.__entry) ch.__entry.removed = true;
        }),
        rpc: jest.fn(async () => ({ data: { friends: [] }, error: null })),
    },
}));

jest.mock('../lib/i18n/translationStore', () => ({
    fillTokens: (s: string) => s,
    translateUiString: (s: string) => s,
}));

import { act, render, waitFor } from '@testing-library/react-native';
import React from 'react';
import { SplitBillsProvider, useSplitBillClaims, useSplitBills, type SplitBillsApi } from '../hooks/useSplitBills';
import { supabase } from '../lib/supabase';

const billRow = (id: string, creator: string, title: string) => ({
    id,
    creator_id: creator,
    title,
    total_amount: 40,
    currency: 'GBP',
    status: 'active',
    direction: 'owed_to_me',
    payee_contact_name: null,
    invite_code: null,
    payee_bank_account_id: null,
    created_at: '2026-09-01T00:00:00Z',
    completed_at: null,
    claim_mode: 'creator',
    finalized_at: null,
});

const participantRow = (id: string, billId: string) => ({
    id,
    split_bill_id: billId,
    user_id: 'friend-1',
    contact_name: 'Sara',
    amount_owed: 20,
    amount_paid: 0,
    status: 'pending',
    is_self: false,
    currency_code: 'GBP',
    amount_owed_local: 20,
    amount_paid_local: 0,
});

/** The live value each mounted consumer last rendered with. */
const seen: Record<string, SplitBillsApi> = {};
/**
 * Every `refreshing` value a consumer has rendered with. Sampling the flag
 * before and after an async pass is not enough — the spinner defect is a brief
 * true→false flip DURING the pass, so the whole render sequence is recorded.
 */
const renders: Record<string, boolean[]> = {};

function Consumer({ id }: { id: string }) {
    const value = useSplitBills();
    seen[id] = value;
    (renders[id] ??= []).push(value.refreshing);
    return null;
}

const countFrom = (table: string) =>
    (supabase.from as jest.Mock).mock.calls.filter((c) => c[0] === table).length;

beforeEach(() => {
    jest.clearAllMocks();
    mockAuthHandlers.length = 0;
    mockChannels.length = 0;
    for (const k of Object.keys(seen)) delete seen[k];
    for (const k of Object.keys(renders)) delete renders[k];
    mockUser.current = 'user-a';
    mockFetchDelayMs.current = 0;
    mockTableData.split_bills = [billRow('b1', 'user-a', 'Dinner')];
    mockTableData.split_bill_participants = [participantRow('p1', 'b1')];
});

describe('split-bill store — one instance, many consumers', () => {
    it('reads the rows once no matter how many consumers mount', async () => {
        render(
            <SplitBillsProvider>
                <Consumer id="dashboard" />
                <Consumer id="friends" />
                <Consumer id="debts" />
            </SplitBillsProvider>,
        );

        await waitFor(() => expect(seen.dashboard.bills).toHaveLength(1));

        // Pre-fix this was one full pass PER consumer: three copies of every
        // split_bills row plus every split_bill_participants row, on every
        // launch and every refresh.
        expect(countFrom('split_bills')).toBe(1);
        expect(countFrom('split_bill_participants')).toBe(1);
    });

    it('opens exactly one realtime channel', async () => {
        render(
            <SplitBillsProvider>
                <Consumer id="dashboard" />
                <Consumer id="friends" />
            </SplitBillsProvider>,
        );

        await waitFor(() => expect(mockChannels).toHaveLength(1));

        // Two consumers used to call channel() on the SAME topic. supabase-js
        // returns the same object, so the second one's bindings landed on an
        // already-joining channel and the join ACK then failed the binding
        // reconciliation, killing realtime for everyone.
        expect(mockChannels[0].topic).toBe('split_bills_user-a');
        expect(mockChannels[0].handlers).toHaveLength(2); // split_bills + participants
    });

    it('hands every consumer the identical rows', async () => {
        render(
            <SplitBillsProvider>
                <Consumer id="dashboard" />
                <Consumer id="friends" />
                <Consumer id="debts" />
            </SplitBillsProvider>,
        );

        await waitFor(() => expect(seen.dashboard.bills).toHaveLength(1));

        // Same object, not merely equal: the dashboard tile, the Friends tab's
        // balance line and the debts screen cannot drift apart or show figures
        // from different fetches mid-flight.
        expect(seen.friends.bills).toBe(seen.dashboard.bills);
        expect(seen.debts.bills).toBe(seen.dashboard.bills);
        expect(seen.friends.participantsByBill).toBe(seen.dashboard.participantsByBill);
        expect(seen.debts.participantsByBill).toBe(seen.dashboard.participantsByBill);
    });

    it('keeps realtime alive when one consumer unmounts', async () => {
        const { rerender } = render(
            <SplitBillsProvider>
                <Consumer id="dashboard" />
                <Consumer id="friends" />
            </SplitBillsProvider>,
        );
        await waitFor(() => expect(mockChannels).toHaveLength(1));

        // The Friends tab goes away; the dashboard tile is still mounted.
        rerender(
            <SplitBillsProvider>
                <Consumer id="dashboard" />
            </SplitBillsProvider>,
        );

        // Pre-fix the unmounting consumer called removeChannel on the SHARED
        // channel object and silently killed live updates for the survivor.
        expect(mockChannels[0].removed).toBe(false);
        expect(supabase.removeChannel).not.toHaveBeenCalled();
    });

    it('lets a user pull raise the spinner but never a realtime wakeup', async () => {
        render(
            <SplitBillsProvider>
                <Consumer id="debts" />
            </SplitBillsProvider>,
        );
        await waitFor(() => expect(mockChannels).toHaveLength(1));
        await waitFor(() => expect(seen.debts.bills).toHaveLength(1));

        // A user pull owns `refreshing` — that much must still work. The pull is
        // started and flushed WITHOUT awaiting it, because awaiting inside act()
        // collapses the whole raise→lower cycle into a single render and no
        // render would ever observe the spinner up.
        renders.debts.length = 0;
        let pull: Promise<void> | undefined;
        act(() => { pull = seen.debts.refresh(); });
        expect(renders.debts).toContain(true);
        await act(async () => { await pull; });
        expect(seen.debts.refreshing).toBe(false);

        // A realtime wakeup must be completely silent. Driving a RefreshControl
        // from a background pass wedges its contentInset mid-animation and
        // reads as a frozen screen — the defect already fixed in
        // useDashboardData and useGoals, and the reason realtime passes are
        // tagged 'background' rather than reusing the pull path.
        const fetchesBefore = countFrom('split_bills');
        renders.debts.length = 0;
        // Slow the read down so React renders WHILE the background pass is in
        // flight — otherwise a `refreshing: true` set by that pass would be
        // batched away with the `false` that follows it and the assertion below
        // could not tell a silent pass from a noisy one.
        mockFetchDelayMs.current = 40;
        act(() => { mockChannels[0].handlers[0](); });
        await waitFor(() => expect(countFrom('split_bills')).toBe(fetchesBefore + 1), { timeout: 2000 });
        await act(async () => { await new Promise((r) => setTimeout(r, 150)); });

        expect(renders.debts).not.toContain(true);
        expect(seen.debts.refreshing).toBe(false);
    });

    it('ignores a reply that was already in flight when the account changed', async () => {
        render(
            <SplitBillsProvider>
                <Consumer id="dashboard" />
            </SplitBillsProvider>,
        );
        await waitFor(() => expect(seen.dashboard.bills).toHaveLength(1));

        // A slow pass starts for user-a, then user-a signs out mid-flight. The
        // reply was fetched under user-a's token and carries user-a's bills, so
        // writing it back would hand the next account someone else's debts.
        mockFetchDelayMs.current = 60;
        act(() => { void seen.dashboard.refresh(); });
        mockUser.current = null;
        act(() => { mockAuthHandlers.forEach((h) => h('SIGNED_OUT', null)); });
        expect(seen.dashboard.bills).toHaveLength(0);

        await act(async () => { await new Promise((r) => setTimeout(r, 250)); });
        expect(seen.dashboard.bills).toHaveLength(0);
    });

    it('drops the previous account rows on sign-out', async () => {
        render(
            <SplitBillsProvider>
                <Consumer id="dashboard" />
            </SplitBillsProvider>,
        );
        await waitFor(() => expect(seen.dashboard.bills).toHaveLength(1));

        // The provider is mounted at the root and never unmounts, so nothing
        // else would drop these — and they are other people's debts.
        mockUser.current = null;
        act(() => { mockAuthHandlers.forEach((h) => h('SIGNED_OUT', null)); });

        await waitFor(() => expect(seen.dashboard.bills).toHaveLength(0));
        expect(mockChannels[0].removed).toBe(true);
    });
});

/**
 * `useSplitBillClaims` is a different shape: its data is per-bill, so it is
 * LEGITIMATELY mounted more than once. app/split-bill/[id].tsx pushes both
 * assign/[id].tsx and person/[participantId].tsx with its OWN bill id, and
 * pushing a screen does not unmount its parent — so two instances carrying the
 * same billId are live whenever the user opens either child. A provider is the
 * wrong fix there; each instance needs its own channel topic instead.
 */
describe('split-bill claims — one channel per mounted instance', () => {
    function ClaimsConsumer({ billId }: { billId: string }) {
        useSplitBillClaims(billId, true);
        return null;
    }

    it('gives co-mounted instances of the same bill distinct topics', async () => {
        mockTableData.split_line_items = [];
        mockTableData.split_item_claims = [];

        // The bill detail screen, with the assign screen pushed on top of it.
        render(
            <>
                <ClaimsConsumer billId="b1" />
                <ClaimsConsumer billId="b1" />
            </>,
        );

        await waitFor(() => expect(mockChannels).toHaveLength(2));

        // Same topic for both would hand the second instance the first one's
        // channel object; its subscribe() would no-op, the join ACK would fail
        // binding reconciliation, and claims realtime would die silently for
        // BOTH screens. Distinct topics keep them independent.
        expect(mockChannels[0].topic).not.toBe(mockChannels[1].topic);
        expect(mockChannels.every((c) => c.topic.startsWith('split_claims_b1_'))).toBe(true);
    });

    it('leaves the parent screen subscribed when the pushed screen closes', async () => {
        mockTableData.split_line_items = [];
        mockTableData.split_item_claims = [];

        const { rerender } = render(
            <>
                <ClaimsConsumer billId="b1" />
                <ClaimsConsumer billId="b1" />
            </>,
        );
        await waitFor(() => expect(mockChannels).toHaveLength(2));

        rerender(<><ClaimsConsumer billId="b1" /></>);

        // Exactly one channel removed, not both — pre-fix, removeChannel on the
        // shared object tore down the detail screen's realtime too.
        await waitFor(() => expect(mockChannels.filter((c) => c.removed)).toHaveLength(1));
        expect(mockChannels.filter((c) => !c.removed)).toHaveLength(1);
    });
});
