// Onboarding statement-first pass (2026-09-01/02): the bank statement is
// picked on its own pre-wall step (after income, before "what's already
// spoken for?"), the standing step shrinks to living situation + rent when
// one is attached, and the post-scan subscriptions meta line dropped its
// "~" (the numeral reads clean; the words around it carry the uncertainty).
// Machine-translated ×7 — flag for human review.
//
// Source(English)-keyed, same contract as the other modules in this
// directory: the English string in the code IS the lookup key, so these must
// stay byte-identical to what components render (curly apostrophes, em
// dashes and all) or the lookup silently misses and the user sees English.
//
// The old "{n} subscriptions · ~{amount}/mo" keys still live, untouched, in
// supplementalStrings.ts; they are now dead (no component renders that
// English text any more) and were deliberately left in place rather than
// edited out of scope for this pass — same precedent as the "Seven quick
// questions" key.

import type { LanguageCode } from './languages';

export const ONBOARDING_STATEMENT_TRANSLATIONS: Partial<Record<LanguageCode, Record<string, string>>> = {
  "ar": {
    "Got a bank statement?": "هل لديك كشف حساب بنكي؟",
    "Add up to 3 months (PDF or CSV) and Stash reads your bills and subscriptions out of it — nothing to type.": "أضف حتى 3 أشهر (PDF أو CSV) وسيقرأ Stash فواتيرك واشتراكاتك منه — لا حاجة للكتابة.",
    "Just where you live and your rent — your statement covers the bills.": "فقط مكان سكنك وإيجارك — كشف حسابك يغطي الفواتير.",
    "Bills, subscriptions and anything else that repeats come from your statement once you save.": "الفواتير والاشتراكات وكل ما يتكرر تأتي من كشف حسابك بمجرد الحفظ.",
    "Nothing is read until you save your plan — then Stash pulls out your bills and subscriptions for you.": "لا يُقرأ شيء حتى تحفظ خطتك — ثم يستخرج Stash فواتيرك واشتراكاتك لك.",
    "{n} subscription · {amount}/mo": "اشتراك {n} · {amount}/شهريًا",
    "{n} subscriptions · {amount}/mo": "{n} اشتراكات · {amount}/شهريًا"
  },
  "de": {
    "Got a bank statement?": "Hast du einen Kontoauszug?",
    "Add up to 3 months (PDF or CSV) and Stash reads your bills and subscriptions out of it — nothing to type.": "Füge bis zu 3 Monate hinzu (PDF oder CSV) und Stash liest deine Rechnungen und Abos daraus — nichts zu tippen.",
    "Just where you live and your rent — your statement covers the bills.": "Nur wo du wohnst und deine Miete — dein Kontoauszug deckt die Rechnungen ab.",
    "Bills, subscriptions and anything else that repeats come from your statement once you save.": "Rechnungen, Abos und alles andere, was sich wiederholt, kommen aus deinem Kontoauszug, sobald du speicherst.",
    "Nothing is read until you save your plan — then Stash pulls out your bills and subscriptions for you.": "Nichts wird gelesen, bis du deinen Plan speicherst — dann holt Stash deine Rechnungen und Abos für dich heraus.",
    "{n} subscription · {amount}/mo": "{n} Abo · {amount}/Monat",
    "{n} subscriptions · {amount}/mo": "{n} Abos · {amount}/Monat"
  },
  "fr": {
    "Got a bank statement?": "Vous avez un relevé bancaire ?",
    "Add up to 3 months (PDF or CSV) and Stash reads your bills and subscriptions out of it — nothing to type.": "Ajoutez jusqu’à 3 mois (PDF ou CSV) et Stash en extrait vos factures et abonnements — rien à saisir.",
    "Just where you live and your rent — your statement covers the bills.": "Juste où vous vivez et votre loyer — votre relevé couvre les factures.",
    "Bills, subscriptions and anything else that repeats come from your statement once you save.": "Factures, abonnements et tout ce qui se répète viennent de votre relevé une fois que vous enregistrez.",
    "Nothing is read until you save your plan — then Stash pulls out your bills and subscriptions for you.": "Rien n’est lu avant d’enregistrer votre plan — ensuite Stash extrait vos factures et abonnements pour vous.",
    "{n} subscription · {amount}/mo": "{n} abonnement · {amount}/mois",
    "{n} subscriptions · {amount}/mo": "{n} abonnements · {amount}/mois"
  },
  "es": {
    "Got a bank statement?": "¿Tienes un extracto bancario?",
    "Add up to 3 months (PDF or CSV) and Stash reads your bills and subscriptions out of it — nothing to type.": "Añade hasta 3 meses (PDF o CSV) y Stash saca de ahí tus facturas y suscripciones — nada que escribir.",
    "Just where you live and your rent — your statement covers the bills.": "Solo dónde vives y tu alquiler — tu extracto cubre las facturas.",
    "Bills, subscriptions and anything else that repeats come from your statement once you save.": "Facturas, suscripciones y todo lo que se repite salen de tu extracto en cuanto guardes.",
    "Nothing is read until you save your plan — then Stash pulls out your bills and subscriptions for you.": "No se lee nada hasta que guardes tu plan — después Stash extrae tus facturas y suscripciones por ti.",
    "{n} subscription · {amount}/mo": "{n} suscripción · {amount}/mes",
    "{n} subscriptions · {amount}/mo": "{n} suscripciones · {amount}/mes"
  },
  "it": {
    "Got a bank statement?": "Hai un estratto conto?",
    "Add up to 3 months (PDF or CSV) and Stash reads your bills and subscriptions out of it — nothing to type.": "Aggiungi fino a 3 mesi (PDF o CSV) e Stash ne ricava bollette e abbonamenti — niente da digitare.",
    "Just where you live and your rent — your statement covers the bills.": "Solo dove vivi e il tuo affitto — il tuo estratto conto copre le bollette.",
    "Bills, subscriptions and anything else that repeats come from your statement once you save.": "Bollette, abbonamenti e tutto ciò che si ripete arrivano dal tuo estratto conto appena salvi.",
    "Nothing is read until you save your plan — then Stash pulls out your bills and subscriptions for you.": "Non viene letto nulla finché non salvi il tuo piano — poi Stash estrae bollette e abbonamenti per te.",
    "{n} subscription · {amount}/mo": "{n} abbonamento · {amount}/mese",
    "{n} subscriptions · {amount}/mo": "{n} abbonamenti · {amount}/mese"
  },
  "nl": {
    "Got a bank statement?": "Heb je een bankafschrift?",
    "Add up to 3 months (PDF or CSV) and Stash reads your bills and subscriptions out of it — nothing to type.": "Voeg tot 3 maanden toe (PDF of CSV) en Stash haalt je rekeningen en abonnementen eruit — niets te typen.",
    "Just where you live and your rent — your statement covers the bills.": "Alleen waar je woont en je huur — je afschrift dekt de rekeningen.",
    "Bills, subscriptions and anything else that repeats come from your statement once you save.": "Rekeningen, abonnementen en alles wat terugkeert komen uit je afschrift zodra je opslaat.",
    "Nothing is read until you save your plan — then Stash pulls out your bills and subscriptions for you.": "Er wordt niets gelezen totdat je je plan opslaat — daarna haalt Stash je rekeningen en abonnementen voor je eruit.",
    "{n} subscription · {amount}/mo": "{n} abonnement · {amount}/mnd",
    "{n} subscriptions · {amount}/mo": "{n} abonnementen · {amount}/mnd"
  },
  "tr": {
    "Got a bank statement?": "Banka ekstren var mı?",
    "Add up to 3 months (PDF or CSV) and Stash reads your bills and subscriptions out of it — nothing to type.": "3 aya kadar ekle (PDF veya CSV), Stash faturalarını ve aboneliklerini oradan okusun — yazmana gerek yok.",
    "Just where you live and your rent — your statement covers the bills.": "Sadece nerede yaşadığın ve kiran — faturaları ekstren karşılıyor.",
    "Bills, subscriptions and anything else that repeats come from your statement once you save.": "Faturalar, abonelikler ve tekrar eden her şey kaydettiğinde ekstrenden gelir.",
    "Nothing is read until you save your plan — then Stash pulls out your bills and subscriptions for you.": "Planını kaydedene kadar hiçbir şey okunmaz — sonra Stash faturalarını ve aboneliklerini senin için çıkarır.",
    "{n} subscription · {amount}/mo": "{n} abonelik · {amount}/ay",
    "{n} subscriptions · {amount}/mo": "{n} abonelik · {amount}/ay"
  }
};
