// constants/getMoney.ts — static content for the "Get money in" hub (app/get-money.tsx).
//
// V1 is CONTENT ONLY. No marketplace APIs, no scraping, no affiliate links, no
// price/earnings feeds. Every number here is a hand-written realistic band, not
// a quote and not a promise.
//
// COPY RULES (this app has minors on it — a 16-year-old must not be able to
// misread any line as guaranteed income):
//   - Never "earn £X". Always "people usually get £X–£Y" / "typically".
//   - Never "passive income", "easy money", "guaranteed", "free money".
//   - Anything with a legal age floor carries an `ageNote`.
//   - Nothing that is (or rhymes with) gambling, crypto, trading, MLM,
//     get-paid-to-click, or "investment opportunities".
//
// English is the source of truth; every string is localized at render via
// translateUiString() (these are dynamic content strings, not the fixed UI
// chrome — that lives in constants/i18n/strings.ts).

export const GET_MONEY_SECTIONS = ['sell', 'student', 'hustle'] as const;
export type GetMoneySection = (typeof GET_MONEY_SECTIONS)[number];

/** How much of your life it costs. Deliberately three coarse buckets. */
export const EFFORT_LEVELS = ['low', 'medium', 'high'] as const;
export type EffortLevel = (typeof EFFORT_LEVELS)[number];

/**
 * Affinity tags. These are matched against the user's own categorized
 * transactions so the "sell" list leads with the stuff they plausibly own.
 * Purely a client-side ordering hint — never a claim about the user.
 */
export const GET_MONEY_TAGS = [
    'fashion',
    'tech',
    'gaming',
    'books',
    'home',
    'music',
    'pets',
    'transport',
    'food',
    'student',
] as const;
export type GetMoneyTag = (typeof GET_MONEY_TAGS)[number];

/** Wildcard region — the idea works (in some form) anywhere. */
export const REGION_ANY = '*';

export interface GetMoneyBand {
    min: number;
    max: number;
    /** ISO 4217. Bands are written in the region's own currency and never converted. */
    currency: string;
    /** 'week' = ongoing, 'one_off' = a single sale/claim. */
    cadence: 'week' | 'one_off';
}

export interface GetMoneyIdea {
    /** Stable, analytics-safe id. NEVER renamed — it ships in get_money_idea_tapped. */
    id: string;
    section: GetMoneySection;
    /** ISO 3166-1 alpha-2 codes, or [REGION_ANY]. UK-first; add regions by adding entries. */
    regions: string[];
    /** English source. Localized at render. */
    title: string;
    /** One or two honest sentences. */
    blurb: string;
    /** The single next physical action. Must be doable today, for free. */
    firstStep: string;
    effort?: EffortLevel;
    /** Realistic range people actually report. Content, not a promise. */
    band?: GetMoneyBand;
    /** Ordering hints only (see GetMoneyTag). */
    tags?: GetMoneyTag[];
    /** Legal/age caveat. Rendered as a distinct warning row when present. */
    ageNote?: string;
    /**
     * UK student-visa caveat. Rendered as a distinct warning row when present.
     * COMPLIANCE, not tone (docs/STUDENT_RESEARCH_AND_STRATEGY_2026-08-24.md
     * §10): student visas carry "no recourse to public funds" and a term-time
     * work cap, and self-employment is not permitted at all — advice that is
     * helpful for a domestic student can be a visa breach for an international
     * one. The copy self-selects ("On a UK student visa? …") because the app
     * cannot tell the two apart. The AI renders OUR copy for these cards
     * (lib/findMoney), so the caveat travels wherever the idea surfaces.
     */
    visaNote?: string;
    /**
     * Reserved. V1 ships ZERO affiliate links — this field exists so the content
     * shape does not have to change when/if that compliance decision is revisited.
     * Nothing reads it. Do not populate it without a positioning sign-off.
     */
    affiliateUrl?: string;
}

/* Shared visa caveats — one string each so translations stay single-sourced. */
const VISA_NOTE_SELF_EMPLOYMENT =
    'On a UK student visa? This usually counts as self-employment, which a student visa does not allow — stick to employed roles inside your visa\'s weekly hours cap.';
const VISA_NOTE_HOURS_CAP =
    'On a UK student visa? Employed work is allowed, but term-time hours are capped (usually 20 a week) — check your visa before adding shifts.';
const VISA_NOTE_PUBLIC_FUNDS =
    'On a UK student visa? Skip this one — council and benefit schemes usually count as "public funds", and claiming them can breach a no-recourse-to-public-funds visa condition. Your university\'s own hardship fund is safe to ask about instead.';

/* ------------------------------------------------------------------ *
 * Section 1 — Sell what you've got
 * ------------------------------------------------------------------ */

const SELL_IDEAS: GetMoneyIdea[] = [
    {
        id: 'sell_clothes_resale_uk',
        section: 'sell',
        regions: ['GB'],
        title: 'Clothes you have not worn in a year',
        blurb: 'Vinted and Depop are where most people in the UK shift clothes. Vinted takes no seller fee, so it is the usual first stop; Depop suits anything vintage or streetwear.',
        firstStep: 'Pull out five things you have not worn since last summer and photograph them on a plain wall in daylight.',
        effort: 'low',
        band: { min: 20, max: 120, currency: 'GBP', cadence: 'one_off' },
        tags: ['fashion'],
    },
    {
        id: 'sell_tech_uk',
        section: 'sell',
        regions: ['GB'],
        title: 'Old phones, consoles and laptops',
        blurb: 'CeX and music Magpie buy tech outright at a fixed price — less than eBay, but you get paid this week instead of arguing with a buyer. eBay pays more if you can wait.',
        firstStep: 'Find the model number on the back or in Settings, then check what the buy-back price is before you commit to selling anywhere.',
        effort: 'low',
        band: { min: 30, max: 250, currency: 'GBP', cadence: 'one_off' },
        tags: ['tech', 'gaming'],
    },
    {
        id: 'sell_games_uk',
        section: 'sell',
        regions: ['GB'],
        title: 'Games and discs you have finished',
        blurb: 'Physical games hold value badly after the first year, so the ones sitting in a drawer are worth more today than next Christmas.',
        firstStep: 'Stack up everything you have finished and will not replay, and price the three most recent ones first.',
        effort: 'low',
        band: { min: 10, max: 80, currency: 'GBP', cadence: 'one_off' },
        tags: ['gaming', 'tech'],
    },
    {
        id: 'sell_textbooks_uk',
        section: 'sell',
        regions: ['GB'],
        title: 'Textbooks and course books',
        blurb: 'World of Books and Ziffit scan the barcode and quote instantly. Course-specific textbooks usually do better sold directly to the year below you.',
        firstStep: 'Scan the barcodes of last year\'s modules — it takes about a minute a book and costs nothing to check.',
        effort: 'low',
        band: { min: 10, max: 60, currency: 'GBP', cadence: 'one_off' },
        tags: ['books', 'student'],
    },
    {
        id: 'sell_furniture_local_uk',
        section: 'sell',
        regions: ['GB'],
        title: 'Furniture and bulky stuff, locally',
        blurb: 'Facebook Marketplace and Gumtree work for anything too big to post. Collection-only means no packing and no postage eating the price.',
        firstStep: 'List one bulky item as collection-only, cash on collection, and meet buyers somewhere public.',
        effort: 'medium',
        band: { min: 20, max: 150, currency: 'GBP', cadence: 'one_off' },
        tags: ['home'],
        ageNote: 'Meeting strangers to hand over items — bring someone with you, and if you are under 18 get an adult to handle the handover.',
    },
    {
        id: 'sell_instruments_uk',
        section: 'sell',
        regions: ['GB'],
        title: 'The instrument you stopped playing',
        blurb: 'Guitars, keyboards and DJ gear hold their value far better than most electronics, and there is a steady second-hand market for them.',
        firstStep: 'Search the same model second-hand to see what it actually sells for, not what it cost new.',
        effort: 'medium',
        band: { min: 40, max: 300, currency: 'GBP', cadence: 'one_off' },
        tags: ['music'],
    },
    // ── Region-agnostic fallbacks ───────────────────────────────────────────
    {
        id: 'sell_clothes_generic',
        section: 'sell',
        regions: [REGION_ANY],
        title: 'Clothes you have not worn in a year',
        blurb: 'Almost everywhere has one dominant second-hand clothes app. Whichever it is where you live, the same rule holds: plain background, daylight, honest description.',
        firstStep: 'Pull out five things you have not worn since last summer and photograph them against a plain wall.',
        effort: 'low',
        tags: ['fashion'],
    },
    {
        id: 'sell_tech_generic',
        section: 'sell',
        regions: [REGION_ANY],
        title: 'Old phones, consoles and laptops',
        blurb: 'Trade-in programmes pay less than a private sale but pay immediately. Worth comparing both before you decide which you would rather have.',
        firstStep: 'Find the model number, then compare one trade-in quote against one recent private listing.',
        effort: 'low',
        tags: ['tech', 'gaming'],
    },
    {
        id: 'sell_books_generic',
        section: 'sell',
        regions: [REGION_ANY],
        title: 'Textbooks and course books',
        blurb: 'Course books lose value the moment the reading list changes, so the year below you is usually a better buyer than any website.',
        firstStep: 'Post last year\'s module books in your course group chat before you list them anywhere else.',
        effort: 'low',
        tags: ['books', 'student'],
    },
];

/* ------------------------------------------------------------------ *
 * Section 2 — Student & young-person money
 * ------------------------------------------------------------------ */

const STUDENT_IDEAS: GetMoneyIdea[] = [
    {
        id: 'student_discount_cards_uk',
        section: 'student',
        regions: ['GB'],
        title: 'Student discount, properly set up',
        blurb: 'UNiDAYS and Student Beans are free and cover most high-street and online brands. TOTUM costs money — only worth it if you can name the specific discounts you would use.',
        firstStep: 'Register with your university email on the free ones first, before paying for anything.',
        effort: 'low',
        tags: ['student', 'fashion'],
    },
    {
        id: 'railcard_16_25_uk',
        section: 'student',
        regions: ['GB'],
        title: '16-25 and 26-30 Railcards',
        blurb: 'A third off most rail fares for a year. It pays for itself in roughly three or four longer journeys, so it is worth it if you travel home by train — and not worth it if you do not.',
        firstStep: 'Add up what you spent on trains in the last three months and see whether a third of it beats the card price.',
        effort: 'low',
        tags: ['transport', 'student'],
    },
    {
        id: 'university_hardship_fund_uk',
        section: 'student',
        regions: ['GB'],
        title: 'University hardship funds',
        blurb: 'Most UK universities hold a hardship or support fund, and much of it goes unclaimed every year because people assume they will not qualify. It is usually a grant, not a loan.',
        firstStep: 'Search your university name plus "hardship fund" and read who is eligible before deciding you are not.',
        effort: 'medium',
        tags: ['student'],
    },
    // Peer-taught tactics from the 2026-08-24 student research (§9.2, optional
    // list): the dense, practised knowledge students teach each other in
    // threads and nobody official surfaces. Framed as normal practice, not
    // last resorts — the shame framing is what stops people using them.
    {
        id: 'olio_surplus_food_uk',
        section: 'student',
        regions: ['GB'],
        title: 'Free surplus supermarket food',
        blurb: 'Supermarkets hand unsold food to sharing apps like Olio and Too Good To Go instead of binning it. Students on tight weeks use them routinely — it is normal, not a last resort.',
        firstStep: 'Download Olio and check what is listed within a mile of you tonight.',
        effort: 'low',
        tags: ['food', 'student'],
    },
    {
        id: 'gp_food_bank_referral_uk',
        section: 'student',
        regions: ['GB'],
        title: 'Food-bank referral through your GP',
        blurb: 'A GP practice\'s social prescriber can refer you to a food bank — it is not means-tested, and most students have never heard that. If food money is the thing that keeps failing, this route exists for exactly that.',
        firstStep: 'Ring your GP practice and ask to speak to the social prescriber — say money for food keeps running out.',
        effort: 'medium',
        tags: ['food', 'student'],
    },
    {
        id: 'laptop_loan_scheme_uk',
        section: 'student',
        regions: ['GB'],
        title: 'Laptop and tech loan schemes',
        blurb: 'Most universities lend laptops free from the library, for the day or the whole term — worth exhausting long before a laptop ever goes on credit or BNPL.',
        firstStep: 'Search your university name plus "laptop loan", or just ask at the library desk.',
        effort: 'low',
        tags: ['tech', 'student'],
    },
    {
        id: 'council_support_uk',
        section: 'student',
        regions: ['GB'],
        title: 'Council and local support schemes',
        blurb: 'Councils run local welfare and household support schemes, and there are grant-search tools that check what you might be entitled to. This is money that already exists for you, not a scheme.',
        firstStep: 'Search your council name plus "household support fund", and try a free grant checker like Turn2us.',
        effort: 'medium',
        tags: ['student'],
        visaNote: VISA_NOTE_PUBLIC_FUNDS,
    },
    {
        id: 'bursaries_scholarships_uk',
        section: 'student',
        regions: ['GB'],
        title: 'Bursaries you were never told about',
        blurb: 'Separate from your loan, and often tied to something specific — your course, your school, where you grew up, a parent\'s trade. Small ones get very few applicants.',
        firstStep: 'Ask your student services office directly what you are eligible for. They know, and they rarely volunteer it.',
        effort: 'medium',
        tags: ['student'],
    },
    {
        id: 'bank_switch_uk',
        section: 'student',
        regions: ['GB'],
        title: 'Bank switching offers',
        blurb: 'Banks sometimes pay a one-off amount to move your current account across. Real money, but read the conditions: they usually require direct debits and a minimum time before you can move again. This is not something to do repeatedly, and it is not a strategy.',
        firstStep: 'Only consider it if you already have a current account you are unhappy with — check the full terms before switching anything.',
        effort: 'medium',
        band: { min: 50, max: 175, currency: 'GBP', cadence: 'one_off' },
        ageNote: 'You normally need to be 18 or over to open a current account in your own name.',
    },
    // ── Region-agnostic fallbacks ───────────────────────────────────────────
    {
        id: 'student_discount_generic',
        section: 'student',
        regions: [REGION_ANY],
        title: 'Student discount, properly set up',
        blurb: 'Most countries have at least one free student verification service that unlocks discounts online and in shops. Start with the free ones.',
        firstStep: 'Register with your student email on whichever free student discount service covers your country.',
        effort: 'low',
        tags: ['student'],
    },
    {
        id: 'student_hardship_generic',
        section: 'student',
        regions: [REGION_ANY],
        title: 'Hardship funds and bursaries',
        blurb: 'Almost every institution holds support money that goes unclaimed because students assume they will not qualify. It is usually a grant, not a loan.',
        firstStep: 'Ask your student services office directly what support you are eligible for.',
        effort: 'medium',
        tags: ['student'],
    },
    {
        id: 'student_transport_generic',
        section: 'student',
        regions: [REGION_ANY],
        title: 'Student travel passes',
        blurb: 'Discounted transport is usually the single biggest recurring saving available to students — but only if you actually travel enough to clear the cost.',
        firstStep: 'Add up your last three months of travel and compare it against the pass price before buying.',
        effort: 'low',
        tags: ['transport', 'student'],
    },
];

/* ------------------------------------------------------------------ *
 * Section 3 — Side hustle starters
 *
 * Honest register: a mate who has actually done it. Effort labels are the
 * point — the low-money/low-effort ones are listed as exactly that.
 * ------------------------------------------------------------------ */

const HUSTLE_IDEAS: GetMoneyIdea[] = [
    {
        id: 'hustle_tutoring',
        section: 'hustle',
        regions: [REGION_ANY],
        title: 'Tutoring a subject you are good at',
        blurb: 'The best paid thing on this list per hour, and you already have the qualification: being two years ahead of the person you are teaching. GCSE and A-level maths and sciences get asked for most.',
        firstStep: 'Tell your own school or college you are available, and post once in a local parents\' group.',
        effort: 'medium',
        band: { min: 15, max: 60, currency: 'GBP', cadence: 'week' },
        tags: ['student'],
        visaNote: VISA_NOTE_SELF_EMPLOYMENT,
    },
    {
        id: 'hustle_dog_walking',
        section: 'hustle',
        regions: [REGION_ANY],
        title: 'Dog walking and pet sitting',
        blurb: 'Steady and genuinely pleasant, but weather-dependent and it ties up the same slot every day. Apps like Rover exist; a neighbour who already trusts you is faster and pays the same.',
        firstStep: 'Ask two neighbours who own dogs whether they ever need a midday walk covered.',
        effort: 'medium',
        band: { min: 20, max: 80, currency: 'GBP', cadence: 'week' },
        tags: ['pets'],
        visaNote: VISA_NOTE_SELF_EMPLOYMENT,
    },
    {
        id: 'hustle_babysitting',
        section: 'hustle',
        regions: [REGION_ANY],
        title: 'Babysitting',
        blurb: 'Almost entirely word of mouth, and one reliable family will refer you to three more. Evenings only, which is either perfect or useless depending on your week.',
        firstStep: 'Tell family friends you are available on weekday evenings — that is genuinely how most of it starts.',
        effort: 'medium',
        band: { min: 20, max: 90, currency: 'GBP', cadence: 'week' },
        ageNote: 'There is no legal minimum age to babysit in the UK, but the parents stay legally responsible, so most only hire 16+.',
        visaNote: VISA_NOTE_SELF_EMPLOYMENT,
    },
    {
        id: 'hustle_reselling',
        section: 'hustle',
        regions: [REGION_ANY],
        title: 'Reselling — buying to sell on',
        blurb: 'Charity shops, car boots, clearance rails. Be straight with yourself about this one: you spend real money up front, plenty of items do not sell, and the good weeks average out with the bad. It works, but it is a job, not a trick.',
        firstStep: 'Set a hard limit of about £20 for your first run and treat that as the cost of learning what sells.',
        effort: 'high',
        band: { min: 0, max: 70, currency: 'GBP', cadence: 'week' },
        tags: ['fashion', 'home'],
        visaNote: VISA_NOTE_SELF_EMPLOYMENT,
    },
    {
        id: 'hustle_delivery',
        section: 'hustle',
        regions: [REGION_ANY],
        title: 'Food and parcel delivery',
        blurb: 'Flexible hours, which is the whole appeal. Just count the real costs before you judge the pay: fuel or bike upkeep, phone battery, and your own time between orders.',
        firstStep: 'Check the minimum age and vehicle requirements for your area before signing up to anything.',
        effort: 'high',
        band: { min: 30, max: 150, currency: 'GBP', cadence: 'week' },
        tags: ['transport', 'food'],
        ageNote: 'Most delivery platforms require you to be 18 or over, and you are usually self-employed — which means you handle your own tax.',
        visaNote: VISA_NOTE_SELF_EMPLOYMENT,
    },
    {
        id: 'hustle_local_jobs',
        section: 'hustle',
        regions: [REGION_ANY],
        title: 'Odd jobs on your own street',
        blurb: 'Car washing, garden clearing, moving help, hauling stuff to the tip. Unglamorous, immediate, and the least competitive thing on this list because nobody posts about it.',
        firstStep: 'Offer one specific job to three neighbours this week rather than advertising broadly.',
        effort: 'medium',
        band: { min: 15, max: 70, currency: 'GBP', cadence: 'week' },
        tags: ['home'],
        visaNote: VISA_NOTE_SELF_EMPLOYMENT,
    },
    {
        id: 'hustle_shifts',
        section: 'hustle',
        regions: [REGION_ANY],
        title: 'Casual and seasonal shifts',
        blurb: 'Hospitality, retail, stewarding, warehouse peaks. The boring answer, but it is the one where the hourly rate is agreed up front instead of being a maybe.',
        firstStep: 'Ask three local places directly whether they need weekend cover — in person still beats an online form.',
        effort: 'high',
        band: { min: 40, max: 200, currency: 'GBP', cadence: 'week' },
        ageNote: 'Under-18s can work, but there are legal limits on hours and on late or overnight shifts.',
        visaNote: VISA_NOTE_HOURS_CAP,
    },
];

export const GET_MONEY_IDEAS: GetMoneyIdea[] = [
    ...SELL_IDEAS,
    ...STUDENT_IDEAS,
    ...HUSTLE_IDEAS,
];

/** Section chrome. English source; localized at render. */
export const GET_MONEY_SECTION_META: Record<
    GetMoneySection,
    { title: string; subtitle: string; emoji: string }
> = {
    sell: {
        emoji: '📦',
        title: 'Sell what you\'ve got',
        subtitle: 'The fastest money in here, because you already own it.',
    },
    student: {
        emoji: '🎓',
        title: 'Student & young-person money',
        subtitle: 'Discounts, grants and support you might already be entitled to.',
    },
    hustle: {
        emoji: '⚡',
        title: 'Side hustle starters',
        subtitle: 'Honest about the effort. No passive income, no shortcuts.',
    },
};

// The disclaimer and the effort-chip labels are fixed UI chrome, so they live in
// constants/i18n/strings.ts (get_money_disclaimer, get_money_effort_*) and are
// read with t() — NOT here. Only content strings belong in this file.

/** Sort weight so "low effort" leads within an equal-affinity group. */
export const EFFORT_WEIGHT: Record<EffortLevel, number> = {
    low: 0,
    medium: 1,
    high: 2,
};
