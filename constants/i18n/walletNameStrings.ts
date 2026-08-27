// constants/i18n/walletNameStrings.ts
//
// "Name your bank" sheet copy (components/BankNameSheet.tsx), English-source-
// keyed like bulkStrings/supplementalStrings/summerStrings/checkinStrings/
// familyStrings/statementStrings/splitBillStrings. Merged last in autoStrings.ts.
// Added 2026-08-27 with the wallet display-name feature.
//
// Bank names (Monzo, Barclays, Revolut, Lloyds, GTBank, Starling) are proper
// nouns and are NOT translated — they never appear here, so the auto-translator
// passes them through untouched. "Save" / "Close" / "Wallet" already live in
// bulkStrings and are deliberately not repeated here.

import type { LanguageCode } from './languages';

export const WALLET_NAME_TRANSLATIONS: Partial<Record<LanguageCode, Record<string, string>>> = {
  ar: {
    "Where does this money live?": "أين يوجد هذا المال؟",
    "Pick the bank you track by hand — its name replaces “Wallet” across the app.":
      "اختر البنك الذي تتابعه يدويًا — سيحل اسمه محل «المحفظة» في التطبيق.",
    "Somewhere else…": "مكان آخر…",
    "Cash you track by hand stays a separate Cash pot.": "النقد الذي تتابعه يدويًا يبقى في وعاء نقدي منفصل.",
  },
  de: {
    "Where does this money live?": "Wo liegt dieses Geld?",
    "Pick the bank you track by hand — its name replaces “Wallet” across the app.":
      "Wähle die Bank, die du von Hand verfolgst — ihr Name ersetzt „Geldbörse“ in der ganzen App.",
    "Somewhere else…": "Woanders…",
    "Cash you track by hand stays a separate Cash pot.": "Bargeld, das du von Hand erfasst, bleibt ein eigener Cash-Pot.",
  },
  fr: {
    "Where does this money live?": "Où se trouve cet argent ?",
    "Pick the bank you track by hand — its name replaces “Wallet” across the app.":
      "Choisissez la banque que vous suivez à la main — son nom remplacera « Portefeuille » dans l'appli.",
    "Somewhere else…": "Ailleurs…",
    "Cash you track by hand stays a separate Cash pot.": "L'argent liquide suivi à la main reste dans un pot Cash séparé.",
  },
  es: {
    "Where does this money live?": "¿Dónde está este dinero?",
    "Pick the bank you track by hand — its name replaces “Wallet” across the app.":
      "Elige el banco que sigues a mano — su nombre sustituirá a «Cartera» en toda la app.",
    "Somewhere else…": "En otro sitio…",
    "Cash you track by hand stays a separate Cash pot.": "El efectivo que registras a mano se queda en un bote de efectivo aparte.",
  },
  it: {
    "Where does this money live?": "Dove si trova questo denaro?",
    "Pick the bank you track by hand — its name replaces “Wallet” across the app.":
      "Scegli la banca che monitori a mano — il suo nome sostituirà «Portafoglio» in tutta l'app.",
    "Somewhere else…": "Da un'altra parte…",
    "Cash you track by hand stays a separate Cash pot.": "I contanti che registri a mano restano in un salvadanaio Cash separato.",
  },
  nl: {
    "Where does this money live?": "Waar staat dit geld?",
    "Pick the bank you track by hand — its name replaces “Wallet” across the app.":
      "Kies de bank die je met de hand bijhoudt — de naam vervangt 'Portemonnee' in de hele app.",
    "Somewhere else…": "Ergens anders…",
    "Cash you track by hand stays a separate Cash pot.": "Contant geld dat je met de hand bijhoudt, blijft een aparte Cash-pot.",
  },
  tr: {
    "Where does this money live?": "Bu para nerede duruyor?",
    "Pick the bank you track by hand — its name replaces “Wallet” across the app.":
      "Elle takip ettiğin bankayı seç — adı uygulamada “Cüzdan” yerine geçer.",
    "Somewhere else…": "Başka bir yerde…",
    "Cash you track by hand stays a separate Cash pot.": "Elle takip ettiğin nakit, ayrı bir Nakit kumbarasında kalır.",
  },
};
