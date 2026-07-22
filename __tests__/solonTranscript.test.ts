/**
 * __tests__/solonTranscript.test.ts
 *
 * Unit tests for lib/solonTranscript.ts — the persisted Solon call transcript
 * store used by app/solon-transcripts.tsx: prepend order, the 10-entry cap,
 * corrupt-storage tolerance, and shop-check suggestions surviving a
 * save/list round trip.
 */

const mockMemoryStore = new Map<string, string>();

jest.mock('@react-native-async-storage/async-storage', () => ({
    __esModule: true,
    default: {
        getItem: jest.fn(async (k: string) => mockMemoryStore.get(k) ?? null),
        setItem: jest.fn(async (k: string, v: string) => {
            mockMemoryStore.set(k, v);
        }),
        removeItem: jest.fn(async (k: string) => {
            mockMemoryStore.delete(k);
        }),
    },
}));

const mockGetSession = jest.fn();
jest.mock('../lib/supabase', () => ({
    supabase: { auth: { getSession: (...args: unknown[]) => mockGetSession(...args) } },
}));

import {
    appendTranscriptToList,
    listCallTranscripts,
    saveCallTranscript,
    MAX_SAVED_TRANSCRIPTS,
    type SolonCallTranscript,
} from '../lib/solonTranscript';

function makeTranscript(id: string, at: number): SolonCallTranscript {
    return {
        id,
        startedAt: at,
        endedAt: at + 60_000,
        turns: [
            { role: 'user', text: `hello ${id}`, at },
            { role: 'solon', text: `hi back ${id}`, at: at + 1000 },
        ],
    };
}

beforeEach(() => {
    mockMemoryStore.clear();
    mockGetSession.mockReset();
    mockGetSession.mockResolvedValue({ data: { session: { user: { id: 'user-1' } } } });
});

describe('appendTranscriptToList — pure prepend/cap', () => {
    it('prepends newest-first', () => {
        const a = makeTranscript('a', 1);
        const b = makeTranscript('b', 2);
        const list = appendTranscriptToList(appendTranscriptToList([], a), b);
        expect(list.map((t) => t.id)).toEqual(['b', 'a']);
    });

    it(`caps at ${MAX_SAVED_TRANSCRIPTS} entries, dropping the oldest`, () => {
        let list: SolonCallTranscript[] = [];
        for (let i = 0; i < MAX_SAVED_TRANSCRIPTS + 3; i++) {
            list = appendTranscriptToList(list, makeTranscript(`t${i}`, i));
        }
        expect(list).toHaveLength(MAX_SAVED_TRANSCRIPTS);
        // Newest (t12) first, oldest kept is t3 (t0-t2 dropped).
        expect(list[0]!.id).toBe(`t${MAX_SAVED_TRANSCRIPTS + 2}`);
        expect(list[list.length - 1]!.id).toBe('t3');
    });

    it('never mutates the input array', () => {
        const start = [makeTranscript('a', 1)];
        const snapshot = JSON.parse(JSON.stringify(start));
        const out = appendTranscriptToList(start, makeTranscript('b', 2));
        expect(start).toEqual(snapshot);
        expect(out).not.toBe(start);
    });
});

describe('saveCallTranscript / listCallTranscripts', () => {
    it('round-trips a saved transcript, newest first', async () => {
        await saveCallTranscript(makeTranscript('a', 1));
        await saveCallTranscript(makeTranscript('b', 2));
        const list = await listCallTranscripts();
        expect(list.map((t) => t.id)).toEqual(['b', 'a']);
    });

    it('caps saved transcripts on disk', async () => {
        for (let i = 0; i < MAX_SAVED_TRANSCRIPTS + 5; i++) {
            await saveCallTranscript(makeTranscript(`t${i}`, i));
        }
        const list = await listCallTranscripts();
        expect(list).toHaveLength(MAX_SAVED_TRANSCRIPTS);
    });

    it('corrupt JSON in storage degrades to [] rather than throwing', async () => {
        mockMemoryStore.set('@solon_call_transcripts_v1:user-1', '{not valid json');
        await expect(listCallTranscripts()).resolves.toEqual([]);
    });

    it('missing storage key degrades to []', async () => {
        await expect(listCallTranscripts()).resolves.toEqual([]);
    });

    it('shop-check suggestions survive a save/list round trip', async () => {
        const withSuggestions: SolonCallTranscript = {
            id: 'c1',
            startedAt: 1,
            endedAt: 2,
            turns: [
                { role: 'user', text: 'should I get the headphones?', at: 1 },
                {
                    role: 'solon',
                    text: 'Here is what I found.',
                    at: 2,
                    suggestions: [
                        { title: 'Wireless Headphones', price_label: '£49.99', url: 'https://example.com/a', source: 'Example' },
                    ],
                },
            ],
        };
        await saveCallTranscript(withSuggestions);
        const list = await listCallTranscripts();
        expect(list[0]!.turns[1]!.suggestions).toEqual(withSuggestions.turns[1]!.suggestions);
    });

    it('scopes storage by user id — signing out to no session degrades safely, never throws', async () => {
        await saveCallTranscript(makeTranscript('a', 1));
        mockGetSession.mockResolvedValue({ data: { session: null } });
        // A different (or signed-out) session must not see the previous
        // user's transcripts.
        await expect(listCallTranscripts()).resolves.toEqual([]);
    });
});
