import fs from 'fs';
import path from 'path';

const source = fs.readFileSync(
    path.join(process.cwd(), 'supabase/functions/gemini-proxy/index.ts'),
    'utf8',
);

describe('gemini proxy boundary guards', () => {
    it('authenticates before parsing a potentially large request body', () => {
        const handler = source.slice(source.indexOf('Deno.serve(async (req: Request)'));
        expect(handler.indexOf('requireAuthenticatedUser(req)')).toBeGreaterThan(-1);
        expect(handler.indexOf('readJsonBodyBounded(req)')).toBeGreaterThan(handler.indexOf('requireAuthenticatedUser(req)'));
    });

    it('caps both the HTTP body and action-specific text inputs', () => {
        expect(source).toContain('MAX_HTTP_BODY_BYTES');
        expect(source).toContain('receivedBytes > MAX_HTTP_BODY_BYTES');
        expect(source).toContain('MAX_TEXT_PAYLOAD_CHARS');
        expect(source).toContain('assertPayloadBounds(action, payload)');
        expect(source).toContain("assertStringBound(body.description, 12_000, 'description')");
    });

    it('refunds a reserved free complaint draft when generation is unusable', () => {
        const start = source.lastIndexOf("case 'complaint_draft':");
        expect(start).toBeGreaterThan(-1);
        const complaintCase = source.slice(start, start + 12_000);
        expect(complaintCase).toContain('refundFreeDraft');
        expect(complaintCase).toContain("typeof parsed.subject !== 'string'");
        expect(complaintCase).toContain('await refundFreeDraft()');
        expect(complaintCase).toContain('LETTER STRUCTURE');
        expect(complaintCase).toContain('KEY POINTS');
        expect(complaintCase).toContain('parsed.key_points = keyPoints');
        expect(complaintCase).toContain('rightsOut || rightsSummary');
    });

    describe('free screenshot scan gate', () => {
        const handler = source.slice(source.indexOf('Deno.serve(async (req: Request)'));
        const gateStart = handler.indexOf("if (action === 'scan_transactions') {");
        const switchStart = handler.indexOf('switch (action) {');
        const gate = handler.slice(gateStart, switchStart);

        it('takes scan_transactions out of PRO_ACTIONS (scan_receipt_items stays Pro)', () => {
            const start = source.indexOf('const PRO_ACTIONS = new Set<string>([');
            expect(start).toBeGreaterThan(-1);
            const block = source
                .slice(start, source.indexOf(']);', start))
                .replace(/\/\/.*$/gm, '');
            expect(block).not.toContain("'scan_transactions'");
            expect(block).toContain("'scan_receipt_items'");
        });

        it('routes scan first, then Pro, then the allow-list, so a Pro scan can never reach "Unknown action"', () => {
            expect(gateStart).toBeGreaterThan(-1);
            expect(switchStart).toBeGreaterThan(gateStart);
            const pro = gate.indexOf('} else if (PRO_ACTIONS.has(action)) {');
            const unknown = gate.indexOf('} else if (!FREE_ACTIONS.has(action)) {');
            expect(pro).toBeGreaterThan(0);
            expect(unknown).toBeGreaterThan(pro);
            expect(gate.slice(0, pro)).toContain('reconcileProEntitlement(authContext.serviceClient, authContext.user.id)');
            expect(gate.slice(unknown)).toContain('Unknown action: ${action}');
        });

        it('keeps the burst limits first', () => {
            const burst = handler.indexOf("{ bucket: 'ai:gemini:min', limit: 30, windowSecs: 60 }");
            expect(burst).toBeGreaterThan(-1);
            expect(burst).toBeLessThan(gateStart);
        });

        it('validates the images before consuming the free scan', () => {
            const parse = gate.indexOf('parseScanImages(payload)');
            const consume = gate.indexOf("rpc('consume_free_scan'");
            expect(parse).toBeGreaterThan(-1);
            expect(consume).toBeGreaterThan(parse);
            // Module scope, shared with the scan case.
            expect(source.indexOf('function parseScanImages(payload: unknown)')).toBeGreaterThan(-1);
            expect(source.indexOf('function parseScanImages(payload: unknown)')).toBeLessThan(
                source.indexOf('Deno.serve(async (req: Request)'),
            );
        });

        it('caps anonymous sessions per IP at 40 an hour, before consuming', () => {
            expect(gate).toMatch(/`anon-ip:\$\{ip\}`/);
            expect(gate).toContain("{ bucket: 'ai:scan:anon-ip:hour', limit: 40, windowSecs: 3600 }");
            expect(gate.indexOf('ai:scan:anon-ip:hour')).toBeLessThan(gate.indexOf("rpc('consume_free_scan'"));
        });

        it('fails closed on an RPC error and answers a spent scan with 402 free_scan_used', () => {
            expect(gate).toContain("return json({ error: 'quota_check_unavailable' }, 503, req);");
            expect(gate).toContain("return json({ error: 'free_scan_used', code: 'pro_required' }, 402, req);");
        });

        it('bounds the refund loop with a monthly bucket and refunds when it trips', () => {
            expect(gate).toContain("{ bucket: 'ai:scan:free:month', limit: 5, windowSecs: 30 * 24 * 3600 }");
            const loop = gate.indexOf('if (loopLimited) {');
            expect(loop).toBeGreaterThan(-1);
            expect(gate.slice(loop, loop + 120)).toContain('await refundFreeScan();');
        });

        it('refunds an empty or unparseable scan at the end of the scan case', () => {
            const start = source.indexOf("case 'scan_transactions':");
            const body = source.slice(start, source.indexOf('\n            case ', start + 10));
            expect(body).toContain('parseScanImages(payload)');
            expect(body).toContain('timeout: GEMINI_VISION_TIMEOUT_MS');
            expect(body).toMatch(/const t = JSON\.parse\(result\)\.transactions;/);
            expect(body).toMatch(/if \(n <= 0\) await refundFreeScan\(\);/);
        });

        it('refunds the free scan in the final catch', () => {
            const catchStart = source.lastIndexOf('} catch (e: any) {');
            expect(catchStart).toBeGreaterThan(-1);
            const finalCatch = source.slice(catchStart);
            expect(finalCatch).toContain('if (refundFreeScan) {');
            expect(finalCatch).toContain('await refundFreeScan();');
            expect(finalCatch.indexOf('await refundFreeScan();')).toBeLessThan(finalCatch.indexOf('instanceof AuthError'));
        });
    });

    describe('Atlas app knowledge', () => {
        it('only describes bank linking when OPEN_BANKING_ENABLED is set', () => {
            expect(source).toContain("const OPEN_BANKING_ENABLED = Deno.env.get('OPEN_BANKING_ENABLED') === 'true';");
            expect(source).toContain('${OPEN_BANKING_ENABLED ? OB_LINE : NO_OB_LINE}');
            expect(source).toContain('- YOUR ACCOUNTS: Stash does not connect to banks right now.');
            // The TrueLayer walkthrough exists only in the gated constant.
            expect(source.split('Tap "Connect a bank"').length - 1).toBe(1);
        });

        it('tells Atlas about the free scan and the default reminder', () => {
            expect(source).toContain('Every account gets one free screenshot scan (plus one while signing up); after that screenshot scanning is part of Stash Pro. Typing a spend is always free.');
            expect(source).toContain('New accounts get a daily logging reminder at 8:30pm; change it or turn it off in Profile → Notifications → Daily logging reminder.');
        });
    });

    it('asks the subscription auditor for named cheaper options and cycle-normalises yearly bills', () => {
        const start = source.indexOf("case 'subscription_audit':");
        expect(start).toBeGreaterThan(-1);
        const auditCase = source.slice(start, start + 16_000);
        expect(auditCase).toContain('CHEAPER OPTIONS');
        expect(auditCase).toContain('typicalMonthly');
        expect(auditCase).toContain('nextStep');
        expect(auditCase).toContain("cycle === 'yearly'");
        expect(auditCase).toContain('alternatives');
    });
});
