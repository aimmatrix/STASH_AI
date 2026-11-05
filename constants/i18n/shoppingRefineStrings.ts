// constants/i18n/shoppingRefineStrings.ts
//
// The editable request the "Refine search" action drops into the Atlas composer
// (app/assistant/[id].tsx → lib/shoppingIntent.ts refineTemplateFor). Source-keyed
// templates: the caller translates the English template, THEN fills the tokens
// (template literals never translate). ONLY new sources; each is declared once.
// Every language is informal where it matters; Arabic is singular.

import type { LanguageCode } from './languages';

/** Every source this module adds — the wiring test asserts each resolves in every language. */
export const SHOPPING_REFINE_UI_STRINGS: readonly string[] = [
  'Find {item}',
  'Find {item} under {amount}',
  'Find {item} up to {amount}',
  'Find {item} between {min} and {max}',
];

export const SHOPPING_REFINE_TRANSLATIONS: Partial<Record<LanguageCode, Record<string, string>>> = {
  ar: {
    'Find {item}': 'ابحث لي عن {item}',
    'Find {item} under {amount}': 'ابحث لي عن {item} بأقل من {amount}',
    'Find {item} up to {amount}': 'ابحث لي عن {item} حتى {amount}',
    'Find {item} between {min} and {max}': 'ابحث لي عن {item} بين {min} و{max}',
  },
  de: {
    'Find {item}': 'Finde {item}',
    'Find {item} under {amount}': 'Finde {item} unter {amount}',
    'Find {item} up to {amount}': 'Finde {item} bis {amount}',
    'Find {item} between {min} and {max}': 'Finde {item} zwischen {min} und {max}',
  },
  fr: {
    'Find {item}': 'Trouve {item}',
    'Find {item} under {amount}': 'Trouve {item} à moins de {amount}',
    'Find {item} up to {amount}': 'Trouve {item} jusqu’à {amount}',
    'Find {item} between {min} and {max}': 'Trouve {item} entre {min} et {max}',
  },
  es: {
    'Find {item}': 'Busca {item}',
    'Find {item} under {amount}': 'Busca {item} por menos de {amount}',
    'Find {item} up to {amount}': 'Busca {item} hasta {amount}',
    'Find {item} between {min} and {max}': 'Busca {item} entre {min} y {max}',
  },
  it: {
    'Find {item}': 'Trova {item}',
    'Find {item} under {amount}': 'Trova {item} sotto {amount}',
    'Find {item} up to {amount}': 'Trova {item} fino a {amount}',
    'Find {item} between {min} and {max}': 'Trova {item} tra {min} e {max}',
  },
  nl: {
    'Find {item}': 'Zoek {item}',
    'Find {item} under {amount}': 'Zoek {item} onder {amount}',
    'Find {item} up to {amount}': 'Zoek {item} tot {amount}',
    'Find {item} between {min} and {max}': 'Zoek {item} tussen {min} en {max}',
  },
  tr: {
    'Find {item}': '{item} bul',
    'Find {item} under {amount}': '{amount} altında {item} bul',
    'Find {item} up to {amount}': '{amount} bütçeye kadar {item} bul',
    'Find {item} between {min} and {max}': '{min} ile {max} arasında {item} bul',
  },
};
