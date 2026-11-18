import { it } from 'vitest';
import { chat } from './support/chat';
it('kinds', async () => {
  const out: string[] = [];
  for (const p of ['jay']) {
    try { const w = await chat({ persona: p, keepQuestions: true, llm: null }); out.push(`${p}: ${w.s().questions.map((q) => `${q.kind}/${q.status}`).join(', ')}`); } catch (e) { out.push(`${p}: ERR ${(e as Error).message.slice(0,60)}`); }
  }
  require('node:fs').writeFileSync('/private/tmp/claude-501/-Users-ammad--t3-worktrees-STASH-AI-main-t3-708284a5-6cd0964da1fe29f2/4abcb586-2f33-49fc-9859-c93d6e5c582b/scratchpad/kinds.out', out.join('\n'));
}, 60000);
