// constants/i18n/openBankingHideStrings.ts
//
// Copy that replaced "link your bank" wording when Open Banking was hidden
// (PLAN Decision 3, 22 Sep 2026; lib/featureFlags.ts openBanking=false):
//   - app/connected-accounts.tsx: the consent notes on a grandfathered bank
//     connection (D10), which can no longer be reconnected.
//   - constants/faqContent.ts: the bank-access question and the subscriptions,
//     overdraft and privacy answers.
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
    'Does Stash need access to my bank?',
    'Add it as an overdraft under Debts & overdraft. Enter how far into it you are and the interest rate, usually 0% while you study. Stash treats it as money owed and shows what the interest costs each month. If the same account is also under Connected accounts, track it in one place so it is not counted twice.',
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
        'Does Stash need access to my bank?':
            'هل يحتاج Stash إلى الوصول إلى حسابي المصرفي؟',
        'Add it as an overdraft under Debts & overdraft. Enter how far into it you are and the interest rate, usually 0% while you study. Stash treats it as money owed and shows what the interest costs each month. If the same account is also under Connected accounts, track it in one place so it is not counted twice.':
            'أضفه كسحب على المكشوف ضمن الديون والسحب على المكشوف. أدخل المبلغ المسحوب حاليًا ونسبة الفائدة، وهي عادةً 0% أثناء دراستك. يعامله Stash كمبلغ مستحق ويعرض تكلفة الفائدة شهريًا. وإذا كان الحساب نفسه مضافًا أيضًا ضمن الحسابات المرتبطة، فتتبّعه في مكان واحد حتى لا يُحتسب مرتين.',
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
        'Does Stash need access to my bank?':
            'Braucht Stash Zugriff auf meine Bank?',
        'Add it as an overdraft under Debts & overdraft. Enter how far into it you are and the interest rate, usually 0% while you study. Stash treats it as money owed and shows what the interest costs each month. If the same account is also under Connected accounts, track it in one place so it is not counted twice.':
            'Füge ihn unter Schulden und Dispo als Dispokredit hinzu. Gib ein, wie weit du im Minus bist, und den Zinssatz — während des Studiums meist 0%. Stash behandelt ihn als Schuld und zeigt, was die Zinsen im Monat kosten. Steht dasselbe Konto auch unter Verbundene Konten, verfolge es nur an einer Stelle, damit es nicht doppelt zählt.',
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
        'Does Stash need access to my bank?':
            '¿Stash necesita acceder a mi banco?',
        'Add it as an overdraft under Debts & overdraft. Enter how far into it you are and the interest rate, usually 0% while you study. Stash treats it as money owed and shows what the interest costs each month. If the same account is also under Connected accounts, track it in one place so it is not counted twice.':
            'Añádelo como descubierto en Deudas y descubierto. Indica cuánto has usado y el tipo de interés, normalmente 0% mientras estudias. Stash lo trata como dinero que debes y muestra lo que cuestan los intereses cada mes. Si esa misma cuenta también está en Cuentas conectadas, contrólala en un solo sitio para que no se cuente dos veces.',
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
        'Does Stash need access to my bank?':
            "Stash a-t-il besoin d'accéder à ma banque ?",
        'Add it as an overdraft under Debts & overdraft. Enter how far into it you are and the interest rate, usually 0% while you study. Stash treats it as money owed and shows what the interest costs each month. If the same account is also under Connected accounts, track it in one place so it is not counted twice.':
            'Ajoutez-le comme découvert dans Dettes et découvert. Indiquez de combien vous êtes à découvert et le taux, en général 0% pendant vos études. Stash le traite comme une dette et affiche ce que les intérêts coûtent chaque mois. Si ce même compte figure aussi dans Comptes connectés, suivez-le à un seul endroit pour éviter de le compter deux fois.',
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
        'Does Stash need access to my bank?':
            'Stash ha bisogno di accedere alla mia banca?',
        'Add it as an overdraft under Debts & overdraft. Enter how far into it you are and the interest rate, usually 0% while you study. Stash treats it as money owed and shows what the interest costs each month. If the same account is also under Connected accounts, track it in one place so it is not counted twice.':
            'Aggiungilo come scoperto in Debiti e scoperto. Inserisci quanto sei in rosso e il tasso, di solito 0% mentre studi. Stash lo tratta come denaro dovuto e mostra quanto costano gli interessi ogni mese. Se lo stesso conto è anche in Conti collegati, tienilo in un solo posto così non viene contato due volte.',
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
        'Does Stash need access to my bank?':
            'Heeft Stash toegang tot mijn bank nodig?',
        'Add it as an overdraft under Debts & overdraft. Enter how far into it you are and the interest rate, usually 0% while you study. Stash treats it as money owed and shows what the interest costs each month. If the same account is also under Connected accounts, track it in one place so it is not counted twice.':
            'Voeg het toe als roodstand onder Schulden en roodstand. Vul in hoe ver je in het rood staat en het rentepercentage, meestal 0% tijdens je studie. Stash behandelt het als schuld en laat zien wat de rente per maand kost. Staat dezelfde rekening ook onder Gekoppelde rekeningen, houd het dan op één plek bij zodat het niet dubbel telt.',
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
        'Does Stash need access to my bank?':
            "Stash'in bankama erişmesi gerekiyor mu?",
        'Add it as an overdraft under Debts & overdraft. Enter how far into it you are and the interest rate, usually 0% while you study. Stash treats it as money owed and shows what the interest costs each month. If the same account is also under Connected accounts, track it in one place so it is not counted twice.':
            "Bunu Borçlar ve kredili mevduat altında kredili mevduat olarak ekle. Ne kadarını kullandığını ve faiz oranını gir; okurken genellikle %0'dır. Stash bunu borç olarak ele alır ve faizin aylık maliyetini gösterir. Aynı hesap Bağlı hesaplar altında da varsa, iki kez sayılmaması için tek bir yerde takip et.",
    },
};
