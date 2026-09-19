/**
 * Evergreen "what can Stash do" capability deck — replaces the changelog-style
 * What's New content on the update-day surfaces. Unlike lib/whatsNew208Slides.ts
 * (a per-release changelog, frozen as history), this deck never goes stale: it
 * sells outcomes ("get roasted", "find places to eat") rather than announcing
 * what shipped, and every slide's CTA deep-links straight into trying the
 * feature. Consumed by the one-time tour + per-version carousel in
 * app/(tabs)/index.tsx, and by the manual "See what Stash can do" row in
 * app/(tabs)/profile.tsx.
 *
 * Routes verified against the app/ directory at the time this was written:
 * '/assistant/atlas' is the dynamic app/assistant/[id].tsx screen, which reads
 * both `?roast=1` and `?ask=<question>` query params. '/family' is
 * app/family/index.tsx (the chores hub). '/runway' is app/runway.tsx on the
 * ROOT stack — the "Make your money last" feature; the slide deliberately
 * mirrors the dashboard widget/pill title so the tour teaches users where to
 * find it (the social make_it_last challenge stays reachable from Friends →
 * Challenges).
 */

import { Flame, PhoneCall, Shield, ShoppingBag, Sparkles, Timer, Users } from 'lucide-react-native';
import { isFeatureAvailable, isFeatureInNav } from './featureGates';
import { isPromoWindowActive } from './promo';
import type { WhatsNewSlide } from './whatsNew208Slides';

export function buildWhatsStashDoesSlides(opts?: { includeFreeCall?: boolean }): WhatsNewSlide[] {
    const slides: WhatsNewSlide[] = [
        {
            id: 'wsd_roast',
            Icon: Flame,
            tint: '#F97316',
            kicker: 'Dare you',
            title: 'Get roasted',
            body: 'Atlas reads your real spending back to you — brutally, hilariously, with your actual numbers.',
            route: '/assistant/atlas?roast=1',
            ctaLabel: 'Roast me',
        },
        {
            id: 'wsd_nearby',
            Icon: ShoppingBag,
            tint: '#10B981',
            kicker: 'Out tonight?',
            title: 'Find places to eat that fit your budget',
            body: 'Ask Atlas and get nearby spots with real prices, matched to what you have left to spend this month.',
            pro: true,
            route: `/assistant/atlas?ask=${encodeURIComponent('Where should I eat tonight?')}`,
            ctaLabel: 'Ask Atlas',
        },
        {
            id: 'wsd_can_buy',
            Icon: ShoppingBag,
            tint: '#10B981',
            kicker: 'Spend smart',
            title: 'Ask what you can buy with your budget',
            body: 'Get real product picks with prices that fit what is left this month — not vague advice.',
            route: `/assistant/atlas?ask=${encodeURIComponent('What can I buy with my budget?')}`,
            ctaLabel: 'Ask Atlas',
        },
        {
            id: 'wsd_family_chores',
            Icon: Users,
            tint: '#10B981',
            kicker: 'For families',
            title: 'Kids earn pocket money with chores',
            body: 'Assign chores, kids submit a photo as proof, and pocket money moves the moment you approve it.',
            route: '/family',
            ctaLabel: 'Set up chores',
            // Running a family (assign/approve) is Pro (proFeatures.familyChores);
            // the body sells exactly that half, so badge it.
            pro: true,
        },
        {
            id: 'wsd_make_it_last',
            Icon: Timer,
            tint: '#FBBF24',
            kicker: 'Stretch it',
            title: 'Make your money last',
            body: 'Tell Stash how much you have and when it needs to last until — you get a daily number to live by, right on your dashboard.',
            route: '/runway',
            ctaLabel: 'Start a stretch',
        },
        {
            id: 'wsd_credit_health',
            Icon: Shield,
            tint: '#34D399',
            kicker: 'Look after the file',
            title: 'A plain plan for your credit score',
            body: 'Stash never invents a score. It uses your cards to show what to do first — pay on time, keep utilisation down — and sends you to the official checkers for the real number.',
            route: '/credit-health',
            ctaLabel: 'See my plan',
        },
        {
            id: 'wsd_solon',
            Icon: PhoneCall,
            tint: '#10B981',
            kicker: 'Spend with intent',
            title: 'Talk yourself out of an impulse buy',
            body: opts?.includeFreeCall
                ? "Call Solon before you spend — a voice coach with your real numbers. Tap Solon's name at the top of the call to choose a personality. Your first call is free."
                : "Call Solon before you spend — a voice coach with your real numbers. Tap Solon's name at the top of the call to choose a personality.",
            route: '/solon-call',
            ctaLabel: 'Call Solon',
            // solonCall is Pro (one free taster call aside) — same badge the
            // built-in tour deck gives it.
            pro: true,
        },
    ];

    // Cut-to-the-spine gates: never advertise a feature the CTA can't reach.
    return slides.filter((s) => {
        if (s.id === 'wsd_family_chores') return isFeatureInNav('family');
        if (s.id === 'wsd_credit_health') return isFeatureAvailable('creditHealth');
        return true;
    });
}

export function buildWhatsStashDoesDeck(opts?: { includeFreeCall?: boolean }): WhatsNewSlide[] {
    // During the all-Pro promo window (lib/promo.ts) the deck opens on the
    // giveaway instead of the generic welcome — it self-reverts the moment the
    // window closes, so nothing needs cleaning up after 30 September.
    const intro: WhatsNewSlide = isPromoWindowActive()
        ? {
            id: 'wsd_intro_promo',
            Icon: Sparkles,
            tint: '#10B981',
            kicker: 'Limited time',
            title: 'Everything is free until the end of September!',
            body: 'Every Pro feature is unlocked for everyone until 30 September. Swipe through and tap in — each card takes you straight to trying it.',
        }
        : {
            id: 'wsd_intro',
            Icon: Sparkles,
            tint: '#10B981',
            kicker: 'Welcome to Stash',
            title: 'What can Stash do?',
            body: 'Swipe through and tap in — each card takes you straight to trying the feature for yourself.',
        };
    return [intro, ...buildWhatsStashDoesSlides(opts)];
}
