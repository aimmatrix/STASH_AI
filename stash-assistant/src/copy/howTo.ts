// Terra round 3 (S2): how to do the things Stash does, in the words to text (brain/howToTurn.ts). Plain UK English, no em dashes.
// R8-5 / R8-6 (23 Nov 2026): each line is a getter, so its example amount is in the person's own currency (read when the line is said,
// inside the turn's currency) and "your UK bank" is said only on a pound account. On a pound account every line is word for word as before.
import { exampleAmount, exampleMinor, poundAccount } from './format';

const send = () => exampleAmount(2_000, 'lunch');

export const howToCopy = {
  get SEND() { return `Just text it, like "send ${send()} to Jay". I'll read it back and only send it after your yes.`; },
  get SEND_LINK_FIRST() {
    return `First link your ${poundAccount() ? 'UK ' : ''}bank (say "link my bank" and I'll send you a link, it takes about a minute). Then text it, like "send ${send()} to Jay", and I'll only send it after your yes.`;
  },
  get REQUEST() { return `Text it like "request ${send()} from Jay for tickets" and I'll make a pay link you can send them.`; },
  get SPLIT() { return `Text it like "split ${exampleAmount(6_000, 'jacket')} dinner with Jay and Sam". I'll work out each share and keep track of who's paid you back.`; },
  get LOG() { return `Just text what you spent, like "spent ${exampleAmount(1_200, 'lunch')} on lunch" or "lunch ${exampleMinor(1_200, 'lunch') / 100}". You can send a receipt photo too.`; },
  get GOAL() { return `Text it like "save ${exampleAmount(40_000, 'goal')} for a holiday by March" and I'll work out a weekly amount that fits.`; },
  PAUSE: 'Text PAUSE and I won\'t message you at all until you text RESUME. To stop just the morning texts, text "daily off".',
  get CHANGE() {
    return poundAccount()
      ? 'Name it and say what to do, like "remove the £12 lunch" or "the coffee was £3.50 not £4". Straight after logging, "undo" works too.'
      : `Name it and say what to do, like "remove the ${exampleAmount(1_200, 'lunch')} lunch" or "the lunch was ${exampleAmount(800, 'haircut')} not ${exampleAmount(1_200, 'lunch')}". Straight after logging, "undo" works too.`;
  },
  get OWE() { return `Text it like "I owe Jay ${send()}" and I'll find a good day to pay and remind you.`; },
  LETTER: 'I can\'t write letters, but I can give you the facts for one: ask me for a payment and I\'ll find its amount and date, like "what did I pay Tesco on Tuesday".',
};
