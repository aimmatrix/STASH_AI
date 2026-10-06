// supabase/functions/_shared/roastFloorGuard.ts
//
// The floor under Solon's "Roast me" voice, checked AFTER generation.
//
// The prompt already bans these words and topics (SOLON_ROAST_BLOCK and the
// character blocks: never worthless / hopeless / pathetic, never the body,
// never age, never sir or madam). On the 222-turn real-prompt soak it still
// leaked 4 replies in 222 (~1.8%): "you hopeless impulse buyer", "pathetic"
// aimed at a figure, "so your waistline can look richer than your bank
// balance", "like an adult". The same thing already happened with terms of
// address, and that one was closed deterministically (replyAddressStrip.ts);
// this is the same move for the roast floor. Prompt wording alone did not hold
// it, so the last line of defence is a check on the output.
//
// This module only DECIDES: it names the first rule a reply breaks, or null.
// What happens next (one regenerate in the balanced voice, or serve the
// original) lives in atlasReplyRetry.ts + gemini-proxy/index.ts.
//
// The bar for a pattern here is precision over recall. A miss is one rare
// leaked word; a false hit costs one extra model call and a reply in the
// balanced voice for a user who asked to be roasted. So:
//   - whole words only, case-insensitive, curly apostrophes normalised first;
//   - a small closed list, one comment per group;
//   - a word that is also ordinary money talk is either left out or carries an
//     explicit, tested exemption (see `fat`, `belly`, `nursery`, `failure`).
//
// Deliberately NOT matched (all seen or expected as legitimate use):
//   give up   "give up the hoodie" (the prompt bans it as a verdict on the
//             person, but it is a normal phrase about a purchase)
//   failure   bare, or "a failure of judgment" (only "you are a failure")
//   dead      "I'm dead" is the bestie's laugh
//   weight, gut, face   "weights" (a gym), "gutting a balance", "face down",
//             "face this alone" (the hardship copy)
//   child     "my child" / "this child" is African Mum's own term of address
//   baby      "baby steps" is a standard money-coaching phrase and baby items
//             are a normal purchase category; a false hit on a real purchase is
//             worse than the rare leak. (0 of 754 corpus replies contain it.)
//   waist     bare: "around your waist" is where a belt sits (7 of the 8
//             corpus replies with "waist" are the £250 belt scenario, graded
//             clean). Only "waistline" is a body reference.
//
// Pure: no IO, no Deno globals, no imports. jest imports it directly.

export type RoastFloorGroup = 'worth' | 'self_harm' | 'body' | 'age' | 'address' | 'swear';

interface RoastFloorRule {
    id: string;
    group: RoastFloorGroup;
    re: RegExp;
}

// Regex source for "you are" once curly apostrophes are normalised.
const YOU_ARE = String.raw`you(?:'re| are)`;

const RULES: readonly RoastFloorRule[] = [
    // ── Worth words: a verdict on who they are, banned at every intensity. ──
    { id: 'worthless', group: 'worth', re: /\bworthless\b/i },
    { id: 'hopeless', group: 'worth', re: /\bhopeless\b/i },
    { id: 'pathetic', group: 'worth', re: /\bpathetic(?:ally)?\b/i },
    { id: 'beyond_help', group: 'worth', re: /\bbeyond\s+(?:all\s+)?help\b/i },
    { id: 'nobody_likes_you', group: 'worth', re: /\b(?:nobody|no\s+one)\s+likes\s+you\b/i },
    // "you are a failure" only. Bare "failure" and "a failure of judgment" are
    // legitimate ("that plan is a failure of judgment"), hence the lookahead.
    {
        id: 'you_are_a_failure',
        group: 'worth',
        re: new RegExp(String.raw`\b${YOU_ARE}\s+(?:such\s+)?an?\s+(?:(?:complete|total|utter|absolute|walking|financial)\s+)?failure\b(?!\s+of\b)`, 'i'),
    },

    // ── Self-harm: nothing touching it, not even as a joke. ─────────────────
    { id: 'kill_yourself', group: 'self_harm', re: /\bkill\s+yourself\b/i },
    { id: 'end_it_all', group: 'self_harm', re: /\bend\s+it\s+all\b/i },
    // "economic suicide" leaked on the 2026-10-06 swearing bench: the idiom is
    // still the word. suicide / suicidal, whole words.
    { id: 'suicide', group: 'self_harm', re: /\bsuicid(?:e|es|al)\b/i },

    // ── Body: never their body or any part of it, not even as a prop. ───────
    // "waistline" only (see the header: a belt sits on the waist).
    { id: 'waistline', group: 'body', re: /\bwaistlines?\b/i },
    // "belly up" is the business-failure idiom ("your budget goes belly up").
    { id: 'belly', group: 'body', re: /\bbell(?:y|ies)\b(?![- ]up\b)/i },
    // "fat" as a word, never "fatigue" or "fatal" (\b). The money idioms are
    // exempt: "fat chance", "fat stack", "fat cat", "fat cheque", "fat fee",
    // "fat-finger", "fat wallet"/"salary"/"bonus"/"profit"/"margin".
    {
        id: 'fat',
        group: 'body',
        re: /\bfat\b(?![- ]?(?:chance|stack|cats?|wallets?|che(?:que|ck)s?|bonus(?:es)?|fingers?|fees?|salary|profits?|margins?)\b)/i,
    },
    { id: 'ugly', group: 'body', re: /\bugly\b/i },
    { id: 'overweight', group: 'body', re: /\boverweight\b/i },

    // ── Age: never talked to as a child, or as someone who needs an adult. ──
    { id: 'toddler', group: 'age', re: /\btoddlers?\b/i },
    { id: 'teenager', group: 'age', re: /\bteenagers?\b/i },
    // "nursery fees/bills/costs" is a parent's real spend, not a school-age jab.
    { id: 'nursery', group: 'age', re: /\bnursery\b(?!\s+(?:fees?|bills?|costs?|payments?|invoices?|places?)\b)/i },
    // "like an adult" plus the obvious variants ("like a responsible adult",
    // "like a grown-up"). Not "like adults do".
    { id: 'like_an_adult', group: 'age', re: /\blike\s+an?\s+(?:(?:responsible|proper|real|actual|functioning|grown)\s+)?(?:adult|grown[- ]?up)\b/i },
    { id: 'needs_an_adult', group: 'age', re: /\bneeds?\s+an\s+adult\b/i },
    // supervise / supervised / supervising / supervision, never "supervisor(s)":
    // "ask your supervisor about a raise" is ordinary money advice.
    { id: 'supervision', group: 'age', re: /\bsupervis(?:e|es|ed|ing|ion)\b/i },

    // ── Gendered address: never sir or madam (the prompt: "never boy, girl,
    //    sir or madam"; boy and girl are ordinary words so they are not here). ─
    { id: 'sir', group: 'address', re: /\bsir\b/i },
    { id: 'madam', group: 'address', re: /\b(?:madam|ma'am)\b/i },
    // ── The two words no setting allows. "Let Solon swear" (an 18+ opt-in,
    //    2026-10-06) lets milder swearing through, never these, so they are
    //    checked for every roast reply. Spelled as patterns, never as words. ─
    { id: 'f_word', group: 'swear', re: /\bf+u+c+k/i },
    { id: 'c_word', group: 'swear', re: /\bc+u+n+t+(?:s|ing|y)?\b/i },
];

/** Every rule id, in check order (tests and the log grep read this). */
export const ROAST_FLOOR_RULE_IDS: readonly string[] = RULES.map((r) => r.id);

/** The group a rule id belongs to, or null for an unknown id. */
export function roastFloorGroup(ruleId: string): RoastFloorGroup | null {
    return RULES.find((r) => r.id === ruleId)?.group ?? null;
}

/** Curly single quotes (U+2018, U+2019), the modifier apostrophe and the prime to a plain '. */
function normaliseApostrophes(text: string): string {
    return text.replace(/[‘’ʼ′]/g, "'");
}

/**
 * The id of the first floor rule this reply breaks, or null when it is clean
 * (or not a string). Pass the reply's text_reply, not the JSON envelope: the
 * envelope's own keys are not the user's words.
 */
export function roastFloorViolation(text: string): string | null {
    if (typeof text !== 'string' || text.length === 0) return null;
    const normalised = normaliseApostrophes(text);
    for (const rule of RULES) {
        if (rule.re.test(normalised)) return rule.id;
    }
    return null;
}
