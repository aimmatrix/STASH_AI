// R8-5, R4-16 and R8-6 (production-readiness build, 23 Nov 2026). Fixed lines that hard-coded "£" were shown to naira, US and Canadian
// people, who then got refused when they copied the example ("split £60 dinner" -> "Your Stash is in naira, so I can't add £60"). Every
// changed line is rendered here in each currency (the pattern of test/memory-product.spec.ts:29): never a "£" outside a pound account,
// and on a pound account word for word what it was. UK-only pointers (MoneyHelper, HMRC, StepChange, "your UK bank", ISA limits) go
// only to UK people.
import { describe, expect, it } from 'vitest';
import { withCurrency } from '../src/money';
import type { CurrencyCode, UserState } from '../src/types';
import { howToCopy } from '../src/copy/howTo';
import * as actionWords from '../src/copy/actionWords';
import { noBankList } from '../src/copy/spendList';
import * as workCost from '../src/copy/workCost';
import * as cashOut from '../src/copy/cashOut';
import { aboutCopy } from '../src/copy/about';
import * as openChat from '../src/copy/openChat';
import * as notSpend from '../src/copy/notSpend';
import * as interrupt from '../src/copy/interrupt';
import * as request from '../src/copy/request';
import * as screenshot from '../src/copy/screenshot';
import * as split from '../src/copy/split';
import { guidanceAbroad, guidanceCopy, UK_TAX_YEAR } from '../src/copy/guidance';
import { productCopy } from '../src/copy/product';
import { guidanceReply } from '../src/brain/guidanceTurn';

/** Every changed line, as a function of nothing, read inside the currency. */
const LINES: Record<string, () => string> = {
  ...Object.fromEntries(Object.keys(howToCopy).map((k) => [`howTo.${k}`, () => howToCopy[k as keyof typeof howToCopy]])),
  budgetGoalLine: actionWords.budgetGoalLine,
  payeeAddLine: actionWords.payeeAddLine,
  noBankList: () => noBankList('this week'),
  workKeptOutLine: workCost.workKeptOutLine,
  cashTaken: () => cashOut.cashTaken(10_000),
  noCashKeptLine: cashOut.noCashKeptLine,
  budgetLower: () => aboutCopy.budgetLower('X', 'Y', 'Z'),
  cantRemindOweLine: openChat.cantRemindOweLine,
  splitHowMuchLine: notSpend.splitHowMuchLine,
  paidHowMuch: () => notSpend.paidHowMuch('Jay'),
  negativeLine: notSpend.negativeLine,
  zeroSpendLine: notSpend.zeroSpendLine,
  convertLine: () => notSpend.convertLine(),
  englishOnlyLine: interrupt.englishOnlyLine,
  setupAmountStillLine: interrupt.setupAmountStillLine,
  noGoalStartedLine: interrupt.noGoalStartedLine,
  requestListEmpty: () => request.requestList([]),
  requestNoAmountLine: request.requestNoAmountLine,
  screenshotSplitNoneLine: screenshot.screenshotSplitNoneLine,
  iOwe: () => split.iOwe(true),
  whoWith: split.whoWith,
  whichAmount: () => split.whichAmount(['Jay']),
  askAmount: () => split.askAmount(['Jay']),
  whichSpend: split.whichSpend,
  makeLast: () => guidanceCopy.makeLast(null, null, null, null, true),
  saveOrSpend: () => guidanceCopy.saveOrSpend(null),
  DEFINE_INTEREST: () => guidanceCopy.DEFINE_INTEREST,
  DEFINE_APR: () => guidanceCopy.DEFINE_APR,
  DEFINE_AER: () => guidanceCopy.DEFINE_AER,
  taxSetAsideAbroad: guidanceCopy.taxSetAsideAbroad,
  overdraftAbroad: () => guidanceCopy.overdraft(null, false),
  limits: () => productCopy.limits({ send: true, split: true, owe: true }),
};

const OTHERS: CurrencyCode[] = ['NGN', 'USD', 'CAD'];
/** The lines with no amount in them (checked for "£" only). */
const NO_AMOUNT = new Set(['howTo.PAUSE', 'howTo.LETTER', 'convertLine', 'limits', 'overdraftAbroad', 'budgetLower']);

describe('R8-5: no "£" in a fixed line outside a pound account', () => {
  for (const currency of OTHERS) {
    it(`${currency}: every changed line`, () => {
      for (const [name, line] of Object.entries(LINES)) {
        const text = withCurrency(currency, line);
        expect(text, `${currency} ${name}`).not.toContain('£');
        // A line with an amount in it says it in their own currency.
        if (!NO_AMOUNT.has(name)) expect(text, `${currency} ${name}`).toContain(currency === 'NGN' ? '₦' : '$');
      }
    });
  }

  it('a naira example is a naira figure people really spend ("split ₦30,000 dinner", never "₦60")', () => {
    expect(withCurrency('NGN', () => howToCopy.SPLIT)).toContain('"split ₦30,000 dinner with Jay and Sam"');
    expect(withCurrency('NGN', () => howToCopy.LOG)).toContain('"spent ₦5,000 on lunch" or "lunch 5000"');
    expect(withCurrency('USD', () => howToCopy.SEND)).toContain('"send $15 to Jay"');
    expect(withCurrency('CAD', () => notSpend.convertLine())).toContain('I count spending in Canadian dollars.');
    expect(withCurrency('NGN', () => notSpend.zeroSpendLine())).toBe("₦0 is nothing to log, so I haven't added anything.");
  });

  it('on a pound account every line is word for word what it was, and the old constants still hold the pound text', () => {
    const gbp = <T>(fn: () => T): T => withCurrency('GBP', fn);
    expect(gbp(() => howToCopy.SEND)).toBe('Just text it, like "send £20 to Jay". I\'ll read it back and only send it after your yes.');
    expect(gbp(() => howToCopy.SEND_LINK_FIRST)).toBe('First link your UK bank (say "link my bank" and I\'ll send you a link, it takes about a minute). Then text it, like "send £20 to Jay", and I\'ll only send it after your yes.');
    expect(gbp(() => howToCopy.SPLIT)).toBe('Text it like "split £60 dinner with Jay and Sam". I\'ll work out each share and keep track of who\'s paid you back.');
    expect(gbp(() => howToCopy.LOG)).toBe('Just text what you spent, like "spent £12 on lunch" or "lunch 12". You can send a receipt photo too.');
    expect(gbp(() => howToCopy.GOAL)).toBe('Text it like "save £400 for a holiday by March" and I\'ll work out a weekly amount that fits.');
    expect(gbp(() => howToCopy.CHANGE)).toBe('Name it and say what to do, like "remove the £12 lunch" or "the coffee was £3.50 not £4". Straight after logging, "undo" works too.');
    expect(actionWords.BUDGET_GOAL).toBe('To spend less each week, start a savings goal: it comes off your weekly amount. Say "save £300 by March".');
    expect(actionWords.PAYEE_ADD).toBe('I save someone the first time you pay them. Say who and how much, like "send £20 to Jay", and I\'ll ask for their details.');
    expect(workCost.WORK_KEPT_OUT).toBe('Happy to. I can\'t tell work costs apart on my own, so say it as you go: "diesel 70 for work" when you log one, or "the £70 diesel was for work" for one that\'s already in. I\'ll leave those out of your spending.');
    expect(cashOut.NO_CASH_KEPT).toBe('I don\'t know of any cash you took out lately. Tell me when you do, like "took out £100 cash", and I\'ll keep track of what\'s left.');
    expect(openChat.CANT_REMIND_OWE).toBe('The only reminder I can set is for money you owe a friend: say "I owe Jay £20" and I\'ll find a good day to pay and remind you. For anything else, a reminder on your phone is the surest way.');
    expect(notSpend.SPLIT_HOW_MUCH).toBe('How much was it, and who with? Say "split £24 pizza with Jay".');
    expect(notSpend.NEGATIVE).toBe("I can't log a negative amount. If you got money back, say \"got £5 back from Tesco\".");
    expect(notSpend.ZERO_SPEND).toBe("£0 is nothing to log, so I haven't added anything.");
    expect(notSpend.CONVERT_LINE).toBe("I can't convert between currencies, so I haven't logged anything. I count spending in pounds.");
    expect(interrupt.ENGLISH_ONLY).toBe('I only understand English for now. Try "I spent £12 on lunch" or "help".');
    expect(interrupt.SETUP_AMOUNT_STILL).toBe('Still open: how much a week should I plan on? Reply with an amount like £150, or SKIP.');
    expect(interrupt.NO_GOAL_STARTED).toBe('No, I haven\'t started a goal. Say something like "save £500 for a trip by June" and I\'ll set it up.');
    expect(request.REQUEST_NO_AMOUNT).toBe('How much should the request be for? Say something like "request £20 for tickets".');
    expect(screenshot.SCREENSHOT_SPLIT_NONE_LINE).toBe('I couldn\'t see a payment out on that screenshot to split. Say it with the amount, like "split £60 with Jay".');
    expect(gbp(() => guidanceCopy.DEFINE_INTEREST)).toBe('Interest is the price of borrowing money, or what you earn for saving it. Borrow £100 at 20% a year and it costs about £20 a year on top; save £100 at 4% and you earn about £4.');
    expect(gbp(() => split.whoWith())).toBe('Who is it with? Say it like "split £60 dinner with Jay and Priya".');
  });
});

describe('R4-16: the buy-now-pay-later example is a real figure in their currency', () => {
  const person = (currency: CurrencyCode, country: string) => ({ profile: { phone: '+447700900123', currency, country } }) as unknown as UserState;
  const ask = (st: UserState) => withCurrency(st.profile.currency, () => guidanceReply(st, 'what about klarna', new Date(), () => { throw new Error('no week needed'); }));

  it('three payments of ₦5,000 is ₦15,000 for a naira user, never "₦40"; the pound line is as before', () => {
    const ng = ask(person('NGN', 'NG'))!;
    expect(ng).toContain('three payments of ₦5,000 is ₦15,000');
    expect(ng).not.toMatch(/₦40\b|₦120\b|£/);
    expect(ask(person('GBP', 'GB'))).toContain('three payments of £40 is £120');
  });
});

describe('R8-6: UK-only pointers only for UK people', () => {
  const person = (currency: CurrencyCode, country: string) => ({ profile: { phone: '+447700900123', currency, country } }) as unknown as UserState;
  const ask = (st: UserState, text: string) => withCurrency(st.profile.currency, () => guidanceReply(st, text, new Date(), () => { throw new Error('no week needed'); }));
  const ng = person('NGN', 'NG');
  const ca = person('CAD', 'CA');
  const gb = person('GBP', 'GB');

  it('tax set-aside: HMRC and National Insurance for the UK; neutral words and their own currency elsewhere', () => {
    const q = 'how much should i put aside for tax';
    expect(ask(gb, q)).toBe(guidanceCopy.TAX_SET_ASIDE);
    for (const st of [ng, ca]) {
      const a = ask(st, q)!;
      expect(a, st.profile.country).not.toMatch(/HMRC|National Insurance|Income Tax|£/);
      expect(a).toContain("Your tax authority's website has a calculator.");
    }
    expect(ask(ng, q)).toContain('"save ₦200,000 for tax by January"');
  });

  it('a UK fact (an ISA, National Insurance) is named as the UK\'s, with no UK limit, outside the UK', () => {
    expect(ask(gb, 'whats an isa')).toBe(guidanceCopy.DEFINE_ISA);
    expect(guidanceCopy.DEFINE_ISA).toContain(`In the ${UK_TAX_YEAR} tax year you can put in up to £20,000`);
    expect(guidanceCopy.DEFINE_LISA).toContain(`(the ${UK_TAX_YEAR} limit)`);
    expect(ask(ng, 'whats an isa')).toBe(guidanceAbroad.DEFINE_ISA);
    expect(ask(ca, 'what is national insurance')).toBe(guidanceAbroad.DEFINE_NI);
    expect(ask(ca, 'whats the difference between an isa and a lifetime isa')).toBe(guidanceAbroad.DEFINE_ISA_VS_LISA);
    for (const line of Object.values(guidanceAbroad)) expect(line).not.toMatch(/£|HMRC|electoral roll|Direct Debit Guarantee/);
  });

  it('the overdraft help: StepChange for the UK, a neutral pointer elsewhere', () => {
    expect(guidanceCopy.overdraft(null)).toContain('StepChange');
    expect(guidanceCopy.overdraft(null, false)).not.toContain('StepChange');
    expect(guidanceCopy.overdraft(null, false)).toContain('a free debt advice service where you live can help');
  });

  it('"link your UK bank" and MoneyHelper only on a pound account', () => {
    expect(withCurrency('NGN', () => howToCopy.SEND_LINK_FIRST)).toMatch(/^First link your bank /);
    expect(withCurrency('GBP', () => howToCopy.SEND_LINK_FIRST)).toMatch(/^First link your UK bank /);
    expect(withCurrency('GBP', () => productCopy.limits({ send: true, split: true, owe: true }))).toContain('so I point you to MoneyHelper.');
    const usd = withCurrency('USD', () => productCopy.limits({ send: true, split: true, owe: true }));
    expect(usd).not.toContain('MoneyHelper');
    expect(usd).toContain("That's regulated advice, so a licensed adviser is the one to ask.");
  });
});
