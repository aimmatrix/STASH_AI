// Memory reaches every model provider. memory.ts and memoryTurn.ts are deterministic (no model
// call), so the only place a model sees memory is the CONTEXT block built in brain/prompt.ts:
// knownAboutUser, plus the sentence in the shared system prompt that explains it. These tests
// drive the real OpenAI, Claude and Gemini clients over a fake fetch (no network, no keys) and
// check the memory line is in the system prompt each one sends, through the router and directly.
import { describe, expect, it } from 'vitest';
import { createStore } from '../src/store/store';
import { createClock } from '../src/clock';
import { createRecordingSender } from '../src/transport/outbox';
import { signUp } from './support/signUp';
import { handleInbound } from '../src/brain/router';
import { buildChatContext, refresh } from '../src/brain/context';
import { captureMemories, memoryLines } from '../src/brain/memory';
import { SYSTEM_PROMPT, buildClassifySystemPrompt, buildReplySystemPrompt, contextForPrompt } from '../src/brain/prompt';
import { createOpenAiClient } from '../src/brain/openai';
import { createClaudeClient } from '../src/brain/claude';
import { createGeminiClient } from '../src/brain/gemini';
import { chainLlm } from '../src/brain/llm';
import type { Deps, LlmClient, UserState } from '../src/types';

const NOW = new Date('2026-11-09T10:00:00Z');
const REPLY = 'You have £230 this week, so a normal week is fine.'; // (hardening round 4: an open question carries it, not an afford one)

type Maker = (fetchImpl: typeof fetch) => LlmClient;
const PROVIDERS: [string, Maker, (body: any) => string][] = [
  ['openai', (f) => createOpenAiClient({ apiKey: 'k', model: 'gpt-4o-mini', fetchImpl: f }), (b) => b.messages[0].content],
  ['claude', (f) => createClaudeClient({ apiKey: 'k', model: 'claude-opus-5-5', fetchImpl: f }), (b) => b.system],
  ['gemini', (f) => createGeminiClient({ apiKey: 'k', model: 'gemini-2.5-flash', fetchImpl: f }), (b) => b.systemInstruction.parts[0].text],
];

const json = (b: unknown) => new Response(JSON.stringify(b), { status: 200, headers: { 'content-type': 'application/json' } });
/** A reply in the shape each provider returns it. */
function answer(provider: string, text: string): Response {
  if (provider === 'openai') return json({ choices: [{ message: { content: text }, finish_reason: 'stop' }] });
  if (provider === 'claude') return json({ id: 'm', type: 'message', role: 'assistant', model: 'x', stop_reason: 'end_turn', content: [{ type: 'text', text }], usage: { input_tokens: 1, output_tokens: 1 } });
  return json({ candidates: [{ content: { parts: [{ text }] } }] });
}

function recorder(provider: string) {
  const bodies: any[] = [];
  const fn = (async (_url: string | URL | Request, init?: RequestInit) => {
    bodies.push(JSON.parse(String(init?.body)));
    return answer(provider, REPLY);
  }) as typeof fetch;
  return { fn, bodies };
}

async function userWithMemory(llm: LlmClient | null) {
  const store = createStore();
  const clock = createClock('2026-11-09T10:00:00Z');
  const deps: Deps = { store, clock, llm, send: createRecordingSender(store, clock) };
  const { userId } = await signUp(deps, { name: 'Sam', phone: '+447700900123', personaId: 'sam', consent: true });
  const state = store.require(userId);
  for (const q of state.questions) q.status = 'skipped';
  state.memories = [];
  captureMemories(state.memories, 'just got back from uni', '2026-11-09', NOW);
  captureMemories(state.memories, 'going out friday', '2026-11-09', NOW);
  return { deps, state, userId };
}

const CONTEXT_LINES = ['Night out on Fri', 'University student'];

describe('memory in the shared prompt', () => {
  it('the CONTEXT block lists what they told Stash, as words, and is empty with no memory', async () => {
    const { state } = await userWithMemory(null);
    const ctx = buildChatContext(state, refresh(state, NOW));
    expect(ctx.memory).toEqual(CONTEXT_LINES);
    expect(contextForPrompt(ctx).knownAboutUser).toEqual(CONTEXT_LINES);
    expect(memoryLines([], '2026-11-09')).toEqual([]);
    const bare = buildChatContext({ ...state, memories: undefined } as UserState, refresh(state, NOW));
    expect(contextForPrompt(bare).knownAboutUser).toEqual([]);
  });

  it('the one system prompt explains knownAboutUser and keeps replies short, in the user\'s currency', () => {
    expect(SYSTEM_PROMPT).toContain('knownAboutUser is what they told you before');
    // Quality push (17 Nov 2026): length now follows the person's replyStyle (short / normal / detailed), normal about 60 words.
    expect(SYSTEM_PROMPT).toContain('Length follows replyStyle.length: short = one line; normal = up to about 60 words');
    expect(SYSTEM_PROMPT).toContain('WhatsApp or iMessage');
    expect(SYSTEM_PROMPT).toContain('(£ or ₦)');
  });
});

describe.each(PROVIDERS)('memory reaches %s', (provider, make, systemOf) => {
  it('reply: the system prompt carries the shared text and the memory lines', async () => {
    const { state } = await userWithMemory(null);
    const ctx = buildChatContext(state, refresh(state, NOW));
    const { fn, bodies } = recorder(provider);
    expect(await make(fn).reply('can I afford a £60 jacket?', ctx)).toBe(REPLY);
    const system = systemOf(bodies[0]);
    expect(system.startsWith(SYSTEM_PROMPT)).toBe(true);
    expect(system).toBe(buildReplySystemPrompt(ctx));
    expect(system).toContain('"knownAboutUser":["Night out on Fri","University student"]');
  });

  it('classify: the intent prompt carries the memory lines too', async () => {
    const { state } = await userWithMemory(null);
    const ctx = buildChatContext(state, refresh(state, NOW));
    const { fn, bodies } = recorder(provider);
    await make(fn).classify('hmm', ctx);
    const system = systemOf(bodies[0]);
    expect(system).toBe(buildClassifySystemPrompt(ctx));
    expect(system).toContain('"knownAboutUser":["Night out on Fri","University student"]');
  });

  it('through the router: a real question reaches the client with the memory in its system prompt', async () => {
    const { fn, bodies } = recorder(provider);
    const { deps, userId } = await userWithMemory(make(fn));
    const out = await handleInbound(deps, { userId, text: 'is it normal to want a takeaway tonight?', channel: 'simulator' }); // (hardening round 4: an afford answer no longer calls a model, so an open question reaches it)
    expect(out.map((m) => m.text)).toEqual([REPLY]);
    const replyCall = bodies.map(systemOf).find((s) => s.startsWith(SYSTEM_PROMPT));
    expect(replyCall).toBeDefined();
    expect(replyCall).toContain('"knownAboutUser":["Night out on Fri","University student"]');
  });
});

describe('memory with the provider chain', () => {
  it('a failing first provider falls through to the next, and the second still sees the memory', async () => {
    const failing = (async () => { throw new Error('network down'); }) as typeof fetch;
    const second = recorder('claude');
    const { deps, userId } = await userWithMemory(
      chainLlm([createOpenAiClient({ apiKey: 'k', model: 'gpt-4o-mini', fetchImpl: failing }), createClaudeClient({ apiKey: 'k', model: 'claude-opus-5-5', fetchImpl: second.fn })]),
    );
    const out = await handleInbound(deps, { userId, text: 'is it normal to want a takeaway tonight?', channel: 'simulator' }); // (hardening round 4: an afford answer no longer calls a model, so an open question reaches it)
    expect(out.map((m) => m.text)).toEqual([REPLY]);
    expect(second.bodies.at(-1).system).toContain('"knownAboutUser":["Night out on Fri","University student"]');
  });

  it('memoryTurn and the scheduler make no model call: a plan and an evening-before text work with no LLM at all', async () => {
    const calls: string[] = [];
    const spy: LlmClient = {
      classify: async () => { calls.push('classify'); return null; },
      reply: async () => { calls.push('reply'); return null; },
      categorise: async () => { calls.push('categorise'); return null; },
    } as LlmClient;
    const { deps, userId } = await userWithMemory(spy);
    const out = await handleInbound(deps, { userId, text: 'drinks tomorrow night', channel: 'simulator' });
    expect(out[0].text).toMatch(/drinks tomorrow/i);
    expect(calls).toEqual([]);
  });
});
