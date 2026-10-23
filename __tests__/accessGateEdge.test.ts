/**
 * The edge front door for the seven-day access pilot
 * (supabase/functions/_shared/accessGate.ts). The database still enforces;
 * these pin the door's own promises: legacy and errors pass (fail open), and a
 * member the database calls enforced is checked against RevenueCat once before
 * being refused, so a payer whose webhook is late is never asked to pay again
 * (ACCEPTANCE B08).
 */
import { readFileSync } from 'node:fs';
import { join } from 'node:path';

const mockReconcile = jest.fn();

// Loaded at run time: the module's Deno type import (esm.sh) would otherwise
// pull edge code into the app's tsc program.
type Gate = {
    isCoreAccessEnforced: (client: never, userId: string, confirmPaid?: (client: never, userId: string) => Promise<boolean>) => Promise<boolean>;
    isAccessRequiredDbError: (error: { code?: string; message?: string }) => boolean;
};
const { isAccessRequiredDbError, isCoreAccessEnforced } = jest.requireActual<Gate>('../supabase/functions/_shared/accessGate');

const client = (answer: { data?: unknown; error?: { code: string } | null } | Error) => ({
    rpc: jest.fn(() => (answer instanceof Error ? Promise.reject(answer) : Promise.resolve({ data: null, error: null, ...answer }))),
}) as never;

beforeEach(() => mockReconcile.mockReset());

test('not enforced: allowed without asking RevenueCat', async () => {
    expect(await isCoreAccessEnforced(client({ data: false }), 'u1', mockReconcile)).toBe(false);
    expect(mockReconcile).not.toHaveBeenCalled();
});

test('enforced and RevenueCat says Pro (late webhook): allowed (the reconcile also backfills the profile)', async () => {
    mockReconcile.mockResolvedValue(true);
    expect(await isCoreAccessEnforced(client({ data: true }), 'u1', mockReconcile)).toBe(false);
    expect(mockReconcile).toHaveBeenCalledWith(expect.anything(), 'u1');
});

test('enforced and RevenueCat does not say Pro: refused', async () => {
    mockReconcile.mockResolvedValue(false);
    expect(await isCoreAccessEnforced(client({ data: true }), 'u1', mockReconcile)).toBe(true);
});

test('migration missing, RPC error or throw: fails open (the database still enforces)', async () => {
    expect(await isCoreAccessEnforced(client({ error: { code: '42883' } }), 'u1')).toBe(false);
    expect(await isCoreAccessEnforced(client({ error: { code: 'XX000' } }), 'u1')).toBe(false);
    expect(await isCoreAccessEnforced(client(new Error('network')), 'u1')).toBe(false);
    mockReconcile.mockRejectedValue(new Error('rc down'));
    expect(await isCoreAccessEnforced(client({ data: true }), 'u1', mockReconcile)).toBe(false);
});

test('only the pilot refusal is read as access_required', () => {
    expect(isAccessRequiredDbError({ code: 'PT402', message: 'access_required' })).toBe(true);
    expect(isAccessRequiredDbError({ code: 'P0001', message: 'access_required' })).toBe(false);
    expect(isAccessRequiredDbError({ code: 'PT402', message: 'pro_required' })).toBe(false);
});

test('every edge caller hands the RevenueCat check to the gate', () => {
    for (const [file, call] of [
        ['supabase/functions/_shared/auth.ts', 'isCoreAccessEnforced(ctx.serviceClient, ctx.user.id, reconcileProEntitlement)'],
        ['supabase/functions/gemini-proxy/index.ts', 'isCoreAccessEnforced(authContext.serviceClient, authContext.user.id, reconcileProEntitlement)'],
        ['supabase/functions/analyze-bank-statement/index.ts', 'isCoreAccessEnforced(serviceClient, userId, reconcileProEntitlement)'],
        ['supabase/functions/splitbill-create/index.ts', 'isCoreAccessEnforced(ctx.serviceClient, ctx.user.id, reconcileProEntitlement)'],
    ]) expect({ file, ok: readFileSync(join(__dirname, '..', file), 'utf8').includes(call) }).toEqual({ file, ok: true });
});

test('gemini-proxy keeps the two record-serving utilities open to enforced members', () => {
    const src = readFileSync(join(__dirname, '..', 'supabase/functions/gemini-proxy/index.ts'), 'utf8');
    expect(src).toContain("const ACCESS_PRESERVED_ACTIONS = new Set<string>(['fetch_exchange_rate', 'categorize_transactions']);");
    expect(src).toContain('if (!ACCESS_PRESERVED_ACTIONS.has(action)');
});
