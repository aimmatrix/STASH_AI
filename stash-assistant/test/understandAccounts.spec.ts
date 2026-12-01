// Owner phone test, 17 Nov 2026 (part B): accounts at a glance. "Show me my accounts" got a model's "Your accounts show £18, £54, £90,
// £500 balances" (no names, rounded) and "What banks ?" only "• MOCK: working". Now a fixed reply names every account under its bank,
// to the penny, cards as owed and kept apart, the total and when it was read; banks say how many accounts each has.
import { afterEach, describe, expect, it, vi } from 'vitest';
import { chat, DEMO_SWITCHES } from './support/chat';
import { accountsAsk } from '../src/brain/balanceTurn';
import { balances, safeAccountName } from '../src/copy/balance';
import { seedTwoBanksAndGoals } from '../src/fixtures/twoBanks';

afterEach(() => { vi.unstubAllEnvs(); });

const ACCOUNTS = `Your accounts:

Chase
• Current account: £454.34
• Saver: £90.00

Royal Bank of Plaid
• Plaid Checking: £18.00
• Plaid Credit Card: £54.20 owed

£562.34 in total, as of 11:55am.
You owe £54.20 on your card. That isn't taken off the total.`;

async function seeded(switches: string[] = DEMO_SWITCHES, bank = true) {
  const w = await chat({ switches });
  const st = w.s();
  if (bank) seedTwoBanksAndGoals(st, w.clock.now());
  w.store.put(st);
  const say = async (t: string) => (await w.say(t)).join('\n');
  return { ...w, say };
}

describe('every everyday way of asking for the accounts reaches the fixed reply', () => {
  it.each([
    'Show me my accounts', 'my accounts', 'what accounts do i have', 'can you show my bank accounts', "what's in my accounts", 'list my accounts',
    'accounts', 'balances pls', 'show me all my accounts and balances', 'whats in the bank rn', 'how much money have i got in total',
    "what's my balance", 'my accounts atm', 'yo wheres all my dosh',
  ])('"%s"', async (text) => {
    const w = await seeded();
    expect(await w.say(text)).toBe(ACCOUNTS);
  });

  it('one account or bank named: just that one, to the penny', async () => {
    const w = await seeded();
    expect(await w.say('how much is in my savings')).toBe('Your Chase Saver has £90.00 (as of 11:55am).');
    // (Both everyday accounts are current accounts: both, not the saver or the card.)
    const current = await w.say('how much do i have in my current account');
    expect(current).toContain('• Current account: £454.34');
    expect(current).toContain('• Plaid Checking: £18.00');
    expect(current).not.toMatch(/Saver|Credit Card/);
    expect(await w.say('what do i owe on my credit card')).toBe('You owe £54.20 on your Plaid Credit Card (as of 11:55am).');
    const chase = await w.say('how much is in my chase');
    expect(chase).toContain('Chase\n• Current account: £454.34\n• Saver: £90.00');
    expect(chase).not.toContain('Plaid');
  });

  it('no bank linked: one line with the next step', async () => {
    const w = await seeded(DEMO_SWITCHES, false);
    expect(await w.say('Show me my accounts')).toBe('You haven\'t linked a bank yet, so I can\'t see any accounts. Text "add a bank" to link one.');
  });

  it('BALANCE_ENABLED unset, MULTI_BANK_ENABLED=1: "my accounts" is the banks list, which names no figure', async () => {
    const w = await seeded(DEMO_SWITCHES.filter((s) => s !== 'BALANCE_ENABLED'));
    const out = await w.say('my accounts');
    expect(out).toBe('Your banks:\n\n• Chase: 2 accounts, working\n• Royal Bank of Plaid: 2 accounts, working');
    expect(out).not.toMatch(/£/);
  });

  it('both switches unset: no balance is ever said', async () => {
    const w = await seeded(DEMO_SWITCHES.filter((s) => s !== 'BALANCE_ENABLED' && s !== 'MULTI_BANK_ENABLED'));
    expect(await w.say('Show me my accounts')).not.toMatch(/£454\.34|Your accounts:/);
  });

  it('"What banks ?" (the owner\'s words): each bank with its number of accounts, and where the balances are', async () => {
    const w = await seeded();
    expect(await w.say('What banks ?')).toBe('Your banks:\n\n• Chase: 2 accounts, working\n• Royal Bank of Plaid: 2 accounts, working\n\nText "my accounts" to see each balance.');
    for (const t of ['which banks are connected', 'show my banks', 'banks']) expect(await w.say(t)).toMatch(/^Your banks:/);
  });

  it('"i want to connect my monzo too" sends the add-a-bank link', async () => {
    const w = await seeded();
    expect(await w.say('i want to connect my monzo too')).toMatch(/link to add another bank/);
  });
});

describe('never read as an accounts question', () => {
  it.each([
    'my balance is £300', "I've got £20 in my account", 'my balance is low', 'how much have I got left', 'how much can I spend today',
    'my mate has like 5 bank accounts', 'my mum keeps asking about my accounts', 'is it worth having a savings account', 'i hate my bank',
    'how much is left in my food budget', 'how much do I have left this week', 'spent £5 on a balance bike', 'wheres all my money gone',
  ])('"%s"', (t) => { expect(accountsAsk(t)).toBeNull(); });

  it('a name that is none of their accounts is not taken ("how much is in my wallet")', async () => {
    const w = await seeded();
    expect(await w.say('how much is in my wallet')).not.toContain('Your accounts:');
  });
});

describe('the accounts copy', () => {
  it('never shows a full account number', () => {
    expect(safeAccountName('Account 12345678')).toBe('Account …5678');
    expect(safeAccountName('Saver 12-34-56 87654321')).not.toMatch(/\d{5}/);
    const out = balances([{ bank: 'Monzo', account: 'Current 40123456', balance: 100, own: true, currency: 'GBP', card: false }]);
    expect(out).toContain('• Current …3456: £1.00');
    expect(out).not.toContain('40123456');
  });

  it('a card is never added to the total, and is said on its own line', () => {
    const out = balances([
      { bank: 'Monzo', account: 'Current', balance: 10000, own: true, currency: 'GBP', card: false },
      { bank: 'Monzo', account: 'Card', balance: -2500, own: true, currency: 'GBP', card: true },
    ], { asOf: '9:00am' });
    expect(out).toContain('£100.00 in total, as of 9:00am.');
    expect(out).toContain('You owe £25.00 on your card.');
  });

  // Owner, 1 Dec 2026 ("make asking how much I have smoother"): it was today's spending money with a pointer to "my accounts". With
  // balances on hand it is now the accounts themselves; with none it is today's amount, as before.
  it('"how much have I got" is the accounts when balances are on hand, and today\'s amount when none are', async () => {
    const w = await seeded();
    expect(await w.say('how much have i got')).toMatch(/^Your accounts:[\s\S]*in total/);
    const v = await seeded(DEMO_SWITCHES, false);
    expect(await v.say('how much have i got')).not.toMatch(/my accounts|Your accounts/);
  });
});
