/**
 * Profile -> Atlas memory (app/profile/atlas-memory.tsx), through the real
 * lib/atlasMemory over a fake Supabase: loading, empty, list (linked, paid),
 * error and retry, memory off with items still listed, an optimistic switch
 * that reverts when the save fails, and delete controls that never remove a
 * row unless the server said it was deleted.
 */
import React from 'react';
import { Alert } from 'react-native';
import { act, fireEvent, render, waitFor } from '@testing-library/react-native';

const ID_RENT = '0b6f9f1e-3f0c-4a53-9d0a-000000000001';
const ID_GOAL = '0b6f9f1e-3f0c-4a53-9d0a-000000000002';
const ID_PAID = '0b6f9f1e-3f0c-4a53-9d0a-000000000003';
const CONV = '0b6f9f1e-3f0c-4a53-9d0a-0000000000c1';

const mockPush = jest.fn();
const mockRpc = jest.fn();
const mockMemoriesResult = jest.fn();
const mockSettingsResult = jest.fn();
const mockByIdResult = jest.fn();

jest.mock('expo-router', () => ({
    Stack: { Screen: () => null },
    router: { push: (...a: unknown[]) => mockPush(...a), canGoBack: () => true, back: jest.fn() },
}));
jest.mock('expo-haptics', () => ({ selectionAsync: jest.fn(async () => undefined) }));
jest.mock('lucide-react-native', () => new Proxy({}, { get: () => () => null }));
jest.mock('@react-navigation/native', () => ({
    useFocusEffect: (cb: () => void | (() => void)) => {
        const React = jest.requireActual('react');
        React.useEffect(() => cb(), []); // eslint-disable-line react-hooks/exhaustive-deps
    },
}));
jest.mock('react-native-safe-area-context', () => ({ SafeAreaView: jest.requireActual('react-native').View }));
jest.mock('../components/Text', () => ({ Text: jest.requireActual('react-native').Text }));
jest.mock('../components/Pressable', () => ({ Pressable: jest.requireActual('react-native').Pressable }));
jest.mock('../lib/navigation', () => ({ HOME_ROUTE: '/(tabs)', safeGoBack: jest.fn() }));
jest.mock('../lib/i18n/translationStore', () => ({
    getActiveTranslationLanguage: () => 'en',
    subscribeActiveLanguage: () => () => undefined,
    translateUiString: (s: string) => s,
    fillTokens: (template: string, vars: Record<string, string>) =>
        Object.entries(vars).reduce((acc, [k, v]) => acc.split(k).join(v), template),
}));
jest.mock('../lib/supabase', () => ({
    supabase: {
        rpc: (...a: unknown[]) => mockRpc(...a),
        from: (table: string) => {
            if (table === 'atlas_memories') {
                return { select: () => ({ order: () => ({ limit: () => mockMemoriesResult() }), eq: (_c: string, id: string) => ({ maybeSingle: () => mockByIdResult(id) }) }) };
            }
            return { select: () => ({ maybeSingle: () => mockSettingsResult() }) };
        },
    },
}));

// eslint-disable-next-line import/first
import AtlasMemoryScreen from '../app/profile/atlas-memory';

const row = (over: Record<string, unknown>) => ({
    id: ID_RENT, kind: 'commitment', fact: 'Tuition payment due', subject: 'tuition',
    amount: 4200, currency_code: 'GBP', due_date: '2026-11-15', due_text: null, due_precision: 'exact',
    recurrence: 'one_off', certainty: 'stated', status: 'active', resolved_at: null, revision: 1,
    source_conversation_id: null, linked_record_kind: null, linked_record_id: null,
    suggestion_dismissed_at: null, created_at: '2026-10-08T10:00:00Z', updated_at: '2026-10-08T10:00:00Z',
    ...over,
});

const LIST = [
    row({ id: ID_RENT, source_conversation_id: CONV }),
    row({ id: ID_GOAL, fact: 'Saving for a laptop', amount: null, currency_code: null, due_date: null, due_precision: 'month', due_text: 'mid-November', linked_record_kind: 'goal', revision: 2, updated_at: '2026-10-09T10:00:00Z' }),
    row({ id: ID_PAID, fact: 'Phone bill', status: 'resolved', linked_record_kind: 'planned_cashflow' }),
];

async function renderScreen() {
    const ui = render(<AtlasMemoryScreen />);
    await act(async () => { for (let i = 0; i < 6; i++) await Promise.resolve(); });
    return ui;
}

const pressAlertButton = async (label: string) => {
    const call = (Alert.alert as jest.Mock).mock.calls[(Alert.alert as jest.Mock).mock.calls.length - 1];
    const button = (call[2] as { text: string; onPress?: () => void }[]).find((b) => b.text === label);
    await act(async () => { button?.onPress?.(); });
};

// A tiny stateful server: a successful delete / switch really changes what the
// next read returns, as the real tables do.
const db: { rows: unknown[]; enabled: boolean | null } = { rows: [], enabled: true };
const serverRpc = (name: string, args?: { p_memory_id?: string; p_enabled?: boolean }) => {
    if (name === 'atlas_memory_forget') {
        db.rows = db.rows.filter((r) => (r as { id: string }).id !== args?.p_memory_id);
        return Promise.resolve({ data: true, error: null });
    }
    if (name === 'atlas_memory_clear_all') {
        const n = db.rows.length;
        db.rows = [];
        return Promise.resolve({ data: n, error: null });
    }
    if (name === 'atlas_memory_suppress_callbacks') {
        const a = args as unknown as { p_memory_id: string; p_suppressed: boolean };
        db.rows = db.rows.map((r) => ((r as { id: string }).id === a.p_memory_id
            ? { ...(r as object), callback_suppressed_at: a.p_suppressed ? '2026-10-11T10:00:00Z' : null } : r));
        return Promise.resolve({ data: true, error: null });
    }
    if (name === 'atlas_memory_set_enabled') {
        db.enabled = args?.p_enabled ?? null;
        return Promise.resolve({ data: { enabled: db.enabled, generation: 0 }, error: null });
    }
    return Promise.resolve({ data: null, error: null });
};

beforeEach(() => {
    jest.clearAllMocks();
    jest.spyOn(Alert, 'alert').mockImplementation(() => undefined);
    db.rows = [...LIST];
    db.enabled = true;
    mockMemoriesResult.mockImplementation(() => Promise.resolve({ data: db.rows, error: null }));
    mockSettingsResult.mockImplementation(() => Promise.resolve({
        data: db.enabled === null ? null : { enabled: db.enabled, offer_dismissed_at: null }, error: null,
    }));
    mockRpc.mockImplementation(serverRpc);
    mockByIdResult.mockImplementation((id: string) => Promise.resolve({ data: db.rows.find((r) => (r as { id: string }).id === id) ?? null, error: null }));
});

describe('Atlas memory screen states', () => {
    it('shows a spinner first, then the empty line', async () => {
        let resolve!: (v: unknown) => void;
        mockMemoriesResult.mockReturnValue(new Promise((r) => { resolve = r; }));
        const ui = render(<AtlasMemoryScreen />);
        expect(ui.queryByTestId('memory-loading')).not.toBeNull();
        await act(async () => { resolve({ data: [], error: null }); for (let i = 0; i < 6; i++) await Promise.resolve(); });
        expect(ui.queryByTestId('memory-loading')).toBeNull();
        expect(ui.getByText('Nothing saved yet. Tell Atlas about a plan, a bill coming up or a preference and it can remember it.')).toBeTruthy();
        expect(ui.queryByTestId('memory-clear-all')).toBeNull();
    });

    // V2 moved the stamp and source out of the list row (they are in the expanded row) and joined
    // amount + date into one detail line, so a legacy row reads "£4,200 · 15 Nov".
    it('lists facts with amount, date and badges (legacy rows read exactly as before)', async () => {
        const ui = await renderScreen();
        expect(ui.getByText('Tuition payment due')).toBeTruthy();
        expect(ui.getAllByText(/4,?200/).length).toBeGreaterThan(0);
        expect(ui.getAllByText(/(15 Nov|Nov 15)/).length).toBeGreaterThan(0);
        expect(ui.getByText(/^Amount not known · mid-November$/)).toBeTruthy();
        expect(ui.getByText('In Stash as a goal')).toBeTruthy();
        expect(ui.getByText('Paid')).toBeTruthy();
        // No invented strength on a legacy row.
        expect(ui.queryByText('Considering')).toBeNull();
        expect(ui.queryByText('Planning')).toBeNull();
    });

    it('a legacy row says when it was saved once opened', async () => {
        const ui = await renderScreen();
        expect(ui.queryByTestId(`memory-source-${ID_RENT}`)).toBeNull();
        fireEvent.press(ui.getByTestId(`memory-row-${ID_RENT}`));
        const saved = new Date('2026-10-08T10:00:00Z').toLocaleDateString('en', { day: 'numeric', month: 'short' });
        expect(ui.getByTestId(`memory-source-${ID_RENT}`).props.children).toBe(`Saved on ${saved}`);
        expect(ui.queryByTestId(`memory-why-${ID_RENT}`)).toBeNull();
    });

    it('a failed read is an error with Try again, never an empty list', async () => {
        mockMemoriesResult.mockResolvedValue({ data: null, error: { message: 'offline' } });
        const ui = await renderScreen();
        expect(ui.queryByTestId('memory-error')).not.toBeNull();
        expect(ui.queryByTestId('memory-empty')).toBeNull();
        expect(ui.queryByTestId('memory-switch')).toBeNull();

        mockMemoriesResult.mockResolvedValue({ data: LIST, error: null });
        await act(async () => { fireEvent.press(ui.getByTestId('memory-retry')); for (let i = 0; i < 6; i++) await Promise.resolve(); });
        expect(ui.queryByTestId('memory-error')).toBeNull();
        expect(ui.getByText('Tuition payment due')).toBeTruthy();
    });

    it('memory off still lists what was saved, and says it stays until deleted', async () => {
        db.enabled = false;
        const ui = await renderScreen();
        expect(ui.getByTestId('memory-switch').props.value).toBe(false);
        expect(ui.getByText("Atlas won't save or use memories. What's already saved stays here until you delete it. Chat history is separate.")).toBeTruthy();
        expect(ui.getByText('Tuition payment due')).toBeTruthy();
    });

    it('never decided (no settings row) reads as off', async () => {
        db.enabled = null;
        const ui = await renderScreen();
        expect(ui.getByTestId('memory-switch').props.value).toBe(false);
    });
});

describe('the switch', () => {
    it('turns on through the RPC and changes its hint', async () => {
        db.enabled = false;
        const ui = await renderScreen();
        await act(async () => { fireEvent(ui.getByTestId('memory-switch'), 'valueChange', true); });
        expect(mockRpc).toHaveBeenCalledWith('atlas_memory_set_enabled', { p_enabled: true });
        expect(ui.getByTestId('memory-switch').props.value).toBe(true);
        expect(ui.getByText(/^Atlas keeps useful things you mention/)).toBeTruthy();
    });

    it('reverts with an error line when the save fails', async () => {
        db.enabled = false;
        mockRpc.mockResolvedValue({ data: null, error: { message: 'boom' } });
        const ui = await renderScreen();
        await act(async () => { fireEvent(ui.getByTestId('memory-switch'), 'valueChange', true); });
        expect(ui.getByTestId('memory-switch').props.value).toBe(false);
        expect(ui.queryByTestId('memory-switch-error')).not.toBeNull();
    });

    it('treats an unconfirmed answer as a failure', async () => {
        mockRpc.mockResolvedValue({ data: { enabled: true, generation: 3 }, error: null });
        const ui = await renderScreen();
        await act(async () => { fireEvent(ui.getByTestId('memory-switch'), 'valueChange', false); });
        // Asked for off, server says on: the switch goes back to what is true.
        expect(ui.getByTestId('memory-switch').props.value).toBe(true);
        expect(ui.queryByTestId('memory-switch-error')).not.toBeNull();
    });
});

describe('row detail, discuss and forget', () => {
    it('opens a row to Discuss with Atlas, which pushes the chat with the memory id', async () => {
        const ui = await renderScreen();
        expect(ui.queryByTestId(`memory-discuss-${ID_RENT}`)).toBeNull();
        fireEvent.press(ui.getByTestId(`memory-row-${ID_RENT}`));
        fireEvent.press(ui.getByTestId(`memory-discuss-${ID_RENT}`));
        expect(mockPush).toHaveBeenCalledWith(`/assistant/atlas?memory=${ID_RENT}`);
    });

    it('a failed forget leaves the row and says so', async () => {
        mockRpc.mockResolvedValue({ data: false, error: null });
        const ui = await renderScreen();
        fireEvent.press(ui.getByTestId(`memory-row-${ID_RENT}`));
        fireEvent.press(ui.getByTestId(`memory-forget-${ID_RENT}`));
        expect(Alert.alert).toHaveBeenCalled();
        await pressAlertButton('Forget');
        expect(mockRpc).toHaveBeenCalledWith('atlas_memory_forget', { p_memory_id: ID_RENT });
        expect(ui.getByText('Tuition payment due')).toBeTruthy();
        expect(ui.getByText("Couldn't forget that. Try again.")).toBeTruthy();
    });

    it('a forget answered false for a row that is already gone counts as forgotten', async () => {
        mockRpc.mockImplementation(() => { db.rows = db.rows.filter((r) => (r as { id: string }).id !== ID_RENT); return Promise.resolve({ data: false, error: null }); });
        const ui = await renderScreen();
        fireEvent.press(ui.getByTestId(`memory-row-${ID_RENT}`));
        fireEvent.press(ui.getByTestId(`memory-forget-${ID_RENT}`));
        await pressAlertButton('Forget');
        await waitFor(() => expect(ui.queryByText('Tuition payment due')).toBeNull());
    });

    it('a forget that errors leaves the row too', async () => {
        mockRpc.mockResolvedValue({ data: null, error: { message: 'offline' } });
        const ui = await renderScreen();
        fireEvent.press(ui.getByTestId(`memory-row-${ID_RENT}`));
        fireEvent.press(ui.getByTestId(`memory-forget-${ID_RENT}`));
        await pressAlertButton('Forget');
        expect(ui.getByText('Tuition payment due')).toBeTruthy();
    });

    it('removes the row only after the server returns true', async () => {
        const ui = await renderScreen();
        fireEvent.press(ui.getByTestId(`memory-row-${ID_RENT}`));
        fireEvent.press(ui.getByTestId(`memory-forget-${ID_RENT}`));
        await pressAlertButton('Forget');
        await waitFor(() => expect(ui.queryByText('Tuition payment due')).toBeNull());
        expect(ui.getByText('Saving for a laptop')).toBeTruthy();
    });
});

describe('row expansion', () => {
    it('opens and closes on each tap, and stays open through a refresh', async () => {
        const { emitMemoriesChanged } = require('../lib/atlasMemory');
        const ui = await renderScreen();
        const press = () => fireEvent.press(ui.getByTestId(`memory-row-${ID_RENT}`));
        press();
        expect(ui.queryByTestId(`memory-discuss-${ID_RENT}`)).not.toBeNull();
        // A reload (focus, memoriesChanged) must not collapse what the user opened.
        await act(async () => { emitMemoriesChanged(); for (let i = 0; i < 6; i++) await Promise.resolve(); });
        expect(ui.queryByTestId(`memory-discuss-${ID_RENT}`)).not.toBeNull();
        press();
        expect(ui.queryByTestId(`memory-discuss-${ID_RENT}`)).toBeNull();
        press();
        expect(ui.queryByTestId(`memory-discuss-${ID_RENT}`)).not.toBeNull();
    });
});

describe('amount line and stale refresh', () => {
    it('shows no amount line for a preference, but "Amount not known" for a commitment', async () => {
        db.rows = [row({ id: ID_RENT, kind: 'preference', fact: 'Prefers weekly budgets', amount: null, currency_code: null, due_date: null, due_precision: 'none' }), LIST[1]];
        const ui = await renderScreen();
        expect(ui.getByText('Prefers weekly budgets')).toBeTruthy();
        expect(ui.getAllByText(/^Amount not known/)).toHaveLength(1);
    });

    it('says so when a refresh fails while rows are showing, and recovers on Try again', async () => {
        const ui = await renderScreen();
        mockMemoriesResult.mockResolvedValueOnce({ data: null, error: { message: 'offline' } });
        await act(async () => { const { emitMemoriesChanged } = require('../lib/atlasMemory'); emitMemoriesChanged(); for (let i = 0; i < 6; i++) await Promise.resolve(); });
        expect(ui.getByText('Tuition payment due')).toBeTruthy();
        expect(ui.queryByTestId('memory-refresh-failed')).not.toBeNull();
        await act(async () => { fireEvent.press(ui.getByTestId('memory-refresh-retry')); for (let i = 0; i < 6; i++) await Promise.resolve(); });
        expect(ui.queryByTestId('memory-refresh-failed')).toBeNull();
    });
});

describe('Clear all memories', () => {
    it('states the count and that bills and goals stay, then clears on true', async () => {
        const ui = await renderScreen();
        fireEvent.press(ui.getByTestId('memory-clear-all'));
        const [title, message] = (Alert.alert as jest.Mock).mock.calls[0];
        expect(title).toBe('Clear all memories?');
        expect(message).toBe('This deletes 3 memories Atlas saved. Bills and goals in Stash stay.');
        await pressAlertButton('Clear all memories');
        expect(mockRpc).toHaveBeenCalledWith('atlas_memory_clear_all');
        await waitFor(() => expect(ui.queryByText('Tuition payment due')).toBeNull());
    });

    it('keeps the list and says so when it fails', async () => {
        mockRpc.mockResolvedValue({ data: null, error: { message: 'x' } });
        const ui = await renderScreen();
        fireEvent.press(ui.getByTestId('memory-clear-all'));
        await pressAlertButton('Clear all memories');
        expect(ui.getByText('Tuition payment due')).toBeTruthy();
        expect(ui.queryByTestId('memory-clear-error')).not.toBeNull();
    });

    it('uses the singular for one memory', async () => {
        db.rows = [LIST[0]];
        const ui = await renderScreen();
        fireEvent.press(ui.getByTestId('memory-clear-all'));
        expect((Alert.alert as jest.Mock).mock.calls[0][1]).toBe('This deletes 1 memory Atlas saved. Bills and goals in Stash stay.');
    });
});

// ── Atlas memory V2 ─────────────────────────────────────────────────────────

const ID_V2 = '0b6f9f1e-3f0c-4a53-9d0a-0000000000a1';
const ID_V2B = '0b6f9f1e-3f0c-4a53-9d0a-0000000000a2';
const ID_ODD = '0b6f9f1e-3f0c-4a53-9d0a-0000000000a3';
const ID_GONE = '0b6f9f1e-3f0c-4a53-9d0a-0000000000a4';

const v2 = (over: Record<string, unknown>) => row({
    id: ID_V2, kind: 'intention', fact: 'Considering a console', subject: 'console', amount: 400, currency_code: 'GBP',
    due_date: null, due_text: 'next month', due_precision: 'month', recurrence: null, certainty: 'tentative',
    schema_version: 2, entity_key: 'console', aliases: ['ps5'], occurrence_key: null, intent_strength: 'considering',
    condition_text: null, reason_text: 'Birthday treat', amount_basis: 'budget', time_precision: 'month',
    window_start: '2026-11-01', window_end: '2026-11-30', time_anchor_date: '2026-10-10', time_zone: 'Europe/London',
    outcome: null, asserted_at: '2026-10-10T12:00:00Z', confirmed_at: null, review_after: '2099-01-01',
    evidence: [], reason_codes: [], callback_suppressed_at: null, last_callback_at: null,
    ...over,
});

// Money is wrapped in an invisible left-to-right isolate (lib/currencyBidi) so it reads right next to Arabic.
const GBP400 = '\u2066£400\u2069';
const localDay = (ts: string) => new Date(ts).toLocaleDateString('en', { day: 'numeric', month: 'short' });

describe('V2 rows: a plain statement, one detail line, one quiet chip', () => {
    it('shows title, detail and a single status chip', async () => {
        db.rows = [v2({})];
        const ui = await renderScreen();
        expect(ui.getByText('Considering a console')).toBeTruthy();
        expect(ui.getByText(`about ${GBP400} · November 2026`)).toBeTruthy();
        expect(ui.getByTestId(`memory-status-${ID_V2}`)).toBeTruthy();
        expect(ui.getByText('Considering')).toBeTruthy();
        // Never the machinery.
        expect(ui.queryByText(/intention|considering_|tentative_plan|schema|confidence/i)).toBeNull();
    });

    it('a condition reads after the statement, with the "If…" chip', async () => {
        db.rows = [v2({ fact: 'A console', condition_text: 'if my bonus comes', amount: null, currency_code: null, amount_basis: null })];
        const ui = await renderScreen();
        expect(ui.getByText('A console, if my bonus comes')).toBeTruthy();
        expect(ui.getByText('If…')).toBeTruthy();
    });

    it('a row past its review date says "Needs a check"; one with a future date does not', async () => {
        db.rows = [v2({ review_after: '2020-01-01' }), v2({ id: ID_V2B, fact: 'Planning a trip', review_after: '2099-01-01', intent_strength: 'planning' })];
        const ui = await renderScreen();
        expect(ui.getByText('Needs a check')).toBeTruthy();
        expect(ui.getByText('Planning')).toBeTruthy();
    });

    it('a finished row says how it ended', async () => {
        db.rows = [
            v2({ status: 'resolved', outcome: 'fulfilled', resolved_at: '2026-10-12T10:00:00Z' }),
            v2({ id: ID_V2B, fact: 'Trip to Rome', status: 'resolved', outcome: 'cancelled' }),
        ];
        const ui = await renderScreen();
        expect(ui.getByText('Bought')).toBeTruthy();
        expect(ui.getByText('Cancelled')).toBeTruthy();
    });

    it('a kind this build does not know is listed generically, with its own text, and is still deletable', async () => {
        db.rows = [v2({ id: ID_ODD, kind: 'wishlist', fact: 'A bike by spring', amount: null, currency_code: null, amount_basis: null, intent_strength: 'dreaming' })];
        const ui = await renderScreen();
        expect(ui.getByText('Something you told Atlas')).toBeTruthy();
        expect(ui.getByText(/A bike by spring/)).toBeTruthy();
        // an unknown strength is omitted, not guessed
        expect(ui.queryByTestId(`memory-status-${ID_ODD}`)).toBeNull();
        fireEvent.press(ui.getByTestId(`memory-row-${ID_ODD}`));
        expect(ui.getByTestId(`memory-forget-${ID_ODD}`)).toBeTruthy();
    });

    it('the statement is never cut to one line (large text), and every row and switch has a screen-reader label', async () => {
        db.rows = [v2({ fact: 'Considering a console for my brother, but only if the bonus comes in November' })];
        const ui = await renderScreen();
        const title = ui.getByText(/Considering a console for my brother/);
        expect(title.props.numberOfLines).toBeUndefined();
        const rowButton = ui.getByTestId(`memory-row-${ID_V2}`);
        expect(rowButton.props.accessibilityLabel).toBe(
            `Considering a console for my brother, but only if the bonus comes in November, about ${GBP400} · November 2026, Considering`,
        );
        expect(rowButton.props.accessibilityState).toEqual({ expanded: false });
        fireEvent.press(rowButton);
        expect(ui.getByTestId(`memory-suppress-${ID_V2}`).props.accessibilityLabel).toBe("Don't bring this up");
        expect(ui.getByTestId(`memory-suppress-${ID_V2}`).props.accessibilityRole).toBe('switch');
        expect(ui.getByTestId('memory-switch').props.accessibilityLabel).toBe('Remember things I tell Atlas');
    });
});

describe('V2 expanded row', () => {
    it('says where it came from and why, and keeps Discuss as the primary action', async () => {
        db.rows = [v2({})];
        const ui = await renderScreen();
        expect(ui.queryByTestId(`memory-source-${ID_V2}`)).toBeNull();
        fireEvent.press(ui.getByTestId(`memory-row-${ID_V2}`));
        expect(ui.getByTestId(`memory-source-${ID_V2}`).props.children).toBe(`From an Atlas chat on ${localDay('2026-10-10T12:00:00Z')}`);
        expect(ui.getByTestId(`memory-why-${ID_V2}`).props.children).toBe('Why: Birthday treat');
        expect(ui.getByTestId(`memory-discuss-${ID_V2}`)).toBeTruthy();
        expect(ui.getByTestId(`memory-forget-${ID_V2}`)).toBeTruthy();
        fireEvent.press(ui.getByTestId(`memory-discuss-${ID_V2}`));
        expect(mockPush).toHaveBeenCalledWith(`/assistant/atlas?memory=${ID_V2}`);
    });

    it('falls back to the newest evidence date, and shows no "Why" when there is no reason', async () => {
        db.rows = [v2({ asserted_at: null, reason_text: null, evidence: [{ source: 'message', ref: 'm1', at: '2026-10-05T12:00:00Z' }, { source: 'turn', ref: 't2', at: '2026-10-07T12:00:00Z' }] })];
        const ui = await renderScreen();
        fireEvent.press(ui.getByTestId(`memory-row-${ID_V2}`));
        expect(ui.getByTestId(`memory-source-${ID_V2}`).props.children).toBe(`From an Atlas chat on ${localDay('2026-10-07T12:00:00Z')}`);
        expect(ui.queryByTestId(`memory-why-${ID_V2}`)).toBeNull();
    });

    it('"Don\'t bring this up" is off by default, turns on through the RPC, and stays on after the reload', async () => {
        db.rows = [v2({})];
        const ui = await renderScreen();
        fireEvent.press(ui.getByTestId(`memory-row-${ID_V2}`));
        expect(ui.getByTestId(`memory-suppress-${ID_V2}`).props.value).toBe(false);
        await act(async () => { fireEvent(ui.getByTestId(`memory-suppress-${ID_V2}`), 'valueChange', true); for (let i = 0; i < 6; i++) await Promise.resolve(); });
        expect(mockRpc).toHaveBeenCalledWith('atlas_memory_suppress_callbacks', { p_memory_id: ID_V2, p_suppressed: true });
        expect(ui.getByTestId(`memory-suppress-${ID_V2}`).props.value).toBe(true);
        // The row stays open through the reload the change triggers, and the stored value agrees.
        expect(ui.queryByTestId(`memory-discuss-${ID_V2}`)).not.toBeNull();
        await act(async () => { fireEvent(ui.getByTestId(`memory-suppress-${ID_V2}`), 'valueChange', false); for (let i = 0; i < 6; i++) await Promise.resolve(); });
        expect(mockRpc).toHaveBeenLastCalledWith('atlas_memory_suppress_callbacks', { p_memory_id: ID_V2, p_suppressed: false });
        expect(ui.getByTestId(`memory-suppress-${ID_V2}`).props.value).toBe(false);
    });

    it('a row that was already suppressed opens with the switch on', async () => {
        db.rows = [v2({ callback_suppressed_at: '2026-10-11T10:00:00Z' })];
        const ui = await renderScreen();
        fireEvent.press(ui.getByTestId(`memory-row-${ID_V2}`));
        expect(ui.getByTestId(`memory-suppress-${ID_V2}`).props.value).toBe(true);
    });

    it('goes back and says so when the server refuses', async () => {
        db.rows = [v2({})];
        mockRpc.mockImplementation((name: string) => (name === 'atlas_memory_suppress_callbacks'
            ? Promise.resolve({ data: null, error: { message: 'offline' } }) : Promise.resolve({ data: null, error: null })));
        const ui = await renderScreen();
        fireEvent.press(ui.getByTestId(`memory-row-${ID_V2}`));
        await act(async () => { fireEvent(ui.getByTestId(`memory-suppress-${ID_V2}`), 'valueChange', true); for (let i = 0; i < 6; i++) await Promise.resolve(); });
        expect(ui.getByTestId(`memory-suppress-${ID_V2}`).props.value).toBe(false);
        expect(ui.getByTestId(`memory-suppress-error-${ID_V2}`)).toBeTruthy();
    });

    it('the suppress change needs no AI call: only the memory RPC runs', async () => {
        db.rows = [v2({})];
        const ui = await renderScreen();
        fireEvent.press(ui.getByTestId(`memory-row-${ID_V2}`));
        await act(async () => { fireEvent(ui.getByTestId(`memory-suppress-${ID_V2}`), 'valueChange', true); for (let i = 0; i < 6; i++) await Promise.resolve(); });
        expect(mockRpc.mock.calls.map((c) => c[0])).toEqual(['atlas_memory_suppress_callbacks']);
    });
});

describe('V2 store states', () => {
    it('shows the full banner at 200 active memories, not at 199', async () => {
        const many = (n: number) => Array.from({ length: n }, (_, i) => v2({ id: `0b6f9f1e-3f0c-4a53-9d0a-${String(i).padStart(12, '0')}`, fact: `Memory ${i}` }));
        db.rows = many(200);
        const full = await renderScreen();
        expect(full.getByTestId('memory-full-banner')).toBeTruthy();
        expect(full.getByText('Atlas memory is full. Forget a few things so new ones can be saved.')).toBeTruthy();
        full.unmount();
        db.rows = many(199);
        const notFull = await renderScreen();
        expect(notFull.queryByTestId('memory-full-banner')).toBeNull();
    });

    it('finished rows do not count towards full', async () => {
        const rows = Array.from({ length: 150 }, (_, i) => v2({ id: `0b6f9f1e-3f0c-4a53-9d0a-${String(i).padStart(12, '0')}` }));
        const done = Array.from({ length: 100 }, (_, i) => v2({ id: `0b6f9f1e-3f0c-4a53-9d0b-${String(i).padStart(12, '0')}`, status: 'resolved', outcome: 'paid' }));
        db.rows = [...rows, ...done];
        const ui = await renderScreen();
        expect(ui.queryByTestId('memory-full-banner')).toBeNull();
    });

    it('rows the user said were not theirs are hidden, but Clear all still reaches them', async () => {
        db.rows = [v2({ id: ID_GONE, fact: 'My brother wants a PS5', status: 'resolved', outcome: 'retracted' })];
        const ui = await renderScreen();
        expect(ui.queryByText('My brother wants a PS5')).toBeNull();
        expect(ui.queryByTestId(`memory-row-${ID_GONE}`)).toBeNull();
        expect(ui.getByTestId('memory-empty')).toBeTruthy();
        // Hidden does not mean undeletable: the one control that removes everything stays reachable.
        fireEvent.press(ui.getByTestId('memory-clear-all'));
        expect((Alert.alert as jest.Mock).mock.calls[0][1]).toBe('This deletes 1 memory Atlas saved. Bills and goals in Stash stay.');
        await pressAlertButton('Clear all memories');
        expect(mockRpc).toHaveBeenCalledWith('atlas_memory_clear_all');
    });

    it('a hidden row does not leave a hole in the list or break the dividers', async () => {
        db.rows = [v2({ id: ID_GONE, status: 'resolved', outcome: 'retracted' }), v2({ id: ID_V2, fact: 'Considering a console' })];
        const ui = await renderScreen();
        expect(ui.getAllByTestId(/^memory-row-/)).toHaveLength(1);
    });

    it('works against an old server: it retries with the V1 columns and lists the rows as legacy', async () => {
        mockMemoriesResult
            .mockResolvedValueOnce({ data: null, error: { code: '42703', message: 'column does not exist' } })
            .mockResolvedValueOnce({ data: LIST, error: null });
        const ui = await renderScreen();
        expect(mockMemoriesResult).toHaveBeenCalledTimes(2);
        expect(ui.queryByTestId('memory-error')).toBeNull();
        expect(ui.getByText('Tuition payment due')).toBeTruthy();
        expect(ui.queryByText('Needs a check')).toBeNull();
        expect(ui.queryByText('Considering')).toBeNull();
    });

    it('a refresh that fails while rows are showing keeps them and offers Try again (also the offline case)', async () => {
        db.rows = [v2({})];
        const ui = await renderScreen();
        mockMemoriesResult.mockResolvedValueOnce({ data: null, error: { code: '', message: 'Network request failed' } });
        await act(async () => { const { emitMemoriesChanged } = require('../lib/atlasMemory'); emitMemoriesChanged(); for (let i = 0; i < 6; i++) await Promise.resolve(); });
        expect(ui.getByText('Considering a console')).toBeTruthy();
        expect(ui.getByTestId('memory-refresh-failed')).toBeTruthy();
    });
});
