/**
 * The one-time "Want Atlas to remember?" popup on the Atlas chat.
 *
 * The rules under test:
 *  - only an account that never chose AND never dismissed is asked; a failed
 *    settings read is "unknown", never "undecided";
 *  - it appears after a calm pause, once per session, and never on a visit where
 *    the user is already engaged (sending, deep link, first-visit intro);
 *  - another surface on screen delays it; it does not stack;
 *  - "Turn on memory" closes it only after the server confirmed, and a failure
 *    keeps it open with one line and lets the user retry;
 *  - "Not now" writes the shared dismissed-offer flag, so the chat card and the
 *    popup never ask twice;
 *  - nothing here needs an AI call.
 */
import React from 'react';
import { StyleSheet } from 'react-native';
import { act, fireEvent, render, renderHook } from '@testing-library/react-native';

const mockRpc = jest.fn();
const mockMaybeSingle = jest.fn();
const mockShown = jest.fn();
const mockAnswered = jest.fn();

jest.mock('lucide-react-native', () => new Proxy({}, { get: () => () => null }));
jest.mock('react-native-safe-area-context', () => ({ useSafeAreaInsets: () => ({ top: 0, bottom: 0, left: 0, right: 0 }) }));
jest.mock('expo-haptics', () => ({ notificationAsync: jest.fn(async () => undefined), NotificationFeedbackType: { Success: 'success' } }));
jest.mock('../components/Text', () => ({ Text: jest.requireActual('react-native').Text }));
jest.mock('../components/Pressable', () => ({ Pressable: jest.requireActual('react-native').Pressable }));
jest.mock('../lib/i18n/translationStore', () => ({
    getActiveTranslationLanguage: () => 'en',
    subscribeActiveLanguage: () => () => undefined,
    translateUiString: (s: string) => s,
    fillTokens: (template: string) => template,
}));
jest.mock('../lib/analytics', () => ({
    Analytics: {
        atlasMemoryPromptShown: () => mockShown(),
        atlasMemoryPromptAnswered: (a: string) => mockAnswered(a),
    },
}));
jest.mock('../lib/supabase', () => ({
    supabase: {
        rpc: (...a: unknown[]) => mockRpc(...a),
        from: () => ({ select: () => ({ maybeSingle: () => mockMaybeSingle() }) }),
    },
}));

import { ATLAS_MEMORY_TRANSLATIONS } from '../constants/i18n/atlasMemoryStrings';
import { AtlasMemoryPrompt } from '../components/chat/AtlasMemoryPrompt';
import { useAtlasMemoryPrompt } from '../hooks/useAtlasMemoryPrompt';
import {
    MEMORY_PROMPT_DELAY_MS,
    MEMORY_PROMPT_TURN_ON_TIMEOUT_MS,
    __resetMemoryPromptSessionForTests,
    shouldOfferMemoryPrompt,
} from '../lib/atlasMemoryPrompt';

// The footnote's path joins on non-breaking spaces so it wraps as one unit.
const NB = '\u00a0';
const FOOTNOTE = `You can see and delete everything in Profile${NB}→${NB}Atlas${NB}memory.`;

const settle = async () => { await act(async () => { for (let i = 0; i < 10; i++) await Promise.resolve(); }); };
const wait = async (ms: number) => { await act(async () => { jest.advanceTimersByTime(ms); }); await settle(); };

type Args = Parameters<typeof useAtlasMemoryPrompt>[0];
const CALM: Args = { userId: 'u1', eligible: true, blocked: false, engaged: false };

function setup(overrides: Partial<Args> = {}) {
    return renderHook((props: Args) => useAtlasMemoryPrompt(props), { initialProps: { ...CALM, ...overrides } });
}

beforeEach(() => {
    jest.useFakeTimers();
    jest.clearAllMocks();
    __resetMemoryPromptSessionForTests();
    // Default: the account has never chosen and never dismissed.
    mockMaybeSingle.mockResolvedValue({ data: null, error: null });
    mockRpc.mockResolvedValue({ data: { enabled: true, generation: 0 }, error: null });
});
afterEach(() => { jest.useRealTimers(); });

describe('shouldOfferMemoryPrompt', () => {
    it('asks only an account that has not chosen and has not dismissed', () => {
        expect(shouldOfferMemoryPrompt({ enabled: null, offerDismissed: false })).toBe(true);
    });
    it.each([
        ['already on', { enabled: true, offerDismissed: false }],
        ['already off', { enabled: false, offerDismissed: false }],
        ['said not now', { enabled: null, offerDismissed: true }],
    ])('does not ask when %s', (_label, settings) => {
        expect(shouldOfferMemoryPrompt(settings)).toBe(false);
    });
    it('treats an unknown (failed or unloaded) read as "do not ask"', () => {
        expect(shouldOfferMemoryPrompt(null)).toBe(false);
        expect(shouldOfferMemoryPrompt(undefined)).toBe(false);
    });
});

describe('useAtlasMemoryPrompt: when it appears', () => {
    it('shows once, after the calm pause, and counts the impression', async () => {
        const { result } = setup();
        await settle();
        expect(result.current.visible).toBe(false);
        await wait(MEMORY_PROMPT_DELAY_MS - 1);
        expect(result.current.visible).toBe(false);
        await wait(2);
        expect(result.current.visible).toBe(true);
        expect(result.current.shownThisVisit).toBe(true);
        expect(mockShown).toHaveBeenCalledTimes(1);
    });

    it.each([
        ['already on', { enabled: true, offer_dismissed_at: null }],
        ['already off', { enabled: false, offer_dismissed_at: null }],
        ['dismissed before', { enabled: null, offer_dismissed_at: '2026-10-01T10:00:00Z' }],
    ])('stays away when the account is %s', async (_label, row) => {
        mockMaybeSingle.mockResolvedValue({ data: row, error: null });
        const { result } = setup();
        await settle();
        await wait(MEMORY_PROMPT_DELAY_MS * 3);
        expect(result.current.visible).toBe(false);
        expect(mockShown).not.toHaveBeenCalled();
    });

    it('stays away when the settings read fails (unknown is not undecided)', async () => {
        mockMaybeSingle.mockResolvedValue({ data: null, error: { message: 'boom' } });
        const { result } = setup();
        await settle();
        await wait(MEMORY_PROMPT_DELAY_MS * 3);
        expect(result.current.visible).toBe(false);
    });

    it('does not read settings or show while not eligible (Solon, still loading, signed out)', async () => {
        const { result } = setup({ eligible: false });
        await settle();
        await wait(MEMORY_PROMPT_DELAY_MS * 3);
        expect(result.current.visible).toBe(false);
        expect(mockMaybeSingle).not.toHaveBeenCalled();
    });

    it('waits while another surface is on screen, then asks after a fresh pause', async () => {
        const { result, rerender } = setup({ blocked: true });
        await settle();
        await wait(MEMORY_PROMPT_DELAY_MS * 3);
        expect(result.current.visible).toBe(false);
        rerender({ ...CALM, blocked: false });
        await wait(MEMORY_PROMPT_DELAY_MS - 1);
        expect(result.current.visible).toBe(false);
        await wait(2);
        expect(result.current.visible).toBe(true);
    });

    it('a blocker that appears mid-pause restarts the pause (a coach mark flicker never stacks)', async () => {
        const { result, rerender } = setup();
        await settle();
        await wait(MEMORY_PROMPT_DELAY_MS - 200);
        rerender({ ...CALM, blocked: true });
        await wait(MEMORY_PROMPT_DELAY_MS);
        expect(result.current.visible).toBe(false);
        rerender({ ...CALM, blocked: false });
        await wait(MEMORY_PROMPT_DELAY_MS + 1);
        expect(result.current.visible).toBe(true);
    });

    it('sits out the whole visit once the user is engaged, even after the engagement ends', async () => {
        const { result, rerender } = setup();
        await settle();
        await wait(MEMORY_PROMPT_DELAY_MS - 200);
        rerender({ ...CALM, engaged: true }); // the user hit send
        rerender({ ...CALM, engaged: false }); // the reply landed
        await wait(MEMORY_PROMPT_DELAY_MS * 3);
        expect(result.current.visible).toBe(false);
        expect(mockShown).not.toHaveBeenCalled();
    });

    it('still shows when eligible flickers off and on while the settings read is in flight', async () => {
        // The Atlas screen's `loading` flips true again whenever its messages reload
        // (a new conversation id, a token-refresh user), right after first becoming eligible.
        let resolveRead!: (value: unknown) => void;
        mockMaybeSingle.mockReturnValueOnce(new Promise((resolve) => { resolveRead = resolve; }));
        const { result, rerender } = setup();
        rerender({ ...CALM, eligible: false });
        rerender({ ...CALM, eligible: true });
        await act(async () => { resolveRead({ data: null, error: null }); });
        await settle();
        expect(mockMaybeSingle).toHaveBeenCalledTimes(1);
        await wait(MEMORY_PROMPT_DELAY_MS + 1);
        expect(result.current.visible).toBe(true);
    });

    it('does not read settings twice while a read is already in flight', async () => {
        mockMaybeSingle.mockReturnValueOnce(new Promise(() => undefined));
        const { rerender } = setup();
        rerender({ ...CALM, eligible: false });
        rerender({ ...CALM, eligible: true });
        rerender({ ...CALM, eligible: false });
        rerender({ ...CALM, eligible: true });
        expect(mockMaybeSingle).toHaveBeenCalledTimes(1);
    });

    it('does not even read settings when the visit started engaged (deep link)', async () => {
        const { result } = setup({ engaged: true });
        await settle();
        await wait(MEMORY_PROMPT_DELAY_MS * 3);
        expect(result.current.visible).toBe(false);
        expect(mockMaybeSingle).not.toHaveBeenCalled();
    });

    it('steps aside, recording no answer, if the intro or a send arrives after it showed', async () => {
        const { result, rerender } = setup();
        await settle();
        await wait(MEMORY_PROMPT_DELAY_MS + 1);
        expect(result.current.visible).toBe(true);
        rerender({ ...CALM, engaged: true });
        expect(result.current.visible).toBe(false);
        expect(mockRpc).not.toHaveBeenCalled();
        expect(mockAnswered).not.toHaveBeenCalled();
    });

    it('does not re-read settings on a later visit once the account is known to be decided', async () => {
        mockMaybeSingle.mockResolvedValue({ data: { enabled: true, offer_dismissed_at: null }, error: null });
        const first = setup();
        await settle();
        first.unmount();
        expect(mockMaybeSingle).toHaveBeenCalledTimes(1);
        const second = setup();
        await settle();
        await wait(MEMORY_PROMPT_DELAY_MS * 2);
        expect(second.result.current.visible).toBe(false);
        expect(mockMaybeSingle).toHaveBeenCalledTimes(1);
    });

    it('retries the read on a later visit when it failed (unknown is not decided)', async () => {
        mockMaybeSingle.mockResolvedValueOnce({ data: null, error: { message: 'offline' } });
        const first = setup();
        await settle();
        first.unmount();
        const second = setup();
        await settle();
        await wait(MEMORY_PROMPT_DELAY_MS + 1);
        expect(mockMaybeSingle).toHaveBeenCalledTimes(2);
        expect(second.result.current.visible).toBe(true);
    });

    it('asks at most once per session, even across a remount (a new chat)', async () => {
        const first = setup();
        await settle();
        await wait(MEMORY_PROMPT_DELAY_MS + 1);
        expect(first.result.current.visible).toBe(true);
        first.unmount();
        const second = setup();
        await settle();
        await wait(MEMORY_PROMPT_DELAY_MS * 3);
        expect(second.result.current.visible).toBe(false);
        expect(mockShown).toHaveBeenCalledTimes(1);
    });
});

describe('useAtlasMemoryPrompt: the two answers', () => {
    async function shown() {
        const hook = setup();
        await settle();
        await wait(MEMORY_PROMPT_DELAY_MS + 1);
        expect(hook.result.current.visible).toBe(true);
        return hook;
    }

    it('"Turn on memory" turns memory on and closes only after the server confirms', async () => {
        const { result } = await shown();
        await act(async () => { await result.current.turnOn(); });
        expect(mockRpc).toHaveBeenCalledWith('atlas_memory_set_enabled', { p_enabled: true });
        expect(result.current.visible).toBe(false);
        expect(mockAnswered).toHaveBeenCalledWith('enabled');
    });

    it('a failed call keeps the popup open with a failure state, and a retry works', async () => {
        const { result } = await shown();
        mockRpc.mockResolvedValueOnce({ data: null, error: { message: 'down' } });
        await act(async () => { await result.current.turnOn(); });
        expect(result.current.visible).toBe(true);
        expect(result.current.status).toBe('failed');
        expect(mockAnswered).not.toHaveBeenCalled();
        await act(async () => { await result.current.turnOn(); });
        expect(result.current.visible).toBe(false);
        expect(mockAnswered).toHaveBeenCalledWith('enabled');
    });

    it('a server that answers with the wrong state is a failure, not a success', async () => {
        const { result } = await shown();
        mockRpc.mockResolvedValueOnce({ data: { enabled: false, generation: 1 }, error: null });
        await act(async () => { await result.current.turnOn(); });
        expect(result.current.visible).toBe(true);
        expect(result.current.status).toBe('failed');
    });

    it('two taps in one frame run the call once', async () => {
        const { result } = await shown();
        await act(async () => { await Promise.all([result.current.turnOn(), result.current.turnOn()]); });
        expect(mockRpc).toHaveBeenCalledTimes(1);
    });

    it('"Not now" closes at once and writes the shared dismissed-offer flag', async () => {
        const { result } = await shown();
        act(() => { result.current.notNow(); });
        expect(result.current.visible).toBe(false);
        expect(mockRpc).toHaveBeenCalledWith('atlas_memory_dismiss_offer');
        expect(mockAnswered).toHaveBeenCalledWith('not_now');
    });

    it('"close" (Android Back / screen-reader escape) closes without recording an answer', async () => {
        const { result } = await shown();
        act(() => { result.current.close(); });
        expect(result.current.visible).toBe(false);
        expect(mockRpc).not.toHaveBeenCalled();
        expect(mockAnswered).toHaveBeenCalledWith('closed');
    });

    it('a closed popup is not asked again this session, and nothing was dismissed server-side', async () => {
        const first = await shown();
        act(() => { first.result.current.close(); });
        first.unmount();
        const second = setup();
        await settle();
        await wait(MEMORY_PROMPT_DELAY_MS * 3);
        expect(second.result.current.visible).toBe(false);
        expect(mockRpc).not.toHaveBeenCalledWith('atlas_memory_dismiss_offer');
    });

    it('a turn-on request that never answers fails after the timeout and both actions come back', async () => {
        const { result } = await shown();
        mockRpc.mockReturnValueOnce(new Promise(() => undefined));
        await act(async () => { void result.current.turnOn(); });
        expect(result.current.status).toBe('working');
        await wait(MEMORY_PROMPT_TURN_ON_TIMEOUT_MS - 1);
        expect(result.current.status).toBe('working');
        await wait(2);
        expect(result.current.status).toBe('failed');
        expect(result.current.visible).toBe(true);
        // The user can back out, and retrying works.
        await act(async () => { await result.current.turnOn(); });
        expect(result.current.visible).toBe(false);
        expect(mockAnswered).toHaveBeenCalledWith('enabled');
    });

    it('never touches the model or a chat quota (RPCs only)', async () => {
        const { result } = await shown();
        await act(async () => { await result.current.turnOn(); });
        const names = mockRpc.mock.calls.map((c) => c[0]);
        expect(names.every((n) => typeof n === 'string' && n.startsWith('atlas_memory_'))).toBe(true);
    });
});

describe('AtlasMemoryPrompt', () => {
    const renderPrompt = (over: Partial<React.ComponentProps<typeof AtlasMemoryPrompt>> = {}) => {
        const props = { visible: true, status: 'idle' as const, onTurnOn: jest.fn(), onNotNow: jest.fn(), onClose: jest.fn(), ...over };
        return { props, ...render(<AtlasMemoryPrompt {...props} />) };
    };

    it('renders nothing while not visible', () => {
        const { queryByTestId } = renderPrompt({ visible: false });
        expect(queryByTestId('atlas-memory-prompt-turn-on')).toBeNull();
    });

    it('says what memory is, where to review it, and offers one primary action', () => {
        const { getByText, getByTestId } = renderPrompt();
        getByText('Want Atlas to remember?');
        // The one opt-in covers what Atlas actually keeps now: plans, bills, preferences and habits.
        getByText(/Atlas automatically keeps useful things you tell it: plans you're considering, bills coming up, and preferences or habits you mention/);
        getByText(FOOTNOTE);
        getByTestId('atlas-memory-prompt-turn-on');
    });

    it('"Turn on memory" and "Not now" call their handlers', () => {
        const { props, getByTestId } = renderPrompt();
        fireEvent.press(getByTestId('atlas-memory-prompt-turn-on'));
        expect(props.onTurnOn).toHaveBeenCalledTimes(1);
        fireEvent.press(getByTestId('atlas-memory-prompt-not-now'));
        expect(props.onNotNow).toHaveBeenCalledTimes(1);
    });

    it('Back / screen-reader escape closes without choosing "Not now"', () => {
        const { props, getByTestId } = renderPrompt();
        getByTestId('atlas-memory-prompt').props.onAccessibilityEscape();
        expect(props.onClose).toHaveBeenCalledTimes(1);
        expect(props.onNotNow).not.toHaveBeenCalled();
    });

    it('the card scrolls, so it can never trap the user at large text sizes', () => {
        const { getByTestId } = renderPrompt();
        const scroll = getByTestId('atlas-memory-prompt-scroll');
        const content = StyleSheet.flatten(scroll.props.contentContainerStyle);
        // flexGrow, never flex: 1 (it kills scrolling), and the actions are inside it.
        expect(content.flexGrow).toBe(1);
        expect(content.flex).toBeUndefined();
        expect(scroll.props.bounces).toBe(false);
        getByTestId('atlas-memory-prompt-turn-on');
    });

    it('shows one failure line and keeps both buttons after a failed attempt', () => {
        const { getByText, getByTestId } = renderPrompt({ status: 'failed' });
        getByText("Couldn't turn on memory. Try again.");
        getByTestId('atlas-memory-prompt-turn-on');
        getByTestId('atlas-memory-prompt-not-now');
    });

    it('while working, the button is disabled and "Not now" is inert and hidden but still takes up its space', () => {
        const { props, getByTestId } = renderPrompt({ status: 'working' });
        expect(getByTestId('atlas-memory-prompt-turn-on').props.accessibilityState).toMatchObject({ busy: true, disabled: true });
        // Still in the tree (the card must not change height and jump) ...
        const notNow = getByTestId('atlas-memory-prompt-not-now', { includeHiddenElements: true });
        // ... but invisible, disabled, and hidden from screen readers.
        expect(StyleSheet.flatten(notNow.props.style).opacity).toBe(0);
        expect(notNow.props.accessibilityState).toMatchObject({ disabled: true });
        expect(notNow.props.accessibilityElementsHidden).toBe(true);
        expect(notNow.props.importantForAccessibility).toBe('no-hide-descendants');
        fireEvent.press(notNow);
        expect(props.onNotNow).not.toHaveBeenCalled();
    });

    it('"Not now" is fully visible and tappable when not working', () => {
        const { getByTestId } = renderPrompt({ status: 'idle' });
        const notNow = getByTestId('atlas-memory-prompt-not-now');
        expect(StyleSheet.flatten(notNow.props.style).opacity).toBeUndefined();
        expect(notNow.props.accessibilityElementsHidden).toBe(false);
    });
});

describe('the footnote path never splits across lines', () => {
    // Invisible characters get "tidied" away by editors. These keep the path glued.
    const glued = (text: string) => /\u00a0[→←]\u00a0/.test(text) && !/ [→←]|[→←] /.test(text);

    it('English joins the arrow to both neighbours with non-breaking spaces', () => {
        expect(glued(FOOTNOTE)).toBe(true);
        expect(FOOTNOTE).toContain(`Atlas${NB}memory.`);
    });

    it.each(Object.keys(ATLAS_MEMORY_TRANSLATIONS))('%s keeps the path unbreakable too', (lang) => {
        const text = ATLAS_MEMORY_TRANSLATIONS[lang as keyof typeof ATLAS_MEMORY_TRANSLATIONS]![FOOTNOTE];
        expect(typeof text).toBe('string');
        expect(glued(text)).toBe(true);
    });
});
