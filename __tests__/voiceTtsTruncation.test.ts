// The chunked-TTS pipeline used to report a reply that stopped MID-SENTENCE as a
// clean success: a non-first chunk failing to synthesize just broke the loop and
// fired onAllEnd, so the call went quiet with no explanation and the screen had
// no way to tell that apart from Solon finishing his sentence. `onTruncated`
// closes that gap. These tests pin the contract app/solon-call.tsx relies on.

import { runChunkedPlayback, type ChunkPlayer } from '../lib/voice/ttsPipeline';

type TruncationCall = { spokenChunks: number; totalChunks: number };

function makeFakePlayer(failPreload: Set<number> = new Set()) {
    const pendingEnds = new Map<number, () => void>();
    const player: ChunkPlayer<{ i: number }> = {
        preload: async (i) => {
            if (failPreload.has(i)) throw new Error(`preload-fail-${i}`);
            return { i };
        },
        play: async () => {},
        waitForEnd: (h) =>
            new Promise<void>((resolve) => {
                pendingEnds.set(h.i, resolve);
            }),
        commit: () => {},
        dispose: async () => {},
    };
    const finish = (i: number) => {
        const r = pendingEnds.get(i);
        if (r) {
            pendingEnds.delete(i);
            r();
        }
    };
    return { player, finish };
}

const tick = () => new Promise((r) => setImmediate(r));
async function flush() {
    for (let i = 0; i < 8; i += 1) await tick();
}

function makeHooks(isCancelled = () => false) {
    const truncations: TruncationCall[] = [];
    let allEnd = 0;
    return {
        truncations,
        counts: {
            get allEnd() {
                return allEnd;
            },
        },
        hooks: {
            isCancelled,
            onAllEnd: () => {
                allEnd += 1;
            },
            onTruncated: (spokenChunks: number, totalChunks: number) => {
                truncations.push({ spokenChunks, totalChunks });
            },
        },
    };
}

describe('runChunkedPlayback — onTruncated', () => {
    it('fires when a LATER chunk fails, reporting what was actually spoken', async () => {
        const { player, finish } = makeFakePlayer(new Set([1]));
        const { truncations, counts, hooks } = makeHooks();

        const done = runChunkedPlayback(['A.', 'B.', 'C.'], player, hooks);
        await flush();
        finish(0);
        await flush();
        await done;

        expect(truncations).toEqual([{ spokenChunks: 1, totalChunks: 3 }]);
        // The utterance still ENDS cleanly — the end-signal must fire or the call
        // would sit in 'speaking' forever.
        expect(counts.allEnd).toBe(1);
    });

    it('reports the correct count when the failure is deeper in the reply', async () => {
        const { player, finish } = makeFakePlayer(new Set([2]));
        const { truncations, hooks } = makeHooks();

        const done = runChunkedPlayback(['A.', 'B.', 'C.', 'D.'], player, hooks);
        await flush();
        finish(0);
        await flush();
        finish(1);
        await flush();
        await done;

        expect(truncations).toEqual([{ spokenChunks: 2, totalChunks: 4 }]);
    });

    it('does NOT fire when every chunk plays', async () => {
        const { player, finish } = makeFakePlayer();
        const { truncations, counts, hooks } = makeHooks();

        const done = runChunkedPlayback(['A.', 'B.'], player, hooks);
        await flush();
        finish(0);
        await flush();
        finish(1);
        await flush();
        await done;

        expect(truncations).toEqual([]);
        expect(counts.allEnd).toBe(1);
    });

    it('does NOT fire on cancellation — the user cut Solon off on purpose', async () => {
        const { player, finish } = makeFakePlayer(new Set([1]));
        let cancelled = false;
        const { truncations, counts, hooks } = makeHooks(() => cancelled);

        const done = runChunkedPlayback(['A.', 'B.', 'C.'], player, hooks);
        await flush();
        cancelled = true;
        finish(0);
        await flush();
        await done;

        expect(truncations).toEqual([]);
        expect(counts.allEnd).toBe(0);
    });

    it('does NOT fire when chunk 0 itself fails (nothing was spoken; it rejects)', async () => {
        const { player } = makeFakePlayer(new Set([0]));
        const { truncations, counts, hooks } = makeHooks();

        await expect(runChunkedPlayback(['A.', 'B.'], player, hooks)).rejects.toThrow('preload-fail-0');

        expect(truncations).toEqual([]);
        expect(counts.allEnd).toBe(0);
    });

    it('is optional — omitting it keeps the old behaviour', async () => {
        const { player, finish } = makeFakePlayer(new Set([1]));
        let allEnd = 0;

        const done = runChunkedPlayback(['A.', 'B.'], player, {
            isCancelled: () => false,
            onAllEnd: () => {
                allEnd += 1;
            },
        });
        await flush();
        finish(0);
        await flush();
        await expect(done).resolves.toBeUndefined();
        expect(allEnd).toBe(1);
    });
});
