// npx tsx scripts/probe-group.ts [--only=<id>] [--model] [--logs] ["--say=a|b|c"]
// Group link probe (2 Dec 2026): everyday ways of asking for ONE link to drop in a group chat ("football, a fiver each, make me a
// link"), as scripted iMessage chats through the REAL router with the demo's switches on (test/support/groupChats.ts holds the chats;
// test/groupLoose.spec.ts is the gate). Rules only unless --model (then the real model: run it through scripts/run.sh, a few pence).
// Prints what Stash said and whether the chat left what it should. Nothing is sent or stored.
import { CHATS, HOLDOUT, SWITCHES, runChat, type Chat } from '../test/support/groupChats';
import { createLlm } from '../src/brain/llm';

for (const k of SWITCHES) process.env[k] = '1';
const args = process.argv.slice(2);
const only = args.find((a) => a.startsWith('--only='))?.slice(7);
const llm = args.includes('--model') ? createLlm(process.env, undefined, () => {}) : null;
console.log(llm ? '(real model)' : '(rules only)');
const custom = args.find((a) => a.startsWith('--say='))?.slice(6);
const chats: Chat[] = custom ? [{ id: 'custom', steps: custom.split('|').map((s) => s.trim()), want: 'none' }]
  : [...CHATS, ...HOLDOUT].filter((c) => !only || only.split(',').some((o) => c.id.startsWith(o)));
let bad = 0;
for (const chat of chats) {
  const r = await runChat(llm, chat, { log: (l) => { if (args.includes('--logs')) console.log(`      . ${l}`); } });
  const why = [r.why, ...r.style].filter(Boolean).join('; ');
  if (why && !custom) bad += 1;
  console.log(`\n${custom ? '    ' : why ? 'FAIL' : 'ok  '} ${chat.id}${why && !custom ? `  (${why})` : ''}`);
  chat.steps.forEach((s, i) => console.log(`  > ${s}\n      ${(r.replies[i] ?? '').replace(/\n/g, '\n      ') || '(nothing)'}`));
}
if (!custom) console.log(`\n${chats.length - bad} of ${chats.length} as wanted`);
