// constants/i18n/stashBotWidgetStrings.ts
//
// The Stash Bot card on the dashboard (components/stashBot/StashBotWidget.tsx) and its
// entry in the dashboard editor (lib/dashboardWidgets.ts). English-source-keyed like every
// other module (see autoStrings.ts). "Stash Bot" is the pet's name and is never translated;
// it is listed so the editor's every-widget-title check finds it. The card's nudge lines
// live with the nudge logic (lib/stashBot/nudges.ts); its stand-in reuses translated lines.

import type { LanguageCode } from './languages';

/** Every English source string this module translates. */
export const STASH_BOT_WIDGET_UI_STRINGS = [
    "Stash Bot",
    "Your money pet, with one thing to do today.",
    "Open Stash Bot",
] as const;

export const STASH_BOT_WIDGET_TRANSLATIONS: Partial<Record<LanguageCode, Record<string, string>>> = {
    ar: {
        "Stash Bot": "Stash Bot",
        "Your money pet, with one thing to do today.": "حيوانك المالي الأليف، ومعه شيء واحد تفعله اليوم.",
        "Open Stash Bot": "افتح Stash Bot",
    },
    de: {
        "Stash Bot": "Stash Bot",
        "Your money pet, with one thing to do today.": "Dein Geld-Haustier, mit einer Sache für heute.",
        "Open Stash Bot": "Stash Bot öffnen",
    },
    fr: {
        "Stash Bot": "Stash Bot",
        "Your money pet, with one thing to do today.": "Ton animal de compagnie financier, avec une chose à faire aujourd’hui.",
        "Open Stash Bot": "Ouvrir Stash Bot",
    },
    es: {
        "Stash Bot": "Stash Bot",
        "Your money pet, with one thing to do today.": "Tu mascota del dinero, con una cosa que hacer hoy.",
        "Open Stash Bot": "Abrir Stash Bot",
    },
    it: {
        "Stash Bot": "Stash Bot",
        "Your money pet, with one thing to do today.": "Il tuo animaletto dei soldi, con una cosa da fare oggi.",
        "Open Stash Bot": "Apri Stash Bot",
    },
    nl: {
        "Stash Bot": "Stash Bot",
        "Your money pet, with one thing to do today.": "Je geldhuisdier, met één ding om vandaag te doen.",
        "Open Stash Bot": "Stash Bot openen",
    },
    tr: {
        "Stash Bot": "Stash Bot",
        "Your money pet, with one thing to do today.": "Para evcil hayvanın, bugün yapacağın tek bir şeyle.",
        "Open Stash Bot": "Stash Bot'u aç",
    },
};
