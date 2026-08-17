// __tests__/familyRequests.test.ts
// Friend→family request client logic: the role-derivation table the
// AddFamilySheet stands on, and fetchPendingFamilyLinks' direction/role
// mapping. The server enforces its own version of the role rules — this pins
// the client's, so the two can't silently diverge via a UI refactor.
/* eslint-disable import/first */

jest.mock('../lib/supabase', () => ({
    supabase: { auth: {}, from: jest.fn(), rpc: jest.fn(), functions: { invoke: jest.fn() } },
}));

import {
    counterpartIsParent,
    FAMILY_RELATIONSHIPS,
    fetchPendingFamilyLinks,
    SYMMETRIC_RELATIONSHIPS,
} from '../lib/family';
import { supabase } from '../lib/supabase';

// ── counterpartIsParent ──────────────────────────────────────────────────────

describe('counterpartIsParent', () => {
    it('elder labels put the counterpart on the parent side regardless of the toggle', () => {
        for (const rel of ['parent', 'guardian', 'grandparent'] as const) {
            expect(counterpartIsParent(rel, false)).toBe(true);
            expect(counterpartIsParent(rel, true)).toBe(true);
        }
    });

    it('child puts the viewer on the parent side regardless of the toggle', () => {
        expect(counterpartIsParent('child', false)).toBe(false);
        expect(counterpartIsParent('child', true)).toBe(false);
    });

    it('symmetric labels defer to the explicit answer', () => {
        for (const rel of SYMMETRIC_RELATIONSHIPS) {
            expect(counterpartIsParent(rel, true)).toBe(true);
            expect(counterpartIsParent(rel, false)).toBe(false);
        }
    });

    it('every relationship is either directional or symmetric — no fall-through', () => {
        // A new label added to FAMILY_RELATIONSHIPS without updating the
        // derivation would silently take the symmetric path; this makes that
        // an explicit decision.
        const directional = new Set(['parent', 'guardian', 'grandparent', 'child']);
        for (const rel of FAMILY_RELATIONSHIPS) {
            expect(directional.has(rel) || SYMMETRIC_RELATIONSHIPS.has(rel)).toBe(true);
        }
    });
});

// ── fetchPendingFamilyLinks ──────────────────────────────────────────────────

const ME = 'me-1';

function builder(result: unknown) {
    const b: Record<string, unknown> = {};
    for (const m of ['select', 'eq', 'in', 'order']) b[m] = () => b;
    b.then = (resolve: (v: unknown) => unknown) => Promise.resolve(result).then(resolve);
    return b;
}

function mockTables(tables: Record<string, unknown>) {
    (supabase as unknown as { auth: unknown }).auth = {
        getUser: async () => ({ data: { user: { id: ME } } }),
    };
    (supabase.from as jest.Mock).mockImplementation((table: string) =>
        builder(tables[table] ?? { data: [], error: null }),
    );
}

beforeEach(() => jest.clearAllMocks());

describe('fetchPendingFamilyLinks', () => {
    it('maps direction from requested_by and role from parent_id', async () => {
        mockTables({
            family_links: {
                data: [
                    // I asked them, as their parent.
                    {
                        id: 'l1', parent_id: ME, member_id: 'kid', status: 'pending',
                        created_at: '2026-08-17T00:00:00Z', requested_by: ME,
                        relationship: 'child',
                        monitoring_requested_at: '2026-08-17T00:00:00Z', monitoring_consented_at: null,
                    },
                    // They asked me, offering me the parent side with consent.
                    {
                        id: 'l2', parent_id: ME, member_id: 'sib', status: 'pending',
                        created_at: '2026-08-17T00:00:00Z', requested_by: 'sib',
                        relationship: 'sibling',
                        monitoring_requested_at: '2026-08-17T00:00:00Z',
                        monitoring_consented_at: '2026-08-17T00:00:00Z',
                    },
                ],
                error: null,
            },
            profiles: { data: [{ id: 'kid', nickname: 'Kid' }, { id: 'sib', nickname: 'Sib' }], error: null },
        });

        const rows = await fetchPendingFamilyLinks();
        expect(rows).toHaveLength(2);

        const outgoing = rows.find((r) => r.id === 'l1')!;
        expect(outgoing.direction).toBe('outgoing');
        expect(outgoing.myRole).toBe('parent');
        expect(outgoing.monitoringRequested).toBe(true);
        expect(outgoing.monitoringConsented).toBe(false);
        expect(outgoing.counterpart.name).toBe('Kid');

        const incoming = rows.find((r) => r.id === 'l2')!;
        expect(incoming.direction).toBe('incoming');
        expect(incoming.myRole).toBe('parent');
        expect(incoming.monitoringConsented).toBe(true);
        expect(incoming.relationship).toBe('sibling');
    });

    it('THROWS on a query error — [] must always mean "no pending requests"', async () => {
        mockTables({ family_links: { data: null, error: { message: '42703' } } });
        await expect(fetchPendingFamilyLinks()).rejects.toBeTruthy();
    });
});
