// Review fix 4 (18 Nov 2026): the people and the reviewer's fixture the review-fix-4 tests and sweeps share.
import { chat, DEMO_SWITCHES } from './chat';
import { seedTwoBanksAndGoals } from '../../src/fixtures/twoBanks';
import { refresh } from '../../src/brain/context';
import { FakeLlm } from '../../src/brain/llm';
import type { IsoDay, Txn, UserState } from '../../src/types';

export const SWITCHES = [...DEMO_SWITCHES, 'CATEGORY_PLAN_ENABLED'];

export async function person(o: { env?: Record<string, string>; private?: boolean; switches?: string[]; persona?: string; keepQuestions?: boolean; llm?: FakeLlm | null; seed?: boolean } = {}) {
  const w = await chat({ switches: o.switches ?? SWITCHES, llm: o.llm ?? null, ...(o.env || o.private ? { env: { ...(o.private ? { PASSKEY_ENABLED: '1' } : {}), ...(o.env ?? {}) } } : {}),
    ...(o.persona ? { persona: o.persona } : {}), ...(o.keepQuestions ? { keepQuestions: true } : {}) });
  w.deps.baseUrl = 'https://stash.test';
  const st = w.s();
  if (o.seed !== false) seedTwoBanksAndGoals(st, w.clock.now());
  if (o.private) st.lock = { ...(st.lock ?? {}), privateSince: w.clock.now().toISOString() };
  refresh(st, w.clock.now());
  w.store.put(st);
  const step = () => w.clock.set(new Date(w.clock.now().getTime() + 60_000).toISOString());
  const ask = async (text: string) => { step(); return (await w.say(text)).join('\n//\n'); };
  const asks = async (text: string) => { step(); return w.say(text); };
  const snap = () => refresh(w.s(), w.clock.now());
  const edit = (f: (st: UserState) => void) => { const s = w.s(); f(s); refresh(s, w.clock.now()); w.store.put(s); };
  return { ...w, ask, asks, snap, edit };
}

export const t = (id: string, date: IsoDay, amount: number, description: string, more: Partial<Txn> = {}): Txn => ({ id, date, amount, description, type: 'card', account: 'acc_chase_cur', ...more });

/** The reviewer's fixture: `mon` is the week's first counted day, `tue` today. */
export function fixture(st: UserState, mon: IsoDay, tue: IsoDay): void {
  st.txns.push(
    t('r_zara', '2026-10-20', -4500, 'ZARA UK', { category: 'Shopping' }),
    t('r_zara_r', mon, 4500, 'ZARA REFUND', { type: 'refund', category: 'Shopping' }),
    t('r_hm', mon, -6000, 'H&M', { category: 'Shopping' }),
    t('r_hm_r', tue, 2000, 'H&M REFUND', { type: 'refund', category: 'Shopping' }),
    t('r_unm', mon, 1500, 'WHSMITH REFUND', { type: 'refund', category: 'Shopping' }),
    t('r_so', mon, -10000, 'TO SAVER', { type: 'transfer_own' }),
    t('r_si', mon, 10000, 'FROM CURRENT', { type: 'transfer_own', account: 'acc_chase_sav' }),
    t('r_cc_o', tue, -5000, 'PLAID CREDIT CARD PAYMENT', { type: 'transfer_own', account: 'acc_plaid_chk' }),
    t('r_cc_i', tue, 5000, 'PAYMENT RECEIVED THANK YOU', { type: 'transfer_own', account: 'acc_plaid_cc', onCard: true }),
    t('r_tesco', mon, -3249, 'TESCO STORES 3317', { category: 'Food' }),
    t('r_tbank', mon, -15000, 'TESCO BANK LOAN', { category: 'Bills' }),
    t('r_ubereats', mon, -2350, 'UBER EATS', { category: 'Food' }),
    t('r_ubertrip', tue, -1275, 'UBER TRIP', { category: 'Transport' }),
    t('r_amz', mon, -1999, 'AMAZON.CO.UK*2H7', { category: 'Shopping' }),
    t('r_prime', mon, -899, 'AMAZON PRIME', { category: 'Subscriptions' }),
    t('r_boots', tue, -650, 'BOOTS', { category: 'Health' }),
    t('r_bootsopt', tue, -12000, 'BOOTS OPTICIANS', { category: 'Health' }),
    t('r_pret', tue, -890, 'PRET A MANGER', { category: 'Food', account: 'acc_plaid_chk' }),
  );
}

/** A person with the reviewer's fixture in place of this week's seeded payments. */
export async function reviewed(o: Parameters<typeof person>[0] = {}) {
  const w = await person(o);
  const s0 = w.snap();
  w.edit((st) => { st.txns = st.txns.filter((x) => x.date < s0.plan.countFrom); fixture(st, s0.plan.countFrom, s0.today); });
  return w;
}

/** A yes/no set-up question asked of a persona (the reviewer's f7 set-up), as the last message they got. */
export async function setUpQuestion(persona: string, kind: string) {
  const w = await person({ persona, keepQuestions: true, seed: false });
  const st = w.s();
  for (const q of st.questions) if (q.status === 'asked') q.status = 'queued';
  const q = st.questions.find((x) => x.kind === kind)!;
  q.status = 'asked'; q.askedAt = w.clock.now().toISOString();
  w.store.put(st);
  await w.deps.send(w.userId, 'question', `${q.prompt}\n${q.options.map((o) => `${o.key} ${o.label}`).join('\n')}`);
  return { w, q };
}
export const counts = (st: UserState) => JSON.stringify({ t: st.txns.length, g: st.goals.length, s: (st.splits ?? []).length, r: (st.analysis?.rules ?? []).length, rules: (st.rules ?? []).length });

