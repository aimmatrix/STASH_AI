// bash scripts/run.sh scripts/probe-memory.ts [--only=<id>] [--no-model]
// Conversation-memory probe (2 Dec 2026): scripted iMessage chats through the REAL router (and the real model when a key is set) with a
// fake Plaid, including inline replies ("reply" on an earlier bubble). Prints what Stash said. Nothing is sent or stored.
import { readFileSync } from 'node:fs';
import { createStore } from '../src/store/store';
import { createClock, localAt } from '../src/clock';
import { createRecordingSender, recordInbound } from '../src/transport/outbox';
import { onboardUser } from '../src/brain/onboard';
import { completeLink } from '../src/brain/linking';
import { handleInbound } from '../src/brain/router';
import { createLlm } from '../src/brain/llm';
import { createProviders } from '../src/bank';
import { createVault, KEY_ENV } from '../src/bank/vault';
import type { Deps, LlmClient, UserState } from '../src/types';

const fx = (name: string): Record<string, unknown> => JSON.parse(readFileSync(new URL(`../test/fixtures/plaid/${name}.json`, import.meta.url), 'utf8'));
const TODAY = '2026-12-02';
const DETAILS = '40-47-84 31927729 Jay Smith';

interface Step { text: string; /** Inline reply to the newest earlier message (either side) holding these words. */ to?: string; note?: string }
interface Convo { id: string; title: string; steps: Step[] }
const S = (text: string, to?: string, note?: string): Step => ({ text, ...(to ? { to } : {}), ...(note ? { note } : {}) });

const SETUP_JAY: Step[] = [S('send £20 to Jay for dinner'), S(DETAILS), S('YES')];
const SETUP_PAYBACK: Step[] = [S('Add my pay back details'), S('Account name is Sam Test 121342 and 12463857'), S('yes')];
export const CONVOS: Convo[] = [
  { id: 'send-follow', title: 'Follow-ups after a send', steps: [...SETUP_JAY,
    S('who did i just pay'), S('how much was it'), S('what was it for'), S('send him another 5'), S('did the 20 go through?'), S('what have i sent today')] },
  { id: 'inline-statement', title: 'Inline replies to things Stash said', steps: [...SETUP_JAY, ...SETUP_PAYBACK,
    S('send jay 5'), S('request £10 from Maya for the taxi'),
    S('did this go through?', 'approve the £20'), S('send this again', 'approve the £20'), S('no'),
    S('has she paid this?', '£10'), S('make this 15', 'request £10 from Maya'),
    S('do this again', 'send £20 to Jay for dinner'), S('no')] },
  { id: 'open-memory', title: 'Things said in passing', steps: [
    S('im going to manchester this weekend for my cousins wedding'), S("what's my balance"), S('can i afford a £60 jacket'), S('what about 40'),
    S('what did i say i was doing this weekend?'), S('and how much was the jacket i asked about'), S('what was the first thing i asked you today')] },
  { id: 'pieces', title: 'A send in pieces with an interruption', steps: [...SETUP_JAY,
    S('i need to pay jay back for the cinema'), S('it was 12'), S('actually make it 15'), S('wait whats my balance first'), S('ok go ahead'), S('yes')] },
  { id: 'booked-inline', title: 'Booked payments answered by reply', steps: [...SETUP_JAY,
    S('send jay £5 tomorrow at 9am'), S('send jay £7 on friday'),
    S('what time is this going', 'link for £5 to Jay'), S('cancel this one', 'link for £5 to Jay'), S('move this to saturday', 'link for £7 to Jay'), S('which payments do i have booked')] },
  { id: 'reply-own', title: 'Replying to my own text', steps: [...SETUP_JAY, ...SETUP_PAYBACK,
    S('request 8 from tom'), S('actually 9', 'request 8 from tom'), S('why did you ask me that', 'split pages'),
    S('same to maya', 'request 8 from tom'), S('send that to jay as well')] },
  { id: 'safe', title: 'Must NOT carry', steps: [...SETUP_JAY,
    S('thanks'), S('dont send him anything else'), S('what if i sent him another 20'), S('lol'), S('ok'), S('double it'), S('send him half of that')] },
];

async function world(llm: LlmClient | null): Promise<{ deps: Deps; userId: string; s: () => UserState; flush: () => Promise<void> }> {
  const env: Record<string, string> = { PLAID_CLIENT_ID: 'plaid-client-0001', PLAID_SECRET: 'plaid-secret-zzzz-0002', BANK_PROVIDER_GB: 'plaid' };
  Object.assign(process.env, env);
  const store = createStore();
  const clock = createClock(localAt(TODAY, '09:00').toISOString());
  const json = (b: unknown) => new Response(JSON.stringify(b), { status: 200 });
  let payments = 0; let identityUpdated = false;
  const f = (async (input: RequestInfo | URL, init?: RequestInit) => {
    const url = new URL(String(input));
    const body = JSON.parse(String(init?.body ?? '{}')) as Record<string, unknown>;
    switch (url.pathname) {
      case '/link/token/get': return json(fx('link_token_get'));
      case '/item/public_token/exchange': return json(fx('item_public_token_exchange'));
      case '/accounts/balance/get': case '/accounts/get': return json({ accounts: [{ account_id: 'chk', name: 'Current Account', type: 'depository', subtype: 'checking', balances: { current: 1000, iso_currency_code: 'GBP' } }], item: { institution_name: 'Royal Bank of Plaid' } });
      case '/auth/get': return json({ numbers: { bacs: [] } });
      case '/transactions/sync': return json({ added: [], modified: [], removed: [], has_more: false, next_cursor: 'c1', transactions_update_status: 'HISTORICAL_UPDATE_COMPLETE' });
      case '/user/update': identityUpdated = true; return json({ request_id: 'r' });
      case '/user/create': return json({ user_id: 'usr_sandbox1', request_id: 'r' });
      case '/payment_initiation/recipient/create': return json({ recipient_id: 'recipient-1', request_id: 'r' });
      case '/payment_initiation/payment/create':
        if (!identityUpdated) return new Response(JSON.stringify({ error_code: 'INVALID_FIELD', error_message: 'the user must have a name' }), { status: 400 });
        payments += 1; return json({ payment_id: `payment-id-sandbox-${payments}`, status: 'PAYMENT_STATUS_INPUT_NEEDED', request_id: 'r' });
      case '/link/token/create': return json({ link_token: 'link-sandbox-pay-0001', hosted_link_url: ['https://secure.plaid.com', 'hl', `pay-000${payments}`].join('/'), expiration: '2026-12-02T13:00:00Z', request_id: 'r' });
      case '/payment_initiation/payment/get': return json({ payment_id: body.payment_id, status: 'PAYMENT_STATUS_INPUT_NEEDED', amount: { currency: 'GBP', value: 20 }, request_id: 'r' });
      default: return new Response('{}', { status: 404 });
    }
  }) as typeof fetch;
  const background: Promise<void>[] = [];
  const deps: Deps = {
    store, clock, llm, send: createRecordingSender(store, clock), baseUrl: 'https://stash.test', log: (l) => { if (process.argv.includes('--logs')) console.log(`      . ${l}`); },
    bank: { providers: createProviders(env, f, () => clock.now()), vault: createVault({ [KEY_ENV]: '00112233445566778899aabbccddeeff00112233445566778899aabbccddeeff' }) },
    payments: { fetch: f, sleep: async () => {}, onBackground: (p) => { background.push(p); } },
  };
  const { userId } = await onboardUser(deps, { name: 'Sam Test', phone: '+447700900123', personaId: 'bank', consent: true, email: 'sam@example.com' });
  const linked = await deps.bank!.providers.plaid.finish({ token: 't', callbackUrl: 'https://stash.test/link/t/back', query: {}, meta: { link_token: String(fx('link_token_get').link_token) } });
  await completeLink(deps, store.require(userId), linked);
  const st = store.require(userId);
  if (st.onboarding) st.onboarding.step = 'done';
  for (const q of st.questions) q.status = 'answered';
  st.profile.paidAt = localAt(TODAY, '09:00').toISOString();
  // --hide=jay: that person is on an owe note, so a model never sees their name (context.ts namesToRedact), as for anyone in a real
  // bank history. The carry-on read must still work (carryOn.ts carryAsk gives them a stand-in).
  const hide = process.argv.find((x) => x.startsWith('--hide='))?.slice(7);
  if (hide) st.owes = [...(st.owes ?? []), { id: 'o1', name: hide, amountMinor: 500, currency: 'GBP', direction: 'i_owe', status: 'open', at: clock.now().toISOString() }] as unknown as typeof st.owes;
  store.put(st);
  clock.set(localAt(TODAY, '12:00').toISOString());
  return { deps, userId, s: () => store.require(userId), flush: async () => { while (background.length) await background.shift(); } };
}

export async function run(llm: LlmClient | null, conv: Convo): Promise<[string, string][]> {
  const w = await world(llm);
  const out: [string, string][] = [];
  console.log(`\n=== ${conv.id}: ${conv.title}`);
  for (const step of conv.steps) {
    w.deps.clock.set(new Date(w.deps.clock.now().getTime() + 30_000).toISOString());
    const st = w.s();
    const n = st.outbox.length;
    let replyTo: { from: 'stash' | 'user'; id: string; at: string } | undefined;
    if (step.to) {
      const all = [...st.outbox.map((m) => ({ from: 'stash' as const, m })), ...st.inbox.map((m) => ({ from: 'user' as const, m }))].sort((a, b) => (a.m.at < b.m.at ? 1 : -1));
      const hit = all.find((x) => x.m.text.includes(step.to!));
      if (hit) replyTo = { from: hit.from, id: hit.m.id, at: hit.m.at }; else console.log(`  (!! nothing to reply to holds ${JSON.stringify(step.to)})`);
    }
    recordInbound(w.deps.store, w.deps.clock, w.userId, step.text, 'imessage', replyTo ? { replyTo } : {});
    let reply = '';
    try {
      await handleInbound(w.deps, { userId: w.userId, text: step.text, channel: 'imessage', alreadyRecorded: true });
      await w.flush();
      reply = w.s().outbox.slice(n).filter((m) => m.delivery?.status !== 'duplicate').map((m) => m.text).join('\n   //   ');
    } catch (e) { reply = `(error: ${(e as Error).message})`; }
    const target = replyTo ? `   [reply to ${replyTo.from}: "${(replyTo.from === 'stash' ? st.outbox : st.inbox).find((m) => m.id === replyTo!.id)!.text.slice(0, 50).replace(/\n/g, ' ')}…"]` : '';
    console.log(`  > ${step.text}${target}\n      ${reply.replace(/\n/g, '\n      ') || '(nothing)'}`);
    out.push([step.text, reply]);
  }
  return out;
}

async function main(): Promise<void> {
  const args = process.argv.slice(2);
  const only = args.find((a) => a.startsWith('--only='))?.slice(7);
  const llm = args.includes('--no-model') ? null : createLlm(process.env, undefined, () => {});
  if (!llm) console.log('(no model key, or --no-model: rules only)');
  const custom = args.find((a) => a.startsWith('--say='))?.slice(6);
  if (custom) { await run(llm, { id: 'custom', title: 'custom', steps: custom.split('|').map((t) => { const [text, to] = t.split('@@'); return S(text.trim(), to?.trim()); }) }); return; }
  for (const conv of CONVOS.filter((c) => !only || only.split(',').some((o) => c.id.startsWith(o)))) await run(llm, conv);
}

main().catch((e) => { console.error(e); process.exit(1); });
