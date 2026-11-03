// constants/i18n/expenseDraftStrings.ts
//
// The expense form's kept draft (lib/expenseDraft.ts, components/QuickExpenseModal.tsx;
// organic-growth stream F, 2 Nov 2026): the one line that says an amount typed before
// the form was closed or interrupted is back. ONLY new sources: its 'Clear' link is
// already translated in the generic tables. Informal in every language; Arabic singular.

import type { LanguageCode } from './languages';

/** Every source this module adds: the draft test asserts each resolves in every language. */
export const EXPENSE_DRAFT_UI_STRINGS: readonly string[] = [
    'Your unsaved expense is back',
];

export const EXPENSE_DRAFT_TRANSLATIONS: Partial<Record<LanguageCode, Record<string, string>>> = {
    ar: { 'Your unsaved expense is back': 'عاد مصروفك غير المحفوظ' },
    de: { 'Your unsaved expense is back': 'Deine nicht gespeicherte Ausgabe ist wieder da' },
    es: { 'Your unsaved expense is back': 'Tu gasto sin guardar ha vuelto' },
    fr: { 'Your unsaved expense is back': 'Ta dépense non enregistrée est revenue' },
    it: { 'Your unsaved expense is back': 'La tua spesa non salvata è tornata' },
    nl: { 'Your unsaved expense is back': 'Je niet-opgeslagen uitgave is terug' },
    tr: { 'Your unsaved expense is back': 'Kaydedilmemiş harcaman geri geldi' },
};
