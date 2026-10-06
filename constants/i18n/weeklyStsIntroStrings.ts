// constants/i18n/weeklyStsIntroStrings.ts
//
// The one-time "Goodbye daily, hello weekly" swipe deck (lib/weeklyStsIntro.ts,
// shown in components/FeatureTourModal.tsx). English-source-keyed like the other
// per-feature modules and merged in autoStrings.ts. ONLY new sources live here:
// 'Ask Atlas', 'Next', "Let's go" and 'Skip' are generic and are not redeclared.
// The feature names follow the hero's own wording: "Daily Safe to Spend" in
// supplementalStrings.ts and "Weekly Safe to Spend" in weeklySafeToSpendStrings.ts.
// Atlas and Stash are brand names. Every language is informal (tu / du / tú / jij / sen).

import type { LanguageCode } from './languages';

/** Every source this module adds — the wiring test asserts each resolves in every language. */
export const WEEKLY_STS_INTRO_UI_STRINGS: readonly string[] = [
  "New on Stash",
  "Goodbye daily. Hello weekly.",
  "Say goodbye to daily Safe to Spend and hello to weekly Safe to Spend. Your main number is now what you can spend this whole week, so money you don't spend on Monday is still there on Friday.",
  "Still here",
  "Your daily amount is still there",
  "Look just under the weekly number: it shows about how much you can spend each day for the rest of the week. Tap it to see how it adds up.",
  "Plan the week",
  "Spend the week your way",
  "Save on a quiet day and spend it at the weekend. Go over, and Stash takes it from the weeks ahead a little at a time, not all at once. Atlas can tell you what fits this week.",
];

export const WEEKLY_STS_INTRO_TRANSLATIONS: Partial<Record<LanguageCode, Record<string, string>>> = {
  ar: {
    "New on Stash": "جديد في Stash",
    "Goodbye daily. Hello weekly.": "وداعًا لليومي. مرحبًا بالأسبوعي.",
    "Say goodbye to daily Safe to Spend and hello to weekly Safe to Spend. Your main number is now what you can spend this whole week, so money you don't spend on Monday is still there on Friday.": "ودّع المبلغ الآمن للإنفاق يوميًا ورحّب بالمبلغ الآمن للإنفاق أسبوعيًا. رقمك الرئيسي الآن هو ما يمكنك إنفاقه طوال هذا الأسبوع، فالمال الذي لا تنفقه يوم الاثنين يبقى لك يوم الجمعة.",
    "Still here": "ما زال هنا",
    "Your daily amount is still there": "مبلغك اليومي ما زال موجودًا",
    "Look just under the weekly number: it shows about how much you can spend each day for the rest of the week. Tap it to see how it adds up.": "انظر تحت الرقم الأسبوعي مباشرة: يعرض تقريبًا كم يمكنك أن تنفق كل يوم لبقية الأسبوع. اضغط عليه لترى كيف يُحسب.",
    "Plan the week": "خطّط لأسبوعك",
    "Spend the week your way": "أنفق أسبوعك على طريقتك",
    "Save on a quiet day and spend it at the weekend. Go over, and Stash takes it from the weeks ahead a little at a time, not all at once. Atlas can tell you what fits this week.": "وفّر في يوم هادئ وأنفقه في عطلة نهاية الأسبوع. وإذا تجاوزت، يأخذه Stash من الأسابيع القادمة شيئًا فشيئًا، لا دفعة واحدة. ويمكن لـ Atlas أن يخبرك بما يناسب هذا الأسبوع.",
  },
  de: {
    "New on Stash": "Neu bei Stash",
    "Goodbye daily. Hello weekly.": "Tschüss täglich. Hallo wöchentlich.",
    "Say goodbye to daily Safe to Spend and hello to weekly Safe to Spend. Your main number is now what you can spend this whole week, so money you don't spend on Monday is still there on Friday.": "Sag Tschüss zu „Täglich sicher ausgebbar“ und Hallo zu „Wöchentlich sicher ausgebbar“. Deine Hauptzahl ist jetzt, was du diese ganze Woche ausgeben kannst. Geld, das du am Montag nicht ausgibst, ist am Freitag also noch da.",
    "Still here": "Noch da",
    "Your daily amount is still there": "Dein Tagesbetrag ist noch da",
    "Look just under the weekly number: it shows about how much you can spend each day for the rest of the week. Tap it to see how it adds up.": "Schau direkt unter die Wochenzahl: Dort steht ungefähr, wie viel du für den Rest der Woche pro Tag ausgeben kannst. Tipp darauf, um zu sehen, wie er sich zusammensetzt.",
    "Plan the week": "Plane die Woche",
    "Spend the week your way": "Gib die Woche so aus, wie du willst",
    "Save on a quiet day and spend it at the weekend. Go over, and Stash takes it from the weeks ahead a little at a time, not all at once. Atlas can tell you what fits this week.": "Spar an einem ruhigen Tag und gib es am Wochenende aus. Gehst du drüber, nimmt Stash es nach und nach aus den kommenden Wochen, nicht alles auf einmal. Atlas sagt dir, was diese Woche drin ist.",
  },
  fr: {
    "New on Stash": "Nouveau sur Stash",
    "Goodbye daily. Hello weekly.": "Au revoir le quotidien. Bonjour l'hebdo.",
    "Say goodbye to daily Safe to Spend and hello to weekly Safe to Spend. Your main number is now what you can spend this whole week, so money you don't spend on Monday is still there on Friday.": "Dis au revoir à la dépense quotidienne sûre et bonjour à la dépense hebdomadaire sûre. Ton chiffre principal, c'est maintenant ce que tu peux dépenser sur toute la semaine : l'argent que tu ne dépenses pas lundi est toujours là vendredi.",
    "Still here": "Toujours là",
    "Your daily amount is still there": "Ton montant du jour est toujours là",
    "Look just under the weekly number: it shows about how much you can spend each day for the rest of the week. Tap it to see how it adds up.": "Regarde juste sous le chiffre de la semaine : il indique à peu près combien tu peux dépenser par jour jusqu'à la fin de la semaine. Touche-le pour voir comment il est calculé.",
    "Plan the week": "Organise ta semaine",
    "Spend the week your way": "Dépense ta semaine à ta façon",
    "Save on a quiet day and spend it at the weekend. Go over, and Stash takes it from the weeks ahead a little at a time, not all at once. Atlas can tell you what fits this week.": "Économise un jour calme et dépense-le le week-end. Si tu dépasses, Stash le reprend petit à petit sur les semaines suivantes, pas tout d'un coup. Atlas peut te dire ce qui rentre dans ta semaine.",
  },
  es: {
    "New on Stash": "Novedad en Stash",
    "Goodbye daily. Hello weekly.": "Adiós al diario. Hola al semanal.",
    "Say goodbye to daily Safe to Spend and hello to weekly Safe to Spend. Your main number is now what you can spend this whole week, so money you don't spend on Monday is still there on Friday.": "Dile adiós al gasto diario seguro y hola al gasto semanal seguro. Tu número principal es ahora lo que puedes gastar en toda la semana, así que el dinero que no gastas el lunes sigue ahí el viernes.",
    "Still here": "Sigue aquí",
    "Your daily amount is still there": "Tu cantidad diaria sigue ahí",
    "Look just under the weekly number: it shows about how much you can spend each day for the rest of the week. Tap it to see how it adds up.": "Mira justo debajo del número semanal: muestra más o menos cuánto puedes gastar cada día durante el resto de la semana. Tócalo para ver cómo se calcula.",
    "Plan the week": "Planea la semana",
    "Spend the week your way": "Gasta la semana a tu manera",
    "Save on a quiet day and spend it at the weekend. Go over, and Stash takes it from the weeks ahead a little at a time, not all at once. Atlas can tell you what fits this week.": "Ahorra un día tranquilo y gástalo el fin de semana. Si te pasas, Stash lo descuenta de las próximas semanas poco a poco, no todo de golpe. Atlas te puede decir qué cabe esta semana.",
  },
  it: {
    "New on Stash": "Novità su Stash",
    "Goodbye daily. Hello weekly.": "Addio giornaliero. Ciao settimanale.",
    "Say goodbye to daily Safe to Spend and hello to weekly Safe to Spend. Your main number is now what you can spend this whole week, so money you don't spend on Monday is still there on Friday.": "Saluta la spesa giornaliera sicura e dai il benvenuto alla spesa settimanale sicura. Il tuo numero principale ora è quanto puoi spendere in tutta la settimana: i soldi che non spendi lunedì sono ancora lì venerdì.",
    "Still here": "Ancora qui",
    "Your daily amount is still there": "La tua cifra giornaliera c'è ancora",
    "Look just under the weekly number: it shows about how much you can spend each day for the rest of the week. Tap it to see how it adds up.": "Guarda subito sotto il numero della settimana: indica più o meno quanto puoi spendere ogni giorno per il resto della settimana. Toccalo per vedere come si calcola.",
    "Plan the week": "Pianifica la settimana",
    "Spend the week your way": "Spendi la settimana a modo tuo",
    "Save on a quiet day and spend it at the weekend. Go over, and Stash takes it from the weeks ahead a little at a time, not all at once. Atlas can tell you what fits this week.": "Risparmia in un giorno tranquillo e spendilo nel weekend. Se sfori, Stash lo recupera poco alla volta dalle settimane successive, non tutto insieme. Atlas può dirti cosa ci sta questa settimana.",
  },
  nl: {
    "New on Stash": "Nieuw in Stash",
    "Goodbye daily. Hello weekly.": "Dag dagelijks. Hallo wekelijks.",
    "Say goodbye to daily Safe to Spend and hello to weekly Safe to Spend. Your main number is now what you can spend this whole week, so money you don't spend on Monday is still there on Friday.": "Zeg dag tegen Dagelijks veilig te besteden en hallo tegen Wekelijks veilig te besteden. Je hoofdgetal is nu wat je deze hele week kunt uitgeven, dus geld dat je maandag niet uitgeeft, is er vrijdag nog.",
    "Still here": "Nog steeds hier",
    "Your daily amount is still there": "Je dagbedrag is er nog steeds",
    "Look just under the weekly number: it shows about how much you can spend each day for the rest of the week. Tap it to see how it adds up.": "Kijk net onder het weekgetal: daar staat ongeveer hoeveel je per dag kunt uitgeven voor de rest van de week. Tik erop om te zien hoe het is opgebouwd.",
    "Plan the week": "Plan je week",
    "Spend the week your way": "Besteed je week zoals jij wilt",
    "Save on a quiet day and spend it at the weekend. Go over, and Stash takes it from the weeks ahead a little at a time, not all at once. Atlas can tell you what fits this week.": "Spaar op een rustige dag en geef het in het weekend uit. Ga je erover, dan haalt Stash het beetje bij beetje uit de komende weken, niet in één keer. Atlas kan je vertellen wat er deze week in past.",
  },
  tr: {
    "New on Stash": "Stash'te yeni",
    "Goodbye daily. Hello weekly.": "Elveda günlük. Merhaba haftalık.",
    "Say goodbye to daily Safe to Spend and hello to weekly Safe to Spend. Your main number is now what you can spend this whole week, so money you don't spend on Monday is still there on Friday.": "Günlük harcanabilir tutara elveda, haftalık harcanabilir tutara merhaba de. Ana rakamın artık bu hafta boyunca harcayabileceğin tutar; yani pazartesi harcamadığın para cuma günü hâlâ orada.",
    "Still here": "Hâlâ burada",
    "Your daily amount is still there": "Günlük tutarın hâlâ orada",
    "Look just under the weekly number: it shows about how much you can spend each day for the rest of the week. Tap it to see how it adds up.": "Haftalık rakamın hemen altına bak: haftanın geri kalanında her gün yaklaşık ne kadar harcayabileceğini gösterir. Nasıl hesaplandığını görmek için dokun.",
    "Plan the week": "Haftanı planla",
    "Spend the week your way": "Haftanı istediğin gibi harca",
    "Save on a quiet day and spend it at the weekend. Go over, and Stash takes it from the weeks ahead a little at a time, not all at once. Atlas can tell you what fits this week.": "Sakin bir günde biriktir, hafta sonu harca. Aşarsan Stash bunu tek seferde değil, önümüzdeki haftalardan azar azar düşer. Atlas bu haftaya neyin sığdığını sana söyleyebilir.",
  },
};
