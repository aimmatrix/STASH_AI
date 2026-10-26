// constants/i18n/profileCardStrings.ts
//
// The profile card at the top of the Profile tab (app/(tabs)/profile.tsx): you
// on the left, your plan, payday, friends and Stash Bot on the right. Its other
// labels ('Plan', 'Next payday', 'Friends', 'Stash Bot', …) are already
// translated elsewhere and are not redeclared. English-source-keyed like the
// other per-feature modules and merged in autoStrings.ts.
// Every language is informal (tu / du / tú / jij / sen); Arabic is singular.

import type { LanguageCode } from './languages';

/** Every source this module adds — the wiring test asserts each resolves in every language. */
export const PROFILE_CARD_UI_STRINGS: readonly string[] = [
  'Edit profile',
];

export const PROFILE_CARD_TRANSLATIONS: Partial<Record<LanguageCode, Record<string, string>>> = {
  ar: { 'Edit profile': 'تعديل الملف الشخصي' },
  de: { 'Edit profile': 'Profil bearbeiten' },
  fr: { 'Edit profile': 'Modifier le profil' },
  es: { 'Edit profile': 'Editar perfil' },
  it: { 'Edit profile': 'Modifica profilo' },
  nl: { 'Edit profile': 'Profiel bewerken' },
  tr: { 'Edit profile': 'Profili düzenle' },
};
