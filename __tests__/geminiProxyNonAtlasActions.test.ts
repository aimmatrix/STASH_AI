// gemini-proxy's non-Atlas actions (brain v2, S5b): source guards for the
// wiring the pure-module tests cannot see — the Whisper takeover, the
// server-owned simulate instruction, the personality_summary payload fix, the
// deleted `budget` action, and the bounds and telemetry on the rest.

import fs from 'fs';
import path from 'path';

const proxy = fs.readFileSync(path.join(process.cwd(), 'supabase/functions/gemini-proxy/index.ts'), 'utf8');

function caseBody(action: string): string {
    const start = proxy.indexOf(`            case '${action}': {`);
    expect(start).toBeGreaterThan(-1);
    const next = proxy.indexOf("\n            case '", start + 10);
    const end = next === -1 ? proxy.indexOf('\n            default:', start) : next;
    return proxy.slice(start, end);
}

describe('chat (the AI Whisper card)', () => {
    const body = caseBody('chat');

    it('recognises the Whisper and lets the server pick its one focus', () => {
        expect(proxy).toContain("const chatKind = action === 'chat' ? classifyChatCall(payload, declaredCaps) : null;");
        expect(proxy).toMatch(/userSignalsPromise[^=]*= chatKind === 'whisper'\s*\? fetchUserSignals\(/);
        expect(body).toContain('planWhisper(whisperSignals');
        expect(body).toContain('cleanWhisperContext(payload.userContext');
        expect(body).toContain('renderWhisperFacts(whisperSignals');
    });

    it("never runs the client's instruction prompt or history for the Whisper", () => {
        expect(body).toContain('? WHISPER_USER_TURN');
        expect(body).not.toContain('startChat({ history })');
        expect(body).not.toMatch(/payload\.history/);
    });

    it('answers v2 clients with JSON and every other build with plain text, never an empty v2 object', () => {
        expect(body).toContain('serializeWhisperResult(chatText, whisperPlan?.action ?? null, whisperV2)');
        expect(body).toContain('whisperV2 = isWhisper && !!declaredCaps?.has(WHISPER_V2_CAP)');
        expect(body).toMatch(/result = !chatText\s*\? ''/);
    });

    it('uses the whisper model family inside the card race', () => {
        expect(body).toContain("modelFor('whisper', Deno.env)");
        expect(body).toContain('budget: GEMINI_CALL_BUDGETS.whisper');
        expect(body).toContain("thinking: 'minimal'");
    });
});

describe('simulate', () => {
    const body = caseBody('simulate');

    it("owns the system instruction and ignores the client's", () => {
        expect(body).not.toMatch(/payload\.systemInstruction|\bsystemInstruction\b\s*}\s*=\s*payload/);
        expect(body).toContain('buildSimulateSystemInstruction(simVerdict)');
        expect(body).toContain('parseSimulatePrompt(payload.prompt)');
        expect(body).toContain("responseMimeType: 'application/json'");
    });

    it('answers from the verdict when the model fails, and never returns unchecked text', () => {
        expect(body).toContain('finalizeSimulateReply(simText, simVerdict) ?? simulateFallbackReply(simVerdict)');
        expect(body).not.toMatch(/result = simRes\.response\.text\(\)/);
    });
});

describe('the dead budget action', () => {
    it('is gone: no case, no Pro entry, no validator', () => {
        expect(proxy).not.toContain("case 'budget'");
        const pro = proxy.slice(proxy.indexOf('const PRO_ACTIONS'), proxy.indexOf(']);', proxy.indexOf('const PRO_ACTIONS')));
        expect(pro).not.toMatch(/^\s*'budget',/m);
    });

    it('had no caller in the current client either', () => {
        for (const dir of ['app', 'components', 'hooks']) {
            const walk = (d: string): string[] => fs.readdirSync(d, { withFileTypes: true }).flatMap((e) =>
                e.isDirectory() ? walk(path.join(d, e.name)) : /\.(ts|tsx)$/.test(e.name) ? [path.join(d, e.name)] : []);
            for (const file of walk(path.join(process.cwd(), dir))) {
                expect(fs.readFileSync(file, 'utf8')).not.toContain('generateStashBudget(');
            }
        }
    });
});

describe('personality_summary', () => {
    it('reads the top-level personality_context every shipped build sends', () => {
        expect(proxy).toContain("if (action === 'personality_summary' && payload == null && requestBody.personality_context != null) {");
        expect(proxy).toContain('payload = { personality_context: requestBody.personality_context };');
        // The fix must run before the missing-payload 400.
        expect(proxy.indexOf("payload = { personality_context: requestBody.personality_context };"))
            .toBeLessThan(proxy.indexOf("if (!action || !payload) return json({ error: 'Missing action or payload' }, 400, req);"));
        const client = fs.readFileSync(path.join(process.cwd(), 'lib/financialPersonality.ts'), 'utf8');
        expect(client).toMatch(/action: 'personality_summary',\s*personality_context/);
    });
});

describe('model family and telemetry on the other actions', () => {
    it.each([
        ['group_chat', 'atlas'],
        ['tax_chat', 'hard'],
        ['find_money', 'hard'],
        ['ai_insights', 'hard'],
        ['subscription_audit', 'hard'],
        ['monthly_audit', 'hard'],
        ['complaint_draft', 'hard'],
        ['categorize_transactions', 'lite'],
        ['personality_summary', 'lite'],
        ['monthly_report', 'lite'],
    ])('%s runs on modelFor(%s) with an explicit thinking policy', (action, family) => {
        const body = caseBody(action);
        expect(body).toContain(`modelFor('${family}', Deno.env)`);
        expect(body).toMatch(/policy: (otherActionPolicy\(\)|\{ thinking: 'minimal')/);
        expect(body).not.toContain('DEFAULT_GEMINI_MODEL');
    });

    it('group_chat goes over REST so a 3.x tool round trip works', () => {
        expect(caseBody('group_chat')).toContain('const groupAI = new GeminiRestClient(apiKey);');
    });

    it.each(['product_discovery', 'checkin_advise', 'scan_transactions', 'scan_receipt_items'])(
        '%s stays on its verified model (grounding / vision)',
        (action) => {
            expect(caseBody(action)).toContain('DEFAULT_GEMINI_MODEL');
        },
    );

    it('every row carries the build and declared caps', () => {
        expect(proxy).toContain("clientBuildMeta(payload.client_build, req.headers.get('user-agent'))");
        expect(proxy).toContain('meta: mergeMeta(baseTelemetryMeta, opts.meta)');
    });
});

describe('bounds on client-supplied text', () => {
    it('clamps the fields that reach a prompt unbounded', () => {
        expect(caseBody('group_chat')).toContain('rawTranscript.slice(-GROUP_TRANSCRIPT_MAX_CHARS)');
        expect(caseBody('ai_insights')).toContain('transactions.slice(0, AI_INSIGHTS_MAX_TRANSACTIONS)');
        expect(caseBody('tax_chat')).toContain('.slice(0, 60)');
        expect(caseBody('product_discovery')).toContain('.slice(0, 200)');
        expect(caseBody('personality_summary')).toContain('.slice(0, 8_000)');
        expect(caseBody('fetch_exchange_rate')).toContain('/^[A-Za-z]{3}$/.test(from)');
    });
});
