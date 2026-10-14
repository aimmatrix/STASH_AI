/**
 * Copy for the Pro sheet a free user sees when they tap a Pro action.
 *
 * One sheet everywhere (components/ProUpsellSheet.tsx): what Pro does here in
 * the user's words, one button to the paywall, the price line, and a quiet
 * link that finishes the job the free way where there is one. English source
 * strings; translations live in constants/i18n/supplementalStrings.ts.
 */

export type ProUpsellIcon = 'receipt' | 'phone' | 'statement' | 'split' | 'mapPin' | 'mic';

export interface ProUpsellSheetCopy {
    /** Paywall trigger + proGateViewed feature for analytics. */
    trigger: string;
    icon: ProUpsellIcon;
    title: string;
    body: string;
    /** The quiet link under the button. */
    fallbackLabel: string;
}

export const PRO_UPSELL_SHEETS = {
    receiptExpense: {
        trigger: 'scanReceipt',
        icon: 'receipt',
        title: 'Snap the receipt, skip the typing',
        body: 'Receipt scanning is part of Pro. Take a photo and the amount, shop and date fill themselves.',
        fallbackLabel: 'Type it in instead',
    },
    scanReceipts: {
        trigger: 'scanReceipts',
        icon: 'phone',
        title: "You've used your free scans",
        body: 'Go Pro to scan your bank app any time. Screenshot the list and every payment is logged for you.',
        fallbackLabel: 'Type it in instead',
    },
    // Same as scanReceipts, for when the free-scan count is unknown (offline,
    // no cache): claims nothing about scans being used. Every string here is
    // already translated (paywallReasons headline, scanReceipts body/link).
    scanReceiptsUnknown: {
        trigger: 'scanReceipts',
        icon: 'phone',
        title: "Scan your bank app's payments with Pro.",
        body: 'Go Pro to scan your bank app any time. Screenshot the list and every payment is logged for you.',
        fallbackLabel: 'Type it in instead',
    },
    statementScan: {
        trigger: 'statementScan',
        icon: 'statement',
        title: "You've used your free statement checks",
        body: 'Go Pro to check every statement you upload and see the full breakdown of your score.',
        fallbackLabel: 'Not now',
    },
    splitReceipt: {
        trigger: 'scanReceipt',
        icon: 'split',
        title: 'Let the AI split the receipt',
        body: 'Snap it and we list who had what, with service shared fairly. Splitting by hand stays free.',
        fallbackLabel: 'Split it by hand',
    },
    nearbyRecommendations: {
        trigger: 'nearbyRecommendations',
        icon: 'mapPin',
        title: 'Find places that fit your budget',
        body: 'Atlas suggests real spots near you, with prices that fit what you have left.',
        fallbackLabel: 'Not now',
    },
    voice: {
        trigger: 'voice',
        icon: 'mic',
        title: 'Talk to Atlas out loud',
        body: 'Voice is part of Pro. Ask by speaking and hear the answer back.',
        fallbackLabel: 'Type it instead',
    },
} as const satisfies Record<string, ProUpsellSheetCopy>;

export type ProUpsellSheetKey = keyof typeof PRO_UPSELL_SHEETS;
