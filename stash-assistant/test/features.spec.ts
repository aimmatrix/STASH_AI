// Task 9.1 (run 7): the feature switches, the search limits, and proof that the new shared names change nothing yet.
//   - every run 7 flag is off unless its value is exactly '1';
//   - .env.example names the flags, PARALLEL_API_KEY and the search limits, with no value filled in;
//   - the new intents are never produced (rules or model) and a model answer naming one is treated exactly like 'unknown';
//   - a new flow found in a save is dropped and the message is read as a fresh one; the new outbound kinds are window only.
import { readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';
import { FEATURE_FLAGS, SEARCH_LIMIT_DEFAULTS, featureOn, searchLimits } from '../src/features';
import { INTENT_TYPES, intentLabel, parseIntent } from '../src/brain/intents';
import { parseRules } from '../src/brain/rules';
import { FakeLlm, chainLlm } from '../src/brain/llm';
import { handleInbound } from '../src/brain/router';
import { createStore } from '../src/store/store';
import { createClock } from '../src/clock';
import { createRecordingSender } from '../src/transport/outbox';
import { KIND_RULES } from '../src/transport/templates';
import { QUESTION_OPTION_KEYS } from '../src/types';
import type { Deps, FlowState, Intent, IntentResult, LlmClient } from '../src/types';
import { signUp } from './support/signUp';

const NEW_INTENTS: Intent[] = [
  { type: 'find', query: 'running shoes', maxMinor: 6000 },
  { type: 'basket_items', text: 'milk, bread' },
  { type: 'split_new', totalMinor: 6000, names: ['Jay', 'Priya'], label: 'dinner' },
  { type: 'split_list' },
  { type: 'split_paid', name: 'Jay', amountMinor: 1000 },
  { type: 'split_cancel', label: 'dinner' },
  { type: 'plan_build' },
  { type: 'category_status', category: 'Food' },
  { type: 'suggestions' },
  { type: 'runway', amountMinor: 12000, until: '2026-11-15' },
];

describe('featureOn: every run 7 flag is off unless it is exactly "1"', () => {
  it('names the six flags of rule 3.4, and run 8\'s RUNWAY_ENABLED (task 15.3, question 167) and URGENT_NOTES_ENABLED (task 17.1, question 147) and OWE_ENABLED (task 17.3, question 145) and BANK_REQUIRED (task 18.1, question 144) and PLAN_AUTO_ENABLED (task 18.2, question 165), and the typing bubble and reactions', () => {
    expect([...FEATURE_FLAGS]).toEqual([
      'SEARCH_ENABLED', 'MEDIA_ENABLED', 'BASKETS_ENABLED', 'SPLIT_ENABLED', 'CATEGORY_PLAN_ENABLED', 'SCREENSHOT_ENABLED', 'RUNWAY_ENABLED',
      'URGENT_NOTES_ENABLED', 'OWE_ENABLED', 'BANK_REQUIRED', 'OPEN_CHAT_ENABLED', 'PLAN_AUTO_ENABLED', 'TYPING_ENABLED', 'REACTIONS_ENABLED',
      'ACCOUNT_MASK_ENABLED', 'BALANCE_ENABLED', 'SEND_MONEY_ENABLED', 'HOME_COUNTRY_ENABLED',
      'NORTH_AMERICA_BANKS_ENABLED', 'SEND_LATER_ENABLED', 'REQUESTS_ENABLED', 'GROUP_REQUEST_ENABLED', 'PAY_WITH_STASH_ENABLED', 'CORE_THREE_ENABLED',
      'CONVO_MEMORY_ENABLED', 'SEND_QUICK_ENABLED', 'STYLE_MATCH_ENABLED', 'SAFE_TO_SPEND_ENABLED', 'PEOPLE_MONEY_ENABLED', 'NOTIFY_PREFS_ENABLED',
      'UK_BANKS_ONLY', 'GOAL_PLAN_ENABLED', 'NOTICING_ENABLED',
    ]);
  });

  for (const name of FEATURE_FLAGS) {
    it(`${name}: off when unset, '0', 'true', '', and other near misses; on for '1'`, () => {
      expect(featureOn({}, name)).toBe(false);
      for (const v of ['0', 'true', '', ' 1', '1 ', 'yes', 'on', 'TRUE', '01']) expect(featureOn({ [name]: v }, name), JSON.stringify(v)).toBe(false);
      expect(featureOn({ [name]: '1' }, name)).toBe(true);
    });
  }

  it('one flag never switches on another', () => {
    for (const on of FEATURE_FLAGS) {
      for (const other of FEATURE_FLAGS) if (other !== on) expect(featureOn({ [on]: '1' }, other)).toBe(false);
    }
  });
});

describe('searchLimits (task 9.5 limits)', () => {
  it('defaults: 4 finds and 20 price lookups per person a day, 500 Parallel requests a day', () => {
    expect(SEARCH_LIMIT_DEFAULTS).toEqual({ SEARCH_PER_PERSON_DAY: 4, PRICE_LOOKUPS_PER_PERSON_DAY: 20, PARALLEL_DAILY_CEILING: 500 });
    expect(searchLimits({})).toEqual(SEARCH_LIMIT_DEFAULTS);
  });

  it('a plain whole number overrides; FAIL-SAFE: anything else keeps the default, never "no limit"', () => {
    expect(searchLimits({ SEARCH_PER_PERSON_DAY: '3', PRICE_LOOKUPS_PER_PERSON_DAY: ' 0 ', PARALLEL_DAILY_CEILING: '150' }))
      .toEqual({ SEARCH_PER_PERSON_DAY: 3, PRICE_LOOKUPS_PER_PERSON_DAY: 0, PARALLEL_DAILY_CEILING: 150 });
    for (const v of ['', 'lots', '-1', '5.5', '1e3', 'Infinity', '9999999', '100001']) {
      expect(searchLimits({ PARALLEL_DAILY_CEILING: v }).PARALLEL_DAILY_CEILING, JSON.stringify(v)).toBe(500);
    }
  });
});

describe('.env.example', () => {
  const example = readFileSync(new URL('../.env.example', import.meta.url), 'utf8');
  it('names every flag, PARALLEL_API_KEY and the search limits, with no value filled in', () => {
    for (const name of [...FEATURE_FLAGS, 'PARALLEL_API_KEY', ...Object.keys(SEARCH_LIMIT_DEFAULTS)]) {
      expect(example, name).toMatch(new RegExp(`^${name}=$`, 'm'));
    }
  });
});

describe('the new intents are declared but unreachable', () => {
  it('a model answer naming one fails validation (counts as "the model gave nothing")', () => {
    for (const i of NEW_INTENTS) expect(parseIntent(i), i.type).toBeNull();
    for (const i of NEW_INTENTS) expect(INTENT_TYPES).not.toContain(i.type);
  });

  it('the rules never produce one, for the sentences the later tasks will read', () => {
    const sentences = [
      'find me running shoes under £60', "where's cheapest for an air fryer", 'any good headphones up to £40',
      'milk, bread, 2 pizzas and chicken', 'split £60 dinner with Jay and Priya', 'split 45 between me and Sam', 'who owes me',
      'Jay paid me', 'Jay paid 10', 'cancel the dinner split', 'build my budget from my spending', 'budget by category',
      "how's food", "what's left for going out", 'any suggestions', "I've got £120 until the 15th", '£80 has to last till Friday',
    ];
    const types = new Set(NEW_INTENTS.map((i) => i.type));
    for (const s of sentences) {
      const r = parseRules(s, { today: '2026-11-09' });
      expect(types.has(r.intent.type), `${s} -> ${r.intent.type}`).toBe(false);
      for (const alt of r.alternatives ?? []) expect(types.has(alt.type), `${s} alt -> ${alt.type}`).toBe(false);
    }
  });

  it('each one is labelled like "unknown" until its task gives it words', () => {
    for (const i of NEW_INTENTS) expect(intentLabel(i)).toBe(intentLabel({ type: 'unknown' }));
  });
});

async function setup(llm: LlmClient | null = null) {
  const store = createStore();
  const clock = createClock('2026-11-09T09:00:00Z');
  const deps: Deps = { store, clock, llm, send: createRecordingSender(store, clock), log: () => {} };
  const { userId } = await signUp(deps, { name: 'Sam', phone: '+447700900123', personaId: 'sam', consent: true });
  const state = store.require(userId);
  for (const q of state.questions) q.status = 'skipped';
  const say = async (text: string) => (await handleInbound(deps, { userId, text, channel: 'simulator' })).map((m) => `${m.kind}: ${m.text}`);
  return { state, say, clock };
}

describe('the router treats them exactly as today', () => {
  it('a model classifying a text as a new intent gives the same reply and state as one classifying it "unknown"', async () => {
    const texts = ['find me some running shoes', 'who owes me', 'any suggestions please'];
    for (const [n, intent] of NEW_INTENTS.entries()) {
      {
        const text = texts[n % texts.length];
        const as = (i: Intent): IntentResult => ({ intent: i, confidence: 0.95, source: 'llm' });
        const a = await setup(new FakeLlm({ classify: as(intent), reply: null }));
        const b = await setup(new FakeLlm({ classify: as({ type: 'unknown' }), reply: null }));
        expect(await a.say(text), `${text} / ${intent.type}`).toEqual(await b.say(text));
        expect(a.state.flow, `${text} / ${intent.type}`).toEqual(b.state.flow);
      }
    }
  });

  it('picking a new intent from a "did you mean" menu is answered as "unknown" would be', async () => {
    for (const intent of NEW_INTENTS) {
      const a = await setup();
      const b = await setup();
      const at = a.clock.now().toISOString();
      a.state.flow = { type: 'clarify', originalText: 'blah', options: [intent], attempts: 0, at };
      b.state.flow = { type: 'clarify', originalText: 'blah', options: [{ type: 'unknown' }], attempts: 0, at };
      expect(await a.say('1'), intent.type).toEqual(await b.say('1'));
      expect(a.state.flow, intent.type).toEqual(b.state.flow);
    }
  });

  it('FAIL-SAFE: a new flow found in a save is dropped and the message is read fresh (nothing saved, nothing logged)', async () => {
    const at = '2026-11-09T09:00:00.000Z';
    const flows: FlowState[] = [
      { type: 'basket', awaiting: 'items', shop: 'Tesco', shopKey: 'tesco', at },
      { type: 'split', awaiting: 'confirm', draft: { currency: 'GBP', totalMinor: 6000, ownShareMinor: 2000, people: [{ name: 'Jay', owedMinor: 2000 }, { name: 'Priya', owedMinor: 2000 }] }, at },
      { type: 'payee', awaiting: 'choice', at },
      { type: 'plan_build', proposal: { status: 'ready', currency: 'GBP', weeklyFigure: 23000, targets: [{ category: 'Everything else', weeklyMinor: 23000 }], builtDay: '2026-11-09', basis: { weeks: 8, fromDay: '2026-09-14', toDay: '2026-11-08' } }, at },
      { type: 'plan_suggest', suggestion: { id: 's1', reason: 'over_target', category: 'Food', changeMinor: 1000, currency: 'GBP', weekStart: '2026-11-09', at }, at },
      { type: 'receipt_log', basketId: 'b1', amountMinor: 1520, currency: 'GBP', day: '2026-11-09', label: 'Tesco', at },
      { type: 'screenshot', rows: [{ day: '2026-11-09', amountMinor: 840, label: 'Pret' }], skipped: 0, currency: 'GBP', at },
    ];
    for (const flow of flows) {
      for (const text of ['how am I doing', 'yes', '1', 'spent £5 on coffee']) {
        const a = await setup();
        const b = await setup();
        a.state.flow = structuredClone(flow);
        const out = await a.say(text);
        expect(out, `${flow.type} / ${text}`).toEqual(await b.say(text));
        expect(a.state.flow, `${flow.type} / ${text}`).toEqual(b.state.flow);
        expect(a.state.txns.length, `${flow.type} / ${text}`).toBe(b.state.txns.length);
      }
    }
  });
});

describe('the other new names', () => {
  it('basket_ask, split_nudge and plan_suggest are window only', () => {
    for (const k of ['basket_ask', 'split_nudge', 'plan_suggest'] as const) expect(KIND_RULES[k].outside, k).toBe('window_only');
  });

  it('the new question kinds have numbered options', () => {
    expect(QUESTION_OPTION_KEYS.basket.map((o) => o.key)).toEqual(['1', '2']);
    expect(QUESTION_OPTION_KEYS.split_paid.map((o) => o.key)).toEqual(['1', '2']);
  });

  it('structured and vision are declared only: no client offers them yet', () => {
    const fake = new FakeLlm() as LlmClient;
    expect(fake.structured).toBeUndefined();
    expect(fake.vision).toBeUndefined();
    const chain = chainLlm([fake, new FakeLlm()]);
    expect(chain.structured).toBeUndefined();
    expect(chain.vision).toBeUndefined();
  });
});
