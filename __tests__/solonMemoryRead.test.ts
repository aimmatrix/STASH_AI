// Solon reads the user's saved memories on a text turn, read-only (owner
// decision, 28 Oct 2026). Off for any build that does not declare the read cap,
// off when the user's memory is off, never on a call, and never a write path.
import { buildAtlasRequest, deriveAtlasTurn, type AtlasTurnInput } from '../supabase/functions/_shared/atlasPrompt';
import { finalizeAtlasResponse } from '../supabase/functions/_shared/atlasResponse';
import { isMemoryEligibleTurn, isSolonMemoryReadTurn, type MemoryRow } from '../supabase/functions/_shared/atlasMemory';
import { SOLON_MEMORY_READ_CAP } from '../supabase/functions/_shared/clientCaps';

const TODAY = '2026-10-28';
const row = (over: Partial<MemoryRow> = {}): MemoryRow => ({
    id: 'aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa', kind: 'commitment', fact: 'Tuition payment due', subject: 'tuition', amount: 2000, currency_code: 'GBP',
    due_date: '2026-11-15', due_text: '15 November', due_precision: 'exact', recurrence: null, certainty: 'stated',
    status: 'active', revision: 1, linked_record_kind: null, linked_record_id: null, suggestion_dismissed_at: null,
    created_at: '2026-10-01T10:00:00Z', updated_at: '2026-10-01T10:00:00Z', ...over,
});
const CAPS = ['envelope.v1', 'type.chat', 'verdict.v1', 'proposal.log_transaction', SOLON_MEMORY_READ_CAP];
const turn = (over: Partial<AtlasTurnInput> = {}): AtlasTurnInput => ({
    persona: 'solon', voiceCall: false, userMessage: 'Can I buy a £180 jacket? How is my tuition looking?', history: [],
    contextJSON: JSON.stringify({ currency: 'GBP', current_date: TODAY, wallet_balance: '£100', true_safe_to_spend: '£90', safe_to_spend_today: '£10', cashflow: { cycle_days_remaining: 7 } }),
    regionCode: 'GB', currencyCode: 'GBP', currencySymbol: '£', affordabilityEnabled: false, nearbyMode: 'off', hasLocation: false,
    halalOnly: false, roastMode: false, shoppingListAttached: false, coachIntensity: 'balanced', solonCharacter: 'desi_aunty',
    languageDirective: '', now: Date.parse('2026-10-28T12:00:00Z'), clientCaps: CAPS,
    memory: { state: 'on', rows: [row()], focusId: null, todayIso: TODAY }, ...over,
});

describe('Solon memory, read-only', () => {
    it('eligibility: Solon text with the read cap only; Atlas memory eligibility is unchanged', () => {
        const caps = new Set(CAPS);
        expect(isSolonMemoryReadTurn({ action: 'atlas_chat', persona: 'solon', voiceCall: false, roastMode: false, caps })).toBe(true);
        expect(isSolonMemoryReadTurn({ action: 'atlas_chat', persona: 'solon', voiceCall: true, roastMode: false, caps })).toBe(false);
        expect(isSolonMemoryReadTurn({ action: 'atlas_chat', persona: 'solon', voiceCall: false, roastMode: false, caps: new Set(['memory.v1']) })).toBe(false);
        expect(isSolonMemoryReadTurn({ action: 'atlas_chat', persona: 'atlas', voiceCall: false, roastMode: false, caps })).toBe(false);
        expect(isMemoryEligibleTurn({ action: 'atlas_chat', persona: 'solon', voiceCall: false, roastMode: false, caps })).toBe(false);
    });

    it('shows a relevant memory with read-only rules, and the computed decision is untouched', () => {
        const withMemory = deriveAtlasTurn(turn());
        const without = deriveAtlasTurn(turn({ memory: undefined }));
        expect(withMemory.solonMemory?.selected.map((m) => m.fact)).toEqual(['Tuition payment due']);
        expect(withMemory.memory).toBeNull();
        expect(JSON.stringify(withMemory.purchaseCheck)).toBe(JSON.stringify(without.purchaseCheck));
        const prompt = buildAtlasRequest(turn(), { model: 'gemini-3.8-flash' }).systemInstruction;
        expect(prompt).toContain('WHAT THEY TOLD STASH BEFORE');
        expect(prompt).toContain('Tuition payment due');
        expect(prompt).toContain('a remembered amount is never money they have now');
        expect(prompt).toContain('tell them it is in Profile → Atlas memory');
        expect(prompt).not.toContain('memory_ops');
        expect(prompt).not.toContain('MEMORY CAPTURE');
    });

    it('nothing when memory is off, undecided or unavailable, on a call, or for a build without the cap', () => {
        for (const state of ['off', 'undecided', 'unavailable'] as const) {
            expect(deriveAtlasTurn(turn({ memory: { state, rows: [row()], focusId: null, todayIso: TODAY } })).solonMemory).toBeNull();
        }
        expect(deriveAtlasTurn(turn({ memory: { state: 'paused', rows: [row()], focusId: null, todayIso: TODAY } })).solonMemory).not.toBeNull();
        expect(deriveAtlasTurn(turn({ voiceCall: true })).solonMemory).toBeNull();
        expect(deriveAtlasTurn(turn({ clientCaps: CAPS.filter((c) => c !== SOLON_MEMORY_READ_CAP) })).solonMemory).toBeNull();
        expect(buildAtlasRequest(turn({ clientCaps: CAPS.filter((c) => c !== SOLON_MEMORY_READ_CAP) }), { model: 'gemini-3.8-flash' }).systemInstruction).not.toContain('WHAT THEY TOLD STASH BEFORE');
    });

    it('the finalizer never writes, and a claimed save is not let through', () => {
        const out = finalizeAtlasResponse({ path: 'json', text: JSON.stringify({ type: 'chat', text_reply: "I've saved that you want the jacket.", verdict: null, action_proposal: null, memory_ops: [{ op: 'save', kind: 'preference', fact: 'wants jacket' }] }) } as never, turn({ userMessage: 'remember I want the jacket' }));
        const env = JSON.parse(out.envelope);
        expect(env).not.toHaveProperty('memory_ops');
        expect(env).not.toHaveProperty('memory');
        expect(env.text_reply).not.toMatch(/I've saved/);
    });
});
