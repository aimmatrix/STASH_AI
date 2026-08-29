// Post-scan review + statement bank question + signup error copy —
// onboarding batch 2026-08-29 (auto-scan after signup, in-place score/
// findings review, "which bank?" field, friendly weak-password error).
//
// Source(English)-keyed, same contract as the other modules in this
// directory: the English string in the code IS the lookup key, so these must
// stay byte-identical to what components render (curly apostrophes, em
// dashes and all) or the lookup silently misses and the user sees English.
// "Money Score" renders per-language the same way the score_tease step
// translates it (feedbackStrings.ts).

import type { LanguageCode } from './languages';

export const SCAN_REVIEW_TRANSLATIONS: Partial<Record<LanguageCode, Record<string, string>>> = {
  "ar": {
    "Which bank are these from?": "من أي بنك هذه الكشوف؟",
    "e.g. Monzo": "مثال: Monzo",
    "Building your Money Score": "جارٍ حساب درجة المال الخاصة بك",
    "Here’s what we found": "إليك ما وجدناه",
    "Your Money Score, plus the recurring payments in your statements.": "درجة المال الخاصة بك، مع المدفوعات المتكررة في كشوفك.",
    "Subscriptions & bills we found": "الاشتراكات والفواتير التي وجدناها",
    "Toggle off anything you don’t want tracked.": "أوقف أي شيء لا تريد تتبعه.",
    "Add {n} & continue": "أضف {n} وتابع",
    "That password is too easy to guess — make it longer or mix in a few unexpected words.": "كلمة المرور هذه سهلة التخمين — اجعلها أطول أو أضف بضع كلمات غير متوقعة.",
    "That email already has an account — log in below instead.": "هذا البريد الإلكتروني لديه حساب بالفعل — سجّل الدخول أدناه بدلًا من ذلك.",
  },
  "de": {
    "Which bank are these from?": "Von welcher Bank sind diese?",
    "e.g. Monzo": "z. B. Monzo",
    "Building your Money Score": "Dein Geld-Score wird berechnet",
    "Here’s what we found": "Das haben wir gefunden",
    "Your Money Score, plus the recurring payments in your statements.": "Dein Geld-Score, plus die wiederkehrenden Zahlungen aus deinen Auszügen.",
    "Subscriptions & bills we found": "Gefundene Abos & Rechnungen",
    "Toggle off anything you don’t want tracked.": "Schalte alles aus, was nicht getrackt werden soll.",
    "Add {n} & continue": "{n} hinzufügen & weiter",
    "That password is too easy to guess — make it longer or mix in a few unexpected words.": "Dieses Passwort ist zu leicht zu erraten — mach es länger oder mische ein paar unerwartete Wörter hinein.",
    "That email already has an account — log in below instead.": "Für diese E-Mail gibt es bereits ein Konto — melde dich stattdessen unten an.",
  },
  "fr": {
    "Which bank are these from?": "De quelle banque viennent-ils ?",
    "e.g. Monzo": "p. ex. Monzo",
    "Building your Money Score": "Calcul de votre score d’argent",
    "Here’s what we found": "Voici ce que nous avons trouvé",
    "Your Money Score, plus the recurring payments in your statements.": "Votre score d’argent, plus les paiements récurrents de vos relevés.",
    "Subscriptions & bills we found": "Abonnements et factures trouvés",
    "Toggle off anything you don’t want tracked.": "Désactivez ce que vous ne voulez pas suivre.",
    "Add {n} & continue": "Ajouter {n} et continuer",
    "That password is too easy to guess — make it longer or mix in a few unexpected words.": "Ce mot de passe est trop facile à deviner — allongez-le ou glissez-y quelques mots inattendus.",
    "That email already has an account — log in below instead.": "Cet e-mail a déjà un compte — connectez-vous ci-dessous.",
  },
  "es": {
    "Which bank are these from?": "¿De qué banco son?",
    "e.g. Monzo": "p. ej. Monzo",
    "Building your Money Score": "Calculando tu puntuación de dinero",
    "Here’s what we found": "Esto es lo que encontramos",
    "Your Money Score, plus the recurring payments in your statements.": "Tu puntuación de dinero, más los pagos recurrentes de tus extractos.",
    "Subscriptions & bills we found": "Suscripciones y facturas encontradas",
    "Toggle off anything you don’t want tracked.": "Desactiva lo que no quieras seguir.",
    "Add {n} & continue": "Añadir {n} y continuar",
    "That password is too easy to guess — make it longer or mix in a few unexpected words.": "Esa contraseña es demasiado fácil de adivinar — hazla más larga o mezcla algunas palabras inesperadas.",
    "That email already has an account — log in below instead.": "Ese correo ya tiene una cuenta — inicia sesión abajo.",
  },
  "it": {
    "Which bank are these from?": "Di quale banca sono?",
    "e.g. Monzo": "es. Monzo",
    "Building your Money Score": "Calcolo del tuo punteggio di denaro",
    "Here’s what we found": "Ecco cosa abbiamo trovato",
    "Your Money Score, plus the recurring payments in your statements.": "Il tuo punteggio di denaro, più i pagamenti ricorrenti nei tuoi estratti conto.",
    "Subscriptions & bills we found": "Abbonamenti e bollette trovati",
    "Toggle off anything you don’t want tracked.": "Disattiva ciò che non vuoi monitorare.",
    "Add {n} & continue": "Aggiungi {n} e continua",
    "That password is too easy to guess — make it longer or mix in a few unexpected words.": "Questa password è troppo facile da indovinare — rendila più lunga o aggiungi qualche parola inaspettata.",
    "That email already has an account — log in below instead.": "Questa email ha già un account — accedi qui sotto.",
  },
  "nl": {
    "Which bank are these from?": "Van welke bank zijn deze?",
    "e.g. Monzo": "bijv. Monzo",
    "Building your Money Score": "Je Geldscore wordt berekend",
    "Here’s what we found": "Dit hebben we gevonden",
    "Your Money Score, plus the recurring payments in your statements.": "Je Geldscore, plus de terugkerende betalingen uit je afschriften.",
    "Subscriptions & bills we found": "Gevonden abonnementen & rekeningen",
    "Toggle off anything you don’t want tracked.": "Zet alles uit wat je niet wilt volgen.",
    "Add {n} & continue": "{n} toevoegen & doorgaan",
    "That password is too easy to guess — make it longer or mix in a few unexpected words.": "Dat wachtwoord is te makkelijk te raden — maak het langer of voeg een paar onverwachte woorden toe.",
    "That email already has an account — log in below instead.": "Dat e-mailadres heeft al een account — log hieronder in.",
  },
  "tr": {
    "Which bank are these from?": "Bunlar hangi bankadan?",
    "e.g. Monzo": "örn. Monzo",
    "Building your Money Score": "Para Puanın hesaplanıyor",
    "Here’s what we found": "İşte bulduklarımız",
    "Your Money Score, plus the recurring payments in your statements.": "Para Puanın ve ekstrelerindeki düzenli ödemeler.",
    "Subscriptions & bills we found": "Bulduğumuz abonelikler ve faturalar",
    "Toggle off anything you don’t want tracked.": "Takip edilmesini istemediklerini kapat.",
    "Add {n} & continue": "{n} ekle ve devam et",
    "That password is too easy to guess — make it longer or mix in a few unexpected words.": "Bu şifreyi tahmin etmek çok kolay — daha uzun yap veya birkaç beklenmedik kelime ekle.",
    "That email already has an account — log in below instead.": "Bu e-postanın zaten bir hesabı var — bunun yerine aşağıdan giriş yap.",
  },
};
