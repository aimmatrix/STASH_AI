/**
 * Roast me never sees saved memories, in any prompt the turn builds (review,
 * 29 Oct, finding 2). The balanced-voice retry after a blocked or
 * floor-breaking roast used to rebuild the turn at 'balanced', which made
 * isSolonMemoryReadTurn true and put the saved commitments into the retry
 * prompt; and the proxy decided the memory read before it knew the stored
 * style, so the rows were loaded for a Roast me turn in the first place.
 */
import fs from 'fs';
import path from 'path';
import { buildAtlasRequest, type AtlasTurnInput } from '../supabase/functions/_shared/atlasPrompt';
import { balancedRetryTurn } from '../supabase/functions/_shared/atlasReplyRetry';
import { SOLON_MEMORY_READ_CAP } from '../supabase/functions/_shared/clientCaps';
import type { MemoryRow } from '../supabase/functions/_shared/atlasMemory';

const TODAY = '2026-10-28';
const ROW: MemoryRow = {
    id: 'aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa', kind: 'commitment', fact: 'Tuition payment due', subject: 'tuition', amount: 2000, currency_code: 'GBP',
    due_date: '2026-11-15', due_text: '15 November', due_precision: 'exact', recurrence: null, certainty: 'stated',
    status: 'active', revision: 1, linked_record_kind: null, linked_record_id: null, suggestion_dismissed_at: null,
    created_at: '2026-10-01T10:00:00Z', updated_at: '2026-10-01T10:00:00Z',
} as MemoryRow;
const MEMORY_HEADER = 'WHAT THEY TOLD STASH BEFORE';

function turn(over: Partial<AtlasTurnInput> = {}): AtlasTurnInput {
    return {
        persona: 'solon', voiceCall: false, userMessage: 'Roast my spending this week, how is my tuition looking?', history: [],
        contextJSON: JSON.stringify({ currency: 'GBP', current_date: TODAY, wallet_balance: '£100', true_safe_to_spend: '£90', safe_to_spend_today: '£10', cashflow: { cycle_days_remaining: 7 } }),
        regionCode: 'GB', currencyCode: 'GBP', currencySymbol: '£', affordabilityEnabled: false, nearbyMode: 'off', hasLocation: false,
        halalOnly: false, roastMode: false, shoppingListAttached: false, coachIntensity: 'roast', solonCharacter: 'solon',
        languageDirective: '', now: Date.parse('2026-10-28T12:00:00Z'),
        clientCaps: ['envelope.v1', 'type.chat', 'verdict.v1', SOLON_MEMORY_READ_CAP],
        memory: { state: 'on', rows: [ROW], focusId: null, todayIso: TODAY } as never,
        ...over,
    } as AtlasTurnInput;
}
const prompt = (t: AtlasTurnInput) => buildAtlasRequest(t, { model: 'gemini-3.8-flash' }).systemInstruction;

describe('Solon Roast me and saved memories', () => {
    it('the memory block is real: a balanced Solon turn with the read cap gets it', () => {
        const p = prompt(turn({ coachIntensity: 'balanced' }));
        expect(p).toContain(MEMORY_HEADER);
        expect(p).toContain('Tuition payment due');
    });

    it('the roast prompt carries no saved memory', () => {
        const p = prompt(turn());
        expect(p).not.toContain(MEMORY_HEADER);
        expect(p).not.toContain('Tuition payment due');
    });

    it('the balanced-voice retry of a Roast me turn carries no saved memory either', () => {
        const retry = balancedRetryTurn(turn());
        expect(retry.coachIntensity).toBe('balanced');
        expect(retry.memory).toBeUndefined();
        const p = prompt(retry);
        expect(p).not.toContain(MEMORY_HEADER);
        expect(p).not.toContain('Tuition payment due');
        // Only the voice changed: the retry is the plain balanced prompt without memory.
        expect(p).toBe(prompt(turn({ coachIntensity: 'balanced', memory: undefined })));
    });

    it('a retry of a turn that was not Roast me keeps its memory (the helper only changes the voice)', () => {
        const direct = turn({ coachIntensity: 'direct' });
        expect(balancedRetryTurn(direct).memory).toBe(direct.memory);
    });

    describe('gemini-proxy', () => {
        const source = fs.readFileSync(path.join(process.cwd(), 'supabase/functions/gemini-proxy/index.ts'), 'utf8');
        it('re-checks the Solon read gate with the stored style before loading any row', () => {
            const loadStart = source.indexOf('const memoryLoad: Promise<');
            const firstRead = source.indexOf('loadMemoryContextV2(', loadStart);
            const gate = source.indexOf("persona === 'solon' && !isSolonMemoryReadTurn({ ...memoryEligibility, solonCoachIntensity: await getProfileCoachIntensity() })", loadStart);
            expect(loadStart).toBeGreaterThan(-1);
            expect(gate).toBeGreaterThan(loadStart);
            expect(gate).toBeLessThan(firstRead);
        });
        it('builds the balanced retry with balancedRetryTurn, never by spreading coachIntensity alone', () => {
            expect(source).toContain('buildAtlasRequest(balancedRetryTurn(atlasTurn), { model: atlasModel })');
            expect(source).not.toMatch(/\{\s*\.\.\.atlasTurn,\s*coachIntensity:\s*'balanced'\s*\}/);
        });
    });
});
