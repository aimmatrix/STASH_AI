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
        expect(ui.getByText('Nothing saved yet. Tell Atlas about an upcoming payment and it can remember it.')).toBeTruthy();
        expect(ui.queryByTestId('memory-clear-all')).toBeNull();
    });

    it('lists facts with amount, date, stamps, source and badges', async () => {
        const ui = await renderScreen();
        expect(ui.getByText('Tuition payment due')).toBeTruthy();
        expect(ui.getAllByText(/4,?200/).length).toBeGreaterThan(0);
        expect(ui.getAllByText(/^(15 Nov|Nov 15)/).length).toBeGreaterThan(0);
        expect(ui.getAllByText(/^Saved (8 Oct|Oct 8)/).length).toBeGreaterThan(0);
        expect(ui.getByText(/^Updated (9 Oct|Oct 9)/)).toBeTruthy();
        expect(ui.getByText('From an Atlas chat')).toBeTruthy();
        expect(ui.getByText('Amount not known')).toBeTruthy();
        expect(ui.getByText('mid-November')).toBeTruthy();
        expect(ui.getByText('In Stash as a goal')).toBeTruthy();
        expect(ui.getByText('Paid')).toBeTruthy();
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
        expect(ui.getByText("Atlas won't save or use memories. Anything already saved stays here until you delete it.")).toBeTruthy();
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
        expect(ui.getByText(/^Atlas saves useful things you mention/)).toBeTruthy();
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
        expect(ui.getAllByText('Amount not known')).toHaveLength(1);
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
