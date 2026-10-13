/**
 * The chat-side memory UI: the notice under a reply, the opt-in card, the
 * forget confirmation and the "About" chip. The rules under test:
 *  - "Saved" appears only after the server confirmed (both calls, for opt-in);
 *  - a failure keeps the card, with one line that says which step failed;
 *  - "Forgotten" appears only after every delete returned true, and a retry
 *    does not re-ask for the ones already gone;
 *  - nothing needs an AI call.
 */
import React from 'react';
import { act, fireEvent, render } from '@testing-library/react-native';

const mockRpc = jest.fn();
const mockCount = jest.fn();
const mockById = jest.fn();
const ID_A = '0b6f9f1e-3f0c-4a53-9d0a-aaaaaaaaaaaa';
const ID_B = '0b6f9f1e-3f0c-4a53-9d0a-bbbbbbbbbbbb';

jest.mock('lucide-react-native', () => new Proxy({}, { get: () => () => null }));
jest.mock('expo-haptics', () => ({ notificationAsync: jest.fn(async () => undefined), NotificationFeedbackType: { Success: 'success' } }));
jest.mock('../components/Text', () => ({ Text: jest.requireActual('react-native').Text }));
jest.mock('../components/Pressable', () => ({ Pressable: jest.requireActual('react-native').Pressable }));
jest.mock('../lib/i18n/translationStore', () => ({
    getActiveTranslationLanguage: () => 'en',
    subscribeActiveLanguage: () => () => undefined,
    translateUiString: (s: string) => s,
    fillTokens: (template: string, vars: Record<string, string>) =>
        Object.entries(vars).reduce((acc, [k, v]) => acc.split(k).join(v), template),
}));
jest.mock('../lib/supabase', () => ({ supabase: { rpc: (...a: unknown[]) => mockRpc(...a), from: () => ({ select: () => Object.assign(Promise.resolve(mockCount()), { eq: () => ({ maybeSingle: () => mockById() }) }) }) } }));

import { MemoryNotice } from '../components/chat/MemoryNotice';
import { MemoryOptInCard } from '../components/chat/MemoryOptInCard';
import { MemoryForgetCard } from '../components/chat/MemoryForgetCard';
import { MemoryFocusChip } from '../components/chat/MemoryFocusChip';
import { StyleSheet } from 'react-native';
import { __resetMemoryCardOutcomesForTests, __resetMessageLinksForTests, noteRecordForMessage, type MemoryCandidate } from '../lib/atlasMemory';

const CANDIDATE: MemoryCandidate = {
    kind: 'commitment', fact: 'Tuition payment due', subject: 'tuition', amount: 4200, currency_code: 'GBP',
    due_date: '2026-11-15', due_text: null, due_precision: 'exact', recurrence: 'one_off', certainty: 'stated',
};

const settle = async () => { await act(async () => { for (let i = 0; i < 8; i++) await Promise.resolve(); }); };

beforeEach(() => {
    jest.clearAllMocks();
    __resetMemoryCardOutcomesForTests();
    __resetMessageLinksForTests();
    mockRpc.mockResolvedValue({ data: null, error: null });
    mockById.mockResolvedValue({ data: { id: ID_B, kind: 'commitment', fact: 'Phone bill' }, error: null });
});

describe('MemoryNotice', () => {
    it.each([
        ['saved', 'Saved to Atlas memory'],
        ['updated', 'Atlas memory updated'],
        ['paid', 'Marked as paid in Atlas memory'],
    ] as const)('%s is a tappable line that opens Atlas memory', (kind, text) => {
        const onPress = jest.fn();
        const ui = render(<MemoryNotice kind={kind} onPress={onPress} />);
        fireEvent.press(ui.getByText(text));
        expect(onPress).toHaveBeenCalledTimes(1);
    });

    it('a failed save is plain text with nothing to tap', () => {
        const ui = render(<MemoryNotice kind="failed" onPress={jest.fn()} />);
        expect(ui.getByText("Couldn't save to Atlas memory")).toBeTruthy();
        expect(ui.queryByRole('button')).toBeNull();
    });
});

describe('MemoryOptInCard', () => {
    const setup = () => render(<MemoryOptInCard candidate={CANDIDATE} turnRef="turn-ref-12345678" outcomeKey="offer:u:m1" />);

    it('explains what, why and where to review, shows the fact, and offers one primary action', () => {
        const ui = setup();
        expect(ui.getByText(/Atlas automatically keeps useful things you tell it: plans you're considering, bills coming up, and preferences or habits you mention/)).toBeTruthy();
        expect(ui.getByText(/Profile → Atlas memory/)).toBeTruthy();
        expect(ui.getByText('Tuition payment due')).toBeTruthy();
        expect(ui.getByText('Turn on memory')).toBeTruthy();
        expect(ui.getByText('Not now')).toBeTruthy();
        // Nothing is saved before the tap.
        expect(mockRpc).not.toHaveBeenCalled();
    });

    it('saves only after turning memory on AND saving both succeed', async () => {
        mockRpc.mockImplementation((name: string) => Promise.resolve(
            name === 'atlas_memory_set_enabled'
                ? { data: { enabled: true, generation: 0 }, error: null }
                : { data: { saved: [{ id: ID_A, fact: 'Tuition payment due', revision: 1 }] }, error: null },
        ));
        const ui = setup();
        await act(async () => { fireEvent.press(ui.getByTestId('memory-optin-turn-on')); });
        await settle();
        expect(mockRpc.mock.calls.map((c) => c[0])).toEqual(['atlas_memory_set_enabled', 'atlas_memory_save_from_offer']);
        expect(mockRpc.mock.calls[0][1]).toEqual({ p_enabled: true });
        expect(mockRpc.mock.calls[1][1]).toMatchObject({ p_turn_ref: 'turn-ref-12345678', p_candidate: { fact: 'Tuition payment due' } });
        expect(ui.queryByTestId('memory-optin-saved')).not.toBeNull();
        expect(ui.queryByTestId('memory-optin-card')).toBeNull();
    });

    it('keeps the card with an error when turning memory on fails, and saves nothing', async () => {
        mockRpc.mockResolvedValue({ data: null, error: { message: 'down' } });
        const ui = setup();
        await act(async () => { fireEvent.press(ui.getByTestId('memory-optin-turn-on')); });
        await settle();
        expect(mockRpc.mock.calls.map((c) => c[0])).toEqual(['atlas_memory_set_enabled']);
        expect(ui.queryByTestId('memory-optin-saved')).toBeNull();
        expect(ui.getByText("Couldn't turn on memory. Try again.")).toBeTruthy();
        expect(ui.getByText('Turn on memory')).toBeTruthy();
    });

    it('keeps the card and says so when memory turned on but the save came back empty', async () => {
        mockRpc.mockImplementation((name: string) => Promise.resolve(
            name === 'atlas_memory_set_enabled'
                ? { data: { enabled: true, generation: 0 }, error: null }
                : { data: { saved: [] }, error: null },
        ));
        const ui = setup();
        await act(async () => { fireEvent.press(ui.getByTestId('memory-optin-turn-on')); });
        await settle();
        expect(ui.queryByTestId('memory-optin-saved')).toBeNull();
        expect(ui.getByText("Memory is on, but that wasn't saved. Try again.")).toBeTruthy();
    });

    it('Not now dismisses the offer and goes away', async () => {
        const ui = setup();
        await act(async () => { fireEvent.press(ui.getByTestId('memory-optin-not-now')); });
        expect(mockRpc).toHaveBeenCalledWith('atlas_memory_dismiss_offer');
        expect(ui.queryByTestId('memory-optin-card')).toBeNull();
    });

    it('a remounted row opens in its settled state', async () => {
        const first = setup();
        await act(async () => { fireEvent.press(first.getByTestId('memory-optin-not-now')); });
        first.unmount();
        const again = setup();
        expect(again.queryByTestId('memory-optin-card')).toBeNull();
    });
});

describe('MemoryOptInCard: same reply as an action card', () => {
    const CONV = '0b6f9f1e-3f0c-4a53-9d0a-cccccccccccc';
    const savedRpc = (name: string) => Promise.resolve(
        name === 'atlas_memory_set_enabled'
            ? { data: { enabled: true, generation: 0 }, error: null }
            : { data: { saved: [{ id: ID_A, fact: 'Tuition payment due', revision: 1 }] }, error: null },
    );

    it('is outlined, not a second filled primary, when the reply has an action card', () => {
        const filled = render(<MemoryOptInCard candidate={CANDIDATE} turnRef="turn-ref-12345678" outcomeKey="o:1" />);
        const outlined = render(<MemoryOptInCard candidate={CANDIDATE} turnRef="turn-ref-12345678" outcomeKey="o:2" secondary />);
        const flat = (ui: ReturnType<typeof render>) => StyleSheet.flatten(ui.getByTestId('memory-optin-turn-on').props.style);
        expect(flat(filled).backgroundColor).not.toBe('transparent');
        expect(flat(outlined).backgroundColor).toBe('transparent');
        expect(flat(outlined).borderWidth).toBe(1);
    });

    it('sends the conversation id to save_from_offer, only when it is a uuid', async () => {
        mockRpc.mockImplementation(savedRpc);
        const ui = render(<MemoryOptInCard candidate={CANDIDATE} turnRef="turn-ref-12345678" outcomeKey="o:3" conversationId={CONV} />);
        await act(async () => { fireEvent.press(ui.getByTestId('memory-optin-turn-on')); });
        await settle();
        expect(mockRpc.mock.calls[1][1]).toMatchObject({ p_conversation_id: CONV });

        mockRpc.mockClear();
        const other = render(<MemoryOptInCard candidate={CANDIDATE} turnRef="turn-ref-12345678" outcomeKey="o:4" conversationId="local-1" />);
        await act(async () => { fireEvent.press(other.getByTestId('memory-optin-turn-on')); });
        await settle();
        expect(mockRpc.mock.calls[1][1]).not.toHaveProperty('p_conversation_id');
    });

    it('links the saved memory to a record the action card already created', async () => {
        const RECORD = '0b6f9f1e-3f0c-4a53-9d0a-dddddddddddd';
        noteRecordForMessage('u:m9', 'planned_cashflow', RECORD);
        mockRpc.mockImplementation(savedRpc);
        const ui = render(<MemoryOptInCard candidate={CANDIDATE} turnRef="turn-ref-12345678" outcomeKey="o:5" messageKey="u:m9" />);
        await act(async () => { fireEvent.press(ui.getByTestId('memory-optin-turn-on')); });
        await settle();
        expect(mockRpc).toHaveBeenCalledWith('atlas_memory_link_record', { p_memory_id: ID_A, p_kind: 'planned_cashflow', p_record_id: RECORD });
        expect(ui.queryByTestId('memory-optin-saved')).not.toBeNull();
    });

    it('a failed link shows nothing wrong and still reads as saved', async () => {
        noteRecordForMessage('u:m10', 'goal', '0b6f9f1e-3f0c-4a53-9d0a-eeeeeeeeeeee');
        mockRpc.mockImplementation((name: string) => (name === 'atlas_memory_link_record'
            ? Promise.resolve({ data: null, error: { message: 'x' } }) : savedRpc(name)));
        const ui = render(<MemoryOptInCard candidate={CANDIDATE} turnRef="turn-ref-12345678" outcomeKey="o:6" messageKey="u:m10" />);
        await act(async () => { fireEvent.press(ui.getByTestId('memory-optin-turn-on')); });
        await settle();
        expect(ui.queryByTestId('memory-optin-saved')).not.toBeNull();
    });
});

describe('MemoryForgetCard', () => {
    const request = { ids: [ID_A, ID_B], facts: ['Tuition payment due', 'Phone bill'], all: false };
    const setup = (req = request) => render(<MemoryForgetCard request={req} outcomeKey="forget:u:m1" />);

    it('lists exactly what will be deleted and says bills and goals stay', () => {
        const ui = setup();
        expect(ui.getByText('Tuition payment due')).toBeTruthy();
        expect(ui.getByText('Phone bill')).toBeTruthy();
        expect(ui.getByText('Bills and goals in Stash stay.')).toBeTruthy();
        expect(ui.getByText('Forget')).toBeTruthy();
        expect(ui.getByText('Keep')).toBeTruthy();
        expect(mockRpc).not.toHaveBeenCalled();
    });

    it('shows Forgotten only after every delete returned true', async () => {
        mockRpc.mockResolvedValue({ data: true, error: null });
        const ui = setup();
        await act(async () => { fireEvent.press(ui.getByTestId('memory-forget-confirm')); });
        await settle();
        expect(mockRpc.mock.calls.map((c) => c[1])).toEqual([{ p_memory_id: ID_A }, { p_memory_id: ID_B }]);
        expect(ui.queryByTestId('memory-forget-done')).not.toBeNull();
    });

    it('a false answer keeps the card; a retry asks only for what is left', async () => {
        mockRpc.mockImplementation((_name: string, args: { p_memory_id: string }) =>
            Promise.resolve({ data: args.p_memory_id === ID_A, error: null }));
        const ui = setup();
        await act(async () => { fireEvent.press(ui.getByTestId('memory-forget-confirm')); });
        await settle();
        expect(ui.queryByTestId('memory-forget-done')).toBeNull();
        expect(ui.getByText("Couldn't forget that. Try again.")).toBeTruthy();

        mockRpc.mockClear();
        mockRpc.mockResolvedValue({ data: true, error: null });
        await act(async () => { fireEvent.press(ui.getByTestId('memory-forget-confirm')); });
        await settle();
        expect(mockRpc.mock.calls.map((c) => c[1])).toEqual([{ p_memory_id: ID_B }]);
        expect(ui.queryByTestId('memory-forget-done')).not.toBeNull();
    });

    it('a false answer for a memory that is already gone counts as forgotten', async () => {
        mockRpc.mockResolvedValue({ data: false, error: null });
        mockById.mockResolvedValue({ data: null, error: null });
        const ui = setup();
        await act(async () => { fireEvent.press(ui.getByTestId('memory-forget-confirm')); });
        await settle();
        expect(ui.queryByTestId('memory-forget-done')).not.toBeNull();
    });

    it('forget-everything shows the count first, clears all, and reports only on success', async () => {
        mockRpc.mockResolvedValue({ data: null, error: { message: 'x' } });
        mockCount.mockResolvedValue({ count: 4, error: null });
        const ui = setup({ ids: [], facts: [], all: true });
        expect(ui.queryByTestId('memory-forget-confirm')).toBeNull();
        await settle();
        expect(ui.getByText('Delete all 4 memories Atlas has saved.')).toBeTruthy();
        await act(async () => { fireEvent.press(ui.getByTestId('memory-forget-confirm')); });
        await settle();
        expect(mockRpc).toHaveBeenCalledWith('atlas_memory_clear_all');
        expect(ui.queryByTestId('memory-forget-done')).toBeNull();

        mockRpc.mockResolvedValue({ data: 4, error: null });
        await act(async () => { fireEvent.press(ui.getByTestId('memory-forget-confirm')); });
        await settle();
        expect(ui.queryByTestId('memory-forget-done')).not.toBeNull();
    });

    it('forget-everything with a failed count offers retry and no confirm', async () => {
        mockCount.mockResolvedValue({ count: null, error: { message: 'offline' } });
        const ui = setup({ ids: [], facts: [], all: true });
        await settle();
        expect(ui.queryByTestId('memory-forget-confirm')).toBeNull();
        mockCount.mockResolvedValue({ count: 1, error: null });
        await act(async () => { fireEvent.press(ui.getByTestId('memory-forget-count-retry')); });
        await settle();
        expect(ui.getByText('Delete the 1 memory Atlas has saved.')).toBeTruthy();
        expect(ui.queryByTestId('memory-forget-confirm')).not.toBeNull();
    });

    it('Keep deletes nothing', async () => {
        const ui = setup();
        await act(async () => { fireEvent.press(ui.getByTestId('memory-forget-keep')); });
        expect(mockRpc).not.toHaveBeenCalled();
        expect(ui.queryByTestId('memory-forget-card')).toBeNull();
    });
});

describe('MemoryFocusChip', () => {
    it('shows what the chat is about and clears on the x', () => {
        const onClear = jest.fn();
        const ui = render(<MemoryFocusChip fact="Tuition payment due" onClear={onClear} />);
        expect(ui.getByText('About: Tuition payment due')).toBeTruthy();
        fireEvent.press(ui.getByTestId('memory-focus-clear'));
        expect(onClear).toHaveBeenCalled();
    });
});

// ── Atlas memory V2 ─────────────────────────────────────────────────────────

describe('MemoryNotice (V2)', () => {
    it('several things saved in one reply is ONE line with the count', () => {
        const ui = render(<MemoryNotice kind="saved" count={3} onPress={jest.fn()} />);
        expect(ui.getByText('Saved 3 things to Atlas memory')).toBeTruthy();
        expect(ui.getByTestId('memory-notice-saved').props.accessibilityLabel).toBe('Saved 3 things to Atlas memory');
        expect(ui.queryByText('Saved to Atlas memory')).toBeNull();
    });

    it('one saved (count 1, 0 or missing) is the single-save line', () => {
        for (const count of [1, 0, undefined]) {
            const ui = render(<MemoryNotice kind="saved" count={count} onPress={jest.fn()} />);
            expect(ui.getByText('Saved to Atlas memory')).toBeTruthy();
            ui.unmount();
        }
    });

    it.each([
        ['changed', 'Updated in Atlas memory'],
        ['full', 'Atlas memory is full'],
    ] as const)('%s is a tappable line that opens Profile -> Atlas memory', (kind, text) => {
        const onPress = jest.fn();
        const ui = render(<MemoryNotice kind={kind} onPress={onPress} />);
        fireEvent.press(ui.getByText(text));
        expect(onPress).toHaveBeenCalledTimes(1);
        expect(ui.getByTestId(`memory-notice-${kind}`).props.accessibilityHint).toBe('Opens Atlas memory in your profile');
    });

    it('stays quiet: a small muted line that wraps, never a button-sized block that competes with Send', () => {
        const ui = render(<MemoryNotice kind="full" onPress={jest.fn()} />);
        const style = StyleSheet.flatten(ui.getByTestId('memory-notice-full').props.style);
        expect(style.minHeight).toBeLessThanOrEqual(28);
        expect(style.flexWrap).toBe('wrap');
        expect(style.backgroundColor).toBeUndefined();
        expect(StyleSheet.flatten(ui.getByText('Atlas memory is full').props.style).fontSize).toBeLessThanOrEqual(12);
    });
});

describe('MemoryOptInCard (V2)', () => {
    const V2_CANDIDATE: MemoryCandidate = {
        kind: 'intention', fact: 'Considering a console', subject: 'console', amount: 400, currency_code: 'GBP',
        due_date: null, due_text: 'next month', due_precision: 'month', recurrence: null, certainty: 'tentative',
        v: 2, entity_key: 'console', aliases: ['ps5'], occurrence_key: null, intent_strength: 'considering',
        condition_text: null, reason_text: null, amount_basis: 'budget', review_after: '2026-12-01',
        time: { precision: 'month', due_date: null, window_start: '2026-11-01', window_end: '2026-11-30', text: 'next month', anchor_date: '2026-10-10', time_zone: 'Europe/London' },
    };

    it('says Atlas keeps useful things on its own, in one card, and where to review or delete them', () => {
        const ui = render(<MemoryOptInCard candidate={V2_CANDIDATE} turnRef="turn-ref-12345678" outcomeKey="offer:u:v2" />);
        const body = ui.getByText(/Atlas automatically keeps useful things you tell it/);
        const text = String(body.props.children).replace(/\s+/g, ' ');
        expect(text).toContain("plans you're considering");
        expect(text).toContain('bills coming up');
        expect(text).toContain('preferences or habits you mention');
        expect(text).toContain('review or delete them in Profile → Atlas memory');
        // One card, one primary action, no per-fact approval, no extra modal.
        expect(ui.getAllByRole('button').map((b) => b.props.testID)).toEqual(['memory-optin-turn-on', 'memory-optin-not-now']);
    });

    it('shows the V2 candidate as the same plain statement Profile will show', () => {
        const ui = render(<MemoryOptInCard candidate={V2_CANDIDATE} turnRef="turn-ref-12345678" outcomeKey="offer:u:v2b" />);
        expect(ui.getByText('Considering a console')).toBeTruthy();
        expect(ui.getByText(/^about .?£400.? · November 2026$/)).toBeTruthy();
    });

    it('turning memory on saves a V2 candidate through the V2 RPC', async () => {
        mockRpc.mockImplementation((name: string) => Promise.resolve(
            name === 'atlas_memory_set_enabled'
                ? { data: { enabled: true, generation: 0 }, error: null }
                : { data: { saved: [{ id: ID_A, fact: 'Considering a console', revision: 1 }] }, error: null },
        ));
        const ui = render(<MemoryOptInCard candidate={V2_CANDIDATE} turnRef="turn-ref-12345678" outcomeKey="offer:u:v2c" conversationId="0b6f9f1e-3f0c-4a53-9d0a-0000000000c1" />);
        await act(async () => { fireEvent.press(ui.getByTestId('memory-optin-turn-on')); });
        await settle();
        expect(mockRpc.mock.calls.map((c) => c[0])).toEqual(['atlas_memory_set_enabled', 'atlas_memory_save_from_offer_v2']);
        expect(mockRpc.mock.calls[1][1]).toMatchObject({
            p_turn_ref: 'turn-ref-12345678',
            p_conversation_id: '0b6f9f1e-3f0c-4a53-9d0a-0000000000c1',
            p_candidate: { v: 2, kind: 'intention', entity_key: 'console', intent_strength: 'considering', time: { precision: 'month' } },
        });
        expect(ui.queryByTestId('memory-optin-saved')).not.toBeNull();
    });
});
