import type { LanguageCode } from './languages';

// Recap picker copy. "Recap" is the character's NAME (it is also what he calls
// himself out loud), so it is treated like "Solon": Latin-script locales keep
// it as-is and Arabic renders it phonetically. The exception is pinned in
// __tests__/solonCharacterI18n.test.ts — the tagline and sample still translate.
export const RECAP_TRANSLATIONS: Partial<Record<LanguageCode, Record<string, string>>> = {
  "ar": {
    "Recap": "ريكاب",
    "Big hype. Real numbers. One more recap.": "حماس كبير. أرقام حقيقية. لنراجعها مرة أخرى.",
    "Whoa, wait — £40 leaves £15? That’s fifteen left after forty out. Let’s pause this one.": "لحظة، لحظة — صرف 40£ يترك 15£؟ يعني خمسة عشر بعد صرف أربعين. لنؤجل هذه المرة."
  },
  "de": {
    "Recap": "Recap",
    "Big hype. Real numbers. One more recap.": "Viel Begeisterung. Echte Zahlen. Noch einmal zusammengefasst.",
    "Whoa, wait — £40 leaves £15? That’s fifteen left after forty out. Let’s pause this one.": "Moment mal — nach 40 £ bleiben 15 £? Also fünfzehn übrig, wenn vierzig weg sind. Warten wir damit."
  },
  "fr": {
    "Recap": "Recap",
    "Big hype. Real numbers. One more recap.": "À fond. Des chiffres réels. On récapitule encore.",
    "Whoa, wait — £40 leaves £15? That’s fifteen left after forty out. Let’s pause this one.": "Attends — 40 £ dépensées, il reste 15 £ ? Quinze restantes après quarante sorties. On met ça en pause."
  },
  "es": {
    "Recap": "Recap",
    "Big hype. Real numbers. One more recap.": "Mucho entusiasmo. Cifras reales. Un repaso más.",
    "Whoa, wait — £40 leaves £15? That’s fifteen left after forty out. Let’s pause this one.": "Espera — ¿gastar 40 £ te deja 15 £? Quince disponibles después de gastar cuarenta. Vamos a dejarlo en pausa."
  },
  "it": {
    "Recap": "Recap",
    "Big hype. Real numbers. One more recap.": "Tanta carica. Numeri veri. Ricapitoliamo ancora.",
    "Whoa, wait — £40 leaves £15? That’s fifteen left after forty out. Let’s pause this one.": "Aspetta — spendere 40 £ lascia 15 £? Quindici rimaste dopo quaranta spese. Fermiamoci un attimo."
  },
  "nl": {
    "Recap": "Recap",
    "Big hype. Real numbers. One more recap.": "Vol enthousiasme. Echte cijfers. Nog één keer samenvatten.",
    "Whoa, wait — £40 leaves £15? That’s fifteen left after forty out. Let’s pause this one.": "Wacht even — na £40 blijft er £15 over? Vijftien over nadat er veertig uitgaat. Laten we even wachten."
  },
  "tr": {
    "Recap": "Recap",
    "Big hype. Real numbers. One more recap.": "Bol coşku. Gerçek rakamlar. Bir kez daha özetleyelim.",
    "Whoa, wait — £40 leaves £15? That’s fifteen left after forty out. Let’s pause this one.": "Dur bir dakika — 40 £ harcayınca 15 £ mı kalıyor? Kırk çıkıyor, on beş kalıyor. Bunu biraz bekletelim."
  }
};
