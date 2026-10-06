/**
 * "Goodbye daily, hello weekly" — the one-time swipe deck that tells existing
 * users the home hero now headlines the WEEK (lib/weeklySafeToSpend.ts,
 * shipped 2026-10-06). Three short cards in the same FeatureTourModal the
 * "What Stash does" deck uses: the change (with the viewer's own weekly number
 * drawn on the opening scene), where the daily amount went (still under the
 * weekly number), and what that lets them do (ask Atlas about the week; an
 * overspend is spread over the weeks ahead).
 *
 * Who sees it: only accounts that existed before the weekly hero shipped (a
 * newer account never saw a daily headline, so "goodbye daily" would make no
 * sense), only once they are past their first days, and only while their hero
 * really is weekly (a runway or a weekly plan still reads per day, so telling
 * them "it's weekly now" would be wrong). Once per user: DB-backed nudge key, so
 * it survives reinstalls and second devices, and "Reset feature tips" re-arms it.
 */

import { CalendarDays, Sparkles } from 'lucide-react-native';
import { NUDGE_KEYS, hasSeenNudge, markNudgeSeen, type NudgeReason } from './featureNudges';
import type { WhatsNewSlide } from './whatsNew208Slides';

/** The weekly hero went out in the iOS 2.3.1 update on this day (UTC). Accounts made after it never saw a daily headline. */
export const WEEKLY_STS_LAUNCH_ISO = '2026-10-06T00:00:00.000Z';

/** The question the last card's link opens Atlas with. English on purpose: the existing deck links ask in English too. */
export const WEEKLY_STS_INTRO_ATLAS_QUESTION = 'What can I spend this week?';

export function buildWeeklyStsIntroSlides(): WhatsNewSlide[] {
    return [
        {
            id: 'wsts_hello_weekly',
            Icon: Sparkles,
            tint: '#10B981',
            kicker: 'New on Stash',
            title: 'Goodbye daily. Hello weekly.',
            body: "Say goodbye to daily Safe to Spend and hello to weekly Safe to Spend. Your main number is now what you can spend this whole week, so money you don't spend on Monday is still there on Friday.",
            // The opening scene draws the viewer's own weekly number (TourArt HeroScene).
            art: 'hero',
        },
        {
            id: 'wsts_daily_still_here',
            Icon: CalendarDays,
            tint: '#FBBF24',
            kicker: 'Still here',
            title: 'Your daily amount is still there',
            body: 'Look just under the weekly number: it shows about how much you can spend each day for the rest of the week. Tap it to see how it adds up.',
        },
        {
            id: 'wsts_plan_the_week',
            Icon: Sparkles,
            tint: '#10B981',
            kicker: 'Plan the week',
            title: 'Spend the week your way',
            body: 'Save on a quiet day and spend it at the weekend. Go over, and Stash takes it from the weeks ahead a little at a time, not all at once. Atlas can tell you what fits this week.',
            route: `/assistant/atlas?ask=${encodeURIComponent(WEEKLY_STS_INTRO_ATLAS_QUESTION)}`,
            ctaLabel: 'Ask Atlas',
        },
    ];
}

/**
 * Pure: may this account be shown the deck at all? `createdAt` is the auth
 * user's created_at. Unknown or unparsable dates fail closed (no deck).
 */
export function isWeeklyStsIntroAudience(createdAt: string | null | undefined, inFirstDays: boolean): boolean {
    if (inFirstDays || !createdAt) return false;
    const created = Date.parse(createdAt);
    if (!Number.isFinite(created)) return false;
    return created < Date.parse(WEEKLY_STS_LAUNCH_ISO);
}

/** Has this user already seen (or skipped) the deck? Fails closed: an error reads as seen. */
export async function hasSeenWeeklyStsIntro(userId: string | undefined | null): Promise<boolean> {
    if (!userId) return true;
    return hasSeenNudge(userId, NUDGE_KEYS.weeklyStsIntroV1);
}

export async function markWeeklyStsIntroSeen(userId: string | undefined | null, reason: NudgeReason): Promise<void> {
    if (!userId) return;
    await markNudgeSeen(userId, NUDGE_KEYS.weeklyStsIntroV1, reason);
}
