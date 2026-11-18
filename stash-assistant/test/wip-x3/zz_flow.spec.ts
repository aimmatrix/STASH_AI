import { it } from 'vitest';
import { chat, DEMO_SWITCHES } from './support/chat';
import { seedTwoBanksAndGoals } from '../src/fixtures/twoBanks';
import { refresh } from '../src/brain/context';
const SWITCHES = [...DEMO_SWITCHES, 'CATEGORY_PLAN_ENABLED'];
it('flows', async () => {
  const out: string[] = [];
  const runs: string[][] = [
    ['split £60 dinner with jay', 'yes how much did i spend in october'],
    ['split £60 dinner with jay', 'no how much did i spend in october'],
    ['split £60 dinner with jay', 'yes what did october cost me'],
    ['new goal bike £500 by june', 'yes how much did i spend in october'],
    ['new goal bike £500 by june', 'no how much did i spend in october'],
    ['save for a bike', '500', 'by june', 'yes how much did i spend in october'],
  ];
  for (const run of runs) {
    const w = await chat({ switches: SWITCHES, llm: null });
    const st = w.s(); seedTwoBanksAndGoals(st, w.clock.now()); refresh(st, w.clock.now()); w.store.put(st);
    out.push('======');
    for (const q of run) { w.clock.set(new Date(w.clock.now().getTime() + 60_000).toISOString()); const r = await w.say(q); out.push(`>>> ${q}  [flow=${w.s().flow?.type ?? '-'}; splits=${(w.s().splits ?? []).length}; goals=${w.s().goals.length}]\n${r.map((m) => '  > ' + m.replace(/\n/g, ' ⏎ ')).join('\n')}`); }
  }
  require('node:fs').writeFileSync('/private/tmp/claude-501/-Users-ammad--t3-worktrees-STASH-AI-main-t3-708284a5-6cd0964da1fe29f2/4abcb586-2f33-49fc-9859-c93d6e5c582b/scratchpad/flow.out', out.join('\n'));
}, 120000);
