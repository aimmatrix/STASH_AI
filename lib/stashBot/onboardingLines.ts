// What Stash Bot says on each sign-up step (botOnboarding flag), and how it moves.
//
// Pure: the screens pass in what the person has answered and get one translated line
// back, plus the reaction that goes with it. Every English source here is translated in
// constants/i18n/stashBotOnboardingStrings.ts; the {tokens} are filled after translation,
// so the sources stay fixed strings. Money and day counts arrive already formatted.
//
// Never the 'worried' reaction here: on a phone its face reads as cross, and a bot that
// frowns at £6 right after "I won't judge" is the opposite of the point. Hard news gets
// kind words and the bot's ordinary face (checked on the simulator, 27 Oct 2026).

import { fillTokens, translateUiString } from '../i18n/translationStore';
import type { StashBotReaction } from '../../components/stashPet/StashScene';

export interface BotLine { line: string; reaction: StashBotReaction | null }

const tr = (source: string, vars: Record<string, string> = {}) => fillTokens(translateUiString(source), vars);

export function meetLine(change: { kind: 'start' } | { kind: 'colour'; colourName: string } | { kind: 'name'; name: string }): BotLine {
    if (change.kind === 'colour') return { line: tr('{colour}? Ooh, very me.', { '{colour}': translateUiString(change.colourName) }), reaction: 'celebrate' };
    if (change.kind === 'name') {
        return change.name.trim()
            ? { line: tr('{name}. Yes. That’s my name now.', { '{name}': change.name.trim() }), reaction: 'wave' }
            : { line: tr('Go on, give me a name.'), reaction: null };
    }
    return { line: tr('Hi! I’m your Stash Bot. Tap me, then pick my colour.'), reaction: 'wave' };
}

/** amount: the formatted balance, or null before a usable number is typed. low: under a few days' spending. */
export function moneyLine(amount: string | null, low: boolean): BotLine {
    if (!amount) return { line: tr('Right, let’s do this. A rough number’s fine. I won’t judge.'), reaction: null };
    return low
        ? { line: tr('{amount}. Tight, but we’ll make it stretch.', { '{amount}': amount }), reaction: null }
        : { line: tr('{amount}. I’ll guard it with my life.', { '{amount}': amount }), reaction: 'celebrate' };
}

/** days: whole days from today to the next money, or null before a date is chosen. */
export function dateLine(days: number | null): BotLine {
    if (days === null) return { line: tr('When’s the next top-up? I’ll count down with you.'), reaction: null };
    if (days <= 1) return { line: tr('That’s soon. Easy.'), reaction: 'celebrate' };
    if (days > 14) return { line: tr('{count} days. A marathon. I’ve stretched.', { '{count}': String(days) }), reaction: 'point' };
    return { line: tr('{count} days. I’ll count them down with you.', { '{count}': String(days) }), reaction: 'celebrate' };
}

export type BillsMoment = 'empty' | 'listed' | 'from_statement' | 'nothing_due';

export function billsLine(moment: BillsMoment): BotLine {
    switch (moment) {
        case 'from_statement': return { line: tr('Found them! Check each one before it counts.'), reaction: 'celebrate' };
        case 'listed': return { line: tr('Add them one by one. I’ll keep count.'), reaction: 'point' };
        case 'nothing_due': return { line: tr('Nothing due? Lucky us.'), reaction: 'celebrate' };
        default: return { line: tr('Got a bank statement? Hand it over and I’ll find your rent, bills and subscriptions.'), reaction: null };
    }
}

/** perDay: the formatted daily amount when the plan has room to spend, else null (tight, zero or short). */
export function revealLine(perDay: string | null): BotLine {
    return perDay
        ? { line: tr('{amount} a day! We can work with that.', { '{amount}': perDay }), reaction: 'celebrate' }
        : { line: tr('It’s tight. We’ll sort it together.'), reaction: null };
}

export function budgetLine(): BotLine {
    return { line: tr('Split it how you like. I’ll keep an eye on each one.'), reaction: 'point' };
}

/** Right after the plan saves: the bot asks what to call the person. */
export function nameLine(): BotLine {
    return { line: tr('Plan saved! You named me. What should I call you?'), reaction: 'wave' };
}

/** personName: what the person asked to be called on the step before, or null if they skipped it. */
export function usernameLine(personName: string | null = null): BotLine {
    return personName?.trim()
        ? { line: tr('Nice to meet you, {name}! Now pick a username so friends can find you.', { '{name}': personName.trim() }), reaction: 'celebrate' }
        : { line: tr('Now pick a username so friends can find you.'), reaction: 'wave' };
}

/** "Bix, your Stash Bot": what a screen reader says for the bot. */
export function botA11yLabel(name: string): string {
    return tr('{name}, your Stash Bot', { '{name}': name });
}
