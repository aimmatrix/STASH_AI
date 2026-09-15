/**
 * hooks/useSolonCharacter store — optimistic write with rollback, the awaited
 * write contract the roast flow relies on, and the enum guards.
 */

const mockUpdateEq = jest.fn();
const mockUpdate = jest.fn(() => ({ eq: mockUpdateEq }));
const mockSelectMaybeSingle = jest.fn();
const mockFrom = jest.fn((_table: string) => ({
    select: jest.fn(() => ({ eq: jest.fn(() => ({ maybeSingle: mockSelectMaybeSingle })) })),
    update: mockUpdate,
}));

jest.mock('@/lib/supabase', () => ({ supabase: { from: (table: string) => mockFrom(table) } }));
jest.mock('@/lib/analytics', () => ({ Analytics: { solonCharacterSet: jest.fn() } }));

import { Analytics } from '@/lib/analytics';
import {
    currentSolonCharacter,
    loadSolonCharacter,
    resetSolonCharacterStore,
    setSolonCharacter,
} from '@/hooks/useSolonCharacter';
import {
    DEFAULT_SOLON_CHARACTER,
    SOLON_CHARACTER_META,
    SOLON_CHARACTER_ORDER,
    SOLON_CHARACTER_UI_STRINGS,
    isSolonCharacter,
    normalizeSolonCharacter,
} from '@/lib/solonCharacter';

beforeEach(() => {
    resetSolonCharacterStore();
    jest.clearAllMocks();
});

describe('lib/solonCharacter', () => {
    it('normalises unknown values to plain Solon and keeps the server enum', () => {
        expect(normalizeSolonCharacter(undefined)).toBe(DEFAULT_SOLON_CHARACTER);
        expect(normalizeSolonCharacter('AFRICAN_MUM')).toBe('solon');
        expect(normalizeSolonCharacter('posh_banker')).toBe('posh_banker');
        expect(SOLON_CHARACTER_ORDER).toEqual(['solon', 'african_mum', 'desi_aunty', 'posh_banker', 'gen_z_bestie', 'wise_shifu', 'hype_man']);
        for (const id of SOLON_CHARACTER_ORDER) expect(isSolonCharacter(id)).toBe(true);
    });

    it('every character has a name, emoji, tagline and sample, all pinned for i18n', () => {
        for (const id of SOLON_CHARACTER_ORDER) {
            const m = SOLON_CHARACTER_META[id];
            expect(m.name.length).toBeGreaterThan(0);
            expect(m.emoji.length).toBeGreaterThan(0);
            expect(SOLON_CHARACTER_UI_STRINGS).toContain(m.name);
            expect(SOLON_CHARACTER_UI_STRINGS).toContain(m.tagline);
            expect(SOLON_CHARACTER_UI_STRINGS).toContain(m.sample);
        }
    });
});

describe('setSolonCharacter', () => {
    it('writes the column, resolves after the write, and tracks the source', async () => {
        mockUpdateEq.mockResolvedValueOnce({ error: null });
        const ok = await setSolonCharacter('u1', 'hype_man', 'roast');
        expect(ok).toBe(true);
        expect(mockFrom).toHaveBeenCalledWith('profiles');
        expect(mockUpdate).toHaveBeenCalledWith({ solon_character: 'hype_man' });
        expect(mockUpdateEq).toHaveBeenCalledWith('id', 'u1');
        expect(currentSolonCharacter()).toBe('hype_man');
        expect(Analytics.solonCharacterSet).toHaveBeenCalledWith({ character: 'hype_man', source: 'roast' });
    });

    it('rolls back to the previous value when the write fails and never throws', async () => {
        mockUpdateEq.mockResolvedValueOnce({ error: null });
        await setSolonCharacter('u1', 'desi_aunty', 'chat');
        mockUpdateEq.mockResolvedValueOnce({ error: { message: 'permission denied' } });
        const ok = await setSolonCharacter('u1', 'gen_z_bestie', 'profile');
        expect(ok).toBe(false);
        expect(currentSolonCharacter()).toBe('desi_aunty');
        expect(Analytics.solonCharacterSet).toHaveBeenCalledTimes(1);
    });
});

describe('loadSolonCharacter', () => {
    it('does not let a profile read that started before a pick overwrite the pick', async () => {
        let resolveSelect: (v: { data: { solon_character: string } | null; error: null }) => void = () => {};
        mockSelectMaybeSingle.mockReturnValueOnce(new Promise((r) => { resolveSelect = r; }));
        const load = loadSolonCharacter('u1');

        mockUpdateEq.mockResolvedValueOnce({ error: null });
        await setSolonCharacter('u1', 'posh_banker', 'chat');
        expect(currentSolonCharacter('u1')).toBe('posh_banker');

        resolveSelect({ data: { solon_character: 'solon' }, error: null }); // the stale pre-write value
        await load;
        expect(currentSolonCharacter('u1')).toBe('posh_banker');
    });

    it('loads the stored value when nothing was picked in the meantime', async () => {
        mockSelectMaybeSingle.mockResolvedValueOnce({ data: { solon_character: 'desi_aunty' }, error: null });
        await loadSolonCharacter('u2');
        expect(currentSolonCharacter('u2')).toBe('desi_aunty');
        expect(currentSolonCharacter('someone-else')).toBe('solon');
    });
});
