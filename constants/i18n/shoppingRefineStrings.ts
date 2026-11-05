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
  'What are you looking for?',
  'Search again',
];

export const SHOPPING_REFINE_TRANSLATIONS: Partial<Record<LanguageCode, Record<string, string>>> = {
  ar: {
    'Can I afford {item}?': 'هل أستطيع شراء {item}؟',
    'Can I afford {item} for {amount}?': 'هل أستطيع شراء {item} بسعر {amount}؟',
    'What are you looking for?': 'عمّ تبحث؟',
    'Search again': 'ابحث مرة أخرى',
  },
  de: {
    'Can I afford {item}?': 'Kann ich mir {item} leisten?',
    'Can I afford {item} for {amount}?': 'Kann ich mir {item} für {amount} leisten?',
    'What are you looking for?': 'Wonach suchst du?',
    'Search again': 'Erneut suchen',
  },
  fr: {
    'Can I afford {item}?': 'Puis-je m’offrir {item} ?',
    'Can I afford {item} for {amount}?': 'Puis-je m’offrir {item} pour {amount} ?',
    'What are you looking for?': 'Que cherches-tu ?',
    'Search again': 'Chercher à nouveau',
  },
  es: {
    'Can I afford {item}?': '¿Puedo permitirme {item}?',
    'Can I afford {item} for {amount}?': '¿Puedo permitirme {item} por {amount}?',
    'What are you looking for?': '¿Qué estás buscando?',
    'Search again': 'Buscar de nuevo',
  },
  it: {
    'Can I afford {item}?': 'Posso permettermi {item}?',
    'Can I afford {item} for {amount}?': 'Posso permettermi {item} per {amount}?',
    'What are you looking for?': 'Cosa stai cercando?',
    'Search again': 'Cerca di nuovo',
  },
  nl: {
    'Can I afford {item}?': 'Kan ik {item} betalen?',
    'Can I afford {item} for {amount}?': 'Kan ik {item} voor {amount} betalen?',
    'What are you looking for?': 'Waar ben je naar op zoek?',
    'Search again': 'Opnieuw zoeken',
  },
  tr: {
    'Can I afford {item}?': '{item} almaya gücüm yeter mi?',
    'Can I afford {item} for {amount}?': '{amount} karşılığında {item} almaya gücüm yeter mi?',
    'What are you looking for?': 'Ne arıyorsun?',
    'Search again': 'Tekrar ara',
  },
};
