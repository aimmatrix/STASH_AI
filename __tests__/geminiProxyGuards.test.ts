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
});
