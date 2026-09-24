/**
 * Sanity guard for constants/i18n/giveawayStrings.ts (back-to-school MacBook
 * Neo giveaway, 2026-09-02).
 *
 * Asserts every locale has the full key set (hardcoded count, so a dropped
 * key fails loudly instead of silently falling back to English) and that
 * every interpolation/format token present in the English source survives
 * into each translation verbatim.
 */

import { getAutoTranslations } from '../constants/i18n/autoStrings';
import { GIVEAWAY_TRANSLATIONS } from '../constants/i18n/giveawayStrings';
import { SUPPORTED_LANGUAGE_CODES } from '../constants/i18n/languages';

const LANGS = SUPPORTED_LANGUAGE_CODES.filter((code) => code !== 'en');

const ENGLISH_KEYS = [
    "Back to school",
    "You're in the MacBook Neo giveaway",
    "Pick the colour you'd want. Every day you log a spend is a ticket.",
    "Silver",
    "Blush",
    "Citrus",
    "16+. By entering you accept the giveaway terms.",
    "Choose a colour",
    "Enter with {colour}",
    "You're in — {n} points",
    "MacBook Neo giveaway",
    "Pick your colour to enter",
    "Pick colour",
    "points",
    "{rank} of {n}",
    "Today's ticket earned ✓",
    "Log a spend today for +1",
    "Invite friends · +{n} each",
    "{n} days left",
    "Starts 5th September",
    "Ends 1st October at 12am UK time",
    "Entries closed",
    "The draw happens soon. We'll message the winner in the app.",
    "Daily tickets start 5th September",
    "Giveaway terms",
    "Full terms and privacy policy",
    "Open to Stash AI users in the UK aged 16 or over. Entrants aged 16–17 need a parent or guardian's consent to claim the prize.",
    "Runs from 5 September 2026 until 12am UK time on 1 October 2026. Entry and points close when the window closes.",
    "Prize: one MacBook Neo in the colour you picked, subject to availability. No cash alternative.",
    "Winner: a random draw where every point is one ticket. The draw seed is published so the result can be checked by anyone.",
    "Points: +2 for entering, +1 per day you log a spend, one-time setup quests, streak bonuses, and +1 for each of a referred friend's first 5 logged days, capped at 50.",
    "One entry per person and one prize per household. Duplicate, automated or fake accounts and their referral points are removed from the draw without notice.",
    "The winner is contacted in the app and by email, must confirm identity and age, and has 14 days to respond before a new winner is drawn.",
    "Promoter: STASH AI LTD, company 17428170. Not sponsored, endorsed or administered by Apple.",
    "+1 every day you log a spend",
    "+2 for entering",
    "+1 for each of a friend's first 5 days",
    "Daily",
    "Enter the giveaway",
    "Entry",
    "Every point is a ticket in the draw. Winner picked at random when it closes.",
    "Exclude",
    "Exclude this entry?",
    "Excluded",
    "Giveaway review",
    "Invite a friend — +{n} points",
    "No entries yet — be the first.",
    "Pick your colour",
    "Queue clear — nothing here.",
    "Save colour",
    "The giveaway isn't running right now.",
    "They are silently dropped from the leaderboard and the draw. Their own points stay visible to them.",
    "You earn a point for each of their first 5 days logging.",
    "Your pick:",
    "age",
    "devices",
    "friends",
    "joined",
    "shared IP",
    "shared device",
    "via",
    "{k} friends credited",
    "I'm in the Stash AI back-to-school giveaway — a MacBook Neo, and every day you log a spend is a ticket. Join with my link and we both get 14 days of Pro, free. 🎒",
    "Join the Stash AI MacBook Neo giveaway",
    "The giveaway is open to ages {n}+.",
    "Entries have closed.",
    "You're in",
    "Win a MacBook Neo.",
    "Every day you log a spend is a ticket in the draw. Pick the colour you'd want.",
    "One winner. Drawn when it closes.",
    "Enter with {c}",
    "Pick a colour to enter",
    "{n}+. By entering you accept the giveaway terms.",
    "the moment you enter",
    "every day you log a spend",
    "for each of a friend's first 5 days",
    "Every point is a ticket. The winner is drawn at random when it closes.",
    "Your tickets",
    "Today's ticket is waiting",
    "Log one spend for +1",
    "+{n}",
    "{n} in the draw",
    "{n} points behind {rank}",
    "Keep logging to climb.",
    "MacBook Neo",
    "Setup quests",
    "One-time boosts. Done ones stay done.",
    "Import a statement or link a bank",
    "Set a monthly budget",
    "Create a goal with a target date",
    "{k} of {n} done",
    "{n}-day streak",
    "+{b} bonus at day {m}",
    "Quests",
    "MacBook draw closed",
    "Round two: {prize}",
    "a second prize",
    "Every day you log until {date} is a ticket in the second draw.",
    "Every day you log is a ticket in the second draw.",
    "{n} tickets so far",
    "for each setup quest",
    "Bonus points at 7, 14 and 30-day streaks",
];

// The giveaway renders these too, but they are app-wide words or shared with
// the Summer Challenge and split bills, so their translation lives in the
// generic tables, never in this module
// (__tests__/i18nFeatureModuleGenericKeys.test.ts).
const SHARED_KEYS = [
    "Indigo", "Maybe later", "Something went wrong", "Log a spend", "Turn on notifications",
    "How it works", "Leaderboard", "pts", "Review failed", "you", "See all",
];

// Exact count so a silently dropped/duplicated key fails loudly.
const EXPECTED_KEY_COUNT = 102;

// Tokens that must survive verbatim into every translation whenever the
// English source string contains them.
const TOKEN_PATTERN = /\{n\}|\{k\}|\{rank\}|\{colour\}|\{c\}/g;

describe('giveaway translations', () => {
    it('has the expected number of English source keys', () => {
        expect(ENGLISH_KEYS.length).toBe(EXPECTED_KEY_COUNT);
        // No accidental duplicates in the source list itself.
        expect(new Set(ENGLISH_KEYS).size).toBe(EXPECTED_KEY_COUNT);
    });

    it('covers every non-English language with the exact same key set', () => {
        for (const code of LANGS) {
            const table = GIVEAWAY_TRANSLATIONS[code] ?? {};
            const keys = Object.keys(table);
            expect(keys.length).toBe(EXPECTED_KEY_COUNT);
            expect(new Set(keys)).toEqual(new Set(ENGLISH_KEYS));
        }
    });

    it('translates the shared strings through the generic tables', () => {
        for (const code of LANGS) {
            const table = getAutoTranslations(code);
            for (const src of SHARED_KEYS) {
                expect({ code, src, inModule: src in (GIVEAWAY_TRANSLATIONS[code] ?? {}) }).toEqual({ code, src, inModule: false });
                expect(table[src]?.trim()).toBeTruthy();
            }
        }
    });

    it('preserves every {n}/{k}/{rank}/{colour} token verbatim in translation', () => {
        for (const code of LANGS) {
            const table = GIVEAWAY_TRANSLATIONS[code] ?? {};
            for (const src of ENGLISH_KEYS) {
                const srcTokens = (src.match(TOKEN_PATTERN) ?? []).sort();
                if (srcTokens.length === 0) continue;
                const translated = table[src];
                expect(translated).toBeDefined();
                const translatedTokens = (translated.match(TOKEN_PATTERN) ?? []).sort();
                expect(translatedTokens).toEqual(srcTokens);
            }
        }
    });

    it('keeps "MacBook Neo" and "Stash AI" untranslated everywhere they appear', () => {
        for (const code of LANGS) {
            const table = GIVEAWAY_TRANSLATIONS[code] ?? {};
            for (const src of ENGLISH_KEYS) {
                const translated = table[src];
                if (!translated) continue;
                if (src.includes('MacBook Neo')) expect(translated).toContain('MacBook Neo');
                if (src.includes('Stash AI')) expect(translated).toContain('Stash AI');
            }
        }
    });
});
