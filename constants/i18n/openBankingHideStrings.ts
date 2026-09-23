// constants/i18n/openBankingHideStrings.ts
//
// Copy that replaced "link your bank" wording when Open Banking was hidden
// (PLAN Decision 3, 22 Sep 2026; lib/featureFlags.ts openBanking=false):
//   - app/connected-accounts.tsx: the consent notes on a grandfathered bank
//     connection (D10), which can no longer be reconnected.
//   - constants/faqContent.ts: the subscriptions and privacy answers.
//   - components/CreditCardDashboardCard.tsx: the empty Cards tile.
//
// English-source-keyed like every other module here (see autoStrings.ts for the
// merge order). {date} stays verbatim in every language; it is filled after
// translation at the call site. Brand names (Stash) are never translated.

import type { LanguageCode } from './languages';

/** Every English source string this module translates. */
export const OPEN_BANKING_HIDE_UI_STRINGS = [
    'Bank sync has ended. Your past transactions stay in Stash.',
    'Bank sync ends {date}. Your past transactions stay in Stash.',
    'Yes. Scan a bank statement and Stash flags recurring charges. You confirm each one before it is tracked.',
    "We do not sell your personal data. Stash can't move money. You can export or delete everything from Profile.",
    'Track balances, utilization, and payment dates. Enter the details yourself.',
] as const;

export const OPEN_BANKING_HIDE_TRANSLATIONS: Partial<Record<LanguageCode, Record<string, string>>> = {
    ar: {
        'Bank sync has ended. Your past transactions stay in Stash.':
            'انتهت مزامنة البنك. تبقى معاملاتك السابقة في Stash.',
        'Bank sync ends {date}. Your past transactions stay in Stash.':
            'تنتهي مزامنة البنك في {date}. تبقى معاملاتك السابقة في Stash.',
        'Yes. Scan a bank statement and Stash flags recurring charges. You confirm each one before it is tracked.':
            'نعم. امسح كشف حساب مصرفي وسيرصد Stash الرسوم المتكررة. تؤكد كل واحدة قبل تتبعها.',
        "We do not sell your personal data. Stash can't move money. You can export or delete everything from Profile.":
            'لا نبيع بياناتك الشخصية. لا يستطيع Stash تحريك الأموال. يمكنك تصدير أو حذف كل شيء من الملف الشخصي.',
        'Track balances, utilization, and payment dates. Enter the details yourself.':
            'تتبع الأرصدة والاستخدام وتواريخ الدفع. أدخل التفاصيل بنفسك.',
    },
    de: {
        'Bank sync has ended. Your past transactions stay in Stash.':
            'Die Bank-Synchronisierung ist beendet. Deine bisherigen Transaktionen bleiben in Stash.',
        'Bank sync ends {date}. Your past transactions stay in Stash.':
            'Die Bank-Synchronisierung endet am {date}. Deine bisherigen Transaktionen bleiben in Stash.',
        'Yes. Scan a bank statement and Stash flags recurring charges. You confirm each one before it is tracked.':
            'Ja. Scanne einen Kontoauszug, und Stash markiert wiederkehrende Belastungen. Du bestätigst jede, bevor sie erfasst wird.',
        "We do not sell your personal data. Stash can't move money. You can export or delete everything from Profile.":
            'Wir verkaufen deine persönlichen Daten nicht. Stash kann kein Geld bewegen. Du kannst alles über Profil exportieren oder löschen.',
        'Track balances, utilization, and payment dates. Enter the details yourself.':
            'Verfolge Salden, Auslastung und Zahlungsdaten. Gib die Details selbst ein.',
    },
    es: {
        'Bank sync has ended. Your past transactions stay in Stash.':
            'La sincronización bancaria ha terminado. Tus transacciones anteriores se quedan en Stash.',
        'Bank sync ends {date}. Your past transactions stay in Stash.':
            'La sincronización bancaria termina el {date}. Tus transacciones anteriores se quedan en Stash.',
        'Yes. Scan a bank statement and Stash flags recurring charges. You confirm each one before it is tracked.':
            'Sí. Escanea un extracto bancario y Stash detecta los cargos recurrentes. Confirmas cada uno antes de que se registre.',
        "We do not sell your personal data. Stash can't move money. You can export or delete everything from Profile.":
            'No vendemos tus datos personales. Stash no puede mover dinero. Puedes exportar o eliminar todo desde Perfil.',
        'Track balances, utilization, and payment dates. Enter the details yourself.':
            'Controla saldos, utilización y fechas de pago. Introduce los datos a mano.',
    },
    fr: {
        'Bank sync has ended. Your past transactions stay in Stash.':
            'La synchronisation bancaire est terminée. Vos transactions passées restent dans Stash.',
        'Bank sync ends {date}. Your past transactions stay in Stash.':
            'La synchronisation bancaire se termine le {date}. Vos transactions passées restent dans Stash.',
        'Yes. Scan a bank statement and Stash flags recurring charges. You confirm each one before it is tracked.':
            "Oui. Scannez un relevé bancaire et Stash repère les prélèvements récurrents. Vous confirmez chacun avant qu'il ne soit suivi.",
        "We do not sell your personal data. Stash can't move money. You can export or delete everything from Profile.":
            "Nous ne vendons pas vos données personnelles. Stash ne peut pas déplacer d'argent. Vous pouvez tout exporter ou supprimer depuis Profil.",
        'Track balances, utilization, and payment dates. Enter the details yourself.':
            "Suivez les soldes, l'utilisation et les dates de paiement. Saisissez vous-même les détails.",
    },
    it: {
        'Bank sync has ended. Your past transactions stay in Stash.':
            'La sincronizzazione bancaria è terminata. Le tue transazioni passate restano in Stash.',
        'Bank sync ends {date}. Your past transactions stay in Stash.':
            'La sincronizzazione bancaria termina il {date}. Le tue transazioni passate restano in Stash.',
        'Yes. Scan a bank statement and Stash flags recurring charges. You confirm each one before it is tracked.':
            'Sì. Scansiona un estratto conto e Stash segnala gli addebiti ricorrenti. Confermi ognuno prima che venga monitorato.',
        "We do not sell your personal data. Stash can't move money. You can export or delete everything from Profile.":
            'Non vendiamo i tuoi dati personali. Stash non può spostare denaro. Puoi esportare o eliminare tutto da Profilo.',
        'Track balances, utilization, and payment dates. Enter the details yourself.':
            "Traccia i saldi, l'utilizzo e le date di pagamento. Inserisci tu i dati.",
    },
    nl: {
        'Bank sync has ended. Your past transactions stay in Stash.':
            'De banksynchronisatie is gestopt. Je eerdere transacties blijven in Stash.',
        'Bank sync ends {date}. Your past transactions stay in Stash.':
            'De banksynchronisatie stopt op {date}. Je eerdere transacties blijven in Stash.',
        'Yes. Scan a bank statement and Stash flags recurring charges. You confirm each one before it is tracked.':
            'Ja. Scan een bankafschrift en Stash signaleert terugkerende kosten. Je bevestigt elke afschrijving voordat deze wordt bijgehouden.',
        "We do not sell your personal data. Stash can't move money. You can export or delete everything from Profile.":
            'We verkopen je persoonlijke gegevens niet. Stash kan geen geld verplaatsen. Je kunt alles exporteren of verwijderen vanuit Profiel.',
        'Track balances, utilization, and payment dates. Enter the details yourself.':
            'Volg saldi, gebruik en betalingsdatums. Voer de gegevens zelf in.',
    },
    tr: {
        'Bank sync has ended. Your past transactions stay in Stash.':
            "Banka senkronizasyonu sona erdi. Geçmiş işlemlerin Stash'te kalır.",
        'Bank sync ends {date}. Your past transactions stay in Stash.':
            "Banka senkronizasyonu {date} tarihinde sona erer. Geçmiş işlemlerin Stash'te kalır.",
        'Yes. Scan a bank statement and Stash flags recurring charges. You confirm each one before it is tracked.':
            'Evet. Bir banka ekstresi tara; Stash tekrarlayan ücretleri işaretler. Takip edilmeden önce her birini onaylarsın.',
        "We do not sell your personal data. Stash can't move money. You can export or delete everything from Profile.":
            "Kişisel verilerini satmıyoruz. Stash para hareket ettiremez. Her şeyi Profil'den dışa aktarabilir veya silebilirsin.",
        'Track balances, utilization, and payment dates. Enter the details yourself.':
            'Bakiyeleri, kullanım oranını ve ödeme tarihlerini takip et. Bilgileri kendin gir.',
    },
};
