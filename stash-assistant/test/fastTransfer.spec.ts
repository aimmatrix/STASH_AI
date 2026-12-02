// Fast transfer (owner, 20 Nov 2026). The owner's demo chat: "Send Muhammad test £30 from Monzo" got 'To pay Muhammad, say "send £30 to
// Muhammad"'; the details took three more texts; "Send Muhammad usman £30" at the read-back cancelled it; nothing was saved; "My Papee's"
// listed nothing. The bar: a saved payee in 2-3 texts, a new one in 5 at most, any wording, payees saved when asked.
// The real router (handleInbound), a fake Plaid fetch; nothing reaches the network.
import { afterEach, describe, expect, it, vi } from 'vitest';
import { LINK_URL, world, type World } from './support/sendWorld';
import { readSendAny } from '../src/brain/sendRead';

afterEach(() => { vi.unstubAllEnvs(); vi.restoreAllMocks(); });

/** Says each text in turn and counts them until the approval link arrives (or the texts run out). */
async function textsToLink(w: World, texts: string[]): Promise<{ n: number; replies: string[] }> {
  const replies: string[] = [];
  for (let i = 0; i < texts.length; i++) {
    replies.push(await w.say(texts[i]));
    if (replies[i].includes(LINK_URL)) { await w.flush(); return { n: i + 1, replies }; }
  }
  return { n: -1, replies };
}

const created = (w: World): number => w.paths('/payment_initiation/payment/create').length;

describe('the owner\'s demo chat, replayed', () => {
  it('"Send Muhammad test £30 from Monzo" -> numbers -> name -> the send said again = the link, in 4 texts; then saved and listed', async () => {
    const w = await world();
    const first = await w.say('Send Muhammad test £30 from Monzo');
    expect(first).not.toMatch(/say "/i);
    expect(first).toBe("What's Muhammad's sort code, account number and the name on their account?");
    expect(await w.say('20-10-30 13426532')).toBe("What name is on Muhammad's account?");
    const back = await w.say('Muhammad usman');
    expect(back).toMatch(/^Send £30 to Muhammad usman \(Barclays, sort code 20-10-30, account ending 6532\) from Monzo\?/);
    expect(created(w)).toBe(0);
    const link = await w.say('Send Muhammad usman £30');
    expect(link).toContain(LINK_URL);
    expect(link).toContain('Pick Monzo when it asks for your bank.');
    expect(link).toContain("I've saved Muhammad as someone you can pay.");
    await w.flush();
    expect(created(w)).toBe(1);
    const list = await w.say("My Papee's");
    expect(list).toMatch(/Muhammad: Barclays account ending 6532/);
  });

  it('then paying the saved payee takes 2 texts, by first name or the full name on the account', async () => {
    const w = await world({ env: { SEND_MONEY_PER_DAY: '10' } });
    await textsToLink(w, ['send £30 to Muhammad Usman 20-10-30 13426532', 'yes']);
    for (const words of ['send £10 to Muhammad', 'pay muhammad usman 10', 'Send Muhammad test £10 from Monzo', 'can you send £10 to muhamad please']) {
      const r = await textsToLink(w, [words, 'ok']);
      expect(r.n, `${words} -> ${r.replies.join(' | ')}`).toBe(2);
      expect(r.replies[0]).toMatch(/^Send £10 to Muhammad Usman \(Barclays account ending 6532\)/);
    }
    expect(w.s().sendPayees).toHaveLength(1);
  });
});

describe('new payee: 5 texts at most, fewer when the words carry more', () => {
  it('everything in one text: 2 texts', async () => {
    const w = await world();
    const r = await textsToLink(w, ['send £30 to Muhammad Usman 20-10-30 13426532', 'yes']);
    expect(r.n).toBe(2);
    expect(r.replies[0]).toMatch(/^Send £30 to Muhammad Usman \(Barclays, sort code 20-10-30, account ending 6532\)\?/);
    // PRIVACY: the details never stay in the inbox as typed.
    expect(JSON.stringify(w.s().inbox ?? [])).not.toContain('13426532');
  });

  it('a full name in the send, then the numbers alone: 3 texts (the name is not asked again)', async () => {
    const w = await world();
    const r = await textsToLink(w, ['send £30 to Muhammad Usman', '20-10-30 13426532', 'yes']);
    expect(r.n).toBe(3);
  });

  it('the details with a lower-case name: read, never asked again', async () => {
    const w = await world();
    const r = await textsToLink(w, ['send £20 to Jay', '40-47-84 31927729 jay smith', 'yes please']);
    expect(r.n).toBe(3);
    // (2 Dec 2026: a name typed all in lower case is shown, and saved, with capitals.)
    expect(r.replies[1]).toMatch(/^Send £20 to Jay Smith \(sort code 40-47-84, account ending 7729\)/);
  });

  it('the name first, then the numbers: kept, only the numbers asked for', async () => {
    const w = await world();
    expect(await w.say('send £20 to Jay')).toMatch(/sort code, account number/);
    expect(await w.say('Jay Smith')).toBe("Got it. What's Jay's sort code and account number?");
    const r = await textsToLink(w, ['40-47-84 31927729', 'go ahead']);
    expect(r.n).toBe(2);
  });

  it('no name and no amount said: "send £30" asks who, then the details: still within 5', async () => {
    const w = await world();
    expect(await w.say('send £30')).toBe('Who do you want to send £30 to?');
    const r = await textsToLink(w, ['Muhammad', '20-10-30 13426532 Muhammad Usman', 'yes']);
    expect(r.n + 1).toBeLessThanOrEqual(5);
  });
});

describe('the read-back takes what people actually say', () => {
  it('ok / sure / go ahead / do it / confirm / yes and save them all send', async () => {
    for (const yes of ['ok', 'sure', 'go ahead', 'do it', 'confirm', 'yes and save them', 'yeah go on', 'yes please mate']) {
      vi.unstubAllEnvs();
      const w = await world();
      const r = await textsToLink(w, ['send £30 to Muhammad Usman 20-10-30 13426532', yes]);
      expect(r.n, `${yes}: ${r.replies.join(' | ')}`).toBe(2);
    }
  });

  it('a new amount is read back again, never a restart', async () => {
    const w = await world();
    await w.say('send £30 to Muhammad Usman 20-10-30 13426532');
    expect(await w.say('make it £40')).toMatch(/^Send £40 to Muhammad Usman/);
    expect(await w.say('Send Muhammad £45')).toMatch(/^Send £45 to Muhammad Usman/);
    const link = await w.say('yes');
    expect(link).toContain('£45');
    await w.flush();
    expect(w.calls.find((c) => c.path === '/payment_initiation/payment/create')?.body).toMatchObject({ amount: { value: 45 } });
  });

  it('"save them" saves now and keeps the read-back open; YES then pays', async () => {
    const w = await world();
    await w.say('send £30 to Muhammad Usman 20-10-30 13426532');
    const saved = await w.say('save them');
    expect(saved).toMatch(/^Saved Muhammad Usman \(Barclays account ending 6532\)/);
    expect(saved).toContain('Still want to send the £30? Reply YES.');
    expect(w.s().sendPayees).toHaveLength(1);
    expect(created(w)).toBe(0);
    expect(await w.say('yes')).toContain(LINK_URL);
    await w.flush();
    expect(w.s().sendPayees).toHaveLength(1);
  });

  it('no / cancel still sends nothing, and never asks them to retype', async () => {
    const w = await world();
    await w.say('send £30 to Muhammad Usman 20-10-30 13426532');
    expect(await w.say('no')).toBe('OK, nothing sent.');
    expect(created(w)).toBe(0);
    expect(w.s().sendPayees ?? []).toHaveLength(0);
  });
});

describe('the read-back: ways out and new sends', () => {
  it.each(['ok cancel', 'yes wait no', 'sure but not now', 'no'])('"%s" sends nothing', async (t) => {
    const w = await world();
    await w.say('send £30 to Muhammad Usman 20-10-30 13426532');
    expect(await w.say(t)).toMatch(/^OK, nothing sent\.$/);
    await w.say('yes');
    expect(created(w)).toBe(0);
  });

  it('a send to someone else ends this one and starts that one (never "say …")', async () => {
    const w = await world();
    await w.say('send £30 to Muhammad Usman 20-10-30 13426532');
    const out = await w.say('send £5 to Sam');
    expect(out).toBe("OK, nothing sent.\nWhat's Sam's sort code, account number and the name on their account?");
    expect(created(w)).toBe(0);
  });

  it('"ok then transfer £10" asks who; the name then starts the send', async () => {
    const w = await world();
    expect(await w.say('ok then transfer £10')).toBe('Who do you want to send £10 to?');
    expect(await w.say('Jay')).toBe("What's Jay's sort code, account number and the name on their account?");
  });
});

describe('saving a payee without paying', () => {
  it('"save it" and "keep it" are never read as saving a payee', async () => {
    const w = await world();
    for (const t of ['save it', 'keep it', 'add it']) {
      expect(await w.say(t), t).not.toMatch(/Who do you want to save|sort code/);
      expect(w.s().flow?.type, t).not.toBe('send_money');
    }
  });


  it('"save Jay Smith 40-47-84 31927729" saves in one text; paying them then takes 2', async () => {
    const w = await world();
    const saved = await w.say('save Jay Smith 40-47-84 31927729');
    expect(saved).toMatch(/^Saved Jay Smith \(account ending 7729\)/);
    expect(saved).toContain('Not you? Reply NOT ME.');
    expect(created(w)).toBe(0);
    expect(w.paths()).toEqual([]);
    const r = await textsToLink(w, ['pay jay £5', 'yes']);
    expect(r.n).toBe(2);
  });

  it('"add a payee" asks once, then saves', async () => {
    const w = await world();
    expect(await w.say('add a payee')).toBe('Who do you want to save? Send me their full name, sort code and account number.');
    expect(await w.say('Muhammad Usman 20-10-30 13426532')).toMatch(/^Saved Muhammad Usman \(Barclays account ending 6532\)/);
    expect(await w.say('my payees')).toMatch(/Muhammad Usman: Barclays account ending 6532/);
  });

  it('"add Jay as a payee" asks for Jay\'s details, then saves', async () => {
    const w = await world();
    expect(await w.say('add Jay as a payee')).toBe("What's Jay's sort code, account number and the name on their account?");
    expect(await w.say('40-47-84 31927729 Jay Smith')).toMatch(/^Saved Jay Smith/);
  });
});

describe('Terra live test (20 Nov 22:43 UTC) fixes', () => {
  it('a surname that is also a filler word stays in the name: "Terra Tester" is read back in one text, then saved', async () => {
    const w = await world();
    const back = await w.say('send £1 to Terra Tester 60-84-07 12345678');
    expect(back).toMatch(/^Send £1 to Terra Tester \(Chase, sort code 60-84-07, account ending 5678\)\?/);
    const saved = await w.say('save them');
    expect(saved).toMatch(/^Saved Terra Tester \(Chase account ending 5678\)/);
    expect(saved).not.toContain("I've saved");
    expect(saved).toContain('Not you? Reply NOT ME.\nStill want to send the £1? Reply YES.');
    expect(await w.say('no')).toBe('OK, nothing sent.');
    expect(await w.say('my payees')).toMatch(/Terra Tester: Chase account ending 5678/);
    expect(created(w)).toBe(0);
  });

  it('a save on its own says it once, with the NOT ME line', async () => {
    const w = await world();
    const saved = await w.say('save Jay Smith 40-47-84 31927729');
    expect(saved.match(/saved/gi)).toHaveLength(1);
    expect(saved.endsWith('Not you? Reply NOT ME.')).toBe(true);
  });

  it('cancelling a save says nothing was saved (not "nothing sent")', async () => {
    const w = await world();
    await w.say('add a payee');
    expect(await w.say('cancel')).toBe('OK, nothing saved.');
    await w.say('add Jay as a payee');
    expect(await w.say('cancel')).toBe('OK, nothing saved.');
    expect(w.s().sendPayees ?? []).toHaveLength(0);
  });
});

describe('owner, 20 Nov 23:17: "I want to transfer to Ammad usman for £1" was read as a plan', () => {
  const WORDINGS: Array<[string, string]> = [
    ['I want to transfer to Ammad usman for £1', '£1'], ['I want to transfer £1 to ammad usman', '£1'], ['Transfer £1 to Ammad usman', '£1'],
    ['transfer to ammad usman £1', '£1'], ['send to ammad usman £1 please', '£1'], ['make a transfer to ammad usman for £1', '£1'],
    ['pay ammad usman for £1', '£1'], ['transfer £1 into ammad usman account', '£1'], ["transfer £1 to ammad usman's account", '£1'],
    ['can you transfer £1 for me to ammad usman', '£1'], ["I'm sending £1 to ammad usman", '£1'], ['Ammad usman £1 transfer please', '£1'],
    ['can I transfer £1 to ammad usman', '£1'], ['hey can i send ammad usman £1', '£1'], ['please transfer 1 pound to ammad usman', '£1'],
    ['send ammad usman a pound', '£1'], ['send ammad usman a fiver', '£5'], ['transfer twenty quid to ammad usman', '£20'],
    ['transfer £1.50 to ammad usman', '£1.50'], ['Transfer £1 to Ammad Usman from Monzo', '£1'],
  ];
  it.each(WORDINGS)('"%s": the full name is taken as the name on the account; only the numbers are asked; %s read back', async (words, amount) => {
    const w = await world();
    expect(await w.say(words)).toBe("What's Ammad Usman's sort code and account number?");
    expect(await w.say('20-10-30 13426532')).toMatch(new RegExp(`^Send ${amount.replace('.', '\\.')} to Ammad Usman \\(Barclays, sort code 20-10-30, account ending 6532\\)`));
    expect(created(w)).toBe(0);
  });

  it('a full name: 3 texts to the link; a first name alone still asks for the name on the account', async () => {
    const w = await world();
    expect((await textsToLink(w, ['I want to transfer to Ammad usman for £1', '20-10-30 13426532', 'yes'])).n).toBe(3);
    const w2 = await world();
    expect(await w2.say('I want to transfer £1 to ammad')).toBe("What's Ammad's sort code, account number and the name on their account?");
  });

  it('"I want to transfer to ammad usman" with no amount asks how much', async () => {
    const w = await world();
    expect(await w.say('I want to transfer to ammad usman')).toBe('How much do you want to send Ammad Usman?');
  });

  it.each(['uber £12 transfer', 'netflix £10 payment', "I'm paying £20 for parking", 'pay rent for £600', 'tesco £20 send', 'pay the bill for £50',
    'transferred £20 to jay', 'coffee £3', 'lunch with jay £12'])('"%s" is not a send', async (t) => {
    const w = await world();
    await w.say(t);
    expect(w.s().flow?.type).not.toBe('send_money');
  });

  it('"send to savings £20" never names "To" as a person', async () => {
    const w = await world();
    expect(await w.say('send to savings £20')).not.toMatch(/\bTo pay To\b/);
  });
});

describe('safety: nothing is read as a send that is not one', () => {
  it('the tidy reader leaves other things alone', async () => {
    const w = await world();
    const st = w.s();
    for (const no of ["don't send Jay £20", 'what if I sent Jay £20', 'send me £20', 'transfer £50 from monzo to savings', 'send £20 to Jay from Sam',
      'I sent Jay £20', 'send the photo', 'pay rent £600']) {
      expect(readSendAny(no, st), no).toBeNull();
    }
    expect(readSendAny('Send Muhammad test £30 from Monzo', st)).toMatchObject({ name: 'Muhammad', amountMinor: 3000, fromBank: 'Monzo' });
    expect(readSendAny('can you give jay 20 quid please', st)).toMatchObject({ name: 'Jay', amountMinor: 2000 });
    expect(readSendAny('send £1 to Terra Tester 60-84-07 12345678', st)).toMatchObject({ name: 'Terra Tester' });
    expect(readSendAny('send £30 to Muhammad Usman 20-10-30 13426532', st)).toMatchObject({ name: 'Muhammad Usman', pieces: { sortCode: '201030', accountNumber: '13426532' } });
  });
});
