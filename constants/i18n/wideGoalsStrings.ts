// constants/i18n/wideGoalsStrings.ts
//
// Goals tab on a wide screen (an unfolded foldable, an iPad): the large goal in
// the left column (components/GoalHeroPane) and the list beside it
// (app/(tabs)/goals/index.tsx). "Add money to", "of", "Top goal" and "Create a
// goal" are generic sources that already live in the shared tables, so they are
// deliberately NOT repeated here. "{amount} to go" exists because the generic
// "to go" follows the amount, which reads wrongly in German.
// The load-failure line replaces "No goals yet" when the list could not be read.
// English-source-keyed like every other module (see autoStrings.ts).

import type { LanguageCode } from './languages';

export const WIDE_GOALS_UI_STRINGS = [
    "{amount} to go",
    "New goal",
    "No other goals yet. Tap New goal to start one.",
    "Saving with friends? Tap Join to add a shared goal.",
    "Couldn't load your goals. Check your connection and try again.",
] as const;

export const WIDE_GOALS_TRANSLATIONS: Partial<Record<LanguageCode, Record<string, string>>> = {
    ar: {
        "{amount} to go": "متبقٍ {amount}",
        "New goal": "هدف جديد",
        "No other goals yet. Tap New goal to start one.": "لا أهداف أخرى بعد. اضغط هدف جديد لتبدأ واحدًا.",
        "Saving with friends? Tap Join to add a shared goal.": "تدّخر مع أصدقائك؟ اضغط انضم لإضافة هدف مشترك.",
        "Couldn't load your goals. Check your connection and try again.": "تعذّر تحميل أهدافك. تحقّق من اتصالك وحاول مرة أخرى.",
    },
    de: {
        "{amount} to go": "noch {amount}",
        "New goal": "Neues Ziel",
        "No other goals yet. Tap New goal to start one.": "Noch keine weiteren Ziele. Tippe auf Neues Ziel, um eins anzulegen.",
        "Saving with friends? Tap Join to add a shared goal.": "Sparst du mit Freunden? Tippe auf Beitreten, um ein geteiltes Ziel hinzuzufügen.",
        "Couldn't load your goals. Check your connection and try again.": "Deine Ziele konnten nicht geladen werden. Prüfe deine Verbindung und versuch es noch einmal.",
    },
    fr: {
        "{amount} to go": "encore {amount}",
        "New goal": "Nouvel objectif",
        "No other goals yet. Tap New goal to start one.": "Pas encore d’autre objectif. Touche Nouvel objectif pour en créer un.",
        "Saving with friends? Tap Join to add a shared goal.": "Tu épargnes avec des amis ? Touche Rejoindre pour ajouter un objectif partagé.",
        "Couldn't load your goals. Check your connection and try again.": "Impossible de charger tes objectifs. Vérifie ta connexion et réessaie.",
    },
    es: {
        "{amount} to go": "faltan {amount}",
        "New goal": "Nuevo objetivo",
        "No other goals yet. Tap New goal to start one.": "Aún no hay más objetivos. Toca Nuevo objetivo para crear uno.",
        "Saving with friends? Tap Join to add a shared goal.": "¿Ahorras con amigos? Toca Unirse para añadir un objetivo compartido.",
        "Couldn't load your goals. Check your connection and try again.": "No se pudieron cargar tus objetivos. Revisa tu conexión e inténtalo de nuevo.",
    },
    it: {
        "{amount} to go": "mancano {amount}",
        "New goal": "Nuovo obiettivo",
        "No other goals yet. Tap New goal to start one.": "Ancora nessun altro obiettivo. Tocca Nuovo obiettivo per crearne uno.",
        "Saving with friends? Tap Join to add a shared goal.": "Risparmi con gli amici? Tocca Unisciti per aggiungere un obiettivo condiviso.",
        "Couldn't load your goals. Check your connection and try again.": "Non è stato possibile caricare i tuoi obiettivi. Controlla la connessione e riprova.",
    },
    nl: {
        "{amount} to go": "nog {amount}",
        "New goal": "Nieuw doel",
        "No other goals yet. Tap New goal to start one.": "Nog geen andere doelen. Tik op Nieuw doel om er een te maken.",
        "Saving with friends? Tap Join to add a shared goal.": "Spaar je samen met vrienden? Tik op Deelnemen om een gedeeld doel toe te voegen.",
        "Couldn't load your goals. Check your connection and try again.": "Je doelen konden niet worden geladen. Controleer je verbinding en probeer het opnieuw.",
    },
    tr: {
        "{amount} to go": "{amount} kaldı",
        "New goal": "Yeni hedef",
        "No other goals yet. Tap New goal to start one.": "Henüz başka hedef yok. Bir tane başlatmak için Yeni hedef'e dokun.",
        "Saving with friends? Tap Join to add a shared goal.": "Arkadaşlarınla mı biriktiriyorsun? Ortak hedef eklemek için Katıl'a dokun.",
        "Couldn't load your goals. Check your connection and try again.": "Hedeflerin yüklenemedi. Bağlantını kontrol edip tekrar dene.",
    },
};
