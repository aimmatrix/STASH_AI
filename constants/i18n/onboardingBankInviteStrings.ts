// constants/i18n/onboardingBankInviteStrings.ts
//
// Copy for the onboarding "Link your bank?" step (components/onboarding/
// BankLinkStep.tsx): the invitation, the linked/sync lines and one calm
// sentence per way a link can fail. The step only shows once bank linking is
// switched on (lib/featureFlags.ts isBankLinkingEnabled), but the copy ships
// translated so the flag flip needs no string work.
//
// English-source-keyed like every other module here (see autoStrings.ts for the
// merge order). {country} and {bank} stay verbatim in every language and are
// filled after translation at the call site. Brand names (Stash, TrueLayer)
// are never translated. Generic sources the step also renders ('Continue',
// 'Try again', 'Skip for now') live in the generic tables, not here.

import type { LanguageCode } from './languages';

/** Every English source string this module translates. */
export const ONBOARDING_BANK_INVITE_UI_STRINGS = [
    "Link your bank?",
    "See your balances and spending without typing them in.",
    "You sign in on your bank's own page through TrueLayer. Stash never sees your password.",
    "This link only reads your accounts. It can't move money.",
    "Access lasts 90 days. Remove it any time in Accounts.",
    "For banks in {country}",
    "Link a bank",
    "Opening your bank…",
    "Linked to {bank}",
    "Bringing in your transactions…",
    "Your recent transactions are in.",
    "Transactions haven't come in yet. Stash will try again, or you can sync from Accounts.",
    "No problem. You can link any time from Accounts.",
    "Your bank didn't share access. Nothing was linked.",
    "That link expired. Try again.",
    "We couldn't confirm Pro for this account yet. You can link later from Accounts.",
    "You're offline. You can link later from Accounts.",
    "Bank linking isn't working right now. You can try later from Accounts.",
    "This is taking longer than usual. If it finishes, your bank will appear in Accounts.",
    "United Kingdom",
] as const;

export const ONBOARDING_BANK_INVITE_TRANSLATIONS: Partial<Record<LanguageCode, Record<string, string>>> = {
    ar: {
        "Link your bank?":
            "ربط حسابك المصرفي؟",
        "See your balances and spending without typing them in.":
            "اطّلع على أرصدتك وإنفاقك دون إدخالها يدويًا.",
        "You sign in on your bank's own page through TrueLayer. Stash never sees your password.":
            "تسجّل الدخول في صفحة بنكك نفسها عبر TrueLayer. لا يرى Stash كلمة مرورك أبدًا.",
        "This link only reads your accounts. It can't move money.":
            "يقرأ هذا الربط حساباتك فقط. ولا يستطيع تحريك الأموال.",
        "Access lasts 90 days. Remove it any time in Accounts.":
            "يستمر الوصول 90 يومًا. يمكنك إزالته في أي وقت من الحسابات.",
        "For banks in {country}":
            "للبنوك في {country}",
        "Link a bank":
            "ربط بنك",
        "Opening your bank…":
            "جارٍ فتح بنكك…",
        "Linked to {bank}":
            "تم الربط مع {bank}",
        "Bringing in your transactions…":
            "جارٍ جلب معاملاتك…",
        "Your recent transactions are in.":
            "وصلت معاملاتك الأخيرة.",
        "Transactions haven't come in yet. Stash will try again, or you can sync from Accounts.":
            "لم تصل المعاملات بعد. سيحاول Stash مرة أخرى، أو يمكنك المزامنة من الحسابات.",
        "No problem. You can link any time from Accounts.":
            "لا مشكلة. يمكنك الربط في أي وقت من الحسابات.",
        "Your bank didn't share access. Nothing was linked.":
            "لم يمنح بنكك الوصول. لم يتم ربط أي شيء.",
        "That link expired. Try again.":
            "انتهت صلاحية هذا الرابط. حاول مرة أخرى.",
        "We couldn't confirm Pro for this account yet. You can link later from Accounts.":
            "لم نتمكن من تأكيد Pro لهذا الحساب بعد. يمكنك الربط لاحقًا من الحسابات.",
        "You're offline. You can link later from Accounts.":
            "أنت غير متصل بالإنترنت. يمكنك الربط لاحقًا من الحسابات.",
        "Bank linking isn't working right now. You can try later from Accounts.":
            "ربط البنك لا يعمل الآن. يمكنك المحاولة لاحقًا من الحسابات.",
        "This is taking longer than usual. If it finishes, your bank will appear in Accounts.":
            "يستغرق هذا وقتًا أطول من المعتاد. إذا اكتمل، سيظهر بنكك في الحسابات.",
    
        "United Kingdom":
            "المملكة المتحدة",
    },
    de: {
        "Link your bank?":
            "Bank verknüpfen?",
        "See your balances and spending without typing them in.":
            "Sieh Kontostände und Ausgaben, ohne sie einzutippen.",
        "You sign in on your bank's own page through TrueLayer. Stash never sees your password.":
            "Du meldest dich auf der eigenen Seite deiner Bank über TrueLayer an. Stash sieht dein Passwort nie.",
        "This link only reads your accounts. It can't move money.":
            "Diese Verknüpfung liest nur deine Konten. Geld bewegen kann sie nicht.",
        "Access lasts 90 days. Remove it any time in Accounts.":
            "Der Zugriff gilt 90 Tage. Du kannst ihn jederzeit unter Konten entfernen.",
        "For banks in {country}":
            "Für Banken in {country}",
        "Link a bank":
            "Bank verknüpfen",
        "Opening your bank…":
            "Deine Bank wird geöffnet…",
        "Linked to {bank}":
            "Verknüpft mit {bank}",
        "Bringing in your transactions…":
            "Deine Transaktionen werden geladen…",
        "Your recent transactions are in.":
            "Deine letzten Transaktionen sind da.",
        "Transactions haven't come in yet. Stash will try again, or you can sync from Accounts.":
            "Die Umsätze sind noch nicht da. Stash versucht es erneut, oder du synchronisierst unter Konten.",
        "No problem. You can link any time from Accounts.":
            "Kein Problem. Du kannst jederzeit unter Konten verknüpfen.",
        "Your bank didn't share access. Nothing was linked.":
            "Deine Bank hat den Zugriff nicht freigegeben. Es wurde nichts verknüpft.",
        "That link expired. Try again.":
            "Dieser Link ist abgelaufen. Versuch es noch einmal.",
        "We couldn't confirm Pro for this account yet. You can link later from Accounts.":
            "Wir konnten Pro für dieses Konto noch nicht bestätigen. Du kannst später unter Konten verknüpfen.",
        "You're offline. You can link later from Accounts.":
            "Du bist offline. Du kannst später unter Konten verknüpfen.",
        "Bank linking isn't working right now. You can try later from Accounts.":
            "Die Bankverknüpfung funktioniert gerade nicht. Versuch es später unter Konten noch einmal.",
        "This is taking longer than usual. If it finishes, your bank will appear in Accounts.":
            "Das dauert länger als üblich. Wenn es fertig wird, erscheint deine Bank unter Konten.",
    
        "United Kingdom":
            "Vereinigtes Königreich",
    },
    es: {
        "Link your bank?":
            "¿Vincular tu banco?",
        "See your balances and spending without typing them in.":
            "Mira tus saldos y gastos sin tener que escribirlos.",
        "You sign in on your bank's own page through TrueLayer. Stash never sees your password.":
            "Inicias sesión en la propia página de tu banco a través de TrueLayer. Stash nunca ve tu contraseña.",
        "This link only reads your accounts. It can't move money.":
            "Este vínculo solo lee tus cuentas. No puede mover dinero.",
        "Access lasts 90 days. Remove it any time in Accounts.":
            "El acceso dura 90 días. Puedes quitarlo cuando quieras en Cuentas.",
        "For banks in {country}":
            "Para bancos en {country}",
        "Link a bank":
            "Vincular un banco",
        "Opening your bank…":
            "Abriendo tu banco…",
        "Linked to {bank}":
            "Vinculado con {bank}",
        "Bringing in your transactions…":
            "Trayendo tus movimientos…",
        "Your recent transactions are in.":
            "Tus movimientos recientes ya están aquí.",
        "Transactions haven't come in yet. Stash will try again, or you can sync from Accounts.":
            "Los movimientos aún no han llegado. Stash lo intentará de nuevo, o puedes sincronizar desde Cuentas.",
        "No problem. You can link any time from Accounts.":
            "No pasa nada. Puedes vincularlo cuando quieras desde Cuentas.",
        "Your bank didn't share access. Nothing was linked.":
            "Tu banco no compartió el acceso. No se vinculó nada.",
        "That link expired. Try again.":
            "Ese enlace caducó. Inténtalo de nuevo.",
        "We couldn't confirm Pro for this account yet. You can link later from Accounts.":
            "Aún no hemos podido confirmar Pro para esta cuenta. Puedes vincular más tarde desde Cuentas.",
        "You're offline. You can link later from Accounts.":
            "Estás sin conexión. Puedes vincularlo más tarde desde Cuentas.",
        "Bank linking isn't working right now. You can try later from Accounts.":
            "Vincular el banco no funciona ahora mismo. Puedes intentarlo más tarde desde Cuentas.",
        "This is taking longer than usual. If it finishes, your bank will appear in Accounts.":
            "Esto tarda más de lo normal. Si termina, tu banco aparecerá en Cuentas.",
    
        "United Kingdom":
            "Reino Unido",
    },
    fr: {
        "Link your bank?":
            "Lier ta banque ?",
        "See your balances and spending without typing them in.":
            "Vois tes soldes et tes dépenses sans les saisir toi-même.",
        "You sign in on your bank's own page through TrueLayer. Stash never sees your password.":
            "Tu te connectes sur la page de ta banque, via TrueLayer. Stash ne voit jamais ton mot de passe.",
        "This link only reads your accounts. It can't move money.":
            "Ce lien lit seulement tes comptes. Il ne peut pas déplacer d'argent.",
        "Access lasts 90 days. Remove it any time in Accounts.":
            "L'accès dure 90 jours. Tu peux le retirer à tout moment dans Comptes.",
        "For banks in {country}":
            "Pour les banques en {country}",
        "Link a bank":
            "Lier une banque",
        "Opening your bank…":
            "Ouverture de ta banque…",
        "Linked to {bank}":
            "Lié à {bank}",
        "Bringing in your transactions…":
            "Récupération de tes transactions…",
        "Your recent transactions are in.":
            "Tes transactions récentes sont là.",
        "Transactions haven't come in yet. Stash will try again, or you can sync from Accounts.":
            "Les transactions ne sont pas encore arrivées. Stash réessaiera, ou tu peux synchroniser depuis Comptes.",
        "No problem. You can link any time from Accounts.":
            "Pas de souci. Tu peux lier ta banque quand tu veux depuis Comptes.",
        "Your bank didn't share access. Nothing was linked.":
            "Ta banque n'a pas donné l'accès. Rien n'a été lié.",
        "That link expired. Try again.":
            "Ce lien a expiré. Réessaie.",
        "We couldn't confirm Pro for this account yet. You can link later from Accounts.":
            "Nous n'avons pas encore pu confirmer Pro pour ce compte. Tu peux lier plus tard depuis Comptes.",
        "You're offline. You can link later from Accounts.":
            "Tu es hors ligne. Tu pourras lier ta banque plus tard depuis Comptes.",
        "Bank linking isn't working right now. You can try later from Accounts.":
            "La liaison bancaire ne fonctionne pas pour le moment. Tu pourras réessayer plus tard depuis Comptes.",
        "This is taking longer than usual. If it finishes, your bank will appear in Accounts.":
            "Cela prend plus de temps que d'habitude. Si ça aboutit, ta banque apparaîtra dans Comptes.",
    
        "United Kingdom":
            "Royaume-Uni",
    },
    it: {
        "Link your bank?":
            "Collegare la tua banca?",
        "See your balances and spending without typing them in.":
            "Vedi saldi e spese senza doverli digitare.",
        "You sign in on your bank's own page through TrueLayer. Stash never sees your password.":
            "Accedi sulla pagina della tua banca tramite TrueLayer. Stash non vede mai la tua password.",
        "This link only reads your accounts. It can't move money.":
            "Questo collegamento legge soltanto i tuoi conti. Non può spostare denaro.",
        "Access lasts 90 days. Remove it any time in Accounts.":
            "L'accesso dura 90 giorni. Puoi rimuoverlo quando vuoi da Conti.",
        "For banks in {country}":
            "Per le banche in {country}",
        "Link a bank":
            "Collega una banca",
        "Opening your bank…":
            "Apertura della tua banca…",
        "Linked to {bank}":
            "Collegato a {bank}",
        "Bringing in your transactions…":
            "Recupero delle tue transazioni…",
        "Your recent transactions are in.":
            "Le tue transazioni recenti sono arrivate.",
        "Transactions haven't come in yet. Stash will try again, or you can sync from Accounts.":
            "I movimenti non sono ancora arrivati. Stash riproverà, oppure puoi sincronizzare da Conti.",
        "No problem. You can link any time from Accounts.":
            "Nessun problema. Puoi collegarla quando vuoi da Conti.",
        "Your bank didn't share access. Nothing was linked.":
            "La tua banca non ha condiviso l'accesso. Non è stato collegato nulla.",
        "That link expired. Try again.":
            "Quel link è scaduto. Riprova.",
        "We couldn't confirm Pro for this account yet. You can link later from Accounts.":
            "Non siamo ancora riusciti a confermare Pro per questo account. Puoi collegare più tardi da Conti.",
        "You're offline. You can link later from Accounts.":
            "Sei offline. Puoi collegare la banca più tardi da Conti.",
        "Bank linking isn't working right now. You can try later from Accounts.":
            "Il collegamento bancario non funziona al momento. Puoi riprovare più tardi da Conti.",
        "This is taking longer than usual. If it finishes, your bank will appear in Accounts.":
            "Ci sta mettendo più del solito. Se finisce, la tua banca comparirà in Conti.",
    
        "United Kingdom":
            "Regno Unito",
    },
    nl: {
        "Link your bank?":
            "Je bank koppelen?",
        "See your balances and spending without typing them in.":
            "Zie je saldo en uitgaven zonder ze zelf in te typen.",
        "You sign in on your bank's own page through TrueLayer. Stash never sees your password.":
            "Je logt in op de eigen pagina van je bank via TrueLayer. Stash ziet je wachtwoord nooit.",
        "This link only reads your accounts. It can't move money.":
            "Deze koppeling leest alleen je rekeningen. Ze kan geen geld verplaatsen.",
        "Access lasts 90 days. Remove it any time in Accounts.":
            "De toegang duurt 90 dagen. Je kunt hem altijd verwijderen onder Rekeningen.",
        "For banks in {country}":
            "Voor banken in {country}",
        "Link a bank":
            "Bank koppelen",
        "Opening your bank…":
            "Je bank wordt geopend…",
        "Linked to {bank}":
            "Gekoppeld aan {bank}",
        "Bringing in your transactions…":
            "Je transacties worden opgehaald…",
        "Your recent transactions are in.":
            "Je recente transacties zijn binnen.",
        "Transactions haven't come in yet. Stash will try again, or you can sync from Accounts.":
            "Je transacties zijn er nog niet. Stash probeert het opnieuw, of je synchroniseert onder Rekeningen.",
        "No problem. You can link any time from Accounts.":
            "Geen probleem. Je kunt altijd koppelen via Rekeningen.",
        "Your bank didn't share access. Nothing was linked.":
            "Je bank heeft geen toegang gegeven. Er is niets gekoppeld.",
        "That link expired. Try again.":
            "Die link is verlopen. Probeer het opnieuw.",
        "We couldn't confirm Pro for this account yet. You can link later from Accounts.":
            "We konden Pro voor dit account nog niet bevestigen. Je kunt later koppelen onder Rekeningen.",
        "You're offline. You can link later from Accounts.":
            "Je bent offline. Je kunt later koppelen via Rekeningen.",
        "Bank linking isn't working right now. You can try later from Accounts.":
            "Bank koppelen werkt nu niet. Probeer het later via Rekeningen.",
        "This is taking longer than usual. If it finishes, your bank will appear in Accounts.":
            "Dit duurt langer dan normaal. Als het lukt, verschijnt je bank onder Rekeningen.",
    
        "United Kingdom":
            "Verenigd Koninkrijk",
    },
    tr: {
        "Link your bank?":
            "Bankanı bağlayalım mı?",
        "See your balances and spending without typing them in.":
            "Bakiyeni ve harcamalarını elle girmeden gör.",
        "You sign in on your bank's own page through TrueLayer. Stash never sees your password.":
            "Bankanın kendi sayfasında TrueLayer üzerinden giriş yaparsın. Stash şifreni asla görmez.",
        "This link only reads your accounts. It can't move money.":
            "Bu bağlantı yalnızca hesaplarını okur. Para hareket ettiremez.",
        "Access lasts 90 days. Remove it any time in Accounts.":
            "Erişim 90 gün sürer. İstediğin zaman Hesaplar bölümünden kaldırabilirsin.",
        "For banks in {country}":
            "{country} bankaları için",
        "Link a bank":
            "Banka bağla",
        "Opening your bank…":
            "Bankan açılıyor…",
        "Linked to {bank}":
            "{bank} ile bağlandı",
        "Bringing in your transactions…":
            "İşlemlerin getiriliyor…",
        "Your recent transactions are in.":
            "Son işlemlerin geldi.",
        "Transactions haven't come in yet. Stash will try again, or you can sync from Accounts.":
            "İşlemlerin henüz gelmedi. Stash tekrar deneyecek ya da Hesaplar bölümünden senkronize edebilirsin.",
        "No problem. You can link any time from Accounts.":
            "Sorun değil. İstediğin zaman Hesaplar bölümünden bağlayabilirsin.",
        "Your bank didn't share access. Nothing was linked.":
            "Bankan erişime izin vermedi. Hiçbir şey bağlanmadı.",
        "That link expired. Try again.":
            "Bu bağlantının süresi doldu. Tekrar dene.",
        "We couldn't confirm Pro for this account yet. You can link later from Accounts.":
            "Bu hesap için Pro'yu henüz doğrulayamadık. Daha sonra Hesaplar bölümünden bağlayabilirsin.",
        "You're offline. You can link later from Accounts.":
            "Çevrimdışısın. Daha sonra Hesaplar bölümünden bağlayabilirsin.",
        "Bank linking isn't working right now. You can try later from Accounts.":
            "Banka bağlama şu anda çalışmıyor. Daha sonra Hesaplar bölümünden tekrar deneyebilirsin.",
        "This is taking longer than usual. If it finishes, your bank will appear in Accounts.":
            "Bu normalden uzun sürüyor. Tamamlanırsa bankan Hesaplar bölümünde görünecek.",
    
        "United Kingdom":
            "Birleşik Krallık",
    },
};
