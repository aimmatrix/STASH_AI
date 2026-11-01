/**
 * gemini-proxy cannot be imported by jest (Deno), so the memory wiring in
 * `case 'atlas_chat'` is pinned as source text: who is eligible, whose id every
 * read and write carries, what order the pieces run in, and that no memory
 * content reaches a log or ai_calls.meta. The behaviour behind each seam is
 * tested in atlasMemoryServer.test.ts and atlasMemoryMigration.test.ts.
 */
import fs from 'fs';
import path from 'path';

const root = path.join(__dirname, '../supabase/functions');
const proxy = fs.readFileSync(path.join(root, 'gemini-proxy/index.ts'), 'utf8');
const memoryModule = fs.readFileSync(path.join(root, '_shared/atlasMemory.ts'), 'utf8');
const caseStart = proxy.indexOf("case 'atlas_chat': {");
const caseEnd = proxy.indexOf("case 'monthly_audit'");
const atlasCase = proxy.slice(caseStart, caseEnd);
const post = proxy.slice(proxy.indexOf("if (action === 'atlas_chat' && atlasTurnInput) {"));

describe('gemini-proxy memory wiring', () => {
    it('finds the code it is checking', () => {
        expect(caseStart).toBeGreaterThan(0);
        expect(caseEnd).toBeGreaterThan(caseStart);
        expect(post.length).toBeGreaterThan(500);
    });

    it('decides eligibility once, from the action, persona, voice flag, roast flag and the DECLARED caps', () => {
        const calls = atlasCase.match(/isMemoryEligibleTurn\(/g) ?? [];
        expect(calls).toHaveLength(1);
        // One eligibility input, shared by Atlas memory and the Solon read (28 Oct).
        const call = atlasCase.slice(atlasCase.indexOf('const memoryEligibility = {'), atlasCase.indexOf('const memoryEligibility = {') + 400);
        expect(call).toMatch(/action,/);
        expect(call).toMatch(/persona,/);
        expect(call).toMatch(/voiceCall: isSolonVoiceCall/);
        expect(call).toMatch(/roastMode: rawRoastMode === true/);
        expect(call).toMatch(/caps: declaredCaps/);
    });

    it('reads memory only for an eligible turn that sent a well-formed turn ref', () => {
        expect(proxy.match(/loadMemoryContext\(/g)).toHaveLength(1);
        expect(proxy.match(/loadMemoryContextV2\(/g)).toHaveLength(1);
        // Both reads (V2 first, V1 when the V2 schema is absent) sit inside the one gated load.
        const gate = atlasCase.indexOf('= memoryPayload?.turnRef');
        expect(gate).toBeGreaterThan(0);
        expect(atlasCase.slice(Math.max(0, gate - 160), gate)).toMatch(/const memoryLoad\b/);
        expect(atlasCase.indexOf('loadMemoryContextV2(')).toBeGreaterThan(gate);
        expect(atlasCase.indexOf('loadMemoryContext(')).toBeGreaterThan(gate);
        expect(atlasCase).toMatch(/memoryPayload = isMemoryEligibleTurn\(memoryEligibility\) \|\| isSolonMemoryReadTurn\(memoryEligibility\)\s*\? parseMemoryPayload\(payload\) : null/);
        // The write path is Atlas-only: memoryTurn needs atlasDerived.memory, which a Solon turn never has.
        expect(atlasCase).toMatch(/if \(memoryCtx && memoryPayload\?\.turnRef && atlasDerived\.memory\) \{/);
    });

    it('memory is handed to the prompt only through the turn input, and only when it was loaded', () => {
        expect(atlasCase).toMatch(/memory: memoryCtx\s*\?\s*\{\s*state: memoryCtx\.state, rows: memoryCtx\.rows, focusId: memoryCtx\.focusId, todayIso: memoryTodayIso,\s*v2: memoryV2Ctx\s*\?/);
        // Solon and the other actions never mention it.
        const outside = proxy.slice(0, caseStart) + proxy.slice(caseEnd);
        const lines = outside.split('\n').filter((l) => /memoryCtx|memoryV2Ctx|loadMemoryContext(?:V2)?\(|runMemoryCapture|sanitizeMemoryOps(?:V2)?\(|attachMemoryToEnvelope(?:V2)?\(/.test(l));
        // Outside atlas_chat the only mentions are the imports and the post-processing block.
        for (const l of lines) expect(l).toMatch(/import|runMemoryCapture|sanitizeMemoryOps|attachMemoryToEnvelope|memoryCtx|memoryV2Ctx|loadMemoryContext/);
    });

    it('every read and write carries the verified JWT user, never an id from the payload', () => {
        expect(atlasCase).toMatch(/const db = authContext\.serviceClient as unknown as MemoryDb;/);
        expect(atlasCase).toMatch(/loadMemoryContextV2\(db, \{\s*userId: authContext\.user\.id,/);
        expect(atlasCase).toMatch(/loadMemoryContext\(db, \{\s*userId: authContext\.user\.id,/);
        expect(post).toMatch(/runMemoryCapture\(authContext\.serviceClient as unknown as MemoryDb, \{[\s\S]*?userId: authContext\.user\.id,/);
        expect(post).toMatch(/runMemoryCaptureV2\(authContext\.serviceClient as unknown as MemoryDb, \{[\s\S]*?userId: authContext\.user\.id,/);
        const memoryLines = [...atlasCase.split('\n'), ...post.split('\n')].filter((l) => /memory/i.test(l));
        for (const l of memoryLines) {
            expect(l).not.toMatch(/payload\.(?:user_id|userId|uid)/);
            expect(l).not.toMatch(/p_user_id/);
        }
        // The RPC argument is the id handed in, not something read from a request.
        expect(memoryModule).toMatch(/p_user_id: a\.userId,/);
        // Ownership: the conversation and the focus memory are checked against the user in SQL filters.
        expect(memoryModule).toMatch(/db\.from\('conversations'\)\.select\('id'\)\.eq\('id', args\.conversationId\)\.eq\('user_id', userId\)/);
        expect(memoryModule).toMatch(/\.eq\('id', args\.focusMemoryId\)\.eq\('user_id', userId\)/);
        for (const table of ['atlas_memory_settings', 'atlas_memories', 'atlas_memory_conversation_optouts']) {
            const idx = memoryModule.indexOf(`db.from('${table}')`);
            expect(idx).toBeGreaterThan(0);
        }
        const fromCalls = [...memoryModule.matchAll(/db\.from\('(\w+)'\)([^;]*?)(?=,\n|\n\s*\w+ \?|;|\)\s*:)/g)];
        expect(fromCalls.length).toBeGreaterThanOrEqual(6);
        for (const m of fromCalls) expect(m[0]).toMatch(/user_id/);
    });

    it('reads the model\'s memory_ops before the finaliser strips them, then guards and attaches after it', () => {
        const extract = post.indexOf('extractRawMemoryOps(result)');
        const finalize = post.indexOf('finalizeAtlasResponse(');
        const sanitize = post.indexOf('sanitizeMemoryOps(');
        const capture = post.indexOf('runMemoryCapture(');
        const attach = post.indexOf('attachMemoryToEnvelope(result');
        expect(extract).toBeGreaterThan(0);
        // Ops are validated BEFORE the finaliser (a forget card changes how the reply is finalised), written after it.
        expect(extract).toBeLessThan(sanitize);
        expect(sanitize).toBeLessThan(finalize);
        expect(finalize).toBeLessThan(capture);
        expect(capture).toBeLessThan(attach);
        expect(post).toMatch(/if \(memoryTurn\) \{/);
    });

    it('memory failure never breaks the reply: capture is in try/catch and falls back to write_failed', () => {
        const block = post.slice(post.indexOf('if (memoryTurn) {'), post.indexOf('attachMemoryToEnvelope(result'));
        expect(block).toMatch(/try \{/);
        expect(block).toMatch(/\} catch \{/);
        expect(block).toMatch(/write_failed: rawMemoryOps\.length > 0/);
    });

    it('allows the model to propose ids only from this turn\'s retrieved memories', () => {
        expect(post).toMatch(/memoryTurn\.selected\.map\(\(m\) => \[m\.id\.toLowerCase\(\), m\.revision\]/);
        expect(post).toMatch(/hasConversation: memoryTurn\.ctx\.conversationId != null/);
    });

    it('bounds the three payload fields on atlas_chat', () => {
        expect(proxy).toMatch(/assertStringBound\(body\.memory_turn_ref, 200, 'memory_turn_ref'\)/);
        expect(proxy).toMatch(/assertStringBound\(body\.conversation_id, 64, 'conversation_id'\)/);
        expect(proxy).toMatch(/assertStringBound\(body\.focus_memory_id, 64, 'focus_memory_id'\)/);
    });

    it('puts counts and tokens in ai_calls.meta, never memory text', () => {
        const metaLines = atlasCase.split('\n').filter((l) => /memory_(?:state|rows|selected)/.test(l));
        expect(metaLines.length).toBe(3);
        for (const l of metaLines) expect(l).toMatch(/memoryTurn\.(?:ctx\.state|ctx\.rowCount|selected\.length)/);
        expect(atlasCase).not.toMatch(/memory_(?:fact|text|content|ops):/);
    });

    it('logs only the telemetry counts about memory', () => {
        const logs = proxy.split('\n').filter((l) => /console\./.test(l) && /memory/i.test(l));
        // One line for the V2 path, one for V1; both are the counts helper plus content-free tokens.
        expect(logs).toHaveLength(2);
        let idx = post.indexOf("console.log('[gemini-proxy] memory'");
        let seen = 0;
        while (idx >= 0) {
            const args = post.slice(idx, idx + 1200);
            const end = args.indexOf('}));') >= 0 ? args.indexOf('}));') : args.indexOf('});');
            const call = args.slice(0, end);
            expect(call.slice(0, 120)).toMatch(/memoryTelemetry\(\{/);
            expect(call).not.toMatch(/fact|userMessage|\.text\b|quote|rawMemoryOps\b(?!\.length)/);
            seen++;
            idx = post.indexOf("console.log('[gemini-proxy] memory'", idx + 1);
        }
        expect(seen).toBe(2);
        // And the shared module never logs at all (a Postgres error quotes the row).
        expect(memoryModule).not.toMatch(/console\./);
        expect(memoryModule).not.toMatch(/error\.message|\.message\b/);
    });
});

describe('atlasMemory.ts stays pure', () => {
    it('imports nothing but the client-caps constant, and touches no Deno or Node globals', () => {
        const imports = memoryModule.split('\n').filter((l) => /^import\b/.test(l));
        expect(imports).toEqual(["import { MEMORY_CAP, MEMORY_V2_CAP, SOLON_MEMORY_READ_CAP } from './clientCaps.ts';"]);
        expect(memoryModule).not.toMatch(/\bDeno\./);
        expect(memoryModule).not.toMatch(/https?:\/\//);
        expect(memoryModule).not.toMatch(/\bnpm:/);
        expect(memoryModule).not.toMatch(/Date\.now\(\)|new Date\(\)/);
    });

    it('never executes a forget: there is no delete in the server module', () => {
        expect(memoryModule).not.toMatch(/atlas_memory_forget|atlas_memory_clear_all|\.delete\(/);
        expect(memoryModule).toMatch(/atlas_memory_apply_turn/);
    });
});
