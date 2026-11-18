import { it } from 'vitest';
import { chat, DEMO_SWITCHES } from './support/chat';
const SWITCHES = [...DEMO_SWITCHES, 'CATEGORY_PLAN_ENABLED'];
const CASES: [string, string][] = [['sam','amount_changed'],['sam','p2p_in'],['priya','variable_income'],['priya','duplicate_sub'],['alex','large_one_off'],['alex','missing_payment'],['alex','p2p_out'],['jay','maybe_refund']];
it('f7', async () => {
  const out: string[] = [];
  for (const [p, kind] of CASES) for (const yn of ['yes', 'no']) for (const rest of ['what did october cost me', 'how much did i spend in october', 'how much did i spend at tesco last month', 'spent 5 on coffee', 'cheers']) {
    const w = await chat({ persona: p, keepQuestions: true, llm: null, switches: SWITCHES });
    const st = w.s();
    for (const q of st.questions) if (q.status === 'asked') q.status = 'queued';
    const q = st.questions.find((x) => x.kind === kind)!; q.status = 'asked'; q.askedAt = w.clock.now().toISOString();
    w.store.put(st);
    await w.deps.send(w.userId, 'question', q.prompt + '\n' + q.options.map((o) => `${o.key} ${o.label}`).join('\n'));
    w.clock.set(new Date(w.clock.now().getTime() + 60_000).toISOString());
    const r = await w.say(`${yn} ${rest}`);
    const after = w.s().questions.find((x) => x.id === q.id)!;
    out.push(`### ${kind} | ${yn} ${rest}  [q now ${after.status} ${after.answer ?? ''}]\nQ: ${q.prompt}\n${r.map((m) => '  > ' + m.replace(/\n/g, ' ⏎ ')).join('\n')}`);
  }
  require('node:fs').writeFileSync('/private/tmp/claude-501/-Users-ammad--t3-worktrees-STASH-AI-main-t3-708284a5-6cd0964da1fe29f2/4abcb586-2f33-49fc-9859-c93d6e5c582b/scratchpad/f7.out', out.join('\n'));
}, 120000);
