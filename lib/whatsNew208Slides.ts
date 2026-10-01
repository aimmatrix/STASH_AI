/**
 * Slide shape for the FeatureTourModal capability/release decks.
 *
 * The 2.0.8 changelog builders that used to live here were deleted when the
 * update-day deck became the evergreen "What Stash does" deck — the content
 * now lives in lib/whatsStashDoesSlides.ts. Only the shared slide type
 * remains (the filename is historical; not worth a rename churn across its
 * importers).
 */

import type { ComponentType } from 'react';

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
    /** Animated artwork the tour draws for this slide (components/tour/TourArt.tsx). */
    art?: 'hero' | 'roast' | 'solon' | 'nearby' | 'afford' | 'log';
    /** Small amber pill beside the kicker, e.g. "First call free". */
    tag?: string;
    /** 'log' = the slide's action is logging a spend (the tour opens the expense form). */
    action?: 'log';
}
