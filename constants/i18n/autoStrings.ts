// Source(English)-keyed translation tables for the global auto-translator.
//
// Built by reverse-mapping the curated key→value dictionary (strings.ts) into
// englishText→translation, then merging the bulk extracted translations
// (bulkStrings.ts) on top. The result is consumed by lib/i18n/translationStore.ts
// + lib/i18n/patchText.ts, which translate any <Text> whose string content
// exactly matches an English source here. Dynamic data (names, amounts, numbers)
// is never a key, so it always passes through untranslated.

import { LANGUAGES, type LanguageCode } from './languages';
import { EN_STRINGS, STRINGS } from './strings';
import { BULK_TRANSLATIONS } from './bulkStrings';
import { SUPPLEMENTAL_TRANSLATIONS } from './supplementalStrings';
import { DIALOG_TRANSLATIONS } from './dialogStrings';
import { NET_WORTH_INSIGHT_STRINGS } from './netWorthInsightStrings';

function buildAutoTranslations(): Record<LanguageCode, Record<string, string>> {
    const out = {} as Record<LanguageCode, Record<string, string>>;
    const enKeys = Object.keys(EN_STRINGS) as (keyof typeof EN_STRINGS)[];

    for (const { code } of LANGUAGES) {
        if (code === 'en') {
            out[code] = {};
            continue;
        }
        const table: Record<string, string> = {};

        // 1. Curated dictionary, reverse-mapped from key→value to source→value.
        const curated = STRINGS[code] || {};
        for (const key of enKeys) {
            const src = EN_STRINGS[key];
            const translated = curated[key];
            if (src && translated) table[src] = translated;
        }

        // 2. Bulk extracted translations (extend / override curated).
        const bulk = BULK_TRANSLATIONS[code];
        if (bulk) Object.assign(table, bulk);

        // 3. Supplemental gap-fill translations (highest priority — win on conflict).
        // Budget categories, home-screen safe-to-spend/daily-budget labels, and the
        // interpolation fragments + UI strings the bulk extraction missed.
        const supp = SUPPLEMENTAL_TRANSLATIONS[code];
        if (supp) Object.assign(table, supp);

        // 4. Hand-maintained Net Worth hub copy.
        const netWorth = NET_WORTH_INSIGHT_STRINGS[code];
        if (netWorth) Object.assign(table, netWorth);

        // 5. Dialog & placeholder translations (Alert titles/messages/buttons +
        // TextInput placeholders) — same exact-match lookup, translated at the
        // Alert call site / placeholder prop instead of <Text>.
        const dialog = DIALOG_TRANSLATIONS[code];
        if (dialog) Object.assign(table, dialog);

        out[code] = table;
    }

    return out;
}

export const AUTO_TRANSLATIONS: Record<LanguageCode, Record<string, string>> = buildAutoTranslations();
