/**
 * atlas_chat's strict JSON turn (_shared/atlasReplyRetry.ts): a failed
 * regenerate keeps the usable first reply (review R1), the tool path keeps its
 * own reply when the strict turn fails or has no time to run, and no new call
 * starts once the 25 s budget is too short (review R3).
 */
import { strictReplyWithSalvage, type StrictReplyOptions } from '../supabase/functions/_shared/atlasReplyRetry';

const isJson = (t: string) => {
    try { const p = JSON.parse(t); return !!p && typeof p === 'object' && !Array.isArray(p); } catch { return false; }
};
const GOOD = '{"type":"chat","text_reply":"hi"}';
const PROSE = 'You have 1,500 left today.';

function opts(replies: Array<string | Error>, over: Partial<StrictReplyOptions> = {}) {
    const calls = { n: 0 };
    const o: StrictReplyOptions = {
        strictTurn: async () => {
            const r = replies[calls.n++];
            if (r instanceof Error) throw r;
            return r;
        },
        remainingMs: () => 20_000,
        regenerateHeadroomMs: 6_000,
        minStrictMs: 4_000,
        isJson,
        ...over,
    };
    return { o, calls };
}

it('returns the first JSON reply without regenerating', async () => {
    const { o, calls } = opts([GOOD]);
    await expect(strictReplyWithSalvage(o)).resolves.toEqual({ text: GOOD, source: 'strict' });
    expect(calls.n).toBe(1);
});

it('regenerates a reply that is not JSON once, and takes a JSON regenerate', async () => {
    const { o, calls } = opts([PROSE, GOOD]);
    await expect(strictReplyWithSalvage(o)).resolves.toEqual({ text: GOOD, source: 'regenerated' });
    expect(calls.n).toBe(2);
});

it('keeps the usable first reply when the regenerate throws (R1)', async () => {
    const { o } = opts([PROSE, new Error('gemini timed out after 12000ms')]);
    await expect(strictReplyWithSalvage(o)).resolves.toEqual({ text: PROSE, source: 'strict' });
});

it('does not regenerate without enough budget left', async () => {
    const { o, calls } = opts([PROSE, GOOD], { remainingMs: () => 5_000 });
    await expect(strictReplyWithSalvage(o)).resolves.toEqual({ text: PROSE, source: 'strict' });
    expect(calls.n).toBe(1);
});

it('keeps the tool reply when the strict turn fails (R1, tool path)', async () => {
    const { o } = opts([new Error('503')], { salvage: '```json {"type":"chat"' });
    await expect(strictReplyWithSalvage(o)).resolves.toEqual({ text: '```json {"type":"chat"', source: 'salvage' });
});

it('starts no strict turn once the budget is nearly spent, keeping the tool reply (R3)', async () => {
    const { o, calls } = opts([GOOD], { salvage: PROSE, remainingMs: () => 3_000 });
    await expect(strictReplyWithSalvage(o)).resolves.toEqual({ text: PROSE, source: 'salvage' });
    expect(calls.n).toBe(0);
});

it('rethrows a failed strict turn when there is nothing to fall back on', async () => {
    const { o } = opts([new Error('503')]);
    await expect(strictReplyWithSalvage(o)).rejects.toThrow('503');
});
