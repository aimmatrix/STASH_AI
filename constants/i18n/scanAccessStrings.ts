// constants/i18n/scanAccessStrings.ts
//
// Copy for the one free screenshot scan and the Pro upsell that replaces the
// scan cards once it's used (PLAN Decision 1, 23 Sep 2026):
//   - app/scan-expenses.tsx: the free-scans-left line on the pick step.
//   - components/ExpenseEntry.tsx: the quiet link under Save in quick add and
//     the dashboard log sheet.
//   - the lock card (allowance-aware title, body, kept-screenshots line), the
//     "Scan N screenshots" primary for a pick the paywall interrupted, and the
//     scanReceipts GATE_COPY (lib/proFeatures.ts), which had no translations.
//
// English-source-keyed like every other module here (see autoStrings.ts for the
// merge order). {count} stays verbatim in every language; it is filled after
// translation at the call site. Brand names (Pro, Stash) are never translated.

import type { LanguageCode } from './languages';

/** Every English source string this module translates. */
export const SCAN_ACCESS_UI_STRINGS = [
    '1 free scan left',
    '{count} free scans left',
    'Tired of typing? Screenshot it with Pro',
    "You've used your {count} free scans",
    "You've used your free scans",
    "Pro keeps scanning on: screenshot your bank app's payment list and we read it for you. You check every payment before it's saved. Typing expenses in yourself stays free.",
    "Scan {count} screenshots",
    "Scan 1 screenshot",
    "Choose different screenshots",
    "Your {count} screenshots are waiting here.",
    "Your screenshot is waiting here.",
    "Screenshot Scan",
    "Upload screenshots of your bank app and let the AI log every transaction — reviewed by you, deducted from the right account — with Stash Pro.",
] as const;

export const SCAN_ACCESS_TRANSLATIONS: Partial<Record<LanguageCode, Record<string, string>>> = {
    ar: {
        '1 free scan left': 'تبقّى لك مسح مجاني واحد',
        '{count} free scans left': 'تبقّى لك {count} من عمليات المسح المجانية',
        'Tired of typing? Screenshot it with Pro': 'تعبت من الكتابة؟ التقط لقطة شاشة مع Pro',
        "You've used your {count} free scans": "استخدمت جميع عمليات المسح المجانية ({count})",
        "You've used your free scans": "استخدمت عمليات المسح المجانية",
        "Pro keeps scanning on: screenshot your bank app's payment list and we read it for you. You check every payment before it's saved. Typing expenses in yourself stays free.": "مع Pro تستمر في المسح: التقط لقطة شاشة لقائمة المدفوعات في تطبيق البنك ونقرؤها نحن عنك. تراجع كل دفعة قبل حفظها. كتابة المصروفات بنفسك تبقى مجانية.",
        "Scan {count} screenshots": "امسح {count} لقطات شاشة",
        "Scan 1 screenshot": "امسح لقطة شاشة واحدة",
        "Choose different screenshots": "اختر لقطات شاشة أخرى",
        "Your {count} screenshots are waiting here.": "لقطات الشاشة الـ{count} تنتظرك هنا.",
        "Your screenshot is waiting here.": "لقطة الشاشة تنتظرك هنا.",
        "Screenshot Scan": "مسح لقطات الشاشة",
        "Upload screenshots of your bank app and let the AI log every transaction — reviewed by you, deducted from the right account — with Stash Pro.": "ارفع لقطات شاشة من تطبيق البنك ودع الذكاء الاصطناعي يسجّل كل معاملة، بعد مراجعتك لها وخصمها من الحساب الصحيح، مع Stash Pro.",
    },
    de: {
        '1 free scan left': 'Noch 1 kostenloser Scan übrig',
        '{count} free scans left': 'Noch {count} kostenlose Scans übrig',
        'Tired of typing? Screenshot it with Pro': 'Keine Lust zu tippen? Mach mit Pro einfach einen Screenshot',
        "You've used your {count} free scans": "Du hast deine {count} kostenlosen Scans genutzt",
        "You've used your free scans": "Du hast deine kostenlosen Scans genutzt",
        "Pro keeps scanning on: screenshot your bank app's payment list and we read it for you. You check every payment before it's saved. Typing expenses in yourself stays free.": "Mit Pro scannst du weiter: Mach einen Screenshot der Zahlungsliste deiner Banking-App, wir lesen sie für dich aus. Du siehst dir jede Zahlung an, bevor sie gespeichert wird. Ausgaben selbst einzutippen bleibt kostenlos.",
        "Scan {count} screenshots": "{count} Screenshots scannen",
        "Scan 1 screenshot": "1 Screenshot scannen",
        "Choose different screenshots": "Andere Screenshots wählen",
        "Your {count} screenshots are waiting here.": "Deine {count} Screenshots warten hier auf dich.",
        "Your screenshot is waiting here.": "Dein Screenshot wartet hier auf dich.",
        "Screenshot Scan": "Screenshot-Scan",
        "Upload screenshots of your bank app and let the AI log every transaction — reviewed by you, deducted from the right account — with Stash Pro.": "Lade Screenshots deiner Banking-App hoch und lass die KI jede Transaktion erfassen – von dir geprüft, vom richtigen Konto abgebucht – mit Stash Pro.",
    },
    es: {
        '1 free scan left': 'Te queda 1 escaneo gratis',
        '{count} free scans left': 'Te quedan {count} escaneos gratis',
        'Tired of typing? Screenshot it with Pro': '¿Cansado de escribir? Haz una captura con Pro',
        "You've used your {count} free scans": "Has usado tus {count} escaneos gratis",
        "You've used your free scans": "Has usado tus escaneos gratis",
        "Pro keeps scanning on: screenshot your bank app's payment list and we read it for you. You check every payment before it's saved. Typing expenses in yourself stays free.": "Con Pro sigues escaneando: haz una captura de la lista de pagos de tu app del banco y nosotros la leemos por ti. Revisas cada pago antes de guardarlo. Escribir los gastos tú mismo sigue siendo gratis.",
        "Scan {count} screenshots": "Escanear {count} capturas",
        "Scan 1 screenshot": "Escanear 1 captura",
        "Choose different screenshots": "Elegir otras capturas",
        "Your {count} screenshots are waiting here.": "Tus {count} capturas te esperan aquí.",
        "Your screenshot is waiting here.": "Tu captura te espera aquí.",
        "Screenshot Scan": "Escaneo de capturas",
        "Upload screenshots of your bank app and let the AI log every transaction — reviewed by you, deducted from the right account — with Stash Pro.": "Sube capturas de tu app del banco y deja que la IA registre cada transacción, revisada por ti y descontada de la cuenta correcta, con Stash Pro.",
    },
    fr: {
        '1 free scan left': 'Il te reste 1 scan gratuit',
        '{count} free scans left': 'Il te reste {count} scans gratuits',
        'Tired of typing? Screenshot it with Pro': "Marre de taper ? Faites une capture d'écran avec Pro",
        "You've used your {count} free scans": "Tu as utilisé tes {count} scans gratuits",
        "You've used your free scans": "Tu as utilisé tes scans gratuits",
        "Pro keeps scanning on: screenshot your bank app's payment list and we read it for you. You check every payment before it's saved. Typing expenses in yourself stays free.": "Avec Pro, tu continues à scanner : fais une capture de la liste des paiements de ton appli bancaire et on la lit pour toi. Tu vérifies chaque paiement avant qu'il soit enregistré. Saisir tes dépenses toi-même reste gratuit.",
        "Scan {count} screenshots": "Scanner {count} captures",
        "Scan 1 screenshot": "Scanner 1 capture",
        "Choose different screenshots": "Choisir d'autres captures",
        "Your {count} screenshots are waiting here.": "Tes {count} captures t'attendent ici.",
        "Your screenshot is waiting here.": "Ta capture t'attend ici.",
        "Screenshot Scan": "Scan de captures",
        "Upload screenshots of your bank app and let the AI log every transaction — reviewed by you, deducted from the right account — with Stash Pro.": "Importe des captures de ton appli bancaire et laisse l'IA enregistrer chaque transaction, relue par toi, déduite du bon compte, avec Stash Pro.",
    },
    it: {
        '1 free scan left': 'Ti resta 1 scansione gratuita',
        '{count} free scans left': 'Ti restano {count} scansioni gratuite',
        'Tired of typing? Screenshot it with Pro': 'Stanco di scrivere? Fai uno screenshot con Pro',
        "You've used your {count} free scans": "Hai usato le tue {count} scansioni gratuite",
        "You've used your free scans": "Hai usato le tue scansioni gratuite",
        "Pro keeps scanning on: screenshot your bank app's payment list and we read it for you. You check every payment before it's saved. Typing expenses in yourself stays free.": "Con Pro continui a scansionare: fai uno screenshot dell'elenco pagamenti della tua app bancaria e lo leggiamo noi per te. Rivedi ogni pagamento prima che venga salvato. Inserire le spese a mano resta gratis.",
        "Scan {count} screenshots": "Scansiona {count} screenshot",
        "Scan 1 screenshot": "Scansiona 1 screenshot",
        "Choose different screenshots": "Scegli altri screenshot",
        "Your {count} screenshots are waiting here.": "I tuoi {count} screenshot ti aspettano qui.",
        "Your screenshot is waiting here.": "Il tuo screenshot ti aspetta qui.",
        "Screenshot Scan": "Scansione screenshot",
        "Upload screenshots of your bank app and let the AI log every transaction — reviewed by you, deducted from the right account — with Stash Pro.": "Carica screenshot della tua app bancaria e lascia che l'IA registri ogni transazione, rivista da te e scalata dal conto giusto, con Stash Pro.",
    },
    nl: {
        '1 free scan left': 'Nog 1 gratis scan over',
        '{count} free scans left': 'Nog {count} gratis scans over',
        'Tired of typing? Screenshot it with Pro': 'Geen zin om te typen? Maak een screenshot met Pro',
        "You've used your {count} free scans": "Je hebt je {count} gratis scans gebruikt",
        "You've used your free scans": "Je hebt je gratis scans gebruikt",
        "Pro keeps scanning on: screenshot your bank app's payment list and we read it for you. You check every payment before it's saved. Typing expenses in yourself stays free.": "Met Pro blijf je scannen: maak een screenshot van de betalingslijst in je bankapp en wij lezen hem voor je uit. Je kijkt elke betaling na voordat hij wordt opgeslagen. Uitgaven zelf intypen blijft gratis.",
        "Scan {count} screenshots": "{count} screenshots scannen",
        "Scan 1 screenshot": "1 screenshot scannen",
        "Choose different screenshots": "Andere screenshots kiezen",
        "Your {count} screenshots are waiting here.": "Je {count} screenshots wachten hier op je.",
        "Your screenshot is waiting here.": "Je screenshot wacht hier op je.",
        "Screenshot Scan": "Screenshot-scan",
        "Upload screenshots of your bank app and let the AI log every transaction — reviewed by you, deducted from the right account — with Stash Pro.": "Upload screenshots van je bankapp en laat de AI elke transactie vastleggen, door jou nagekeken en van de juiste rekening afgeschreven, met Stash Pro.",
    },
    tr: {
        '1 free scan left': '1 ücretsiz tarama hakkın kaldı',
        '{count} free scans left': '{count} ücretsiz tarama hakkın kaldı',
        'Tired of typing? Screenshot it with Pro': 'Yazmaktan sıkıldın mı? Pro ile ekran görüntüsü al',
        "You've used your {count} free scans": "{count} ücretsiz tarama hakkını kullandın",
        "You've used your free scans": "Ücretsiz tarama haklarını kullandın",
        "Pro keeps scanning on: screenshot your bank app's payment list and we read it for you. You check every payment before it's saved. Typing expenses in yourself stays free.": "Pro ile taramaya devam edersin: banka uygulamanın ödeme listesinin ekran görüntüsünü al, biz senin için okuyalım. Kaydedilmeden önce her ödemeyi sen kontrol edersin. Harcamaları kendin yazmak ücretsiz kalır.",
        "Scan {count} screenshots": "{count} ekran görüntüsünü tara",
        "Scan 1 screenshot": "1 ekran görüntüsünü tara",
        "Choose different screenshots": "Başka ekran görüntüleri seç",
        "Your {count} screenshots are waiting here.": "{count} ekran görüntün burada bekliyor.",
        "Your screenshot is waiting here.": "Ekran görüntün burada bekliyor.",
        "Screenshot Scan": "Ekran görüntüsü taraması",
        "Upload screenshots of your bank app and let the AI log every transaction — reviewed by you, deducted from the right account — with Stash Pro.": "Banka uygulamanın ekran görüntülerini yükle, yapay zekâ her işlemi kaydetsin; senin kontrolünden geçer ve doğru hesaptan düşülür. Stash Pro ile.",
    },
};
