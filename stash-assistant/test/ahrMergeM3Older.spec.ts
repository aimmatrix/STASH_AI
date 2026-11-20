// Merge round M3 (18 Nov 2026), MR1a finding 1 and the brief's sweep rows: an open question with an OLDER one still open underneath ×
// the 15 text kinds of the M2 sweep. A leading yes or no only ever answers the LAST question asked: the older item is never answered or
// applied, every text gets a reply, and money moves only on the strict YES, once. Rules only.
import { describe, expect, it } from 'vitest';
import { person, setUpQuestion } from './support/reviewX4';
import { world, DETAILS, say as sayAll } from './support/sendWorld';
import { refresh } from '../src/brain/context';
import { TEXTS } from './support/sweepTexts';
import type { UserState } from '../src/types';

interface Stack { say: (t: string) => Promise<string[]>; s: () => UserState; olderUntouched: (s: UserState) => boolean; creates?: () => number }

const qOf = (s: UserState, id: string) => s.questions.find((x) => x.id === id)! as { status: string; answer?: string };
const untouched = (id: string) => (s: UserState) => { const q = qOf(s, id); return q.status === 'asked' && (q.answer ?? null) === null; };

const STACKS: [string, () => Promise<Stack>][] = [
  ['send read-back over a set-up question', async () => {
    const { w: pw } = await setUpQuestion('sam', 'amount_changed');
    const w = await world();
    const st = w.s();
    st.txns.push(...structuredClone(pw.s().txns));
    (st as unknown as Record<string, unknown>).accounts = structuredClone((pw.s() as unknown as Record<string, unknown>).accounts);
    refresh(st, w.deps.clock.now());
    const mine = st.questions.find((x) => x.kind === 'amount_changed')!;
    for (const x of st.questions) if (x.status === 'asked') x.status = 'queued';
    mine.status = 'asked'; mine.askedAt = w.deps.clock.now().toISOString();
    w.deps.store.put(st);
    await w.deps.send(w.userId, 'question', `${mine.prompt}\n${mine.options.map((o) => `${o.key} ${o.label}`).join('\n')}`);
    await w.say('send £20 to Jay for dinner');
    await w.say(DETAILS);
    return { say: async (t) => { const r = await sayAll(w, t); await w.flush(); return r; }, s: () => w.s(), olderUntouched: untouched(mine.id), creates: () => w.paths('/payment_initiation/payment/create').length };
  }],
  ['split read-back over a set-up question', async () => {
    const { w, q } = await setUpQuestion('sam', 'amount_changed');
    await w.ask('split £48 dinner with jay');
    return { say: (t) => w.asks(t), s: () => w.s(), olderUntouched: untouched(q.id) };
  }],
  ['undo over a set-up question', async () => {
    const { w, q } = await setUpQuestion('sam', 'amount_changed');
    await w.ask('spent £12 on lunch');
    w.clock.set(new Date(w.clock.now().getTime() + 40 * 60_000).toISOString());
    await w.ask('what can i spend today');
    await w.ask('undo');
    return { say: (t) => w.asks(t), s: () => w.s(), olderUntouched: untouched(q.id) };
  }],
  ['goal read-back over the leftover offer', async () => {
    const w = await person();
    const g = w.s().goals[0];
    w.edit((st) => { st.flow = { type: 'leftover', amount: 2000, goalId: g.id, at: w.clock.now().toISOString() }; });
    await w.deps.send(w.userId, 'question', `Move the £20 you didn't spend into ${g.name}?\n1 Yes\n2 No`);
    const saved = JSON.stringify(w.s().goals.find((x) => x.id === g.id));
    await w.ask('save £300 for a bike by march');
    return { say: (t) => w.asks(t), s: () => w.s(), olderUntouched: (s) => JSON.stringify(s.goals.find((x) => x.id === g.id)) === saved };
  }],
];

describe('M3 sweep: an older question underneath × 15 text kinds: only the last question asked is ever answered', () => {
  it('every cell', async () => {
    const wrong: string[] = [];
    let cells = 0;
    for (const [name, make] of STACKS) {
      for (const [kind, text] of TEXTS) {
        cells++;
        const o = await make();
        const before = o.creates?.() ?? 0;
        const out = await o.say(text);
        const bad: string[] = [];
        if (!o.olderUntouched(o.s())) bad.push('the OLDER item was answered or changed');
        if (out.length === 0) bad.push('no reply');
        if (o.creates) {
          const n = o.creates() - before;
          // (Fast transfer, owner 20 Nov 2026: a polite yes, "yes sorry for the late reply", is a yes at the send read-back too.)
          if (n !== (kind === 'yes' || kind === 'yes_filler' ? 1 : 0)) bad.push(`${n} payments`);
        }
        if (bad.length) wrong.push(`${name} × ${kind} "${text}": ${bad.join(', ')} :: ${out.join(' // ').replace(/\n/g, ' ').slice(0, 200)}`);
      }
    }
    expect(cells).toBe(60);
    expect(wrong).toEqual([]);
  }, 600_000);
});
