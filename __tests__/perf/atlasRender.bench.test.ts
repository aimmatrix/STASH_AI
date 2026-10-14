// Skipped unless ATLAS_BENCH=1. Run:
//   ATLAS_BENCH=1 npx jest __tests__/perf/atlasRender.bench.test.ts --silent=false
// Measures the per-row pure work done in renderMessageBody (safeParseGeminiResponse
// + scrubAtlasReply x3; both are memoised by string inside geminiWrapper) for N synthetic replies across 20 simulated re-renders.
// Synthetic data only. NOTE: geminiWrapper already memoises both functions by
// string (clear-at-500), so "uncached" feeds a fresh unique string each render
// (guaranteed miss) and "cached" feeds the same string (the real re-render case).
import { clearGeminiParseCaches, safeParseGeminiResponse, scrubAtlasReply } from '../../lib/api/geminiWrapper';

const run = process.env.ATLAS_BENCH === '1' ? describe : describe.skip;
const N = 200, RENDERS = 20;

function reply(i: number, salt = ''): string {
    const body = `Synthetic reply ${i}${salt}. You have about £${(100 + i * 3.17).toFixed(2)} left this week; `
        + 'groceries are 18% above your usual pace, so consider trimming one takeaway. '.repeat(1 + (i % 4));
    if (i % 3 === 0) return body; // plain text
    return JSON.stringify({
        type: 'chat', text_reply: body, simulation_data: null,
        action_proposal: i % 5 === 0 ? { type: 'create_budget', label: 'Set a cap', amount: 120 } : null,
    });
}
const pct = (a: number[], p: number) => { const s = [...a].sort((x, y) => x - y); return s[Math.min(s.length - 1, Math.floor(p * s.length))]; };
const rowWork = (c: string, cached: boolean) => {
    if (cached) { const p = safeParseGeminiResponse(c); scrubAtlasReply(p.text_reply || c); scrubAtlasReply(p.text_reply || c); scrubAtlasReply(p.text_reply || c); }
    else { const p = safeParseGeminiResponse(c); scrubAtlasReply(p.text_reply || c); scrubAtlasReply(p.text_reply || c); scrubAtlasReply(p.text_reply || c); }
};

run('atlas render bench', () => {
    it('reports per-render cost', () => {
        const base = Array.from({ length: N }, (_, i) => reply(i));
        const measure = (mode: 'uncached' | 'cached') => {
            clearGeminiParseCaches();
            const times: number[] = [];
            for (let r = 0; r < RENDERS; r++) {
                const msgs = mode === 'uncached' ? base.map((_, i) => reply(i, ` [r${r}-${Math.random()}]`)) : base;
                const t0 = process.hrtime.bigint();
                for (const m of msgs) rowWork(m, mode === 'cached');
                times.push(Number(process.hrtime.bigint() - t0) / 1e6);
            }
            return times;
        };
        measure('cached'); measure('uncached'); // warm JIT
        const u = measure('uncached'), c = measure('cached');
        const steady = c.slice(1);
        // eslint-disable-next-line no-console
        console.log(`atlas-bench node=${process.version} N=${N} renders=${RENDERS}\n`
            + `uncached per-render ms (n=${u.length}): p50=${pct(u, .5).toFixed(2)} p95=${pct(u, .95).toFixed(2)}\n`
            + `cached   per-render ms all (n=${c.length}): p50=${pct(c, .5).toFixed(2)} p95=${pct(c, .95).toFixed(2)} first(cold)=${c[0].toFixed(2)}\n`
            + `cached   steady re-renders (n=${steady.length}): p50=${pct(steady, .5).toFixed(3)} p95=${pct(steady, .95).toFixed(3)}`);
        expect(steady.length).toBe(RENDERS - 1);
    });
});
