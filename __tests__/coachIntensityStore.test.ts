/**
 * hooks/useCoachIntensity store — the shared "Solon's style" copy: one load per
 * user, optimistic write with rollback + a translated alert, one write at a
 * time with LAST PICK WINS (a pick made mid-write is queued, coalesced to the
 * newest and written next), the stale-read guard, no-op on the stored value,
 * sign-out reset (drops the queue), and `coach_style_set` once per successful
 * write with that write's source.
 *
 * "Roast me" is the stored value 'roast'. A legacy stored 'direct' (written by
 * builds before 2026-09-29) is read as-is, equals no choice, so every tap on a
 * choice is a real write; the new UI never writes 'direct'.
 */
import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { Alert } from 'react-native';
import { act, renderHook, waitFor } from '@testing-library/react-native';

const mockUpdateEq = jest.fn();
const mockUpdate = jest.fn((_patch: Record<string, unknown>) => ({ eq: mockUpdateEq }));
const mockSelectMaybeSingle = jest.fn();
const mockSelect = jest.fn((_cols: string) => ({ eq: jest.fn(() => ({ maybeSingle: mockSelectMaybeSingle })) }));
const mockFrom = jest.fn((_table: string) => ({ select: mockSelect, update: mockUpdate }));

jest.mock('@/lib/supabase', () => ({ supabase: { from: (table: string) => mockFrom(table) } }));
jest.mock('@/lib/analytics', () => ({ track: jest.fn() }));
jest.mock('@/lib/i18n/translationStore', () => ({
    getActiveTranslationLanguage: () => 'en',
    subscribeActiveLanguage: () => () => undefined,
    translateUiString: (value: string) => value,
}));

import { track } from '@/lib/analytics';
import {
    loadCoachIntensity,
    resetCoachIntensityStore,
    setCoachIntensity,
    useCoachIntensity,
} from '@/hooks/useCoachIntensity';
import { COACH_INTENSITY_LABEL, COACH_STYLE_SAVE_ERROR } from '@/lib/coachIntensity';

let alertSpy: jest.SpyInstance;

beforeEach(() => {
    resetCoachIntensityStore();
    jest.clearAllMocks();
    alertSpy = jest.spyOn(Alert, 'alert').mockImplementation(() => undefined);
});

afterEach(() => {
    alertSpy.mockRestore();
});

/** Read the store through the hook, the way every screen does. */
function mount(userId: string | null | undefined) {
    return renderHook(({ id }: { id: string | null | undefined }) => useCoachIntensity(id), {
        initialProps: { id: userId },
    });
}

describe('setCoachIntensity', () => {
    it('updates (never upserts) profiles.coach_intensity, resolves after the write, and tracks level + source', async () => {
        mockSelectMaybeSingle.mockResolvedValueOnce({ data: { coach_intensity: 'balanced' }, error: null });
        const view = mount('u1');
        await waitFor(() => expect(view.result.current.loaded).toBe(true));

        mockUpdateEq.mockResolvedValueOnce({ error: null });
        let ok = false;
        await act(async () => { ok = await view.result.current.setLevel('roast', 'chat'); });

        expect(ok).toBe(true);
        expect(mockFrom).toHaveBeenCalledWith('profiles');
        expect(mockUpdate).toHaveBeenCalledWith({ coach_intensity: 'roast' });
        expect(mockUpdateEq).toHaveBeenCalledWith('id', 'u1');
        expect(view.result.current.level).toBe('roast');
        expect(view.result.current.saving).toBeNull();
        expect(track).toHaveBeenCalledTimes(1);
        expect(track).toHaveBeenCalledWith('coach_style_set', { level: 'roast', source: 'chat' });
    });

    it('passes each source through (prompt, settings, chat)', async () => {
        mockSelectMaybeSingle.mockResolvedValueOnce({ data: { coach_intensity: 'balanced' }, error: null });
        await loadCoachIntensity('u1');
        for (const [level, source] of [['gentle', 'prompt'], ['roast', 'settings'], ['balanced', 'chat']] as const) {
            mockUpdateEq.mockResolvedValueOnce({ error: null });
            await setCoachIntensity('u1', level, source);
            expect(track).toHaveBeenLastCalledWith('coach_style_set', { level, source });
        }
    });

    it('shows the value being written as `saving` while in flight, then clears it', async () => {
        mockSelectMaybeSingle.mockResolvedValueOnce({ data: { coach_intensity: 'balanced' }, error: null });
        const view = mount('u1');
        await waitFor(() => expect(view.result.current.loaded).toBe(true));

        let resolveWrite: (v: { error: null }) => void = () => {};
        mockUpdateEq.mockReturnValueOnce(new Promise((r) => { resolveWrite = r; }));
        let pending: Promise<boolean> = Promise.resolve(false);
        act(() => { pending = view.result.current.setLevel('gentle', 'prompt'); });
        expect(view.result.current.saving).toBe('gentle');
        expect(view.result.current.level).toBe('gentle'); // optimistic

        await act(async () => { resolveWrite({ error: null }); await pending; });
        expect(view.result.current.saving).toBeNull();
        expect(view.result.current.level).toBe('gentle');
    });

    it('rolls back, alerts with the translated message, and never tracks when the write fails', async () => {
        mockSelectMaybeSingle.mockResolvedValueOnce({ data: { coach_intensity: 'gentle' }, error: null });
        const view = mount('u1');
        await waitFor(() => expect(view.result.current.loaded).toBe(true));

        mockUpdateEq.mockResolvedValueOnce({ error: { message: 'permission denied' } });
        let ok = true;
        await act(async () => { ok = await view.result.current.setLevel('roast', 'settings'); });

        expect(ok).toBe(false);
        expect(view.result.current.level).toBe('gentle');
        expect(view.result.current.saving).toBeNull();
        expect(alertSpy).toHaveBeenCalledTimes(1);
        expect(alertSpy).toHaveBeenCalledWith(COACH_STYLE_SAVE_ERROR);
        expect(track).not.toHaveBeenCalled();
    });

    it('picking the value already stored is a successful no-op: no write, no event', async () => {
        mockSelectMaybeSingle.mockResolvedValueOnce({ data: { coach_intensity: 'roast' }, error: null });
        await loadCoachIntensity('u1');
        const ok = await setCoachIntensity('u1', 'roast', 'prompt');
        expect(ok).toBe(true);
        expect(mockUpdate).not.toHaveBeenCalled();
        expect(track).not.toHaveBeenCalled();
    });

    it('still writes the default when the stored value was never read (a failed load is not "already balanced")', async () => {
        mockSelectMaybeSingle.mockResolvedValueOnce({ data: null, error: { message: 'offline' } });
        await loadCoachIntensity('u1');
        mockUpdateEq.mockResolvedValueOnce({ error: null });
        const ok = await setCoachIntensity('u1', 'balanced', 'prompt');
        expect(ok).toBe(true);
        expect(mockUpdate).toHaveBeenCalledWith({ coach_intensity: 'balanced' });
    });
});

describe("legacy stored 'direct' (old builds)", () => {
    async function mountLegacy() {
        mockSelectMaybeSingle.mockResolvedValueOnce({ data: { coach_intensity: 'direct' }, error: null });
        const view = mount('u1');
        await waitFor(() => expect(view.result.current.loaded).toBe(true));
        return view;
    }

    it("is read as 'direct': not folded into balanced or roast (the Profile row labels it Direct)", async () => {
        const view = await mountLegacy();
        expect(view.result.current.level).toBe('direct');
        expect(view.result.current.saving).toBeNull();
    });

    it('a tap on Balanced is a real write, not a no-op', async () => {
        const view = await mountLegacy();
        mockUpdateEq.mockResolvedValueOnce({ error: null });
        let ok = false;
        await act(async () => { ok = await view.result.current.setLevel('balanced', 'prompt'); });

        expect(ok).toBe(true);
        expect(mockUpdate).toHaveBeenCalledTimes(1);
        expect(mockUpdate).toHaveBeenCalledWith({ coach_intensity: 'balanced' });
        expect(view.result.current.level).toBe('balanced');
        expect(track).toHaveBeenCalledWith('coach_style_set', { level: 'balanced', source: 'prompt' });
    });

    it("Roast me writes 'roast', never 'direct'", async () => {
        const view = await mountLegacy();
        mockUpdateEq.mockResolvedValueOnce({ error: null });
        await act(async () => { await view.result.current.setLevel('roast', 'settings'); });

        expect(writtenLevels()).toEqual(['roast']);
        expect(writtenLevels()).not.toContain('direct');
        expect(view.result.current.level).toBe('roast');
        expect(track).toHaveBeenCalledWith('coach_style_set', { level: 'roast', source: 'settings' });
    });

    it("a failed write rolls back to 'direct' (what the DB still holds), not to a default", async () => {
        const view = await mountLegacy();
        mockUpdateEq.mockResolvedValueOnce({ error: { message: 'permission denied' } });
        let ok = true;
        await act(async () => { ok = await view.result.current.setLevel('gentle', 'chat'); });

        expect(ok).toBe(false);
        expect(view.result.current.level).toBe('direct');
        expect(alertSpy).toHaveBeenCalledWith(COACH_STYLE_SAVE_ERROR);
    });
});

type WriteResult = { error: { message: string } | null };

/** The next profiles update, settled by hand so a test controls when a write lands. */
function heldWrite() {
    let settle: (v: WriteResult) => void = () => {};
    mockUpdateEq.mockReturnValueOnce(new Promise<WriteResult>((r) => { settle = r; }));
    return {
        ok: () => settle({ error: null }),
        fail: () => settle({ error: { message: 'permission denied' } }),
    };
}

/** Let the store's write loop take its next step. */
const flush = () => new Promise<void>((r) => setTimeout(r, 0));

const writtenLevels = () => mockUpdate.mock.calls.map((c) => c[0].coach_intensity);

describe('last pick wins', () => {
    async function mountStored(level: string) {
        mockSelectMaybeSingle.mockResolvedValueOnce({ data: { coach_intensity: level }, error: null });
        const view = mount('u1');
        await waitFor(() => expect(view.result.current.loaded).toBe(true));
        return view;
    }

    it('a double tap shows the second pick at once, then writes it after the first: the DB ends on the last pick', async () => {
        const view = await mountStored('balanced');
        const w1 = heldWrite();
        const w2 = heldWrite();

        let first: Promise<boolean> = Promise.resolve(false);
        let second: Promise<boolean> = Promise.resolve(false);
        act(() => { first = setCoachIntensity('u1', 'gentle', 'prompt'); });
        act(() => { second = setCoachIntensity('u1', 'roast', 'chat'); }); // the second tap, mid-write
        expect(view.result.current.level).toBe('roast'); // optimistic, not a dead tap
        expect(view.result.current.saving).toBe('roast');
        expect(writtenLevels()).toEqual(['gentle']); // still one write at a time

        await act(async () => { w1.ok(); await flush(); });
        expect(await first).toBe(true); // its own level landed
        expect(writtenLevels()).toEqual(['gentle', 'roast']); // one follow-up write
        expect(view.result.current.saving).toBe('roast'); // still pending: the card stays locked

        await act(async () => { w2.ok(); await flush(); });
        expect(await second).toBe(true);
        expect(view.result.current.level).toBe('roast');
        expect(view.result.current.saving).toBeNull();
        expect(mockUpdateEq).toHaveBeenNthCalledWith(1, 'id', 'u1');
        expect(mockUpdateEq).toHaveBeenNthCalledWith(2, 'id', 'u1');
        // One event per successful write, each with that write's own source.
        expect(track).toHaveBeenCalledTimes(2);
        expect(track).toHaveBeenNthCalledWith(1, 'coach_style_set', { level: 'gentle', source: 'prompt' });
        expect(track).toHaveBeenNthCalledWith(2, 'coach_style_set', { level: 'roast', source: 'chat' });
    });

    it('coalesces every pick made mid-write into ONE follow-up write of the newest', async () => {
        const view = await mountStored('balanced');
        const w1 = heldWrite();
        const w2 = heldWrite();

        let a: Promise<boolean> = Promise.resolve(false);
        let b: Promise<boolean> = Promise.resolve(false);
        let c: Promise<boolean> = Promise.resolve(false);
        act(() => { a = setCoachIntensity('u1', 'roast', 'chat'); });
        act(() => { b = setCoachIntensity('u1', 'gentle', 'prompt'); }); // replaced before it is ever written
        act(() => { c = setCoachIntensity('u1', 'balanced', 'settings'); });
        expect(view.result.current.level).toBe('balanced');

        await act(async () => { w1.ok(); await flush(); });
        await act(async () => { w2.ok(); await flush(); });

        expect(writtenLevels()).toEqual(['roast', 'balanced']); // never 'gentle'
        expect(await a).toBe(true);
        expect(await b).toBe(false); // its level was never written
        expect(await c).toBe(true);
        expect(view.result.current.level).toBe('balanced');
        expect(view.result.current.saving).toBeNull();
        expect(track).toHaveBeenCalledTimes(2);
        expect(track).toHaveBeenNthCalledWith(2, 'coach_style_set', { level: 'balanced', source: 'settings' });
    });

    it('a queued pick equal to the write that just landed needs no second write', async () => {
        const view = await mountStored('balanced');
        const w1 = heldWrite();

        let first: Promise<boolean> = Promise.resolve(false);
        let replaced: Promise<boolean> = Promise.resolve(false);
        let again: Promise<boolean> = Promise.resolve(false);
        act(() => { first = setCoachIntensity('u1', 'gentle', 'chat'); });
        act(() => { replaced = setCoachIntensity('u1', 'roast', 'chat'); });
        act(() => { again = setCoachIntensity('u1', 'gentle', 'chat'); }); // back to what is in flight
        await act(async () => { w1.ok(); await flush(); });

        expect(writtenLevels()).toEqual(['gentle']);
        expect(await first).toBe(true);
        expect(await replaced).toBe(false);
        expect(await again).toBe(true); // its level is the one written
        expect(view.result.current.level).toBe('gentle');
        expect(view.result.current.saving).toBeNull();
        expect(track).toHaveBeenCalledTimes(1);
    });

    it('picking the level already in flight joins that write instead of adding one', async () => {
        await mountStored('balanced');
        const w1 = heldWrite();

        let first: Promise<boolean> = Promise.resolve(false);
        let same: Promise<boolean> = Promise.resolve(false);
        act(() => { first = setCoachIntensity('u1', 'roast', 'chat'); });
        act(() => { same = setCoachIntensity('u1', 'roast', 'chat'); });
        await act(async () => { w1.ok(); await flush(); });

        expect(writtenLevels()).toEqual(['roast']);
        expect(await first).toBe(true);
        expect(await same).toBe(true);
    });

    it('a pick back to the stored level mid-write is still written: the DB must not stay on the in-flight value', async () => {
        const view = await mountStored('balanced');
        const w1 = heldWrite();
        const w2 = heldWrite();

        act(() => { void setCoachIntensity('u1', 'roast', 'chat'); });
        let back: Promise<boolean> = Promise.resolve(false);
        act(() => { back = setCoachIntensity('u1', 'balanced', 'chat'); });
        await act(async () => { w1.ok(); await flush(); });
        await act(async () => { w2.ok(); await flush(); });

        expect(writtenLevels()).toEqual(['roast', 'balanced']);
        expect(await back).toBe(true);
        expect(view.result.current.level).toBe('balanced');
    });

    it('a failed first write rolls back to the stored level, drops the queued pick, and alerts once', async () => {
        const view = await mountStored('gentle');
        const w1 = heldWrite();

        let first: Promise<boolean> = Promise.resolve(true);
        let queued: Promise<boolean> = Promise.resolve(true);
        act(() => { first = setCoachIntensity('u1', 'roast', 'chat'); });
        act(() => { queued = setCoachIntensity('u1', 'balanced', 'chat'); });
        await act(async () => { w1.fail(); await flush(); });

        expect(await first).toBe(false);
        expect(await queued).toBe(false);
        expect(writtenLevels()).toEqual(['roast']); // the queued pick is dropped, not retried
        expect(view.result.current.level).toBe('gentle');
        expect(view.result.current.saving).toBeNull();
        expect(alertSpy).toHaveBeenCalledTimes(1);
        expect(alertSpy).toHaveBeenCalledWith(COACH_STYLE_SAVE_ERROR);
        expect(track).not.toHaveBeenCalled();
    });

    it('a failed follow-up write rolls back to the last level that WAS stored, not the original', async () => {
        const view = await mountStored('balanced');
        const w1 = heldWrite();
        const w2 = heldWrite();

        let first: Promise<boolean> = Promise.resolve(false);
        let second: Promise<boolean> = Promise.resolve(true);
        act(() => { first = setCoachIntensity('u1', 'gentle', 'chat'); });
        act(() => { second = setCoachIntensity('u1', 'roast', 'chat'); });
        await act(async () => { w1.ok(); await flush(); });
        await act(async () => { w2.fail(); await flush(); });

        expect(await first).toBe(true); // gentle did land
        expect(await second).toBe(false);
        expect(view.result.current.level).toBe('gentle'); // the DB holds gentle
        expect(view.result.current.loaded).toBe(true);
        expect(view.result.current.saving).toBeNull();
        expect(alertSpy).toHaveBeenCalledTimes(1);
        expect(track).toHaveBeenCalledTimes(1);
        expect(track).toHaveBeenCalledWith('coach_style_set', { level: 'gentle', source: 'chat' });
    });

    it('a write that throws is a failed write, and the next pick still works', async () => {
        const view = await mountStored('balanced');
        mockUpdateEq.mockRejectedValueOnce(new Error('offline'));
        let ok = true;
        await act(async () => { ok = await setCoachIntensity('u1', 'roast', 'chat'); });
        expect(ok).toBe(false);
        expect(view.result.current.level).toBe('balanced');
        expect(view.result.current.saving).toBeNull();
        expect(alertSpy).toHaveBeenCalledTimes(1);

        mockUpdateEq.mockResolvedValueOnce({ error: null });
        await act(async () => { ok = await setCoachIntensity('u1', 'roast', 'chat'); });
        expect(ok).toBe(true);
        expect(view.result.current.level).toBe('roast');
    });

    it('sign-out with a pick queued: no follow-up write, no event, no alert, and both calls settle false', async () => {
        const view = await mountStored('balanced');
        const w1 = heldWrite();

        let first: Promise<boolean> = Promise.resolve(true);
        let queued: Promise<boolean> = Promise.resolve(true);
        act(() => { first = setCoachIntensity('u1', 'gentle', 'chat'); });
        act(() => { queued = setCoachIntensity('u1', 'roast', 'chat'); });

        act(() => { resetCoachIntensityStore(); }); // sign-out
        expect(await first).toBe(false);
        expect(await queued).toBe(false);
        expect(view.result.current).toMatchObject({ level: 'balanced', loaded: false, saving: null });

        await act(async () => { w1.ok(); await flush(); }); // the in-flight write lands after sign-out
        expect(writtenLevels()).toEqual(['gentle']); // the queued 'roast' is never written
        expect(track).not.toHaveBeenCalled();
        expect(alertSpy).not.toHaveBeenCalled();
        expect(view.result.current).toMatchObject({ level: 'balanced', loaded: false, saving: null });
    });

    it('a write from before sign-out cannot land in the next session of the same user, which can pick at once', async () => {
        await mountStored('balanced');
        const w1 = heldWrite();
        act(() => { void setCoachIntensity('u1', 'roast', 'chat'); });
        act(() => { void setCoachIntensity('u1', 'gentle', 'chat'); });
        act(() => { resetCoachIntensityStore(); });

        // Same user signs back in and reads the DB while the old write is still out.
        mockSelectMaybeSingle.mockResolvedValueOnce({ data: { coach_intensity: 'balanced' }, error: null });
        const view = mount('u1');
        await waitFor(() => expect(view.result.current.loaded).toBe(true));

        // ...and a pick in the new session is not stuck behind the dead one.
        mockUpdateEq.mockResolvedValueOnce({ error: null });
        let ok = false;
        await act(async () => { ok = await setCoachIntensity('u1', 'roast', 'settings'); });
        expect(ok).toBe(true);
        expect(view.result.current.level).toBe('roast');

        await act(async () => { w1.ok(); await flush(); });
        expect(writtenLevels()).toEqual(['roast', 'roast']); // old 'roast' + the new session's, no 'gentle' follow-up
        expect(view.result.current.level).toBe('roast');
        expect(track).toHaveBeenCalledTimes(1); // only the live session's write is an event
        expect(track).toHaveBeenCalledWith('coach_style_set', { level: 'roast', source: 'settings' });
    });
});

describe('loadCoachIntensity', () => {
    it('reads coach_intensity once per user and normalises an unknown value to balanced', async () => {
        mockSelectMaybeSingle.mockResolvedValueOnce({ data: { coach_intensity: 'shouty' }, error: null });
        const view = mount('u1');
        await waitFor(() => expect(view.result.current.loaded).toBe(true));
        expect(mockSelect).toHaveBeenCalledWith('coach_intensity');
        expect(view.result.current.level).toBe('balanced');

        await loadCoachIntensity('u1');
        expect(mockSelectMaybeSingle).toHaveBeenCalledTimes(1);
    });

    it('loads the stored value for the signed-in user only', async () => {
        mockSelectMaybeSingle.mockResolvedValueOnce({ data: { coach_intensity: 'roast' }, error: null });
        const view = mount('u2');
        await waitFor(() => expect(view.result.current.level).toBe('roast'));
        const other = mount('someone-else');
        expect(other.result.current.level).toBe('balanced');
        expect(other.result.current.loaded).toBe(false);
    });

    it('does not let a read that started before a pick overwrite the pick', async () => {
        let resolveSelect: (v: { data: { coach_intensity: string } | null; error: null }) => void = () => {};
        mockSelectMaybeSingle.mockReturnValueOnce(new Promise((r) => { resolveSelect = r; }));
        const load = loadCoachIntensity('u1');

        mockUpdateEq.mockResolvedValueOnce({ error: null });
        await setCoachIntensity('u1', 'roast', 'chat');

        resolveSelect({ data: { coach_intensity: 'balanced' }, error: null }); // the stale pre-write value
        await load;

        const view = mount('u1');
        expect(view.result.current.level).toBe('roast');
        expect(view.result.current.loaded).toBe(true); // the write's success marks it known
    });

    it('a failed read leaves it not loaded so the next mount retries', async () => {
        mockSelectMaybeSingle.mockResolvedValueOnce({ data: null, error: { message: 'offline' } });
        const first = mount('u1');
        await waitFor(() => expect(mockSelectMaybeSingle).toHaveBeenCalledTimes(1));
        expect(first.result.current.loaded).toBe(false);
        first.unmount();

        mockSelectMaybeSingle.mockResolvedValueOnce({ data: { coach_intensity: 'gentle' }, error: null });
        const second = mount('u1');
        await waitFor(() => expect(second.result.current.level).toBe('gentle'));
        expect(mockSelectMaybeSingle).toHaveBeenCalledTimes(2);
    });
});

describe('useCoachIntensity', () => {
    it('does nothing and hands back the default while signed out', () => {
        const view = mount(null);
        expect(view.result.current).toMatchObject({ level: 'balanced', loaded: false, saving: null });
        expect(mockFrom).not.toHaveBeenCalled();
    });

    it('keys its load on the user id, so a new user object for the same id does not refetch', async () => {
        mockSelectMaybeSingle.mockResolvedValueOnce({ data: { coach_intensity: 'gentle' }, error: null });
        const view = mount('u1');
        await waitFor(() => expect(view.result.current.loaded).toBe(true));
        view.rerender({ id: 'u1' });
        view.rerender({ id: 'u1' });
        expect(mockSelectMaybeSingle).toHaveBeenCalledTimes(1);
    });

    it('resets on sign-out: the next account never inherits the previous style', async () => {
        mockSelectMaybeSingle.mockResolvedValueOnce({ data: { coach_intensity: 'roast' }, error: null });
        const view = mount('u1');
        await waitFor(() => expect(view.result.current.level).toBe('roast'));

        act(() => { resetCoachIntensityStore(); });
        expect(view.result.current).toMatchObject({ level: 'balanced', loaded: false, saving: null });
    });
});

// `coach_style_set.source` values are the ones PostHog already filters on: the
// dashboard card 'prompt', the Profile row 'settings' (NOT 'profile'), the Solon
// chat segments 'chat'. Pinned at the call sites, which are not rendered here.
describe('coach_style_set source at each call site', () => {
    const read = (...parts: string[]) => readFileSync(join(__dirname, '..', ...parts), 'utf8');

    it('reports prompt, settings and chat, never profile', () => {
        expect(read('app', '(tabs)', 'index.tsx')).toContain("setCoachLevel(level, 'prompt')");
        expect(read('app', '(tabs)', 'profile.tsx')).toContain("setCoachLevel(level, 'settings')");
        expect(read('app', 'assistant', '[id].tsx')).toContain("setCoachLevel(level, 'chat')");
        expect(read('app', '(tabs)', 'profile.tsx')).not.toMatch(/setCoachLevel\([^)]*'profile'/);
    });

    it("the Profile row names the stored value from the four-value label map: legacy 'direct' reads Direct", () => {
        const profile = read('app', '(tabs)', 'profile.tsx');
        expect(profile).toContain('translateUiString(COACH_INTENSITY_LABEL[coachLevel])');
        expect(COACH_INTENSITY_LABEL.direct).toBe('Direct');
        expect(COACH_INTENSITY_LABEL.roast).toBe('Roast me');
        // The card and the chat segments are handed the STORED value, so a legacy
        // 'direct' ticks nothing there (pinned in coachStylePrompt / solonCharacterPicker tests).
        expect(profile).toMatch(/<CoachStylePrompt[\s\S]*?value=\{coachLevel\}/);
        expect(read('app', 'assistant', '[id].tsx')).toContain('style={coachLevel}');
        expect(read('app', '(tabs)', 'index.tsx')).toMatch(/<CoachStylePrompt[\s\S]*?value=\{coachLevel\}/);
    });

    it("shows the 🔥 on Solon's header chip for 'roast' only, never for the legacy 'direct'", () => {
        const chat = read('app', 'assistant', '[id].tsx');
        expect(chat).toContain("coachLevel === 'roast'");
        expect(chat).toContain('COACH_INTENSITY_META.roast.emoji');
        expect(chat).not.toMatch(/coachLevel === 'direct'/);
        expect(chat).not.toContain('COACH_INTENSITY_META.direct');
    });

    it("no UI surface writes or ticks 'direct': every write path takes the three choices", () => {
        for (const file of [
            ['app', '(tabs)', 'index.tsx'],
            ['app', '(tabs)', 'profile.tsx'],
            ['app', 'assistant', '[id].tsx'],
            ['components', 'CoachStylePrompt.tsx'],
            ['components', 'SolonCharacterPicker.tsx'],
        ]) {
            const src = read(...file);
            expect(src).not.toMatch(/setCoachLevel\(\s*'direct'/);
            expect(src).not.toMatch(/onChoose\(\s*'direct'/);
            expect(src).not.toMatch(/onStyleChange\(\s*'direct'/);
            expect(src).not.toContain('COACH_INTENSITY_META.direct');
        }
    });
});
