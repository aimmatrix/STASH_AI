// Terra stress test, round 3 (20 Nov 2026, FINDINGS-ROUND3 S6): the words for questions about how Stash works and who sees what
// (brain/productTurn.ts). Written here, never by a model. Each fact is one the repo already states, with no switch unless the line says:
//   - "Nobody else using Stash can see them" / never sold / DELETE MY DATA: docs/security-page.md claims only-you and delete,
//     PRIVACY_POLICY.md section 4 ("We do not sell your personal data"), copy/trust.ts TRUST_DATA;
//   - stored encrypted on our server; not end-to-end encrypted; the apps that carry the chat and the AI model provider see what they
//     need, with number, email, full name and account numbers taken out first: docs/security-page.md (encrypted, least-to-ai, "Where our
//     protection stops");
//   - an automated assistant, not a person: copy/trust.ts TRUST_BOT, copy/about.ts MADE_BY;
//   - PAUSE / RESUME (brain/rules.ts PAUSE_RE, router.ts 'pause'), "daily off" (copy/replies.ts dailyOff), STOP / START (brain/stop.ts);
//   - can't move money without approval at the bank, no regulated advice: docs/security-page.md never-without-approval, copy cantAdvise;
//   - the only reminder is for money owed to a friend (router.ts, the reminder deflection line).
// Short, plain, kind. No em dashes.
import { bold, money, poundAccount } from './format';

export const productCopy = {
  PRIVATE: 'Yes. Your bank payments and our chat are private to you: nobody else using Stash can see them, and Stash never sells your data. '
    + "It's stored encrypted on our server. The app that carries the chat and our AI provider see only what they need, with your number, "
    + 'name and account numbers taken out first. To delete it all, text DELETE MY DATA.',

  WHO_SEES: "Nobody else using Stash can see your chat, and the replies come from Stash itself, not a person. It isn't end-to-end "
    + 'encrypted, though: our server reads your messages so it can answer, the app that carries them (WhatsApp or iMessage) passes them on, '
    + 'and our AI provider sees the parts it needs, with your number, name and account numbers taken out. To delete it all, text DELETE MY DATA.',

  SHARE: "Not through Stash: your chat and your figures are only for you, and there's no way to add someone else to your account. "
    + 'If you want them to see something, you can show them or forward any message yourself.',

  PAUSE: "Text PAUSE and I won't message you at all until you text RESUME. If you'd rather keep the Sunday review, text \"daily off\" "
    + 'to stop just the morning texts.',

  limits: (o: { send: boolean; split: boolean; owe: boolean }) => [
    "Here's what I can't do:",
    '',
    "• Move money without your OK. I can't approve a payment: you always do that in your bank's app.",
    // R8-6: MoneyHelper is a UK service; anyone else is pointed at a licensed adviser (a pound account is a UK one).
    `• Tell you which product, fund or account to pick. That's regulated advice, so ${poundAccount() ? 'I point you to MoneyHelper' : 'a licensed adviser is the one to ask'}.`,
    "• See accounts you haven't linked, or cash, unless you tell me about it.",
    `• Set reminders, except ${o.owe ? 'for money you owe a friend' : 'the morning and Sunday texts'}.`,
    '',
    `Everything else about your money, ask away: what's left, your bills, your goals, logging or fixing a spend${o.split ? ', splitting a bill' : ''}${o.send ? ', sending money once you approve it' : ''}.`,
  ].join('\n'),

  how: (o: { budget: number; available: number; prorated: boolean } | null) => {
    const figure = o && o.budget > 0
      ? ` Right now that's ${bold(`${money(o.budget)} a week`)}${o.prorated && o.available !== o.budget ? ` (${money(o.available)} this week, as you joined part way through)` : ''}.`
      : '';
    return `I read the payments your bank shares with me. From the money coming in I set aside your bills and a small cushion, and what's left is your weekly amount to spend.${figure}\n\n`
      + 'Text me what you spend in cash, ask what\'s left any time, and I\'ll keep it up to date. Text "how did you work that out" to see the sum.';
  },
};
