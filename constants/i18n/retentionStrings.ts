// constants/i18n/retentionStrings.ts
//
// Retention save-step + exit-survey copy (components/ExitSurveyModal.tsx,
// lib/retentionOffers.ts, app/customer-center.tsx), English-source-keyed like
// bulkStrings/supplementalStrings/summerStrings/checkinStrings/familyStrings/
// statementStrings/splitBillStrings/walletNameStrings. Merged last in
// autoStrings.ts. Added 2026-08-28 with the retention save-step feature — this
// file ALSO backfills the previously-untranslated exit-survey reason labels.
//
// "Stash", "Stash Pro", "Atlas", "Solon" and "Auto-Save" are product names and
// are NOT translated — they never appear translated here, so the
// auto-translator passes them through untouched. Button labels ("Continue to
// cancel", "Keep my Pro", etc.) are kept short and imperative to match native
// button conventions in each language.

import type { LanguageCode } from './languages';

export const RETENTION_TRANSLATIONS: Partial<Record<LanguageCode, Record<string, string>>> = {
  ar: {
    // Reason labels
    "Too expensive": "مكلف جدًا",
    "Not using it enough": "لا أستخدمه بما يكفي",
    "Missing a feature I need": "تنقصه ميزة أحتاجها",
    "Found a better app": "وجدت تطبيقًا أفضل",
    "Bugs or technical problems": "أخطاء أو مشاكل تقنية",
    "Privacy concerns": "مخاوف تتعلق بالخصوصية",
    "Not using the app": "لا أستخدم التطبيق",
    "Too complicated to use": "معقد جدًا في الاستخدام",
    "I have another account": "لدي حساب آخر",
    "Missing features I need": "تنقصه ميزات أحتاجها",
    // Survey chrome
    "Continue to cancel": "المتابعة للإلغاء",
    "Keep my Pro": "الاحتفاظ بـ Pro",
    "Delete account": "حذف الحساب",
    // Save cards
    "Pro is free right now": "Pro مجاني الآن",
    "Everyone has full Pro free until 1 October — you will not be charged before then. Cancelling now just turns it off early.":
      "الجميع يحصل على Pro الكامل مجانًا حتى 1 أكتوبر — لن يتم تحصيل أي رسوم منك قبل ذلك. الإلغاء الآن سيوقفه مبكرًا فقط.",
    "Have 30 days on us": "احصل على 30 يومًا على حسابنا",
    "Keep everything unlocked, free, for another 30 days. No charge, and you can still cancel any time.":
      "أبقِ كل شيء مفتوحًا مجانًا لمدة 30 يومًا إضافية. بلا رسوم، ويمكنك الإلغاء في أي وقت.",
    "Keep Pro free for 30 days": "احتفظ بـ Pro مجانًا لمدة 30 يومًا",
    "One setup most people missed": "إعداد واحد فاته معظم الناس",
    "Auto-Save quietly moves spare change toward your goals — it is the feature people say made Stash click. Two taps to switch on.":
      "يحرّك Auto-Save بهدوء الفكة الزائدة نحو أهدافك — إنها الميزة التي يقول الناس إنها جعلت Stash منطقيًا بالنسبة لهم. نقرتان فقط لتفعيلها.",
    "Try Auto-Save": "جرّب Auto-Save",
    "It might already be here": "ربما تكون موجودة هنا بالفعل",
    "Statement scanning, split bills and the Solon voice assistant are easy to miss. See everything Pro includes before you go.":
      "مسح كشوف الحساب وتقسيم الفواتير ومساعد Solon الصوتي أمور يسهل تفويتها. اطّلع على كل ما يشمله Pro قبل أن تذهب.",
    "See all features": "عرض كل الميزات",
    "Let us fix it": "دعنا نصلحها",
    "Bugs are on us. Email support and a human will look at it — and your next 30 days of Pro are free as an apology.":
      "الأخطاء مسؤوليتنا. راسل الدعم وسيتابعها شخص حقيقي — وستحصل على 30 يومًا القادمة من Pro مجانًا كاعتذار.",
    "Bugs are on us. Email support and a human will look at it.":
      "الأخطاء مسؤوليتنا. راسل الدعم وسيتابعها شخص حقيقي.",
    "Delete my account": "حذف حسابي",
    "Ask Atlas anything": "اسأل Atlas عن أي شيء",
    "Atlas knows every corner of the app — ask it how to do something in plain words and it will walk you there.":
      "يعرف Atlas كل زاوية في التطبيق — اسأله بكلماتك البسيطة كيف تفعل شيئًا وسيرشدك إليه.",
    "You can just sign out": "يمكنك ببساطة تسجيل الخروج",
    "If you have another account, signing out and back in with it keeps this one intact — deleting erases everything here forever.":
      "إذا كان لديك حساب آخر، فإن تسجيل الخروج والدخول به يبقي هذا الحساب سليمًا — أما الحذف فيمحو كل شيء هنا إلى الأبد.",
    "Sign out instead": "تسجيل الخروج بدلًا من ذلك",
    "Tell us what is missing": "أخبرنا بما هو مفقود",
    "Feature requests from leaving users get read first. One email and it lands in front of the team.":
      "تُقرأ طلبات الميزات من المستخدمين المغادرين أولًا. رسالة واحدة وتصل مباشرة إلى الفريق.",
    "One thing before you go": "شيء واحد قبل أن تذهب",
    "Deleting your account does not cancel your Stash Pro subscription — manage or cancel it from your App Store settings so you are not billed again.":
      "حذف حسابك لا يُلغي اشتراكك في Stash Pro — أدره أو ألغِه من إعدادات App Store حتى لا تُحاسَب مرة أخرى.",
    "Manage subscription": "إدارة الاشتراك",
    // Alerts
    "You are all set": "كل شيء جاهز",
    "Pro stays unlocked for the next 30 days, free. Nothing else changes.":
      "سيبقى Pro مفتوحًا للأيام الـ30 القادمة مجانًا. لا شيء آخر سيتغير.",
    "Pro is already active": "Pro مُفعّل بالفعل",
    "Your Pro access already runs past this offer, so there is nothing to add.":
      "وصولك إلى Pro يمتد بالفعل إلى ما بعد هذا العرض، لذا لا يوجد شيء لإضافته.",
    "We could not apply the extension. Please try again, or email support.":
      "تعذّر تطبيق التمديد. حاول مرة أخرى أو راسل الدعم.",
  },
  de: {
    // Reason labels
    "Too expensive": "Zu teuer",
    "Not using it enough": "Nutze es zu wenig",
    "Missing a feature I need": "Mir fehlt eine Funktion, die ich brauche",
    "Found a better app": "Bessere App gefunden",
    "Bugs or technical problems": "Fehler oder technische Probleme",
    "Privacy concerns": "Datenschutzbedenken",
    "Not using the app": "Ich nutze die App nicht",
    "Too complicated to use": "Zu kompliziert in der Nutzung",
    "I have another account": "Ich habe ein weiteres Konto",
    "Missing features I need": "Mir fehlen Funktionen, die ich brauche",
    // Survey chrome
    "Continue to cancel": "Weiter zur Kündigung",
    "Keep my Pro": "Pro behalten",
    "Delete account": "Konto löschen",
    // Save cards
    "Pro is free right now": "Pro ist gerade kostenlos",
    "Everyone has full Pro free until 1 October — you will not be charged before then. Cancelling now just turns it off early.":
      "Alle haben bis zum 1. Oktober kostenlos vollen Zugriff auf Pro — bis dahin wird dir nichts berechnet. Wenn du jetzt kündigst, schaltest du es nur früher ab.",
    "Have 30 days on us": "30 Tage gehen auf uns",
    "Keep everything unlocked, free, for another 30 days. No charge, and you can still cancel any time.":
      "Behalte alles freigeschaltet, kostenlos, für weitere 30 Tage. Keine Kosten, und du kannst jederzeit kündigen.",
    "Keep Pro free for 30 days": "Pro 30 Tage kostenlos behalten",
    "One setup most people missed": "Eine Einstellung, die die meisten übersehen haben",
    "Auto-Save quietly moves spare change toward your goals — it is the feature people say made Stash click. Two taps to switch on.":
      "Auto-Save schiebt dein Kleingeld ganz nebenbei zu deinen Zielen — das ist die Funktion, bei der Leute sagen, dass Stash für sie „Klick“ gemacht hat. Zwei Taps zum Einschalten.",
    "Try Auto-Save": "Auto-Save ausprobieren",
    "It might already be here": "Es könnte schon da sein",
    "Statement scanning, split bills and the Solon voice assistant are easy to miss. See everything Pro includes before you go.":
      "Kontoauszug-Scan, geteilte Rechnungen und der Sprachassistent Solon gehen leicht unter. Sieh dir alles an, was Pro bietet, bevor du gehst.",
    "See all features": "Alle Funktionen ansehen",
    "Let us fix it": "Lass uns das reparieren",
    "Bugs are on us. Email support and a human will look at it — and your next 30 days of Pro are free as an apology.":
      "Fehler gehen auf unsere Kappe. Schreib dem Support, und ein Mensch schaut sich das an — und deine nächsten 30 Tage Pro sind als Entschuldigung kostenlos.",
    "Bugs are on us. Email support and a human will look at it.":
      "Fehler gehen auf unsere Kappe. Schreib dem Support, und ein Mensch schaut sich das an.",
    "Delete my account": "Mein Konto löschen",
    "Ask Atlas anything": "Frag Atlas alles",
    "Atlas knows every corner of the app — ask it how to do something in plain words and it will walk you there.":
      "Atlas kennt jeden Winkel der App — frag ihn in einfachen Worten, wie man etwas macht, und er führt dich dorthin.",
    "You can just sign out": "Du kannst dich auch einfach abmelden",
    "If you have another account, signing out and back in with it keeps this one intact — deleting erases everything here forever.":
      "Wenn du ein weiteres Konto hast, bleibt dieses hier unangetastet, wenn du dich abmeldest und mit dem anderen anmeldest — Löschen entfernt hier alles für immer.",
    "Sign out instead": "Stattdessen abmelden",
    "Tell us what is missing": "Sag uns, was fehlt",
    "Feature requests from leaving users get read first. One email and it lands in front of the team.":
      "Feature-Wünsche von Nutzern, die gehen, werden zuerst gelesen. Eine E-Mail, und sie landet direkt beim Team.",
    "One thing before you go": "Noch eine Sache, bevor du gehst",
    "Deleting your account does not cancel your Stash Pro subscription — manage or cancel it from your App Store settings so you are not billed again.":
      "Das Löschen deines Kontos kündigt dein Stash Pro-Abo nicht — verwalte oder kündige es in deinen App-Store-Einstellungen, damit du nicht erneut belastet wirst.",
    "Manage subscription": "Abo verwalten",
    // Alerts
    "You are all set": "Du bist startklar",
    "Pro stays unlocked for the next 30 days, free. Nothing else changes.":
      "Pro bleibt für die nächsten 30 Tage kostenlos freigeschaltet. Sonst ändert sich nichts.",
    "Pro is already active": "Pro ist bereits aktiv",
    "Your Pro access already runs past this offer, so there is nothing to add.":
      "Dein Pro-Zugang läuft bereits über dieses Angebot hinaus, es gibt also nichts hinzuzufügen.",
    "We could not apply the extension. Please try again, or email support.":
      "Wir konnten die Verlängerung nicht anwenden. Bitte versuche es erneut oder kontaktiere den Support.",
  },
  fr: {
    // Reason labels
    "Too expensive": "Trop cher",
    "Not using it enough": "Je ne l'utilise pas assez",
    "Missing a feature I need": "Il manque une fonctionnalité dont j'ai besoin",
    "Found a better app": "J'ai trouvé une meilleure appli",
    "Bugs or technical problems": "Bugs ou problèmes techniques",
    "Privacy concerns": "Préoccupations liées à la confidentialité",
    "Not using the app": "Je n'utilise pas l'appli",
    "Too complicated to use": "Trop compliqué à utiliser",
    "I have another account": "J'ai un autre compte",
    "Missing features I need": "Il manque des fonctionnalités dont j'ai besoin",
    // Survey chrome
    "Continue to cancel": "Continuer l'annulation",
    "Keep my Pro": "Garder mon Pro",
    "Delete account": "Supprimer le compte",
    // Save cards
    "Pro is free right now": "Pro est gratuit en ce moment",
    "Everyone has full Pro free until 1 October — you will not be charged before then. Cancelling now just turns it off early.":
      "Tout le monde a Pro complet gratuitement jusqu'au 1er octobre — tu ne seras pas facturé avant. Annuler maintenant ne fait que le désactiver plus tôt.",
    "Have 30 days on us": "30 jours offerts par nous",
    "Keep everything unlocked, free, for another 30 days. No charge, and you can still cancel any time.":
      "Garde tout débloqué, gratuitement, pendant 30 jours de plus. Sans frais, et tu peux toujours annuler à tout moment.",
    "Keep Pro free for 30 days": "Garder Pro gratuit pendant 30 jours",
    "One setup most people missed": "Un réglage que la plupart des gens ont manqué",
    "Auto-Save quietly moves spare change toward your goals — it is the feature people say made Stash click. Two taps to switch on.":
      "Auto-Save déplace discrètement ta petite monnaie vers tes objectifs — c'est la fonctionnalité dont les gens disent qu'elle a fait « cliquer » Stash pour eux. Deux appuis pour l'activer.",
    "Try Auto-Save": "Essayer Auto-Save",
    "It might already be here": "C'est peut-être déjà là",
    "Statement scanning, split bills and the Solon voice assistant are easy to miss. See everything Pro includes before you go.":
      "La numérisation de relevés, le partage de factures et l'assistant vocal Solon sont faciles à manquer. Découvre tout ce que Pro inclut avant de partir.",
    "See all features": "Voir toutes les fonctionnalités",
    "Let us fix it": "Laisse-nous le réparer",
    "Bugs are on us. Email support and a human will look at it — and your next 30 days of Pro are free as an apology.":
      "Les bugs, c'est notre responsabilité. Envoie un e-mail au support et une personne s'en occupera — et tes 30 prochains jours de Pro sont gratuits en guise d'excuses.",
    "Bugs are on us. Email support and a human will look at it.":
      "Les bugs, c'est notre responsabilité. Envoie un e-mail au support et une personne s'en occupera.",
    "Delete my account": "Supprimer mon compte",
    "Ask Atlas anything": "Demande tout à Atlas",
    "Atlas knows every corner of the app — ask it how to do something in plain words and it will walk you there.":
      "Atlas connaît chaque recoin de l'appli — demande-lui simplement comment faire quelque chose et il t'y guidera.",
    "You can just sign out": "Tu peux simplement te déconnecter",
    "If you have another account, signing out and back in with it keeps this one intact — deleting erases everything here forever.":
      "Si tu as un autre compte, te déconnecter puis te reconnecter avec celui-ci laisse ce compte-ci intact — supprimer efface tout ici pour toujours.",
    "Sign out instead": "Se déconnecter à la place",
    "Tell us what is missing": "Dites-nous ce qui manque",
    "Feature requests from leaving users get read first. One email and it lands in front of the team.":
      "Les demandes de fonctionnalités des utilisateurs qui partent sont lues en priorité. Un e-mail et elle arrive directement devant l'équipe.",
    "One thing before you go": "Une dernière chose avant de partir",
    "Deleting your account does not cancel your Stash Pro subscription — manage or cancel it from your App Store settings so you are not billed again.":
      "Supprimer ton compte n'annule pas ton abonnement Stash Pro — gère-le ou annule-le depuis les réglages de l'App Store pour ne pas être facturé de nouveau.",
    "Manage subscription": "Gérer l'abonnement",
    // Alerts
    "You are all set": "Tout est prêt",
    "Pro stays unlocked for the next 30 days, free. Nothing else changes.":
      "Pro reste débloqué gratuitement pendant les 30 prochains jours. Rien d'autre ne change.",
    "Pro is already active": "Pro est déjà actif",
    "Your Pro access already runs past this offer, so there is nothing to add.":
      "Ton accès Pro va déjà au-delà de cette offre, il n'y a donc rien à ajouter.",
    "We could not apply the extension. Please try again, or email support.":
      "Nous n'avons pas pu appliquer la prolongation. Réessaie ou contacte le support.",
  },
  es: {
    // Reason labels
    "Too expensive": "Demasiado caro",
    "Not using it enough": "No lo uso lo suficiente",
    "Missing a feature I need": "Le falta una función que necesito",
    "Found a better app": "Encontré una app mejor",
    "Bugs or technical problems": "Errores o problemas técnicos",
    "Privacy concerns": "Preocupaciones de privacidad",
    "Not using the app": "No uso la app",
    "Too complicated to use": "Demasiado complicada de usar",
    "I have another account": "Tengo otra cuenta",
    "Missing features I need": "Le faltan funciones que necesito",
    // Survey chrome
    "Continue to cancel": "Continuar con la cancelación",
    "Keep my Pro": "Mantener mi Pro",
    "Delete account": "Eliminar cuenta",
    // Save cards
    "Pro is free right now": "Pro es gratis ahora mismo",
    "Everyone has full Pro free until 1 October — you will not be charged before then. Cancelling now just turns it off early.":
      "Todo el mundo tiene Pro completo gratis hasta el 1 de octubre — no se te cobrará antes de esa fecha. Cancelar ahora solo lo desactiva antes de tiempo.",
    "Have 30 days on us": "30 días van por nuestra cuenta",
    "Keep everything unlocked, free, for another 30 days. No charge, and you can still cancel any time.":
      "Mantén todo desbloqueado, gratis, 30 días más. Sin coste, y puedes cancelar cuando quieras.",
    "Keep Pro free for 30 days": "Mantener Pro gratis 30 días",
    "One setup most people missed": "Un ajuste que la mayoría se perdió",
    "Auto-Save quietly moves spare change toward your goals — it is the feature people say made Stash click. Two taps to switch on.":
      "Auto-Save mueve discretamente el cambio suelto hacia tus metas — es la función que la gente dice que hizo que Stash encajara. Dos toques para activarla.",
    "Try Auto-Save": "Probar Auto-Save",
    "It might already be here": "Puede que ya esté aquí",
    "Statement scanning, split bills and the Solon voice assistant are easy to miss. See everything Pro includes before you go.":
      "El escaneo de extractos, dividir cuentas y el asistente de voz Solon son fáciles de pasar por alto. Mira todo lo que incluye Pro antes de irte.",
    "See all features": "Ver todas las funciones",
    "Let us fix it": "Déjanos arreglarlo",
    "Bugs are on us. Email support and a human will look at it — and your next 30 days of Pro are free as an apology.":
      "Los errores son cosa nuestra. Escribe a soporte y una persona lo revisará — y tus próximos 30 días de Pro son gratis como disculpa.",
    "Bugs are on us. Email support and a human will look at it.":
      "Los errores son cosa nuestra. Escribe a soporte y una persona lo revisará.",
    "Delete my account": "Eliminar mi cuenta",
    "Ask Atlas anything": "Pregúntale a Atlas lo que sea",
    "Atlas knows every corner of the app — ask it how to do something in plain words and it will walk you there.":
      "Atlas conoce cada rincón de la app — pregúntale con tus propias palabras cómo hacer algo y te guiará hasta allí.",
    "You can just sign out": "Simplemente puedes cerrar sesión",
    "If you have another account, signing out and back in with it keeps this one intact — deleting erases everything here forever.":
      "Si tienes otra cuenta, cerrar sesión y volver a entrar con ella deja esta cuenta intacta — eliminarla borra todo aquí para siempre.",
    "Sign out instead": "Cerrar sesión en su lugar",
    "Tell us what is missing": "Cuéntanos qué falta",
    "Feature requests from leaving users get read first. One email and it lands in front of the team.":
      "Las solicitudes de funciones de usuarios que se van se leen primero. Un correo y llega directo al equipo.",
    "One thing before you go": "Una cosa antes de irte",
    "Deleting your account does not cancel your Stash Pro subscription — manage or cancel it from your App Store settings so you are not billed again.":
      "Eliminar tu cuenta no cancela tu suscripción a Stash Pro — gestiónala o cancélala desde los ajustes de la App Store para que no se te vuelva a cobrar.",
    "Manage subscription": "Gestionar suscripción",
    // Alerts
    "You are all set": "Ya está todo listo",
    "Pro stays unlocked for the next 30 days, free. Nothing else changes.":
      "Pro se mantiene desbloqueado los próximos 30 días, gratis. Nada más cambia.",
    "Pro is already active": "Pro ya está activo",
    "Your Pro access already runs past this offer, so there is nothing to add.":
      "Tu acceso a Pro ya se extiende más allá de esta oferta, así que no hay nada que añadir.",
    "We could not apply the extension. Please try again, or email support.":
      "No pudimos aplicar la ampliación. Inténtalo de nuevo o escribe a soporte.",
  },
  it: {
    // Reason labels
    "Too expensive": "Troppo caro",
    "Not using it enough": "Non lo uso abbastanza",
    "Missing a feature I need": "Manca una funzione di cui ho bisogno",
    "Found a better app": "Ho trovato un'app migliore",
    "Bugs or technical problems": "Bug o problemi tecnici",
    "Privacy concerns": "Preoccupazioni sulla privacy",
    "Not using the app": "Non uso l'app",
    "Too complicated to use": "Troppo complicata da usare",
    "I have another account": "Ho un altro account",
    "Missing features I need": "Mancano funzioni di cui ho bisogno",
    // Survey chrome
    "Continue to cancel": "Continua con l'annullamento",
    "Keep my Pro": "Mantieni il mio Pro",
    "Delete account": "Elimina account",
    // Save cards
    "Pro is free right now": "Pro è gratis in questo momento",
    "Everyone has full Pro free until 1 October — you will not be charged before then. Cancelling now just turns it off early.":
      "Tutti hanno Pro completo gratis fino al 1° ottobre — non ti verrà addebitato nulla prima di allora. Annullare ora lo disattiva solo in anticipo.",
    "Have 30 days on us": "30 giorni offerti da noi",
    "Keep everything unlocked, free, for another 30 days. No charge, and you can still cancel any time.":
      "Mantieni tutto sbloccato, gratis, per altri 30 giorni. Nessun addebito, e puoi comunque annullare quando vuoi.",
    "Keep Pro free for 30 days": "Mantieni Pro gratis per 30 giorni",
    "One setup most people missed": "Un'impostazione che la maggior parte si è persa",
    "Auto-Save quietly moves spare change toward your goals — it is the feature people say made Stash click. Two taps to switch on.":
      "Auto-Save sposta silenziosamente gli spiccioli verso i tuoi obiettivi — è la funzione che, secondo le persone, ha fatto scattare la scintilla con Stash. Due tocchi per attivarla.",
    "Try Auto-Save": "Prova Auto-Save",
    "It might already be here": "Potrebbe già essere qui",
    "Statement scanning, split bills and the Solon voice assistant are easy to miss. See everything Pro includes before you go.":
      "La scansione degli estratti conto, la divisione dei conti e l'assistente vocale Solon sono facili da perdere. Scopri tutto ciò che include Pro prima di andare.",
    "See all features": "Vedi tutte le funzioni",
    "Let us fix it": "Lascia che lo sistemiamo",
    "Bugs are on us. Email support and a human will look at it — and your next 30 days of Pro are free as an apology.":
      "I bug sono un nostro problema. Scrivi all'assistenza e una persona reale se ne occuperà — e i tuoi prossimi 30 giorni di Pro sono gratis come scuse.",
    "Bugs are on us. Email support and a human will look at it.":
      "I bug sono un nostro problema. Scrivi all'assistenza e una persona reale se ne occuperà.",
    "Delete my account": "Elimina il mio account",
    "Ask Atlas anything": "Chiedi ad Atlas qualsiasi cosa",
    "Atlas knows every corner of the app — ask it how to do something in plain words and it will walk you there.":
      "Atlas conosce ogni angolo dell'app — chiedigli con parole semplici come fare qualcosa e ti ci accompagnerà.",
    "You can just sign out": "Puoi semplicemente disconnetterti",
    "If you have another account, signing out and back in with it keeps this one intact — deleting erases everything here forever.":
      "Se hai un altro account, disconnetterti e accedere di nuovo con quello lascia questo intatto — eliminarlo cancella tutto qui per sempre.",
    "Sign out instead": "Disconnetti invece",
    "Tell us what is missing": "Dicci cosa manca",
    "Feature requests from leaving users get read first. One email and it lands in front of the team.":
      "Le richieste di funzioni degli utenti che se ne vanno vengono lette per prime. Un'e-mail e arriva dritta al team.",
    "One thing before you go": "Un'ultima cosa prima di andare",
    "Deleting your account does not cancel your Stash Pro subscription — manage or cancel it from your App Store settings so you are not billed again.":
      "L'eliminazione del tuo account non annulla il tuo abbonamento a Stash Pro — gestiscilo o annullalo dalle impostazioni dell'App Store per non essere addebitato di nuovo.",
    "Manage subscription": "Gestisci abbonamento",
    // Alerts
    "You are all set": "Sei a posto",
    "Pro stays unlocked for the next 30 days, free. Nothing else changes.":
      "Pro resta sbloccato gratis per i prossimi 30 giorni. Nient'altro cambia.",
    "Pro is already active": "Pro è già attivo",
    "Your Pro access already runs past this offer, so there is nothing to add.":
      "Il tuo accesso a Pro va già oltre questa offerta, quindi non c'è nulla da aggiungere.",
    "We could not apply the extension. Please try again, or email support.":
      "Non siamo riusciti ad applicare l'estensione. Riprova oppure scrivi all'assistenza.",
  },
  nl: {
    // Reason labels
    "Too expensive": "Te duur",
    "Not using it enough": "Gebruik het te weinig",
    "Missing a feature I need": "Mist een functie die ik nodig heb",
    "Found a better app": "Betere app gevonden",
    "Bugs or technical problems": "Bugs of technische problemen",
    "Privacy concerns": "Zorgen over privacy",
    "Not using the app": "Ik gebruik de app niet",
    "Too complicated to use": "Te ingewikkeld in gebruik",
    "I have another account": "Ik heb nog een account",
    "Missing features I need": "Mist functies die ik nodig heb",
    // Survey chrome
    "Continue to cancel": "Doorgaan met opzeggen",
    "Keep my Pro": "Mijn Pro behouden",
    "Delete account": "Account verwijderen",
    // Save cards
    "Pro is free right now": "Pro is nu gratis",
    "Everyone has full Pro free until 1 October — you will not be charged before then. Cancelling now just turns it off early.":
      "Iedereen heeft volledige Pro gratis tot 1 oktober — je wordt pas daarna in rekening gebracht. Nu opzeggen zet het alleen eerder uit.",
    "Have 30 days on us": "30 dagen van ons cadeau",
    "Keep everything unlocked, free, for another 30 days. No charge, and you can still cancel any time.":
      "Houd alles gratis ontgrendeld voor nog eens 30 dagen. Geen kosten, en je kunt nog altijd op elk moment opzeggen.",
    "Keep Pro free for 30 days": "Pro 30 dagen gratis houden",
    "One setup most people missed": "Eén instelling die de meesten misten",
    "Auto-Save quietly moves spare change toward your goals — it is the feature people say made Stash click. Two taps to switch on.":
      "Auto-Save verplaatst je wisselgeld stilletjes naar je doelen — het is de functie waarvan mensen zeggen dat die Stash voor hen liet klikken. Twee tikjes om aan te zetten.",
    "Try Auto-Save": "Probeer Auto-Save",
    "It might already be here": "Het staat er misschien al",
    "Statement scanning, split bills and the Solon voice assistant are easy to miss. See everything Pro includes before you go.":
      "Afschriften scannen, rekeningen splitsen en de spraakassistent Solon zijn makkelijk over het hoofd te zien. Bekijk alles wat Pro biedt voordat je gaat.",
    "See all features": "Bekijk alle functies",
    "Let us fix it": "Laat ons het oplossen",
    "Bugs are on us. Email support and a human will look at it — and your next 30 days of Pro are free as an apology.":
      "Bugs zijn onze verantwoordelijkheid. Mail support en een mens bekijkt het — en je volgende 30 dagen Pro zijn gratis als excuus.",
    "Bugs are on us. Email support and a human will look at it.":
      "Bugs zijn onze verantwoordelijkheid. Mail support en een mens bekijkt het.",
    "Delete my account": "Mijn account verwijderen",
    "Ask Atlas anything": "Vraag Atlas van alles",
    "Atlas knows every corner of the app — ask it how to do something in plain words and it will walk you there.":
      "Atlas kent elke hoek van de app — vraag in gewone taal hoe je iets doet en hij leidt je erheen.",
    "You can just sign out": "Je kunt ook gewoon uitloggen",
    "If you have another account, signing out and back in with it keeps this one intact — deleting erases everything here forever.":
      "Als je een ander account hebt, blijft dit account intact als je uitlogt en daarmee weer inlogt — verwijderen wist alles hier voorgoed.",
    "Sign out instead": "In plaats daarvan uitloggen",
    "Tell us what is missing": "Vertel ons wat je mist",
    "Feature requests from leaving users get read first. One email and it lands in front of the team.":
      "Functieverzoeken van vertrekkende gebruikers worden als eerste gelezen. Eén e-mail en het ligt direct bij het team.",
    "One thing before you go": "Nog één ding voordat je gaat",
    "Deleting your account does not cancel your Stash Pro subscription — manage or cancel it from your App Store settings so you are not billed again.":
      "Je account verwijderen zegt je Stash Pro-abonnement niet op — beheer of zeg het op via je App Store-instellingen, zodat je niet opnieuw wordt afgeschreven.",
    "Manage subscription": "Abonnement beheren",
    // Alerts
    "You are all set": "Je bent helemaal klaar",
    "Pro stays unlocked for the next 30 days, free. Nothing else changes.":
      "Pro blijft de komende 30 dagen gratis ontgrendeld. Verder verandert er niets.",
    "Pro is already active": "Pro is al actief",
    "Your Pro access already runs past this offer, so there is nothing to add.":
      "Je Pro-toegang loopt al langer door dan dit aanbod, dus er is niets toe te voegen.",
    "We could not apply the extension. Please try again, or email support.":
      "We konden de verlenging niet toepassen. Probeer het opnieuw of mail support.",
  },
  tr: {
    // Reason labels
    "Too expensive": "Çok pahalı",
    "Not using it enough": "Yeterince kullanmıyorum",
    "Missing a feature I need": "İhtiyacım olan bir özellik eksik",
    "Found a better app": "Daha iyi bir uygulama buldum",
    "Bugs or technical problems": "Hatalar veya teknik sorunlar",
    "Privacy concerns": "Gizlilik endişeleri",
    "Not using the app": "Uygulamayı kullanmıyorum",
    "Too complicated to use": "Kullanımı çok karmaşık",
    "I have another account": "Başka bir hesabım var",
    "Missing features I need": "İhtiyacım olan özellikler eksik",
    // Survey chrome
    "Continue to cancel": "İptale devam et",
    "Keep my Pro": "Pro'mu koru",
    "Delete account": "Hesabı sil",
    // Save cards
    "Pro is free right now": "Pro şu anda ücretsiz",
    "Everyone has full Pro free until 1 October — you will not be charged before then. Cancelling now just turns it off early.":
      "Herkes 1 Ekim'e kadar tam Pro'ya ücretsiz sahip — o zamana kadar senden ücret alınmayacak. Şimdi iptal etmek sadece erkenden kapatmış olur.",
    "Have 30 days on us": "30 gün bizden",
    "Keep everything unlocked, free, for another 30 days. No charge, and you can still cancel any time.":
      "Her şeyi 30 gün daha ücretsiz açık tut. Ücret yok ve istediğin zaman yine iptal edebilirsin.",
    "Keep Pro free for 30 days": "Pro'yu 30 gün ücretsiz tut",
    "One setup most people missed": "Çoğu kişinin kaçırdığı bir ayar",
    "Auto-Save quietly moves spare change toward your goals — it is the feature people say made Stash click. Two taps to switch on.":
      "Auto-Save, bozuk paranı sessizce hedeflerine taşır — insanların Stash'i anlamlı kıldığını söylediği özellik bu. Açmak için sadece iki dokunuş yeter.",
    "Try Auto-Save": "Auto-Save'i dene",
    "It might already be here": "Belki de zaten burada",
    "Statement scanning, split bills and the Solon voice assistant are easy to miss. See everything Pro includes before you go.":
      "Ekstre tarama, hesap bölüşme ve sesli asistan Solon kolayca gözden kaçabilir. Gitmeden önce Pro'nun sunduğu her şeye göz at.",
    "See all features": "Tüm özellikleri gör",
    "Let us fix it": "Düzeltmemize izin ver",
    "Bugs are on us. Email support and a human will look at it — and your next 30 days of Pro are free as an apology.":
      "Hatalar bizim sorumluluğumuz. Destek ekibine e-posta at, gerçek biri ilgilenecek — ve özür olarak sonraki 30 gün Pro'n ücretsiz.",
    "Bugs are on us. Email support and a human will look at it.":
      "Hatalar bizim sorumluluğumuz. Destek ekibine e-posta at, gerçek biri ilgilenecek.",
    "Delete my account": "Hesabımı sil",
    "Ask Atlas anything": "Atlas'a her şeyi sor",
    "Atlas knows every corner of the app — ask it how to do something in plain words and it will walk you there.":
      "Atlas uygulamanın her köşesini bilir — bir şeyi nasıl yapacağını sade sözlerle sor, seni oraya götürsün.",
    "You can just sign out": "Sadece oturumu kapatabilirsin",
    "If you have another account, signing out and back in with it keeps this one intact — deleting erases everything here forever.":
      "Başka bir hesabın varsa, oturumu kapatıp onunla tekrar girmek bu hesabı olduğu gibi bırakır — silmek buradaki her şeyi sonsuza dek yok eder.",
    "Sign out instead": "Bunun yerine oturumu kapat",
    "Tell us what is missing": "Bize neyin eksik olduğunu söyle",
    "Feature requests from leaving users get read first. One email and it lands in front of the team.":
      "Ayrılan kullanıcılardan gelen özellik istekleri önce okunur. Tek bir e-posta ve doğrudan ekibin önüne düşer.",
    "One thing before you go": "Gitmeden önce bir şey daha",
    "Deleting your account does not cancel your Stash Pro subscription — manage or cancel it from your App Store settings so you are not billed again.":
      "Hesabını silmek Stash Pro aboneliğini iptal etmez — tekrar ücretlendirilmemek için App Store ayarlarından yönet veya iptal et.",
    "Manage subscription": "Aboneliği yönet",
    // Alerts
    "You are all set": "Her şey hazır",
    "Pro stays unlocked for the next 30 days, free. Nothing else changes.":
      "Pro, önümüzdeki 30 gün boyunca ücretsiz açık kalır. Başka hiçbir şey değişmez.",
    "Pro is already active": "Pro zaten etkin",
    "Your Pro access already runs past this offer, so there is nothing to add.":
      "Pro erişimin zaten bu teklifin ötesine geçiyor, yani eklenecek bir şey yok.",
    "We could not apply the extension. Please try again, or email support.":
      "Uzatmayı uygulayamadık. Lütfen tekrar dene ya da destek ekibine e-posta at.",
  },
};
