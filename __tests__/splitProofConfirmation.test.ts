let mockHandler: (request: Request) => Promise<Response>;
let mockUser = 'debtor';
let mockUpdate: Record<string, unknown> | null;
const mockApplyPayment = jest.fn();
const mockRow = {
    id: 'participant', split_bill_id: 'bill', user_id: 'debtor', amount_owed: 30,
    amount_owed_local: 30, amount_paid: 0, amount_paid_local: 0, fx_rate_locked: 1,
    currency_code: 'GBP', status: 'pending', payment_reference: 'ABC123',
    contact_name: 'Friend', split_bills: { creator_id: 'creditor', status: 'open', currency: 'GBP', title: 'Lunch' },
};
jest.mock('../supabase/functions/_shared/auth.ts', () => {
    class AuthError extends Error { status: number; constructor(code: number, message: string) { super(message); this.status = code; } }
    return {
        AuthError,
        authErrorResponse: (e: { status: number; message: string }) => new Response(JSON.stringify({ error: e.message }), { status: e.status }),
        requireAuthenticatedUser: async () => ({ user: { id: mockUser }, serviceClient: {
            from: () => {
                const query: any = {
                    select: () => mockUpdate ? Promise.resolve({ data: [{ id: 'participant' }], error: null }) : query,
                    eq: () => query,
                    maybeSingle: async () => ({ data: mockRow, error: null }),
                    update: (data: Record<string, unknown>) => { mockUpdate = data; return query; },
                };
                return query;
            },
            storage: { from: () => ({ download: async () => ({ data: new Blob(['fake image'], { type: 'image/png' }), error: null }) }) },
        } }),
    };
});
jest.mock('../supabase/functions/_shared/expoPush.ts', () => ({ deferPush: jest.fn(), sendPushAndReconcile: jest.fn() }));
jest.mock('../supabase/functions/_shared/splitLedger.ts', () => ({ markParticipantPaid: (...args: unknown[]) => mockApplyPayment(...args) }));

beforeAll(() => {
    (globalThis as any).Deno = { serve: (handler: typeof mockHandler) => { mockHandler = handler; } };
    require('../supabase/functions/splitbill-submit-proof/index.ts');
});
afterAll(() => { delete (globalThis as any).Deno; });
beforeEach(() => { mockUpdate = null; mockUser = 'debtor'; mockApplyPayment.mockReset(); });
it('keeps a screenshot as a pending claim and does not settle or move any money', async () => {
    const response = await mockHandler(new Request('https://example.com', { method: 'POST', body: JSON.stringify({ participantId: 'participant', proofPath: 'bill/participant/proof.png', amountLocal: 10 }) }));
    expect(response.status).toBe(200);
    expect(await response.json()).toMatchObject({ proofStatus: 'submitted', paid: false });
    expect(mockUpdate).toMatchObject({ proof_status: 'submitted', proof_url: 'bill/participant/proof.png' });
    expect(mockApplyPayment).not.toHaveBeenCalled();
});
it('rejects another user’s screenshot path before writing a claim', async () => {
    const response = await mockHandler(new Request('https://example.com', { method: 'POST', body: JSON.stringify({ participantId: 'participant', proofPath: 'other-bill/other-user/proof.png' }) }));
    expect(response.status).toBe(400);
    expect(mockUpdate).toBeNull();
});
it('rejects a caller who is neither the debtor nor the bill creator', async () => {
    mockUser = 'stranger';
    const response = await mockHandler(new Request('https://example.com', { method: 'POST', body: JSON.stringify({ participantId: 'participant' }) }));
    expect(response.status).toBe(403);
    expect(mockUpdate).toBeNull();
});
