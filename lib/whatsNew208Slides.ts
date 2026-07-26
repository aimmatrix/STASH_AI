/**
 * "What Stash can do" highlight slides — shared by the one-time tour
 * (featureTourV2 nudge) and the per-version carousel (lib/whatsNew.ts).
 */

import type { ComponentType } from 'react';
import {
    Brain,
    Crown,
    ReceiptText,
    ScanLine,
    ShoppingBag,
    SlidersHorizontal,
    Sparkles,
    Users,
} from 'lucide-react-native';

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

export function buildWhatsNew208Slides(): WhatsNewSlide[] {
    return [
        {
            id: 'wn_pro_trial',
            Icon: Crown,
            tint: '#FBBF24',
            kicker: 'On us',
            title: 'Stash Pro — free for 2 weeks',
            body: 'Everyone gets full Pro access for two weeks. Try the scans, Money Profile, Atlas and more — then keep what you love.',
            pro: true,
        },
        {
            id: 'wn_invite',
            Icon: Users,
            tint: '#10B981',
            kicker: 'Coming soon',
            title: 'Invite friends, get 1 month free',
            body: 'Share Stash with a friend and you’ll both unlock a free month of Pro. We’re finishing invites now — keep an eye out.',
            route: '/(tabs)/profile',
            ctaLabel: 'Invite friends',
        },
        {
            id: 'wn_dashboard',
            Icon: SlidersHorizontal,
            tint: '#10B981',
            kicker: 'Make it yours',
            title: 'Customise your dashboard',
            body: 'Rearrange cards, pin what you check most and hide the rest. Your home screen, set up your way.',
        },
        {
            id: 'wn_scan',
            Icon: ScanLine,
            tint: '#FBBF24',
            kicker: 'Log expenses fast',
            title: 'Snap your bank activity',
            body: 'At the end of the day, photograph your recent transactions. Stash reads them, categorises them and queues them for you to confirm — no typing.',
            pro: true,
            route: '/scan-expenses',
            ctaLabel: 'Try a scan',
        },
        {
            id: 'wn_split',
            Icon: ReceiptText,
            tint: '#10B981',
            kicker: 'Split with friends',
            title: 'Scan a receipt, settle up easily',
            body: 'Photograph the bill and Stash splits who owes what. Save your bank or payment details once so friends can pay you back in a tap.',
            pro: true,
            route: '/split-bill',
            ctaLabel: 'Open Split bills',
        },
        {
            id: 'wn_atlas',
            Icon: ShoppingBag,
            tint: '#10B981',
            kicker: 'Spend within budget',
            title: 'Ask Atlas where to go',
            body: 'Shopping, food or a treat — ask Atlas for places that fit your budget. Real suggestions with prices, not vague ideas.',
            route: '/assistant/atlas',
            ctaLabel: 'Ask Atlas',
        },
        {
            id: 'wn_money_profile',
            Icon: Brain,
            tint: '#FFD700',
            kicker: 'Know your habits',
            title: 'Your Money Profile',
            body: 'See how your spending is performing — what you are good at, where you slip and the habits that matter most right now.',
            pro: true,
            route: '/money-personality',
            ctaLabel: 'See your profile',
        },
    ];
}

export function buildWhatsNewSlides(version: string): WhatsNewSlide[] {
    return [
        {
            id: 'wn_intro',
            Icon: Sparkles,
            tint: '#10B981',
            kicker: version ? `Version ${version}` : 'Quick look',
            title: 'What Stash can do',
            body: 'A short tour of the tools that help you track spending, split bills and spend smarter. Swipe through — tap in when something looks useful.',
        },
        ...buildWhatsNew208Slides(),
    ];
}
