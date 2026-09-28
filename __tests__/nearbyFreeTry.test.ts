import {
    classifyFreeTryConsume,
    classifyFreeTryLoopBound,
    NEARBY_FREE_TRY_ACTION,
    NEARBY_FREE_TRY_LOOP_WINDOW,
    nearbyFreeTryRefusal,
    resolveNearbyFreeTry,
    settleNearbyFreeTry,
} from '../supabase/functions/_shared/nearbyFreeTry';

describe('resolveNearbyFreeTry (peek, never consumes)', () => {
    it('keeps Pro exactly as before: tool on, no free try involved', () => {
        expect(resolveNearbyFreeTry({ isPro: true, peekUsed: 5, peekError: true }))
            .toEqual({ mode: 'on', freeTry: false, spent: false });
    });

    it('opens the tool for a free user with no ledger row', () => {
        expect(resolveNearbyFreeTry({ isPro: false, peekUsed: null, peekError: false }))
            .toEqual({ mode: 'on', freeTry: true, spent: false });
        expect(resolveNearbyFreeTry({ isPro: false, peekUsed: undefined, peekError: false }))
            .toEqual({ mode: 'on', freeTry: true, spent: false });
    });

    it('opens the tool for a row that was refunded back to 0', () => {
        expect(resolveNearbyFreeTry({ isPro: false, peekUsed: 0, peekError: false }))
            .toEqual({ mode: 'on', freeTry: true, spent: false });
    });

    it('upsells a spent try and reports it spent', () => {
        expect(resolveNearbyFreeTry({ isPro: false, peekUsed: 1, peekError: false }))
            .toEqual({ mode: 'upsell', freeTry: false, spent: true });
        expect(resolveNearbyFreeTry({ isPro: false, peekUsed: 3, peekError: false }))
            .toEqual({ mode: 'upsell', freeTry: false, spent: true });
    });

    it('fails closed on a failed or unreadable peek (no free Places call on a plumbing miss)', () => {
        expect(resolveNearbyFreeTry({ isPro: false, peekUsed: null, peekError: true }))
            .toEqual({ mode: 'upsell', freeTry: false, spent: false });
        for (const junk of ['0', NaN, Infinity, {}, true]) {
            expect(resolveNearbyFreeTry({ isPro: false, peekUsed: junk, peekError: false }))
                .toEqual({ mode: 'upsell', freeTry: false, spent: false });
        }
    });
});

describe('classifyFreeTryConsume', () => {
    it('allows only an explicit allowed:true row', () => {
        expect(classifyFreeTryConsume({ error: null, data: [{ allowed: true, used_count: 1, cap_count: 1 }] })).toBe('allowed');
        expect(classifyFreeTryConsume({ error: null, data: { allowed: true } })).toBe('allowed');
    });

    it('treats allowed:false (spent, bad input, missing profile) as spent', () => {
        expect(classifyFreeTryConsume({ error: null, data: [{ allowed: false, used_count: 1, cap_count: 1 }] })).toBe('spent');
        expect(classifyFreeTryConsume({ error: null, data: [{ allowed: 'true' }] })).toBe('spent');
    });

    it('treats an RPC error or a missing row as unavailable', () => {
        expect(classifyFreeTryConsume({ error: { message: 'boom' }, data: [{ allowed: true }] })).toBe('unavailable');
        expect(classifyFreeTryConsume({ error: null, data: [] })).toBe('unavailable');
        expect(classifyFreeTryConsume({ error: null, data: null })).toBe('unavailable');
    });
});

describe('classifyFreeTryLoopBound', () => {
    it('passes under the limit, keeps the try spent over it, and hands it back when the limiter is down', () => {
        expect(classifyFreeTryLoopBound(null)).toBe('ok');
        expect(classifyFreeTryLoopBound(429)).toBe('spent');
        expect(classifyFreeTryLoopBound(503)).toBe('unavailable');
    });

    it('is a per-user monthly bucket of its own', () => {
        expect(NEARBY_FREE_TRY_LOOP_WINDOW).toEqual({ bucket: 'ai:nearby:free:month', limit: 3, windowSecs: 30 * 24 * 3600 });
        expect(NEARBY_FREE_TRY_ACTION).toBe('nearby_free_lifetime');
    });
});

describe('nearbyFreeTryRefusal', () => {
    it('mirrors the Places failure payload when the ledger is unavailable', () => {
        const r = nearbyFreeTryRefusal('unavailable');
        expect(r.replyMode).toBe('on');
        expect(r.payload.error).toBe('places_search_unavailable');
        expect(r.payload.note).toMatch(/Do NOT invent venues/);
    });

    it('turns the reply into the upsell when the try is spent', () => {
        const r = nearbyFreeTryRefusal('spent');
        expect(r.replyMode).toBe('upsell');
        expect(r.payload.error).toBe('pro_required');
        expect(r.payload.note).toMatch(/Stash Pro/);
        expect(r.payload.note).toMatch(/Do NOT invent venues/);
    });
});

describe('settleNearbyFreeTry', () => {
    it('keeps a held try when a venues card ships, and reports it spent', () => {
        expect(settleNearbyFreeTry('held', true)).toEqual({ refund: false, reportSpent: true });
    });

    it('hands a held try back when every search failed or matched nothing', () => {
        expect(settleNearbyFreeTry('held', false)).toEqual({ refund: true, reportSpent: false });
    });

    it('reports an already-spent try without refunding it, whatever was shown', () => {
        expect(settleNearbyFreeTry('spent', false)).toEqual({ refund: false, reportSpent: true });
        expect(settleNearbyFreeTry('spent', true)).toEqual({ refund: false, reportSpent: true });
    });

    it('leaves the response untouched when no free try was involved (Pro, old clients)', () => {
        expect(settleNearbyFreeTry(null, true)).toEqual({ refund: false, reportSpent: false });
        expect(settleNearbyFreeTry(null, false)).toEqual({ refund: false, reportSpent: false });
    });
});

describe('gemini-proxy wiring guards (review 2026-09-28)', () => {
    // eslint-disable-next-line @typescript-eslint/no-require-imports
    const fs = require('fs') as typeof import('fs');
    // eslint-disable-next-line @typescript-eslint/no-require-imports
    const path = require('path') as typeof import('path');
    const src = fs.readFileSync(path.join(__dirname, '../supabase/functions/gemini-proxy/index.ts'), 'utf8');

    it('never gives an anonymous session the free try (checked before the peek)', () => {
        const anon = src.indexOf("authContext.user.is_anonymous === true");
        const peek = src.indexOf(".eq('action', NEARBY_FREE_TRY_ACTION)");
        expect(anon).toBeGreaterThan(-1);
        expect(peek).toBeGreaterThan(anon);
    });

    it('caps free tries per hashed IP after the consume and refunds when over', () => {
        const consume = src.indexOf(".rpc('consume_free_try'");
        const ip = src.indexOf('`nearby-ip:${await hashIpForRateLimit(');
        const loop = src.indexOf('[NEARBY_FREE_TRY_LOOP_WINDOW]');
        expect(consume).toBeGreaterThan(-1);
        expect(ip).toBeGreaterThan(consume);
        expect(loop).toBeGreaterThan(ip);
        expect(src.slice(ip, loop)).toMatch(/if \(ipLimited\) \{\s*await refund\(\);\s*return 'unavailable';/);
    });
});
