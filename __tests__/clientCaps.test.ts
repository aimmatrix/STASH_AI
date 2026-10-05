/**
 * Capability gating for atlas_chat (_shared/clientCaps.ts, design
 * client-contract.md §CAPABILITY GATING, Option A): a build that declares
 * client_caps gets what it declares; every shipped build is inferred.
 */
import {
    inferLegacyCaps,
    proposalKindsFor,
    resolveClientCaps,
    sanitizeCaps,
} from '../supabase/functions/_shared/clientCaps';

// lib/gemini_v2.ts ATLAS_CLIENT_CAPS (main_v2).
const MAIN_V2 = [
    'envelope.v1', 'type.chat', 'type.simulation', 'type.cascade', 'type.affordability', 'type.complaint', 'places.v1', 'verdict.v1',
    'proposal.log_transaction', 'proposal.create_pot', 'proposal.contribute_to_goal', 'proposal.update_budget', 'proposal.create_goal',
    'proposal.shopping_list', 'proposal.log_transactions', 'proposal.delete_transaction', 'proposal.edit_transaction',
    'proposal.set_category_budget', 'affordability_result.v1',
];

describe('sanitizeCaps', () => {
    it('keeps valid dotted names, dedupes, and drops junk', () => {
        const caps = sanitizeCaps(['proposal.log_transaction', 'proposal.log_transaction', 'proposals_v2', 'BAD.Caps', 42, 'x'.repeat(60) + '.y', ' type.chat ']);
        expect(caps && [...caps]).toEqual(['proposal.log_transaction', 'type.chat']);
    });

    it('is null when absent, not an array, or nothing is valid', () => {
        expect(sanitizeCaps(undefined)).toBeNull();
        expect(sanitizeCaps('proposal.log_transaction')).toBeNull();
        expect(sanitizeCaps(['proposals_v2'])).toBeNull();
        expect(sanitizeCaps([])).toBeNull();
    });

    it('caps the list at 64 entries', () => {
        const many = Array.from({ length: 100 }, (_, i) => `cap.n${i}`);
        expect(sanitizeCaps(many)!.size).toBe(64);
    });
});

describe('inferLegacyCaps (Option A)', () => {
    it('gives every shipped text build the G1 floor', () => {
        const caps = inferLegacyCaps('atlas_chat', { persona: 'atlas', affordability: true, nearby_supported: true });
        expect(proposalKindsFor(caps)).toEqual(['log_transaction', 'create_pot', 'contribute_to_goal']);
        expect(caps.has('type.affordability')).toBe(true);
        expect(caps.has('places.v1')).toBe(true);
        expect(caps.has('affordability_result.v1')).toBe(false);
    });

    it('unlocks the G3 kinds only when a shopping_list_id proves G3+', () => {
        const caps = inferLegacyCaps('atlas_chat', { persona: 'atlas', shopping_list_id: '6a0e3a52-0000-4000-8000-000000000001' });
        expect(proposalKindsFor(caps)).toEqual(['log_transaction', 'create_pot', 'contribute_to_goal', 'update_budget', 'create_goal', 'shopping_list']);
    });

    it('gives a voice call text only', () => {
        const caps = inferLegacyCaps('atlas_chat', { persona: 'solon', voice_call: true });
        expect(proposalKindsFor(caps)).toEqual([]);
        expect([...caps]).toEqual(['envelope.v1', 'type.chat']);
    });

    it('marks Solon text as verdict-capable', () => {
        expect(inferLegacyCaps('atlas_chat', { persona: 'solon' }).has('verdict.v1')).toBe(true);
    });
});

describe('resolveClientCaps', () => {
    it('prefers what the client declares', () => {
        const { caps, declared } = resolveClientCaps('atlas_chat', { client_caps: MAIN_V2, persona: 'atlas' });
        expect(declared).toBe(true);
        expect(proposalKindsFor(caps)).toEqual([
            'log_transaction', 'create_pot', 'contribute_to_goal', 'update_budget', 'create_goal', 'shopping_list',
            'log_transactions', 'delete_transaction', 'edit_transaction', 'set_category_budget',
        ]);
    });

    it('falls back to inference for the PLAN-style "proposals_v2" string', () => {
        const { declared, caps } = resolveClientCaps('atlas_chat', { client_caps: ['proposals_v2'], persona: 'atlas' });
        expect(declared).toBe(false);
        expect(proposalKindsFor(caps)).toEqual(['log_transaction', 'create_pot', 'contribute_to_goal']);
    });
});

describe('proposal.plan_day (safe-to-spend plans)', () => {
    const PLAN_CAPS = [...MAIN_V2, 'proposal.plan_day'];

    it('is offered only to a client that declares it, last in kind order', () => {
        const { caps, declared } = resolveClientCaps('atlas_chat', { client_caps: PLAN_CAPS, persona: 'atlas' });
        expect(declared).toBe(true);
        expect(proposalKindsFor(caps)).toEqual([
            'log_transaction', 'create_pot', 'contribute_to_goal', 'update_budget', 'create_goal', 'shopping_list',
            'log_transactions', 'delete_transaction', 'edit_transaction', 'set_category_budget', 'plan_day',
        ]);
    });

    it('is never offered to a build that declares the older v2 set', () => {
        const { caps } = resolveClientCaps('atlas_chat', { client_caps: MAIN_V2, persona: 'atlas' });
        expect(proposalKindsFor(caps)).not.toContain('plan_day');
    });

    it('is never inferred for a build that declares nothing, whatever it sends', () => {
        for (const payload of [
            { persona: 'atlas' },
            { persona: 'atlas', affordability: true, nearby_supported: true },
            { persona: 'atlas', shopping_list_id: '6a0e3a52-0000-4000-8000-000000000001' },
            { persona: 'solon' },
        ]) {
            expect(proposalKindsFor(inferLegacyCaps('atlas_chat', payload))).not.toContain('plan_day');
            expect(inferLegacyCaps('atlas_chat', payload).has('proposal.plan_day')).toBe(false);
        }
    });

    it('is not carried by a malformed declaration', () => {
        const { caps, declared } = resolveClientCaps('atlas_chat', { client_caps: ['plan_day', 'proposal.Plan_Day', 'proposal.plan_day.'], persona: 'atlas' });
        expect(declared).toBe(false);
        expect(proposalKindsFor(caps)).not.toContain('plan_day');
    });
});
