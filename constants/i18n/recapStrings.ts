import type { LanguageCode } from './languages';

// Recap picker copy. "Recap" is the character's NAME (it is also what he calls
// himself out loud), so it is treated like "Solon": Latin-script locales keep
// it as-is and Arabic renders it phonetically. The exception is pinned in
// __tests__/solonCharacterI18n.test.ts — the tagline and sample still translate.
//
// The sample is his stall-restate-land shape, so each locale needs the same
// three beats: the disbelieving run, the restatement with the real figures, and
// a blunt spoken refusal with that locale's equivalent of "bro" — not a literal
// "brother", which reads formal everywhere it appears.
export const RECAP_TRANSLATIONS: Partial<Record<LanguageCode, Record<string, string>>> = {
  "ar": {
    "Recap": "ريكاب",
    "Big hype. Real numbers. One more recap.": "حماس كبير. أرقام حقيقية. لنراجعها مرة أخرى.",
    "Whoa, whoa, whoa. So you’re telling me you want to spend £400 on shoes — with £15 left. Nah, bro.": "لحظة، لحظة، لحظة. يعني تريد أن تصرف 400£ على حذاء — ولا يبقى لك سوى 15£. لا يا صاحبي."
  },
  "de": {
    "Recap": "Recap",
    "Big hype. Real numbers. One more recap.": "Viel Begeisterung. Echte Zahlen. Noch einmal zusammengefasst.",
    "Whoa, whoa, whoa. So you’re telling me you want to spend £400 on shoes — with £15 left. Nah, bro.": "Moment, Moment, Moment. Du willst also 400 £ für Schuhe ausgeben — und hast noch 15 £ übrig. Nee, Alter."
  },
  "fr": {
    "Recap": "Recap",
    "Big hype. Real numbers. One more recap.": "À fond. Des chiffres réels. On récapitule encore.",
    "Whoa, whoa, whoa. So you’re telling me you want to spend £400 on shoes — with £15 left. Nah, bro.": "Attends, attends, attends. Tu veux claquer 400 £ dans des chaussures — avec 15 £ qui restent. Non, frérot."
  },
  "es": {
    "Recap": "Recap",
    "Big hype. Real numbers. One more recap.": "Mucho entusiasmo. Cifras reales. Un repaso más.",
    "Whoa, whoa, whoa. So you’re telling me you want to spend £400 on shoes — with £15 left. Nah, bro.": "Para, para, para. ¿Me estás diciendo que quieres gastar 400 £ en zapatillas — con 15 £ de sobra? Nah, tío."
  },
  "it": {
    "Recap": "Recap",
    "Big hype. Real numbers. One more recap.": "Tanta carica. Numeri veri. Ricapitoliamo ancora.",
    "Whoa, whoa, whoa. So you’re telling me you want to spend £400 on shoes — with £15 left. Nah, bro.": "Aspetta, aspetta, aspetta. Quindi vuoi spendere 400 £ in scarpe — con 15 £ rimasti. Ma no, fra."
  },
  "nl": {
    "Recap": "Recap",
    "Big hype. Real numbers. One more recap.": "Vol enthousiasme. Echte cijfers. Nog één keer samenvatten.",
    "Whoa, whoa, whoa. So you’re telling me you want to spend £400 on shoes — with £15 left. Nah, bro.": "Ho, ho, ho. Dus je wilt 400 £ aan schoenen uitgeven — met nog 15 £ over. Nee, gast."
  },
  "tr": {
    "Recap": "Recap",
    "Big hype. Real numbers. One more recap.": "Bol coşku. Gerçek rakamlar. Bir kez daha özetleyelim.",
    "Whoa, whoa, whoa. So you’re telling me you want to spend £400 on shoes — with £15 left. Nah, bro.": "Dur, dur, dur. Yani 15 £ kalmışken 400 £’yi ayakkabıya mı vereceksin? Yok, kanka."
  }
};
