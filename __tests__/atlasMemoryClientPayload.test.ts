/**
 * Atlas memory V1 on the wire: which atlas_chat turns carry the memory fields
 * and the memory.v1 cap. Atlas text turns do; Solon, a voice call and a roast
 * never do. The reply's `memory` block is parsed, validated and kept
 * client-only (same mock pattern as atlasAiPrivacy.test.ts).
 */
jest.mock('../lib/functionAuth', () => ({ invokeAuthedFunction: jest.fn() }));
jest.mock('../lib/financialPersonality', () => ({ getAtlasPersonalityContext: jest.fn(async () => null) }));
jest.mock('expo-linking', () => ({ createURL: jest.fn(() => 'stashai://') }));
jest.mock('expo-web-browser', () => ({ openAuthSessionAsync: jest.fn(), maybeCompleteAuthSession: jest.fn() }));
jest.mock('../lib/supabase', () => ({ supabase: { functions: { invoke: jest.fn() }, from: jest.fn() } }));
jest.mock('expo-calendar', () => ({
    requestCalendarPermissionsAsync: jest.fn(), getCalendarsAsync: jest.fn(), getEventsAsync: jest.fn(), EntityTypes: { EVENT: 'event' },
}));

import { invokeAuthedFunction } from '../lib/functionAuth';
import { ATLAS_CLIENT_CAPS, clientCapsFor, getAtlasResponse, isAtlasErrorReply, type AtlasFinancialContext } from '../lib/gemini_v2';

const invokeMock = invokeAuthedFunction as jest.MockedFunction<typeof invokeAuthedFunction>;
const CONV = '0b6f9f1e-3f0c-4a53-9d0a-aaaaaaaaaaaa';
const FOCUS = '0b6f9f1e-3f0c-4a53-9d0a-bbbbbbbbbbbb';
const MEMORY = { turnRef: 'turn-ref-12345678', conversationId: CONV, focusMemoryId: FOCUS };

const CONTEXT = {
    user_name: 'Amina', wallet_balance: 1200, monthly_income: 3000, currency_symbol: '£', currency_code: 'GBP', region: 'GB',
    safe_to_spend_today: 42, true_safe_to_spend: 42, spent_this_month: 800, total_locked_in_pots: 250,
    upcoming_obligations_total: 0, pots: [], goals: [], upcoming_obligations: [], all_obligations: [], financial_personality: null,
} as unknown as AtlasFinancialContext;

const MEMORY_KEYS = ['memory_turn_ref', 'conversation_id', 'focus_memory_id'];

function payload(): Record<string, unknown> {
    const call = invokeMock.mock.calls[invokeMock.mock.calls.length - 1];
    return (call[1] as { body: { payload: Record<string, unknown> } }).body.payload;
}

beforeEach(() => {
    invokeMock.mockReset();
    invokeMock.mockResolvedValue({ data: { result: '{"type":"chat","text_reply":"All good."}' }, error: null } as never);
});

describe('caps', () => {
    it('declares memory.v1, memory.v2 and the planned-bill proposal', () => {
        expect(ATLAS_CLIENT_CAPS).toContain('memory.v1');
        expect(ATLAS_CLIENT_CAPS).toContain('memory.v2');
        expect(ATLAS_CLIENT_CAPS).toContain('proposal.add_planned_bill');
    });

    it('memory.v1 and memory.v2 go to Atlas text turns only', () => {
        for (const cap of ['memory.v1', 'memory.v2']) {
            expect(clientCapsFor({ persona: 'atlas' })).toContain(cap);
            expect(clientCapsFor({ persona: 'atlas', roastMode: true })).not.toContain(cap);
            expect(clientCapsFor({ persona: 'solon' })).not.toContain(cap);
            expect(clientCapsFor({ persona: 'simulator' })).not.toContain(cap);
        }
        expect(clientCapsFor({ persona: 'solon' })).toContain('proposal.add_planned_bill');
        expect(clientCapsFor({ persona: 'solon' })).toContain('memory.solon_read.v1');
        expect(clientCapsFor({ persona: 'atlas' })).not.toContain('memory.solon_read.v1');
    });
});

describe('request payload', () => {
    it('an Atlas text turn carries the turn ref, conversation, focus memory and memory.v1', async () => {
        await getAtlasResponse([], CONTEXT, 'I owe £4,200 tuition on 15 November', 'atlas', { memory: MEMORY });
        const p = payload();
        expect(p.memory_turn_ref).toBe('turn-ref-12345678');
        expect(p.conversation_id).toBe(CONV);
        expect(p.focus_memory_id).toBe(FOCUS);
        expect(p.client_caps).toContain('memory.v1');
        expect(p.client_caps).toContain('memory.v2');
    });

    it('omits the conversation and focus when there are none, and drops a non-uuid id', async () => {
        await getAtlasResponse([], CONTEXT, 'hi', 'atlas', { memory: { turnRef: 'turn-ref-12345678', conversationId: 'local-1', focusMemoryId: null } });
        const p = payload();
        expect(p.memory_turn_ref).toBe('turn-ref-12345678');
        expect(p).not.toHaveProperty('conversation_id');
        expect(p).not.toHaveProperty('focus_memory_id');
    });

    it('an Atlas turn that did not ask for memory sends no memory fields', async () => {
        await getAtlasResponse([], CONTEXT, 'hi', 'atlas');
        for (const key of MEMORY_KEYS) expect(payload()).not.toHaveProperty(key);
    });

    it('a Solon text turn sends the turn ref for a READ, with the read cap and never the write caps (28 Oct)', async () => {
        await getAtlasResponse([], CONTEXT, 'Should I buy it?', 'solon', { memory: MEMORY });
        expect(payload().memory_turn_ref).toBe('turn-ref-12345678');
        expect(payload().conversation_id).toBe(CONV);
        expect(payload().client_caps).toContain('memory.solon_read.v1');
        expect(payload().client_caps).not.toContain('memory.v1');
        expect(payload().client_caps).not.toContain('memory.v2');
    });

    it('a voice turn sends no memory fields and no caps at all', async () => {
        await getAtlasResponse([], CONTEXT, 'Can I get a coffee?', 'solon', { voiceCall: true, memory: MEMORY });
        for (const key of MEMORY_KEYS) expect(payload()).not.toHaveProperty(key);
        expect(payload()).not.toHaveProperty('client_caps');
        await getAtlasResponse([], CONTEXT, 'Hello', 'atlas', { voiceCall: true, memory: MEMORY });
        for (const key of MEMORY_KEYS) expect(payload()).not.toHaveProperty(key);
    });

    it('a roast turn sends no memory fields and no memory cap', async () => {
        await getAtlasResponse([], CONTEXT, 'roast me', 'atlas', { roastMode: true, roastLevel: 3, memory: MEMORY });
        for (const key of MEMORY_KEYS) expect(payload()).not.toHaveProperty(key);
        expect(payload().roast_mode).toBe(true);
        expect(payload().client_caps).not.toContain('memory.v1');
        expect(payload().client_caps).not.toContain('memory.v2');
    });
});

describe('response envelope', () => {
    const reply = (envelope: object, body: object = {}) =>
        invokeMock.mockResolvedValue({ data: { result: JSON.stringify(envelope), ...body }, error: null } as never);

    it('parses the memory block into client-only metadata, with the turn ref', async () => {
        reply({
            type: 'chat', text_reply: 'Got it.',
            memory: { state: 'on', saved: [{ id: FOCUS, fact: 'Tuition payment due', revision: 1 }], write_failed: false },
        });
        const res = await getAtlasResponse([], CONTEXT, 'I owe tuition', 'atlas', { memory: MEMORY });
        if (isAtlasErrorReply(res)) throw new Error('unexpected error reply');
        expect(res.memory?.saved).toHaveLength(1);
        expect(res.memory_turn_ref).toBe('turn-ref-12345678');
    });

    it('also reads the block from the response body sibling', async () => {
        reply({ type: 'chat', text_reply: 'Got it.' }, { memory: { state: 'on', write_failed: true } });
        const res = await getAtlasResponse([], CONTEXT, 'I owe tuition', 'atlas', { memory: MEMORY });
        if (isAtlasErrorReply(res)) throw new Error('unexpected error reply');
        expect(res.memory?.write_failed).toBe(true);
    });

    it('a malformed block is ignored', async () => {
        reply({ type: 'chat', text_reply: 'Hi', memory: 'saved!' });
        const res = await getAtlasResponse([], CONTEXT, 'hi', 'atlas', { memory: MEMORY });
        if (isAtlasErrorReply(res)) throw new Error('unexpected error reply');
        expect(res.memory ?? null).toBeNull();
    });

    it('is ignored on a turn that never asked for memory (Solon, roast, no opts)', async () => {
        const block = { state: 'on', saved: [{ id: FOCUS, fact: 'Tuition payment due', revision: 1 }] };
        reply({ type: 'chat', text_reply: 'Hi', memory: block });
        for (const [persona, opts] of [['solon', { memory: MEMORY }], ['atlas', { roastMode: true, memory: MEMORY }], ['atlas', undefined]] as const) {
            const res = await getAtlasResponse([], CONTEXT, 'hi', persona, opts as never);
            if (isAtlasErrorReply(res)) throw new Error('unexpected error reply');
            expect(res.memory ?? null).toBeNull();
        }
    });
});
