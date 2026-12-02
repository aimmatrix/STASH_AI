// Owner request (2 Dec 2026): "can we remove one step from sending payment… if I have multiple Jujus show me the option of which one and
// when I select, create the payment link, don't ask again if I am sure. We just have to make sure they can see and read the name on the
// payment link." SEND_QUICK_ENABLED=1: a send to a SAVED person goes straight to the approval link, which names the person on the
// account, the bank and the last four digits. Someone new and a name matched only by a typo keep their read-back.
// The real router (handleInbound), a fake Plaid fetch; nothing reaches the network.
import { afterEach, describe, expect, it, vi } from 'vitest';
import { LINK_URL, world, type World } from './support/sendWorld';

afterEach(() => { vi.unstubAllEnvs(); vi.restoreAllMocks(); });

const created = (w: World): number => w.paths('/payment_initiation/payment/create').length;
const QUICK = { SEND_QUICK_ENABLED: '1', SEND_MONEY_PER_DAY: '10' };
/** The bank never answers "done", so a payment stays waiting for its approval. */
const WAITING = ['PAYMENT_STATUS_INPUT_NEEDED'];

/** Saves a person the usual way (a new payee always has its read-back and YES). */
async function save(w: World, name: string, details: string, flush = true): Promise<void> {
  expect(await w.say(`send £1 to ${name} ${details}`)).toMatch(/Reply YES and I'll send you a link/);
  expect(await w.say('yes')).toContain(LINK_URL);
  if (flush) await w.flush();
}

describe('one saved account: one text to the link', () => {
  it('"send juju £20" sends the link at once, naming the person on the account and the account', async () => {
    const w = await world({ env: QUICK });
    await save(w, 'Juju', '20-10-30 13426532 Juju Smith');
    const before = created(w);
    const link = await w.say('send juju £20');
    expect(link).toBe(`Tap to approve the £20 to Juju Smith (Barclays account ending 6532) in your bank: ${LINK_URL}\nNothing is sent until you approve it there. Not the right person? Just ignore the link.`);
    expect(created(w)).toBe(before + 1);
    expect(w.s().flow).toBeUndefined();
    // The thread keeps the nickname and a stand-in for the link: never the name on the account, the bank or the link itself.
    expect(w.sent().at(-1)).toBe('Tap to approve the £20 to Juju (account ending 6532) in your bank: [approval link]\nNothing is sent until you approve it there. Not the right person? Just ignore the link.');
  });

  it('every everyday wording does the same, with what it is for and the bank to pay from', async () => {
    const w = await world({ env: QUICK });
    await save(w, 'Juju', '20-10-30 13426532 Juju Smith');
    for (const words of ['pay juju 10', 'can you send £10 to juju please', 'juju 10', 'send him 10', 'same again', 'send £10 to juju smith']) {
      const n = created(w);
      const r = await w.say(words);
      expect(r, words).toContain(`Tap to approve the £10 to Juju Smith (Barclays account ending 6532) in your bank: ${LINK_URL}`);
      expect(created(w), words).toBe(n + 1);
      await w.flush();
    }
    expect(await w.say('send juju £12 for dinner')).toContain('Tap to approve the £12 to Juju Smith (Barclays account ending 6532) for dinner in your bank:');
    await w.flush();
    expect(await w.say('send juju £12 from Monzo')).toContain('Pick Monzo when it asks for your bank. Not the right person? Just ignore the link.');
  });

  it('details typed that are a saved account are that saved account: straight to the link, nothing saved twice', async () => {
    const w = await world({ env: QUICK });
    await save(w, 'Juju', '20-10-30 13426532 Juju Smith');
    expect(await w.say('send £7 to juju 20-10-30 13426532')).toContain(`Tap to approve the £7 to Juju Smith (Barclays account ending 6532) in your bank: ${LINK_URL}`);
    expect(w.s().sendPayees).toHaveLength(1);
  });
});

describe('several accounts under the name: pick one, then the link', () => {
  it('"send juju £20" -> "Which Juju?" -> "2" -> the link for that account, with no "are you sure"', async () => {
    const w = await world({ env: QUICK });
    await save(w, 'Juju', '40-47-84 31927729 Juju Smith');
    await save(w, 'Juju', '20-10-30 13426532 Juju Jones');
    const before = created(w);
    expect(await w.say('send juju £20')).toBe('Which Juju? Reply with a number:\n1. Account ending 7729\n2. Barclays account ending 6532\nOr send me new details to pay a different account.');
    expect(created(w)).toBe(before);
    const link = await w.say('2');
    expect(link).toContain(`Tap to approve the £20 to Juju Jones (Barclays account ending 6532) in your bank: ${LINK_URL}`);
    expect(created(w)).toBe(before + 1);
    expect(w.s().flow).toBeUndefined();
    await w.flush();
    // The other one, by its last four digits.
    await w.say('send juju £5');
    expect(await w.say('7729')).toContain('Tap to approve the £5 to Juju Smith (account ending 7729) in your bank:');
  });

  it('"cancel" at the list ends it with nothing set up', async () => {
    const w = await world({ env: QUICK });
    await save(w, 'Juju', '40-47-84 31927729 Juju Smith');
    await save(w, 'Juju', '20-10-30 13426532 Juju Jones');
    const before = created(w);
    await w.say('send juju £20');
    expect(await w.say('cancel')).toBe('OK, nothing sent.');
    expect(created(w)).toBe(before);
  });
});

describe('what keeps its read-back', () => {
  it('someone new: the details typed are read back and nothing is set up before the YES', async () => {
    const w = await world({ env: QUICK });
    expect(await w.say('send £30 to Muhammad Usman 20-10-30 13426532')).toMatch(/^Send £30 to Muhammad Usman \(Barclays, sort code 20-10-30, account ending 6532\)\?.* Reply YES/);
    expect(created(w)).toBe(0);
    expect(await w.say('yes')).toContain(LINK_URL);
    expect(created(w)).toBe(1);
  });

  it('a name found only by a typo ("muhamad") is read back first, never paid on a guess', async () => {
    const w = await world({ env: QUICK });
    await save(w, 'Muhammad', '20-10-30 13426532 Muhammad Usman');
    const before = created(w);
    expect(await w.say('send £10 to muhamad')).toMatch(/^Send £10 to Muhammad Usman \(Barclays account ending 6532\)\? Reply YES/);
    expect(created(w)).toBe(before);
    expect(await w.say('yes')).toContain(LINK_URL);
    expect(created(w)).toBe(before + 1);
  });

  it('a different account typed for a saved name is someone new: read back', async () => {
    const w = await world({ env: QUICK });
    await save(w, 'Juju', '20-10-30 13426532 Juju Smith');
    const before = created(w);
    expect(await w.say('send £5 to Juju 40-47-84 31927729 Juju Jones')).toMatch(/^Send £5 to Juju Jones \(sort code 40-47-84, account ending 7729\)\?/);
    expect(created(w)).toBe(before);
  });

  it('SEND_QUICK_ENABLED unset: a saved person is read back and waits for the YES, exactly as before', async () => {
    const w = await world({ env: { SEND_MONEY_PER_DAY: '10' } });
    await save(w, 'Juju', '20-10-30 13426532 Juju Smith');
    const before = created(w);
    expect(await w.say('send juju £20')).toBe("Send £20 to Juju Smith (Barclays account ending 6532)? Reply YES and I'll send you a link to approve it in your bank.\nTo pay a different account, send me its details instead.");
    expect(created(w)).toBe(before);
    expect(await w.say('yes')).toBe(`Tap to approve the £20 to Juju in your bank: ${LINK_URL}\nNothing is sent until you approve it there.`);
  });
});

describe('still safe with no read-back', () => {
  it('the limits are checked before anything is set up', async () => {
    const w = await world({ env: { SEND_QUICK_ENABLED: '1' } }); // 3 payments a day
    await save(w, 'Juju', '20-10-30 13426532 Juju Smith');
    expect(await w.say('send juju £300')).toBe('I can only send up to £250 at a time.');
    expect(await w.say('send juju £2')).toContain(LINK_URL);
    await w.flush();
    expect(await w.say('send juju £3')).toContain(LINK_URL);
    await w.flush();
    const before = created(w);
    expect(await w.say('send juju £4')).not.toContain(LINK_URL);
    expect(created(w)).toBe(before);
  });

  it('a "yes" out of habit after the link sets up nothing more, and says to tap the link', async () => {
    const w = await world({ env: QUICK, statuses: WAITING, sleep: () => new Promise(() => {}) });
    await save(w, 'Juju', '20-10-30 13426532 Juju Smith', false);
    await w.say('send juju £20');
    const before = created(w);
    expect(await w.say('yes')).toBe('No need to reply. Just tap the link to approve it in your bank.');
    expect(created(w)).toBe(before);
  });

  it('"cancel" after the link: said plainly that nothing moves unless it is approved', async () => {
    const w = await world({ env: QUICK, statuses: WAITING, sleep: () => new Promise(() => {}) });
    await save(w, 'Juju', '20-10-30 13426532 Juju Smith', false);
    await w.say('send juju £20');
    expect(await w.say('cancel')).toBe("I can't pull the link back, but nothing leaves your account unless you approve it in your bank. Just don't tap it.");
  });

  it('a time still ahead is booked at once, the booking naming the account; nothing at Plaid until then', async () => {
    const w = await world({ env: { ...QUICK, SEND_LATER_ENABLED: '1' } });
    await save(w, 'Juju', '20-10-30 13426532 Juju Smith');
    const before = created(w);
    expect(await w.say('send £20 to juju tomorrow at 11am')).toBe('Booked. I\'ll text you the link for £20 to Juju Smith (Barclays account ending 6532) tomorrow at 11am. Nothing is sent until you approve it in your bank. To stop it, say "cancel the £20 to Juju".');
    expect(created(w)).toBe(before);
    expect((w.s().scheduledSends ?? []).filter((b) => b.status === 'waiting')).toHaveLength(1);
    expect(w.sent().at(-1)).toBe('Booked. I\'ll text you the link for £20 to Juju tomorrow at 11am. Nothing is sent until you approve it in your bank. To stop it, say "cancel the £20 to Juju".');
  });
});
