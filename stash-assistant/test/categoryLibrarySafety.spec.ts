// Task 2.5: the category library must not let one user's answer or a model label change another user's categories without a rule
// that is safe per country. Acceptance items 1-7 of TASK-2.5 are the describe blocks below, in order.
import { mkdtempSync, readFileSync, rmSync, writeFileSync, existsSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { afterEach, describe, expect, it } from 'vitest';
import {
  categoriseWithLibrary, createCategoryLibrary, learnFromUser, MIN_AI_CONFIDENCE, PROMOTION_MIN_USERS,
  type CategoryLibrary,
} from '../src/engine/categoryLibrary';
import { categorise, categoriseAll } from '../src/engine/categorise';
import { normaliseKey } from '../src/engine/normalise';
import { transferKey } from '../src/engine/moves';
import { mapMonoTxn, type MonoTxn } from '../src/bank/mono';
import { mapTrueLayerTxn, type TlTxn } from '../src/bank/truelayer';
import { lookupMerchant, clearMerchantLookupCache } from '../src/fixtures/merchants';
import { FakeLlm } from '../src/brain/llm';
import { handleInbound } from '../src/brain/router';
import { refresh } from '../src/brain/context';
import { createClock } from '../src/clock';
import { createStore } from '../src/store/store';
import { createRecordingSender } from '../src/transport/outbox';
import { signUp } from './support/signUp';
import type { AnswerRule, Category, CategoriseResult, CountryCode, DescriptionKind, Deps, Txn, TxnType } from '../src/types';

const NOW = new Date('2026-11-09T09:00:00Z');
/** A shop the merchant table does not know and that is not shaped like a person's name (ORG word). */
const SHOP = 'ZQX HOLDINGS';

// ADAPTER-BEGIN: the only place that spells the library's calls (the scratch proof for the old commit swaps this block).
const at = (minute: number) => new Date(NOW.getTime() + minute * 60_000);
function vote(lib: CategoryLibrary, userId: string, country: CountryCode, key: string, category: Category, minute = 0, bankTypes: readonly TxnType[] = ['card']): boolean {
  return learnFromUser(lib, { userId, country, key, category, now: at(minute), bankTypes }) !== false;
}
const shared = (lib: CategoryLibrary, key: string, country: CountryCode) => lib.get(key, country);
function aiSet(
  lib: CategoryLibrary, key: string, country: CountryCode, category: Category,
  o: { confidence?: number; kind?: DescriptionKind; bankType?: TxnType; cardProven?: boolean } = {},
): void {
  lib.set(key, {
    category, kind: o.kind ?? 'merchant', source: 'ai', confidence: o.confidence ?? 0.9, example: key, country, updatedAt: NOW.toISOString(),
    bankType: o.bankType ?? 'card', cardProven: o.cardProven ?? true,
  });
}
// ADAPTER-END

const txn = (id: string, description: string, type: TxnType = 'card', amount = -1500): Txn => ({ id, date: '2026-11-05', amount, description, type });

/** An AI that answers with `results` and remembers what it was asked. */
function llmReturning(results: CategoriseResult[] | null) {
  const llm = new FakeLlm({}) as FakeLlm & { categorise: (items: unknown[]) => Promise<CategoriseResult[] | null>; calls: unknown[][] };
  llm.calls = [];
  llm.categorise = async (items) => { llm.calls.push(items); return results; };
  return llm;
}
const merchantLabel = (key: string, category: Category, confidence = 0.9, kind: DescriptionKind = 'merchant'): CategoriseResult => ({ key, category, kind, confidence });

const run = (library: CategoryLibrary, txns: Txn[], o: { country: CountryCode; llm?: ReturnType<typeof llmReturning> | null; rules?: AnswerRule[] }) =>
  categoriseWithLibrary(txns, { library, llm: o.llm ?? null, country: o.country, now: NOW, ...(o.rules ? { rules: o.rules } : {}) });

const dirs: string[] = [];
function tempFile(): { dir: string; file: string } {
  const dir = mkdtempSync(join(tmpdir(), 'category-library-'));
  dirs.push(dir);
  return { dir, file: join(dir, 'category-library.json') };
}
afterEach(() => { for (const d of dirs.splice(0)) rmSync(d, { recursive: true, force: true }); clearMerchantLookupCache(); });

/** N distinct users answer the same thing for the same key (user ids u1..uN), one minute apart. */
function promote(lib: CategoryLibrary, country: CountryCode, key: string, category: Category, from = 0): string[] {
  const users = Array.from({ length: PROMOTION_MIN_USERS }, (_, i) => `u${i + 1}`);
  users.forEach((u, i) => vote(lib, u, country, key, category, from + i));
  return users;
}

describe('the promotion threshold is one named constant', () => {
  it('is 3 by default (owner question)', () => {
    expect(PROMOTION_MIN_USERS).toBe(3);
  });
});

describe('item 1: entries are per country', () => {
  it('an AI label learned in Nigeria never categorises a payment in the UK, and the other way round', async () => {
    const library = createCategoryLibrary();
    const ng = await run(library, [txn('1', SHOP)], { country: 'NG', llm: llmReturning([merchantLabel(SHOP, 'Food')]) });
    expect(ng.txns[0]).toMatchObject({ category: 'Food', categoryFrom: 'library' });
    expect(shared(library, SHOP, 'NG')).toMatchObject({ category: 'Food', country: 'NG' });
    expect(shared(library, SHOP, 'GB')).toBeUndefined();

    // The UK user is not served the Nigerian label: with no AI they get nothing and the item stays a question.
    const gbNoAi = await run(library, [txn('2', SHOP)], { country: 'GB', llm: null });
    expect(gbNoAi.txns[0].category).toBeUndefined();
    expect(gbNoAi.stats).toMatchObject({ fromLibrary: 0, unresolved: 1 });

    // With an AI the UK asks for itself, and its answer stays in the UK.
    const gbLlm = llmReturning([merchantLabel(SHOP, 'Shopping')]);
    const gb = await run(library, [txn('3', SHOP)], { country: 'GB', llm: gbLlm });
    expect(gbLlm.calls).toHaveLength(1);
    expect(gb.txns[0].category).toBe('Shopping');
    expect(shared(library, SHOP, 'NG')?.category).toBe('Food');
    expect(shared(library, SHOP, 'GB')?.category).toBe('Shopping');
    const nBack = await run(library, [txn('4', SHOP)], { country: 'NG', llm: null });
    expect(nBack.txns[0].category).toBe('Food');
  });

  it('a promoted answer is per country: three UK answers do not reach a Nigerian user', async () => {
    const library = createCategoryLibrary();
    promote(library, 'GB', SHOP, 'Transport');
    expect((await run(library, [txn('1', SHOP)], { country: 'GB' })).txns[0].category).toBe('Transport');
    const ng = await run(library, [txn('2', SHOP)], { country: 'NG' });
    expect(ng.txns[0].category).toBeUndefined();
    expect(shared(library, SHOP, 'NG')).toBeUndefined();
  });

  it('votes from two countries are never added together', () => {
    const library = createCategoryLibrary();
    vote(library, 'u1', 'GB', SHOP, 'Food', 0);
    vote(library, 'u2', 'NG', SHOP, 'Food', 1);
    vote(library, 'u3', 'GB', SHOP, 'Food', 2);
    expect(PROMOTION_MIN_USERS).toBeGreaterThan(2);
    expect(shared(library, SHOP, 'GB')).toBeUndefined();
    expect(shared(library, SHOP, 'NG')).toBeUndefined();
  });

  it('an unknown country returns nothing', () => {
    const library = createCategoryLibrary();
    aiSet(library, SHOP, 'GB', 'Food');
    expect(shared(library, SHOP, 'FR' as CountryCode)).toBeUndefined();
  });
});

describe('item 2: a user answer is that user\'s own until N distinct users in the country agree', () => {
  it('applies to that user at once and reaches no other user', async () => {
    const library = createCategoryLibrary();
    const rules: AnswerRule[] = [{ key: SHOP, meaning: 'category', category: 'Transport', direction: 'out' }];
    vote(library, 'ada', 'GB', SHOP, 'Transport');

    // Ada: her own answer is a rule; neither the library nor the AI is asked, and her categories come out as she said.
    const llm = llmReturning([merchantLabel(SHOP, 'Food')]);
    const ada = await run(library, [txn('1', SHOP)], { country: 'GB', llm, rules });
    expect(ada.stats).toMatchObject({ fromRules: 1, aiCalls: 0 });
    expect(categoriseAll(ada.txns, rules)[0].category).toBe('Transport');

    // Bob, same country, with no AI: he gets nothing (his payment stays an open question), never Ada's answer.
    const bobNoAi = await run(library, [txn('3', SHOP)], { country: 'GB', llm: null });
    expect(bobNoAi.txns[0].category).toBeUndefined();
    expect(bobNoAi.stats).toMatchObject({ fromLibrary: 0, unresolved: 1 });
    // With an AI he keeps the AI result.
    const bobLlm = llmReturning([merchantLabel(SHOP, 'Food')]);
    const bob = await run(library, [txn('2', SHOP)], { country: 'GB', llm: bobLlm });
    expect(bobLlm.calls).toHaveLength(1);
    expect(bob.txns[0].category).toBe('Food');
  });

  it('is promoted at exactly N distinct users, not before', async () => {
    const library = createCategoryLibrary();
    for (let i = 1; i < PROMOTION_MIN_USERS; i++) {
      vote(library, `u${i}`, 'GB', SHOP, 'Bills', i);
      expect(shared(library, SHOP, 'GB'), `after ${i} users`).toBeUndefined();
    }
    vote(library, `u${PROMOTION_MIN_USERS}`, 'GB', SHOP, 'Bills', PROMOTION_MIN_USERS);
    expect(shared(library, SHOP, 'GB')).toMatchObject({ category: 'Bills', source: 'user', confidence: 1 });
    // The next user gets it with no AI call.
    const llm = llmReturning(null);
    const next = await run(library, [txn('9', SHOP)], { country: 'GB', llm });
    expect(next.stats).toMatchObject({ fromLibrary: 1, aiCalls: 0 });
    expect(next.txns[0]).toMatchObject({ category: 'Bills', categoryFrom: 'library' });
  });

  it('one user answering again and again is still one user', () => {
    const library = createCategoryLibrary();
    for (let i = 0; i < PROMOTION_MIN_USERS + 2; i++) vote(library, 'u1', 'GB', SHOP, 'Food', i);
    expect(shared(library, SHOP, 'GB')).toBeUndefined();
  });

  it('the same user changing their mind counts once, for the new category', () => {
    const library = createCategoryLibrary();
    vote(library, 'u1', 'GB', SHOP, 'Food', 0);
    vote(library, 'u2', 'GB', SHOP, 'Transport', 1);
    vote(library, 'u1', 'GB', SHOP, 'Transport', 2);
    vote(library, 'u3', 'GB', SHOP, 'Transport', 3);
    expect(shared(library, SHOP, 'GB')?.category).toBe('Transport');
    expect(library.contributors(SHOP, 'GB')).toEqual(['u1', 'u2', 'u3']);
  });

  it('a user who disagreed more recently withdraws it; it comes back when they agree', () => {
    const library = createCategoryLibrary();
    const users = promote(library, 'GB', SHOP, 'Food', 0);
    expect(shared(library, SHOP, 'GB')?.category).toBe('Food');
    vote(library, 'dissenter', 'GB', SHOP, 'Shopping', 50);
    expect(shared(library, SHOP, 'GB')).toBeUndefined();
    // They change their mind: promoted again, now with four.
    vote(library, 'dissenter', 'GB', SHOP, 'Food', 60);
    expect(shared(library, SHOP, 'GB')?.category).toBe('Food');
    expect(library.contributors(SHOP, 'GB')).toEqual([...users, 'dissenter'].sort());
  });

  it('a disagreement that is OLDER than the latest agreement does not block it', () => {
    const library = createCategoryLibrary();
    vote(library, 'old', 'GB', SHOP, 'Shopping', 0);
    promote(library, 'GB', SHOP, 'Food', 10);
    expect(shared(library, SHOP, 'GB')?.category).toBe('Food');
    expect(library.contributors(SHOP, 'GB')).not.toContain('old');
  });

  it('two categories at the very latest instant promote nothing', () => {
    const library = createCategoryLibrary();
    promote(library, 'GB', SHOP, 'Food', 0);
    vote(library, 'x', 'GB', SHOP, 'Food', 100);
    vote(library, 'y', 'GB', SHOP, 'Bills', 100);
    expect(shared(library, SHOP, 'GB')).toBeUndefined();
  });

  it('through the router: user answers reach a fourth user only after the third, never before', async () => {
    const store = createStore();
    const clock = createClock('2026-11-09T09:00:00Z');
    const library = createCategoryLibrary();
    const deps: Deps = { store, clock, llm: null, send: createRecordingSender(store, clock), library };
    const lots = (): Txn[] => Array.from({ length: 30 }, (_, n) => ({
      id: `m${n}`, date: `2026-10-${String(1 + (n % 28)).padStart(2, '0')}`, amount: -2500, description: SHOP, type: 'card' as const,
    }));
    const people = [
      { name: 'Sam', phone: '+447700900101', personaId: 'sam' }, { name: 'Pri', phone: '+447700900102', personaId: 'priya' },
      { name: 'Jay', phone: '+447700900103', personaId: 'jay' }, { name: 'Alex', phone: '+447700900104', personaId: 'alex' },
    ] as const;
    const ids: string[] = [];
    for (const p of people) {
      const { userId } = await signUp(deps, { ...p, consent: true });
      const state = store.require(userId);
      for (const q of state.questions) q.status = 'skipped';
      state.txns = [...state.txns, ...lots()];
      ids.push(userId);
    }
    const answerFood = async (userId: string) => {
      const state = store.require(userId);
      refresh(state, clock.now());
      const q = state.questions.find((x) => x.kind === 'unknown_merchant');
      expect(q, 'the unknown_merchant question exists').toBeDefined();
      q!.status = 'asked';
      await handleInbound(deps, { userId, text: '1', channel: 'simulator' });
      expect(store.require(userId).rules.some((r) => r.meaning === 'category' && r.category === 'Food'), 'their own rule is saved at once').toBe(true);
    };

    for (let i = 0; i < PROMOTION_MIN_USERS - 1; i++) {
      await answerFood(ids[i]);
      // The answering user has their own answer; nobody else has anything from the library.
      expect(shared(library, SHOP, 'GB'), `after ${i + 1} answers`).toBeUndefined();
      const other = await run(library, store.require(ids[3]).txns.filter((t) => t.description === SHOP), { country: 'GB', rules: store.require(ids[3]).rules });
      expect(other.txns.every((t) => t.category === undefined)).toBe(true);
    }
    await answerFood(ids[PROMOTION_MIN_USERS - 1]);
    expect(shared(library, SHOP, 'GB')).toMatchObject({ category: 'Food', source: 'user' });
    expect(library.contributors(SHOP, 'GB').sort()).toEqual(ids.slice(0, PROMOTION_MIN_USERS).sort());
    const fourth = await run(library, store.require(ids[3]).txns.filter((t) => t.description === SHOP), { country: 'GB', rules: store.require(ids[3]).rules });
    expect(fourth.txns.every((t) => t.category === 'Food' && t.categoryFrom === 'library')).toBe(true);
  });
});

describe('item 3: model labels', () => {
  it('are shared only at or above MIN_AI_CONFIDENCE', async () => {
    const library = createCategoryLibrary();
    aiSet(library, 'LOW CO', 'GB', 'Food', { confidence: MIN_AI_CONFIDENCE - 0.01 });
    expect(shared(library, 'LOW CO', 'GB')).toBeUndefined();
    aiSet(library, 'EDGE CO', 'GB', 'Food', { confidence: MIN_AI_CONFIDENCE });
    expect(shared(library, 'EDGE CO', 'GB')).toMatchObject({ category: 'Food', source: 'ai' });
    // And through the categoriser: a 0.59 label stays a question and is not kept.
    const r = await run(library, [txn('1', 'MYSTERY CO')], { country: 'GB', llm: llmReturning([merchantLabel('MYSTERY CO', 'Shopping', MIN_AI_CONFIDENCE - 0.01)]) });
    expect(r.txns[0].category).toBeUndefined();
    expect(shared(library, 'MYSTERY CO', 'GB')).toBeUndefined();
  });

  it('never override a promoted user answer, and are not lost under it', () => {
    const library = createCategoryLibrary();
    promote(library, 'GB', SHOP, 'Food');
    aiSet(library, SHOP, 'GB', 'Transport', { confidence: 1 });
    expect(shared(library, SHOP, 'GB')).toMatchObject({ category: 'Food', source: 'user' });
    // The promotion is withdrawn by a later disagreement: the AI label is what other users see again.
    vote(library, 'dissenter', 'GB', SHOP, 'Bills', 99);
    expect(shared(library, SHOP, 'GB')).toMatchObject({ category: 'Transport', source: 'ai' });
  });

  it('only a merchant or fee wording is shared; unsure kinds and people are not', () => {
    const library = createCategoryLibrary();
    for (const kind of ['person', 'own_transfer', 'cash', 'other'] as const) aiSet(library, `KIND ${kind.toUpperCase()} LTD`, 'GB', 'Food', { kind });
    expect(library.size()).toBe(0);
    aiSet(library, 'OVERDRAFT INTEREST CHARGE', 'GB', 'Bills', { kind: 'fee' });
    expect(library.size()).toBe(1);
  });

  it('are not kept from a payment that may be to a person or an own account, though the user still gets the label', async () => {
    const library = createCategoryLibrary();
    const r = await run(library, [txn('1', SHOP, 'faster_payment')], { country: 'NG', llm: llmReturning([merchantLabel(SHOP, 'Food')]) });
    expect(r.txns[0]).toMatchObject({ category: 'Food', categoryFrom: 'library' });
    expect(r.stats.fromAi).toBe(1);
    expect(library.size()).toBe(0);
    // One unsafe payment type among several under one key keeps the whole key out.
    const mixed = await run(library, [txn('2', SHOP, 'card'), txn('3', SHOP, 'standing_order')], { country: 'GB', llm: llmReturning([merchantLabel(SHOP, 'Bills')]) });
    expect(mixed.txns.map((t) => t.category)).toEqual(['Bills', 'Bills']);
    expect(library.size()).toBe(0);
    // A card payment alone is shared.
    await run(library, [txn('4', SHOP, 'card')], { country: 'GB', llm: llmReturning([merchantLabel(SHOP, 'Bills')]) });
    expect(library.size()).toBe(1);
  });

  it("a user's own override wins for that user over a shared AI label and a promoted answer", async () => {
    const library = createCategoryLibrary();
    promote(library, 'GB', SHOP, 'Food');
    const rules: AnswerRule[] = [{ key: SHOP, meaning: 'category', category: 'Bills', direction: 'out' }];
    const mine = await run(library, [txn('1', SHOP)], { country: 'GB', rules });
    expect(mine.stats.fromRules).toBe(1);
    expect(categoriseAll(mine.txns, rules)[0].category).toBe('Bills');
    const theirs = await run(library, [txn('2', SHOP)], { country: 'GB' });
    expect(theirs.txns[0].category).toBe('Food');
  });
});

describe('item 4: nothing private reaches the shared library', () => {
  /** Keys that name a person, an own account, a transfer, an account number, a sort code, a NUBAN, a phone or an email. */
  const PRIVATE: [string, string][] = [
    ['a person', 'CHIDI EZE'], ['a person with initials', 'J SMITH'], ['family', 'MUM'], ['family allowance', 'MY DAD ALLOWANCE'],
    ['a transfer key (named bank + account)', transferKey({ description: 'TO HALIFAX 12345678 JUL' })],
    ['a transfer key (NUBAN)', transferKey({ description: 'MOBILE TRANSFER TO GTBANK 0123456789' })],
    ['a transfer key (wording only)', transferKey({ description: 'ONLINE PAYMENT REF DINNER' })],
    ['a transfer key (wording and amount)', transferKey({ description: 'FASTER PAYMENT 2045', amount: -10000 })],
    ['a transfer key (sort code)', transferKey({ description: 'ONLINE TRANSFER 20-45-45 31204455' })],
    ['an own savings pot', 'MY SAVINGS POT'], ['a sort code', '20-45-45'], ['an account number', 'ZQX LTD 31204455'],
    ['a NUBAN', 'GTBANK 0123456789'], ['a Nigerian phone', 'MTN 08031234567'], ['an international phone', 'JOHN +2348031234567'],
    ['a spaced phone', 'ZQX 0803 123 4567'], ['an email', 'ADA@EXAMPLE.COM'], ['a web address', 'WWW.EXAMPLE.COM/PAY'],
    ['an empty key', ''], ['a one-letter key', 'A'],
  ];

  const PERSON_SHAPED = new Set(['CHIDI EZE', 'J SMITH']);

  it.each(PRIVATE)('%s is never promoted, however many users answer, and never stored from the AI', (_what, key) => {
    const library = createCategoryLibrary();
    for (let i = 1; i <= PROMOTION_MIN_USERS + 2; i++) {
      expect(vote(library, `u${i}`, 'GB', key, 'Food', i), `answer ${i}`).toBe(false);
    }
    // A model label for it, from a bank transfer or a direct debit (no card evidence), however confident.
    for (const bankType of ['faster_payment', 'direct_debit', 'standing_order'] as const) aiSet(library, key, 'GB', 'Food', { confidence: 1, bankType, kind: 'merchant' });
    // From a card payment whose card type is only the adapter's fallback (a plain Mono debit), whatever the key.
    aiSet(library, key, 'GB', 'Food', { confidence: 1, bankType: 'card', kind: 'merchant', cardProven: false });
    // From a PROVEN card payment too, unless it is shaped like a person's name (AI_PERSON_SHAPED_CARD_EXEMPTION: an owner question).
    if (!PERSON_SHAPED.has(key)) aiSet(library, key, 'GB', 'Food', { confidence: 1, bankType: 'card', kind: 'merchant', cardProven: true });
    expect(shared(library, key, 'GB')).toBeUndefined();
    expect(library.size()).toBe(0);
    expect(library.entries()).toEqual([]);
  });

  describe('CARD_EVIDENCE_RULE: only a provider-proven card payment can share a person-shaped key', () => {
    const mono = (id: string, narration: string, naira = -2500): MonoTxn => ({ id, narration, amount: Math.abs(naira) * 100, type: naira < 0 ? 'debit' : 'credit', date: '2026-11-05T10:00:00Z' });
    const tl = (o: Partial<TlTxn>): TlTxn => ({ transaction_id: 'x1', timestamp: '2026-11-05T10:00:00Z', description: 'JOHN SMITH', amount: -25, transaction_type: 'DEBIT', ...o });

    it('the Mono adapter marks a plain debit as unproven card, and a POS/WEB/CARD narration as proven', () => {
      expect(mapMonoTxn(mono('a', 'ADA OBI'))).toMatchObject({ type: 'card', cardProven: false });
      expect(mapMonoTxn(mono('b', 'CHIDI EMEKA EZE'))).toMatchObject({ type: 'card', cardProven: false });
      for (const narration of ['POS PURCHASE SHOPRITE LEKKI', 'WEB PURCHASE JUMIA', 'CARD PAYMENT CHICKEN REPUBLIC']) {
        const t = mapMonoTxn(mono('c', narration));
        expect(t.type, narration).toBe('card');
        expect(t.cardProven, narration).toBeUndefined();
      }
      for (const narration of ['NIP/KUDA/ADA OBI/TRANSFER 2', 'MOB TRF TO ADA OBI', 'ATM WITHDRAWAL LEKKI']) expect(mapMonoTxn(mono('d', narration)).cardProven, narration).toBeUndefined();
    });

    it('the card prefix must be a whole word: POSI, WEBB and CARDOSO are plain debits, not proven card (descriptions unchanged)', () => {
      for (const [narration, description] of [['POSI ADEYEMI', 'I ADEYEMI'], ['WEBB JOHNSON', 'B JOHNSON'], ['CARDOSO MIKE', 'OSO MIKE']]) {
        const t = mapMonoTxn(mono('w', narration));
        expect(t, narration).toMatchObject({ type: 'card', cardProven: false });
        expect(t.description, narration).toBe(description); // as on a672d37e
      }
      for (const narration of ['POS PURCHASE SHOPRITE LEKKI', 'POS/SHOPRITE LEKKI', 'WEB-JUMIA', 'CARD PAYMENT CHICKEN REPUBLIC', 'WEB PURCHASE JUMIA', 'pos purchase shoprite lekki']) {
        const t = mapMonoTxn(mono('w', narration));
        expect(t.type, narration).toBe('card');
        expect(t.cardProven, narration).toBeUndefined();
      }
    });

    it('a person whose name starts with POS, WEB or CARD is not shared from a plain Mono debit', async () => {
      const { file } = tempFile();
      const library = createCategoryLibrary({ file });
      const t = mapMonoTxn(mono('p', 'POSI ADEYEMI'));
      expect(normaliseKey(t)).toBe('I ADEYEMI');
      const llm = llmReturning([merchantLabel('I ADEYEMI', 'Shopping', 0.9)]);
      const r = await run(library, [t], { country: 'NG', llm });
      // Task 8.4 (MAY_LABEL_WITH_AI): a person-shaped name on an unproven card is never sent to the AI; it stays a question.
      expect(llm.calls).toHaveLength(0);
      expect(r.txns[0].category).toBeUndefined();
      expect(shared(library, 'I ADEYEMI', 'NG')).toBeUndefined();
      expect(library.size()).toBe(0);
      expect(existsSync(file) ? readFileSync(file, 'utf8') : '').not.toContain('ADEYEMI');
    });

    it('the TrueLayer adapter marks a debit as proven card only for a PURCHASE or a card account', () => {
      expect(mapTrueLayerTxn(tl({ transaction_category: 'PURCHASE' }))).toMatchObject({ type: 'card' });
      expect(mapTrueLayerTxn(tl({ transaction_category: 'PURCHASE' })).cardProven).toBeUndefined();
      expect(mapTrueLayerTxn(tl({}), [], { id: 'cardacct', card: true }).cardProven).toBeUndefined();
      for (const transaction_category of [undefined, 'UNKNOWN', 'CREDIT']) {
        expect(mapTrueLayerTxn(tl({ transaction_category })), String(transaction_category)).toMatchObject({ type: 'card', cardProven: false });
      }
      expect(mapTrueLayerTxn(tl({ transaction_category: 'TRANSFER' })).cardProven).toBeUndefined();
    });

    it('a person on a plain Mono debit is not shared, and (task 8.4) not even sent to the model: it stays a question; the file has no names', async () => {
      const { file } = tempFile();
      const library = createCategoryLibrary({ file });
      const names = ['ADA OBI', 'JOHN SMITH', 'CHIDI EMEKA EZE'];
      const txns = names.map((n, i) => mapMonoTxn(mono(`p${i}`, n)));
      const keys = txns.map((t) => normaliseKey(t));
      const firstLlm = llmReturning(keys.map((k) => merchantLabel(k, 'Shopping', 0.9)));
      const first = await run(library, txns, { country: 'NG', llm: firstLlm });
      // Task 8.4 (MAY_LABEL_WITH_AI): a person's name on a plain debit never reaches the labelling call; the payments stay questions.
      expect(firstLlm.calls).toHaveLength(0);
      expect(first.txns.map((t) => t.category)).toEqual([undefined, undefined, undefined]);
      for (const k of keys) expect(shared(library, k, 'NG'), k).toBeUndefined();
      expect(library.size()).toBe(0);
      // A second Nigerian user with the same payees gets nothing from the library.
      const second = await run(library, names.map((n, i) => mapMonoTxn(mono(`q${i}`, n))), { country: 'NG', llm: null });
      expect(second.txns.every((t) => t.category === undefined)).toBe(true);
      const text = existsSync(file) ? readFileSync(file, 'utf8') : '';
      for (const n of names) expect(text).not.toContain(n);
    });

    it('one unproven payment among proven ones under the same key keeps the key out', async () => {
      const library = createCategoryLibrary();
      const key = 'SHOPRITE LEKKI';
      const txns = [mapMonoTxn(mono('a', 'POS PURCHASE SHOPRITE LEKKI')), mapMonoTxn(mono('b', 'SHOPRITE LEKKI'))];
      expect(txns.map((t) => normaliseKey(t))).toEqual([key, key]);
      await run(library, txns, { country: 'NG', llm: llmReturning([merchantLabel(key, 'Food')]) });
      expect(shared(library, key, 'NG')).toBeUndefined();
    });

    it('a proven Mono card payment still shares a shop with a two-word name', async () => {
      const library = createCategoryLibrary();
      const t = mapMonoTxn(mono('a', 'POS PURCHASE SHOPRITE LEKKI'));
      await run(library, [t], { country: 'NG', llm: llmReturning([merchantLabel('SHOPRITE LEKKI', 'Food')]) });
      expect(shared(library, 'SHOPRITE LEKKI', 'NG')).toMatchObject({ category: 'Food', source: 'ai' });
    });

    it('a company-shaped name is shared from a plain Mono debit (the card evidence only matters for person-shaped keys)', async () => {
      const library = createCategoryLibrary();
      await run(library, [mapMonoTxn(mono('a', SHOP))], { country: 'NG', llm: llmReturning([merchantLabel(SHOP, 'Shopping')]) });
      expect(shared(library, SHOP, 'NG')?.category).toBe('Shopping');
    });

    it('a PROVEN card payment to a personal name is still shared: the owner question, not a bug', async () => {
      const library = createCategoryLibrary();
      const t = mapTrueLayerTxn(tl({ transaction_category: 'PURCHASE', description: 'JOHN SMITH' }));
      await run(library, [t], { country: 'GB', llm: llmReturning([merchantLabel('JOHN SMITH', 'Shopping')]) });
      expect(shared(library, 'JOHN SMITH', 'GB')?.category).toBe('Shopping');
    });
  });

  it('the real transferKey of own-account and bank-transfer payments is not shareable', () => {
    const own = [
      { description: 'TO HALIFAX 12345678 JUL' }, { description: 'ONLINE TRANSFER REF JUL/AUG' }, { description: 'TRANSFER 31204455 07/26' },
      { description: 'NIP/GTB/JOHN DOE/TRF FOR RENT' }, { description: 'MOBILE TRANSFER TO 0123456789 SEPT' },
    ];
    const library = createCategoryLibrary();
    for (const t of own) {
      const key = transferKey(t);
      for (let i = 1; i <= PROMOTION_MIN_USERS; i++) vote(library, `u${i}`, 'NG', key, 'Other', i);
    }
    expect(library.size()).toBe(0);
  });

  it('a user answer on a key whose payments were transfers (or unknown) stays with that user', () => {
    const library = createCategoryLibrary();
    for (const types of [[], ['faster_payment'], ['card', 'standing_order'], ['bacs'], ['transfer_own'], ['atm']] as TxnType[][]) {
      for (let i = 1; i <= PROMOTION_MIN_USERS; i++) vote(library, `u${i}`, 'GB', SHOP, 'Food', i, types);
      expect(shared(library, SHOP, 'GB'), types.join(',') || 'no payments').toBeUndefined();
    }
    for (let i = 1; i <= PROMOTION_MIN_USERS; i++) vote(library, `u${i}`, 'GB', SHOP, 'Food', i, ['card', 'direct_debit']);
    expect(shared(library, SHOP, 'GB')?.category).toBe('Food');
  });

  it("an AI label that calls a person's name a merchant on a bank transfer is not stored", async () => {
    const library = createCategoryLibrary();
    const llm = llmReturning([merchantLabel('CHIDI EZE', 'Shopping', 0.95)]);
    const r = await run(library, [txn('1', 'CHIDI EZE', 'faster_payment')], { country: 'NG', llm });
    expect(library.size()).toBe(0);
    // Task 8.4 (MAY_LABEL_WITH_AI): a transfer to a person is never sent to the AI at all; the payment stays a question.
    expect(llm.calls).toHaveLength(0);
    expect(r.txns[0].category).toBeUndefined();
  });

  it('an account number in the wording never reaches the library file', async () => {
    const { file } = tempFile();
    const library = createCategoryLibrary({ file });
    await run(library, [txn('1', 'GTBANK 0123456789', 'card')], { country: 'NG', llm: llmReturning([merchantLabel('GTBANK 0123456789', 'Other', 0.95)]) });
    for (let i = 1; i <= PROMOTION_MIN_USERS; i++) vote(library, `u${i}`, 'NG', 'GTBANK 0123456789', 'Other', i);
    aiSet(library, SHOP, 'NG', 'Food');
    const text = readFileSync(file, 'utf8');
    expect(text).not.toContain('0123456789');
    expect(text).toContain(SHOP);
  });

  it("an 'own' answer is a rule on the user's own record: it is never given to the library", async () => {
    const store = createStore();
    const clock = createClock('2026-11-09T09:00:00Z');
    const library = createCategoryLibrary();
    const deps: Deps = { store, clock, llm: null, send: createRecordingSender(store, clock), library };
    const { userId } = await signUp(deps, { name: 'Sam', phone: '+447700900105', personaId: 'sam', consent: true });
    const state = store.require(userId);
    for (const q of state.questions) q.status = 'skipped';
    const sent: Txn[] = Array.from({ length: 3 }, (_, n) => ({
      id: `tl_t${n}`, date: `2026-11-0${1 + n}`, amount: -15_000, description: 'TO MARCUS', type: 'faster_payment' as const,
    }));
    state.txns = [...state.txns, ...sent];
    refresh(state, clock.now());
    const q = store.require(userId).questions.find((x) => x.kind === 'own_or_spend');
    expect(q, 'an own_or_spend question is asked about the transfer').toBeDefined();
    q!.status = 'asked';
    await handleInbound(deps, { userId, text: '1', channel: 'simulator' });
    expect(store.require(userId).rules.some((r) => r.meaning === 'own_account')).toBe(true);
    expect(library.size()).toBe(0);
    expect(library.entries()).toEqual([]);
  });
});

describe('item 5: the merchant lookup memo cannot carry country or user answers', () => {
  it('lookupMerchant takes the text alone and its file does not read the library (the memo key is the whole input)', () => {
    expect(lookupMerchant.length).toBe(1);
    const source = readFileSync(join(__dirname, '..', 'src', 'fixtures', 'merchants.ts'), 'utf8');
    expect(source).not.toMatch(/^\s*import[^;]*categoryLibrary/m);
  });

  it('the same text gives the same lookup for a GB and an NG caller, warm or cold (nothing is cached per country)', async () => {
    const texts = ['SHELL 4412', 'TESCO STORES 3317', SHOP, 'SHOPRITE LEKKI', 'MTN AIRTIME VTU'];
    const cold = texts.map((x) => lookupMerchant(x));
    const library = createCategoryLibrary();
    await run(library, texts.map((x, i) => txn(`${i}`, x)), { country: 'NG', llm: llmReturning(texts.map((x) => merchantLabel(normaliseKey({ description: x }), 'Food'))) });
    await run(library, texts.map((x, i) => txn(`g${i}`, x)), { country: 'GB', llm: null });
    expect(texts.map((x) => lookupMerchant(x))).toEqual(cold);
  });

  it("one user's override and library entries are not served to another from the memo or the library", async () => {
    const library = createCategoryLibrary();
    const rulesA: AnswerRule[] = [{ key: SHOP, meaning: 'category', category: 'Transport', direction: 'out' }];
    const t = txn('1', SHOP);
    // A's answer is computed first, so any memory it touches is warm when B asks.
    expect(categorise(t, rulesA).category).toBe('Transport');
    vote(library, 'a', 'GB', SHOP, 'Transport');
    await run(library, [t], { country: 'GB', rules: rulesA });
    // B: no rules. The warm memo must give B the plain answer, not A's.
    expect(categorise(t, []).category).toBe('Other');
    expect(categorise(t, []).confidence).toBeLessThan(0.5);
    expect(lookupMerchant(SHOP)).toBeUndefined();
    const b = await run(library, [txn('2', SHOP)], { country: 'GB', llm: null });
    expect(b.txns[0].category).toBeUndefined();
    // And NG users with a different answer under the same wording never see the UK one.
    const rulesNg: AnswerRule[] = [{ key: SHOP, meaning: 'category', category: 'Food', direction: 'out' }];
    expect(categorise(t, rulesNg).category).toBe('Food');
    expect(categorise(t, rulesA).category).toBe('Transport');
  });
});

describe('item 6: old library files load safely', () => {
  const v1Entry = (o: Record<string, unknown>) => ({
    category: 'Food', kind: 'merchant', source: 'ai', confidence: 0.9, hits: 4, example: 'x', updatedAt: '2026-10-01T00:00:00.000Z', ...o,
  });

  it('drops entries with no country, drops user-sourced entries, keeps confident merchant labels for their own country only', () => {
    const { file } = tempFile();
    writeFileSync(file, JSON.stringify({
      version: 1,
      entries: {
        'NO COUNTRY LTD': v1Entry({ example: 'NO COUNTRY LTD' }),
        'ONE USER LTD': v1Entry({ source: 'user', confidence: 1, country: 'GB', example: 'ONE USER LTD' }),
        'ONE USER NO COUNTRY LTD': v1Entry({ source: 'user', confidence: 1 }),
        'NG SHOP LTD': v1Entry({ country: 'NG', example: 'POS NG SHOP LTD 08031234567 JOHN DOE' }),
        'GB SHOP LTD': v1Entry({ country: 'GB', category: 'Transport' }),
        'LOW CONF LTD': v1Entry({ country: 'GB', confidence: 0.3 }),
        'CHIDI EZE': v1Entry({ country: 'NG' }),
        'MTN 08031234567': v1Entry({ country: 'NG' }),
        'PERSON KIND LTD': v1Entry({ country: 'GB', kind: 'person' }),
      },
    }));
    const library = createCategoryLibrary({ file });
    expect(shared(library, 'NO COUNTRY LTD', 'GB')).toBeUndefined();
    expect(shared(library, 'NO COUNTRY LTD', 'NG')).toBeUndefined();
    expect(shared(library, 'ONE USER LTD', 'GB')).toBeUndefined();
    expect(shared(library, 'ONE USER NO COUNTRY LTD', 'GB')).toBeUndefined();
    expect(shared(library, 'NG SHOP LTD', 'NG')).toMatchObject({ category: 'Food', source: 'ai', country: 'NG', example: 'NG SHOP LTD' });
    expect(shared(library, 'NG SHOP LTD', 'GB')).toBeUndefined();
    expect(shared(library, 'GB SHOP LTD', 'GB')).toMatchObject({ category: 'Transport' });
    expect(shared(library, 'GB SHOP LTD', 'NG')).toBeUndefined();
    for (const gone of ['LOW CONF LTD', 'CHIDI EZE', 'MTN 08031234567', 'PERSON KIND LTD']) {
      expect(shared(library, gone, 'GB'), gone).toBeUndefined();
      expect(shared(library, gone, 'NG'), gone).toBeUndefined();
    }
    expect(library.size()).toBe(2);
  });

  it('an old user-sourced entry is never treated as promoted, even next to enough new answers', () => {
    const { file } = tempFile();
    writeFileSync(file, JSON.stringify({ version: 1, entries: { [SHOP]: v1Entry({ source: 'user', confidence: 1, country: 'GB', category: 'Food' }) } }));
    const library = createCategoryLibrary({ file });
    expect(shared(library, SHOP, 'GB')).toBeUndefined();
    // A user answering now is one vote, nothing more: the dropped entry does not add to the count.
    for (let i = 1; i < PROMOTION_MIN_USERS; i++) vote(library, `u${i}`, 'GB', SHOP, 'Food', i);
    expect(shared(library, SHOP, 'GB')).toBeUndefined();
    expect(library.contributors(SHOP, 'GB')).toEqual([]);
  });

  it('is rewritten as version 2 on the next write, with nothing user-sourced left in it', () => {
    const { file } = tempFile();
    writeFileSync(file, JSON.stringify({ version: 1, entries: { 'OLD USER LTD': v1Entry({ source: 'user', country: 'GB' }), 'OLD AI LTD': v1Entry({ country: 'GB' }) } }));
    const library = createCategoryLibrary({ file });
    aiSet(library, SHOP, 'GB', 'Bills');
    const written = JSON.parse(readFileSync(file, 'utf8'));
    expect(written.version).toBe(2);
    expect(JSON.stringify(written)).not.toContain('OLD USER LTD');
    expect(written.entries.GB['OLD AI LTD']).toBeDefined();
    expect(written.entries.GB[SHOP]).toBeDefined();
  });

  it('a file with no version is read as version 1', () => {
    const { file } = tempFile();
    writeFileSync(file, JSON.stringify({ entries: { 'NO VERSION LTD': v1Entry({ source: 'user', country: 'GB' }) } }));
    expect(shared(createCategoryLibrary({ file }), 'NO VERSION LTD', 'GB')).toBeUndefined();
  });

  it('a file from a newer version is not read and not overwritten', () => {
    const { file } = tempFile();
    writeFileSync(file, JSON.stringify({ version: 3, entries: { GB: { 'FUTURE LTD': v1Entry({ country: 'GB' }) } } }));
    const library = createCategoryLibrary({ file });
    expect(shared(library, 'FUTURE LTD', 'GB')).toBeUndefined();
    expect(existsSync(`${file}.corrupt`)).toBe(true);
  });

  it('a corrupt file is moved aside and the library starts empty', () => {
    const { file } = tempFile();
    writeFileSync(file, '{not json');
    expect(createCategoryLibrary({ file }).size()).toBe(0);
    expect(existsSync(`${file}.corrupt`)).toBe(true);
  });

  it('a version 2 file round-trips: AI labels, votes and promotion survive a restart', () => {
    const { file } = tempFile();
    const first = createCategoryLibrary({ file });
    aiSet(first, 'LABEL LTD', 'NG', 'Food');
    const users = promote(first, 'GB', SHOP, 'Health');
    vote(first, 'lonely', 'NG', 'SOLO LTD', 'Bills', 5);
    const again = createCategoryLibrary({ file });
    expect(shared(again, 'LABEL LTD', 'NG')).toMatchObject({ category: 'Food', source: 'ai' });
    expect(shared(again, 'LABEL LTD', 'GB')).toBeUndefined();
    expect(shared(again, SHOP, 'GB')).toMatchObject({ category: 'Health', source: 'user' });
    expect(again.contributors(SHOP, 'GB')).toEqual([...users].sort());
    expect(shared(again, 'SOLO LTD', 'NG')).toBeUndefined();
    vote(again, 'u2x', 'NG', 'SOLO LTD', 'Bills', 6);
    vote(again, 'u3x', 'NG', 'SOLO LTD', 'Bills', 7);
    expect(shared(again, 'SOLO LTD', 'NG')?.category).toBe('Bills'); // the lonely vote was kept
  });
});

describe('item 7: delete and re-sign-up', () => {
  it("stores who contributed to a promotion, and a deleted user's part can be taken back", () => {
    const { file } = tempFile();
    const library = createCategoryLibrary({ file });
    const users = promote(library, 'GB', SHOP, 'Food');
    expect(library.contributors(SHOP, 'GB')).toEqual([...users].sort());
    expect(shared(library, SHOP, 'GB')?.contributors).toEqual([...users].sort());

    expect(library.forgetUser(users[0])).toBe(1);
    expect(shared(library, SHOP, 'GB')).toBeUndefined();
    expect(library.contributors(SHOP, 'GB')).toEqual([]);
    expect(readFileSync(file, 'utf8')).not.toContain(users[0]);
    expect(createCategoryLibrary({ file }).get(SHOP, 'GB')).toBeUndefined();
    // Forgetting someone who gave nothing changes nothing.
    expect(library.forgetUser('nobody')).toBe(0);
    // The same person signing up again is a new user id: they count once, as a new contributor.
    vote(library, 'u1-again', 'GB', SHOP, 'Food', 10);
    expect(shared(library, SHOP, 'GB')?.category).toBe('Food');
    expect(library.contributors(SHOP, 'GB')).not.toContain(users[0]);
  });

  it('forgetting a user removes all their answers in every country and key', () => {
    const library = createCategoryLibrary();
    vote(library, 'gone', 'GB', SHOP, 'Food', 0);
    vote(library, 'gone', 'NG', SHOP, 'Food', 1);
    vote(library, 'gone', 'GB', 'OTHER SHOP LTD', 'Bills', 2);
    expect(library.forgetUser('gone')).toBe(3);
    expect(library.forgetUser('gone')).toBe(0);
  });

  it("a user's own override lives on their user record and goes with it", async () => {
    const store = createStore();
    const clock = createClock('2026-11-09T09:00:00Z');
    const library = createCategoryLibrary();
    const deps: Deps = { store, clock, llm: null, send: createRecordingSender(store, clock), library };
    const { userId } = await signUp(deps, { name: 'Sam', phone: '+447700900106', personaId: 'sam', consent: true });
    const state = store.require(userId);
    state.rules = [{ key: SHOP, meaning: 'category', category: 'Transport', direction: 'out' }];
    const mine = await run(library, [txn('1', SHOP)], { country: 'GB', rules: store.require(userId).rules });
    expect(categoriseAll(mine.txns, store.require(userId).rules)[0].category).toBe('Transport');
    store.remove(userId);
    expect(store.get(userId)).toBeUndefined();
    // Nothing of theirs is anywhere else: a new user with the same wording gets no Transport.
    const next = await run(library, [txn('2', SHOP)], { country: 'GB', llm: null });
    expect(next.txns[0].category).toBeUndefined();
  });

  it('the stored example is merchant wording only, never the raw bank description', async () => {
    const { file } = tempFile();
    const library = createCategoryLibrary({ file });
    const raw = 'POS PURCHASE SHOPRITE LEKKI 08031234567 CARD 4111111111111111 JOHN DOE';
    const key = normaliseKey({ description: raw });
    const llm = llmReturning([merchantLabel(key, 'Food')]);
    await run(library, [txn('1', raw)], { country: 'NG', llm });
    // Task 8.4 (MAY_LABEL_WITH_AI): wording with a phone and a card number is never sent to the AI, so nothing is learned from it.
    expect(llm.calls).toHaveLength(0);
    const text = existsSync(file) ? readFileSync(file, 'utf8') : '';
    expect(text).not.toContain('08031234567');
    expect(text).not.toContain('4111111111111111');
    expect(text).not.toContain('POS PURCHASE');
    const entry = text ? JSON.parse(text).entries.NG?.[key] : undefined;
    if (entry) expect(entry.example).toBe(key);
    // Any example the caller offers is replaced by the key.
    aiSet(library, 'KEPT LTD', 'GB', 'Food');
    library.set('RAW LTD', { category: 'Food', kind: 'merchant', source: 'ai', confidence: 0.9, example: 'RAW LTD 08031234567 JANE DOE', country: 'GB', updatedAt: NOW.toISOString(), bankType: 'card' });
    expect(readFileSync(file, 'utf8')).not.toContain('JANE DOE');
    expect(shared(library, 'RAW LTD', 'GB')?.example).toBe('RAW LTD');
  });
});
