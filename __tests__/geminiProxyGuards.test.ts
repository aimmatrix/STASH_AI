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
        const complaintCase = source.slice(
            source.indexOf("case 'complaint_draft':"),
            source.indexOf("case 'parse_statement':"),
        );
        expect(complaintCase).toContain('refundFreeDraft');
        expect(complaintCase).toContain("typeof parsed.subject !== 'string'");
        expect(complaintCase).toContain('await refundFreeDraft()');
    });
});
