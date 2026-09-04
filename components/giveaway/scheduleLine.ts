// components/giveaway/scheduleLine.ts
//
// The one schedule line every giveaway surface shows (home card, entry card,
// hub, leaderboard). Built here once so the four copies cannot drift, and so
// the copy follows the calendar: the "Starts 5th September" half is only
// useful BEFORE the 5th — from then on the countdown is what a user wants,
// with the fixed close kept beside it so the deadline is never ambiguous.

import { giveawayScheduleState, type GiveawayStatus } from '../../lib/giveaway';
import { translateUiString } from '../../lib/i18n/translationStore';

const t = translateUiString;

export function giveawayScheduleLine(
    status: GiveawayStatus,
    now: Date = new Date(),
    /** `compact` drops the fixed close date — for the one slot (the entered
     *  home card, beside the invite pill) where the full line truncates. */
    opts: { compact?: boolean } = {},
): string {
    const { kind, daysLeft } = giveawayScheduleState(status, now);
    const ends = t('Ends 1st October at 12am UK time');
    const left = t('{n} days left').replace('{n}', String(daysLeft));
    switch (kind) {
        case 'retention':
            return left;
        case 'upcoming':
            return opts.compact ? t('Starts 5th September') : `${t('Starts 5th September')} · ${ends}`;
        case 'closed':
            return t('Entries closed');
        case 'open':
        default:
            return opts.compact ? left : `${left} · ${ends}`;
    }
}
