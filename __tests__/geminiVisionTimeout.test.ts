/**
 * Regression: multi-page receipt scans (and the other vision / document
 * actions) 500'd with "scan_receipt_items timed out after 25000ms" because
 * every Gemini call shared the 25s chat budget (2026-09-09/10 prod logs).
 *
 * The edge functions are Deno modules, so this pins the SOURCE the way
 * splitMathServerParity does: the vision budget must exist, sit well above the
 * chat budget but under iOS's 60s inactivity timeout, and every image /
 * document action must actually pass it.
 */
import fs from 'fs';
import path from 'path';

const FN = path.join(__dirname, '..', 'supabase', 'functions');
const read = (...p: string[]) => fs.readFileSync(path.join(FN, ...p), 'utf8');

function constant(src: string, name: string): number {
    const m = src.match(new RegExp(`export const ${name} = ([0-9_]+);`));
    if (!m) throw new Error(`${name} not found`);
    return Number(m[1].replace(/_/g, ''));
}

describe('Gemini vision timeout budget', () => {
    const model = read('_shared', 'geminiModel.ts');
    const chatMs = constant(model, 'GEMINI_CALL_TIMEOUT_MS');
    const visionMs = constant(model, 'GEMINI_VISION_TIMEOUT_MS');

    it('is longer than the chat budget and under the iOS 60s inactivity cutoff', () => {
        expect(visionMs).toBeGreaterThanOrEqual(45_000);
        expect(visionMs).toBeGreaterThan(chatMs);
        expect(visionMs).toBeLessThan(60_000);
    });

    it('generateWithModelFallback honours a numeric budget', () => {
        const call = read('_shared', 'geminiCall.ts');
        expect(call).toMatch(/timeout: boolean \| number = true/);
        expect(call).toMatch(/typeof timeout === 'number' \? timeout : GEMINI_CALL_TIMEOUT_MS/);
        expect(call).toMatch(/withTimeout\(run\(model, controller\.signal\), budgetMs, tel\.action\)/);
    });

    it('every image / document action passes the vision budget', () => {
        const proxy = read('gemini-proxy', 'index.ts');
        for (const action of ['scan_receipt_items', 'scan_transactions']) {
            const start = proxy.indexOf(`case '${action}':`);
            expect(start).toBeGreaterThan(-1);
            const body = proxy.slice(start, proxy.indexOf('\n            case ', start + 10));
            expect(body).toContain('timeout: GEMINI_VISION_TIMEOUT_MS');
        }
        const bank = read('analyze-bank-statement', 'index.ts');
        const start = bank.indexOf('generateWithModelFallback(');
        const body = bank.slice(start, bank.indexOf(');', start));
        expect(body).toContain('GEMINI_VISION_TIMEOUT_MS');
    });
});
