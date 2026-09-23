import type { LanguageCode } from './languages';

// AI Whisper card (components/AIWhisper.tsx) and the free-user copy of the
// 8:30pm logging check-in (lib/notificationService.ts). Own module, same
// reason as the modules merged in autoStrings.ts. Pinned by
// __tests__/whisperStrings.test.ts.
export const WHISPER_TRANSLATIONS: Partial<Record<LanguageCode, Record<string, string>>> = {
  "ar": {
    "Edit budget": "تعديل الميزانية",
    "That's today's read — Pro gets you a fresh one whenever your numbers move.": "هذه قراءة اليوم — مع Pro تحصل على قراءة جديدة كلما تغيّرت أرقامك.",
    "🧠 Spent anything today? Log it in a few seconds.": "🧠 هل أنفقت شيئًا اليوم؟ سجّله في ثوانٍ."
  },
  "de": {
    "Edit budget": "Budget bearbeiten",
    "That's today's read — Pro gets you a fresh one whenever your numbers move.": "Das ist deine Einschätzung für heute — mit Pro bekommst du eine neue, sobald sich deine Zahlen ändern.",
    "🧠 Spent anything today? Log it in a few seconds.": "🧠 Heute etwas ausgegeben? Trag es in wenigen Sekunden ein."
  },
  "fr": {
    "Edit budget": "Modifier le budget",
    "That's today's read — Pro gets you a fresh one whenever your numbers move.": "C'est ton bilan du jour — avec Pro, tu en reçois un nouveau dès que tes chiffres bougent.",
    "🧠 Spent anything today? Log it in a few seconds.": "🧠 Des dépenses aujourd'hui ? Note-les en quelques secondes."
  },
  "es": {
    "Edit budget": "Editar presupuesto",
    "That's today's read — Pro gets you a fresh one whenever your numbers move.": "Esta es tu lectura de hoy — con Pro recibes una nueva cada vez que cambian tus números.",
    "🧠 Spent anything today? Log it in a few seconds.": "🧠 ¿Has gastado algo hoy? Regístralo en unos segundos."
  },
  "it": {
    "Edit budget": "Modifica budget",
    "That's today's read — Pro gets you a fresh one whenever your numbers move.": "Questa è la tua analisi di oggi — con Pro ne ricevi una nuova ogni volta che i tuoi numeri cambiano.",
    "🧠 Spent anything today? Log it in a few seconds.": "🧠 Hai speso qualcosa oggi? Registralo in pochi secondi."
  },
  "nl": {
    "Edit budget": "Budget bewerken",
    "That's today's read — Pro gets you a fresh one whenever your numbers move.": "Dit is je geldcheck van vandaag — met Pro krijg je een nieuwe zodra je cijfers veranderen.",
    "🧠 Spent anything today? Log it in a few seconds.": "🧠 Vandaag iets uitgegeven? Leg het in een paar seconden vast."
  },
  "tr": {
    "Edit budget": "Bütçeyi düzenle",
    "That's today's read — Pro gets you a fresh one whenever your numbers move.": "Bugünün yorumu bu — Pro ile rakamların her değiştiğinde yenisini alırsın.",
    "🧠 Spent anything today? Log it in a few seconds.": "🧠 Bugün bir şey harcadın mı? Birkaç saniyede kaydet."
  }
};
