// lib/paywallReasons.ts
//
// Why the Pro paywall opened, in the user's words. ProPaywallModal used to
// show one heading, one example and the same three lines whatever the user had
// just tapped; `trigger` only fed analytics. Now a gate that has a reason says
// it in ONE sentence and lists at most three things Pro gives for that gate.
// Generic doors (the Upgrade button, the profile plan row, a promo) keep the
// runway example and get the generic list.
//
// Pure: no React Native, no store, no network. Everything returned is an
// ENGLISH SOURCE string; the modal translates it at render (translateUiString)
// and fills `{count}` afterwards, so a number is never baked into a sentence.
//
// Every claim below is checked against the feature itself, not the marketing
// list: lib/proFeatures.ts GATE_COPY and the screen or server code that
// enforces the gate. When a claim could not be verified it was dropped.

/** What the paywall knows about the viewer, only where a gate needs it. */
export interface PaywallReasonContext {
    /** The screenshot-scan allowance (lib/scanAllowance.ts). null = unknown. */
    scan?: { remaining: number | null; cap: number | null } | null;
    /** The free-tier ceilings (FREE_LIMITS in lib/subscription.ts). */
    limits?: { pots?: number | null; goals?: number | null } | null;
}

export interface PaywallReason {
    /** Stable id of the copy block (not the trigger: several triggers share one). */
    id: string;
    /** Why the user is here. null = generic: the modal keeps its heading and example. */
    headline: string | null;
    /** At most three lines, English source. */
    benefits: string[];
    /** Fills `{count}` in `headline` after translation. */
    count?: number;
}

/**
 * The lines for a paywall opened from nowhere in particular (and the
 * onboarding offer). Plain outcomes, no verbs that sound like the app
 * controls a bank account.
 */
export const GENERIC_PAYWALL_BENEFITS: readonly string[] = [
    'Atlas, your AI money coach, with no daily chat limit',
    "Scan bank-app screenshots, then check each payment before it's saved",
    'The full breakdown of your statement score, with a fix for each issue',
];

const ATLAS_BENEFITS = [
    "Atlas is an AI money coach for the spending you've recorded",
    'Talk through a budget or a savings goal',
    'No daily chat limit',
];

interface Block {
    id: string;
    headline: string;
    benefits: string[];
}

const BLOCKS: Record<string, Block> = {
    atlas_limit: { id: 'atlas_limit', headline: "You've used today's free chats with Atlas.", benefits: ATLAS_BENEFITS },
    atlas_chat: { id: 'atlas_chat', headline: 'Keep chatting with Atlas, your AI money coach.', benefits: ATLAS_BENEFITS },
    scanReceipt: {
        id: 'scanReceipt',
        headline: 'Receipt scanning is part of Pro.',
        benefits: [
            'Photograph a receipt and AI lists each item for you',
            'Share the tax and service fairly between everyone',
            'Splitting a bill and typing it in yourself stay free',
        ],
    },
    statementScan: {
        id: 'statementScan',
        headline: 'Your free statement checks are used up.',
        benefits: [
            'Check every bank statement you upload',
            "See what's behind your score, with a fix for each issue",
        ],
    },
    scoreBreakdown: {
        id: 'scoreBreakdown',
        headline: 'The full breakdown of your score is part of Pro.',
        benefits: [
            "See what's pulling your statement score down",
            'Get a fix for each issue',
            'Your headline score stays free',
        ],
    },
    runwayHistory: {
        id: 'runwayHistory',
        headline: 'Your runway history is part of Pro.',
        benefits: [
            'See each stretch your money lasted',
            'Find out what used it up, and by how much',
            'Starting a runway stays free',
        ],
    },
    cashflow: {
        id: 'cashflow',
        headline: 'Your cashflow view is part of Pro.',
        benefits: [
            'See your income, spending and subscriptions for this pay cycle',
            'Compare this pay cycle with the last one',
            'See which merchants take the most',
        ],
    },
    netWorth: {
        id: 'netWorth',
        headline: 'Your total across all accounts is part of Pro.',
        benefits: [
            'See your accounts and card balances in one number',
            'Watch how it changes over 30, 90 or 365 days',
        ],
    },
    simulator: {
        id: 'simulator',
        headline: 'The simulator is part of Pro.',
        benefits: [
            'Describe a purchase and see your cash afterwards',
            "See if you'd be short once your bills are paid",
            "It's a forecast only and never moves real money",
        ],
    },
    solon: {
        id: 'solon',
        headline: 'Solon calls are part of Pro.',
        benefits: ['Call Solon, your AI money advisor, and talk it through', 'Free accounts get one call'],
    },
    voice: {
        id: 'voice',
        headline: 'Talking to Atlas is part of Pro.',
        benefits: ['Speak your question to Atlas instead of typing it'],
    },
    sharedGoals: {
        id: 'sharedGoals',
        headline: 'Shared goals are part of Pro.',
        benefits: ['Save towards one goal together', 'Each shared goal has its own group chat'],
    },
    sharedGoalJoin: {
        id: 'sharedGoalJoin',
        headline: 'Free accounts can join 1 shared goal.',
        benefits: ['Join as many shared goals as you like'],
    },
    subGoals: {
        id: 'subGoals',
        headline: 'Sub-goals are part of Pro.',
        benefits: ['Break a goal into smaller milestones'],
    },
    chatHistory: {
        id: 'chatHistory',
        headline: 'Free accounts see the last 50 messages.',
        benefits: ['Read your group goal chat beyond the last 50 messages'],
    },
    export: {
        id: 'export',
        headline: 'Exporting your transactions is part of Pro.',
        benefits: [
            'Export your transactions as a PDF report',
            'Choose the dates you want',
            'Save it or share it',
        ],
    },
    insights: {
        id: 'insights',
        headline: 'Your full Strategic Audit is part of Pro.',
        benefits: [
            'A full audit that explains your score',
            'It tells you what to do next',
            'Your score itself stays free',
        ],
    },
    nearbyRecommendations: {
        id: 'nearbyRecommendations',
        headline: 'Nearby food spots are part of Pro.',
        benefits: [
            'Atlas finds real places to eat near you',
            'Prices come from Google, matched to what you want to spend',
        ],
    },
    atlasCheckin: {
        id: 'atlasCheckin',
        headline: 'Cheaper swaps are part of Pro.',
        benefits: [
            'Tell Atlas what you buy at your regular shop',
            'It finds cheaper alternatives for each item',
            "See what you'd save every month",
        ],
    },
    challengeSlots: {
        id: 'challengeSlots',
        headline: 'Running more than one challenge is part of Pro.',
        benefits: ['Keep several group challenges going at once', "Joining friends' challenges stays free"],
    },
    aiWhisper: {
        id: 'aiWhisper',
        headline: 'A fresh money read is part of Pro.',
        benefits: ['Get a new read whenever your numbers move'],
    },
    weeklyPlan: {
        id: 'weeklyPlan',
        headline: 'Keeping your plan current is part of Pro.',
        benefits: ['Check a fresh statement each month, so rent and bills stay current', 'Making the plan stays free'],
    },
    manualBank: {
        id: 'manualBank',
        headline: 'Adding another bank account is part of Pro.',
        benefits: [
            "Track another account's balance next to your main one",
            'Works for banks like Halifax, Monzo or First Direct',
        ],
    },
    bankLinking: {
        id: 'bankLinking',
        headline: 'Linking a bank is part of Pro.',
        benefits: ['Link a bank account to bring in its transactions', 'Link more than one account'],
    },
    complaintAssistant: {
        id: 'complaintAssistant',
        headline: "You've used your free complaint letter.",
        benefits: [
            'Draft a formal complaint letter for any charge',
            'You send it yourself, Stash never emails for you',
            'Get a checklist to follow before you send it',
        ],
    },
    tax: {
        id: 'tax',
        headline: 'The AI tax assistant is part of Pro.',
        benefits: [
            'Ask any tax question, answered from published guidance',
            'Ask follow-up questions as you go',
            'The tax calculator stays free',
        ],
    },
    debtPlanner: {
        id: 'debtPlanner',
        headline: 'The AI debt planner is part of Pro.',
        benefits: [
            "See the date you'll be debt-free",
            'Choose snowball or avalanche payoff',
            'See which debt to pay off first',
        ],
    },
    familyChores: {
        id: 'familyChores',
        headline: 'Running family chores is part of Pro.',
        benefits: [
            'Set paid chores for your family',
            'Approve chores and send the reward',
            'Joining a family and doing chores stays free',
        ],
    },
    familyMonitoring: {
        id: 'familyMonitoring',
        headline: 'Family monitoring is part of Pro.',
        benefits: [
            "See a linked family member's spending totals and categories",
            'Set spending limits with alerts',
            'Only with their agreement, and never single transactions',
        ],
    },
    moneyPersonality: {
        id: 'moneyPersonality',
        headline: 'Your Money Profile is part of Pro.',
        benefits: ['See how you really spend', 'Get told when your habits shift', 'Atlas coaches you on it'],
    },
};

/** trigger → block. Anything not listed is generic. */
const TRIGGER_BLOCK: Record<string, keyof typeof BLOCKS> = {
    atlas_limit: 'atlas_limit',
    atlasUnlimited: 'atlas_limit',
    conversation_limit: 'atlas_limit',
    atlas_chat: 'atlas_chat',
    value_moment: 'atlas_chat',
    scanReceipt: 'scanReceipt',
    splitBills: 'scanReceipt',
    statementScan: 'statementScan',
    bank_import: 'statementScan',
    scoreBreakdown: 'scoreBreakdown',
    runwayHistory: 'runwayHistory',
    cashflow: 'cashflow',
    netWorth: 'netWorth',
    simulator: 'simulator',
    solon_gate: 'solon',
    solon_call: 'solon',
    solon_push: 'solon',
    solonCall: 'solon',
    voice: 'voice',
    shared_goal: 'sharedGoals',
    sharedGoals: 'sharedGoals',
    shared_goal_join: 'sharedGoalJoin',
    subGoals: 'subGoals',
    chatHistory: 'chatHistory',
    export: 'export',
    insights: 'insights',
    nearbyRecommendations: 'nearbyRecommendations',
    atlas_checkin: 'atlasCheckin',
    challengeSlots: 'challengeSlots',
    ai_whisper: 'aiWhisper',
    weeklyPlan: 'weeklyPlan',
    manual_bank: 'manualBank',
    bank_linking: 'bankLinking',
    banking: 'bankLinking',
    complaint_assistant: 'complaintAssistant',
    tax: 'tax',
    debtPlanner: 'debtPlanner',
    familyChores: 'familyChores',
    familyMonitoring: 'familyMonitoring',
    moneyPersonality: 'moneyPersonality',
};

// ─── Scan gate: the words depend on the live allowance ───────────────────────

export const SCAN_BENEFITS: string[] = [
    "Screenshot your bank app's payment list and we read it for you",
    "You check every payment before it's saved",
    'Typing expenses in yourself stays free',
];

export const SCAN_HEADLINES = {
    available: "Scan your bank app's payments with Pro.",
    usedMany: "You've used your {count} free scans.",
    usedOne: "You've used your free scan.",
    usedUnknown: "You've used your free scans.",
} as const;

function whole(n: unknown): number | null {
    return typeof n === 'number' && Number.isFinite(n) ? Math.max(0, Math.floor(n)) : null;
}

/** The scan sentence for the live allowance. Never says "used" while scans remain. */
function scanReason(scan: PaywallReasonContext['scan']): PaywallReason {
    const remaining = whole(scan?.remaining);
    const cap = whole(scan?.cap);
    if (remaining !== null && remaining > 0) {
        return { id: 'scanReceipts', headline: SCAN_HEADLINES.available, benefits: SCAN_BENEFITS };
    }
    if (remaining === 0 && cap !== null && cap > 1) {
        return { id: 'scanReceipts', headline: SCAN_HEADLINES.usedMany, benefits: SCAN_BENEFITS, count: cap };
    }
    if (remaining === 0 && cap === 1) {
        return { id: 'scanReceipts', headline: SCAN_HEADLINES.usedOne, benefits: SCAN_BENEFITS };
    }
    // "Used" only when the server said none are left. Unknown (offline, no
    // cache yet, a failed read) or a server with no free scans: no claim.
    if (remaining === 0 && cap !== 0) {
        return { id: 'scanReceipts', headline: SCAN_HEADLINES.usedUnknown, benefits: SCAN_BENEFITS };
    }
    return { id: 'scanReceipts', headline: SCAN_HEADLINES.available, benefits: SCAN_BENEFITS };
}

// ─── Limit gates: the number comes from the app's own free limits ────────────

export const LIMIT_COPY = {
    pots: {
        withCount: 'Free accounts can have up to {count} pots.',
        withoutCount: "You've reached the free limit for pots.",
        benefits: ['Add as many pots as you need', "Debt pots don't count towards the limit"],
    },
    goals: {
        withCount: 'Free accounts can have up to {count} goals in progress.',
        withoutCount: "You've reached the free limit for goals in progress.",
        benefits: ["Goals you've reached don't count", 'Add as many goals as you need'],
    },
} as const;

function limitReason(kind: 'pots' | 'goals', ctx: PaywallReasonContext | undefined): PaywallReason {
    const copy = LIMIT_COPY[kind];
    const count = whole(ctx?.limits?.[kind]);
    const id = kind === 'pots' ? 'pot_limit' : 'goal_limit';
    if (count !== null && count > 0) return { id, headline: copy.withCount, benefits: [...copy.benefits], count };
    return { id, headline: copy.withoutCount, benefits: [...copy.benefits] };
}

const GENERIC: PaywallReason = { id: 'generic', headline: null, benefits: [...GENERIC_PAYWALL_BENEFITS] };

/**
 * The reason for a paywall trigger. Unknown or generic triggers return a null
 * headline, which tells the modal to keep its own heading and example.
 */
export function getPaywallReason(trigger: string, ctx?: PaywallReasonContext): PaywallReason {
    const key = typeof trigger === 'string' ? trigger.trim() : '';
    if (key === 'scanReceipts') return scanReason(ctx?.scan);
    if (key === 'pot_limit') return limitReason('pots', ctx);
    if (key === 'goal_limit') return limitReason('goals', ctx);
    const blockKey = Object.prototype.hasOwnProperty.call(TRIGGER_BLOCK, key) ? TRIGGER_BLOCK[key] : undefined;
    const block = blockKey ? BLOCKS[blockKey] : undefined;
    if (!block) return { ...GENERIC, benefits: [...GENERIC.benefits] };
    return { id: block.id, headline: block.headline, benefits: block.benefits.slice(0, 3) };
}

/** Every trigger that maps to its own sentence (the tests walk this). */
export const REASON_TRIGGERS: readonly string[] = [
    ...Object.keys(TRIGGER_BLOCK),
    'scanReceipts',
    'pot_limit',
    'goal_limit',
];

/** Every English source this module can hand to translateUiString. */
export const PAYWALL_REASON_SOURCES: readonly string[] = Array.from(
    new Set<string>([
        ...GENERIC_PAYWALL_BENEFITS,
        ...Object.values(BLOCKS).flatMap(b => [b.headline, ...b.benefits]),
        ...Object.values(SCAN_HEADLINES),
        ...SCAN_BENEFITS,
        ...Object.values(LIMIT_COPY).flatMap(c => [c.withCount, c.withoutCount, ...c.benefits]),
    ]),
);
