import { it } from 'vitest';
import { chat, DEMO_SWITCHES } from './support/chat';
import { seedTwoBanksAndGoals } from '../src/fixtures/twoBanks';
import { refresh } from '../src/brain/context';
const SWITCHES = [...DEMO_SWITCHES, 'CATEGORY_PLAN_ENABLED'];
it('probe', async () => {
  const w = await chat({ switches: SWITCHES, llm: null });
  const st = w.s(); seedTwoBanksAndGoals(st, w.clock.now()); refresh(st, w.clock.now()); w.store.put(st);
  const qs = require("node:fs").readFileSync(process.env.QF!, "utf8").split("\n").filter(Boolean); const outF: string[] = [];
  for (const q of qs) { w.clock.set(new Date(w.clock.now().getTime() + 60_000).toISOString()); const out = await w.say(q); outF.push(`>>> ${q}\n${out.join('\n//\n')}\n`); }
  require("node:fs").writeFileSync(process.env.QF + ".out", outF.join("\n"));
}, 60000);
