// Send it however you say it (owner, 2 Dec 2026): "I want to be like 'Hey can you send this guy £20 Juniad dikko 12-21-11 12345678' and
// it sends it ... it currently feels like it doesn't understand certain things". A send is now read piece by piece (brain/sendLoose.ts):
// the amount, the name, the sort code and the account number in any order, with everyday words around them. Each conversation here went
// wrong (or was never tried) in the 235-conversation run before the change. The real router (handleInbound), a fake Plaid fetch; nothing
// reaches the network. SAFETY is unchanged and asserted: nothing is set up without the read-back and a YES, and no model reads a text
// that holds bank details.
import { afterEach, describe, expect, it, vi } from 'vitest';
import { world, type World } from './support/sendWorld';
import { handleInbound } from '../src/brain/router';
import { looseSentence, poundsAndPence, readLooseSend, splitDetails } from '../src/brain/sendLoose';
import type { PayeeBook } from '../src/brain/moneyTalk';
import type { UserState } from '../src/types';

afterEach(() => { vi.unstubAllEnvs(); vi.restoreAllMocks(); });

/** The owner's launch switches (docs/hosting.md, "Launch with the three core features"). */
const LAUNCH = {
  SEND_LATER_ENABLED: '1', SPLIT_ENABLED: '1', REQUESTS_ENABLED: '1', GROUP_REQUEST_ENABLED: '1', BALANCE_ENABLED: '1',
  MULTI_BANK_ENABLED: '1', CORE_THREE_ENABLED: '1', OPEN_CHAT_ENABLED: '1', SEND_MONEY_PER_DAY: '20',
};
const JAY = '40-47-84 31927729 Jay Smith';
const NEW_READ_BACK = /^Send £20 to Junaid Dikko \(sort code 12-21-11, account ending 5678\)\? That's the name you gave me; I can't check it with their bank\. Reply YES/;
const JAY_READ_BACK = /^Send £20 to Jay Smith \(account ending 7729\)\?/;

/** A person past sign-up with nothing open; `saved`: Jay was paid £5 once, so he is saved. */
async function ready(o: { saved?: boolean; env?: Record<string, string> } = {}): Promise<World> {
  const w = await world({ env: { ...LAUNCH, ...(o.env ?? {}) } });
  const s = w.s(); s.flow = undefined; w.deps.store.put(s);
  if (o.saved) { for (const t of ['send £5 to Jay', JAY, 'yes']) await w.say(t); await w.flush(); }
  return w;
}
const created = (w: World): number => w.paths('/payment_initiation/payment/create').length;
const models = (w: World): number => w.llm.classifyCalls.length + w.llm.replyCalls.length;

describe('one text with everything in it: someone new', () => {
  it("the owner's own sentence is read back, and a YES gives the approval link", async () => {
    const w = await ready();
    const before = models(w);
    expect(await w.say('Hey can you send this guy £20 Juniad dikko 12-21-11 12345678'))
      .toMatch(/^Send £20 to Juniad Dikko \(sort code 12-21-11, account ending 5678\)\? That's the name you gave me/);
    expect(created(w), 'nothing is set up before a YES').toBe(0);
    expect(await w.say('yes')).toMatch(/^Tap to approve the £20 to Juniad Dikko in your bank: /);
    expect(created(w)).toBe(1);
    expect(models(w), 'bank details never reach a model').toBe(before);
  });

  it('the pieces in any order, with any everyday words around them', async () => {
    for (const text of [
      'send £20 to Junaid Dikko 12-21-11 12345678',
      'send Junaid Dikko £20 12-21-11 12345678',
      'pay 20 quid to junaid dikko sort code 12-21-11 account 12345678',
      'Junaid Dikko 12-21-11 12345678 send him £20',
      'can you transfer 20 to this account 12-21-11 12345678 junaid dikko',
      'send £20 to 12-21-11 12345678 Junaid Dikko',
      '£20 to Junaid Dikko 122111 12345678',
      'send 20 pounds to my mate Junaid Dikko, 12-21-11, 12345678',
      'send £20 to\nJunaid Dikko\n12-21-11\n12345678',
      'Name: Junaid Dikko\nSort code: 12-21-11\nAccount: 12345678\nsend him 20',
      'can u pls send 20 to junaid dikko acc 12345678 sc 122111',
      'hey can you send my brother £20, his name is Junaid Dikko 12-21-11 12345678',
      'send 20 to this person Junaid Dikko 12 21 11 12345678',
      'could you send £20 over to Junaid Dikko please his sort code is 12-21-11 and account number is 12345678',
      'please pay Junaid Dikko twenty pounds 12-21-11 12345678',
      'send 20 Junaid dikko 12-21-11 12345678',
      'Hey send this guy 20 quid - Junaid Dikko, 12-21-11, 12345678 thanks',
      'Send £20 to Junaid Dikko. Sort code 12-21-11. Account number 12345678.',
      'send Junaid Dikko (12-21-11 / 12345678) £20',
      'bank transfer £20 to Junaid Dikko sort 122111 acc 12345678',
      'yo stash pls send 20 quid to this account for me 12-21-11 12345678 its junaid dikko',
      'can you send £20 to my friend? his name is Junaid Dikko, sort code 12-21-11, account number 12345678',
      '£20 → Junaid Dikko 12-21-11 12345678',
    ]) {
      const w = await ready();
      const before = models(w);
      expect(await w.say(text), text).toMatch(NEW_READ_BACK);
      expect(created(w), text).toBe(0);
      expect(models(w), `${text} asked a model`).toBe(before);
    }
  });

  it('a reason, a nickname beside the full name, an IBAN, pence and a time are all kept', async () => {
    const cases: [string, RegExp][] = [
      ['send junaid dikko 20 for rent 12-21-11 12345678', /^Send £20 to Junaid Dikko \(sort code 12-21-11, account ending 5678\) for rent\?/],
      ['send £20 to Junaid Dikko 12-21-11 12345678 for football', /account ending 5678\) for football\?/],
      ['pls pay junaid dikko £20 - 121211 / 12345678 - ref invoice 12', /^Send £20 to Junaid Dikko \(sort code 12-12-11, account ending 5678\) for invoice 12\?/],
      ["Yo can you send my guy Dre £15, he's on 12-21-11 12345678 Andre Young", /^Send £15 to Andre Young \(sort code 12-21-11, account ending 5678\)\?/],
      ['send £20 to Junaid Dikko GB29NWBK60161331926819', /^Send £20 to Junaid Dikko \(sort code 60-16-13, account ending 6819\)\?/],
      ['send £20.50 to Junaid Dikko 12-21-11 12345678', /^Send £20\.50 to Junaid Dikko \(/],
      ['Hey can you send this guy £20 Juniad dikko 12-21-11 12345678 tomorrow at 9am', /^Send £20 to Juniad Dikko \(sort code 12-21-11, account ending 5678\) tomorrow at 9am\?/],
      ['send this guy £20 Muhammad Usman Khan 12-21-11 12345678', /^Send £20 to Muhammad Usman Khan \(/],
    ];
    for (const [text, want] of cases) {
      const w = await ready();
      expect(await w.say(text), text).toMatch(want);
      expect(created(w), text).toBe(0);
    }
  });

  it('a nickname and the full name: paid under the name on the account, saved under the nickname', async () => {
    const w = await ready();
    await w.say("Yo can you send my guy Dre £15, he's on 12-21-11 12345678 Andre Young");
    expect(await w.say('yes')).toContain("I've saved Dre as someone you can pay");
    expect(await w.say('send dre 10')).toMatch(/^Send £10 to Andre Young \(account ending 5678\)\?/);
  });

  it('a piece missing is asked for, and the rest is kept', async () => {
    const w = await ready();
    expect(await w.say('send £20 to Junaid Dikko 12-21-11 1234567')).toBe("Got the sort code 12-21-11. What's the account number? It's 8 digits.");
    expect(await w.say('sorry 12345678')).toMatch(NEW_READ_BACK);
    const w2 = await ready();
    expect(await w2.say('send £20 to 12-21-11 12345678')).toBe('Please send the full name on the account, first name and surname.');
    expect(await w2.say('Junaid Dikko')).toMatch(NEW_READ_BACK);
    const w3 = await ready();
    expect(await w3.say('pay Junaid Dikko 12-21-11 12345678')).toBe('How much do you want to send Junaid Dikko?');
    expect(await w3.say('20')).toMatch(NEW_READ_BACK);
  });

  it('the limits still apply, and only pounds', async () => {
    const w = await ready();
    expect(await w.say('send 1,000 to Junaid Dikko 12-21-11 12345678')).toBe('I can only send up to £250 at a time.');
    expect(await w.say('send €20 to Junaid Dikko 12-21-11 12345678')).toBe('I can only send pounds, from a linked UK bank.');
    expect(created(w)).toBe(0);
  });
});

describe('someone pointed at, not named', () => {
  it('"send this guy 20" asks who, and the answer with their details carries on', async () => {
    for (const text of ['send this guy 20', 'can you pay this person 20 for me', 'pay my mate 20', 'send 20 to this account pls']) {
      const w = await ready();
      expect(await w.say(text), text).toBe('Who do you want to send £20 to?');
      expect(await w.say('Junaid Dikko, 12-21-11, 12345678'), text).toMatch(NEW_READ_BACK);
      expect(await w.say('yes'), text).toMatch(/^Tap to approve the £20 to Junaid Dikko/);
      expect(created(w), text).toBe(1);
    }
  });

  it('a "yes" to "Who …?" asks once more in full; a "no" lets it go', async () => {
    const w = await ready();
    await w.say('send 20');
    expect(await w.say('yes')).toBe("Who should the £20 go to? Send me their name. If they're new, add their sort code and account number.");
    expect(await w.say('no')).not.toMatch(/Who/);
    expect(w.s().sendAsk).toBeUndefined();
    expect(created(w)).toBe(0);
  });

  it("details pasted first, then \"send 20\": the send, never their own pay page", async () => {
    const w = await ready();
    expect(await w.say('Junaid Dikko 12-21-11 12345678')).toContain('Put it on your split pages?');
    expect(await w.say('send 20')).toMatch(NEW_READ_BACK);
    expect(await w.say('yes')).toMatch(/^Tap to approve the £20 to Junaid Dikko/);
    const w2 = await ready();
    expect(await w2.say('Aisha Khan\n20-30-40\n87654321\n\nsend her 15 pls')).toMatch(/^Send £15 to Aisha Khan \(Barclays, sort code 20-30-40, account ending 4321\)\?/);
  });

  // Live iMessage test, 2 Dec 2026: after "no" to the send, "Still open from earlier: Got it: the account ending 5678. Put it on your
  // split pages?" came back (and, a send later, with "Still open from earlier:" twice). The details were for the send, not their page.
  it('on iMessage, details pasted then used for a send never come back as the split-pages question', async () => {
    const w = await ready();
    const text = async (t: string): Promise<string> => (await handleInbound(w.deps, { userId: w.userId, text: t, channel: 'imessage' })).map((m) => m.text).join('\n');
    expect(await text('Junaid Dikko 12-21-11 12345678')).toContain('Put it on your split pages?');
    expect(await text('send him 20')).toMatch(NEW_READ_BACK);
    expect(await text('no')).toBe('OK, nothing sent.');
    expect(w.s().flow).toBeUndefined();
    expect(w.s().shelf ?? []).toEqual([]);
    expect(await text('send £20 to 12-21-11 12345678')).toBe('Please send the full name on the account, first name and surname.');
    expect(await text('Junaid Dikko')).toMatch(NEW_READ_BACK);
    expect(await text('no')).toBe('OK, nothing sent.');
    expect(w.s().outbox.some((m) => m.text.includes('Still open from earlier'))).toBe(false);
    // The same account, pasted and then typed again inside the send.
    expect(await text('Junaid Dikko 12-21-11 12345678')).toContain('Put it on your split pages?');
    expect(await text('send £20 to Junaid Dikko 12-21-11 12345678')).toMatch(NEW_READ_BACK);
    expect(await text('no')).toBe('OK, nothing sent.');
    expect(w.s().shelf ?? []).toEqual([]);
    // Their own details with a question still open, then an unrelated send: that question is still kept for later.
    expect(await text('Sam Test 20-30-40 87654321')).toContain('Put it on your split pages?');
    expect(await text('send £20 to Junaid Dikko 12-21-11 12345678')).toMatch(NEW_READ_BACK);
    expect((w.s().shelf ?? []).map((e) => e.key)).toEqual(['flow:payee']);
  });

  it('"the guy I paid last time" and "the same guy" are the last person paid', async () => {
    const w = await ready({ saved: true });
    expect(await w.say('can you send 20 to the guy i paid last time')).toMatch(JAY_READ_BACK);
    await w.say('no');
    expect(await w.say('send the same guy 10')).toMatch(/^Send £10 to Jay Smith \(account ending 7729\)\?/);
  });
});

describe('someone saved, said any way', () => {
  it('everyday wordings all reach the same read-back', async () => {
    const w = await ready({ saved: true });
    for (const text of [
      'send jay 20', 'jay needs 20 send it', 'can you sort jay out with 20', 'pay jay back the 20 I owe him', '20 to jay pls', 'send 20 quid over to jay',
      'I owe jay 20 can you send it to him', 'hey stash, jay just asked me for £20, send it over', 'can you send that guy jay 20 quid', 'send my mate jay £20',
      'send jay twenty', 'send jay 20 pounds please mate', 'give jay his 20', 'jay £20', '£20 jay', 'transfer jay 20 now', 'send jay smith 20 pound',
      'bro send jay 20 for me real quick', "send 20 to jay's account", 'jay, 20 quid, send it', 'Send Jay £20. Thanks!', 'SEND JAY 20', 'send jay 20 not 30',
    ]) {
      expect(await w.say(text), text).toMatch(JAY_READ_BACK);
      expect(created(w), text).toBe(1); // only the £5 that saved him
      await w.say('no');
    }
  });

  it('the amount put right mid-sentence, pounds and pence, a reason, the bank to pay from', async () => {
    const w = await ready({ saved: true });
    const cases: [string, RegExp][] = [
      ['send jay 20 no wait 30', /^Send £30 to Jay Smith/],
      ['send jay 20 pounds and 50p', /^Send £20\.50 to Jay Smith/], // read as £21 before
      ['ping jay a tenner', /^Send £10 to Jay Smith/],
      ["jay's asking for his tenner, send it", /^Send £10 to Jay Smith/],
      ['send jay the money for dinner, 20', /^Send £20 to Jay Smith \(account ending 7729\) for dinner\?/],
      ['wire jay 50 quid for the tickets', /^Send £50 to Jay Smith \(account ending 7729\) for the tickets\?/],
      ['send jay 20 from my current account', /^Send £20 to Jay Smith \(account ending 7729\) from your current account\?/],
      ['send jay what i sent him last time', /^Send £5 to Jay Smith/],
      ['Jay Smith 40-47-84 31927729 send 20', JAY_READ_BACK],
    ];
    for (const [text, want] of cases) {
      expect(await w.say(text), text).toMatch(want);
      await w.say('no');
    }
    expect(created(w)).toBe(1);
  });

  it('"send jay 20 and tell me my balance": the balance, then the read-back', async () => {
    const w = await ready({ saved: true });
    const r = await w.say('send jay 20 and tell me my balance');
    expect(r).toMatch(/^You have £1,000\.00 in your Royal Bank of Plaid Current Account/);
    expect(r).toContain('Send £20 to Jay Smith (account ending 7729)?');
  });

  it('with the quick switch on, a saved person still goes straight to the link, and someone new still gets the read-back', async () => {
    const w = await ready({ saved: true, env: { SEND_QUICK_ENABLED: '1' } });
    expect(await w.say('bro send jay 20 for me real quick')).toMatch(/^Tap to approve the £20 to Jay Smith \(account ending 7729\) in your bank: /);
    expect(await w.say('Hey can you send this guy £20 Juniad dikko 12-21-11 12345678')).toMatch(/^Send £20 to Juniad Dikko \(sort code 12-21-11, account ending 5678\)\? That's the name you gave me/);
  });
});

describe('at the read-back for someone new', () => {
  const OPEN = 'send £30 to Aisha Khan 20-30-40 87654321';
  const back = (name: string, sort = '20-30-40', amount = '£30', tail = ''): string => `Send ${amount} to ${name} (Barclays, sort code ${sort}, account ending 4321)${tail}?`;

  it('one thing put right changes only that thing', async () => {
    const cases: [string, string][] = [
      ['change it to 35', back('Aisha Khan', '20-30-40', '£35')],
      ['oops sort code is 20-30-41', back('Aisha Khan', '20-30-41')],
      ["it's Ayesha", back('Ayesha Khan')],
      ['the name is spelt Ayesha', back('Ayesha Khan')],
      ['Ayesha not Aisha', back('Ayesha Khan')],
      ['and the reference should be birthday', back('Aisha Khan', '20-30-40', '£30', ' for birthday')],
    ];
    for (const [text, want] of cases) {
      const w = await ready();
      await w.say(OPEN);
      expect(await w.say(text), text).toContain(want);
      expect(created(w), text).toBe(0);
      expect(await w.say('yes'), text).toMatch(/^Tap to approve/);
    }
  });

  it('a name that already reads right is shown again, never taken as a "no"', async () => {
    const w = await ready();
    await w.say(OPEN);
    expect(await w.say('Aisha not Ayesha')).toContain(back('Aisha Khan'));
    expect(await w.say('yes')).toMatch(/^Tap to approve the £30 to Aisha Khan/);
  });

  it('questions and everyday yeses keep it open', async () => {
    const w = await ready();
    await w.say(OPEN);
    expect(await w.say('whos that going to')).toMatch(/^It's going to Aisha Khan: Barclays, sort code 20-30-40, account ending 4321\.\n/);
    expect(await w.say('hang on')).toMatch(/^No rush\./);
    expect(created(w)).toBe(0);
    expect(await w.say('looks good')).toMatch(/^Tap to approve the £30 to Aisha Khan/);
  });

  it('a one-word name typed with the details asks for the full name (it read "one_word" before)', async () => {
    const w = await ready();
    expect(await w.say('send tom 40')).toBe("What's Tom's sort code, account number and the name on their account?");
    expect(await w.say('its tom baker 20-30-40 87654321')).toMatch(/^Send £40 to Tom Baker \(Barclays, sort code 20-30-40, account ending 4321\)\?/);
  });
});

describe('still not a send', () => {
  it('spending, requests, their own details and what-ifs are read as before', async () => {
    const cases: [string, RegExp][] = [
      ['paid 20 for lunch', /^Got it, £20 on lunch/],
      ['pay 30 for parking', /^Got it, £30 on parking/],
      ['uber 20', /^Got it, £20 on uber/],
      ['transfer 50 to savings', /^I can't move money between your accounts/],
      ['pay tesco 20', /^Tesco isn't someone I can pay/],
      ['my details are Sam Test 12-21-11 12345678', /^Got it: Sam Test, account ending 5678\. Put it on your split pages\?/],
      ['Sam Test 12-21-11 12345678', /Put it on your split pages\?/],
      ['paid £20 ref 12345678', /^Got it, £20/],
      ['order number 12345678 cost me £20', /^Got it, £20/],
    ];
    for (const [text, want] of cases) {
      const w = await ready();
      expect(await w.say(text), text).toMatch(want);
      expect(w.s().flow?.type, text).not.toBe('send_money');
      expect(w.s().sendAsk, text).toBeUndefined();
    }
  });

  it('with Jay saved: money coming in, a request, a split, a question and a "don\'t" never open a send', async () => {
    const w = await ready({ saved: true });
    for (const text of [
      'jay sent me 20', 'jay paid me 20', 'request 20 from jay', 'split 60 with jay', 'what if I send jay 20', "don't send jay 20", 'should I pay jay 20',
      'did I send jay 20', 'jay owes me 20', 'remind jay to pay me 20', 'send jay a reminder', 'send love to jay', 'give jay a call', 'pay jay a visit',
      'request £20 from jay 12-21-11 12345678',
    ]) {
      const r = await w.say(text);
      expect(r, text).not.toMatch(/^Send £|^How much do you want to send|^Tap to approve/);
      expect(w.s().flow?.type, text).not.toBe('send_money');
      expect(w.s().sendAsk, text).toBeUndefined();
      await w.say('no');
    }
    expect(created(w)).toBe(1);
  });
});

describe('the piece reader itself', () => {
  const st = { txns: [], goals: [], accounts: [], profile: {} } as unknown as UserState;
  const book: PayeeBook = { has: (n: string) => /^jay( smith)?$/i.test(n), nameOf: (n: string) => (/^jay/i.test(n) ? 'Jay' : null), lastTo: () => 500, last: { name: 'Jay', amountMinor: 500 } } as unknown as PayeeBook;

  it('finds the sort code and account number however they are typed', () => {
    for (const text of ['12-21-11 12345678', '122111 12345678', '12 21 11 12345678', '12345678 12-21-11', 'sort code 12.21.11 acc no 12345678', '12-21-11/12345678']) {
      const d = splitDetails(text);
      expect(d?.sortCode, text).toBe('122111');
      expect(d?.accountNumber, text).toBe('12345678');
    }
    expect(splitDetails('send jay 20')?.sortCode).toBeUndefined();
  });

  it('reads pounds and pence said in words', () => {
    expect(poundsAndPence('send jay 20 pounds and 50p')).toMatch(/20\.50/);
    expect(poundsAndPence('send jay £20 and 5p')).toMatch(/20\.05/);
  });

  it('gives up on anything it does not fully understand', () => {
    for (const text of [
      'send jay 20 and mum 30', 'send jay 20 if he asks', "don't send jay 20", 'i sent jay 20', 'what if i send jay 20', 'send jay 20 or 30',
      'send $20 to jay', 'send jay 20 https://example.com', 'send jay 20 for the 3 of us maybe', 'is it ok to send jay 20?',
    ]) expect(readLooseSend(text, st, book), text).toBeNull();
  });

  it('a whole send comes back as the one sentence the send step takes', () => {
    const l = readLooseSend('Hey can you send this guy £20 Juniad dikko 12-21-11 12345678', st, book);
    expect(l).toMatchObject({ kind: 'send', amountMinor: 2000, sortCode: '122111', accountNumber: '12345678' });
    if (l?.kind !== 'send') throw new Error('not a send');
    const again = readLooseSend(looseSentence(l, '£20'), st, book);
    expect(again).toMatchObject({ kind: 'send', amountMinor: 2000, name: l.name, sortCode: '122111', accountNumber: '12345678' });
    expect(readLooseSend('send this guy 20', st, book)).toEqual({ kind: 'ask_who', amountMinor: 2000 });
    expect(readLooseSend('send £20 to 12-21-11 12345678', st, book)).toMatchObject({ kind: 'nameless', amountMinor: 2000 });
    expect(readLooseSend('pay Junaid Dikko 12-21-11 12345678', st, book)).toMatchObject({ kind: 'ask_amount', sortCode: '122111' });
  });
});
