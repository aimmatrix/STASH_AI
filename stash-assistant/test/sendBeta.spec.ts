// Owner, 4 Dec 2026 ("add the whole cant do transfers yet"): in the beta (UK links only read), every way of asking Stash to pay or
// move money gets one plain "not yet" line by rules, and the help list says it too. Nothing here may reach a model.
import { describe, expect, it } from 'vitest';
import { chat } from './support/chat';
import { FakeLlm } from '../src/brain/llm';
import { sendBetaReply, sendNowReply } from '../src/brain/sendBetaTurn';
import { PAY_BILLS_NOT_YET, SCHEDULE_NOT_YET, SEND_NOT_YET, SEND_WHEN, SEND_WHY } from '../src/copy/sendMoney';
import { CANT_MOVE_OWN } from '../src/copy/openChat';
import { SEND_BETA_BULLET } from '../src/copy/replies';

const SWITCHES = ['CORE_THREE_ENABLED', 'SEND_MONEY_ENABLED', 'SEND_LATER_ENABLED', 'SEND_QUICK_ENABLED', 'REQUESTS_ENABLED', 'OPEN_CHAT_ENABLED', 'DATA_VIEW_ENABLED', 'NOTIFY_PREFS_ENABLED', 'MULTI_BANK_ENABLED', 'UK_BANKS_ONLY', 'BALANCE_ENABLED'];
const BETA = { BANK_PROVIDER_GB: 'fena', FENA_TERMINAL_ID: 'abc123abc123abc123abc123', FENA_TERMINAL_SECRET: 'secret' };

async function beta(env: Record<string, string> = BETA) {
  const llm = new FakeLlm({ classify: null, reply: 'MODEL-REPLY', structured: null });
  const w = await chat({ persona: 'sam', switches: SWITCHES, env, llm });
  w.s().profile.country = 'GB';
  return { w, llm };
}

const CASES: Array<[string, string]> = [
  ['pay my rent', PAY_BILLS_NOT_YET],
  ['pay my rent every month', PAY_BILLS_NOT_YET],
  ['can stash pay my bills?', PAY_BILLS_NOT_YET],
  ['can you pay for things', PAY_BILLS_NOT_YET],
  ['can you pay my credit card', PAY_BILLS_NOT_YET],
  ['pay the electric bill for me', PAY_BILLS_NOT_YET],
  ['can i pay my landlord through you', PAY_BILLS_NOT_YET],
  ['schedule a payment', SCHEDULE_NOT_YET],
  ['set up a standing order', SCHEDULE_NOT_YET],
  ['can you set up a direct debit', SCHEDULE_NOT_YET],
  ['can you move money', SEND_NOT_YET],
  ['i want to make a payment', SEND_NOT_YET],
  ['make a transfer', SEND_NOT_YET],
  ['is sending money free', SEND_NOT_YET],
  ['how much does it cost to send money', SEND_NOT_YET],
  ['why cant i send money', SEND_WHY],
  ['why are transfers not working', SEND_WHY],
  ['when can i send money', SEND_WHEN],
  ['when will transfers be ready', SEND_WHEN],
  ['move 50 to savings', CANT_MOVE_OWN],
  ['move money between my accounts', CANT_MOVE_OWN],
  ['send £20 to jay', SEND_NOT_YET],
];

describe('the beta: Stash cannot move money yet, and says so every time', () => {
  it.each(CASES)('"%s" gets the fixed line, with no model', async (text, line) => {
    const { w, llm } = await beta();
    expect(await w.say(text)).toEqual([line]);
    expect(llm.classifyCalls.length + llm.replyCalls.length).toBe(0);
  });

  it('the help list says bank transfers are not ready yet', async () => {
    const { w } = await beta();
    const help = (await w.say('help')).join('\n');
    expect(help).toContain(SEND_BETA_BULLET);
    expect(help).not.toMatch(/Send money/);
  });

  it('a question about their own payments is still answered from their money, never the beta line', async () => {
    for (const text of ['did i pay my rent', 'when does my rent come out', 'how much is my rent', 'what bills do i pay', 'whats coming out', 'when is payday']) {
      const { w } = await beta();
      const said = (await w.say(text)).join('\n');
      expect(said, text).not.toMatch(/in beta/);
      expect(sendBetaReply(w.s(), text, { ...BETA, SEND_MONEY_ENABLED: '1' }), text).toBeNull();
    }
  });

  it('advice about paying something off is never the beta line', () => {
    const env = { ...BETA, SEND_MONEY_ENABLED: '1' };
    const state = { profile: { phone: '+447700900000' }, goals: [], banks: [] } as never;
    for (const text of ['pay off my loan or save', 'pay off my credit card faster how', 'clear my debt', 'pay my rent on time reminder', 'i paid my rent', 'can you pay attention', 'how do i pay less tax', 'should i pay off my loan']) expect(sendBetaReply(state, text, env), text).toBeNull();
    for (const text of ['pay my rent', 'pay my rent every month', 'pay my phone bill for me', 'can you pay my credit card on the 1st']) expect(sendBetaReply(state, text, env), text).toBe(PAY_BILLS_NOT_YET);
  });

  it('getting paid still works: a request is never told "not yet"', async () => {
    for (const text of ['ask jay for £20', 'send a payment link', 'set up a payment reminder', 'request £15 from sam']) {
      const { w } = await beta();
      expect((await w.say(text)).join('\n'), text).not.toMatch(/in beta/);
    }
  });

  it('a person whose bank can pay never hears the beta line', async () => {
    const { w } = await beta({});
    for (const text of ['pay my rent', 'when can i send money', 'set up a standing order', 'can you move money']) {
      expect(sendBetaReply(w.s(), text, { SEND_MONEY_ENABLED: '1' }), text).toBeNull();
      expect((await w.say(text)).join('\n'), text).not.toMatch(/in beta/);
    }
    expect((await w.say('help')).join('\n')).not.toContain(SEND_BETA_BULLET);
  });

  it('a person with an earlier bank that CAN pay is told how to send, and their help list offers it (live, 4 Dec 2026)', async () => {
    const { w, llm } = await beta();
    w.s().bank = { provider: 'plaid', id: 'bplaid', institution: 'Monzo', status: 'ok', ownNames: [], credential: 'sealed-x', accounts: [{ id: 'p1', type: 'TRANSACTION', name: 'Current', balance: 11000, currency: 'GBP' }] } as never;
    for (const text of ['why cant i send money', 'when can i send money']) {
      const said = (await w.say(text)).join('\n');
      expect(said, text).toMatch(/^You can send money from your bank now\. Just text it, like "send £20 to Jay"/);
      expect(said, text).not.toMatch(/in beta|coming soon/);
    }
    expect(llm.classifyCalls.length + llm.replyCalls.length).toBe(0);
    const help = (await w.say('help')).join('\n');
    expect(help).toMatch(/Send money/);
    expect(help).not.toContain(SEND_BETA_BULLET);
    // (Someone whose bank cannot pay never hears "you can send now".)
    const other = await beta();
    expect(sendNowReply(other.w.s(), 'why cant i send money', { ...BETA, SEND_MONEY_ENABLED: '1' })).toBeNull();
  });

  it('with sending switched off altogether, nothing changes', async () => {
    const { w } = await beta();
    expect(sendBetaReply(w.s(), 'pay my rent', { ...BETA })).toBeNull();
  });
});
