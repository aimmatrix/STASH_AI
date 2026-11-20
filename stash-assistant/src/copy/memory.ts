// Copy for Stash's memory (brain/memory.ts): short on purpose. One line where one line does it;
// a figure only when it decides something. Pure functions.
import type { IsoDay } from '../types';
import type { EventRoom, MemoryItem } from '../brain/memory';
import { day as dayShort, LIMITS, listBlock, money, paragraphs, shortWeekday } from './format';
import { addDays, diffDays } from '../clock';

/** 'tomorrow', 'on Fri', 'on Fri 21 Nov' (more than a week away). */
function when(d: IsoDay, today: IsoDay): string {
  const n = diffDays(today, d);
  if (n === 0) return 'today';
  if (n === 1) return 'tomorrow';
  if (n < 7) return `on ${shortWeekday(d)}`;
  return `on ${dayShort(d)}`;
}

/** The evening before, in words: 'tonight', 'Thursday evening', '13 Nov'. */
function eveOf(d: IsoDay, today: IsoDay): string {
  const n = diffDays(today, d);
  if (n === 1) return 'tonight';
  if (n < 8) return `${shortWeekday(addDays(d, -1))} evening`;
  return `the evening before`;
}

const lower = (label: string) => label.charAt(0).toLowerCase() + label.slice(1);

/** They told Stash about a plan: say it is noted and when Stash will be back. */
export function eventNoted(i: { label: string; day: IsoDay; today: IsoDay }): string {
  return `Nice, ${lower(i.label)} ${when(i.day, i.today)} 🎉 I'll text you ${eveOf(i.day, i.today)} with what you can spend on it.`;
}

/** The figures for the event day. `lead` is 'tomorrow' or 'today'. */
function roomLine(room: EventRoom | null, lead: 'tomorrow' | 'today'): string {
  if (!room) return `This week's money is used up, so keep it cheap if you can.`;
  const base = lead === 'today' ? `Today's ${money(room.usual)}.` : `Your usual day is ${money(room.usual)}.`;
  if (room.othersEach === null) return lead === 'today' ? `You've got ${money(room.usual)} for today.` : `You've got ${money(room.usual)} for it.`;
  if (room.stretch <= room.usual) return base;
  const others = room.otherDays === 1 ? `the last day gets ${money(room.othersEach)}` : `the other ${room.otherDays} days get ${money(room.othersEach)} each`;
  return `${base} As a one-off you could go up to ${money(room.stretch)}, and ${others}.`;
}

/** 18:00 the day before. */
export function eventEve(i: { label: string; room: EventRoom | null }): string {
  return `${i.label} tomorrow 🎉 ${roomLine(i.room, 'tomorrow')}`;
}

/** They told Stash about something on today (or too late for the evening-before text). */
export function eventNow(i: { label: string; room: EventRoom | null; lead: 'today' | 'tomorrow' }): string {
  return i.lead === 'today' ? `Have a good one 🎉 ${roomLine(i.room, 'today')}` : eventEve(i);
}

/** Sunday review line for a Monday event: next week's money is fresh. */
export function eventReviewLine(i: { label: string; room: EventRoom | null }): string {
  if (!i.room || i.room.stretch <= i.room.usual) return `${i.label} tomorrow 🎉 Enjoy it.`;
  return `${i.label} tomorrow 🎉 As a one-off it could take up to ${money(i.room.stretch)}.`;
}

export function eventOff(): string {
  return `No worries, I've taken it off.`;
}

export function forgotten(n: number): string {
  return n > 0 ? `Done, forgotten.` : `I don't have that saved.`;
}

/** Hardening round 6 X item 3: "forget everything" with nothing saved (the live reply "Forgotten. What about your money?" was a model's). */
export const NOTHING_TO_FORGET = `There's nothing saved to forget.`;

/** A bare "forget it": never mind, nothing was removed. */
export function neverMind(): string {
  return `No problem, I've left everything as it is.`;
}

/** 'what do you remember about me?' (knowledge off). `style`: the "How you like replies" lines (brain/replyStyle.ts styleLines). */
export function remembered(items: MemoryItem[], today: IsoDay, style: string[] = []): string {
  return rememberedList(rememberedParts(items, today), style);
}

/** The plans, facts and notes "what do you remember" lists, each as shown: 'Night out on Fri', 'Student', 'I get paid on the 25th'. */
export function rememberedParts(items: MemoryItem[], today: IsoDay): string[] {
  return items.slice(0, 16).map((m) => (m.kind === 'event' && m.day ? `${m.label} ${when(m.day, today)}` : m.label));
}

/** Terra test (20 Nov 2026): "what do you know about me" with nothing noted: what Stash keeps anyway (brain/memoryTurn.ts keptBasics). */
export function keptBasics(lines: string[]): string {
  if (lines.length === 0) return NOTHING_KEPT;
  return listBlock(`Here's what I keep:`, lines, `Nothing else is noted yet. Say "remember that…" and I'll keep it.`);
}

export const NOTHING_KEPT = `Nothing yet. I only keep things that help with your money, like plans coming up. Say "remember that…" and I'll keep it.`;

/**
 * THE "what do you remember" layout (knowledge on or off): what Stash knows as a list, then how they like replies as a second list,
 * then how to remove one. Always inside the 600-character reply limit: items that do not fit are left off and it says how many more.
 */
export function rememberedList(parts: string[], style: string[] = []): string {
  if (parts.length === 0 && style.length === 0) return NOTHING_KEPT;
  // (Review fix 1, finding 8g: "the second list" only when two lists are shown.)
  const ending = style.length === 0 ? `To remove one, say forget and what it is.`
    : parts.length > 0 ? `To remove one, say forget and what it is. "Forget how I like replies" resets the second list.`
      : `To remove one, say forget and what it is. "Forget how I like replies" resets them all.`;
  const build = (shown: string[]) => {
    const left = parts.length - shown.length;
    const known = shown.length > 0 ? listBlock(`Here's what I know:`, shown, left > 0 ? `(and ${left} more)` : null) : null;
    return paragraphs(known, style.length > 0 && listBlock('How you like replies:', style), ending);
  };
  let shown = parts.slice();
  while (shown.length > 0 && build(shown).length > LIMITS.default) shown = shown.slice(0, -1);
  return build(shown);
}
