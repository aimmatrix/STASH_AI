import type { LanguageCode } from './languages';

// Owned by the onboarding-identity branch (2026-10-14). English source is the key.
// "What should we call you?" already exists generically (feedbackStrings.ts), so it is not redefined here.
export const ONBOARDING_IDENTITY_STRINGS = [
  "Optional. Friends see this name too.",
  "Use at least 2 characters, or leave it blank.",
  "Use 30 characters or fewer.",
] as const;

export const ONBOARDING_IDENTITY_TRANSLATIONS: Partial<Record<LanguageCode, Record<string, string>>> = {
  ar: {
    "Optional. Friends see this name too.": "اختياري. يرى أصدقاؤك هذا الاسم أيضًا.",
    "Use at least 2 characters, or leave it blank.": "استخدم حرفين على الأقل، أو اتركه فارغًا.",
    "Use 30 characters or fewer.": "استخدم 30 حرفًا أو أقل.",
  },
  de: {
    "Optional. Friends see this name too.": "Optional. Deine Freunde sehen diesen Namen auch.",
    "Use at least 2 characters, or leave it blank.": "Nutze mindestens 2 Zeichen oder lass das Feld leer.",
    "Use 30 characters or fewer.": "Nutze höchstens 30 Zeichen.",
  },
  es: {
    "Optional. Friends see this name too.": "Opcional. Tus amigos también verán este nombre.",
    "Use at least 2 characters, or leave it blank.": "Usa al menos 2 caracteres o déjalo en blanco.",
    "Use 30 characters or fewer.": "Usa 30 caracteres o menos.",
  },
  fr: {
    "Optional. Friends see this name too.": "Facultatif. Tes amis verront aussi ce nom.",
    "Use at least 2 characters, or leave it blank.": "Utilise au moins 2 caractères, ou laisse le champ vide.",
    "Use 30 characters or fewer.": "Utilise 30 caractères maximum.",
  },
  it: {
    "Optional. Friends see this name too.": "Facoltativo. Anche i tuoi amici vedranno questo nome.",
    "Use at least 2 characters, or leave it blank.": "Usa almeno 2 caratteri, oppure lascia vuoto.",
    "Use 30 characters or fewer.": "Usa al massimo 30 caratteri.",
  },
  nl: {
    "Optional. Friends see this name too.": "Optioneel. Vrienden zien deze naam ook.",
    "Use at least 2 characters, or leave it blank.": "Gebruik minstens 2 tekens, of laat het leeg.",
    "Use 30 characters or fewer.": "Gebruik maximaal 30 tekens.",
  },
  tr: {
    "Optional. Friends see this name too.": "İsteğe bağlı. Arkadaşların da bu adı görür.",
    "Use at least 2 characters, or leave it blank.": "En az 2 karakter kullan ya da boş bırak.",
    "Use 30 characters or fewer.": "En fazla 30 karakter kullan.",
  },
};
