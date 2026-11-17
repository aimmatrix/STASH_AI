// Conversation push (17 Nov 2026, tester D): the wording of the code answers in brain/askAnswers.ts. Every one leads with exactly what
// was asked, says the period it is about, and is short enough for one chat bubble. Figures come in already formatted.
import { bold, bulletLines, paragraphs } from './format';

export const FOOD_TOGETHER = 'I count eating out and groceries together as food.';

export const NOTHING_MORE = "That's all I have on that for now: nothing has changed since my last message.";

export function capital(s: string): string {
  return s.charAt(0).toUpperCase() + s.slice(1);
}

export function nothingSpent(period: string): string {
  return `Nothing spent ${period}.`;
}

export function breakdown(period: string, lines: string[], total: string, top: { what: string; amount: string } | null): string {
  return paragraphs(`Where your money went ${period}:`, bulletLines(lines), `${total} in all.${top ? ` Leaving out bills, the most went on ${top.what} (${top.amount}).` : ''}`);
}

export function spentToday(total: string, items: string[], after: { over: string } | { left: string }): string {
  const end = 'over' in after ? `That's ${after.over} over today's amount.` : `${after.left} left for today.`;
  if (items.length === 0) return `${bold(`${total} spent today.`)} ${end}`;
  return paragraphs(bold(`${total} spent today:`), bulletLines(items), end);
}

export function weekLeft(left: string, perDay: string | null, spent: string, of: string, sinceJoined: boolean, days: number): string {
  return paragraphs(
    `${bold(`${left} left this week`)}${perDay && days > 1 ? `, about ${perDay} a day` : ''}.`,
    `${spent} of ${of} spent${sinceJoined ? ' since you joined' : ''}${days > 1 ? `, with ${days} days to go, today included` : ''}.`,
  );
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
export function judgeFine(spentToday: string, leftToday: string, leftWeek: string): string {
  return `${bold("No, you're fine:")} ${spentToday} spent today and ${leftToday} still left for today (${leftWeek} left this week).`;
}

export function accountCompare(top: string, amount: string, most: boolean, rest: string[], hasCard: boolean): string {
  return paragraphs(bold(`${top} has the ${most ? 'most' : 'least'}: ${amount}.`), rest.length ? `Then ${rest.join(', ')}.` : null, hasCard ? 'Your card is money owed, so it isn\'t in this.' : null);
}

export function inOutRow(month: string, moneyIn: string, spent: string, over: boolean, soFar = false): string {
  return `${month}: ${moneyIn} in, ${spent} spent${over && !soFar ? ' (more out than in)' : ''}`;
}

export function inVsOut(rows: string[], payDay: string | null, billsThisMonth: string | null): string {
  return paragraphs('Money in and spending, month by month:', bulletLines(rows),
    [billsThisMonth ? `${billsThisMonth} of this month's spending is bills and rent, most of it early in the month.` : null, payDay ? `Your next pay lands ${payDay}.` : null].filter(Boolean).join(' '));
}
