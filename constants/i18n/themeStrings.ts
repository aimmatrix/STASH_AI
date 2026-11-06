// constants/i18n/themeStrings.ts
//
// The colour theme screen (app/profile/colour-theme.tsx) and its Profile row.
// English-source-keyed like the other per-feature modules and merged in
// autoStrings.ts. White and Black come from stashPetStrings.ts. "Stash" is the brand and stays as it is in every language.
// Every language is informal (tu / du / tú / jij / sen); Arabic is singular.

import type { LanguageCode } from './languages';

/** Every source this module adds. The wiring test asserts each resolves in every language. */
export const THEME_UI_STRINGS: readonly string[] = [
  'Colour theme',
  'Emerald',
  'Default',
  'New',
];

export const THEME_TRANSLATIONS: Partial<Record<LanguageCode, Record<string, string>>> = {
  ar: { 'Colour theme': 'سمة الألوان', Emerald: 'زمردي', Default: 'الافتراضي', New: 'جديد' },
  de: { 'Colour theme': 'Farbschema', Emerald: 'Smaragd', Default: 'Standard', New: 'Neu' },
  fr: { 'Colour theme': 'Thème de couleur', Emerald: 'Émeraude', Default: 'Par défaut', New: 'Nouveau' },
  es: { 'Colour theme': 'Tema de color', Emerald: 'Esmeralda', Default: 'Predeterminado', New: 'Nuevo' },
  it: { 'Colour theme': 'Tema colore', Emerald: 'Smeraldo', Default: 'Predefinito', New: 'Nuovo' },
  nl: { 'Colour theme': 'Kleurthema', Emerald: 'Smaragd', Default: 'Standaard', New: 'Nieuw' },
  tr: { 'Colour theme': 'Renk teması', Emerald: 'Zümrüt', Default: 'Varsayılan', New: 'Yeni' },
};
