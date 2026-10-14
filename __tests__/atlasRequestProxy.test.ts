/**
 * Atlas free-message idempotency, server half: supabase/functions/_shared/atlasRequest.ts
 * (id parsing, message hash, outcome mapping, missing-RPC detection) and source guards on
 * the Atlas quota-consume branch of gemini-proxy/index.ts.
 */
import fs from 'fs';
import path from 'path';
import { webcrypto } from 'crypto';
import {
    atlasOutcomeToHttp,
    hashAtlasMessage,
    isMissingRpcError,
    parseAtlasRequestId,
} from '../supabase/functions/_shared/atlasRequest';

beforeAll(() => {
    if (!(globalThis as { crypto?: { subtle?: unknown } }).crypto?.subtle) {
        Object.defineProperty(globalThis, 'crypto', { value: webcrypto, configurable: true });
    }
});

const ID = '3f2b8c1e-5a4d-4e7b-9c10-0a1b2c3d4e5f';

describe('parseAtlasRequestId', () => {
    it('accepts a uuid string and lowercases it', () => {
        expect(parseAtlasRequestId({ atlas_request_id: ID })).toBe(ID);
        expect(parseAtlasRequestId({ atlas_request_id: ` ${ID.toUpperCase()} ` })).toBe(ID);
    });
    it('returns null (legacy path) for anything else', () => {
        for (const bad of [undefined, null, 5, '', 'abc', ID + 'x', {}, [ID], '3f2b8c1e5a4d4e7b9c100a1b2c3d4e5f']) {
            expect(parseAtlasRequestId({ atlas_request_id: bad })).toBeNull();
        }
        for (const bad of [null, undefined, 'x', [], 7]) expect(parseAtlasRequestId(bad)).toBeNull();
        expect(parseAtlasRequestId({})).toBeNull();
        // The scan id is a different field and never doubles as an Atlas id.
        expect(parseAtlasRequestId({ scan_request_id: ID })).toBeNull();
    });
});

describe('hashAtlasMessage', () => {
    it('is a stable sha256 hex', async () => {
        const h = await hashAtlasMessage('Can I afford a coffee?');
        expect(h).toMatch(/^[0-9a-f]{64}$/);
        expect(await hashAtlasMessage('Can I afford a coffee?')).toBe(h);
    });
    it('ignores spacing differences but not wording', async () => {
        const h = await hashAtlasMessage('Can I afford a coffee?');
        expect(await hashAtlasMessage('  Can I   afford a\ncoffee?  ')).toBe(h);
        expect(await hashAtlasMessage('Can I afford a tea?')).not.toBe(h);
        expect(await hashAtlasMessage('can i afford a coffee?')).not.toBe(h);
    });
    it('hashes a missing message as empty text instead of throwing', async () => {
        expect(await hashAtlasMessage(undefined)).toBe(await hashAtlasMessage(''));
        expect(await hashAtlasMessage(undefined)).toMatch(/^[0-9a-f]{64}$/);
    });
});

describe('atlasOutcomeToHttp', () => {
    it('lets charged, unmetered, replay and exhausted through to the existing quota handling', () => {
        expect(atlasOutcomeToHttp('charged')).toEqual({ kind: 'charged' });
        expect(atlasOutcomeToHttp('unmetered')).toEqual({ kind: 'charged' });
        expect(atlasOutcomeToHttp('replay')).toEqual({ kind: 'replay' });
        expect(atlasOutcomeToHttp('exhausted')).toEqual({ kind: 'exhausted' });
    });
    it('conflict and expired are 409s the app recovers from with a fresh id', () => {
        expect(atlasOutcomeToHttp('conflict')).toEqual({ kind: 'reject', status: 409, body: { error: 'atlas_request_conflict' } });
        expect(atlasOutcomeToHttp('expired')).toEqual({ kind: 'reject', status: 409, body: { error: 'atlas_request_expired' } });
    });
    it('denied and unknown outcomes fail CLOSED (503, the same body the legacy consume failure uses)', () => {
        for (const o of ['denied', 'weird', '', null, undefined, 3]) {
            const d = atlasOutcomeToHttp(o);
            expect(d).toMatchObject({ kind: 'reject', status: 503 });
            expect(d.kind === 'reject' && d.body.error).toBe('quota_check_unavailable');
        }
    });
});

describe('isMissingRpcError', () => {
    it('recognises a function that is not deployed yet', () => {
        expect(isMissingRpcError({ code: 'PGRST202', message: 'x' })).toBe(true);
        expect(isMissingRpcError({ code: '42883', message: 'function does not exist' })).toBe(true);
        expect(isMissingRpcError({ message: 'Could not find the function public.consume_atlas_message_request in the schema cache' })).toBe(true);
    });
    it('does not treat a real failure as "missing"', () => {
        expect(isMissingRpcError({ code: '57014', message: 'canceling statement due to statement timeout' })).toBe(false);
        expect(isMissingRpcError({ code: '42501', message: 'permission denied for function consume_atlas_message_request' })).toBe(false);
        expect(isMissingRpcError(null)).toBe(false);
        expect(isMissingRpcError(undefined)).toBe(false);
    });
});

describe('gemini-proxy Atlas quota branch (source guards)', () => {
    const source = fs.readFileSync(path.join(process.cwd(), 'supabase/functions/gemini-proxy/index.ts'), 'utf8');
    const start = source.indexOf('} else if (CAPPED_ATLAS_ACTIONS.has(action)) {');
    const end = source.indexOf('} else if (FREE_METERED_ACTIONS[action] !== undefined) {', start);
    const branch = source.slice(start, end);

    it('finds the branch', () => {
        expect(start).toBeGreaterThan(-1);
        expect(end).toBeGreaterThan(start);
    });

    it('imports the shared helpers', () => {
        expect(source).toContain("from '../_shared/atlasRequest.ts'");
    });

    it('only atlas_chat takes the request path; group_chat / find_money stay legacy', () => {
        expect(branch).toContain("action === 'atlas_chat' ? parseAtlasRequestId(payload) : null");
    });

    it('hashes the user message and calls the request RPC with it', () => {
        expect(branch).toContain(".rpc('consume_atlas_message_request'");
        expect(branch).toContain('p_request_id: atlasRequestId');
        expect(branch).toContain('p_payload_hash: await hashAtlasMessage(payload?.userMessage)');
    });

    it('keeps the legacy consume for an absent/invalid id and for a missing function', () => {
        expect(branch).toContain(".rpc('consume_atlas_message', { p_user_id: authContext.user.id })");
        expect(branch).toContain('if (!atlasRequestId) {');
        expect(branch).toMatch(/isMissingRpcError\(requested\.error\)[\s\S]*atlasRequestId = null;/);
    });

    it('rejects conflict / expired / unknown outcomes before any model work, and still fails closed on an RPC error', () => {
        expect(branch).toMatch(/atlasOutcomeToHttp\(requestRow\?\.outcome\)[\s\S]*decision\.kind === 'reject'\) return json\(decision\.body, decision\.status, req\)/);
        expect(branch).toContain("error: 'quota_check_unavailable'");
        expect(branch).toContain('}, 503, req);');
    });

    it('never arms a refund on a replay (the first attempt owns the charge)', () => {
        expect(branch).toContain('atlasReplay = decision.kind === \'replay\'');
        expect(branch).toMatch(/quota\.allowed !== false && !atlasReplay &&/);
    });

    it('refunds through the request row when an id was used, otherwise the legacy refund, once', () => {
        expect(branch).toContain(".rpc('refund_atlas_message_request'");
        expect(branch).toContain(".rpc('refund_atlas_message', { p_user_id: authContext.user.id })");
        expect(branch).toContain('if (refunded) return;');
        expect(branch).toContain('refunded = true;');
    });

    it('an exhausted quota is still the existing 429 atlas_quota_exceeded', () => {
        expect(branch).toContain("error: 'atlas_quota_exceeded'");
        expect(branch).toContain('}, 429, req);');
        expect(branch).toContain('quota && quota.allowed === false');
    });

    it('the Solon voice gate runs first, so a voice call never reaches the request path', () => {
        expect(source.indexOf('if (isSolonVoiceCall) {')).toBeGreaterThan(-1);
        expect(source.indexOf('if (isSolonVoiceCall) {')).toBeLessThan(start);
    });
});
