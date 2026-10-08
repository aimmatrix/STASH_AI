/**
 * hooks/useSolonSwearingSwitch: "Let Solon swear" as the user sees it.
 *
 * gemini-proxy only swears while the stored style is Roast me, so the switch
 * must (a) read ON only when Solon will actually swear, (b) pick Roast me
 * itself when turned on from Gentle / Balanced, and (c) never leave the
 * confirmation stored if the style write failed.
 */
import { Alert } from 'react-native';
import { act, renderHook } from '@testing-library/react-native';

type Row = { coach_intensity: string; solon_swearing_confirmed_at: string | null };

let row: Row;
/** Every write, in order, as the column it touched. */
let writes: string[];
/** The next write to this column fails. */
let failColumn: string | null;

const mockFrom = jest.fn((_table: string) => ({
    select: (col: string) => ({
        eq: () => ({
            maybeSingle: async () => ({ data: { [col]: row[col as keyof Row] }, error: null }),
        }),
    }),
    update: (patch: Partial<Row>) => ({
        eq: async () => {
            const col = Object.keys(patch)[0];
            writes.push(col);
            if (failColumn === col) {
                failColumn = null;
                return { error: { message: 'boom' } };
            }
            row = { ...row, ...patch };
            return { error: null };
        },
    }),
}));

jest.mock('@/lib/supabase', () => ({ supabase: { from: (table: string) => mockFrom(table) } }));
jest.mock('@/lib/analytics', () => ({ track: jest.fn() }));
jest.mock('@/lib/i18n/translationStore', () => ({
    getActiveTranslationLanguage: () => 'en',
    subscribeActiveLanguage: () => () => undefined,
    translateUiString: (value: string) => value,
}));

import { loadCoachIntensity, resetCoachIntensityStore, useCoachIntensity } from '@/hooks/useCoachIntensity';
import { loadSolonSwearing, resetSolonSwearingStore } from '@/hooks/useSolonSwearing';
import { useSolonSwearingSwitch } from '@/hooks/useSolonSwearingSwitch';

const CONFIRMED = '2026-10-06T18:00:00.000Z';
let alertSpy: jest.SpyInstance;

beforeEach(() => {
    resetCoachIntensityStore();
    resetSolonSwearingStore();
    jest.clearAllMocks();
    writes = [];
    failColumn = null;
    alertSpy = jest.spyOn(Alert, 'alert').mockImplementation(() => undefined);
});

afterEach(() => {
    alertSpy.mockRestore();
});

/** Load both stores the way a signed-in app has by the time a screen mounts, then mount the switch. */
async function mount(initial: Row) {
    // Fresh stores per mount: each caches its read per user.
    resetCoachIntensityStore();
    resetSolonSwearingStore();
    row = { ...initial };
    await loadCoachIntensity('u1');
    await loadSolonSwearing('u1');
    return renderHook(() => ({
        sw: useSolonSwearingSwitch('u1', 'settings'),
        style: useCoachIntensity('u1'),
    }));
}

describe('what the switch shows', () => {
    it('is on only when confirmed AND on Roast me', async () => {
        expect((await mount({ coach_intensity: 'roast', solon_swearing_confirmed_at: CONFIRMED })).result.current.sw.on).toBe(true);
        expect((await mount({ coach_intensity: 'roast', solon_swearing_confirmed_at: null })).result.current.sw.on).toBe(false);
    });

    it.each(['gentle', 'balanced', 'direct'])('is off on %s even with a stored confirmation (the server would not swear)', async (style) => {
        const view = await mount({ coach_intensity: style, solon_swearing_confirmed_at: CONFIRMED });
        expect(view.result.current.sw.on).toBe(false);
    });

    it('goes off on Gentle and back on at Roast me without asking again', async () => {
        const view = await mount({ coach_intensity: 'roast', solon_swearing_confirmed_at: CONFIRMED });
        expect(view.result.current.sw.on).toBe(true);

        await act(async () => { await view.result.current.style.setLevel('gentle', 'chat'); });
        expect(view.result.current.sw.on).toBe(false);

        await act(async () => { await view.result.current.style.setLevel('roast', 'chat'); });
        expect(view.result.current.sw.on).toBe(true);
        // Only the two style writes: the confirmation was never touched.
        expect(writes).toEqual(['coach_intensity', 'coach_intensity']);
    });
});

describe('turning it on', () => {
    it('from Balanced picks Roast me first, then stores the 18+ confirmation', async () => {
        const view = await mount({ coach_intensity: 'balanced', solon_swearing_confirmed_at: null });
        let ok = false;
        await act(async () => { ok = await view.result.current.sw.setOn(true); });

        expect(ok).toBe(true);
        expect(writes).toEqual(['coach_intensity', 'solon_swearing_confirmed_at']);
        expect(row.coach_intensity).toBe('roast');
        expect(typeof row.solon_swearing_confirmed_at).toBe('string');
        expect(view.result.current.style.level).toBe('roast');
        expect(view.result.current.sw.on).toBe(true);
        expect(view.result.current.sw.saving).toBe(false);
    });

    it('from a legacy stored "direct" also picks Roast me', async () => {
        const view = await mount({ coach_intensity: 'direct', solon_swearing_confirmed_at: null });
        await act(async () => { await view.result.current.sw.setOn(true); });
        expect(row.coach_intensity).toBe('roast');
        expect(view.result.current.sw.on).toBe(true);
    });

    it('already on Roast me writes only the confirmation', async () => {
        const view = await mount({ coach_intensity: 'roast', solon_swearing_confirmed_at: null });
        await act(async () => { await view.result.current.sw.setOn(true); });
        expect(writes).toEqual(['solon_swearing_confirmed_at']);
        expect(view.result.current.sw.on).toBe(true);
    });

    it('if the style write fails, the confirmation is NOT stored and the switch stays off', async () => {
        const view = await mount({ coach_intensity: 'gentle', solon_swearing_confirmed_at: null });
        failColumn = 'coach_intensity';
        let ok = true;
        await act(async () => { ok = await view.result.current.sw.setOn(true); });

        expect(ok).toBe(false);
        expect(writes).toEqual(['coach_intensity']);
        expect(row.solon_swearing_confirmed_at).toBeNull();
        expect(view.result.current.style.level).toBe('gentle');
        expect(view.result.current.sw.on).toBe(false);
        expect(view.result.current.sw.saving).toBe(false);
        expect(alertSpy).toHaveBeenCalledTimes(1);
    });

    it('if the confirmation write fails, the switch is off, the user is told once, and nothing is left saving', async () => {
        const view = await mount({ coach_intensity: 'balanced', solon_swearing_confirmed_at: null });
        failColumn = 'solon_swearing_confirmed_at';
        let ok = true;
        await act(async () => { ok = await view.result.current.sw.setOn(true); });

        expect(ok).toBe(false);
        expect(view.result.current.sw.on).toBe(false);
        expect(view.result.current.sw.saving).toBe(false);
        expect(alertSpy).toHaveBeenCalledTimes(1);
    });
});

describe('turning it off', () => {
    it('clears the confirmation and leaves the style on Roast me', async () => {
        const view = await mount({ coach_intensity: 'roast', solon_swearing_confirmed_at: CONFIRMED });
        let ok = false;
        await act(async () => { ok = await view.result.current.sw.setOn(false); });

        expect(ok).toBe(true);
        expect(writes).toEqual(['solon_swearing_confirmed_at']);
        expect(row.solon_swearing_confirmed_at).toBeNull();
        expect(row.coach_intensity).toBe('roast');
        expect(view.result.current.sw.on).toBe(false);
    });
});
