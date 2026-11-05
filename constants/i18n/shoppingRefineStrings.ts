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
  'Can I afford {item}?',
  'Can I afford {item} for {amount}?',
];

export const SHOPPING_REFINE_TRANSLATIONS: Partial<Record<LanguageCode, Record<string, string>>> = {
  ar: {
    'Can I afford {item}?': 'هل أستطيع شراء {item}؟',
    'Can I afford {item} for {amount}?': 'هل أستطيع شراء {item} بسعر {amount}؟',
  },
  de: {
    'Can I afford {item}?': 'Kann ich mir {item} leisten?',
    'Can I afford {item} for {amount}?': 'Kann ich mir {item} für {amount} leisten?',
  },
  fr: {
    'Can I afford {item}?': 'Puis-je m’offrir {item} ?',
    'Can I afford {item} for {amount}?': 'Puis-je m’offrir {item} pour {amount} ?',
  },
  es: {
    'Can I afford {item}?': '¿Puedo permitirme {item}?',
    'Can I afford {item} for {amount}?': '¿Puedo permitirme {item} por {amount}?',
  },
  it: {
    'Can I afford {item}?': 'Posso permettermi {item}?',
    'Can I afford {item} for {amount}?': 'Posso permettermi {item} per {amount}?',
  },
  nl: {
    'Can I afford {item}?': 'Kan ik {item} betalen?',
    'Can I afford {item} for {amount}?': 'Kan ik {item} voor {amount} betalen?',
  },
  tr: {
    'Can I afford {item}?': '{item} almaya gücüm yeter mi?',
    'Can I afford {item} for {amount}?': '{amount} karşılığında {item} almaya gücüm yeter mi?',
  },
};
