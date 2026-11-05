// constants/i18n/goalRecoveryStrings.ts
//
// Goals tab › Date passed › "New date": the suggested date and where it comes
// from (components/GoalNewDateSheet, lib/goalCoach/recoveryDate). The cadence
// words ("a week", "a fortnight", "a month") are generic/goal-coach sources and
// are deliberately NOT repeated here. "{date}" is a short weekday + day + month
// (+ year when it is not this year); "{amount}" is already money-formatted.
// English-source-keyed like every other module (see autoStrings.ts).

import type { LanguageCode } from './languages';

export const GOAL_RECOVERY_UI_STRINGS = [
    "At your plan of {amount} {cadence}: {date}",
    "At your recent pace: {date}",
    "Choose a date you can keep. You can set up a saving plan on the goal.",
    "Use {date}",
    "Pick another date",
] as const;

export const GOAL_RECOVERY_TRANSLATIONS: Partial<Record<LanguageCode, Record<string, string>>> = {
    ar: {
        "At your plan of {amount} {cadence}: {date}": "بحسب خطتك البالغة {amount} {cadence}: {date}",
        "At your recent pace: {date}": "بحسب وتيرة ادخارك الأخيرة: {date}",
        "Choose a date you can keep. You can set up a saving plan on the goal.": "اختر موعدًا يمكنك الالتزام به. يمكنك إعداد خطة ادخار من صفحة الهدف.",
        "Use {date}": "استخدم {date}",
        "Pick another date": "اختر موعدًا آخر",
    },
    de: {
        "At your plan of {amount} {cadence}: {date}": "Mit deinem Plan von {amount} {cadence}: {date}",
        "At your recent pace: {date}": "In deinem letzten Tempo: {date}",
        "Choose a date you can keep. You can set up a saving plan on the goal.": "Wähle ein Datum, das du einhalten kannst. Einen Sparplan kannst du im Ziel einrichten.",
        "Use {date}": "{date} übernehmen",
        "Pick another date": "Anderes Datum wählen",
    },
    fr: {
        "At your plan of {amount} {cadence}: {date}": "Avec ton plan de {amount} {cadence} : {date}",
        "At your recent pace: {date}": "À ton rythme récent : {date}",
        "Choose a date you can keep. You can set up a saving plan on the goal.": "Choisis une date que tu peux tenir. Tu peux créer un plan d'épargne depuis l'objectif.",
        "Use {date}": "Choisir le {date}",
        "Pick another date": "Choisir une autre date",
    },
    es: {
        "At your plan of {amount} {cadence}: {date}": "Con tu plan de {amount} {cadence}: {date}",
        "At your recent pace: {date}": "A tu ritmo reciente: {date}",
        "Choose a date you can keep. You can set up a saving plan on the goal.": "Elige una fecha que puedas cumplir. Puedes crear un plan de ahorro en la meta.",
        "Use {date}": "Usar {date}",
        "Pick another date": "Elegir otra fecha",
    },
    it: {
        "At your plan of {amount} {cadence}: {date}": "Con il tuo piano di {amount} {cadence}: {date}",
        "At your recent pace: {date}": "Al tuo ritmo recente: {date}",
        "Choose a date you can keep. You can set up a saving plan on the goal.": "Scegli una data che puoi rispettare. Puoi impostare un piano di risparmio nell'obiettivo.",
        "Use {date}": "Usa {date}",
        "Pick another date": "Scegli un'altra data",
    },
    nl: {
        "At your plan of {amount} {cadence}: {date}": "Met je plan van {amount} {cadence}: {date}",
        "At your recent pace: {date}": "In je recente tempo: {date}",
        "Choose a date you can keep. You can set up a saving plan on the goal.": "Kies een datum die je kunt halen. Je kunt bij het doel een spaarplan instellen.",
        "Use {date}": "Gebruik {date}",
        "Pick another date": "Kies een andere datum",
    },
    tr: {
        "At your plan of {amount} {cadence}: {date}": "{cadence} {amount} planınla: {date}",
        "At your recent pace: {date}": "Son birikim hızınla: {date}",
        "Choose a date you can keep. You can set up a saving plan on the goal.": "Tutabileceğin bir tarih seç. Hedef sayfasından bir birikim planı oluşturabilirsin.",
        "Use {date}": "{date} tarihini kullan",
        "Pick another date": "Başka bir tarih seç",
    },
};
