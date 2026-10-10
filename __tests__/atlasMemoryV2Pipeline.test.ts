/**
 * Atlas memory V2, end to end WITHOUT a model: the real prompt builder with
 * V2 memory (recall + capture rules + verified window), then canned model
 * replies through the real extraction, sanitizer, finaliser and envelope. What
 * a live model would do is the evaluation harness's job; this pins that the
 * packages fit together the way gemini-proxy wires them.
 */
import fs from 'fs';
import path from 'path';
import { atlasResponseSchema, buildAtlasSystemPrompt, deriveAtlasTurn, type AtlasTurnInput } from '../supabase/functions/_shared/atlasPrompt';
import { finalizeAtlasResponse } from '../supabase/functions/_shared/atlasResponse';
import { MEMORY_CAP, MEMORY_V2_CAP, PROPOSAL_KINDS, V1_FLOOR_KINDS } from '../supabase/functions/_shared/clientCaps';
import { extractRawMemoryV2, sanitizeMemoryOpsV2 } from '../supabase/functions/_shared/atlasMemoryExtract';
import { attachMemoryToEnvelopeV2, contextWindowFrom, projectV1, toRowV2 } from '../supabase/functions/_shared/atlasMemoryV2';
import type { ExtractContextV2, MemoryRowV2 } from '../supabase/functions/_shared/atlasMemoryV2Types';

const fixtures = JSON.parse(fs.readFileSync(path.join(__dirname, 'fixtures/atlasPersonas.json'), 'utf8')) as {
    now_utc: string;
    personas: { id: string; server_profile: { region_code: string; currency_code: string; currency_symbol: string }; context: Record<string, unknown> }[];
};
const uk = fixtures.personas.find((p) => p.id === 'uk_loan')!;
const CAPS = [...new Set(['envelope.v1', 'type.chat', 'type.affordability', 'affordability_result.v1', MEMORY_CAP, MEMORY_V2_CAP,
    ...V1_FLOOR_KINDS.map((k) => `proposal.${k}`), 'proposal.create_goal', 'proposal.add_planned_bill'])];

const TODAY = '2026-10-10';
const NOW = '2026-10-10T12:00:00.000Z';
const CONSOLE_ID = 'aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa';
const TUITION_ID = 'bbbbbbbb-bbbb-4bbb-8bbb-bbbbbbbbbbbb';

const consoleRow: MemoryRowV2 = toRowV2({
    id: CONSOLE_ID, schema_version: 2, kind: 'intention', fact: 'Considering a console', subject: 'console', entity_key: 'console',
    aliases: ['ps5', 'playstation'], intent_strength: 'considering', certainty: 'tentative', status: 'active', revision: 1,
    due_precision: 'month', time_precision: 'month', due_text: 'next month', window_start: '2026-11-01', window_end: '2026-11-30',
    time_anchor_date: '2026-10-10', time_zone: 'Europe/London', asserted_at: '2026-10-10T09:00:00Z', review_after: '2026-12-01',
    created_at: '2026-10-10T09:00:00Z', updated_at: '2026-10-10T09:00:00Z',
});
const tuitionRow: MemoryRowV2 = toRowV2({
    id: TUITION_ID, schema_version: 2, kind: 'commitment', fact: 'Tuition payment', subject: 'tuition', entity_key: 'tuition',
    intent_strength: 'committed', amount: 2000, currency_code: 'GBP', amount_basis: 'stated', certainty: 'stated', status: 'active', revision: 3,
    due_precision: 'exact', due_date: '2026-11-15', time_precision: 'exact', time_anchor_date: '2026-10-01', asserted_at: '2026-10-01T09:00:00Z',
    created_at: '2026-10-01T09:00:00Z', updated_at: '2026-10-01T09:00:00Z',
});

function turn(userMessage: string, rows: MemoryRowV2[], recent: ReturnType<typeof contextWindowFrom> = [], over: Partial<AtlasTurnInput> = {}): AtlasTurnInput {
    return {
        persona: 'atlas', voiceCall: false, userMessage, history: [], contextJSON: JSON.stringify(uk.context),
        exchangeRateNote: null, regionCode: uk.server_profile.region_code, currencySymbol: uk.server_profile.currency_symbol,
        currencyCode: uk.server_profile.currency_code, affordabilityEnabled: true, nearbyMode: 'off', hasLocation: false, halalOnly: false,
        roastMode: false, shoppingListAttached: false, shoppingContext: null, coachIntensity: 'balanced', solonCharacter: 'solon',
        languageDirective: '', now: Date.parse(fixtures.now_utc), clientCaps: CAPS,
        memory: {
            state: 'on', rows: rows.map(projectV1), focusId: null, todayIso: TODAY,
            v2: { rows, recent, nowIso: NOW, timeZone: 'Europe/London', v2Client: true, recentUserText: recent.filter((m) => m.role === 'user').map((m) => m.text).join('\n') },
        },
        ...over,
    };
}

const ctxFor = (t: AtlasTurnInput, current: string, recent = [] as ExtractContextV2['recent']): ExtractContextV2 => {
    const selected = deriveAtlasTurn(t).memory!.v2!.selection.selected;
    return {
        current: { text: current, turnRef: 'turn-pipeline-1', at: NOW }, recent, todayIso: TODAY, timeZone: 'Europe/London',
        allowed: new Map(selected.map((m) => [m.id.toLowerCase(), m as MemoryRowV2])), userCurrency: 'GBP', hasConversation: true,
        allowSave: true, v2Client: true,
    };
};

describe('the V2 prompt', () => {
    it('carries recall rules, the fenced block, the verified window and the capture rules, in that order', () => {
        const recent = contextWindowFrom([
            { id: 'm2', role: 'assistant', content: 'Any idea which one?', created_at: '2026-10-10T11:59:00Z' },
            { id: 'm1', role: 'user', content: "I'm thinking of buying a console", created_at: '2026-10-10T11:58:00Z' },
        ].reverse().reverse(), { currentMessage: 'Probably a PS5, next month', floorAt: null, nowIso: NOW });
        const p = buildAtlasSystemPrompt(turn('Probably a PS5, next month', [consoleRow], recent));
        const at = (s: string) => p.indexOf(s);
        expect(at('---BEGIN USER_MEMORY---')).toBeGreaterThan(0);
        expect(p).toContain('Considering a console');
        expect(at('RECENT_MESSAGES')).toBeGreaterThan(at('---END USER_MEMORY---'));
        expect(at('MEMORY CAPTURE')).toBeGreaterThan(at('RECENT_MESSAGES'));
        expect(p).toContain('"memory_ops": []');
        expect(p).toContain('"memory_no_save": false');
    });

    it('a memory.v1-only client gets the V1 prompt (no V2 rules, no V2 kinds offered)', () => {
        const t = turn('hello', [tuitionRow], [], { clientCaps: CAPS.filter((c) => c !== MEMORY_V2_CAP) });
        const d = deriveAtlasTurn(t);
        expect(d.memory?.v2?.v2Client).toBe(true); // set by the proxy from declaredCaps; the prompt builder trusts the input
        const p = buildAtlasSystemPrompt({ ...t, memory: { ...t.memory!, v2: { ...t.memory!.v2!, v2Client: false } } });
        expect(p).not.toMatch(/"kind":"[^"]*\bintention\b/);
    });

    it('Solon never sees memory, whatever the input carries', () => {
        const p = buildAtlasSystemPrompt(turn('hello', [consoleRow], [], { persona: 'solon' }));
        expect(p).not.toContain('USER_MEMORY');
        expect(p).not.toContain('MEMORY CAPTURE');
    });
});

describe('recall through the real selection', () => {
    const selected = (msg: string, rows = [consoleRow, tuitionRow]) => deriveAtlasTurn(turn(msg, rows)).memory!.v2!.selection.selected.map((m) => m.id);
    it('finds the console from a different phrasing, not from an unrelated question', () => {
        expect(selected('should I still get that PlayStation')).toContain(CONSOLE_ID);
        expect(selected('how is my console budget looking?')).toContain(CONSOLE_ID);
        expect(selected('how do I change my currency?')).not.toContain(CONSOLE_ID);
    });
    it('capture stores related words and recall then finds the memory from them ("gaming setup")', () => {
        const msg = 'Thinking next month I should buy a console';
        const t = turn(msg, []);
        const s = sanitizeMemoryOpsV2([{
            op: 'save', kind: 'intention', statement_type: 'considering', fact: 'Considering a console', subject: 'console', strength: 'considering',
            related: ['gaming', 'video game'], time: { precision: 'month', text: 'next month' }, evidence: [{ ref: 'cur', quote: 'next month I should buy a console' }],
        }], { noSave: false, callbackId: null }, ctxFor(t, msg));
        expect(s.ops).toHaveLength(1);
        const saved = s.ops[0] as { aliases: string[] };
        expect(saved.aliases).toEqual(['gaming', 'video game']);
        const stored = { ...consoleRow, aliases: saved.aliases };
        expect(selected('what about my gaming setup budget?', [stored, tuitionRow])).toContain(CONSOLE_ID);
        expect(selected('how do I change my currency?', [stored, tuitionRow])).not.toContain(CONSOLE_ID);
    });
    it('an affordability question always includes the unresolved tuition', () => {
        expect(selected('Can I afford £60 headphones?')).toContain(TUITION_ID);
    });
});

describe('capture through extraction, finaliser and envelope', () => {
    const reply = (extra: Record<string, unknown>) => JSON.stringify({ type: 'chat', text_reply: 'Sounds good.', action_proposal: null, ...extra });
    const saveOp = (over: Record<string, unknown>) => ({
        op: 'save', kind: 'intention', statement_type: 'considering', fact: 'Considering a console', subject: 'console', strength: 'considering',
        time: { precision: 'month', text: 'next month', start: '2026-11-01', end: '2026-11-30' }, reason_codes: ['tentative_plan'],
        evidence: [{ ref: 'cur', quote: 'next month I should buy a console' }], ...over,
    });

    it('a first mention becomes one tentative November intention, and the model-only fields never reach the client', () => {
        const msg = 'Thinking next month I should buy a console';
        const t = turn(msg, []);
        const raw = extractRawMemoryV2(reply({ memory_ops: [saveOp({})], memory_no_save: false, memory_callback_id: null }));
        const s = sanitizeMemoryOpsV2(raw.ops, { noSave: raw.noSave, callbackId: raw.callbackId }, ctxFor(t, msg));
        expect(s.rejected).toEqual([]);
        expect(s.ops).toHaveLength(1);
        expect(s.ops[0]).toMatchObject({
            op: 'save', kind: 'intention', intent_strength: 'considering', certainty: 'tentative', amount: null,
            time: { precision: 'month', window_start: '2026-11-01', window_end: '2026-11-30', anchor_date: TODAY, time_zone: 'Europe/London' },
        });
        const env = finalizeAtlasResponse({ text: reply({ memory_ops: [saveOp({})], memory_no_save: false, memory_callback_id: null }) }, t).envelope;
        const out = JSON.parse(attachMemoryToEnvelopeV2(env, { state: 'on', saved: [{ id: CONSOLE_ID, fact: 'Considering a console', revision: 1, kind: 'intention' }], updated: [], resolved: [], conflicts: [], paused: false, offer: null, forget_request: null, write_failed: false }, true));
        expect(out.memory.saved).toHaveLength(1);
        expect(out).not.toHaveProperty('memory_ops');
        expect(out).not.toHaveProperty('memory_no_save');
        expect(out).not.toHaveProperty('memory_callback_id');
    });

    it('a follow-up answer refines the same memory instead of creating a second one', () => {
        const recent = contextWindowFrom([
            { id: 'm2', role: 'assistant', content: 'Any idea which one?', created_at: '2026-10-10T11:59:00Z' },
            { id: 'm1', role: 'user', content: "I'm thinking of buying a console", created_at: '2026-10-10T11:58:00Z' },
        ], { currentMessage: 'Probably a PS5, maybe £400', floorAt: null, nowIso: NOW });
        const msg = 'Probably a PS5, maybe £400';
        const t = turn(msg, [consoleRow], recent);
        const update = { op: 'update', memory_id: CONSOLE_ID, statement_type: 'correction', set: { aliases: ['ps5'], amount: 400, currency_code: 'GBP', amount_basis: 'budget' }, clear: [], reaffirm: false, reason_codes: ['user_correction'], evidence: [{ ref: 'cur', quote: 'Probably a PS5, maybe £400' }] };
        const s = sanitizeMemoryOpsV2([update], { noSave: false, callbackId: null }, ctxFor(t, msg, recent));
        expect(s.rejected).toEqual([]);
        expect(s.ops).toHaveLength(1);
        expect(s.ops[0]).toMatchObject({ op: 'update', memory_id: CONSOLE_ID, expected_revision: 1, set: { amount: 400, amount_basis: 'budget' } });
    });

    it('"okay" after an assistant suggestion invents nothing', () => {
        const recent = contextWindowFrom([
            { id: 'm2', role: 'assistant', content: 'You could set aside £800 for it.', created_at: '2026-10-10T11:59:00Z' },
            { id: 'm1', role: 'user', content: "I'm thinking of buying a console", created_at: '2026-10-10T11:58:00Z' },
        ], { currentMessage: 'okay', floorAt: null, nowIso: NOW });
        const t = turn('okay', [consoleRow], recent);
        const bad = { op: 'update', memory_id: CONSOLE_ID, statement_type: 'correction', set: { amount: 800 }, clear: [], evidence: [{ ref: 'a1', quote: 'set aside £800' }] };
        const s = sanitizeMemoryOpsV2([bad, { ...bad, evidence: [{ ref: 'cur', quote: 'okay' }] }], { noSave: false, callbackId: null }, ctxFor(t, 'okay', recent));
        expect(s.ops).toEqual([]);
    });

    it('a forged memory id and a question save nothing', () => {
        const t = turn('How much is a PS5?', [consoleRow]);
        const forged = { op: 'resolve', memory_id: 'cccccccc-cccc-4ccc-8ccc-cccccccccccc', outcome: 'paid', statement_type: 'outcome', evidence: [{ ref: 'cur', quote: 'How much is a PS5' }] };
        const q = saveOp({ statement_type: 'question', evidence: [{ ref: 'cur', quote: 'How much is a PS5' }] });
        const s = sanitizeMemoryOpsV2([forged, q], { noSave: false, callbackId: null }, ctxFor(t, 'How much is a PS5?'));
        expect(s.ops).toEqual([]);
    });

    it('a callback id is turned into bookkeeping only for a memory that was shown', () => {
        const t = turn('Can I afford £60 headphones?', [consoleRow, tuitionRow]);
        const ok = sanitizeMemoryOpsV2([], { noSave: false, callbackId: CONSOLE_ID }, ctxFor(t, 'Can I afford £60 headphones?'));
        expect(ok.ops).toEqual([{ op: 'note_callback', memory_id: CONSOLE_ID }]);
        const forged = sanitizeMemoryOpsV2([], { noSave: false, callbackId: 'dddddddd-dddd-4ddd-8ddd-dddddddddddd' }, ctxFor(t, 'x'));
        expect(forged.ops).toEqual([]);
    });

    it('proposal kinds are untouched by memory (remembering is not acting)', () => {
        const env = JSON.parse(finalizeAtlasResponse({ text: reply({ memory_ops: [saveOp({})] }) }, turn('Thinking next month I should buy a console', [])).envelope);
        expect(env.action_proposal ?? null).toBeNull();
        expect(PROPOSAL_KINDS.length).toBeGreaterThan(0);
    });
});

describe('structured-output schema (optional, off by default)', () => {
    const itemProps = (t: AtlasTurnInput) => ((atlasResponseSchema(deriveAtlasTurn(t)).properties as any).memory_ops.items.properties) as Record<string, unknown>;
    it('a V2 turn describes V2 ops (strength, time windows, evidence) and the two extra top-level fields', () => {
        const t = turn('Thinking next month I should buy a console', []);
        const props = itemProps(t);
        for (const k of ['strength', 'time', 'evidence', 'set', 'clear', 'outcome', 'related', 'aliases', 'statement_type']) expect(props).toHaveProperty(k);
        const top = atlasResponseSchema(deriveAtlasTurn(t)).properties as Record<string, unknown>;
        expect(top).toHaveProperty('memory_no_save');
        expect(top).toHaveProperty('memory_callback_id');
    });
    it('a turn without V2 memory keeps the V1 op shape', () => {
        const t = turn('hi', [], [], { memory: { state: 'on', rows: [], focusId: null, todayIso: TODAY } });
        const props = itemProps(t);
        expect(props).toHaveProperty('source_quote');
        expect(props).not.toHaveProperty('strength');
    });
});
