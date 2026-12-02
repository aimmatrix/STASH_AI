// Money talk (owner, 1 Dec 2026): "work on the whole conversation of asking how much I have and sending money to this person: make it
// smoother, better and smarter". Each test is a conversation that went wrong in the 150-conversation run before the change (the reply it
// used to get is in the test's name or comment). The real router (handleInbound), a fake Plaid fetch; nothing reaches the network.
import { afterEach, describe, expect, it, vi } from 'vitest';
import { DETAILS, LINK_URL, world, type World } from './support/sendWorld';
import { accountsAsk, balanceFollow } from '../src/brain/balanceTurn';
import { enoughAsAfford, readEnoughToSend, readSendOpener, tidySend, type PayeeBook } from '../src/brain/moneyTalk';

afterEach(() => { vi.unstubAllEnvs(); vi.restoreAllMocks(); });

/** The owner's launch switches (docs/hosting.md, "Launch with the three core features"). */
const LAUNCH = {
  SEND_LATER_ENABLED: '1', SPLIT_ENABLED: '1', REQUESTS_ENABLED: '1', GROUP_REQUEST_ENABLED: '1', BALANCE_ENABLED: '1',
  MULTI_BANK_ENABLED: '1', CORE_THREE_ENABLED: '1', OPEN_CHAT_ENABLED: '1', SEND_MONEY_PER_DAY: '20',
};
const BALANCE = 'You have £1,000.00 in your Royal Bank of Plaid Current Account';
const READ_BACK = /^Send £20 to Jay Smith \(account ending 7729\)\?/;

/** A person past sign-up with nothing open; `saved`: Jay was paid £5 once, so he is saved. */
async function ready(o: { saved?: boolean; signupOpen?: boolean } = {}): Promise<World> {
  const w = await world({ env: LAUNCH });
  if (!o.signupOpen) { const s = w.s(); s.flow = undefined; w.deps.store.put(s); }
  if (o.saved) { for (const t of ['send £5 to Jay', DETAILS, 'yes']) await w.say(t); await w.flush(); }
  return w;
}
const created = (w: World): number => w.paths('/payment_initiation/payment/create').length;
/** Whether any model was asked during these texts. */
async function quiet(w: World, text: string): Promise<{ reply: string; model: boolean }> {
  const before = w.llm.classifyCalls.length + w.llm.replyCalls.length;
  const reply = await w.say(text);
  return { reply, model: w.llm.classifyCalls.length + w.llm.replyCalls.length > before };
}

describe('"how much do I have": the bank, however it is said', () => {
  it('every everyday wording gets the balance, by rule, in one plain sentence', async () => {
    const w = await ready();
    for (const text of [
      "what's my balance", 'how much do I have', 'how much have I got', 'how much i got', 'how much you have in the bank', 'how much do we have in the bank',
      'do I have any money', 'am I broke', 'how much cash do I have', 'what do I have in the bank', 'can you check how much I have', 'tell me how much I have',
      'bal', 'my money', 'available balance', 'funds', 'how rich am I', 'what am I working with', 'whats my bank balance looking like',
      'hw much do i hve', 'how much is in my acount', 'how much £ do I have', 'how much do I have available',
    ]) {
      const r = await quiet(w, text);
      expect(r.reply, text).toContain(BALANCE);
      expect(r.model, `${text} asked a model`).toBe(false);
    }
  });

  it('a budget question is still the budget, and a figure is still a statement', () => {
    for (const text of ['how much do I have left', 'how much can I spend', 'how much have I got to spend this week', 'I have £300 in my account', 'how much do I have to pay jay', 'money is tight']) {
      expect(accountsAsk(text), text).toBeNull();
    }
    expect(accountsAsk('how much do I have')).toEqual({ scope: 'all', soft: true });
  });

  it('with no bank linked, "how much do I have" is read as it always was (never "you have not linked a bank")', async () => {
    const w = await world({ env: LAUNCH, link: 'none' });
    expect(await w.say('how much do I have')).not.toMatch(/linked a bank|without a linked bank/);
  });
});

describe('the next thing said after a balance', () => {
  it('"is that up to date?", "that\'s wrong", "which bank is that", "refresh it" are answered about that balance', async () => {
    const w = await ready();
    await w.say("what's my balance");
    expect(await w.say('is that up to date?')).toMatch(/^That's what Royal Bank of Plaid gave me at /);
    await w.say("what's my balance");
    expect(await w.say("that's wrong")).toMatch(/can run behind your banking app/);
    await w.say("what's my balance");
    expect(await w.say('which bank is that')).toBe("That's your Royal Bank of Plaid Current Account.");
    await w.say("what's my balance");
    expect(await w.say('refresh it')).toContain(BALANCE);
  });

  it('"and my savings?" with no savings account says so; "and my card" likewise', async () => {
    const w = await ready();
    await w.say("what's my balance");
    expect(await w.say('and my savings?')).toBe("I can't see a savings account in your linked banks.");
    await w.say("what's my balance");
    expect(await w.say('and my card')).toBe("I can't see a credit card in your linked banks.");
  });

  it('only right after a balance: the same words out of the blue are not taken', async () => {
    const w = await ready();
    await w.say('thanks');
    expect(await w.say('is that up to date?')).not.toMatch(/gave me at/);
    expect(balanceFollow('is that up to date?')).toEqual({ kind: 'fresh' });
    expect(balanceFollow('refresh it')).toEqual({ kind: 'refresh' });
    expect(balanceFollow('spent 5 on lunch')).toBeNull();
  });

  it('"ok send £20 of that to Jay" after a balance is the send (it got: To pay Jay, say "send £20 to Jay")', async () => {
    const w = await ready({ saved: true });
    await w.say("what's my balance");
    expect(await w.say('ok send £20 of that to Jay')).toMatch(READ_BACK);
  });
});

describe('the balance and the send in one question', () => {
  it('"do I have enough to send Jay £20": yes, what would be left, and a yes sets it up', async () => {
    const w = await ready({ saved: true });
    expect(await w.say('do I have enough to send Jay £20')).toBe("Yes. You have £1,000, so you'd have £980 left after sending Jay £20. Want me to set it up?");
    expect(await w.say('yes')).toMatch(READ_BACK);
    expect(created(w)).toBe(1); // (only the £5 that saved Jay: the offer's yes is never the payment's YES)
  });

  it('"how much will I have left if I send £200 to Jay" and one that does not fit', async () => {
    const w = await ready({ saved: true });
    expect(await w.say('how much will I have left if I send £200 to Jay')).toMatch(/^You'd have £800 left: you have £1,000 now and £200 would go to Jay\./);
    expect(await w.say('have I got enough to pay jay 2k')).toBe('Not quite. You have £1,000, which is £1,000 short of the £2,000 for Jay.');
  });

  it('"have I got enough for a £60 jacket" is the afford question (it was LOGGED as a £60 spend)', async () => {
    const w = await ready();
    const spends = w.s().txns.length;
    expect(await w.say('have I got enough for a £60 jacket')).not.toMatch(/^Got it, £60/);
    expect(w.s().txns.length).toBe(spends);
    expect(enoughAsAfford('have I got enough for a £60 jacket')).toBe('can I afford a £60 jacket');
    expect(enoughAsAfford('have I got enough')).toBeNull();
    expect(readEnoughToSend('do I have enough to send jay £20', w.s())).toMatchObject({ name: 'Jay', amountMinor: 2000 });
  });
});

describe('a send said in pieces', () => {
  it('"send money" -> who and how much -> "jay" -> how much -> "20": the send (it got "I\'m not sure" three times)', async () => {
    const w = await ready();
    expect(await w.say('send money')).toBe('Who do you want to send money to, and how much?');
    expect(await w.say('jay')).toBe('How much do you want to send Jay?');
    expect(await w.say('20')).toBe("What's Jay's sort code, account number and the name on their account?");
    expect(await w.say(DETAILS)).toMatch(/^Send £20 to Jay Smith/);
    expect(await w.say('yes')).toContain(LINK_URL);
  });

  it('every way of starting with nothing: one question for both; the answer in one go is the send', async () => {
    for (const text of ['I want to send money', 'transfer money', 'make a payment', 'i wanna pay someone', 'can you pay people for me', 'I want to send someone money']) {
      const w = await ready();
      expect(await w.say(text), text).toBe('Who do you want to send money to, and how much?');
      expect(await w.say('£20 to my mum'), text).toBe("What's Mum's sort code, account number and the name on their account?");
      vi.unstubAllEnvs();
    }
  });

  it('"pay jay" asks how much, with last time\'s amount; "20", "a tenner", "about 20 quid" all answer it', async () => {
    for (const [answer, amount] of [['20', '£20'], ['a tenner', '£10'], ['about 20 quid', '£20'], ['the same', '£5']] as const) {
      const w = await ready({ saved: true });
      expect(await w.say('pay jay')).toBe('How much do you want to send Jay? Last time it was £5.');
      expect(await w.say(answer), answer).toMatch(new RegExp(`^Send ${amount} to Jay Smith`));
      vi.unstubAllEnvs();
    }
  });

  it('"send 20" asks who; "pay my mum" asks how much; a sign-up question left open does not swallow them', async () => {
    const w = await ready({ signupOpen: true });
    expect(await w.say('send money')).toContain('Who do you want to send money to, and how much?');
    const v = await ready();
    expect(await v.say('send 20')).toBe('Who do you want to send £20 to?');
    // (2 Dec 2026, send it however you say it: said as the answer to "Who …?", it is who the £20 is for.)
    expect(await v.say('pay my mum')).toBe("What's Mum's sort code, account number and the name on their account?");
    const u = await ready();
    expect(await u.say('pay my mum')).toBe('How much do you want to send Mum?');
  });
});

describe('a send said the way people say it to someone they pay often', () => {
  it('"send him 10", "send jay another fiver", "send jay the same again", "same again", "jay 20", "20 to jay", "shoot jay 20 quid"', async () => {
    const w = await ready({ saved: true });
    for (const [text, amount] of [
      ['send him 10', '£10'], ['send her a tenner', '£10'], ['send jay another fiver', '£5'], ['send jay the same again', '£5'], ['same again', '£5'],
      ['jay 20', '£20'], ['20 to jay', '£20'], ['shoot jay 20 quid', '£20'], ['sned jay 20', '£20'], ['pay jay back 15', '£15'],
    ] as const) {
      expect(await w.say(text), text).toMatch(new RegExp(`^Send ${amount} to Jay Smith \\(account ending 7729\\)\\?`));
      await w.say('no');
    }
    expect(created(w)).toBe(1);
  });

  it('"jay 20" for someone NOT saved is not a send (a spend may be called anything)', async () => {
    const w = await ready();
    expect(await w.say('jay 20')).not.toMatch(/sort code/);
  });

  it('"send jay 2k" is £2,000 (it was LOGGED as spending "on send jay"); "send £20 to jay and £30 to mum" starts with the first', async () => {
    const w = await ready({ saved: true });
    const spends = w.s().txns.length;
    expect(await w.say('send jay 2k')).toBe('I can only send up to £250 at a time.');
    const two = await w.say('send £20 to jay and £30 to mum');
    expect(two).toMatch(READ_BACK);
    expect(two).toContain('For the next one, say "send £30 to Mum".');
    // (A refusal of the first says nothing about a next one.)
    await w.say('no');
    expect(await w.say('send £5000 to jay and £30 to mum')).toBe('I can only send up to £250 at a time.');
    expect(w.s().txns.length).toBe(spends);
  });

  it('"send jay half of what\'s in my account" asks for a figure, with what they have', async () => {
    const w = await ready({ saved: true });
    expect(await w.say("send jay half of what's in my account")).toBe('I need an exact amount to send Jay. You have £1,000 in your bank. How much shall I send?');
    expect(await w.say('20')).toMatch(READ_BACK);
  });

  it('never a person: "pay attention", "send jay a message", "transfer 50 to savings", "pay tesco 20"', async () => {
    const w = await ready();
    for (const text of ['pay attention', 'send jay a message', 'transfer 50 to savings', 'send love', 'pay rent', 'pay day', 'pay rise', 'give up', 'send it']) {
      expect(await w.say(text), text).not.toMatch(/How much do you want to send|Who do you want to send|^To pay /);
    }
    expect(await w.say('transfer 50 to savings')).toBe("I can't move money between your accounts. Your bank's app can do it in a minute.");
    // (An answer to "who and how much?" that is no one: never "How much do you want to send Not Sure?")
    await w.say('send money');
    expect(await w.say('not sure')).not.toMatch(/How much do you want to send/);
    expect(await w.say('pay tesco 20')).toMatch(/^Tesco isn't someone I can pay/);
  });

  it('the reader on its own', () => {
    const book: PayeeBook = { has: (n) => /^jay$/i.test(n), nameOf: (n) => (/^jay$/i.test(n) ? 'Jay' : undefined), lastTo: (n) => (/^jay$/i.test(n) ? 500 : undefined), last: { name: 'Jay', amountMinor: 500 } };
    const none: PayeeBook = { has: () => false, nameOf: () => undefined, lastTo: () => undefined };
    const s = {} as never;
    expect(tidySend('Can you send jay 2k please')).toBe('send jay £2000');
    expect(tidySend('send jay 50p')).toBe('send jay £0.50');
    expect(readSendOpener("don't send jay 20", { txns: [] } as never, book)).toBeNull();
    expect(readSendOpener('send him 10', { txns: [] } as never, none)).toEqual({ kind: 'ask_who', amountMinor: 1000 });
    expect(readSendOpener('same again', { txns: [] } as never, none)).toBeNull();
    expect(readSendOpener('how do I send money', { txns: [] } as never, book)).toBeNull();
    expect(s).toBeDefined();
  });
});

describe('a question asked while the payment waits for its YES: answered, and the payment is still there', () => {
  it('"wait what\'s my balance" then "yes" sends (it got "OK, nothing sent." then "Okay 👍")', async () => {
    const w = await ready({ saved: true });
    await w.say('send jay 20');
    const bal = await w.say("wait what's my balance");
    expect(bal).toContain(BALANCE);
    expect(bal).toContain('Reply YES to send the £20 to Jay Smith, or NO to cancel.');
    expect(created(w)).toBe(1);
    expect(await w.say('yes')).toContain(LINK_URL);
    await w.flush();
    expect(created(w)).toBe(2);
  });

  it('"hang on", "is that the right jay?", "how much will I have left", "is it safe", "how long will it take": each answered, none sends', async () => {
    const w = await ready({ saved: true });
    await w.say('send jay 20');
    expect(await w.say('hang on')).toBe("No rush. Reply YES when you're ready to send the £20 to Jay Smith, or NO to cancel.");
    expect(await w.say('is that the right jay?')).toMatch(/^It's going to Jay Smith: account ending 7729\./);
    expect(await w.say('how much will I have left')).toMatch(/^You have £1,000, so you'd have £980 left after this\./);
    expect(await w.say('is it safe')).toMatch(/you approve it in your own bank's app/);
    expect(await w.say('how long will it take')).toMatch(/^Usually within a couple of minutes/);
    expect(created(w)).toBe(1);
    expect(await w.say('ok go')).toContain(LINK_URL);
  });

  it('the thread never keeps the holder\'s name from an answer given at the read-back', async () => {
    const w = await ready({ saved: true });
    await w.say('send jay 20');
    await w.say('is that the right jay?');
    const kept = JSON.stringify(w.s().outbox.slice(-2));
    expect(kept).not.toContain('Jay Smith');
  });

  it('"from my current account", "add a reference: dinner", "tomorrow instead", "actually send it to mum" change it and read it back', async () => {
    const w = await ready({ saved: true });
    await w.say('send jay 20');
    expect(await w.say('from my current account')).toMatch(/^Send £20 to Jay Smith \(account ending 7729\) from your current account\?/);
    expect(await w.say('add a reference: dinner')).toMatch(/^Send £20 to Jay Smith \(account ending 7729\) for dinner from your current account\?/);
    expect(await w.say('tomorrow instead')).toMatch(/^Send £20 to Jay Smith \(account ending 7729\) tomorrow at 9am\?/);
    await w.say('no');
    await w.say('send jay 20');
    expect(await w.say('actually send it to mum')).toBe("What's Mum's sort code, account number and the name on their account?");
    expect(created(w)).toBe(1);
  });

  it('a bare "send", "go", "yse" are a yes; a no, a new spend and an off-topic text still end it with nothing sent', async () => {
    for (const yes of ['send', 'go', 'yse', 'yes go']) {
      const w = await ready({ saved: true });
      await w.say('send jay 20');
      expect(await w.say(yes), yes).toContain(LINK_URL);
      vi.unstubAllEnvs();
    }
    const w = await ready({ saved: true });
    await w.say('send jay 20');
    expect(await w.say('no')).toBe('OK, nothing sent.');
    await w.say('send jay 20');
    expect(await w.say('spent 5 on lunch')).toMatch(/^OK, nothing sent\./);
    expect(created(w)).toBe(1);
  });

  it('a payment bigger than any account holds is read back with a heads-up, to the person only', async () => {
    const w = await ready({ saved: true });
    const s = w.s();
    for (const a of s.bank?.accounts ?? []) a.balance = 1500;
    w.deps.store.put(s);
    const back = await w.say('send jay 20');
    expect(back).toContain('Heads up: your account shows £15, less than this payment, so your bank may turn it down.');
    expect(JSON.stringify(w.s().outbox.slice(-1))).not.toContain('Heads up');
  });
});

describe('a question asked while the details are waited for', () => {
  it('"what\'s my balance" keeps the send; the friend\'s details typed next are THEIR details (they were offered as the person\'s own pay-back details)', async () => {
    const w = await ready();
    await w.say('send £20 to Jay');
    const bal = await w.say("what's my balance");
    expect(bal).toContain(BALANCE);
    expect(bal).toContain("To send the £20 I still need Jay's sort code and account number.");
    const back = await w.say(DETAILS);
    expect(back).toMatch(/^Send £20 to Jay Smith \(sort code 40-47-84, account ending 7729\)\?/);
    expect(back).not.toMatch(/split pages/);
  });

  it('"I don\'t have his details", "one sec", "what do you need", "why do you need that", "is it safe": answered, still open', async () => {
    const w = await ready();
    await w.say('send £20 to Jay');
    expect(await w.say("I don't have his details")).toMatch(/^No problem\. Send me Jay's sort code and account number when you have them/);
    expect(await w.say('one sec')).toMatch(/^No problem\./);
    expect(await w.say('what do you need')).toMatch(/^Three things: Jay's 6-digit sort code, 8-digit account number/);
    expect(await w.say('why do you need that')).toMatch(/^So the money goes to the right account/);
    expect(await w.say('is it safe')).toMatch(/^Yes\. I never move money myself/);
    expect(await w.say(DETAILS)).toMatch(/^Send £20 to Jay Smith/);
  });

  it('a phone number is not bank details; a UK IBAN is; "make it 25" changes the amount; a balance at the name step keeps it', async () => {
    const w = await ready();
    await w.say('send £20 to Jay');
    expect(await w.say('his number is 07700900111')).toBe("I can't pay a phone number. I need Jay's sort code and account number.");
    expect(await w.say('make it 25')).toBe("OK, £25. What's Jay's sort code, account number and the name on their account?");
    expect(await w.say('GB29NWBK40478431927729')).toBe("What name is on Jay's account?");
    expect(await w.say("what's my balance")).toContain("What name is on Jay's account?");
    expect(await w.say('Jay Smith')).toMatch(/^Send £25 to Jay Smith \(sort code 40-47-84, account ending 7729\)\?/);
    expect(JSON.stringify(w.s().inbox ?? [])).not.toContain('31927729');
  });
});

describe('after the link', () => {
  it('"did it go through?" asks the bank there and then: waiting, then gone', async () => {
    const w = await ready({ saved: true });
    w.statuses.splice(0, w.statuses.length, 'PAYMENT_STATUS_INPUT_NEEDED');
    await w.say('send jay 20');
    await w.say('yes');
    expect(await w.say('did it go through')).toMatch(/^Not yet\. The £20 to Jay is waiting for you to approve it in your bank\./);
    expect(await w.say("i've approved it")).toMatch(/^Thanks\. Your bank hasn't confirmed the £20 to Jay yet\./);
    w.statuses.splice(0, w.statuses.length, 'PAYMENT_STATUS_EXECUTED');
    expect(await w.say('has jay got it')).toBe('Yes, the £20 to Jay has gone.');
    expect(w.s().sends?.at(-1)?.status).toBe('sent');
  });

  it('"the link doesn\'t work" gets a fresh link for the SAME payment, never a second payment', async () => {
    const w = await ready({ saved: true });
    w.statuses.splice(0, w.statuses.length, 'PAYMENT_STATUS_INPUT_NEEDED');
    await w.say('send jay 20');
    await w.say('yes');
    const before = created(w);
    const fresh = await w.say("the link doesn't work");
    expect(fresh).toMatch(/^Here's a fresh link to approve the £20 to Jay: /);
    expect(fresh).toContain(LINK_URL);
    expect(created(w)).toBe(before);
    expect(JSON.stringify(w.s().outbox.slice(-1))).not.toContain(LINK_URL);
  });

  it('"cancel that" once it has gone says so (it got "Okay 👍"); while waiting it says nothing moves', async () => {
    const w = await ready({ saved: true });
    await w.say('send jay 20');
    await w.say('yes');
    await w.flush();
    expect(await w.say('cancel that')).toMatch(/^That £20 has already left your account, so I can't cancel it\./);
    expect(await w.say('can i get it back')).toMatch(/^That £20 has already left your account/);
    const v = await ready({ saved: true });
    v.statuses.splice(0, v.statuses.length, 'PAYMENT_STATUS_INPUT_NEEDED');
    await v.say('send jay 20');
    await v.say('yes');
    expect(await v.say('cancel that')).toMatch(/nothing leaves your account unless you approve it/);
  });

  it('"how much have I sent jay", "what are jay\'s details", "who have I saved", "what payments have I got coming up"', async () => {
    const w = await ready({ saved: true });
    expect(await w.say('how much have I sent jay')).toBe("Through me you've sent Jay £5 today.");
    expect(await w.say("what are jay's details")).toBe('Jay: Jay Smith, sort code 40-47-84, account ending 7729.');
    expect(await w.say('who have I saved')).toMatch(/^People you can pay:/);
    expect(await w.say('what payments have I got coming up')).toBe('You have no payments booked.');
    expect(JSON.stringify(w.s().outbox)).not.toContain('40-47-84');
  });

  it('with no payment lately, "did it go through" and "done" are not about one', async () => {
    const w = await ready();
    expect(await w.say('did it go through')).not.toMatch(/to Jay|payment/i);
    expect(await w.say('done')).not.toMatch(/bank hasn't confirmed/);
  });
});
