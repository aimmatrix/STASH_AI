// Conversation push (17 Nov 2026, tester D): the wording of the code answers in brain/askAnswers.ts. Every one leads with exactly what
// was asked, says the period it is about, and is short enough for one chat bubble. Figures come in already formatted.
import { bold, bulletLines, money, paragraphs } from './format';

export const FOOD_TOGETHER = 'I count eating out and groceries together as food.';

export const NOTHING_MORE = "That's all I have on that for now: nothing has changed since my last message.";

export function capital(s: string): string {
  return s.charAt(0).toUpperCase() + s.slice(1);
}

export function nothingSpent(period: string): string {
  return `Nothing spent ${period}.`;
}

/** Review fix 1 (finding 4): a period that ends before the oldest payment Stash holds. Never "Nothing" or "£0" for days it cannot see. */
export function notHeld(from: string, period: string): string {
  return `I only have your payments from ${from}, so I can't tell you about ${period.replace(/^in /, '')}.`;
}
/** A period Stash sees only part of: said once beside the figure, which carries "(from …)". */
export function heldNote(from: string): string {
  return `I only have your payments from ${from}.`;
}

/** `total`: totalPlain, totalNet or totalBackMore (review fix 2, finding 2: the lines, money back included, add up to it). */
/**
 * Terra test (20 Nov 2026): "Leaving out bills, the most went on other things (£810)" under a list led by rent (£1,120) read as wrong.
 * The biggest line is said first, plainly; when that is bills or rent, the biggest everyday kind after it.
 */
export function breakdown(period: string, lines: string[], total: string, top: { what: string; amount: string } | null,
  biggest: { what: string; amount: string; bills: boolean } | null = null): string {
  const most = biggest && biggest.bills
    ? ` The most went on ${biggest.what} (${biggest.amount}).${top ? ` Leaving out bills and rent, it was ${top.what} (${top.amount}).` : ''}`
    : top ? ` The most went on ${top.what} (${top.amount}).` : '';
  return paragraphs(`Where your money went ${period}:`, bulletLines(lines), `${total}${most}`);
}
export function totalPlain(total: string): string { return `${total} in all.`; }
export function totalNet(spent: string, back: string, net: string): string { return `${spent} spent, ${back} back: ${net} in all.`; }
export function totalBackMore(spent: string, back: string, more: string): string { return `${spent} spent, ${back} back: ${more} more came back than went out.`; }
/** The money back line of a breakdown: refunds that landed in the period for things bought before it. */
// (R8-16, 23 Nov 2026: no minus sign in a text; "Money back" already says it is money in.)
export function moneyBackLine(back: string): string { return `Money back ${back}`; }
export function backForKind(back: string, what: string): string { return `${back} came back for ${what} bought before then.`; }

/** Review fix 2 (finding 4): a period one linked bank's history does not reach back to. */
export function coverNote(until: string, banks: string[]): string {
  return `That only covers what I can see: before ${until}, from ${banks.join(' and ')} only.`;
}

export function spentToday(total: string, items: string[], after: { over: string } | { left: string }, back: { spent: string; back: string } | null = null): string {
  const end = 'over' in after ? `That's ${after.over} over today's amount.` : `${after.left} left for today.`;
  const backed = back ? ` (${back.spent} spent, ${back.back} back for things bought before)` : '';
  if (items.length === 0) return backed ? `${bold(`${total} spent today`)}${backed}. ${end}` : `${bold(`${total} spent today.`)} ${end}`;
  return paragraphs(bold(`${total} spent today:`), bulletLines(items), end);
}

/** Review fix 2 (finding 8): all spending in a named period. */
export function periodSpent(period: string, total: { total: string } | { spent: string; back: string; net: string | null; more: string | null }, bills: string | null, top: { what: string; amount: string } | null): string {
  const lead = 'total' in total ? bold(`${total.total} spent ${period}.`)
    : total.net !== null ? bold(`${total.spent} spent ${period}, ${total.back} back: ${total.net} in all.`)
      : bold(`${total.spent} spent ${period}, ${total.back} back: ${total.more} more came back than went out.`);
  // New-user review (3 Dec 2026): "£140 of it was bills. The most went on bills (£1,301)." read as two answers to one question. The
  // first figure is the bills that come out regularly; a one-off bill is everyday spending and can be the biggest kind of it.
  const clash = !!bills && top?.what === 'bills';
  const parts = [bills ? `${bills} of it was ${clash ? 'regular bills' : 'bills'}.` : null, top ? `The most went on ${clash ? 'other bills' : top.what} (${top.amount}).` : null].filter(Boolean).join(' ');
  return parts ? `${lead} ${parts}` : lead;
}

export const NO_PAY_SEEN = "I can't see a regular pay coming in yet, so I can't say when it lands. If it goes into an account you haven't linked, text \"link bank\" to add it.";
/** PEOPLE_MONEY_ENABLED=1: no regular pay to name a day for, and the question about the money people send follows in the same message. */
export const NO_PAY_BUT_PEOPLE = "I can't see a regular pay coming in yet.";
/** PEOPLE_MONEY_ENABLED=1, after their yes: the money people send has no day to name; what it is planned on instead. */
export function peoplePay(monthly: number): string {
  return `The money people send you comes at no fixed time, so I can't say when the next lands. I'm planning on about ${money(monthly)} a month from them.`;
}
export function payDay(day: string, days: number, from: string, others: string[] = []): string {
  const first = `${bold(`Your next pay is due ${day}`)}${days > 0 ? ` (${days} day${days === 1 ? '' : 's'})` : ' (today)'}: ${from}.`;
  // (Live findings L4: several incomes, the others named with their next day.)
  return others.length ? `${first} After that, ${others.join(' and ')}.` : first;
}
export function payAlso(from: string, day: string): string { return `${from} on ${day}`; }

export function billsIn(period: string, bills: string[], total: string | null, next: string | null = null): string {
  if (bills.length === 0) return next ? `${bold(`Nothing due ${period} that I can see.`)} Next up: ${next}.` : bold(`Nothing due ${period} that I can see.`);
  return paragraphs(`Due ${period}:`, bulletLines(bills), total ? `That's ${total} in all.` : null);
}

export const NO_MONEY_IN_SEEN = "I can't see money coming in without a bank linked. Text \"link bank\" to add one.";
export function moneyIn(amount: string, period: string): string { return `${bold(`${amount} came in ${period}.`)}`; }

/**
 * Review fix 2 (finding 8): a question no code answer covers. Never this week's status in its place: what Stash can't do, then one or
 * two things it can that are near it.
 */
// Review fix 4 (L2): spending in a period still to come.
/** Open items (19 Nov): "how much will I have by next Christmas": no forecast is made; what can be asked instead. */
export function futureHave(words: string): string {
  return `I can't tell what you'll have ${words}: I only see money that has already come in and gone out. Ask "what can I spend this week" for now.`;
}
export function futureSpend(words: string, billsAsk: string | null): string {
  return `I can't see spending that hasn't happened yet, so I can't say what you'll spend ${words}.${billsAsk ? ` I can tell you what bills are due then: ask "${billsAsk}".` : ''}`;
}

export function cantWorkOut(near: { what: string; ask: string }[], withModel: boolean): string {
  const lead = withModel ? "I can't work that one out right now." : "I can't work that one out without my assistant model right now.";
  const can = near.length === 2 ? `${near[0].what} or ${near[1].what}` : near[0]?.what;
  return can ? `${lead} I can tell you ${can}: ask "${near[0].ask}".` : lead;
}

export function weekLeft(left: string, perDay: string | null, spent: string, of: string, sinceJoined: boolean, days: number): string {
  return paragraphs(
    `${bold(`${left} left this week`)}${perDay && days > 1 ? `, about ${perDay} a day` : ''}.`,
    `${spent} of ${of} spent${sinceJoined ? ' since you joined' : ''}${days > 1 ? `, with ${days} days to go, today included` : ''}.`,
  );
}

/**
 * Known-bugs fix (20 Nov 2026): "what is my weekly budget now". The amount for THIS week first (in the week they joined, the part of
 * it counted since they joined, with the full week's figure beside it), then where it stands. One of `left` / `over` is given.
 */
export function weekBudget(of: string, fullWeek: string | null, spent: string, left: string | null, over: string | null): string {
  const head = fullWeek
    ? `${bold(`Your amount for this week is ${of}`)}, counted from the day you joined. A full week is ${fullWeek}.`
    : bold(`Your weekly amount is ${of}.`);
  return paragraphs(head, over ? `${spent} of it spent so far, so you're ${over} over.` : `${spent} of it spent so far, ${left} left.`);
}

export function weekOver(over: string, spent: string, of: string, sinceJoined: boolean): string {
  return `${bold(`Nothing left this week: you're ${over} over.`)} ${spent} of ${of} spent${sinceJoined ? ' since you joined' : ''}. Next week starts fresh.`;
}

export function goalFacts(saved: string, target: string, by: string | null): string {
  return `It's ${saved} saved of ${target}${by ? `, by ${by}` : ''}.`;
}
export function goalLeft(name: string, toGo: string): string { return bold(`${toGo} still to save for ${name}.`); }
export function goalSaved(name: string, saved: string, target: string): string { return bold(`${saved} saved for ${name} so far, of ${target}.`); }
export function goalStatus(name: string, saved: string, target: string, toGo: string): string { return bold(`${name}: ${saved} of ${target} saved, ${toGo} to go.`); }
export function goalDone(name: string, saved: string, target: string): string { return `${bold(`${name} is done:`)} ${saved} saved of ${target}.`; }
/** Review fix 1 (finding 10): a paused goal is not being added to, so there is no pace to be on. */
export function goalPaused(name: string, toGo: string): string { return `${bold(`${name} is paused,`)} so nothing is going in each week. ${toGo} still to save.`; }
/** A goal whose day has passed: no track left to be on, only what is still to save. */
export function goalPast(name: string, by: string, toGo: string): string { return `${bold(`${name}'s date, ${by}, has passed.`)} ${toGo} still to save.`; }
export function goalNoDate(name: string, toGo: string): string { return `${name} has no end date, so there's no track to be on. ${toGo} still to save.`; }
export function goalOnPace(perWeek: string, by: string): string { return `At ${perWeek} a week you're on track for ${by}.`; }
export function goalOffPace(perWeek: string, projected: string, need: string | null): string {
  return `At ${perWeek} a week you'd have ${projected} by then${need ? `; about ${need} a week would get you there` : ''}.`;
}
export function goalTrackYes(name: string, perWeek: string, target: string, by: string): string {
  return bold(`Yes, ${name} is on track: at ${perWeek} a week you reach ${target} by ${by}.`);
}
export function goalTrackNo(name: string, perWeek: string, projected: string, by: string, short: string, target: string): string {
  return `${bold(`Not quite. At ${perWeek} a week ${name} gets to ${projected} by ${by},`)} ${short} short of ${target}.`;
}
export function goalNeed(need: string): string { return `About ${need} a week would get you there.`; }
export function goalNeedLead(need: string, name: string, target: string, by: string): string {
  return bold(`About ${need} a week gets ${name} to ${target} by ${by}.`);
}
export function goalNowPace(perWeek: string, projected: string): string {
  return `You're putting in ${perWeek} a week now, which gets you to ${projected}.`;
}

export function billsBeforePay(payDay: string, bills: string[], total: string | null, after: string[]): string {
  const afterLine = after.length > 0 ? `After payday: ${after.join(', ')}.` : null;
  if (bills.length === 0) return paragraphs(bold(`Nothing is due before payday on ${payDay}.`), afterLine);
  return paragraphs(`Before payday on ${payDay}:`, bulletLines(bills), total ? `That's ${total} in all, already set aside.` : 'Already set aside.', afterLine);
}

export function gotLead(leftToday: string, leftWeek: string | null): string {
  return `${bold(`To spend: ${leftToday} left for today`)}${leftWeek ? `, ${leftWeek} left this week` : ''}.`;
}

export function judgeOverWeek(over: string): string { return `${bold("It's not great:")} you're ${over} over this week's amount. Next week starts fresh.`; }
export function judgeOverToday(over: string, leftWeek: string): string {
  return `${bold('A bit:')} you're ${over} over today's amount, but you've still got ${leftWeek} left this week.`;
}
/** Review fix 1 (finding 8): Stash's last message was not a today or week figure: no verdict about something else. */
export const CANT_JUDGE = 'I can\'t tell you if that\'s good or bad on its own. I can tell you how today and this week are going: ask "how am I doing this week".';
export function judgeWeekFine(spent: string, of: string, left: string): string {
  return `${bold("No, the week's fine:")} ${spent} of ${of} spent, ${left} still left.`;
}
export function judgeFine(spentToday: string, leftToday: string, leftWeek: string): string {
  return `${bold("No, you're fine:")} ${spentToday} spent today and ${leftToday} still left for today (${leftWeek} left this week).`;
}

/**
 * Review fix 1 (finding 3): the accounts in their own currency that hold money, most (or least) first, with when the bank last gave
 * the figures; an overdrawn one said as overdrawn (for "least", first); another currency named apart in its own; cards left out.
 */
export function accountCompare(o: {
  top: string; amount: string; most: boolean; asOf: string | null; rest: string[]; overdrawn: { name: string; amount: string }[];
  foreign: string[]; foreignCurrencies: string[]; hasCard: boolean;
}): string {
  const when = o.asOf ? ` (as of ${o.asOf})` : '';
  const over = o.overdrawn.map((x) => `${x.name} is overdrawn by ${x.amount}.`).join(' ');
  const lead = !o.most && o.overdrawn.length > 0
    ? `${bold(over)} Of the rest, ${o.top} has the least: ${o.amount}${when}.`
    : `${bold(`${o.top} has the ${o.most ? 'most' : 'least'}: ${o.amount}${when}.`)}${o.overdrawn.length > 0 ? ` ${over}` : ''}`;
  return paragraphs(lead, o.rest.length ? `Then ${o.rest.join(', ')}.` : null,
    o.foreign.length ? `Not counting your ${o.foreignCurrencies.join(' and ')} account${o.foreign.length > 1 ? 's' : ''}: ${o.foreign.join(', ')}.` : null,
    o.hasCard ? 'Your card is money owed, so it isn\'t in this.' : null);
}

export function inOutRow(month: string, moneyIn: string, spent: string, over: boolean, soFar = false): string {
  return `${month}: ${moneyIn} in, ${spent} spent${over && !soFar ? ' (more out than in)' : ''}`;
}

/** Review fix 2 (finding 5): no bank linked, so no money in to show: spending only, and why. */
export function outRow(month: string, spent: string): string { return `${month}: ${spent} spent`; }
export function outOnly(rows: string[], billsThisMonth: string | null): string {
  return paragraphs('Spending, month by month:', bulletLines(rows),
    [billsThisMonth ? `${billsThisMonth} of this month's spending is bills and rent.` : null, "I can't see money coming in without a bank linked, so I can't set it beside this."].filter(Boolean).join(' '));
}

/**
 * Rehearsal fix 5 (19 Nov live run): "why am i always skint by the end of the month" is about a pattern, so it is answered from the last
 * FULL month (this month so far always looks like more out than in before pay day). Four short lines at most, ending with the one
 * biggest kind of everyday spending. Every figure is the engine's own; money they said is not income is not in "came in".
 */
export const SHORT_MONTH_LEAD = /^In [A-Z][a-z]+, your last full month, /;
export function shortMonth(i: { month: string; moneyIn: string; bills: string | null; everyday: string; left: string | null; over: string | null; top: { name: string; amount: string } | null }): string {
  const lines = [`In ${i.month}, your last full month, ${i.moneyIn} came in.`];
  lines.push(i.bills ? `Bills and rent took ${i.bills} and everyday spending ${i.everyday}.` : `Everyday spending took ${i.everyday}.`);
  lines.push(i.over ? `That's ${i.over} more than came in.` : i.left ? `That left ${i.left}.` : 'That left nothing over.');
  if (i.top) lines.push(`${i.top.name} was your biggest everyday spend (${i.top.amount}).`);
  return lines.join('\n');
}

export function inVsOut(rows: string[], payDay: string | null, billsThisMonth: string | null): string {
  return paragraphs('Money in and spending, month by month:', bulletLines(rows),
    [billsThisMonth ? `${billsThisMonth} of this month's spending is bills and rent, most of it early in the month.` : null, payDay ? `Your next pay lands ${payDay}.` : null].filter(Boolean).join(' '));
}

// Review fix 3 (finding 4): who pays them and what comes in, from the income the engine knows; pay days in a month.
export function incomeList(rows: string[]): string {
  return paragraphs('Money I can see coming in:', bulletLines(rows));
}
export function payDaysIn(month: string, days: string[]): string {
  if (days.length === 0) return bold(`I can't see a pay due in ${month}.`);
  return days.length === 1 ? `${bold(`Your pay is due ${days[0]}`)}.` : paragraphs(`Pay due in ${month}:`, bulletLines(days));
}

// Review fix 3 (finding 3): one shop or brand, from the payments to it.
// (Review fix 5: `at` is "through" for a card processor asked by name: "£25 through PayPal this week", the shops behind it as its lines.)
export function shopSpent(amount: string, shop: string, period: string, parts: string[], at = 'at'): string {
  return parts.length > 1 ? paragraphs(`${bold(`${amount} ${at} ${shop} ${period}.`)}`, bulletLines(parts)) : bold(`${amount} ${at} ${shop} ${period}.`);
}
// Review fix 4 (H3): money back in the period for something bought from the shop before it: its own line, never netted into the total.
export function shopBack(back: string): string { return `Money back ${back} for something bought there before.`; }
export function shopNothing(shop: string, period: string, at = 'at'): string { return bold(`Nothing ${at} ${shop} ${period} that I can see.`); }

// Review fix 3 (finding 6): what is left for the weekend is what is left of the week (it runs to Sunday).
export function weekendLead(sunday: string): string { return `For the weekend, it's what's left of your week, which runs to ${sunday}:`; }

// Review fix 4 (H1): a yes taken back in the same text ("yes no wait"): nothing done, the read-back or question asked again.
export const TAKEN_BACK = "Okay, I haven't done anything yet.";
export const YES_OR_NO = "Just say yes or no when you're ready.";
export const TAKEN_BACK_QUESTION = "Okay, I'll leave that open.";
