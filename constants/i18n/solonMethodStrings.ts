// constants/i18n/solonMethodStrings.ts
//
// Solon contact-method sheet copy (components/SolonMethodSheet.tsx) plus the
// Profile → App settings row, English-source-keyed like bulkStrings/
// supplementalStrings. Merged last in autoStrings.ts.
//
// NOTE: "{amount} at {merchant}" is a TEMPLATE translated via an explicit
// translateUiString() call and split on its tokens in SolonMethodSheet.tsx
// (the composed title never hits <Text>'s exact-match auto-translate), so the
// tokens must survive translation verbatim. "Close" and "Not now" already live
// in bulkStrings.ts and are not repeated here.

import type { LanguageCode } from './languages';

export const SOLON_METHOD_TRANSLATIONS: Partial<Record<LanguageCode, Record<string, string>>> = {
  ar: {
    "{amount} at {merchant}": "{amount} لدى {merchant}",
    "Solon flagged it": "رصدها Solon",
    "Call Solon": "اتصل بـ Solon",
    "Text instead": "راسله بدلًا",
    "Always use my choice": "استخدم اختياري دائمًا",
    "Solon flagged spending": "الإنفاق الذي يرصده Solon",
    "How a flagged purchase opens — ask each time, call Solon, or text Atlas.": "كيف تُفتح عملية شراء مرصودة — اسألني كل مرة، أو اتصل بـ Solon، أو راسل Atlas.",
    "Ask each time": "اسألني كل مرة",
    "Text Atlas": "راسل Atlas",
  },
  de: {
    "{amount} at {merchant}": "{amount} bei {merchant}",
    "Solon flagged it": "Von Solon markiert",
    "Call Solon": "Solon anrufen",
    "Text instead": "Lieber schreiben",
    "Always use my choice": "Meine Wahl immer nutzen",
    "Solon flagged spending": "Von Solon markierte Ausgaben",
    "How a flagged purchase opens — ask each time, call Solon, or text Atlas.": "Wie eine markierte Ausgabe geöffnet wird — jedes Mal fragen, Solon anrufen oder Atlas schreiben.",
    "Ask each time": "Jedes Mal fragen",
    "Text Atlas": "Atlas schreiben",
  },
  fr: {
    "{amount} at {merchant}": "{amount} chez {merchant}",
    "Solon flagged it": "Signalé par Solon",
    "Call Solon": "Appeler Solon",
    "Text instead": "Écrire plutôt",
    "Always use my choice": "Toujours utiliser mon choix",
    "Solon flagged spending": "Dépenses signalées par Solon",
    "How a flagged purchase opens — ask each time, call Solon, or text Atlas.": "Comment s'ouvre une dépense signalée — demander à chaque fois, appeler Solon ou écrire à Atlas.",
    "Ask each time": "Demander à chaque fois",
    "Text Atlas": "Écrire à Atlas",
  },
  es: {
    "{amount} at {merchant}": "{amount} en {merchant}",
    "Solon flagged it": "Solon lo marcó",
    "Call Solon": "Llamar a Solon",
    "Text instead": "Mejor por chat",
    "Always use my choice": "Usar siempre mi elección",
    "Solon flagged spending": "Gastos marcados por Solon",
    "How a flagged purchase opens — ask each time, call Solon, or text Atlas.": "Cómo se abre un gasto marcado — preguntar cada vez, llamar a Solon o chatear con Atlas.",
    "Ask each time": "Preguntar cada vez",
    "Text Atlas": "Chatear con Atlas",
  },
  it: {
    "{amount} at {merchant}": "{amount} da {merchant}",
    "Solon flagged it": "Segnalato da Solon",
    "Call Solon": "Chiama Solon",
    "Text instead": "Meglio in chat",
    "Always use my choice": "Usa sempre la mia scelta",
    "Solon flagged spending": "Spese segnalate da Solon",
    "How a flagged purchase opens — ask each time, call Solon, or text Atlas.": "Come si apre una spesa segnalata — chiedi ogni volta, chiama Solon o scrivi ad Atlas.",
    "Ask each time": "Chiedi ogni volta",
    "Text Atlas": "Scrivi ad Atlas",
  },
  nl: {
    "{amount} at {merchant}": "{amount} bij {merchant}",
    "Solon flagged it": "Gemarkeerd door Solon",
    "Call Solon": "Bel Solon",
    "Text instead": "Liever chatten",
    "Always use my choice": "Altijd mijn keuze gebruiken",
    "Solon flagged spending": "Door Solon gemarkeerde uitgaven",
    "How a flagged purchase opens — ask each time, call Solon, or text Atlas.": "Hoe een gemarkeerde uitgave opent — elke keer vragen, Solon bellen of Atlas een bericht sturen.",
    "Ask each time": "Elke keer vragen",
    "Text Atlas": "Bericht aan Atlas",
  },
  tr: {
    // Turkish locative wants a suffix on the (dynamic) merchant name, which a
    // token can't carry — so the title reorders to "MERCHANT — £X" instead.
    "{amount} at {merchant}": "{merchant} — {amount}",
    "Solon flagged it": "Solon işaretledi",
    "Call Solon": "Solon'u ara",
    "Text instead": "Mesaj yaz",
    "Always use my choice": "Seçimimi hep kullan",
    "Solon flagged spending": "Solon'un işaretlediği harcamalar",
    "How a flagged purchase opens — ask each time, call Solon, or text Atlas.": "İşaretlenen bir harcama nasıl açılsın — her seferinde sor, Solon'u ara veya Atlas'a yaz.",
    "Ask each time": "Her seferinde sor",
    "Text Atlas": "Atlas'a yaz",
  },
};
