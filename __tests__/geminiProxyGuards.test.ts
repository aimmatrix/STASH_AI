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

    it('starts the user-signal queries only after the rate limit, entitlement and quota gates (review SEC-2/R4)', () => {
        const handler = source.slice(source.indexOf('Deno.serve(async (req: Request)'));
        const firstSignals = handler.indexOf('fetchUserSignals(');
        expect(firstSignals).toBeGreaterThan(-1);
        for (const gate of ['assertUserRateLimit(', 'reconcileProEntitlement(', "rpc('consume_solon_call'", "rpc('consume_atlas_message'", "rpc('consume_free_action'"]) {
            const at = handler.indexOf(gate);
            expect(at).toBeGreaterThan(-1);
            expect(firstSignals).toBeGreaterThan(at);
        }
        // Still ahead of the profile and region reads it runs alongside.
        expect(firstSignals).toBeLessThan(handler.indexOf('const getProfileRegionCode'));
    });

    it('keeps a usable Atlas reply when the strict turn or its regenerate fails, inside the budget (review R1/R3)', () => {
        const start = source.indexOf("case 'atlas_chat':");
        const atlasCase = source.slice(start, source.indexOf("case 'monthly_audit':"));
        expect(atlasCase).toContain('strictReplyWithSalvage({');
        expect(atlasCase).toContain('salvage: toolSalvage');
        expect(atlasCase).toContain('minStrictMs: ATLAS_STRICT_MIN_MS');
        expect(atlasCase).toContain('regenerateHeadroomMs: ATLAS_RETRY_HEADROOM_MS');
        expect(atlasCase).not.toMatch(/const again = \(await strictTurn\(\)\)/);
    });

    it('stops an abandoned tool loop before its next tool call or shared write (review SEC-3/R2)', () => {
        for (const marker of ['async (model, signal) => {', 'async (toolModel, signal) => {']) {
            const at = source.indexOf(marker);
            expect(at).toBeGreaterThan(-1);
            const loop = source.slice(at, at + 8_000);
            expect(loop).toContain('!signal.aborted; round++');
            // After the Places search returns and before nearby state is written.
            const search = loop.indexOf('executeNearbyFoodSearch(');
            const check = loop.indexOf('if (signal.aborted) return res;', search);
            expect(check).toBeGreaterThan(search);
            expect(check).toBeLessThan(loop.indexOf('nearbyReplyState.attempted = true', search));
        }
    });
});
