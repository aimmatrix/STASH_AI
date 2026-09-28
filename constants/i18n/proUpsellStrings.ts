// constants/i18n/proUpsellStrings.ts
//
// Copy for the shared Pro upsell surfaces (2026-09-28):
//   - lib/proOfferCopy.ts: the button label + price line under it, used by
//     ProUpsellPanel wherever it renders (Atlas out-of-chats panel, ProGate,
//     the Pro sheet).
//   - lib/proUpsell.ts (PRO_UPSELL_SHEETS): the per-feature title/body/
//     fallback-link copy for the sheet a free user sees when they tap a Pro
//     action (receipt scan, bank-app scan, statement check, split-bill scan,
//     Atlas nearby, voice).
//   - app/assistant/[id].tsx: the out-of-free-chats docked panel copy and the
//     "1 free chat left today" counter.
//
// English-source-keyed like every other module here (see autoStrings.ts for
// the merge order). {days}, {price} and {time} stay verbatim; they are filled
// after translation. "Pro" and "Atlas" are names and are never translated.
//
// "Not now", "Close" and "PRO" are already generic sources (bulkStrings.ts /
// splitBillStrings.ts / supplementalStrings.ts), and "Type it instead" is
// already owned by onboardingSpendStrings.ts (the scan-fallback chip) — none
// of the four are redeclared here — a feature module may only add its own
// sources (__tests__/i18nFeatureModuleGenericKeys.test.ts).

import type { LanguageCode } from './languages';

/** Every English source string this module translates. */
export const PRO_UPSELL_UI_STRINGS = [
    'Go Pro',
    'Try Pro free for {days} days',
    'Then {price} a year. Cancel anytime.',
    'Then {price} a month. Cancel anytime.',
    '{price} a year. Cancel anytime.',
    '{price} a month. Cancel anytime.',
    '{price}, paid once.',
    'Snap the receipt, skip the typing',
    'Receipt scanning is part of Pro. Take a photo and the amount, shop and date fill themselves.',
    'Type it in instead',
    "You've used your free scan",
    'Go Pro to scan your bank app any time. Screenshot the list and every payment is logged for you.',
    "You've used your free statement checks",
    'Go Pro to check every statement you upload and see the full breakdown of your score.',
    'Let the AI split the receipt',
    'Snap it and we list who had what, with service shared fairly. Splitting by hand stays free.',
    'Split it by hand',
    'Find places that fit your budget',
    'Atlas suggests real spots near you, with prices that fit what you have left.',
    'Talk to Atlas out loud',
    'Voice is part of Pro. Ask by speaking and hear the answer back.',
    "That's your 5 free chats for today",
    'Go Pro to keep chatting now, or come back in {time}.',
    'Go Pro to keep chatting now, or come back later.',
    'Sends when you go Pro',
    '1 free chat left today',
] as const;

export const PRO_UPSELL_TRANSLATIONS: Partial<Record<LanguageCode, Record<string, string>>> = {
    ar: {
        'Go Pro': 'فعّل Pro',
        'Try Pro free for {days} days': 'جرّب Pro مجانًا لمدة {days} أيام',
        'Then {price} a year. Cancel anytime.': 'ثم {price} في السنة. ألغِ في أي وقت.',
        'Then {price} a month. Cancel anytime.': 'ثم {price} في الشهر. ألغِ في أي وقت.',
        '{price} a year. Cancel anytime.': '{price} في السنة. ألغِ في أي وقت.',
        '{price} a month. Cancel anytime.': '{price} في الشهر. ألغِ في أي وقت.',
        '{price}, paid once.': '{price}، تُدفع مرة واحدة.',
        'Snap the receipt, skip the typing': 'التقط صورة للإيصال، وتخطَّ الكتابة',
        'Receipt scanning is part of Pro. Take a photo and the amount, shop and date fill themselves.':
            'مسح الإيصالات جزء من Pro. التقط صورة وسيُملأ المبلغ والمتجر والتاريخ تلقائيًا.',
        'Type it in instead': 'أدخلها يدويًا بدلاً من ذلك',
        "You've used your free scan": 'لقد استخدمت مسحك المجاني',
        'Go Pro to scan your bank app any time. Screenshot the list and every payment is logged for you.':
            'فعّل Pro لمسح تطبيق البنك الخاص بك في أي وقت. التقط لقطة شاشة للقائمة وسيُسجَّل كل دفع نيابةً عنك.',
        "You've used your free statement checks": 'لقد استخدمت فحوصاتك المجانية للكشف',
        'Go Pro to check every statement you upload and see the full breakdown of your score.':
            'فعّل Pro لفحص كل كشف حساب ترفعه ورؤية التفاصيل الكاملة لنتيجتك.',
        'Let the AI split the receipt': 'دع الذكاء الاصطناعي يقسم الإيصال',
        'Snap it and we list who had what, with service shared fairly. Splitting by hand stays free.':
            'التقط صورة له وسنُدرج من طلب ماذا، مع تقسيم الخدمة بعدل. التقسيم اليدوي يبقى مجانيًا.',
        'Split it by hand': 'قسّمه يدويًا',
        'Find places that fit your budget': 'ابحث عن أماكن تناسب ميزانيتك',
        'Atlas suggests real spots near you, with prices that fit what you have left.':
            'يقترح Atlas أماكن حقيقية بالقرب منك، بأسعار تناسب ما تبقى لديك.',
        'Talk to Atlas out loud': 'تحدّث إلى Atlas بصوتك',
        'Voice is part of Pro. Ask by speaking and hear the answer back.':
            'الصوت جزء من Pro. اسأل بصوتك واستمع إلى الإجابة.',
        "That's your 5 free chats for today": 'هذه محادثاتك المجانية الخمس لهذا اليوم',
        'Go Pro to keep chatting now, or come back in {time}.': 'فعّل Pro لمتابعة المحادثة الآن، أو عُد بعد {time}.',
        'Go Pro to keep chatting now, or come back later.': 'فعّل Pro لمتابعة المحادثة الآن، أو عُد لاحقًا.',
        'Sends when you go Pro': 'سيُرسَل عند تفعيل Pro',
        '1 free chat left today': 'تبقّت لك محادثة مجانية واحدة اليوم',
    },
    de: {
        'Go Pro': 'Pro holen',
        'Try Pro free for {days} days': 'Teste Pro {days} Tage lang kostenlos',
        'Then {price} a year. Cancel anytime.': 'Danach {price} pro Jahr. Jederzeit kündbar.',
        'Then {price} a month. Cancel anytime.': 'Danach {price} pro Monat. Jederzeit kündbar.',
        '{price} a year. Cancel anytime.': '{price} pro Jahr. Jederzeit kündbar.',
        '{price} a month. Cancel anytime.': '{price} pro Monat. Jederzeit kündbar.',
        '{price}, paid once.': '{price}, einmalig bezahlt.',
        'Snap the receipt, skip the typing': 'Fotografiere den Kassenbon, spar dir die Tipperei',
        'Receipt scanning is part of Pro. Take a photo and the amount, shop and date fill themselves.':
            'Kassenbon-Scan gehört zu Pro. Mach ein Foto, und Betrag, Geschäft und Datum füllen sich von selbst.',
        'Type it in instead': 'Stattdessen manuell eintragen',
        "You've used your free scan": 'Du hast deinen kostenlosen Scan schon genutzt',
        'Go Pro to scan your bank app any time. Screenshot the list and every payment is logged for you.':
            'Hol dir Pro, um deine Banking-App jederzeit zu scannen. Mach einen Screenshot der Liste, und jede Zahlung wird für dich erfasst.',
        "You've used your free statement checks": 'Du hast deine kostenlosen Kontoauszug-Checks schon genutzt',
        'Go Pro to check every statement you upload and see the full breakdown of your score.':
            'Hol dir Pro, um jeden hochgeladenen Kontoauszug zu prüfen und die volle Aufschlüsselung deines Scores zu sehen.',
        'Let the AI split the receipt': 'Lass die KI den Beleg aufteilen',
        'Snap it and we list who had what, with service shared fairly. Splitting by hand stays free.':
            'Mach ein Foto, und wir listen auf, wer was hatte — Service fair aufgeteilt. Manuell aufteilen bleibt kostenlos.',
        'Split it by hand': 'Manuell aufteilen',
        'Find places that fit your budget': 'Finde Orte, die zu deinem Budget passen',
        'Atlas suggests real spots near you, with prices that fit what you have left.':
            'Atlas schlägt echte Orte in deiner Nähe vor, mit Preisen, die zu dem passen, was dir noch bleibt.',
        'Talk to Atlas out loud': 'Sprich laut mit Atlas',
        'Voice is part of Pro. Ask by speaking and hear the answer back.':
            'Sprachsteuerung gehört zu Pro. Frag laut und hör die Antwort.',
        "That's your 5 free chats for today": 'Das waren deine 5 kostenlosen Chats für heute',
        'Go Pro to keep chatting now, or come back in {time}.': 'Hol dir Pro, um jetzt weiterzuchatten, oder komm in {time} wieder.',
        'Go Pro to keep chatting now, or come back later.': 'Hol dir Pro, um jetzt weiterzuchatten, oder komm später wieder.',
        'Sends when you go Pro': 'Wird gesendet, sobald du Pro holst',
        '1 free chat left today': 'Noch 1 kostenloser Chat heute übrig',
    },
    fr: {
        'Go Pro': 'Passer à Pro',
        'Try Pro free for {days} days': 'Essaie Pro gratuitement pendant {days} jours',
        'Then {price} a year. Cancel anytime.': 'Puis {price} par an. Résiliable à tout moment.',
        'Then {price} a month. Cancel anytime.': 'Puis {price} par mois. Résiliable à tout moment.',
        '{price} a year. Cancel anytime.': '{price} par an. Résiliable à tout moment.',
        '{price} a month. Cancel anytime.': '{price} par mois. Résiliable à tout moment.',
        '{price}, paid once.': '{price}, payé une seule fois.',
        'Snap the receipt, skip the typing': 'Prends le reçu en photo, oublie la saisie',
        'Receipt scanning is part of Pro. Take a photo and the amount, shop and date fill themselves.':
            'La numérisation des reçus fait partie de Pro. Prends une photo et le montant, le magasin et la date se remplissent tout seuls.',
        'Type it in instead': 'Le saisir à la main à la place',
        "You've used your free scan": 'Tu as utilisé ton scan gratuit',
        'Go Pro to scan your bank app any time. Screenshot the list and every payment is logged for you.':
            'Passe à Pro pour scanner ton appli bancaire à tout moment. Prends une capture d’écran de la liste, et chaque paiement est enregistré pour toi.',
        "You've used your free statement checks": 'Tu as utilisé tes vérifications de relevé gratuites',
        'Go Pro to check every statement you upload and see the full breakdown of your score.':
            'Passe à Pro pour vérifier chaque relevé que tu importes et voir le détail complet de ton score.',
        'Let the AI split the receipt': 'Laisse l’IA répartir le reçu',
        'Snap it and we list who had what, with service shared fairly. Splitting by hand stays free.':
            'Prends-le en photo et on liste qui a pris quoi, avec le service partagé équitablement. Répartir à la main reste gratuit.',
        'Split it by hand': 'Le répartir à la main',
        'Find places that fit your budget': 'Trouve des endroits adaptés à ton budget',
        'Atlas suggests real spots near you, with prices that fit what you have left.':
            'Atlas te propose de vrais endroits près de toi, avec des prix adaptés à ce qu’il te reste.',
        'Talk to Atlas out loud': 'Parle à Atlas à voix haute',
        'Voice is part of Pro. Ask by speaking and hear the answer back.':
            'La voix fait partie de Pro. Pose ta question à voix haute et écoute la réponse.',
        "That's your 5 free chats for today": 'Voilà tes 5 chats gratuits du jour',
        'Go Pro to keep chatting now, or come back in {time}.': 'Passe à Pro pour continuer à discuter maintenant, ou reviens dans {time}.',
        'Go Pro to keep chatting now, or come back later.': 'Passe à Pro pour continuer à discuter maintenant, ou reviens plus tard.',
        'Sends when you go Pro': 'S’envoie dès que tu passes à Pro',
        '1 free chat left today': 'Il te reste 1 chat gratuit aujourd’hui',
    },
    es: {
        'Go Pro': 'Hazte Pro',
        'Try Pro free for {days} days': 'Prueba Pro gratis durante {days} días',
        'Then {price} a year. Cancel anytime.': 'Después {price} al año. Cancela cuando quieras.',
        'Then {price} a month. Cancel anytime.': 'Después {price} al mes. Cancela cuando quieras.',
        '{price} a year. Cancel anytime.': '{price} al año. Cancela cuando quieras.',
        '{price} a month. Cancel anytime.': '{price} al mes. Cancela cuando quieras.',
        '{price}, paid once.': '{price}, pago único.',
        'Snap the receipt, skip the typing': 'Haz una foto del recibo y ahórrate escribir',
        'Receipt scanning is part of Pro. Take a photo and the amount, shop and date fill themselves.':
            'Escanear recibos es parte de Pro. Haz una foto y el importe, la tienda y la fecha se rellenan solos.',
        'Type it in instead': 'Escríbelo a mano en su lugar',
        "You've used your free scan": 'Ya has usado tu escaneo gratis',
        'Go Pro to scan your bank app any time. Screenshot the list and every payment is logged for you.':
            'Hazte Pro para escanear tu app bancaria cuando quieras. Haz una captura de la lista, y cada pago queda registrado por ti.',
        "You've used your free statement checks": 'Ya has usado tus comprobaciones gratuitas de extracto',
        'Go Pro to check every statement you upload and see the full breakdown of your score.':
            'Hazte Pro para revisar todos los extractos que subas y ver el desglose completo de tu puntuación.',
        'Let the AI split the receipt': 'Deja que la IA divida el recibo',
        'Snap it and we list who had what, with service shared fairly. Splitting by hand stays free.':
            'Hazle una foto y listamos quién pidió qué, con el servicio repartido de forma justa. Dividir a mano sigue siendo gratis.',
        'Split it by hand': 'Dividirlo a mano',
        'Find places that fit your budget': 'Encuentra sitios que se ajusten a tu presupuesto',
        'Atlas suggests real spots near you, with prices that fit what you have left.':
            'Atlas te sugiere sitios reales cerca de ti, con precios que encajan con lo que te queda.',
        'Talk to Atlas out loud': 'Habla con Atlas en voz alta',
        'Voice is part of Pro. Ask by speaking and hear the answer back.':
            'La voz es parte de Pro. Pregunta hablando y escucha la respuesta.',
        "That's your 5 free chats for today": 'Esos son tus 5 chats gratis de hoy',
        'Go Pro to keep chatting now, or come back in {time}.': 'Hazte Pro para seguir chateando ahora, o vuelve en {time}.',
        'Go Pro to keep chatting now, or come back later.': 'Hazte Pro para seguir chateando ahora, o vuelve más tarde.',
        'Sends when you go Pro': 'Se envía en cuanto te hagas Pro',
        '1 free chat left today': 'Te queda 1 chat gratis hoy',
    },
    it: {
        'Go Pro': 'Passa a Pro',
        'Try Pro free for {days} days': 'Prova Pro gratis per {days} giorni',
        'Then {price} a year. Cancel anytime.': 'Poi {price} all’anno. Disdici quando vuoi.',
        'Then {price} a month. Cancel anytime.': 'Poi {price} al mese. Disdici quando vuoi.',
        '{price} a year. Cancel anytime.': '{price} all’anno. Disdici quando vuoi.',
        '{price} a month. Cancel anytime.': '{price} al mese. Disdici quando vuoi.',
        '{price}, paid once.': '{price}, pagamento unico.',
        'Snap the receipt, skip the typing': 'Fotografa lo scontrino, salta la digitazione',
        'Receipt scanning is part of Pro. Take a photo and the amount, shop and date fill themselves.':
            'La scansione degli scontrini fa parte di Pro. Scatta una foto e l’importo, il negozio e la data si compilano da soli.',
        'Type it in instead': 'Inseriscilo a mano invece',
        "You've used your free scan": 'Hai già usato la tua scansione gratuita',
        'Go Pro to scan your bank app any time. Screenshot the list and every payment is logged for you.':
            'Passa a Pro per scansionare la tua app bancaria in qualsiasi momento. Fai uno screenshot dell’elenco, e ogni pagamento viene registrato per te.',
        "You've used your free statement checks": 'Hai già usato i tuoi controlli gratuiti dell’estratto conto',
        'Go Pro to check every statement you upload and see the full breakdown of your score.':
            'Passa a Pro per controllare ogni estratto conto che carichi e vedere il dettaglio completo del tuo punteggio.',
        'Let the AI split the receipt': 'Lascia che l’IA divida lo scontrino',
        'Snap it and we list who had what, with service shared fairly. Splitting by hand stays free.':
            'Scattala e elenchiamo chi ha preso cosa, con il servizio condiviso in modo equo. Dividere a mano resta gratis.',
        'Split it by hand': 'Dividerlo a mano',
        'Find places that fit your budget': 'Trova posti adatti al tuo budget',
        'Atlas suggests real spots near you, with prices that fit what you have left.':
            'Atlas ti suggerisce posti veri vicino a te, con prezzi adatti a quanto ti resta.',
        'Talk to Atlas out loud': 'Parla con Atlas ad alta voce',
        'Voice is part of Pro. Ask by speaking and hear the answer back.':
            'La voce fa parte di Pro. Chiedi a voce e ascolta la risposta.',
        "That's your 5 free chats for today": 'Sono le tue 5 chat gratuite di oggi',
        'Go Pro to keep chatting now, or come back in {time}.': 'Passa a Pro per continuare a chattare ora, oppure torna tra {time}.',
        'Go Pro to keep chatting now, or come back later.': 'Passa a Pro per continuare a chattare ora, oppure torna più tardi.',
        'Sends when you go Pro': 'Verrà inviato quando passi a Pro',
        '1 free chat left today': 'Ti resta 1 chat gratuita oggi',
    },
    nl: {
        'Go Pro': 'Ga voor Pro',
        'Try Pro free for {days} days': 'Probeer Pro {days} dagen gratis',
        'Then {price} a year. Cancel anytime.': 'Daarna {price} per jaar. Altijd opzegbaar.',
        'Then {price} a month. Cancel anytime.': 'Daarna {price} per maand. Altijd opzegbaar.',
        '{price} a year. Cancel anytime.': '{price} per jaar. Altijd opzegbaar.',
        '{price} a month. Cancel anytime.': '{price} per maand. Altijd opzegbaar.',
        '{price}, paid once.': '{price}, eenmalig betaald.',
        'Snap the receipt, skip the typing': 'Maak een foto van de bon, sla het typen over',
        'Receipt scanning is part of Pro. Take a photo and the amount, shop and date fill themselves.':
            'Bon scannen hoort bij Pro. Maak een foto en het bedrag, de winkel en de datum vullen zichzelf in.',
        'Type it in instead': 'Voer het liever zelf in',
        "You've used your free scan": 'Je hebt je gratis scan al gebruikt',
        'Go Pro to scan your bank app any time. Screenshot the list and every payment is logged for you.':
            'Ga voor Pro om je bank-app altijd te kunnen scannen. Maak een screenshot van de lijst, en elke betaling wordt voor je vastgelegd.',
        "You've used your free statement checks": 'Je hebt je gratis afschriftcontroles al gebruikt',
        'Go Pro to check every statement you upload and see the full breakdown of your score.':
            'Ga voor Pro om elk afschrift dat je uploadt te controleren en de volledige uitsplitsing van je score te zien.',
        'Let the AI split the receipt': 'Laat AI de bon verdelen',
        'Snap it and we list who had what, with service shared fairly. Splitting by hand stays free.':
            'Maak een foto en wij zetten op een rij wie wat had, met de service eerlijk verdeeld. Zelf verdelen blijft gratis.',
        'Split it by hand': 'Zelf verdelen',
        'Find places that fit your budget': 'Vind plekken die bij je budget passen',
        'Atlas suggests real spots near you, with prices that fit what you have left.':
            'Atlas stelt echte plekken bij jou in de buurt voor, met prijzen die passen bij wat je nog over hebt.',
        'Talk to Atlas out loud': 'Praat hardop met Atlas',
        'Voice is part of Pro. Ask by speaking and hear the answer back.':
            'Spraak hoort bij Pro. Stel je vraag hardop en hoor het antwoord terug.',
        "That's your 5 free chats for today": 'Dat waren je 5 gratis chats voor vandaag',
        'Go Pro to keep chatting now, or come back in {time}.': 'Ga voor Pro om nu verder te chatten, of kom over {time} terug.',
        'Go Pro to keep chatting now, or come back later.': 'Ga voor Pro om nu verder te chatten, of kom later terug.',
        'Sends when you go Pro': 'Wordt verstuurd zodra je voor Pro gaat',
        '1 free chat left today': 'Nog 1 gratis chat over vandaag',
    },
    tr: {
        'Go Pro': "Pro'ya geç",
        'Try Pro free for {days} days': "Pro'yu {days} gün ücretsiz dene",
        'Then {price} a year. Cancel anytime.': 'Sonra yılda {price}. İstediğin zaman iptal et.',
        'Then {price} a month. Cancel anytime.': 'Sonra ayda {price}. İstediğin zaman iptal et.',
        '{price} a year. Cancel anytime.': 'Yılda {price}. İstediğin zaman iptal et.',
        '{price} a month. Cancel anytime.': 'Ayda {price}. İstediğin zaman iptal et.',
        '{price}, paid once.': '{price}, tek seferlik ödeme.',
        'Snap the receipt, skip the typing': 'Fişi fotoğrafla, yazmakla uğraşma',
        'Receipt scanning is part of Pro. Take a photo and the amount, shop and date fill themselves.':
            "Fiş tarama Pro'nun bir parçası. Bir fotoğraf çek, tutar, mağaza ve tarih kendiliğinden doldurulsun.",
        'Type it in instead': 'Bunun yerine elle gir',
        "You've used your free scan": 'Ücretsiz taramanı kullandın',
        'Go Pro to scan your bank app any time. Screenshot the list and every payment is logged for you.':
            "Banka uygulamanı istediğin zaman taramak için Pro'ya geç. Listenin ekran görüntüsünü al, her ödeme senin için kaydedilsin.",
        "You've used your free statement checks": 'Ücretsiz ekstre kontrollerini kullandın',
        'Go Pro to check every statement you upload and see the full breakdown of your score.':
            "Yüklediğin her ekstreyi kontrol etmek ve puanının tam dökümünü görmek için Pro'ya geç.",
        'Let the AI split the receipt': 'Fişi yapay zekâya böldür',
        'Snap it and we list who had what, with service shared fairly. Splitting by hand stays free.':
            'Fotoğrafını çek, kimin ne aldığını listeleyelim, servis de adil şekilde paylaştırılsın. Elle bölüştürmek ücretsiz kalır.',
        'Split it by hand': 'Elle böl',
        'Find places that fit your budget': 'Bütçene uygun yerler bul',
        'Atlas suggests real spots near you, with prices that fit what you have left.':
            'Atlas, elinde kalan paraya uygun fiyatlarla yakınındaki gerçek mekânları önerir.',
        'Talk to Atlas out loud': "Atlas'la sesli konuş",
        'Voice is part of Pro. Ask by speaking and hear the answer back.':
            "Sesli konuşma Pro'nun bir parçası. Sesli sor, cevabı da sesli duy.",
        "That's your 5 free chats for today": 'Bugünkü 5 ücretsiz sohbetini kullandın',
        'Go Pro to keep chatting now, or come back in {time}.': "Şimdi sohbete devam etmek için Pro'ya geç, ya da {time} sonra tekrar gel.",
        'Go Pro to keep chatting now, or come back later.': "Şimdi sohbete devam etmek için Pro'ya geç, ya da daha sonra tekrar gel.",
        'Sends when you go Pro': "Pro'ya geçtiğinde gönderilir",
        '1 free chat left today': 'Bugün 1 ücretsiz sohbet hakkın kaldı',
    },
};
