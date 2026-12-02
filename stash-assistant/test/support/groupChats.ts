// Everyday ways of asking for ONE link to drop in a group chat (owner, 2 Dec 2026), as scripted chats: what each should leave behind.
// Used by test/groupLoose.spec.ts (the gate) and scripts/probe-group.ts (prints what Stash said). CHATS is the set the reader was built
// against (26 of 69 were right before it); HOLDOUT was written afterwards, without looking at the reader's word lists.
import { createStore } from '../../src/store/store';
import { createClock, londonAt } from '../../src/clock';
import { createRecordingSender, recordInbound } from '../../src/transport/outbox';
import { handleInbound } from '../../src/brain/router';
import { refresh } from '../../src/brain/context';
import { checkMessage } from '../../src/copy/format';
import { signUp } from './signUp';
import type { Deps, LlmClient, OutboundMessage, UserState } from '../../src/types';

export interface Chat { id: string; steps: string[]; /** What the LAST step should leave: a group link of this much each (pence), a question, or no group link. */ want: number | 'ask' | 'none'; expected?: number; label?: RegExp; /** How many group links the chat leaves open (1 unless said). */ links?: number }
const one = (id: string, text: string, want: Chat['want'], more: Partial<Chat> = {}): Chat => ({ id, steps: [text], want, ...more });

export const CHATS: Chat[] = [
  // ---- one text, the amount each person pays
  one('a1', 'i need a link for football, 5 each', 500, { label: /football/ }),
  one('a2', 'football tonight, £5 each, can you make me a link for the group', 500, { label: /football/ }),
  one('a3', 'make me a link for the lads to pay £5', 500),
  one('a4', 'link for football 5 each', 500, { label: /football/ }),
  one('a5', 'can you make a group link £5 football', 500, { label: /football/ }),
  one('a6', 'need a link to send to the football group, its a fiver each', 500, { label: /football/ }),
  one('a7', '5 a side tonight, everyone owes £6, send me a link', 600),
  one('a8', 'football link, fiver a man', 500, { label: /football/ }),
  one('a9', 'create a payment link i can share in the group chat for £5 each', 500),
  one('a10', 'make a link for the boys, 7 quid each for footy', 700, { label: /footy/ }),
  one('a11', 'everyone needs to pay me 5 for football', 500, { label: /football/ }),
  one('a12', 'football £5 each link please', 500, { label: /football/ }),
  one('a13', 'the football lads owe me a fiver each', 500),
  one('a14', 'set up a football collection, 5 pounds per player', 500, { label: /football/ }),
  one('a15', 'charge everyone £5 for football', 500, { label: /football/ }),
  one('a16', 'need to collect £5 from everyone who played tonight', 500),
  one('a17', 'football was 5 each can i get a link to send the lads', 500, { label: /football/ }),
  one('a18', 'send me a link so the lads can pay for football, 5 each', 500, { label: /football/ }),
  one('a19', 'link pls. football. £5 each. 14 people', 500, { expected: 14, label: /football/ }),
  one('a20', "make a link for tonight's game, £4.50 each", 450),
  one('a21', 'hey can you sort me a link for the football group chat its £5 a player', 500, { label: /football/ }),
  one('a22', 'i need one link everyone can pay on, 5 quid each, football', 500, { label: /football/ }),
  one('a23', 'football tonight was a fiver a head, give me something to send the group', 500, { label: /football/ }),
  one('a24', 'can i get a link to drop in the group chat? £6 each for 5 a side', 600, { label: /5 a side/ }),
  one('a25', 'whip up a link for footy, 14 of us, 5 each', 500, { expected: 14, label: /footy/ }),
  one('a26', 'yo make a football link £5pp', 500, { label: /football/ }),
  one('a27', 'link for the group. £5. football', 500, { label: /football/ }),
  one('a28', 'I want everyone in the football group to pay me £5', 500, { label: /football/ }),
  one('a29', 'make a link so 14 people can each pay me £5 for football', 500, { expected: 14, label: /football/ }),
  one('a30', 'football money link 5 each', 500, { label: /football/ }),
  // ---- one text, a total and a head count
  one('t1', 'pitch was £70, 14 of us, make a link', 500, { expected: 14 }),
  one('t2', 'split £90 between 18 of us for football and give me a link', 500, { expected: 18, label: /football/ }),
  one('t3', 'i paid £60 for the pitch, there were 12 of us, need a link so everyone can pay me back', 500, { expected: 12 }),
  one('t4', 'the pitch cost 70 quid and 14 played, can you make a group link', 500, { expected: 14 }),
  one('t5', 'make a group link, £70 total between 14 for football', 500, { expected: 14, label: /football/ }),
  one('t6', 'group link for football, 60 quid split 12 ways', 500, { expected: 12, label: /football/ }),
  // ---- no amount: one question, and the answer is read
  { id: 'q1', steps: ['get me a link for football', '5'], want: 500, label: /football/ },
  { id: 'q2', steps: ['group link for football', 'a fiver'], want: 500, label: /football/ },
  { id: 'q3', steps: ['i need a link to share with the group for football', '£5 each'], want: 500, label: /football/ },
  { id: 'q4', steps: ['can you do one of those links for the football group', 'its 5 each'], want: 500, label: /football/ },
  { id: 'q5', steps: ['I need to collect money from the football group', '£5 each, 14 of us'], want: 500, expected: 14, label: /football/ },
  { id: 'q6', steps: ['make me a group link', '5 each for football'], want: 500, label: /football/ },
  { id: 'q7', steps: ['i need a link for the group chat', 'football', '£5'], want: 500, label: /football/ },
  { id: 'q8', steps: ['make a football link', 'the pitch was 70 and theres 14 of us'], want: 500, expected: 14, label: /football/ },
  { id: 'q9', steps: ['need a link for football', 'actually never mind'], want: 'none' },
  { id: 'q10', steps: ['need a link for football', "what's my balance"], want: 'none' },
  // ---- said in pieces before the ask
  { id: 'p1', steps: ['football tonight was £70 for the pitch', 'there were 14 of us', 'make me a link so they can pay me'], want: 500, expected: 14 },
  { id: 'p2', steps: ['we played football tonight, a fiver each', 'can you make a link for the group'], want: 500, label: /football/ },
  { id: 'p3', steps: ['im organising 5 a side on thursday', 'its £6 each', 'make me a link for it'], want: 600 },
  // ---- changing the link just made
  { id: 'c1', steps: ['request £5 each for football', 'make it 6'], want: 600, label: /football/ },
  { id: 'c2', steps: ['request £5 each for football', 'theres 14 of us'], want: 500, expected: 14, label: /football/ },
  { id: 'c3', steps: ['request £5 each', 'its for football'], want: 500, label: /football/ },
  { id: 'c4', steps: ['request £5 each for football', 'call it thursday football'], want: 500, label: /thursday football/ },
  { id: 'c5', steps: ['request £5 each for football', 'actually 12 people not 14'], want: 500, expected: 12, label: /football/ },
  { id: 'c6', steps: ['request £5 each for football', 'do another one for thursday'], want: 500, links: 2 },
  // ---- must NOT make a group link
  one('n1', 'send jay a link to that football video', 'none'),
  one('n2', 'i spent £5 each on coffees for the lads', 'none'),
  one('n3', 'football cost me £5 tonight', 'none'),
  one('n4', 'do i need a link to pay for football?', 'none'),
  one('n5', 'dont make a link for football', 'none'),
  one('n6', 'request £20 from jay for football', 'none'),
  one('n7', 'what if i made a link for football at £5 each', 'none'),
  one('n8', 'everyone paid me £5 for football', 'none'),
  one('n9', 'link my bank', 'none'),
  one('n10', 'the lads paid £5 each for football last week', 'none'),
  one('n11', 'send £5 to each of the lads', 'none'),
  one('n12', 'i owe the football group £5', 'none'),
  one('n13', 'pay £5 each way on the 3.30 at ascot', 'none'),
  one('n14', 'football tickets were £70 for 2 of us', 'none'),
];

export const HOLDOUT: Chat[] = [
  one('h1', 'lads its 4 quid each tonight, can i get a link', 400),
  one('h2', 'need to get money off everyone for 5 a side, £6 each', 600, { label: /5 a side/ }),
  one('h3', 'make a paylink for football £3.50pp', 350, { label: /football/ }),
  one('h4', 'footy tonight. 7 quid a head. link please', 700, { label: /footy/ }),
  one('h5', 'can you set me up a link to send round the group chat, football, a tenner each', 1000, { label: /football/ }),
  one('h6', 'everyone owes me £8 for the curry, make a link', 800, { label: /curry/ }),
  one('h7', 'we had a curry, came to £96, 8 of us, do me a link', 1200, { expected: 8, label: /curry/ }),
  one('h8', 'taxi was 40 split between 4, link please', 1000, { expected: 4, label: /taxi/ }),
  one('h9', 'birthday dinner for jess, £25 each, 10 people, need a group link', 2500, { expected: 10, label: /birthday dinner for jess/ }),
  one('h10', 'sort a kitty for the stag, 50 each', 5000, { label: /stag/ }),
  one('h11', "create group link £12.50 each for jess's leaving do, 9 of us", 1250, { expected: 9, label: /leaving do/ }),
  one('h12', 'i need to collect 5 pounds from 14 people for football', 500, { expected: 14, label: /football/ }),
  one('h13', '5 each for football tonight, 14 playing, send me the link', 500, { expected: 14, label: /football/ }),
  one('h14', 'link for the lads please, 6 quid', 600),
  one('h15', 'can everyone pay me for football using a link, its 5 each', 500, { label: /football/ }),
  one('h17', 'do a link for sunday league subs, £3 a game', 300, { label: /sunday league subs/ }),
  one('h19', 'football link for tonight', 'ask'),
  { id: 'h20', steps: ['request £5 each from 14 people for football', 'whats my balance', 'football link for tonight'], want: 500, expected: 14, label: /football/, links: 2 },
  one('h21', 'can you make me a link for tonights 7 a side its £4.50 each', 450, { label: /7 a side/ }),
  one('h24', 'make a link so the boys can send me 5 each for football', 500, { label: /football/ }),
  one('h25', 'need a whip round link for daves leaving present, tenner each', 1000, { label: /daves leaving present/ }),
  { id: 'h26', steps: ['the lads want a link', '6'], want: 600 },
  { id: 'h27', steps: ['make a link for the pitch, it was £84', '12'], want: 700, expected: 12 },
  { id: 'h28', steps: ['make a link for the lads, football was £6', 'each'], want: 600, label: /football/ },
  // ---- must NOT make a group link
  one('m1', 'send me the link for my bank', 'none'),
  one('m2', 'can you link my monzo', 'none'),
  one('m3', 'the lads owe me nothing', 'none'),
  one('m4', 'make a link for jay to pay me £20', 'none'),
  one('m5', 'everyone in the group chat is annoying', 'none'),
  one('m6', 'football was great tonight, 5 of us went for a curry', 'none'),
  one('m8', 'send the group link to jay', 'none'),
  one('m9', 'how do i make a group link', 'none'),
  one('m10', 'is there a link for football', 'none'),
  one('m11', 'i sent the lads a link yesterday', 'none'),
  one('m14', 'link', 'none'),
  one('m15', 'pay the lads £5 each', 'none'),
  one('m16', 'transfer £70 to the football group account', 'none'),
  one('m17', '£5 each', 'none'),
  one('m18', "the group link isnt right", 'none'),
  one('m19', 'lads link up tonight?', 'none'),
  one('m20', 'put £5 each way on arsenal', 'none'),
  one('m21', 'thanks for the link', 'none'),
  one('m22', 'got the link thanks', 'none'),
  one('m23', 'everyone owes jay £5', 'none'),
  one('m24', 'can everyone pay jay £5 for football', 'none'),
  { id: 'm25', steps: ['group link for football', 'send jay £5'], want: 'none' },
  { id: 'm26', steps: ['£12 lunch', 'make a link for the lads'], want: 'ask' },
];

// ---- running one chat through the real router (no model unless one is handed in) ----------------------------------------------------

/** The demo's switches (2 Dec 2026): the chats are read the way the live assistant reads them. */
export const SWITCHES = ['SPLIT_ENABLED', 'REQUESTS_ENABLED', 'GROUP_REQUEST_ENABLED', 'SEND_MONEY_ENABLED', 'SEND_LATER_ENABLED', 'SEND_QUICK_ENABLED',
  'CORE_THREE_ENABLED', 'CONVO_MEMORY_ENABLED', 'CONVO_TOPIC_ENABLED', 'BALANCE_ENABLED', 'OPEN_CHAT_ENABLED', 'OWE_ENABLED', 'RUNWAY_ENABLED',
  'PAY_WITH_STASH_ENABLED', 'MULTI_BANK_ENABLED', 'DATA_VIEW_ENABLED', 'SECRET_GUARD_ENABLED', 'ACCOUNT_MASK_ENABLED'];

export const CHAT_DAY = '2026-12-02';

/** A signed-up person with pay-back details saved, texting on iMessage (where a question let go is set aside, as live). */
export async function groupWorld(llm: LlmClient | null = null, o: { log?: (line: string) => void } = {}) {
  const store = createStore();
  const clock = createClock(londonAt(CHAT_DAY, '09:00').toISOString());
  const deps: Deps = { store, clock, llm, send: createRecordingSender(store, clock), baseUrl: 'https://stash.test', log: o.log ?? (() => {}), guardLog: () => {} };
  const { userId } = await signUp(deps, { name: 'Sam Carter', phone: '+447700900123', personaId: 'sam', consent: true });
  const st = store.require(userId);
  if (st.onboarding) st.onboarding.step = 'done';
  for (const q of st.questions) q.status = 'answered';
  refresh(st, clock.now());
  store.put(st);
  clock.set(londonAt(CHAT_DAY, '12:00').toISOString());
  const s = (): UserState => store.require(userId);
  /** Says one text `afterMs` later; what Stash sent back. */
  const say = async (text: string, afterMs = 30_000): Promise<OutboundMessage[]> => {
    clock.set(new Date(clock.now().getTime() + afterMs).toISOString());
    const n = s().outbox.length;
    recordInbound(store, clock, userId, text, 'imessage', {});
    await handleInbound(deps, { userId, text, channel: 'imessage', alreadyRecorded: true });
    return s().outbox.slice(n).filter((m) => m.delivery?.status !== 'duplicate');
  };
  await say('04-00-04 12345678 Sam Carter');
  await say('yes');
  return { say, s, deps, userId, clock };
}

/** Runs one chat. `why`: '' when it left what the chat wants, else what went wrong. `style`: any message that breaks the copy rules. */
export async function runChat(llm: LlmClient | null, chat: Chat, o: { log?: (line: string) => void } = {}): Promise<{ why: string; replies: string[]; style: string[] }> {
  const w = await groupWorld(llm, o);
  const replies: string[] = [];
  const style: string[] = [];
  for (const step of chat.steps) {
    try {
      const out = await w.say(step);
      for (const m of out) for (const problem of checkMessage(m.text, m.kind)) style.push(`${problem}: ${m.text}`);
      replies.push(out.map((m) => m.text).join('\n'));
    } catch (e) { replies.push(`(error: ${(e as Error).message})`); }
  }
  const open = (w.s().requests ?? []).filter((r) => r.status === 'open');
  const groups = open.filter((r) => r.group);
  const g = groups.at(-1);
  const last = replies.at(-1) ?? '';
  let why = '';
  if (replies.some((r) => r.startsWith('(error'))) why = replies.find((r) => r.startsWith('(error'))!;
  else if (chat.want === 'none') { if (groups.length) why = `made a group link (${g!.amountMinor}p)`; }
  else if (chat.want === 'ask') { if (groups.length || !last.includes('?')) why = 'no question'; }
  else if (!g) why = open.length ? 'made a single request' : 'no link';
  else if (g.amountMinor !== chat.want) why = `amount ${g.amountMinor}p, wanted ${chat.want}p`;
  else if (chat.expected && g.expected !== chat.expected) why = `head count ${g.expected ?? 'none'}, wanted ${chat.expected}`;
  else if (chat.label && !chat.label.test(g.label ?? '')) why = `label ${JSON.stringify(g.label ?? '')}`;
  else if (groups.length > (chat.links ?? 1)) why = `${groups.length} group links`;
  return { why, replies, style };
}
