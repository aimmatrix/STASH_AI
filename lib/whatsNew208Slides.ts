/**
 * 2.0.8 release-highlight slides — shared by the one-time what's-new tour
 * (featureTourV2 nudge) and the per-version carousel (lib/whatsNew.ts).
 */

import type { ComponentType } from 'react';
import { PhoneCall, Scale, Sparkles, Users, Zap } from 'lucide-react-native';

export interface WhatsNewSlide {
    id: string;
    Icon: ComponentType<{ size?: number; color?: string }>;
    tint: string;
    kicker: string;
    title: string;
    body: string;
    pro?: boolean;
    route?: string;
    ctaLabel?: string;
}

export function buildWhatsNew208Slides(opts?: { includeFreeCall?: boolean }): WhatsNewSlide[] {
    const slides: WhatsNewSlide[] = [
        {
            id: 'wn208_solon_language',
            Icon: PhoneCall,
            tint: '#10B981',
            kicker: 'In your language',
            title: 'Solon speaks your language',
            body: 'Voice calls now handle money amounts, greetings and replies fully in your app language, with no dead air at the start of a call.',
            route: '/solon-call',
            ctaLabel: 'Call Solon',
        },
        {
            id: 'wn208_referral',
            Icon: Users,
            tint: '#10B981',
            kicker: 'Better together',
            title: 'Invite a friend, both get Pro',
            body: 'Refreshed referral: paste-a-code on join, a celebration when it lands, and a status card showing friends joined and your Pro-until date.',
            route: '/(tabs)/profile',
            ctaLabel: 'Invite friends',
        },
        {
            id: 'wn208_atlas_shop',
            Icon: Scale,
            tint: '#10B981',
            kicker: 'Spend with confidence',
            title: 'Ask what you can buy',
            body: 'Ask Atlas something like "what watch can I buy?" and get suggestions that fit your budget — real picks with prices, not vague advice.',
            route: '/assistant/atlas',
            ctaLabel: 'Ask Atlas',
        },
        {
            id: 'wn208_faster',
            Icon: Zap,
            tint: '#FBBF24',
            kicker: 'Snappier app',
            title: 'Faster everywhere',
            body: 'Dashboard and app startup are noticeably quicker.',
        },
    ];

    if (opts?.includeFreeCall) {
        slides.push({
            id: 'wn208_free_call',
            Icon: PhoneCall,
            tint: '#10B981',
            kicker: 'Your free call',
            title: 'Your free Solon call',
            body: 'You have 1 free voice call with Solon — find it on the Chat tab.',
            route: '/(tabs)/chat',
            ctaLabel: 'Go to Chat',
        });
    }

    return slides;
}

export function buildWhatsNewSlides(version: string, opts?: { includeFreeCall?: boolean }): WhatsNewSlide[] {
    return [
        {
            id: 'wn_intro',
            Icon: Sparkles,
            tint: '#10B981',
            kicker: version ? `Version ${version}` : "What's new",
            title: "What's new in Stash",
            body: "We've shipped a fresh batch of upgrades. Swipe through to see what changed — and tap in to try each one for yourself.",
        },
        ...buildWhatsNew208Slides(opts),
    ];
}
